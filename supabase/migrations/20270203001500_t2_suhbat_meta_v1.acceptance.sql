-- Qabul sinovi: FAQAT ROLLBACK ichida. Xato: raise exception 'ACC: ...'.
do $$
declare a bigint; b bigint; k bigint; begona bigint; x jsonb;
begin
  -- a va b — bitta kompaniyaning (k) faol a'zolari
  select x1.foydalanuvchi_id, y1.foydalanuvchi_id, x1.kompaniya_id into a, b, k
    from public.t2_azolik x1 join public.t2_azolik y1 on y1.kompaniya_id = x1.kompaniya_id and y1.holat = 'faol' and y1.foydalanuvchi_id <> x1.foydalanuvchi_id
    join public.t2_foydalanuvchi ua on ua.id = x1.foydalanuvchi_id and coalesce(ua.holat,'faol') = 'faol'
    join public.t2_foydalanuvchi ub on ub.id = y1.foydalanuvchi_id and coalesce(ub.holat,'faol') = 'faol'
   where x1.holat = 'faol' order by x1.foydalanuvchi_id, y1.foydalanuvchi_id limit 1;
  if a is null then raise exception 'ACC: sinov uchun kompaniyadosh juftlik topilmadi'; end if;
  -- 1. Kompaniyadosh — ruxsat bor, profil qaytadi (telefon/email yo'q)
  x := public.t2_suhbat_hamroh_ruxsat_v1(a, array[b]);
  if x->>'ok' <> 'true' or x->'ruxsat' <> jsonb_build_array(b) or (x->'profillar'->(b::text)->>'id')::bigint <> b then raise exception 'ACC1 %', x; end if;
  if (x->'profillar'->(b::text)) ? 'telefon' or (x->'profillar'->(b::text)) ? 'email' then raise exception 'ACC1 shaxsiy maydon chiqdi'; end if;
  -- 2. Kompaniya guruhi doirasida ham ruxsat
  if public.t2_suhbat_hamroh_ruxsat_v1(a, array[b], k)->'ruxsat' <> jsonb_build_array(b) then raise exception 'ACC2 kompaniya doirasi'; end if;
  -- 3. O'zi, mavjud bo'lmagan va begona odam ruxsatga tushmaydi
  select u.id into begona from public.t2_foydalanuvchi u where coalesce(u.holat,'faol') = 'faol' and not public._t2_azo_kompaniyadosh_v1(a, u.id) order by u.id limit 1;
  x := public.t2_suhbat_hamroh_ruxsat_v1(a, array[a, -1, coalesce(begona, -2), b]);
  if x->'ruxsat' <> jsonb_build_array(b) then raise exception 'ACC3 %', x; end if;
  -- 4. Aktor a'zo bo'lmagan kompaniya doirasi — bo'sh
  if public.t2_suhbat_hamroh_ruxsat_v1(a, array[b], -5)->'ruxsat' <> '[]'::jsonb then raise exception 'ACC4 begona kompaniya'; end if;
  -- 5. Chegaralar va noaktiv aktor
  if public.t2_suhbat_hamroh_ruxsat_v1(a, '{}'::bigint[])->>'ok' <> 'false' then raise exception 'ACC5 bo''sh'; end if;
  if public.t2_suhbat_profillar_v1(a, (select array_agg(g) from generate_series(1, 201) g))->>'ok' <> 'false' then raise exception 'ACC5 chegara'; end if;
  if public.t2_suhbat_profillar_v1(-1, array[b])->>'ok' <> 'false' then raise exception 'ACC5 aktor'; end if;
  -- 6. Profillar: id -> profil
  x := public.t2_suhbat_profillar_v1(a, array[a, b]);
  if x->>'ok' <> 'true' or (x->'profillar'->(b::text)->>'id')::bigint <> b then raise exception 'ACC6 %', x; end if;
  -- 7. Faqat service_role
  if has_function_privilege('authenticated', 'public.t2_suhbat_profillar_v1(bigint, bigint[])', 'execute')
     or has_function_privilege('anon', 'public.t2_suhbat_hamroh_ruxsat_v1(bigint, bigint[], bigint)', 'execute') then raise exception 'ACC7 ochiq'; end if;
end $$;
