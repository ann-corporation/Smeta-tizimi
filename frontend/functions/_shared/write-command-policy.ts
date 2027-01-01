/**
 * YOZISH BUYRUQLARI REYESTRI (Smeta Network auditi P0, egasi 2026-10-21: «butun rejani bajar»).
 * /api/sb-yoz dagi HAR bir amal shu yerda aniq ruxsat bilan yozilgan. Reyestrda yo'q amal — FAIL-CLOSED:
 * `command.unregistered` ruxsati hech kimda yo'q, middleware PERMISSION_DENIED qaytaradi.
 * Yangi amal qo'shilganda: sb-yoz.ts AMALLAR + shu reyestr (write-command-policy.test.ts ikkalasini solishtiradi).
 * Dastlabki qiymatlar avvalgi nom-regex tasnifidan olingan (xatti-harakat o'zgarmasin), aniq xatolar izohlangan.
 */
import { dataPermission } from './permission-policy';
import { qoralamaStepUp } from '../../src/lib/jarvis/qoralama-vositalar';

export const RUXSATSIZ_BUYRUQ = 'command.unregistered';

/** Tanadagi maydonga qarab ruxsati o'zgaradigan buyruqlar (masalan F2 holat o'tishi: bekor / tuzatish / tasdiq). */
export const DINAMIK_BUYRUQLAR: ReadonlySet<string> = new Set(["akt_lifecycle_transition_v1","akt_yarat","buyurtma_otish_v1","naryad_yoz_v1","naryad_usta_bajarildi_v1","osuvchi_yoz_v1"]);

