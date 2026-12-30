/**
 * Audit jurnali yorliqlari: ichki kodlar (`bux_storno`, `hr_xodim_saqla`, `id=373`) foydalanuvchiga chiqmaydi.
 * Kod faqat ochilgan qator tafsilotida ko'rinadi. Yangi kod qo'shilsa — AMAL ga qator; aks holda oxirgi so'z
 * bo'yicha umumiy fe'l («Saqlandi», «Bekor qilindi») yoki «O‘zgarish» + bo'lim nomi chiqadi.
 * ru/en: i18n/lugat/qism/p1-vizual-audit.json.
 */
import { t } from '../../i18n/til';

export const AMAL_YORLIQ: Record<string, string> = {
  hr_xodim_saqla: 'Xodim saqlandi',
  hr_tabel_saqla: 'Tabel saqlandi',
  hr_kalendar_saqla: 'Ish kalendari saqlandi',
  hr_sxema_saqla: 'Ish haqi sxemasi saqlandi',
  hr_kpi_qoida_saqla: 'KPI qoidasi saqlandi',
  hr_tuzatma_saqla: 'Ish haqi tuzatmasi saqlandi',
  hr_tuzatma_qaror: 'Ish haqi tuzatmasiga qaror',
  hr_tuzatma_bekor: 'Ish haqi tuzatmasi bekor qilindi',
  maydon_brigada_saqla: 'Brigada saqlandi',
  maydon_brigada_azo: 'Brigada a’zosi o‘zgartirildi',
  maydon_davomat_yoz: 'Davomat yozildi',
  maydon_kunlik_hisobot: 'Kunlik hisobot yozildi',
  maydon_material_sorov: 'Material so‘raldi',
  maydon_naryad_imzo: 'Naryad imzolandi',
  maydon_prostoy_yoz: 'Bekor turish yozildi',
  maydon_prostoy_bekor: 'Bekor turish yozuvi bekor qilindi',
  bux_qolda_provodka: 'Qo‘lda provodka yozildi',
  bux_storno: 'Provodka storno qilindi',
  bux_avto_provodka: 'Avtomatik provodkalar yozildi',
  bux_kassa_yoz: 'Kassa orderi yozildi',
  bux_kassa_bekor: 'Kassa orderi bekor qilindi',
  bux_bank_import: 'Bank ko‘chirmasi yuklandi',
  bux_bank_yuklash: 'Bank ko‘chirmasi yuklandi',
  bux_bank_qabul: 'Bank ko‘chirmasi qabul qilindi',
  bux_boshlash: 'Buxgalteriya boshlandi',
  bux_davr: 'Hisob davri o‘zgartirildi',
  bux_hisob_saqla: 'Hisob raqami saqlandi',
  bux_ish_haqi_hujjat_yoz: 'Ish haqi hujjati yozildi',
  bux_ish_haqi_hujjat_bekor: 'Ish haqi hujjati bekor qilindi',
  bux_qqs_esf_yoz: 'QQS (ESF) yozildi',
  bux_os_saqla: 'Asosiy vosita saqlandi',
  akt_lifecycle_transition: 'Akt holati o‘zgardi',
  akt_correction_created: 'Aktga tuzatish yaratildi',
  akt_podval_yoz: 'Akt ustamalari saqlandi',
  f2_qoralama_yangila: 'F-2 qoralamasi yangilandi',
  f2_import_draft_saqla: 'F-2 import qoralamasi saqlandi',
  f2_reestr_yoz_v1: 'F-2 reestri yozildi',
  forma3_yarat: 'F-3 yaratildi',
  forma3_f2_bog_v1: 'F-2 F-3 ga bog‘landi',
  forma3_qayta_hisobla: 'F-3 qayta hisoblandi',
  aosr_tahrir: 'AOSR tahrirlandi',
  aosr_avto_qoralama: 'AOSR qoralamasi tuzildi',
  azolik_qosh: 'A’zo qo‘shildi',
  azolik_ochir: 'A’zolik bekor qilindi',
  azolik_rol_ozgartir: 'Lavozim o‘zgartirildi',
  azolik_ruxsat_ber: 'Ruxsat berildi',
  azolik_ruxsat_olib_tashla: 'Ruxsat olib tashlandi',
  azolik_ruxsat_set_v2: 'Ruxsatlar saqlandi',
  parol_belgila: 'Parol belgilandi',
  kompaniya_profil_yangila: 'Kompaniya rekvizitlari yangilandi',
  kompaniya_yarat: 'Kompaniya ochildi',
  kompaniya_taklif_yarat: 'Taklif yaratildi',
  kompaniya_taklif_yubor: 'Taklif yuborildi',
  kompaniya_taklif_qabul: 'Taklif qabul qilindi',
  kirish_taklif_yarat: 'Taklif havolasi yaratildi',
  obyekt_yarat: 'Obyekt yaratildi',
  obyekt_imzochi: 'Obyekt imzochisi saqlandi',
  loyiha_yarat: 'Loyiha yaratildi',
  loyiha_tahrir: 'Loyiha tahrirlandi',
  shartnoma_karta_saqla: 'Shartnoma saqlandi',
  shartnoma_tolov_param: 'To‘lov shartlari saqlandi',
  shartnoma_yakuniy_qabul: 'Yakuniy qabul sanasi o‘zgartirildi',
  shartnoma_bekor: 'Shartnoma bekor qilindi',
  tolov_sorov: 'To‘lov so‘raldi',
  tolov_bekor_rad: 'To‘lov rad etildi',
  smeta_import_bulk: 'Smeta yuklandi',
  smeta_import_bolakli: 'Smeta yuklandi',
  smeta_paket_import: 'Smeta paketi yuklandi',
  smeta_import_bekor: 'Smeta yuklash bekor qilindi',
  smeta_studio_saqla: 'Smeta saqlandi',
  smeta_narxla_res: 'Smeta narxlandi',
  smeta_versiya_faollashtir: 'Smeta versiyasi faollashtirildi',
  smeta_ozgarish_yarat: 'Smeta o‘zgarishi yaratildi',
  smeta_ozgarish_tasdiqlash: 'Smeta o‘zgarishi tasdiqlandi',
  narx_belgila: 'Narx belgilandi',
  resurs_zamena: 'Resurs almashtirildi',
  zamena_almashtirish: 'Zamena qilindi',
  sklad_kochirish_yoz: 'Sklad ko‘chirishi yozildi',
  ombor_tuzatildi: 'Ombor tuzatildi',
  zayavka_sorov: 'Zayavka yuborildi',
  m29_bajarildi: 'M-29 bajarildi',
  m29_bekor: 'M-29 bekor qilindi',
  m29_tasdiq_yarat: 'M-29 tasdiqqa yuborildi',
  m29_tasdiq_pto: 'M-29 PTO tasdiqladi',
  m29_tasdiq_mjsh: 'M-29 moddiy javobgar tasdiqladi',
  m29_tasdiq_bugalter: 'M-29 buxgalter tasdiqladi',
  ish_jurnal_yozuv_yoz: 'Ish jurnaliga yozildi',
  ish_jurnal_yozuv_bekor: 'Ish jurnali yozuvi bekor qilindi',
  hujjat_zanjir_yaratildi: 'Tasdiq zanjiri yaratildi',
  hujjat_zanjir_tasdiqlandi: 'Tasdiq zanjiri tasdiqlandi',
  xat_yuborildi: 'Xat yuborildi',
  imzo_qoyildi: 'Imzo qo‘yildi',
  foto_dalil_bogla: 'Foto dalil biriktirildi',
  foto_dalil_ochir: 'Foto dalil o‘chirildi',
};

