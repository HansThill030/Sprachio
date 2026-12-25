-- Read-only assertion of staging grants, AFTER applying the reviewed candidate in isolated staging.
do $$
begin
  if has_table_privilege('authenticated','public.perfis','UPDATE') or
     has_table_privilege('authenticated','public.turma_membros','INSERT') or
     has_table_privilege('authenticated','public.turma_membros','DELETE') or
     has_table_privilege('authenticated','public.entregas_turma','UPDATE') or
     has_table_privilege('authenticated','public.audit_logs','INSERT') or
     has_table_privilege('authenticated','public.turmas','TRUNCATE') or
     has_table_privilege('authenticated','public.aufgabas_turma','DELETE') then
    raise exception 'unexpected direct table privilege';
  end if;
  if has_any_column_privilege('authenticated','public.perfis','UPDATE') or
     has_any_column_privilege('authenticated','public.entregas_turma','UPDATE') then
    raise exception 'unexpected direct column privilege';
  end if;
  if has_function_privilege('anon','public.sprach_join_class(text)','EXECUTE') or
     has_function_privilege('anon','public.sprach_change_role(uuid,text,text)','EXECUTE') or
     not has_function_privilege('authenticated','public.sprach_join_class(text)','EXECUTE') then
    raise exception 'unexpected RPC execute grant';
  end if;
end $$;
