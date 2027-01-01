-- 20270303131000 — xarid kirimini qaytarish (storno) va xarid -> ombor -> smeta qatori zanjiri. Faqat ADDITIVE:
-- mavjud SQL funksiya QAYTA YOZILMAYDI (20270212009300, 20270212009200, 20270301190000 o'z holicha qoladi).
--
-- Nega: «Keldi» xato bosilsa (boshqa miqdor, boshqa mol) uni qaytarib bo'lmasdi: t2_ombor_tuzat_v1 faqat markaziy ombor yozuvini
-- (c11_sklad_id) tuzatadi, t2_zayavka_xarid_bekor_v1 esa faqat kelmagan xaridni.
--
-- a) t2_zayavka_xarid_storno_v1 — obyekt qoldig'idan ayiradi, asl kirimni 'bekor' qiladi (sarf sifatida YOZILMAYDI: M-29 va tannarx
--    uni ishlatilgan deb sanamasin — 20270301190000 dagi obyekt tomoni bilan bir xil qoida), xaridni 'olindi' ga, so'rovni qolgan
--    kirimlar bo'yicha qaytaradi. Zanjirning keyingi bo'g'ini ishlatgan kirim (qoldiq yetmasa, davr yopiq, qarz/provodka, АОСР, laboratoriya,
--    javobgar tasdig'i) qaytarilmaydi: har biriga alohida kod, hech narsa o'zgarmaydi.
-- b) t2_erp_taminot.smeta_qator_id + t2_zayavka_qator_bogla_v1 — so'rovni smeta qatoriga ixtiyoriy bog'lash (nomdan taxmin qilinmaydi, smeta o'zgarmaydi).
-- c) t2_zayavka_zanjir_v1 — o'qish: smeta qatori -> xarid / buyurtma -> ombor kirimi -> M-29. Yo'q bo'g'in NULL. Narx faqat hozir ham ko'radigan rolga.
-- d) t2_zayavka_kirimlar_v1 — o'qish: qabul qiluvchiga oxirgi kelgan xaridlar (t2_zayavka_navbatim_v1 da faqat kutilayotganlari bor).
-- e) t2_zayavka_xarid_tolov_bekor_v1 + t2_zayavka_tolangan_v1 — «To'landi» belgisini buxgalter qaytaradi. To'langan xarid kirimi qaytarilmaydi (TOLANGAN): avval belgi,
--    keyin kirim. Aks holda xarid boshi berk qolardi (t2_zayavka_xarid_bekor_v1 to'langanini rad etadi) va to'lov boshqa miqdorga tegishli bo'lib qolardi.
-- f) Korzinka: qaytarilgan kirim t2_korzinka ko'rinishida chiqmaydi, tiklanmaydi va butunlay o'chirilmaydi; xaridga bog'langan faol kirim korzinkaga tashlanmaydi
--    (yagona yo'l — shu yerdagi storno). Bazaning o'zida, trigger bilan: korzinka funksiyalari qayta yozilmaydi. QAYTA YOZILGAN KO'RINISH: t2_korzinka (ustunlari o'sha).
begin;
set local lock_timeout = '3s';

do $pre$
declare t text;
begin
  foreach t in array array['t2_zayavka_xarid', 't2_erp_taminot', 't2_sklad_harakat', 't2_sklad_qoldiq', 't2_sklad_mjsh_kirim', 't2_sklad_kirish_nazorat', 't2_bux_davr',
    't2_bux_provodka', 't2_qarz_asos', 't2_aosr_jurnal_yozuv', 't2_lab_protokol', 't2_narx_kuzatuv', 't2_maydon_material_sorov', 't2_buyurtma', 't2_buyurtma_qator',
    't2_birja_rfq_qator', 't2_korzinka', 't2_m29_chiqim_qator', 't2_m29_hujjat', 't2_procurement_request_operation', 't2_onboarding_command_log'] loop
    if to_regclass('public.' || t) is null then raise exception '20270303131000: jadval yo''q: %', t; end if;
  end loop;
  foreach t in array array['_t2_zayavka_takror(uuid,bigint,text)', '_t2_zayavka_jurnal(uuid,bigint,text,jsonb)', 't2_actor_kompaniya_azo_tekshir(bigint,bigint)',
    't2_require_permission_v2(bigint,bigint,text)', 't2_permission_allowed_v2(bigint,bigint,text)', 't2_audit_yoz(bigint,text,text,bigint,text,text,text)',
    't2_narx_kuzatuv_bekor_v1(bigint,bigint,bigint,integer)'] loop
    if to_regprocedure('public.' || t) is null then raise exception '20270303131000: funksiya yo''q: %', t; end if;
  end loop;
end $pre$;

-- ===================================================================== 1. Ustunlar
-- Qaytarilgan kirimlar tarixi: [{harakat_id, miqdor, xarid_miqdor, keldi_kim, keldi_vaqt, sabab, kim, vaqt}] — xarid qayta kelganda ham eski kirim zanjirda ko'rinadi.
alter table public.t2_zayavka_xarid add column if not exists storno_tarix jsonb not null default '[]'::jsonb;
comment on column public.t2_zayavka_xarid.storno_tarix is 'Qaytarilgan (storno) kirimlar: harakat_id, miqdor, kim/qachon qabul qilgan, sabab, kim/qachon qaytargan. Faqat t2_zayavka_xarid_storno_v1 qo''shadi.';
-- «To'landi» belgisi qaytarilganlari: xarid keyin bekor qilinsa ham iz xaridning o'zida qoladi.
alter table public.t2_zayavka_xarid add column if not exists tolov_tarix jsonb not null default '[]'::jsonb;
comment on column public.t2_zayavka_xarid.tolov_tarix is 'Qaytarilgan «to''landi» belgilari: belgilagan, belgilangan, izoh, oy_yopiq, sabab, kim, vaqt. Faqat t2_zayavka_xarid_tolov_bekor_v1 qo''shadi.';
-- Yetkazuvchiga qaytarilgan miqdor (20270303132000 yozadi). 0 dan katta bo'lsa kirim stornosi yopiq: qaytarish dalolatnomasi shu kirimga tayangan.
alter table public.t2_zayavka_xarid add column if not exists qaytarilgan numeric not null default 0 check (qaytarilgan >= 0);
-- Smeta qatoriga ixtiyoriy bog': qator butunlay o'chirilsa bog' uziladi, so'rov qoladi.
alter table public.t2_erp_taminot add column if not exists smeta_qator_id bigint references public.t2_qator(id) on delete set null;
create index if not exists t2_erp_taminot_smeta_qator_ix on public.t2_erp_taminot (smeta_qator_id) where smeta_qator_id is not null;
comment on column public.t2_erp_taminot.smeta_qator_id is 'So''rov qaysi smeta resursi uchun (ixtiyoriy, odam tanlaydi). NULL = bog''lanmagan. Faqat t2_zayavka_qator_bogla_v1 yozadi.';

