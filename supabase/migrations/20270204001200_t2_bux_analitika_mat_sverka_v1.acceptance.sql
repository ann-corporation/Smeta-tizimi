-- ACCEPTANCE: 20270204001200 (buxgalteriya S1: analitika + MAT sverka) - 200000..230000 qo'llangan bazada; BEGIN..ROLLBACK, FAQAT sintetik fixture.
-- Tekshiradi: yangi ustunlar NULL, sverka A/B/farq (narxsiz -> farq null), A manbasi almashishi, ikki yozuvli material kaliti, izolyatsiya, sync idempotent.
begin;
set local statement_timeout = '300s';

do $acc$
declare
  ka bigint; kb bigint; ua bigint; ub bigint; o bigint; ob bigint; r jsonb; rep text[] := array[]::text[]; n bigint;
begin
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS1_A_', gen_random_uuid()::text, true) returning id into ka;
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS1_B_', gen_random_uuid()::text, true) returning id into kb;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts1_a_' || ka, 'bugalter A', 'faol') returning id into ua;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts1_b_' || ka, 'bugalter B', 'faol') returning id into ub;
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (ua, ka, 'bugalter', 'faol'), (ub, kb, 'bugalter', 'faol');
  insert into public.t2_obyekt (nom, kompaniya_id) values ('_TEST_BUXS1_O_', ka) returning id into o;
  insert into public.t2_obyekt (nom, kompaniya_id) values ('_TEST_BUXS1_OB_', kb) returning id into ob;
  perform public.t2_bux_boshlash_v1(ua, ka, gen_random_uuid());

  rep := rep || (case when (select count(*) from information_schema.columns where table_name = 't2_bux_provodka' and column_name in ('kat', 'material', 'qator_id')) = 3
                      then 'OK   ustunlar kat/material/qator_id bor' else 'FAIL ustunlar' end);
  rep := rep || (case when public._t2_bux_mat_kalit('  Beton  M300 ') = 'beton m300' and public._t2_bux_mat_kalit('БЕТОН М300') = 'beton m300'
                      then 'OK   material kaliti lotin = kirill' else 'FAIL material kaliti' end);

  insert into public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, narx, holat)
    values (ka, o, 'prixod', 'material', '2026-03-05', 'Beton M300', 'm3', 10, 100, 'faol'), (ka, o, 'prixod', 'material', '2026-03-06', 'Armatura', 'kg', 4, null, 'faol');
  insert into public.t2_xarajat (kompaniya_id, obyekt_id, sana, kat, toifa, summa, holat) values (ka, o, '2026-03-10', 'МАТ', 'МАТ', 1000, 'faol');
  r := public.t2_bux_mat_sverka_v1(ka, ua, o, null, null, null, 500);
  rep := rep || (case when (r #>> '{obyekt_jami,a_summa}')::numeric = 1000 and (r #>> '{obyekt_jami,b_summa}')::numeric = 1000
                       and r #> '{obyekt_jami,farq}' = 'null'::jsonb and r #>> '{obyekt_jami,holat}' = 'narxsiz'
                      then 'OK   A=1000, B=1000, narxsiz -> farq null (0 emas)' else 'FAIL sverka: ' || r::text end);
  update public.t2_sklad_harakat set narx = 50 where kompaniya_id = ka and nomi = 'Armatura';
  r := public.t2_bux_mat_sverka_v1(ka, ua, o, null, null, null, 500);
  rep := rep || (case when (r #>> '{obyekt_jami,farq}')::numeric = -200 and r #>> '{obyekt_jami,holat}' = 'b_kop' then 'OK   narx qo''yilgach farq = -200 (b_kop)' else 'FAIL farq: ' || r::text end);
  r := public.t2_bux_mat_manba_v1(ua, ka, 'daftar', gen_random_uuid());
  r := public.t2_bux_mat_sverka_v1(ka, ua, o, null, null, null, 500);
  rep := rep || (case when r ->> 'a_manba' = 'daftar' and r #> '{obyekt_jami,a_summa}' = 'null'::jsonb then 'OK   daftar manbasi: 2010 МАТ yo''q -> A null' else 'FAIL manba: ' || r::text end);
  r := public.t2_bux_mat_sverka_v1(kb, ub, o, null, null, null, 500);
  rep := rep || (case when r ->> 'code' = 'OBYEKT_YOQ' then 'OK   boshqa kompaniya obyekti rad' else 'FAIL izolyatsiya: ' || r::text end);
  r := public.t2_bux_avto_provodka_v1(ua, ka, false, gen_random_uuid());
  r := public.t2_bux_avto_provodka_v1(ua, ka, false, gen_random_uuid());
  rep := rep || (case when (r ->> 'yangi')::int = 0 and (r ->> 'storno')::int = 0 then 'OK   sinxron idempotent' else 'FAIL sinxron: ' || r::text end);

  raise notice E'\n%', array_to_string(rep, E'\n');
  if exists (select 1 from unnest(rep) x where x like 'FAIL%') then raise exception 'ACCEPTANCE FAIL'; end if;
end $acc$;

rollback;
