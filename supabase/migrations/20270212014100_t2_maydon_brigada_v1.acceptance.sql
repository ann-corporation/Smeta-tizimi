-- Acceptance: 20270212014100_t2_maydon_brigada_v1 (faqat SELECT; hamma qator ok = true bo'lishi kerak)
select 'jadvallar bor' as tekshiruv,
  to_regclass('public.t2_maydon_operation') is not null and to_regclass('public.t2_maydon_brigada') is not null
  and to_regclass('public.t2_maydon_brigada_azo') is not null and to_regclass('public.t2_maydon_davomat') is not null
  and to_regclass('public.t2_maydon_prostoy') is not null and to_regclass('public.t2_maydon_material_sorov') is not null
  and to_regclass('public.t2_maydon_naryad_imzo') is not null and to_regclass('public.t2_maydon_kunlik_hisobot') is not null as ok
union all select 'funksiyalar bor',
  to_regprocedure('public.t2_maydon_brigada_saqla_v1(bigint,bigint,uuid,bigint,integer,text,bigint,text)') is not null
  and to_regprocedure('public.t2_maydon_brigada_azo_v1(bigint,bigint,uuid,bigint,bigint,text,date)') is not null
  and to_regprocedure('public.t2_maydon_davomat_yoz_v1(bigint,bigint,uuid,bigint,date,jsonb)') is not null
  and to_regprocedure('public.t2_maydon_prostoy_yoz_v1(bigint,bigint,uuid,bigint,date,numeric,text,text,bigint,bigint,integer,text)') is not null
  and to_regprocedure('public.t2_maydon_prostoy_bekor_v1(bigint,bigint,uuid,bigint,text)') is not null
  and to_regprocedure('public.t2_maydon_material_sorov_v1(bigint,bigint,uuid,bigint,bigint,bigint,numeric,date,text)') is not null
  and to_regprocedure('public.t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)') is not null
  and to_regprocedure('public.t2_maydon_kunlik_hisobot_v1(bigint,bigint,uuid,bigint,date,jsonb)') is not null
  and to_regprocedure('public.t2_maydon_ol_v1(bigint,bigint,text,jsonb)') is not null
union all select 'RLS yoqilgan',
  (select bool_and(relrowsecurity) from pg_class where oid in ('public.t2_maydon_operation'::regclass, 'public.t2_maydon_brigada'::regclass,
     'public.t2_maydon_brigada_azo'::regclass, 'public.t2_maydon_davomat'::regclass, 'public.t2_maydon_prostoy'::regclass,
     'public.t2_maydon_material_sorov'::regclass, 'public.t2_maydon_naryad_imzo'::regclass, 'public.t2_maydon_kunlik_hisobot'::regclass))
union all select 'anon/authenticated jadvalga kira olmaydi',
  not has_table_privilege('anon', 'public.t2_maydon_davomat', 'select') and not has_table_privilege('authenticated', 'public.t2_maydon_prostoy', 'select')
  and not has_table_privilege('authenticated', 'public.t2_maydon_kunlik_hisobot', 'select') and not has_table_privilege('authenticated', 'public.t2_maydon_brigada_azo', 'insert')
union all select 'funksiyalar faqat service_role',
  has_function_privilege('service_role', 'public.t2_maydon_ol_v1(bigint,bigint,text,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_maydon_davomat_yoz_v1(bigint,bigint,uuid,bigint,date,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.t2_maydon_material_sorov_v1(bigint,bigint,uuid,bigint,bigint,bigint,numeric,date,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_maydon_kunlik_hisobot_v1(bigint,bigint,uuid,bigint,date,jsonb)', 'execute')
union all select 'security definer va qat''iy search_path',
  (select bool_and(p.prosecdef and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=%')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 't2_maydon_%' or p.proname like '_t2_maydon_%'))
union all select 'naryad imzosi: har rolda bitta',
  exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 't2_maydon_naryad_imzo_uq');
