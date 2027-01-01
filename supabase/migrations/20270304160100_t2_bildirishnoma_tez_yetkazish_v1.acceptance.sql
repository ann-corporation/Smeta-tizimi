-- Faqat o'qiydi. Hammasi true bo'lishi kerak.
select to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is not null as pg_net_bor,
  (select count(*) = 1 and bool_and(active) and min(schedule) = '2-59/5 * * * *' from cron.job where jobname = 't2-bildirishnoma-turt') as fon_ishi_bitta,
  (select relrowsecurity from pg_class where oid = 'public.t2_bildirishnoma_chipta'::regclass) as rls_yoqilgan,
  not has_table_privilege('authenticated', 'public.t2_bildirishnoma_chipta', 'select') and not has_table_privilege('anon', 'public.t2_bildirishnoma_chipta', 'select') as jadval_yopiq,
  not has_function_privilege('authenticated', 'public.t2_bildirishnoma_turt_v1()', 'execute')
    and not has_function_privilege('anon', 'public.t2_bildirishnoma_chipta_ol_v1(text)', 'execute')
    and has_function_privilege('service_role', 'public.t2_bildirishnoma_chipta_ol_v1(text)', 'execute') as faqat_service_role;
