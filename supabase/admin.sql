-- ניהול משתמשים: אישור חשבונות חדשים, חסימה ומחיקה.
-- כל החשבונות שקיימים כבר מאושרים, כך שאף אחד לא ננעל בחוץ.
-- חשבון חדש ממתין לאישור רק כשיש לפחות מנהל אחד.
alter table public.accounts add column if not exists status text not null default 'approved';
alter table public.accounts add column if not exists is_admin boolean not null default false;
alter table public.accounts add column if not exists status_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'accounts_status_check') then
    alter table public.accounts add constraint accounts_status_check check (status in ('approved', 'pending', 'blocked'));
  end if;
end $$;
update public.accounts set status = 'approved' where status is null;

-- בדיקת חיבור: חשבון שממתין או חסום לא יכול להשתמש בחיבור
create or replace function public.nitai_auth(p_token text)
 returns uuid language plpgsql security definer set search_path to 'public'
as $function$
declare aid uuid; th text; st text;
begin
  if p_token is null or length(p_token) < 32 then raise exception 'not_signed_in'; end if;
  th := encode(extensions.digest(p_token, 'sha256'), 'hex');
  select s.account_id into aid from public.sessions s where s.token_hash = th and s.expires_at > now();
  if aid is null then raise exception 'not_signed_in'; end if;
  select a.status into st from public.accounts a where a.id = aid;
  if st = 'blocked' then delete from public.sessions where account_id = aid; raise exception 'blocked'; end if;
  if st = 'pending' then raise exception 'pending'; end if;
  update public.accounts set last_seen = now() where id = aid and last_seen < now() - interval '30 seconds';
  update public.sessions set last_used = now() where token_hash = th and last_used < now() - interval '60 seconds';
  return aid;
end $function$;

create or replace function public.nitai_profile_me(p_id uuid)
 returns jsonb language sql volatile security definer set search_path to 'public'
as $function$
  select public.nitai_profile_json(p_id, true) || jsonb_build_object('is_admin', a.is_admin,
    'pending_count', case when a.is_admin then (select count(*) from public.accounts x where x.status = 'pending') else 0 end)
  from public.accounts a where a.id = p_id
$function$;

