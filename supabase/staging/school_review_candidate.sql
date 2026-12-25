-- REVIEW ONLY. Apply to isolated staging after revised A05.3, never automatically.
begin;
-- Strict rubric validation; the task level is authoritative, never set by the client.
create function sprach_ai_private.valid_school_rubric(r jsonb, task_level text)
returns boolean language plpgsql immutable security invoker set search_path = '' as $$
declare k text; item jsonb; scores jsonb;
begin
 if r is null or pg_catalog.jsonb_typeof(r)<>'object' or r->>'version' is distinct from 'sprach-v1'
 or task_level is null or task_level not in ('A2','B1','C1') or r->>'level' is distinct from task_level
 or (r - array['version','level','scores','custom'])<>'{}'::jsonb then return false; end if;
 scores:=r->'scores';
 if pg_catalog.jsonb_typeof(scores) is distinct from 'object' or (scores - array['task','structure','accuracy','range'])<>'{}'::jsonb
 or not (scores ?& array['task','structure','accuracy','range']) then return false; end if;
 foreach k in array array['task','structure','accuracy','range'] loop
  if pg_catalog.jsonb_typeof(scores->k) is distinct from 'number' or (scores->>k) !~ '^[0-3]$' then return false; end if;
 end loop;
 if pg_catalog.jsonb_typeof(r->'custom') is distinct from 'array' then return false; end if;
 if pg_catalog.jsonb_array_length(r->'custom')>2 then return false; end if;
 for item in select value from pg_catalog.jsonb_array_elements(r->'custom') loop
  if pg_catalog.jsonb_typeof(item)<>'object' or (item - array['label','score','note'])<>'{}'::jsonb
  or pg_catalog.jsonb_typeof(item->'label') is distinct from 'string' or pg_catalog.char_length(pg_catalog.btrim(item->>'label')) not between 1 and 80
  or pg_catalog.jsonb_typeof(item->'score') is distinct from 'number' or (item->>'score') !~ '^[0-3]$'
  or pg_catalog.jsonb_typeof(item->'note') is distinct from 'string' or pg_catalog.char_length(item->>'note')>500 then return false; end if;
 end loop;
 return true;
end;
$$;
revoke all on function sprach_ai_private.valid_school_rubric(jsonb,text) from public,anon,authenticated;
grant execute on function sprach_ai_private.valid_school_rubric(jsonb,text) to service_role;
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
 task_level text;
