-- Acceptance: 20270222180000_t2_aosr_jurnal_v1 (faqat SELECT; hamma qator ok = true bo'lishi kerak)
select 'jadvallar bor' as tekshiruv,
  to_regclass('public.t2_aosr_jurnal_operation') is not null and to_regclass('public.t2_aosr_jurnal_kun') is not null
  and to_regclass('public.t2_aosr_jurnal_yozuv') is not null as ok
union all select 'funksiyalar bor',
  to_regprocedure('public.t2_aosr_jurnal_kun_yoz_v1(bigint,bigint,uuid,bigint,date,integer,jsonb,boolean)') is not null
  and to_regprocedure('public.t2_aosr_jurnal_import_v1(bigint,bigint,uuid,bigint,jsonb)') is not null
  and to_regprocedure('public.t2_aosr_jurnal_yozuv_yoz_v1(bigint,bigint,uuid,bigint,bigint,integer,text,date,jsonb,jsonb)') is not null
  and to_regprocedure('public.t2_aosr_jurnal_yozuv_bekor_v1(bigint,bigint,uuid,bigint,text)') is not null
  and to_regprocedure('public.t2_aosr_jurnal_ol_v1(bigint,bigint,jsonb)') is not null
union all select 'RLS yoqilgan',
  (select bool_and(relrowsecurity) from pg_class where oid in ('public.t2_aosr_jurnal_operation'::regclass, 'public.t2_aosr_jurnal_kun'::regclass, 'public.t2_aosr_jurnal_yozuv'::regclass))
union all select 'anon/authenticated jadvalga kirmaydi',
  not exists (select 1 from information_schema.role_table_grants g where g.table_schema = 'public' and g.table_name like 't2\_aosr\_jurnal\_%' escape '\' and g.grantee in ('anon', 'authenticated', 'PUBLIC'))
union all select 'funksiyalar faqat service_role',
  not has_function_privilege('anon', 'public.t2_aosr_jurnal_ol_v1(bigint,bigint,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_aosr_jurnal_kun_yoz_v1(bigint,bigint,uuid,bigint,date,integer,jsonb,boolean)', 'execute')
  and has_function_privilege('service_role', 'public.t2_aosr_jurnal_yozuv_yoz_v1(bigint,bigint,uuid,bigint,bigint,integer,text,date,jsonb,jsonb)', 'execute');
