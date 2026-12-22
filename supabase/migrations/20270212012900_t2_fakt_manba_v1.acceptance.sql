-- Acceptance: 20270212012900_t2_fakt_manba_v1 (faqat SELECT; hamma qator ok=true bo'lishi kerak)
select 'jadval bor' as tekshiruv, to_regclass('public.t2_fakt_manba') is not null as ok
union all select 'yoz funksiyasi', to_regprocedure('public.t2_fakt_manba_yoz_v1(bigint,bigint,bigint,bigint,bigint[],text,text,date,uuid)') is not null
union all select 'ulush funksiyasi', to_regprocedure('public.t2_fakt_manba_ulush_v1(bigint,bigint,bigint)') is not null
union all select 'royxat funksiyasi', to_regprocedure('public.t2_fakt_manba_royxat_v1(bigint,bigint,bigint,bigint[],integer)') is not null
union all select 'tasdiq funksiyasi', to_regprocedure('public.t2_fakt_manba_tasdiq_v1(bigint,bigint,bigint,bigint[],text,uuid)') is not null
union all select 'RLS yoqilgan', (select relrowsecurity from pg_class where oid = 'public.t2_fakt_manba'::regclass)
union all select 'anon/authenticated jadvalga kira olmaydi',
  not has_table_privilege('anon', 'public.t2_fakt_manba', 'select') and not has_table_privilege('authenticated', 'public.t2_fakt_manba', 'select')
union all select 'funksiyalar faqat service_role',
  has_function_privilege('service_role', 'public.t2_fakt_manba_tasdiq_v1(bigint,bigint,bigint,bigint[],text,uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_fakt_manba_tasdiq_v1(bigint,bigint,bigint,bigint[],text,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.t2_fakt_manba_yoz_v1(bigint,bigint,bigint,bigint,bigint[],text,text,date,uuid)', 'execute')
union all select 'fakt qatoriga bitta manba yozuvi', exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 't2_fakt_manba_qator_uq');