export const WRITE_COMMAND_POLICY: Readonly<Record<string, string>> = {
  qoshimcha_ish_yarat_v1: 'smeta.write',
  fakt_smetadan_tashqari_v1: 'fakt.write',
  ish_turi_saqla_v1: 'smeta.write',
  ish_abc_saqla_v1: 'smeta.write', // 2026-10-21: RPC smeta.write talab qiladi (avval document.write edi)
  ish_abc_ochir_v1: 'smeta.write', // 2026-10-21: RPC smeta.write talab qiladi (avval document.write edi)
  qator_ish_abc_ochir_v1: 'smeta.write',
  qator_ish_abc_ochir_v2: 'smeta.write',
  ish_abc_tahrir_v1: 'smeta.write', // 2026-10-21: RPC smeta.write talab qiladi (avval document.write edi)
  qator_ish_abc_tahrir_v1: 'smeta.write',
  qator_ish_abc_tahrir_v2: 'smeta.write',
  qator_resurs_ish_zamena_v1: 'smeta.write',
  smeta_bolim_yarat_v1: 'smeta.write',
  korrektirovka_yoz_v1: 'smeta.write',
  ish_kartasi_saqla_v1: 'smeta.write',
  ish_kartasi_arxiv_v1: 'smeta.write',
  ish_kartasi_ulush_saqla_v1: 'smeta.write',
  naryad_usta_bajarildi_v1: 'smeta.write', // 20261216700000: dinamik — tanada naryad_amal='bajarildi' bo'lsa self.work.write|smeta.write (naryad_yoz_v1 bilan bir xil); RPC usta_foydalanuvchi_id = actor ni tekshiradi
  osuvchi_yoz_v1: 'company.read', // 20261217400000: dinamik (permission-policy.ts): taklif_* - control.global.write, sozlama_saqla - control.company.write; RPC ham tekshiradi
  naryad_yoz_v1: 'smeta.write', // 20261214800000: hisobla — RPC yana financial.write talab qiladi
  shartnoma_saqla_v2: 'document.write|financial.write', // bazadagi funksiya buxgalterga ham ruxsat beradi
  qarzdorlik_saqla_v1: 'financial.write',
  qarzdorlik_import_v1: 'financial.write',
  /* 2026-11-04: HR + KPI - RPC aniq ruxsatni (hr.pii.write, hr.write, ...) ichida yana tekshiradi. */
  hr_xodim_saqla_v1: 'hr.write',
  hr_sxema_saqla_v1: 'payroll.write',
  hr_kalendar_saqla_v1: 'hr.write',
  hr_tabel_saqla_v1: 'hr.tabel.write',
  hr_tuzatma_saqla_v1: 'hr.tabel.write',
  hr_tuzatma_qaror_v1: 'payroll.write',
  hr_oylik_v1: 'payroll.write',
  hr_kpi_qoida_saqla_v1: 'payroll.write',
  /* Mehnat muhofazasi (20270212011100): mehnat_muhofaza roli document.write ga ega; RPC a'zolik + ruxsatni yana tekshiradi. */
  hse_instruktaj_yoz_v1: 'document.write',
  hse_instruktaj_bekor_v1: 'document.write',
  hse_sozlama_yoz_v1: 'document.write',
  hse_naryad_yoz_v1: 'document.write',
  hse_naryad_amal_v1: 'document.write',
  hse_siz_yoz_v1: 'document.write',
  hse_guvohnoma_yoz_v1: 'document.write',
  hse_hodisa_yoz_v1: 'document.write',
  hse_chora_yoz_v1: 'document.write',
  hse_bekor_v1: 'document.write',
  hse_xabar_yoz_v1: 'quality.inspect|control.company.write', // xavf xabariga javob (20270303204000); hodisa ochish RPC ichida document.write ni ham talab qiladi
  hse_hodisa_foto_v1: 'document.write',
  bux_boshlash_v1: 'financial.write',
  bux_hisob_saqla_v1: 'financial.write',
  bux_moslik_saqla_v1: 'financial.write',
  bux_avto_v1: 'financial.write',
  bux_qolda_v1: 'financial.write',
  bux_storno_v1: 'financial.write',
  bux_davr_v1: 'financial.write',
  bux_shablon_tanla_v1: 'financial.write',
  bux_davr_blok_v1: 'financial.write',
  bux_mat_manba_v1: 'financial.write',
  bux_hisob_tasdiq_v1: 'financial.write',
  bux_saldo_import_v1: 'financial.write',
  bux_saldo_bekor_v1: 'financial.write',
  bux_tannarx_v1: 'financial.write',
  bux_ustama_taqsimot_v1: 'financial.write',
  bux_tannarx_ulushli_v1: 'financial.write',
  bux_hisobot_saqla_v1: 'financial.write',
  bux_bank_yuklash_v1: 'financial.write',
  bux_bank_qabul_v1: 'financial.write',
  bux_qayta_otkazish_v1: 'accounting.approve',
  bux_tolov_dublikat_inkor_v1: 'financial.write',
  bux_kassa_yoz_v1: 'financial.write|cash.write',
  bux_kassa_bekor_v1: 'financial.write',
  /* To'lov muddati va «Tizim topdi» yopishlari (20270301180000); accounting.write RPC ichida. */
  bux_tolov_muddat_yoz_v1: 'financial.write',
  bux_topilma_yopish_v1: 'financial.write',
  /* Ish haqi hujjati: faqat bugalter va direktor (payroll.write); pto da financial.write bor, payroll yo'q. RPC ham payroll.write ni tekshiradi. */
  bux_ish_haqi_hujjat_yoz_v1: 'payroll.write',
  bux_ish_haqi_hujjat_bekor_v1: 'payroll.write',
  bux_qqs_esf_yoz_v1: 'financial.write',
  bux_taqsim_saqla_v1: 'financial.write',
  bux_bank_import_v1: 'financial.write',
  bux_tashqi_v1: 'financial.write',
  bux_os_saqla_v1: 'financial.write',
  bux_amort_yurgiz_v1: 'financial.write',
  shartnoma_oylik_paket_saqla_v1: 'document.write',
  /* Shartnoma / DS asl fayli bog'i (20261203000900): RPC ham document.write ni tekshiradi. */
  shartnoma_hujjat_bogla_v1: 'document.write',
  shartnoma_hujjat_ajrat_v1: 'document.write',
  /* NARX-DINAMIKA-F3 (20270201000300): RPC ham aynan shu capability ni tekshiradi. */
  narx_indeks_yoz_v1: 'narx.write',
  narx_indeks_bekor_v1: 'narx.write',
  shartnoma_narx_shart_saqla_v1: 'financial.write',
  /* WP-17 (20270212012100): shartnoma kartasi — RPC ham aynan shu capability ni tekshiradi. */
  shartnoma_karta_saqla_v1: 'financial.write',
  /* Ushlanma/avans/kafolat parametrlari (20270208001300) va yakuniy qabul sanasi (20270303163000). */
  shartnoma_tolov_param_v1: 'financial.write',
  shartnoma_tolov_qabul_yoz_v1: 'financial.write',
  /* Pretenziyalar (20270303164200): yuridik qayd — document.write, USTIGA shartnomani yuritish huquqi yoki yurist (lib/pretenziya/ruxsat, sb-yoz.ts); summa — faqat financial.write. RPC ham shuni tekshiradi. */
  shartnoma_pretenziya_saqla_v1: 'document.write', shartnoma_pretenziya_holat_v1: 'document.write', shartnoma_pretenziya_dalil_v1: 'document.write',
  shartnoma_pretenziya_summa_v1: 'financial.write',
  /* Uy sotish (20261124000000): RPC ham aynan shu capability ni tekshiradi. */
  sotuv_loyiha_saqla_v1: 'sales.price', sotuv_ochiq_sozla_v1: 'sales.price', sotuv_narx_ozgartir_v1: 'sales.price', sotuv_birlik_holat_v1: 'sales.price',
  sotuv_birlik_saqla_v1: 'sales.write', sotuv_bitim_saqla_v1: 'sales.write', sotuv_bron_v1: 'sales.write', sotuv_bron_bekor_v1: 'sales.write',
  sotuv_grafik_saqla_v1: 'sales.write', sotuv_tolov_yoz_v1: 'sales.payment', sotuv_tolov_bekor_v1: 'sales.payment',
  sverka_yozuv_v1: 'financial.write',
  sverka_import_v1: 'financial.write',
  f2_reestr_yoz_v1: 'financial.write',
  f2_reestr_bekor_v1: 'financial.write',
  /* PTO (f2.prepare) faqat raqam, imzo sanasi, skan yozadi; qog'oz jamini va boshqa rollarni baza to'xtatadi (20270220210000). */
  akt_rekvizit_yoz_v1: 'f2.prepare|financial.write',
  tolov_taqsimot_saqla_v1: 'financial.write',
  forma3_f2_bog_v1: 'financial.write',
  fayl_amal_v1: 'document.write',
  m29_bajar_v1: 'fakt.write',
  m29_bekor_v1: 'fakt.write',
  m29_bajar_v2: 'fakt.write', // material izi 1-bosqich: RPC v1 bilan bir xil ruxsat (fakt.write)
  /* Material izi 2-bosqich (20270212009200): RPC bilan bir xil capability; shaxs qoidalari (MJSh = actor, PTO/bugalter != tuzuvchi) RPC da. */
  sklad_mjsh_tayinla_v1: 'accounting.approve',
  sklad_mjsh_qabul_v1: 'warehouse.receive',
  sklad_mjsh_kirim_tasdiq_v1: 'warehouse.receive',
  m29_tasdiq_yarat_v1: 'fakt.write',
  m29_tasdiq_pto_v1: 'f2.approve',
  m29_tasdiq_mjsh_v1: 'warehouse.receive',
  m29_tasdiq_bugalter_v1: 'accounting.approve',
  /* C11 PR-B: RPC (t2_sklad_markaziy_prixod_import_v1/_storno_v1) ham document.write talab qiladi. */
  sklad_kirim_import_v1: 'document.write',
  sklad_kirim_storno_v1: 'document.write',
  sklad_berdim_v1: 'warehouse.write|document.write', // 2026-11-15: omborchi (warehouse.write) ham yoza oladi; document.write (pto/prorab) saqlanadi. RPC: 20261224110000 (tasdiq kutadi)
  token_sarfla_v1: 'company.read',
  token_qaytar_v1: 'company.read',
  token_yakunla_v1: 'company.read',
  token_referal_kod_ol_v1: 'company.read', // 20270204001100: o'z kodi (RPC a'zolikni tekshiradi)
  token_referal_bogla_v1: 'company.read',
  token_referal_bekor_v1: 'control.global.write', // faqat superadmin; RPC ham tekshiradi
  token_kvitansiya_qaytar_v1: 'control.global.write', // 20270204001100: faqat superadmin; RPC ham tekshiradi
  /* Egasi 18.12: obuna so'rovi va ortiqcha kaliti — a'zo; kompaniya rejasi uchun boss/admin RPC ichida tekshiriladi. */
  obuna_sorov_v1: 'company.read',
  obuna_ortiqcha_v1: 'company.read',
  tolov_sorov_yarat_v1: 'financial.write',
  token_toldir_v1: 'control.global.write',
  obuna_belgila_v1: 'control.global.write',
  demo_manba_belgila_v1: 'document.write',
  zamena_ish_yarat_v1: 'smeta.write',
  zamena_almashtirish_belgila_v1: 'smeta.write',
  resurs_bola_qosh_v1: 'smeta.write',
  ish_resurslar_bilan_yarat_v1: 'smeta.write',
  catalog_observation_yoz_v1: 'document.write',
  smeta_narxla_res: 'narx.write',
  smeta_narxla_res_v3: 'narx.write',
  qator_tahrir: 'smeta.write',
  qator_qosh: 'smeta.write',
  akt_yarat_v2: 'f2.prepare',
  f2_qoralama_yangila_v1: 'f2.prepare',
  akt_podval_yoz_v1: 'f2.prepare',
  price_basis_yarat: 'narx.write',
  f2_import_job_yarat: 'f2.import',
  f2_import_job_ilgarilash: 'f2.import',
  f2_import_job_recover: 'f2.import',
  f2_import_job_cancel: 'f2.import',
  f2_import_draft_saqla: 'f2.import',
  akt_correction_create_v1: 'f2.correct',
  akt_tasdiqlash: 'f2.approve',
  akt_bekor: 'f2.cancel',
  narx_belgila: 'narx.write',
  narx_sana_qosh: 'narx.write',
  skladga_yozish: 'warehouse.write|document.write', // 2026-11-15: omborchi kirim/chiqim (middleware | — ikkalasidan biri)
  faktura_yoz: 'financial.write',
  ish_turi_yoz: 'smeta.write',
  shaxsiy_smeta_yarat: 'smeta.write',
  erp_amal: 'control.company.write',
  grafik_yangilash: 'document.write',
  grafik_sozlama_saqla: 'document.write',
  boss_tahlil_boshla: 'financial.write',
  sozlama_saqla: 'control.company.write',
  tizim_amal: 'control.global.write',
  xato_yoz: 'document.write',
  kirish_amal: 'control.company.write',
  taklif_yubor: 'control.company.write',
  taklif_qabul: 'control.company.write',
  birja_rfq_yarat: 'document.write',
  birja_taklif_ber: 'document.write',
  /* TENDER (2026-11-03): mavjud xarid capability lari qayta ishlatiladi (yangi nom YO'Q). Yetkazuvchi tomoni — supply.offer;
     xaridor tomoni — procurement.write (tasdiq/e'lon/g'olib/raund/bekor RPC ichida procurement.approve ni ham talab qiladi). */
  tender_saqla_v1: 'procurement.write',
  tender_otish_v1: 'procurement.write', // RPC: tasdiqlashda/shartnoma/bajarilmoqda — write; elon/baholash/yopildi/bekor/qaytarish — approve
  tender_raund_v1: 'procurement.approve',
  tender_taklif_v2: 'supply.offer',
  tender_taklif_qaytar_v2: 'supply.offer',
  tender_savol_ber_v1: 'supply.offer',
  tender_javob_v1: 'procurement.write',
  tender_baholash_saqla_v1: 'procurement.write',
  tender_golib_v2: 'procurement.approve',
  tender_baho_ber_v1: 'procurement.write',
  tender_fayl_bogla_v1: 'procurement.write',
  tender_taklif_fayl_bogla_v1: 'supply.offer',
  /* BUYURTMA (20261108410000): xaridor yaratadi/qabul qiladi - procurement.write (RPC: qabul = warehouse.receive YOKI procurement.write; shlyuz qat'iyroq);
     yetkazuvchi olib ketish joyini yozadi - supply.fulfil; o'tish buyrug'i tanaga qaraydi (buyurtma_otish_v1 - DINAMIK); o'qish - procurement.read. */
  buyurtma_yarat_v1: 'procurement.write',
  buyurtma_olish_yoz_v1: 'supply.fulfil',
  buyurtma_qabul_v1: 'procurement.write',
  buyurtma_qabul_yakunla_v1: 'procurement.write',
  buyurtma_royxat_v1: 'procurement.read',
  buyurtma_tafsilot_v1: 'procurement.read', buyurtma_tolov_holati_v1: 'procurement.read',
  buyurtma_prays_saqla_v1: 'supply.offer',
  viborka_smetadan_toldir: 'smeta.write',
  viborka_qabul_yoz: 'document.write',
  shartnoma_saqla: 'document.write',
  shartnoma_ochir: 'document.write',
  shartnoma_bog_saqla: 'document.write',
  nakrutka_saqla: 'narx.write',
  tolov_yoz: 'financial.write',
  tolov_tahrir: 'financial.write',
  tolov_ochir: 'financial.write',
  xarajat_yoz: 'financial.write',
  xarajat_tahrir: 'financial.write',
  xarajat_ochir: 'financial.write',
  arxivla_v1: 'document.write',
  arxivdan_tiklash_v1: 'document.write',
  arxiv_butunlay_v1: 'document.write', // RPC faqat admin/superadminga ruxsat beradi
  korzinkaga_tashlash: 'document.write',
  korzinkadan_tiklash: 'document.write',
  butunlay_ochirish: 'document.write',
  obyekt_yangila: 'object.write',
  aosr_yoz: 'document.write',
  aosr_bekor: 'document.write',
  aosr_bog_saqla: 'document.write',
  aosr_bog_ochir: 'document.write',
  aosr_bog_hajm_v1: 'document.write',
  aosr_asos_qoralama_v1: 'document.write',
  aosr_komissiya_toldir_v1: 'document.write',
  aosr_fayl_biriktir_v1: 'document.write',
  aosr_tasdiqla_v1: 'document.write',
  aosr_kochir_v1: 'document.write',
  aosr_nusxa_v1: 'document.write',
  aosr_bog_ommaviy_v1: 'document.write',
  aosr_avto_qoralama_v1: 'document.write',
  aosr_yoz_v2: 'document.write',
  aosr_tahrir_v1: 'document.write',
  aosr_reestr_sinx_v1: 'document.write',
  lab_protokol_yoz: 'document.write',
  lab_protokol_bekor: 'document.write',
  lab_protokol_bog_saqla: 'document.write',
  /* SIFAT va GEODEZIYA (20270212014200): kirish nazorati, ijro sxemasi, geodezik hujjat, bekor — RPC ham document.write ni tekshiradi. */
  /* Rad qarori va yetkazuvchiga qaytarish (20270303132000): sifat qarori egasi (inspektor, sifat) document.write siz ham yozadi; RPC ham shunday. */
  sklad_kirish_nazorat_yoz_v1: 'document.write|quality.decide',
  sklad_kirish_nazorat_yop_v1: 'document.write|quality.decide',
  yetkazuvchiga_qaytar_v1: 'document.write|quality.decide',
  /* Geodezist (20270303202000): survey.write - faqat biriktirilgan obyektda, faqat o'z yozuvini bekor qiladi (RPC tekshiradi). */
  aosr_ijro_sxema_yoz_v1: 'document.write|survey.write',
  aosr_ijro_geodez_yoz_v1: 'document.write|survey.write',
  aosr_ijro_bekor_v1: 'document.write|survey.write',
  aosr_ijro_ppr_yoz_v1: 'document.write',
  aosr_ijro_nuqta_yoz_v1: 'document.write',
  aosr_ijro_hajm_yoz_v1: 'document.write|survey.write',
  aosr_ijro_hajm_holat_v1: 'document.write|survey.write',
  aosr_ijro_chokish_yoz_v1: 'document.write|survey.write',
  kompaniya_logo_saqla: 'company.profile.update',
  nakrutka_podval_saqla: 'narx.write',
  nakrutka_podval_ochir: 'narx.write',
  narx_manba_yoz: 'narx.write',
  narx_manba_bekor: 'narx.write',
  platforma_narx_manba_yoz: 'control.global.write',
  platforma_narx_manba_bekor: 'control.global.write',
  obyekt_hudud_belgila: 'object.write',
  narx_protokol_yarat: 'narx.write',
  narx_protokol_tasdiqla: 'narx.write',
  narx_protokol_bekor: 'narx.write',
  narx_dalil_bogla: 'narx.write',
  narx_dalil_ochir: 'narx.write',
  audit_yoz: 'document.write',
  hujjat_yoz: 'document.write',
  hujjat_ochir: 'document.write',
  sklad_mustaqil_yarat: 'document.write',
  kadr_mustaqil_yarat: 'document.write',
  texnika_mustaqil_yarat: 'document.write',
  resurs_yarat_v2: 'document.write',
  resurs_yangila_v2: 'document.write',
  resurs_bekor_v2: 'document.write',
  resurs_bog_saqla: 'document.write',
  resurs_bog_ochir: 'document.write',
  loyiha_yarat: 'project.write',
  loyiha_yangila: 'project.write',
  loyiha_ochir: 'project.write',
  obyekt_loyihaga_biriktir: 'project.write',
  obyekt_yarat: 'object.write',
  namuna_obyekt_yarat: 'object.write',
  namuna_obyekt_ochir: 'object.write',
  resurs_kategoriya_belgila: 'smeta.write',
  nakrutka_koef_saqla: 'narx.write',
  shartnoma_qamrov_saqla: 'document.write',
  loyiha_qatnashchi_biriktir: 'project.write',
  loyiha_qatnashchi_ochir: 'project.write',
  kontragent_saqla: 'document.write',
  kontragent_ochir: 'document.write',
  bajarilmadi_belgila: 'fakt.write',
  bajarilmadi_bekor: 'fakt.write',
  /* PTO-CORE-001: smeta versiyasi / farq / da'vo (qoplama, t2_qator o'zgarmaydi); RPC ham smeta.write talab qiladi. */
  smeta_versiya_yarat_v1: 'smeta.write',
  smeta_versiya_pozitsiya_yoz_v1: 'smeta.write',
  smeta_versiya_moslik_yoz_v1: 'smeta.write',
  smeta_versiya_qaror_v1: 'smeta.write',
  smeta_versiya_bekor_v1: 'smeta.write',
  xarajat_kirit_v1: 'financial.write',
  xarajat_bekor_v1: 'financial.write',
  /* TRANSPORT v1: park/haydovchi/hujjat — machinery.write; tarif/yoqilg'i narxi/reys rejasi/yopish/bekor — logistics.dispatch; haydovchi harakati — logistics.trip (RPC o'z reysini tekshiradi); obyekt xarajatiga o'tkazish — financial.write. */
  transport_mashina_saqla_v1: 'machinery.write',
  transport_haydovchi_saqla_v1: 'machinery.write',
  transport_hujjat_saqla_v1: 'machinery.write',
  transport_mashina_holat_v1: 'machinery.write',
  transport_varaq_v1: 'machinery.write',
  transport_yoqilgi_narx_saqla_v1: 'logistics.dispatch',
  transport_tarif_saqla_v1: 'logistics.dispatch',
  transport_reys_saqla_v1: 'logistics.dispatch',
  transport_reys_yurish_v1: 'logistics.trip',
  transport_reys_yop_v1: 'logistics.dispatch',
  transport_reys_bekor_v1: 'logistics.dispatch',
  transport_xarajat_otkaz_v1: 'financial.write',
  tr_tamir_yoz_v1: 'machinery.write',
  mashina_xarajat_v1: 'financial.write',
  /* Shina hisobi (20270304110200): mexanik. */
  tr_shina_yoz_v1: 'machinery.write',
  /* YUK BIRJASI v1: e'lon/bekor/baho/nizo — procurement.write; taklifga javob (qabul/qarshi) va yetkazishni tasdiqlash — procurement.approve (RPC ham shuni tekshiradi). */
  yb_yuk_saqla_v1: 'procurement.write', yb_yuk_elon_v1: 'procurement.write', yb_yuk_bekor_v1: 'procurement.write', yb_yuk_baho_v1: 'procurement.write', yb_yuk_nizo_v1: 'procurement.write',
  yb_yuk_javob_v1: 'procurement.approve', yb_yuk_tasdiq_v1: 'procurement.approve',
  moliya_qolda_yoz_v1: 'financial.write',
  solishtiruv_tushuntir_v1: 'financial.write',
  solishtiruv_yangila_v1: 'financial.write',
  fakt_yoz_v2: 'fakt.write',
  /* Usta «Bugun»: qoralama/zayavka — self.work.write (RPC ham tekshiradi); qaror — fakt.write. */
  usta_fakt_qoralama_v1: 'self.work.write',
  usta_zayavka_v1: 'self.work.write',
  /* Qurilish maydoni (20270212014100): RPC bilan bir xil capability (| — ikkalasidan biri). */
  aosr_jurnal_kun_yoz_v1: 'fakt.write',
  aosr_jurnal_import_v1: 'fakt.write',
  aosr_jurnal_yozuv_yoz_v1: 'fakt.write',
  aosr_jurnal_yozuv_bekor_v1: 'fakt.write',
  maydon_brigada_saqla_v1: 'hr.tabel.write',
  maydon_brigada_azo_v1: 'hr.tabel.write',
  maydon_davomat_yoz_v1: 'hr.tabel.write',
  maydon_prostoy_yoz_v1: 'self.work.write|fakt.write',
  maydon_prostoy_bekor_v1: 'self.work.write|fakt.write',
  maydon_material_sorov_v1: 'self.work.write|procurement.write',
  maydon_naryad_imzo_v1: 'self.work.write|smeta.write',
  maydon_naryad_taqsim_v1: 'hr.tabel.write',
  maydon_kunlik_hisobot_v1: 'fakt.write',
  maydon_hisobot_yubor_v1: 'fakt.write',
  maydon_odam_biriktir_v1: 'fakt.write', // faqat prorab, o'z obyekti va dala odami: chegarani RPC tekshiradi (20270303205300)
  /* Xarid oddiy yo'li (20270212009300): RPC bilan bir xil capability. */
  zayavka_sorov_v1: 'procurement.write',
  zayavka_tasdiq_v1: 'procurement.approve',
  zayavka_xarid_oldim_v1: 'procurement.write',
  zayavka_xarid_keldi_v1: 'warehouse.receive',
  zayavka_xarid_tolandi_v1: 'accounting.write',
  zayavka_xarid_bekor_v1: 'procurement.write',
  zayavka_xarid_storno_v1: 'warehouse.receive',
  zayavka_xarid_tolov_bekor_v1: 'accounting.write',
  zayavka_qator_bogla_v1: 'procurement.write',
  usta_fakt_qaror_v1: 'fakt.write',
  fakt_belgila_v2: 'fakt.write',
  fakt_belgila: 'fakt.write',
  azolik_qosh: 'company.member.manage',
  azolik_rol_ozgartir: 'company.member.manage',
  azolik_ochir: 'company.member.manage',
  kompaniya_yangila: 'company.profile.update',
  material_alias_yoz: 'narx.write',
  material_alias_ochir: 'narx.write',
  mindmap_bog: 'document.write',
  mindmap_bog_ochir: 'document.write',
  mindmap_joylashuv_saqla: 'document.write',
  mindmap_tugun_ochir: 'document.write',
  mindmap_masul: 'company.member.manage',
};