-- ===================================================================== 2. Ichki: takror so'rov mazmuni bilan solishtiriladi
-- _t2_zayavka_takror buyruq va aktorni tekshiradi; bu yerda ma'lumot izi ham: o'sha raqam boshqa mazmun bilan kelsa — ziddiyat.
create or replace function public._t2_zayavka_takror_iz_v1(p_operation_id uuid, p_actor_id bigint, p_buyruq text, p_iz text)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v jsonb := public._t2_zayavka_takror(p_operation_id, p_actor_id, p_buyruq);
begin
  if v is null or v->>'code' = 'OPERATION_ID_CONFLICT' then return v; end if;
  if v->>'iz' is distinct from p_iz then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
  return v - 'iz';
end $function$;

-- ===================================================================== 3. Kirimni qaytarish
-- Qulf tartibi: xarid -> so'rov -> kirim yozuvi va qoldiq. «Keldi» (xarid -> qoldiq -> so'rov) bilan bir so'rov ustida o'zaro qulflanib
-- qolmaslik uchun shu so'rovning HAMMA xaridi id tartibida qulflanadi: qo'shni xaridning «Keldi»si so'rov qulfidan oldin shu yerda kutadi.
create or replace function public.t2_zayavka_xarid_storno_v1(p_actor_id bigint, p_kompaniya_id bigint, p_xarid_id bigint, p_sabab text,
  p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_prev jsonb; v_iz text; x public.t2_zayavka_xarid; z public.t2_erp_taminot; h public.t2_sklad_harakat; k record;
  v_sabab text := nullif(btrim(coalesce(p_sabab, '')), ''); v_zid bigint; v_bor numeric; v_rad numeric; v_sof numeric; v_yangi numeric; v_holat text;
  v_nazorat int := 0; v_natija jsonb; v_boshqa numeric; v_xarid numeric;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive');
  if length(coalesce(v_sabab, '')) < 5 then return jsonb_build_object('ok', false, 'code', 'SABAB_QISQA', 'kamida', 5); end if;
  if length(v_sabab) > 500 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  v_iz := md5(jsonb_build_object('k', p_kompaniya_id, 'x', p_xarid_id, 's', v_sabab)::text);
  perform pg_advisory_xact_lock(hashtextextended('zayavka_xarid_storno:' || p_operation_id::text, 0));
  v_prev := public._t2_zayavka_takror_iz_v1(p_operation_id, p_actor_id, 'zayavka_xarid_storno_v1', v_iz);
  if v_prev is not null then return v_prev; end if;

  select zayavka_id into v_zid from public.t2_zayavka_xarid where id = p_xarid_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'XARID_TOPILMADI'); end if;
  perform 1 from public.t2_zayavka_xarid where zayavka_id = v_zid order by id for update;
  select * into x from public.t2_zayavka_xarid where id = p_xarid_id;
  if x.holat <> 'keldi' then
    return jsonb_build_object('ok', false, 'code',
      case when x.holat = 'olindi' and jsonb_array_length(x.storno_tarix) > 0 then 'KIRIM_ALLAQACHON_BEKOR' when x.holat = 'olindi' then 'KIRIM_YOQ' else 'HOLAT_NOTOGRI' end,
      'holat', x.holat);
  end if;
  select * into z from public.t2_erp_taminot where id = x.zayavka_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_TOPILMADI'); end if;
  if z.status = 'closed' then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_YOPILGAN'); end if;
  if x.tolov_holat = 'tolandi' then return jsonb_build_object('ok', false, 'code', 'TOLANGAN'); end if;
  if x.qaytarilgan > 0 then return jsonb_build_object('ok', false, 'code', 'QAYTARISH_BOR', 'miqdor', x.qaytarilgan, 'birligi', x.birligi); end if;
  select * into h from public.t2_sklad_harakat where id = x.sklad_harakat_id and kompaniya_id = p_kompaniya_id and obyekt_id = x.obyekt_id
     and operatsiya = 'prixod' and manba = 'zayavka_xarid' for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'KIRIM_TOPILMADI'); end if;
  -- Kirim shu migratsiyadan oldin korzinkaga tashlangan (qoldiq ayirilgan, xarid esa «keldi» qolgan): avval korzinkadan tiklanadi, keyin shu yerda qaytariladi.
  if coalesce(h.holat, 'faol') <> 'faol' then return jsonb_build_object('ok', false, 'code', 'KIRIM_KORZINKADA'); end if;
  -- Kam kelgan xaridning yetishmagani boshqa xarid bilan olingan bo'lishi mumkin: yana kutiladigan miqdor so'rovning qolganidan oshmaydi, aks holda ortiqcha majburiyat chiqardi.
  select coalesce(sum(case when y.holat = 'keldi' then least(y.miqdor, coalesce(y.keldi_miqdor, y.miqdor)) else y.miqdor end), 0) into v_boshqa
    from public.t2_zayavka_xarid y where y.zayavka_id = z.id and y.id <> x.id and y.holat <> 'bekor';
  v_xarid := least(x.miqdor, z.requested_qty - v_boshqa);
  if v_xarid <= 0 then return jsonb_build_object('ok', false, 'code', 'SOROV_TOLGAN', 'soralgan', z.requested_qty, 'boshqa', v_boshqa, 'birligi', x.birligi); end if;

  -- Zanjirning keyingi bo'g'ini shu kirimga tayangan bo'lsa — avval o'sha bo'g'in qaytariladi.
  if exists (select 1 from public.t2_sklad_mjsh_kirim m where m.sklad_harakat_id = h.id) then
    return jsonb_build_object('ok', false, 'code', 'MJSH_TASDIQLAGAN'); end if;
  if exists (select 1 from public.t2_bux_davr d where d.kompaniya_id = p_kompaniya_id and d.holat = 'yopiq' and d.oy = date_trunc('month', h.sana)::date) then
    return jsonb_build_object('ok', false, 'code', 'DAVR_YOPIQ', 'oy', to_char(h.sana, 'YYYY-MM')); end if;
  if exists (select 1 from public.t2_qarz_asos a where a.kompaniya_id = p_kompaniya_id and a.sklad_harakat_id = h.id and a.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'QARZ_ASOSI_BOR'); end if;
  -- Provodka o'chmaydi (storno — minus qator): hisob juftligi bo'yicha yig'indi nol bo'lmasa — hali kuchda.
  if exists (select 1 from public.t2_bux_provodka p
              where p.kompaniya_id = p_kompaniya_id
                and ((p.manba_tur = 'm29' and p.manba_id = h.id)
                  or (p.manba_tur in ('ombor_kirim', 'qarz_yetkazish') and p.manba_id in (select a.id from public.t2_qarz_asos a
                        where a.kompaniya_id = p_kompaniya_id and a.sklad_harakat_id = h.id)))
              group by p.manba_tur, p.manba_id, p.dt_kod, p.kt_kod having sum(p.summa) <> 0) then
    return jsonb_build_object('ok', false, 'code', 'PROVODKA_BOR'); end if;
  if exists (select 1 from public.t2_aosr_jurnal_yozuv j where j.kompaniya_id = p_kompaniya_id and j.kirim_id = h.id and j.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'AOSR_BOGLANGAN'); end if;
  if exists (select 1 from public.t2_sklad_kirish_nazorat n join public.t2_lab_protokol l on l.id = n.lab_protokol_id
              where n.kompaniya_id = p_kompaniya_id and n.sklad_harakat_id = h.id and n.holat <> 'bekor' and l.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'LAB_BOGLANGAN'); end if;

  -- Ishlatilgan yoki ko'chirilgan mol qaytarilmaydi: qoldiq manfiyga tushmaydi. Boshqa kirimning rad etilgan (karantindagi) miqdori «bor» hisoblanmaydi.
  select q.qoldiq into v_bor from public.t2_sklad_qoldiq q where q.kompaniya_id = p_kompaniya_id and q.obyekt_id = h.obyekt_id and q.nomi = h.nomi for update;
  select coalesce(sum(n.rad_miqdor), 0) into v_rad from public.t2_sklad_kirish_nazorat n join public.t2_sklad_harakat b on b.id = n.sklad_harakat_id
   where n.obyekt_id = h.obyekt_id and n.holat = 'faol' and n.natija = 'rad' and b.id <> h.id and b.nomi = h.nomi;
  if v_bor is null or v_bor - v_rad < h.obyomi then
    return jsonb_build_object('ok', false, 'code', 'QOLDIQ_YETMAYDI', 'qoldiq', v_bor, 'karantin', v_rad, 'kirim', h.obyomi, 'birligi', h.birligi); end if;

  update public.t2_sklad_qoldiq set qoldiq = qoldiq - h.obyomi, versiya = versiya + 1, oxirgi_harakat = now()
   where kompaniya_id = p_kompaniya_id and obyekt_id = h.obyekt_id and nomi = h.nomi;
  -- Xarid qatori kirimdan OLDIN: korzinka qo'riqchisi (8-bo'lim) faqat stornosi yozilgan xarid kirimini bekor qildiradi.
  update public.t2_zayavka_xarid set holat = 'olindi', miqdor = v_xarid, keldi_miqdor = null, keldi_kim = null, keldi_vaqt = null, sklad_harakat_id = null,
      storno_tarix = storno_tarix || jsonb_build_array(jsonb_build_object('harakat_id', h.id, 'miqdor', h.obyomi, 'xarid_miqdor', x.miqdor, 'keldi_kim', x.keldi_kim, 'keldi_vaqt', x.keldi_vaqt,
        'sabab', v_sabab, 'kim', p_actor_id, 'vaqt', now()))
   where id = x.id;
  update public.t2_sklad_harakat set holat = 'bekor', izoh = left(concat_ws(' | ', nullif(izoh, ''), 'Kirim bekor qilindi: ' || v_sabab), 1000) where id = h.id;
  update public.t2_sklad_kirish_nazorat set holat = 'bekor', yopish_sabab = left('Xarid kirimi bekor qilindi: ' || v_sabab, 1000), yopdi_actor_id = p_actor_id, yopildi = now()
   where kompaniya_id = p_kompaniya_id and sklad_harakat_id = h.id and holat = 'faol';
  get diagnostics v_nazorat = row_count;
  -- Bekor qilingan kirimning narx kuzatuvi ham hisobdan chiqadi (narx domenining o'z funksiyasi; narx o'zgarmaydi).
  for k in select n.id, n.versiya from public.t2_narx_kuzatuv n where n.kompaniya_id = p_kompaniya_id and n.manba_tur = 'prixod' and n.manba_id = h.id and n.holat = 'faol' loop
    perform public.t2_narx_kuzatuv_bekor_v1(p_kompaniya_id, p_actor_id, k.id, k.versiya);
  end loop;

  -- So'rovning yetkazilgani: qolgan kirimlar yig'indisi (ortiq kelganda miqdor so'ralgangacha kesilgan bo'lishi mumkin — faqat ayirish xato berardi).
  -- Omborda qolgani bo'yicha: yetkazuvchiga qisman qaytarilgan qo'shni xaridda keldi_miqdor to'lov uchun, ombor yozuvi — haqiqatda qolgani.
  select coalesce((select sum(q.obyomi) from public.t2_zayavka_xarid y join public.t2_sklad_harakat q on q.id = y.sklad_harakat_id where y.zayavka_id = z.id and y.holat = 'keldi'), 0)
       + coalesce((select sum(m.obyomi) from public.t2_sklad_harakat m
            where m.kompaniya_id = p_kompaniya_id and m.operatsiya = 'prixod' and m.holat = 'faol' and m.c11_sklad_id is not null and m.c11_storno_of_id is null
              and m.manba <> 'ombor_tuzat_storno_v1' and m.izoh ~ ('заявка №' || z.id || '([^0-9]|$)')
              and not exists (select 1 from public.t2_sklad_harakat r where r.kompaniya_id = m.kompaniya_id and r.holat = 'faol'
                    and ((r.c11_juft_id = m.id and r.manba = 'ombor_tuzat_storno_v1') or r.c11_storno_of_id = m.id))), 0) into v_sof;
  v_yangi := least(z.delivered_qty, greatest(v_sof, z.delivered_qty - h.obyomi, 0));
  -- Bekor qilingan so'rov bekorligicha qoladi (faqat yetkazilgan miqdor to'g'rilanadi); xarid bor, demak kirimsiz holat — 'ordered'.
  v_holat := case when z.status not in ('partially_delivered', 'delivered') then z.status when v_yangi <= 0 then 'ordered'
                  when v_yangi < z.requested_qty then 'partially_delivered' else 'delivered' end;
  update public.t2_erp_taminot set status = v_holat, delivered_qty = v_yangi, version = version + 1 where id = z.id returning * into z;
  insert into public.t2_procurement_request_operation (kompaniya_id, operation_id, request_id, action, result_version)
    values (p_kompaniya_id, md5('zayavka_xarid_storno:' || p_kompaniya_id || ':' || p_operation_id)::uuid, z.id, 'transition', z.version);

  perform public.t2_audit_yoz(p_kompaniya_id, 'zayavka_xarid_storno', 'taminot', x.obyekt_id,
    format('xarid=%s; zayavka=%s; harakat=%s; miqdor=%s; xarid_miqdori=%s->%s; holat=%s; yetkazilgan=%s; nazorat_bekor=%s; sabab=%s; actor_id=%s; operation_id=%s',
      x.id, z.id, h.id, h.obyomi, x.miqdor, v_xarid, v_holat, v_yangi, v_nazorat > 0, v_sabab, p_actor_id, p_operation_id), 'actor:' || p_actor_id, null);
  v_natija := jsonb_build_object('ok', true, 'xarid_id', x.id, 'harakat_id', h.id, 'miqdor', h.obyomi, 'birligi', h.birligi, 'qoldiq_keyin', v_bor - h.obyomi,
    'zayavka_id', z.id, 'zayavka_holat', v_holat, 'yetkazildi', v_yangi, 'nazorat_bekor', v_nazorat > 0,
    'xarid_oldin', x.miqdor, 'xarid_miqdor', v_xarid);
  perform public._t2_zayavka_jurnal(p_operation_id, p_actor_id, 'zayavka_xarid_storno_v1', v_natija || jsonb_build_object('iz', v_iz));
  return v_natija;
