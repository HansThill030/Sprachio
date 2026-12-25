-- REVIEW ONLY. Apply to isolated staging after revised A05.3, never automatically.
begin;
create function public.sprach_school_review(p_actor uuid,p_delivery uuid,p_request uuid,p_action text,p_version integer default null,p_feedback jsonb default null,p_reason text default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 d public.entregas_turma%rowtype;
 v sprach_ai_private.school_review_versions%rowtype;
 prior sprach_ai_private.school_review_versions%rowtype;
 role_now text;
 owner_now uuid;
 next_state text;
 next_feedback jsonb;
 next_reason text;
 history jsonb;
begin
 if p_actor is null or p_delivery is null or p_request is null or p_action is null
 or p_action not in ('read','save','approve','reject','publish') then return '{"state":"unavailable"}'; end if;
 select role into role_now from public.perfis where user_id=p_actor for share;
 if role_now is null or role_now not in ('teacher','admin') then return '{"state":"unavailable"}'; end if;
 select * into d from public.entregas_turma where id=p_delivery for update;
 if not found then return '{"state":"unavailable"}'; end if;
 select professor_id into owner_now from public.turmas where id=d.turma_id for share;
 if owner_now is distinct from p_actor then return '{"state":"unavailable"}'; end if;
 perform 1 from public.aufgabas_turma where id=d.tarefa_id and turma_id=d.turma_id for share;
 if not found then return '{"state":"unavailable"}'; end if;
 select * into v from sprach_ai_private.school_review_versions where delivery_id=p_delivery order by version desc limit 1;
 if not found or d.status not in ('corrigida_ia','corrigida_professora') then return '{"state":"unavailable"}'; end if;
 if p_action='read' then
   select coalesce(pg_catalog.jsonb_agg(x order by x.version desc),'[]'::jsonb) into history
   from (select version,state,actor_id,created_at from sprach_ai_private.school_review_versions where delivery_id=p_delivery order by version desc limit 30) x;
   if p_version is not null then
     select * into prior from sprach_ai_private.school_review_versions where delivery_id=p_delivery and version=p_version;
     if not found then return '{"state":"unavailable"}'; end if;
     return pg_catalog.jsonb_build_object('state',prior.state,'version',prior.version,'feedback',prior.feedback,'reason',prior.reason);
   end if;
   return pg_catalog.jsonb_build_object('state',v.state,'version',v.version,'feedback',v.feedback,'reason',v.reason,'history',history);
 end if;
 -- An idempotent retry may observe a later version, never write again.
 select * into prior from sprach_ai_private.school_review_versions where request_id=p_request;
 if found then
   if prior.delivery_id<>p_delivery or prior.actor_id<>p_actor or prior.version<>coalesce(p_version,-2)+1
   or prior.state is distinct from (case p_action when 'save' then 'draft' when 'approve' then 'approved' when 'reject' then 'rejected' when 'publish' then 'published' end)
   or (p_action='save' and prior.feedback is distinct from p_feedback)
   or (p_action='reject' and prior.reason is distinct from p_reason) then return '{"state":"unavailable"}'; end if;
   return pg_catalog.jsonb_build_object('state','committed','version',prior.version);
 end if;
 if p_version is null or p_version<>v.version then return '{"state":"conflict"}'; end if;
 if d.status<>'corrigida_ia' or d.feedback is not null or d.corrigido_em is not null or v.state='published' then return '{"state":"unavailable"}'; end if;
 if v.version>=1000 then return '{"state":"limit"}'; end if;
 next_feedback:=v.feedback;
 if p_action='save' and v.state in ('ai','draft','rejected','approved') then
   if p_feedback is null or pg_catalog.jsonb_typeof(p_feedback)<>'object'
   or pg_catalog.octet_length(p_feedback::text)>40000
   or not (p_feedback ?& array['niveau_einschaetzung','status','erfuellung','aufbau','sprache','tipp','korrekturen'])
   or coalesce(p_feedback->>'status','') not in ('erreicht','knapp erreicht','noch nicht erreicht','übertroffen')
   or pg_catalog.jsonb_typeof(p_feedback->'korrekturen') is distinct from 'array' then return '{"state":"unavailable"}'; end if;
   if pg_catalog.jsonb_array_length(p_feedback->'korrekturen')>6 then return '{"state":"unavailable"}'; end if;
   next_feedback:=p_feedback; next_state:='draft';
 elsif p_action='approve' and v.state in ('ai','draft') then
   next_state:='approved';
 elsif p_action='reject' and v.state in ('ai','draft','approved') then
   if p_reason is null or pg_catalog.char_length(pg_catalog.btrim(p_reason)) not between 1 and 1000 then return '{"state":"unavailable"}'; end if;
   next_reason:=p_reason; next_state:='rejected';
 elsif p_action='publish' and v.state='approved' then
   next_state:='published';
 else return '{"state":"unavailable"}';
 end if;
 insert into sprach_ai_private.school_review_versions(delivery_id,version,request_id,actor_id,state,feedback,reason)
 values(p_delivery,v.version+1,p_request,p_actor,next_state,next_feedback,next_reason);
 if next_state='published' then
   d:=pg_catalog.jsonb_populate_record(d,pg_catalog.jsonb_build_object('feedback', next_feedback));
   update public.entregas_turma set feedback=d.feedback,status='corrigida_professora',corrigido_em=pg_catalog.clock_timestamp() where id=p_delivery;
 end if;
 return pg_catalog.jsonb_build_object('state','committed','version',v.version+1);
end;
$$;
revoke all on function public.sprach_school_review(uuid,uuid,uuid,text,integer,jsonb,text) from public,anon,authenticated;
grant execute on function public.sprach_school_review(uuid,uuid,uuid,text,integer,jsonb,text) to service_role;
commit;
