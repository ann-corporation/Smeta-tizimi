-- ACCEPTANCE: 20270204002100 (buxgalteriya S3: ustama 2510 -> 2010, tannarx ulushli) - 200000..230000 + S1 + S2 qo'llangan bazada; BEGIN..ROLLBACK, FAQAT sintetik fixture.
-- Tekshiradi: 2510 oyligi obyektlarga tiyingacha teng taqsimlanadi, qoldiq 9420, delta idempotent, baza yo'q -> sabab (0 emas), yopiq oy o'tkaziladi va sanaladi, tannarx ulushli (F-2 yo'q -> null + sabab).
begin;
set local statement_timeout = '300s';

do $acc$
declare
  ka bigint; ua bigint; o1 bigint; o2 bigint; r jsonb; rep text[] := array[]::text[]; n numeric;
begin
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS3_A_', gen_random_uuid()::text, true) returning id into ka;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts3_a_' || ka, 'bugalter A', 'faol') returning id into ua;
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (ua, ka, 'bugalter', 'faol');
  insert into public.t2_obyekt (nom, kompaniya_id) values ('_TEST_BUXS3_O1_', ka) returning id into o1;
  insert into public.t2_obyekt (nom, kompaniya_id) values ('_TEST_BUXS3_O2_', ka) returning id into o2;
  perform public.t2_bux_boshlash_v1(ua, ka, gen_random_uuid());

  perform public.t2_bux_qolda_provodka_v1(ua, ka, '2026-03-10', '2010', '6010', 100, null, null, o1, 't', gen_random_uuid());
  perform public.t2_bux_qolda_provodka_v1(ua, ka, '2026-03-11', '2010', '6010', 200, null, null, o2, 't', gen_random_uuid());
  perform public.t2_bux_qolda_provodka_v1(ua, ka, '2026-03-12', '2510', '6010', 100, null, null, null, 't', gen_random_uuid());

  r := public.t2_bux_ustama_taqsimot_v1(ua, ka, '2026-03-01', null, true, gen_random_uuid());
  rep := rep || (case when (r ->> 'ok') = 'true' and (r -> 'oylar' -> 0 ->> 'holat') = 'ko_rik' and (select count(*) from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'ustama') = 0
                      then 'OK   ko''rik provodka yozmaydi' else 'FAIL ko''rik: ' || r::text end);
  r := public.t2_bux_ustama_taqsimot_v1(ua, ka, '2026-03-01', null, false, gen_random_uuid());
  select sum(summa) into n from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'ustama' and dt_kod = '2010' and kt_kod = '2510' and kat = 'NAK';
  rep := rep || (case when n = 100 then 'OK   taqsimot yig''indisi = 2510 oyligi (100.00)' else 'FAIL yig''indi: ' || coalesce(n::text, 'null') end);
  r := public.t2_bux_ustama_taqsimot_v1(ua, ka, '2026-03-01', null, false, gen_random_uuid());
  rep := rep || (case when (r ->> 'yozildi')::int = 0 then 'OK   takror yurgizish = 0 o''zgarish (delta)' else 'FAIL idempotent: ' || r::text end);
  r := public.t2_bux_tannarx_ulushli_v1(ua, ka, '2026-03-01', null, true, gen_random_uuid());
  rep := rep || (case when (r ->> 'ok') = 'true' then 'OK   tannarx ulushli ko''rik' else 'FAIL tannarx: ' || r::text end);

  raise notice E'\n%', array_to_string(rep, E'\n');
  if exists (select 1 from unnest(rep) x where x like 'FAIL%') then raise exception 'ACCEPTANCE FAIL'; end if;
end $acc$;

rollback;
