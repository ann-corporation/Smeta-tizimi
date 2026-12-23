-- Synthetic acceptance (disposable DB only; never prod). Assumes 20270212011100_t2_hse_v1 is applied and the permission stand-ins of
-- supabase/tests/hse-kengaytma-pglite.mjs: actor 1000 = member with document.read + document.write; actor 2000 = member with document.read only;
-- any other actor = not a member. All names are synthetic. Dates are relative to the Tashkent "today" (b) except the pure date fixtures.
do $$ declare b date := public._t2_hse_bugun_v1(); k bigint; o1 bigint; o2 bigint; a bigint; bb bigint; c bigint; d bigint; e bigint; r jsonb; s jsonb;
  op uuid; n_id bigint; h_id bigint; ch_id bigint; siz_id bigint; n int; v int;
  ch jsonb := '[{"kod":"tosiq","matn":"Ограждения и страховочные системы установлены","bajarildi":true},{"matn":"Целевой инструктаж проведён"}]';
begin
  -- pure expiry buckets (hand-computed): 30 / 14 / 0, outside -> null
  if public._t2_hse_muddat_chelak_v1(date '2027-01-21', date '2026-12-22') is distinct from 30 then raise exception 'chelak d=30'; end if;
  if public._t2_hse_muddat_chelak_v1(date '2027-01-06', date '2026-12-22') is distinct from 30 then raise exception 'chelak d=15'; end if;
  if public._t2_hse_muddat_chelak_v1(date '2027-01-05', date '2026-12-22') is distinct from 14 then raise exception 'chelak d=14'; end if;
  if public._t2_hse_muddat_chelak_v1(date '2026-12-23', date '2026-12-22') is distinct from 14 then raise exception 'chelak d=1'; end if;
  if public._t2_hse_muddat_chelak_v1(date '2026-12-22', date '2026-12-22') is distinct from 0 then raise exception 'chelak d=0'; end if;
  if public._t2_hse_muddat_chelak_v1(date '2026-11-22', date '2026-12-22') is distinct from 0 then raise exception 'chelak d=-30'; end if;
  if public._t2_hse_muddat_chelak_v1(date '2026-11-21', date '2026-12-22') is not null then raise exception 'chelak d=-31'; end if;
  if public._t2_hse_muddat_chelak_v1(date '2027-01-22', date '2026-12-22') is not null then raise exception 'chelak d=31'; end if;
  if public._t2_hse_muddat_chelak_v1(null, date '2026-12-22') is not null then raise exception 'chelak null'; end if;

  insert into public.t2_kompaniya(nom, kod) values ('HSE2-K', 'hse2-accept-' || substr(md5(random()::text), 1, 10)) returning id into k;
  insert into public.t2_obyekt(nom, kompaniya_id, holat) values ('Obyekt A', k, 'faol') returning id into o1;
  insert into public.t2_obyekt(nom, kompaniya_id, holat) values ('Obyekt B', k, 'faol') returning id into o2;
  insert into public.t2_kadr_mustaqil(ism_sharif, lavozim, kompaniya_id, holat) values ('Aliyev A.', 'Montajchi', k, 'faol') returning id into a;
  insert into public.t2_kadr_mustaqil(ism_sharif, lavozim, kompaniya_id, holat) values ('Botirov B.', 'Montajchi', k, 'faol') returning id into bb;
  insert into public.t2_kadr_mustaqil(ism_sharif, lavozim, kompaniya_id, holat) values ('Valiyev V.', 'Montajchi', k, 'faol') returning id into c;
  insert into public.t2_kadr_mustaqil(ism_sharif, lavozim, kompaniya_id, holat) values ('Gofurov G.', 'Usta', k, 'faol') returning id into d;
  insert into public.t2_kadr_mustaqil(ism_sharif, lavozim, kompaniya_id, holat) values ('Davronov D.', 'Elektrik', k, 'faol') returning id into e;
  insert into public.t2_kadr_bog(kadr_id, obyekt_id, holat) values (a, o1, 'faol'), (bb, o1, 'faol'), (c, o1, 'faol'), (d, o2, 'faol'), (e, o1, 'faol');
  if (public.t2_hr_hse_instruktaj_yoz_v1(1000, k, gen_random_uuid(), o1, 'kirish', b - 10, 'Instruktor I.', null, array[a, bb, c, e]) ->> 'ok') <> 'true' then raise exception 'kirish'; end if;
  if (public.t2_hr_hse_instruktaj_yoz_v1(1000, k, gen_random_uuid(), o1, 'birlamchi', b - 10, 'Instruktor I.', null, array[a, c, e]) ->> 'ok') <> 'true' then raise exception 'birlamchi'; end if;

  -- certificates: validation, then fixtures
  if public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), a, 'tibbiy', null, null, null, null, null) ->> 'code' <> 'MUDDAT_KERAK' then raise exception 'g muddat'; end if;
  if public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), a, 'elektr_guruh', null, null, b + 100, null, null) ->> 'code' <> 'GURUH_NOTOGRI' then raise exception 'g guruh'; end if;
  if public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), a, 'xxx', null, null, b + 100, null, null) ->> 'code' <> 'TUR_NOTOGRI' then raise exception 'g tur'; end if;
  if public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), 987654321, 'tibbiy', null, null, b + 100, null, null) ->> 'code' <> 'KADR_YOQ' then raise exception 'g kadr'; end if;
  if public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), a, 'tibbiy', null, b - 5, b - 6, null, null) ->> 'code' <> 'MUDDAT_NOTOGRI' then raise exception 'g order'; end if;
  op := gen_random_uuid();
  r := public.t2_hse_guvohnoma_yoz_v1(1000, k, op, a, 'tibbiy', 'MK-1', b - 200, b + 100, null, 'Poliklinika');
  if r ->> 'ok' <> 'true' then raise exception 'g ok: %', r; end if;
  if (public.t2_hse_guvohnoma_yoz_v1(1000, k, op, a, 'tibbiy', 'MK-1', b - 200, b + 100, null, 'Poliklinika') ->> 'takror') <> 'true' then raise exception 'g retry'; end if;
  select count(*) into n from public.t2_hse_guvohnoma where kadr_id = a; if n <> 1 then raise exception 'g retry wrote again'; end if;
  perform public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), a, 'mm_bilim', null, null, b + 100, null, null);
  perform public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), a, 'balandlik', null, null, null, null, null);
  perform public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), c, 'tibbiy', null, null, b + 5, null, null);
  perform public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), c, 'mm_bilim', null, null, b + 100, null, null);
  perform public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), c, 'balandlik', null, null, null, null, null);
  perform public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), e, 'tibbiy', null, null, b + 100, null, null);
  perform public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), e, 'mm_bilim', null, null, b + 100, null, null);
  perform public.t2_hse_guvohnoma_yoz_v1(1000, k, gen_random_uuid(), e, 'elektr_guruh', null, null, b + 100, 1, null);

  -- crew check (valid through the LAST day of the permit)
  if jsonb_array_length(public._t2_hse_brigada_tekshir_v1(k, o1, a, 'balandlik', b + 10)) <> 0 then raise exception 'A should pass'; end if;
  s := public._t2_hse_brigada_tekshir_v1(k, o1, bb, 'balandlik', b + 10);
  if not s @> '[{"kod":"BIRLAMCHI_YOQ"}]' or not s @> '[{"kod":"GUVOHNOMA_YOQ","turlar":["tibbiy"]}]' or s @> '[{"kod":"KIRISH_YOQ"}]' then raise exception 'B reasons: %', s; end if;
  s := public._t2_hse_brigada_tekshir_v1(k, o1, c, 'balandlik', b + 10);
  if s <> jsonb_build_array(jsonb_build_object('kod', 'GUVOHNOMA_TUGAYDI', 'tur', 'tibbiy', 'sana', b + 5)) then raise exception 'C reasons: %', s; end if;
  if jsonb_array_length(public._t2_hse_brigada_tekshir_v1(k, o1, c, 'balandlik', b + 5)) <> 0 then raise exception 'C valid on its last day'; end if;
  if public._t2_hse_brigada_tekshir_v1(k, o1, d, 'balandlik', b + 5) <> '[{"kod":"OBYEKTDA_EMAS"}]' then raise exception 'D other object'; end if;
  if public._t2_hse_brigada_tekshir_v1(k, o1, e, 'elektr', b + 5) <> '[{"kod":"GURUH_PAST","tur":"elektr_guruh","guruh":1,"kerak":2}]' then raise exception 'E group'; end if;

  -- company setting: repeat briefing period (1 month) now limits the crew
  if public.t2_hse_sozlama_yoz_v1(1000, k, gen_random_uuid(), 0) ->> 'code' <> 'DAVR_NOTOGRI' then raise exception 'davr 0'; end if;
  if (public.t2_hse_sozlama_yoz_v1(1000, k, gen_random_uuid(), 1) ->> 'ok') <> 'true' then raise exception 'davr 1'; end if;
  s := public._t2_hse_brigada_tekshir_v1(k, o1, a, 'balandlik', b + 60);
  if s <> jsonb_build_array(jsonb_build_object('kod', 'TAKRORIY_TUGAYDI', 'sana', ((b - 10) + interval '1 month')::date)) then raise exception 'takroriy: %', s; end if;
  perform public.t2_hse_sozlama_yoz_v1(1000, k, gen_random_uuid(), null);

  -- permit: validation, crew refusal names the person and the reason, create, idempotent retry
  if public.t2_hse_naryad_yoz_v1(1000, k, null, o1, 'balandlik', 'Fasad montaji', '3-qavat', null, b, b + 14, 'Beruvchi B.', 'Rahbar R.', 'Prorab P.', ch, array[a]) ->> 'code' <> 'OPERATION_ID_REQUIRED' then raise exception 'n op'; end if;
  if public.t2_hse_naryad_yoz_v1(1000, k, gen_random_uuid(), o1, 'yoq_tur', 'Fasad montaji', '3-qavat', null, b, b + 14, 'Beruvchi B.', 'Rahbar R.', 'Prorab P.', ch, array[a]) ->> 'code' <> 'ISH_TURI_NOTOGRI' then raise exception 'n tur'; end if;
  if public.t2_hse_naryad_yoz_v1(1000, k, gen_random_uuid(), o1, 'balandlik', 'Fasad montaji', '3-qavat', null, b, b + 15, 'Beruvchi B.', 'Rahbar R.', 'Prorab P.', ch, array[a]) ->> 'code' <> 'MUDDAT_15_KUN' then raise exception 'n 15'; end if;
  if public.t2_hse_naryad_yoz_v1(1000, k, gen_random_uuid(), o1, 'balandlik', 'Fasad montaji', '3-qavat', null, b - 5, b - 1, 'Beruvchi B.', 'Rahbar R.', 'Prorab P.', ch, array[a]) ->> 'code' <> 'MUDDAT_OTGAN' then raise exception 'n past'; end if;
  if public.t2_hse_naryad_yoz_v1(1000, k, gen_random_uuid(), o1, 'balandlik', 'Fasad montaji', '3-qavat', null, b, b + 14, 'Beruvchi B.', 'Rahbar R.', 'Prorab P.', '[]', array[a]) ->> 'code' <> 'CHORALAR_KERAK' then raise exception 'n choralar'; end if;
  if public.t2_hse_naryad_yoz_v1(1000, k, gen_random_uuid(), o1, 'balandlik', 'Fasad montaji', '3-qavat', null, b, b + 14, 'B', 'Rahbar R.', 'Prorab P.', ch, array[a]) ->> 'code' <> 'MASULLAR_KERAK' then raise exception 'n masul'; end if;
  r := public.t2_hse_naryad_yoz_v1(1000, k, gen_random_uuid(), o1, 'balandlik', 'Fasad montaji', '3-qavat', null, b, b + 14, 'Beruvchi B.', 'Rahbar R.', 'Prorab P.', ch, array[a, bb]);
  if r ->> 'code' <> 'BRIGADA_TEKSHIRUV' or jsonb_array_length(r -> 'rad') <> 1 or (r -> 'rad' -> 0 ->> 'kadr_id')::bigint <> bb then raise exception 'n brigada: %', r; end if;
  if exists (select 1 from public.t2_hse_naryad) then raise exception 'refused permit wrote rows'; end if;
  op := gen_random_uuid();
  r := public.t2_hse_naryad_yoz_v1(1000, k, op, o1, 'balandlik', 'Fasad montaji', '3-qavat', 'Balandlikdan yiqilish', b, b + 14, 'Beruvchi B.', 'Rahbar R.', 'Prorab P.', ch, array[a, a]);
  if r ->> 'ok' <> 'true' or r ->> 'raqam' <> 'НД-' || to_char(b, 'YYYY') || '-001' or (r ->> 'soni')::int <> 1 then raise exception 'n create: %', r; end if;
  n_id := (r ->> 'id')::bigint;
  if (public.t2_hse_naryad_yoz_v1(1000, k, op, o1, 'balandlik', 'Fasad montaji', '3-qavat', null, b, b + 14, 'Beruvchi B.', 'Rahbar R.', 'Prorab P.', ch, array[a]) ->> 'id')::bigint <> n_id then raise exception 'n retry'; end if;
  select count(*) into n from public.t2_hse_naryad; if n <> 1 then raise exception 'n retry wrote'; end if;
  if (select choralar -> 1 ->> 'bajarildi' from public.t2_hse_naryad where id = n_id) <> 'false' then raise exception 'chora default false'; end if;

  -- read-only member cannot write; stranger cannot read
  begin perform public.t2_hse_naryad_amal_v1(2000, k, gen_random_uuid(), n_id, 'yop'); raise exception 'ACCEPT_FAIL read-only wrote';
  exception when sqlstate '42501' then null; end;
  begin perform public.t2_hse_kengaytma_v1(k, 3000, null, 'hammasi'); raise exception 'ACCEPT_FAIL stranger read';
  exception when others then if sqlerrm like 'ACCEPT_FAIL%' then raise; end if; end;

  -- permit lifecycle: add (refused), remove last (refused), measures, extend once (<= 15 days), close
  r := public.t2_hse_naryad_amal_v1(1000, k, gen_random_uuid(), n_id, 'azo_qosh', null, null, array[c]);
  if r ->> 'code' <> 'BRIGADA_TEKSHIRUV' then raise exception 'azo_qosh C: %', r; end if;
  if public.t2_hse_naryad_amal_v1(1000, k, gen_random_uuid(), n_id, 'azo_chiqar', null, null, array[a]) ->> 'code' <> 'BRIGADA_BOSH' then raise exception 'azo_chiqar last'; end if;
  if public.t2_hse_naryad_amal_v1(1000, k, gen_random_uuid(), n_id, 'chora', null, null, null, array[true]) ->> 'code' <> 'CHORALAR_SONI' then raise exception 'chora soni'; end if;
  if (public.t2_hse_naryad_amal_v1(1000, k, gen_random_uuid(), n_id, 'chora', null, null, null, array[true, true]) ->> 'ok') <> 'true' then raise exception 'chora'; end if;
  if public.t2_hse_naryad_amal_v1(1000, k, gen_random_uuid(), n_id, 'uzaytir', b + 30, 'Ob-havo') ->> 'code' <> 'UZAYTIRISH_15_KUN' then raise exception 'uzaytir 16'; end if;
  if public.t2_hse_naryad_amal_v1(1000, k, gen_random_uuid(), n_id, 'uzaytir', b + 29, null) ->> 'code' <> 'SABAB_KERAK' then raise exception 'uzaytir sabab'; end if;
  if (public.t2_hse_naryad_amal_v1(1000, k, gen_random_uuid(), n_id, 'uzaytir', b + 29, 'Ob-havo') ->> 'ok') <> 'true' then raise exception 'uzaytir'; end if;
  if public.t2_hse_naryad_amal_v1(1000, k, gen_random_uuid(), n_id, 'uzaytir', b + 30, 'Yana') ->> 'code' <> 'UZAYTIRISH_BIR_MARTA' then raise exception 'uzaytir 2'; end if;
  select versiya into v from public.t2_hse_naryad where id = n_id;
  if (select gacha from public.t2_hse_naryad where id = n_id) <> b + 29 or v <> 3 then raise exception 'gacha/versiya: %', v; end if;
  if (public.t2_hse_naryad_amal_v1(1000, k, gen_random_uuid(), n_id, 'yop', null, 'Ish tugadi') ->> 'ok') <> 'true' then raise exception 'yop'; end if;
  if public.t2_hse_naryad_amal_v1(1000, k, gen_random_uuid(), n_id, 'yop') ->> 'code' <> 'HOLAT' then raise exception 'yop twice'; end if;

  -- PPE: next replacement = issue date + wear period (month end clamped): 2026-01-31 + 1 month = 2026-02-28; "until worn" -> no date
  if public.t2_hse_siz_yoz_v1(1000, k, gen_random_uuid(), a, date '2026-01-31', '[{"kod":"yoq_kod","soni":1}]', true) ->> 'code' <> 'SIZ_KOD_NOTOGRI' then raise exception 'siz kod'; end if;
  if public.t2_hse_siz_yoz_v1(1000, k, gen_random_uuid(), a, date '2026-01-31', '[{"kod":"boshqa","soni":1}]', true) ->> 'code' <> 'SIZ_NOM_KERAK' then raise exception 'siz nom'; end if;
  if public.t2_hse_siz_yoz_v1(1000, k, gen_random_uuid(), a, date '2026-01-31', '[{"kod":"kaska","soni":"x"}]', true) ->> 'code' <> 'SONI_NOTOGRI' then raise exception 'siz soni'; end if;
  if public.t2_hse_siz_yoz_v1(1000, k, gen_random_uuid(), a, date '2026-01-31', '[{"kod":"kaska","soni":1,"muddat_oy":0}]', true) ->> 'code' <> 'MUDDAT_NOTOGRI' then raise exception 'siz muddat'; end if;
  if public.t2_hse_siz_yoz_v1(1000, k, gen_random_uuid(), a, b + 1, '[{"kod":"kaska","soni":1}]', true) ->> 'code' <> 'SANA_KELAJAK' then raise exception 'siz future'; end if;
  op := gen_random_uuid();
  r := public.t2_hse_siz_yoz_v1(1000, k, op, a, date '2026-01-31', '[{"kod":"qolqop_kombi","soni":2,"muddat_oy":1},{"kod":"kaska","soni":1,"olcham":"58"}]', true);
  if r ->> 'ok' <> 'true' or (r ->> 'soni')::int <> 2 then raise exception 'siz ok: %', r; end if;
  if (public.t2_hse_siz_yoz_v1(1000, k, op, a, date '2026-01-31', '[{"kod":"kaska","soni":1}]', true) ->> 'takror') <> 'true' then raise exception 'siz retry'; end if;
  if (select keyingi from public.t2_hse_siz where kadr_id = a and kod = 'qolqop_kombi') <> date '2026-02-28' then raise exception 'siz keyingi'; end if;
  if (select keyingi from public.t2_hse_siz where kadr_id = a and kod = 'kaska') is not null then raise exception 'siz kaska no date'; end if;
  select id into siz_id from public.t2_hse_siz where kadr_id = a and kod = 'kaska';
  op := gen_random_uuid();
  if public.t2_hse_bekor_v1(1000, k, op, 'siz', siz_id, 'x') ->> 'code' <> 'SABAB_KERAK' then raise exception 'bekor sabab'; end if;
  if (public.t2_hse_bekor_v1(1000, k, op, 'siz', siz_id, 'Noto''g''ri o''lcham') ->> 'ok') <> 'true' then raise exception 'bekor siz'; end if;
  if (public.t2_hse_bekor_v1(1000, k, op, 'siz', siz_id, 'Noto''g''ri o''lcham') ->> 'takror') <> 'true' then raise exception 'bekor retry'; end if;
  if public.t2_hse_bekor_v1(1000, k, gen_random_uuid(), 'siz', siz_id, 'Yana bir marta') ->> 'code' <> 'YOZUV_YOQ' then raise exception 'bekor twice'; end if;
  select count(*) into n from public.t2_hse_siz where kadr_id = a; if n <> 2 then raise exception 'storno deleted'; end if;

  -- expiry reminders into the existing outbox: C's medical exam ends at b+5 -> 14-day bucket, once
  r := public.t2_hse_eslatma_v1(b);
  if (r ->> 'ok') <> 'true' then raise exception 'eslatma: %', r; end if;
  perform public.t2_hse_eslatma_v1(b);
  select count(*) into n from public.t2_outbox where kompaniya_id = k and mavzu = 'hse.guvohnoma_yaqin' and (payload ->> 'kadr_id')::bigint = c and (payload ->> 'chelak')::int = 14;
  if n <> 1 then raise exception 'eslatma once: %', n; end if;
  select count(*) into n from public.t2_outbox where kompaniya_id = k and (payload ->> 'kadr_id')::bigint = a; if n <> 0 then raise exception 'A no reminder'; end if;
  perform public.t2_hse_eslatma_v1(b + 5);
  select count(*) into n from public.t2_outbox where kompaniya_id = k and mavzu = 'hse.guvohnoma_tugadi' and (payload ->> 'kadr_id')::bigint = c; if n <> 1 then raise exception 'eslatma day 0'; end if;

  -- incident (N-1 structure): create, versioned update, cannot close without measure / commission, measure flow, close
  if public.t2_hse_hodisa_yoz_v1(1000, k, gen_random_uuid(), null, null, jsonb_build_object('obyekt_id', o1, 'turi', 'baxtsiz', 'sana', b, 'joy', '3-qavat', 'hodisa_turi', 'yiqilish_balandlik')) ->> 'code' <> 'JABRLANUVCHI_KERAK' then raise exception 'h jab'; end if;
  if public.t2_hse_hodisa_yoz_v1(1000, k, gen_random_uuid(), null, null, jsonb_build_object('obyekt_id', o1, 'turi', 'baxtsiz', 'sana', b + 1, 'joy', '3-qavat', 'hodisa_turi', 'yiqilish_balandlik')) ->> 'code' <> 'SANA_KELAJAK' then raise exception 'h future'; end if;
  if public.t2_hse_hodisa_yoz_v1(1000, k, gen_random_uuid(), null, null, jsonb_build_object('obyekt_id', o1, 'turi', 'baxtsiz', 'sana', '2026-02-30', 'joy', '3-qavat', 'hodisa_turi', 'yiqilish_balandlik')) ->> 'code' <> 'SANA_KERAK' then raise exception 'h bad date'; end if;
  if public.t2_hse_hodisa_yoz_v1(1000, k, gen_random_uuid(), null, null, jsonb_build_object('obyekt_id', o1, 'turi', 'baxtsiz', 'sana', b, 'joy', '3-qavat', 'hodisa_turi', 'yiqilish_balandlik',
       'jabrlanuvchilar', jsonb_build_array(jsonb_build_object('ism', 'Aliyev A.')), 'sabablar', '["yoq_sabab"]'::jsonb)) ->> 'code' <> 'SABAB_NOTOGRI' then raise exception 'h sabab'; end if;
  r := public.t2_hse_hodisa_yoz_v1(1000, k, gen_random_uuid(), null, null, jsonb_build_object('obyekt_id', o1, 'turi', 'baxtsiz', 'sana', b, 'soat', '10:30', 'joy', '3-qavat', 'hodisa_turi', 'yiqilish_balandlik',
       'jabrlanuvchilar', jsonb_build_array(jsonb_build_object('ism', 'Aliyev A.', 'kadr_id', a, 'tashxis', 'Lat yeyish')), 'sabablar', '["siz_ishlatilmadi","siz_ishlatilmadi"]'::jsonb));
  if r ->> 'ok' <> 'true' or r ->> 'raqam' <> 'Н1-' || to_char(b, 'YYYY') || '-001' then raise exception 'h create: %', r; end if;
  h_id := (r ->> 'id')::bigint;
  if (select jsonb_array_length(sabablar) from public.t2_hse_hodisa where id = h_id) <> 1 then raise exception 'h sabab dedupe'; end if;
  s := jsonb_build_object('obyekt_id', o1, 'turi', 'baxtsiz', 'sana', b, 'joy', '3-qavat', 'hodisa_turi', 'yiqilish_balandlik', 'ogirlik', 'yengil',
       'tavsif', 'Ishchi havozadan tushayotganda muvozanatni yo''qotdi.', 'jabrlanuvchilar', jsonb_build_array(jsonb_build_object('ism', 'Aliyev A.', 'kadr_id', a)),
       'sabablar', '["siz_ishlatilmadi"]'::jsonb, 'komissiya', jsonb_build_array(jsonb_build_object('ism', 'Komissiya 1'), jsonb_build_object('ism', 'Komissiya 2')), 'holat', 'yopildi');
  if public.t2_hse_hodisa_yoz_v1(1000, k, gen_random_uuid(), h_id, 99, s) ->> 'code' <> 'VERSIYA_ESKI' then raise exception 'h versiya'; end if;
  if public.t2_hse_hodisa_yoz_v1(1000, k, gen_random_uuid(), h_id, 1, s) ->> 'code' <> 'YOPISH_CHORA_KERAK' then raise exception 'h chora kerak'; end if;
  if public.t2_hse_chora_yoz_v1(1000, k, gen_random_uuid(), null, jsonb_build_object('manba', 'hodisa', 'hodisa_id', h_id, 'matn', 'Привязь', 'masul', 'Prorab P.')) ->> 'code' <> 'MUDDAT_KERAK' then raise exception 'chora muddat'; end if;
  r := public.t2_hse_chora_yoz_v1(1000, k, gen_random_uuid(), null, jsonb_build_object('manba', 'hodisa', 'hodisa_id', h_id, 'matn', 'Havozada ishlaganda strahovka majburiy', 'masul', 'Prorab P.', 'muddat', b + 7));
  if r ->> 'ok' <> 'true' then raise exception 'chora create: %', r; end if;
  ch_id := (r ->> 'id')::bigint;
  if (select obyekt_id from public.t2_hse_chora where id = ch_id) <> o1 then raise exception 'chora inherits object'; end if;
  if public.t2_hse_hodisa_yoz_v1(1000, k, gen_random_uuid(), h_id, 1, s) ->> 'code' <> 'YOPISH_KOMISSIYA_KERAK' then raise exception 'h komissiya'; end if;
  s := jsonb_set(s, '{komissiya}', jsonb_build_array(jsonb_build_object('ism', 'Komissiya 1'), jsonb_build_object('ism', 'Komissiya 2'), jsonb_build_object('ism', 'Komissiya 3')));
  r := public.t2_hse_hodisa_yoz_v1(1000, k, gen_random_uuid(), h_id, 1, s);
  if r ->> 'holat' <> 'yopildi' then raise exception 'h close: %', r; end if;
  if public.t2_hse_hodisa_yoz_v1(1000, k, gen_random_uuid(), h_id, 2, s) ->> 'code' <> 'HOLAT' then raise exception 'h closed edit'; end if;
  if (public.t2_hse_chora_yoz_v1(1000, k, gen_random_uuid(), ch_id, '{"holat":"bajarildi"}') ->> 'ok') <> 'true' then raise exception 'chora done'; end if;
  if public.t2_hse_chora_yoz_v1(1000, k, gen_random_uuid(), ch_id, '{"holat":"bekor","izoh":"keraksiz"}') ->> 'code' <> 'HOLAT' then raise exception 'chora done twice'; end if;
  r := public.t2_hse_hodisa_yoz_v1(1000, k, gen_random_uuid(), null, null, jsonb_build_object('obyekt_id', o1, 'turi', 'yaqin_xavf', 'sana', b, 'joy', 'Kran zonasi', 'hodisa_turi', 'buyum_tushishi', 'ogirlik', 'ogir'));
  if r ->> 'raqam' <> 'ПР-' || to_char(b, 'YYYY') || '-001' or (select ogirlik from public.t2_hse_hodisa where id = (r ->> 'id')::bigint) is not null then raise exception 'near miss: %', r; end if;
  perform public.t2_hse_chora_yoz_v1(1000, k, gen_random_uuid(), null, jsonb_build_object('manba', 'tekshiruv', 'obyekt_id', o1, 'matn', 'Kran zonasini to''sish', 'masul', 'Usta U.', 'muddat', b - 1));

  -- read model: object people, permits with crew, incidents, open measures; light 'choralar' part; no pay/PII keys
  r := public.t2_hse_kengaytma_v1(k, 2000, o1, 'hammasi');
  if r ->> 'ok' <> 'true' or jsonb_array_length(r -> 'odamlar') <> 4 or jsonb_array_length(r -> 'naryadlar') <> 1 or jsonb_array_length(r -> 'hodisalar') <> 2
     or jsonb_array_length(r -> 'choralar') <> 2 or jsonb_array_length(r -> 'naryadlar' -> 0 -> 'azolar') <> 1 then raise exception 'read: %', r; end if;
  if r::text ~ 'pinfl|pasport|maosh|summa' then raise exception 'read leaks'; end if;
  r := public.t2_hse_kengaytma_v1(k, 2000, null, 'choralar');
  if r ? 'odamlar' or jsonb_array_length(r -> 'choralar') <> 2 then raise exception 'read choralar: %', r; end if;
  if public.t2_hse_kengaytma_v1(k, 2000, null, 'xxx') ->> 'code' <> 'QISM_NOTOGRI' then raise exception 'qism'; end if;
  if public.t2_hse_kengaytma_v1(k, 2000, -1, 'hammasi') ->> 'code' <> 'OBYEKT_YOQ' then raise exception 'obyekt yoq'; end if;
end $$;
