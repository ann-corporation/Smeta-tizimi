-- Acceptance 20270304120100 (faqat o'qiydi). Har qator ok = true bo'lishi shart.
with f as (
  select p.oid, p.proname::text as nom, p.provolatile, p.prosecdef, coalesce(array_to_string(p.proconfig, ','), '') as cfg
    from pg_proc p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('_t2_aosr_ijro_chokish_hisob_v1', '_t2_aosr_ijro_chokish_signal_v1', 't2_aosr_ijro_chokish_yoz_v1', 't2_aosr_ijro_geodezist_chokish_v1'))
select 'funksiyalar' as tekshiruv, count(*) = 4 as ok from f
union all select 'definer va search_path', bool_and(prosecdef and cfg like '%search_path=public%') from f
union all select 'faqat service_role', bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')
    and has_function_privilege('service_role', oid, 'execute')) from f
union all select 'o''qish stable (GET)', bool_and(provolatile = 's') from f where nom = 't2_aosr_ijro_geodezist_chokish_v1'
union all select 'jadvallar yopiq', bool_and(c.relrowsecurity and not has_table_privilege('anon', c.oid, 'select') and not has_table_privilege('authenticated', c.oid, 'select'))
    from pg_class c where c.oid in ('public.t2_aosr_ijro_marka'::regclass, 'public.t2_aosr_ijro_chokish'::regclass);
