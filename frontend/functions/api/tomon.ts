/**
 * tomon.ts — TOMON ALOQASI shlyuzi (zakazchik ↔ pudratchi va kelajakdagi barcha tomonlar), egasi 2026-10-05.
 *
 * Nega alohida shlyuz: /api/sb va /api/sb-yoz QAT'IY bir-kompaniyali (tenant izolyatsiyasi). Kompaniyalararo
 * ko'rinish (grant) va taqdim faqat shu yerdan, faqat sanab o'tilgan RPC lar orqali o'tadi; ixtiyoriy jadval/RPC
 * nomi qabul qilinmaydi. Actor HAR DOIM sessiyadan. A'zolik, rol, grant va doira tekshiruvi BAZADA (RPC birinchi
 * qatori) — shlyuz ruxsat bermaydi, faqat tekshirilgan parametrlarni uzatadi.
 * Taklif kodi: shlyuz yaratadi, bazaga faqat SHA-256 xeshi boradi, ochiq kod foydalanuvchiga BIR MARTA qaytadi.
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string };
type Yuk = Record<string, unknown>;

/** O'qish bo'limlari: bolim → RPC. */
const OQISH: Record<string, string> = {
  aloqalar: 't2_tomon_aloqalar_v1',
  aloqa: 't2_tomon_aloqa_tafsilot_v1',
  taqdimlar: 't2_tomon_taqdimlar_v1',
  taqdim: 't2_tomon_taqdim_tafsilot_v1',
  obyektlar: 't2_zakazchik_obyektlar_v2',   // 20261217800000: tez ro'yxat; ustama=1&obyekt_id= — bitta obyekt uchun to'liq (podval bilan)
  qidir: 't2_tomon_kompaniya_qidir_v1',
  /* TOMON KATALOGI (20270212001200): ochiq tomonlar, profil, hamkorlarim, faoliyat muharriri */
  katalog: 't2_katalog_qidir_v1',
  tomon_qidir: 't2_tomon_qidir_v1',        // 20270212004400: #943 qoidasi — global faqat @username/telefon; tashkilot nom/STIR (ochiq profil)
  tomon_profil: 't2_tomon_profil_ol_v1',
  stir_taklif: 't2_kontragent_stir_taklif_v1', // 20270212009900: kontragent STIR -> ochiq profildagi tashkilotning FAQAT ommaviy maydonlari (nom, STIR holati, hudud)
  hamkorlar: 't2_tomon_hamkorlar_v1',
  faoliyat: 't2_tomon_faoliyat_ol_v1',
  resurslar: 't2_tomon_resurslar_v1',
  murojaatlar: 't2_tomon_murojaat_royxat_v1',
  murojaat: 't2_tomon_murojaat_tafsilot_v1',
  murojaat_turlari: 't2_tomon_murojaat_turlari_v1',
  ulashlar: 't2_obyekt_ulashlar_v1',
  bugun: 't2_zakazchik_bugun_v1',
  tolovlar: 't2_tomon_tolov_royxat_v1',
  izohlar: 't2_izohlar_v1',
  imzochilar: 't2_obyekt_imzochilar_v1',
  imzochi_tarix: 't2_imzochi_tarix_v1',
  /* SUBPUDRATCHI tomoni (20261216300000): topshirilgan ishlar, aktlar, to'lov holati. */
  sub_boshqaruv: 't2_sub_boshqaruv_v1',
  sub_ishlarim: 't2_sub_ishlarim_v1',
  sub_aktlar: 't2_sub_akt_royxat_v1',
  sub_akt: 't2_sub_akt_tafsilot_v1',
  sub_tolov: 't2_sub_tolov_holati_v1',
  /* 20270212011300: subpudrat zanjiri — bitta aloqa bo'yicha bir qadam yuqori/past bog'inlar va hajm hisobi (faqat o'qish) */
  sub_zanjir: 't2_sub_zanjir_v1',
  /* 20270212004990: subpudratchi kunlik yozuvlari navbati (PTO qarori) va oylik xulosa; texnika ijarasi */
  sub_kun_navbat: 't2_sub_kun_navbat_v1',
  sub_oy_xulosa: 't2_sub_oy_xulosa_v1',
  texnika_ijaralar: 't2_texnika_ijara_royxat_v1',
  /* 20270301110000: subpudrat qamrovi (ajratish, kelishuv, oyna obyekt); marja faqat bosh pudratchiga (bazada tekshiriladi) */
  sub_qamrovlar: 't2_sub_qamrov_royxat_v1',
  sub_qamrov: 't2_sub_qamrov_tafsilot_v1',
  sub_qamrov_hisob: 't2_sub_qamrov_hisob_v1',
  sub_qamrov_jarayon: 't2_sub_qamrov_hisob_kitob_v1',
  sub_qamrov_rekvizit: 't2_sub_qamrov_rekvizit_v1',
  /* Texnik nazorat (texnadzor) */
  nazorat_uy: 't2_nazorat_uy_v1',
  tekshiruvlar: 't2_nazorat_tekshiruvlar_v1',
  tekshiruv: 't2_nazorat_tekshiruv_tafsilot_v1',
  aosr_korik: 't2_nazorat_aosr_korik_v1',
  f2_tekshiruv: 't2_nazorat_f2_tekshiruv_v1',
  /* АОСР <-> fakt <-> F-2 izlanuvchanligi, remarklar, texnadzor stoli (20270203000800) */
  aosr_qamrov: 't2_f2_aosr_qamrov_v1',
  aosr_dalil: 't2_aosr_dalil_v1',
  aosr_remarklar: 't2_aosr_remarklar_v1',
  aosr_chaqiruvlar: 't2_tomon_korik_chaqiruvlar_v1',       // 20270303183000: aktning ko'rik chaqiruvlari (faqat akt egasi)
  nazorat_aosr_stol: 't2_nazorat_aosr_stol_v1',
  eslatmalar: 't2_tomon_eslatmalar_v1',          // 20270212004995: faqat o'z kompaniyam yozgan / menga qaratilgan eslatmalar
  f2_eslatma_bayroq: 't2_f2_eslatma_bayroq_v1',    // 20270212004995: F-2 qoralamasi uchun kritik eslatma bayrog'i (faqat o'qish)
  /* Nazorat = funksiya (buyurtmachi xodimi / vakil / ichki / mustaqil) */
  nazorat_sozlama: 't2_nazorat_sozlama_ol_v1',
  nazorat_tayinlar: 't2_nazorat_tayinlar_v1',
  nazorat_holat: 't2_nazorat_holat_v1',
  yol: 't2_tomon_yol_v1',                          // 20270219130000: hujjat yo'li (kimda turibdi) yoki men yuborgan ochiq hujjatlar
  ichki_navbat: 't2_nazorat_ichki_navbat_v1',
  hajm: 't2_zakazchik_hajm_v1',                   // 20270302150000: buyurtmachi qator hajmlari (narxsiz)
  nazorat_qabul: 't2_nazorat_qabul_v1',        // 20270302210000: texnik nazorat qator bo'yicha qabul
  sverka: 't2_zakazchik_sverka_v1',               // 20270302150000: akt-sverka tafsiloti
  /* 20270303182000: shartnoma tugash sanasi va bank/investor/sug'urta ko'rinishi (faqat o'qish) */
  shartnoma_muddat: 't2_shartnoma_muddat_ol_v1',
  moliyachi: 't2_moliyachi_korinish_v1',
  /* 20270304130000: planyorka (obyekt yig'ilishi) bayoni; qarorlar holati mavjud topshiriqlardan (/api/topshiriq) */
  planyorkalar: 't2_planyorkalar_v1',
  planyorka: 't2_planyorka_v1',
  planyorka_tanlov: 't2_planyorka_tanlov_v1',
};
/** Yozish amallari: amal → RPC. */
const YOZISH: Record<string, string> = {
  taklif: 't2_tomon_taklif_v1',
  hamkor: 't2_tomon_taklif_v1',            // katalogdan «Hamkor bo'lish» (turi='kontakt', INN siz, faqat ochiq profilga)
  faoliyat_saqla: 't2_kompaniya_faoliyat_saqla_v1',
  hamkor_surash: 't2_tomon_hamkor_surash_v1',   // 20270212004400: odam ham, tashkilot ham; qabul — mavjud «javob»
  javob: 't2_tomon_javob_v1',
  kod_qabul: 't2_tomon_kod_qabul_v1',
  holat: 't2_tomon_holat_v1',
  grant_saqla: 't2_tomon_grant_saqla_v1',
  grant_bekor: 't2_tomon_grant_bekor_v1',
  taqdim_yarat: 't2_tomon_taqdim_yarat_v1',
  qaror: 't2_tomon_qaror_v1',
  taqdim_qaytar: 't2_tomon_taqdim_qaytar_v1',
  izoh: 't2_tomon_izoh_v1',
  murojaat_yarat: 't2_tomon_murojaat_yarat_v1',
  murojaat_javob: 't2_tomon_murojaat_javob_v1',
  murojaat_hujjat: 't2_tomon_murojaat_hujjat_v1',
  murojaat_qaror: 't2_tomon_murojaat_qaror_v1',
  murojaat_bekor: 't2_tomon_murojaat_bekor_v1',
  tolov_xabar: 't2_zakazchik_tolov_yoz_v1',
  tolov_xabar_bekor: 't2_zakazchik_tolov_bekor_v1',
  tolov_qaror: 't2_tomon_tolov_qaror_v1',
  loyiha_umumiy: 't2_loyiha_umumiy_v1',
  ulash: 't2_obyekt_ulash_v1',
  qator_izoh: 't2_izoh_yoz_v1',
  qator_izoh_hal: 't2_izoh_hal_v1',
  imzochi_saqla: 't2_obyekt_imzochi_saqla_v1',
  sub_topshir: 't2_sub_topshir_v1',
  sub_topshiriq_bekor: 't2_sub_topshiriq_bekor_v1',
  sub_akt_yoz: 't2_sub_akt_yoz_v1',
  sub_akt_yubor: 't2_sub_akt_yubor_v1',
  sub_akt_qaytar: 't2_sub_akt_qaytar_v1',
  sub_qaror: 't2_sub_akt_qaror_v1',
  sub_kun_hisobot: 't2_sub_kun_hisobot_v1',
  sub_kun_qaror: 't2_sub_kun_qaror_v1',
  sub_akt_qabulli: 't2_sub_akt_qabulli_kunlikdan_v1',
  texnika_ijara_yarat: 't2_texnika_ijara_yarat_v1',
  texnika_kun_yoz: 't2_texnika_kun_yoz_v1',
  texnika_kun_imzo: 't2_texnika_kun_imzo_v1',
  texnika_akt_yoz: 't2_texnika_akt_yoz_v1',
  texnika_akt_amal: 't2_texnika_akt_amal_v1',
  sub_qamrov_saqla: 't2_sub_qamrov_saqla_v1',
  sub_qamrov_yubor: 't2_sub_qamrov_yubor_v1',
  sub_qamrov_javob: 't2_sub_qamrov_javob_v1',
  sub_qamrov_bekor: 't2_sub_qamrov_bekor_v1',
  sub_f2_yubor: 't2_sub_f2_yubor_v1',
  sub_qamrov_qk_yubor: 't2_sub_qamrov_qk_yubor_v1',
  sub_qamrov_qk_javob: 't2_sub_qamrov_qk_javob_v1',
  sub_qamrov_muddat: 't2_sub_qamrov_muddat_v1',
  sub_qamrov_xarajat: 't2_sub_qamrov_xarajat_v1',
  sub_qamrov_shartnoma: 't2_sub_qamrov_shartnoma_v1',
  sub_qamrov_foiz: 't2_shartnoma_tolov_param_v1',   // 20270208001300: ushlanma, avans va kafolat - shartnomaning o'zida, faqat financial.write
  tekshiruv_yoz: 't2_nazorat_tekshiruv_yoz_v1',
  aosr_foto: 't2_aosr_foto_biriktir_v1',
  aosr_remark: 't2_aosr_remark_yoz_v1',
  aosr_qayta_yubor: 't2_aosr_qayta_yubor_v1',
  nazorat_sozlama_saqla: 't2_nazorat_sozlama_saqla_v1',
  tayinlash: 't2_nazorat_tayinlash_v1',
  tayinlash_bekor: 't2_nazorat_tayinlash_bekor_v1',
  vakolat_ber: 't2_tomon_vakolat_ber_v1',
  vakolat_bekor: 't2_tomon_vakolat_bekor_v1',
  nazorat_qaror: 't2_nazorat_qaror_v1',
  ichki_sorov: 't2_nazorat_ichki_sorov_v1',
  ichki_qaror: 't2_nazorat_ichki_qaror_v1',
  shartnoma_muddat_yoz: 't2_shartnoma_muddat_yoz_v1',
  korik_chaqir: 't2_tomon_korik_chaqir_v1',          // 20270303183000: АОСР ko'rigiga sana bilan chaqiruv
  planyorka_saqla: 't2_planyorka_saqla_v1',
  planyorka_yakunla: 't2_planyorka_yakunla_v1',
  planyorka_bekor: 't2_planyorka_bekor_v1',
};
/** T5: obyektni havola bilan ulashishda ochiladigan resurslar (faqat ko'rish). */
const ULASH_RESURSLARI = ['shartnoma_xulosa', 'f2'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sonmi = (v: unknown) => v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0;
const son = (v: unknown) => Number(v);
const ixtSon = (v: unknown) => (sonmi(v) ? Number(v) : null);
const matn = (v: unknown, n: number) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, n));
const rolMatn = (v: unknown) => { const s = String(v ?? '').trim(); return s.length >= 2 && s.length <= 40 ? s : null; };
const opId = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v : crypto.randomUUID());
const IMZO_DARAJALAR = ['loyiha', 'obyekt', 'razdel'];
const IMZO_ROLLAR = ['zakazchik', 'pudratchi', 'subpudratchi', 'texnadzor', 'loyihachi'];
const SANA = /^\d{4}-\d{2}-\d{2}$/;
/** Kalendarda bor sana (2027-02-30 emas): bazaga yetib borib 22007 xatosiga aylanmasin. */
const haqiqiySana = (v: unknown): v is string => {
  if (typeof v !== 'string' || !SANA.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const KALIT = /^[a-z][a-z0-9_]{1,40}$/;
const AMAL = /^[a-z_]{2,20}$/;

/** Ochiq taklif kodi alifbosi: o'xshash belgilarsiz (0/O, 1/I/L yo'q). */
const KOD_ALIFBO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function yangiKod(): string {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  let s = '';
  for (const x of b) s += KOD_ALIFBO[x % KOD_ALIFBO.length];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}
const kodTozala = (k: string) => k.toUpperCase().replace(/[^A-Z0-9]/g, '');
export async function kodXeshi(kod: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tomon-taklif:' + kodTozala(kod)));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Doira bo'yicha tekshirilgan grant elementlari. Aynan bitta doira (loyiha/obyekt/shartnoma). */
export function grantlarniTozala(v: unknown): Yuk[] | string {
  if (!Array.isArray(v) || v.length < 1 || v.length > 200) return 'grantlar: 1–200 ta element kerak';
  const out: Yuk[] = [];
  for (const e of v as Array<Record<string, unknown>>) {
    if (!e || typeof e !== 'object' || !KALIT.test(String(e.resurs ?? ''))) return 'Har grantda resurs kerak';
    const amallar = Array.isArray(e.amallar) ? [...new Set((e.amallar as unknown[]).map(String))] : [];
    if (!amallar.length || amallar.length > 10 || !amallar.every((a) => AMAL.test(a))) return 'Har grantda amallar kerak';
    const doira = { loyiha_id: ixtSon(e.loyiha_id), obyekt_id: ixtSon(e.obyekt_id), shartnoma_id: ixtSon(e.shartnoma_id) };
    if (Object.values(doira).filter((x) => x != null).length !== 1) return 'Aynan bitta doira kerak: loyiha, obyekt yoki shartnoma';
    out.push({ resurs: String(e.resurs), amallar, ...doira });
  }
  return out;
}

const BAND_NATIJA = ['mos', 'mos_emas', 'yoq'];
/** Tekshiruv bandlari: faqat ma'lum maydonlar o'tadi (kod, nom, natija, izoh, muhimlik, document_ids). */
export function bandlarniTozala(v: unknown): Yuk[] | string {
  if (!Array.isArray(v) || v.length > 80) return 'bandlar: ko‘pi bilan 80 ta element';
  const out: Yuk[] = [];
  for (const e of v as Array<Record<string, unknown>>) {
    if (!e || typeof e !== 'object') return 'Band noto‘g‘ri';
    const kod = matn(e.kod, 60), nom = matn(e.nom, 200), natija = String(e.natija ?? '');
    if (!kod || !nom || nom.length < 2 || !BAND_NATIJA.includes(natija)) return 'Har bandda kod, nom va natija (mos | mos_emas | yoq) kerak';
    const muhimlik = e.muhimlik == null || e.muhimlik === '' ? 'yuqori' : String(e.muhimlik);
    if (!['past', 'oddiy', 'yuqori', 'kritik'].includes(muhimlik)) return 'Band muhimligi noto‘g‘ri';
    const idlar = Array.isArray(e.document_ids) ? (e.document_ids as unknown[]) : [];
    if (idlar.length > 10 || !idlar.every(sonmi)) return 'Band fotosi: ko‘pi bilan 10 ta musbat son';
    out.push({ kod, nom, natija, izoh: matn(e.izoh, 1000), muhimlik, document_ids: idlar.map(Number) });
  }
  return out;
}

/** Yozish amalini RPC yukiga aylantiradi (xato bo'lsa — matn). Kod xeshi alohida (async) `yukTayyorla` da. */
/** 20270212004995: eslatma (remark/predpisaniya) + smeta qatori + foto - atomik yadro yuki. Alohida gateway amali EMAS: murojaat_yarat ning kengaytmasi. */
function eslatmaYuki(so: Yuk, p_kompaniya_id: number): Yuk | string {
      if (!sonmi(so.aloqa_id) || !['remark', 'predpisaniya'].includes(String(so.turi ?? ''))) return 'aloqa_id va turi (remark/predpisaniya) kerak';
      const sarlavha = matn(so.sarlavha, 200);
      if (!sarlavha || sarlavha.length < 3) return 'Sarlavha kamida 3 belgi';
      const muhimlik = so.muhimlik == null || so.muhimlik === '' ? 'oddiy' : String(so.muhimlik);
      if (!['past', 'oddiy', 'yuqori', 'kritik'].includes(muhimlik)) return 'muhimlik: past | oddiy | yuqori | kritik';
      const muddat = so.muddat == null || so.muddat === '' ? null : String(so.muddat);
      if (muddat != null && !/^\d{4}-\d{2}-\d{2}$/.test(muddat)) return 'muddat YYYY-MM-DD bo‘lishi kerak';
      const idlar = Array.isArray(so.document_ids) ? (so.document_ids as unknown[]) : [];
      if (idlar.length > 20 || !idlar.every(sonmi)) return 'document_ids: ko‘pi bilan 20 ta musbat son';
      if (!sonmi(so.obyekt_id) && !sonmi(so.qator_id)) return 'obyekt_id yoki qator_id kerak';
      return { p_kompaniya_id, p_aloqa_id: son(so.aloqa_id), p_turi: String(so.turi), p_sarlavha: sarlavha, p_matn: matn(so.matn, 4000), p_muhimlik: muhimlik, p_muddat: muddat,
               p_obyekt_id: ixtSon(so.obyekt_id), p_qator_id: ixtSon(so.qator_id), p_joy: matn(so.joy, 300), p_document_ids: idlar.map(Number), p_operation_id: opId(so.operation_id) };
}

/** Planyorka qoralamasi: faqat ma'lum maydonlar o'tadi; mas'uli yo'q band - ma'lumot (topshiriq bo'lmaydi). */
function planyorkaYuki(p_kompaniya_id: number, so: Yuk): Yuk | string {
  const sana = String(so.sana ?? '');
  if (!sonmi(so.obyekt_id) || !SANA.test(sana)) return 'obyekt_id va sana (YYYY-MM-DD) kerak';
  if (so.id != null && (!sonmi(so.id) || !sonmi(so.versiya))) return 'id bilan versiya kerak';
  const tomonlar = Array.isArray(so.tomonlar) ? (so.tomonlar as Array<Record<string, unknown>>) : [];
  const bandlar = Array.isArray(so.bandlar) ? (so.bandlar as Array<Record<string, unknown>>) : [];
  if (tomonlar.length > 30 || !tomonlar.every((x) => obyektmi(x) && sonmi(x.kompaniya_id))) return 'tomonlar: ko‘pi bilan 30 ta, har birida kompaniya_id';
  if (bandlar.length > 100) return 'bandlar: ko‘pi bilan 100 ta';
  const toza: Yuk[] = [];
  for (const [i, e] of bandlar.entries()) {
    const m = obyektmi(e) ? matn(e.matn, 1000) : null;
    if (!m || m.length < 3) return `${i + 1}-band: matn kamida 3 belgi`;
    const muddat = e.muddat == null || e.muddat === '' ? null : String(e.muddat);
    if (muddat != null && !SANA.test(muddat)) return `${i + 1}-band: muddat YYYY-MM-DD bo‘lishi kerak`;
    toza.push({ matn: m, ijrochi_kompaniya_id: ixtSon(e.ijrochi_kompaniya_id), ijrochi_foydalanuvchi_id: ixtSon(e.ijrochi_foydalanuvchi_id), muddat });
  }
  return { p_kompaniya_id, p_operation_id: opId(so.operation_id), p_id: ixtSon(so.id), p_kutilgan_versiya: ixtSon(so.versiya), p_obyekt_id: son(so.obyekt_id), p_sana: sana,
           p_joy: matn(so.joy, 200), p_izoh: matn(so.izoh, 2000), p_tomonlar: tomonlar.map((x) => ({ kompaniya_id: son(x.kompaniya_id), vakillar: matn(x.vakillar, 500) })), p_bandlar: toza };
}

const obyektmi = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
/** Ixtiyoriy manfiy bo'lmagan son; bo'sh/yaroqsiz — null (0 emas). */
const sonYokiYoq = (v: unknown) => (v != null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null);

/** Shartnoma foizlari: yo'q kalit = o'zgarmaydi, null = yozilmagan (0 emas). Chegara va rolni RPC ham tekshiradi; manba har doim odam. */
function foizYuki(p_kompaniya_id: number, so: Yuk): Yuk | string {
  const p = obyektmi(so.param) ? so.param as Yuk : {};
  const toza: Yuk = {};
  for (const [k, max] of [['retention_foiz', 100], ['avans_zachet_foiz', 100], ['kafolat_oy', 240]] as const) {
    if (!(k in p)) continue;
    const v = p[k];
    if (v !== null && !(typeof v === 'number' && v >= 0 && v <= max && (max === 100 || Number.isInteger(v)))) return k + ': 0..' + max + ' oralig‘idagi son yoki null';
    toza[k] = v;
  }
  if (!sonmi(so.shartnoma_id) || !sonmi(so.versiya) || !Object.keys(toza).length || typeof so.operation_id !== 'string' || !UUID.test(so.operation_id)) return 'shartnoma_id, versiya, kamida bitta qiymat va operation_id kerak';
  return { p_kompaniya_id, p_shartnoma_id: son(so.shartnoma_id), p_kutilgan_versiya: son(so.versiya), p_param: toza, p_manba: 'qolda', p_tasdiq: false, p_operation_id: so.operation_id };
}

/** Qoralama saqlash yuki; hajm/ulush/narx berilmasa umuman yuborilmaydi (server «qolgan hammasi» deb oladi). */
function qamrovSaqlaYuki(p_kompaniya_id: number, so: Yuk): Yuk | string {
  if (!sonmi(so.aloqa_id) || !sonmi(so.obyekt_id)) return 'aloqa_id va obyekt_id kerak';
  const usul = String(so.usul ?? '');
  if (!['koef', 'birlik', 'foiz'].includes(usul)) return 'usul: koef | birlik | foiz';
  const qs = Array.isArray(so.qatorlar) ? (so.qatorlar as Array<Record<string, unknown>>) : [];
  if (!qs.length || qs.length > 2000) return 'Qatorlar: 1 dan 2000 tagacha';
  const toza: Yuk[] = [];
  for (const e of qs) {
    const q: Yuk = {};
    if (sonmi(e.qator_id)) q.qator_id = son(e.qator_id); else if (sonmi(e.bolim_id)) q.bolim_id = son(e.bolim_id); else return 'Har qatorda qator_id yoki bolim_id kerak';
    for (const k of ['hajm', 'ulush_foiz', 'narx'] as const) {
      if (e[k] == null || e[k] === '') continue;
      const n = sonYokiYoq(e[k]);
      if (n == null) return k + ' noto‘g‘ri';
      q[k] = n;
    }
    toza.push(q);
  }
  return { p_kompaniya_id, p_aloqa_id: son(so.aloqa_id), p_obyekt_id: son(so.obyekt_id), p_usul: usul, p_param: obyektmi(so.param) ? so.param : {}, p_qatorlar: toza,
           p_qqs_foiz: sonYokiYoq(so.qqs_foiz), p_qamrov_id: ixtSon(so.qamrov_id), p_shartnoma_id: ixtSon(so.shartnoma_id), p_izoh: matn(so.izoh, 1000), p_operation_id: opId(so.operation_id) };
}

/** Qo'shimcha kelishuv yuki: kelishuvdan keyingi to'liq ro'yxat; berilmagan hajm/narx yuborilmaydi (server joriysini oladi). */
function qkYuki(p_kompaniya_id: number, so: Yuk): Yuk | string {
  if (!sonmi(so.qamrov_id) || !sonmi(so.versiya)) return 'qamrov_id va versiya kerak';
  const qs = Array.isArray(so.qatorlar) ? (so.qatorlar as Array<Record<string, unknown>>) : [];
  if (!qs.length || qs.length > 2000) return 'Qatorlar: 1 dan 2000 tagacha';
  const toza: Yuk[] = [];
  for (const e of qs) {
    if (!sonmi(e.qator_id)) return 'Har qatorda qator_id kerak';
    const q: Yuk = { qator_id: son(e.qator_id) };
    for (const k of ['hajm', 'narx'] as const) {
      if (e[k] == null || e[k] === '') continue;
      const n = sonYokiYoq(e[k]);
      if (n == null) return k + ' noto‘g‘ri';
      q[k] = n;
    }
    toza.push(q);
  }
  return { p_kompaniya_id, p_qamrov_id: son(so.qamrov_id), p_versiya: son(so.versiya), p_qatorlar: toza, p_param: obyektmi(so.param) ? so.param : null,
           p_izoh: matn(so.izoh, 1000), p_operation_id: opId(so.operation_id) };
}

export function yozishYuki(amal: string, so: Yuk): Yuk | string {
  if (!sonmi(so.kompaniya_id)) return 'kompaniya_id kerak';
  const p_kompaniya_id = son(so.kompaniya_id);
  switch (amal) {
    case 'taklif': {
      const inn = so.qabul_inn == null || so.qabul_inn === '' ? null : String(so.qabul_inn).trim();
      if (inn != null && !/^[0-9]{9}$/.test(inn)) return 'INN 9 raqamdan iborat bo‘lishi kerak';
      const tr = rolMatn(so.taklif_rol), qr = rolMatn(so.qabul_rol);
      if (!tr || !qr) return 'Ikkala tomonning roli kerak (2–40 belgi)';
      const turi = so.turi == null || so.turi === '' ? 'shartnoma' : rolMatn(so.turi);
      if (!turi) return 'turi 2–40 belgi bo‘lishi kerak';
      if (so.qabul_kompaniya_id != null && so.qabul_kompaniya_id !== '' && (!sonmi(so.qabul_kompaniya_id) || !inn)) return 'qabul_kompaniya_id faqat INN bilan birga';
      return { p_kompaniya_id, p_qabul_kompaniya_id: ixtSon(so.qabul_kompaniya_id), p_qabul_inn: inn, p_qabul_nom: matn(so.qabul_nom, 200), p_taklif_rol: tr, p_qabul_rol: qr,
               p_turi: turi, p_nom: matn(so.nom, 200), p_izoh: matn(so.izoh, 1000), p_kod_xesh: null, p_operation_id: opId(so.operation_id) };
    }
    case 'hamkor':
      if (!sonmi(so.qabul_kompaniya_id)) return 'qabul_kompaniya_id kerak';
      return { p_kompaniya_id, p_qabul_kompaniya_id: son(so.qabul_kompaniya_id), p_qabul_inn: null, p_qabul_nom: null, p_taklif_rol: 'kontakt', p_qabul_rol: 'kontakt',
               p_turi: 'kontakt', p_nom: null, p_izoh: matn(so.izoh, 1000), p_kod_xesh: null, p_operation_id: opId(so.operation_id) };
    case 'hamkor_surash':
      if (!sonmi(so.qabul_kompaniya_id)) return 'qabul_kompaniya_id kerak';
      return { p_kompaniya_id, p_qabul_kompaniya_id: son(so.qabul_kompaniya_id), p_izoh: matn(so.izoh, 1000), p_operation_id: opId(so.operation_id) };
    case 'faoliyat_saqla': {
      const fl = Array.isArray(so.faoliyatlar) ? (so.faoliyatlar as Array<Record<string, unknown>>) : null;
      if (!fl || fl.length > 15) return 'faoliyatlar: ro‘yxat, ko‘pi bilan 15 ta';
      const toza: Yuk[] = [];
      for (const e of fl) {
        if (!e || typeof e !== 'object' || !KALIT.test(String(e.yonalish ?? ''))) return 'Har faoliyatda yonalish kerak';
        toza.push({ yonalish: String(e.yonalish), hudud: matn(e.hudud, 120), izoh: matn(e.izoh, 500) });
      }
      return { p_kompaniya_id, p_faoliyatlar: toza, p_operation_id: opId(so.operation_id) };
    }
    case 'javob':
      if (!sonmi(so.aloqa_id) || !['qabul', 'rad'].includes(String(so.qaror))) return 'aloqa_id va qaror (qabul/rad) kerak';
      return { p_kompaniya_id, p_aloqa_id: son(so.aloqa_id), p_qaror: String(so.qaror), p_izoh: matn(so.izoh, 1000) };
    case 'kod_qabul': {
      const k = kodTozala(String(so.kod ?? ''));
      if (k.length !== 12) return 'Taklif kodi 12 belgidan iborat (XXXX-XXXX-XXXX)';
      return { p_kompaniya_id, p_kod_xesh: String(so.kod) };
    }
    case 'holat':
      if (!sonmi(so.aloqa_id) || !['toxtatish', 'davom', 'yopish', 'bekor'].includes(String(so.harakat))) return 'aloqa_id va harakat (toxtatish/davom/yopish/bekor) kerak';
      return { p_kompaniya_id, p_aloqa_id: son(so.aloqa_id), p_amal: String(so.harakat), p_sabab: matn(so.sabab, 500) };
    case 'grant_saqla': {
      if (!sonmi(so.aloqa_id)) return 'aloqa_id kerak';
      const g = grantlarniTozala(so.grantlar);
      if (typeof g === 'string') return g;
      return { p_kompaniya_id, p_aloqa_id: son(so.aloqa_id), p_grantlar: g };
    }
    case 'grant_bekor':
      if (!sonmi(so.grant_id)) return 'grant_id kerak';
      return { p_kompaniya_id, p_grant_id: son(so.grant_id) };
    case 'taqdim_yarat':
      if (!sonmi(so.aloqa_id) || !sonmi(so.manba_id) || !KALIT.test(String(so.resurs ?? ''))) return 'aloqa_id, resurs va manba_id kerak';
      return { p_kompaniya_id, p_aloqa_id: son(so.aloqa_id), p_resurs: String(so.resurs), p_manba_id: son(so.manba_id), p_izoh: matn(so.izoh, 1000), p_operation_id: opId(so.operation_id) };
    case 'qaror':
      if (!sonmi(so.taqdim_id) || !['korilmoqda', 'qabul', 'rad', 'tuzatish'].includes(String(so.qaror))) return 'taqdim_id va qaror (korilmoqda/qabul/rad/tuzatish) kerak';
      return { p_kompaniya_id, p_taqdim_id: son(so.taqdim_id), p_qaror: String(so.qaror), p_izoh: matn(so.izoh, 2000) };
    case 'nazorat_sozlama_saqla':
      if (typeof so.ichki_majburiy !== 'boolean' && so.ichki_majburiy != null) return 'ichki_majburiy true/false bo‘lishi kerak';
      if (so.texnik_bosqich != null && !['avto', 'ha', 'yoq'].includes(String(so.texnik_bosqich))) return 'texnik_bosqich: avto | ha | yoq';
      return { p_kompaniya_id, p_ichki_majburiy: typeof so.ichki_majburiy === 'boolean' ? so.ichki_majburiy : null, p_texnik_bosqich: so.texnik_bosqich == null ? null : String(so.texnik_bosqich), p_operation_id: opId(so.operation_id) };
    case 'tayinlash':
      if (!sonmi(so.obyekt_id) || !sonmi(so.foydalanuvchi_id)) return 'obyekt_id va foydalanuvchi_id kerak';
      return { p_kompaniya_id, p_obyekt_id: son(so.obyekt_id), p_foydalanuvchi_id: son(so.foydalanuvchi_id), p_operation_id: opId(so.operation_id) };
    case 'tayinlash_bekor':
      if (!sonmi(so.id)) return 'id kerak';
      return { p_kompaniya_id, p_id: son(so.id) };
    case 'vakolat_ber': {
      const res = Array.isArray(so.resurslar) ? (so.resurslar as unknown[]).map(String) : [];
      const am = Array.isArray(so.amallar) ? (so.amallar as unknown[]).map(String) : [];
      if (!sonmi(so.aloqa_id) || !sonmi(so.obyekt_id)) return 'aloqa_id va obyekt_id kerak';
      if (res.length < 1 || res.length > 12 || !res.every((x) => KALIT.test(x))) return 'resurslar: 1–12 ta kalit';
      if (am.length < 1 || !am.every((x) => ['korish', 'texnik_qaror', 'qaror'].includes(x))) return 'amallar: korish | texnik_qaror | qaror';
      return { p_kompaniya_id, p_aloqa_id: son(so.aloqa_id), p_obyekt_id: son(so.obyekt_id), p_resurslar: res, p_amallar: am, p_operation_id: opId(so.operation_id) };
    }
    case 'vakolat_bekor':
      if (!sonmi(so.id)) return 'id kerak';
      return { p_kompaniya_id, p_id: son(so.id) };
    case 'nazorat_qaror':
      if (!sonmi(so.taqdim_id) || !['qabul', 'tuzatish', 'rad'].includes(String(so.qaror))) return 'taqdim_id va qaror (qabul/tuzatish/rad) kerak';
      return { p_kompaniya_id, p_taqdim_id: son(so.taqdim_id), p_qaror: String(so.qaror), p_izoh: matn(so.izoh, 2000) };
    case 'ichki_sorov':
      if (!sonmi(so.manba_id) || !KALIT.test(String(so.resurs ?? ''))) return 'resurs va manba_id kerak';
      return { p_kompaniya_id, p_resurs: String(so.resurs), p_manba_id: son(so.manba_id), p_izoh: matn(so.izoh, 500), p_operation_id: opId(so.operation_id) };
    case 'ichki_qaror':
      if (!sonmi(so.manba_id) || !KALIT.test(String(so.resurs ?? '')) || !['qabul', 'tuzatish', 'rad'].includes(String(so.qaror))) return 'resurs, manba_id va qaror (qabul/tuzatish/rad) kerak';
      return { p_kompaniya_id, p_resurs: String(so.resurs), p_manba_id: son(so.manba_id), p_qaror: String(so.qaror), p_izoh: matn(so.izoh, 2000), p_operation_id: opId(so.operation_id) };    case 'taqdim_qaytar':
      if (!sonmi(so.taqdim_id)) return 'taqdim_id kerak';
      return { p_kompaniya_id, p_taqdim_id: son(so.taqdim_id), p_sabab: matn(so.sabab, 500) };
    case 'izoh': {
      const t = ixtSon(so.taqdim_id), a = ixtSon(so.aloqa_id);
      if (!t && !a) return 'aloqa_id yoki taqdim_id kerak';
      const m = matn(so.matn, 2000);
      if (!m) return 'Izoh matni kerak';
      return { p_kompaniya_id, p_aloqa_id: a, p_taqdim_id: t, p_matn: m };
    }
    case 'murojaat_yarat': {
      // 20270212004995: smeta qatori va/yoki foto bilan kelsa - atomik eslatma yadrosiga (alohida amal ochilmaydi).
      if (so.qator_id != null || (Array.isArray(so.document_ids) && so.document_ids.length > 0)) return eslatmaYuki(so, p_kompaniya_id);
      if (!sonmi(so.aloqa_id) || !KALIT.test(String(so.turi ?? ''))) return 'aloqa_id va turi kerak';
      const sarlavha = matn(so.sarlavha, 200);
      if (!sarlavha || sarlavha.length < 3) return 'Sarlavha kamida 3 belgi';
      const muhimlik = so.muhimlik == null || so.muhimlik === '' ? 'oddiy' : String(so.muhimlik);
      if (!['past', 'oddiy', 'yuqori', 'kritik'].includes(muhimlik)) return 'muhimlik: past | oddiy | yuqori | kritik';
      const muddat = so.muddat == null || so.muddat === '' ? null : String(so.muddat);
      if (muddat != null && !/^\d{4}-\d{2}-\d{2}$/.test(muddat)) return 'muddat YYYY-MM-DD bo‘lishi kerak';
      return { p_kompaniya_id, p_aloqa_id: son(so.aloqa_id), p_turi: String(so.turi), p_sarlavha: sarlavha, p_matn: matn(so.matn, 4000), p_muhimlik: muhimlik, p_muddat: muddat,
               p_obyekt_id: ixtSon(so.obyekt_id), p_joy: matn(so.joy, 300), p_operation_id: opId(so.operation_id) };
    }
    case 'murojaat_javob': {
      if (!sonmi(so.murojaat_id)) return 'murojaat_id kerak';
      const idlar = Array.isArray(so.document_ids) ? (so.document_ids as unknown[]) : [];
      if (idlar.length > 20 || !idlar.every(sonmi)) return 'document_ids: ko‘pi bilan 20 ta musbat son';
      return { p_kompaniya_id, p_id: son(so.murojaat_id), p_matn: matn(so.matn, 4000), p_document_ids: idlar.map(Number) };
    }
    case 'murojaat_hujjat':
      if (!sonmi(so.murojaat_id) || !sonmi(so.document_id)) return 'murojaat_id va document_id kerak';
      return { p_kompaniya_id, p_id: son(so.murojaat_id), p_document_id: son(so.document_id) };
    case 'murojaat_qaror':
      if (!sonmi(so.murojaat_id) || !['tasdiqlash', 'yopish', 'qayta_ochish'].includes(String(so.qaror))) return 'murojaat_id va qaror (tasdiqlash/yopish/qayta_ochish) kerak';
      return { p_kompaniya_id, p_id: son(so.murojaat_id), p_qaror: String(so.qaror), p_izoh: matn(so.izoh, 2000) };
    case 'qator_izoh': {
      if (so.manba_jadval !== 't2_akt_qator' || !sonmi(so.manba_id)) return 'manba_jadval (t2_akt_qator) va manba_id kerak';
      const m = matn(so.matn, 4000);
      if (!m) return 'Izoh matni kerak';
      return { p_kompaniya_id, p_operation_id: opId(so.operation_id), p_aloqa_id: ixtSon(so.aloqa_id), p_manba_jadval: 't2_akt_qator', p_manba_id: son(so.manba_id), p_matn: m, p_ota_izoh_id: ixtSon(so.ota_izoh_id) };
    }
    case 'qator_izoh_hal':
      if (!sonmi(so.izoh_id) || !sonmi(so.versiya) || typeof so.hal !== 'boolean') return 'izoh_id, versiya va hal (true/false) kerak';
      return { p_kompaniya_id, p_operation_id: opId(so.operation_id), p_izoh_id: son(so.izoh_id), p_kutilgan_versiya: son(so.versiya), p_hal: so.hal };
    case 'imzochi_saqla': {
      if (!sonmi(so.obyekt_id) || !IMZO_ROLLAR.includes(String(so.rol))) return 'obyekt_id va rol (zakazchik/pudratchi/subpudratchi/texnadzor/loyihachi) kerak';
      const daraja = so.daraja == null || so.daraja === '' ? 'obyekt' : String(so.daraja);
      if (!IMZO_DARAJALAR.includes(daraja)) return 'daraja: loyiha | obyekt | razdel';
      if (daraja === 'razdel' && !sonmi(so.razdel_id)) return 'razdel darajasida razdel_id kerak';
      return { p_kompaniya_id, p_obyekt_id: son(so.obyekt_id), p_rol: String(so.rol), p_daraja: daraja, p_razdel_id: daraja === 'razdel' ? son(so.razdel_id) : null,
               p_tashkilot: matn(so.tashkilot, 200), p_lavozim: matn(so.lavozim, 200), p_fio: matn(so.fio, 200), p_operation_id: opId(so.operation_id) };
    }
    case 'sub_qamrov_saqla': return qamrovSaqlaYuki(p_kompaniya_id, so);
    case 'sub_qamrov_yubor': return sonmi(so.qamrov_id) ? { p_kompaniya_id, p_qamrov_id: son(so.qamrov_id), p_operation_id: opId(so.operation_id) } : 'qamrov_id kerak';
    case 'sub_qamrov_bekor': return sonmi(so.qamrov_id) ? { p_kompaniya_id, p_qamrov_id: son(so.qamrov_id) } : 'qamrov_id kerak';
    case 'sub_qamrov_javob': {
      const javob = String(so.javob ?? '');
      if (!sonmi(so.qamrov_id) || !sonmi(so.versiya)) return 'qamrov_id va versiya kerak';
      if (!['qabul', 'qarshi', 'rad'].includes(javob)) return 'javob: qabul | qarshi | rad';
      const narxlar = Array.isArray(so.narxlar) ? (so.narxlar as Array<Record<string, unknown>>) : null;
      if (narxlar && (narxlar.length > 2000 || !narxlar.every((n) => sonmi(n.qator_id) && sonYokiYoq(n.narx) != null))) return 'narxlar: [{qator_id, narx}]';
      return { p_kompaniya_id, p_qamrov_id: son(so.qamrov_id), p_versiya: son(so.versiya), p_javob: javob, p_param: obyektmi(so.param) ? so.param : null,
               p_narxlar: narxlar ? narxlar.map((n) => ({ qator_id: son(n.qator_id), narx: Number(n.narx) })) : null, p_izoh: matn(so.izoh, 1000), p_operation_id: opId(so.operation_id) };
    }
    case 'sub_qamrov_qk_yubor': return qkYuki(p_kompaniya_id, so);
    case 'sub_qamrov_qk_javob':
      return sonmi(so.qamrov_id) && sonmi(so.raqam) && ['qabul', 'rad', 'bekor'].includes(String(so.javob))
        ? { p_kompaniya_id, p_qamrov_id: son(so.qamrov_id), p_raqam: son(so.raqam), p_javob: String(so.javob), p_izoh: matn(so.izoh, 1000) } : 'qamrov_id, raqam va javob kerak';
    case 'sub_qamrov_muddat': {
      const muddat = so.muddat == null || so.muddat === '' ? null : String(so.muddat);
      if (!sonmi(so.sub_akt_id) || (muddat != null && !SANA.test(muddat))) return 'sub_akt_id va muddat (YYYY-MM-DD) kerak';
      return { p_kompaniya_id, p_sub_akt_id: son(so.sub_akt_id), p_muddat: muddat };
    }
    case 'sub_qamrov_xarajat': {
      const summa = sonYokiYoq(so.summa);
      if (!sonmi(so.qamrov_id) || (so.summa != null && so.summa !== '' && summa == null)) return 'qamrov_id va manfiy bo‘lmagan summa kerak';
      return { p_kompaniya_id, p_qamrov_id: son(so.qamrov_id), p_summa: summa };
    }
    case 'sub_qamrov_shartnoma': return sonmi(so.qamrov_id) && sonmi(so.shartnoma_id)
      ? { p_kompaniya_id, p_qamrov_id: son(so.qamrov_id), p_shartnoma_id: son(so.shartnoma_id) } : 'qamrov_id va shartnoma_id kerak';
    case 'sub_qamrov_foiz': return foizYuki(p_kompaniya_id, so);
    case 'sub_f2_yubor': return sonmi(so.qamrov_id) && sonmi(so.f2_akt_id)
      ? { p_kompaniya_id, p_qamrov_id: son(so.qamrov_id), p_f2_akt_id: son(so.f2_akt_id), p_izoh: matn(so.izoh, 2000), p_operation_id: opId(so.operation_id) } : 'qamrov_id va f2_akt_id kerak';
    case 'sub_topshir': {
      if (!sonmi(so.aloqa_id) || !sonmi(so.obyekt_id)) return 'aloqa_id va obyekt_id kerak';
      const qs = Array.isArray(so.qatorlar) ? (so.qatorlar as Array<Record<string, unknown>>) : [];
      if (qs.length > 300) return 'qatorlar: ko‘pi bilan 300 ta';
      const toza: Yuk[] = [];
      for (const e of qs) {
        if (!e || typeof e !== 'object' || !sonmi(e.qator_id)) return 'Har qatorda qator_id kerak';
        const q: Yuk = { qator_id: son(e.qator_id) };
        if (e.hajm != null && e.hajm !== '') { if (!(Number(e.hajm) > 0) || !Number.isFinite(Number(e.hajm))) return 'Hajm musbat son bo‘lishi kerak'; q.hajm = Number(e.hajm); }
        if ('narx' in e) {
          if (e.narx != null && e.narx !== '' && (!(Number(e.narx) >= 0) || !Number.isFinite(Number(e.narx)))) return 'Narx 0 dan kichik bo‘lmasligi kerak';
          q.narx = e.narx == null || e.narx === '' ? null : Number(e.narx);
        }
        toza.push(q);
      }
      if (!toza.length && !sonmi(so.bolim_id)) return 'Qatorlar yoki bolim_id kerak';
      const qqs = so.qqs_foiz == null || so.qqs_foiz === '' ? null : Number(so.qqs_foiz);
      if (qqs != null && !(qqs >= 0 && qqs <= 100)) return 'QQS foizi 0 dan 100 gacha';
      const lump = so.umumiy_summa == null || so.umumiy_summa === '' ? null : Number(so.umumiy_summa);
      if (lump != null && !(Number.isFinite(lump) && lump >= 0)) return 'Umumiy summa 0 dan kichik bo‘lmasligi kerak';
      return { p_kompaniya_id, p_aloqa_id: son(so.aloqa_id), p_obyekt_id: son(so.obyekt_id), p_qatorlar: toza, p_bolim_id: ixtSon(so.bolim_id), p_shartnoma_id: ixtSon(so.shartnoma_id), p_qqs_foiz: qqs, p_umumiy_summa: lump };
    }
    case 'sub_topshiriq_bekor':
      if (!sonmi(so.topshiriq_id)) return 'topshiriq_id kerak';
      return { p_kompaniya_id, p_topshiriq_id: son(so.topshiriq_id) };
    case 'sub_akt_yoz': {
      if (!sonmi(so.aloqa_id) || !sonmi(so.obyekt_id)) return 'aloqa_id va obyekt_id kerak';
      const oy = so.oy == null || so.oy === '' ? null : String(so.oy);
      if (oy != null && !/^\d{4}-\d{2}-\d{2}$/.test(oy)) return 'oy YYYY-MM-DD bo‘lishi kerak';
      if (oy == null && !sonmi(so.akt_id)) return 'oy kerak';
      const qs = Array.isArray(so.qatorlar) ? (so.qatorlar as Array<Record<string, unknown>>) : null;
      if (!qs || qs.length > 300) return 'qatorlar: ro‘yxat, ko‘pi bilan 300 ta';
      const toza: Yuk[] = [];
      for (const e of qs) {
        if (!e || typeof e !== 'object' || !sonmi(e.topshiriq_id) || !(Number(e.hajm) > 0) || !Number.isFinite(Number(e.hajm))) return 'Har qatorda topshiriq_id va musbat hajm kerak';
        toza.push({ topshiriq_id: son(e.topshiriq_id), hajm: Number(e.hajm), izoh: matn(e.izoh, 500) });
      }
      return { p_kompaniya_id, p_aloqa_id: son(so.aloqa_id), p_obyekt_id: son(so.obyekt_id), p_oy: oy, p_qatorlar: toza, p_akt_id: ixtSon(so.akt_id),
               p_raqam: matn(so.raqam, 60), p_izoh: matn(so.izoh, 1000), p_operation_id: opId(so.operation_id) };
    }
    case 'sub_kun_hisobot': {
      if (!sonmi(so.topshiriq_id)) return 'topshiriq_id kerak';
      const sana = String(so.sana ?? '');
      if (!SANA.test(sana)) return 'sana YYYY-MM-DD bo‘lishi kerak';
      if (!(Number(so.hajm) > 0) || !Number.isFinite(Number(so.hajm)) || Number(so.hajm) >= 1e9) return 'Hajm musbat son bo‘lishi kerak';
      const foto = Array.isArray(so.foto_idlar) ? (so.foto_idlar as unknown[]) : [];
      if (foto.length > 10 || !foto.every((x) => sonmi(x))) return 'foto_idlar: ko‘pi bilan 10 ta hujjat id';
      return { p_kompaniya_id, p_topshiriq_id: son(so.topshiriq_id), p_sana: sana, p_hajm: Number(so.hajm), p_izoh: matn(so.izoh, 500),
               p_foto_idlar: foto.length ? foto.map(Number) : null, p_operation_id: opId(so.operation_id) };
    }
    case 'sub_kun_qaror':
      if (!sonmi(so.qator_id)) return 'qator_id kerak';
      if (typeof so.kun_operation_id !== 'string' || !UUID.test(so.kun_operation_id)) return 'kun_operation_id kerak';
      if (so.qaror !== 'qabul' && so.qaror !== 'rad') return 'qaror: qabul | rad';
      return { p_kompaniya_id, p_qator_id: son(so.qator_id), p_kun_operation_id: so.kun_operation_id, p_qaror: so.qaror, p_sabab: matn(so.sabab, 500) };
    case 'sub_akt_qabulli':
      if (!sonmi(so.sub_akt_id)) return 'sub_akt_id kerak';
      return { p_kompaniya_id, p_sub_akt_id: son(so.sub_akt_id), p_bosh_olib_tashla: so.bosh_olib_tashla === true };
    case 'texnika_ijara_yarat': {
      if (!sonmi(so.obyekt_id)) return 'obyekt_id kerak';
      if (so.egasi_kompaniya_id != null && so.egasi_kompaniya_id !== '' && !sonmi(so.egasi_kompaniya_id)) return 'egasi_kompaniya_id noto‘g‘ri';
      if (so.tarif_birlik !== 'soat' && so.tarif_birlik !== 'smena' && so.tarif_birlik !== 'kun') return 'tarif: soat | smena | kun';
      const narx = Number(so.narx);
      if (so.narx == null || so.narx === '' || !Number.isFinite(narx) || narx < 0 || narx >= 1e12) return 'Stavka 0 dan kichik bo‘lmasligi kerak';
      const smena = so.smena_soat == null || so.smena_soat === '' ? null : Number(so.smena_soat);
      if (smena != null && !(Number.isFinite(smena) && smena > 0 && smena <= 24)) return 'Smena soati 0 dan katta va 24 dan oshmasligi kerak';
      const qqs = so.qqs_foiz == null || so.qqs_foiz === '' ? null : Number(so.qqs_foiz);
      if (qqs != null && !(Number.isFinite(qqs) && qqs >= 0 && qqs <= 100)) return 'QQS foizi 0..100 bo‘lishi kerak';
      const bosh = String(so.boshlanish ?? '');
      if (!SANA.test(bosh)) return 'boshlanish YYYY-MM-DD bo‘lishi kerak';
      const tug = so.tugash == null || so.tugash === '' ? null : String(so.tugash);
      if (tug != null && !SANA.test(tug)) return 'tugash YYYY-MM-DD bo‘lishi kerak';
      if (!matn(so.mashina_nom, 120) && !sonmi(so.mashina_id)) return 'Mashina nomi kerak';
      return { p_kompaniya_id, p_obyekt_id: son(so.obyekt_id), p_egasi_kompaniya_id: ixtSon(so.egasi_kompaniya_id), p_aloqa_id: ixtSon(so.aloqa_id),
               p_mashina_id: ixtSon(so.mashina_id), p_mashina_nom: matn(so.mashina_nom, 120), p_davlat_raqami: matn(so.davlat_raqami, 30), p_tarif_birlik: so.tarif_birlik,
               p_narx: narx, p_smena_soat: smena, p_qqs_foiz: qqs, p_boshlanish: bosh, p_tugash: tug, p_operation_id: opId(so.operation_id) };
    }
    case 'texnika_kun_yoz': {
      if (!sonmi(so.ijara_id)) return 'ijara_id kerak';
      if (!SANA.test(String(so.sana ?? ''))) return 'sana YYYY-MM-DD bo‘lishi kerak';
      const ochir = so.ochir === true;
      const soat = Number(so.soat);
      if (!ochir && !(Number.isFinite(soat) && soat > 0 && soat <= 24)) return 'Soat 0 dan katta va 24 dan oshmasligi kerak';
      return { p_kompaniya_id, p_ijara_id: son(so.ijara_id), p_sana: String(so.sana), p_soat: ochir ? null : soat, p_izoh: matn(so.izoh, 300),
               p_operation_id: opId(so.operation_id), p_ochir: ochir };
    }
    case 'texnika_kun_imzo': {
      if (!sonmi(so.ijara_id)) return 'ijara_id kerak';
      const sanalar = so.sanalar == null ? null : (Array.isArray(so.sanalar) ? (so.sanalar as unknown[]) : undefined);
      if (sanalar === undefined || (sanalar != null && (sanalar.length > 93 || !sanalar.every((x) => SANA.test(String(x)))))) return 'sanalar: YYYY-MM-DD ro‘yxati (ko‘pi bilan 93)';
      return { p_kompaniya_id, p_ijara_id: son(so.ijara_id), p_sanalar: sanalar };
    }
    case 'texnika_akt_yoz':
      if (!sonmi(so.ijara_id)) return 'ijara_id kerak';
      if (!SANA.test(String(so.oy ?? ''))) return 'oy YYYY-MM-DD bo‘lishi kerak';
      return { p_kompaniya_id, p_ijara_id: son(so.ijara_id), p_oy: String(so.oy) };
    case 'texnika_akt_amal':
      if (!sonmi(so.akt_id)) return 'akt_id kerak';
      // `amal` so'rovda buyruq nomi bilan band: harakat alohida maydonda (ilgari akt hech qachon yuborilmasdi — 400).
      if (!['yubor', 'qabul', 'tuzatish'].includes(String(so.harakat ?? so.amal))) return 'harakat: yubor | qabul | tuzatish';
      return { p_kompaniya_id, p_akt_id: son(so.akt_id), p_amal: String(so.harakat ?? so.amal), p_izoh: matn(so.izoh, 1000) };
    case 'sub_akt_yubor':
      if (!sonmi(so.sub_akt_id)) return 'sub_akt_id kerak';
      return { p_kompaniya_id, p_sub_akt_id: son(so.sub_akt_id), p_izoh: matn(so.izoh, 1000), p_operation_id: opId(so.operation_id) };
    case 'sub_akt_qaytar':
      if (!sonmi(so.sub_akt_id)) return 'sub_akt_id kerak';
      return { p_kompaniya_id, p_sub_akt_id: son(so.sub_akt_id), p_sabab: matn(so.sabab, 500) };
    case 'sub_qaror':
      if (!sonmi(so.taqdim_id) || !['korilmoqda', 'qabul', 'rad', 'tuzatish'].includes(String(so.qaror))) return 'taqdim_id va qaror (korilmoqda/qabul/rad/tuzatish) kerak';
      return { p_kompaniya_id, p_taqdim_id: son(so.taqdim_id), p_qaror: String(so.qaror), p_izoh: matn(so.izoh, 2000) };
    case 'tolov_xabar': {
      if (!sonmi(so.obyekt_id)) return 'obyekt_id kerak';
      const summa = Number(so.summa);
      if (!Number.isFinite(summa) || summa <= 0 || summa >= 1e15) return 'Summa noldan katta bo‘lishi kerak';
      const sana = String(so.sana ?? '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(sana)) return 'sana YYYY-MM-DD bo‘lishi kerak';
      return { p_kompaniya_id, p_obyekt_id: son(so.obyekt_id), p_forma3_id: ixtSon(so.forma3_id), p_summa: summa, p_sana: sana,
               p_hujjat_raqam: matn(so.hujjat_raqam, 60), p_izoh: matn(so.izoh, 1000), p_operation_id: opId(so.operation_id) };
    }
    case 'tolov_xabar_bekor':
      if (!sonmi(so.tolov_id)) return 'tolov_id kerak';
      return { p_kompaniya_id, p_id: son(so.tolov_id) };
    case 'tolov_qaror':
      if (!sonmi(so.tolov_id) || !['tasdiq', 'rad'].includes(String(so.qaror))) return 'tolov_id va qaror (tasdiq/rad) kerak';
      return { p_kompaniya_id, p_id: son(so.tolov_id), p_qaror: String(so.qaror), p_izoh: matn(so.izoh, 1000) };
    case 'tekshiruv_yoz': {
      if (!sonmi(so.obyekt_id)) return 'obyekt_id kerak';
      const ishTuri = matn(so.ish_turi, 80);
      if (!ishTuri || ishTuri.length < 2) return 'Ish turi kerak';
      const sana = so.sana == null || so.sana === '' ? null : String(so.sana);
      if (sana != null && !/^\d{4}-\d{2}-\d{2}$/.test(sana)) return 'sana YYYY-MM-DD bo‘lishi kerak';
      const bandlar = bandlarniTozala(so.bandlar);
      if (typeof bandlar === 'string') return bandlar;
      const kun = so.muddat_kun == null || so.muddat_kun === '' ? null : Number(so.muddat_kun);
      if (kun != null && !(Number.isInteger(kun) && kun >= 1 && kun <= 60)) return 'muddat_kun 1–60 bo‘lishi kerak';
      return { p_kompaniya_id, p_operation_id: opId(so.operation_id), p_id: ixtSon(so.id), p_aloqa_id: ixtSon(so.aloqa_id), p_obyekt_id: son(so.obyekt_id), p_sana: sana,
               p_ish_turi: ishTuri, p_joy: matn(so.joy, 300), p_bandlar: bandlar, p_izoh: matn(so.izoh, 2000), p_yakunla: so.yakunla === true, p_muddat_kun: kun };
    }
    case 'aosr_foto': {
      if (!sonmi(so.aosr_id)) return 'aosr_id kerak';
      const idlar = Array.isArray(so.document_ids) ? (so.document_ids as unknown[]) : [];
      if (idlar.length < 1 || idlar.length > 20 || !idlar.every(sonmi)) return 'document_ids: 1–20 ta musbat son';
      return { p_kompaniya_id, p_aosr_id: son(so.aosr_id), p_document_ids: idlar.map(Number) };
    }
    case 'aosr_remark': {
      if (!sonmi(so.taqdim_id)) return 'taqdim_id kerak';
      const sarlavha = matn(so.sarlavha, 200);
      if (!sarlavha || sarlavha.length < 3) return 'Sarlavha kamida 3 belgi';
      const turi = so.turi == null || so.turi === '' ? 'remark' : String(so.turi);
      if (!['remark', 'predpisaniya'].includes(turi)) return 'turi: remark | predpisaniya';
      const muhimlik = so.muhimlik == null || so.muhimlik === '' ? 'oddiy' : String(so.muhimlik);
      if (!['past', 'oddiy', 'yuqori', 'kritik'].includes(muhimlik)) return 'muhimlik: past | oddiy | yuqori | kritik';
      const muddat = so.muddat == null || so.muddat === '' ? null : String(so.muddat);
      if (muddat != null && !/^\d{4}-\d{2}-\d{2}$/.test(muddat)) return 'muddat YYYY-MM-DD bo‘lishi kerak';
      return { p_kompaniya_id, p_taqdim_id: son(so.taqdim_id), p_turi: turi, p_sarlavha: sarlavha, p_matn: matn(so.matn, 4000), p_muhimlik: muhimlik, p_muddat: muddat, p_operation_id: opId(so.operation_id) };
    }
    case 'aosr_qayta_yubor':
      if (!sonmi(so.aosr_id)) return 'aosr_id kerak';
      return { p_kompaniya_id, p_aosr_id: son(so.aosr_id), p_izoh: matn(so.izoh, 1000), p_operation_id: opId(so.operation_id) };
    case 'loyiha_umumiy':
      return { p_kompaniya_id };
    case 'shartnoma_muddat_yoz': {
      if (!sonmi(so.shartnoma_id)) return 'shartnoma_id kerak';
      // Kalit umuman kelmasa rad etiladi: tushib qolgan `yangi` sanani jimgina o'chirib yubormasin (null — ochiq «sana yo'q»).
      for (const k of ['eski', 'yangi'] as const) if (so[k] !== null && !haqiqiySana(so[k])) return k + ': YYYY-MM-DD yoki null bo‘lishi kerak';
      if (so.asos != null && typeof so.asos !== 'string') return 'asos matn bo‘lishi kerak';
      if (typeof so.asos === 'string' && so.asos.trim().length > 200) return 'asos: ko‘pi bilan 200 belgi';
      if (typeof so.operation_id !== 'string' || !UUID.test(so.operation_id)) return 'operation_id (uuid) kerak';
      return { p_kompaniya_id, p_shartnoma_id: son(so.shartnoma_id), p_eski: so.eski, p_yangi: so.yangi, p_asos: matn(so.asos, 200), p_operation_id: so.operation_id };
    }
    case 'korik_chaqir': {
      if (!sonmi(so.aosr_id)) return 'aosr_id kerak';
      const idlar = Array.isArray(so.aloqa_idlar) ? so.aloqa_idlar : [];
      if (!idlar.length || idlar.length > 5 || !idlar.every(sonmi)) return 'aloqa_idlar: 1 dan 5 tagacha tomon tanlang';
      if (!haqiqiySana(so.sana)) return 'sana YYYY-MM-DD bo‘lishi kerak';
      if (typeof so.operation_id !== 'string' || !UUID.test(so.operation_id)) return 'operation_id (uuid) kerak';
      return { p_kompaniya_id, p_aosr_id: son(so.aosr_id), p_aloqa_ids: idlar.map(Number), p_sana: so.sana, p_joy: matn(so.joy, 200), p_izoh: matn(so.izoh, 1000), p_operation_id: so.operation_id };
    }
    case 'murojaat_bekor':
      if (!sonmi(so.murojaat_id)) return 'murojaat_id kerak';
      return { p_kompaniya_id, p_id: son(so.murojaat_id), p_sabab: matn(so.sabab, 500) };
    case 'ulash': {
      if (!sonmi(so.obyekt_id)) return 'obyekt_id kerak';
      const r = Array.isArray(so.resurslar) ? [...new Set((so.resurslar as unknown[]).map(String))].filter((x) => ULASH_RESURSLARI.includes(x)) : [];
      return { p_kompaniya_id, p_obyekt_id: son(so.obyekt_id), p_resurslar: r, p_kod_xesh: null, p_izoh: matn(so.izoh, 1000) };
    }
    case 'planyorka_saqla': return planyorkaYuki(p_kompaniya_id, so);
    case 'planyorka_yakunla': case 'planyorka_bekor':
      return sonmi(so.id) && sonmi(so.versiya) ? { p_kompaniya_id, p_id: son(so.id), p_kutilgan_versiya: son(so.versiya) } : 'id va versiya kerak';
    default: return 'Amal ochiq emas';
  }
}

/** O'qish bo'limini RPC yukiga aylantiradi. */
export function oqishYuki(bolim: string, q: URLSearchParams): Yuk | string {
  const k = q.get('kompaniya_id');
  if (!sonmi(k)) return 'kompaniya_id kerak';
  const p_kompaniya_id = Number(k);
  switch (bolim) {
    case 'obyektlar': return { p_kompaniya_id, p_obyekt_id: ixtSon(q.get('obyekt_id')), p_ustama: q.get('ustama') === '1' && sonmi(q.get('obyekt_id')) };
    case 'katalog': {
      const tur = q.get('tur');
      const y = q.get('yonalish');
      if (y && !KALIT.test(y)) return 'yonalish noto‘g‘ri';
      if (tur && tur !== 'shaxs' && tur !== 'tashkilot') return 'tur: shaxs | tashkilot';
      const keyin = q.get('keyin');
      return { p_yonalish: y || null, p_hudud: matn(q.get('hudud'), 80), p_matn: matn(q.get('matn'), 80), p_tur: tur || null,
               p_limit: Math.min(ixtSon(q.get('limit')) ?? 20, 50), p_keyin: keyin && /^[0-9]{1,18}$/.test(keyin) ? keyin : null };
    }
    case 'tomon_qidir': {
      const soz = (matn(q.get('soz'), 80) ?? '');
      if (soz.length < 3) return 'Kamida 3 belgi kiriting';
      // chat_idlar klientdan QABUL QILINMAYDI (ism bilan hamma odamni terib chiqish mumkin bo'lardi): ism qidiruvi faqat kontakt va hamkasblar orasida.
      return { p_kompaniya_id, p_soz: soz, p_limit: Math.min(ixtSon(q.get('limit')) ?? 20, 30), p_chat_idlar: [] };
    }
    case 'stir_taklif': {
      const inn = (q.get('inn') ?? '').trim();
      return /^[0-9]{9}$/.test(inn) ? { p_kompaniya_id, p_inn: inn } : 'STIR 9 raqamdan iborat bo‘lishi kerak';
    }
    case 'tomon_profil': return sonmi(q.get('tomon_id')) ? { p_tomon_id: Number(q.get('tomon_id')) } : 'tomon_id kerak';
    case 'hamkorlar': case 'faoliyat': return { p_kompaniya_id };
    case 'aloqalar': case 'resurslar': case 'murojaat_turlari': case 'imzochi_tarix': case 'bugun': return { p_kompaniya_id };
    case 'tolovlar': {
      const y = q.get('yonalish'), h = q.get('holat');
      return { p_kompaniya_id, p_yonalish: y === 'menga' || y === 'mendan' ? y : null, p_holat: h && /^[a-z_]{3,20}$/.test(h) ? h : null, p_limit: ixtSon(q.get('limit')) ?? 100 };
    }
    case 'murojaat': return sonmi(q.get('murojaat_id')) ? { p_kompaniya_id, p_id: Number(q.get('murojaat_id')) } : 'murojaat_id kerak';
    case 'murojaatlar': {
      const y = q.get('yonalish'), h = q.get('holat');
      return { p_kompaniya_id, p_yonalish: y === 'menga' || y === 'mendan' ? y : null, p_holat: h && /^[a-z_]{3,20}$/.test(h) ? h : null, p_aloqa_id: ixtSon(q.get('aloqa_id')), p_limit: ixtSon(q.get('limit')) ?? 100 };
    }
    case 'nazorat_uy': case 'nazorat_sozlama': case 'nazorat_tayinlar': case 'ichki_navbat': return { p_kompaniya_id };
    case 'yol': return q.get('taqdim_id') == null || q.get('taqdim_id') === '' ? { p_kompaniya_id }
      : sonmi(q.get('taqdim_id')) ? { p_kompaniya_id, p_taqdim_id: Number(q.get('taqdim_id')) } : 'taqdim_id noto‘g‘ri';
    case 'nazorat_holat': return sonmi(q.get('taqdim_id')) ? { p_kompaniya_id, p_taqdim_id: Number(q.get('taqdim_id')) } : 'taqdim_id kerak';
    case 'tekshiruvlar': {
      const sana = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
      return { p_kompaniya_id, p_dan: sana(q.get('dan')), p_gacha: sana(q.get('gacha')), p_obyekt_id: ixtSon(q.get('obyekt_id')), p_limit: ixtSon(q.get('limit')) ?? 200 };
    }
    case 'tekshiruv': return sonmi(q.get('tekshiruv_id')) ? { p_kompaniya_id, p_id: Number(q.get('tekshiruv_id')) } : 'tekshiruv_id kerak';
    case 'aosr_korik': return sonmi(q.get('taqdim_id')) ? { p_kompaniya_id, p_taqdim_id: Number(q.get('taqdim_id')) } : 'taqdim_id kerak';
    case 'f2_tekshiruv': return sonmi(q.get('taqdim_id')) || sonmi(q.get('akt_id')) ? { p_kompaniya_id, p_taqdim_id: ixtSon(q.get('taqdim_id')), p_akt_id: ixtSon(q.get('akt_id')) } : 'taqdim_id yoki akt_id kerak';
    case 'aosr_qamrov': return sonmi(q.get('taqdim_id')) || sonmi(q.get('akt_id')) ? { p_kompaniya_id, p_taqdim_id: ixtSon(q.get('taqdim_id')), p_akt_id: ixtSon(q.get('akt_id')) } : 'taqdim_id yoki akt_id kerak';
    case 'eslatmalar': {
      const y = q.get('yonalish'), h = q.get('holat');
      return { p_kompaniya_id, p_yonalish: y === 'menga' || y === 'mendan' ? y : null, p_holat: h && /^[a-z_]{3,20}$/.test(h) ? h : null, p_obyekt_id: ixtSon(q.get('obyekt_id')), p_qator_id: ixtSon(q.get('qator_id')), p_limit: Math.min(ixtSon(q.get('limit')) ?? 100, 200) };
    }
    case 'f2_eslatma_bayroq': return sonmi(q.get('obyekt_id')) || sonmi(q.get('akt_id')) ? { p_kompaniya_id, p_obyekt_id: ixtSon(q.get('obyekt_id')), p_akt_id: ixtSon(q.get('akt_id')) } : 'obyekt_id yoki akt_id kerak';
    case 'aosr_dalil': case 'aosr_remarklar': case 'aosr_chaqiruvlar': return sonmi(q.get('aosr_id')) ? { p_kompaniya_id, p_aosr_id: Number(q.get('aosr_id')) } : 'aosr_id kerak';
    case 'nazorat_aosr_stol': {
      const f = q.get('filtr') || 'kutayotgan';
      if (!['kutayotgan', 'remarkli', 'hammasi', 'lab'].includes(f)) return 'filtr: kutayotgan | remarkli | hammasi | lab';
      return { p_kompaniya_id, p_obyekt_id: ixtSon(q.get('obyekt_id')), p_filtr: f, p_limit: ixtSon(q.get('limit')) ?? 100 };
    }
    case 'aloqa': return sonmi(q.get('aloqa_id')) ? { p_kompaniya_id, p_aloqa_id: Number(q.get('aloqa_id')) } : 'aloqa_id kerak';
    case 'taqdim': return sonmi(q.get('taqdim_id')) ? { p_kompaniya_id, p_taqdim_id: Number(q.get('taqdim_id')) } : 'taqdim_id kerak';
    case 'taqdimlar': {
      const y = q.get('yonalish'), h = q.get('holat');
      return { p_kompaniya_id, p_yonalish: y === 'kelgan' || y === 'yuborilgan' ? y : null, p_holat: h && /^[a-z_]{3,20}$/.test(h) ? h : null,
               p_aloqa_id: ixtSon(q.get('aloqa_id')), p_limit: ixtSon(q.get('limit')) ?? 100 };
    }
    case 'izohlar': return sonmi(q.get('akt_id')) ? { p_kompaniya_id, p_akt_id: Number(q.get('akt_id')), p_aloqa_id: ixtSon(q.get('aloqa_id')), p_limit: ixtSon(q.get('limit')) ?? 500, p_keyin_id: ixtSon(q.get('keyin_id')) ?? 0 } : 'akt_id kerak';
    case 'imzochilar': return sonmi(q.get('obyekt_id')) ? { p_kompaniya_id, p_obyekt_id: Number(q.get('obyekt_id')), p_razdel_id: ixtSon(q.get('razdel_id')) } : 'obyekt_id kerak';
    case 'hajm': case 'nazorat_qabul': case 'sverka': {
      if (!sonmi(q.get('aloqa_id')) || !sonmi(q.get('obyekt_id'))) return 'aloqa_id va obyekt_id kerak';
      const asos = { p_kompaniya_id, p_aloqa_id: Number(q.get('aloqa_id')), p_obyekt_id: Number(q.get('obyekt_id')) };
      return bolim === 'sverka' ? asos : { ...asos, p_limit: Math.min(ixtSon(q.get('limit')) ?? 200, 500), p_offset: ixtSon(q.get('offset')) ?? 0 };
    }
    case 'shartnoma_muddat': return sonmi(q.get('shartnoma_id')) ? { p_kompaniya_id, p_shartnoma_id: Number(q.get('shartnoma_id')) } : 'shartnoma_id kerak';
    case 'moliyachi': return { p_kompaniya_id };
    case 'ulashlar': return sonmi(q.get('obyekt_id')) ? { p_kompaniya_id, p_obyekt_id: Number(q.get('obyekt_id')) } : 'obyekt_id kerak';
    case 'sub_ishlarim': case 'sub_tolov': return { p_kompaniya_id };
    case 'sub_boshqaruv': return sonmi(q.get('obyekt_id')) ? { p_kompaniya_id, p_obyekt_id: Number(q.get('obyekt_id')) } : 'obyekt_id kerak';
    case 'sub_aktlar': return { p_kompaniya_id, p_yonalish: q.get('yonalish') === 'kelgan' ? 'kelgan' : 'yuborilgan' };
    case 'sub_zanjir': return sonmi(q.get('aloqa_id')) ? { p_kompaniya_id, p_aloqa_id: Number(q.get('aloqa_id')) } : 'aloqa_id kerak';
    case 'sub_kun_navbat': return q.get('sub_akt_id') == null || q.get('sub_akt_id') === '' ? { p_kompaniya_id }
      : sonmi(q.get('sub_akt_id')) ? { p_kompaniya_id, p_sub_akt_id: Number(q.get('sub_akt_id')) } : 'sub_akt_id noto‘g‘ri';
    case 'sub_oy_xulosa': {
      const oy = q.get('oy');
      if (oy != null && oy !== '' && !SANA.test(oy)) return 'oy YYYY-MM-DD bo‘lishi kerak';
      return { p_kompaniya_id, p_oy: oy || null, p_obyekt_id: sonmi(q.get('obyekt_id')) ? Number(q.get('obyekt_id')) : null };
    }
    case 'texnika_ijaralar': return q.get('ijara_id') == null || q.get('ijara_id') === '' ? { p_kompaniya_id }
      : sonmi(q.get('ijara_id')) ? { p_kompaniya_id, p_ijara_id: Number(q.get('ijara_id')) } : 'ijara_id noto‘g‘ri';
    case 'sub_qamrovlar': return { p_kompaniya_id };
    case 'sub_qamrov': case 'sub_qamrov_hisob': case 'sub_qamrov_jarayon': case 'sub_qamrov_rekvizit': return sonmi(q.get('qamrov_id')) ? { p_kompaniya_id, p_qamrov_id: Number(q.get('qamrov_id')) } : 'qamrov_id kerak';
    case 'sub_akt': return sonmi(q.get('sub_akt_id')) ? { p_kompaniya_id, p_sub_akt_id: Number(q.get('sub_akt_id')) } : 'sub_akt_id kerak';
    case 'qidir': {
      const inn = (q.get('inn') ?? '').trim();
      return /^[0-9]{9}$/.test(inn) ? { p_kompaniya_id, p_inn: inn } : 'INN 9 raqamdan iborat bo‘lishi kerak';
    }
    case 'planyorkalar': return { p_kompaniya_id, p_obyekt_id: ixtSon(q.get('obyekt_id')), p_limit: Math.min(ixtSon(q.get('limit')) ?? 30, 100), p_keyin_id: ixtSon(q.get('keyin_id')) };
    case 'planyorka': return sonmi(q.get('id')) ? { p_kompaniya_id, p_id: Number(q.get('id')) } : 'id kerak';
    case 'planyorka_tanlov': return sonmi(q.get('obyekt_id')) ? { p_kompaniya_id, p_obyekt_id: Number(q.get('obyekt_id')) } : 'obyekt_id kerak';
    default: return 'Bo‘lim ochiq emas';
  }
}

const JAVOB = { headers: { 'Cache-Control': 'no-store' } };

/* Qidiruv belgisi: «chaqiruvchi shu odamni YAQINDA qidiruvdan topdi» isboti. HMAC(actor, tomon, muddat) — ~10 daqiqa; ketma-ket id bilan so'rov yuborishni to'sadi. */
const BELGI_MUDDATI_MS = 10 * 60 * 1000;
async function hmacHex(kalit: string, matn: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode('tomon-qidiruv:' + kalit), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(matn)));
  return [...s].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function qidiruvBelgisi(kalit: string, actor: number, tomon: number, hozir = Date.now()): Promise<string> {
  const muddat = hozir + BELGI_MUDDATI_MS;
  return `${muddat}.${await hmacHex(kalit, `${actor}:${tomon}:${muddat}`)}`;
}
export async function qidiruvBelgisiTogri(kalit: string, actor: number, tomon: number, belgi: unknown, hozir = Date.now()): Promise<boolean> {
  if (typeof belgi !== 'string') return false;
  const m = /^(\d{10,15})\.([0-9a-f]{64})$/.exec(belgi);
  if (!m || Number(m[1]) < hozir || Number(m[1]) > hozir + BELGI_MUDDATI_MS + 1000) return false;
  const kutilgan = await hmacHex(kalit, `${actor}:${tomon}:${m[1]}`);
  let farq = 0; for (let i = 0; i < 64; i++) farq |= kutilgan.charCodeAt(i) ^ m[2].charCodeAt(i);
  return farq === 0;
}

/** Migratsiya hali qo'llanmagan (PostgREST PGRST202 — funksiya yo'q). */
export function funksiyaYoq(text: string): boolean {
  try { return (JSON.parse(text) as { code?: string }).code === 'PGRST202'; } catch { return false; }
}

/** PostgREST xatosini foydalanuvchiga tushunarli javobga aylantiradi (ichki matn sizdirilmaydi). */
export function xatoJavobi(text: string): { status: number; body: Yuk } {
  let code = ''; let msg = '';
  try { const j = JSON.parse(text) as { code?: string; message?: string }; code = j.code ?? ''; msg = j.message ?? ''; } catch { /* matn emas */ }
  if (/AOSR_LAB_MOS_EMAS/.test(msg)) return { status: 409, body: { ok: false, code: 'AOSR_LAB_MOS_EMAS', error: 'Majburiy sinov natijasi «mos emas» yoki «noma‘lum» — qayta sinovdan mos chiqmaguncha akt tasdiqlanmaydi' } };
  if (/AOSR_LAB_KUTILMOQDA/.test(msg)) return { status: 409, body: { ok: false, code: 'AOSR_LAB_KUTILMOQDA', error: 'Sinov natijasi kutilmoqda — protokol kelmaguncha akt tasdiqlanmaydi' } };
  if (/LAB_SINOV_KUTILMOQDA/.test(msg)) return { status: 409, body: { ok: false, code: 'LAB_SINOV_KUTILMOQDA', error: 'Sinov natijasi kutilmoqda — protokol kelmaguncha АОСР tasdiqqa yuborilmaydi' } };
  if (/LAB_MOS_EMAS/.test(msg)) return { status: 409, body: { ok: false, code: 'LAB_MOS_EMAS', error: 'Majburiy sinov natijasi «mos emas» — qayta sinovdan mos chiqmaguncha АОСР tasdiqqa yuborilmaydi' } };
  if (code === 'P0001' && /^F2_SUMMA_ANIQLANMAGAN\b/.test(msg)) return { status: 409, body: { ok: false, code: 'F2_SUMMA_ANIQLANMAGAN', error: 'Bu F-2 summasi reestrdagi raqamdan farq qiladi. Avval pudratchi to‘g‘ri summani tasdiqlasin, shundan keyin qabul qilinadi' } };
  if (/AOSR_REMARK_OCHIQ/.test(msg)) return { status: 409, body: { ok: false, code: 'AOSR_REMARK_OCHIQ', error: 'Akt bo‘yicha yopilmagan remark bor — avval remarklarni yoping' } };
  if (code === '23514' && /SUB_KUN_QABUL_KERAK/.test(msg)) return { status: 409, body: { ok: false, code: 'SUB_KUN_QABUL_KERAK', error: 'Kunlik yozuvlar PTO tomonidan qabul qilinmagan - avval «Qabul qilinganlardan to‘ldirish»' } };
  if (code === '23514' && /ZANJIR_QABUL_QAROR_KERAK/.test(msg)) return { status: 409, body: { ok: false, code: 'ZANJIR_QABUL_QAROR_KERAK', error: 'Pastki darajadagi subpudratchi aktini qabul qilish qoidasi hali tasdiqlanmagan — akt yuborilgan holatda qoladi' } };
  if (code === '23514' && /ZANJIR_[A-Z_]+/.test(msg)) return { status: 409, body: { ok: false, code: /ZANJIR_[A-Z_]+/.exec(msg)![0], error: 'Subpudrat zanjiri qoidasiga zid: hajm, halqa yoki daraja chegarasi' } };
  const subQulf = /SUB_(QAMROV_QULF|AKT_F2_QULF|AKT_FAQAT_F2|HAJM_ORTIQ)/.exec(msg)?.[0];
  if (subQulf) return { status: 409, body: { ok: false, code: subQulf, error: 'Subpudrat kelishuvi qoidasiga zid' } };
  if (code === '42501' && /DALIL_BEGONA/.test(msg)) return { status: 403, body: { ok: false, code: 'DALIL_BEGONA', error: 'Dalil fayli sizning kompaniyangizniki emas yoki hali saqlanmagan' } };
  if (code === '42501' && /SHARTNOMA_MUDDAT_RUXSAT/.test(msg)) return { status: 403, body: { ok: false, code: 'SHARTNOMA_MUDDAT_RUXSAT', error: 'Shartnoma muddatini ko‘rish yoki o‘zgartirish uchun ruxsatingiz yo‘q' } };
  if (code === '42501') {
    if (/TOMON_ROL_YETARLI_EMAS/.test(msg)) return { status: 403, body: { ok: false, code: 'ROL_YETARLI_EMAS', error: 'Sizning rolingiz bu amal uchun yetarli emas' } };
    return { status: 403, body: { ok: false, code: 'AZO_EMAS', error: 'Siz bu kompaniyaning faol a’zosi emassiz' } };
  }
  if (code === '22023' && /PREDPISANIYA_XATO: .*bir kunlik chegara/.test(msg)) return { status: 409, body: { ok: false, code: 'KUNLIK_CHEK', error: 'Bu hamkorga bugun 100 ta murojaat yuborilgan, shuning uchun tekshiruv yakunlanmadi. Ertaga yakunlang' } };
  if (code === '22023' && /PREDPISANIYA_XATO/.test(msg)) return { status: 409, body: { ok: false, code: 'PREDPISANIYA_XATO', error: 'Predpisaniya yaratilmadi, tekshiruv yakunlanmadi. Qayta urinib koʻring.' } };
  if (code === '22023') return { status: 400, body: { ok: false, error: 'Noto‘g‘ri so‘rov' } };
  return { status: 502, body: { ok: false, error: 'Server xatosi' } };
}

async function rpc(env: Env, nom: string, yuk: Yuk): Promise<Response> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL!) + '/rest/v1/rpc/' + nom, {
    method: 'POST', headers: { apikey: env.SUPABASE_KEY!, Authorization: 'Bearer ' + env.SUPABASE_KEY!, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
  });
  const text = await r.text();
  if (!r.ok && /^t2_sub_(qamrov_|f2_yubor)/.test(nom) && funksiyaYoq(text)) return Response.json({ ok: false, code: 'FUNKSIYA_YOQ' }, JAVOB);
  if (!r.ok && (nom === OQISH.hajm || nom === OQISH.sverka || nom === OQISH.nazorat_qabul || nom === OQISH.shartnoma_muddat || nom === OQISH.moliyachi) && funksiyaYoq(text)) return Response.json({ ok: false, code: 'FUNKSIYA_YOQ' }, JAVOB);
  if (!r.ok && nom.startsWith('t2_planyorka') && funksiyaYoq(text)) return Response.json({ ok: false, code: 'FUNKSIYA_YOQ' }, JAVOB); // sayt migratsiyadan oldin chiqsa: bo'lim «hali yoqilmagan» deydi
  if (!r.ok && nom === OQISH.yol && funksiyaYoq(text)) return Response.json({ ok: false, code: 'FUNKSIYA_YOQ' }, JAVOB); // main bazadan oldin chiqadi: ekran eski ko'rinishda qoladi
  if (!r.ok) { const e = xatoJavobi(text); return Response.json(e.body, { status: e.status, ...JAVOB }); }
  let d: unknown = null;
  try { d = JSON.parse(text); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri javob' }, { status: 502, ...JAVOB }); }
  if (d && typeof d === 'object' && !Array.isArray(d) && typeof (d as { ok?: unknown }).ok === 'boolean') return Response.json(d, JAVOB);
  return Response.json({ ok: true, natija: d }, JAVOB);
}

async function actor(ctx: EventContext<Env, string, unknown>): Promise<number | Response> {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, error: 'Server sozlanmagan' }, { status: 503 });
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return Response.json({ ok: false, error: 'Kirish talab qilinadi' }, { status: 401 });
  if (!Number.isSafeInteger(sess.foydalanuvchi_id) || (sess.foydalanuvchi_id as number) <= 0) return Response.json({ ok: false, error: 'Sessiyada foydalanuvchi yo‘q' }, { status: 401 });
  return sess.foydalanuvchi_id as number;
}

