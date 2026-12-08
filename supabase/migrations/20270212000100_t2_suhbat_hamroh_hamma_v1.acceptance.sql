-- Qabul sinovi: FAQAT ROLLBACK ichida. Xato: raise exception 'ACC: ...'.
do $$
declare a bigint; b bigint; c bigint; x jsonb; ism_b text;
begin
  -- a: faol; b: a bilan UMUMIY KOMPANIYASI YO'Q faol; c: faol emas
  select u.id into a from public.t2_foydalanuvchi u where coalesce(u.holat,'faol') = 'faol' order by u.id limit 1;
  select u.id, u.ism into b, ism_b from public.t2_foydalanuvchi u
   where coalesce(u.holat,'faol') = 'faol' and u.id <> a and length(btrim(coalesce(u.ism,''))) >= 3 and not public._t2_azo_kompaniyadosh_v1(a, u.id) order by u.id limit 1;
  select u.id into c from public.t2_foydalanuvchi u where u.holat is not null and u.holat <> 'faol' order by u.id limit 1;
  if a is null or b is null then raise exception 'ACC: sinov uchun begona faol juftlik topilmadi'; end if;
  -- 1. Boshqa kompaniyadagi faol odam bilan ruxsat bor (1:1 va guruh), profilda telefon/email yo'q
  x := public.t2_suhbat_hamroh_ruxsat_v1(a, array[b]);
  if x->>'ok' <> 'true' or x->'ruxsat' <> jsonb_build_array(b) then raise exception 'ACC1 %', x; end if;
  if (x->'profillar'->(b::text)) ? 'telefon' or (x->'profillar'->(b::text)) ? 'email' then raise exception 'ACC1 shaxsiy maydon'; end if;
  -- 2. O'zi va mavjud bo'lmagan id rad; faol bo'lmagan rad
  x := public.t2_suhbat_hamroh_ruxsat_v1(a, array[a, -1, coalesce(c, -3), b]);
  if x->'ruxsat' <> jsonb_build_array(b) then raise exception 'ACC2 %', x; end if;
  -- 3. Faol bo'lmagan aktor rad
  if c is not null and public.t2_suhbat_hamroh_ruxsat_v1(c, array[b])->>'ok' <> 'false' then raise exception 'ACC3 aktor'; end if;
  -- 4. Kompaniya guruhi ichki: aktor a'zo bo'lmagan kompaniya — bo'sh
  if public.t2_suhbat_hamroh_ruxsat_v1(a, array[b], -5)->'ruxsat' <> '[]'::jsonb then raise exception 'ACC4'; end if;
  -- 5. Qidiruv: min uzunlik
  if public.t2_suhbat_odam_qidir_v1(a, 'ab')->>'code' <> 'SOZ_QISQA' or public.t2_suhbat_odam_qidir_v1(a, '@a')->>'code' <> 'SOZ_QISQA' then raise exception 'ACC5 min uzunlik'; end if;
  -- 6. Qidiruv: begona odam ism prefiksi bilan GLOBAL topilmaydi, lekin chatlar doirasida (p_chat_idlar) topiladi; o'zini topmaydi, maydonlar cheklangan
  if public.t2_suhbat_odam_qidir_v1(a, left(btrim(ism_b), 3))::text like '%"id": ' || b || ',%' then raise exception 'ACC6 global ism qidiruvi'; end if;
  x := public.t2_suhbat_odam_qidir_v1(a, left(btrim(ism_b), 3), 20, array[b]);
  if x->>'ok' <> 'true' or not exists (select 1 from jsonb_array_elements(x->'royxat') e where (e->>'id')::bigint = b and (e->>'umumiy_kompaniya')::boolean = false) then raise exception 'ACC6 %', x; end if;
  if exists (select 1 from jsonb_array_elements(x->'royxat') e where (e->>'id')::bigint = a) then raise exception 'ACC6 o''zi'; end if;
  if jsonb_array_length(x->'royxat') > 20 then raise exception 'ACC6 limit'; end if;
  if exists (select 1 from jsonb_array_elements(x->'royxat') e, jsonb_object_keys(e) k where k not in ('id','ism','username','avatar_rang','umumiy_kompaniya')) then raise exception 'ACC6 ortiqcha maydon'; end if;
  -- 7. Faol bo'lmagan aktor qidira olmaydi
  if c is not null and public.t2_suhbat_odam_qidir_v1(c, 'abc')->>'ok' <> 'false' then raise exception 'ACC7'; end if;
  -- 8. Faqat service_role
  if has_function_privilege('authenticated', 'public.t2_suhbat_odam_qidir_v1(bigint, text, integer, bigint[])', 'execute')
     or has_function_privilege('anon', 'public.t2_suhbat_odam_qidir_v1(bigint, text, integer, bigint[])', 'execute') then raise exception 'ACC8 ochiq'; end if;
  -- 9. Sukut: guruhga qo'shish begonalar uchun — taklif_kerak; blok ikki yo'nalishda yozishni to'xtatadi; blok olinsa tiklanadi
  x := public.t2_suhbat_guruh_ruxsat_v1(a, array[b]);
  if x->'taklif_kerak' <> jsonb_build_array(b) or x->'ruxsat' <> '[]'::jsonb then raise exception 'ACC9 %', x; end if;
  perform public.t2_suhbat_blok_v1(a, b, true);
  if public.t2_suhbat_hamroh_ruxsat_v1(a, array[b])->'ruxsat' <> '[]'::jsonb or public.t2_suhbat_hamroh_ruxsat_v1(b, array[a])->'ruxsat' <> '[]'::jsonb then raise exception 'ACC9 blok'; end if;
  if public.t2_suhbat_odam_qidir_v1(a, left(btrim(ism_b), 3), 20, array[b])::text like '%"id": ' || b || ',%' then raise exception 'ACC9 blok qidiruv'; end if;
  perform public.t2_suhbat_blok_v1(a, b, false);
  if public.t2_suhbat_hamroh_ruxsat_v1(a, array[b])->'ruxsat' <> jsonb_build_array(b) then raise exception 'ACC9 blok olindi'; end if;
  -- 10. Sozlama: noto'g'ri qiymat rad; "hech" yozish rad
  if public.t2_suhbat_sozlama_yoz_v1(b, '{"yozish":{"m":"x"}}')->>'ok' <> 'false' then raise exception 'ACC10 validatsiya'; end if;
  perform public.t2_suhbat_sozlama_yoz_v1(b, '{"yozish":{"m":"hech"}}');
  if public.t2_suhbat_hamroh_ruxsat_v1(a, array[b])->'ruxsat' <> '[]'::jsonb then raise exception 'ACC10 hech'; end if;
end $$;
