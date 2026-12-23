-- ACCEPTANCE: 20270212011200 (kalendar reja v1) — BEGIN..ROLLBACK, faqat sintetik fixture (mavjud obyekt/qatorlarga tegmaydi).
-- Tekshiradi: qator yo'q — reja null; yozish/o'qish; takror operation_id; eski versiya rad; o'zgarmagan reja qayta yozilmaydi;
-- yaroqsiz tuzilish va begona razdel rad; ulush faqat faol smetadan (vazn, 0..1); grantlar yopiq.
begin;
do $acc$
declare
  v_k bigint; v_o bigint; v_u bigint; v_rz bigint; v_rz2 bigint; v_res jsonb; v_op uuid := gen_random_uuid(); v_reja jsonb; v_ver integer;
begin
  -- t2_kompaniya.kod - prodda NOT NULL va UNIQUE (kalendar-reja-pglite.mjs dagi soddalashtirilgan jadvalda bu ustun yo'q).
  if exists (select 1 from pg_attribute where attrelid = 'public.t2_kompaniya'::regclass and attname = 'kod' and not attisdropped) then
    execute $i$insert into public.t2_kompaniya (nom, kod) values ('_ACC_KALENDAR_' || gen_random_uuid(), 'ACCKAL' || gen_random_uuid()) returning id$i$ into v_k;
  else
    insert into public.t2_kompaniya (nom) values ('_ACC_KALENDAR_' || gen_random_uuid()) returning id into v_k;
  end if;
  insert into public.t2_foydalanuvchi (login, holat) values ('_ACC_KALENDAR_' || gen_random_uuid(), 'faol') returning id into v_u;
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (v_u, v_k, 'pto', 'faol');
  insert into public.t2_obyekt (kompaniya_id, nom) values (v_k, '_ACC_KALENDAR_') returning id into v_o;
  insert into public.t2_qator (obyekt_id, tur, nom, versiya_holat) values (v_o, 'rz', 'Razdel 1', 'faol') returning id into v_rz;
  insert into public.t2_qator (obyekt_id, tur, nom, versiya_holat) values (v_o, 'rz', 'Razdel 2', 'faol') returning id into v_rz2;

  v_res := public.t2_grafik_kalendar_ol_v1(v_u, v_k, v_o);
  if not (v_res ->> 'ok')::boolean or v_res -> 'reja' <> 'null'::jsonb or jsonb_typeof(v_res -> 'ulush') <> 'array' then raise exception 'FAIL qator yoq: %', v_res; end if;

  v_reja := jsonb_build_object('v', 1, 'tuzildi', '2026-12-22', 'kalendar', jsonb_build_object('hafta', 6, 'bayramlar', jsonb_build_array('2027-01-01')),
    'boglanishlar', jsonb_build_array(jsonb_build_object('oldingi', v_rz, 'keyingi', v_rz2, 'tur', 'FS', 'lag', 0)), 'baza', null);
  v_res := public.t2_grafik_kalendar_saqla_v1(v_u, v_k, v_o, v_reja, null, v_op);
  if not (v_res ->> 'ok')::boolean or (v_res ->> 'versiya')::int <> 1 then raise exception 'FAIL yozish: %', v_res; end if;
  if not coalesce((public.t2_grafik_kalendar_saqla_v1(v_u, v_k, v_o, v_reja, null, v_op) ->> 'takror')::boolean, false) then raise exception 'FAIL takror'; end if;
  if public.t2_grafik_kalendar_saqla_v1(v_u, v_k, v_o, v_reja, 7, gen_random_uuid()) ->> 'code' <> 'VERSIYA_ESKI' then raise exception 'FAIL versiya'; end if;
  if not coalesce((public.t2_grafik_kalendar_saqla_v1(v_u, v_k, v_o, v_reja, 1, gen_random_uuid()) ->> 'ozgarmadi')::boolean, false) then raise exception 'FAIL ozgarmadi'; end if;
  select versiya into v_ver from public.t2_grafik_kalendar where obyekt_id = v_o;
  if v_ver <> 1 then raise exception 'FAIL ozgarmagan reja qayta yozildi'; end if;

  if public.t2_grafik_kalendar_saqla_v1(v_u, v_k, v_o, jsonb_set(v_reja, '{kalendar,hafta}', '7'), 1, gen_random_uuid()) ->> 'code' <> 'KALENDAR_NOTOGRI' then raise exception 'FAIL hafta'; end if;
  if public.t2_grafik_kalendar_saqla_v1(v_u, v_k, v_o, jsonb_set(v_reja, '{boglanishlar,0,tur}', '"SF"'), 1, gen_random_uuid()) ->> 'code' <> 'BOG_NOTOGRI' then raise exception 'FAIL tur'; end if;
  if public.t2_grafik_kalendar_saqla_v1(v_u, v_k, v_o, jsonb_set(v_reja, '{boglanishlar,0,oldingi}', '999999999999'), 1, gen_random_uuid()) ->> 'code' <> 'BOG_BEGONA' then raise exception 'FAIL begona'; end if;

  v_res := public.t2_grafik_kalendar_ol_v1(v_u, v_k, v_o);
  if v_res -> 'reja' <> v_reja or (v_res ->> 'versiya')::int <> 1 then raise exception 'FAIL oqish: %', v_res; end if;

  if has_function_privilege('anon', 'public.t2_grafik_kalendar_saqla_v1(bigint,bigint,bigint,jsonb,integer,uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_grafik_kalendar_ol_v1(bigint,bigint,bigint)', 'execute')
     or has_table_privilege('authenticated', 'public.t2_grafik_kalendar', 'select') then raise exception 'FAIL grant'; end if;
end $acc$;
rollback;