/** Reyestrdagi aniq ruxsat (dinamik amallar bundan mustasno). dataPermission yozishda avval shuni oladi: sb-yoz ichki tekshiruvi va middleware bitta manbada. */
export function reyestrRuxsati(amal: string): string | undefined {
  return !DINAMIK_BUYRUQLAR.has(amal) && Object.prototype.hasOwnProperty.call(WRITE_COMMAND_POLICY, amal) ? WRITE_COMMAND_POLICY[amal] : undefined;
}
export function writeCommandPermission(amal: string, body: Record<string, unknown> = {}): string {
  if (DINAMIK_BUYRUQLAR.has(amal)) return dataPermission(amal, true, body);
  return Object.prototype.hasOwnProperty.call(WRITE_COMMAND_POLICY, amal) ? WRITE_COMMAND_POLICY[amal] : RUXSATSIZ_BUYRUQ;
}

/* ═══ YOZUV SOHASI (20270303210800): document.write keng ruxsat — uni geodezist ijro sxemasi, smetachi o'z hujjati uchun ham oladi. Shu sohalarda
 * yuqoridagi reyestr ruxsati USTIGA quyidagilardan biri ham kerak («a|b» — bittasi yetarli). SQL egizagi: _t2_yozuv_soha_v1 (aktori bor RPC lar);
 * aktori yo'q eski RPC larda (AOSR bog'i, kontragent, korzinka, resurs) yagona to'siq — shu jadval. Yangi shartnoma/AOSR/ombor buyrug'ini shu yerga ham qo'shing. */
