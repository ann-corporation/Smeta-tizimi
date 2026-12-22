-- Acceptance: 20270212012500_t2_ish_tashkil_v1 (faqat SELECT; hamma qator true bo'lishi kerak)
select 'jadvallar bor' as tekshiruv,
  to_regclass('public.t2_qaror') is not null and to_regclass('public.t2_topilma') is not null and to_regclass('public.t2_topilma_otish') is not null
  and to_regclass('public.t2_holat_surat') is not null and to_regclass('public.t2_ish_joyi_hozir') is not null as ok
union all select 'topshiriq ustunlari',
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 't2_topshiriq'
     and column_name in ('savol', 'kutayotgan_foydalanuvchi_id', 'natija_fayl')) = 3
union all select 'funksiyalar bor',
  to_regprocedure('public.t2_topshiriq_belgi_v1(bigint,bigint,uuid,bigint,integer,boolean,bigint,text)') is not null
  and to_regprocedure('public.t2_ochiq_savollar_v1(bigint,bigint,bigint,integer)') is not null
  and to_regprocedure('public.t2_qaror_yoz_v1(bigint,bigint,uuid,bigint,bigint,text,text,text,date,text,bigint)') is not null
  and to_regprocedure('public.t2_qaror_royxat_v1(bigint,bigint,bigint,bigint,boolean,integer)') is not null
  and to_regprocedure('public.t2_topilma_yoz_v1(bigint,bigint,uuid,bigint,bigint,text,text,numeric,text,text,text)') is not null
  and to_regprocedure('public.t2_topilma_otish_v1(bigint,bigint,uuid,bigint,integer,text,text,text)') is not null
  and to_regprocedure('public.t2_topilma_royxat_v1(bigint,bigint,bigint,text,integer)') is not null
  and to_regprocedure('public.t2_holat_yoz_v1(bigint,bigint,uuid,bigint,text,numeric,text,text,bigint)') is not null
  and to_regprocedure('public.t2_holat_ol_v1(bigint,bigint,bigint,text)') is not null
  and to_regprocedure('public.t2_ish_joyi_belgila_v1(bigint,bigint,bigint,text,text,text,integer)') is not null
  and to_regprocedure('public.t2_ish_joyi_chiq_v1(bigint,bigint,bigint,text,text)') is not null
  and to_regprocedure('public.t2_ish_joyi_royxat_v1(bigint,bigint,bigint)') is not null
union all select 'RLS yoqilgan',
  (select bool_and(relrowsecurity) from pg_class where oid in ('public.t2_qaror'::regclass, 'public.t2_topilma'::regclass,
     'public.t2_topilma_otish'::regclass, 'public.t2_holat_surat'::regclass, 'public.t2_ish_joyi_hozir'::regclass))
union all select 'anon/authenticated jadvalga kira olmaydi',
  not has_table_privilege('anon', 'public.t2_qaror', 'select') and not has_table_privilege('authenticated', 'public.t2_holat_surat', 'select')
  and not has_table_privilege('authenticated', 'public.t2_ish_joyi_hozir', 'select') and not has_table_privilege('authenticated', 'public.t2_topilma', 'select')
union all select 'funksiyalar faqat service_role',
  has_function_privilege('service_role', 'public.t2_holat_ol_v1(bigint,bigint,bigint,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_holat_yoz_v1(bigint,bigint,uuid,bigint,text,numeric,text,text,bigint)', 'execute')
  and not has_function_privilege('anon', 'public.t2_ish_joyi_belgila_v1(bigint,bigint,bigint,text,text,text,integer)', 'execute');