export const FEL_YORLIQ: Record<string, string> = {
  saqla: 'Saqlandi',
  yoz: 'Yozildi',
  yozildi: 'Yozildi',
  yarat: 'Yaratildi',
  yaratildi: 'Yaratildi',
  qosh: 'Qo‘shildi',
  ochir: 'O‘chirildi',
  bekor: 'Bekor qilindi',
  tahrir: 'Tahrirlandi',
  ozgartir: 'O‘zgartirildi',
  yangila: 'Yangilandi',
  qaror: 'Qaror qilindi',
  tasdiq: 'Tasdiqlandi',
  tasdiqla: 'Tasdiqlandi',
  tasdiqlandi: 'Tasdiqlandi',
  qabul: 'Qabul qilindi',
  rad: 'Rad etildi',
  yubor: 'Yuborildi',
  ber: 'Berildi',
  belgila: 'Belgilandi',
  import: 'Yuklandi',
  bogla: 'Bog‘landi',
};

export const MODUL_YORLIQ: Record<string, string> = {
  agent_control: 'AI agentlar',
  ai: 'AI yordamchi',
  akt: 'Aktlar',
  akt_rekvizit: 'Akt rekvizitlari',
  aosr: 'AOSR',
  azolik: 'A’zolik',
  bitim: 'Bitimlar',
  boshqaruv: 'Boshqaruv',
  buxgalteriya: 'Buxgalteriya',
  catalog: 'Katalog',
  chizma: 'Chizmalar',
  company: 'Kompaniya',
  control: 'Nazorat',
  darvoza: 'Darvoza',
  f2: 'F-2',
  f2_reestr: 'F-2 reestri',
  fakt: 'Fakt',
  file_truth: 'Fayllar',
  formula_tasdiq: 'Formula tasdig‘i',
  foto: 'Foto dalil',
  grafik: 'Grafik',
  hr: 'Kadrlar',
  hujjat_zanjir: 'Tasdiq zanjiri',
  imzo: 'Imzo',
  ish_jurnal: 'Ish jurnali',
  kamchilik: 'Kamchiliklar',
  katalog: 'Katalog',
  kirish: 'Kirish',
  kompaniya: 'Kompaniya',
  kontragent: 'Kontragentlar',
  loyiha: 'Loyihalar',
  maydon: 'Qurilish maydoni',
  mindmap: 'Bog‘lanishlar xaritasi',
  nakopitelniy_svod: 'Nakopitelniy',
  narx: 'Narxlar',
  narx_indeks: 'Narx indeksi',
  narx_kuzatuv: 'Narx kuzatuvi',
  narx_signal_sozlama: 'Narx signali sozlamasi',
  nazorat: 'Nazorat',
  obuna: 'Obuna',
  obyekt: 'Obyektlar',
  obyekt_ruxsat: 'Obyekt ruxsatlari',
  onboarding: 'Ro‘yxatdan o‘tish',
  price_basis: 'Narx asosi',
  resurs_kategoriya: 'Resurs toifalari',
  shartnoma: 'Shartnomalar',
  sklad: 'Sklad',
  smeta: 'Smeta',
  solishtiruv: 'Solishtiruv',
  storage: 'Disk',
  sub_akt: 'Subpudrat aktlari',
  taminot: 'Ta’minot',
  tasdiq: 'Tasdiqlash',
  tekshiruv: 'Tekshiruv',
  texnika_ijara: 'Texnika ijarasi',
  token: 'Tokenlar',
  tolov: 'To‘lovlar',
  xat: 'Xatlar',
  yechish_nuqtasi: 'Yechish nuqtasi',
  mcp: 'MCP',
};

