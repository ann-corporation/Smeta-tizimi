-- Schema/grant smoke. Xatti-harakat: node supabase/tests/jarvis-ctx-pglite.mjs (sintetik).
begin;
do $$
declare f text;
begin
  if to_regclass('public.t2_jarvis_ctx') is null then raise exception 'JARVIS_CTX_TABLE_MISSING'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_jarvis_ctx'::regclass) then raise exception 'JARVIS_CTX_RLS_OFF'; end if;
  if has_table_privilege('anon', 'public.t2_jarvis_ctx', 'select') or has_table_privilege('authenticated', 'public.t2_jarvis_ctx', 'select') then raise exception 'JARVIS_CTX_TABLE_OPEN'; end if;
  foreach f in array array['public.t2_jarvis_ctx_ol_v1(bigint,bigint,text)', 'public.t2_jarvis_ctx_yoz_v1(bigint,bigint,text,jsonb)', 'public.t2_jarvis_ctx_tozala_v1(integer)'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') or not has_function_privilege('service_role', f, 'execute') then
      raise exception 'JARVIS_CTX_GRANTS_INVALID %', f;
    end if;
  end loop;
  raise notice 'JARVIS_CTX_SCHEMA_GUARD_PASS';
end $$;
rollback;
