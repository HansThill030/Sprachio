-- REVIEW ONLY. Isolated synthetic staging, after A03/A05.2/A05.3/A05.4.
begin;
create table sprach_ai_private.privacy_preferences (
 user_id uuid primary key, policy_version text not null,
 practice_enabled boolean not null default false, school_enabled boolean not null default false,
 changed_at timestamptz not null default pg_catalog.clock_timestamp()
);
create table sprach_ai_private.privacy_events (
 request_id uuid primary key, user_id uuid not null, policy_version text not null,
 practice_enabled boolean not null, school_enabled boolean not null,
 created_at timestamptz not null default pg_catalog.clock_timestamp()
);
-- Staging allowlist is an operator-controlled prerequisite, not a legal authorization.
create table sprach_ai_private.class_ai_allowlist (
 class_id uuid primary key, reviewed_by uuid not null, expires_at timestamptz not null
);
create table sprach_ai_private.privacy_requests (
 request_id uuid primary key, user_id uuid not null,
 kind text not null check(kind in ('export','delete')),
 state text not null default 'pending' check(state in ('pending','completed','denied')),
 created_at timestamptz not null default pg_catalog.clock_timestamp()
);
create unique index privacy_one_pending on sprach_ai_private.privacy_requests(user_id,kind) where state='pending';
alter table sprach_ai_private.privacy_preferences enable row level security;
alter table sprach_ai_private.privacy_events enable row level security;
alter table sprach_ai_private.class_ai_allowlist enable row level security;
alter table sprach_ai_private.privacy_requests enable row level security;
revoke all on sprach_ai_private.privacy_preferences,sprach_ai_private.privacy_events,sprach_ai_private.class_ai_allowlist,sprach_ai_private.privacy_requests from public,anon,authenticated;
grant select,insert,update on sprach_ai_private.privacy_preferences to service_role;
grant select,insert on sprach_ai_private.privacy_events,sprach_ai_private.privacy_requests to service_role;
grant select on sprach_ai_private.class_ai_allowlist to service_role;
-- Authenticated self-service only, actor set by Edge Function; no arbitrary target ID.
create function public.sprach_privacy_preferences(p_actor uuid,p_request uuid,p_action text,p_policy text default null,p_practice boolean default null,p_school boolean default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare pref sprach_ai_private.privacy_preferences%rowtype;
 ev sprach_ai_private.privacy_events%rowtype;
 ticket uuid;
 requests jsonb;
begin
 if p_actor is null or p_request is null or p_action is null or p_action not in ('read','set','export','delete') then return '{"state":"unavailable"}'; end if;
 perform 1 from public.perfis where user_id=p_actor for update;
 if not found then return '{"state":"unavailable"}'; end if;
 if p_action='set' then
   if p_policy is distinct from 'staging-v1' or p_practice is null or p_school is null then return '{"state":"unavailable"}'; end if;
   select * into ev from sprach_ai_private.privacy_events where request_id=p_request;
   if found then
     if ev.user_id<>p_actor or ev.policy_version<>p_policy or ev.practice_enabled<>p_practice or ev.school_enabled<>p_school then return '{"state":"unavailable"}'; end if;
   else
     insert into sprach_ai_private.privacy_events(request_id,user_id,policy_version,practice_enabled,school_enabled) values(p_request,p_actor,p_policy,p_practice,p_school);
     insert into sprach_ai_private.privacy_preferences(user_id,policy_version,practice_enabled,school_enabled) values(p_actor,p_policy,p_practice,p_school)
     on conflict(user_id) do update set policy_version=excluded.policy_version,practice_enabled=excluded.practice_enabled,school_enabled=excluded.school_enabled,changed_at=pg_catalog.clock_timestamp();
   end if;
 elsif p_action in ('export','delete') then
   select request_id into ticket from sprach_ai_private.privacy_requests where user_id=p_actor and kind=p_action and state='pending';
   if ticket is null then
     insert into sprach_ai_private.privacy_requests(request_id,user_id,kind) values(p_request,p_actor,p_action) on conflict do nothing returning request_id into ticket;
   end if;
   if ticket is null then return '{"state":"unavailable"}'; end if;
   return pg_catalog.jsonb_build_object('state','requested','request_id',ticket);
 end if;
 select * into pref from sprach_ai_private.privacy_preferences where user_id=p_actor and policy_version='staging-v1';
 select coalesce(pg_catalog.jsonb_agg(x order by x.created_at desc),'[]'::jsonb) into requests
 from (select request_id,kind,state,created_at from sprach_ai_private.privacy_requests where user_id=p_actor order by created_at desc limit 20) x;
 return pg_catalog.jsonb_build_object('state','ready','policy_version','staging-v1','practice_enabled',coalesce(pref.practice_enabled,false),'school_enabled',coalesce(pref.school_enabled,false),'requests',requests);
end;
$$;
-- Verify preference and class scope. Subject is derived from the delivery, never from browser.
create function public.sprach_ai_privacy_gate(p_actor uuid,p_operation text,p_scope uuid default null)
returns text language plpgsql security invoker set search_path = '' as $$
declare role_now text; class_now uuid; student_now uuid;
begin
 select role into role_now from public.perfis where user_id=p_actor;
 if role_now is null or role_now not in ('student','teacher','admin') then return 'denied'; end if;
 if p_operation='practice' then
   if p_scope is null and exists(select 1 from sprach_ai_private.privacy_preferences where user_id=p_actor and policy_version='staging-v1' and practice_enabled) then return 'allowed'; end if;
   return 'denied';
 end if;
 if role_now not in ('teacher','admin') or not exists(select 1 from sprach_ai_private.privacy_preferences where user_id=p_actor and policy_version='staging-v1' and school_enabled) then return 'denied'; end if;
 if p_operation='school_correction' then
   select d.turma_id,d.aluno_id into class_now,student_now from public.entregas_turma d join public.aufgabas_turma a on a.id=d.tarefa_id and a.turma_id=d.turma_id where d.id=p_scope;
   if not found or not exists(select 1 from sprach_ai_private.privacy_preferences where user_id=student_now and policy_version='staging-v1' and school_enabled) then return 'denied'; end if;
 elsif p_operation='assignment_generation' then class_now:=p_scope;
 else return 'denied'; end if;
 if exists(select 1 from public.turmas where id=class_now and professor_id=p_actor)
 and exists(select 1 from sprach_ai_private.class_ai_allowlist where class_id=class_now and expires_at>pg_catalog.clock_timestamp()) then return 'allowed'; end if;
 return 'denied';
end;
$$;
-- Metadata only, no prompt, feedback, images, identifiers from submitted content.
alter table sprach_ai_private.reservations add column dispatch_at timestamptz, add column completed_at timestamptz,
 add column provider text check(provider='mock'), add column outcome text check(outcome in ('success','failure')),
 add column redaction_count integer check(redaction_count between 0 and 40000);
grant update(dispatch_at,completed_at,provider,outcome,redaction_count) on sprach_ai_private.reservations to service_role;
create function public.sprach_ai_usage(p_actor uuid,p_request uuid,p_action text,p_redactions integer default null)
returns text language plpgsql security invoker set search_path = '' as $$
declare changed uuid;
begin
 if p_action='dispatch' and p_redactions between 0 and 40000 then
   update sprach_ai_private.reservations set dispatch_at=pg_catalog.clock_timestamp(),provider='mock',redaction_count=p_redactions
   where user_id=p_actor and request_id=p_request and dispatch_at is null returning request_id into changed;
 elsif p_action in ('success','failure') then
   update sprach_ai_private.reservations set completed_at=pg_catalog.clock_timestamp(),outcome=p_action
   where user_id=p_actor and request_id=p_request and dispatch_at is not null and completed_at is null returning request_id into changed;
 end if;
 if changed is null then return 'unconfirmed'; end if;
 return 'recorded';
end;
$$;
-- Operator reports only: aggregate counts, no user IDs or actual billed cost.
create function public.sprach_ai_usage_summary()
returns table(day date,operation text,reserved_calls bigint,reserved_output_tokens bigint,dispatched bigint,completed bigint,failed bigint,unknown_outcome bigint)
language sql security invoker set search_path = '' as $$
 select r.day,r.operation,count(*),sum(r.reserved_tokens),count(r.dispatch_at),
 count(*) filter(where r.outcome='success'),count(*) filter(where r.outcome='failure'),
 count(*) filter(where r.dispatch_at is not null and r.outcome is null)
 from sprach_ai_private.reservations r where r.day>=current_date-30 group by r.day,r.operation order by r.day desc,r.operation;
$$;
-- Proposed cutoffs: inspect only, never delete automatically or claim policy approval.
create function public.sprach_privacy_retention_inventory()
returns jsonb language sql security invoker set search_path = '' as $$
 select pg_catalog.jsonb_build_object(
 'quota_older_than_90_days',(select count(*) from sprach_ai_private.reservations where day<current_date-90),
 'closed_attempts_older_than_90_days',(select count(*) from sprach_ai_private.school_attempts where closed_at<pg_catalog.clock_timestamp()-interval '90 days'),
 'review_versions_older_than_365_days',(select count(*) from sprach_ai_private.school_review_versions where created_at<pg_catalog.clock_timestamp()-interval '365 days'),
 'pending_requests',(select count(*) from sprach_ai_private.privacy_requests where state='pending'));
$$;
revoke all on function public.sprach_privacy_preferences(uuid,uuid,text,text,boolean,boolean),public.sprach_ai_privacy_gate(uuid,text,uuid),public.sprach_ai_usage(uuid,uuid,text,integer),public.sprach_ai_usage_summary(),public.sprach_privacy_retention_inventory() from public,anon,authenticated;
grant execute on function public.sprach_privacy_preferences(uuid,uuid,text,text,boolean,boolean),public.sprach_ai_privacy_gate(uuid,text,uuid),public.sprach_ai_usage(uuid,uuid,text,integer),public.sprach_ai_usage_summary(),public.sprach_privacy_retention_inventory() to service_role;
commit;
