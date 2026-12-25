-- REVIEW SCRIPT ONLY. Do not execute against production or run as an automatic migration.
-- Requires PostgreSQL 17 / Supabase roles. Separate ledger for isolated staging.
begin;
create schema sprach_ai_private;
revoke all on schema sprach_ai_private from public, anon, authenticated;
grant usage on schema sprach_ai_private to service_role;
create table sprach_ai_private.global_day (
  day date primary key, calls integer not null check(calls between 0 and 400),
  tokens integer not null check(tokens between 0 and 1200000)
);
create table sprach_ai_private.user_day (
  user_id uuid not null, day date not null, calls integer not null check(calls between 0 and 40),
  tokens integer not null check(tokens between 0 and 120000),
  primary key(user_id,day)
);
create table sprach_ai_private.reservations (
  user_id uuid not null, request_id uuid not null, day date not null,
  operation text not null check(operation in ('practice','assignment_generation','school_correction')),
  reserved_tokens integer not null check(reserved_tokens between 128 and 8000),
  primary key(user_id,request_id)
);
alter table sprach_ai_private.global_day enable row level security;
alter table sprach_ai_private.user_day enable row level security;
alter table sprach_ai_private.reservations enable row level security;
revoke all on all tables in schema sprach_ai_private from public, anon, authenticated;
grant select,insert,update on sprach_ai_private.global_day,sprach_ai_private.user_day to service_role;
grant select,insert on sprach_ai_private.reservations to service_role;
-- Call only from the Edge Function after authenticating the user with Auth.
-- SECURITY INVOKER: no escalation; service_role is the only grantee.
create function public.sprach_reserve_ai_quota(p_user uuid,p_request uuid,p_operation text,p_max_tokens integer)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  today date := (pg_catalog.statement_timestamp() at time zone 'UTC')::date;
  g sprach_ai_private.global_day%rowtype;
  u sprach_ai_private.user_day%rowtype;
  admitted uuid;
begin
  if p_user is null or p_request is null or p_operation is null
    or p_operation not in ('practice','assignment_generation','school_correction')
    or p_max_tokens is null or p_max_tokens not between 128 and 8000
    or (p_operation='school_correction' and p_max_tokens>5000)
    or (p_operation='assignment_generation' and p_max_tokens>4000)
  then raise exception 'invalid quota request'; end if;
  -- Every reservation takes the same global-day lock first; no non-atomic read/modify/write.
  insert into sprach_ai_private.global_day(day,calls,tokens) values(today,0,0) on conflict(day) do nothing;
  select * into strict g from sprach_ai_private.global_day where day=today for update;
  if exists(select 1 from sprach_ai_private.reservations where user_id=p_user and request_id=p_request)
    then return 'duplicate'; end if;
  if g.calls>=400 or g.tokens+p_max_tokens>1200000 then return 'limit'; end if;
  insert into sprach_ai_private.user_day(user_id,day,calls,tokens) values(p_user,today,0,0) on conflict(user_id,day) do nothing;
  select * into strict u from sprach_ai_private.user_day where user_id=p_user and day=today for update;
  if u.calls>=40 or u.tokens+p_max_tokens>120000 then return 'limit'; end if;
  insert into sprach_ai_private.reservations(user_id,request_id,day,operation,reserved_tokens)
    values(p_user,p_request,today,p_operation,p_max_tokens)
    on conflict(user_id,request_id) do nothing returning request_id into admitted;
  if admitted is null then return 'duplicate'; end if;
  update sprach_ai_private.global_day set calls=calls+1,tokens=tokens+p_max_tokens where day=today;
  update sprach_ai_private.user_day set calls=calls+1,tokens=tokens+p_max_tokens where user_id=p_user and day=today;
  return 'reserved';
end;
$$;
revoke all on function public.sprach_reserve_ai_quota(uuid,uuid,text,integer) from public, anon, authenticated;
grant execute on function public.sprach_reserve_ai_quota(uuid,uuid,text,integer) to service_role;
commit;
