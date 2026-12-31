-- 20270303210600 — DISK VA TOPSHIRIQ DARVOZASI v1: kompaniya diski va topshiriqlar rolga emas, ruxsatga (capability) qarab ochiladi.
-- Asos: 20270303210000_t2_idora_rollar_v1 (rollar va ruxsatlar), tekshiruv topilmalari 1 va 2.
--
-- NEGA (pglite da takrorlandi):
--   1) _t2_hm_daraja_v1 kuzatuvchi/buyurtmachi/pudratchi dan boshqa HAR rolga 3 (tahrir) berardi: kassir F-2 ni savatga olar, qorovul ish haqi vedomosti nomini ko'rardi.
--      Ish haqi, kadr va buxgalteriya hujjatlarida hech qanday to'siq yo'q edi; ularning QR nusxasi («nashr») ham umumiy papkaga tushardi.
--   2) topshiriq ro'yxatlari faqat usta/brigadir/haydovchini cheklardi, «mendan» esa hech kimni; istalgan a'zo boshqaning topshirig'ini qabul qila olardi.
--
-- ENDI, DISK:
--   document.read yo'q -> 0 (kompaniya diski yopiq; shaxsiy disk va nomma-nom ulashilgan fayl avvalgidek);
--   document.read bor, document.write yo'q -> 1 (ko'rish). ICHKI xodim (birorta yozish ruxsati bor: bugalter, omborchi, usta, kadr ...) qo'shimcha ravishda YANGI fayl qo'sha oladi va
--     FAQAT O'ZI qo'shgan faylni boshqaradi (nom, versiya, savat). Papka, boshqaning fayli, tizim hujjati - yo'q;
--   document.write -> 3; rahbariyat (boss, admin, superadmin, rahbar) -> 4 (avvalgidek).
--   Savat: 3 dan past odam faqat o'z faylini ko'radi.
--   Maxfiy turlar (_t2_hm_maxfiy_turlar_v1 - yagona ro'yxat): ish haqi - payroll.read; mehnat shartnomasi - payroll.read yoki hr.write; kadr hujjati - hr.read; kassa orderi, balans, OSV,
--     bank, akt-sverka - accounting/financial(cash).read; rahbar paneli va boshqaruv hisoboti - financial.read. Smeta va narx hujjatlari - smeta.read (narx.read);
--     F-2, nakopitelniy - f2.read; F-3, faktura, oylik paket - f2.read/financial.read; shartnoma fayli - project.read ham; yuk xati va ombor kirimi - ombor, ta'minot yoki narx ruxsati. Turlar RUXSAT RO'YXATI bilan: document.read faqat summasiz
--     ish hujjatini ochadi (_t2_hm_ochiq_tur_v1); ro'yxatda yo'q tur faqat f2.read egasiga. Ruxsati yo'q odamga nomi ham, mazmuni ham, qidiruv parchasi ham chiqmaydi:
--     Disk, hujjat markazi (registry), kanonik yuklab olish va eski fayl menejerida BIR XIL. Shaxsiy ruxsat (t2_azolik_ruxsat_qoshimcha) ikkala tomonga ishlaydi.
-- ENDI, TOPSHIRIQ:
--   hammasini ko'radi: fakt.write (topshiriq beradigan), f2.approve (texnik qaror) yoki control.company.read (rahbariyat) egasi;
--   qolganlar: o'ziga berilgan, o'zi bergan, javobini kutayotgan yoki bo'limiga manzillangan topshiriq. Ijrochisi ham, bo'limi ham yo'q topshiriq - faqat rahbarlikka;
--   ijrochi harakati (qabul, rad, boshlash, bajarildi) - ijrochi, bo'lim a'zosi yoki rahbarlik; tasdiq/qaytarish/bekor - avvalgidek fakt.write.
--   «Sizdan kutilmoqda» dagi topshiriq kartalari ham shu qoida bilan (_t2_kutilmoqda_asos: faqat ikki topshiriq sharti yamaladi).
-- QAYTA YOZILGAN: _t2_hm_daraja_v1 (to'liq); jonli ta'rifdan yamalgan (langar aynan 1 marta bo'lishi shart): t2_hm_royxat_v1, t2_hm_qidir_v1, t2_hm_faoliyat_v1, t2_hm_tizim_hujjat_v1,
--   t2_disk_yetim_royxat_v1, t2_hm_yuklash_reserve_v1, t2_hm_taqdim_yarat_v1, t2_disk_tizim_yoz_v1, t2_document_canonical_get_v1, t2_document_registry_v1, t2_boss_documents_v1,
--   t2_fayl_explorer_v1, t2_fayl_amal_v1, t2_topshiriqlar_v1, t2_topshiriqlar_bolim_v1, t2_ochiq_savollar_v1, t2_topshiriq_otish_v1, _t2_kutilmoqda_asos.
-- Ma'lumot o'zgarmaydi; bitta kichik qisman indeks. Prodga QO'LLANMAGAN (egasi tasdiqlaydi). t2_qator o'quvchisi yo'q (versiya: texnik).
begin;
set local lock_timeout = '3s';

-- ───────────── 1. Maxfiy hujjat turlari: yagona ro'yxat ─────────────
create or replace function public._t2_hm_tur_asos_v1(p_tur text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select regexp_replace(lower(btrim(coalesce(p_tur, ''))), '^kompaniya_', '') $$;

-- Tizim bergan fayl nomidan tur: QR nusxa («nashr») turi 'hujjat' bo'lib saqlanadi, asl turini faqat nomi aytadi (lib/hr/eksport, lib/buxgalteriya/eksport, lib/rahbar-panel/eksport).
create or replace function public._t2_hm_nom_tur_v1(p_nom text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case
    when p_nom ~ '(^|_)ВЕДОМОСТЬ_ЗП_' then 'ish_haqi'
    when p_nom ~ '(^|_)ТРУДОВОЙ_ДОГОВОР(_|\.|$)' then 'kadr_mehnat'
    when p_nom ~ '(^|_)(ПРИКАЗ_О_ПРИЁМЕ|ПРИКАЗ_ОБ_УВОЛЬНЕНИИ|ПРИКАЗ_ОБ_ОТПУСКЕ|ЛИЧНАЯ_КАРТОЧКА)(_|\.|$)' then 'kadr'
    when p_nom ~ '_(ПКО|РКО)_\d{4}_' then 'kassa_order'
    when p_nom ~ '(^|_)(ФОРМА_1_БАЛАНС|ФОРМА_2_ФИН_РЕЗУЛЬТАТЫ|НДС_РЕЕСТРЫ)_' or p_nom ~ '^QURAI_1C_' then 'bux_hisobot'
    when p_nom ~ '(^|_)ОСВ_\d{4}-' then 'oborot_saldo'
    when p_nom ~ '(^|_)ПЛАТЁЖНЫЕ_ПОРУЧЕНИЯ_' or p_nom ~ '^QURAI_bank_' then 'asl_bank'
    when p_nom ~ '(^|_)АКТ_СВЕРКИ(_|\.|$)' then 'akt_sverki'
    when p_nom ~ '^Panel_rukovoditelya_' then 'rahbar_panel'
    when p_nom ~ '^Management-\d+-' then 'boshqaruv_hisobot'
    else '' end $$;

-- O'zi yuklagan hujjat: turi aytilmagan yoki noma'lum bo'lsa o'ziga ochiq; aniq pulli turlar baribir yopiq.
create or replace function public._t2_hm_ozi_yopiq_v1(p_yopiq text[]) returns text[]
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(array_agg(x order by x), '{}'::text[]) from unnest(p_yopiq) x where x <> all (array['*', 'hujjat', 'boshqa', 'asl_boshqa', 'skan_nusxa']) $$;

-- RUXSAT RO'YXATI. document.read bilan faqat shu yerdagi (summasiz ish hujjati) turlar ochiladi. Ro'yxatda ham, pastdagi pulli katalogda ham yo'q tur - noma'lum:
-- ichida F-2 yoki shartnoma bo'lishi mumkin, shuning uchun faqat f2.read egasiga. Yangi tur qo'shilsa: yo shu yerga, yo katalogga (sinov lib/hujjat-katalog bilan solishtiradi).
create or replace function public._t2_hm_ochiq_tur_v1(p_tur text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select /* hse_hodisa_surat: kim ko'rishini 20270303204200 hal qiladi */ p_tur ~ '^(aosr|jurnal|lab|xavf|akt_sinov|loyiha)(_|$)' or p_tur = any (string_to_array(
    'chizma chizma_reviziya texnik_topshiriq hajm_vedomosti defekt_vedomost kalendar_reja kunlik_hisobot limit_zabor_karta zayavka foto_dalil tekshiruv_foto murojaat_dalil hse_hodisa_surat ijro_sxema ijro_geodeziya_sxema ijro_razbivka ijro_reestr geodezik_akt akt_osvidetelstvovaniya akt_oraliq_qabul akt_geodeziya_asos akt_yuvish ish_jurnali hse_jurnal tekshiruv_jurnal kirish_nazorat_akti kirish_nazorat_jurnal predpisaniya nomuvofiqlik_akti tuzatish_chorasi sifat_rejasi sifat_sertifikat sifat_pasporti sertifikat_muvofiqlik texnik_pasport gigiyena_sertifikat yong_sertifikat ishlab_chiqaruvchi_kafolat taminot_sertifikat_toplam namuna_akti namuna_akti_umumiy putevoy yuk_putevoy raport texnika_pasport texnika_korik lavozim_yoriqnoma sanitariya_xulosa litsenziya malaka_guvohnoma_tashkilot obyekt_pasporti bosh_reja_kelishuv buzish_ruxsatnomasi daraxt_kesish_ruxsati ekologiya_xulosa ekspertiza_xulosa geodeziya_asos muhandislik_izlanish qurilish_boshlash_xabarnomasi qurilish_ruxsatnomasi shaharsozlik_hujjati texnik_shart_aloqa texnik_shart_elektr texnik_shart_gaz texnik_shart_issiqlik texnik_shart_kanalizatsiya texnik_shart_suv texnik_shart_yomgir yer_ajratish yer_kadastr yol_qazish_ruxsati yong_xavfsizligi_xulosa yakuniy_qabul ishchi_komissiya_akti davlat_komissiya_akti foydalanish_topshirish ijro_topshirish_akti ekspluatatsiya_yoriqnoma nuqson_dalolatnoma nuqson_bartaraf_akti kafolat_majburiyat kafolat_nazorat kadastr_royxat', ' ')) $$;

-- Berilgan ruxsatlar bilan KO'RIB BO'LMAYDIGAN turlar (keraklilardan bittasi yetadi). f2.read yo'q odamda '*' ham bor: noma'lum tur yopiq;
-- unda ochiq qolgan pulli turlar '=tur' ko'rinishida keladi. O'qish faqat _t2_hm_tur_yopiq_v1 orqali.
create or replace function public._t2_hm_maxfiy_turlar_v1(p_ruxsat text[]) returns text[]
language sql immutable set search_path = public, pg_temp as $$
  with k as (select t.tur, x.kerak && coalesce(p_ruxsat, '{}'::text[]) as bor from (values
    -- Ish haqi va kadrlar
    (array['payroll.read'], 'ish_haqi ish_haqi_vedomost'),
    (array['payroll.read', 'hr.write'], 'kadr_mehnat mehnat_shartnoma hr_shartnoma'),
    (array['hr.read'], 'kadr kadr_hujjati qabul_buyruq bosh_buyruq tatil_buyruq shaxsiy_karta komandirovka_buyruq jazo_buyruq malaka_hujjat_xodim hr_qabul'),
    (array['hr.read', 'payroll.read', 'hr.tabel.write', 'fakt.write'], 'tabel naryad'),
    (array['hr.read', 'quality.inspect', 'document.write'], 'xavf_baxtsiz_hodisa xavf_tibbiy_korik'),
    -- Kassa, bank, buxgalteriya
    (array['cash.read', 'accounting.read', 'financial.read'], 'kassa_order'),
    (array['accounting.read', 'financial.read'], 'bux_hisobot oborot_saldo asl_bank bank_vypiska tolov_topshiriqnoma avans_hisobot tolov_tasdiq akt_sverki akt_sverka sverka_tomon'),
    (array['f2.read', 'accounting.read', 'financial.read'], 'schet tashkilot_rekvizit avans_kafolat_xat'),
    (array['financial.read'], 'rahbar_panel boshqaruv_hisobot moliya_tahlil qarzdorlik asl_qarzdorlik'),
    -- Smeta va narx (qiymati bor hujjatlar)
    (array['smeta.read'], 'smeta asl_smeta smeta_lrv smeta_res smeta_lokal smeta_obyekt smeta_yigma smeta_ekspertiza resurs_vedomost sverka_lrv_res lrv_sverka loyiha_smeta_fakt smeta_dava obosnovanie pereraschet studio_hujjat ozgarish_dalili zamena_akti ostatka slichitelniy bajarilmadi bajarilmadi_akti shartnoma_smeta_ilova'),
    (array['narx.read', 'smeta.read'], 'narx_dalil narx_protokol narx_asoslash asl_narx'),
    (array['narx.read', 'smeta.read', 'procurement.read'], 'oferta asl_oferta asl_kp kommersiya_taklifi taklif_solishtirma tender_hujjati'),
    (array['narx.read', 'procurement.read'], 'tender_bayonnoma'),
    -- F-2, F-3, shartnoma. Shartnoma matnini yurist ham o'qiydi (project.read)
    -- M-29 va ijro hujjatlari paketi ichida material narxi va summasi bor (nomi summasiz ko'rinsa ham)
    (array['f2.read'], 'f2 asl_f2 f2_hujjat f2_akt f2_portfel nakopitelniy m29 ijro_paket'),
    (array['f2.read', 'quality.inspect'], 'texnadzor_solishtir'),
    (array['f2.read', 'financial.read'], 'f3 forma3 f3_sotuv esf faktura sub_akt sotuv_akt zakazchik_hisobot shartnoma_oylik_paket shartnoma_svod sverka sverka_shartnoma texnika_ijara_akti esm7'),
    (array['machinery.read', 'f2.read', 'financial.read'], 'gsm texnika_tamir'),
    (array['project.read', 'f2.read', 'financial.read'], 'shartnoma shartnoma_asosiy shartnoma_ds shartnoma_ilova shartnoma_grafik_ilova shartnoma_kelishmovchilik shartnoma_bekor subpudrat_shartnoma bank_kafolat sugurta_polisi'),
    -- Material narxi bor yuk va ombor hujjatlari; reys hisob-kitobi
    (array['warehouse.write', 'warehouse.receive', 'procurement.read', 'narx.read', 'financial.read'], 'nakladnoy tovar_nakladnoy warehouse_receipt ombor_qoralama ombor_hisobot ombor_qoldiq kirim_order chiqim_order qabul_dalolatnoma qaytarish_akti spisaniya_akti inventarizatsiya_royxat inventarizatsiya_solishtirma davalcheskiy_qabul davalcheskiy_hisobot taminot_buyurtma buyurtma gtd m4 m11 m15'),
    (array['logistics.dispatch', 'procurement.read', 'f2.read', 'financial.read'], 'yuk_zayavka yuk_shartnoma yuk_akt yuk_sverka yuk_ttn yuk_ishonchnoma'),
    -- Rasmiy yozishma: summa yoki da'vo bo'lishi mumkin
    (array['document.write', 'f2.read', 'financial.read', 'quality.inspect', 'hr.read', 'procurement.read'], 'xat soprovod_xat talabnoma ogohlantirish javob_xati kiruvchi_xat chiquvchi_xat ariza pretenziya bildirishnoma muddat_uzaytirish_xat majlis_bayonnoma buyruq_farmoyish telefonogramma ishonchnoma'),
    -- Turi aytilmagan hujjat: hujjat yozadigan lavozimlar ham (QR nusxada bu yo'l yopiq, _t2_hujjat_yopiq_v1)
    (array['f2.read', 'document.write'], 'hujjat boshqa asl_boshqa skan_nusxa hujjat_aylanish zanjir_hujjat fikr_skrin')
  ) x(kerak, turlar) cross join lateral unnest(string_to_array(x.turlar, ' ')) t(tur)),
  n as (select not ('f2.read' = any (coalesce(p_ruxsat, '{}'::text[]))) as yopiq)
  select coalesce(array_agg(y.tur order by y.tur), '{}'::text[]) from (
    select k.tur from k where not k.bor
    union all select '=' || k.tur from k, n where k.bor and n.yopiq
    union all select '*' from n where n.yopiq) y $$;

create or replace function public._t2_hm_tur_yopiq_v1(p_tur text, p_yopiq text[]) returns boolean
language plpgsql immutable set search_path = public, pg_temp as $$
declare t text := public._t2_hm_tur_asos_v1(p_tur);
begin
  if t = '' or coalesce(cardinality(p_yopiq), 0) = 0 then return false; end if; -- turi yo'q: qo'lda qo'yilgan faylni _t2_hm_fayl_yopiq_v1 'hujjat' deb tekshiradi
  if t = any (p_yopiq) then return true; end if;
  return '*' = any (p_yopiq) and not ('=' || t) = any (p_yopiq) and not public._t2_hm_ochiq_tur_v1(t);
end $$;

create or replace function public._t2_hm_azo_ruxsat_v1(p_actor bigint, p_kompaniya bigint) returns text[]
language sql stable security definer set search_path = public, pg_temp as $$
  select case when public.t2_platforma_superadmin(p_actor) then public.t2_permission_catalog_v2()
    else coalesce((select public.t2_azolik_permissions_v2(a.id) from public.t2_azolik a
                    where a.kompaniya_id = p_kompaniya and a.foydalanuvchi_id = p_actor and a.holat = 'faol' order by a.id limit 1), '{}'::text[]) end $$;

-- Tizim papkasi kaliti (loyiha:1/obyekt:2/tur:X/oy:Y; ichki oy papkasida ham tur bor).
create or replace function public._t2_hm_kalit_yopiq_v1(p_kalit text, p_yopiq text[]) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(cardinality(p_yopiq), 0) > 0 and exists (
    select 1 from regexp_matches(coalesce(p_kalit, ''), '(?:^|/)tur:([a-z0-9_]+)', 'g') m where public._t2_hm_tur_yopiq_v1(m[1], p_yopiq)) $$;

create or replace function public._t2_hm_papka_yopiq_v1(p_papka bigint, p_yopiq text[]) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  with recursive z(id, ota_id, kalit) as (
    select p.id, p.ota_id, p.tizim_kalit from public.t2_fayl_papka p where p.id = p_papka and coalesce(cardinality(p_yopiq), 0) > 0
    union all
    select p.id, p.ota_id, p.tizim_kalit from public.t2_fayl_papka p join z on p.id = z.ota_id)
  select exists (select 1 from z where public._t2_hm_kalit_yopiq_v1(z.kalit, p_yopiq)) $$;

-- Registry hujjati (turi, tizim bergan nomi yoki QR nusxaning manbasi bo'yicha).
create or replace function public._t2_hujjat_yopiq_v1(p_id bigint, p_tur text, p_nom text, p_yopiq text[]) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_t text := public._t2_hm_tur_asos_v1(p_tur);
begin
  if coalesce(cardinality(p_yopiq), 0) = 0 then return false; end if;
  if public._t2_hm_nom_tur_v1(p_nom) = any (p_yopiq) then return true; end if;
  if v_t <> 'nashr' then return public._t2_hm_tur_yopiq_v1(v_t, p_yopiq); end if;
  -- QR nusxa: asl turi t2_nashr da. Bog'lanmagan yoki turi noma'lum nusxa ichida F-2 bo'lishi mumkin - noma'lum tur qoidasi.
  if '*' = any (p_yopiq) and not exists (select 1 from public.t2_nashr n where n.hujjat_id = p_id) then return true; end if;
  return exists (select 1 from public.t2_nashr n where n.hujjat_id = p_id and (
    public._t2_hm_tur_yopiq_v1(case when coalesce(btrim(n.turi), '') in ('', 'hujjat', 'boshqa') then 'nomalum' else n.turi end, p_yopiq)
    or ('kadr' = any (p_yopiq) and n.turi in ('kadr_hujjati', 'tabel'))
    or ('kadr_mehnat' = any (p_yopiq) and exists (select 1 from public.t2_nashr_manba m where m.nashr_id = n.id and m.manba_jadval = 'hr_shartnoma'))));
end $$;
create index if not exists t2_nashr_hujjat_ix on public.t2_nashr (hujjat_id) where hujjat_id is not null;

-- Diskka qo'lda qo'yilgan fayl: turi hech qayerda yozilmagan (ichida F-2 yoki shartnoma bo'lishi mumkin).
create or replace function public._t2_hm_fayl_tursiz_v1(p_fayl bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_hm_fayl f where f.id = p_fayl and coalesce(btrim(f.manba_turi), '') = '' and coalesce(btrim(f.hujjat_kalit), '') = ''
    and not exists (select 1 from public.t2_hm_versiya v where v.fayl_id = f.id and v.registry_id is not null)) $$;

-- Disk fayli. Turi yozilmagan fayl - 'hujjat' qoidasi: hujjat yozadigan yoki f2.read lavozimlar; boshqalarga faqat o'ziniki va ulashilgani. Topilmagan (butunlay o'chirilgan) fayl - yopiq: jurnalda nomi qolgan bo'lishi mumkin.
create or replace function public._t2_hm_fayl_yopiq_v1(p_fayl bigint, p_yopiq text[], p_papka_ham boolean) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare f record;
begin
  if coalesce(cardinality(p_yopiq), 0) = 0 then return false; end if;
  select x.kompaniya_id, x.papka_id, x.nom, x.manba_turi, x.hujjat_kalit into f from public.t2_hm_fayl x where x.id = p_fayl;
  if not found then return true; end if;
  if f.kompaniya_id is null then return false; end if;
  if (public._t2_hm_tur_asos_v1(f.manba_turi) <> 'nashr' and public._t2_hm_tur_yopiq_v1(f.manba_turi, p_yopiq)) or (public._t2_hm_tur_asos_v1(split_part(f.hujjat_kalit, ':', 1)) <> 'nashr' and public._t2_hm_tur_yopiq_v1(split_part(f.hujjat_kalit, ':', 1), p_yopiq))
     or public._t2_hm_nom_tur_v1(f.nom) = any (p_yopiq) then return true; end if;
  if public._t2_hm_tur_yopiq_v1('hujjat', p_yopiq) and public._t2_hm_fayl_tursiz_v1(p_fayl) then return true; end if;
  if exists (select 1 from public.t2_hm_versiya v join public.t2_document_registry d on d.id = v.registry_id
              where v.fayl_id = p_fayl and v.registry_id is not null and public._t2_hujjat_yopiq_v1(d.id, d.document_type, d.original_filename, p_yopiq)) then return true; end if;
  return coalesce(p_papka_ham, false) and f.papka_id is not null and public._t2_hm_papka_yopiq_v1(f.papka_id, p_yopiq);
end $$;

-- Ro'yxatlar uchun: shu odamdan yashiriladigan turlar. Papkaning o'zi yopiq turda bo'lsa (nomma-nom ulashilgan, chaqiruvchi darajani tekshirgan) - ichi suzilmaydi.
create or replace function public._t2_hm_yopiq_v1(p_actor bigint, p_kompaniya bigint, p_papka bigint) returns text[]
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v text[];
begin
  if p_kompaniya is null then return '{}'::text[]; end if;
  v := public._t2_hm_maxfiy_turlar_v1(public._t2_hm_azo_ruxsat_v1(p_actor, p_kompaniya));
  if cardinality(v) > 0 and p_papka is not null and public._t2_hm_papka_yopiq_v1(p_papka, v) then return '{}'::text[]; end if;
  return v;
end $$;

-- ───────────── 2. Daraja: 0 yo'q, 1 ko'rish, 2 izoh, 3 tahrir, 4 boshqaruv ─────────────
-- Ichki xodim: hujjat o'qiydi va o'z ishida birorta yozish ruxsati bor. Tashqi kuzatuvchi, buyurtmachi, pudratchi - faqat .read, shuning uchun fayl qo'shmaydi (avvalgidek).
create or replace function public._t2_hm_qosha_oladi_v1(p_actor bigint, p_kompaniya bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_kompaniya is not null and 'document.read' = any (r.x) and exists (select 1 from unnest(r.x) c where c not like '%.read')
    and exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya and a.foydalanuvchi_id = p_actor and a.holat = 'faol'
                  and not exists (select 1 from public.t2_azolik_ruxsat_qoshimcha q where q.azolik_id = a.id and q.ruxsat = 'document.write' and not q.berilgan))
    from (select public._t2_hm_azo_ruxsat_v1(p_actor, p_kompaniya) as x) r $$;

create or replace function public._t2_hm_daraja_v1(p_actor bigint, p_kompaniya bigint, p_egasi bigint, p_papka bigint, p_fayl bigint)
returns integer language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v integer := 0; v_rol text; v_g integer; v_az bigint; v_r text[] := '{}'::text[]; v_yopiq text[]; v_maxfiy boolean := false; v_tursiz boolean := false;
begin
  if p_actor is null or p_actor <= 0 then return 0; end if;
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor and holat = 'faol') then return 0; end if;
  if p_egasi is not null and p_egasi = p_actor then return 4; end if;
  if p_kompaniya is not null then
    select a.id, a.rol into v_az, v_rol from public.t2_azolik a
     where a.kompaniya_id = p_kompaniya and a.foydalanuvchi_id = p_actor and a.holat = 'faol';
    if found then
      v_r := public.t2_azolik_permissions_v2(v_az);
      v := case
        when not ('document.read' = any (v_r)) then 0
        -- rahbariyat (20270111000100 dagi ro'yxat); rahbarda document.write yo'q, lekin disk boshqaruvi ataylab berilgan - shaxsan yopilsa ko'rishga tushadi
        when v_rol in ('boss', 'admin', 'rahbar', 'director', 'superadmin')
             and not exists (select 1 from public.t2_azolik_ruxsat_qoshimcha q where q.azolik_id = v_az and q.ruxsat = 'document.write' and not q.berilgan and v_rol = 'rahbar') then 4
        when 'document.write' = any (v_r) then 3
        else 1 end;
      -- ichki xodim: o'zi qo'shgan (tizim yasagan emas) fayl
      if v = 1 and p_fayl is not null and public._t2_hm_qosha_oladi_v1(p_actor, p_kompaniya)
         and exists (select 1 from public.t2_hm_fayl x where x.id = p_fayl and x.yaratdi_id = p_actor and x.hujjat_kalit is null) then v := 3; end if;
    end if;
    -- maxfiy tur: ruxsati yo'q odamda a'zolik darajasi hisobga olinmaydi, faqat shu fayl yoki shu papkaning o'zi ulashilgan bo'lsa
    if p_papka is not null or p_fayl is not null then
      v_yopiq := public._t2_hm_maxfiy_turlar_v1(v_r);
      -- o'zi yuklagan, turi aytilmagan hujjat o'ziga ochiq
      if p_fayl is not null and exists (select 1 from public.t2_hm_fayl x where x.id = p_fayl and x.yaratdi_id = p_actor) then v_yopiq := public._t2_hm_ozi_yopiq_v1(v_yopiq); end if;
      if cardinality(v_yopiq) > 0 then
        v_maxfiy := (p_fayl is not null and public._t2_hm_fayl_yopiq_v1(p_fayl, v_yopiq, false)) or public._t2_hm_papka_yopiq_v1(p_papka, v_yopiq);
        if v_maxfiy then
          v := 0;
          -- faqat turi yozilmagani uchun yopilgan fayl: istalgan ustki papka ulashilgan bo'lsa ochiladi (yopiq turdagi papka ichida - pastdagi umumiy qoida)
          v_tursiz := p_fayl is not null and public._t2_hm_nom_tur_v1((select x.nom from public.t2_hm_fayl x where x.id = p_fayl)) <> all (v_yopiq)
            and public._t2_hm_fayl_tursiz_v1(p_fayl) and not public._t2_hm_papka_yopiq_v1(p_papka, v_yopiq);
        end if;
      end if;
    end if;
  end if;
  if v >= 4 then return v; end if;
  with recursive z(id, ota_id, d, y) as (
    select p.id, p.ota_id, 0, v_maxfiy and public._t2_hm_kalit_yopiq_v1(p.tizim_kalit, v_yopiq) from public.t2_fayl_papka p where p.id = p_papka
    union all
    select p.id, p.ota_id, z.d + 1, v_maxfiy and public._t2_hm_kalit_yopiq_v1(p.tizim_kalit, v_yopiq) from public.t2_fayl_papka p join z on p.id = z.ota_id
  )
  select coalesce(max(case u.daraja when 'korish' then 1 when 'izoh' then 2 when 'tahrir' then 3 end), 0) into v_g
    from public.t2_hm_ulashish u
   where u.bekor is null and (u.tugaydi is null or u.tugaydi > now()) and u.subyekt_turi <> 'havola'
     and ((u.nishon_turi = 'papka' and u.nishon_id in (select z.id from z where not v_maxfiy or v_tursiz or z.d <= (select max(y.d) from z y where y.y)))
          or (u.nishon_turi = 'fayl' and p_fayl is not null and u.nishon_id = p_fayl))
     and ((u.subyekt_turi = 'foydalanuvchi' and u.subyekt_id = p_actor)
          or (u.subyekt_turi = 'kompaniya' and exists (select 1 from public.t2_azolik a
                where a.kompaniya_id = u.subyekt_id and a.foydalanuvchi_id = p_actor and a.holat = 'faol'))
          or (u.subyekt_turi = 'rol' and exists (select 1 from public.t2_azolik a
                where a.kompaniya_id = u.subyekt_id and a.foydalanuvchi_id = p_actor and a.holat = 'faol' and a.rol = u.rol)));
  return greatest(v, v_g);
end $$;

-- Ro'yxat va qidiruvdan yashirish: turi yopiq VA shu odamga ochilmagan (o'zi yuklagan yoki nomma-nom ulashilgan fayl ko'rinadi).
create or replace function public._t2_hm_fayl_yashirin_v1(p_actor bigint, p_fayl bigint, p_yopiq text[], p_papka_ham boolean) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare f record;
begin
  if not public._t2_hm_fayl_yopiq_v1(p_fayl, p_yopiq, p_papka_ham) then return false; end if;
  select x.kompaniya_id, x.egasi_foydalanuvchi_id, x.papka_id, x.yaratdi_id into f from public.t2_hm_fayl x where x.id = p_fayl;
  if not found then return true; end if;
  -- Tez yo'l (katta papkalar): boshqaning fayli va u ham, kompaniya papkalari ham hech kimga ulashilmagan - daraja hisoblanmaydi
  if f.yaratdi_id is distinct from p_actor and not exists (select 1 from public.t2_hm_ulashish u where u.bekor is null and u.nishon_turi = 'fayl' and u.nishon_id = p_fayl)
     and not (f.papka_id is not null and exists (select 1 from public.t2_hm_ulashish u join public.t2_fayl_papka p on p.id = u.nishon_id where u.bekor is null and u.nishon_turi = 'papka' and p.kompaniya_id = f.kompaniya_id)) then
    return true; end if;
  return public._t2_hm_daraja_v1(p_actor, f.kompaniya_id, f.egasi_foydalanuvchi_id, f.papka_id, p_fayl) < 1;
end $$;

-- ───────────── 3. Topshiriq: kim ko'radi, kim bajaradi ─────────────
create or replace function public._t2_topshiriq_hammasi_v1(p_actor_id bigint, p_kompaniya_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.write')
    or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'f2.approve')
    or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'control.company.read'), false) $$;

-- Ijrochi: nomma-nom biriktirilgan odam; ijrochisiz topshiriqda - manzil bo'limining a'zosi. Hech kimga manzillanmagan topshiriq - hech kimniki (rahbarlik hal qiladi).
create or replace function public._t2_topshiriq_ijrochi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ijrochi_id bigint, p_bolim_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(p_ijrochi_id = p_actor_id, false) or (p_ijrochi_id is null and p_bolim_id is not null and exists (
    select 1 from public.t2_kompaniya_bolim_azo z join public.t2_azolik a on a.id = z.azolik_id
     where z.bolim_id = p_bolim_id and a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol')) $$;

create or replace function public._t2_topshiriq_meniki_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ijrochi_id bigint, p_yaratdi_id bigint, p_kutayotgan_id bigint, p_bolim_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(p_yaratdi_id = p_actor_id, false) or coalesce(p_kutayotgan_id = p_actor_id, false)
    or public._t2_topshiriq_ijrochi_v1(p_actor_id, p_kompaniya_id, p_ijrochi_id, p_bolim_id) $$;

-- ───────────── 4. Mavjud eshiklar: jonli ta'rifdan yamash (langar 1 marta bo'lmasa to'xtaydi; qayta qo'llash - o'zgarishsiz) ─────────────
do $do$
declare r record; v_oid oid; d text; a text; b text; v_n integer;
begin
  for r in select * from (values
    ('t2_hm_royxat_v1', 4, $y$v_yol jsonb; v_pap jsonb; v_fay jsonb;$y$,
      $y$v_yol jsonb; v_pap jsonb; v_fay jsonb; v_yopiq text[]; v_qosh boolean;$y$),
    ('t2_hm_royxat_v1', 4, $y$  if p_papka is not null then
    with recursive z(id, ota_id, nom, d) as ($y$,
      $y$  v_yopiq := public._t2_hm_yopiq_v1(p_actor, v_k, p_papka); v_qosh := v_d < 3 and public._t2_hm_qosha_oladi_v1(p_actor, v_k);
  if p_papka is not null then
    with recursive z(id, ota_id, nom, d) as ($y$),
    ('t2_hm_royxat_v1', 4, $y$p.ota_id is not distinct from p_papka;$y$,
      $y$p.ota_id is not distinct from p_papka
       and not public._t2_hm_kalit_yopiq_v1(p.tizim_kalit, v_yopiq);$y$),
    ('t2_hm_royxat_v1', 4, $y$'izohlar', (select count(*) from public.t2_hm_izoh z where z.fayl_id = f.id))$y$,
      $y$'daraja', case when v_qosh and f.yaratdi_id = p_actor and f.hujjat_kalit is null then 3 else v_d end,
      'izohlar', (select count(*) from public.t2_hm_izoh z where z.fayl_id = f.id))$y$),
    ('t2_hm_royxat_v1', 4, $y$and (p_savat or f.papka_id is not distinct from p_papka);$y$,
      $y$and (p_savat or f.papka_id is not distinct from p_papka)
     and (not p_savat or v_d >= 3 or f.yaratdi_id = p_actor)
     and not (cardinality(v_yopiq) > 0 and public._t2_hm_fayl_yashirin_v1(p_actor, f.id, v_yopiq, p_savat));$y$),
    ('t2_hm_royxat_v1', 4, $y$'daraja', v_d, 'kompaniya_id', v_k,$y$,
      $y$'daraja', v_d, 'yuklay_oladi', v_d >= 3 or v_qosh, 'cheklangan', cardinality(v_yopiq) > 0, 'kompaniya_id', v_k,$y$),
    ('t2_hm_qidir_v1', 4, $y$v_w text[]; v_tsq tsquery;$y$,
      $y$v_w text[]; v_tsq tsquery; v_yopiq text[] := public._t2_hm_yopiq_v1(p_actor, p_kompaniya, null);$y$),
    ('t2_hm_qidir_v1', 4, $y$or m.fayl_id is not null)$y$,
      $y$or m.fayl_id is not null)
               and not (cardinality(v_yopiq) > 0 and public._t2_hm_fayl_yashirin_v1(p_actor, f.id, v_yopiq, true))$y$),
    ('t2_hm_faoliyat_v1', 4, $y$declare f public.t2_hm_fayl%rowtype;$y$,
      $y$declare f public.t2_hm_fayl%rowtype; v_yopiq text[] := public._t2_hm_yopiq_v1(p_actor, p_kompaniya, null);$y$),
    ('t2_hm_faoliyat_v1', 4, $y$and p_kompaniya is not null and h.kompaniya_id = p_kompaniya)$y$,
      $y$and p_kompaniya is not null and h.kompaniya_id = p_kompaniya
                    and (cardinality(v_yopiq) = 0 or h.fayl_id is null or not public._t2_hm_fayl_yashirin_v1(p_actor, h.fayl_id, v_yopiq, true)))$y$),
    ('t2_hm_tizim_hujjat_v1', 3, $y$where d.kompaniya_id = p_kompaniya and d.canonical_storage_status = 'stored'$y$,
      $y$where d.kompaniya_id = p_kompaniya and d.canonical_storage_status = 'stored'
               and not public._t2_hujjat_yopiq_v1(d.id, d.document_type, d.original_filename, (select public._t2_hm_yopiq_v1(p_actor, p_kompaniya, null)))$y$),
    ('t2_disk_yetim_royxat_v1', 3, $y$where f.kompaniya_id = p_kompaniya and f.papka_id = v_p and f.savatda is null$y$,
      $y$where f.kompaniya_id = p_kompaniya and f.papka_id = v_p and f.savatda is null
       and not public._t2_hm_fayl_yashirin_v1(p_actor, f.id, (select public._t2_hm_yopiq_v1(p_actor, p_kompaniya, v_p)), false)$y$),
    ('t2_hm_yuklash_reserve_v1', 9, $y$v_kv jsonb; v_raqam integer;$y$,
      $y$v_d integer; v_kv jsonb; v_raqam integer;$y$),
    ('t2_hm_yuklash_reserve_v1', 9, $y$    if public._t2_hm_daraja_v1(p_actor, v_k, v_e, p_papka, null) < 3 then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;$y$,
      $y$    v_d := public._t2_hm_daraja_v1(p_actor, v_k, v_e, p_papka, null);
    if v_d < 1 or (v_d < 3 and not public._t2_hm_qosha_oladi_v1(p_actor, v_k)) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;$y$),
    ('t2_hm_yuklash_reserve_v1', 9, $y$and lower(nom) = lower(v_nom) and savatda is null for update;$y$,
      $y$and lower(nom) = lower(v_nom) and savatda is null for update;
    -- shu nomli fayl boshqaniki (yoki yopiq turdagi hujjat): uning ustiga versiya yozilmaydi
    if f.id is not null and v_k is not null and public._t2_hm_fayl_daraja_v1(p_actor, f.id) < 3 then return jsonb_build_object('ok', false, 'code', 'NOM_BAND'); end if;$y$),
    ('t2_hm_taqdim_yarat_v1', 6, $y$  if v_soni > 200 then return jsonb_build_object('ok', false, 'code', 'TAQDIM_KO_P'); end if;$y$,
      $y$  if v_soni > 200 then return jsonb_build_object('ok', false, 'code', 'TAQDIM_KO_P'); end if;
  if exists (select 1 from public._t2_hm_taqdim_yig_v1(p_nishon_turi, p_nishon_id) y where public._t2_hm_fayl_daraja_v1(p_actor, y.fayl_id) < 1) then
    return jsonb_build_object('ok', false, 'code', 'TAQDIM_MAXFIY'); end if;$y$),
    ('t2_disk_tizim_yoz_v1', 8, $y$  return public._t2_disk_tizim_yoz_ich_v1($y$,
      $y$  -- ish haqi / kadr / buxgalteriya hujjati faylining ustiga uni ko'ra olmaydigan odam versiya yozmaydi
  if array[public._t2_hm_tur_asos_v1(p_manba_turi), public._t2_hm_tur_asos_v1(split_part(p_hujjat_kalit, ':', 1))] && public._t2_hm_yopiq_v1(p_actor, p_kompaniya, null) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  return public._t2_disk_tizim_yoz_ich_v1($y$),
    ('t2_document_canonical_get_v1', 2, $y$  perform public.t2_actor_kompaniya_azo_tekshir(d.kompaniya_id,p_actor_id);$y$,
      $y$  perform public.t2_actor_kompaniya_azo_tekshir(d.kompaniya_id,p_actor_id);
  if public._t2_hujjat_yopiq_v1(d.id, d.document_type, d.original_filename, case when d.actor_id = p_actor_id then public._t2_hm_ozi_yopiq_v1(public._t2_hm_yopiq_v1(p_actor_id, d.kompaniya_id, null)) else public._t2_hm_yopiq_v1(p_actor_id, d.kompaniya_id, null) end) then
    return jsonb_build_object('ok',false,'code','DOCUMENT_FORBIDDEN','message','Bu hujjatni ko‘rish uchun ruxsatingiz yo‘q.'); end if;$y$),
    ('t2_document_registry_v1', 5, $y$      and d.status <> 'superseded'$y$,
      $y$      and d.status <> 'superseded'
      and not public._t2_hujjat_yopiq_v1(d.id, d.document_type, d.original_filename, (select public._t2_hm_yopiq_v1(p_actor_id, p_kompaniya_id, null)))$y$),
    ('t2_boss_documents_v1', 7, $y$   and d.status<>'superseded' and (p_loyiha_id is null or d.loyiha_id=p_loyiha_id)$y$,
      $y$   and d.status<>'superseded' and (p_loyiha_id is null or d.loyiha_id=p_loyiha_id)
   and not public._t2_hujjat_yopiq_v1(d.id,d.document_type,d.original_filename,(select public._t2_hm_yopiq_v1(p_actor_id,p_kompaniya_id,null)))$y$),
    ('t2_fayl_explorer_v1', 2, $y$        and d.canonical_storage_status = 'stored'$y$,
      $y$        and d.canonical_storage_status = 'stored'
        and not public._t2_hujjat_yopiq_v1(d.id, d.document_type, d.original_filename, (select public._t2_hm_yopiq_v1(p_actor_id, p_kompaniya_id, null)))$y$),
    ('t2_fayl_amal_v1', 7, $y$  if p_document_id is not null and not exists (select 1 from public.t2_document_registry where id = p_document_id and kompaniya_id = p_kompaniya_id) then$y$,
      $y$  if p_document_id is not null and exists (select 1 from public.t2_document_registry d where d.id = p_document_id and d.kompaniya_id = p_kompaniya_id
      and public._t2_hujjat_yopiq_v1(d.id, d.document_type, d.original_filename, public._t2_hm_yopiq_v1(p_actor_id, p_kompaniya_id, null))) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if p_document_id is not null and not exists (select 1 from public.t2_document_registry where id = p_document_id and kompaniya_id = p_kompaniya_id) then$y$),
    ('t2_topshiriqlar_v1', 7, $y$else t.kompaniya_id = p_kompaniya_id end)$y$,
      $y$else t.kompaniya_id = p_kompaniya_id end)
       and ((select public._t2_topshiriq_hammasi_v1(p_actor_id, p_kompaniya_id))
            or public._t2_topshiriq_meniki_v1(p_actor_id, p_kompaniya_id, t.ijrochi_foydalanuvchi_id, t.yaratdi_actor_id, t.kutayotgan_foydalanuvchi_id, t.bolim_id))$y$),
    ('t2_topshiriqlar_bolim_v1', 9, $y$else t.kompaniya_id = p_kompaniya_id end)$y$,
      $y$else t.kompaniya_id = p_kompaniya_id end)
       and ((select public._t2_topshiriq_hammasi_v1(p_actor_id, p_kompaniya_id))
            or public._t2_topshiriq_meniki_v1(p_actor_id, p_kompaniya_id, t.ijrochi_foydalanuvchi_id, t.yaratdi_actor_id, t.kutayotgan_foydalanuvchi_id, t.bolim_id))$y$),
    ('t2_ochiq_savollar_v1', 4, $y$or t.ijrochi_foydalanuvchi_id = p_actor_id or t.kutayotgan_foydalanuvchi_id = p_actor_id)$y$,
      $y$or t.ijrochi_foydalanuvchi_id = p_actor_id or t.kutayotgan_foydalanuvchi_id = p_actor_id)
       and ((select public._t2_topshiriq_hammasi_v1(p_actor_id, p_kompaniya_id))
            or public._t2_topshiriq_meniki_v1(p_actor_id, p_kompaniya_id, t.ijrochi_foydalanuvchi_id, t.yaratdi_actor_id, t.kutayotgan_foydalanuvchi_id, t.bolim_id))$y$),
    ('t2_topshiriq_otish_v1', 8, $y$    if t.ijrochi_foydalanuvchi_id is not null and t.ijrochi_foydalanuvchi_id <> p_actor_id$y$,
      $y$    -- ijrochi harakati: faqat ijrochining o'zi, topshiriq berilgan bo'lim a'zosi yoki rahbarlik
    if not public._t2_topshiriq_ijrochi_v1(p_actor_id, p_kompaniya_id, t.ijrochi_foydalanuvchi_id, t.bolim_id) and not public._t2_topshiriq_hammasi_v1(p_actor_id, p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'IJROCHI_EMAS');
    end if;
    if t.ijrochi_foydalanuvchi_id is not null and t.ijrochi_foydalanuvchi_id <> p_actor_id$y$),
    ('_t2_kutilmoqda_asos', 5, $y$        and t.holat in ('berildi','qabul_qilindi','bajarilmoqda','qaytarildi')$y$,
      $y$        and t.holat in ('berildi','qabul_qilindi','bajarilmoqda','qaytarildi')
        and ((select public._t2_topshiriq_hammasi_v1(p_actor_id, p_kompaniya_id)) or public._t2_topshiriq_ijrochi_v1(p_actor_id, p_kompaniya_id, t.ijrochi_foydalanuvchi_id, t.bolim_id))$y$),
    ('_t2_kutilmoqda_asos', 5, $y$where t.kompaniya_id = p_kompaniya_id and t.holat = 'bajarildi' and not v_dala$y$,
      $y$where t.kompaniya_id = p_kompaniya_id and t.holat = 'bajarildi' and not v_dala
        and ((select public._t2_topshiriq_hammasi_v1(p_actor_id, p_kompaniya_id)) or p_actor_id in (t.yaratdi_actor_id, t.kutayotgan_foydalanuvchi_id))$y$)
  ) z(nom, arg, eski, yangi) loop
    select count(*), max(p.oid) into v_n, v_oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom and p.pronargs = r.arg;
    if v_n <> 1 then raise exception 'KUTILMAGAN_TANA: %/% topilmadi (%)', r.nom, r.arg, v_n; end if;
    a := r.eski; b := r.yangi;
    d := pg_get_functiondef(v_oid);
    if position(b in d) > 0 then continue; end if; -- allaqachon yamalgan
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'KUTILMAGAN_TANA: %/% - langar 1 marta emas', r.nom, r.arg; end if;
    execute replace(d, a, b);
  end loop;
end $do$;

-- ───────────── 5. Huquqlar ─────────────
revoke all on function public._t2_hm_tur_asos_v1(text) from public, anon, authenticated;
revoke all on function public._t2_hm_nom_tur_v1(text) from public, anon, authenticated;
revoke all on function public._t2_hm_maxfiy_turlar_v1(text[]) from public, anon, authenticated;
revoke all on function public._t2_hm_ozi_yopiq_v1(text[]) from public, anon, authenticated;
revoke all on function public._t2_hm_ochiq_tur_v1(text) from public, anon, authenticated;
revoke all on function public._t2_hm_tur_yopiq_v1(text, text[]) from public, anon, authenticated;
revoke all on function public._t2_hm_azo_ruxsat_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_hm_kalit_yopiq_v1(text,text[]) from public, anon, authenticated;
revoke all on function public._t2_hm_papka_yopiq_v1(bigint,text[]) from public, anon, authenticated;
revoke all on function public._t2_hujjat_yopiq_v1(bigint,text,text,text[]) from public, anon, authenticated;
revoke all on function public._t2_hm_fayl_yopiq_v1(bigint,text[],boolean) from public, anon, authenticated;
revoke all on function public._t2_hm_fayl_tursiz_v1(bigint) from public, anon, authenticated;
revoke all on function public._t2_hm_fayl_yashirin_v1(bigint,bigint,text[],boolean) from public, anon, authenticated;
revoke all on function public._t2_hm_yopiq_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_hm_qosha_oladi_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_topshiriq_hammasi_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_topshiriq_ijrochi_v1(bigint,bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_topshiriq_meniki_v1(bigint,bigint,bigint,bigint,bigint,bigint) from public, anon, authenticated;
grant execute on function public._t2_hm_tur_asos_v1(text) to service_role;
grant execute on function public._t2_hm_nom_tur_v1(text) to service_role;
grant execute on function public._t2_hm_maxfiy_turlar_v1(text[]) to service_role;
grant execute on function public._t2_hm_ozi_yopiq_v1(text[]) to service_role;
grant execute on function public._t2_hm_ochiq_tur_v1(text) to service_role;
grant execute on function public._t2_hm_tur_yopiq_v1(text, text[]) to service_role;
grant execute on function public._t2_hm_azo_ruxsat_v1(bigint,bigint) to service_role;
grant execute on function public._t2_hm_kalit_yopiq_v1(text,text[]) to service_role;
grant execute on function public._t2_hm_papka_yopiq_v1(bigint,text[]) to service_role;
grant execute on function public._t2_hujjat_yopiq_v1(bigint,text,text,text[]) to service_role;
grant execute on function public._t2_hm_fayl_yopiq_v1(bigint,text[],boolean) to service_role;
grant execute on function public._t2_hm_fayl_tursiz_v1(bigint) to service_role;
grant execute on function public._t2_hm_fayl_yashirin_v1(bigint,bigint,text[],boolean) to service_role;
grant execute on function public._t2_hm_yopiq_v1(bigint,bigint,bigint) to service_role;
grant execute on function public._t2_hm_qosha_oladi_v1(bigint,bigint) to service_role;
grant execute on function public._t2_topshiriq_hammasi_v1(bigint,bigint) to service_role;
grant execute on function public._t2_topshiriq_ijrochi_v1(bigint,bigint,bigint,bigint) to service_role;
grant execute on function public._t2_topshiriq_meniki_v1(bigint,bigint,bigint,bigint,bigint,bigint) to service_role;
commit;
