-- acceptance 20270208001200_t2_forma3_akt_bog_v1 — BEGIN..ROLLBACK ichida, migratsiyadan keyin ishga tushiriladi (faqat o'qish + tekshiruv).
-- versiya: texnik (t2_qator o'qilmaydi)
do $$
declare v_f record; v_u jsonb; v_t jsonb; v_son_oldin bigint; v_son_keyin bigint; v_jami bigint; v_k integer := 0;
begin
  -- 1. Funksiyalar bor, anon/authenticated ijro ruxsati yo'q
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
        and proname in ('t2_forma3_akt_taklif_v1','_t2_forma3_akt_ulush_v1','_t2_forma3_akt_avto_bog_v1','_t2_forma3_akt_nomzod_v1')) <> 4 then
    raise exception 'FAIL: yangi funksiyalar to''liq emas';
  end if;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
               and p.proname in ('t2_forma3_akt_taklif_v1','_t2_forma3_akt_ulush_v1','_t2_forma3_akt_avto_bog_v1','_t2_forma3_akt_nomzod_v1')
               and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) then
    raise exception 'FAIL: anon/authenticated ijro ruxsati bor';
  end if;
  -- 2. Bog'langan har sotuv F3: ulush yig'indisi sotuv_summa ga teng (yoki NULL + sabab; 0 emas)
  for v_f in select f.id, f.sotuv_summa from public.t2_forma3 f
              where f.manba = 'sotuv' and f.holat <> 'bekor' and exists (select 1 from public.t2_forma3_akt x where x.forma3_id = f.id) limit 50 loop
    v_u := public._t2_forma3_akt_ulush_v1(v_f.id);
    if v_u->>'sabab' is null then
      select coalesce(sum(round((a->>'ulush')::numeric * 100)), 0) into v_jami from jsonb_array_elements(v_u->'aktlar') a;
      if v_jami <> round(v_f.sotuv_summa * 100) then raise exception 'FAIL: F3 % ulush yig''indisi %, sotuv %', v_f.id, v_jami, v_f.sotuv_summa; end if;
    elsif exists (select 1 from jsonb_array_elements(v_u->'aktlar') a where a->>'ulush' is not null) then
      raise exception 'FAIL: F3 % sabab bor, lekin ulush NULL emas', v_f.id;
    end if;
    v_k := v_k + 1;
  end loop;
  -- 3. Taklif yozmaydi
  select count(*) into v_son_oldin from public.t2_forma3_akt;
  for v_f in select f.id, f.kompaniya_id, z.foydalanuvchi_id as aktor
               from public.t2_forma3 f join public.t2_azolik z on z.kompaniya_id = f.kompaniya_id and z.holat = 'faol'
              where f.manba = 'sotuv' and f.holat <> 'bekor' and f.shartnoma_id is not null
                and not exists (select 1 from public.t2_forma3_akt x where x.forma3_id = f.id) limit 3 loop
    v_t := public.t2_forma3_akt_taklif_v1(v_f.aktor, v_f.kompaniya_id, v_f.id);
    if v_t->>'code' is not null and v_t->>'code' <> 'F3_NOT_FOUND' and not coalesce((v_t->>'ok')::boolean, false) then
      raise notice 'taklif F3 %: %', v_f.id, v_t->>'code';
    end if;
  end loop;
  select count(*) into v_son_keyin from public.t2_forma3_akt;
  if v_son_oldin <> v_son_keyin then raise exception 'FAIL: taklif t2_forma3_akt ga yozdi'; end if;
  raise notice 'PASS forma3_akt_bog: % ta F3 ulushi tekshirildi', v_k;
end $$;
