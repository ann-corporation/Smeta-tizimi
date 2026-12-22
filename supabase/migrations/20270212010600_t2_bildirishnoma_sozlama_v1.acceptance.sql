-- ACCEPTANCE: 20270212010600 (bildirishnoma sozlama v1) — BEGIN..ROLLBACK, faqat sintetik fixture.
-- Tekshiradi: qator yo'q = bugungidek; yozish/o'qish; yaroqsiz kirish rad; boshqa foydalanuvchi qatori rad; partiya o'qish; ushlash (navbat/natija); grantlar yopiq.
begin;
do $acc$
declare
  u1 bigint; u2 bigint; ob bigint; b1 bigint; res jsonb; g record; kelajak text := to_char(now() + interval '3 hours', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
begin
  insert into public.t2_foydalanuvchi (login, holat) values ('_ACC_SOZLAMA_'||gen_random_uuid(), 'faol') returning id into u1;
  insert into public.t2_foydalanuvchi (login, holat) values ('_ACC_SOZLAMA_'||gen_random_uuid(), 'faol') returning id into u2;

  res := public.t2_bildirishnoma_sozlama_ol_v1(u1);
  if not (res ->> 'ok')::boolean or (res ->> 'mavjud')::boolean then raise exception 'FAIL qator yoq: %', res; end if;

  res := public.t2_bildirishnoma_sozlama_yoz_v1(u1, '{"hujjat":{"push":false}}'::jsonb, '{"yoqilgan":true,"boshi":"22:00","oxiri":"07:00"}'::jsonb, gen_random_uuid());
  if not (res ->> 'ok')::boolean or res -> 'guruhlar' <> '{"hujjat":{"push":false}}'::jsonb then raise exception 'FAIL yozish: %', res; end if;

  if public.t2_bildirishnoma_sozlama_yoz_v1(u1, '{"yoq":{}}'::jsonb, null) ->> 'code' <> 'GURUH_NOTOGRI' then raise exception 'FAIL guruh'; end if;
  if public.t2_bildirishnoma_sozlama_yoz_v1(u1, null, '{"yoqilgan":true,"boshi":"22:00","oxiri":"22:00"}'::jsonb) ->> 'code' <> 'TINCH_NOTOGRI' then raise exception 'FAIL tinch'; end if;
  if public.t2_bildirishnoma_sozlama_ol_v1(u1, u2) ->> 'code' <> 'BEGONA_QATOR' then raise exception 'FAIL begona ol'; end if;
  if public.t2_bildirishnoma_sozlama_yoz_v1(u1, '{}'::jsonb, null, null, u2) ->> 'code' <> 'BEGONA_QATOR' then raise exception 'FAIL begona yoz'; end if;
  if exists (select 1 from public.t2_bildirishnoma_sozlama where foydalanuvchi_id = u2) then raise exception 'FAIL begona qator yaratildi'; end if;

  res := public.t2_bildirishnoma_sozlama_toplam_v1(array[u1, u2]);
  if jsonb_array_length(res -> 'qatorlar') <> 1 then raise exception 'FAIL toplam: %', res; end if;

  -- ushlash: navbat -> ushlandi -> hozir olinmaydi, urinish sarflanmaydi
  insert into public.t2_outbox (kompaniya_id, mavzu, entity_jadval, entity_id) values ((select min(id) from public.t2_kompaniya), 'acc.sozlama', 't2_akt', 0) returning id into ob;
  insert into public.t2_bildirishnoma (foydalanuvchi_id, outbox_id, mavzu, sarlavha_kalit) values (u1, ob, 'hujjat.xat_keldi', 'x') returning id into b1;
  res := public.t2_bildirishnoma_tg_navbat_v1(200, 3);
  if not exists (select 1 from jsonb_array_elements(res -> 'qatorlar') e where (e ->> 'id')::bigint = b1 and (e ->> 'ushlangan')::boolean = false) then raise exception 'FAIL navbat ushlangan=false'; end if;
  perform public.t2_bildirishnoma_tg_natija_v1(jsonb_build_array(jsonb_build_object('id', b1, 'holat', 'ushlandi', 'qadar', kelajak)), 3);
  select * into g from public.t2_bildirishnoma_tg where bildirishnoma_id = b1;
  if g.holat <> 'navbat' or g.urinish <> 0 or g.oxirgi_xato <> 'USHLANDI' or g.keyingi_urinish <= now() then raise exception 'FAIL ushlandi holati'; end if;
  if exists (select 1 from jsonb_array_elements(public.t2_bildirishnoma_tg_navbat_v1(200, 3) -> 'qatorlar') e where (e ->> 'id')::bigint = b1) then raise exception 'FAIL ushlangan olindi'; end if;

  if has_function_privilege('anon', 'public.t2_bildirishnoma_sozlama_yoz_v1(bigint,jsonb,jsonb,uuid,bigint)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_bildirishnoma_sozlama_ol_v1(bigint,bigint)', 'execute')
     or has_table_privilege('authenticated', 'public.t2_bildirishnoma_sozlama', 'select') then raise exception 'FAIL grant'; end if;
end $acc$;
rollback;
