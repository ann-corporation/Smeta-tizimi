-- Acceptance: 20270212012800_t2_ozgarish_reestr_v1 (faqat SELECT; hamma qator true bo'lishi kerak)
select 'jadval bor' as tekshiruv, to_regclass('public.t2_ozgarish_reestr') is not null as ok
union all select 'ol funksiyasi', to_regprocedure('public.t2_ozgarish_reestr_ol_v1(bigint,bigint,bigint)') is not null
union all select 'yoz funksiyasi', to_regprocedure('public.t2_ozgarish_reestr_yoz_v1(bigint,bigint,bigint,bigint,text,text,text,uuid,text,text,bigint,bigint)') is not null
union all select 'RLS yoqilgan', (select relrowsecurity from pg_class where oid = 'public.t2_ozgarish_reestr'::regclass)
union all select 'bir zamena - bir yozuv (noyob indeks)', to_regclass('public.t2_ozgarish_reestr_qator_uq') is not null
union all select 'anon/authenticated jadvalga kira olmaydi',
  not has_table_privilege('anon', 'public.t2_ozgarish_reestr', 'select') and not has_table_privilege('authenticated', 'public.t2_ozgarish_reestr', 'select')
union all select 'funksiyalar faqat service_role',
  has_function_privilege('service_role', 'public.t2_ozgarish_reestr_yoz_v1(bigint,bigint,bigint,bigint,text,text,text,uuid,text,text,bigint,bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_ozgarish_reestr_yoz_v1(bigint,bigint,bigint,bigint,text,text,text,uuid,text,text,bigint,bigint)', 'execute')
  and not has_function_privilege('anon', 'public.t2_ozgarish_reestr_ol_v1(bigint,bigint,bigint)', 'execute');