create or replace function public.nitai_me(p jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare aid uuid := public.nitai_auth(p->>'token');
begin return public.nitai_profile_me(aid); end $function$;

create or replace function public.nitai_register(p jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare u text := trim(coalesce(p->>'username', '')); pw text := coalesce(p->>'password', ''); dn text := trim(coalesce(p->>'display_name', p->>'username', ''));
        c text := upper(coalesce(nullif(p->>'country', ''), 'ISR')); aid uuid;
        st text := case when exists (select 1 from public.accounts where is_admin) then 'pending' else 'approved' end;
begin
  if u !~ '^[A-Za-z0-9_א-ת]{3,16}$' then raise exception 'bad_username'; end if;
  if length(pw) < 6 or length(pw) > 72 then raise exception 'bad_password'; end if;
  if length(dn) < 2 or length(dn) > 24 then dn := u; end if;
  if c !~ '^[A-Z]{3}$' then c := 'ISR'; end if;
  if exists (select 1 from public.accounts where username_lc = lower(u)) then raise exception 'username_taken'; end if;
  if st = 'pending' and (select count(*) from public.accounts where status = 'pending') >= 200 then raise exception 'too_many'; end if;
  insert into public.accounts (username, username_lc, display_name, pass_hash, country, avatar, favorite_team, status, status_at)
    values (u, lower(u), dn, extensions.crypt(pw, extensions.gen_salt('bf', 8)), c,
            case when jsonb_typeof(p->'avatar') = 'object' and length((p->'avatar')::text) < 600 then p->'avatar' else '{}'::jsonb end, nullif(left(p->>'favorite_team', 40), ''), st, now())
    returning id into aid;
  perform public.nitai_current_season();
  if st = 'pending' then return jsonb_build_object('pending', true, 'username', u); end if;
  return jsonb_build_object('token', public.nitai_new_session(aid, p->>'device'), 'profile', public.nitai_profile_me(aid));
end $function$;

create or replace function public.nitai_login(p jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare a public.accounts;
begin
  select * into a from public.accounts where username_lc = lower(trim(coalesce(p->>'username', '')));
  if a.id is null then raise exception 'bad_login'; end if;
  if a.failed_logins >= 8 and a.failed_at > now() - interval '15 minutes' then raise exception 'locked'; end if;
  if a.pass_hash <> extensions.crypt(coalesce(p->>'password', ''), a.pass_hash) then
    update public.accounts set failed_logins = case when failed_at > now() - interval '15 minutes' then failed_logins + 1 else 1 end, failed_at = now() where id = a.id;
    return jsonb_build_object('error', 'bad_login');
  end if;
  -- הסטטוס נבדק רק אחרי סיסמה נכונה, כדי לא לגלות לזרים אילו שמות קיימים
  if a.status = 'pending' then return jsonb_build_object('error', 'pending'); end if;
  if a.status = 'blocked' then return jsonb_build_object('error', 'blocked'); end if;
  if a.totp_enabled then
    if coalesce(p->>'code', '') = '' then return jsonb_build_object('need_code', true); end if;
    if not public.nitai_totp_ok(a.totp_secret, p->>'code') then
      update public.accounts set failed_logins = case when failed_at > now() - interval '15 minutes' then failed_logins + 1 else 1 end, failed_at = now() where id = a.id;
      return jsonb_build_object('error', 'bad_code', 'need_code', true);
    end if;
  end if;
  update public.accounts set failed_logins = 0, last_seen = now() where id = a.id;
  return jsonb_build_object('token', public.nitai_new_session(a.id, p->>'device'), 'profile', public.nitai_profile_me(a.id));
end $function$;

-- רק מנהל
create or replace function public.nitai_admin_auth(p_token text)
 returns uuid language plpgsql security definer set search_path to 'public'
as $function$
declare aid uuid := public.nitai_auth(p_token);
begin
  if not exists (select 1 from public.accounts where id = aid and is_admin) then raise exception 'not_admin'; end if;
  return aid;
end $function$;

create or replace function public.nitai_admin_users(p jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare aid uuid := public.nitai_admin_auth(p->>'token');
begin
  return coalesce((select jsonb_agg(row_to_json(t)) from (
    select a.id, a.username, a.display_name, a.avatar, a.country, a.status, a.is_admin, a.created_at, a.last_seen, a.status_at,
           a.matches, a.wins, a.rating, public.nitai_level(a.xp) as level, a.id = aid as me,
           a.last_seen > now() - interval '5 minutes' as online
    from public.accounts a
    order by case a.status when 'pending' then 0 when 'blocked' then 2 else 1 end, a.created_at desc
    limit 500) t), '[]'::jsonb);
end $function$;

create or replace function public.nitai_admin_set(p jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare aid uuid := public.nitai_admin_auth(p->>'token'); tid uuid; act text := coalesce(p->>'action', ''); t public.accounts;
begin
  begin tid := (p->>'id')::uuid; exception when others then raise exception 'no_such_user'; end;
  select * into t from public.accounts where id = tid;
  if t.id is null then raise exception 'no_such_user'; end if;
  if t.id = aid then raise exception 'self'; end if;
  if t.is_admin then raise exception 'is_admin'; end if;
  if act = 'approve' or act = 'unblock' then
    update public.accounts set status = 'approved', status_at = now(), failed_logins = 0 where id = tid;
  elsif act = 'block' then
    update public.accounts set status = 'blocked', status_at = now() where id = tid;
    delete from public.sessions where account_id = tid;
  elsif act = 'delete' then
    if coalesce(p->>'confirm', '') <> t.username then raise exception 'confirm_needed'; end if;
    delete from public.accounts where id = tid;
    return jsonb_build_object('deleted', true);
  else raise exception 'bad_action';
  end if;
  return jsonb_build_object('ok', true, 'status', (select status from public.accounts where id = tid));
end $function$;

revoke all on function public.nitai_profile_me(uuid) from public, anon, authenticated;
revoke all on function public.nitai_admin_auth(text) from public, anon, authenticated;
grant execute on function public.nitai_admin_users(jsonb) to anon, authenticated;
grant execute on function public.nitai_admin_set(jsonb) to anon, authenticated;
