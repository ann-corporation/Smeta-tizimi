/**
 * O'qish darajasi: /api/sb oq ro'yxatidagi nom qanday huquq bilan ochiladi.
 *
 * Nega kerak: `dataPermission` notanish nomni `document.read` ga tushirardi, bu huquq esa deyarli har rolda bor (laborant, usta, omborchi, geodezist...).
 * Shu yo'l bilan smeta jami, taklif narxi, maosh va qarz begona ko'zga chiqardi. Endi:
 *   1) pul yoki kadr ma'lumoti beradigan nom - OQISH_ANIQ da (aniq huquq);
 *   2) qator kerak, summa kerak emas - PUL_USTUNLARI da (qator document.read / object.read bilan, summa ustuni alohida huquq bilan);
 *   3) `document.read` da qolgan HAR BIR nom - HUJJAT_OQISHI da sababi bilan.
 * Yangi nom sb.ts ga qo'shilsa va uchalasidan birida bo'lmasa - oqish-darajasi.test.ts qizaradi.
 */

/** Aniq huquqli o'qishlar (nom `t2_` siz). `a|b` - bittasi yetadi. RPC larda bazadagi tekshiruv bilan bir xil. */
export const OQISH_ANIQ: Readonly<Record<string, string>> = {
  /* Smeta, fakt va F-2 summalari; `t2_ai_*` funksiyalari aktorni qabul qilmaydi - yagona darvoza shu. */
  ai_kontekst: 'smeta.read', ai_umumiy: 'smeta.read', shartnoma_qamrov_ol_v1: 'smeta.read', resurs_qidir_v1: 'smeta.read', ozgarish: 'smeta.read', sozlama: 'smeta.read',
  topilmaganlar: 'narx.read',
  /* Pretenziya matni va da'vosi: shartnomani yuritadiganlar yoki moliya (bazada _t2_shartnoma_pretenziya_*, 20270303164200); rol bo'yicha yana tor tekshiruv sb.ts da. */
  shartnoma_pretenziya_royxat_v1: 'document.write|financial.read', shartnoma_pretenziya_ol_v1: 'document.write|financial.read', shartnoma_pretenziya_manba_v1: 'document.write|financial.read',
  /* Texnika TO va ta'mir jurnali: baza ham shu huquqlarni so'raydi (20270303164100). */
  tr_tamir_ol_v1: 'machinery.read|logistics.read',
  /* Yetkazuvchi takliflari va tender byudjeti. */
  birja_rfq: 'procurement.read|supply.offer', birja_taklif: 'procurement.read|supply.offer',
  /* Audit va hodisa matnida to'lov va akt summasi bor. */
  audit_reestr: 'control.company.read', hodisa_lenta: 'financial.read',
  /* Shartnoma, to'lov, qarz. */
  shartnoma_svod_v1: 'f2.read', sverka_moslash_v1: 'f2.read', shartnoma_oylik_paket_royxat_v1: 'f2.read',
  shartnoma_karta_royxat_v1: 'financial.read', qarzdorlik_royxat_v1: 'financial.read', pul_tahlil_v2: 'financial.read', moliya_tahlil_v1: 'financial.read', solishtiruv_v1: 'financial.read',
  qarz_svod_v1: 'financial.read|accounting.read',
  /* Kadrlar: ro'yxat hr.read; maosh ustuni alohida (PUL_USTUNLARI). «Mening oyligim» - har a'zo faqat o'z qatorini oladi. */
  kadr_royxat: 'hr.read', hr_xodimlar_v1: 'hr.read|payroll.read|hr.tabel.write', hr_oy_v1: 'hr.read|hr.tabel.write', hr_kpi_v1: 'payroll.read', hr_qoida_v1: 'hr.read|payroll.read|hr.write',
  hr_men_v1: 'company.read', hr_taqsim_ol_v1: 'payroll.read|hr.tabel.write', tomon_kunlik_hisobot_v1: 'object.read', modul_holat_v1: 'company.read',
};

/** /api/hujjat-nazorat GET amallari: bazadagi funksiyalarning bir qismi faqat a'zolikni tekshiradi. Har amal shu yerda; ro'yxatda yo'g'i yopiq (test handlerdagi amallar bilan solishtiradi). */
export const NAZORAT_OQISH: Readonly<Record<string, string>> = {
  workbench: 'smeta.read', nakopitelniy: 'f2.read', 'pto-nazorat': 'f2.read', 'raqam-nazorat': 'f2.read', 'raqam-hisob': 'f2.read', 'akt-rekvizit': 'f2.read', 'reestr-bekor-korish': 'f2.read',
  'pto-qarz': 'smeta.read', 'obyekt-sinonim': 'smeta.read', closeout: 'smeta.read|f2.read', 'ozgarish-royxat': 'smeta.read|f2.read',
  'forma3-royxat': 'f2.read|financial.read', 'forma3-shartnoma-aktlar': 'f2.read|financial.read', 'forma3-shartnoma-royxat': 'f2.read|financial.read',
  'forma3-dastlabki': 'f2.read|financial.read', 'forma3-shartnoma-smeta': 'f2.read|financial.read',
};

