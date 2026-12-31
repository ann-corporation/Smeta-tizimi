-- 20270303150000_t2_rol_sikl_tuzatish_v1 — rol sikli sinovi (supabase/tests/rol-sikl.mjs) topgan xatolarni sababida tuzatish.
--
-- Usul: funksiya tanasi repo matnidan QAYTA YOZILMAYDI. Joriy (production) ta'rif pg_get_functiondef bilan olinadi va faqat langar parcha almashtiriladi:
-- boshqa ish shu funksiyani oldinroq yangilagan bo'lsa, uning o'zgarishi saqlanadi. Langar bitta bo'lmasa hammasi bekor bo'ladi (fail-closed). Idempotent.
-- Grantlar saqlanadi (create or replace). Jadval, ustun va mavjud qatorlarga tegilmaydi.
begin;
set local lock_timeout = '5s';

-- Tartib: 20270212014400, 20270212014500, keyin shu. 014500 t2_aosr_yoz_v2 ning eski tanasini md5 bilan talab qiladi: bu fayl oldin qo'llansa u to'xtab qolardi.
do $t$ begin
  if not exists (select 1 from pg_proc where oid = to_regprocedure('public.t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)') and position('himoya_2_20270212014500' in prosrc) > 0) then
    raise exception 'ROL_SIKL_TARTIB: avval 20270212014500_t2_himoya_2_v1 qo''llansin';
  end if;
end $t$;

create or replace function pg_temp.rol_yama(p_fn text, p_juft text[]) returns void language plpgsql as $y$
declare v_fn oid; d text; i integer;
begin
  if position('(' in p_fn) > 0 then v_fn := to_regprocedure(p_fn); else v_fn := to_regproc(p_fn); end if;
  if v_fn is null then raise exception 'ROL_YAMA_DRIFT: % topilmadi (yoki bir nechta)', p_fn; end if;
  d := replace(pg_get_functiondef(v_fn), chr(13), '');
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 and (position(p_juft[i][1] in p_juft[i][2]) > 0 or position(p_juft[i][1] in d) = 0) then continue; end if; -- allaqachon shu holatda
    if (length(d) - length(replace(d, p_juft[i][1], ''))) <> length(p_juft[i][1]) then
      raise exception 'ROL_YAMA_DRIFT: % - langar bitta emas: %', p_fn, left(p_juft[i][1], 120);
    end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;

