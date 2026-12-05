-- ACCEPTANCE: 20270204001700 - t2_bux_hisobot_v1 qatorlarida tartib/jami_kodlar/ishora bor. BEGIN..ROLLBACK, sintetik fixture.
begin;
set local statement_timeout = '120s';
do $acc$
declare k bigint; u bigint; r jsonb; n int; rep text[] := array[]::text[];
begin
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS10_', gen_random_uuid()::text, true) returning id into k;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts10_bug_' || k, 'bugalter', 'faol') returning id into u;
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (u, k, 'bugalter', 'faol');
  perform public.t2_bux_boshlash_v1(u, k, gen_random_uuid());
  r := public.t2_bux_hisobot_v1(k, u, null, current_date, 'balans');
  select count(*) into n from jsonb_array_elements(r->'qatorlar') x where x ? 'tartib' and x ? 'jami_kodlar' and x ? 'ishora';
  rep := rep || (case when n = jsonb_array_length(r->'qatorlar') and n > 0 then 'OK   Forma 1: har qatorda tartib/jami_kodlar/ishora' else 'FAIL qator maydonlari' end);
  r := public.t2_bux_hisobot_v1(k, u, '2026-01-01', current_date, 'foyda_zarar');
  rep := rep || (case when jsonb_array_length(r->'qatorlar') = 8 then 'OK   Forma 2: 8 standart qator' else 'FAIL Forma 2 qatorlari' end);
  if exists (select 1 from unnest(rep) x where x like 'FAIL%') then raise exception E'ACCEPTANCE FAIL\n%', array_to_string(rep, E'\n'); end if;
  raise notice E'%', array_to_string(rep, E'\n');
end $acc$;
rollback;
