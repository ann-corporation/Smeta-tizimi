-- ACCEPTANCE: 20270212012200 (narx anomaliya, faqat o'qish). FAQAT sintetik fixture; BEGIN..ROLLBACK.
-- Muvaffaqiyat: NOTICE 'NARX_ANOMALIYA_ACCEPTANCE_PASS'.
-- T1 bir kod ('003456' va '3456') + bir birlik ikki narx -> bir_kod_ikki_narx da bitta guruh.
-- T2 hisobot hech narsani o'zgartirmaydi (qatorlar soni va narx yig'indisi bir xil).
-- T3 boshqa kompaniya a'zosi rad etiladi.
begin;
do $acc$
declare
  k bigint; a bigint; o bigint; r jsonb; n0 bigint; s0 numeric; n1 bigint; s1 numeric; bad boolean := false;
begin
  insert into public.t2_kompaniya(nom, kod) values ('_TEST_NARX_ANOM_', gen_random_uuid()::text) returning id into k;
  insert into public.t2_foydalanuvchi(login, ism) values ('_TEST_NARX_ANOM_a_' || gen_random_uuid(), '_TEST_ PTO') returning id into a;
  insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values (a, k, 'admin');
  insert into public.t2_obyekt(nom, kompaniya_id) values ('_TEST_NARX_ANOM_', k) returning id into o;
  insert into public.t2_qator(obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm, narx, tartib, daraja) values
    (o, k, 'mat', '003456', 'TEST A', 'M3', 1, 100, 1, 1),
    (o, k, 'mat', '3456',   'TEST A', 'M3', 1, 110, 2, 1);
  select count(*), coalesce(sum(narx), 0) into n0, s0 from public.t2_qator where kompaniya_id = k;
  r := public.t2_narx_anomaliya_v1(a, k, null, 50);
  if (r->>'ok')::boolean is not true then raise exception 'T1: ok=false: %', r; end if;
  if (r->'jami'->>'bir_kod_ikki_narx')::int <> 1 or r->'bir_kod_ikki_narx'->0->>'kod' <> '3456' then raise exception 'T1: %', r; end if;
  select count(*), coalesce(sum(narx), 0) into n1, s1 from public.t2_qator where kompaniya_id = k;
  if n0 <> n1 or s0 <> s1 then raise exception 'T2: hisobot ma''lumotni o''zgartirdi'; end if;
  begin
    perform public.t2_narx_anomaliya_v1(a + 1000000, k, null, 5);
  exception when others then bad := true;
  end;
  if not bad then raise exception 'T3: a''zo bo''lmagan actor rad etilmadi'; end if;
  raise notice 'NARX_ANOMALIYA_ACCEPTANCE_PASS';
end $acc$;
rollback;
