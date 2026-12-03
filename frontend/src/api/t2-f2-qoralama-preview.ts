/**
 * Saqlanmagan F-2 qoralama jami - SERVER yadrosidan (`/api/sb` soro `f2_qoralama_preview_v1` -> `t2_f2_qoralama_preview_v1`,
 * yagona `_t2_summa_paket_v1`). Faqat o'qish; bazaga hech narsa yozilmaydi. Brauzerda hisob yo'q: qatorlar saqlash payloadi
 * shaklida yuboriladi, javob - saqlagandan keyingi aktning summa paketi bilan bir xil (supabase/tests/f2-qoralama-preview-pglite.mjs).
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { summaPaket, type SummaPaket } from '../lib/summa-paket';

export type F2PreviewQator = {
  qatorId: number; certifiedQuantity: number; certifiedUnitPrice?: number; certifiedAmount?: number;
  priceIntentionallyAbsent?: boolean; rawSnapshot?: unknown;
};
export type F2PreviewNatija = { paket: SummaPaket; qatorlar: Array<{ qator_id: number; hajm: number | null; narx: number | null; summa: number | null }>; qatorSoni: number };

export async function f2QoralamaPreview(p: { obyektId: number; aktId: number | null; qatorlar: readonly F2PreviewQator[]; signal?: AbortSignal }): Promise<F2PreviewNatija> {
  const r = await vaqtliOqish('/api/sb', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: p.signal,
    body: JSON.stringify({ soro: 'f2_qoralama_preview_v1', obyekt_id: p.obyektId, ...(p.aktId != null ? { akt_id: p.aktId } : {}), qatorlar: p.qatorlar }),
  }, 15_000);
  const j = await r.json() as { ok?: boolean; error?: string; natija?: { ok?: boolean; code?: string; paket?: unknown; qatorlar?: unknown; qator_soni?: unknown } };
  if (!j.ok || !j.natija) throw new Error(j.error || 'F2 server hisobi olinmadi.');
  if (j.natija.ok !== true) throw new Error(j.natija.code || 'F2 server hisobi olinmadi.');
  const paket = summaPaket(j.natija.paket);
  if (!paket) throw new Error('F2 server hisobi bo‘sh.');
  return { paket, qatorlar: Array.isArray(j.natija.qatorlar) ? j.natija.qatorlar as F2PreviewNatija['qatorlar'] : [], qatorSoni: Number(j.natija.qator_soni) || 0 };
}
