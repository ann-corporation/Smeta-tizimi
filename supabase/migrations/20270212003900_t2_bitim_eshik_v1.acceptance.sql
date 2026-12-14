-- Qabul (migratsiyadan keyin). BITTA tranzaksiya, oxirida ROLLBACK — doimiy yozuv qolmaydi.
-- 1) tuzilma: jadvallar + RLS + anon/authenticated yopiq; RPC lar SECURITY DEFINER, faqat service_role, versiya izohi;
-- 2) NEW TIMES zanjiri backfill: dry-run -> haqiqiy yurish -> qayta yurish (IDEMPOTENT: ikkinchi yurishda yangi=0, qatorlar soni o'zgarmaydi); sonlar NOTICE da.
--    Prodda zanjir allaqachon yurgan bo'lsa haqiqiy yurish ham yangi=0 beradi (kichik, 1 kompaniya). Sinov kompaniyalari/shartnomalari kirmaydi.
begin;
do $$
declare f text; v_oid oid; t text;
  v_sa bigint; v_k bigint; r jsonb; r1 jsonb; r2 jsonb; v_b0 integer; v_b1 integer; v_b2 integer; v_t0 integer; v_t1 integer; v_t2 integer;
begin
  foreach t in array array['t2_bitim_obyekt','t2_bitim_taklif','t2_bitim_mehmon','t2_bitim_karta'] loop
    if to_regclass('public.' || t) is null then raise exception 'ESHIK: % yo''q', t; end if;
    if not (select relrowsecurity from pg_class where oid = to_regclass('public.' || t)) then raise exception 'ESHIK: % RLS yoqilmagan', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select') then
      raise exception 'ESHIK: % anon/authenticated ga ochiq', t;
    end if;
  end loop;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_bitim' and column_name = 'nom') then raise exception 'ESHIK: t2_bitim.nom yo''q'; end if;
  foreach f in array array[
    'public.t2_bitim_yangi_v1(bigint,bigint,text,text,text,bigint[],bigint,text,uuid)',
    'public.t2_bitim_taklif_yarat_v1(bigint,bigint,bigint,text,text,integer,uuid)',
    'public.t2_bitim_taklif_bekor_v1(bigint,bigint,bigint)',
    'public.t2_bitim_eshik_kir_v1(text,text,text,bigint,bigint,text)',
    'public.t2_bitim_eshik_ol_v1(text)',
    'public.t2_bitim_eshik_karta_qosh_v1(text,text,text,text,text,jsonb,bigint,uuid)',
    'public.t2_bitim_eshik_karta_amal_v1(text,bigint,text)',
    'public.t2_bitim_suhbat_v1(bigint,bigint,bigint)',
    'public.t2_bitim_karta_qosh_v1(bigint,bigint,bigint,text,text,text,text,jsonb,text,bigint,uuid)',
    'public.t2_bitim_karta_amal_v1(bigint,bigint,bigint,bigint,text)',
    'public.t2_bitim_mehmon_talab_v1(bigint,bigint,text)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'ESHIK: % yo''q', f; end if;
    if not exists (select 1 from pg_proc where oid = v_oid and prosecdef) then raise exception 'ESHIK: % SECURITY DEFINER emas', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'ESHIK: % anon/authenticated ochiq', f; end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'ESHIK: % service_role yopiq', f; end if;
    if coalesce(obj_description(v_oid, 'pg_proc'), '') !~ '^versiya: ' then raise exception 'ESHIK: % versiya izohi yo''q', f; end if;
  end loop;

  -- Backfill idempotentligi (NEW TIMES zanjiri). Kompaniya: reestr egasi yoki nomi «NEW TIMES».
  select u.id into v_sa from public.t2_foydalanuvchi u where public.t2_platforma_superadmin(u.id) order by u.id limit 1;
  select k.id into v_k from public.t2_kompaniya k
   where k.id in (select egasi_kompaniya_id from public.t2_bitim) or k.nom ilike 'new times%' order by (k.nom ilike 'new times%') desc, k.id limit 1;
  if v_sa is null or v_k is null then
    raise notice 'ESHIK: backfill idempotentligi o''tkazib yuborildi (superadmin yoki NEW TIMES kompaniyasi yo''q)';
  else
    select count(*) into v_b0 from public.t2_bitim; select count(*) into v_t0 from public.t2_bitim_tomon;
    r := public.t2_bitim_backfill_v1(v_sa, v_k, true, null);
    if not (r ->> 'ok')::boolean or not (r ->> 'dry_run')::boolean then raise exception 'ESHIK: dry-run: %', r; end if;
    select count(*) into v_b1 from public.t2_bitim; select count(*) into v_t1 from public.t2_bitim_tomon;
    if v_b1 <> v_b0 or v_t1 <> v_t0 then raise exception 'ESHIK: dry-run yozib yubordi'; end if;
    raise notice 'ESHIK backfill DRY-RUN kompaniya=%: jami=% yangi=% tomon_qatorlari=% turlar=% otkazildi=%', v_k, r ->> 'jami', r ->> 'yangi', r ->> 'tomon_qatorlari', r -> 'turlar', jsonb_array_length(r -> 'otkazildi');
    r1 := public.t2_bitim_backfill_v1(v_sa, v_k, false, gen_random_uuid());
    select count(*) into v_b1 from public.t2_bitim; select count(*) into v_t1 from public.t2_bitim_tomon;
    r2 := public.t2_bitim_backfill_v1(v_sa, v_k, false, gen_random_uuid());
    select count(*) into v_b2 from public.t2_bitim; select count(*) into v_t2 from public.t2_bitim_tomon;
    if (r2 ->> 'yangi')::integer <> 0 or (r2 ->> 'tomon_qatorlari')::integer <> 0 or v_b2 <> v_b1 or v_t2 <> v_t1 then
      raise exception 'ESHIK: backfill idempotent emas: 1-yurish=% 2-yurish=%', r1 - 'royxat' - 'otkazildi', r2 - 'royxat' - 'otkazildi';
    end if;
    raise notice 'ESHIK backfill 1-yurish: yangi=% tomon=% | 2-yurish: yangi=% tomon=% | bitim % -> % -> %, tomon % -> % -> % (ROLLBACK)',
      r1 ->> 'yangi', r1 ->> 'tomon_qatorlari', r2 ->> 'yangi', r2 ->> 'tomon_qatorlari', v_b0, v_b1, v_b2, v_t0, v_t1, v_t2;
  end if;
end $$;
rollback;
