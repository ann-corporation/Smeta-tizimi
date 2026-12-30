/**
 * t2-loyihachi.ts — loyihachi / mualliflik nazorati klienti (chizma reyestri, revizyalar, smeta o'zgarish takliflari, «Bugun»).
 * Shlyuz: /api/loyihachi. Hamma ruxsat serverda (design.*, document.write, a'zolik, aloqa/taqdim); bu fayl faqat so'rov yuboradi.
 * RFI (savol) va mualliflik remarki — mavjud murojaat oqimi (`api/t2-tomon.ts`: turi `savol` / `mualliflik_remark`).
 */
import { yangiOperationId } from './supabase';
import type { ChizmaBosqich, TaqdimHolatiK } from '../lib/loyihachi/chizma-yadro';
import { javobsizSavollar, royxatniTekshir } from '../lib/loyihachi/chizma-davom';
import { murojaatlarOl, type MurojaatQisqa } from './t2-tomon';

export type RevizyaKorinishi = {
  id: number; revizya: number; holat: 'qoralama' | 'ruxsat' | 'bekor';
  ozgarish_izohi: string | null; taasir_izoh: string | null; document_id: number | null; fayl: string | null; ruxsat_vaqti: string | null;
  taqdim_id: number | null; taqdim_holat: TaqdimHolatiK | null; qaror_izoh: string | null; qaror_vaqti: string | null;
  taklif_soni: number; taklif_yangi: number;
  /** 20270221100000 dan keyin; eski serverda yo'q. Qabul qiluvchiga: ruxsat so'ralgan / tasdiqlangan nusxa. */
  ruxsat_kerak?: boolean; ishga_ruxsat?: IshgaRuxsat | null;
  /** Egasiga: buyurtmachi orqali yuborilgan revizyaning zanjiri. */
  zanjir?: Zanjir | null;
};
export type IshgaRuxsat = { kompaniya_nom: string | null; kim: string | null; vaqt: string | null; taqdim_id: number };
export type Zanjir = {
  buyurtmachi_nom: string | null; holat: TaqdimHolatiK; vaqt: string | null; kim: string | null; izoh: string | null;
  pudratchilar: Array<{ nom: string | null; holat: TaqdimHolatiK | null }>;
};
export type Buyurtmachi = { aloqa_id: number; nom: string | null; bogliq: boolean };
export type ToplamKorinishi = {
  id: number; bosqich: ChizmaBosqich; marka: string; varaq: string; nom: string | null; obyekt_id: number; obyekt_nom: string | null; aloqa_id: number;
  egasi: boolean; egasi_nom: string | null; boglanish_soni: number; revizyalar: RevizyaKorinishi[];
};
export type Taklif = {
  id: number; tur: 'qoshimcha' | 'zamena' | 'olib_tashlash' | 'hajm'; nom: string; birlik: string | null; hajm: number | null; izoh: string | null;
  holat: 'yangi' | 'ozgarishga' | 'rad'; pto_izoh: string | null; ozgarish_id: number | null;
};
export type Boglanish = {
  id: number; toplam_id: number; bosqich: ChizmaBosqich; marka: string; varaq: string; ishlatilgan: number; joriy: number | null;
  qator_id: number | null; qator_nom: string | null; qator_kod: string | null; aosr_id: number | null; aosr_raqam: string | null; aosr_loyiha_hujjati: string | null;
};
export type BugunSanoq = {
  qoralama_revizya: number; qaror_kutmoqda: number; tuzatish_soralgan: number; savol_menga: number; savol_kechikkan: number;
  remark_ochiq: number; remark_yopishga: number; remark_kechikkan: number; taklif_kutmoqda: number;
  kelgan_yangi: number; eskirgan_boglanish: number; taklif_yangi_menga: number;
};

export type LoyihaJavob<T> = { ok: true; natija: T } | { ok: false; error: string; code?: string };
/** UI «bajar» yordamchisi uchun: har qanday yozuv amali natijasi. */
export type YozishFn = () => Promise<LoyihaJavob<unknown>>;
/** Amalni bajarib, natijani (xato yoki xabar) ko'rsatuvchi yordamchi. */
export type BajarFn = (f: YozishFn, xabar: string) => Promise<void>;
type Xom = { ok?: boolean; error?: string; code?: string } & Record<string, unknown>;

