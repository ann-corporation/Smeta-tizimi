-- Qabul sinovi: FAQAT ROLLBACK ichida (begin; \i migratsiya; \i shu fayl; rollback;). Xato: raise exception 'ACC: ...'. 1-2 haqiqiy foydalanuvchi, hammasi rollback.
do $$
declare a bigint; b bigint; x jsonb; v_op uuid := gen_random_uuid(); v_op2 uuid := gen_random_uuid(); v_xid bigint; v_r jsonb;
begin
  select u.id into a from public.t2_foydalanuvchi u join public.t2_azolik z on z.foydalanuvchi_id = u.id and z.holat = 'faol' and z.rol = 'boss' where u.holat = 'faol' order by u.id limit 1;
  select u.id into b from public.t2_foydalanuvchi u where u.holat = 'faol' and u.id <> a and not exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = u.id and z.holat = 'faol') order by u.id limit 1;
  if a is null then raise exception 'ACC: sinov uchun faol boss topilmadi'; end if;
  -- 1. katalog: 3 bot, bot_id lar haqiqiy foydalanuvchi id laridan ajratilgan
  if (select count(*) from public.t2_bot) <> 3 then raise exception 'ACC1 katalog'; end if;
  if exists (select 1 from public.t2_bot b2 join public.t2_foydalanuvchi u on u.id = b2.bot_id) then raise exception 'ACC1 bot_id to''qnashdi'; end if;
  -- 2. ro'yxat: boss uchun 3 bot, sukut O'CHIQ, ko'rsatkich 0
  x := public.t2_bot_ol_v1(a, 'royxat');
  if x ->> 'ok' <> 'true' or jsonb_array_length(x -> 'royxat') <> 3 then raise exception 'ACC2 %', x; end if;
  if exists (select 1 from jsonb_array_elements(x -> 'royxat') e where (e ->> 'yoqilgan')::boolean or (e ->> 'narx_token')::integer <> 0) then raise exception 'ACC2 sukut'; end if;
  -- 3. yoqish (idempotent operation_id) va soat chegarasi
  x := public.t2_bot_sozlama_v1(a, 'kutilmoqda', true, 6, false, v_op);
  if x ->> 'ok' <> 'true' or (x ->> 'soat')::integer <> 6 then raise exception 'ACC3 %', x; end if;
  if public.t2_bot_sozlama_v1(a, 'kutilmoqda', false, 9, false, v_op) <> x then raise exception 'ACC3 idempotent'; end if;
  if (public.t2_bot_sozlama_v1(a, 'kutilmoqda', true, 24, false, gen_random_uuid()) ->> 'code') <> 'SOAT_NOTOGRI' then raise exception 'ACC3 soat'; end if;
  if (public.t2_bot_sozlama_v1(a, 'yoq_bot', true, 3, false, gen_random_uuid()) ->> 'code') <> 'BOT_YOQ' then raise exception 'ACC3 bot'; end if;
  -- 4. ruxsatsiz (a'zosiz) foydalanuvchi f2_tayyor/ombor ni yoqa olmaydi
  if b is not null and (public.t2_bot_sozlama_v1(b, 'f2_tayyor', true, 3, false, gen_random_uuid()) ->> 'code') <> 'RUXSAT_YOQ' then raise exception 'ACC4 ruxsat'; end if;
  -- 5. karta va qabul belgisi: faqat o'z kartasi; yangi -> ochildi -> bajarildi; orqaga qaytmaydi
  insert into public.t2_bot_xabar (foydalanuvchi_id, bot_kod, sana, sarlavha, matn, soni, imzo) values (a, 'kutilmoqda', current_date, 'Kutilmoqda: 2 ta', 'sinov', 2, 'x') returning id into v_xid;
  x := public.t2_bot_xabar_holat_v1(a, v_xid, 'ochildi', v_op2);
  if x ->> 'holat' <> 'ochildi' then raise exception 'ACC5 %', x; end if;
  x := public.t2_bot_xabar_holat_v1(a, v_xid, 'yangi', gen_random_uuid());
  if x ->> 'code' <> 'HOLAT_INVALID' then raise exception 'ACC5 orqaga %', x; end if;
  if b is not null and (public.t2_bot_xabar_holat_v1(b, v_xid, 'rad', gen_random_uuid()) ->> 'code') <> 'TOPILMADI' then raise exception 'ACC5 begona'; end if;
  v_r := public.t2_bot_ol_v1(a, 'royxat');
  if not exists (select 1 from jsonb_array_elements(v_r -> 'royxat') e where e ->> 'kod' = 'kutilmoqda' and (e ->> 'yuborildi_30k')::integer = 1 and (e ->> 'qabul_ulushi')::numeric = 1) then raise exception 'ACC5 ulush %', v_r; end if;
  if jsonb_array_length(public.t2_bot_ol_v1(a, 'natija') -> 'royxat') <> 1 then raise exception 'ACC5 natija'; end if;
end $$;
