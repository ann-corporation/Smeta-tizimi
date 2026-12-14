-- Qabul sinovi: FAQAT ROLLBACK ichida (begin; \i 004200; \i 004300; \i shu fayl; rollback;). Xato: raise exception 'ACC: ...'. 1-2 haqiqiy foydalanuvchi.
-- Prod yukini ko'paytirmaslik uchun hisob BITTA foydalanuvchi + bitta kompaniya kesh bilan (kompaniya kesh jadvaliga yozuv rollback bilan qaytadi).
do $$
declare a bigint; x jsonb; v_n jsonb; v_it jsonb; v_kid bigint; v_start timestamptz := clock_timestamp();
begin
  select u.id into a from public.t2_foydalanuvchi u join public.t2_azolik z on z.foydalanuvchi_id = u.id and z.holat = 'faol' and z.rol = 'boss' where u.holat = 'faol' order by u.id limit 1;
  if a is null then raise exception 'ACC: sinov uchun faol boss topilmadi'; end if;
  -- 0. toza boshlash: 004200 acceptance bir tranzaksiyada shu foydalanuvchiga bugungi sinov kartasini ('sinov') qoldiradi; unique (foydalanuvchi, bot, sana)
  --    tufayli bugungi haqiqiy karta o'rniga o'sha qator qaytardi. Bu faqat ROLLBACK ichidagi fixture; mahsulot xatosi emas (kuniga bitta karta qoidasi).
  delete from public.t2_bot_xabar where foydalanuvchi_id = a;
  delete from public.t2_bot_sozlama where foydalanuvchi_id = a;
  -- 1. yoqilgan bo'lmasa — hech narsa yaratilmaydi
  x := public.t2_bot_ish_v1(a, 'kutilmoqda');
  if x ->> 'sabab' <> 'OCHIQ' then raise exception 'ACC1 %', x; end if;
  -- 2. yoqamiz (soat 0: hozir ham vaqti kelgan); navbatda ko'rinadi
  perform public.t2_bot_sozlama_v1(a, 'kutilmoqda', true, 0, false, gen_random_uuid());
  v_n := public.t2_bot_navbat_v1(20, 0);
  if not exists (select 1 from jsonb_array_elements(v_n -> 'royxat') e where (e ->> 'foydalanuvchi_id')::bigint = a and e ->> 'bot_kod' = 'kutilmoqda') then raise exception 'ACC2 navbat %', v_n; end if;
  -- 3. hisob: karta bor yoki bo'sh (kutilmoqda 0); xabar bo'lsa matn/sarlavha to'la va bir kunda ikkinchi marta yaratilmaydi
  x := public.t2_bot_ish_v1(a, 'kutilmoqda');
  if x ->> 'ok' <> 'true' then raise exception 'ACC3 %', x; end if;
  if x -> 'xabar' is not null and x -> 'xabar' <> 'null'::jsonb then
    if length(x #>> '{xabar,matn}') < 10 or (x #>> '{xabar,bot_id}')::bigint <> 9000000001 then raise exception 'ACC3 karta %', x; end if;
    perform public.t2_bot_yuborildi_v1((x #>> '{xabar,id}')::bigint, true, false);
    if public.t2_bot_ish_v1(a, 'kutilmoqda') ->> 'sabab' <> 'YANGI_YOQ' then raise exception 'ACC3 takror yetkazish'; end if;
  end if;
  if (select oxirgi_hisob from public.t2_bot_sozlama where foydalanuvchi_id = a and bot_kod = 'kutilmoqda') is distinct from (now() at time zone 'utc')::date then raise exception 'ACC3 oxirgi_hisob'; end if;
  -- 4. F-2 tayyorlik: bitta kompaniya kesh orqali (ikkinchi chaqiruv keshdan, hisoblamaydi)
  select z.kompaniya_id into v_kid from public.t2_azolik z where z.foydalanuvchi_id = a and z.holat = 'faol' and z.rol = 'boss' order by z.kompaniya_id limit 1;
  x := public._t2_bot_f2_kesh_v1(v_kid);
  if x -> 'obyektlar' is null then raise exception 'ACC4 kesh %', x; end if;
  if public._t2_bot_f2_kesh_v1(v_kid) <> x then raise exception 'ACC4 kesh o''zgardi'; end if;
  if (select count(*) from public.t2_bot_kesh where kompaniya_id = v_kid and bot_kod = 'f2_tayyor') <> 1 then raise exception 'ACC4 kesh qatori'; end if;
  -- 5. ombor kesh
  x := public._t2_bot_ombor_kesh_v1(v_kid);
  if x ->> 'soni' is null then raise exception 'ACC5 %', x; end if;
  -- 6. yashash qoidasi: 5 karta, 0 qabul -> bot o'zi o'chadi
  insert into public.t2_bot_xabar (foydalanuvchi_id, bot_kod, sana, sarlavha, matn, soni, imzo, suhbat_yuborildi)
  select a, 'kutilmoqda', current_date - g, 'Kutilmoqda: 1 ta', 'sinov', 1, 'x' || g, true from generate_series(1, 5) g;
  v_n := public.t2_bot_navbat_v1(20, 0);
  if (select yoqilgan from public.t2_bot_sozlama where foydalanuvchi_id = a and bot_kod = 'kutilmoqda') then raise exception 'ACC6 bot o''chmadi'; end if;
  -- 7. monitor holati bot sonlarini qaytaradi
  x := public.t2_ai_ishchi_holat_v1();
  if x ->> 'ok' <> 'true' then raise exception 'ACC7 %', x; end if;
  if clock_timestamp() - v_start > interval '20 seconds' then raise exception 'ACC8 sekin: %', clock_timestamp() - v_start; end if;
end $$;
