-- משחק ניתאי: חשבונות משתמשים, התקדמות, דירוג, הישגים, חברים, עונות ושמירות.
-- הטבלאות נעולות לגמרי בפני הדפדפן. כל גישה עוברת דרך פונקציות בצד השרת שבודקות את המשתמש ואת הנתונים.
-- כל פונקציה מקבלת ארגומנט אחד מסוג jsonb, כדי שאפשר יהיה לקרוא לה גם ב-REST וגם ב-SQL.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  username_lc text not null unique,
  display_name text not null,
  pass_hash text not null,
  country text not null default 'ISR',
  avatar jsonb not null default '{}'::jsonb,
  favorite_team text,
  public_profile boolean not null default true,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  failed_logins int not null default 0,
  failed_at timestamptz,
  xp int not null default 0,
  coins int not null default 500,
  rating int not null default 1000,
  best_rating int not null default 1000,
  division text not null default 'bronze',
  matches int not null default 0, wins int not null default 0, draws int not null default 0, losses int not null default 0,
  goals_for int not null default 0, goals_against int not null default 0, assists int not null default 0, clean_sheets int not null default 0,
  shots_on_target int not null default 0, tackles int not null default 0, yellow_cards int not null default 0, red_cards int not null default 0,
  pens_scored int not null default 0, pens_missed int not null default 0,
  cur_streak int not null default 0, best_streak int not null default 0,
  day_key date, day_xp int not null default 0, day_coins int not null default 0
);

create table if not exists public.sessions (
  token_hash text primary key,
  account_id uuid not null references public.accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '180 days'
);

create table if not exists public.seasons (
  id int primary key,
  name text not null,
  starts date not null,
  ends date not null
);

create table if not exists public.matches (
  id uuid primary key,
  account_id uuid not null references public.accounts(id) on delete cascade,
  played_at timestamptz not null default now(),
  season_id int references public.seasons(id),
  mode text not null,
  difficulty text not null,
  my_team text not null,
  opp_team text not null,
  my_goals int not null,
  opp_goals int not null,
  result text not null,
  duration_s int not null,
  rating_before int not null,
  rating_after int not null,
  xp_gained int not null,
  coins_gained int not null,
  stats jsonb not null default '{}'::jsonb
);
create index if not exists matches_account_time on public.matches (account_id, played_at desc);
create index if not exists matches_time on public.matches (played_at desc);

create table if not exists public.season_stats (
  account_id uuid not null references public.accounts(id) on delete cascade,
  season_id int not null references public.seasons(id),
  rating int not null default 1000,
  matches int not null default 0, wins int not null default 0, draws int not null default 0, losses int not null default 0,
  xp int not null default 0,
  primary key (account_id, season_id)
);