end $function$;
comment on function public.t2_zayavka_xarid_storno_v1(bigint, bigint, bigint, text, uuid) is
  'Xarid kirimini qaytarish: obyekt qoldig''idan ayiriladi, kirim yozuvi bekor bo''ladi (sarf emas), xarid yana «olindi», so''rov qolgan kirimlar bo''yicha. Ruxsat «Keldi» bilan bir xil (warehouse.receive).';

-- ===================================================================== 4. So'rovni smeta qatoriga bog'lash (NULL — bog'ni olib tashlash)
create or replace function public.t2_zayavka_qator_bogla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_zayavka_id bigint, p_qator_id bigint,
  p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_prev jsonb; v_iz text; z public.t2_erp_taminot; q record; v_natija jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.write');
  v_iz := md5(jsonb_build_object('k', p_kompaniya_id, 'z', p_zayavka_id, 'q', p_qator_id)::text);
  v_prev := public._t2_zayavka_takror_iz_v1(p_operation_id, p_actor_id, 'zayavka_qator_bogla_v1', v_iz);
  if v_prev is not null then return v_prev; end if;
  select * into z from public.t2_erp_taminot where id = p_zayavka_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_TOPILMADI'); end if;
  if p_qator_id is not null then
    select t.id, t.obyekt_id, t.tur, t.versiya_holat into q from public.t2_qator t join public.t2_obyekt o on o.id = t.obyekt_id
     where t.id = p_qator_id and o.kompaniya_id = p_kompaniya_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'QATOR_TOPILMADI'); end if;
    if q.obyekt_id is distinct from z.obyekt_id then return jsonb_build_object('ok', false, 'code', 'QATOR_BOSHQA_OBYEKT'); end if;
    if q.versiya_holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'QATOR_ESKI_VERSIYA'); end if;
    if q.tur not in ('rs', 'mat', 'ob') then return jsonb_build_object('ok', false, 'code', 'QATOR_RESURS_EMAS'); end if;
  end if;
  if z.smeta_qator_id is distinct from p_qator_id then
    update public.t2_erp_taminot set smeta_qator_id = p_qator_id where id = z.id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'zayavka_qator_bogla', 'taminot', z.obyekt_id,
      format('zayavka=%s; oldin=%s; keyin=%s; actor_id=%s', z.id, coalesce(z.smeta_qator_id::text, '-'), coalesce(p_qator_id::text, '-'), p_actor_id), 'actor:' || p_actor_id, null);
  end if;
  v_natija := jsonb_build_object('ok', true, 'zayavka_id', z.id, 'smeta_qator_id', p_qator_id);
  perform public._t2_zayavka_jurnal(p_operation_id, p_actor_id, 'zayavka_qator_bogla_v1', v_natija || jsonb_build_object('iz', v_iz));
  return v_natija;
