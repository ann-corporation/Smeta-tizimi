-- Acceptance 20270208000400_t2_tomon_bolim_v1 (faqat o'qish; migratsiyadan keyin prodda ishlatiladi).
-- ACC1: P8 rollari ma'lumotnomada (buyurtmachi_davlat, direksiya, inspeksiya, ekspertiza) - faol va munosabat uchun.
select 'ACC1' as t, count(*) = 4 as ok from public.t2_yonalish
 where kalit in ('buyurtmachi_davlat', 'direksiya', 'inspeksiya', 'ekspertiza') and faol and 'munosabat' = any (qollanish);

-- ACC2: mavjud BARCHA aloqa rollari ma'lumotnomaga mos (0 ta noma'lum). Aks holda trigger keyingi UPDATE da yiqitadi.
select 'ACC2' as t, count(*) = 0 as ok, array_agg(distinct r) filter (where r is not null) as nomalum
  from (select taklif_rol r from public.t2_tomon_aloqa union all select qabul_rol from public.t2_tomon_aloqa) x
 where public._t2_yonalish_munosabat_kalit_v1(r) is null;

-- ACC3: trigger bor va yoqilgan.
select 'ACC3' as t, count(*) = 1 as ok from pg_trigger
 where tgrelid = 'public.t2_tomon_aloqa'::regclass and tgname = 't2_tomon_aloqa_rol_tekshir' and tgenabled = 'O';

-- ACC4: bo'lim katalogi - har bo'lim yonalishi faol kalit; rolsiz bo'limlar soni (ochiq savol, xato emas).
select 'ACC4' as t, count(*) > 0 and bool_and(y.faol) as ok, count(*) filter (where cardinality(b.rollar) = 0) as rolsiz
  from public.t2_tomon_bolim b join public.t2_yonalish y on y.kalit = b.yonalish;

-- ACC5: RPC zaxira: 'zakazchik' -> buyurtmachi; 'direksiya' -> buyurtmachi ro'yxati; noma'lum -> TOMON_ROL_NOMALUM.
select 'ACC5' as t,
       public.t2_tomon_bolim_royxat_v1('zakazchik')->>'yonalish' = 'buyurtmachi'
   and public.t2_tomon_bolim_royxat_v1('direksiya')->>'manba' = 'buyurtmachi'
   and public.t2_tomon_bolim_royxat_v1('yoq_rol')->>'code' = 'TOMON_ROL_NOMALUM' as ok;

-- ACC6: grantlar: RPC faqat service_role; jadval anon/authenticated ga yopiq.
select 'ACC6' as t,
       has_function_privilege('service_role', 'public.t2_tomon_bolim_royxat_v1(text)', 'execute')
   and not has_function_privilege('anon', 'public.t2_tomon_bolim_royxat_v1(text)', 'execute')
   and not has_function_privilege('authenticated', 'public.t2_tomon_bolim_royxat_v1(text)', 'execute')
   and not has_table_privilege('authenticated', 'public.t2_tomon_bolim', 'select') as ok;

-- ACC7: P10 - buyurtmachining 7 bo'limi ruxsat to'plami bilan, hammasi joriy katalogda.
select 'ACC7' as t, count(*) = 7 and bool_and(cardinality(ruxsatlar) > 0 and ruxsatlar <@ public.t2_permission_catalog_v2()) as ok
  from public.t2_tomon_bolim where yonalish = 'buyurtmachi';
