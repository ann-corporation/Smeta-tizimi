-- Qabul 20270212004960 (faollashtirish). Migratsiya qo'llangandan KEYIN. Oddiy SQL (psql :o'zgaruvchi va \ buyruqlarsiz): hammasi BEGIN..ROLLBACK ichida, hech narsa saqlanmaydi.
-- Test kompaniya/aktor bazadan o'zi tanlanadi: kompaniya 17 EMAS, faol boss a'zosi bor birinchi kompaniya (yo'q bo'lsa - 3-5 bo'limlar o'tkazib yuboriladi).
begin;
-- 1. Grantlar: faqat service_role.
do $$ declare f text; begin
  foreach f in array array['t2_faollik_holat_v1(bigint,bigint)', 't2_namuna_obyekt_yarat_v1(bigint,bigint,uuid)', 't2_namuna_obyekt_ochir_v1(bigint,bigint,bigint,uuid)',
    't2_faollik_nudge_navbat_v1(int)', 't2_faollik_nudge_natija_v1(jsonb)', 't2_faollik_nudge_ochir_v1(bigint)'] loop
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') or not has_function_privilege('service_role', 'public.' || f, 'execute') then
      raise exception 'GRANT NOTOGRI: %', f; end if;
  end loop; end $$;
-- 2. Kompaniya 17 yopiq.
do $$ begin if (public.t2_namuna_obyekt_yarat_v1(17, 1, gen_random_uuid()) ->> 'code') <> 'KOMPANIYA_YOPIQ' then raise exception 'KOMPANIYA_17 OCHIQ'; end if; end $$;
-- 3. Yaratish: 20 qator, 1 F-2 QORALAMA, 0 token; ikkinchi chaqiruv (boshqa operation_id) - o'sha obyekt.
do $$ declare r1 jsonb; r2 jsonb; t0 bigint; kid bigint; aid bigint; s numeric; begin
  select z.kompaniya_id, z.foydalanuvchi_id into kid, aid from public.t2_azolik z where z.rol = 'boss' and z.holat = 'faol' and z.kompaniya_id <> 17 order by z.id limit 1;
  if kid is null then raise notice 'test kompaniya topilmadi - 3-5 bo''limlar o''tkazib yuborildi'; return; end if;
  select count(*) into t0 from public.t2_token_harakat where kompaniya_id = kid;
  r1 := public.t2_namuna_obyekt_yarat_v1(kid, aid, gen_random_uuid());
  if (r1 ->> 'ok')::boolean is not true then raise exception 'YARATISH: %', r1; end if;
  if (select count(*) from public.t2_qator where obyekt_id = (r1 ->> 'obyekt_id')::bigint) <> 20 then raise exception 'QATOR SONI'; end if;
  if (select count(*) from public.t2_akt where obyekt_id = (r1 ->> 'obyekt_id')::bigint and tur = 'f2' and holat = 'qoralama') <> 1 then raise exception 'F2 QORALAMA'; end if;
  select sum(summa) into s from public.t2_qator where obyekt_id = (r1 ->> 'obyekt_id')::bigint and tur = 'bl';
  if s <> 491629000 then raise exception 'SMETA JAMI: %', s; end if;
  if (select count(*) from public.t2_token_harakat where kompaniya_id = kid) <> t0 then raise exception 'TOKEN YECHILDI'; end if;
  r2 := public.t2_namuna_obyekt_yarat_v1(kid, aid, gen_random_uuid());
  if (r2 ->> 'takror')::boolean is not true or r2 ->> 'obyekt_id' <> r1 ->> 'obyekt_id' then raise exception 'IDEMPOTENT EMAS'; end if;
  -- 4. Checklist namunani haqiqiy hisoblamaydi.
  if (public.t2_faollik_holat_v1(kid, aid) ->> 'obyekt')::boolean is true and not exists (select 1 from public.t2_obyekt where kompaniya_id = kid and not namuna and holat <> 'bekor') then raise exception 'NAMUNA HAQIQIY HISOBLANDI'; end if;
  -- 5. O'chirish.
  if (public.t2_namuna_obyekt_ochir_v1(kid, aid, (r1 ->> 'obyekt_id')::bigint, gen_random_uuid()) ->> 'ok')::boolean is not true then raise exception 'OCHIRISH'; end if;
  if exists (select 1 from public.t2_obyekt where id = (r1 ->> 'obyekt_id')::bigint and holat <> 'bekor') then raise exception 'OCHIRILMADI'; end if;
end $$;
rollback;
