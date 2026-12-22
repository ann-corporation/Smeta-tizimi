/**
 * hujjat-aylanish/defekt.ts — ta'mirlash ishlari «Дефектный акт» uchun sof mantiq (tarmoq yo'q, narx yo'q).
 * Mavjud `nuqson_dalolatnoma` shabloniga (shablon.ts) kirish tayyorlaydi; alohida hujjat turi yaratilmaydi.
 *  - Ishlar jonli smetadan (faqat faol versiya — o'qish api/t2-defekt.ts da): 'bl' qatorlar; bo'lim nomi — ota 'rz' qatori.
 *  - Nuqson matni har ish uchun BIR MARTA yoziladi; shu obyektda shu ish kodi uchun avval yozilgan matn faqat TAKLIF qilinadi (o'zi qo'yilmaydi).
 *  - Nuqson, sabab, normativ asos o'ylab topilmaydi: noma'lum maydon bo'sh (null) qoladi.
 */
import type { ShablonKirish } from './toliqlik';

export type SmetaQatorMeta = { id: number; ota_id: number | null; tartib: number | null; tur: string | null; kod: string | null; nom: string | null; birlik: string | null; hajm: number | null };

/** Smeta ishi (tanlash ro'yxati uchun). `razdel` — bo'lim nomi (konstruksiya/xona nomi uchun taklif, tahrirlanadi). */
export type SmetaIsh = { id: number; kod: string | null; nom: string; birlik: string | null; hajm: number | null; razdel: string | null };

/** Akt qatori (formadagi holat). `qatorId` — smeta qatori (qo'lda qo'shilgan qatorda null). */
export type DefektQator = {
  kalit: string; qatorId: number | null; kod: string | null;
  joy: string; nuqson: string; tavsiya: string; birlik: string; hajm: number | null; izoh: string;
};

/** 'bl' = ish qatori, 'rz' = bo'lim (t2_qator.tur). Resurs qatorlari ('rs','mat','ob'...) ishga kirmaydi. */
export function smetaIshlari(qatorlar: readonly SmetaQatorMeta[]): SmetaIsh[] {
  const byId = new Map(qatorlar.map((q) => [q.id, q]));
  const razdelNomi = (q: SmetaQatorMeta): string | null => {
    let x: SmetaQatorMeta | undefined = q; let qadam = 0;
    while (x && qadam++ < 12) { if (x.tur === 'rz' && (x.nom ?? '').trim()) return x.nom!.trim(); x = x.ota_id != null ? byId.get(x.ota_id) : undefined; }
    return null;
  };
  return qatorlar.filter((q) => q.tur === 'bl' && (q.nom ?? '').trim())
    .sort((a, b) => (a.tartib ?? Number.MAX_SAFE_INTEGER) - (b.tartib ?? Number.MAX_SAFE_INTEGER) || a.id - b.id)
    .map((q) => ({ id: q.id, kod: (q.kod ?? '').trim() || null, nom: q.nom!.trim(), birlik: (q.birlik ?? '').trim() || null, hajm: q.hajm != null && Number.isFinite(q.hajm) ? q.hajm : null, razdel: razdelNomi(q) }));
}

let hisoblagich = 0;
const yangiKalit = () => `d${Date.now().toString(36)}${(hisoblagich++).toString(36)}`;

/** Smeta ishidan akt qatori: nom → tavsiya etilgan ish; birlik/hajm smetadan; nuqson BO'SH (qo'lda yoziladi). */
export function ishdanQator(i: SmetaIsh): DefektQator {
  return { kalit: yangiKalit(), qatorId: i.id, kod: i.kod, joy: i.razdel ?? '', nuqson: '', tavsiya: i.nom, birlik: i.birlik ?? '', hajm: i.hajm, izoh: '' };
}

/** Qo'lda qo'shilgan qator: hammasi bo'sh. */
export function bushQator(): DefektQator {
  return { kalit: yangiKalit(), qatorId: null, kod: null, joy: '', nuqson: '', tavsiya: '', birlik: '', hajm: null, izoh: '' };
}

/* ───────── Xotira: shu obyektda shu ish kodi uchun avval yozilgan nuqson matni (faqat mahalliy, taklif) ───────── */
export type XotiraYozuv = { nuqson: string; joy?: string };
export type Xotira = Record<string, XotiraYozuv>;
export type OmborLike = { getItem(k: string): string | null; setItem(k: string, v: string): void };

