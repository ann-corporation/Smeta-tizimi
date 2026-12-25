import type { F2PreviewQator } from '../api/t2-f2-qoralama-preview';

type Saqlangan = { qator_id: number; certified_quantity?: unknown; hajm?: unknown; certified_unit_price?: unknown; certified_amount?: unknown; provenance_status?: unknown };
const son = (v: unknown): number | null => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export type F2QoralamaFarq = { qoshilgan: number; olingan: number; hajm: number; narx: number; summa: number };
/**
 * «Saqlanmagan» nimadan iborat: nechta qator qo'shilgan/olingan va nechtasida hajm, narx yoki summa bazadagidan farq qiladi
 * (masalan fayldan kelgan summa hajm × narxdan qayta hisoblanganda). Faqat SANOQ — pul hisoblanmaydi.
 */
export function f2QoralamaFarqi(qatorlar: readonly F2PreviewQator[], saqlangan: readonly Saqlangan[]): F2QoralamaFarq {
  const r: F2QoralamaFarq = { qoshilgan: 0, olingan: 0, hajm: 0, narx: 0, summa: 0 };
  const m = new Map(saqlangan.map((s) => [Number(s.qator_id), s] as const));
  const bor = new Set<number>();
  for (const q of qatorlar) {
    const s = m.get(q.qatorId);
    if (!s) { r.qoshilgan++; continue; }
    bor.add(q.qatorId);
    const yoq = s.provenance_status === 'price_intentionally_absent';
    if (son(s.certified_quantity ?? s.hajm) !== son(q.certifiedQuantity)) r.hajm++;
    if (yoq !== (q.priceIntentionallyAbsent === true) || (!yoq && son(s.certified_unit_price) !== son(q.certifiedUnitPrice))) r.narx++;
    else if (!yoq && son(s.certified_amount) !== son(q.certifiedAmount)) r.summa++;
  }
  r.olingan = [...m.keys()].filter((k) => !bor.has(k)).length;
  return r;
}

/**
 * Editordagi qatorlar bazadagi (saqlangan) qoralamadan farq qiladimi? FAQAT badge uchun (pul hisoblanmaydi):
 * qator to'plami, miqdor, narx va hujjat summasi solishtiriladi; NULL va 0 farqlanadi.
 * Akt yo'q (yangi qoralama) bo'lsa - doim saqlanmagan.
 */
export function f2QoralamaSaqlanmaganmi(qatorlar: readonly F2PreviewQator[], saqlangan: readonly Saqlangan[] | null): boolean {
  if (saqlangan == null) return qatorlar.length > 0;
  if (saqlangan.length !== qatorlar.length) return true;
  const m = new Map(saqlangan.map((s) => [Number(s.qator_id), s] as const));
  for (const q of qatorlar) {
    const s = m.get(q.qatorId);
    if (!s) return true;
    const yoq = s.provenance_status === 'price_intentionally_absent';
    if (son(s.certified_quantity ?? s.hajm) !== son(q.certifiedQuantity)) return true;
    if (yoq !== (q.priceIntentionallyAbsent === true)) return true;
    if (!yoq && (son(s.certified_unit_price) !== son(q.certifiedUnitPrice) || son(s.certified_amount) !== son(q.certifiedAmount))) return true;
  }
  return false;
}
