-- ACCEPTANCE: 20270203000500 (outbox yetkazish v1) — BEGIN..ROLLBACK, faqat sintetik fixture.
-- Tekshiradi: mavzular ro'yxati; Telegram backoff + dead-letter; push faqat qurilmali foydalanuvchiga; claim bir marta; yuborildi qayta ochilmaydi;
-- yaroqsiz token o'chadi; qurilma ro'yxati/limiti; grantlar yopiq.
begin;
do $acc$
declare
  u1 bigint; u2 bigint; ob bigint; b1 bigint; b2 bigint; b3 bigint; res jsonb; n integer; h text; kk timestamptz;
begin
  insert into public.t2_foydalanuvchi (login, holat) values ('_ACC_OUTBOX_'||gen_random_uuid(), 'faol') returning id into u1;
  insert into public.t2_foydalanuvchi (login, holat) values ('_ACC_OUTBOX_'||gen_random_uuid(), 'faol') returning id into u2;
  insert into public.t2_outbox (kompaniya_id, mavzu, entity_jadval, entity_id) values ((select min(id) from public.t2_kompaniya), 'acc.outbox', 't2_akt', 0) returning id into ob;
  insert into public.t2_bildirishnoma (foydalanuvchi_id, outbox_id, mavzu, sarlavha_kalit) values (u1, ob, 'tomon.taqdim', 'x') returning id into b1;
  insert into public.t2_outbox (kompaniya_id, mavzu, entity_jadval, entity_id) values ((select min(id) from public.t2_kompaniya), 'acc.outbox', 't2_akt', 0) returning id into ob;
  insert into public.t2_bildirishnoma (foydalanuvchi_id, outbox_id, mavzu, sarlavha_kalit) values (u2, ob, 'chizma.qaror', 'x') returning id into b2;
  insert into public.t2_outbox (kompaniya_id, mavzu, entity_jadval, entity_id) values ((select min(id) from public.t2_kompaniya), 'acc.outbox', 't2_akt', 0) returning id into ob;
  insert into public.t2_bildirishnoma (foydalanuvchi_id, outbox_id, mavzu, sarlavha_kalit) values (u1, ob, 'izoh.yozildi', 'x') returning id into b3;

  -- 1. Mavzular
  if not (public.t2_bildirishnoma_yetkaz_mavzu_v1('hujjat.xat_keldi') and public.t2_bildirishnoma_yetkaz_mavzu_v1('tomon.taqdim')
          and public.t2_bildirishnoma_yetkaz_mavzu_v1('tomon.qaror') and public.t2_bildirishnoma_yetkaz_mavzu_v1('tekshiruv.qaror')
          and public.t2_bildirishnoma_yetkaz_mavzu_v1('chizma.qaror') and public.t2_bildirishnoma_yetkaz_mavzu_v1('tekshiruv.yuborildi')) then raise exception 'FAIL mavzu ok'; end if;
  if public.t2_bildirishnoma_yetkaz_mavzu_v1('izoh.yozildi') or public.t2_bildirishnoma_yetkaz_mavzu_v1(null) or public.t2_bildirishnoma_yetkaz_mavzu_v1('nazorat.vakolat') then raise exception 'FAIL mavzu rad'; end if;

  -- 2. Telegram: faqat ro'yxatdagi mavzular; claim bir marta
  res := public.t2_bildirishnoma_tg_navbat_v1(50, 3);
  if jsonb_array_length(res -> 'qatorlar') <> 2 then raise exception 'FAIL tg claim soni %', res; end if;
  if jsonb_array_length(public.t2_bildirishnoma_tg_navbat_v1(50, 3) -> 'qatorlar') <> 0 then raise exception 'FAIL tg qayta olindi'; end if;

  -- 3. Backoff: xato -> keyingi_urinish kelajakda -> hozir olinmaydi; vaqti kelsa olinadi
  perform public.t2_bildirishnoma_tg_natija_v1(jsonb_build_array(jsonb_build_object('id', b1, 'holat', 'xato', 'xato', 'x')), 3);
  select holat, keyingi_urinish into h, kk from public.t2_bildirishnoma_tg where bildirishnoma_id = b1;
  if h <> 'xato' or kk is null or kk <= now() + interval '14 minutes' or kk > now() + interval '16 minutes' then raise exception 'FAIL backoff 1 % %', h, kk; end if;
  if jsonb_array_length(public.t2_bildirishnoma_tg_navbat_v1(50, 3) -> 'qatorlar') <> 0 then raise exception 'FAIL backoff vaqtidan oldin olindi'; end if;
  update public.t2_bildirishnoma_tg set keyingi_urinish = now() - interval '1 second' where bildirishnoma_id = b1;
  res := public.t2_bildirishnoma_tg_navbat_v1(50, 3);
  if jsonb_array_length(res -> 'qatorlar') <> 1 or (res -> 'qatorlar' -> 0 ->> 'urinish')::int <> 2 then raise exception 'FAIL backoff keyin %', res; end if;
  perform public.t2_bildirishnoma_tg_natija_v1(jsonb_build_array(jsonb_build_object('id', b1, 'holat', 'xato')), 3);
  select keyingi_urinish into kk from public.t2_bildirishnoma_tg where bildirishnoma_id = b1;
  if kk <= now() + interval '29 minutes' or kk > now() + interval '31 minutes' then raise exception 'FAIL backoff 2 %', kk; end if;
  -- dead-letter: 3-urinishdan keyin xato_yakuniy
  update public.t2_bildirishnoma_tg set keyingi_urinish = null where bildirishnoma_id = b1;
  perform public.t2_bildirishnoma_tg_navbat_v1(50, 3);
  perform public.t2_bildirishnoma_tg_natija_v1(jsonb_build_array(jsonb_build_object('id', b1, 'holat', 'xato')), 3);
  select holat, keyingi_urinish into h, kk from public.t2_bildirishnoma_tg where bildirishnoma_id = b1;
  if h <> 'xato_yakuniy' or kk is not null then raise exception 'FAIL dead-letter % %', h, kk; end if;
  if jsonb_array_length(public.t2_bildirishnoma_tg_navbat_v1(50, 3) -> 'qatorlar') <> 0 then raise exception 'FAIL dead-letter qayta olindi'; end if;
  -- yuborildi qayta ochilmaydi
  perform public.t2_bildirishnoma_tg_natija_v1(jsonb_build_array(jsonb_build_object('id', b2, 'holat', 'yuborildi')), 3);
  perform public.t2_bildirishnoma_tg_natija_v1(jsonb_build_array(jsonb_build_object('id', b2, 'holat', 'xato')), 3);
  select holat into h from public.t2_bildirishnoma_tg where bildirishnoma_id = b2;
  if h <> 'yuborildi' then raise exception 'FAIL yuborildi qayta ochildi %', h; end if;

  -- 4. Push: qurilmasiz foydalanuvchiga qator ochilmaydi
  if jsonb_array_length(public.t2_bildirishnoma_push_navbat_v1(25, 3) -> 'qatorlar') <> 0 then raise exception 'FAIL push qurilmasiz'; end if;
  if exists (select 1 from public.t2_bildirishnoma_push) then raise exception 'FAIL push qator ochildi'; end if;
  -- qurilma ro'yxati: validatsiya, idempotent, ko'chish
  if public.t2_bildirishnoma_qurilma_yoz_v1(u1, 'ios', repeat('a', 30)) ->> 'code' <> 'QURILMA_NOTOGRI' then raise exception 'FAIL platforma'; end if;
  if public.t2_bildirishnoma_qurilma_yoz_v1(u1, 'android', 'qisqa') ->> 'code' <> 'QURILMA_NOTOGRI' then raise exception 'FAIL token'; end if;
  if public.t2_bildirishnoma_qurilma_yoz_v1(null, 'android', repeat('a', 30)) ->> 'code' <> 'AUTH_REQUIRED' then raise exception 'FAIL auth'; end if;
  perform public.t2_bildirishnoma_qurilma_yoz_v1(u1, 'android', repeat('a', 30), 'ru');
  perform public.t2_bildirishnoma_qurilma_yoz_v1(u1, 'android', repeat('a', 30), 'ru');
  if (select count(*) from public.t2_bildirishnoma_qurilma) <> 1 then raise exception 'FAIL qurilma idempotent'; end if;
  perform public.t2_bildirishnoma_qurilma_yoz_v1(u1, 'android', repeat('b', 30));
  res := public.t2_bildirishnoma_push_navbat_v1(25, 3);
  -- u1 ning b1 (tomon.taqdim) va b3 (izoh — mavzu emas): faqat b1
  if jsonb_array_length(res -> 'qatorlar') <> 1 or (res -> 'qatorlar' -> 0 ->> 'id')::bigint <> b1
     or jsonb_array_length(res -> 'qatorlar' -> 0 -> 'qurilmalar') <> 2 then raise exception 'FAIL push claim %', res; end if;
  if jsonb_array_length(public.t2_bildirishnoma_push_navbat_v1(25, 3) -> 'qatorlar') <> 0 then raise exception 'FAIL push qayta olindi'; end if;
  -- yaroqsiz token o'chadi, natija yozilgach qayta ochilmaydi
  perform public.t2_bildirishnoma_push_natija_v1(jsonb_build_array(jsonb_build_object('id', b1, 'holat', 'yuborildi', 'yaroqsiz', jsonb_build_array(repeat('b', 30)))), 3);
  select holat into h from public.t2_bildirishnoma_push where bildirishnoma_id = b1;
  if h <> 'yuborildi' then raise exception 'FAIL push yuborildi %', h; end if;
  if (select count(*) from public.t2_bildirishnoma_qurilma where faol) <> 1 then raise exception 'FAIL yaroqsiz token'; end if;
  perform public.t2_bildirishnoma_push_natija_v1(jsonb_build_array(jsonb_build_object('id', b1, 'holat', 'xato')), 3);
  select holat into h from public.t2_bildirishnoma_push where bildirishnoma_id = b1;
  if h <> 'yuborildi' then raise exception 'FAIL push qayta ochildi'; end if;
  -- foydalanuvchi sozlamasi: push o'chirildi -> yangi qator ochilmaydi
  if (public.t2_bildirishnoma_qurilma_ochir_v1(u1) ->> 'ochirildi')::int <> 1 then raise exception 'FAIL ochir'; end if;
  insert into public.t2_outbox (kompaniya_id, mavzu, entity_jadval, entity_id) values ((select min(id) from public.t2_kompaniya), 'acc.outbox', 't2_akt', 0) returning id into ob;
  insert into public.t2_bildirishnoma (foydalanuvchi_id, outbox_id, mavzu, sarlavha_kalit) values (u1, ob, 'tomon.qaror', 'x');
  perform public.t2_bildirishnoma_push_navbat_v1(25, 3);
  select count(*) into n from public.t2_bildirishnoma_push; if n <> 1 then raise exception 'FAIL push o''chirilgan qurilma %', n; end if;
  -- 10 faol qurilma limiti
  for n in 1..12 loop perform public.t2_bildirishnoma_qurilma_yoz_v1(u2, 'web', 'tok' || lpad(n::text, 30, '0')); end loop;
  if (select count(*) from public.t2_bildirishnoma_qurilma where foydalanuvchi_id = u2 and faol) <> 10 then raise exception 'FAIL qurilma limiti'; end if;
  -- dead-letter (push)
  update public.t2_bildirishnoma_push set holat = 'xato', urinish = 0 where bildirishnoma_id = b1; -- sintetik: qayta ochish (faqat test)
  perform public.t2_bildirishnoma_push_navbat_v1(25, 1);

  -- 5. Tozalash
  update public.t2_bildirishnoma_push set holat = 'yuborildi', yangilandi = now() - interval '100 days';
  if (public.t2_bildirishnoma_yetkaz_tozala_v1(90) ->> 'push')::int < 1 then raise exception 'FAIL tozala'; end if;

  -- 6. Grantlar
  if has_function_privilege('anon', 'public.t2_bildirishnoma_push_navbat_v1(integer,integer)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_bildirishnoma_qurilma_yoz_v1(bigint,text,text,text)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_bildirishnoma_tg_navbat_v1(integer,integer)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_bildirishnoma_push_natija_v1(jsonb,integer)', 'execute') then raise exception 'FAIL grant'; end if;
  if has_table_privilege('authenticated', 'public.t2_bildirishnoma_qurilma', 'select') or has_table_privilege('anon', 'public.t2_bildirishnoma_push', 'select') then raise exception 'FAIL jadval grant'; end if;
  raise notice 'ACCEPTANCE OK: 20270203000500';
end $acc$;
rollback;