-- Ombor tuzatish: kirim narxi yangi yozuvga ko'chadi, bekor bo'lgan kirimning narx kuzatuvi ham bekor bo'ladi; operation_id boshqa so'rov bilan kelsa ziddiyat aytiladi.
select pg_temp.rol_yama('public.t2_ombor_tuzat_v1(bigint,bigint,bigint,bigint,jsonb,text,uuid)', array[
  array[$eski$  v_teskari bigint; v_yangi bigint; v_hash text; v_yangimi boolean; v_pre numeric;
BEGIN$eski$, $yangi$  v_teskari bigint; v_yangi bigint; v_hash text; v_yangimi boolean; v_pre numeric; v_eski_hash text; v_kz public.t2_narx_kuzatuv%ROWTYPE; v_keyin numeric; v_nr jsonb;
BEGIN$yangi$],
  array[$eski$  SELECT h.id INTO v_mavjud FROM public.t2_sklad_harakat h
   WHERE h.kompaniya_id = p_kompaniya_id AND h.c11_operation_id = p_operation_id AND h.manba = 'ombor_tuzat_storno_v1' LIMIT 1;
  IF FOUND THEN RETURN$eski$, $yangi$  SELECT h.id, h.c11_request_hash INTO v_mavjud, v_eski_hash FROM public.t2_sklad_harakat h
   WHERE h.kompaniya_id = p_kompaniya_id AND h.c11_operation_id = p_operation_id AND h.manba = 'ombor_tuzat_storno_v1' LIMIT 1;
  IF FOUND AND v_eski_hash IS DISTINCT FROM pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_object(
    'a', p_actor_id, 'h', p_harakat_id, 'y', v_y, 's', v_sabab)::text, 'UTF8')), 'hex') THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT');
  END IF;
  IF v_mavjud IS NOT NULL THEN RETURN$yangi$],
  array[$eski$c11_juft_id, c11_manba_turi, c11_sf_tasdiq, c11_hedef_obyekt_id)
    VALUES$eski$, $yangi$c11_juft_id, c11_manba_turi, c11_sf_tasdiq, c11_hedef_obyekt_id, narx)
    VALUES$yangi$],
  array[$eski$o.c11_manba_turi, o.c11_sf_tasdiq, o.c11_hedef_obyekt_id)
    RETURNING id INTO v_yangi;
  END IF;$eski$, $yangi$o.c11_manba_turi, o.c11_sf_tasdiq, o.c11_hedef_obyekt_id, CASE WHEN o.operatsiya = 'prixod' AND v_birligi = o.birligi THEN o.narx END)
    RETURNING id INTO v_yangi;
  END IF;
  -- Narx kirimga tegishli: bekor bo'lgan kirimning kuzatuvi «oxirgi narx»da qolmaydi, tuzatilganiga esa o'sha narx ko'chadi (birlik o'zgarsa ko'chmaydi).
  IF o.operatsiya = 'prixod' THEN
    SELECT k.narx INTO v_keyin FROM public.t2_ombor_narx_keyin k WHERE k.kompaniya_id = p_kompaniya_id AND k.harakat_id = o.id;
    SELECT k.* INTO v_kz FROM public.t2_narx_kuzatuv k
     WHERE k.kompaniya_id = p_kompaniya_id AND k.manba_tur = 'prixod' AND k.manba_id = o.id AND k.holat = 'faol' ORDER BY k.id DESC LIMIT 1;
    IF FOUND THEN
      v_nr := public.t2_narx_kuzatuv_bekor_v1(p_kompaniya_id, p_actor_id, v_kz.id, v_kz.versiya);
      IF v_yangi IS NOT NULL AND v_birligi = o.birligi THEN
        v_nr := public._t2_haqiqiy_narx_kirim_v1(p_kompaniya_id, p_actor_id, pg_catalog.md5('ombor_tuzat_narx:' || p_operation_id::text)::uuid, v_yangi,
          v_kz.narx, v_kz.nds_holati, v_kz.narx_xom, v_kz.ishonch, coalesce(v_kz.manba_snapshot, '{}'::jsonb), 'yoq');
      END IF;
    END IF;
    IF v_keyin IS NOT NULL AND v_yangi IS NOT NULL AND v_birligi = o.birligi
       AND NOT EXISTS (SELECT 1 FROM public.t2_ombor_narx_keyin k WHERE k.kompaniya_id = p_kompaniya_id AND k.harakat_id = v_yangi) THEN
      PERFORM public._t2_ombor_narx_keyin_yoz_v1(p_actor_id, p_kompaniya_id, v_yangi, v_keyin);
    END IF;
  END IF;$yangi$]]);

-- Ta'minot: kam kelgan xaridda yetishmagan miqdor yana «sotib olish»ga qaytadi (kelgan xarid haqiqatda kelgan miqdori bilan sanaladi, ortig'i bilan emas).
select pg_temp.rol_yama('public.t2_zayavka_xarid_oldim_v1', array[
  array[$eski$select coalesce(sum(miqdor), 0) into v_olingan from public.t2_zayavka_xarid$eski$, $yangi$select coalesce(sum(case when holat = 'keldi' then least(miqdor, coalesce(keldi_miqdor, miqdor)) else miqdor end), 0) into v_olingan from public.t2_zayavka_xarid$yangi$]]);
