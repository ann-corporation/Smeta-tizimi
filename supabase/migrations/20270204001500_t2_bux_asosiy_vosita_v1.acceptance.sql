-- ACCEPTANCE: 20270204001500 (buxgalteriya S8: asosiy vositalar + amortizatsiya) - 20261126500000..20261216230000 qo'llangan bazada; BEGIN..ROLLBACK, FAQAT sintetik fixture.
-- Tekshiradi: reestr saqlash/validatsiya, to'g'ri chiziqli (tiyinigacha: yig'indi = qiymat - tugatish), kamayuvchi usul, ko'rik (dry) hech narsa yozmaydi,
-- yurgizish IDEMPOTENT (2-chi marta 0), kechikkan oylarni to'ldirish, tahrirdan keyin ishorali delta, chiqarish, noma'lum maydon (null != 0) amortizatsiya bermaydi,
-- 2010 obyektsiz yozilmaydi, yopiq oy bloki, Dt = Kt (2010 / 0200), tenant izolyatsiyasi, ruxsat, operation_id takrori, o'chirish qoidasi.
begin;
set local statement_timeout = '300s';

do $acc$
declare
  ka bigint; kb bigint; ua bigint; ub bigint; uy bigint; o bigint; ob bigint; r jsonb; r2 jsonb; rep text[] := array[]::text[]; v_state text; op uuid;
  os1 bigint; os2 bigint; os3 bigint; os4 bigint; os5 bigint; os6 bigint; os7 bigint; n bigint; a numeric; b numeric;
begin
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS8_A_', gen_random_uuid()::text, true) returning id into ka;
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS8_B_', gen_random_uuid()::text, true) returning id into kb;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts8_a_' || ka, 'bugalter A', 'faol') returning id into ua;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts8_b_' || ka, 'bugalter B', 'faol') returning id into ub;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts8_y_' || ka, 'buyurtmachi', 'faol') returning id into uy;
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (ua, ka, 'bugalter', 'faol'), (ub, kb, 'bugalter', 'faol'), (uy, ka, 'buyurtmachi', 'faol');
  insert into public.t2_obyekt (nom, kompaniya_id) values ('_TEST_BUXS8_O_', ka) returning id into o;
  insert into public.t2_obyekt (nom, kompaniya_id) values ('_TEST_BUXS8_OB_', kb) returning id into ob;
  perform public.t2_bux_boshlash_v1(ua, ka, gen_random_uuid());
  perform public.t2_bux_boshlash_v1(ub, kb, gen_random_uuid());

  -- 1. Reestr: saqlash, validatsiya, takror inv, begona obyekt, ruxsat
  r := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('inv_raqam', 'T-1', 'nom', 'Test ekskavator', 'boshlangich_qiymat', 1200, 'foydalanish_sanasi', '2026-01-15', 'muddat_oy', 12, 'obyekt_id', o), gen_random_uuid());
  os1 := (r->>'id')::bigint;
  rep := rep || (case when (r->>'ok')::boolean and os1 is not null then 'OK   OS saqlandi (sukut: togri chiziqli, 0100/0200, Dt 2010)' else 'FAIL OS saqlash: ' || r::text end);
  r := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('inv_raqam', ' t-1 ', 'nom', 'takror', 'boshlangich_qiymat', 10), gen_random_uuid());
  rep := rep || (case when r->>'code' = 'OS_INV_TAKROR' then 'OK   takror inventar raqami rad' else 'FAIL takror inv: ' || r::text end);
  r := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('inv_raqam', 'X-9', 'nom', 'begona obyekt', 'obyekt_id', ob), gen_random_uuid());
  rep := rep || (case when r->>'code' = 'OBYEKT_YOQ' then 'OK   begona kompaniya obyekti rad' else 'FAIL begona obyekt: ' || r::text end);
  r := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('inv_raqam', 'X-8', 'nom', 'qoldiq>=qiymat', 'boshlangich_qiymat', 100, 'qoldiq_qiymat', 100), gen_random_uuid());
  rep := rep || (case when r->>'code' = 'OS_QIYMAT_NOTOGRI' then 'OK   qoldiq >= qiymat rad' else 'FAIL qoldiq: ' || r::text end);
  begin
    perform public.t2_bux_os_saqla_v1(uy, ka, 'saqla', jsonb_build_object('inv_raqam', 'Y-1', 'nom', 'ruxsatsiz'), gen_random_uuid());
    rep := rep || 'FAIL buyurtmachi OS yozdi'::text;
  exception when others then get stacked diagnostics v_state = returned_sqlstate; rep := rep || ('OK   buyurtmachi OS yoza olmaydi (' || v_state || ')'); end;
  op := gen_random_uuid();
  r := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('inv_raqam', 'T-IDEM', 'nom', 'idempotent', 'boshlangich_qiymat', 50, 'muddat_oy', 5, 'foydalanish_sanasi', '2026-01-01', 'xarajat_kod', '9420'), op);
  r2 := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('inv_raqam', 'T-IDEM', 'nom', 'idempotent', 'boshlangich_qiymat', 50), op);
  select count(*) into n from public.t2_bux_os where kompaniya_id = ka and inv_raqam = 'T-IDEM';
  rep := rep || (case when r = r2 and n = 1 then 'OK   operation_id takrori: bitta OS' else 'FAIL operation_id: ' || n::text end);

  -- 2. Boshqa OS lar: tiyinli bo'linish, kamayuvchi, 2510, noma'lum, obyektsiz 2010
  r := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('inv_raqam', 'T-2', 'nom', '1000/3', 'boshlangich_qiymat', 1000, 'foydalanish_sanasi', '2026-01-31', 'muddat_oy', 3, 'xarajat_kod', '2510'), gen_random_uuid());
  os2 := (r->>'id')::bigint;
  r := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('inv_raqam', 'T-3', 'nom', 'kamayuvchi', 'boshlangich_qiymat', 1000, 'qoldiq_qiymat', 100, 'foydalanish_sanasi', '2026-01-10', 'muddat_oy', 4, 'usul', 'kamayuvchi', 'tezlik', 2, 'obyekt_id', o), gen_random_uuid());
  os3 := (r->>'id')::bigint;
  r := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('inv_raqam', 'T-4', 'nom', 'qiymati noma''lum', 'foydalanish_sanasi', '2026-01-10', 'muddat_oy', 4, 'obyekt_id', o), gen_random_uuid());
  os4 := (r->>'id')::bigint;
  r := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('inv_raqam', 'T-5', 'nom', '2010 obyektsiz', 'boshlangich_qiymat', 600, 'foydalanish_sanasi', '2026-01-10', 'muddat_oy', 6), gen_random_uuid());
  os5 := (r->>'id')::bigint;
  r := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('inv_raqam', 'T-6', 'nom', 'yer', 'boshlangich_qiymat', 5000, 'foydalanish_sanasi', '2026-01-10', 'usul', 'yoq', 'obyekt_id', o), gen_random_uuid());
  os6 := (r->>'id')::bigint;

  -- 3. Ko'rik hech narsa yozmaydi; yurgizish apr 2026 gacha
  r := public.t2_bux_amort_yurgiz_v1(ua, ka, '2026-04-17', true, gen_random_uuid());
  select count(*) into n from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya';
  rep := rep || (case when (r->>'ok')::boolean and (r->>'dry')::boolean and n = 0 and (r->>'yangi')::int > 0 then 'OK   ko''rik: delta bor, jurnalga yozilmadi' else 'FAIL ko''rik: ' || r::text end);
  r := public.t2_bux_amort_yurgiz_v1(ua, ka, '2026-04-30', false, gen_random_uuid());
  rep := rep || (case when (r->>'ok')::boolean and (r->>'storno')::int = 0 and (r->>'otkazilgan')::jsonb->>'qiymat_yoq' = '1' and (r->>'otkazilgan')::jsonb->>'obyekt_yoq' = '1'
                      then 'OK   yurgizish: noma''lum qiymat va obyektsiz 2010 sababi bilan o''tkazildi' else 'FAIL yurgizish: ' || r::text end);
  select coalesce(sum(summa), 0) into a from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya' and manba_id = os1;
  rep := rep || (case when a = 300 then 'OK   OS1: Fevral-Aprel 3 x 100 = 300 (foydalanishdan keyingi oydan)' else 'FAIL OS1 yig''indi: ' || a::text end);
  select coalesce(sum(summa), 0) into a from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya' and manba_id = os2;
  rep := rep || (case when a = 1000 then 'OK   OS2: 1000/3 oy = 333.33+333.34+333.33 tiyinigacha 1000' else 'FAIL OS2 yig''indi: ' || a::text end);
  select coalesce(sum(summa), 0) into a from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya' and manba_id = os3;
  rep := rep || (case when a = 875 then 'OK   OS3 kamayuvchi: 500+250+125 = 875 (4-oy 25 hali yozilmagan)' else 'FAIL OS3 yig''indi: ' || a::text end);
  select count(*) into n from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya' and manba_id in (os4, os5, os6);
  rep := rep || (case when n = 0 then 'OK   qiymati noma''lum / obyektsiz 2010 / yer: provodka yo''q (null != 0)' else 'FAIL noma''lum OS provodka berdi: ' || n::text end);
  select count(*) into n from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya' and manba_id = os2 and dt_kod = '2510' and kt_kod = '0200' and obyekt_id is null;
  rep := rep || (case when n = 3 then 'OK   OS2: Dt 2510 / Kt 0200, obyektsiz' else 'FAIL OS2 hisoblari: ' || n::text end);

  -- 4. Idempotentlik: ikkinchi yurgizish (boshqa operation_id) = 0; o'tgan oy ko'rigi ham 0
  r := public.t2_bux_amort_yurgiz_v1(ua, ka, '2026-04-30', false, gen_random_uuid());
  select count(*) into n from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya';
  rep := rep || (case when (r->>'yangi')::int = 0 and (r->>'storno')::int = 0 and (r->>'yozildi')::int = 0 and n = 12 then 'OK   ikkinchi yurgizish: 0 yangi (idempotent), jami 12 qator' else 'FAIL idempotentlik: ' || r::text || ' n=' || n::text end);
  op := gen_random_uuid();
  r := public.t2_bux_amort_yurgiz_v1(ua, ka, '2026-05-31', false, op);
  r2 := public.t2_bux_amort_yurgiz_v1(ua, ka, '2026-05-31', false, op);
  select count(*) into n from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya' and sana = '2026-05-31';
  rep := rep || (case when r = r2 and n = 3 then 'OK   may: 3 yangi (OS1, T-IDEM, OS3; OS2 tugagan), operation_id takrori yangi yozmaydi' else 'FAIL may: n=' || n::text || ' ' || r::text end);

  select coalesce(sum(summa), 0) into a from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya' and manba_id = os3;
  rep := rep || (case when a = 900 then 'OK   OS3 kamayuvchi: oxirgi oy qoldiqni yutadi, jami 900 = qiymat - tugatish qiymati' else 'FAIL OS3 to''liq: ' || a::text end);

  -- 5. Tahrir -> ishorali delta; chiqarish -> kelgusi oylar yo'q, o'tgani qoladi
  r := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('id', os1, 'inv_raqam', 'T-1', 'nom', 'Test ekskavator', 'boshlangich_qiymat', 2400, 'foydalanish_sanasi', '2026-01-15', 'muddat_oy', 12, 'obyekt_id', o), gen_random_uuid());
  r := public.t2_bux_amort_yurgiz_v1(ua, ka, '2026-05-31', false, gen_random_uuid());
  select coalesce(sum(summa), 0) into a from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya' and manba_id = os1;
  rep := rep || (case when a = 800 and (r->>'yangi')::int = 4 then 'OK   qiymat 1200->2400: 4 oy uchun delta +100, sof yig''indi 4 x 200 = 800' else 'FAIL tahrir delta: ' || a::text || ' ' || r::text end);
  r := public.t2_bux_os_saqla_v1(ua, ka, 'chiqar', jsonb_build_object('id', os1, 'chiqarilgan_sana', '2026-03-10'), gen_random_uuid());
  r := public.t2_bux_amort_yurgiz_v1(ua, ka, '2026-05-31', false, gen_random_uuid());
  select coalesce(sum(summa), 0) into a from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya' and manba_id = os1;
  rep := rep || (case when a = 400 and (r->>'storno')::int = 2 then 'OK   chiqarish 10.03: Aprel-May storno (-400), Fevral-Mart qoladi (sof 400)' else 'FAIL chiqarish: ' || a::text || ' ' || r::text end);
  r := public.t2_bux_os_saqla_v1(ua, ka, 'ochir', jsonb_build_object('id', os1), gen_random_uuid());
  rep := rep || (case when r->>'code' = 'OS_AMORTIZATSIYA_BOR' then 'OK   amortizatsiyasi bor OS o''chirilmaydi' else 'FAIL ochir: ' || r::text end);
  r := public.t2_bux_os_saqla_v1(ua, ka, 'ochir', jsonb_build_object('id', os6), gen_random_uuid());
  rep := rep || (case when (r->>'ok')::boolean and not exists (select 1 from public.t2_bux_os where id = os6) then 'OK   amortizatsiyasiz OS o''chirildi' else 'FAIL ochir 2: ' || r::text end);

  -- 6. Daftar muvozanati: 2010 + 2510 Debet = 0200 Kredit; read RPC jurnal bilan mos
  select coalesce(sum(summa) filter (where dt_kod in ('2010', '2510', '9420')), 0), coalesce(sum(summa) filter (where kt_kod = '0200'), 0) into a, b
    from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya';
  rep := rep || (case when a = b and a > 0 then 'OK   Dt (2010/2510/9420) = Kt 0200: ' || a::text else 'FAIL muvozanat: ' || a::text || ' / ' || b::text end);
  r := public.t2_bux_os_v1(ka, ua, '2026-12-31', 500);
  rep := rep || (case when (r->>'ok')::boolean
                       and (select (x->>'yigilgan')::numeric = 400 and (x->>'balans_qiymat')::numeric = 2000 from jsonb_array_elements(r->'qatorlar') x where (x->>'id')::bigint = os1)
                       and (select x->>'balans_qiymat' is null and x->>'muammo' = 'qiymat_yoq' from jsonb_array_elements(r->'qatorlar') x where (x->>'id')::bigint = os4)
                       and (r->'jami'->>'qiymatsiz')::int = 1
                      then 'OK   reestr: yig''ilgan/balans qiymati; qiymatsiz OS balansi NULL (0 emas)' else 'FAIL reestr: ' || r::text end);

  -- 7. Yopiq oy bloki: Fevralga yangi OS delta o'tkazib yuboriladi
  insert into public.t2_bux_davr (kompaniya_id, oy, holat) values (ka, '2026-02-01', 'yopiq');
  r := public.t2_bux_os_saqla_v1(ua, ka, 'saqla', jsonb_build_object('inv_raqam', 'T-7', 'nom', 'yopiq oyga', 'boshlangich_qiymat', 300, 'foydalanish_sanasi', '2026-01-02', 'muddat_oy', 3, 'obyekt_id', o), gen_random_uuid());
  os7 := (r->>'id')::bigint;
  r := public.t2_bux_amort_yurgiz_v1(ua, ka, '2026-04-30', false, gen_random_uuid());
  select count(*) into n from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'amortizatsiya' and manba_id = os7 and sana = '2026-02-28';
  rep := rep || (case when (r->>'yopiq_davr_otkazildi')::int >= 1 and n = 0 and exists (select 1 from public.t2_bux_provodka where manba_id = os7 and manba_tur = 'amortizatsiya' and sana = '2026-03-31')
                      then 'OK   yopiq oy (fevral): yozilmadi, o''tkazildi deb sanaldi; mart yozildi' else 'FAIL yopiq oy: n=' || n::text || ' ' || r::text end);

  -- 8. Tenant va ruxsat
  r := public.t2_bux_os_saqla_v1(ub, kb, 'chiqar', jsonb_build_object('id', os3, 'chiqarilgan_sana', '2026-06-01'), gen_random_uuid());
  rep := rep || (case when r->>'code' = 'OS_YOQ' then 'OK   B kompaniya A ning OS ini o''zgartira olmaydi' else 'FAIL tenant: ' || r::text end);
  r := public.t2_bux_os_v1(kb, ub, null, 500);
  rep := rep || (case when (r->'jami'->>'soni')::int = 0 then 'OK   B kompaniya reestri bo''sh (A ko''rinmaydi)' else 'FAIL tenant o''qish: ' || r::text end);
  r := public.t2_bux_amort_yurgiz_v1(ub, kb, '2026-04-30', false, gen_random_uuid());
  select count(*) into n from public.t2_bux_provodka where kompaniya_id = kb;
  rep := rep || (case when (r->>'yangi')::int = 0 and n = 0 then 'OK   B kompaniyada yurgizish A ga tegmaydi' else 'FAIL tenant yurgizish: ' || r::text end);
  begin
    perform public.t2_bux_amort_yurgiz_v1(uy, ka, '2026-04-30', false, gen_random_uuid());
    rep := rep || 'FAIL buyurtmachi amortizatsiya yurgizdi'::text;
  exception when others then get stacked diagnostics v_state = returned_sqlstate; rep := rep || ('OK   buyurtmachi amortizatsiya yurgiza olmaydi (' || v_state || ')'); end;
  r := public.t2_bux_amort_yurgiz_v1(ua, ka, '2040-01-01', true, gen_random_uuid());
  rep := rep || (case when r->>'code' = 'AMORT_KELAJAK' then 'OK   kelajak oyga yurgizish rad' else 'FAIL kelajak: ' || r::text end);
  begin
    update public.t2_bux_provodka set summa = 1 where kompaniya_id = ka and manba_tur = 'amortizatsiya';
    rep := rep || 'FAIL amortizatsiya provodkasi tahrirlandi'::text;
  exception when others then get stacked diagnostics v_state = returned_sqlstate; rep := rep || ('OK   amortizatsiya provodkasi o''zgarmas (' || v_state || ')'); end;

  if exists (select 1 from unnest(rep) x where x like 'FAIL%') then
    raise exception 'ACCEPTANCE_BUXGALTERIYA_S8 FAIL:%', E'\n' || array_to_string(rep, E'\n');
  end if;
  raise notice 'ACCEPTANCE_BUXGALTERIYA_S8 % OK:%', cardinality(rep), E'\n' || array_to_string(rep, E'\n');
end $acc$;

rollback;