end $function$;
comment on function public.t2_zayavka_qator_bogla_v1(bigint, bigint, bigint, bigint, uuid) is
  'So''rovni o''z obyektining faol smeta resursiga bog''laydi yoki bog''ni oladi (NULL). Smeta o''zgarmaydi, nomdan taxmin yo''q. Ruxsat: procurement.write.';

-- ===================================================================== 5. Zanjir (o'qish)
-- So'rovning smeta qatori: qo'lda bog'langani -> «Maydon» talabnomasidagi resurs -> tender qatori. Bir nechta turli qator chiqsa — noaniq (NULL, soni aytiladi).
create or replace function public._t2_zayavka_smeta_qator_v1(p_kompaniya_id bigint, p_zayavka_id bigint, out qator_id bigint, out manba text, out noaniq int)
language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
-- versiya: tarix — bog' id bo'yicha; almashtirilgan qator ham o'z belgisi (versiya_holat) bilan ko'rsatiladi.
declare v_ids bigint[]; z record;
begin
  noaniq := 0;
  select t.smeta_qator_id, t.obyekt_id into z from public.t2_erp_taminot t where t.id = p_zayavka_id and t.kompaniya_id = p_kompaniya_id;
  if not found then return; end if;
  if z.smeta_qator_id is not null then qator_id := z.smeta_qator_id; manba := 'zayavka'; return; end if;
  select array_agg(distinct m.resurs_qator_id) into v_ids from public.t2_maydon_material_sorov m where m.kompaniya_id = p_kompaniya_id and m.zayavka_id = p_zayavka_id;
  manba := 'maydon';
  if v_ids is null then
    select array_agg(distinct q.id) into v_ids
      from public.t2_birja_rfq_qator r join public.t2_qator q on q.id = r.smeta_qator_id and q.obyekt_id = z.obyekt_id
     where r.kompaniya_id = p_kompaniya_id
       and (r.zayavka_id = p_zayavka_id or exists (select 1 from public.t2_buyurtma_qator b where b.rfq_qator_id = r.id and b.kompaniya_id = p_kompaniya_id and b.zayavka_id = p_zayavka_id));
    manba := 'tender';
  end if;
  if cardinality(v_ids) = 1 then qator_id := v_ids[1]; return; end if;
  manba := null; noaniq := coalesce(cardinality(v_ids), 0);
end $function$;
comment on function public._t2_zayavka_smeta_qator_v1(bigint, bigint) is
  'Ichki: so''rovning smeta qatori (qo''lda -> maydon talabnomasi -> tender). versiya: tarix — faqat id bo''yicha bog''.';

create or replace function public._t2_zayavka_buyurtma_qatorlari_v1(p_kompaniya_id bigint, p_idlar bigint[], p_narx boolean)
returns jsonb language sql stable security definer set search_path to 'public', 'pg_temp'
as $function$
  select jsonb_agg(jsonb_build_object('buyurtma_id', b.id, 'qator_id', q.id, 'nomi', q.nom, 'birligi', q.birlik, 'miqdor', q.miqdor, 'holat', b.holat, 'yetkazuvchi', k.nom,
      'narx', case when p_narx then q.narx end,
      'kirimlar', (select jsonb_agg(jsonb_build_object('harakat_id', h.id, 'sana', h.sana, 'miqdor', h.obyomi, 'bekor', coalesce(h.holat, 'faol') <> 'faol', 'sabab', null) order by h.id)
                     from public.t2_sklad_harakat h where h.kompaniya_id = p_kompaniya_id and h.buyurtma_id = b.id and h.buyurtma_qator_id = q.id and h.operatsiya = 'prixod')) order by q.id)
    from public.t2_buyurtma_qator q join public.t2_buyurtma b on b.id = q.buyurtma_id left join public.t2_kompaniya k on k.id = b.ijrochi_kompaniya_id
   where q.id = any (p_idlar) and q.kompaniya_id = p_kompaniya_id
$function$;

create or replace function public.t2_zayavka_zanjir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_zayavka_id bigint default null, p_qator_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_idlar bigint[]; v_id bigint; z record; s record; v_nx boolean; v_nb boolean; v_zanjir jsonb := '[]'::jsonb; v_yetim jsonb; v_kim text := 'actor:' || p_actor_id;
  v_korish boolean; v_jami int := 1; c_chek constant int := 30;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if (p_zayavka_id is null) = (p_qator_id is null) then return jsonb_build_object('ok', false, 'code', 'ZANJIR_KIRISH'); end if;
  v_korish := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.write')
    or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive')
    or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'accounting.write');
  -- Narx: xaridniki hozir faqat «To'lash» ro'yxatida (accounting.write), buyurtmaniki buyurtma tafsilotida (procurement.read / supply.*). Yangi ochiqlik yo'q.
  v_nx := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'accounting.write');
  v_nb := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'supply.offer')
    or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'supply.fulfil');

  if p_zayavka_id is not null then
    if not exists (select 1 from public.t2_erp_taminot t where t.id = p_zayavka_id and t.kompaniya_id = p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_TOPILMADI'); end if;
    -- O'z so'rovini yuborgan odam (usta) xarid ruxsatisiz ham uning yo'lini ko'radi.
    if not v_korish and not exists (select 1 from public.t2_erp_taminot t where t.id = p_zayavka_id and t.requested_by = v_kim) then
      return jsonb_build_object('ok', false, 'code', 'PERMISSION_DENIED'); end if;
    v_idlar := array[p_zayavka_id];
  else
    if not v_korish then return jsonb_build_object('ok', false, 'code', 'PERMISSION_DENIED'); end if;
    if not exists (select 1 from public.t2_qator q join public.t2_obyekt o on o.id = q.obyekt_id where q.id = p_qator_id and o.kompaniya_id = p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'QATOR_TOPILMADI'); end if;
    with n as (
      select t.id from public.t2_erp_taminot t where t.smeta_qator_id = p_qator_id and t.kompaniya_id = p_kompaniya_id
      union select m.zayavka_id from public.t2_maydon_material_sorov m where m.resurs_qator_id = p_qator_id and m.kompaniya_id = p_kompaniya_id
      union select r.zayavka_id from public.t2_birja_rfq_qator r where r.smeta_qator_id = p_qator_id and r.kompaniya_id = p_kompaniya_id and r.zayavka_id is not null
      union select b.zayavka_id from public.t2_birja_rfq_qator r join public.t2_buyurtma_qator b on b.rfq_qator_id = r.id and b.kompaniya_id = p_kompaniya_id
             where r.smeta_qator_id = p_qator_id and r.kompaniya_id = p_kompaniya_id and b.zayavka_id is not null)
    select array_agg(n.id order by n.id desc) into v_idlar
      from n cross join lateral public._t2_zayavka_smeta_qator_v1(p_kompaniya_id, n.id) y where y.qator_id = p_qator_id;
    v_jami := coalesce(cardinality(v_idlar), 0);
    v_idlar := v_idlar[1:c_chek];
    select public._t2_zayavka_buyurtma_qatorlari_v1(p_kompaniya_id, array_agg(b.id), v_nb) into v_yetim
      from public.t2_birja_rfq_qator r join public.t2_buyurtma_qator b on b.rfq_qator_id = r.id and b.kompaniya_id = p_kompaniya_id
     where r.smeta_qator_id = p_qator_id and r.kompaniya_id = p_kompaniya_id and r.zayavka_id is null and b.zayavka_id is null;
  end if;

  foreach v_id in array coalesce(v_idlar, array[]::bigint[]) loop
    select t.*, o.nom obyekt_nom into z from public.t2_erp_taminot t left join public.t2_obyekt o on o.id = t.obyekt_id where t.id = v_id;
    select * into s from public._t2_zayavka_smeta_qator_v1(p_kompaniya_id, v_id);
    v_zanjir := v_zanjir || jsonb_build_array(jsonb_build_object(
      'zayavka', jsonb_build_object('id', z.id, 'nomi', z.item_text, 'miqdor', z.requested_qty, 'birligi', z.unit, 'holat', z.status, 'yetkazildi', z.delivered_qty,
        'obyekt_id', z.obyekt_id, 'obyekt', z.obyekt_nom),
      -- versiya: tarix — id bo'yicha; versiya_holat ekranda «eski smeta» belgisi uchun.
      'smeta', (select jsonb_build_object('qator_id', q.id, 'kod', q.kod, 'nomi', q.nom, 'birligi', q.birlik, 'hajm', q.hajm, 'versiya_holat', q.versiya_holat, 'manba', s.manba)
                  from public.t2_qator q where q.id = s.qator_id and q.obyekt_id = z.obyekt_id),
      'smeta_noaniq', s.noaniq,
      'xaridlar', (select jsonb_agg(jsonb_build_object('id', x.id, 'holat', x.holat, 'miqdor', x.miqdor, 'birligi', x.birligi, 'yetkazuvchi', x.yetkazuvchi, 'olindi', x.olindi,
            'narx', case when v_nx then x.narx end,
            -- To'lov ma'lumoti: narx kabi faqat narx ko'radigan odamga.
            'tolov_tarix', case when v_nx and jsonb_array_length(x.tolov_tarix) > 0 then (select jsonb_agg(jsonb_build_object('belgilangan', e->'belgilangan', 'vaqt', e->'vaqt', 'sabab', e->'sabab') order by k)
                  from jsonb_array_elements(x.tolov_tarix) with ordinality tt(e, k)) end,
            'kirimlar', (select jsonb_agg(w.r order by w.hid) from (
                select h.id hid, jsonb_build_object('harakat_id', h.id, 'sana', h.sana, 'miqdor', h.obyomi, 'bekor', false, 'sabab', null) r
                  from public.t2_sklad_harakat h where h.id = x.sklad_harakat_id
                union all
                select (e->>'harakat_id')::bigint, jsonb_build_object('harakat_id', (e->>'harakat_id')::bigint, 'sana', (select h.sana from public.t2_sklad_harakat h where h.id = (e->>'harakat_id')::bigint),
                       'miqdor', (e->>'miqdor')::numeric, 'bekor', true, 'sabab', e->>'sabab')
                  from jsonb_array_elements(x.storno_tarix) e) w)) order by x.id)
          from public.t2_zayavka_xarid x where x.zayavka_id = z.id and x.kompaniya_id = p_kompaniya_id),
      'buyurtmalar', public._t2_zayavka_buyurtma_qatorlari_v1(p_kompaniya_id, (select array_agg(b.id) from public.t2_buyurtma_qator b
            left join public.t2_birja_rfq_qator r on r.id = b.rfq_qator_id and r.kompaniya_id = p_kompaniya_id
           where b.kompaniya_id = p_kompaniya_id and coalesce(b.zayavka_id, r.zayavka_id) = z.id), v_nb),
      -- Xaridsiz qabul: markaziy ombor kirimi (so'rov raqami yozuvda) yoki so'rovga id bilan bog'langan kirim.
      'ombor_kirimlari', (select jsonb_agg(jsonb_build_object('harakat_id', h.id, 'sana', h.sana, 'miqdor', h.obyomi, 'sabab', null, 'bekor', coalesce(h.holat, 'faol') <> 'faol'
              or exists (select 1 from public.t2_sklad_harakat r where r.kompaniya_id = p_kompaniya_id and r.holat = 'faol'
                   and ((r.c11_juft_id = h.id and r.manba = 'ombor_tuzat_storno_v1') or r.c11_storno_of_id = h.id))) order by h.id)
          from public.t2_sklad_harakat h where h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod' and h.buyurtma_qator_id is null
           and coalesce(h.manba, '') not in ('zayavka_xarid', 'ombor_tuzat_storno_v1')
           and (h.c11_taminot_id = z.id or (h.c11_sklad_id is not null and h.izoh ~ ('заявка №' || z.id || '([^0-9]|$)')))),
      -- M-29: faqat smeta qatoriga yozilgan chiqim. Qaysi kirimdan ketgani yozilmagan — bog'lab ko'rsatilmaydi.
      'm29', (select jsonb_agg(m.r order by m.hid desc) from (select h.id hid, jsonb_build_object('harakat_id', h.id, 'hujjat_id', c.m29_hujjat_id, 'davr', d.davr,
                'miqdor', c.miqdor, 'birligi', h.birligi, 'usul', c.usul, 'bekor', coalesce(h.holat, 'faol') <> 'faol') r
            from public.t2_m29_chiqim_qator c join public.t2_sklad_harakat h on h.id = c.sklad_harakat_id left join public.t2_m29_hujjat d on d.id = c.m29_hujjat_id
           where c.qator_id = s.qator_id and c.kompaniya_id = p_kompaniya_id order by h.id desc limit 50) m)));
  end loop;
  return jsonb_build_object('ok', true, 'zanjirlar', v_zanjir, 'jami', v_jami, 'zayavkasiz_buyurtmalar', v_yetim, 'narx_ochiq', jsonb_build_object('xarid', v_nx, 'buyurtma', v_nb));
end $function$;
comment on function public.t2_zayavka_zanjir_v1(bigint, bigint, bigint, bigint) is
  'Smeta qatori -> xarid/buyurtma -> ombor kirimi (qaytarilgani belgisi bilan) -> M-29. Faqat yozilgan bog''lar, nomdan taxmin yo''q; yo''q bo''g''in NULL. STABLE. versiya: tarix — qator id bo''yicha, versiya_holat qaytariladi.';

-- ===================================================================== 6. Oxirgi kelgan xaridlar (o'qish, pulsiz)
create or replace function public.t2_zayavka_kirimlar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_qidiruv text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v jsonb; n int; v_q text := lower(nullif(btrim(left(coalesce(p_qidiruv, ''), 100)), ''));
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive');
  select count(*) into n from public.t2_zayavka_xarid x join public.t2_obyekt o on o.id = x.obyekt_id
   where x.kompaniya_id = p_kompaniya_id and x.holat = 'keldi' and (p_obyekt_id is null or x.obyekt_id = p_obyekt_id) and (v_q is null or position(v_q in lower(concat_ws(' ', x.nomi, x.yetkazuvchi, o.nom, '№' || x.id, '№' || x.zayavka_id))) > 0);
  select jsonb_agg(s.r order by s.keldi_vaqt desc, s.id desc) into v from (
    select x.id, x.keldi_vaqt, jsonb_build_object('id', x.id, 'zayavka_id', x.zayavka_id, 'obyekt_id', x.obyekt_id, 'obyekt', o.nom, 'nomi', x.nomi, 'birligi', x.birligi,
      'miqdor', x.miqdor, 'keldi_miqdor', x.keldi_miqdor, 'yetkazuvchi', x.yetkazuvchi, 'keldi_vaqt', x.keldi_vaqt, 'harakat_id', x.sklad_harakat_id) r
      from public.t2_zayavka_xarid x join public.t2_obyekt o on o.id = x.obyekt_id
     where x.kompaniya_id = p_kompaniya_id and x.holat = 'keldi' and (p_obyekt_id is null or x.obyekt_id = p_obyekt_id) and (v_q is null or position(v_q in lower(concat_ws(' ', x.nomi, x.yetkazuvchi, o.nom, '№' || x.id, '№' || x.zayavka_id))) > 0)
     order by x.keldi_vaqt desc, x.id desc limit 30) s;
  return jsonb_build_object('ok', true, 'kirimlar', coalesce(v, '[]'::jsonb), 'jami', n);
end $function$;
comment on function public.t2_zayavka_kirimlar_v1(bigint, bigint, bigint, text) is 'Qabul qiluvchiga oxirgi 30 ta kelgan xarid, eskisi p_qidiruv bilan topiladi (kirimni qaytarish uchun). Narxsiz. STABLE; warehouse.receive.';

-- ===================================================================== 7. «To'landi» belgisini qaytarish (buxgalter)
-- Faqat belgi: pul yozuvi yaratilmaydi ham, o'chmaydi ham («To'landi» ning o'zi kabi). Kim va qachon belgilagani audit yozuvida qoladi.
-- Belgi qo'yilgan oy (Toshkent vaqti) buxgalteriyada yopilganmi. Faqat ogohlantirish uchun: belgi pul yozuvi emas, taqiq qo'yilmaydi.
create or replace function public._t2_zayavka_oy_yopiq_v1(p_kompaniya_id bigint, p_vaqt timestamptz) returns boolean
language sql stable security definer set search_path to 'public', 'pg_temp'
as $function$
  select exists (select 1 from public.t2_bux_davr d where d.kompaniya_id = p_kompaniya_id and d.holat = 'yopiq' and d.oy = date_trunc('month', p_vaqt at time zone 'Asia/Tashkent')::date)
$function$;

create or replace function public.t2_zayavka_xarid_tolov_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_xarid_id bigint, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_prev jsonb; v_iz text; x public.t2_zayavka_xarid; v_natija jsonb; v_yopiq boolean; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), '');
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'accounting.write');
  if length(coalesce(v_sabab, '')) < 5 then return jsonb_build_object('ok', false, 'code', 'SABAB_QISQA', 'kamida', 5); end if;
  if length(v_sabab) > 500 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  v_iz := md5(jsonb_build_object('k', p_kompaniya_id, 'x', p_xarid_id, 's', v_sabab)::text);
  select * into x from public.t2_zayavka_xarid where id = p_xarid_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'XARID_TOPILMADI'); end if;
  v_prev := public._t2_zayavka_takror_iz_v1(p_operation_id, p_actor_id, 'zayavka_xarid_tolov_bekor_v1', v_iz);
  if v_prev is not null then return v_prev; end if;
  if x.tolov_holat <> 'tolandi' then return jsonb_build_object('ok', false, 'code', 'TOLANMAGAN'); end if;
  -- To'langan paytda qisman qaytarilgan mol: «kelgan» miqdor to'langanicha turgan edi, endi omborda qolganiga tenglashadi (qaytarilgani yana to'lovga chiqmasin).
  v_yopiq := public._t2_zayavka_oy_yopiq_v1(p_kompaniya_id, x.tolandi);
  update public.t2_zayavka_xarid set tolov_holat = 'tolanmagan', tolagan = null, tolandi = null, tolov_izoh = null,
      tolov_tarix = tolov_tarix || jsonb_build_array(jsonb_build_object('belgilagan', x.tolagan, 'belgilangan', x.tolandi, 'izoh', x.tolov_izoh, 'oy_yopiq', v_yopiq, 'sabab', v_sabab, 'kim', p_actor_id, 'vaqt', now())),
      keldi_miqdor = case when x.holat = 'keldi' and x.qaytarilgan > 0 then coalesce((select h.obyomi from public.t2_sklad_harakat h where h.id = x.sklad_harakat_id), x.keldi_miqdor) else x.keldi_miqdor end
   where id = x.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'zayavka_xarid_tolov_bekor', 'taminot', x.obyekt_id,
    format('xarid=%s; zayavka=%s; belgilagan=%s; belgilangan=%s; oy_yopiq=%s; izoh=%s; sabab=%s; actor_id=%s; operation_id=%s', x.id, x.zayavka_id, coalesce(x.tolagan::text, '-'),
      coalesce(x.tolandi::text, '-'), v_yopiq, coalesce(x.tolov_izoh, '-'), v_sabab, p_actor_id, p_operation_id), 'actor:' || p_actor_id, null);
  v_natija := jsonb_build_object('ok', true, 'xarid_id', x.id, 'oy_yopiq', v_yopiq);
  perform public._t2_zayavka_jurnal(p_operation_id, p_actor_id, 'zayavka_xarid_tolov_bekor_v1', v_natija || jsonb_build_object('iz', v_iz));
  return v_natija;
