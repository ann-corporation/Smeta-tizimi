-- Qabul (BEGIN..ROLLBACK, o'zi sintetik ma'lumot yaratadi; prodda iz qolmaydi). Faqat migratsiya qo'llangandan keyin.
-- Tekshiradi: grantlar; ochiq sahifa sozlamasi (reyestrsiz yoqib bo'lmaydi); snapshot (faqat bo'sh/bron/sotilgan, sotilganda narx YO'Q,
-- mijoz/telefon YO'Q); muhr birlik o'zgarganda o'sadi; so'rov (lid): bitim bosqich 'lid', takror yangi bitim ochmaydi, rozilik/telefon tekshiruvi.
begin;
do $t$
declare v_komp bigint; v_actor bigint; v_loy bigint; v_ob bigint; r jsonb; s jsonb; m0 bigint; m1 bigint; u1 bigint; u2 bigint; u3 bigint; n int;
  t text := 'acc-' || to_char(clock_timestamp(), 'HH24MISSUS'); b1 bigint;
begin
  if has_function_privilege('anon', 'public.t2_sotuv_ochiq_snapshot_v1(text)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_sotuv_ochiq_lid_v1(text,jsonb,uuid)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_sotuv_ochiq_lid_v1(text,jsonb,uuid)', 'execute') then raise exception 'ACCEPT_FAIL: grant'; end if;

  select a.kompaniya_id, a.foydalanuvchi_id into v_komp, v_actor from public.t2_azolik a where a.rol = 'boss' and a.holat = 'faol' order by a.id limit 1;
  if v_komp is null then raise notice 'boss topilmadi -- funksional qism o''tkazib yuborildi'; return; end if;
  insert into public.t2_loyiha (kompaniya_id, nom) values (v_komp, t) returning id into v_loy;
  insert into public.t2_obyekt (nom, kompaniya_id, loyiha_id) values (t || ' blok', v_komp, v_loy) returning id into v_ob;

  -- sotuvga chiqarilmagan loyiha ochiq bo'lolmaydi
  r := public.t2_sotuv_ochiq_sozla_v1(v_komp, v_actor, v_loy, jsonb_build_object('ochiq_slug', t, 'ochiq_yoqilgan', true, 'ochiq_tel', '+998000000000'), gen_random_uuid());
  if r->>'code' <> 'SOTUVGA_CHIQARILMAGAN' then raise exception 'ACCEPT_FAIL: sotuvga chiqarilmagan %', r; end if;
  r := public.t2_sotuv_loyiha_saqla_v1(v_komp, v_actor, v_loy, '{"reyestr_raqam":"R-1","sotuvda":true}', gen_random_uuid());
  r := public.t2_sotuv_ochiq_sozla_v1(v_komp, v_actor, v_loy, jsonb_build_object('ochiq_slug', t, 'ochiq_yoqilgan', true, 'ochiq_tel', '+998000000000', 'ochiq_nom', 'Sintetik quruvchi'), gen_random_uuid());
  if r->>'ok' <> 'true' then raise exception 'ACCEPT_FAIL: sozla %', r; end if;

  r := public.t2_sotuv_birlik_saqla_v1(v_komp, v_actor, v_ob, '[{"raqam":"1","qavat":1,"xona_soni":2,"maydon":60,"narx_m2":10000000},
     {"raqam":"2","qavat":2,"xona_soni":3,"maydon":80,"narx_m2":11000000},{"raqam":"3","qavat":2,"xona_soni":1,"maydon":40}]', gen_random_uuid());
  select id into u1 from public.t2_sotuv_birlik where obyekt_id = v_ob and raqam = '1';
  select id into u2 from public.t2_sotuv_birlik where obyekt_id = v_ob and raqam = '2';
  select id into u3 from public.t2_sotuv_birlik where obyekt_id = v_ob and raqam = '3';
  update public.t2_sotuv_birlik set holat = 'sotilgan' where id = u2;

  s := public.t2_sotuv_ochiq_snapshot_v1(t);
  if s->>'ok' <> 'true' or jsonb_array_length(s->'birliklar') <> 3 or (s->'hisob'->>'bosh')::int <> 2 or (s->'hisob'->>'sotilgan')::int <> 1 then
    raise exception 'ACCEPT_FAIL: snapshot hisob %', s->'hisob'; end if;
  if exists (select 1 from jsonb_array_elements(s->'birliklar') e where e->>'h' = 's' and (e ? 'n' or e ? 'j')) then raise exception 'ACCEPT_FAIL: sotilganda narx chiqdi'; end if;
  if s::text ~* '(telefon|mijoz|fio|pinfl|pasport)' then raise exception 'ACCEPT_FAIL: snapshotda shaxsiy maydon'; end if;
  m0 := (public.t2_sotuv_ochiq_muhr_v1(t)->>'muhr')::bigint;
  if m0 is distinct from (s->>'muhr')::bigint then raise exception 'ACCEPT_FAIL: muhr snapshot bilan mos emas'; end if;

  -- muhr: birlik o'zgarsa o'sadi; o'zgarmagan UPDATE o'stirmaydi
  update public.t2_sotuv_birlik set narx_m2 = 12000000 where id = u1;
  m1 := (public.t2_sotuv_ochiq_muhr_v1(t)->>'muhr')::bigint;
  if m1 <= m0 then raise exception 'ACCEPT_FAIL: muhr o''smadi % -> %', m0, m1; end if;
  update public.t2_sotuv_birlik set narx_m2 = 12000000 where id = u1;
  if (public.t2_sotuv_ochiq_muhr_v1(t)->>'muhr')::bigint <> m1 then raise exception 'ACCEPT_FAIL: o''zgarmagan yozuv muhrni o''stirdi'; end if;

  -- so'rov (lid)
  r := public.t2_sotuv_ochiq_lid_v1(t, jsonb_build_object('ism', 'Sintetik Xaridor', 'telefon', '+998 00 000-11-22', 'usul', 'qongiroq', 'birlik_id', u1, 'rozilik', true), gen_random_uuid());
  if r->>'ok' <> 'true' or (r->>'takror')::boolean then raise exception 'ACCEPT_FAIL: lid %', r; end if;
  select b.id into b1 from public.t2_sotuv_bitim b join public.t2_sotuv_mijoz m on m.id = b.mijoz_id
   where b.kompaniya_id = v_komp and b.loyiha_id = v_loy and m.telefon_norm = '998000001122' and b.bosqich = 'lid' and b.manba = 'sayt' and b.birlik_id = u1;
  if b1 is null then raise exception 'ACCEPT_FAIL: lid bitimi topilmadi'; end if;
  r := public.t2_sotuv_ochiq_lid_v1(t, jsonb_build_object('ism', 'Sintetik Xaridor', 'telefon', '000001122', 'usul', 'telegram', 'telegram', '@sintetik_x', 'rozilik', true), gen_random_uuid());
  select count(*) into n from public.t2_sotuv_bitim where kompaniya_id = v_komp and loyiha_id = v_loy and bosqich = 'lid';
  if n <> 1 or not (r->>'takror')::boolean then raise exception 'ACCEPT_FAIL: takror so''rov yangi bitim ochdi (n=%)', n; end if;
  if (select count(*) from public.t2_sotuv_mijoz where kompaniya_id = v_komp and telefon_norm = '998000001122') <> 1 then raise exception 'ACCEPT_FAIL: dublikat mijoz'; end if;
  if public.t2_sotuv_ochiq_lid_v1(t, jsonb_build_object('ism', 'X Y', 'telefon', '+998000002233', 'rozilik', false), gen_random_uuid())->>'code' <> 'ROZILIK_KERAK' then raise exception 'ACCEPT_FAIL: rozilik'; end if;
  if public.t2_sotuv_ochiq_lid_v1(t, jsonb_build_object('ism', 'X Y', 'telefon', '12', 'rozilik', true), gen_random_uuid())->>'code' <> 'TELEFON_NOTOGRI' then raise exception 'ACCEPT_FAIL: telefon'; end if;
  if public.t2_sotuv_ochiq_lid_v1('yoq-slug-xyz', jsonb_build_object('ism', 'X Y', 'telefon', '+998000002233', 'rozilik', true), gen_random_uuid())->>'code' <> 'TOPILMADI' then raise exception 'ACCEPT_FAIL: slug'; end if;
  -- band (sotilgan) birlik: so'rov qabul, lekin birlik_band
  r := public.t2_sotuv_ochiq_lid_v1(t, jsonb_build_object('ism', 'Band Xaridor', 'telefon', '+998000003344', 'birlik_id', u2, 'rozilik', true), gen_random_uuid());
  if r->>'ok' <> 'true' or not (r->>'birlik_band')::boolean then raise exception 'ACCEPT_FAIL: band birlik %', r; end if;
  -- o'chirilgan sahifa
  r := public.t2_sotuv_ochiq_sozla_v1(v_komp, v_actor, v_loy, '{"ochiq_yoqilgan":false}', gen_random_uuid());
  if public.t2_sotuv_ochiq_snapshot_v1(t)->>'code' <> 'TOPILMADI' then raise exception 'ACCEPT_FAIL: o''chirilgan sahifa ochiq'; end if;
  raise notice 'sotuv_ochiq acceptance -- OK';
end $t$;
rollback;
