/**
 * SUBPUDRATCHI PRORABI: NARX RUXSAT RO'YXATI (docs/SUBPUDRAT_ZANJIR.md §4).
 * Oyna obyekti bor kompaniyaning prorabiga server FAQAT shu yerda yozilgan so'rovni beradi. Ro'yxatda yo'q yo'l, jadval yoki RPC = YOPIQ.
 * Yangi API / soro / jadval qo'shilganda qaror shu yerda aniq yoziladi (oyna-narx-royxat.test.ts yozilmaganini topib qizaradi).
 *
 *   ochiq    - javobda smeta / F-2 / shartnoma narxi yo'q (yoki bazaning o'zi yopadi)
 *   obyekt   - javob faqat so'ralgan obyekt / akt ichida: `kalit` va so'rovdagi HAMMA obyekt, akt, qator o'z obyektidan bo'lsa to'liq, aks holda `boshqa`
 *   niqob    - so'rov kerak, puli kerak emas: javobdagi hamma pul null (raqam faqat hajm / soni / id kalitlarida qoladi)
 *   yopiq    - 403
 * `kompaniya: true` - ishlovchi FAQAT so'rovdagi `kompaniya_id` ma'lumotini beradi: odam boshqa kompaniyasida (u yerda prorab emas) ishlayotgan bo'lsa cheklov yo'q.
 */
export type OynaQaror =
  | { tur: 'ochiq' } | { tur: 'jadval' }
  | { tur: 'obyekt'; kalit: readonly string[]; boshqa: 'niqob' | 'yopiq'; kompaniya?: true }
  | { tur: 'niqob'; kompaniya?: true }
  | { tur: 'yopiq'; kompaniya?: true; ai?: true };
type Yuk = Record<string, unknown>;
const OCHIQ: OynaQaror = { tur: 'ochiq' };
const YOPIQ: OynaQaror = { tur: 'yopiq' };
const obyekt = (boshqa: 'niqob' | 'yopiq', ...kalit: string[]): OynaQaror => ({ tur: 'obyekt', kalit, boshqa });
const soz = (s: string): string[] => s.split(/\s+/).filter(Boolean);
const bir = (nomlar: string, q: OynaQaror): Record<string, OynaQaror> => Object.fromEntries(soz(nomlar).map((n) => [n, q]));
const ber = (r: Readonly<Record<string, OynaQaror>>, k: string): OynaQaror => (Object.hasOwn(r, k) ? r[k] : YOPIQ);
/** sb va kesh RPC lari `p_kompaniya_id` ni so'rovdagi `kompaniya_id` dan oladi. */
const kompaniyali = (r: Record<string, OynaQaror>): Record<string, OynaQaror> => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.tur === 'niqob' || v.tur === 'yopiq' ? { ...v, kompaniya: true as const } : v]));

