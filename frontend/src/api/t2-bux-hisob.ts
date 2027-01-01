/**
 * Buxgalteriya (egasi 2026-11-04) — hisoblar rejasi, o'zgarmas jurnal, avto-provodka, kontragent hisob-kitobi, ОСВ, QQS reyestri, bank/kassa.
 * O'qish: /api/sb `bux_*_v1` (stable; a'zolik + rol + accounting.read). Yozish: /api/sb-yoz `bux_*` (idempotent operation_id; accounting.write/approve RPC ichida).
 * Summalar QQS bilan; null = noma'lum (0 emas); minus ruxsat (storno).
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yozAmali, type AktNatija } from './supabase';
import type { TolovOgohlantirish } from './t2-tomon';
import type { KompaniyaPnlJavob } from '../lib/buxgalteriya/kompaniya-pnl';

export type BuxHisob = { kod: string; nom_uz: string; nom_ru: string; tur: string; kontragent_analitika: boolean; faol: boolean; standart: boolean; tekshirilsin?: boolean };
export type BuxMoslik = { kalit: string; dt_kod: string | null; kt_kod: string | null; qiymat: number | null; izoh: string | null };
export type BuxDavr = { oy: string; holat: 'yopiq' | 'ochiq'; izoh: string | null; yangilandi: string };
export type BuxHolat = {
  ok: true; boshlangan: boolean; hisoblar: BuxHisob[]; moslik: BuxMoslik[]; davrlar: BuxDavr[]; provodka_soni: number; oxirgi_sana: string | null;
};
export type BuxProvodka = {
  id: number; sana: string; dt: string; kt: string; summa: number; kontragent_id: number | null; kontragent: string | null; shartnoma_id: number | null;
  shartnoma_raqam: string | null; obyekt_id: number | null; manba_tur: string; manba_id: number | null; hujjat: string | null; qism: string; tur: 'avto' | 'qolda' | 'storno';
  storno_id: number | null; izoh: string | null;
};
export type BuxJurnal = { ok: true; jami: number; limit: number; qatorlar: BuxProvodka[] };
export type BuxOsvQator = { kod: string; nom_uz: string | null; nom_ru: string | null; tur: string | null; ochilish: number; dt: number; kt: number; yopilish: number };
export type BuxOsv = { ok: true; dan: string; gacha: string; qatorlar: BuxOsvQator[]; jami_dt: number; jami_kt: number; jami_ochilish: number };
export type BuxKontragentQator = {
  kontragent_id: number | null; kontragent: string | null; inn: string | null; kod: string; nom_uz: string | null; nom_ru: string | null;
  ochilish: number; dt: number; kt: number; yopilish: number;
};
export type BuxHujjatQator = {
  sana: string; hisob: string; manba_tur: string; manba_id: number | null; hujjat: string | null; shartnoma_id: number | null; shartnoma_raqam: string | null;
  dt: number; kt: number; izoh: string | null;
};
export type BuxKontragent = {
  ok: true; dan: string; gacha: string; qatorlar: BuxKontragentQator[]; hujjatlar: BuxHujjatQator[] | null;
  kontragent: { id: number; nom: string; inn: string | null } | null; kompaniya: { nom: string | null; inn: string | null } | null;
};
export type BuxNdsQator = { sana: string; hujjat: string | null; manba_tur: string; manba_id: number; kontragent: string | null; inn: string | null; shartnoma_raqam: string | null; asos: number; nds: number; jami: number };
export type BuxNds = { ok: true; dan: string; gacha: string; sotuv: BuxNdsQator[]; xarid: BuxNdsQator[] };
export type BuxTolov = {
  id: number; sana: string; summa: number; tur: string; hujjat_raqam: string | null; izoh: string | null; manba: string | null; shartnoma_id: number; shartnoma_raqam: string;
  asosiy: boolean; kontragent_id: number | null; kontragent: string | null; obyekt_id: number | null; yonalish: 'kirim' | 'chiqim'; provodkada: boolean;
};
export type BuxShartnoma = { id: number; raqam: string; nom: string | null; asosiy: boolean; kontragent_id: number | null; kontragent: string | null; inn: string | null };
export type BuxTolovRoyxat = { ok: true; limit: number; tolovlar: BuxTolov[]; shartnomalar: BuxShartnoma[] };

export type BuxKartochkaQator = {
  id: number; sana: string; korr: string; dt: number; kt: number; saldo: number; kontragent_id: number | null; kontragent: string | null; shartnoma_id: number | null;
  shartnoma_raqam: string | null; manba_tur: string; manba_id: number | null; hujjat: string | null; qism: string; tur: 'avto' | 'qolda' | 'storno'; izoh: string | null;
};
export type BuxKartochka = {
  ok: true; hisob: { kod: string; nom_uz: string; nom_ru: string; tur: string } | null; dan: string; gacha: string; ochilish: number; dt: number; kt: number; yopilish: number;
  jami: number; limit: number; qatorlar: BuxKartochkaQator[];
};
export type BuxSozlama = { ok: true; shablon: string; davr_blok: boolean; tekshirilsin: number; shablonlar: Array<{ shablon: string; qoidalar: number; yoqilgan: number }> };
export type BuxPulQator = {
  obyekt_id: number | null; shartnoma_id: number | null; daromad: number; daromad_qqs: number; xarajat: number;
  xarajat_chel: number; xarajat_mat: number; xarajat_mash: number; xarajat_ob: number; xarajat_sub: number; tannarx: number; davr_xarajat: number;
  tushgan: number; qarz: number; kreditor: number; pul: number;
};
export type BuxPulKorinish = {
  ok: true; manba: 'jurnal'; bor: boolean; qatorlar: BuxPulQator[];
  jami: { daromad: number; xarajat: number; tannarx: number; davr_xarajat: number; tushgan: number; qarz: number; kreditor: number; pul: number };
};
export type BuxHisobotQator = { kod: string; nom_uz: string; nom_ru: string; tur: 'hisob' | 'jami'; hisoblar: string[]; summa: number; tekshirilsin: boolean;
  /** t2_bux_hisobot_v1 (20270204001700) dan: shakl tahriri uchun. Eski javobda yo'q bo'lishi mumkin. */
  tartib?: number; jami_kodlar?: string[]; ishora?: 1 | -1 };
