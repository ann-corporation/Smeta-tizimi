-- Acceptance 20270303202000 (faqat o'qiydi). Har qator ok = true bo'lishi shart. Rol migratsiyasidan oldin ham, keyin ham o'tadi.
with f as (
  select p.oid, p.proname::text as nom, p.prosrc, p.prosecdef, p.provolatile, coalesce(array_to_string(p.proconfig, ','), '') as cfg
    from pg_proc p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('_t2_aosr_ijro_huquq_v1', '_t2_aosr_ijro_geodezist_obyekt_v1', '_t2_aosr_ijro_yozish_rad_v1', 't2_aosr_ijro_sxema_yoz_v1', 't2_aosr_ijro_geodez_yoz_v1',
       't2_aosr_ijro_bekor_v1', 't2_aosr_ijro_royxat_v1', 't2_aosr_ijro_geodezist_v1', 't2_aosr_ijro_geodezist_reja_v1'))
select 'funksiyalar' as tekshiruv, count(*) = 9 as ok from f
union all select 'definer va search_path', bool_and(prosecdef and cfg like '%search_path=public%') from f
union all select 'faqat service_role', bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')
    and has_function_privilege('service_role', oid, 'execute')) from f
union all select 'o''qish stable (GET)', bool_and(provolatile = 's') from f where nom in ('t2_aosr_ijro_royxat_v1', 't2_aosr_ijro_geodezist_v1', 't2_aosr_ijro_geodezist_reja_v1')
union all select 'yozuvchilar yangi eshikdan', bool_and(prosrc like '%_t2_aosr_ijro_yozish_rad_v1%') from f where nom in ('t2_aosr_ijro_sxema_yoz_v1', 't2_aosr_ijro_geodez_yoz_v1')
union all select 'bekor: faqat o''ziniki', bool_and(prosrc like '%BEGONA_YOZUV%') from f where nom = 't2_aosr_ijro_bekor_v1'
union all select 'versiya qo''riqchisi', count(*) = 0 from public.t2_versiya_xabardorlik_audit_v1() a where a.nom in (select nom from f);