/* ───────── /api/sb: o'qish-RPC (`soro`) ───────── */
export const OYNA_SORO: Readonly<Record<string, OynaQaror>> = kompaniyali({
  // Hajm, dalil, kadr, xavfsizlik, ombor, xarid, platforma obunasi: kelishilgan narx yo'q.
  ...bir(`bajarilmadi_royxat_v1 aosr_slichitelniy_v1 aosr_sana_muammo_v1 aosr_ijro_royxat_v1 aosr_fayl_royxat_v1 aosr_bog_taklif_v1 aosr_yetishmaydi_v1 aosr_jurnal_ol_v1
    sklad_kirish_nazorat_royxat_v1 sklad_mjsh_holat_v1 sklad_partiya_izi_v1 sklad_navbatim_v1 sklad_kirim_royxat_v1 sklad_markaziy_qoldiq_v1 m29_chiqim_izi_v1 zayavka_navbatim_v1
    hr_xodimlar_v1 hr_oy_v1 hr_kpi_v1 hr_men_v1 hr_qoida_v1 hr_oylik_buxgalteriya_v1 hr_hse_royxat_v1 hse_kengaytma_v1 prorab_bugun_v1 maydon_ol_v1 fayl_explorer_v1 modul_holat_v1 faollik_holat_v1
    token_holat_v1 token_kvitansiya_royxat_v1 token_referal_holat_v1 obuna_holat_v1 obuna_rejalar_v1 obuna_yuk_hisob_v1 osuvchi_ol_v1 osuvchi_platforma_ol_v1 tizim_xaritasi_v1 tizim_xaritasi_ruxsat_tekshir_v1
    transport_ol_v1 tr_shina_ol_v1 yb_ol_v1 tender_royxat_v1 tender_tafsilot_v2 tender_yetkazuvchilar_v1 tender_tahlil_v1 narx_indeks_royxat_v1
    akt_lifecycle_history_v1 shartnoma_oylik_paket_tekshir_v1 f2_import_job_holat_v1 f2_import_job_royxat_v1`, OCHIQ),
  // Xarid kirimi va yetkazuvchiga qaytarish dalolatnomasi: ta'rifida narx yo'q. Zanjirda narx bor (faqat xarid huquqiga) - pulsiz; to'langan xaridlar buxgalterniki.
  ...bir('yetkazuvchi_qaytarish_royxat_v1 zayavka_kirimlar_v1', OCHIQ), zayavka_zanjir_v1: { tur: 'niqob' }, zayavka_tolangan_v1: YOPIQ,
  // Bitta obyekt yoki akt ichidagi hisob: ta'rifi `where obyekt_id = p_obyekt_id` / `akt_id = p_akt_id` (2026-12-31 bittalab o'qilgan).
  ...bir(`ai_kontekst price_control_v1 obyekt_f2_paket_v1 obyekt_f2_bolim_paket_v1 akt_podval_ol_v1 akt_podval_nomzod_v1 f2_versiya_kochirma_v1 smeta_ozgarish_qatlam_v1
    akt_reestr_obyekt_v1 qator_muhr_farq_obyekt_v1 obyekt_nakrutka_v1`, obyekt('yopiq', 'obyekt_id')),
  hodisa_obyekt_lenta: obyekt('niqob', 'obyekt_id'),
  ...bir('f2_exact_qatorlar_v1 akt_summa_paket_v1', obyekt('yopiq', 'akt_id')),
  // Nom va hajm kerak, puli emas. Ish / resurs qidiruvi butun kompaniya smetalaridan narx qaytaradi: narxi null bo'lib qaytadi.
  ...bir(`mindmap_grafi mindmap_grafi_v2 mindmap_grafi_v4 ish_turi_qidir_v1 resurs_qidir_v1 ish_kartasi_ol_v1 naryad_ol_v1 akt_reestr_kompaniya_v1 f2_oylik_paket_v1
    shartnoma_hujjat_royxat_v1 shartnoma_oylik_paket_royxat_v1 shartnoma_liniya_v1`, { tur: 'niqob' }),
  // Yetkazib beruvchining o'z narx ro'yxati, bank rekviziti va unga qarzlar: prorabga kerak emas.
  ...bir('yet_prays_v1 yet_rekvizit_v1 yet_qarz_v1', YOPIQ),
  /* #1361 ning yangi o'qishlari (ijro rejasi, to'lov zanjiri, yakuniy qabul, pretenziya, M-29 manbalari, texnika ta'miri): boshqa rollarning ekranlari.
     Yozilmagan nom ham yopiq edi, ya'ni hech narsa ochilmadi. Bittasini ochish alohida qaror. */
  ...bir(`aosr_ijro_reja_royxat_v1 tolov_zanjir_v1 shartnoma_tolov_qabul_holat_v1 shartnoma_pretenziya_royxat_v1 shartnoma_pretenziya_ol_v1 shartnoma_pretenziya_manba_v1 m29_manba_v1 tr_tamir_ol_v1`, YOPIQ),
  // Geodezist hajmi va cho'kish kuzatuvi (#1371): pudratchi geodezistining ekrani, subpudratchi prorabiga ochilmaydi.
  ...bir('aosr_ijro_geodezist_hajm_v1 aosr_ijro_geodezist_chokish_v1', YOPIQ),
  // Faqat pul uchun mavjud yoki boshqa obyekt narxini beradi (resurs_narx_taklif_v1: «boshqa shartnoma» narxi).
  /* #1362 ning yangi o'qishlari (korrektirovka nomzodlari va paketi, F-2 chegara ogohlantirishi): summali. Yozilmagan nom ham yopiq edi, hech narsa ochilmadi. */
  ...bir(`korrektirovka_nomzod_v1 korrektirovka_ol_v1 f2_ogoh_v1`, YOPIQ),
  ...bir(`ai_umumiy resurs_narx_taklif_v1 narx_anomaliya_v1 f2_import_draft_royxat_v1 nakrutka_koef_ol_v1 obyekt_nakrutka_paket_v1 shartnoma_qamrov_ol_v1 qarzdorlik_royxat_v1 qarz_svod_v1
    bux_holat_v1 bux_jurnal_v1 bux_osv_v1 bux_kontragent_v1 bux_nds_v1 bux_qqs_holat_v1 bux_tolov_v1 bux_tolov_muddat_v1 bux_yozilmagan_v1 bux_topilma_yopish_ol_v1 bux_akt_sverka_v1
    bux_kartochka_v1 bux_pul_korinish_v1 bux_hisobot_v1 bux_sverka_v1 bux_qayta_otkazish_korish_v1 bux_bank_taklif_v1 bux_kassa_kitob_v1 bux_ish_haqi_holat_v1 bux_sverka_tomonlar_v1 bux_sozlama_v1 bux_os_v1
    bux_mat_sverka_v1 bux_ustama_holat_v1 bux_m29_narxsiz_v1 bux_obyekt_pnl_v1 bux_oy_solishtir_v1 tr_mashina_tannarx_v1 shartnoma_narx_shart_royxat_v1 shartnoma_karta_royxat_v1 shartnoma_svod_v1 sverka_moslash_v1 pul_tahlil_v2 moliya_tahlil_v1 solishtiruv_v1 rahbar_panel_v1 rahbar_pult_v1 rahbar_pult_pnl_v1
    f2_portfel_v1 f2_portfel_summa_v1 moslash_qutisi_v1 tolov_dublikat_royxat_v1 tolov_dublikat_tekshir_v1
    sotuv_shaxmatka_v1 sotuv_bitimlar_v1 sotuv_bitim_v1 sotuv_mijozlar_v1 sotuv_panel_v1`, YOPIQ),
  /* 3-to'plamning yangi o'qishlari (smetachi, kassir, mexanik, geodezist, HSE, brigada ulushi, kelgan kunlik hisobot, imzosiz aktlar): bular boshqa rollarning ekranlari.
     Yozilmagan nom ham yopiq edi, ya'ni hech narsa ochilmadi. Bittasini ochish alohida qaror. */
  ...bir(`smeta_navbat_v1 akt_imzosiz_v1 aosr_ijro_geodezist_v1 aosr_ijro_geodezist_reja_v1 hr_taqsim_ol_v1 tomon_kunlik_hisobot_v1 hse_xabarlar_v1 bux_kassa_royxat_v1 transport_mexanik_v1`, YOPIQ),
});