export type BuxHisobot = {
  ok: true; manba: 'jurnal'; forma: 'balans' | 'foyda_zarar'; dan: string | null; gacha: string; oz_xarita: boolean; qatorlar: BuxHisobotQator[];
  xaritalanmagan: string[]; tekshiruv: number | null;
};
export type SaldoQator = { hisob: string; dt?: string | null; kt?: string | null; kontragent_id?: number | null; shartnoma_id?: number | null; obyekt_id?: number | null };
export type SaldoNatija = {
  ok: boolean; dry?: boolean; code?: string; xabar?: string; yozilishi?: number; otkazildi?: number; jami_dt?: number; jami_kt?: number; farq?: number; yozildi?: number;
  xatolar?: Array<{ qator: number; kod: string; hisob?: string }>; error?: string; takror?: boolean;
};
export type TannarxNatija = {
  ok: boolean; dry?: boolean; code?: string; xabar?: string; oy?: string; soni?: number; jami?: number; dt?: string; kt?: string; error?: string; takror?: boolean;
  qatorlar?: Array<{ obyekt_id: number; xarajat: number; daromad: number; avval: number; farq: number }>;
};
export type BuxSverkaQator = { holat: 'mos' | 'sana_farq' | 'summa_farq' | 'faqat_men' | 'faqat_ular'; hujjat: string | null; manba_tur: string | null; manba_id: number | null; a_sana: string | null; a_summa: number | null; b_sana: string | null; b_summa: number | null; farq: number };
export type BuxSverka = {
  ok: true; dan: string; gacha: string; qarshi_kompaniya_id: number; qarshi_nom: string | null; ogohlantirish: string[]; ochilish_men: number; ochilish_ular: number;
  yopilish_men: number; yopilish_ular: number; farq: number; farqli_soni: number; qatorlar: BuxSverkaQator[];
  /** 20270223: yangi server juftlik topilmasa 'tekshirib_bolmadi' beradi (summalar null bo'lishi mumkin). */
  holat?: 'mos' | 'farq' | 'tekshirib_bolmadi';
};
export type BuxSverkaTomonlar = { ok: true; tomonlar: Array<{ kompaniya_id: number; nom: string }> };
export type BankTaklif = { shartnoma_id: number; raqam: string; kontragent: string | null; ball: number; sabab: string[] };
export type BankOylikNomzod = { oylik_id: number; kadr_id: number; oy: string; sof: number; ball: number; sabab: string[] };
export type BankNavbatQator = {
  id: number; sana: string; summa: number; yonalish: 'kirim' | 'chiqim'; hujjat_raqam: string | null; izoh: string | null; inn: string | null; kontragent: string | null;
  takliflar: BankTaklif[]; oylik: BankOylikNomzod[]; aniqlanmagan: boolean;
};
export type BankNavbat = { ok: true; qatorlar: BankNavbatQator[]; jami: { kutmoqda: number; qabul: number } };
/** Asosiy vositalar reestri (0100/0200). null = noma'lum (0 emas); balans_qiymat = boshlang'ich − jurnaldagi yig'ilgan eskirish. */
export type BuxOsUsul = 'togri_chiziqli' | 'kamayuvchi' | 'yoq';
export type BuxOsMuammo = 'qiymat_yoq' | 'sana_yoq' | 'muddat_yoq' | 'obyekt_yoq';
export type BuxOs = {
  id: number; inv_raqam: string; nom: string; hisob_kod: string; eskirish_kod: string; xarajat_kod: string; obyekt_id: number | null;
  boshlangich_qiymat: number | null; qoldiq_qiymat: number; foydalanish_sanasi: string | null; muddat_oy: number | null; usul: BuxOsUsul; koeff: number;
  chiqarilgan_sana: string | null; izoh: string | null; yigilgan: number; balans_qiymat: number | null; muammo: BuxOsMuammo | null;
};
export type BuxOsRoyxat = {
  ok: true; gacha: string; qatorlar: BuxOs[];
  jami: { soni: number; qiymatsiz: number; boshlangich: number | null; yigilgan: number | null; balans: number | null; muammoli: number };
};
export type AmortNatija = {
  ok: boolean; dry?: boolean; code?: string; xabar?: string; error?: string; takror?: boolean; oy?: string; yangi?: number; storno?: number; jami?: number; yozildi?: number;
  yopiq_davr_otkazildi?: number; yopiq_davr_ogohlantirish?: number;
  otkazilgan?: { qiymat_yoq: number; sana_yoq: number; muddat_yoq: number; obyekt_yoq: number; hisob_yoq: number };
  qatorlar?: Array<{ os_id: number; inv_raqam: string | null; oy: string; dt: string; kt: string; obyekt_id: number | null; farq: number; yopiq: boolean }>;
};
export type BuxOsYoz = Partial<Omit<BuxOs, 'yigilgan' | 'balans_qiymat' | 'muammo'>>;
export type KassaKitob = {
  ok: true; kassa_hisob: string; dan: string; gacha: string; ochilish: number; yopilish: number;
  kunlar: Array<{ sana: string; kirim: number; chiqim: number; qoldiq: number }>;
  orderlar: Array<{ id: number; tur: 'kirim' | 'chiqim'; yil: number; raqam: number; sana: string; summa: number; qarshi_hisob: string; asos: string | null; kontragent: string | null; holat: 'faol' | 'bekor' }>;
};
/** Kassa orderi yozishga kerak nomlar (kassir uchun ham): qarz, qoldiq, INN, bank rekviziti yo'q. */
export type KassaRoyxat = {
  ok: true; kassa_hisob: string; hisoblar: Array<{ kod: string; nom_uz: string; nom_ru: string; kontragent_analitika: boolean }>;
  kontragentlar: Array<{ id: number; nom: string }>; xodimlar: string[]; kesildi: boolean;
};
export type BuxFiltr = { qism?: string | null; obyekt_id?: number | null; material?: string | null; qarshi_kompaniya_id?: number | null; forma?: string | null; dan?: string | null; gacha?: string | null; kontragent_id?: number | null; shartnoma_id?: number | null; hisob?: string | null; limit?: number };

