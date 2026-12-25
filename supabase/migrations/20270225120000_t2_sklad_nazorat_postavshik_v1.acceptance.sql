-- Faqat o'qish tekshiruvi (migratsiyadan keyin). Hammasi ok = true bo'lishi kerak.
select 'ustun_postavshik' as tekshiruv, exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_sklad_harakat' and column_name = 'postavshik') as ok
union all select 'funksiya_postavshik', pg_get_functiondef('public.t2_sklad_kirish_nazorat_royxat_v1(bigint,bigint,bigint)'::regprocedure) like '%h.postavshik%'
union all select 'funksiya_kontragent_yoq', pg_get_functiondef('public.t2_sklad_kirish_nazorat_royxat_v1(bigint,bigint,bigint)'::regprocedure) not like '%h.kontragent%'
union all select 'service_role', has_function_privilege('service_role', 'public.t2_sklad_kirish_nazorat_royxat_v1(bigint,bigint,bigint)', 'execute')
union all select 'anon_yoq', not has_function_privilege('anon', 'public.t2_sklad_kirish_nazorat_royxat_v1(bigint,bigint,bigint)', 'execute')
union all select 'authenticated_yoq', not has_function_privilege('authenticated', 'public.t2_sklad_kirish_nazorat_royxat_v1(bigint,bigint,bigint)', 'execute');
