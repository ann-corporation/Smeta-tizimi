/* TIZIM_02 — KOMPANIYA VA VERSIYA QATLAMI (manba tekshiruvi)
 *
 * Bu test bazaga ULANMAYDI (u CI da ham ishlashi kerak). U KOD ichida
 * qoidalar saqlanib qolganini tekshiradi — chunki bu qoidalar bir marta
 * buzilsa oqibati jim va qimmat bo'ladi:
 *
 *   • yozish eshigi kengaysa → tasodifan ixtiyoriy jadvalga yozib qo'yish
 *   • versiya majburiy bo'lmasa → «oxirgi yozgan yutadi», birovning ishi
 *     jim yo'qoladi
 *   • kompaniya filtri tushib qolsa → boshqa mijozning raqami ko'rinadi
 *
 * Bazadagi xulq-atvor ALOHIDA tekshirilgan (Supabase MCP orqali, jonli):
 *   ikkinchi kompaniyada bir xil nomli obyekt      → ruxsat berildi
 *   bola qator kompaniyani otadan avtomat oldi     → ha
 *   versiya update da +1 (aynan bitta)             → ha
 *   eski versiya bilan yozuv                       → RAD ETILDI
 *   yangilangan versiya bilan qayta urinish        → o'tdi
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const oqi = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

let ok = 0, xato = 0;
const T = (nom, shart, izoh) => {
  if (shart) { ok++; console.log('  ✅ ' + nom); }
  else { xato++; console.log('  ❌ ' + nom + (izoh ? '  → ' + izoh : '')); }
};

console.log('\n── 1. YOZISH ESHIGI TOR QOLGANMI ──');
{
  const s = oqi('functions/api/sb-yoz.ts');
  /* ⚠️ 2026-08-21: eshik ATAYLAB kengaytirildi — F2/Fakt hujjatlari
     uchun. Lekin u «tor» bo'lib qolishi SHART: RPC nomi foydalanuvchi
     kiritmasidan qurilmaydi, faqat qat'iy ro'yxatdan olinadi.
     Ya'ni yangi amal qo'shish = shu faylga ataylab kod yozish. */
  {
    const amallar = (s.match(/rpc:\s*'([a-z0-9_]+)'/g) || [])
      .map((x) => x.split("'")[1]).sort();
    /* ⚠️ 2026-08-24: `t2_qator_qosh` qo'shildi — Tizim_01 dagi
       apiRzQosh/apiBlQosh/apiRsQosh/apiSmetaQatorQosh o'rniga.
       Ro'yxat ATAYLAB qat'iy: yangi amal qo'shish uchun shu testni ham
       ochish kerak, ya'ni eshik JIMGINA kengayolmaydi. */
    /* ⚠️ 2026-08-25: narxlar markazi amallari qo‘shildi (Claude). */
    /* ⚠️ 2026-08-25: buxgalteriya (to'lov/xarajat) amallari qo‘shildi (Claude). */
    /* ⚠️ 2026-08-27: korzinka/obyekt_yangila amallari qo'shildi (Claude,
       Antigravity g'oyasi asosida — sklad/birja/faktura bilan birga
       to'liq qayta yozildi, sabab MULOQOT.md da). */
    const KUTILGAN = ['t2_akt_bekor_v1', 't2_akt_rekvizit_yoz_v1', 't2_akt_tasdiqlash_v1', 't2_akt_yarat',
                      't2_faktura_yoz', 't2_grafik_sozlama_saqla', 't2_grafik_yangilash', 't2_ish_turi_yoz', 't2_narx_belgila', 't2_narx_sana_qosh',
                      't2_qator_qosh', 't2_qator_tahrir', 't2_shaxsiy_smeta_yarat', 't2_skladga_yozish', 't2_erp_amal', 't2_boss_tahlil_boshla', 't2_sozlama_saqla', 't2_tizim_amal', 't2_xato_yoz', 't2_kirish_amal', 't2_taklif_yubor', 't2_taklif_qabul', 't2_birja_rfq_yarat', 't2_birja_taklif_ber', 't2_viborka_smetadan_toldir', 't2_viborka_qabul_yoz',
                      't2_shartnoma_saqla_v3', 't2_shartnoma_ochir', 't2_shartnoma_bog_saqla', 't2_nakrutka_saqla',
                      't2_tolov_yoz_v2', 't2_tolov_tahrir', 't2_tolov_ochir', 't2_xarajat_yoz', 't2_xarajat_tahrir', 't2_xarajat_ochir',
                      't2_korzinkaga_tashlash', 't2_korzinkadan_tiklash', 't2_butunlay_ochirish', 't2_arxivla_v1', 't2_arxivdan_tiklash_v1', 't2_arxiv_butunlay_v1', 't2_obyekt_yangila',
                      't2_aosr_yoz', 't2_aosr_bekor', 't2_aosr_bog_saqla', 't2_aosr_bog_ochir', 't2_aosr_bog_hajm_v1', 't2_aosr_asos_qoralama_v1', 't2_aosr_komissiya_toldir_v1', 't2_aosr_fayl_biriktir_v1', 't2_aosr_bog_ommaviy_v1', 't2_aosr_avto_qoralama_v1', 't2_audit_yoz',
                      /* 2026-12-14: AOSR <-> «Akt generator» REYESTR sinxroni (20270212009400). RPC ichida _t2_tomon_azo: dry_run — korish,
                         yozish — taqdim; SECURITY DEFINER, search_path '', idempotent operation_id, t2_audit_yoz; BFF: document.write. */
                      't2_aosr_reestr_sinx_v1',
                      't2_aosr_yoz_v3', 't2_aosr_tahrir_v1', 't2_lab_protokol_yoz_v1', 't2_lab_protokol_bekor_v1', 't2_lab_protokol_bog_saqla_v1', 't2_kompaniya_logo_saqla_v1',
                      't2_nakrutka_podval_saqla_v1', 't2_nakrutka_podval_ochir_v1',
                      't2_narx_manba_yoz_v1', 't2_narx_manba_bekor_v1', 't2_narx_dalil_bogla_v1', 't2_narx_dalil_ochir_v1',
                      /* 2026-10-02: platforma katalogi — superadmin (RPC ichida _t2_boshqaruv_tekshir). */
                      't2_platforma_narx_manba_yoz_v1', 't2_platforma_narx_manba_bekor_v1', 't2_obyekt_hudud_belgila_v1',
                      't2_narx_protokol_yarat_v1', 't2_narx_protokol_tasdiqla_v1', 't2_narx_protokol_bekor_v1',
                      /* 2026-12-04 (egasi tasdig'i, PR #818): narx indeksi va shartnoma narx sharti. RPC ichida a'zolik +
                         narx.write (indeks yoz/bekor: pto, prorab, direktor) va financial.write (narx sharti: bugalter, pto, direktor);
                         SECURITY DEFINER, search_path '', t2_audit_yoz; BFF ham shu ruxsatni talab qiladi. */
                      't2_narx_indeks_yoz_v1', 't2_narx_indeks_bekor_v1', 't2_shartnoma_narx_shart_saqla_v1', 't2_shartnoma_karta_saqla_v1',
                      't2_obyekt_hujjat_yoz', 't2_obyekt_hujjat_ochir',
                      't2_sklad_yarat', 't2_kadr_yarat', 't2_texnika_yarat',
                      /* 2026-10-29 C11 PR-B: markaziy ombor kirimi (≤1000 qator, idempotent) va storno; RPC ichida a'zolik + document.write. */
                      't2_sklad_markaziy_berdim_v1', 't2_sklad_markaziy_prixod_import_v1', 't2_sklad_markaziy_prixod_storno_v1',
                      't2_resurs_yarat_v2', 't2_resurs_yangila_v2', 't2_resurs_bekor_v2',
                      't2_resurs_bog_saqla', 't2_resurs_bog_ochir',
                      't2_loyiha_yarat', 't2_loyiha_yangila', 't2_loyiha_ochir',
                      't2_obyekt_loyihaga_biriktir',
                      't2_loyiha_qatnashchi_biriktir', 't2_loyiha_qatnashchi_ochir',
                      't2_kontragent_saqla', 't2_kontragent_ochir',
                      't2_azolik_qosh_v1', 't2_azolik_rol_ozgartir_v1', 't2_azolik_ochir_v1',
                      't2_fakt_yoz_v2', 't2_fakt_belgila', 't2_fakt_belgila_v2',
                      /* 2026-10-24: «Bajarilmadi» qoplamasi — smeta qatoriga tegmaydi; RPC ichida a'zolik + fakt.write. */
                      't2_bajarilmadi_belgila_v1', 't2_bajarilmadi_bekor_v1',
                      /* 2026-10-26 PTO-CORE-001: smeta versiyasi / farq / da'vo — qoplama; RPC ichida a'zolik + smeta.write. */
                      't2_smeta_versiya_yarat_v1', 't2_smeta_versiya_pozitsiya_yoz_v1', 't2_smeta_versiya_moslik_yoz_v1',
                      't2_smeta_versiya_qaror_v1', 't2_smeta_versiya_bekor_v1',
                      /* 2026-09-06, T2 daily native F2 import: resumable
                         import job and durable draft writes are explicit
                         named RPCs, so they must remain in the gateway
                         allow-list oracle. */
                      't2_f2_import_job_yarat_v1', 't2_f2_qoralama_yangila_v1', 't2_f2_import_job_ilgarilash_v1',
                      't2_f2_import_job_recover_v1', 't2_f2_import_job_cancel_v1',
                      't2_f2_import_draft_saqla_v1', 't2_akt_podval_yoz_v1',
                      /* 2026-09-10, HERM-001: lifecycle transition and
                         correction are named, tenant/actor-bound commands;
                         they must remain explicit in this allow-list. */
                      't2_akt_lifecycle_transition_v1', 't2_akt_correction_create_v1',
                      't2_kompaniya_yangila',
                      't2_material_alias_yoz', 't2_material_alias_ochir',
                      't2_mindmap_bog_v2', 't2_mindmap_bog_ochir_v2',
                      't2_mindmap_joylashuv_saqla_v2', 't2_mindmap_tugun_ochir_v2',
                      /* 2026-09-03, T2-REAL-PARK-LRV-VERTICAL-SLICE-004 (Claude):
                         exact-source F2 write path (no smeta-price fallback --
                         see t2_akt_yarat_v2's own migration) + price-basis
                         (protocol/change/agreement) recording. */
                      't2_akt_yarat_v2', 't2_price_basis_yarat_v1',
                      /* 2026-09-05, T2-PTO-CLOSURE-007 (Codex): Additional/
                         Replacement -- old row on replacement is read-only,
                         never mutated; relation is structural (change_type/
                         replaces_line_id), never a name-marker. */
                      't2_qoshimcha_ish_yarat_v1', 't2_zamena_ish_yarat_v1', 't2_resurs_bola_qosh_v1',
                      /* 2026-10-25: zamena asl qatorning qancha hajmini almashtirishini belgilaydi
                         (faqat t2_qator.almashtirish_hajm; asl qator o'zgarmaydi). */
                      't2_zamena_almashtirish_belgila_v1',
                      /* 2026-09-28 (Claude): ish + F2 resurslari BITTA tranzaksiyada —
                         ichida o'sha `t2_addrepl_execute_v1` (rol, versiya, OLD o'zgarmaydi,
                         audit); faqat service_role, actor sessiyadan. */
                      't2_ish_resurslar_bilan_yarat_v1',
                      /* 2026-12-04 (egasi tasdig'i, PR #854): token kvitansiya qaytarish va referal.
                         kvitansiya_qaytar / referal_bekor — FAQAT superadmin (_t2_boshqaruv_tekshir; BFF control.global.write);
                         referal_kod_ol / referal_bogla — faol foydalanuvchining o'zi (BFF company.read; referal sukut bo'yicha o'chiq).
                         Hammasi SECURITY DEFINER, qat'iy search_path, t2_audit_yoz. */
                      't2_token_kvitansiya_qaytar_v1', 't2_token_referal_kod_ol_v1', 't2_token_referal_bogla_v1', 't2_token_referal_bekor_v1',
                      // Egasi 2026-10-01: fakt kiritishda qo'shimcha ish/zamena, smetasiz obyekt; ish turlari katalogi.
                      't2_fakt_smetadan_tashqari_v1', 't2_ish_turi_saqla_v1', 't2_ish_abc_saqla_v1', 't2_ish_abc_ochir_v1', 't2_ish_abc_tahrir_v1', 't2_ish_abc_ochir_v1', 't2_ish_abc_tahrir_v1', 't2_ish_abc_ochir_v2', 't2_ish_abc_tahrir_v2', 't2_resurs_ish_zamena_v1', 't2_smeta_bolim_yarat_v1', 't2_shartnoma_saqla_v2', 't2_sverka_yozuv_v1', 't2_sverka_import_v1', 't2_f2_reestr_bekor_v1', 't2_f2_reestr_yoz_v1', 't2_tolov_taqsimot_saqla_v1', 't2_tolov_dublikat_inkor_v1', 't2_forma3_f2_bog_v1', 't2_fayl_amal_v1', 't2_m29_bajar_v1', 't2_m29_bajar_v2', 't2_m29_bekor_v1', 't2_sklad_mjsh_tayinla_v1', 't2_sklad_mjsh_qabul_v1', 't2_sklad_mjsh_kirim_tasdiq_v1', 't2_m29_tasdiq_yarat_v1', 't2_m29_tasdiq_pto_v1', 't2_m29_tasdiq_mjsh_v1', 't2_m29_tasdiq_bugalter_v1', 't2_zayavka_sorov_v1', 't2_zayavka_tasdiq_v1', 't2_zayavka_xarid_oldim_v1', 't2_zayavka_xarid_keldi_v1', 't2_zayavka_xarid_tolandi_v1', 't2_zayavka_xarid_bekor_v1', 't2_token_sarfla_v1', 't2_token_qaytar_v1', 't2_token_yakunla_v1', 't2_tolov_sorov_yarat_v1', 't2_token_toldir_v1', 't2_obuna_belgila_v1', 't2_demo_manba_belgila_v1',
                      /* 2026-09-05, T2-PTO-CLOSURE-007 (Codex): catalog
                         observation ingestion -- exact-match-only auto-link,
                         no price ever stored/copied through this path. */
                      't2_catalog_observation_yoz_v1',
                      /* RES narxlash: faqat server tekshirgan, exact-match-only
                         narx kiritish; mavjud narxlar va F2 tarixi o'zgarmaydi. */
                      't2_smeta_narxla_res_v2', 't2_smeta_narxla_res_v3',
                      /* ⚠️ 2026-09-08 (Claude): bu uchtasi 2026-09-07 dagi
                         commitlarimda `AMALLAR` ga qo'shilgan, lekin SHU
                         ro'yxatga kiritilmagan edi — natijada bu tekshiruv
                         o'shandan beri qizil turgan. Ro'yxatning butun
                         maqsadi shu: hech kim (men ham) jimgina yangi
                         yozuvchi RPC ochib qo'ymasin. Endi tenglashtirildi.
                         `t2_obyekt_yarat_v1` — kanonik obyekt yaratish;
                         `t2_resurs_kategoriya_belgila_v1` — ЧЕЛ/МАШ/МАТ/ОБ/
                         КАБ/М-К registri; `t2_nakrutka_koef_saqla_v1` —
                         ustama koeffitsientlari. Uchalasi ham idempotent va
                         tenant/rol tekshiruvini RPC ichida bajaradi. */
                      't2_obyekt_yarat_v1', 't2_resurs_kategoriya_belgila_v1',
                      't2_nakrutka_koef_saqla_v1',
                      /* 2026-09-20: contract-specific qator inclusion/
                         exclusion is a named, soft-decision command over
                         canonical t2_qator; it is not a second line writer. */
                      't2_shartnoma_qamrov_saqla_v1',
                      /* 2026-10-24: pul tahlili P1 - haqiqiy xarajatni kategoriya/obyekt bilan kiritish va bekor qilish (financial.write). */
                      't2_xarajat_kirit_v1', 't2_xarajat_bekor_v1',
                      /* 2026-10-27: mindmap 2-bosqich — obyekt/loyihaga mas'ul biriktirish (company.member.manage, RPC ichida tekshiriladi). */
                      't2_mindmap_masul_v1',
                      /* 2026-10-27: moliyaviy tahlil — tizimda yo'q ko'rsatkichni qo'lda kiritish (financial.write). */
                      't2_moliya_qolda_yoz_v1',
                      /* 2026-11-13: Solishtiruv - tushuntirish va yangilash (financial.write, RPC ichida tekshiriladi). */
                      't2_solishtiruv_tushuntir_v1', 't2_solishtiruv_yangila_v1',
                      /* 2026-11-03 (L0): qarzdorlik — import va qo'lda saqlash (financial.write, RPC ichida tekshiriladi). */
                      't2_qarzdorlik_import_v1', 't2_qarzdorlik_saqla_v1',
                      /* L0 #229: shartnomaning oylik hujjat paketi — oldindan nomlangan yozuvchi RPC. */
                      /* 2026-11-03 (L0): shartnoma oylik paketi saqlash (document.write, RPC ichida tekshiriladi). */
                      /* 2026-11-23 TRANSPORT v1: park/reys/tarif (RPC ichida a'zolik + machinery.write | logistics.dispatch | logistics.trip | financial.write). */
                      't2_tr_mashina_saqla_v1', 't2_tr_haydovchi_saqla_v1', 't2_tr_hujjat_saqla_v1', 't2_tr_yoqilgi_narx_saqla_v1', 't2_tr_tarif_saqla_v1', 't2_tr_reys_saqla_v1', 't2_tr_reys_yurish_v1', 't2_tr_reys_yop_v1', 't2_tr_reys_bekor_v1', 't2_tr_xarajat_otkaz_v1',
                      't2_shartnoma_oylik_paket_saqla_v1',
                      /* 2026-11-05: shartnoma / DS asl fayli bog'i (document.write, RPC ichida tekshiriladi). */
                      't2_shartnoma_hujjat_bogla_v1', 't2_shartnoma_hujjat_ajrat_v1',
                      /* 2026-11-03: uy sotish (sales.*, RPC ichida a'zolik + ruxsat; yuk _shared/sotuv-yuk.ts oq ro'yxati). */
                      't2_sotuv_loyiha_saqla_v1', 't2_sotuv_birlik_saqla_v1', 't2_sotuv_narx_ozgartir_v1', 't2_sotuv_birlik_holat_v1',
                      't2_sotuv_bitim_saqla_v1', 't2_sotuv_bron_v1', 't2_sotuv_bron_bekor_v1', 't2_sotuv_grafik_saqla_v1',
                      't2_sotuv_tolov_yoz_v1', 't2_sotuv_tolov_bekor_v1',
                      /* 2026-12-14: uy sotish ochiq sahifa sozlamasi (sales.price RPC ichida; ochiq so'rov (lid) bu yerda emas — service_role, uy-ochiq-lid.ts). */
                      't2_sotuv_ochiq_sozla_v1',
                      /* 2026-11-03 (tender): protsess RPC lari — procurement.write/approve, supply.offer (write-command-policy.ts). */
                      't2_tender_saqla_v1', 't2_tender_otish_v1', 't2_tender_raund_v1', 't2_tender_taklif_v2', 't2_tender_taklif_qaytar_v2',
                      't2_tender_savol_ber_v1', 't2_tender_javob_v1', 't2_tender_baholash_saqla_v1', 't2_tender_golib_v2', 't2_tender_baho_ber_v1',
                      't2_tender_fayl_bogla_v1', 't2_tender_taklif_fayl_bogla_v1',
                      /* 2026-11-11: buyurtma (zayavka -> yetkazuvchi; 20261108410000). Yozuvchi 4 ta (procurement.write / supply.fulfil, RPC ichida a'zolik + ruxsat + faol aloqa);
                         t2_buyurtmalar_v1 / t2_buyurtma_tafsilot_v1 - FAQAT O'QIYDI, lekin prodda VOLATILE bo'lgani uchun /api/sb (GET) o'rniga shu yerda (yuk _shared/buyurtma-yuk.ts oq ro'yxati). */
                      't2_buyurtma_yarat_v1', 't2_buyurtma_otish_v1', 't2_buyurtma_olish_yoz_v1', 't2_buyurtma_qabul_v1', 't2_buyurtma_qabul_yakunla_v1', 't2_buyurtmalar_v1', 't2_buyurtma_tafsilot_v1', 't2_yet_tolov_holati_v1',
                      /* 2026-11-04: HR + KPI (hr.* / payroll.* RPC ichida tekshiriladi). */
                      't2_hr_hse_instruktaj_bekor_v1', 't2_hr_hse_instruktaj_yoz_v1', 't2_hr_kalendar_saqla_v1', 't2_hr_kpi_qoida_saqla_v1', 't2_hr_oylik_hisobla_v1', 't2_hr_sxema_saqla_v1', 't2_hr_tabel_saqla_v1', 't2_hr_tuzatma_qaror_v1', 't2_hr_tuzatma_saqla_v1', 't2_hr_xodim_saqla_v1',
                      /* 2026-11-04: buxgalteriya (accounting.write/approve RPC ichida tekshiriladi; idempotent operation_id). */
                      't2_bux_boshlash_v1', 't2_bux_hisob_saqla_v1', 't2_bux_moslik_saqla_v1', 't2_bux_avto_provodka_v1',
                      't2_bux_qolda_provodka_v1', 't2_bux_storno_v1', 't2_bux_davr_v1', 't2_bux_bank_import_v1', 't2_bux_tashqi_sync_v1',
                      't2_bux_shablon_tanla_v1', 't2_bux_davr_blok_v1', 't2_bux_mat_manba_v1', 't2_bux_ustama_taqsimot_v1', 't2_bux_tannarx_ulushli_v1', 't2_bux_hisob_tasdiq_v1',
                      't2_bux_saldo_import_v1', 't2_bux_saldo_bekor_v1', 't2_bux_tannarx_v1', 't2_bux_hisobot_saqla_v1',
                      't2_bux_bank_yuklash_v1', 't2_bux_bank_qabul_v1', 't2_bux_kassa_yoz_v1', 't2_bux_kassa_bekor_v1', 't2_bux_taqsim_saqla_v1', 't2_bux_os_saqla_v1', 't2_bux_amort_yurgiz_v1',
                      't2_bux_qayta_otkazish_v1',
                      /* Egasi ruxsati bilan (20270301180000): to'lov muddati va «Tizim topdi» yopishlari (financial.write; RPC ichida accounting.write; idempotent operation_id). */
                      't2_bux_tolov_muddat_yoz_v1', 't2_bux_topilma_yopish_v1',
                      /* 2026-12-04 (egasi tasdig'i, PR #862): ish haqi hujjati — yozish va bekor qilish.
                         Ruxsat RPC ichida: accounting.write + payroll.write → faqat bugalter va direktor (boss/admin/superadmin); pto RAD.
                         SECURITY DEFINER, search_path qat'iy, t2_audit_yoz; idempotent operation_id. */
                      't2_bux_ish_haqi_hujjat_yoz_v1', 't2_bux_ish_haqi_hujjat_bekor_v1',
                      /* 2026-12-04 (egasi tasdig'i, PR #858): QQS/ESF yozuvi. RPC ichida _t2_bux_ruxsat(accounting.write):
                         bugalter, pto, direktor; SECURITY DEFINER, qat'iy search_path, t2_audit_yoz; BFF: financial.write. */
                      't2_bux_qqs_esf_yoz_v1',
                      /* 2026-11-04: yuk birjasi (egasi tomoni; procurement.write/approve RPC ichida; yuk _shared/yuk-birjasi-yuk.ts oq ro'yxati). */
                      't2_yb_yuk_saqla_v1', 't2_yb_yuk_elon_v1', 't2_yb_yuk_javob_v1', 't2_yb_yuk_bekor_v1', 't2_yb_yuk_tasdiq_v1', 't2_yb_yuk_baho_v1', 't2_yb_yuk_nizo_v1',
                      /* 2026-11-05: ish kartasi (smeta.write RPC ichida; idempotent operation_id, CAS). */
                      't2_ish_kartasi_saqla_v1', 't2_ish_kartasi_arxiv_v1', 't2_ish_kartasi_ulush_saqla_v1',
                      /* 2026-11-12: naryad + kompaniya lug'ati (smeta.write RPC ichida; hisobla — financial.write; idempotent operation_id, CAS). */
                      't2_naryad_yoz_v1', 't2_osuvchi_yoz_v1',
                      /* 2026-11-12: usta «Bugun» (20261214300000): qoralama fakt / qaror / zayavka; ruxsat RPC ichida (self.work.write / fakt.write). */
                      't2_usta_fakt_qoralama_v1', 't2_usta_fakt_qaror_v1', 't2_usta_zayavka_v1', 't2_naryad_usta_bajarildi_v1',
                      /* 2026-12-15 (faollashtirish, egasi tasdiqladi): namuna obyekt yaratish/o'chirish (object.write; RPC ichida a'zolik + rol, kompaniya 17 yopiq). */
                      't2_namuna_obyekt_yarat_v1', 't2_namuna_obyekt_ochir_v1',
                     /* 2026-12-18 (egasi: obuna + 5 soatlik/haftalik limit, 20270212009500): reja so'rovi va ortiqcha ruxsati; actor sessiyadan,
                        operation_id majburiy (uuid), kompaniya rejasi/ortiqchasi uchun boss/admin ni RPC tekshiradi; sotib olish superadmin tasdig'idan o'tadi. */
                     't2_obuna_sorov_v1', 't2_obuna_ortiqcha_v1',
                      /* 2026-12-23 (egasi tasdiqladi, #1182): mehnat muhofazasi yozuvlari. */
                      't2_hse_bekor_v1', 't2_hse_chora_yoz_v1', 't2_hse_guvohnoma_yoz_v1', 't2_hse_hodisa_yoz_v1', 't2_hse_naryad_amal_v1', 't2_hse_naryad_yoz_v1', 't2_hse_siz_yoz_v1', 't2_hse_sozlama_yoz_v1',
                      /* 2026-12-23 (egasi tasdiqladi, #1180): qurilish maydoni yozuvlari. */
                      't2_maydon_brigada_azo_v1', 't2_maydon_brigada_saqla_v1', 't2_maydon_davomat_yoz_v1', 't2_maydon_kunlik_hisobot_v1', 't2_maydon_material_sorov_v1', 't2_maydon_naryad_imzo_v1', 't2_maydon_prostoy_bekor_v1', 't2_maydon_prostoy_yoz_v1',
                      /* 2026-12-23 (egasi tasdiqladi, #1181): kirish nazorati va ijro sxema/geodeziya yozuvlari. */
                      't2_sklad_kirish_nazorat_yoz_v1', 't2_sklad_kirish_nazorat_yop_v1', 't2_aosr_ijro_sxema_yoz_v1', 't2_aosr_ijro_geodez_yoz_v1', 't2_aosr_ijro_bekor_v1',
                      /* 2026-12-23 (egasi tasdiqladi, #1189): AOSR akt hayoti (tasdiqlash, obyektga o'tkazish, nusxa). */
                      't2_aosr_tasdiqla_v1', 't2_aosr_kochir_v1', 't2_aosr_nusxa_v1',
                      't2_aosr_jurnal_import_v1', 't2_aosr_jurnal_kun_yoz_v1', 't2_aosr_jurnal_yozuv_bekor_v1', 't2_aosr_jurnal_yozuv_yoz_v1',
                      /* 2027-01-01 (egasi tasdiqladi, 3-to'plam, #1360): mashina holati va yo'l varag'i, odamni obyektga biriktirish, xavf xabariga javob,
                         hodisaga surat, naryad pulini brigadaga bo'lish, kunlik hisobotni buyurtmachiga yuborish; shartnoma_saqla o'rniga v3. */
                      't2_tr_mashina_holat_v1', 't2_tr_varaq_v1', 't2_obyekt_odam_biriktir_v1', 't2_hse_xabar_yoz_v1', 't2_hse_hodisa_foto_v1',
                      't2_maydon_naryad_taqsim_v1', 't2_maydon_hisobot_yubor_v1',
                      /* 2027-01-01 (egasi tasdiqladi, #1349): yetkazib beruvchining o'z narx ro'yxati. */
                      't2_yet_prays_saqla_v1',
                      /* 2027-01-01 (egasi tasdiqladi, #1358): xato xarid kirimini va «to'landi» belgisini bekor qilish, so'rovni smeta
                         qatoriga bog'lash, yaroqsiz molni yetkazuvchiga dalolatnoma bilan qaytarish. */
                      't2_zayavka_xarid_storno_v1', 't2_zayavka_xarid_tolov_bekor_v1', 't2_zayavka_qator_bogla_v1', 't2_yetkazuvchiga_qaytar_v1',
                      /* 2027-01-01 (egasi tasdiqladi, #1361): nazorat nuqtasi va PPR (boss, PTO, prorab), pretenziya (ular va yurist; summasi faqat boss, buxgalter),
                         ushlanma/avans/kafolat va yakuniy qabul sanasi (boss, buxgalter), mashina ta'miri (boss, mexanik). Pul o'tkazmaydi. */
                      't2_aosr_ijro_nuqta_yoz_v1', 't2_aosr_ijro_ppr_yoz_v1', 't2_shartnoma_pretenziya_saqla_v1', 't2_shartnoma_pretenziya_holat_v1', 't2_shartnoma_pretenziya_dalil_v1',
                      't2_shartnoma_pretenziya_summa_v1', 't2_shartnoma_tolov_param_v1', 't2_shartnoma_tolov_qabul_yoz_v1', 't2_tr_tamir_yoz_v1',
                      /* 2027-01-01 (egasi tasdiqladi, #1362): korrektirovka paketi (smeta.write); asl smeta o'zgarmaydi. */
                      't2_korrektirovka_yoz_v1',
                      /* 2027-01-01 (egasi 15:51 da rozi bo'ldi, 5-to'plam): geodezist hajmi, uning holati va cho'kish (#1371);
                         mashina ishini obyekt xarajatiga yozish va shina hisobi (#1364). */
                      't2_aosr_ijro_hajm_yoz_v1', 't2_aosr_ijro_hajm_holat_v1', 't2_aosr_ijro_chokish_yoz_v1', 't2_tr_mashina_xarajat_v1', 't2_tr_shina_yoz_v1'].sort();
    T('RPC ro\'yxati AYNAN belgilangan ' + KUTILGAN.length + ' ta domen amali',
      JSON.stringify(amallar) === JSON.stringify(KUTILGAN),
      'topildi: ' + amallar.join(', '));
    /* RPC nomi FAQAT ro'yxatdan — so'rovdan emas */
    T('RPC nomi so\'rov tanasidan olinmaydi',
      /rpc\/' \+ AMALLAR\[amal\]\.rpc/.test(s) &&
      !/rpc\/' \+ so\./.test(s) && !/rpc\/\$\{so\./.test(s));
    /* Manbada apostrof qochirilgan (`Noma\'lum`) — shuni hisobga olamiz */
    T('noma\'lum amal RAD etiladi',
      /Noma\\?'lum amal/.test(s));
  }
  /* ⚠️ Qator qo'shishda ham idempotentlik MAJBURIY: tarmoq uzilib
     qayta yuborilsa smetaga ikkita bir xil qator tushardi. */
  T("qator qo'shishda operation_id majburiy",
    s.indexOf('ikkinchi qator yaratadi') > 0);
  /* ⚠️ MANFIY norma (ПЕРЕРАСЧЁТ) bloklanmasin — bu tizimda bir
     necha marta `> 0` sharti bilan yo'qotilgan. */
  T("norma tekshiruvi `> 0` EMAS (manfiy o'tadi)",
    /norma = Number\(so\.norma\)/.test(s) && !/norma\s*<=?\s*0/.test(s));
  T('ixtiyoriy jadvalga yozish yo\'q',
    s.indexOf('/rest/v1/' + '${') < 0 && !/rest\/v1\/'\s*\+\s*[a-z]/.test(s));
  T('versiya MAJBURIY (usiz rad etiladi)',
    s.indexOf('kutilgan_versiya majburiy') >= 0);
  /* ⚠️ 2026-09-07 (Claude, P0): AVVAL bu yerda `sess.rol === 'boss'`
     satri tekshirilardi — bu global check `boss`ni HAM bloklardi, bu
     XATO edi (real ruxsat jadvaliga ko'ra boss to'liq yozish huquqiga
     ega, faqat rahbar emas). Endi to'g'ri qonunga mos: faqat `rahbar`
     bloklanadi. */
  T('rahbar roli yoza olmaydi (boss EMAS)',
    /roleAuthority\(sess, ctx\.env\)/.test(s) && /mayWriteCompanies\(sess, \[\.\.\.targets\], dataPermission\(amal,true,so\)\)/.test(s) &&
    /if \(!mayWriteCompanies[\s\S]{0,200}status: 403/.test(s) &&
    !/if \(sess\.rol === '(boss|rahbar)'\)/.test(s));
  T('maydon oq ro\'yxati bor',
    /RUXSAT\s*=\s*\['nom',\s*'hajm',\s*'narx',\s*'birlik',\s*'kat'\]/.test(s));
  T('manba doim `frontend` (klient o\'zi tanlay olmaydi)',
    s.indexOf("p_manba: 'frontend'") >= 0);
  T('native Fakt sessiyadagi actor ID bilan V2 RPCga boradi',
    s.indexOf("fakt_yoz_v2: { rpc: 't2_fakt_yoz_v2' }") >= 0 &&
    s.indexOf("p_actor_id: sess.foydalanuvchi_id") >= 0 &&
    s.indexOf("p_actor_label: sess.email || null") >= 0);
  T('native Fakt operation_id siz rad etiladi',
    s.indexOf("operation_id UUID bo\\'lishi kerak") >= 0);
}

console.log('\n── 2. O\'QISH ESHIGI YOZMAYDI ──');
{
  const s = oqi('functions/api/sb.ts');
  T('faqat GET so\'rov (method yozilmagan → GET)',
    s.indexOf("method: 'POST'") < 0 && s.indexOf('method:"POST"') < 0);
  T('t2_ jadvallar oq ro\'yxatda', s.indexOf("'t2_daraxt'") >= 0);
  T('t2_kompaniya o\'qilishi mumkin', s.indexOf("'t2_kompaniya'") >= 0);
}

console.log('\n── 3. KOMPANIYA FILTRI TUSHIB QOLMAGANMI ──');
{
  const s = oqi('src/api/supabase.ts');
  T('obyektlar kompaniya bo\'yicha filtrlanadi',
    s.indexOf("'kompaniya_id=eq.'") >= 0);
  T('kompaniyalar ro\'yxati faqat FAOL larni oladi',
    s.indexOf('faol=is.true') >= 0);
  T('tahrir funksiyasi versiyani talab qiladi',
    /kutilganVersiya:\s*number/.test(s));

  const o = oqi('src/test02/TestObyektlar.tsx');
  T('ro\'yxat sahifasi kompaniya hook\'ini ishlatadi',
    o.indexOf('useKompaniya') >= 0 && o.indexOf('sbT2ObyektlarOlKomp') >= 0);
  T('kompaniya almashsa qayta o\'qiydi',
    o.indexOf('[joriy?.id') >= 0);
}

console.log('\n── 4. TIZIM_01 GA TEGILMAGANMI ──');
{
  const o = oqi('src/test02/TestObyektlar.tsx');
  const d = oqi('src/test02/TestDaraxt.tsx');
  T('Tizim_02 eski `holat` jadvalini o\'qimaydi',
    o.indexOf("'holat'") < 0 && d.indexOf("jadval: 'holat'") < 0);
  T('Tizim_02 eski `obyektlar` jadvalini o\'qimaydi',
    o.indexOf("sbObyektlarOl(") < 0);
}

console.log('\n── 5. HALOLLIK QOIDALARI ──');
{
  const o = oqi('src/test02/TestObyektlar.tsx');
  T('narxlanmagan qatorlar OCHIQ ko\'rsatiladi',
    o.indexOf('NARXLANMAGAN') >= 0 || o.indexOf('narxsiz') >= 0);
  /* Qator tahriri test02 dagi eski sahifa emas: haqiqiy LRV daraxti
     ishlatadigan kanonik modal tekshiriladi. */
  const t = oqi('src/umumiy/ui/QatorTahrirModal.tsx');
  T('ziddiyat «xato» emas, tushuntirish sifatida ko\'rsatiladi',
    t.indexOf('boshqa foydalanuvchi o‘zgartirdi') >= 0);
  T('bo\'sh qiymat 0 emas, «yo\'q» ekani aytiladi',
    t.indexOf("return v == null ? ''") >= 0);
}

console.log(`\n═══ ${ok} o'tdi, ${xato} yiqildi ═══`);
process.exit(xato ? 1 : 0);