async function chaqir(url: string, init?: RequestInit): Promise<Xom> {
  try {
    const r = await fetch(url, init);
    const matn = await r.text();
    try { return JSON.parse(matn) as Xom; } catch { return { ok: false, error: `Server javob bermadi (HTTP ${r.status})` }; }
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

export async function loyihaOqi<T>(bolim: string, kompaniyaId: number, params: Record<string, string | number | null | undefined> = {}): Promise<LoyihaJavob<T>> {
  const q = new URLSearchParams({ bolim, kompaniya_id: String(kompaniyaId) });
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') q.set(k, String(v));
  const d = await chaqir('/api/loyihachi?' + q.toString(), { credentials: 'same-origin' });
  if (d.ok === false) return { ok: false, error: d.error || 'Xato', code: d.code };
  return { ok: true, natija: d as unknown as T };
}

export async function loyihaYoz<T = Record<string, unknown>>(amal: string, kompaniyaId: number, yuk: Record<string, unknown> = {}): Promise<LoyihaJavob<T>> {
  const d = await chaqir('/api/loyihachi', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal, kompaniya_id: kompaniyaId, ...yuk }) });
  if (d.ok === false) return { ok: false, error: d.error || 'Xato', code: d.code };
  return { ok: true, natija: d as unknown as T };
}

/** Server javobining kutilgan maydoni massiv bo'lmasa — oddiy xato (`{ ok: true }` yolg'iz kelsa ham sahifa yiqilmaydi). */
async function massivli<T extends Record<string, unknown>>(p: Promise<LoyihaJavob<T>>, maydon: keyof T & string): Promise<LoyihaJavob<T>> {
  const r = await p;
  if (!r.ok) return r;
  if (!r.natija || !Array.isArray((r.natija as Record<string, unknown>)[maydon])) return { ok: false, error: 'Server javobi noto‘g‘ri', code: 'JAVOB_NOTOGRI' };
  return r;
}
export const chizmalarOl = (k: number, obyektId?: number | null) => massivli(loyihaOqi<{ toplamlar: ToplamKorinishi[] }>('royxat', k, { obyekt_id: obyektId }), 'toplamlar');
export const chizmaBuyurtmachilariOl = (k: number, toplamId: number) =>
  massivli(loyihaOqi<{ buyurtmachilar: Buyurtmachi[]; ishtirokchilar?: number[] }>('buyurtmachi', k, { toplam_id: toplamId }), 'buyurtmachilar');
/** Revizya avval buyurtmachiga; `aloqaIdlar` — ruxsatdan keyin yetkaziladigan tomonlar. Javobda `ruxsat_kutilmoqda` bo'lmasa — xato (soxta muvaffaqiyat yo'q). */
export async function revizyaChiqarBuyurtmachiga(k: number, revizyaId: number, buyurtmachiAloqaId: number, aloqaIdlar: number[], izoh?: string): Promise<LoyihaJavob<{ ruxsat_kutilmoqda: true }>> {
  const r = await loyihaYoz<{ ruxsat_kutilmoqda: true }>('chiqar', k, { revizya_id: revizyaId, aloqa_idlar: aloqaIdlar, izoh: izoh || null, buyurtmachi_aloqa_id: buyurtmachiAloqaId });
  if (r.ok && r.natija?.ruxsat_kutilmoqda !== true) return { ok: false, error: 'Server javobi noto‘g‘ri', code: 'JAVOB_NOTOGRI' };
  return r;
}
export const chizmaTakliflariOl = (k: number, revizyaId: number) => massivli(loyihaOqi<{ egasi: boolean; obyekt_id: number; takliflar: Taklif[] }>('takliflar', k, { revizya_id: revizyaId }), 'takliflar');
/**
 * Loyihachiga javobsiz savollar — BITTA ro'yxat (mavjud murojaat oqimi, turi `savol`, holati `ochiq`). Ikki yo'nalish birlashadi
 * (menga berilgan + mendan so'ralgan), takrorlar id bo'yicha olib tashlanadi. Server javobi massiv bo'lmasa — oddiy xato.
 */
