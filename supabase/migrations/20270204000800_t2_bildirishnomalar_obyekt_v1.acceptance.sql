-- Qabul: sintetik ma'lumot, oxirida ROLLBACK. Prodda ishlatilmaydi.
begin;
do $$
declare ka bigint; u bigint; o1 bigint; o2 bigint; r jsonb; i int; v_ids bigint[] := '{}'; v_id bigint;
begin
  insert into t2_kompaniya (nom, kod) values ('QABUL-BILD', gen_random_uuid()::text) returning id into ka;
  insert into t2_foydalanuvchi (login, holat) values ('_ACC_BILD_'||gen_random_uuid(), 'faol') returning id into u;
  insert into t2_azolik (foydalanuvchi_id, kompaniya_id, holat, rol) values (u, ka, 'faol', 'boss');
  for i in 1..7 loop
    insert into t2_outbox (kompaniya_id, mavzu, entity_jadval, entity_id, obyekt_id, operation_id)
      values (ka, 'test.bild', 't2_obyekt', i, case when i % 3 = 0 then 101 when i % 3 = 1 then 102 end, gen_random_uuid()) returning id into v_id;
    insert into t2_bildirishnoma (foydalanuvchi_id, kompaniya_id, outbox_id, mavzu, sarlavha_kalit)
      values (u, ka, v_id, 'test.bild', 'bildirishnoma.test.bild');
  end loop;
  r := t2_bildirishnomalar_v1(u, false, 3, null);
  assert jsonb_array_length(r->'qatorlar') = 3 and (r->>'bor_yana')::boolean and (r->>'keyingi_id') is not null, 'sahifa 1 ' || r::text;
  r := t2_bildirishnomalar_v1(u, false, 500, null);
  assert jsonb_array_length(r->'qatorlar') = 7 and not (r->>'bor_yana')::boolean and r->'keyingi_id' = 'null'::jsonb, 'limit <= 50 / oxirgi sahifa ' || r::text;
  r := t2_bildirishnomalar_v1(u, false, 50, null, 101);
  assert jsonb_array_length(r->'qatorlar') = 2 and (select bool_and((x->>'obyekt_id')::bigint = 101) from jsonb_array_elements(r->'qatorlar') x), 'obyekt filtri ' || r::text;
  r := t2_bildirishnomalar_v1(u, false, 50, null);
  assert exists (select 1 from jsonb_array_elements(r->'qatorlar') x where x->'obyekt_id' = 'null'::jsonb), 'obyektsiz qator null (0 emas)';
end $$;
rollback;
