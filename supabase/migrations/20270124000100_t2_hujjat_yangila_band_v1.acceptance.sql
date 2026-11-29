begin;
do $test$
declare
  v_komp bigint := -701240001;
  v_id bigint;
  v_q jsonb;
  v_boshlandi timestamptz;
begin
  insert into public.t2_hujjat_yangila_navbat
    (kompaniya_id, tur, manba_id, holat, keyingi_vaqt, urinish, oxirgi_xato)
  values
    (v_komp, 'f2', -701240011, 'kutmoqda', now() - interval '4 minutes', 0, null),
    (v_komp, 'forma3', -701240012, 'kutmoqda', now() - interval '3 minutes', 0, null),
    (v_komp - 1, 'forma3', -701240013, 'kutmoqda', now() - interval '5 minutes', 0, null),
    (v_komp, 'f2', -701240014, 'xato', now() - interval '2 minutes', 6, 'VAQT_BUDJETI'),
    (v_komp, 'f2', -701240015, 'xato', now() - interval '1 minute', 6, 'BOSHQA_XATO');

  v_q := public.t2_hujjat_yangila_ol_v3(v_komp, null, '[{"tur":"forma3","manba_id":-701240012}]')->'qator';
  if (v_q->>'manba_id')::bigint is distinct from -701240012::bigint then raise exception 'FAIL: tanlangan F3 olinmadi'; end if;
  if (select count(*) from public.t2_hujjat_yangila_navbat where kompaniya_id in (v_komp, v_komp - 1) and holat = 'ishlanmoqda') <> 1 then
    raise exception 'FAIL: bir nechta hujjat band qilindi';
  end if;
  if public.t2_hujjat_yangila_ol_v3(v_komp, null, '[{"tur":"forma3","manba_id":-701240013}]')->'qator' <> 'null'::jsonb then
    raise exception 'FAIL: boshqa kompaniya hujjati olindi';
  end if;
  if public.t2_hujjat_yangila_ol_v3(v_komp, null, '[]')->'qator' <> 'null'::jsonb then
    raise exception 'FAIL: bo''sh tanlov boshqa hujjatni oldi';
  end if;

  v_id := (v_q->>'id')::bigint;
  v_boshlandi := (v_q->>'boshlandi')::timestamptz;
  if public.t2_hujjat_yangila_tugat_v2(v_id, v_boshlandi - interval '1 second', 'ok', null, 10)->>'code' is distinct from 'BAND_ESKIRGAN' then
    raise exception 'FAIL: eski ishlovchi navbatni yopdi';
  end if;
  if public.t2_hujjat_yangila_tugat_v2(v_id, v_boshlandi, 'ok', null, null)->>'code' is distinct from 'FAYL_VERSIYASI_YOQ' then
    raise exception 'FAIL: faylsiz hujjat tayyorlandi';
  end if;
  perform public.t2_hujjat_yangila_tugat_v2(v_id, v_boshlandi, 'ok', null, 10);
  if not exists (select 1 from public.t2_hujjat_yangila_navbat where id = v_id and holat = 'tayyor' and fayl_versiya = 10) then
    raise exception 'FAIL: joriy ishlovchi natijasi yozilmadi';
  end if;

  v_q := public.t2_hujjat_yangila_ol_v3(v_komp, array['f2'])->'qator';
  if (v_q->>'manba_id')::bigint is distinct from -701240011::bigint then raise exception 'FAIL: eng eski F2 olinmadi'; end if;
  v_id := (v_q->>'id')::bigint;
  update public.t2_hujjat_yangila_navbat set qayta = true, urinish = 6 where id = v_id;
  perform public.t2_hujjat_yangila_tugat_v2(v_id, (v_q->>'boshlandi')::timestamptz, 'xato', 'TEST_XATO', null);
  if not exists (select 1 from public.t2_hujjat_yangila_navbat where id = v_id and holat = 'kutmoqda' and urinish = 0 and keyingi_vaqt > now()) then
    raise exception 'FAIL: yangi tahrir eski xato sabab terminal qoldi';
  end if;

  v_q := public.t2_hujjat_yangila_ol_v3(v_komp)->'qator';
  if (v_q->>'manba_id')::bigint is distinct from -701240014::bigint or (v_q->>'urinish')::int is distinct from 1 then
    raise exception 'FAIL: eski vaqt budjeti xatosi tiklanmadi';
  end if;
  v_id := (v_q->>'id')::bigint;
  update public.t2_hujjat_yangila_navbat set boshlandi = now() - interval '16 minutes', urinish = 6 where id = v_id;
  if public.t2_hujjat_yangila_ol_v3(v_komp)->'qator' <> 'null'::jsonb then raise exception 'FAIL: doimiy xato qayta olindi'; end if;
  if not exists (select 1 from public.t2_hujjat_yangila_navbat where id = v_id and holat = 'xato' and oxirgi_xato = 'FON_UZILDI') then
    raise exception 'FAIL: uzilgan ish xatosi saqlanmadi';
  end if;

  insert into public.t2_hujjat_yangila_navbat(kompaniya_id, tur, manba_id, holat, boshlandi, keyingi_vaqt)
  values (v_komp, 'f2', -701240016, 'ishlanmoqda', clock_timestamp(), now()),
         (v_komp, 'f2', -701240017, 'ishlanmoqda', clock_timestamp(), now()),
         (v_komp, 'f2', -701240018, 'kutmoqda', null, now());
  v_q := public.t2_hujjat_yangila_ol_v3(v_komp);
  if v_q->>'band' is distinct from 'true' or v_q->'qator' <> 'null'::jsonb then
    raise exception 'FAIL: kompaniya quvvati to''lganida ish band qilindi';
  end if;
  raise notice 'OK: navbat tanlovi, kompaniya quvvati, eskirgan band, versiya, yangi tahrir va retry';
end $test$;
rollback;