select pg_temp.rol_yama('public.t2_zayavka_navbatim_v1', array[
  array[$eski$coalesce((select sum(x.miqdor) from public.t2_zayavka_xarid x$eski$, $yangi$coalesce((select sum(case when x.holat = 'keldi' then least(x.miqdor, coalesce(x.keldi_miqdor, x.miqdor)) else x.miqdor end) from public.t2_zayavka_xarid x$yangi$]]);

-- АОСР: nazoratchi qabul qilgan akt matni asosiy forma va eski yozish yo'li bilan ham o'zgarmaydi. Eski yo'lda faqat hali yo'q imzolangan nusxa (pdf_url) qo'shiladi, borini va izohni almashtirib bo'lmaydi.
select pg_temp.rol_yama('public.t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)', array[
  array[$eski$    if m ? 'holat' and (m->>'holat') = 'tasdiqlangan' and v_holat is distinct from 'tasdiqlangan' then$eski$, $yangi$    -- Qarshi tomon qabul qilgan akt muzlagan (aosr_tahrir_v1 bilan bir xil qoida): faqat o'zgarishsiz saqlash o'tadi.
    if v_holat = 'tasdiqlangan' and exists (select 1 from t2_aosr a, jsonb_each_text(m) e
         where a.id = p_id and to_jsonb(a) ? e.key and nullif(to_jsonb(a) ->> e.key, '') is distinct from nullif(e.value, '')) then
      return jsonb_build_object('ok', false, 'code', 'TASDIQLANGAN', 'error', 'Tasdiqlangan akt o''zgartirilmaydi');
    end if;
    if m ? 'holat' and (m->>'holat') = 'tasdiqlangan' and v_holat is distinct from 'tasdiqlangan' then$yangi$]]);
select pg_temp.rol_yama('public.t2_aosr_yoz', array[
  array[$eski$        'bordagi_versiya', v_bordagi, 'siz_yuborgan', p_kutilgan_versiya);
    END IF;
    UPDATE t2_aosr SET$eski$, $yangi$        'bordagi_versiya', v_bordagi, 'siz_yuborgan', p_kutilgan_versiya);
    END IF;
    IF EXISTS (SELECT 1 FROM t2_aosr a WHERE a.id = p_id AND a.holat = 'tasdiqlangan') THEN
      IF p_pdf_url IS NULL OR EXISTS (SELECT 1 FROM t2_aosr a WHERE a.id = p_id AND (COALESCE(p_raqam, a.raqam) IS DISTINCT FROM a.raqam OR COALESCE(p_ish_nomi, a.ish_nomi) IS DISTINCT FROM a.ish_nomi
           OR COALESCE(p_boshlanish_sana, a.boshlanish_sana) IS DISTINCT FROM a.boshlanish_sana OR COALESCE(p_tugash_sana, a.tugash_sana) IS DISTINCT FROM a.tugash_sana
           OR COALESCE(p_bajarilgan, a.bajarilgan) IS DISTINCT FROM a.bajarilgan
           OR COALESCE(p_izoh, a.izoh) IS DISTINCT FROM a.izoh OR (NULLIF(a.pdf_url, '') IS NOT NULL AND p_pdf_url IS DISTINCT FROM a.pdf_url))) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'TASDIQLANGAN', 'error', 'Tasdiqlangan akt o''zgartirilmaydi');
      END IF;
      p_holat := NULL;
    END IF;
    UPDATE t2_aosr SET$yangi$]]);

-- Shartnoma koeffitsienti: shartnoma darajasida ikkinchi saqlash ham yangilaydi (ilgari umumiy indeksga urilib, noyoblik xatosi berardi).
select pg_temp.rol_yama('public.t2_nakrutka_koef_saqla_v1(bigint,bigint,bigint,text,numeric,uuid)', array[
  array[$eski$  insert into public.t2_nakrutka_koef(kompaniya_id, shartnoma_id, koef_kod, qiymat, actor_id)
    values (p_kompaniya_id, p_shartnoma_id, p_koef_kod, p_qiymat, p_actor_id)
    on conflict (kompaniya_id, koef_kod) where shartnoma_id is null$eski$, $yangi$  insert into public.t2_nakrutka_koef(kompaniya_id, shartnoma_id, koef_kod, qiymat, actor_id)
    select p_kompaniya_id, p_shartnoma_id, p_koef_kod, p_qiymat, p_actor_id where p_shartnoma_id is null
    on conflict (kompaniya_id, koef_kod) where shartnoma_id is null$yangi$]]);

-- F-2 ko'rigi: storno va yangi hajm bir ishda bo'lsa saqlash qoidasi bilan bir xil tekshiriladi.
select pg_temp.rol_yama('public.t2_f2_qoralama_preview_v1(bigint,bigint,bigint,jsonb)', array[
  array[$eski$if v_dub <> v_bor then return$eski$, $yangi$if public._t2_f2_takror_xato(p_qatorlar) then return$yangi$]]);

-- To'lov tahriri: to'lov va avans manfiy bo'lmaydi (yozishdagi qoida bilan bir xil).
select pg_temp.rol_yama('public.t2_tolov_tahrir(bigint,numeric,date,text,text,integer)', array[
  array[$eski$  update t2_tolov set
    summa$eski$, $yangi$  if exists (select 1 from t2_tolov t where t.id = p_tolov_id and (p_summa is not null or p_tur is not null)
       and coalesce(p_tur, t.tur) in ('avans','tolov') and coalesce(p_summa, t.summa) < 0) then
    return jsonb_build_object('ok', false, 'sabab', 'summa', 'code', 'SUMMA_MANFIY', 'xabar', 'To''lov va avans summasi musbat bo''lishi kerak. Qaytarilgan pul uchun «qaytarim» turini tanlang');
  end if;

  update t2_tolov set
    summa$yangi$]]);

-- Faktura: boshqa kompaniya ishlatgan operation_id begona faktura raqamini qaytarmaydi.
select pg_temp.rol_yama('public.t2_faktura_yoz', array[
  array[$eski$    SELECT id INTO v_id FROM t2_faktura WHERE operation_id = p_operation_id;
    IF v_id IS NOT NULL THEN$eski$, $yangi$    SELECT id INTO v_id FROM t2_faktura WHERE operation_id = p_operation_id;
    IF v_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM t2_faktura f WHERE f.id = v_id AND f.kompaniya_id = p_kompaniya_id) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND', 'error', 'Bu so''rov raqami band, qayta yuboring');
    END IF;
    IF v_id IS NOT NULL THEN$yangi$]]);

