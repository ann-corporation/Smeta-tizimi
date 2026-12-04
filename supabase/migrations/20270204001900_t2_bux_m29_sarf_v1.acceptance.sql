-- ACCEPTANCE: 20270204001900 (buxgalteriya S2: M-29 narxli sarf -> 2010) - 200000..230000 + S1 (001200) qo'llangan bazada; BEGIN..ROLLBACK, FAQAT sintetik fixture.
-- Tekshiradi: m29.sarf qoidasi, sarf = obyomi x o'rtacha prixod narxi, narxsiz sarf provodka bermaydi (null != 0), Dt 2010/Kt 1010 kat=МАТ obyekt, xarajat МАТ 2010 ga tushmaydi,
-- sinxron idempotent, bekor -> storno, narxsiz RPC, boshqa kompaniya izolyatsiyasi.
begin;
set local statement_timeout = '300s';

do $acc$
declare
  ka bigint; kb bigint; ua bigint; ub bigint; o bigint; hid bigint; r jsonb; rep text[] := array[]::text[]; n numeric;
begin
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS2_A_', gen_random_uuid()::text, true) returning id into ka;
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS2_B_', gen_random_uuid()::text, true) returning id into kb;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts2_a_' || ka, 'bugalter A', 'faol') returning id into ua;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts2_b_' || ka, 'bugalter B', 'faol') returning id into ub;
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (ua, ka, 'bugalter', 'faol'), (ub, kb, 'bugalter', 'faol');
  insert into public.t2_obyekt (nom, kompaniya_id) values ('_TEST_BUXS2_O_', ka) returning id into o;
  perform public.t2_bux_boshlash_v1(ua, ka, gen_random_uuid());

  rep := rep || (case when exists (select 1 from public.t2_bux_moslik where kompaniya_id = ka and kalit = 'm29.sarf' and dt_kod = '2010' and kt_kod = '1010')
                      then 'OK   m29.sarf qoidasi: Dt 2010 / Kt 1010' else 'FAIL qoida' end);

  -- prixod: beton 10 x 100 va 10 x 200 (o'rtacha 150); armatura narxsiz. M-29: beton 4 (=600), armatura 1 (narxsiz), qum 2 (prixod yo'q).
  insert into public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, narx, holat) values
    (ka, o, 'prixod', 'material', '2026-03-05', 'Beton M300', 'm3', 10, 100, 'faol'), (ka, o, 'prixod', 'material', '2026-03-06', 'Beton M300', 'm3', 10, 200, 'faol'),
    (ka, o, 'prixod', 'material', '2026-03-07', 'Armatura', 'kg', 4, null, 'faol');
  insert into public.t2_m29_hujjat (kompaniya_id, obyekt_id, davr, operation_id, bajardi) values (ka, o, '2026-03', gen_random_uuid(), ua) returning id into hid;
  insert into public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, narx, manba, m29_hujjat_id, holat) values
    (ka, o, 'rasxod', 'mat', '2026-03-31', 'Beton M300', 'm3', 4, null, 'm29', hid, 'faol'),
    (ka, o, 'rasxod', 'mat', '2026-03-31', 'Armatura', 'kg', 1, null, 'm29', hid, 'faol'),
    (ka, o, 'rasxod', 'mat', '2026-03-31', 'Qum', 'm3', 2, null, 'm29', hid, 'faol');
  insert into public.t2_xarajat (kompaniya_id, obyekt_id, sana, kat, toifa, summa, holat) values (ka, o, '2026-03-10', 'МАТ', 'МАТ', 9999, 'faol');

  r := public.t2_bux_avto_provodka_v1(ua, ka, false, gen_random_uuid());
  select sum(summa) into n from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'm29' and dt_kod = '2010' and kt_kod = '1010' and kat = 'МАТ' and obyekt_id = o and material = 'beton m300';
  rep := rep || (case when n = 600 then 'OK   sarf = 4 x o''rtacha(150) = 600, kat=МАТ, material kaliti' else 'FAIL sarf: ' || coalesce(n::text, 'null') end);
  rep := rep || (case when (select count(*) from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'm29') = 1 then 'OK   narxsiz sarf (armatura, qum) provodka bermadi' else 'FAIL narxsiz' end);
  rep := rep || (case when coalesce((select sum(summa) from public.t2_bux_provodka where kompaniya_id = ka and dt_kod = '2010' and manba_tur <> 'm29'), 0) = 0
                      then 'OK   t2_xarajat МАТ 2010 ga tushmadi (ikki marta sanash yo''q)' else 'FAIL qo''sh sanash' end);

  r := public.t2_bux_m29_narxsiz_v1(ka, ua, o, null, null, 200);
  rep := rep || (case when (r #>> '{jami,m29_qator}')::int = 3 and (r #>> '{jami,narxsiz_qator}')::int = 2 and (r #>> '{jami,narxli_summa}')::numeric = 600
                       and jsonb_array_length(r -> 'narxsiz') = 2 and (r #>> '{qoida,yoqilgan}') = 'true'
                      then 'OK   narxsiz RPC: 3 qator, 2 narxsiz, narxli summa 600' else 'FAIL narxsiz RPC: ' || r::text end);
  r := public.t2_bux_m29_narxsiz_v1(kb, ub, null, null, null, 200);
  rep := rep || (case when (r #>> '{jami,m29_qator}')::int = 0 and r #> '{jami,narxli_summa}' = 'null'::jsonb then 'OK   boshqa kompaniya: M-29 yo''q -> summa null (0 emas)' else 'FAIL izolyatsiya: ' || r::text end);

  r := public.t2_bux_avto_provodka_v1(ua, ka, false, gen_random_uuid());
  rep := rep || (case when (r ->> 'yangi')::int = 0 and (r ->> 'storno')::int = 0 then 'OK   sinxron idempotent' else 'FAIL sinxron: ' || r::text end);

  update public.t2_sklad_harakat set holat = 'bekor' where m29_hujjat_id = hid;
  update public.t2_m29_hujjat set holat = 'bekor' where id = hid;
  r := public.t2_bux_avto_provodka_v1(ua, ka, false, gen_random_uuid());
  select coalesce(sum(summa), 0) into n from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'm29';
  rep := rep || (case when n = 0 and (select count(*) from public.t2_bux_provodka where kompaniya_id = ka and manba_tur = 'm29') = 2 then 'OK   M-29 bekor -> storno (jurnal o''zgarmas, sof 0)' else 'FAIL bekor: ' || n::text end);

  raise notice E'\n%', array_to_string(rep, E'\n');
  if exists (select 1 from unnest(rep) x where x like 'FAIL%') then raise exception 'ACCEPTANCE FAIL'; end if;
end $acc$;

rollback;
