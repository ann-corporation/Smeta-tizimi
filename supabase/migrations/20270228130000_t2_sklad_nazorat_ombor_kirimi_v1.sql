-- Kirish nazorati: MARKAZIY OMBOR kirimi (t2_sklad_harakat.obyekt_id IS NULL) ham tekshiriladi.
-- O'zgaradi (boshqa hech narsa emas):
--  1) t2_sklad_kirish_nazorat_yoz_v1: kirim sharti - "obyekt_id = obyekt" YOKI "obyektsiz kirim, ombor shu kompaniyaniki va boshqa obyektga (faol) bog'lanmagan".
--  2) _t2_sklad_kirish_rad_qorovul: karantin faqat OBYEKT kirimidagi rad partiyaga (h.obyekt_id = new.obyekt_id) - markaziy ombordagi rad partiya
--     obyekt qoldig'ida yo'q, shuning uchun obyekt chiqimini bloklamaydi.
-- Imzo, ruxsatlar (grant) va pul mantig'i o'zgarmaydi. Asos: 20270212014200.
begin;
create or replace function public.t2_sklad_kirish_nazorat_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_harakat_id bigint, p_qator_id bigint, p_document_id bigint, p_protokol_id bigint,
  p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
-- versiya: tarix (smeta qatori faqat id + obyekt tegishliligi bo'yicha tekshiriladi)
declare
  m jsonb := coalesce(p_malumot, '{}'::jsonb); h record; v_old public.t2_sklad_kirish_nazorat; v_id bigint;
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
  v_natija text := nullif(btrim(coalesce(m->>'natija', '')), ''); v_izoh text := nullif(btrim(coalesce(m->>'izoh', '')), '');
  v_tur text := nullif(btrim(coalesce(m->>'sertifikat_turi', '')), ''); v_raqam text := nullif(btrim(coalesce(m->>'sertifikat_raqam', '')), '');
  v_sana date; v_amal date; v_tsana date; v_yh_sana date; v_rad numeric; v_ogoh text[] := array[]::text[];
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_old from public.t2_sklad_kirish_nazorat where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'natija', v_old.natija, 'rad_miqdor', v_old.rad_miqdor, 'qayta', true); end if;

  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  select x.id, x.sana, x.nomi, x.birligi, x.obyomi into h from public.t2_sklad_harakat x
   where x.id = p_harakat_id and x.kompaniya_id = p_kompaniya_id and x.operatsiya = 'prixod'
     and (x.obyekt_id = p_obyekt_id
       or (x.obyekt_id is null
         and exists (select 1 from public.t2_sklad_mustaqil s where s.id = x.c11_sklad_id and s.kompaniya_id = p_kompaniya_id)
         and not exists (select 1 from public.t2_sklad_bog b where b.sklad_id = x.c11_sklad_id and b.holat = 'faol' and b.obyekt_id <> p_obyekt_id)))
     and coalesce(x.holat, 'faol') = 'faol' and x.obyomi > 0;
  if not found then return jsonb_build_object('ok', false, 'code', 'KIRIM_TOPILMADI', 'error', 'Ombor kirimi topilmadi (shu obyektning yoki boshqa obyektga bog''lanmagan omborning faol kirimi bo''lishi kerak)'); end if;
  select * into v_old from public.t2_sklad_kirish_nazorat where sklad_harakat_id = h.id and holat <> 'bekor';
  if found then return jsonb_build_object('ok', false, 'code', 'NAZORAT_BOR', 'id', v_old.id, 'error', 'Bu kirim allaqachon tekshirilgan: tuzatish uchun avval yozuvni sabab bilan bekor qiling'); end if;

  if v_natija is null or v_natija not in ('qabul', 'izohli', 'rad') then
    return jsonb_build_object('ok', false, 'code', 'NATIJA', 'error', 'Natija: qabul | izohli | rad'); end if;
  if v_natija <> 'qabul' and (v_izoh is null or length(v_izoh) < 3) then
    return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'error', '«Izohli» yoki «rad» uchun sabab yozing'); end if;
  if v_tur is not null and v_tur not in ('sertifikat', 'pasport', 'deklaratsiya') then
    return jsonb_build_object('ok', false, 'code', 'SERTIFIKAT_TURI', 'error', 'Sifat hujjati turi: sertifikat | pasport | deklaratsiya'); end if;
  begin
    v_sana := nullif(m->>'sertifikat_sana', '')::date; v_amal := nullif(m->>'sertifikat_amal_gacha', '')::date;
    v_tsana := coalesce(nullif(m->>'tekshiruv_sana', '')::date, v_bugun); v_yh_sana := nullif(m->>'yetkazuvchi_hujjat_sana', '')::date;
    v_rad := nullif(replace(coalesce(m->>'rad_miqdor', ''), ',', '.'), '')::numeric;
  exception when others then return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Sana yoki miqdor formati noto''g''ri'); end;
  if v_tsana > v_bugun or v_tsana < h.sana then
    return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI', 'error', 'Tekshiruv sanasi kirim sanasidan oldin yoki kelajakda bo''lishi mumkin emas'); end if;
  if v_sana is not null and v_sana > v_tsana then
    return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI', 'error', 'Sifat hujjati sanasi tekshiruvdan keyin bo''lishi mumkin emas'); end if;
  if v_amal is not null and v_amal < v_tsana and v_natija = 'qabul' then
    return jsonb_build_object('ok', false, 'code', 'SERTIFIKAT_MUDDATI_OTGAN', 'error', 'Sifat hujjatining amal muddati o''tgan: «izohli» yoki «rad» tanlang'); end if;
  if v_natija = 'rad' then
    v_rad := coalesce(v_rad, h.obyomi);
    if v_rad <= 0 or v_rad > h.obyomi then
      return jsonb_build_object('ok', false, 'code', 'RAD_MIQDOR', 'error', 'Rad miqdori 0 dan katta va kirim miqdoridan oshmasligi kerak'); end if;
  else v_rad := null; end if;
  if p_qator_id is not null and not exists (select 1 from public.t2_qator q where q.id = p_qator_id and q.obyekt_id = p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'QATOR_BEGONA', 'error', 'Ish shu obyektga tegishli emas'); end if;
  if p_document_id is not null and not exists (select 1 from public.t2_document_registry d where d.id = p_document_id and d.kompaniya_id = p_kompaniya_id and d.canonical_storage_status = 'stored') then
    return jsonb_build_object('ok', false, 'code', 'FAYL_BEGONA', 'error', 'Fayl sizning kompaniyangizniki emas yoki hali saqlanmagan'); end if;
  if p_protokol_id is not null and not exists (select 1 from public.t2_lab_protokol l where l.id = p_protokol_id and l.kompaniya_id = p_kompaniya_id and l.obyekt_id = p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'PROTOKOL_BEGONA', 'error', 'Laboratoriya protokoli shu obyektga tegishli emas'); end if;
  if v_raqam is null then v_ogoh := array_append(v_ogoh, 'sertifikat_yoq'); end if;
  if p_document_id is null then v_ogoh := array_append(v_ogoh, 'fayl_yoq'); end if;
  if coalesce(m->>'lab_namuna', '') in ('true', '1') and p_protokol_id is null then v_ogoh := array_append(v_ogoh, 'lab_kutilmoqda'); end if;

  insert into public.t2_sklad_kirish_nazorat (kompaniya_id, obyekt_id, sklad_harakat_id, qator_id, yetkazuvchi_hujjat, yetkazuvchi_hujjat_sana,
    sertifikat_turi, sertifikat_raqam, sertifikat_sana, sertifikat_bergan, sertifikat_amal_gacha, document_id, natija, izoh, rad_miqdor,
    tekshirdi_actor_id, tekshirdi_fio, tekshiruv_sana, lab_namuna, lab_protokol_id, operation_id)
  values (p_kompaniya_id, p_obyekt_id, h.id, p_qator_id, left(nullif(btrim(coalesce(m->>'yetkazuvchi_hujjat', '')), ''), 200), v_yh_sana,
    v_tur, left(v_raqam, 200), v_sana, left(nullif(btrim(coalesce(m->>'sertifikat_bergan', '')), ''), 300), v_amal, p_document_id, v_natija, left(v_izoh, 1000), v_rad,
    p_actor_id, left(nullif(btrim(coalesce(m->>'tekshirdi_fio', '')), ''), 200), v_tsana,
    coalesce(m->>'lab_namuna', '') in ('true', '1') or p_protokol_id is not null, p_protokol_id, p_operation_id)
  returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'kirish_nazorat_yozildi', 'sklad', p_obyekt_id,
    format('nazorat_id=%s; harakat_id=%s; natija=%s; rad=%s; actor_id=%s', v_id, h.id, v_natija, coalesce(v_rad::text, '-'), p_actor_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'natija', v_natija, 'rad_miqdor', v_rad, 'ogoh', to_jsonb(v_ogoh));
