-- 0067: platform operator role + municipality subscriptions + AI token metering. Additive only: existing municipalities stay
-- 'active', with no end date and no quota (unlimited), so nothing changes until an owner/operator sets limits.

create table if not exists public.platform_operator (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text, added_by uuid, created_at timestamptz not null default now());
alter table public.platform_operator enable row level security;
revoke all on public.platform_operator from public, anon, authenticated;

alter table public.municipality
  add column if not exists subscription_status text not null default 'active' check (subscription_status in ('trial','active','suspended')),
  add column if not exists subscription_start date,
  add column if not exists subscription_end date,
  add column if not exists token_quota bigint check (token_quota is null or token_quota >= 0),
  add column if not exists subscription_note text check (subscription_note is null or char_length(subscription_note) <= 500);

create table if not exists public.ai_usage (
  municipality_id uuid not null references public.municipality(id) on delete cascade,
  month date not null, tokens_in bigint not null default 0, tokens_out bigint not null default 0, calls integer not null default 0,
  primary key (municipality_id, month));
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from public, anon, authenticated;

create or replace function public.is_platform_operator() returns boolean language sql stable security definer set search_path to 'public' as
$$ select exists (select 1 from public.platform_operator where user_id = auth.uid()) $$;
create or replace function public.has_platform_access() returns boolean language sql stable security definer set search_path to 'public' as
$$ select public.is_platform_owner() or public.is_platform_operator() $$;

-- owner only: manage operators
create or replace function public.owner_add_operator(p_email text, p_name text) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare uid uuid; em text := lower(btrim(coalesce(p_email,'')));
begin
  if auth.uid() is null or not public.is_platform_owner() then raise exception 'forbidden' using errcode='42501'; end if;
  select id into uid from auth.users where lower(email) = em;
  if uid is null then raise exception 'no_such_user' using errcode='22023'; end if;
  insert into public.platform_operator(user_id, display_name, added_by) values (uid, nullif(left(btrim(coalesce(p_name,'')),120),''), auth.uid()) on conflict (user_id) do nothing;
  insert into public.audit_event(actor, action, entity, entity_id, detail) values (auth.uid(),'operator.added','platform_operator',uid::text,jsonb_build_object('email',em));
  return uid;
end $$;
create or replace function public.owner_remove_operator(p_user uuid) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not public.is_platform_owner() then raise exception 'forbidden' using errcode='42501'; end if;
  delete from public.platform_operator where user_id = p_user;
  insert into public.audit_event(actor, action, entity, entity_id) values (auth.uid(),'operator.removed','platform_operator',p_user::text);
