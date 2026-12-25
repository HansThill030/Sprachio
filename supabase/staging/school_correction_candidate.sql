-- REVIEW ONLY: isolated staging after A03 and A05.2. No automatic migration.
begin;
create table sprach_ai_private.school_attempts (
 request_id uuid primary key, actor_id uuid not null, delivery_id uuid not null,
 state text not null check(state in ('active','completed','failed','expired')),
 lease_until timestamptz not null, created_at timestamptz not null default pg_catalog.clock_timestamp(),
 closed_at timestamptz, recovered_by uuid
);
create unique index school_one_active on sprach_ai_private.school_attempts(delivery_id) where state='active';
alter table sprach_ai_private.school_attempts enable row level security;
revoke all on sprach_ai_private.school_attempts from public,anon,authenticated;
grant select,insert,update on sprach_ai_private.school_attempts to service_role;
-- All transitions serialize on the delivery row. Actor is supplied only by the authenticated server.
create function public.sprach_school_attempt(p_actor uuid,p_delivery uuid,p_request uuid,p_action text,p_feedback jsonb default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 d public.entregas_turma%rowtype;
 a sprach_ai_private.school_attempts%rowtype;
 t public.aufgabas_turma%rowtype;
 role_now text;
 owner_now uuid;
 admitted uuid;
begin
 if p_actor is null or p_delivery is null or p_request is null or p_action is null
 or p_action not in ('claim','finish','fail','recover','inspect') then return '{"state":"unavailable"}'; end if;
 select role into role_now from public.perfis where user_id=p_actor for share;
 if role_now is null or role_now not in ('teacher','admin') then return '{"state":"unavailable"}'; end if;
 select * into d from public.entregas_turma where id=p_delivery for update;
 if not found then return '{"state":"unavailable"}'; end if;
 select professor_id into owner_now from public.turmas where id=d.turma_id for share;
 if owner_now is distinct from p_actor then return '{"state":"unavailable"}'; end if;
 select * into t from public.aufgabas_turma where id=d.tarefa_id and turma_id=d.turma_id for share;
 if not found then return '{"state":"unavailable"}'; end if;
 select * into a from sprach_ai_private.school_attempts where request_id=p_request;
 if found and (a.delivery_id<>p_delivery or (a.actor_id<>p_actor and p_action not in ('recover','inspect'))) then return '{"state":"unavailable"}'; end if;
 if p_action='inspect' then
   if d.status='corrigida_ia' then return '{"state":"completed"}'; end if;
   select * into a from sprach_ai_private.school_attempts where delivery_id=p_delivery and state='active';
   if found and d.status='em_correcao_ia' then
     return pg_catalog.jsonb_build_object('state',case when a.lease_until<=pg_catalog.clock_timestamp() then 'recovery_required' else 'in_progress' end,'request_id',a.request_id);
   end if;
   if d.status='enviada' and a.request_id is null then return '{"state":"ready"}'; end if;
   return '{"state":"unavailable"}';
 end if;
 if p_action='claim' then
   if a.request_id is not null then
     if a.state='completed' and d.status='corrigida_ia' then return '{"state":"completed"}'; end if;
     if a.state in ('failed','expired') then return '{"state":"failed"}'; end if;
     if a.state<>'active' then return '{"state":"unavailable"}'; end if;
   else
     select * into a from sprach_ai_private.school_attempts where delivery_id=p_delivery and state='active';
   end if;
   if a.request_id is not null then
     if d.status<>'em_correcao_ia' then return '{"state":"unavailable"}'; end if;
     return pg_catalog.jsonb_build_object('state',case when a.lease_until<=pg_catalog.clock_timestamp() then 'recovery_required' else 'in_progress' end,'request_id',a.request_id);
   end if;
   -- No automatic repair of old rows or takeover of a live attempt.
   if d.status<>'enviada' or d.feedback is not null or d.corrigido_em is not null then return '{"state":"unavailable"}'; end if;
   insert into sprach_ai_private.school_attempts(request_id,actor_id,delivery_id,state,lease_until)
     values(p_request,p_actor,p_delivery,'active',pg_catalog.clock_timestamp()+interval '3 minutes')
     on conflict do nothing returning request_id into admitted;
   if admitted is null then return '{"state":"unavailable"}'; end if;
   update public.entregas_turma set status='em_correcao_ia' where id=p_delivery;
   return pg_catalog.jsonb_build_object('state','claimed','texto',d.texto,'niveau',t.niveau,'aufgabenstellung',t.aufgabenstellung);
 end if;
 if a.request_id is null then return '{"state":"unavailable"}'; end if;
 if p_action='finish' and a.state='completed' and d.status='corrigida_ia' then return '{"state":"completed"}'; end if;
 if a.state<>'active' or d.status<>'em_correcao_ia' or d.feedback is not null or d.corrigido_em is not null then return '{"state":"unavailable"}'; end if;
 if p_action='recover' then
   if a.lease_until>pg_catalog.clock_timestamp() then return '{"state":"in_progress"}'; end if;
   update sprach_ai_private.school_attempts set state='expired',closed_at=pg_catalog.clock_timestamp(),recovered_by=p_actor where request_id=p_request;
   update public.entregas_turma set status='enviada' where id=p_delivery;
   return '{"state":"recovered"}';
 end if;
 if a.lease_until<=pg_catalog.clock_timestamp() then return '{"state":"recovery_required"}'; end if;
 if p_action='fail' then
   update sprach_ai_private.school_attempts set state='failed',closed_at=pg_catalog.clock_timestamp() where request_id=p_request;
   update public.entregas_turma set status='enviada' where id=p_delivery;
   return '{"state":"failed"}';
 end if;
 if p_feedback is null or pg_catalog.jsonb_typeof(p_feedback)<>'object'
 or pg_catalog.octet_length(p_feedback::text)>40000
 or not (p_feedback ?& array['niveau_einschaetzung','status','erfuellung','aufbau','sprache','tipp','korrekturen'])
 or coalesce(p_feedback->>'status','') not in ('erreicht','knapp erreicht','noch nicht erreicht','übertroffen')
 or pg_catalog.jsonb_typeof(p_feedback->'korrekturen') is distinct from 'array' then return '{"state":"unavailable"}'; end if;
 if pg_catalog.jsonb_array_length(p_feedback->'korrekturen')>6 then return '{"state":"unavailable"}'; end if;
 -- jsonb_populate_record resolves the actual column type; server validates full feedback contract.
 d:=pg_catalog.jsonb_populate_record(d,pg_catalog.jsonb_build_object('feedback',p_feedback));
 update public.entregas_turma set feedback=d.feedback,status='corrigida_ia',corrigido_em=pg_catalog.clock_timestamp() where id=p_delivery;
 update sprach_ai_private.school_attempts set state='completed',closed_at=pg_catalog.clock_timestamp() where request_id=p_request;
 return '{"state":"completed"}';
end;
$$;
revoke all on function public.sprach_school_attempt(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.sprach_school_attempt(uuid,uuid,uuid,text,jsonb) to service_role;
commit;