begin
 if p_actor is null or p_delivery is null or p_request is null or p_action is null
 or p_action not in ('read','start','save','approve','reject','publish') then return '{"state":"unavailable"}'; end if;
 select role into role_now from public.perfis where user_id=p_actor for share;
 if role_now is null or role_now not in ('teacher','admin') then return '{"state":"unavailable"}'; end if;
 select * into d from public.entregas_turma where id=p_delivery for update;
 if not found then return '{"state":"unavailable"}'; end if;
 select professor_id into owner_now from public.turmas where id=d.turma_id for share;
 if owner_now is distinct from p_actor then return '{"state":"unavailable"}'; end if;
 select niveau into task_level from public.aufgabas_turma where id=d.tarefa_id and turma_id=d.turma_id for share;
 if not found then return '{"state":"unavailable"}'; end if;
 select * into v from sprach_ai_private.school_review_versions where delivery_id=p_delivery order by version desc limit 1;
 if task_level is null or task_level not in ('A2','B1','C1') then return '{"state":"unavailable"}'; end if;
 -- Manual review uses the existing public 'enviada' status until publication.
 -- Same delivery row lock serializes manual start against AI claim/finish/recovery.
 if p_action='start' then
   select * into prior from sprach_ai_private.school_review_versions where request_id=p_request;
   if found then
     if prior.delivery_id=p_delivery and prior.actor_id=p_actor and prior.origin='manual' and prior.version=0 then return '{"state":"committed","version":0}'; end if;
     return '{"state":"unavailable"}';
   end if;
   if v.delivery_id is not null then return '{"state":"conflict"}'; end if;
   if d.status<>'enviada' or d.feedback is not null or d.corrigido_em is not null
     or exists(select 1 from sprach_ai_private.school_attempts where delivery_id=p_delivery and state='active') then return '{"state":"unavailable"}'; end if;
   insert into sprach_ai_private.school_review_versions(delivery_id,version,request_id,actor_id,state,origin,feedback)
   values(p_delivery,0,p_request,p_actor,'draft','manual','{"niveau_einschaetzung":"","status":"","erfuellung":"","aufbau":"","sprache":"","tipp":"","korrekturen":[]}'::jsonb);
   return '{"state":"committed","version":0}';
 end if;
 if v.delivery_id is null then
   if p_action='read' and p_version is null and d.status='enviada' and d.feedback is null and d.corrigido_em is null
      and not exists(select 1 from sprach_ai_private.school_attempts where delivery_id=p_delivery and state='active')
   then return pg_catalog.jsonb_build_object('state','ready','level',task_level); end if;
   return '{"state":"unavailable"}';
 end if;
 if not ((v.origin='manual' and d.status='enviada') or (v.origin='ai' and d.status='corrigida_ia') or d.status='corrigida_professora') then return '{"state":"unavailable"}'; end if;
 if p_action='read' then
   select coalesce(pg_catalog.jsonb_agg(x order by x.version desc),'[]'::jsonb) into history
   from (select version,state,origin,actor_id,created_at from sprach_ai_private.school_review_versions where delivery_id=p_delivery order by version desc limit 30) x;
   if p_version is not null then
     select * into prior from sprach_ai_private.school_review_versions where delivery_id=p_delivery and version=p_version;
     if not found then return '{"state":"unavailable"}'; end if;
     return pg_catalog.jsonb_build_object('state',prior.state,'version',prior.version,'feedback',prior.feedback,'reason',prior.reason,'origin',prior.origin,'level',task_level);
   end if;
   return pg_catalog.jsonb_build_object('state',v.state,'version',v.version,'feedback',v.feedback,'reason',v.reason,'origin',v.origin,'level',task_level,'history',history);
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
 if not ((v.origin='manual' and d.status='enviada') or (v.origin='ai' and d.status='corrigida_ia')) or d.feedback is not null or d.corrigido_em is not null or v.state='published' then return '{"state":"unavailable"}'; end if;
 if v.version>=1000 then return '{"state":"limit"}'; end if;
 next_feedback:=v.feedback;
 if p_action='save' and v.state in ('ai','draft','rejected','approved') then
   if p_feedback is null or pg_catalog.jsonb_typeof(p_feedback)<>'object'
   or pg_catalog.octet_length(p_feedback::text)>40000
   or not (p_feedback ?& array['niveau_einschaetzung','status','erfuellung','aufbau','sprache','tipp','korrekturen'])
   or coalesce(p_feedback->>'status','') not in ('erreicht','knapp erreicht','noch nicht erreicht','übertroffen')
   or pg_catalog.jsonb_typeof(p_feedback->'korrekturen') is distinct from 'array' then return '{"state":"unavailable"}'; end if;
   if pg_catalog.jsonb_array_length(p_feedback->'korrekturen')>6 or not sprach_ai_private.valid_school_rubric(p_feedback->'rubric',task_level) or coalesce(pg_catalog.btrim(p_feedback->>'niveau_einschaetzung'),'') in ('','SIMULAÇÃO') then return '{"state":"unavailable"}'; end if;
   next_feedback:=p_feedback; next_state:='draft';
 elsif p_action='approve' and v.state='draft' and v.version>0 and sprach_ai_private.valid_school_rubric(v.feedback->'rubric',task_level) then
   next_state:='approved';
 elsif p_action='reject' and v.state in ('ai','draft','approved') then
   if p_reason is null or pg_catalog.char_length(pg_catalog.btrim(p_reason)) not between 1 and 1000 then return '{"state":"unavailable"}'; end if;
   next_reason:=p_reason; next_state:='rejected';
 elsif p_action='publish' and v.state='approved' and sprach_ai_private.valid_school_rubric(v.feedback->'rubric',task_level) then
   next_state:='published';
 else return '{"state":"unavailable"}';
 end if;
 insert into sprach_ai_private.school_review_versions(delivery_id,version,request_id,actor_id,state,origin,feedback,reason)
 values(p_delivery,v.version+1,p_request,p_actor,next_state,v.origin,next_feedback,next_reason);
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
