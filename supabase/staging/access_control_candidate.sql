-- STAGING REVIEW ONLY. Not an automatic migration. Never run on production.
-- Requires the reviewed current Sprach schema. App integration and negative tests are release gates.
begin;
create schema sprach_access_private;
revoke all on schema sprach_access_private from public, anon, authenticated;
grant usage on schema sprach_access_private to authenticated;
-- Private definer helpers avoid recursive RLS on perfis/turmas/turma_membros.
-- They accept no arbitrary actor ID; the signed request identity decides access.
create function sprach_access_private.actor_role() returns text
language sql stable security definer set search_path = '' as $$
  select p.role from public.perfis p where p.user_id=auth.uid()
    and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
$$;
create function sprach_access_private.owns_class(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(sprach_access_private.actor_role() in ('teacher','admin'),false)
  and exists(select 1 from public.turmas t where t.id=p_class and t.professor_id=auth.uid())
$$;
create function sprach_access_private.member_of(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select sprach_access_private.actor_role() is not null and exists(
    select 1 from public.turma_membros m where m.turma_id=p_class and m.user_id=auth.uid())
$$;
create function sprach_access_private.teaches_student(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(sprach_access_private.actor_role() in ('teacher','admin'),false)
  and exists(select 1 from public.turma_membros m join public.turmas t on t.id=m.turma_id
             where m.user_id=p_student and t.professor_id=auth.uid())
$$;
revoke all on all functions in schema sprach_access_private from public, anon, authenticated;
grant execute on function sprach_access_private.actor_role(),sprach_access_private.owns_class(uuid),sprach_access_private.member_of(uuid),sprach_access_private.teaches_student(uuid) to authenticated;

-- RLS does not constrain TRUNCATE. Remove unnecessary table-wide grants in the audited scope.
revoke truncate,trigger,references on public.perfis,public.audit_logs,public.turmas,public.turma_membros,public.aufgabas_turma,public.entregas_turma,public.historico,public.erros_aprendizagem,public.progresso_resumos,public.rascunhos,public.vocabulario,public.modellsaetze,public.professores,public.uso_diario from public, anon, authenticated;
-- No direct role changes or public audit log writes/deletes.
revoke insert,update,delete on public.perfis,public.professores from public,anon,authenticated;
revoke all on public.audit_logs from public,anon,authenticated;
-- Lock immutable delivery identity/content. Direct AI feedback writes remain disabled until a fenced server workflow exists.
revoke update,delete on public.entregas_turma from public,anon,authenticated;
revoke insert on public.entregas_turma from public,anon,authenticated;
grant insert(tarefa_id,turma_id,aluno_id,aluno_email,texto,status) on public.entregas_turma to authenticated;
-- No direct membership assignment or movement. Invite and removal go through scoped RPCs.
revoke insert,update,delete on public.turma_membros from public,anon,authenticated;
-- Cascading class/task deletion needs an approved audited operation, not a browser DELETE.
revoke delete on public.turmas,public.aufgabas_turma from public,anon,authenticated;
revoke update on public.turmas,public.aufgabas_turma from public,anon,authenticated;
grant update(nome,codigo,aberta) on public.turmas to authenticated;

-- Restrictive policies are additional AND conditions on existing permissive policies.
-- They can never increase access if the baseline policy denies it.
create policy sprach_class_scope on public.turmas as restrictive for select to authenticated
using (sprach_access_private.owns_class(id) or sprach_access_private.member_of(id) or sprach_access_private.actor_role()='admin');
create policy sprach_class_staff_insert on public.turmas as restrictive for insert to authenticated
with check (sprach_access_private.actor_role() in ('teacher','admin') and professor_id=auth.uid());
create policy sprach_class_staff_update on public.turmas as restrictive for update to authenticated
using (sprach_access_private.owns_class(id)) with check (sprach_access_private.owns_class(id));
create policy sprach_members_scope on public.turma_membros as restrictive for select to authenticated
using ((sprach_access_private.actor_role() is not null and user_id=auth.uid()) or sprach_access_private.owns_class(turma_id) or sprach_access_private.actor_role()='admin');
create policy sprach_task_scope on public.aufgabas_turma as restrictive for select to authenticated
using (sprach_access_private.owns_class(turma_id) or sprach_access_private.member_of(turma_id));
create policy sprach_task_staff_insert on public.aufgabas_turma as restrictive for insert to authenticated
with check (sprach_access_private.owns_class(turma_id));
create policy sprach_delivery_scope on public.entregas_turma as restrictive for select to authenticated
using ((sprach_access_private.actor_role() is not null and aluno_id=auth.uid()) or sprach_access_private.owns_class(turma_id));
create policy sprach_delivery_student_insert on public.entregas_turma as restrictive for insert to authenticated
with check (sprach_access_private.actor_role()='student' and aluno_id=auth.uid()
  and sprach_access_private.member_of(turma_id) and status='enviada' and feedback is null and corrigido_em is null
  and (aluno_email is null or aluno_email=(auth.jwt()->>'email'))
  and exists(select 1 from public.aufgabas_turma a where a.id=entregas_turma.tarefa_id and a.turma_id=entregas_turma.turma_id));
create policy sprach_profile_scope on public.perfis as restrictive for select to authenticated
using (sprach_access_private.actor_role() is not null and (user_id=auth.uid() or sprach_access_private.teaches_student(user_id)));
-- Practice records are personal. Classroom evidence continues through entregas_turma, not arbitrary history.
create policy sprach_personal_history on public.historico as restrictive for select to authenticated using (user_id=auth.uid());
create policy sprach_personal_errors on public.erros_aprendizagem as restrictive for select to authenticated using (user_id=auth.uid());
create policy sprach_personal_progress on public.progresso_resumos as restrictive for select to authenticated using (user_id=auth.uid());

create table sprach_access_private.join_attempts (
  user_id uuid not null, day date not null, attempts integer not null check(attempts between 1 and 20),
  primary key(user_id,day)
);
alter table sprach_access_private.join_attempts enable row level security;
revoke all on sprach_access_private.join_attempts from public,anon,authenticated;
create function sprach_access_private.join_class(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid:=auth.uid();
  role_now text;
  day_utc date:=(pg_catalog.statement_timestamp() at time zone 'UTC')::date;
  n integer;
  class_id uuid;
  added uuid;
begin
  if actor is null or sprach_access_private.actor_role() is distinct from 'student' then return 'denied'; end if;
  select role into role_now from public.perfis where user_id=actor for update;
  if role_now is distinct from 'student' then return 'denied'; end if;
  if p_code is null or p_code !~ '^[A-Z0-9]{6}$' then return 'unavailable'; end if;
  insert into sprach_access_private.join_attempts as j(user_id,day,attempts) values(actor,day_utc,1)
  on conflict(user_id,day) do update set attempts=j.attempts+1 where j.attempts<20 returning attempts into n;
  if n is null then return 'limit'; end if;
  select t.id into class_id from public.turmas t where t.codigo=p_code and t.aberta for share;
  if class_id is null then return 'unavailable'; end if;
  insert into public.turma_membros(turma_id,user_id) values(class_id,actor)
  on conflict(turma_id,user_id) do nothing returning user_id into added;
  if added is null then return 'already_member'; end if;
  insert into public.audit_logs(actor_id,action,target_user_id,metadata)
    values(actor,'CLASS_JOIN',actor,jsonb_build_object('turma_id',class_id));
  return 'joined';
end $$;

create function sprach_access_private.remove_member(p_class uuid,p_member uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare actor uuid:=auth.uid(); removed uuid; role_now text; owner_now uuid;
begin
  if actor is null or p_class is null or p_member is null or sprach_access_private.actor_role() is null then return 'denied'; end if;
  select role into role_now from public.perfis where user_id=actor for share;
  if role_now is null then return 'denied'; end if;
  if p_member<>actor then
    if role_now not in ('teacher','admin') or coalesce(auth.jwt()->>'aal','')<>'aal2' then return 'denied'; end if;
    select professor_id into owner_now from public.turmas where id=p_class for share;
    if owner_now is distinct from actor then return 'denied'; end if;
  end if;
  delete from public.turma_membros where turma_id=p_class and user_id=p_member returning user_id into removed;
  if removed is null then return 'unavailable'; end if;
  insert into public.audit_logs(actor_id,action,target_user_id,metadata)
    values(actor,case when actor=p_member then 'CLASS_LEAVE' else 'CLASS_REMOVE_MEMBER' end,p_member,jsonb_build_object('turma_id',p_class));
  return 'removed';
end $$;

-- Admin role management: no self change, no grant/revoke admin, explicit expected role, strong MFA and audit.
create function sprach_access_private.change_role(p_target uuid,p_expected text,p_new text) returns text
language plpgsql security definer set search_path = '' as $$
declare actor uuid:=auth.uid(); actor_now text; old_role text;
begin
  if actor is null or p_target is null or actor=p_target or coalesce(auth.jwt()->>'aal','')<>'aal2'
     or sprach_access_private.actor_role() is distinct from 'admin' then return 'denied'; end if;
  if p_expected is null or p_new is null or p_expected not in ('student','teacher') or p_new not in ('student','teacher') or p_new=p_expected then return 'denied'; end if;
  select role into actor_now from public.perfis where user_id=actor for share;
  if actor_now is distinct from 'admin' then return 'denied'; end if;
  select role into old_role from public.perfis where user_id=p_target for update;
  if old_role is distinct from p_expected then return 'unavailable'; end if;
  if p_new='student' and exists(select 1 from public.turmas where professor_id=p_target) then return 'blocked'; end if;
  if p_new='teacher' and exists(select 1 from public.turma_membros where user_id=p_target) then return 'blocked'; end if;
  update public.perfis set role=p_new,updated_at=pg_catalog.statement_timestamp() where user_id=p_target;
  insert into public.audit_logs(actor_id,action,target_user_id,metadata)
    values(actor,'ROLE_CHANGE',p_target,jsonb_build_object('previous_role',old_role,'new_role',p_new));
  return 'changed';
end $$;
revoke all on function sprach_access_private.join_class(text),sprach_access_private.remove_member(uuid,uuid),sprach_access_private.change_role(uuid,text,text) from public,anon,authenticated;
grant execute on function sprach_access_private.join_class(text),sprach_access_private.remove_member(uuid,uuid),sprach_access_private.change_role(uuid,text,text) to authenticated;
-- Public RPCs are invokers; checked privileged work remains in non-exposed schema.
create function public.sprach_join_class(p_code text) returns text language sql security invoker set search_path = '' as $$
  select sprach_access_private.join_class(p_code)
$$;
create function public.sprach_remove_member(p_class uuid,p_member uuid) returns text language sql security invoker set search_path = '' as $$
  select sprach_access_private.remove_member(p_class,p_member)
$$;
create function public.sprach_change_role(p_target uuid,p_expected text,p_new text) returns text language sql security invoker set search_path = '' as $$
  select sprach_access_private.change_role(p_target,p_expected,p_new)
$$;
revoke all on function public.sprach_join_class(text),public.sprach_remove_member(uuid,uuid),public.sprach_change_role(uuid,text,text) from public,anon,authenticated;
grant execute on function public.sprach_join_class(text),public.sprach_remove_member(uuid,uuid),public.sprach_change_role(uuid,text,text) to authenticated;
commit;