end $$;
create or replace function public.owner_list_operators() returns table (user_id uuid, email text, display_name text, created_at timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not public.is_platform_owner() then raise exception 'forbidden' using errcode='42501'; end if;
  return query select o.user_id, u.email::text, o.display_name, o.created_at from public.platform_operator o join auth.users u on u.id = o.user_id order by o.created_at;
end $$;

-- owner or operator: municipalities, subscriptions, usage
create or replace function public.op_list_subscriptions() returns table (
  id uuid, slug text, name_ar text, is_demo boolean, status text, sub_start date, sub_end date, token_quota bigint, note text,
  used_tokens bigint, calls integer, staff_count bigint, created_at timestamptz, state text)
language plpgsql stable security definer set search_path to 'public' as $$
declare m date := date_trunc('month', now() at time zone 'Asia/Beirut')::date; t date := (now() at time zone 'Asia/Beirut')::date;
begin
  if auth.uid() is null or not public.has_platform_access() then raise exception 'forbidden' using errcode='42501'; end if;
  return query select mu.id, mu.slug, mu.name_ar, mu.is_demo, mu.subscription_status, mu.subscription_start, mu.subscription_end, mu.token_quota, mu.subscription_note,
    coalesce(u.tokens_in + u.tokens_out, 0), coalesce(u.calls, 0), (select count(*) from public.staff_member s where s.municipality_id = mu.id), mu.created_at,
    case when mu.subscription_status = 'suspended' then 'suspended'
         when mu.subscription_end is not null and mu.subscription_end < t then 'expired'
         when mu.token_quota is not null and coalesce(u.tokens_in + u.tokens_out, 0) >= mu.token_quota then 'quota'
         else 'ok' end
  from public.municipality mu left join public.ai_usage u on u.municipality_id = mu.id and u.month = m order by mu.created_at desc;
end $$;

create or replace function public.op_create_municipality(p_slug text, p_name_ar text, p_name_en text, p_start date, p_end date, p_quota bigint, p_status text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare id uuid;
begin
  if auth.uid() is null or not public.has_platform_access() then raise exception 'forbidden' using errcode='42501'; end if;
  if p_slug !~ '^[a-z0-9-]{2,60}$' then raise exception 'bad_slug' using errcode='22023'; end if;
  if char_length(btrim(coalesce(p_name_ar,''))) < 2 then raise exception 'bad_name' using errcode='22023'; end if;
  if p_end is not null and p_start is not null and p_end < p_start then raise exception 'bad_dates' using errcode='22023'; end if;
  if p_quota is not null and p_quota < 0 then raise exception 'bad_quota' using errcode='22023'; end if;
  if p_status not in ('trial','active','suspended') then raise exception 'bad_status' using errcode='22023'; end if;
  if exists (select 1 from public.municipality where slug = p_slug) then raise exception 'exists' using errcode='23505'; end if;
  insert into public.municipality(slug, name_ar, name_en, subscription_status, subscription_start, subscription_end, token_quota)
  values (p_slug, btrim(p_name_ar), nullif(btrim(coalesce(p_name_en,'')),''), p_status, p_start, p_end, p_quota) returning municipality.id into id;
  insert into public.audit_event(municipality_id, actor, action, entity, entity_id, detail)
  values (id, auth.uid(), 'municipality.registered', 'municipality', id::text, jsonb_build_object('status',p_status,'end',p_end,'quota',p_quota));
  return id;
end $$;

create or replace function public.op_set_subscription(p_muni uuid, p_status text, p_start date, p_end date, p_quota bigint, p_note text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare o public.municipality;
begin
  if auth.uid() is null or not public.has_platform_access() then raise exception 'forbidden' using errcode='42501'; end if;
  if p_end is not null and p_start is not null and p_end < p_start then raise exception 'bad_dates' using errcode='22023'; end if;
  if p_quota is not null and p_quota < 0 then raise exception 'bad_quota' using errcode='22023'; end if;
  if p_status not in ('trial','active','suspended') then raise exception 'bad_status' using errcode='22023'; end if;
  select * into o from public.municipality where id = p_muni for update;
  if not found then raise exception 'bad_municipality' using errcode='22023'; end if;
  update public.municipality set subscription_status = p_status, subscription_start = p_start, subscription_end = p_end, token_quota = p_quota,
    subscription_note = nullif(left(btrim(coalesce(p_note,'')),500),'') where id = p_muni;
  insert into public.audit_event(municipality_id, actor, action, entity, entity_id, detail)
  values (p_muni, auth.uid(), 'subscription.changed', 'municipality', p_muni::text, jsonb_build_object(
    'from', jsonb_build_object('status',o.subscription_status,'start',o.subscription_start,'end',o.subscription_end,'quota',o.token_quota),
    'to',   jsonb_build_object('status',p_status,'start',p_start,'end',p_end,'quota',p_quota)));
end $$;

create or replace function public.op_audit(p_muni uuid) returns table (created_at timestamptz, action text, detail jsonb)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not public.has_platform_access() then raise exception 'forbidden' using errcode='42501'; end if;
  return query select a.created_at, a.action, a.detail from public.audit_event a where a.municipality_id = p_muni and (a.action like 'subscription.%' or a.action = 'municipality.registered') order by a.created_at desc limit 20;
end $$;

-- enforcement: called by the AI route for the signed-in caller (their municipality). demo municipalities and users without membership pass.
create or replace function public.ai_access_check() returns text language plpgsql stable security definer set search_path to 'public' as $$
declare mu public.municipality; used bigint; t date := (now() at time zone 'Asia/Beirut')::date; m date := date_trunc('month', now() at time zone 'Asia/Beirut')::date;
begin
  select x.* into mu from public.municipality x join public.staff_member s on s.municipality_id = x.id where s.user_id = auth.uid() order by s.created_at limit 1;
  if not found or mu.is_demo then return 'ok'; end if;
  if mu.subscription_status = 'suspended' then return 'suspended'; end if;
  if mu.subscription_end is not null and mu.subscription_end < t then return 'expired'; end if;
  if mu.token_quota is not null then
    select coalesce(tokens_in + tokens_out, 0) into used from public.ai_usage where municipality_id = mu.id and month = m;
    if coalesce(used, 0) >= mu.token_quota then return 'quota'; end if;
  end if;
  return 'ok';
end $$;

create or replace function public.ai_usage_record(p_in bigint, p_out bigint) returns void language plpgsql security definer set search_path to 'public' as $$
declare mid uuid; m date := date_trunc('month', now() at time zone 'Asia/Beirut')::date;
begin
  select s.municipality_id into mid from public.staff_member s where s.user_id = auth.uid() order by s.created_at limit 1;
  if mid is null then return; end if;
  insert into public.ai_usage(municipality_id, month, tokens_in, tokens_out, calls) values (mid, m, greatest(coalesce(p_in,0),0), greatest(coalesce(p_out,0),0), 1)
  on conflict (municipality_id, month) do update set tokens_in = ai_usage.tokens_in + excluded.tokens_in, tokens_out = ai_usage.tokens_out + excluded.tokens_out, calls = ai_usage.calls + 1;
end $$;

revoke all on function public.owner_add_operator(text,text), public.owner_remove_operator(uuid), public.owner_list_operators(), public.op_list_subscriptions(),
  public.op_create_municipality(text,text,text,date,date,bigint,text), public.op_set_subscription(uuid,text,date,date,bigint,text), public.op_audit(uuid),
  public.ai_access_check(), public.ai_usage_record(bigint,bigint), public.is_platform_operator(), public.has_platform_access() from public, anon;
grant execute on function public.owner_add_operator(text,text), public.owner_remove_operator(uuid), public.owner_list_operators(), public.op_list_subscriptions(),
  public.op_create_municipality(text,text,text,date,date,bigint,text), public.op_set_subscription(uuid,text,date,date,bigint,text), public.op_audit(uuid),
  public.ai_access_check(), public.ai_usage_record(bigint,bigint), public.is_platform_operator(), public.has_platform_access() to authenticated;
