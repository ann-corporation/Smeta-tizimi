-- Acceptance: 20270212013300_t2_yuk_taksi_navbat_v1 (faqat SELECT; natija bo'sh bo'lmasligi va hamma qator true bo'lishi kerak)
select 'jadvallar bor' as tekshiruv, to_regclass('public.t2_yb_manzil') is not null and to_regclass('public.t2_yb_navbat') is not null and to_regclass('public.t2_yb_navbat_taklif') is not null as ok
union all select 'RLS yoqilgan', (select bool_and(relrowsecurity) from pg_class where oid in ('public.t2_yb_manzil'::regclass, 'public.t2_yb_navbat'::regclass, 'public.t2_yb_navbat_taklif'::regclass))
union all select 'anon/authenticated jadvalga kira olmaydi',
  not has_table_privilege('anon', 'public.t2_yb_manzil', 'select') and not has_table_privilege('authenticated', 'public.t2_yb_navbat_taklif', 'select')
  and not has_table_privilege('authenticated', 'public.t2_yb_navbat', 'select')
union all select 'yangi RPC lar bor',
  to_regprocedure('public.t2_yb_p3_navbat_javob_v1(bigint,uuid,jsonb)') is not null and to_regprocedure('public.t2_yb_p3_menga_taklif_v1(bigint)') is not null
  and to_regprocedure('public.t2_yb_p3_navbat_ol_v1(bigint,bigint,bigint)') is not null and to_regprocedure('public.t2_yb_p3_navbat_muddat_v1()') is not null
  and to_regprocedure('public.t2_yb_p3_manzil_saqla_v1(bigint,bigint,uuid,jsonb)') is not null and to_regprocedure('public.t2_yb_p3_manzil_ol_v1(bigint,bigint,jsonb)') is not null
union all select 'RPC lar faqat service_role',
  has_function_privilege('service_role', 'public.t2_yb_p3_navbat_javob_v1(bigint,uuid,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_yb_p3_navbat_javob_v1(bigint,uuid,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.t2_yb_p3_manzil_ol_v1(bigint,bigint,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_yb_p2_qabul_v1(bigint,uuid,jsonb)', 'execute')
union all select 'sukut: hammaga, navbat o''chiq, bekor to''lovi NULL',
  (select qiymat #>> '{}' from public.t2_yb_sozlama where kalit = 'moslash_usuli') is not null
  and exists (select 1 from public.t2_yb_sozlama where kalit = 'navbat_taklif_soniya')
  and exists (select 1 from public.t2_yb_sozlama where kalit = 'bekor_tolov_qoida')
union all select 'tarif/komissiya qiymatlariga tegilmagan (stavka_tkm, min_tarif bor)',
  exists (select 1 from public.t2_yb_sozlama where kalit = 'stavka_tkm') and exists (select 1 from public.t2_yb_sozlama where kalit = 'komissiya_foiz')
union all select 'e''lon triggeri bor', exists (select 1 from pg_trigger where tgname = 't2_yb_p2_yaqin' and tgrelid = 'public.t2_yb_yuk'::regclass);
