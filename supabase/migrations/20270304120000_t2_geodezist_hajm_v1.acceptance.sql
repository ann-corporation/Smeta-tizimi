-- Acceptance 20270304120000 (faqat o'qiydi). Har qator ok = true bo'lishi shart.
with f as (
  select p.oid, p.proname::text as nom, p.prosrc, p.prosecdef, p.provolatile, coalesce(array_to_string(p.proconfig, ','), '') as cfg
    from pg_proc p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('_t2_aosr_ijro_son_v1', '_t2_aosr_ijro_birlik_v1', '_t2_aosr_ijro_hajm_hisob_v1', '_t2_aosr_ijro_fakt_oraliq_v1', '_t2_aosr_ijro_olchov_rad_v1', '_t2_aosr_ijro_olchov_yoza_v1', '_t2_aosr_ijro_hajm_eskirgan_v1',
       't2_aosr_ijro_hajm_yoz_v1', 't2_aosr_ijro_hajm_holat_v1', 't2_aosr_ijro_geodezist_hajm_v1'))
select 'funksiyalar' as tekshiruv, count(*) = 10 as ok from f
union all select 'search_path', bool_and(cfg like '%search_path=public%') from f
union all select 'faqat service_role', bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')
    and has_function_privilege('service_role', oid, 'execute')) from f
union all select 'o''qish stable (GET)', bool_and(provolatile = 's') from f where nom = 't2_aosr_ijro_geodezist_hajm_v1'
union all select 'faktni o''zi yozmaydi', bool_and(prosrc not like '%t2_fakt_yoz%' and prosrc not like '%into public.t2_akt%') from f
union all select 'jadvallar yopiq', bool_and(c.relrowsecurity and not has_table_privilege('anon', c.oid, 'select') and not has_table_privilege('authenticated', c.oid, 'select'))
    from pg_class c where c.oid in ('public.t2_aosr_ijro_hajm'::regclass, 'public.t2_aosr_ijro_hajm_bog'::regclass)
union all select 'hisob: 10x10, qazish 1 m = 100 m3', (public._t2_aosr_ijro_hajm_hisob_v1('setka', '{"a":10,"b":10,"ustun":2,"qator":2,"tugunlar":[{"z1":5,"z2":4},{"z1":5,"z2":4},{"z1":5,"z2":4},{"z1":5,"z2":4}]}')->>'kesish')::numeric = 100
union all select 'tasdiqda eskirgan syomka to''xtaydi', position('/*GEO-1*/' in pg_get_functiondef('public.t2_usta_fakt_qaror_v1(bigint,bigint,bigint[],text,text,uuid)'::regprocedure)) > 0
union all select 'versiya qo''riqchisi', count(*) = 0 from public.t2_versiya_xabardorlik_audit_v1() a where a.nom in (select nom from f);