create table if not exists public.achievement_defs (
  id text primary key, name text not null, description text not null, icon text not null,
  reward_xp int not null default 0, reward_coins int not null default 0, sort int not null default 0
);
create table if not exists public.account_achievements (
  account_id uuid not null references public.accounts(id) on delete cascade,
  achievement_id text not null references public.achievement_defs(id),
  unlocked_at timestamptz not null default now(),
  primary key (account_id, achievement_id)
);
create table if not exists public.mission_claims (
  account_id uuid not null references public.accounts(id) on delete cascade,
  mission_key text not null,
  claimed_at timestamptz not null default now(),
  primary key (account_id, mission_key)
);
create table if not exists public.friendships (
  from_id uuid not null references public.accounts(id) on delete cascade,
  to_id uuid not null references public.accounts(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create table if not exists public.career_saves (
  id text primary key,
  account_id uuid not null references public.accounts(id) on delete cascade,
  mode text not null, club text, player_name text, season int not null default 1,
  data jsonb not null,
  saved_at timestamptz not null default now()
);

-- נעילה: אין גישה ישירה מהדפדפן לאף טבלה
do $$ declare t text; begin
  foreach t in array array['accounts','sessions','seasons','matches','season_stats','achievement_defs','account_achievements','mission_claims','friendships','career_saves'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

insert into public.achievement_defs (id, name, description, icon, reward_xp, reward_coins, sort) values
  ('first_match', 'משחק ראשון', 'שיחקת את המשחק הראשון שלך', '⚽', 50, 100, 1),
  ('first_win', 'ניצחון ראשון', 'ניצחת משחק בפעם הראשונה', '🏆', 100, 200, 2),
  ('wins_10', '10 ניצחונות', 'ניצחת 10 משחקים', '🔟', 200, 400, 3),
  ('wins_50', '50 ניצחונות', 'ניצחת 50 משחקים', '🥈', 500, 1000, 4),
  ('wins_100', '100 ניצחונות', 'ניצחת 100 משחקים', '🥇', 1000, 2500, 5),
  ('streak_10', '10 ברצף', 'ניצחת 10 משחקים ברצף', '🔥', 800, 1500, 6),
  ('cup_champion', 'זוכה הגביע', 'זכית בגביע ניתאי', '🏆', 400, 800, 7),
  ('comeback', 'מהפך', 'ניצחת אחרי שפיגרת', '↩️', 250, 400, 8),
  ('perfect_match', 'משחק מושלם', 'ניצחת בהפרש 3 ומעלה בלי לספוג', '💎', 300, 500, 9),
  ('hat_trick', 'שלושער', 'הבקעת 3 שערים במשחק אחד', '🎩', 150, 250, 10),
  ('goals_25', '25 שערים', 'הבקעת 25 שערים בסך הכול', '⚽', 200, 300, 11),
  ('goals_100', '100 שערים', 'הבקעת 100 שערים בסך הכול', '💯', 600, 1200, 12),
  ('career_10', 'מאמן ותיק', 'שיחקת 10 משחקים בקריירה', '👔', 300, 500, 13),
  ('gold_division', 'ליגת הזהב', 'הגעת לליגת זהב בדירוג', '🟡', 300, 600, 14),
  ('champion_division', 'אלוף', 'הגעת לליגת האלופים בדירוג', '👑', 1500, 3000, 15)
on conflict (id) do update set name = excluded.name, description = excluded.description, icon = excluded.icon, reward_xp = excluded.reward_xp, reward_coins = excluded.reward_coins, sort = excluded.sort;

-- ---------- עזרים ----------
create or replace function public.nitai_level(p_xp int) returns int language sql immutable as $$
  select greatest(1, floor((1 + sqrt(1 + 8.0 * greatest(p_xp, 0) / 250)) / 2)::int)
$$;
create or replace function public.nitai_level_xp(p_level int) returns int language sql immutable as $$
  select (250 * p_level * (p_level - 1) / 2)::int
$$;
create or replace function public.nitai_division_for(p_rating int) returns text language sql immutable as $$
  select case when p_rating >= 1750 then 'champion' when p_rating >= 1600 then 'elite' when p_rating >= 1450 then 'diamond'
              when p_rating >= 1300 then 'platinum' when p_rating >= 1150 then 'gold' when p_rating >= 1000 then 'silver' else 'bronze' end
$$;
create or replace function public.nitai_division_min(p_div text) returns int language sql immutable as $$
  select case p_div when 'champion' then 1750 when 'elite' then 1600 when 'diamond' then 1450 when 'platinum' then 1300
                    when 'gold' then 1150 when 'silver' then 1000 else 0 end
$$;
create or replace function public.nitai_division_rank(p_div text) returns int language sql immutable as $$
  select array_position(array['bronze','silver','gold','platinum','diamond','elite','champion'], p_div)
$$;

-- עונה = רבעון בשנה. נוצרת לבד כשמגיע הזמן.
create or replace function public.nitai_current_season() returns int language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Jerusalem')::date; y int := extract(year from d); q int := extract(quarter from d); sid int := y * 10 + q; s date;
begin
  s := make_date(y, (q - 1) * 3 + 1, 1);
  insert into public.seasons (id, name, starts, ends) values (sid, format('עונה %s • %s', q, y), s, (s + interval '3 months' - interval '1 day')::date) on conflict (id) do nothing;
  return sid;
end $$;

create or replace function public.nitai_auth(p_token text) returns uuid language plpgsql security definer set search_path = public as $$
declare aid uuid;
begin
  if p_token is null or length(p_token) < 32 then raise exception 'not_signed_in'; end if;
  select s.account_id into aid from public.sessions s where s.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and s.expires_at > now();
  if aid is null then raise exception 'not_signed_in'; end if;
  update public.accounts set last_seen = now() where id = aid and last_seen < now() - interval '30 seconds';
  return aid;
end $$;

create or replace function public.nitai_new_session(p_account uuid) returns text language plpgsql security definer set search_path = public as $$
declare tok text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into public.sessions (token_hash, account_id) values (encode(extensions.digest(tok, 'sha256'), 'hex'), p_account);
  delete from public.sessions where account_id = p_account and token_hash not in (select token_hash from public.sessions where account_id = p_account order by created_at desc limit 8);
  return tok;
end $$;

create or replace function public.nitai_profile_json(p_id uuid, p_full boolean) returns jsonb language sql stable security definer set search_path = public as $$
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
    'favorite_mode', (select m.mode from public.matches m where m.account_id = a.id group by m.mode order by count(*) desc limit 1),
    'global_rank', (select count(*) + 1 from public.accounts b where b.rating > a.rating and b.matches > 0),
    'season', (select jsonb_build_object('id', ss.season_id, 'name', se.name, 'ends', se.ends, 'rating', ss.rating, 'matches', ss.matches, 'wins', ss.wins,
                 'rank', (select count(*) + 1 from public.season_stats x where x.season_id = ss.season_id and x.rating > ss.rating))
               from public.season_stats ss join public.seasons se on se.id = ss.season_id where ss.account_id = a.id and ss.season_id = public.nitai_current_season())
  ) from public.accounts a where a.id = p_id
$$;

-- ---------- הרשמה וכניסה ----------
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
    values (u, lower(u), dn, extensions.crypt(pw, extensions.gen_salt('bf', 8)), c, coalesce(p->'avatar', '{}'::jsonb), nullif(p->>'favorite_team', ''))
    returning id into aid;
  perform public.nitai_current_season();
  return jsonb_build_object('token', public.nitai_new_session(aid), 'profile', public.nitai_profile_json(aid, true));
end $$;

create or replace function public.nitai_login(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.accounts;
begin
  select * into a from public.accounts where username_lc = lower(trim(coalesce(p->>'username', '')));
  if a.id is null then raise exception 'bad_login'; end if;
  if a.failed_logins >= 8 and a.failed_at > now() - interval '15 minutes' then raise exception 'locked'; end if;
  if a.pass_hash <> extensions.crypt(coalesce(p->>'password', ''), a.pass_hash) then
    update public.accounts set failed_logins = case when failed_at > now() - interval '15 minutes' then failed_logins + 1 else 1 end, failed_at = now() where id = a.id;
    raise exception 'bad_login';
  end if;
  update public.accounts set failed_logins = 0, last_seen = now() where id = a.id;
  return jsonb_build_object('token', public.nitai_new_session(a.id), 'profile', public.nitai_profile_json(a.id, true));
end $$;

create or replace function public.nitai_logout(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  delete from public.sessions where token_hash = encode(extensions.digest(coalesce(p->>'token', ''), 'sha256'), 'hex');
  return '{"ok":true}'::jsonb;
end $$;

create or replace function public.nitai_me(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token');
begin
  return public.nitai_profile_json(aid, true);
end $$;

create or replace function public.nitai_update_profile(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); dn text := trim(coalesce(p->>'display_name', '')); c text := upper(coalesce(p->>'country', ''));
begin
  update public.accounts set
    display_name = case when length(dn) between 2 and 24 then dn else display_name end,
    country = case when c ~ '^[A-Z]{3}$' then c else country end,
    avatar = case when jsonb_typeof(p->'avatar') = 'object' and length((p->'avatar')::text) < 600 then p->'avatar' else avatar end,
    favorite_team = coalesce(nullif(left(p->>'favorite_team', 40), ''), favorite_team),
    public_profile = coalesce((p->>'public_profile')::boolean, public_profile)
  where id = aid;
  if p ? 'new_password' then
    if length(p->>'new_password') < 6 then raise exception 'bad_password'; end if;
    if not exists (select 1 from public.accounts where id = aid and pass_hash = extensions.crypt(coalesce(p->>'password', ''), pass_hash)) then raise exception 'bad_login'; end if;
    update public.accounts set pass_hash = extensions.crypt(p->>'new_password', extensions.gen_salt('bf', 8)) where id = aid;
  end if;
  return public.nitai_profile_json(aid, true);
end $$;

-- ---------- משימות ----------
-- אתגר יומי לפי היום בשנה, ושני אתגרים שבועיים
create or replace function public.nitai_daily_kind(d date) returns int language sql immutable as $$ select (extract(doy from d)::int * 7 + extract(year from d)::int) % 5 $$;
create or replace function public.nitai_missions_for(aid uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Jerusalem')::date; k int := public.nitai_daily_kind(d);
        wk text := to_char(d, 'IYYY-IW'); ws timestamptz := date_trunc('week', now() at time zone 'Asia/Jerusalem') at time zone 'Asia/Jerusalem';
        ww int; wp int;
begin
  select count(*) filter (where result = 'W'), count(*) into ww, wp from public.matches where account_id = aid and played_at >= ws;
  return jsonb_build_object(
    'daily', jsonb_build_object('key', 'd:' || d, 'kind', k, 'text', (array['נצח משחק אחד','הבקע 3 שערים במשחק','נצח בלי לספוג שער','נצח בהפרש של 2 שערים לפחות','נצח קבוצה חזקה משלך'])[k + 1],
                                'reward_xp', 150, 'reward_coins', 300, 'done', exists (select 1 from public.mission_claims where account_id = aid and mission_key = 'd:' || d)),
    'weekly', jsonb_build_array(
      jsonb_build_object('key', 'w5:' || wk, 'text', 'נצח 5 משחקים השבוע', 'progress', least(ww, 5), 'goal', 5, 'reward_xp', 400, 'reward_coins', 800, 'done', exists (select 1 from public.mission_claims where account_id = aid and mission_key = 'w5:' || wk)),
      jsonb_build_object('key', 'p10:' || wk, 'text', 'שחק 10 משחקים השבוע', 'progress', least(wp, 10), 'goal', 10, 'reward_xp', 300, 'reward_coins', 500, 'done', exists (select 1 from public.mission_claims where account_id = aid and mission_key = 'p10:' || wk)))
  );
end $$;
create or replace function public.nitai_missions(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin return public.nitai_missions_for(public.nitai_auth(p->>'token')); end $$;

-- ---------- רישום משחק: כל החישובים כאן, בצד השרת ----------
create or replace function public.nitai_record_match(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  aid uuid := public.nitai_auth(p->>'token');
  a public.accounts;
  mid uuid; v_mode text := coalesce(p->>'mode', ''); diff text := coalesce(p->>'difficulty', 'medium');
  mg int; og int; dur int; ms numeric; os numeric; st jsonb := coalesce(p->'stats', '{}'::jsonb);
  res text; score numeric; opp_rating numeric; expct numeric; k int; delta int := 0; rated boolean;
  v_xp int; v_coins int; d date := (now() at time zone 'Asia/Jerusalem')::date; sid int := public.nitai_current_season();
  lvl_before int; new_div text; got jsonb := '[]'::jsonb; missions_done jsonb := '[]'::jsonb; r record; m jsonb; pens jsonb := p->'pens';
  bonus_xp int := 0; bonus_coins int := 0; promoted boolean := false; demoted boolean := false;
begin
  begin mid := (p->>'match_id')::uuid; exception when others then raise exception 'bad_match'; end;
  if mid is null then raise exception 'bad_match'; end if;
  if exists (select 1 from public.matches where id = mid) then raise exception 'duplicate_match'; end if;
  if v_mode not in ('quick', 'career', 'cup', 'training', 'ultimate') then raise exception 'bad_mode'; end if;
  if diff not in ('beginner', 'amateur', 'easy', 'medium', 'hard', 'legendary') then diff := 'medium'; end if;
  mg := (p->>'my_goals')::int; og := (p->>'opp_goals')::int; dur := coalesce((p->>'duration_s')::int, 0);
  if mg is null or og is null or mg < 0 or og < 0 or mg > 25 or og > 25 then raise exception 'bad_score'; end if;
  if dur < 60 or dur > 7200 then raise exception 'too_short'; end if;
  select * into a from public.accounts where id = aid for update;
  if exists (select 1 from public.matches where account_id = aid and played_at > now() - make_interval(secs => greatest(45, least(dur, 120)) * 0.5)) then raise exception 'too_fast'; end if;
  ms := least(99, greatest(30, coalesce((p->>'my_strength')::numeric, 70))); os := least(99, greatest(30, coalesce((p->>'opp_strength')::numeric, 70)));

  -- תוצאה, כולל פנדלים בנוקאאוט
  if mg > og then res := 'W'; score := 1;
  elsif mg < og then res := 'L'; score := 0;
  elsif jsonb_typeof(pens) = 'array' and (pens->>0)::int <> (pens->>1)::int then
    if (pens->>0)::int > (pens->>1)::int then res := 'W'; score := 0.75; else res := 'L'; score := 0.25; end if;
  else res := 'D'; score := 0.5; end if;

  -- דירוג בשיטת אלו מול רמת היריב: רמת הקושי ועוצמת הקבוצות
  rated := v_mode <> 'training';
  if rated then
    opp_rating := (case diff when 'beginner' then 650 when 'amateur' then 800 when 'easy' then 950 when 'medium' then 1150 when 'hard' then 1400 else 1650 end) + (os - ms) * 12;
    expct := 1 / (1 + power(10, (opp_rating - a.rating) / 400.0));
    k := case when a.matches < 20 then 40 else 28 end;
    delta := round(k * (score - expct));
  end if;

  -- נקודות ניסיון ומטבעות, עם תקרה יומית כדי שאי אפשר לצבור בלי סוף
  v_xp := 20 + case res when 'W' then 60 else 0 end + case when res = 'D' then 25 else 0 end + least(mg, 5) * 5 + case when og = 0 and res = 'W' then 10 else 0 end;
  v_coins := case res when 'W' then 150 when 'D' then 70 else 30 end;
  if v_mode = 'training' then v_xp := v_xp / 3; v_coins := v_coins / 3; end if;
  if a.day_key is distinct from d then a.day_xp := 0; a.day_coins := 0; end if;
  v_xp := greatest(0, least(v_xp, 2500 - a.day_xp)); v_coins := greatest(0, least(v_coins, 3000 - a.day_coins));
  lvl_before := public.nitai_level(a.xp);

  insert into public.matches (id, account_id, season_id, mode, difficulty, my_team, opp_team, my_goals, opp_goals, result, duration_s, rating_before, rating_after, xp_gained, coins_gained, stats)
    values (mid, aid, sid, v_mode, diff, left(coalesce(p->>'my_team', ''), 40), left(coalesce(p->>'opp_team', ''), 40), mg, og, res, dur, a.rating, a.rating + delta, v_xp, v_coins,
            jsonb_strip_nulls(jsonb_build_object('possession', least(100, greatest(0, (st->>'possession')::int)), 'pass_acc', least(100, greatest(0, (st->>'pass_acc')::int)),
              'shots', least(60, greatest(0, (st->>'shots')::int)), 'on_target', least(40, greatest(0, (st->>'on_target')::int)), 'passes', least(800, greatest(0, (st->>'passes')::int)),
              'tackles', least(80, greatest(0, (st->>'tackles')::int)), 'saves', least(40, greatest(0, (st->>'saves')::int)), 'assists', least(mg, greatest(0, (st->>'assists')::int)),
              'opp_shots', least(60, greatest(0, (st->>'opp_shots')::int)), 'opp_on_target', least(40, greatest(0, (st->>'opp_on_target')::int)),
              'pens', case when jsonb_typeof(pens) = 'array' then pens end, 'home', (st->>'home')::boolean, 'comeback', (st->>'comeback')::boolean, 'cup_won', (st->>'cup_won')::boolean,
              'cup_round', (st->>'cup_round')::int, 'my_strength', ms, 'opp_strength', os)));

  update public.accounts set
    xp = accounts.xp + v_xp, coins = accounts.coins + v_coins, day_key = d, day_xp = a.day_xp + v_xp, day_coins = a.day_coins + v_coins,
    rating = greatest(100, rating + delta), best_rating = greatest(best_rating, rating + delta),
    matches = matches + 1, wins = wins + (res = 'W')::int, draws = draws + (res = 'D')::int, losses = losses + (res = 'L')::int,
    goals_for = goals_for + mg, goals_against = goals_against + og, clean_sheets = clean_sheets + (og = 0)::int,
    assists = assists + least(mg, greatest(0, coalesce((st->>'assists')::int, 0))),
    shots_on_target = shots_on_target + least(40, greatest(0, coalesce((st->>'on_target')::int, 0))),
    tackles = tackles + least(80, greatest(0, coalesce((st->>'tackles')::int, 0))),
    pens_scored = pens_scored + least(10, greatest(0, coalesce((st->>'pens_scored')::int, 0))),
    pens_missed = pens_missed + least(10, greatest(0, coalesce((st->>'pens_missed')::int, 0))),
    cur_streak = case when res = 'W' then cur_streak + 1 else 0 end,
    best_streak = greatest(best_streak, case when res = 'W' then cur_streak + 1 else 0 end)
  where id = aid returning * into a;

  insert into public.season_stats (account_id, season_id, rating, matches, wins, draws, losses, xp)
    values (aid, sid, 1000 + delta, 1, (res = 'W')::int, (res = 'D')::int, (res = 'L')::int, v_xp)
    on conflict (account_id, season_id) do update set rating = greatest(100, season_stats.rating + delta), matches = season_stats.matches + 1,
      wins = season_stats.wins + (res = 'W')::int, draws = season_stats.draws + (res = 'D')::int, losses = season_stats.losses + (res = 'L')::int, xp = season_stats.xp + excluded.xp;

  -- ליגת דירוג: עלייה מיד, ירידה רק 30 נקודות מתחת לרף, כדי שלא יקפצו הלוך וחזור
  new_div := public.nitai_division_for(a.rating);
  if public.nitai_division_rank(new_div) > public.nitai_division_rank(a.division) then promoted := true;
  elsif public.nitai_division_rank(new_div) < public.nitai_division_rank(a.division) and a.rating < public.nitai_division_min(a.division) - 30 then demoted := true;
  else new_div := a.division; end if;
  update public.accounts set division = new_div where id = aid;

  -- הישגים
  for r in select d2.* from public.achievement_defs d2 where not exists (select 1 from public.account_achievements x where x.account_id = aid and x.achievement_id = d2.id) loop
    if (r.id = 'first_match')
      or (r.id = 'first_win' and a.wins >= 1) or (r.id = 'wins_10' and a.wins >= 10) or (r.id = 'wins_50' and a.wins >= 50) or (r.id = 'wins_100' and a.wins >= 100)
      or (r.id = 'streak_10' and a.cur_streak >= 10) or (r.id = 'cup_champion' and v_mode = 'cup' and res = 'W' and coalesce((st->>'cup_won')::boolean, false))
      or (r.id = 'comeback' and res = 'W' and coalesce((st->>'comeback')::boolean, false)) or (r.id = 'perfect_match' and res = 'W' and og = 0 and mg - og >= 3)
      or (r.id = 'hat_trick' and mg >= 3) or (r.id = 'goals_25' and a.goals_for >= 25) or (r.id = 'goals_100' and a.goals_for >= 100)
      or (r.id = 'career_10' and (select count(*) from public.matches where account_id = aid and matches.mode = 'career') >= 10)
      or (r.id = 'gold_division' and public.nitai_division_rank(new_div) >= 3) or (r.id = 'champion_division' and new_div = 'champion') then
      insert into public.account_achievements (account_id, achievement_id) values (aid, r.id);
      bonus_xp := bonus_xp + r.reward_xp; bonus_coins := bonus_coins + r.reward_coins;
      got := got || jsonb_build_object('id', r.id, 'name', r.name, 'icon', r.icon, 'reward_xp', r.reward_xp, 'reward_coins', r.reward_coins);
    end if;
  end loop;

  -- משימות יומיות ושבועיות
  if v_mode <> 'training' then
    m := public.nitai_missions_for(aid);
    if not (m->'daily'->>'done')::boolean and res = 'W' and (
         (m->'daily'->>'kind')::int = 0 or ((m->'daily'->>'kind')::int = 1 and mg >= 3) or ((m->'daily'->>'kind')::int = 2 and og = 0)
         or ((m->'daily'->>'kind')::int = 3 and mg - og >= 2) or ((m->'daily'->>'kind')::int = 4 and os > ms)) then
      insert into public.mission_claims (account_id, mission_key) values (aid, m->'daily'->>'key') on conflict do nothing;
      if found then bonus_xp := bonus_xp + 150; bonus_coins := bonus_coins + 300; missions_done := missions_done || jsonb_build_object('text', m->'daily'->>'text', 'reward_xp', 150, 'reward_coins', 300); end if;
    end if;
    for r in select * from jsonb_array_elements(m->'weekly') as w(v) loop
      if not (r.v->>'done')::boolean and (r.v->>'progress')::int >= (r.v->>'goal')::int then
        insert into public.mission_claims (account_id, mission_key) values (aid, r.v->>'key') on conflict do nothing;
        if found then bonus_xp := bonus_xp + (r.v->>'reward_xp')::int; bonus_coins := bonus_coins + (r.v->>'reward_coins')::int; missions_done := missions_done || jsonb_build_object('text', r.v->>'text', 'reward_xp', (r.v->>'reward_xp')::int, 'reward_coins', (r.v->>'reward_coins')::int); end if;
      end if;
    end loop;
  end if;
  if bonus_xp > 0 or bonus_coins > 0 then update public.accounts set xp = accounts.xp + bonus_xp, coins = accounts.coins + bonus_coins where id = aid; end if;

  return jsonb_build_object('result', res, 'xp', v_xp + bonus_xp, 'coins', v_coins + bonus_coins, 'rating_delta', delta, 'rated', rated,
    'achievements', got, 'missions', missions_done, 'promoted', promoted, 'demoted', demoted, 'division', new_div,
    'level_up', case when public.nitai_level(a.xp + bonus_xp) > lvl_before then public.nitai_level(a.xp + bonus_xp) else 0 end,
    'profile', public.nitai_profile_json(aid, true));
end $$;

-- ---------- היסטוריה, הישגים, דירוג ----------
create or replace function public.nitai_history(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); lim int := least(200, greatest(1, coalesce((p->>'limit')::int, 50))); off int := greatest(0, coalesce((p->>'offset')::int, 0));
begin
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.played_at desc) from (
    select id, played_at, season_id, mode, difficulty, my_team, opp_team, my_goals, opp_goals, result, duration_s, rating_before, rating_after, xp_gained, coins_gained, stats
    from public.matches where account_id = aid order by played_at desc limit lim offset off) x), '[]'::jsonb);
end $$;

create or replace function public.nitai_achievements(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token');
begin
  return (select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'description', d.description, 'icon', d.icon, 'reward_xp', d.reward_xp, 'reward_coins', d.reward_coins, 'unlocked_at', x.unlocked_at) order by d.sort)
          from public.achievement_defs d left join public.account_achievements x on x.achievement_id = d.id and x.account_id = aid);
end $$;

create or replace function public.nitai_leaderboard(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare kind text := coalesce(p->>'kind', 'global'); aid uuid; lim int := least(100, greatest(5, coalesce((p->>'limit')::int, 50)));
        c text := upper(coalesce(p->>'country', '')); md text := coalesce(p->>'mode', 'quick'); since timestamptz; sid int := public.nitai_current_season();
begin
  if p ? 'token' and length(coalesce(p->>'token', '')) >= 32 then aid := public.nitai_auth(p->>'token'); end if;
  if kind = 'friends' and aid is null then raise exception 'not_signed_in'; end if;
  if kind in ('weekly', 'monthly', 'mode') then
    since := case kind when 'weekly' then date_trunc('week', now()) when 'monthly' then date_trunc('month', now()) else '-infinity'::timestamptz end;
    return coalesce((select jsonb_agg(row_to_json(t)) from (
      select row_number() over (order by sum(m.rating_after - m.rating_before) desc, count(*) filter (where m.result = 'W') desc) as position,
             a.username, a.display_name, a.avatar, a.country, public.nitai_level(a.xp) as level, a.division, a.rating,
             sum(m.rating_after - m.rating_before)::int as points, count(*)::int as matches, (count(*) filter (where m.result = 'W'))::int as wins,
             round(100.0 * count(*) filter (where m.result = 'W') / count(*), 1) as win_pct, a.id = aid as me
      from public.matches m join public.accounts a on a.id = m.account_id
      where m.played_at >= since and (kind <> 'mode' or m.mode = md) and m.mode <> 'training'
      group by a.id order by points desc, wins desc limit lim) t), '[]'::jsonb);
  elsif kind = 'season' then
    return coalesce((select jsonb_agg(row_to_json(t)) from (
      select row_number() over (order by s.rating desc, s.wins desc) as position, a.username, a.display_name, a.avatar, a.country, public.nitai_level(a.xp) as level, a.division,
             s.rating, s.rating - 1000 as points, s.matches, s.wins, case when s.matches > 0 then round(100.0 * s.wins / s.matches, 1) else 0 end as win_pct, a.id = aid as me
      from public.season_stats s join public.accounts a on a.id = s.account_id
      where s.season_id = coalesce((p->>'season')::int, sid) and s.matches > 0 order by s.rating desc, s.wins desc limit lim) t), '[]'::jsonb);
  else
    return coalesce((select jsonb_agg(row_to_json(t)) from (
      select row_number() over (order by a.rating desc, a.wins desc) as position, a.username, a.display_name, a.avatar, a.country, public.nitai_level(a.xp) as level, a.division,
             a.rating, a.rating - 1000 as points, a.matches, a.wins, case when a.matches > 0 then round(100.0 * a.wins / a.matches, 1) else 0 end as win_pct, a.id = aid as me
      from public.accounts a
      where a.matches > 0
        and (kind <> 'country' or a.country = coalesce(nullif(c, ''), (select country from public.accounts where id = aid), 'ISR'))
        and (kind <> 'friends' or a.id = aid or exists (select 1 from public.friendships f where f.status = 'accepted' and ((f.from_id = aid and f.to_id = a.id) or (f.to_id = aid and f.from_id = a.id))))
      order by a.rating desc, a.wins desc limit lim) t), '[]'::jsonb);
  end if;
end $$;

create or replace function public.nitai_seasons(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); cur int := public.nitai_current_season();
begin
  return jsonb_build_object('current', (select to_jsonb(s) from public.seasons s where s.id = cur),
    'history', coalesce((select jsonb_agg(jsonb_build_object('id', se.id, 'name', se.name, 'starts', se.starts, 'ends', se.ends, 'rating', ss.rating, 'matches', ss.matches, 'wins', ss.wins,
        'final_rank', (select count(*) + 1 from public.season_stats x where x.season_id = ss.season_id and x.rating > ss.rating), 'division', public.nitai_division_for(ss.rating)) order by se.id desc)
      from public.season_stats ss join public.seasons se on se.id = ss.season_id where ss.account_id = aid), '[]'::jsonb));
end $$;

-- ---------- חברים ----------
create or replace function public.nitai_friend_request(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); oid uuid;
begin
  select id into oid from public.accounts where username_lc = lower(trim(coalesce(p->>'username', '')));
  if oid is null then raise exception 'no_such_user'; end if;
  if oid = aid then raise exception 'self'; end if;
  if exists (select 1 from public.friendships where from_id = oid and to_id = aid) then
    update public.friendships set status = 'accepted' where from_id = oid and to_id = aid;
    return '{"status":"accepted"}'::jsonb;
  end if;
  if (select count(*) from public.friendships where from_id = aid and status = 'pending') >= 30 then raise exception 'too_many'; end if;
  insert into public.friendships (from_id, to_id) values (aid, oid) on conflict do nothing;
  return '{"status":"pending"}'::jsonb;
end $$;

create or replace function public.nitai_friend_respond(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); oid uuid;
begin
  select id into oid from public.accounts where username_lc = lower(trim(coalesce(p->>'username', '')));
  if oid is null then raise exception 'no_such_user'; end if;
  if coalesce((p->>'accept')::boolean, false) then update public.friendships set status = 'accepted' where from_id = oid and to_id = aid;
  else delete from public.friendships where (from_id = oid and to_id = aid) or (from_id = aid and to_id = oid); end if;
  return '{"ok":true}'::jsonb;
end $$;

create or replace function public.nitai_friends(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token');
begin
  return coalesce((select jsonb_agg(jsonb_build_object('username', a.username, 'display_name', a.display_name, 'avatar', a.avatar, 'country', a.country,
      'level', public.nitai_level(a.xp), 'rating', a.rating, 'division', a.division, 'matches', a.matches, 'wins', a.wins, 'draws', a.draws, 'losses', a.losses,
      'win_pct', case when a.matches > 0 then round(100.0 * a.wins / a.matches, 1) else 0 end, 'goals_for', a.goals_for, 'best_streak', a.best_streak,
      'online', a.last_seen > now() - interval '5 minutes', 'status', f.status, 'incoming', f.to_id = aid,
      'achievements', (select count(*) from public.account_achievements x where x.account_id = a.id)) order by (a.last_seen > now() - interval '5 minutes') desc, a.rating desc)
    from public.friendships f join public.accounts a on a.id = case when f.from_id = aid then f.to_id else f.from_id end
    where f.from_id = aid or f.to_id = aid), '[]'::jsonb);
end $$;

create or replace function public.nitai_public_profile(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid; oid uuid; pub boolean; fr boolean;
begin
  if length(coalesce(p->>'token', '')) >= 32 then aid := public.nitai_auth(p->>'token'); end if;
  select id, public_profile into oid, pub from public.accounts where username_lc = lower(trim(coalesce(p->>'username', '')));
  if oid is null then raise exception 'no_such_user'; end if;
  fr := oid = aid or exists (select 1 from public.friendships f where f.status = 'accepted' and ((f.from_id = aid and f.to_id = oid) or (f.to_id = aid and f.from_id = oid)));
  if not pub and not fr then
    return (select jsonb_build_object('username', username, 'display_name', display_name, 'avatar', avatar, 'country', country, 'level', public.nitai_level(xp), 'division', division, 'private', true) from public.accounts where id = oid);
  end if;
  return public.nitai_profile_json(oid, false) || jsonb_build_object('achievements', (select coalesce(jsonb_agg(jsonb_build_object('icon', d.icon, 'name', d.name, 'unlocked_at', x.unlocked_at) order by x.unlocked_at desc), '[]'::jsonb)
    from public.account_achievements x join public.achievement_defs d on d.id = x.achievement_id where x.account_id = oid),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('my_team', my_team, 'opp_team', opp_team, 'my_goals', my_goals, 'opp_goals', opp_goals, 'result', result, 'played_at', played_at, 'mode', mode) order by played_at desc), '[]'::jsonb)
      from (select * from public.matches where account_id = oid order by played_at desc limit 10) z));
end $$;

-- ---------- שמירות קריירה בחשבון ----------
create or replace function public.nitai_save_career(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token'); sid text := left(coalesce(p->>'id', ''), 80);
begin
  if length(sid) < 4 then raise exception 'bad_save'; end if;
  if jsonb_typeof(p->'data') <> 'object' or length((p->'data')::text) > 4000000 then raise exception 'bad_save'; end if;
  if exists (select 1 from public.career_saves where id = sid and account_id <> aid) then raise exception 'not_yours'; end if;
  if (select count(*) from public.career_saves where account_id = aid and id <> sid) >= 20 then raise exception 'too_many_saves'; end if;
  insert into public.career_saves (id, account_id, mode, club, player_name, season, data)
    values (sid, aid, left(coalesce(p->>'mode', 'manager'), 20), left(p->>'club', 60), left(p->>'player_name', 60), coalesce((p->>'season')::int, 1), p->'data')
    on conflict (id) do update set mode = excluded.mode, club = excluded.club, player_name = excluded.player_name, season = excluded.season, data = excluded.data, saved_at = now();
  return jsonb_build_object('ok', true, 'saved_at', now());
end $$;
create or replace function public.nitai_list_saves(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token');
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'mode', mode, 'club', club, 'player_name', player_name, 'season', season, 'saved_at', saved_at) order by saved_at desc)
    from public.career_saves where account_id = aid), '[]'::jsonb);
end $$;
create or replace function public.nitai_load_save(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token');
begin
  return (select jsonb_build_object('id', id, 'data', data, 'saved_at', saved_at) from public.career_saves where account_id = aid and id = p->>'id');
end $$;
create or replace function public.nitai_delete_save(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid := public.nitai_auth(p->>'token');
begin
  delete from public.career_saves where account_id = aid and id = p->>'id';
  return '{"ok":true}'::jsonb;
end $$;

-- הרשאות: רק הפונקציות הציבוריות פתוחות לדפדפן. העזרים הפנימיים סגורים.
do $$ declare f text; begin
  foreach f in array array['nitai_register','nitai_login','nitai_logout','nitai_me','nitai_update_profile','nitai_missions','nitai_record_match','nitai_history',
                           'nitai_achievements','nitai_leaderboard','nitai_seasons','nitai_friend_request','nitai_friend_respond','nitai_friends','nitai_public_profile',
                           'nitai_save_career','nitai_list_saves','nitai_load_save','nitai_delete_save'] loop
    execute format('revoke all on function public.%I(jsonb) from public', f);
    execute format('grant execute on function public.%I(jsonb) to anon, authenticated', f);
  end loop;
end $$;
revoke all on function public.nitai_auth(text) from public, anon, authenticated;
revoke all on function public.nitai_new_session(uuid) from public, anon, authenticated;
revoke all on function public.nitai_profile_json(uuid, boolean) from public, anon, authenticated;
revoke all on function public.nitai_missions_for(uuid) from public, anon, authenticated;
revoke all on function public.nitai_current_season() from public, anon, authenticated;
