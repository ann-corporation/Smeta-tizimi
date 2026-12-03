-- ACCEPTANCE: 20270204001600 (sync yaxlitlash). BEGIN..ROLLBACK, faqat sintetik fixture.
begin;
do $acc$
declare k bigint; r jsonb; r2 jsonb; kerak jsonb; n numeric;
begin
  if pg_get_functiondef('public._t2_bux_sync(bigint, bigint, text[], jsonb, boolean)'::regprocedure) not like '%BUX_YAXLITLASH_V1%' then
    raise exception 'ACCEPTANCE_BUX_YAXLITLASH FAIL: marker yo''q';
  end if;
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXROUND_', gen_random_uuid()::text, true) returning id into k;
  kerak := jsonb_build_array(jsonb_build_object('manba_tur', 'xarajat', 'manba_id', 1, 'qism', 'asosiy', 'sana', '2026-06-01', 'dt_kod', '2010', 'kt_kod', '6710', 'summa', 100.005));
  r := public._t2_bux_sync(k, null, array['xarajat'], kerak, false);
  r2 := public._t2_bux_sync(k, null, array['xarajat'], kerak, false);
  if (r2->>'yangi')::int <> 0 or (r2->>'storno')::int <> 0 then raise exception 'ACCEPTANCE_BUX_YAXLITLASH FAIL: 2-sinxron delta <> 0: %', r2; end if;
  select sum(summa) into n from public.t2_bux_provodka where kompaniya_id = k;
  if n <> 100.01 then raise exception 'ACCEPTANCE_BUX_YAXLITLASH FAIL: jami % <> 100.01', n; end if;
  raise notice 'ACCEPTANCE_BUX_YAXLITLASH OK';
end $acc$;
rollback;
