-- Acceptance 20270302150000 (faqat o'qiydi). Aniq 2 qator qaytadi, har birida ok = true bo'lishi shart.
select 'funksiyalar' as tekshiruv, count(*) = 3 as ok from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('_t2_zakazchik_egasi_v1', 't2_zakazchik_hajm_v1', 't2_zakazchik_sverka_v1') and p.prosecdef
union all
select 'faqat service_role', coalesce(bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')
        and has_function_privilege('service_role', p.oid, 'execute')), false)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('_t2_zakazchik_egasi_v1', 't2_zakazchik_hajm_v1', 't2_zakazchik_sverka_v1');