-- Sayt tekshiruvi: hamkorning obyektini faqat nazorat qiladigan tomon tekshiradi (buyurtmachi, texnik va mualliflik nazorati, inspeksiya, loyihachi, bosh pudratchi). Laboratoriya, subpudratchi, yetkazuvchi emas.
select pg_temp.rol_yama('public.t2_nazorat_tekshiruv_yoz_v1(bigint,bigint,uuid,bigint,bigint,bigint,date,text,text,jsonb,text,boolean,integer)', array[
  array[$eski$    v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);
    if v_ij is distinct from ob.kompaniya_id$eski$, $yangi$    if coalesce(public._t2_yonalish_munosabat_kalit_v1(case when a.taklif_kompaniya_id = p_kompaniya_id then a.taklif_rol else a.qabul_rol end), '')
       <> all (array['buyurtmachi','buyurtmachi_davlat','direksiya','investor','bosh_pudratchi','loyihachi','ekspertiza','texnadzor','mualliflik_nazorati','inspeksiya']) then
      return jsonb_build_object('ok', false, 'code', 'TEKSHIRUV_ROL', 'error', 'Bu aloqada tekshiruv yozish huquqi yo''q: tekshiruvni buyurtmachi yoki nazorat tomoni yozadi');
    end if;
    v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);
    if v_ij is distinct from ob.kompaniya_id$yangi$]]);