export type YozuvSoha = 'shartnoma' | 'aosr' | 'ombor' | 'kirish_nazorati' | 'savdo' | 'f2_hajm' | 'obyekt' | 'xodim' | 'texnika' | 'geodeziya';
export const YOZUV_SOHA_RUXSATI: Readonly<Record<YozuvSoha, string>> = {
  shartnoma: 'financial.write|project.write',
  aosr: 'fakt.write|f2.prepare|quality.decide',
  ombor: 'warehouse.write|fakt.write',
  kirish_nazorati: 'fakt.write|quality.inspect|quality.decide',
  savdo: 'procurement.write|supply.offer',
  f2_hajm: 'fakt.write|f2.prepare',
  obyekt: 'object.write',
  xodim: 'object.write|hr.write', // oylik maosh ham shu yozuvda
  texnika: 'object.write|machinery.write',
  geodeziya: 'survey.write|fakt.write|f2.prepare|quality.decide', // o'lchov va hajm: geodezistning o'zi yoki AOSR sohasidagilar (SQL: _t2_aosr_ijro_olchov_yoza_v1)
};
/** Capability ajratmaydigan yagona hol: yurist (rolida document.write dan boshqa yozish ruxsati yo'q), shartnoma esa uning ishi. */
const YOZUV_SOHA_ROLI: Readonly<Partial<Record<YozuvSoha, readonly string[]>>> = { shartnoma: ['yurist'] };
export const BUYRUQ_SOHASI: Readonly<Record<string, YozuvSoha>> = {
  shartnoma_saqla: 'shartnoma', shartnoma_saqla_v2: 'shartnoma', shartnoma_ochir: 'shartnoma', shartnoma_bog_saqla: 'shartnoma', shartnoma_qamrov_saqla: 'shartnoma',
  shartnoma_oylik_paket_saqla_v1: 'shartnoma', shartnoma_hujjat_bogla_v1: 'shartnoma', shartnoma_hujjat_ajrat_v1: 'shartnoma',
  kontragent_saqla: 'shartnoma', kontragent_ochir: 'shartnoma',
  aosr_yoz: 'aosr', aosr_yoz_v2: 'aosr', aosr_bekor: 'aosr', aosr_bog_saqla: 'aosr', aosr_bog_ochir: 'aosr', aosr_bog_hajm_v1: 'aosr', aosr_bog_ommaviy_v1: 'aosr',
  aosr_asos_qoralama_v1: 'aosr', aosr_avto_qoralama_v1: 'aosr', aosr_komissiya_toldir_v1: 'aosr', aosr_fayl_biriktir_v1: 'aosr', aosr_tasdiqla_v1: 'aosr',
  aosr_kochir_v1: 'aosr', aosr_nusxa_v1: 'aosr', aosr_tahrir_v1: 'aosr', aosr_reestr_sinx_v1: 'aosr',
  shartnoma_pretenziya_saqla_v1: 'shartnoma', shartnoma_pretenziya_holat_v1: 'shartnoma', shartnoma_pretenziya_dalil_v1: 'shartnoma',
  aosr_ijro_ppr_yoz_v1: 'aosr', aosr_ijro_nuqta_yoz_v1: 'aosr',
  sklad_kirim_import_v1: 'ombor', sklad_kirim_storno_v1: 'ombor', sklad_berdim_v1: 'ombor', skladga_yozish: 'ombor', sklad_mustaqil_yarat: 'ombor',
  sklad_kirish_nazorat_yoz_v1: 'kirish_nazorati', sklad_kirish_nazorat_yop_v1: 'kirish_nazorati',
  birja_rfq_yarat: 'savdo', birja_taklif_ber: 'savdo', viborka_qabul_yoz: 'f2_hajm',
  kadr_mustaqil_yarat: 'xodim', texnika_mustaqil_yarat: 'texnika',
};
const KORZINKA_SOHASI: Readonly<Record<string, YozuvSoha>> = { t2_obyekt: 'obyekt', t2_sklad_harakat: 'ombor' };
const RESURS_SOHASI: Readonly<Record<string, YozuvSoha>> = { sklad: 'ombor', kadr: 'xodim', texnika: 'texnika' };
const olish = <T>(m: Readonly<Record<string, T>>, k: string): T | null => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null);
/** Buyruq qaysi sohaga tegadi; null — qo'shimcha talab yo'q. `yuk` — RPC ga ketadigan YAKUNIY argumentlar (so'rovdagi tur/jadval emas). */
export function buyruqSohasi(amal: string, yuk: Record<string, unknown>): YozuvSoha | null {
  if (amal === 'korzinkaga_tashlash' || amal === 'korzinkadan_tiklash' || amal === 'butunlay_ochirish') return olish(KORZINKA_SOHASI, String(yuk.p_jadval ?? ''));
  if (/^resurs_(yarat_v2|yangila_v2|bekor_v2|bog_saqla|bog_ochir)$/.test(amal)) return olish(RESURS_SOHASI, String(yuk.p_tur ?? ''));
  if (/^aosr_ijro_(hajm|chokish)_/.test(amal)) return 'geodeziya';
  return olish(BUYRUQ_SOHASI, amal);
}
/** Soha ruxsati yetadimi (bitta kompaniyadagi JORIY ruxsatlar va lavozim bo'yicha). */
export function sohaYetadimi(soha: YozuvSoha | null, ruxsatlar: readonly string[] | undefined, rol: string | undefined): boolean {
  if (!soha) return true;
  if (!ruxsatlar) return false;
  return YOZUV_SOHA_RUXSATI[soha].split('|').some((p) => ruxsatlar.includes(p))
    || (!!rol && !!YOZUV_SOHA_ROLI[soha]?.includes(rol) && ruxsatlar.includes('document.write'));
}