end $$;

create or replace function public._t2_sklad_kirish_rad_qorovul() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rad numeric; v_q numeric; v_sabab text;
begin
  if new.obyekt_id is null or new.operatsiya is distinct from 'rasxod' or coalesce(new.holat, 'faol') <> 'faol' or coalesce(new.manba, '') = 'trigger' then return null; end if;
  select sum(k.rad_miqdor), max(k.izoh) into v_rad, v_sabab
    from public.t2_sklad_kirish_nazorat k join public.t2_sklad_harakat h on h.id = k.sklad_harakat_id
   where k.obyekt_id = new.obyekt_id and h.obyekt_id = new.obyekt_id and k.holat = 'faol' and k.natija = 'rad'
     and btrim(h.nomi) = btrim(new.nomi) and h.birligi is not distinct from new.birligi;
  if v_rad is null then return null; end if;
  select s.qoldiq into v_q from public.t2_sklad_qoldiq s where s.obyekt_id = new.obyekt_id and btrim(s.nomi) = btrim(new.nomi);
  if coalesce(v_q, 0) < v_rad then
    raise exception 'KIRISH_RAD_BLOK: «%» - rad etilgan partiya (% %) karantinda, sabab: %. Qaytarilmaguncha («Qaytarildi» belgisi) bu material ishga berilmaydi',
      btrim(new.nomi), v_rad, coalesce(new.birligi, ''), coalesce(v_sabab, '-') using errcode = '23514';
  end if;
  return null;
end $$;
comment on function public.t2_sklad_kirish_nazorat_yoz_v1(bigint, bigint, bigint, bigint, bigint, bigint, bigint, jsonb, uuid) is 'versiya: tarix — smeta qatori faqat id + obyekt tegishliligi bo''yicha tekshiriladi';
commit;