export const HOLAT_YORLIQ: Record<string, string> = {
  faol: 'faol',
  bekor: 'bekor qilingan',
  tasdiqlangan: 'tasdiqlangan',
  qoralama: 'qoralama',
  rad: 'rad etilgan',
  yopiq: 'yopiq',
  ochiq: 'ochiq',
};

export const UMUMIY_YORLIQ = 'O‘zgarish';

export const modulNomi = (m: string | null | undefined): string => (m ? t(MODUL_YORLIQ[m] ?? 'Boshqa') : '—');

/** Amal kodi -> odam tilidagi matn. «holat: faol → bekor» ko'rinishi holat nomlari bilan tarjima qilinadi. */
export function amalNomi(amal: string | null | undefined): string {
  if (!amal) return '—';
  const h = /^holat:\s*(\S+)\s*(?:→|->)\s*(\S+)$/.exec(amal);
  if (h) return `${t('Holat')}: ${t(HOLAT_YORLIQ[h[1]] ?? UMUMIY_YORLIQ)} → ${t(HOLAT_YORLIQ[h[2]] ?? UMUMIY_YORLIQ)}`;
  if (AMAL_YORLIQ[amal]) return t(AMAL_YORLIQ[amal]);
  const sozlar = amal.replace(/_v\d+$/, '').split(/[_.]/);
  return t(FEL_YORLIQ[sozlar[sozlar.length - 1]] ?? UMUMIY_YORLIQ);
}

/**
 * «Hujjat» ustuni: server `kalit=qiymat` tafsilotini ham beradi — ular ko'rsatilmaydi (tafsilot qatorni ochganda).
 * `akt #12` -> «Akt №12»; odam yozgan nom/raqam o'z holicha.
 */
export function hujjatMatni(h: string | null | undefined): string {
  if (!h) return '—';
  const akt = /^akt #(\d+)$/.exec(h);
  if (akt) return t('Akt №{n}', { n: akt[1] });
  if (/(^|[\s,;{])[a-z_]+\s*=|^\{|^[a-z0-9]+(_[a-z0-9]+)+$/i.test(h)) return '—';
  return h;
}