const xotiraKaliti = (kompaniyaId: number, obyektId: number) => `defekt-matn:${kompaniyaId}:${obyektId}`;
const qoralamaKaliti = (kompaniyaId: number, obyektId: number) => `defekt-qoralama:${kompaniyaId}:${obyektId}`;

export function oqi<T>(ombor: OmborLike | null | undefined, kalit: string, bosh: T): T {
  try { const x = JSON.parse(ombor?.getItem(kalit) || 'null'); return x && typeof x === 'object' ? x as T : bosh; } catch { return bosh; }
}
export function yoz(ombor: OmborLike | null | undefined, kalit: string, qiymat: unknown) {
  try { ombor?.setItem(kalit, JSON.stringify(qiymat)); } catch { /* xotira yopiq — faqat shu sessiya */ }
}

export const xotiraOl = (ombor: OmborLike | null | undefined, kompaniyaId: number, obyektId: number): Xotira => oqi<Xotira>(ombor, xotiraKaliti(kompaniyaId, obyektId), {});

/** Matni yozilgan, ish kodi bor qatorlarni xotiraga qo'shadi (kodsiz/bo'sh matn saqlanmaydi). */
export function xotiraYoz(ombor: OmborLike | null | undefined, kompaniyaId: number, obyektId: number, qatorlar: readonly DefektQator[]): void {
  const x = xotiraOl(ombor, kompaniyaId, obyektId);
  let ozgardi = false;
  for (const q of qatorlar) {
    if (!q.kod || !q.nuqson.trim()) continue;
    const yangi: XotiraYozuv = { nuqson: q.nuqson.trim(), ...(q.joy.trim() ? { joy: q.joy.trim() } : {}) };
    if (x[q.kod]?.nuqson !== yangi.nuqson || x[q.kod]?.joy !== yangi.joy) { x[q.kod] = yangi; ozgardi = true; }
  }
  if (ozgardi) yoz(ombor, xotiraKaliti(kompaniyaId, obyektId), x);
}

/** Taklif: shu ish kodi uchun oldingi matn; hozirgi matn bilan bir xil bo'lsa — taklif yo'q. */
export function matnTakliflari(x: Xotira, q: Pick<DefektQator, 'kod' | 'nuqson'>): XotiraYozuv | null {
  const y = q.kod ? x[q.kod] : undefined;
  return y && y.nuqson.trim() && y.nuqson.trim() !== q.nuqson.trim() ? y : null;
}

/* ───────── Qoralama (mahalliy): obyekt bo'yicha tanlangan qatorlar va matnlar ───────── */
export type Qoralama = { qatorlar: DefektQator[]; izoh?: string };
export const qoralamaOl = (ombor: OmborLike | null | undefined, kompaniyaId: number, obyektId: number): Qoralama | null => {
  const x = oqi<Partial<Qoralama> | null>(ombor, qoralamaKaliti(kompaniyaId, obyektId), null);
  return x && Array.isArray(x.qatorlar) ? { qatorlar: x.qatorlar.filter((q) => q && typeof q.kalit === 'string'), izoh: x.izoh } : null;
};
export const qoralamaYoz = (ombor: OmborLike | null | undefined, kompaniyaId: number, obyektId: number, q: Qoralama) => yoz(ombor, qoralamaKaliti(kompaniyaId, obyektId), q);

/* ───────── Hujjat kirishi ───────── */
const s = (v: string) => v.trim() || null;

/** Akt qatorlari → `ShablonKirish.defektQatorlar`. Bo'sh qatorlar (hech narsa yozilmagan) tushiriladi. */
export function defektQatorlari(qatorlar: readonly DefektQator[]): NonNullable<ShablonKirish['defektQatorlar']> {
  return qatorlar
    .filter((q) => q.joy.trim() || q.nuqson.trim() || q.tavsiya.trim() || q.birlik.trim() || q.hajm != null || q.izoh.trim())
    .map((q) => ({ nom: s(q.joy), nuqson: s(q.nuqson), tavsiya: s(q.tavsiya), birlik: s(q.birlik), hajm: q.hajm, izoh: s(q.izoh) }));
}
