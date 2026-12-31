-- Acceptance 20270302220000 (faqat o'qiydi). Har qator ok = true bo'lishi shart.
select 'funksiyalar' as tekshiruv, count(*) = 2 as ok from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('t2_chizma_kutilmoqda_v1', 't2_chizma_tasir_belgi_v1') and p.prosecdef and p.provolatile = 's'
union all
select 'faqat service_role', bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')
        and has_function_privilege('service_role', p.oid, 'execute'))
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('t2_chizma_kutilmoqda_v1', 't2_chizma_tasir_belgi_v1')
union all
select 'fayl yo''li tegilmagan', count(*) = 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 't2_chizma_fayl_ol_v1' and pg_get_functiondef(p.oid) not like '%kutilgan_aloqalar%';
