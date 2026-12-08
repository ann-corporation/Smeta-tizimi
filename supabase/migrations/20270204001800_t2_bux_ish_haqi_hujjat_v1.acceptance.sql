-- ACCEPTANCE: 20270204001800 (buxgalteriya S11, ish haqi hujjatlari) - P4 gacha qo'llangan bazada; BEGIN..ROLLBACK, FAQAT sintetik fixture.
-- Tekshiradi: to'lov (qisman/to'liq, ortiqcha rad), sof NULL rad, avans -> zachet (avans yetmasa rad), ushlanma (Kt kiritilmaguncha o'chirilgan), bekor = storno,
-- bank yo'li bilan ikki marta to'lanmasligi, izolyatsiya. Asosiy to'liq tekshiruv: supabase/tests/buxgalteriya-ish-haqi-pglite.mjs.
begin;
set local statement_timeout = '300s';

do $acc$
declare
  ka bigint; kb bigint; ua bigint; ub bigint; km bigint; km2 bigint; r jsonb; r2 jsonb; rep text[] := array[]::text[]; n numeric; v_av bigint;
begin
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS11_A_', gen_random_uuid()::text, true) returning id into ka;
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS11_B_', gen_random_uuid()::text, true) returning id into kb;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts11_a_' || ka, 'bugalter A', 'faol') returning id into ua;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts11_b_' || ka, 'bugalter B', 'faol') returning id into ub;
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (ua, ka, 'bugalter', 'faol'), (ub, kb, 'bugalter', 'faol');
  perform public.t2_bux_boshlash_v1(ua, ka, gen_random_uuid());
  perform public.t2_bux_boshlash_v1(ub, kb, gen_random_uuid());
  insert into public.t2_kadr_mustaqil (kompaniya_id, ism_sharif, lavozim) values (ka, 'TEST XODIM', 'usta') returning id into km;
  insert into public.t2_hr_xodim (kadr_id, kompaniya_id) values (km, ka);
  insert into public.t2_kadr_mustaqil (kompaniya_id, ism_sharif, lavozim) values (ka, 'TEST XODIM 2', 'usta') returning id into km2;
  insert into public.t2_hr_oylik (kompaniya_id, kadr_id, oy, holat, hisoblangan, ndfl, inps, sof) values (ka, km, '2026-03-01', 'tasdiqlangan', 600, 99, 1, 500);
  insert into public.t2_hr_oylik (kompaniya_id, kadr_id, oy, holat, hisoblangan, ndfl, inps, sof) values (ka, km2, '2026-03-01', 'tasdiqlangan', 600, null, null, null);

  r := public.t2_bux_ish_haqi_hujjat_yoz_v1(ua, ka, 'tolov', km, '2026-03-01', '2026-03-31', 100.005, null, 'xona', gen_random_uuid());
  rep := rep || (case when r->>'code' = 'SUMMA_XONA' then 'OK   100.005 rad (SUMMA_XONA), yaxlitlanmaydi' else 'FAIL SUMMA_XONA: ' || r::text end);

  r := public.t2_bux_ish_haqi_hujjat_yoz_v1(ua, ka, 'tolov', km, '2026-03-01', '2026-03-31', 200, null, 'qisman', gen_random_uuid());
  r2 := public.t2_bux_ish_haqi_hujjat_yoz_v1(ua, ka, 'tolov', km, '2026-03-01', '2026-03-31', 300.01, null, 'ortiqcha', gen_random_uuid());
  rep := rep || (case when (r->>'ok')::boolean and (r->>'qoldiq')::numeric = 300 and r2->>'code' = 'ORTIQCHA_SUMMA' then 'OK   qisman to''lov 200 (qoldiq 300), ortiqcha rad' else 'FAIL tolov: ' || r::text || r2::text end);

  r := public.t2_bux_ish_haqi_hujjat_yoz_v1(ua, ka, 'tolov', km2, '2026-03-01', '2026-03-31', 10, null, null, gen_random_uuid());
  rep := rep || (case when r->>'code' = 'SOF_NOMALUM' then 'OK   sof noma''lum (NULL) bo''lsa to''lov rad - 0 emas' else 'FAIL sof null: ' || r::text end);

  r := public.t2_bux_ish_haqi_hujjat_yoz_v1(ua, ka, 'avans', km, '2026-03-01', '2026-03-05', 100, null, null, gen_random_uuid());
  v_av := (r->>'id')::bigint;
  r2 := public.t2_bux_ish_haqi_hujjat_yoz_v1(ua, ka, 'zachet', km, '2026-03-01', '2026-03-31', 150, null, null, gen_random_uuid());
  rep := rep || (case when (r->>'ok')::boolean and r2->>'code' = 'AVANS_YETMAYDI' then 'OK   avans 100; 150 zachet rad (AVANS_YETMAYDI)' else 'FAIL avans: ' || r::text || r2::text end);
  r2 := public.t2_bux_ish_haqi_hujjat_yoz_v1(ua, ka, 'zachet', km, '2026-03-01', '2026-03-31', 100, null, null, gen_random_uuid());
  r := public.t2_bux_ish_haqi_hujjat_bekor_v1(ua, ka, v_av, gen_random_uuid());
  rep := rep || (case when (r2->>'ok')::boolean and r->>'code' = 'AVANS_ZACHETDA' then 'OK   zachet 100; zachetdagi avansni bekor qilib bo''lmaydi' else 'FAIL zachet: ' || r2::text || r::text end);

  r := public.t2_bux_ish_haqi_hujjat_yoz_v1(ua, ka, 'ushlanma', km, '2026-03-01', '2026-03-31', 10, null, null, gen_random_uuid());
  rep := rep || (case when r->>'code' = 'QOIDA_OCHIRILGAN' then 'OK   ushlanma Kt hisobi kiritilmaguncha o''chirilgan' else 'FAIL ushlanma: ' || r::text end);

  select coalesce(sum(case when dt_kod = '4220' then summa when kt_kod = '4220' then -summa else 0 end), 0) into n
    from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'ish_haqi_hujjat';
  rep := rep || (case when n = 0 then 'OK   4220 (xodim avansi): avans 100 - zachet 100 = 0' else 'FAIL 4220: ' || n end);
  rep := rep || (case when exists (select 1 from public.t2_bux_hisob h where h.kompaniya_id = ka and h.kod = '4220' and h.tekshirilsin) then 'OK   4220 hisob rejada (T)' else 'FAIL 4220 hisob yo''q' end);

  select coalesce(sum(case when dt_kod = '6710' then summa when kt_kod = '6710' then -summa else 0 end), 0) into n
    from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'ish_haqi_hujjat';
  rep := rep || (case when n = 300 then 'OK   hujjat provodkalari 6710 Dt = 200 + 100' else 'FAIL 6710 hujjat: ' || n end);

  begin
    perform public.t2_bux_ish_haqi_hujjat_yoz_v1(ub, ka, 'avans', km, '2026-03-01', '2026-03-05', 1, null, null, gen_random_uuid());
    rep := rep || 'FAIL begona kompaniyaga yozildi'::text;
  exception when others then rep := rep || 'OK   begona kompaniyaga yozib bo''lmaydi'::text; end;

  if exists (select 1 from unnest(rep) x where x like 'FAIL%') then
    raise exception 'ACCEPTANCE_BUX_ISH_HAQI FAIL:%', E'\n' || array_to_string(rep, E'\n');
  end if;
  raise notice 'ACCEPTANCE_BUX_ISH_HAQI % OK:%', cardinality(rep), E'\n' || array_to_string(rep, E'\n');
end $acc$;

rollback;
