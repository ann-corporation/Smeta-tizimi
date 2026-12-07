-- Read-only acceptance after 20270125000001, the standalone concurrent 02, and 04.
do $$
declare
  signature text;
  routine regprocedure;
begin
  foreach signature in array array[
    'public.t2_studio_resurs_kalit_v1(text)',
    'public.t2_studio_resurs_tajriba_v1(bigint,bigint,text[])',
    'public.t2_studio_ish_amaliyot_qidir_v1(bigint,bigint,text[])'
  ] loop
    routine := to_regprocedure(signature);
    if routine is null then
      raise exception 'STUDIO_USAGE_ROUTINE_MISSING: %', signature;
    end if;
    if not has_function_privilege('service_role', routine, 'execute')
       or has_function_privilege('anon', routine, 'execute')
       or has_function_privilege('authenticated', routine, 'execute') then
      raise exception 'STUDIO_USAGE_GRANT_MISMATCH: %', signature;
    end if;
  end loop;
  if not exists (
    select from pg_index
    where indexrelid = to_regclass('public.t2_studio_resurs_tajriba_kod_idx')
      and indrelid = 'public.t2_qator'::regclass
      and indisvalid and indisready
  ) then
    raise exception 'STUDIO_USAGE_INDEX_INVALID';
  end if;
end $$;