end $function$;
comment on function public.t2_zayavka_xarid_tolov_bekor_v1(bigint, bigint, bigint, text, uuid) is '«To''landi» belgisini qaytarish (faqat belgi, pul yozuvi emas). Ruxsat «To''landi» bilan bir xil (accounting.write).';

create or replace function public.t2_zayavka_tolangan_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qidiruv text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v jsonb; n int; v_q text := lower(nullif(btrim(left(coalesce(p_qidiruv, ''), 100)), ''));
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'accounting.write');
  select count(*) into n from public.t2_zayavka_xarid x join public.t2_obyekt o on o.id = x.obyekt_id where x.kompaniya_id = p_kompaniya_id and x.tolov_holat = 'tolandi' and (v_q is null or position(v_q in lower(concat_ws(' ', x.nomi, x.yetkazuvchi, o.nom, '№' || x.id, '№' || x.zayavka_id))) > 0);
  select jsonb_agg(s.r order by s.tolandi desc nulls last, s.id desc) into v from (
    select x.id, x.tolandi, jsonb_build_object('id', x.id, 'zayavka_id', x.zayavka_id, 'obyekt', o.nom, 'nomi', x.nomi, 'birligi', x.birligi, 'miqdor', coalesce(x.keldi_miqdor, x.miqdor),
      'narx', x.narx, 'summa', case when x.narx is null then null else x.narx * coalesce(x.keldi_miqdor, x.miqdor) end, 'yetkazuvchi', x.yetkazuvchi, 'holat', x.holat, 'qaytarilgan', x.qaytarilgan, 'tolandi', x.tolandi,
      'oy_yopiq', public._t2_zayavka_oy_yopiq_v1(p_kompaniya_id, x.tolandi)) r
      from public.t2_zayavka_xarid x join public.t2_obyekt o on o.id = x.obyekt_id
     where x.kompaniya_id = p_kompaniya_id and x.tolov_holat = 'tolandi' and (v_q is null or position(v_q in lower(concat_ws(' ', x.nomi, x.yetkazuvchi, o.nom, '№' || x.id, '№' || x.zayavka_id))) > 0)
     order by x.tolandi desc nulls last, x.id desc limit 30) s;
  return jsonb_build_object('ok', true, 'xaridlar', coalesce(v, '[]'::jsonb), 'jami', n);