/** `faqat` - qoida shu huquqi bor odamga tegishli (boshqalarning o'qishini boshqa qoida toraytiradi). */
export type PulUstun = { ustunlar: readonly string[]; ruxsat: string; faqat?: string };
export const SUMMA = 'narx.read|financial.read'; // bazadagi _t2_tomon_pul_korinadi bilan bir xil qoida
/** Ombor narxi: omborchi va ta'minotchi o'zi kiritgan narxni ko'radi. Usta, brigadir, mexanik, laborant - faqat hajm. */
export const OMBOR_NARXI = SUMMA + '|procurement.read';
/** Qator ochiq, summa ustuni alohida huquq bilan: bo'lmasa null + `yashirin` (0 emas), filtr va tartib ham shu ustun bo'yicha rad etiladi. */
export const PUL_USTUNLARI: Readonly<Record<string, readonly PulUstun[]>> = {
  t2_obyekt_jami: [{ ustunlar: ['jami', 'chel', 'mash', 'mat', 'ob'], ruxsat: 'smeta.read|' + SUMMA }],
  t2_loyiha_royxat: [{ ustunlar: ['byudjet'], ruxsat: SUMMA }],
  t2_shartnoma: [
    { ustunlar: ['summa_bez_nds', 'nds', 'jami_nds_bilan', 'chel_stavka', 'retention_foiz', 'avans_zachet_foiz'], ruxsat: SUMMA },
    { ustunlar: ['spravka_tolangan', 'spravka_qarz', 'spravka_prognoz'], ruxsat: 'financial.read|accounting.read' },
  ],
  /* Omborchi va ta'minotchi (procurement.read) o'zi kiritgan kirim narxini ko'raveradi. */
  t2_sklad_harakat: [{ ustunlar: ['narx'], ruxsat: OMBOR_NARXI }],
  t2_kadr_royxat: [{ ustunlar: ['oylik_maosh'], ruxsat: 'payroll.read' }],
  /* F-2 sahifalari yopiq odam (ekspert, tender) smeta daraxtini ko'radi, F-2 ni esa yo'q: summa ham, uni qaytarib hisoblab bo'ladigan hajm va qoldiq ham.
     smeta.read yo'q odamga bu jadvaldan faqat hajm ketadi (permission-policy HAJM_USTUNLARI) - u qoida o'zgarmaydi. */
  t2_qator_holat: [{ ustunlar: ['f2_hajm', 'f2_summa', 'f2_narx', 'f2_narx_farq_foiz', 'f2_mumkin_hajm', 'f2_mumkin_summa', 'f2_summa_nomalum', 'f2_summa_yoq', 'qoldiq_hajm', 'qoldiq_summa'], ruxsat: 'f2.read', faqat: 'smeta.read' }],
  t2_qoshimcha_ish: [{ ustunlar: ['f2_olingan'], ruxsat: 'f2.read' }],
  /* Pul emas, shaxsiy ma'lumot: hamkasb ro'yxati (ism, login, rol) ochiq, emaili a'zolarni boshqaradigan yoki kadrlar bilan ishlaydiganga. */
  t2_azolik_royxat: [{ ustunlar: ['email'], ruxsat: 'company.member.manage|hr.read' }],
};

export type HujjatOqishi =
  | { pulsiz: string }          // javobda pul ham, kadr maoshi ham yo'q (nima qaytishi)
  | { rpc: string }             // bazadagi funksiya shu huquqni o'zi so'raydi (test oxirgi ta'rifdan tekshiradi)
  | { yashiradi: 'baza' | 'shlyuz' }; // qator qaytadi, summa huquqsiz odamga null + belgi
