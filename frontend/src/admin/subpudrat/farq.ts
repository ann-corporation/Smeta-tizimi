/** Ikki kelishuv versiyasi orasida nima o'zgardi (narx / hajm / qo'shildi / olib tashlandi / shartlar). Faqat solishtiradi. */
import type { Qator, Versiya } from './api';

export type QatorFarqi = { qator: Qator; tur: 'yangi' | 'olindi' | 'ozgardi'; narxEdi: number | null; hajmEdi: number | null };

export function versiyaFarqi(eski: Versiya | null, yangi: Versiya): { qatorlar: QatorFarqi[]; ozgarmagan: number; kEdi: number | null; foizlar: Array<{ kod: string; edi: number; boldi: number }> } {
  if (!eski) return { qatorlar: [], ozgarmagan: yangi.qatorlar.length, kEdi: null, foizlar: [] };
  const e = new Map(eski.qatorlar.map((q) => [q.qator_id, q]));
  const out: QatorFarqi[] = [];
  let ozgarmagan = 0;
  for (const q of yangi.qatorlar) {
    const o = e.get(q.qator_id);
    e.delete(q.qator_id);
    if (!o) out.push({ qator: q, tur: 'yangi', narxEdi: null, hajmEdi: null });
    else if (o.ish_narx !== q.ish_narx || o.hajm !== q.hajm) out.push({ qator: q, tur: 'ozgardi', narxEdi: o.ish_narx, hajmEdi: o.hajm });
    else ozgarmagan++;
  }
  for (const q of e.values()) out.push({ qator: q, tur: 'olindi', narxEdi: q.ish_narx, hajmEdi: q.hajm });
  const kodlar = new Set([...Object.keys(eski.param.foizlar ?? {}), ...Object.keys(yangi.param.foizlar ?? {})]);
  return {
    qatorlar: out, ozgarmagan,
    kEdi: eski.param.k != null && eski.param.k !== yangi.param.k ? eski.param.k : null,
    foizlar: [...kodlar].map((kod) => ({ kod, edi: eski.param.foizlar?.[kod] ?? 0, boldi: yangi.param.foizlar?.[kod] ?? 0 })).filter((x) => x.edi !== x.boldi),
  };
}