end $function$;
comment on function public.t2_zayavka_tolangan_v1(bigint, bigint, text) is 'Buxgalterga oxirgi 30 ta «to''landi» deb belgilangan xarid, eskisi p_qidiruv bilan topiladi (belgini qaytarish uchun). Narx QQS siz, noma''lum bo''lsa NULL. STABLE; accounting.write.';

-- ===================================================================== 8. Korzinka qo'riqchisi
-- Korzinka (document.write) stornoning barcha tekshiruvini chetlab o'tardi: qaytarilgan kirimni «tiklash» qoldiqni ikkinchi marta qo'shadi, «butunlay o'chirish» esa tarixni yo'qotadi.
create or replace function public._t2_zayavka_kirim_qoriq_trg() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
begin
  if tg_op = 'UPDATE' and new.holat = 'bekor' then
    if exists (select 1 from public.t2_zayavka_xarid x where x.sklad_harakat_id = old.id and x.holat = 'keldi') then raise exception 'KIRIM_XARIDDAN' using errcode = 'P0001'; end if;
  elsif exists (select 1 from public.t2_zayavka_xarid x where x.kompaniya_id = old.kompaniya_id and (old.c11_taminot_id is null or x.zayavka_id = old.c11_taminot_id)
      and x.storno_tarix @> jsonb_build_array(jsonb_build_object('harakat_id', old.id))) then
    raise exception 'KIRIM_QAYTARILGAN' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $function$;
