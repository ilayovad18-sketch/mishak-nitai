-- פרטיות וניהול חשבון: מי רואה מה, מי שולח בקשות, חסימות, מכשירים מחוברים, אימות דו-שלבי ומחיקת חשבון
alter table public.accounts add column if not exists friend_policy text not null default 'everyone';
alter table public.accounts add column if not exists stats_visibility text not null default 'everyone';
alter table public.accounts add column if not exists history_visibility text not null default 'friends';
alter table public.accounts add column if not exists totp_secret bytea;
alter table public.accounts add column if not exists totp_pending bytea;
alter table public.accounts add column if not exists totp_enabled boolean not null default false;
alter table public.sessions add column if not exists device text;
alter table public.sessions add column if not exists last_used timestamptz not null default now();

create table if not exists public.blocks (
  blocker uuid not null references public.accounts(id) on delete cascade,
  blocked uuid not null references public.accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists blocks_blocked on public.blocks (blocked);
alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;

create or replace function public.nitai_blocked_between(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a)) $$;
create or replace function public.nitai_are_friends(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select a = b or exists (select 1 from public.friendships f where f.status = 'accepted' and ((f.from_id = a and f.to_id = b) or (f.to_id = a and f.from_id = b))) $$;
create or replace function public.nitai_can_see(vis text, viewer uuid, owner uuid) returns boolean language sql stable security definer set search_path = public as $$
  select viewer = owner or vis = 'everyone' or (vis = 'friends' and viewer is not null and public.nitai_are_friends(viewer, owner)) $$;

-- base32 לקוד האימות הדו-שלבי
create or replace function public.nitai_base32(b bytea) returns text language plpgsql immutable set search_path = public as $$
declare alpha text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; out text := ''; bits int := 0; val int := 0; i int;
begin
  for i in 0 .. length(b) - 1 loop
    val := (val << 8) | get_byte(b, i); bits := bits + 8;
    while bits >= 5 loop out := out || substr(alpha, ((val >> (bits - 5)) & 31) + 1, 1); bits := bits - 5; end loop;
    val := val & ((1 << bits) - 1);
  end loop;
  if bits > 0 then out := out || substr(alpha, ((val << (5 - bits)) & 31) + 1, 1); end if;
  return out;
end $$;
-- בדיקת קוד של 6 ספרות מאפליקציית אימות (TOTP, 30 שניות, חלון של צעד אחד לכל כיוון)
create or replace function public.nitai_totp_ok(key bytea, code text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare ctr bigint := floor(extract(epoch from now()) / 30)::bigint; w int; msg bytea; h bytea; o int; bin bigint; i int;
begin
  if key is null or code !~ '^[0-9]{6}$' then return false; end if;
  for w in -1 .. 1 loop
    msg := '\x0000000000000000'::bytea;
    for i in 0 .. 7 loop msg := set_byte(msg, 7 - i, (((ctr + w) >> (8 * i)) & 255)::int); end loop;
    h := extensions.hmac(msg, key, 'sha1');
    o := get_byte(h, 19) & 15;
    bin := ((get_byte(h, o) & 127)::bigint << 24) | (get_byte(h, o + 1)::bigint << 16) | (get_byte(h, o + 2)::bigint << 8) | get_byte(h, o + 3)::bigint;
    if lpad((bin % 1000000)::text, 6, '0') = code then return true; end if;
  end loop;
  return false;
end $$;

create or replace function public.nitai_new_session(p_account uuid, p_device text) returns text language plpgsql security definer set search_path = public as $$
declare tok text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into public.sessions (token_hash, account_id, device) values (encode(extensions.digest(tok, 'sha256'), 'hex'), p_account, left(nullif(trim(coalesce(p_device, '')), ''), 60));
  delete from public.sessions where account_id = p_account and token_hash not in (select token_hash from public.sessions where account_id = p_account order by created_at desc limit 8);
  return tok;
end $$;

create or replace function public.nitai_auth(p_token text) returns uuid language plpgsql security definer set search_path = public as $$
declare aid uuid; th text;
begin
  if p_token is null or length(p_token) < 32 then raise exception 'not_signed_in'; end if;
  th := encode(extensions.digest(p_token, 'sha256'), 'hex');
  select s.account_id into aid from public.sessions s where s.token_hash = th and s.expires_at > now();
  if aid is null then raise exception 'not_signed_in'; end if;
  update public.accounts set last_seen = now() where id = aid and last_seen < now() - interval '30 seconds';
  update public.sessions set last_used = now() where token_hash = th and last_used < now() - interval '60 seconds';
  return aid;
end $$;

create or replace function public.nitai_profile_json(p_id uuid, p_full boolean) returns jsonb language sql volatile security definer set search_path = public as $$
  select jsonb_build_object(
    'id', a.id, 'username', a.username, 'display_name', a.display_name, 'country', a.country, 'avatar', a.avatar,
    'favorite_team', a.favorite_team, 'public_profile', a.public_profile, 'created_at', a.created_at,
    'online', a.last_seen > now() - interval '5 minutes', 'last_seen', a.last_seen,
    'xp', a.xp, 'level', public.nitai_level(a.xp), 'level_xp', public.nitai_level_xp(public.nitai_level(a.xp)), 'next_level_xp', public.nitai_level_xp(public.nitai_level(a.xp) + 1),
    'rating', a.rating, 'best_rating', a.best_rating, 'division', a.division,
    'matches', a.matches, 'wins', a.wins, 'draws', a.draws, 'losses', a.losses,
    'win_pct', case when a.matches > 0 then round(100.0 * a.wins / a.matches, 1) else 0 end,
    'goals_for', a.goals_for, 'goals_against', a.goals_against, 'assists', a.assists, 'clean_sheets', a.clean_sheets,
    'shots_on_target', a.shots_on_target, 'tackles', a.tackles, 'yellow_cards', a.yellow_cards, 'red_cards', a.red_cards,
    'pens_scored', a.pens_scored, 'pens_missed', a.pens_missed,
    'cur_streak', a.cur_streak, 'best_streak', a.best_streak,
    'coins', case when p_full then a.coins else null end,
    'friend_policy', case when p_full then a.friend_policy end, 'stats_visibility', case when p_full then a.stats_visibility end,
    'history_visibility', case when p_full then a.history_visibility end, 'totp_enabled', case when p_full then a.totp_enabled end,
    'favorite_mode', (select m.mode from public.matches m where m.account_id = a.id group by m.mode order by count(*) desc limit 1),
    'global_rank', (select count(*) + 1 from public.accounts b where b.rating > a.rating and b.matches > 0),
    'season', (select jsonb_build_object('id', ss.season_id, 'name', se.name, 'ends', se.ends, 'rating', ss.rating, 'matches', ss.matches, 'wins', ss.wins,
                 'rank', (select count(*) + 1 from public.season_stats x where x.season_id = ss.season_id and x.rating > ss.rating))
               from public.season_stats ss join public.seasons se on se.id = ss.season_id where ss.account_id = a.id and ss.season_id = public.nitai_current_season())
  ) from public.accounts a where a.id = p_id $$;

create or replace function public.nitai_register(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare u text := trim(coalesce(p->>'username', '')); pw text := coalesce(p->>'password', ''); dn text := trim(coalesce(p->>'display_name', p->>'username', ''));
        c text := upper(coalesce(nullif(p->>'country', ''), 'ISR')); aid uuid;
begin
  if u !~ '^[A-Za-z0-9_א-ת]{3,16}$' then raise exception 'bad_username'; end if;
  if length(pw) < 6 or length(pw) > 72 then raise exception 'bad_password'; end if;
  if length(dn) < 2 or length(dn) > 24 then dn := u; end if;
  if c !~ '^[A-Z]{3}$' then c := 'ISR'; end if;
  if exists (select 1 from public.accounts where username_lc = lower(u)) then raise exception 'username_taken'; end if;
  insert into public.accounts (username, username_lc, display_name, pass_hash, country, avatar, favorite_team)
    values (u, lower(u), dn, extensions.crypt(pw, extensions.gen_salt('bf', 8)), c,
            case when jsonb_typeof(p->'avatar') = 'object' and length((p->'avatar')::text) < 600 then p->'avatar' else '{}'::jsonb end, nullif(left(p->>'favorite_team', 40), ''))
    returning id into aid;
  perform public.nitai_current_season();
  return jsonb_build_object('token', public.nitai_new_session(aid, p->>'device'), 'profile', public.nitai_profile_json(aid, true));
end $$;

create or replace function public.nitai_login(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.accounts;
begin
  select * into a from public.accounts where username_lc = lower(trim(coalesce(p->>'username', '')));
  if a.id is null then raise exception 'bad_login'; end if;
  if a.failed_logins >= 8 and a.failed_at > now() - interval '15 minutes' then raise exception 'locked'; end if;
  if a.pass_hash <> extensions.crypt(coalesce(p->>'password', ''), a.pass_hash) then
    update public.accounts set failed_logins = case when failed_at > now() - interval '15 minutes' then failed_logins + 1 else 1 end, failed_at = now() where id = a.id;
    return jsonb_build_object('error', 'bad_login');
  end if;
  if a.totp_enabled then
    if coalesce(p->>'code', '') = '' then return jsonb_build_object('need_code', true); end if;
    if not public.nitai_totp_ok(a.totp_secret, p->>'code') then
      update public.accounts set failed_logins = case when failed_at > now() - interval '15 minutes' then failed_logins + 1 else 1 end, failed_at = now() where id = a.id;
      return jsonb_build_object('error', 'bad_code', 'need_code', true);
    end if;
  end if;
  update public.accounts set failed_logins = 0, last_seen = now() where id = a.id;
  return jsonb_build_object('token', public.nitai_new_session(a.id, p->>'device'), 'profile', public.nitai_profile_json(a.id, true));
end $$;

create or replace function public.nitai_update_profile(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); dn text := trim(coalesce(p->>'display_name', '')); c text := upper(coalesce(p->>'country', ''));
        fp text := p->>'friend_policy'; sv text := p->>'stats_visibility'; hv text := p->>'history_visibility';
begin
  update public.accounts set
    display_name = case when length(dn) between 2 and 24 then dn else display_name end,
    country = case when c ~ '^[A-Z]{3}$' then c else country end,
    avatar = case when jsonb_typeof(p->'avatar') = 'object' and length((p->'avatar')::text) < 600 then p->'avatar' else avatar end,
    favorite_team = coalesce(nullif(left(p->>'favorite_team', 40), ''), favorite_team),
    public_profile = coalesce((p->>'public_profile')::boolean, public_profile),
    friend_policy = case when fp in ('everyone', 'friends_of_friends', 'nobody') then fp else friend_policy end,
    stats_visibility = case when sv in ('everyone', 'friends', 'me') then sv else stats_visibility end,
    history_visibility = case when hv in ('everyone', 'friends', 'me') then hv else history_visibility end
  where id = aid;
  if p ? 'new_password' then
    if length(p->>'new_password') < 6 then raise exception 'bad_password'; end if;
    if not exists (select 1 from public.accounts where id = aid and pass_hash = extensions.crypt(coalesce(p->>'password', ''), pass_hash)) then raise exception 'bad_login'; end if;
    update public.accounts set pass_hash = extensions.crypt(p->>'new_password', extensions.gen_salt('bf', 8)) where id = aid;
    delete from public.sessions where account_id = aid and token_hash <> encode(extensions.digest(p->>'token', 'sha256'), 'hex');
  end if;
  return public.nitai_profile_json(aid, true);
end $$;

-- מכשירים מחוברים
create or replace function public.nitai_devices(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); me text := encode(extensions.digest(p->>'token', 'sha256'), 'hex');
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', left(token_hash, 12), 'device', coalesce(device, 'מכשיר לא מזוהה'), 'created_at', created_at, 'last_used', last_used, 'current', token_hash = me) order by last_used desc)
    from public.sessions where account_id = aid and expires_at > now()), '[]'::jsonb);
end $$;
create or replace function public.nitai_sign_out_device(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); n int;
begin
  if coalesce(p->>'id', '') !~ '^[0-9a-f]{12}$' then raise exception 'bad_device'; end if;
  delete from public.sessions where account_id = aid and left(token_hash, 12) = p->>'id';
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n > 0);
end $$;
create or replace function public.nitai_sign_out_all(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); keep boolean := coalesce((p->>'keep_this')::boolean, false); n int;
begin
  delete from public.sessions where account_id = aid and (not keep or token_hash <> encode(extensions.digest(p->>'token', 'sha256'), 'hex'));
  get diagnostics n = row_count;
  return jsonb_build_object('signed_out', n);
end $$;

-- אימות דו-שלבי
create or replace function public.nitai_2fa_setup(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); k bytea := extensions.gen_random_bytes(20); u text;
begin
  if (select totp_enabled from public.accounts where id = aid) then raise exception 'already_on'; end if;
  update public.accounts set totp_pending = k where id = aid returning username into u;
  return jsonb_build_object('secret', public.nitai_base32(k), 'uri', 'otpauth://totp/' || 'MishakNitai:' || u || '?secret=' || public.nitai_base32(k) || '&issuer=MishakNitai&digits=6&period=30');
end $$;
create or replace function public.nitai_2fa_enable(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); k bytea;
begin
  select totp_pending into k from public.accounts where id = aid;
  if k is null then raise exception 'no_setup'; end if;
  if not public.nitai_totp_ok(k, p->>'code') then raise exception 'bad_code'; end if;
  update public.accounts set totp_secret = k, totp_pending = null, totp_enabled = true where id = aid;
  return public.nitai_profile_json(aid, true);
end $$;
create or replace function public.nitai_2fa_disable(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); a public.accounts;
begin
  select * into a from public.accounts where id = aid;
  if a.pass_hash <> extensions.crypt(coalesce(p->>'password', ''), a.pass_hash) then raise exception 'bad_login'; end if;
  if a.totp_enabled and not public.nitai_totp_ok(a.totp_secret, p->>'code') then raise exception 'bad_code'; end if;
  update public.accounts set totp_secret = null, totp_pending = null, totp_enabled = false where id = aid;
  return public.nitai_profile_json(aid, true);
end $$;

-- חסימות
create or replace function public.nitai_block(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); oid uuid;
begin
  select id into oid from public.accounts where username_lc = lower(trim(coalesce(p->>'username', '')));
  if oid is null then raise exception 'no_such_user'; end if;
  if oid = aid then raise exception 'self'; end if;
  if coalesce((p->>'unblock')::boolean, false) then delete from public.blocks where blocker = aid and blocked = oid; return '{"ok":true,"blocked":false}'::jsonb; end if;
  insert into public.blocks (blocker, blocked) values (aid, oid) on conflict do nothing;
  delete from public.friendships where (from_id = aid and to_id = oid) or (from_id = oid and to_id = aid);
  return '{"ok":true,"blocked":true}'::jsonb;
end $$;
create or replace function public.nitai_blocks(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token');
begin
  return coalesce((select jsonb_agg(jsonb_build_object('username', a.username, 'display_name', a.display_name, 'avatar', a.avatar, 'since', b.created_at) order by b.created_at desc)
    from public.blocks b join public.accounts a on a.id = b.blocked where b.blocker = aid), '[]'::jsonb);
end $$;

create or replace function public.nitai_friend_request(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); oid uuid; pol text;
begin
  select id, friend_policy into oid, pol from public.accounts where username_lc = lower(trim(coalesce(p->>'username', '')));
  if oid is null or public.nitai_blocked_between(aid, oid) then raise exception 'no_such_user'; end if;
  if oid = aid then raise exception 'self'; end if;
  if exists (select 1 from public.friendships where from_id = oid and to_id = aid) then
    update public.friendships set status = 'accepted' where from_id = oid and to_id = aid;
    return '{"status":"accepted"}'::jsonb;
  end if;
  if pol = 'nobody' then raise exception 'not_accepting'; end if;
  if pol = 'friends_of_friends' and not exists (
      select 1 from public.friendships f1 join public.friendships f2
        on (case when f1.from_id = aid then f1.to_id else f1.from_id end) = (case when f2.from_id = oid then f2.to_id else f2.from_id end)
      where f1.status = 'accepted' and f2.status = 'accepted' and (f1.from_id = aid or f1.to_id = aid) and (f2.from_id = oid or f2.to_id = oid)) then
    raise exception 'not_accepting';
  end if;
  if (select count(*) from public.friendships where from_id = aid and status = 'pending') >= 30 then raise exception 'too_many'; end if;
  insert into public.friendships (from_id, to_id) values (aid, oid) on conflict do nothing;
  return '{"status":"pending"}'::jsonb;
end $$;

create or replace function public.nitai_public_profile(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid; o public.accounts; fr boolean; base jsonb;
begin
  if length(coalesce(p->>'token', '')) >= 32 then aid := public.nitai_auth(p->>'token'); end if;
  select * into o from public.accounts where username_lc = lower(trim(coalesce(p->>'username', '')));
  if o.id is null or (aid is not null and public.nitai_blocked_between(aid, o.id)) then raise exception 'no_such_user'; end if;
  fr := aid is not null and public.nitai_are_friends(aid, o.id);
  base := jsonb_build_object('username', o.username, 'display_name', o.display_name, 'avatar', o.avatar, 'country', o.country, 'level', public.nitai_level(o.xp), 'division', o.division, 'is_friend', fr);
  if not o.public_profile and not fr then return base || jsonb_build_object('private', true); end if;
  if public.nitai_can_see(o.stats_visibility, aid, o.id) then
    base := public.nitai_profile_json(o.id, false) || base || jsonb_build_object(
      'achievements', (select coalesce(jsonb_agg(jsonb_build_object('icon', d.icon, 'name', d.name, 'unlocked_at', x.unlocked_at) order by x.unlocked_at desc), '[]'::jsonb)
        from public.account_achievements x join public.achievement_defs d on d.id = x.achievement_id where x.account_id = o.id));
  else base := base || jsonb_build_object('stats_hidden', true); end if;
  if public.nitai_can_see(o.history_visibility, aid, o.id) then
    base := base || jsonb_build_object('recent', (select coalesce(jsonb_agg(jsonb_build_object('my_team', z.my_team, 'opp_team', z.opp_team, 'my_goals', z.my_goals, 'opp_goals', z.opp_goals, 'result', z.result, 'played_at', z.played_at, 'mode', z.mode) order by z.played_at desc), '[]'::jsonb)
      from (select * from public.matches where account_id = o.id order by played_at desc limit 10) z));
  else base := base || jsonb_build_object('history_hidden', true); end if;
  return base;
end $$;

-- מחיקת חשבון וכל הנתונים שלו. דורש סיסמה, קוד אם יש אימות דו-שלבי, ואת המילה מחק
create or replace function public.nitai_delete_account(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); a public.accounts;
begin
  select * into a from public.accounts where id = aid;
  if coalesce(p->>'confirm', '') <> 'מחק' then raise exception 'confirm_needed'; end if;
  if a.pass_hash <> extensions.crypt(coalesce(p->>'password', ''), a.pass_hash) then raise exception 'bad_login'; end if;
  if a.totp_enabled and not public.nitai_totp_ok(a.totp_secret, p->>'code') then raise exception 'bad_code'; end if;
  delete from public.accounts where id = aid;
  return '{"deleted":true}'::jsonb;
end $$;

do $$ declare f text; begin
  foreach f in array array['nitai_devices','nitai_sign_out_device','nitai_sign_out_all','nitai_2fa_setup','nitai_2fa_enable','nitai_2fa_disable','nitai_block','nitai_blocks','nitai_delete_account',
                           'nitai_register','nitai_login','nitai_update_profile','nitai_friend_request','nitai_public_profile'] loop
    execute format('revoke all on function public.%I(jsonb) from public', f);
    execute format('grant execute on function public.%I(jsonb) to anon, authenticated', f);
  end loop;
end $$;
revoke all on function public.nitai_new_session(uuid, text) from public, anon, authenticated;
revoke all on function public.nitai_auth(text) from public, anon, authenticated;
revoke all on function public.nitai_profile_json(uuid, boolean) from public, anon, authenticated;
revoke all on function public.nitai_blocked_between(uuid, uuid) from public, anon, authenticated;
revoke all on function public.nitai_are_friends(uuid, uuid) from public, anon, authenticated;
revoke all on function public.nitai_can_see(text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.nitai_totp_ok(bytea, text) from public, anon, authenticated;
revoke all on function public.nitai_base32(bytea) from public, anon, authenticated;
