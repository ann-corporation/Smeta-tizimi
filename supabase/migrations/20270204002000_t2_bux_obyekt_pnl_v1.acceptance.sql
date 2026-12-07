-- ACCEPTANCE: 20270204002000 (buxgalteriya S4: obyekt foyda/zarar daftardan) - 200000..230000 + 20270204001200 qo'llangan bazada; BEGIN..ROLLBACK, FAQAT sintetik fixture.
-- Tekshiradi: daromad (9010, QQS alohida), element kesimi, MAT A va B + farq, foyda_A / foyda_B (noma'lum -> null + sabab, 0 emas), pul_korinish_v1 bilan tenglik, izolyatsiya.
begin;
set local statement_timeout = '300s';

do $acc$
declare
  ka bigint; kb bigint; ua bigint; ub bigint; o bigint; ob bigint; r jsonb; pk jsonb; rep text[] := array[]::text[];
begin
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS4_A_', gen_random_uuid()::text, true) returning id into ka;
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS4_B_', gen_random_uuid()::text, true) returning id into kb;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts4_a_' || ka, 'bugalter A', 'faol') returning id into ua;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts4_b_' || ka, 'bugalter B', 'faol') returning id into ub;
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (ua, ka, 'bugalter', 'faol'), (ub, kb, 'bugalter', 'faol');
  insert into public.t2_obyekt (nom, kompaniya_id) values ('_TEST_BUXS4_O_', ka) returning id into o;
  insert into public.t2_obyekt (nom, kompaniya_id) values ('_TEST_BUXS4_OB_', kb) returning id into ob;
  perform public.t2_bux_boshlash_v1(ua, ka, gen_random_uuid());

  -- 1) bo'sh obyekt: hamma narsa NULL + sabab (0 emas)
  r := public.t2_bux_obyekt_pnl_v1(ka, ua, o, null, null, null, 200);
  rep := rep || (case when r #> '{daromad,summa}' = 'null'::jsonb and r -> 'foyda_A' = 'null'::jsonb and r -> 'foyda_B' = 'null'::jsonb
                       and r -> 'sabab_A' ? 'daromad_yoq' and r -> 'sabab_B' ? 'B_yoq'
                      then 'OK   bo''sh obyekt: daromad/foyda null + sabab' else 'FAIL bo''sh: ' || r::text end);

  -- 2) daromad 1000 (+QQS 120), ЧЕЛ 300 (2010), МАТ xarajat A 2500, prixod B 2400 + 1 narxsiz
  insert into public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, narx, holat)
    values (ka, o, 'prixod', 'material', '2026-03-05', 'Beton M300', 'm3', 24, 100, 'faol'), (ka, o, 'prixod', 'material', '2026-03-06', 'Armatura', 'kg', 4, null, 'faol');
  insert into public.t2_xarajat (kompaniya_id, obyekt_id, sana, kat, toifa, summa, holat)
    values (ka, o, '2026-03-10', 'МАТ', 'МАТ', 2500, 'faol'), (ka, o, '2026-03-10', 'ЧЕЛ', 'ЧЕЛ', 300, 'faol');
  insert into public.t2_bux_provodka (kompaniya_id, sana, dt_kod, kt_kod, summa, obyekt_id, manba_tur, qism, tur)
    values (ka, '2026-03-15', '4010', '9010', 1000, o, 'qolda', 'asosiy', 'qolda'), (ka, '2026-03-15', '4010', '6410', 120, o, 'qolda', 'nds_sotuv', 'qolda');
  perform public.t2_bux_avto_provodka_v1(ua, ka, false, gen_random_uuid());
  r := public.t2_bux_obyekt_pnl_v1(ka, ua, o, null, null, null, 200);
  rep := rep || (case when (r #>> '{daromad,summa}')::numeric = 1000 and (r #>> '{daromad,qqs}')::numeric = 120 and (r #>> '{mat,a_summa}')::numeric = 2500 and (r #>> '{mat,b_summa}')::numeric = 2400
                       and r -> 'foyda_A' = to_jsonb(1000 - (300 + 2500)) and r -> 'foyda_B' = 'null'::jsonb and r -> 'sabab_B' ? 'narxsiz'
                      then 'OK   foyda_A = 1000-(300+2500); narxsiz -> foyda_B null' else 'FAIL foyda: ' || r::text end);
  update public.t2_sklad_harakat set narx = 50 where kompaniya_id = ka and nomi = 'Armatura';
  r := public.t2_bux_obyekt_pnl_v1(ka, ua, o, null, null, null, 200);
  rep := rep || (case when (r ->> 'foyda_B')::numeric = 1000 - (300 + 2600) and (r ->> 'foyda_farq')::numeric = 100 and (r #>> '{mat,farq}')::numeric = -100
                      then 'OK   narx qo''yilgach foyda_B = -1900, farq = 100' else 'FAIL foyda_B: ' || r::text end);

  -- 3) pul_korinish_v1 bilan tenglik (daromad, xarajat)
  pk := public.t2_bux_pul_korinish_v1(ka, ua, null, null);
  rep := rep || (case when (r #>> '{daromad,summa}')::numeric = (select sum((x ->> 'daromad')::numeric) from jsonb_array_elements(pk -> 'qatorlar') x where (x ->> 'obyekt_id')::bigint = o)
                       and (r ->> 'xarajat_daftar')::numeric = (select sum((x ->> 'xarajat')::numeric) from jsonb_array_elements(pk -> 'qatorlar') x where (x ->> 'obyekt_id')::bigint = o)
                      then 'OK   pul_korinish_v1 bilan teng (daromad, xarajat)' else 'FAIL pul_korinish farqi' end);

  -- 4) izolyatsiya
  r := public.t2_bux_obyekt_pnl_v1(kb, ub, o, null, null, null, 200);
  rep := rep || (case when r ->> 'code' = 'OBYEKT_YOQ' then 'OK   boshqa kompaniya obyekti rad' else 'FAIL izolyatsiya: ' || r::text end);

  raise notice E'\n%', array_to_string(rep, E'\n');
  if exists (select 1 from unnest(rep) x where x like 'FAIL%') then raise exception 'ACCEPTANCE FAIL'; end if;
end $acc$;

rollback;
