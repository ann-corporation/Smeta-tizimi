-- Qabul 20270303110000 (namuna resurslari). Migratsiya qo'llangandan KEYIN. Oddiy SQL (psql o'zgaruvchilari va \ buyruqlarsiz): hammasi BEGIN..ROLLBACK ichida, hech narsa saqlanmaydi.
-- Test kompaniya/aktor bazadan o'zi tanlanadi: kompaniya 17 EMAS, faol, faol boss a'zosi bor va hozir namunasi YO'Q birinchi kompaniya (topilmasa - 2-6 bo'limlar o'tkazib yuboriladi, NOTICE).
begin;
-- 1. Imzo xossalari: SECURITY DEFINER, search_path, faqat service_role; kompaniya 17 yopiq.
do $$ declare f constant text := 'public.t2_namuna_obyekt_yarat_v1(bigint,bigint,uuid)'; begin
  if not (select p.prosecdef and p.proconfig::text like '%search_path=public, pg_temp%' and p.prosrc like '%namuna_resurslar_v1%' from pg_proc p where p.oid = to_regprocedure(f)) then raise exception 'IMZO XOSSALARI'; end if;
  if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') or not has_function_privilege('service_role', f, 'execute') then raise exception 'GRANT NOTOGRI'; end if;
  if (public.t2_namuna_obyekt_yarat_v1(17, 1, gen_random_uuid()) ->> 'code') is distinct from 'KOMPANIYA_YOPIQ' then raise exception 'KOMPANIYA_17 OCHIQ'; end if;
