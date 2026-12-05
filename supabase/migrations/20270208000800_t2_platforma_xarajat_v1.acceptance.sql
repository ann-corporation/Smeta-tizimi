-- Acceptance 20270208000800_t2_platforma_xarajat_v1 (faqat o'qish).
select 'ACC1' as t, to_regclass('public.t2_platforma_xarajat') is not null
   and (select relrowsecurity from pg_class where oid = 'public.t2_platforma_xarajat'::regclass) as ok;
select 'ACC2' as t,
       has_function_privilege('service_role', 'public.t2_boshqaruv_xarajat_royxat_v1(bigint,date,date)', 'execute')
   and has_function_privilege('service_role', 'public.t2_boshqaruv_xarajat_saqla_v1(bigint,date,text,text,numeric,text,text,uuid)', 'execute')
   and not has_function_privilege('authenticated', 'public.t2_boshqaruv_xarajat_saqla_v1(bigint,date,text,text,numeric,text,text,uuid)', 'execute')
   and not has_table_privilege('authenticated', 'public.t2_platforma_xarajat', 'select') as ok;