const pulYozadi = (ctx: EventContext<Env, string, unknown>, kid: number): boolean => {
  const s = cachedAuthority(ctx);
  return s?.rol === 'superadmin' || !!s?.permissionsByCompany?.[kid]?.includes('financial.write');
};

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  const u = new URL(ctx.request.url);
  const bolim = u.searchParams.get('bolim') || '';
  const nom = OQISH[bolim];
  if (!nom) return Response.json({ ok: false, error: 'Bo‘lim ochiq emas' }, { status: 400 });
  const yuk = oqishYuki(bolim, u.searchParams);
  if (typeof yuk === 'string') return Response.json({ ok: false, error: yuk }, { status: 400 });
  const javob = await rpc(ctx.env, nom, { p_actor_id: a, ...yuk });
  if (bolim !== 'tomon_qidir' || !javob.ok) return javob;
  // Topilgan har odamga qidiruv belgisi (hamkor so'rovi uchun isbot); tashkilot (ochiq profil) uchun shart emas.
  const d = await javob.json() as { odamlar?: Array<Record<string, unknown>> } & Yuk;
  if (Array.isArray(d.odamlar)) {
    d.odamlar = await Promise.all(d.odamlar.map(async (o) => (typeof o.kompaniya_id === 'number' ? { ...o, qidiruv_belgi: await qidiruvBelgisi(ctx.env.SESSIYA_KALIT, a, o.kompaniya_id) } : o)));
  }
  return Response.json(d, JAVOB);
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  let so: Yuk = {};
  try { so = await ctx.request.json(); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri so‘rov' }, { status: 400 }); }
  const amal = String(so.amal || '');
  let nom = YOZISH[amal];
  if (!nom) return Response.json({ ok: false, error: 'Amal ochiq emas' }, { status: 400 });
  const yuk = yozishYuki(amal, so);
  if (typeof yuk === 'string') return Response.json({ ok: false, error: yuk }, { status: 400 });
  // Foizni faqat shartnoma pulini o'zgartira oladigan odam yozadi (shartnoma kartasi bilan bir xil huquq); vakolat o'qilmagan bo'lsa ham yopiq.
  if (amal === 'sub_qamrov_foiz' && !pulYozadi(ctx, Number(yuk.p_kompaniya_id))) return Response.json({ ok: false, code: 'PUL_YOZISH_YOQ', error: 'Shartnoma foizlarini o‘zgartirishga ruxsatingiz yo‘q' }, { status: 403, ...JAVOB });
  if (amal === 'murojaat_yarat' && 'p_document_ids' in yuk) nom = 't2_tomon_eslatma_yoz_v1';
  // Taklif kodi: ochiq kod bazaga HECH QACHON bormaydi.
  let ochiqKod: string | null = null;
  if (amal === 'taklif' || amal === 'ulash') { ochiqKod = yangiKod(); yuk.p_kod_xesh = await kodXeshi(ochiqKod); }
  if (amal === 'kod_qabul') yuk.p_kod_xesh = await kodXeshi(String(yuk.p_kod_xesh));
  if (amal === 'hamkor_surash') yuk.p_qidiruv_ok = await qidiruvBelgisiTogri(ctx.env.SESSIYA_KALIT, a, Number(yuk.p_qabul_kompaniya_id), so.qidiruv_belgi);
  const javob = await rpc(ctx.env, nom, { p_actor_id: a, ...yuk });
  if ((amal !== 'taklif' && amal !== 'ulash') || !ochiqKod || !javob.ok) return javob;
  const d = await javob.clone().json() as { ok?: boolean; kod_kerak?: boolean; qayta?: boolean } & Yuk;
  // Kod faqat shu chaqiruv uchun yaratilgan va ishlatilgan bo'lsa qaytariladi (qayta chaqiruvda eski kod ko'rsatilmaydi).
  return Response.json(d.ok && d.kod_kerak && !d.qayta ? { ...d, kod: ochiqKod } : d, JAVOB);
};