-- Laboratoriya namunasi: obyekt faqat o'ziniki, «lab_protokol» bilan ochilgan yoki faol aloqada shu laboratoriyaga so'rov kelgan obyekt bo'ladi; aloqa ham o'ziniki va faol. Ilgari istalgan raqam yozilardi.
select pg_temp.rol_yama('public.t2_lab_namuna_yoz_v1', array[
  array[$eski$  insert into public.t2_lab_namuna (kompaniya_id, aloqa_id, obyekt_id,$eski$, $yangi$  if nullif(mm->>'aloqa_id', '') is not null and not exists (select 1 from public.t2_tomon_aloqa a where a.id = (mm->>'aloqa_id')::bigint and a.holat = 'faol' and p_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)) then
    return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Faol aloqa topilmadi');
  end if;
  if nullif(mm->>'obyekt_id', '') is not null and not exists (select 1 from public.t2_obyekt o where o.id = (mm->>'obyekt_id')::bigint
       and (o.kompaniya_id = p_kompaniya_id or public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'lab_protokol', 'taqdim', o.id)
            or exists (select 1 from public.t2_lab_sinov_sorov s join public.t2_tomon_murojaat t on t.id = s.murojaat_id join public.t2_tomon_aloqa a on a.id = t.aloqa_id and a.holat = 'faol'
                        where s.lab_kompaniya_id = p_kompaniya_id and s.obyekt_id = o.id))) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOPIQ', 'error', 'Bu obyekt sizga ochilmagan');
  end if;
  insert into public.t2_lab_namuna (kompaniya_id, aloqa_id, obyekt_id,$yangi$]]);

-- Imzochi «loyiha» darajasida butun loyihaga tegadi: hamkor uni faqat obyekt egasi loyihaning o'zini ochgan bo'lsa yozadi. Ilgari bitta obyekt ochilgan buyurtmachi qolgan obyektlarga ham o'z imzochisini qo'yardi.
select pg_temp.rol_yama('public.t2_obyekt_imzochi_saqla_v1', array[
  array[$eski$  if p_daraja = 'loyiha' and k.o_loyiha_id is null then return jsonb_build_object('ok', false, 'code', 'LOYIHA_YOQ'); end if;
$eski$, $yangi$  if p_daraja = 'loyiha' and k.o_loyiha_id is null then return jsonb_build_object('ok', false, 'code', 'LOYIHA_YOQ'); end if;
  if p_daraja = 'loyiha' and not k.o_egasi and not exists (select 1 from public.t2_tomon_grant g join public.t2_tomon_aloqa a on a.id = g.aloqa_id and a.holat = 'faol'
       where g.holat = 'faol' and g.resurs = 'obyekt_holat' and 'korish' = any (g.amallar) and g.loyiha_id = k.o_loyiha_id
         and g.oluvchi_kompaniya_id = p_kompaniya_id and g.beruvchi_kompaniya_id = k.o_egasi_id) then
    return jsonb_build_object('ok', false, 'code', 'LOYIHA_YOPIQ', 'error', 'Sizga butun loyiha ochilmagan: imzochini obyekt darajasida kiriting');
  end if;
$yangi$]]);

-- Obyekt puli: moliya o'qish huquqi yetadi (darvozadagi qoida bilan bir xil, buxgalter). smeta, fakt va F-2 ruxsatlari avvalgidek so'raladi; shaxsiy taqiqni darvoza tekshiradi.
select pg_temp.rol_yama('public.t2_object_financials_v1(bigint,bigint,bigint[])', array[
  array[$eski$perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'object.read');$eski$, $yangi$if not public.t2_permission_allowed_v2(p_kompaniya_id,p_actor_id,'financial.read') then perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'object.read'); end if;$yangi$]]);
select pg_temp.rol_yama('public.t2_object_ostatka_paket_v1(bigint,bigint,bigint[])', array[
  array[$eski$perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'object.read');$eski$, $yangi$if not public.t2_permission_allowed_v2(p_kompaniya_id,p_actor_id,'financial.read') then perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'object.read'); end if;$yangi$]]);
select pg_temp.rol_yama('public.t2_kesh_financials_v1(bigint,bigint,bigint[])', array[
  array[$eski$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read');$eski$, $yangi$if not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read') then perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read'); end if;$yangi$]]);
select pg_temp.rol_yama('public.t2_kesh_ostatka_paket_v1(bigint,bigint,bigint[])', array[
  array[$eski$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read');$eski$, $yangi$if not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read') then perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read'); end if;$yangi$]]);

notify pgrst, 'reload schema';
commit;
