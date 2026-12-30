-- Acceptance 20270303162100 (faqat o'qiydi). Aniq 3 qator qaytadi, har birida ok = true bo'lishi shart.
with f(nom, imzo) as (values ('qabul', 'public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)'), ('yuborilgan', 'public._t2_nazorat_hujjat_yuborilgan_v1(bigint,bigint,bigint)'))
select 'faqat service_role: ' || nom as tekshiruv,
  coalesce(not has_function_privilege('anon', to_regprocedure(imzo), 'execute') and not has_function_privilege('authenticated', to_regprocedure(imzo), 'execute')
    and has_function_privilege('service_role', to_regprocedure(imzo), 'execute'), false) as ok from f
union all
select 'yangi ta''rif', coalesce(pg_get_functiondef(to_regprocedure('public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)')) like '%t2_aosr_ijro_sxema%', false);
