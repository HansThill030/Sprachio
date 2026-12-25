-- Run ONLY against a fresh isolated staging database AFTER reviewing ai_quota_candidate.sql.
-- All fixture data rolled back. No calls to the Gemini provider.
begin;
do $$
begin
  if exists(select 1 from sprach_ai_private.global_day where day=(statement_timestamp() at time zone 'UTC')::date) then
    raise exception 'test requires empty staging quota day';
  end if;
  if has_function_privilege('anon','public.sprach_reserve_ai_quota(uuid,uuid,text,integer)','EXECUTE') or
     has_function_privilege('authenticated','public.sprach_reserve_ai_quota(uuid,uuid,text,integer)','EXECUTE') or
     not has_function_privilege('service_role','public.sprach_reserve_ai_quota(uuid,uuid,text,integer)','EXECUTE') then
    raise exception 'unexpected execute grants';
  end if;
end $$;
set local role service_role;
do $$
declare
  user_id uuid;
  request_id uuid;
  result text;
  i integer;
  j integer;
begin
  -- Thirty-nine plus one calls for each of ten independent synthetic users.
  for i in 1..10 loop
    user_id := gen_random_uuid();
    for j in 1..40 loop
      request_id := gen_random_uuid();
      result := public.sprach_reserve_ai_quota(user_id,request_id,'practice',128);
      if result is distinct from 'reserved' then raise exception 'reservation failed: %',result; end if;
      if public.sprach_reserve_ai_quota(user_id,request_id,'practice',128) is distinct from 'duplicate' then
        raise exception 'duplicate reservation not rejected';
      end if;
    end loop;
    if public.sprach_reserve_ai_quota(user_id,gen_random_uuid(),'practice',128) is distinct from 'limit' then
      raise exception 'daily per-user limit not respected';
    end if;
  end loop;
  if public.sprach_reserve_ai_quota(gen_random_uuid(),gen_random_uuid(),'practice',128) is distinct from 'limit' then
    raise exception 'global limit not respected';
  end if;
  if (select calls from sprach_ai_private.global_day where day=(statement_timestamp() at time zone 'UTC')::date) is distinct from 400 then
    raise exception 'counter mismatch';
  end if;
end $$;
rollback;
