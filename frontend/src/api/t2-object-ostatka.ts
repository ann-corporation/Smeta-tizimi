import { summaPaket, type SummaPaket } from '../lib/summa-paket';

/** Server cap (functions/api/object-ostatka.ts) bilan bir xil. */
export const OSTATKA_PAKET_CHUNK = 5;
/** Bir vaqtda faqat BITTA ostatka so'rovi uchib turadi: har bo'lak bazada og'ir, parallel bo'laklar PostgREST havzasini band qilib /api/sessiya ni kutdirgan (OSTATKA-TEZ-20261208). */
let navbat: Promise<unknown> = Promise.resolve();
export type OstatkaPaketQator = { obyekt_id: number; paket: SummaPaket | null; nomalum_soni: number };

/**
 * Ostatka summa paketi (QQS bilan / ustamali / ustamasiz + kesim) — SMETA/FAKT/F2 bilan bir xil yadro (server `t2_object_ostatka_paket_v1`).
 * Server paketi yo'q/buzuq bo'lsa `paket: null` (UI «ustamasiz» yorlig'i bilan eski ko'rinishga qaytadi; 0 ko'rsatilmaydi).
 */
export async function objectOstatkaPaketOl(companyId: number, ids: readonly number[], signal?: AbortSignal): Promise<OstatkaPaketQator[]> {
  const unique = [...new Set(ids)].sort((a, b) => a - b);
  if (!Number.isInteger(companyId) || companyId <= 0 || !unique.length || unique.length > 10 || unique.some(id => !Number.isInteger(id) || id <= 0)) throw new Error('OBJECT_OSTATKA_SCOPE');
  const params = new URLSearchParams({ kompaniya_id: String(companyId), obyektlar: unique.join(',') });
  const oldingi = navbat;
  let bosh!: () => void;
  navbat = new Promise<void>(r => { bosh = r; });
  try {
    await oldingi;
    signal?.throwIfAborted();
    const response = await fetch('/api/object-ostatka?' + params, { signal });
    return oqi(response, await response.json(), companyId, unique);
  } finally { bosh(); }
}

function oqi(response: Response, data: { ok?: unknown; kompaniya_id?: unknown; objects?: unknown } | null, companyId: number, unique: number[]): OstatkaPaketQator[] {
  if (!response.ok || data?.ok !== true || data.kompaniya_id !== companyId || !Array.isArray(data.objects)) throw new Error('OBJECT_OSTATKA_READ_FAILED');
  return (data.objects as unknown[]).flatMap(o => {
    const r = o as { obyekt_id?: unknown; paket?: unknown; nomalum_soni?: unknown };
    return typeof r.obyekt_id === 'number' && unique.includes(r.obyekt_id)
      ? [{ obyekt_id: r.obyekt_id, paket: summaPaket(r.paket), nomalum_soni: Number.isInteger(r.nomalum_soni) ? Number(r.nomalum_soni) : 0 }] : [];
  });
}
