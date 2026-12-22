-- Acceptance: 20270212013000_t2_zanjir_taminot_v1 (faqat SELECT; natija bo'sh bo'lmasligi va hamma qator true bo'lishi kerak)
select 'bog jadvali' as tekshiruv, to_regclass('public.t2_zanjir_bog') is not null as ok
union all select 'kirim raqam jadvali', to_regclass('public.t2_zanjir_kirim_raqam') is not null
union all select 'faktura teg jadvali', to_regclass('public.t2_zanjir_faktura_teg') is not null
union all select 'qator funksiyasi', to_regprocedure('public.t2_zanjir_qator_v1(bigint,bigint,bigint)') is not null
union all select 'navbat funksiyasi', to_regprocedure('public.t2_zanjir_navbat_v1(bigint,bigint,bigint,integer)') is not null
union all select 'fakturalar funksiyasi', to_regprocedure('public.t2_zanjir_fakturalar_v1(bigint,bigint,bigint,integer)') is not null
union all select 'yozish funksiyasi', to_regprocedure('public.t2_zanjir_yoz_v1(bigint,bigint,uuid,text,jsonb)') is not null
union all select 'raqam normallash: 06 = 6 = №6', public._t2_zanjir_raqam_norm('06') = '6' and public._t2_zanjir_raqam_norm('№ 6') = '6'
union all select 'raqam normallash: ajratgich', public._t2_zanjir_raqam_norm('91\26') = '91/26' and public._t2_zanjir_raqam_norm('91 - 26') = '91/26'
union all select 'bo''sh raqam -> NULL', public._t2_zanjir_raqam_norm('  ') is null and public._t2_zanjir_faktura_kalit('X', null) is null
union all select 'kontragent kaliti huquqiy shaklsiz', public._t2_zanjir_nom_kalit('ООО «Синтетик»') = public._t2_zanjir_nom_kalit('синтетик')
union all select 'RLS yoqilgan', (select bool_and(relrowsecurity) from pg_class where oid in ('public.t2_zanjir_bog'::regclass, 'public.t2_zanjir_kirim_raqam'::regclass, 'public.t2_zanjir_faktura_teg'::regclass))
union all select 'anon/authenticated jadvalga kira olmaydi',
  not has_table_privilege('anon', 'public.t2_zanjir_bog', 'select') and not has_table_privilege('authenticated', 'public.t2_zanjir_bog', 'select')
  and not has_table_privilege('authenticated', 'public.t2_zanjir_faktura_teg', 'select') and not has_table_privilege('authenticated', 'public.t2_zanjir_kirim_raqam', 'select')
union all select 'funksiyalar faqat service_role',
  has_function_privilege('service_role', 'public.t2_zanjir_yoz_v1(bigint,bigint,uuid,text,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_zanjir_yoz_v1(bigint,bigint,uuid,text,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.t2_zanjir_qator_v1(bigint,bigint,bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_zanjir_navbat_v1(bigint,bigint,bigint,integer)', 'execute');
