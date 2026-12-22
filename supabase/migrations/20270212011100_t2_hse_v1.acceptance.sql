-- Synthetic acceptance (disposable DB only; never prod). Assumes the permission stand-ins of supabase/tests/hse-pglite.mjs:
--   actor 1000 = member with document.read + document.write; actor 2000 = member with document.read only; any other actor = not a member.
do $$ declare k bigint; o1 bigint; o2 bigint; a bigint; b bigint; c bigint; d bigint; r jsonb; op uuid := gen_random_uuid(); op2 uuid := gen_random_uuid(); y bigint; n int;
begin
  insert into public.t2_kompaniya(nom, kod) values ('HSE-K', 'hse-accept-' || substr(md5(random()::text), 1, 10)) returning id into k;
  insert into public.t2_obyekt(nom, kompaniya_id, holat) values ('Obyekt 1', k, 'faol') returning id into o1;
  insert into public.t2_obyekt(nom, kompaniya_id, holat) values ('Obyekt 2', k, 'faol') returning id into o2;
  insert into public.t2_kadr_mustaqil(ism_sharif, lavozim, kompaniya_id, holat) values ('Ivanov I.', 'Kamenshchik', k, 'faol') returning id into a;
  insert into public.t2_kadr_mustaqil(ism_sharif, lavozim, kompaniya_id, holat) values ('Petrov P.', 'Prorab', k, 'faol') returning id into b;
  insert into public.t2_kadr_mustaqil(ism_sharif, lavozim, kompaniya_id, holat) values ('Sidorov S.', 'Elektrik', k, 'faol') returning id into c;
  insert into public.t2_kadr_bog(kadr_id, obyekt_id, holat, dan, gacha) values (a, o1, 'faol', date '2026-01-10', null), (b, o1, 'faol', null, null), (c, o2, 'faol', null, null);

  -- read: objects always; people + rows only for an object; no pay/PII keys
  r := public.t2_hr_hse_royxat_v1(k, 2000, null);
  if r->>'ok' <> 'true' or jsonb_array_length(r->'obyektlar') <> 2 or jsonb_array_length(r->'odamlar') <> 0 then raise exception 'royxat no object: %', r; end if;
  r := public.t2_hr_hse_royxat_v1(k, 2000, o1);
  if jsonb_array_length(r->'odamlar') <> 2 or r::text ~ 'pinfl|pasport|maosh|baza_summa' then raise exception 'royxat object: %', r; end if;
  if public.t2_hr_hse_royxat_v1(k, 2000, -1)->>'code' <> 'OBYEKT_YOQ' then raise exception 'unknown object'; end if;

  -- write: validation
  if public.t2_hr_hse_instruktaj_yoz_v1(1000, k, null, o1, 'birlamchi', current_date, 'Sidikov', null, array[a])->>'code' <> 'OPERATION_ID_REQUIRED' then raise exception 'op required'; end if;
  if public.t2_hr_hse_instruktaj_yoz_v1(1000, k, op, o1, 'xxx', current_date, 'Sidikov', null, array[a])->>'code' <> 'TUR_INVALID' then raise exception 'tur'; end if;
  if public.t2_hr_hse_instruktaj_yoz_v1(1000, k, op, o1, 'birlamchi', current_date + 2, 'Sidikov', null, array[a])->>'code' <> 'SANA_KELAJAK' then raise exception 'future'; end if;
  if public.t2_hr_hse_instruktaj_yoz_v1(1000, k, op, o1, 'birlamchi', current_date, ' ', null, array[a])->>'code' <> 'INSTRUKTOR_KERAK' then raise exception 'instruktor'; end if;
  if public.t2_hr_hse_instruktaj_yoz_v1(1000, k, op, o1, 'birlamchi', current_date, 'Sidikov', null, array[]::bigint[])->>'code' <> 'KADRLAR_KERAK' then raise exception 'empty'; end if;
  if public.t2_hr_hse_instruktaj_yoz_v1(1000, k, op, o1, 'birlamchi', current_date, 'Sidikov', null, array[a, c])->>'code' <> 'KADR_OBYEKTDA_EMAS' then raise exception 'person of another object'; end if;
  if public.t2_hr_hse_instruktaj_yoz_v1(1000, k, op, o1, 'birlamchi', current_date, 'Sidikov', null, array[a, 987654321])->>'code' <> 'KADR_OBYEKTDA_EMAS' then raise exception 'unknown person'; end if;
  if exists (select 1 from public.t2_hr_hse_instruktaj) then raise exception 'rejected call wrote rows'; end if;

  -- write: group, idempotent retry, duplicate ids collapsed
  r := public.t2_hr_hse_instruktaj_yoz_v1(1000, k, op, o1, 'birlamchi', date '2026-03-01', 'Sidikov S.', 'Rabochee mesto', array[a, b, a]);
  if r->>'ok' <> 'true' or (r->>'soni')::int <> 2 then raise exception 'group write: %', r; end if;
  r := public.t2_hr_hse_instruktaj_yoz_v1(1000, k, op, o1, 'birlamchi', date '2026-03-01', 'Sidikov S.', 'Rabochee mesto', array[a, b, a]);
  if r->>'takror' <> 'true' or (r->>'soni')::int <> 2 then raise exception 'retry: %', r; end if;
  select count(*) into n from public.t2_hr_hse_instruktaj; if n <> 2 then raise exception 'retry wrote again: %', n; end if;

  -- read after write: rows of the object people, cancelled flag false
  r := public.t2_hr_hse_royxat_v1(k, 2000, o1);
  if jsonb_array_length(r->'yozuvlar') <> 2 or (r->'yozuvlar'->0->>'bekor')::boolean then raise exception 'yozuvlar: %', r; end if;

  -- permissions: read-only member cannot write; a stranger cannot read
  begin perform public.t2_hr_hse_instruktaj_yoz_v1(2000, k, gen_random_uuid(), o1, 'takroriy', current_date, 'Sidikov', null, array[a]); raise exception 'ACCEPT_FAIL read-only wrote';
  exception when sqlstate '42501' then null; end;
  begin perform public.t2_hr_hse_royxat_v1(k, 3000, null); raise exception 'ACCEPT_FAIL stranger read';
  exception when others then if sqlerrm like 'ACCEPT_FAIL%' then raise; end if; end;

  -- storno: reason required, idempotent, row stays, flag flips, new row can follow
  select id into y from public.t2_hr_hse_instruktaj where kadr_id = a;
  if public.t2_hr_hse_instruktaj_bekor_v1(1000, k, op2, y, 'x')->>'code' <> 'SABAB_KERAK' then raise exception 'sabab'; end if;
  if public.t2_hr_hse_instruktaj_bekor_v1(1000, k, op2, -5, 'noto''g''ri yozuv')->>'code' <> 'YOZUV_YOQ' then raise exception 'unknown row'; end if;
  if public.t2_hr_hse_instruktaj_bekor_v1(1000, k, op2, y, 'noto''g''ri yozuv')->>'ok' <> 'true' then raise exception 'storno'; end if;
  if public.t2_hr_hse_instruktaj_bekor_v1(1000, k, op2, y, 'noto''g''ri yozuv')->>'takror' <> 'true' then raise exception 'storno retry'; end if;
  select count(*) into n from public.t2_hr_hse_instruktaj; if n <> 2 then raise exception 'storno deleted'; end if;
  r := public.t2_hr_hse_royxat_v1(k, 2000, o1);
  if not exists (select 1 from jsonb_array_elements(r->'yozuvlar') e where (e->>'id')::bigint = y and (e->>'bekor')::boolean) then raise exception 'bekor flag'; end if;
  -- a cancelled row cannot be reached from another company
  insert into public.t2_kompaniya(nom, kod) values ('HSE-K2', 'hse-accept-' || substr(md5(random()::text), 1, 10)) returning id into d;
  -- actor 1000 is a member of every company in the stand-in, so the only valid refusal is YOZUV_YOQ (the row belongs to another company)
  if public.t2_hr_hse_instruktaj_bekor_v1(1000, d, gen_random_uuid(), y, 'boshqa kompaniya')->>'code' is distinct from 'YOZUV_YOQ' then raise exception 'cross-company storno'; end if;
  -- the table itself rejects a cancelled row without a reason
  begin update public.t2_hr_hse_instruktaj set bekor = now() where kadr_id = b; raise exception 'ACCEPT_FAIL check missing';
  exception when check_violation then null; end;
end $$;
