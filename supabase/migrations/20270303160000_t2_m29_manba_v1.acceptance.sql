-- Acceptance 20270303160000 (faqat o'qiydi). Aniq 4 qator qaytadi, har birida ok = true bo'lishi shart.
select 'funksiyalar: definer, stable' as tekshiruv, count(*) = 2 as ok from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('t2_m29_manba_v1', 't2_sklad_mjsh_holat_v1') and p.prosecdef and p.provolatile = 's'
union all
select 'faqat service_role', coalesce(bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')
        and has_function_privilege('service_role', p.oid, 'execute')), false)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('t2_m29_manba_v1', 't2_sklad_mjsh_holat_v1')
union all
select 'qabul qilingan spisaniya qatorlari qaytadi', position('''bugalter_kutmoqda'', ''qabul_qilindi'') then t.qatorlar' in pg_get_functiondef('public.t2_sklad_mjsh_holat_v1(bigint,bigint,bigint)'::regprocedure)) > 0
union all
select 'eski to''g''ridan chiqimlar alohida qaytadi', position('''togridan'', v_togridan' in pg_get_functiondef('public.t2_m29_manba_v1(bigint,bigint,bigint)'::regprocedure)) > 0;
