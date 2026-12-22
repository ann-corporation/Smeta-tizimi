-- Acceptance: 20270212013600_t2_ai_xotira_v1. Faqat o'qiydi.
do $$
declare f text;
begin
  if to_regclass('public.t2_ai_xotira_amal') is null then raise exception 'ACCEPT: t2_ai_xotira_amal yoq'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_agent_xotira' and column_name = 'obyekt_id')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_agent_xotira' and column_name = 'havola')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_agent_xotira' and column_name = 'muallif_id') then
    raise exception 'ACCEPT: t2_agent_xotira ustunlari yoq'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_agent_xotira'::regclass)
     or not (select relrowsecurity from pg_class where oid = 'public.t2_ai_xotira_amal'::regclass) then raise exception 'ACCEPT: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_agent_xotira', 'select') or has_table_privilege('authenticated', 'public.t2_agent_xotira', 'select')
     or has_table_privilege('anon', 'public.t2_ai_xotira_amal', 'select') or has_table_privilege('authenticated', 'public.t2_ai_xotira_amal', 'select') then
    raise exception 'ACCEPT: jadval ochiq'; end if;
  foreach f in array array['public.t2_ai_xotira_royxat_v1(bigint,bigint,bigint,text)',
                            'public.t2_ai_xotira_yoz_v1(bigint,bigint,text,bigint,text,bigint,text,text,jsonb,text)',
                            'public.t2_ai_xotira_ochir_v1(bigint,bigint,bigint,text)',
                            'public.t2_smeta_xotira_v1(bigint,bigint)'] loop
    if to_regprocedure(f) is null then raise exception 'ACCEPT: % yoq', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception 'ACCEPT: % ochiq', f; end if;
    if not has_function_privilege('service_role', f, 'execute') then raise exception 'ACCEPT: % service_role huquqi yoq', f; end if;
  end loop;
  if not public._t2_ai_xotira_maxfiy('parolim: abc12345') or not public._t2_ai_xotira_maxfiy('SMS kod 482913') or public._t2_ai_xotira_maxfiy('javoblarni qisqa yoz') then
    raise exception 'ACCEPT: maxfiy filtri noto''g''ri'; end if;
end $$;