/* ───────── /api/kesh ───────── */
export const OYNA_KESH: Readonly<Record<string, OynaQaror>> = kompaniyali({
  t2_kesh_iyerarxiya_v1: OCHIQ, // obyekt, shartnoma va bo'lim nomlari
  t2_kesh_nakopitelniy_v1: obyekt('niqob', 'obyekt_id'),
  t2_kesh_akt_reestr_v1: obyekt('niqob', 'obyekt_id'),
  t2_kesh_akt_summa_v1: obyekt('yopiq', 'akt_id'),
  t2_kesh_ostatka_paket_v1: obyekt('yopiq', 'object_ids'),
  t2_kesh_financials_v1: obyekt('yopiq', 'object_ids'),
  t2_kesh_pul_taminot_v1: { tur: 'niqob' }, t2_kesh_pul_taminot_material_v1: { tur: 'niqob' },
  ...bir(`t2_kesh_rahbar_panel_v1 t2_kesh_bux_pnl_v1 t2_kesh_bux_fakturalanmagan_v1 t2_kesh_pul_qotgan_v1 t2_kesh_pul_zarar_v1 t2_kesh_pul_kechikish_v1 t2_kesh_pul_material_farq_v1 t2_kesh_pul_grafik_v1
    t2_kesh_pul_oy_kerak_v1 t2_kesh_pul_yopilgan_narx_v1 t2_kesh_pul_f2_narx_v1 t2_kesh_pul_uch_foyda_v1 t2_kesh_pul_davr_tekshir_v1 t2_kesh_pul_tannarx_v1 t2_kesh_pul_tannarx_obyekt_v1
    t2_kesh_pul_narx_tarixi_v1 t2_kesh_pul_chiqim_narx_v1 t2_kesh_pul_taminotchi_dalil_v1`, YOPIQ),
});

