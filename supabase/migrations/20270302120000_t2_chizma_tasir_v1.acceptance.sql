-- Acceptance 20270302120000 (faqat o'qiydi). Har qator ok = true bo'lishi shart.
select 'ustun' as tekshiruv, count(*) = 1 as ok from information_schema.columns
 where table_schema = 'public' and table_name = 't2_chizma_revizya' and column_name = 'tasir_bolimlar'
union all
select 'funksiyalar', count(*) = 3 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('t2_chizma_bolimlar_v1', 't2_chizma_bolim_belgila_v1', 't2_chizma_tasir_karta_v1') and p.prosecdef
union all
select 'faqat service_role', bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')
        and has_function_privilege('service_role', p.oid, 'execute'))
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('t2_chizma_bolimlar_v1', 't2_chizma_bolim_belgila_v1', 't2_chizma_tasir_karta_v1');
