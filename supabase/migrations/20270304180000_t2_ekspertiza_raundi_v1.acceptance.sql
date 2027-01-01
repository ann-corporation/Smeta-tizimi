-- Faqat o'qiydi. Hammasi true bo'lishi kerak.
select
  (select count(*) = 3 and bool_and(relrowsecurity) from pg_class where oid in ('public.t2_hujjat_ekspertiza'::regclass, 'public.t2_hujjat_ekspertiza_raund'::regclass, 'public.t2_hujjat_ekspertiza_izoh'::regclass)) as rls_yoqilgan,
  not has_table_privilege('authenticated', 'public.t2_hujjat_ekspertiza_izoh', 'select') and not has_table_privilege('anon', 'public.t2_hujjat_ekspertiza', 'select') as jadval_yopiq,
  not has_function_privilege('authenticated', 'public.t2_hujjat_ekspertiza_amal_v1(bigint,bigint,bigint,text,jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.t2_hujjat_ekspertiza_tafsilot_v1(bigint,bigint,bigint)', 'execute')
    and has_function_privilege('service_role', 'public.t2_hujjat_ekspertiza_izoh_v1(bigint,bigint,bigint,text,jsonb,uuid)', 'execute') as faqat_service_role,
  (select count(*) = 10 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like '%t2\_hujjat\_ekspertiza\_%') as funksiyalar_toliq;
