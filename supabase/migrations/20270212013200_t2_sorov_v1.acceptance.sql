-- Acceptance: 20270212013200_t2_sorov_v1 (faqat SELECT; natija bo'sh bo'lmasligi va hamma qator true bo'lishi kerak)
select 'jadval bor' as tekshiruv, to_regclass('public.t2_sorov_hujjat') is not null as ok
union all select 'ol funksiyasi', to_regprocedure('public.t2_sorov_ol_v1(bigint,bigint)') is not null
union all select 'saqla funksiyasi', to_regprocedure('public.t2_sorov_saqla_v1(bigint,bigint,text,jsonb,integer)') is not null
union all select 'RLS yoqilgan', (select relrowsecurity from pg_class where oid = 'public.t2_sorov_hujjat'::regclass)
union all select 'anon/authenticated jadvalga kira olmaydi',
  not has_table_privilege('anon', 'public.t2_sorov_hujjat', 'select') and not has_table_privilege('authenticated', 'public.t2_sorov_hujjat', 'select')
union all select 'funksiyalar faqat service_role',
  has_function_privilege('service_role', 'public.t2_sorov_saqla_v1(bigint,bigint,text,jsonb,integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_sorov_saqla_v1(bigint,bigint,text,jsonb,integer)', 'execute')
  and not has_function_privilege('anon', 'public.t2_sorov_ol_v1(bigint,bigint)', 'execute');
