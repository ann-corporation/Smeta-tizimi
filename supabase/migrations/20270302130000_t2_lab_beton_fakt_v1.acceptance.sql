-- ACCEPTANCE 20270302130000: hamma qator ok=true bo'lishi shart (faqat katalog o'qiladi).
select 'funksiya bor' as nom, to_regprocedure('public.t2_lab_beton_fakt_v1(bigint,bigint)') is not null as ok
union all select 'anon yopiq', not has_function_privilege('anon', 'public.t2_lab_beton_fakt_v1(bigint,bigint)', 'execute')
union all select 'authenticated yopiq', not has_function_privilege('authenticated', 'public.t2_lab_beton_fakt_v1(bigint,bigint)', 'execute')
union all select 'service_role ochiq', has_function_privilege('service_role', 'public.t2_lab_beton_fakt_v1(bigint,bigint)', 'execute')
union all select 'security definer + stable', (select prosecdef and provolatile = 's' from pg_proc where oid = 'public.t2_lab_beton_fakt_v1(bigint,bigint)'::regprocedure)
union all select 'a''zolik tekshiruvi', position('_t2_lab_azo' in pg_get_functiondef('public.t2_lab_beton_fakt_v1(bigint,bigint)'::regprocedure)) > 0;