drop trigger if exists t2_zayavka_kirim_qoriq_upd on public.t2_sklad_harakat;
create trigger t2_zayavka_kirim_qoriq_upd before update of holat on public.t2_sklad_harakat for each row
  when (old.manba = 'zayavka_xarid' and old.holat is distinct from new.holat) execute function public._t2_zayavka_kirim_qoriq_trg();
drop trigger if exists t2_zayavka_kirim_qoriq_del on public.t2_sklad_harakat;
create trigger t2_zayavka_kirim_qoriq_del before delete on public.t2_sklad_harakat for each row
  when (old.manba = 'zayavka_xarid') execute function public._t2_zayavka_kirim_qoriq_trg();
create index if not exists t2_zayavka_xarid_harakat_ix on public.t2_zayavka_xarid (sklad_harakat_id) where sklad_harakat_id is not null;

-- 20270212003800 dagi ta'rif, faqat ombor qismiga bitta shart qo'shilgan (ustunlar, tartib va grantlar o'sha).
create or replace view public.t2_korzinka as
 select t2_obyekt.id, t2_obyekt.nom as nomi, 't2_obyekt'::text as jadval, t2_obyekt.kompaniya_id, t2_obyekt.yangilandi as ochirilgan_vaqt,
        null::bigint as ochirgan_id
   from t2_obyekt where t2_obyekt.holat = 'bekor'
 union all
 select t2_shaxsiy_smeta.id, t2_shaxsiy_smeta.nom, 't2_shaxsiy_smeta'::text, t2_shaxsiy_smeta.kompaniya_id, t2_shaxsiy_smeta.yangilandi,
        null::bigint
   from t2_shaxsiy_smeta where t2_shaxsiy_smeta.holat = 'bekor'
 union all
 select t2_sklad_harakat.id, t2_sklad_harakat.nomi, 't2_sklad_harakat'::text, t2_sklad_harakat.kompaniya_id, t2_sklad_harakat.yaratildi,
        null::bigint
   from t2_sklad_harakat where t2_sklad_harakat.holat = 'bekor'
    -- Xarid bo'limida qaytarilgan kirim korzinkada emas: uni tiklash yoki o'chirish mumkin emas.
    and not (t2_sklad_harakat.manba is not distinct from 'zayavka_xarid' and exists (select 1 from t2_zayavka_xarid x where x.zayavka_id = t2_sklad_harakat.c11_taminot_id
      and x.storno_tarix @> jsonb_build_array(jsonb_build_object('harakat_id', t2_sklad_harakat.id))))
 union all
 select l.id, l.nom, 't2_loyiha'::text, l.kompaniya_id, a.vaqt, a.kim_id
   from t2_loyiha l join t2_arxiv_yozuv a on a.tur = 'loyiha' and a.rid = l.id where l.holat = 'bekor'
 union all
 select s.id, btrim(coalesce(s.raqam, '') || ' ' || coalesce(s.nom, '')), 't2_shartnoma'::text, s.kompaniya_id, a.vaqt, a.kim_id
   from t2_shartnoma s join t2_arxiv_yozuv a on a.tur = 'shartnoma' and a.rid = s.id where s.holat = 'bekor'
 union all
 select k.id, k.nom, 't2_kontragent'::text, k.kompaniya_id, a.vaqt, a.kim_id
   from t2_kontragent k join t2_arxiv_yozuv a on a.tur = 'kontragent' and a.rid = k.id where k.holat = 'bekor'
 union all
 select r.id, 'AOSR ' || coalesce(r.raqam, ''), 't2_aosr'::text, r.kompaniya_id, a.vaqt, a.kim_id
   from t2_aosr r join t2_arxiv_yozuv a on a.tur = 'aosr' and a.rid = r.id where r.holat = 'bekor'
 union all
 select f.id, 'F2 ' || coalesce(f.raqam, ''), 't2_akt'::text, f.kompaniya_id, a.vaqt, a.kim_id
   from t2_akt f join t2_arxiv_yozuv a on a.tur = 'akt' and a.rid = f.id where f.holat = 'bekor';

-- ===================================================================== 9. Grantlar
revoke all on function public._t2_zayavka_oy_yopiq_v1(bigint, timestamptz) from public, anon, authenticated;
revoke all on function public._t2_zayavka_takror_iz_v1(uuid, bigint, text, text) from public, anon, authenticated;
revoke all on function public._t2_zayavka_smeta_qator_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_zayavka_buyurtma_qatorlari_v1(bigint, bigint[], boolean) from public, anon, authenticated;
revoke all on function public.t2_zayavka_xarid_storno_v1(bigint, bigint, bigint, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_zayavka_qator_bogla_v1(bigint, bigint, bigint, bigint, uuid) from public, anon, authenticated;
revoke all on function public.t2_zayavka_zanjir_v1(bigint, bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_zayavka_kirimlar_v1(bigint, bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.t2_zayavka_xarid_tolov_bekor_v1(bigint, bigint, bigint, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_zayavka_tolangan_v1(bigint, bigint, text) from public, anon, authenticated;
revoke all on function public._t2_zayavka_kirim_qoriq_trg() from public, anon, authenticated;
grant execute on function public.t2_zayavka_xarid_storno_v1(bigint, bigint, bigint, text, uuid) to service_role;
grant execute on function public.t2_zayavka_qator_bogla_v1(bigint, bigint, bigint, bigint, uuid) to service_role;
grant execute on function public.t2_zayavka_zanjir_v1(bigint, bigint, bigint, bigint) to service_role;
grant execute on function public.t2_zayavka_kirimlar_v1(bigint, bigint, bigint, text) to service_role;
grant execute on function public.t2_zayavka_xarid_tolov_bekor_v1(bigint, bigint, bigint, text, uuid) to service_role;
grant execute on function public.t2_zayavka_tolangan_v1(bigint, bigint, text) to service_role;
notify pgrst, 'reload schema';
commit;
