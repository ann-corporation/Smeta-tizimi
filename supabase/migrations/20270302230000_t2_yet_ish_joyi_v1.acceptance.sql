-- Acceptance 20270302230000 (faqat o'qiydi). Aniq 3 qator qaytadi, har birida ok = true bo'lishi shart.
select 'funksiyalar' as tekshiruv, count(*) = 4 as ok from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('t2_yet_prays_v1', 't2_yet_prays_saqla_v1', 't2_yet_rekvizit_v1', 't2_yet_qarz_v1') and p.prosecdef
union all
select 'faqat service_role', coalesce(bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')
        and has_function_privilege('service_role', p.oid, 'execute')), false)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('t2_yet_prays_v1', 't2_yet_prays_saqla_v1', 't2_yet_rekvizit_v1', 't2_yet_qarz_v1')
union all
select 'jadvallar RLS bilan', count(*) = 2 from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname in ('t2_yet_prays', 't2_yet_prays_amal') and c.relrowsecurity;