export async function javobsizSavollarOl(k: number, bugun: string): Promise<LoyihaJavob<Array<MurojaatQisqa & { kechikdi: boolean }>>> {
  const javoblar = await Promise.all([murojaatlarOl(k, { yonalish: 'menga', holat: 'ochiq' }), murojaatlarOl(k, { yonalish: 'mendan', holat: 'ochiq' })]);
  for (const x of javoblar) if (!x.ok) return { ok: false, error: x.error, code: x.code };
  try {
    const hammasi = javoblar.flatMap((x) => (x.ok ? royxatniTekshir<MurojaatQisqa>(x.natija, 'murojaatlar') : []));
    const yagona = [...new Map(hammasi.map((s) => [s.id, s])).values()];
    return { ok: true, natija: javobsizSavollar<MurojaatQisqa>(yagona, bugun) };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Server javobi noto‘g‘ri', code: 'JAVOB_NOTOGRI' }; }
}

export const chizmaTaasiriOl =(k: number, obyektId?: number | null) => massivli(loyihaOqi<{ boglanishlar: Boglanish[] }>('taasir', k, { obyekt_id: obyektId }), 'boglanishlar');
export const loyihachiBugunOl = (k: number) => loyihaOqi<BugunSanoq>('bugun', k);

export const toplamSaqla = (k: number, p: { aloqaId: number; obyektId: number; bosqich: ChizmaBosqich; marka: string; varaq: string; nom?: string }) =>
  loyihaYoz<{ id: number; qayta: boolean }>('toplam_saqla', k, { aloqa_id: p.aloqaId, obyekt_id: p.obyektId, bosqich: p.bosqich, marka: p.marka, varaq: p.varaq, nom: p.nom || null, operation_id: yangiOperationId() });
export const revizyaYarat = (k: number, p: { toplamId: number; documentId?: number | null; ozgarishIzohi?: string; taasirIzoh?: string }) =>
  loyihaYoz<{ id: number; revizya: number }>('revizya_yarat', k, { toplam_id: p.toplamId, document_id: p.documentId ?? null, ozgarish_izohi: p.ozgarishIzohi || null, taasir_izoh: p.taasirIzoh || null, operation_id: yangiOperationId() });
export const revizyaTahrir = (k: number, p: { revizyaId: number; documentId?: number | null; ozgarishIzohi?: string; taasirIzoh?: string }) =>
  loyihaYoz('revizya_tahrir', k, { revizya_id: p.revizyaId, document_id: p.documentId ?? null, ozgarish_izohi: p.ozgarishIzohi || null, taasir_izoh: p.taasirIzoh || null });
export const taklifYoz = (k: number, p: { revizyaId: number; tur: Taklif['tur']; nom: string; birlik?: string; hajm?: number | null; izoh?: string }) =>
  loyihaYoz<{ id: number }>('taklif_yoz', k, { revizya_id: p.revizyaId, tur: p.tur, nom: p.nom, birlik: p.birlik || null, hajm: p.hajm ?? null, izoh: p.izoh || null });
export const revizyaChiqar = (k: number, revizyaId: number, aloqaIdlar: number[], izoh?: string) =>
  loyihaYoz<{ id: number; revizya: number; qabul_soni: number; buyurtmachida?: boolean }>('chiqar', k, { revizya_id: revizyaId, aloqa_idlar: aloqaIdlar, izoh: izoh || null });
/** Buyurtmachi bor bo'lsa ham ongli ravishda tasdiqsiz chiqarish (sahifadagi tugma o'chiq). Server auditga yozadi. */
export const revizyaChiqarTogridan = (k: number, revizyaId: number, aloqaIdlar: number[], izoh?: string) =>
  loyihaYoz<{ id: number; revizya: number; qabul_soni: number }>('chiqar', k, { revizya_id: revizyaId, aloqa_idlar: aloqaIdlar, izoh: izoh || null, togridan: true });
export const revizyaBekor = (k: number, revizyaId: number, sabab: string) => loyihaYoz('bekor', k, { revizya_id: revizyaId, sabab });
export const chizmaQarori = (k: number, taqdimId: number, qaror: 'korilmoqda' | 'qabul' | 'rad' | 'tuzatish', izoh?: string) => loyihaYoz('qaror', k, { taqdim_id: taqdimId, qaror, izoh: izoh || null });
export const chizmaBoglash = (k: number, p: { toplamId: number; revizya: number; obyektId: number; qatorId?: number | null; aosrId?: number | null; harakat: 'qosh' | 'ochir' }) =>
  loyihaYoz('boglash', k, { toplam_id: p.toplamId, revizya: p.revizya, obyekt_id: p.obyektId, qator_id: p.qatorId ?? null, aosr_id: p.aosrId ?? null, harakat: p.harakat });
export const taklifQarori = (k: number, p: { taklifId: number; qaror: 'ozgarishga' | 'rad'; obyektId?: number | null; qatorId?: number | null; izoh?: string }) =>
  loyihaYoz<{ ozgarish_id?: number }>('taklif_pto', k, { taklif_id: p.taklifId, qaror: p.qaror, obyekt_id: p.obyektId ?? null, qator_id: p.qatorId ?? null, izoh: p.izoh || null, operation_id: yangiOperationId() });

/* ───── Revizya ta'siri (20270302120000; eski serverda FUNKSIYA_YOQ) ───── */
export type TasirQator = { qator_id: number; kod: string | null; nom: string | null; birlik: string | null; ishlatilgan: number; obyekt_id: number; kompaniya_nom: string | null; bolim: string | null; fakt_hajm: number | null };
export type TasirAosr = { aosr_id: number; raqam: string | null; ish_nomi: string | null; ishlatilgan: number; obyekt_id: number; kompaniya_nom: string | null };
export type TasirKarta = { revizya: number; egasi: boolean; bolimlar: string[]; qatorlar: TasirQator[]; aosr: TasirAosr[] };
export type BolimTanlovi = { yopiq: boolean; tanlangan: string[]; bolimlar: string[] };
async function massivliUch<T extends Record<string, unknown>>(p: Promise<LoyihaJavob<T>>, maydonlar: Array<keyof T & string>): Promise<LoyihaJavob<T>> {
  let r = await p;
  for (const m of maydonlar) r = await massivli(Promise.resolve(r), m);
  return r;
}
export const tasirKartaOl = (k: number, revizyaId: number) => massivliUch(loyihaOqi<TasirKarta>('tasir_karta', k, { revizya_id: revizyaId }), ['bolimlar', 'qatorlar', 'aosr']);
export const bolimlarOl = (k: number, revizyaId: number) => massivliUch(loyihaOqi<BolimTanlovi>('bolimlar', k, { revizya_id: revizyaId }), ['bolimlar', 'tanlangan']);
export const bolimBelgila = (k: number, revizyaId: number, bolimlar: string[]) => loyihaYoz('bolim_belgila', k, { revizya_id: revizyaId, bolimlar });

/* ───── 20270302220000 (qo'llanmagan bo'lishi mumkin: FUNKSIYA_YOQ) ───── */
/** Pudratchi: loyihachi chiqargan, buyurtmachi hali tasdiqlamagan revizya. Faqat nom, raqam va sana — fayl va hujjat id yo'q. */
export type KutilganRevizya = {
  toplam_id: number; bosqich: ChizmaBosqich; marka: string; varaq: string; nom: string | null; revizya: number; sana: string | null;
  egasi_nom: string | null; obyekt_id: number | null; obyekt_nom: string | null;
};
export const kutilganRevizyalarOl = (k: number, obyektId?: number | null) =>
  massivli(loyihaOqi<{ kutilmoqda: KutilganRevizya[] }>('kutilmoqda', k, { obyekt_id: obyektId }), 'kutilmoqda');

/** Varaq belgisi bo'yicha topilgan smeta ishi: `belgi` — bo'lim nomida, `xarita` — PTO bog'lagan bo'lim, `miqdor` — tasdiqlangan loyiha miqdori. */
export type BelgiManbasi = 'belgi' | 'xarita' | 'miqdor';
export type BelgiIshi = { qator_id: number; kod: string | null; nom: string | null; birlik: string | null; bolim: string | null; manba: BelgiManbasi; fakt_hajm: number | null };
/** `jami` null — noma'lum (yopiq yoki hali qidirilmagan), 0 emas. */
export type BelgiJavobi = { yopiq: boolean; oz_obyekt: boolean; fakt_ochiq: boolean; jami: number | null; bolimlar: Array<{ id: number; nom: string }>; qatorlar: BelgiIshi[] };
export const tasirBelgiOl = (k: number, revizyaId: number, belgi: string, bolimIdlar?: number[]) =>
  massivliUch(loyihaOqi<BelgiJavobi>('tasir_belgi', k, { revizya_id: revizyaId, belgi, qadam: bolimIdlar ? 'ishlar' : null, bolim_idlar: bolimIdlar?.join(',') }), ['bolimlar', 'qatorlar']);
