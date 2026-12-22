-- Acceptance: 20270212013400_t2_yuk_bitim_hujjat_v1 (faqat SELECT; natija bo'sh bo'lmasligi va hamma qator true bo'lishi kerak)
select 'reys hujjat jadvali' as tekshiruv, to_regclass('public.t2_yb_reys_hujjat') is not null as ok
union all select 'haydovchi hujjat jadvali', to_regclass('public.t2_yb_haydovchi_hujjat') is not null
union all select 'mashina marka/tirkama ustunlari',
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_yb_mashina' and column_name = 'marka')
  and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_yb_mashina' and column_name = 'tirkama_raqami')
union all select 'bitim turi yuk_tashish', exists (select 1 from public.t2_bitim_turi where kalit = 'yuk_tashish' and 't2_yb_bron' = any (manba_jadvallar))
union all select 'bitim manba check t2_yb_bron', exists (select 1 from pg_constraint where conrelid = 'public.t2_bitim'::regclass
  and conname = 't2_bitim_manba_jadval_check' and pg_get_constraintdef(oid) like '%t2_yb_bron%')
union all select 'funksiyalar bor',
  to_regprocedure('public.t2_yb_hujjat_ol_v1(bigint,bigint)') is not null and to_regprocedure('public.t2_yb_hujjat_saqla_v1(bigint,uuid,jsonb)') is not null
  and to_regprocedure('public.t2_yb_bitim_bogla_v1(bigint,uuid,jsonb)') is not null and to_regprocedure('public.t2_yb_sverka_v1(bigint,jsonb)') is not null
union all select 'RLS yoqilgan', (select relrowsecurity from pg_class where oid = 'public.t2_yb_reys_hujjat'::regclass)
  and (select relrowsecurity from pg_class where oid = 'public.t2_yb_haydovchi_hujjat'::regclass)
union all select 'anon/authenticated jadvalga kira olmaydi',
  not has_table_privilege('anon', 'public.t2_yb_reys_hujjat', 'select') and not has_table_privilege('authenticated', 'public.t2_yb_haydovchi_hujjat', 'select')
union all select 'funksiyalar faqat service_role',
  has_function_privilege('service_role', 'public.t2_yb_hujjat_ol_v1(bigint,bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_yb_hujjat_saqla_v1(bigint,uuid,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.t2_yb_sverka_v1(bigint,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_yb_bitim_bogla_v1(bigint,uuid,jsonb)', 'execute')
union all select 'yangi tarif/komissiya sozlamasi qo''shilmagan', not exists (select 1 from public.t2_yb_sozlama where kalit like 'hujjat%' or kalit like 'yuk_hujjat%');