async function oqi<T>(soro: string, kompaniyaId: number, f: BuxFiltr = {}): Promise<{ ok: true; natija: T } | { ok: false; error: string }> {
  try {
    const body: Record<string, unknown> = { soro, kompaniya_id: kompaniyaId };
    for (const [k, v] of Object.entries(f)) if (v != null && v !== '') body[k] = v;
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json() as { ok: boolean; natija?: T; error?: string };
    if (!j.ok || !j.natija) return { ok: false, error: j.error || 'Buxgalteriya ma’lumotini o‘qib bo‘lmadi.' };
    return { ok: true, natija: j.natija };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export const buxHolatOl = (k: number) => oqi<BuxHolat>('bux_holat_v1', k);
export const buxJurnalOl = (k: number, f: BuxFiltr) => oqi<BuxJurnal>('bux_jurnal_v1', k, f);
export const buxOsvOl = (k: number, f: BuxFiltr) => oqi<BuxOsv>('bux_osv_v1', k, f);
export const buxKontragentOl = (k: number, f: BuxFiltr) => oqi<BuxKontragent>('bux_kontragent_v1', k, f);
export const buxKartochkaOl = (k: number, f: BuxFiltr) => oqi<BuxKartochka>('bux_kartochka_v1', k, f);
export const buxSozlamaOl = (k: number) => oqi<BuxSozlama>('bux_sozlama_v1', k);
export const buxPulKorinishOl = (k: number, f: BuxFiltr = {}) => oqi<BuxPulKorinish>('bux_pul_korinish_v1', k, f);
export const buxHisobotOl = (k: number, f: BuxFiltr) => oqi<BuxHisobot>('bux_hisobot_v1', k, f);
export const buxSverkaOl = (k: number, f: BuxFiltr) => oqi<BuxSverka>('bux_sverka_v1', k, f);
export const buxSverkaTomonlarOl = (k: number) => oqi<BuxSverkaTomonlar>('bux_sverka_tomonlar_v1', k);
export const buxBankTaklifOl = (k: number, f: BuxFiltr = {}) => oqi<BankNavbat>('bux_bank_taklif_v1', k, f);
export const buxKassaKitobOl = (k: number, f: BuxFiltr) => oqi<KassaKitob>('bux_kassa_kitob_v1', k, f);
export const buxKassaRoyxatOl = (k: number) => oqi<KassaRoyxat>('bux_kassa_royxat_v1', k);
export const buxOsOl = (k: number, f: BuxFiltr = {}) => oqi<BuxOsRoyxat>('bux_os_v1', k, f);
export const buxNdsOl = (k: number, f: BuxFiltr) => oqi<BuxNds>('bux_nds_v1', k, f);
/** MAT sverka (ADR §3.2): A = buxgalteriya MAT, B = ombor prixodi MAT, farq = A − B (faqat ikkala tomon ma'lum bo'lsa; aks holda null + sabablar). */
export type MatHolat = 'mos' | 'a_kop' | 'b_kop' | 'bir_tomon_yoq' | 'narxsiz' | 'malumot_yoq' | 'materialsiz';
export type MatQator = {
  a_summa: number | null; a_soni: number | null; b_summa: number | null; b_soni: number; narxsiz_qator: number;
  farq: number | null; holat: MatHolat; sabablar: string[];
};
export type MatObyektQator = MatQator & { obyekt_id: number | null; nom: string | null };
export type MatMaterialQator = MatQator & { material: string | null; nom: string | null; nomlar: string[] | null; materialsiz: boolean };
export type MatHujjat = {
  tomon: 'A' | 'B'; id: number; sana: string; summa: number | null; manba?: string; hujjat?: string | null;
  nomi?: string; birligi?: string; obyomi?: number; narx?: number | null; narxsiz?: boolean; postavshik?: string | null; turi?: string | null;
  dt?: string; kt?: string; manba_tur?: string; manba_id?: number | null; tur?: string; izoh?: string | null;
};
export type MatSverkaBase = { ok: true; a_manba: 'xarajat' | 'daftar'; dan: string | null; gacha: string | null; jami: number; limit: number };
export type MatSverkaObyektlar = MatSverkaBase & { rejim: 'obyektlar'; qatorlar: MatObyektQator[]; obyektsiz_prixod_soni: number };
export type MatSverkaMateriallar = MatSverkaBase & { rejim: 'materiallar'; obyekt_id: number; obyekt_nom: string | null; qatorlar: MatMaterialQator[]; obyekt_jami: MatQator };
export type MatSverkaHujjatlar = MatSverkaBase & { rejim: 'hujjatlar'; obyekt_id: number; obyekt_nom: string | null; material: string; qatorlar: MatHujjat[]; izoh: string | null };
export type MatSverka = MatSverkaObyektlar | MatSverkaMateriallar | MatSverkaHujjatlar;
/** material: undefined = obyekt darajasi; MATERIALSIZ = «materialsiz» chelak hujjatlari. */
export const MATERIALSIZ = '__materialsiz__';
export const buxMatSverkaOl = (k: number, f: BuxFiltr) => oqi<MatSverka>('bux_mat_sverka_v1', k, f);
/** Obyekt foyda/zarar DAFTARDAN (S4): daromad (9010), 2010 element kesimi, MAT A va B + farq, foyda_A / foyda_B. null = noma'lum (0 emas) + sabab. */
export type PnlElement = { kat: string; summa: number; soni: number };
export type ObyektPnl = {
  ok: true; rejim: 'pnl'; obyekt_id: number; obyekt_nom: string | null; a_manba: 'xarajat' | 'daftar'; dan: string | null; gacha: string | null;
  daromad: { summa: number | null; qqs: number | null; qator_soni: number; sabablar: string[] };
  elementlar: PnlElement[]; xarajat_daftar: number | null;
  boshqa_xarajat: { summa: number | null; soni: number | null };
  ustama: { summa: number | null; soni: number | null; holat: 'taqsimlangan' | 'taqsimlanmagan' };
  mat: { a_summa: number | null; a_soni: number; b_summa: number | null; b_soni: number; narxsiz_qator: number; farq: number | null; holat: MatHolat | null; sabablar: string[] };
  foyda_A: number | null; foyda_B: number | null; foyda_farq: number | null; sabab_A: string[]; sabab_B: string[];
  ustamali: { foyda_A: number | null; foyda_B: number | null; ustama: number | null; sabablar: string[] };
  tannarx_9110: number | null; davr_xarajat: number | null;
  qamrov: { daftar_qator_soni: number; nomalum_element_summa: number | null; nomalum_element_soni: number; narxsiz_prixod_soni: number };
};
export type ObyektPnlHujjat = { id: number; sana: string; dt: string; kt: string; manba_tur: string; manba_id: number | null; tur: string; summa: number; hujjat: string | null };
export type ObyektPnlHujjatlar = { ok: true; rejim: 'hujjatlar'; obyekt_id: number; obyekt_nom: string | null; qism: string; dan: string | null; gacha: string | null; jami: number; limit: number; qatorlar: ObyektPnlHujjat[] };
export const buxObyektPnlOl = (k: number, f: BuxFiltr) => oqi<ObyektPnl | ObyektPnlHujjatlar>('bux_obyekt_pnl_v1', k, f);
/**
 * Kompaniya foyda/zarar + F-3/F-2 tenglik (S4b): KESHLI o'qish /api/kesh (POST -> t2_kesh_bux_pnl_v1; og'ir hisob bir marta, fon yangilaydi).
 * Javob: tayyor natija | {hisoblanmoqda:true} (UI ~30 s da qayta so'raydi) | eskirgan:true (eski natija + fon yangilamoqda).
 */
export async function buxKompaniyaPnlOl(k: number, f: { dan?: string | null; gacha?: string | null; obyektIds?: number[] } = {}): Promise<{ ok: true; natija: KompaniyaPnlJavob } | { ok: false; error: string }> {
  try {
    const body: Record<string, unknown> = { rpc: 't2_kesh_bux_pnl_v1', kompaniya_id: k };
    if (f.dan) body.dan = f.dan;
    if (f.gacha) body.gacha = f.gacha;
    if (f.obyektIds?.length) body.obyekt_ids = f.obyektIds;
    const r = await vaqtliOqish('/api/kesh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json() as { ok: boolean; natija?: (KompaniyaPnlJavob & { code?: string }) | null; error?: string };
    if (!j.ok || !j.natija) return { ok: false, error: j.error || 'Kompaniya foydasini o‘qib bo‘lmadi.' };
    if ((j.natija as { ok?: boolean }).ok !== true) return { ok: false, error: buxXato({ code: (j.natija as { code?: string }).code }) };
    return { ok: true, natija: j.natija };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}
export const buxMatManba =(kompaniyaId: number, manba: 'xarajat' | 'daftar', operationId: string): Promise<AktNatija & { code?: string; xabar?: string; mat_manba_a?: string }> =>
  yozAmali({ amal: 'bux_mat_manba_v1', kompaniya_id: kompaniyaId, manba, operation_id: operationId });
/** M-29 narxli sarf (S2): qoida holati + narxsiz sarf (baho topilmagan -> 2010 ga tushmaydi, null != 0). */
export type M29Qoida = { yoqilgan: boolean; sabab: string | null; ogohlantirish: string[]; dt_kod: string | null; kt_kod: string | null };
export type M29NarxsizQator = { harakat_id: number; hujjat_id: number; davr: string; sana: string; obyekt_id: number; obyekt_nom: string | null; nomi: string; material: string | null; birligi: string | null; obyomi: number };
export type M29Narxsiz = {
  ok: true; qoida: M29Qoida; limit: number; narxsiz: M29NarxsizQator[];
  jami: { m29_qator: number; narxli_qator: number; ortacha_narxli_qator: number; narxli_summa: number | null; narxsiz_qator: number };
};
export const buxM29NarxsizOl = (k: number, f: BuxFiltr = {}) => oqi<M29Narxsiz>('bux_m29_narxsiz_v1', k, f);
export const buxTolovOl = (k: number, f: BuxFiltr) => oqi<BuxTolovRoyxat>('bux_tolov_v1', k, f);
/** 6010 ochiq qarzlari muddati bo'yicha; `hafta_summa` — muddati 7 kun ichida (o'tganlari ham). Server funksiyasi yo'q bo'lsa ok: false. */
export type BuxTolovQarz = { provodka_id: number; manba_tur: string; kontragent: string | null; sana: string; muddat: string | null; summa: number; hafta: boolean };
export type BuxTolovMuddat = { muddatli_soni: number; muddatsiz_soni: number; hafta_summa: number | null; royxat?: BuxTolovQarz[] };
export const buxTolovMuddatOl = (k: number, gacha: string) => oqi<BuxTolovMuddat>('bux_tolov_muddat_v1', k, { gacha });
export type BuxTopilmaYopiq = { kalit: string; imzo: string; sabab: string; kim: string | null; vaqt: string };
export const buxTopilmaYopiqOl = (k: number) => oqi<{ qatorlar: BuxTopilmaYopiq[] }>('bux_topilma_yopish_ol_v1', k, {});

type YozNatija = AktNatija & { code?: string; xabar?: string };
export type AvtoNatija = YozNatija & {
  dry?: boolean; yangi?: number; storno?: number; yopiq_davr_ogohlantirish?: number; yopiq_davr_otkazildi?: number; xarajat_kategoriyasiz?: number; oylar?: string[]; f3_summasiz?: number; asos_summasiz?: number;
};

export const buxHisobotSaqla = (p: { kompaniyaId: number; forma: 'balans' | 'foyda_zarar'; qatorlar: Array<Record<string, unknown>>; operationId: string }): Promise<YozNatija> =>
  yozAmali({ amal: 'bux_hisobot_saqla_v1', kompaniya_id: p.kompaniyaId, forma: p.forma, qatorlar: p.qatorlar, operation_id: p.operationId });
export const buxBoshlash = (kompaniyaId: number, operationId: string): Promise<YozNatija> =>
  yozAmali({ amal: 'bux_boshlash_v1', kompaniya_id: kompaniyaId, operation_id: operationId });
export const buxHisobSaqla = (p: { kompaniyaId: number; kod: string; nomUz: string; nomRu: string; tur: string; kontragentAnalitika: boolean; faol: boolean; operationId: string }): Promise<YozNatija> =>
  yozAmali({ amal: 'bux_hisob_saqla_v1', kompaniya_id: p.kompaniyaId, kod: p.kod, nom_uz: p.nomUz, nom_ru: p.nomRu, tur: p.tur, kontragent_analitika: p.kontragentAnalitika, faol: p.faol, operation_id: p.operationId });
export const buxMoslikSaqla = (p: { kompaniyaId: number; kalit: string; dtKod: string | null; ktKod: string | null; qiymat: number | null; operationId: string }): Promise<YozNatija> =>
  yozAmali({ amal: 'bux_moslik_saqla_v1', kompaniya_id: p.kompaniyaId, kalit: p.kalit, dt_kod: p.dtKod, kt_kod: p.ktKod, qiymat: p.qiymat, operation_id: p.operationId });
export const buxAvto = (kompaniyaId: number, dry: boolean, operationId: string): Promise<AvtoNatija> =>
  yozAmali({ amal: 'bux_avto_v1', kompaniya_id: kompaniyaId, dry, operation_id: operationId }) as Promise<AvtoNatija>;
export const buxQolda = (p: { kompaniyaId: number; sana: string; dtKod: string; ktKod: string; summa: number; kontragentId?: number | null; shartnomaId?: number | null; obyektId?: number | null; izoh?: string | null; operationId: string; tasdiq?: boolean }): Promise<YozNatija & { id?: number; yopiq_davr_ogohlantirish?: boolean }> =>
  yozAmali({ amal: 'bux_qolda_v1', kompaniya_id: p.kompaniyaId, sana: p.sana, dt_kod: p.dtKod, kt_kod: p.ktKod, summa: p.summa, kontragent_id: p.kontragentId ?? null,
    shartnoma_id: p.shartnomaId ?? null, obyekt_id: p.obyektId ?? null, izoh: p.izoh ?? null, operation_id: p.operationId, ...(p.tasdiq ? { tasdiq: true } : {}) });
export const buxTolovMuddatYoz = (p: { kompaniyaId: number; provodkaId: number; muddat: string | null; operationId: string }): Promise<YozNatija> =>
  yozAmali({ amal: 'bux_tolov_muddat_yoz_v1', kompaniya_id: p.kompaniyaId, provodka_id: p.provodkaId, muddat: p.muddat, operation_id: p.operationId });
/** sabab: null — qaytarish. */
export const buxTopilmaYopish = (p: { kompaniyaId: number; kalit: string; imzo: string; sabab: string | null; operationId: string }): Promise<YozNatija> =>
  yozAmali({ amal: 'bux_topilma_yopish_v1', kompaniya_id: p.kompaniyaId, kalit: p.kalit, imzo: p.imzo, sabab: p.sabab, operation_id: p.operationId });
export const buxStorno = (p: { kompaniyaId: number; provodkaId: number; izoh?: string | null; operationId: string }): Promise<YozNatija> =>
  yozAmali({ amal: 'bux_storno_v1', kompaniya_id: p.kompaniyaId, provodka_id: p.provodkaId, izoh: p.izoh ?? null, operation_id: p.operationId });
export const buxDavr = (p: { kompaniyaId: number; oy: string; amal: 'yop' | 'och'; tasdiq: boolean; izoh?: string | null; operationId: string }): Promise<YozNatija & { ogohlantirishlar?: Array<{ kod: string; xabar: string }> }> =>
  yozAmali({ amal: 'bux_davr_v1', kompaniya_id: p.kompaniyaId, oy: p.oy, davr_amal: p.amal, tasdiq: p.tasdiq, izoh: p.izoh ?? null, operation_id: p.operationId });

export const buxShablonTanla = (kompaniyaId: number, shablon: string, operationId: string): Promise<YozNatija & { moslik_qoshildi?: number }> =>
  yozAmali({ amal: 'bux_shablon_tanla_v1', kompaniya_id: kompaniyaId, shablon, operation_id: operationId });
export const buxDavrBlok = (kompaniyaId: number, blok: boolean, operationId: string): Promise<YozNatija> =>
  yozAmali({ amal: 'bux_davr_blok_v1', kompaniya_id: kompaniyaId, blok, operation_id: operationId });
export const buxHisobTasdiq = (kompaniyaId: number, kodlar: string[], operationId: string): Promise<YozNatija & { tasdiqlandi?: number }> =>
  yozAmali({ amal: 'bux_hisob_tasdiq_v1', kompaniya_id: kompaniyaId, kodlar, operation_id: operationId });

export const buxSaldoImport = (p: { kompaniyaId: number; sana: string; qarshi: string; qatorlar: ReadonlyArray<SaldoQator>; dry: boolean; operationId: string }): Promise<SaldoNatija> =>
  yozAmali({ amal: 'bux_saldo_import_v1', kompaniya_id: p.kompaniyaId, sana: p.sana, qarshi: p.qarshi, qatorlar: p.qatorlar, dry: p.dry, operation_id: p.operationId }) as unknown as Promise<SaldoNatija>;
export const buxSaldoBekor = (kompaniyaId: number, operationId: string): Promise<YozNatija & { storno?: number }> =>
  yozAmali({ amal: 'bux_saldo_bekor_v1', kompaniya_id: kompaniyaId, operation_id: operationId });
export const buxTannarx = (p: { kompaniyaId: number; oy: string; amal: 'yop' | 'bekor'; dry: boolean; operationId: string }): Promise<TannarxNatija> =>
  yozAmali({ amal: 'bux_tannarx_v1', kompaniya_id: p.kompaniyaId, oy: p.oy, tannarx_amal: p.amal, dry: p.dry, operation_id: p.operationId }) as unknown as Promise<TannarxNatija>;
/** Ustama (2510) taqsimoti va ulushli tannarx (ADR §2.6, S3): ko'rik (dry) -> tasdiqlash. null = noma'lum (sabab bilan), 0 emas. */
export type UstamaQoida = { yoqilgan: boolean; sabab: string | null; dt_kod: string | null; kt_kod: string | null; qoldiq_dt_kod: string | null; ulush: number | null; baza: 1 | 2 | null };
export type UstamaHolat = { ok: true; qoida: UstamaQoida; tannarx: { yoqilgan: boolean; dt_kod: string | null; kt_kod: string | null }; nak_soni: number };
export const buxUstamaHolatOl = (k: number) => oqi<UstamaHolat>('bux_ustama_holat_v1', k);
export type UstamaQatorR = { obyekt_id: number; baza: number | null; summa: number | null; avval: number | null; farq: number };
export type UstamaOy = {
  oy: string; holat: 'ko_rik' | 'yozildi' | 'ozgarish_yoq' | 'yopiq_otkazildi' | 'yopiq_ogohlantirish' | 'baza_yoq' | 'ustama_yoq' | 'pool_musbat_emas';
  sabab: string | null; pool: number | null; baza: number | null; taqsimot: number | null; qoldiq: number | null; farq_soni: number; qatorlar?: UstamaQatorR[];
};
export type UstamaNatija = {
  ok: boolean; dry?: boolean; code?: string; sabab?: string; xabar?: string; error?: string; takror?: boolean;
  oylar?: UstamaOy[]; yozildi?: number; yopiq_otkazildi?: number; yopiq_ogohlantirish?: number; taqsimot_farq?: number; baza_turi?: 1 | 2; ulush?: number;
};
export type UlushliQator = { obyekt_id: number; xarajat: number; daromad: number; f2: number | null; ulush: number | null; summa: number | null; avval: number; farq: number | null; sabab: string | null };
export type UlushliOy = { oy: string; holat: 'ko_rik' | 'yozildi' | 'ozgarish_yoq' | 'yopiq_otkazildi' | 'yopiq_ogohlantirish'; farq_soni: number; baza_yoq_soni: number; qatorlar?: UlushliQator[] };
export type UlushliNatija = {
  ok: boolean; dry?: boolean; code?: string; xabar?: string; error?: string; takror?: boolean;
  oylar?: UlushliOy[]; yozildi?: number; yopiq_otkazildi?: number; yopiq_ogohlantirish?: number; tannarx_farq?: number; dt?: string; kt?: string;
};
export const buxUstamaTaqsimot = (p: { kompaniyaId: number; dan: string; gacha: string | null; baza: 1 | 2 | null; dry: boolean; operationId: string }): Promise<UstamaNatija> =>
  yozAmali({ amal: 'bux_ustama_taqsimot_v1', kompaniya_id: p.kompaniyaId, dan: p.dan, gacha: p.gacha, baza: p.baza, dry: p.dry, operation_id: p.operationId }) as unknown as Promise<UstamaNatija>;
export const buxTannarxUlushli = (p: { kompaniyaId: number; dan: string; gacha: string | null; dry: boolean; operationId: string }): Promise<UlushliNatija> =>
  yozAmali({ amal: 'bux_tannarx_ulushli_v1', kompaniya_id: p.kompaniyaId, dan: p.dan, gacha: p.gacha, dry: p.dry, operation_id: p.operationId }) as unknown as Promise<UlushliNatija>;
export type BankYuklash = { kalit: string; sana: string; summa: string; yonalish: 'kirim' | 'chiqim'; hujjat_raqam?: string | null; izoh?: string | null; inn?: string | null; kontragent?: string | null };
export const buxBankYuklash = (kompaniyaId: number, qatorlar: ReadonlyArray<BankYuklash>, operationId: string): Promise<YozNatija & { yangi?: number; takror?: number; xato?: number }> =>
  yozAmali({ amal: 'bux_bank_yuklash_v1', kompaniya_id: kompaniyaId, qatorlar, operation_id: operationId }) as unknown as Promise<YozNatija & { yangi?: number; takror?: number; xato?: number }>;
export const buxBankQabul = (p: { kompaniyaId: number; qatorId: number; shartnomaId?: number | null; oylikId?: number | null; operationId: string }): Promise<YozNatija & { takror?: boolean; ogohlantirish?: TolovOgohlantirish }> =>
  yozAmali({ amal: 'bux_bank_qabul_v1', kompaniya_id: p.kompaniyaId, qator_id: p.qatorId, shartnoma_id: p.shartnomaId ?? null, oylik_id: p.oylikId ?? null, operation_id: p.operationId });
export const buxKassaYoz = (p: { kompaniyaId: number; tur: 'kirim' | 'chiqim'; sana: string; summa: number; qarshi: string; kontragentId?: number | null; shartnomaId?: number | null; obyektId?: number | null; asos?: string | null; operationId: string; tasdiq?: boolean }): Promise<YozNatija & { id?: number; yil?: number; raqam?: number; manfiy_qoldiq?: boolean }> =>
  yozAmali({ amal: 'bux_kassa_yoz_v1', kompaniya_id: p.kompaniyaId, tur: p.tur, sana: p.sana, summa: p.summa, qarshi: p.qarshi, kontragent_id: p.kontragentId ?? null, shartnoma_id: p.shartnomaId ?? null, obyekt_id: p.obyektId ?? null, asos: p.asos ?? null, operation_id: p.operationId, ...(p.tasdiq ? { tasdiq: true } : {}) });
export const buxKassaBekor = (kompaniyaId: number, orderId: number, operationId: string): Promise<YozNatija> =>
  yozAmali({ amal: 'bux_kassa_bekor_v1', kompaniya_id: kompaniyaId, order_id: orderId, operation_id: operationId });
export type BankYuk = { kalit: string; sana: string; summa: number; yonalish: 'kirim' | 'chiqim'; shartnoma_id: number; hujjat_raqam?: string | null; izoh?: string | null };
export const buxBankImport = (p: { kompaniyaId: number; qatorlar: ReadonlyArray<BankYuk>; operationId: string }): Promise<Omit<YozNatija, 'takror'> & { yangi?: number; takror?: number; xato?: number }> =>
  yozAmali({ amal: 'bux_bank_import_v1', kompaniya_id: p.kompaniyaId, qatorlar: p.qatorlar, operation_id: p.operationId }) as unknown as Promise<Omit<YozNatija, 'takror'> & { yangi?: number; takror?: number; xato?: number }>;

export const buxOsSaqla = (p: { kompaniyaId: number; amal: 'saqla' | 'chiqar' | 'ochir'; os: BuxOsYoz; operationId: string }): Promise<YozNatija & { id?: number }> =>
  yozAmali({ amal: 'bux_os_saqla_v1', kompaniya_id: p.kompaniyaId, os_amal: p.amal, os: p.os, operation_id: p.operationId });
export const buxAmortYurgiz = (p: { kompaniyaId: number; oy: string; dry: boolean; operationId: string }): Promise<AmortNatija> =>
  yozAmali({ amal: 'bux_amort_yurgiz_v1', kompaniya_id: p.kompaniyaId, oy: p.oy, dry: p.dry, operation_id: p.operationId }) as unknown as Promise<AmortNatija>;

/** Xato kodini oddiy so'zga aylantiradi. */
export function buxXato(r: { error?: string; xabar?: string; code?: string } | null | undefined): string {
  const m = `${r?.code ?? ''} ${r?.error ?? ''} ${r?.xabar ?? ''}`;
  if (/PERMISSION_DENIED|insufficient_privilege/i.test(m)) return 'Bu amal uchun buxgalteriya ruxsati kerak.';
  if (/SANA_CHEGARA/.test(m)) return 'Kassir bugun va oxirgi 3 kun uchun yozadi. Boshqa sanani buxgalter yozadi.';
  if (/BOSHLANMAGAN/.test(m)) return 'Avval hisoblar rejasini yarating («Boshlash»).';
  if (/HISOB_NOTOGRI/.test(m)) return 'Hisob kodi noto‘g‘ri yoki faol emas (Debet va Kredit har xil bo‘lishi kerak).';
  if (/HISOB_MOSLIKDA/.test(m)) return 'Bu hisob avto-provodka qoidasida ishlatiladi — avval qoidani o‘zgartiring.';
  if (/AVTO_STORNO_MUMKIN_EMAS/.test(m)) return 'Avtomatik provodka hujjat orqali o‘zgaradi: hujjatni tuzating, keyin «Hujjatlardan yangilash».';
  if (/ALLAQACHON_STORNO/.test(m)) return 'Bu provodka allaqachon storno qilingan.';
  if (/BUX_DAVR_YOPIQ/.test(m)) return 'Bu oy yopilgan: provodka yozilmaydi. Davrni qayta oching yoki keyingi oyga yozing.';
  if (/SHABLON_YOQ/.test(m)) return 'Bunday qoida shabloni yo‘q.';
  if (/HISOB_KERAK/.test(m)) return 'Kartochka uchun hisobni tanlang.';
  if (/ALOQA_YOQ/.test(m)) return 'Bu kompaniya bilan faol aloqa yo‘q: avval «Tomonlar» orqali bog‘laning.';
  if (/QARSHI_TOMON_KERAK/.test(m)) return 'Qarshi tomonni tanlang.';
  if (/YONALISH_MOS_EMAS/.test(m)) return 'Qator yo‘nalishi (kirim/chiqim) shartnoma turiga mos emas.';
  if (/OYLIK_TOLANGAN|OYLIK_MOS_EMAS/.test(m)) return 'Bu oylik allaqachon to‘langan yoki summa mos emas.';
  if (/ESF_XAVF_INVALID|ESF_HOLAT_INVALID/.test(m)) return 'ESF holati yoki xavf darajasi noto‘g‘ri.';
  if (/ESF_HOLAT_KERAK/.test(m)) return 'ESF raqami, sanasi yoki xavfi uchun avval ESF holatini tanlang.';
  if (/ASOS_TURI_NOTOGRI|ASOS_YOQ/.test(m)) return 'Bu hujjat uchun ESF yozib bo‘lmaydi (faqat yetkazib berish va bajarilgan ish hujjatlari).';
  if (/OPERATION_ID_BAND/.test(m)) return 'Bu so‘rov boshqa yozuvga tegishli. Oynani yopib, orderni qayta kiriting.';
  if (/KASSA_MAYDON/.test(m)) return 'Kassa order: tur, sana va summa (0 dan katta) kerak.';
  if (/MUVOZANAT_YOQ/.test(m)) return 'Jami Debet jami Kreditga teng emas.';
  if (/SALDO_ALLAQACHON/.test(m)) return 'Boshlang‘ich qoldiq allaqachon yozilgan. Avval uni bekor qiling.';
  if (/KEYINGI_OY_BOR/.test(m)) return 'Keyingi oyga tannarx yozilgan: avval o‘sha oyni bekor qiling.';
  if (/QOIDA_OCHIRILGAN|QARSHI_HISOB_YOQ/.test(m)) return 'Kerakli qoida yoki qarshi hisob yo‘q yoki o‘chirilgan.';
  if (/OS_INV_TAKROR/.test(m)) return 'Bu inventar raqami allaqachon bor.';
  if (/OS_NOM_INV/.test(m)) return 'Inventar raqami va nomi kerak.';
  if (/OS_QIYMAT_NOTOGRI/.test(m)) return 'Qiymat noto‘g‘ri: boshlang‘ich qiymat 0 dan katta, tugatish qiymati undan kichik bo‘lishi kerak.';
  if (/OS_MUDDAT/.test(m)) return 'Foydali muddat 1–600 oy bo‘lishi kerak.';
  if (/OS_SANA/.test(m)) return 'Sana noto‘g‘ri (chiqarish sanasi foydalanishga berilgandan oldin bo‘lmasin).';
  if (/OS_USUL_HISOB/.test(m)) return 'Usul yoki hisob kodi noto‘g‘ri (0100/0200 turkumi, Debet 2010/2510/9420).';
  if (/OS_AMORTIZATSIYA_BOR/.test(m)) return 'Amortizatsiya yozilgan vositani o‘chirib bo‘lmaydi: chiqarish sanasini belgilang.';
  if (/OS_YOQ/.test(m)) return 'Asosiy vosita topilmadi.';
  if (/OBYEKT_YOQ/.test(m)) return 'Obyekt shu kompaniyada topilmadi.';
  if (/AMORT_KELAJAK/.test(m)) return 'Kelajak oylar uchun amortizatsiya yozilmaydi.';
  if (/DAVR_NOTOGRI|BAZA_NOTOGRI/.test(m)) return 'Oy oralig‘i yoki baza noto‘g‘ri.';
  if (/SANA_SUMMA/.test(m)) return 'Sana va summa (0 emas) kiritilishi kerak.';
  if (/KALIT_YOQ|QIYMAT_0_100/.test(m)) return 'Qoida qiymati noto‘g‘ri.';
  return r?.xabar || r?.error || r?.code || 'Saqlab bo‘lmadi.';
}

/* S7 (QQS/ESF holati). Didox/Soliq integratsiyasi YO'Q: xavf darajasi va to'lov sanasi qo'lda kiritiladi; didox-webhook (hozir 501) kelajakda shu amalni chaqiradi. */
export type QqsHolat = 'tan_olingan' | 'tolov_kutilmoqda' | 'xavf_nomalum' | 'esf_kutilmoqda' | 'esf_rad' | 'esf_yoq' | 'qqs_yoq';
export type EsfXavf = 'past' | 'orta' | 'yuqori';
export type EsfHolat = 'kutilmoqda' | 'qabul' | 'rad';
export type QqsJamiQator = { soni: number; nds: number };
export type QqsHolatQator = {
  yon: 'sotuv' | 'xarid'; sana: string; hujjat: string | null; manba_tur: string; manba_id: number; kontragent: string | null; inn: string | null;
  asos: number; nds: number; qqs_holat: string; esf_raqam: string | null; esf_sana: string | null; esf_xavf: EsfXavf | null; esf_holat: string | null; tolangan_sana: string | null;
};
export type BuxQqsHolat = {
  ok: true; dan: string; gacha: string; xarid_jami: Partial<Record<QqsHolat, QqsJamiQator>>; sotuv_jami: Record<string, QqsJamiQator>;
  xarid_nds_reyestr: number; sotuv_nds_reyestr: number; summasiz_asos: number; qatorlar: QqsHolatQator[];
};
export const buxQqsHolatOl = (k: number, f: BuxFiltr) => oqi<BuxQqsHolat>('bux_qqs_holat_v1', k, f);
export const buxQqsEsfYoz = (p: { kompaniyaId: number; qarzAsosId: number; esfRaqam: string | null; esfSana: string | null; esfXavf: EsfXavf | null; esfHolat: EsfHolat | null; tolanganSana: string | null; operationId: string }): Promise<YozNatija> =>
  yozAmali({ amal: 'bux_qqs_esf_yoz_v1', kompaniya_id: p.kompaniyaId, qarz_asos_id: p.qarzAsosId, esf_raqam: p.esfRaqam, esf_sana: p.esfSana, esf_xavf: p.esfXavf, esf_holat: p.esfHolat,
    tolangan_sana: p.tolanganSana, operation_id: p.operationId });