/* ───────── /api/sb: jadvallar. Shu ro'yxatda ham, oyna-narx.ts PULLI_JADVAL da ham yo'q jadval: hamma qatorda pul null. ───────── */
export const OYNA_PULSIZ_JADVAL: ReadonlySet<string> = new Set(soz(`
  v_sklad_nomlar t2_obyekt t2_kompaniya t2_kompaniya_logo t2_manba t2_hujjat_turi t2_shartnoma_bog t2_shartnoma_bog_kompaniya t2_grafik_holat t2_loyiha_qatnashchilar_royxat t2_azolik_royxat
  t2_sklad_qoldiq t2_sklad_royxat t2_sklad_konsolidatsiya t2_sklad_harakat t2_zayavka_royxat t2_birja_rfq t2_birja_taklif t2_texnika_royxat t2_kadr_royxat t2_kontragent_royxat
  t2_overbilling_radar t2_korzinka t2_m29_hujjat t2_usta_fakt_qoralama t2_material_alias_royxat t2_narx_manba_royxat t2_narx_manba_qator t2_platforma_narx_manba t2_platforma_narx_manba_qator
  t2_aosr_reestr t2_aosr_reestr_v2 t2_aosr_coverage t2_aosr_natural_qamrov_v1 t2_aosr_hodisa_v1 t2_aosr_bog t2_aosr_qator_holat t2_lab_protokol_reestr t2_viborka_qabul`));

/* ───────── /api/hujjat-nazorat GET `amal` ───────── */
export const OYNA_NAZORAT: Readonly<Record<string, OynaQaror>> = {
  'obyekt-sinonim': OCHIQ,
  ...bir('workbench nakopitelniy pto-nazorat closeout ozgarish-royxat raqam-nazorat pto-qarz', obyekt('niqob', 'obyekt_id')),
  ...bir('raqam-hisob akt-rekvizit reestr-bekor-korish', obyekt('niqob', 'akt_id')),
  'forma3-royxat': obyekt('yopiq', 'obyekt_id'),
  ...bir('forma3-shartnoma-aktlar forma3-shartnoma-royxat forma3-dastlabki forma3-shartnoma-smeta', YOPIQ),
};

/* ───────── AI: javob butun kompaniya ma'lumotidan yig'iladi, shuning uchun erkin savol yopiq; o'z suhbati, sozlama va qoida bo'limlari ochiq. ───────── */
export const OYNA_AGENT_BOLIM: ReadonlySet<string> = new Set(soz('muhit kasb shaxsiy uslub model_shaxsiy model_siyosat modellar openrouter_modellar ai_holat kompaniya_sozlama bilim hisobot'));
export const OYNA_AGENT_AMAL: ReadonlySet<string> = new Set(soz('suhbat_page suhbat_sync suhbat_mutate'));
const AI_YOPIQ: OynaQaror = { tur: 'yopiq', kompaniya: true, ai: true };