/** `document.read` da qolgan nomlar - bittalab ko'rib chiqilgan. Yangi nom pul bersa bu yerga EMAS, OQISH_ANIQ ga yoziladi. */
export const HUJJAT_OQISHI: Readonly<Record<string, HujjatOqishi>> = {
  v_sklad_nomlar: { pulsiz: 'faqat superadmin' }, t2_kompaniya: { pulsiz: 'o‘z kompaniyasi rekvizitlari' }, t2_manba: { pulsiz: 'yuklangan fayl nomi va varag‘i' },
  t2_shartnoma_bog_kompaniya: { pulsiz: 'obyekt-shartnoma bog‘lanishi' }, t2_shartnoma_bog: { pulsiz: 'obyekt-shartnoma bog‘lanishi' }, t2_grafik_holat: { pulsiz: 'ish grafigi sanalari' },
  t2_shartnoma: { yashiradi: 'shlyuz' }, t2_sklad_harakat: { yashiradi: 'shlyuz' },
  t2_sklad_qoldiq: { pulsiz: 'material hajmi' }, t2_sklad_royxat: { pulsiz: 'ombor nomi va manzili' }, t2_sklad_konsolidatsiya: { pulsiz: 'material hajmi' },
  t2_texnika_royxat: { pulsiz: 'texnika nomi va raqami' }, t2_kontragent_royxat: { pulsiz: 'hamkor rekvizitlari (hujjat uchun)' }, t2_zayavka_royxat: { pulsiz: 'material hajmi va muddati' },
  t2_overbilling_radar: { pulsiz: 'faqat hajmlar' }, t2_korzinka: { pulsiz: 'o‘chirilgan yozuv nomi' }, t2_hujjat_turi: { pulsiz: 'umumiy ma’lumotnoma' },
  t2_aosr_reestr: { pulsiz: 'yashirin ish akti' }, t2_aosr_reestr_v2: { pulsiz: 'yashirin ish akti' }, t2_aosr_coverage: { pulsiz: 'hajm qamrovi' }, t2_aosr_natural_qamrov_v1: { pulsiz: 'hajm qamrovi' },
  t2_aosr_hodisa_v1: { pulsiz: 'akt tarixi' }, t2_aosr_bog: { pulsiz: 'akt-qator bog‘lanishi' }, t2_lab_protokol_reestr: { pulsiz: 'laboratoriya protokoli' },
  mindmap_grafi: { yashiradi: 'shlyuz' }, mindmap_grafi_v2: { yashiradi: 'shlyuz' }, mindmap_grafi_v4: { yashiradi: 'baza' }, shartnoma_liniya_v1: { yashiradi: 'baza' }, transport_ol_v1: { yashiradi: 'baza' },
  aosr_slichitelniy_v1: { pulsiz: 'farqli hajmlar' }, aosr_sana_muammo_v1: { pulsiz: 'akt sanalari' }, aosr_ijro_royxat_v1: { pulsiz: 'ijro sxemalari' }, aosr_ijro_reja_royxat_v1: { pulsiz: 'PPR reestri va sifat rejasi' }, aosr_fayl_royxat_v1: { pulsiz: 'biriktirilgan fayllar' },
  aosr_bog_taklif_v1: { pulsiz: 'akt-qator taklifi' }, aosr_yetishmaydi_v1: { pulsiz: 'yetishmagan aktlar' }, sklad_kirish_nazorat_royxat_v1: { pulsiz: 'kirish nazorati' },
  sklad_kirim_royxat_v1: { pulsiz: 'kirim hajmi, narxsiz' }, sklad_markaziy_qoldiq_v1: { pulsiz: 'material hajmi' }, sklad_mjsh_holat_v1: { rpc: 'warehouse.read' }, sklad_partiya_izi_v1: { rpc: 'warehouse.read' },
  sklad_navbatim_v1: { pulsiz: 'o‘z navbati, hajm' }, zayavka_navbatim_v1: { rpc: 'accounting.write' }, bajarilmadi_royxat_v1: { rpc: 'fakt.read' }, prorab_bugun_v1: { rpc: 'fakt.read' },
  shartnoma_hujjat_royxat_v1: { yashiradi: 'baza' }, shartnoma_oylik_paket_tekshir_v1: { pulsiz: 'oy yopilganmi belgisi' }, fayl_explorer_v1: { pulsiz: 'fayl nomlari' },
  hr_hse_royxat_v1: { pulsiz: 'ism, lavozim, instruktaj' }, hse_kengaytma_v1: { pulsiz: 'xavfsizlik yozuvlari; jabrlanuvchi ma’lumotini baza o‘zi yashiradi (_t2_hse_shaxsiy_v1)' },
  hse_xabarlar_v1: { pulsiz: 'xavf xabarlari; kim berganini baza faqat muhandis va rahbarga beradi' },
  /* Xarid stornosi va yetkazuvchiga qaytarish (20270303131000, 132000): huquqni bazaning o'zi so'raydi; zanjir narxni ham o'zi yopadi. */
  zayavka_zanjir_v1: { rpc: 'procurement.read' }, zayavka_kirimlar_v1: { rpc: 'warehouse.receive' }, zayavka_tolangan_v1: { rpc: 'accounting.write' },
  yetkazuvchi_qaytarish_royxat_v1: { pulsiz: 'qaytarish dalolatnomasi: nom, miqdor, sabab, narxsiz' },
  yb_ol_v1: { rpc: 'procurement.read' }, tr_shina_ol_v1: { rpc: 'machinery.read' }, ish_kartasi_ol_v1: { rpc: 'smeta.read' }, naryad_ol_v1: { rpc: 'self.work.write' },
  token_holat_v1: { pulsiz: 'dastur balansi (tannarx tizim-maxfiy.ts da tozalanadi)' }, token_kvitansiya_royxat_v1: { pulsiz: 'dastur xizmati kvitansiyasi' }, token_referal_holat_v1: { pulsiz: 'o‘z taklif kodi' },
  faollik_holat_v1: { pulsiz: 'birinchi qadamlar' }, obuna_holat_v1: { pulsiz: 'dastur obunasi' }, obuna_rejalar_v1: { pulsiz: 'dastur tariflari' }, obuna_yuk_hisob_v1: { rpc: '_t2_obuna_boshqaruvchi_v1' },
  t2_object_ostatka_paket_v1: { rpc: 'smeta.read' },
  tizim_xaritasi_v1: { pulsiz: 'platforma xaritasi (alohida ruxsat)' }, tizim_xaritasi_ruxsat_tekshir_v1: { pulsiz: 'platforma xaritasi ruxsati' },
};