/* ═══ QULF/TASDIQ (step-up), 2026-11-15: pul/imzo/tasdiq buyruqlari yangi PIN/biometrik tasdiqni talab qiladi ═══
 * Talab faqat foydalanuvchida PIN/kalit BOR bo'lsa va kompaniya siyosati 'off' bo'lmasa kuchga kiradi (qulf-darvoza.ts).
 * Server: api/_middleware.ts -> STEP_UP_KERAK (403). Klient: src/qulf (fetch interseptor) modal ochadi va so'rovni qayta yuboradi.
 * Yangi pul buyrug'i qo'shilganda shu ro'yxatga ham qo'shing (write-command-policy.test.ts ro'yxat reyestrda borligini tekshiradi). */
/** Ko'rik (dry=true) yozmaydi: step-up faqat tasdiqlash (dry emas) da talab qilinadi (ustama taqsimoti / ulushli tannarx). */
const STEP_UP_DRY_EMAS: ReadonlySet<string> = new Set(['bux_ustama_taqsimot_v1', 'bux_tannarx_ulushli_v1', 'bux_qayta_otkazish_v1']);
export const STEP_UP_BUYRUQLAR: ReadonlySet<string> = new Set([
  'bux_kassa_yoz_v1', 'bux_kassa_bekor_v1', 'bux_ish_haqi_hujjat_yoz_v1', 'bux_ish_haqi_hujjat_bekor_v1', 'bux_bank_qabul_v1', 'bux_bank_import_v1', 'bux_storno_v1', 'bux_qolda_v1', 'bux_hisob_tasdiq_v1',
  'bux_davr_blok_v1', 'bux_saldo_import_v1', 'bux_saldo_bekor_v1', 'tolov_yoz', 'tolov_tahrir', 'tolov_ochir', 'tolov_sorov_yarat_v1',
  'tolov_taqsimot_saqla_v1', 'sotuv_tolov_yoz_v1', 'sotuv_tolov_bekor_v1', 'hr_oylik_v1', 'hr_tuzatma_qaror_v1', 'akt_tasdiqlash',
]);
/** F2 holat o'tishi: faqat tasdiqlashga olib boradigan maqsad (permission-policy dagi 'f2.approve' tarmog'i bilan bir xil). */
const AKT_QAYTA_TASDIQ_EMAS = new Set(['draft', 'submitted', 'cancelled', 'superseded']);
/** Boshqa endpointlar: imzo qo'yish / yangi imzo kaliti (api/imzo), hujjat zanjiri qarori (api/hujjat-aylanish: t2_hujjat_zanjir_qaror_v1). */
export const STEP_UP_API_AMALLAR: Readonly<Record<string, ReadonlySet<string>>> = {
  imzo: new Set(['yoz', 'kalit_yarat']),
  'hujjat-aylanish': new Set(['zanjir_qaror']),
  /* Texnik nazorat qarori (qabul / tuzatish / rad): tasdiqlash buyrug'i (P10, mobil texnadzor qabuli). */
  tomon: new Set(['nazorat_qaror']),
};
/** f2-buyruq tasdiq tokenining (HMAC bilan imzolangan) vosita nomi: faqat step-up yo'nalishi uchun; haqiqiy tekshiruv f2-buyruq da. */
function tokenVositasi(token: unknown): string | null {
  try {
    if (typeof token !== 'string') return null;
    const tana = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    const v = (JSON.parse(atob(tana)) as { v?: unknown }).v;
    return typeof v === 'string' ? v : null;
  } catch { return null; }
}
export function stepUpKerak(api: string, b: Record<string, unknown>): boolean {
  if (api === 'f2-buyruq') return b.amal === 'tasdiq' && qoralamaStepUp(tokenVositasi(b.token));
  const amal = String(b.amal ?? '');
  if (api === 'sb-yoz') {
    if (STEP_UP_BUYRUQLAR.has(amal)) return true;
    if (STEP_UP_DRY_EMAS.has(amal)) return b.dry !== true;
    if (amal === 'akt_lifecycle_transition_v1') return !AKT_QAYTA_TASDIQ_EMAS.has(String(b.to_status || b.holat || ''));
    return false;
  }
  return !!STEP_UP_API_AMALLAR[api]?.has(amal);
}