/* ───────── API lar (manzilning oxirgi bo'lagi) ───────── */
const KOMPANIYALI_YOPIQ: OynaQaror = { tur: 'yopiq', kompaniya: true };
const NIQOB: OynaQaror = { tur: 'niqob', kompaniya: true };
/** Smeta yoki F-2 huquqi bilan yoziladi, lekin narxni ochmaydi va o'zgartirmaydi: naryad va uning imzosi. */
export const OYNA_NARXSIZ_YOZUV: ReadonlySet<string> = new Set(soz('naryad_yoz_v1 naryad_usta_bajarildi_v1 maydon_naryad_imzo_v1'));

export const OYNA_API: Readonly<Record<string, OynaQaror | ((p: { method: string; tana: Yuk; q: URLSearchParams; pulliRuxsat: boolean }) => OynaQaror)>> = {
  sb: ({ tana }) => (tana.soro ? ber(OYNA_SORO, String(tana.soro)) : { tur: 'jadval' }),
  kesh: ({ tana }) => ber(OYNA_KESH, String(tana.rpc)),
  'sb-yoz': ({ tana, pulliRuxsat }) => obyekt(pulliRuxsat && !OYNA_NARXSIZ_YOZUV.has(String(tana.amal)) ? 'yopiq' : 'niqob', 'obyekt_id', 'qator_id', 'akt_id', 'obyekt'),
  'hujjat-nazorat': ({ method, tana, q }) => (method === 'GET' ? ber(OYNA_NAZORAT, q.get('amal') || 'workbench')
    : ['juft-belgi', 'obyekt-sinonim-yoz'].includes(String(tana.amal)) ? { tur: 'niqob' } : obyekt('yopiq', 'obyekt_id')),
  /* Kelishuv (`sub_*`) puli bazada `_t2_sub_pul_korinadi_v1` bilan yopiladi; qolgan bo'limlar (taqdim, aloqa, murojaat) - niqob. */
  tomon: ({ method, tana, q }) => (/^sub_/.test(method === 'GET' ? q.get('bolim') ?? '' : String(tana.amal ?? '')) ? OCHIQ : NIQOB),
  'smeta-studio': ({ tana }) => (tana.amal === 'royxat' ? OCHIQ : KOMPANIYALI_YOPIQ),
  'hujjat-yarat': ({ tana }) => (tana.tur === 'forma3' ? KOMPANIYALI_YOPIQ : obyekt('yopiq', 'obyekt_id')), // F-3 shartnomaning bir necha obyektini qamraydi
  'agent-ish': ({ method, tana, q }) => (method === 'GET' ? (OYNA_AGENT_BOLIM.has(q.get('bolim') ?? '') ? OCHIQ : AI_YOPIQ) : OYNA_AGENT_AMAL.has(String(tana.amal)) ? OCHIQ : AI_YOPIQ),
  'ai-savol': OCHIQ, // aniq raqamli tez savol shu darvozadan qayta o'tadi; erkin savolni handlerning o'zi rad etadi
  ...bir('agent-control ai-ishchi smeta-ai smeta-narx-agent', AI_YOPIQ),
  'object-financials': obyekt('yopiq', 'obyektlar'), 'object-ostatka': obyekt('yopiq', 'obyektlar'),
  ...bir('obyekt-paket obyekt-tugun-summa contract-scope transport narx-dinamika f2-qoralama-preview', obyekt('yopiq', 'obyekt_id')),
  'f2-buyruq': obyekt('niqob', 'obyekt_id', 'akt_id'), // huquqi ham toraytiriladi: F-2 va smeta vositalari 403, fakt vositalari pulsiz
  grafik: obyekt('niqob', 'obyekt_id'), tekshiruv: obyekt('niqob', 'akt_id'),
  'loyiha-smeta': NIQOB, bitim: NIQOB, 'hujjat-aylanish': NIQOB, kutilmoqda: NIQOB,
  ...bir('boss-dashboard system-control', KOMPANIYALI_YOPIQ),
  'kompaniya-eksport': OCHIQ, // faqat boss / admin: rolni baza tekshiradi
  ...bir('boshqaruv gas', YOPIQ), // platforma darajasi
  zanjir: YOPIQ, // ta'minot zanjiri (#1363): F-2, faktura va to'lov summalari
  /* Fayl eshiklari: narxli tayyor faylni bazadagi fayl tekshiruvi yopadi (docs §4). */
  ...bir('hujjat-ol hujjat-royxat hujjat-paket hujjat-maydoni hujjat-maydoni-ol hujjat-maydoni-yukla hujjat-maydoni-tozala hujjat-buyruq hujjat-yukla boss-documents', OCHIQ),
  /* Odam o'zi yuborgan fayl yoki matn ustida ishlaydi, bazadagi narxni qaytarmaydi. */
  ...bir('smeta-yukla f2-moslash ai-parse muhr-isit xato', OCHIQ),
  /* Dala, dalil, ombor, xarid, yuk, loyiha hujjati. */
  ...bir('fakt-manba foto-dalil foto-ai laboratoriya loyihachi loyiha-ekstraksiya loyiha-ai-oqish ruxsat darvoza darvoza-foto logistika ombor-buyruq ombor-ovoz tender-p1 yuk-tashish yuk-dalil yuk-marshrut xarita normativ-qidir topshiriq', OCHIQ),
  /* Suhbat: hujjat kartasida holat va raqam bor, summa yo'q. */
  ...bir('suhbat suhbat-bog suhbat-media suhbat-ws', OCHIQ),
  /* Hisob, kirish, sozlama, imzo, dastur obunasi. */
  ...bir(`company sessiya men sessiyalar profil qulf shaxsiy-ish-joyi ish-joyi foydalanuvchi-sozlama telefon-tasdiq modullarim kompaniya-sozlama kompaniya-taklif mutaxassis kamchilik kamchilik-triage soglik schet
    imzo imzo-ochiq imzo-kod qr-holat ilova-kirish kirish chiqish kirish-email kirish-google kirish-taklif kirish-telegram royxat royxat-ozi royxat-email-kod faollik-ochir ai-baho ai-salomatlik kontekst-diag db-hajm`, OCHIQ),
  /* Ochiq kataloglar va ochiq sahifalar. */
  ...bir(`narx-katalog narx-katalog-nashr narx-ochiq norm-katalog norm-library koef-katalog mash-katalog hour-price-catalog catalog-release bozor bozor-ochiq bozor-rasm tender-ochiq uy-ochiq uy-ochiq-lid bitim-eshik`, OCHIQ),
  /* Qurilma kirishi (bff har ichki so'rovni shu darvozadan qayta o'tkazadi), Telegram, to'lov tizimi, xizmat kaliti bilan ishlaydigan fon ishlari. */
  ...bir(`bff lease nazorat qurilma yangilanish avatar web-bilet web-kirish yukla index botlar kanal kunlik miniapp monitor reliz webhook telegram buyurtma complete prepare holat payme sozlama
    ai-ishchi-bajar arxiv-tick bildirishnoma-yetkaz didox-webhook hujjat-yangila-tick r2-dublikat signal-tick t2-bridge tajriba-indeks tajriba-tick`, OCHIQ),
};
export function oynaQaror(api: string, p: { method: string; tana: Yuk; q: URLSearchParams; pulliRuxsat: boolean }): OynaQaror {
  const q = Object.hasOwn(OYNA_API, api) ? OYNA_API[api] : undefined;
  return typeof q === 'function' ? q(p) : q ?? YOPIQ;
}
/** SCOPED_APIS da yo'q yo'llar uchun: aniq ochiq bo'lsa darvoza vakolatni o'qimaydi (ortiqcha baza so'rovi yo'q). */
export const oynaErkin = (api: string): boolean => { const q = Object.hasOwn(OYNA_API, api) ? OYNA_API[api] : undefined; return typeof q === 'object' && q.tur === 'ochiq'; };