end $$;
do $$ declare r1 jsonb; r2 jsonb; t0 bigint; kid bigint; aid bigint; v_ob bigint; v_akt bigint; v_s numeric; v_n int; begin
  select z.kompaniya_id, z.foydalanuvchi_id into kid, aid from public.t2_azolik z
    join public.t2_kompaniya k on k.id = z.kompaniya_id and k.faol join public.t2_foydalanuvchi u on u.id = z.foydalanuvchi_id and u.holat = 'faol'
   where z.rol = 'boss' and z.holat = 'faol' and z.kompaniya_id <> 17
     and not exists (select 1 from public.t2_obyekt o where o.kompaniya_id = z.kompaniya_id and o.namuna and o.holat <> 'bekor') order by z.id limit 1;
  if kid is null then raise notice 'test kompaniya topilmadi - 2-6 bo''limlar o''tkazib yuborildi'; return; end if;
  select count(*) into t0 from public.t2_token_harakat where kompaniya_id = kid;
  -- 2. Yaratish: 72 qator = 2 bo'lim + 18 ish + 52 resurs; 0 token.
  r1 := public.t2_namuna_obyekt_yarat_v1(kid, aid, gen_random_uuid());
  if (r1 ->> 'ok')::boolean is not true or (r1 ->> 'qator_soni')::int is distinct from 72 then raise exception 'YARATISH: %', r1; end if;
  v_ob := (r1 ->> 'obyekt_id')::bigint; v_akt := (r1 ->> 'akt_id')::bigint;
  if (select array[count(*) filter (where tur = 'rz'), count(*) filter (where tur = 'bl'), count(*) filter (where tur = 'rs'), count(*)] from public.t2_qator where obyekt_id = v_ob and versiya_holat = 'faol') is distinct from array[2, 18, 52, 72]::bigint[] then raise exception 'QATOR SONI'; end if;
  if (select count(*) from public.t2_token_harakat where kompaniya_id = kid) <> t0 then raise exception 'TOKEN YECHILDI'; end if;
  -- 3. Smeta: resurs hajmi = norma x ish hajmi, summa = hajm x narx aynan; ish summasi = resurslari, narxi NULL; kategoriya bor.
  select count(*) into v_n from public.t2_qator r join public.t2_qator b on b.id = r.ota_id where r.obyekt_id = v_ob and r.tur = 'rs' and r.versiya_holat = 'faol'
    and (b.tur <> 'bl' or r.hajm is distinct from r.norma * b.hajm or r.summa is distinct from r.hajm * r.narx or coalesce(r.kat, '') not in ('ЧЕЛ', 'МАШ', 'МАТ', 'БЕЗСКЛАД'));
  if v_n > 0 then raise exception 'RESURS QATORI NOTOGRI: % ta', v_n; end if;
  select count(*) into v_n from public.t2_qator b where b.obyekt_id = v_ob and b.tur = 'bl' and b.versiya_holat = 'faol'
    and (b.narx is not null or b.summa is distinct from (select sum(r.summa) from public.t2_qator r where r.ota_id = b.id and r.tur = 'rs' and r.versiya_holat = 'faol'));
  if v_n > 0 then raise exception 'ISH QATORI NOTOGRI: % ta', v_n; end if;
  -- 4. Obyekt jami (yadro ko'rinishi) aynan 491 629 000 - bo'sh ham emas, ikki marta ham sanalmagan.
  select jami into v_s from public.t2_obyekt_jami where id = v_ob;
  if v_s is distinct from 491629000 then raise exception 'OBYEKT JAMI: %', v_s; end if;
  -- 5. F-2 qoralama: 8 ish (narxsiz) + 20 resurs, jami 113 787 000 = resurslar yig'indisi = 8 ishning bajarilgan hajmi x smeta birlik summasi; sahifa ocha oladi.
  if (select array[a.hujjat_jami, (select sum(q.summa) from public.t2_akt_qator q where q.akt_id = a.id)] from public.t2_akt a where a.id = v_akt and a.obyekt_id = v_ob and a.tur = 'f2' and a.holat = 'qoralama')
     is distinct from array[113787000, 113787000]::numeric[] then raise exception 'F2 JAMI'; end if;
  select sum(q.certified_quantity * b.summa / b.hajm) into v_s from public.t2_akt_qator q join public.t2_qator b on b.id = q.qator_id and b.tur = 'bl' and b.versiya_holat = 'faol' where q.akt_id = v_akt;
  if round(v_s, 2) is distinct from 113787000 then raise exception 'F2 ISH HAJMLARI: %', v_s; end if;
  if (select array[count(*) filter (where q.tur = 'bl' and aq.provenance_status = 'price_intentionally_absent' and aq.summa is null),
                   count(*) filter (where q.tur = 'rs' and aq.certified_unit_price = q.narx and aq.certified_amount = aq.certified_quantity * q.narx), count(*)]
        from public.t2_akt_qator aq join public.t2_qator q on q.id = aq.qator_id and q.versiya_holat = 'faol' where aq.akt_id = v_akt) is distinct from array[8, 20, 28]::bigint[] then raise exception 'F2 QATORLARI'; end if;
  if exists (select 1 from public.t2_akt_qator where akt_id = v_akt and raw_snapshot ->> 'source' is distinct from 'native_f2_preparation') then raise exception 'F2 SAHIFADA OCHILMAYDI'; end if;
  if (select count(*) from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id join public.t2_qator q on q.id = aq.qator_id and q.versiya_holat = 'faol'
       where a.obyekt_id = v_ob and a.tur = 'fakt' and a.holat <> 'bekor' and q.tur = 'bl') <> 8 then raise exception 'FAKT QATORLARI'; end if;
  -- 6. Ikkinchi chaqiruv - o'sha obyekt; o'chirish ishlaydi.
  r2 := public.t2_namuna_obyekt_yarat_v1(kid, aid, gen_random_uuid());
  if (r2 ->> 'takror')::boolean is not true or r2 ->> 'obyekt_id' is distinct from r1 ->> 'obyekt_id' or r2 ->> 'akt_id' is distinct from r1 ->> 'akt_id' then raise exception 'IDEMPOTENT EMAS'; end if;
  if (public.t2_namuna_obyekt_ochir_v1(kid, aid, v_ob, gen_random_uuid()) ->> 'ok')::boolean is not true then raise exception 'OCHIRISH'; end if;
  raise notice 'namuna resurslari qabuli: hammasi joyida (kompaniya %)', kid;
end $$;
rollback;
