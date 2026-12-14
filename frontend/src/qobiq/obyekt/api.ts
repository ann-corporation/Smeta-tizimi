/**
 * QOBIQ F2 — Obyekt sahifasi o'qish portlari. HAR BIRI mavjud eshikka tayanadi (yangi endpoint/RPC yo'q):
 *   sarlavha  -> GET  /api/bitim?...&sarlavha=1        (pasport + bitimlar zanjiri, 1 so'rov)
 *   paket     -> GET  /api/obyekt-paket (ETag/304)      (Smeta va fakt + Fakt; ikkalasi bitta natijani bo'lishadi)
 *   aosr      -> POST /api/sb  t2_aosr_natural_qamrov_v1 (yengil agregat, 1 so'rov)
 *   disk      -> GET  /api/hujjat-maydoni?amal=royxat    (1 so'rov)
 *   moliya    -> POST /api/kesh t2_kesh_financials_v1    (KESHLI; faqat karta bosilganda)
 * Polling YO'Q. Og'ir hisob ochilganda hisoblanmaydi.
 */
import { sbOqi } from '../../api/supabase';
import { vaqtliOqish } from '../../api/vaqtli-fetch';
import { obyektPaketTekshir } from '../../api/t2-obyekt-paket';
import { paketDekod } from '../../ombor/paket';
import { paketXotira, paketXotiraTozala } from '../../lib/obyekt-paket-xotira';
import { hmRoyxat, type HmRoyxat } from '../../api/t2-hujjat-maydoni';
import type { ObjectFinancials } from '../../api/t2-object-financials';
import { aosrBelgi, paketXulosa, type AosrBelgi, type AosrQamrovQator, type PaketXulosa, type Pasport, type Sarlavha } from './obyekt-mantiq';
import type { BitimQator } from '../../lib/bitim/bitim';

export class ObyektXato extends Error {
  code?: string;
  constructor(xabar: string, code?: string) { super(xabar); this.name = 'ObyektXato'; this.code = code; }
}

/** Pasport + bitimlar (1 so'rov). Tomon ham egasi ham bo'lmasa server TOPILMADI beradi. */
export async function sarlavhaOl(kompaniyaId: number, obyektId: number): Promise<Sarlavha> {
  const r = await vaqtliOqish(`/api/bitim?kompaniya_id=${kompaniyaId}&obyekt_id=${obyektId}&sarlavha=1`, { credentials: 'same-origin' });
  const j = await r.json().catch(() => null) as { ok?: boolean; code?: string; error?: string; pasport?: Pasport | null; bitimlar?: BitimQator[] } | null;
  if (!j || j.ok === false) throw new ObyektXato(j?.error || (j?.code === 'TOPILMADI' ? 'Obyekt topilmadi' : `Server javob bermadi (HTTP ${r.status})`), j?.code);
  return { pasport: j.pasport ?? null, bitimlar: j.bitimlar ?? [] };
}

/* ---- Paket: ETag xotirasi (modul darajasida; 304 — oldingi xulosa, qayta dekod/hisob yo'q) ---- */
export { paketXotiraTozala };

export async function paketXulosaOl(obyektId: number): Promise<PaketXulosa> {
  const eski = paketXotira.get(obyektId) as { etag: string; x: PaketXulosa } | undefined;
  const r = await obyektPaketTekshir(obyektId, eski?.etag);
  if (!r.ok) throw new ObyektXato(r.status === 403 ? 'Bu obyektning smeta paketini ko‘rishga ruxsat yo‘q' : r.error, r.code);
  if (r.notModified) {
    if (eski) return eski.x;
    throw new ObyektXato('Obyekt paketini yuklab bo‘lmadi.', 'UNEXPECTED_304');
  }
  const x = paketXulosa(paketDekod(r.paket));
  if (r.etag) paketXotira.set(obyektId, { etag: r.etag, x });
  return x;
}

/** AOSR natural qamrovi: belgi uchun yengil agregat. View hali bazada bo'lmasa — xato (chaqiruvchi «o'qilmadi» deydi, 0 emas). */
export const AOSR_LIMIT = 2000;
export async function aosrBelgiOl(obyektId: number): Promise<AosrBelgi & { kesilgan: boolean }> {
  const r = await sbOqi<AosrQamrovQator>({ jadval: 't2_aosr_natural_qamrov_v1', filtr: 'obyekt_id=eq.' + obyektId, limit: AOSR_LIMIT });
  if (!r.ok) throw new ObyektXato(r.error || 'AOSR qamrovini o‘qib bo‘lmadi', r.code);
  const q = r.qatorlar ?? [];
  // Limitga yetgan javob qirqilgan bo'lishi mumkin: sanoq «taxminan» (≈) deb belgilanadi, jim kamaytirilmaydi.
  return { ...aosrBelgi(q), kesilgan: q.length >= AOSR_LIMIT };
}

/** Disk (kompaniya ildizi): papka/fayl soni va kvota — 1 so'rov; chuqur ko'rish Disk sahifasida. */
export async function diskOl(kompaniyaId: number): Promise<HmRoyxat> {
  const r = await hmRoyxat({ kompaniyaId });
  if (!r.ok) throw new ObyektXato(('xato' in r && r.xato) || 'Diskni o‘qib bo‘lmadi', r.code);
  return r;
}

/* ---- Moliya (KESHLI): hisob bir marta, saqlangandan o'qiladi; kesh eskirgan bo'lsa «yangilanmoqda» ---- */
export type MoliyaNatija = { qator: ObjectFinancials | null; yangilanmoqda: boolean; hisoblandi: string | null };

const miqdor = (a: unknown) => !!a && typeof a === 'object'
  && ((a as { known: unknown }).known === null || (typeof (a as { known: unknown }).known === 'number' && Number.isFinite((a as { known: number }).known)))
  && Number.isInteger((a as { unknown: unknown }).unknown) && (a as { unknown: number }).unknown >= 0;

export async function moliyaKeshOl(kompaniyaId: number, obyektId: number): Promise<MoliyaNatija> {
  const r = await vaqtliOqish('/api/kesh', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
    body: JSON.stringify({ rpc: 't2_kesh_financials_v1', kompaniya_id: kompaniyaId, object_ids: [obyektId] }),
  });
  const j = await r.json().catch(() => null) as { ok?: boolean; error?: string; code?: string; natija?: Record<string, unknown> } | null;
  if (!j || j.ok !== true || !j.natija) throw new ObyektXato(j?.error || `Server javob bermadi (HTTP ${r.status})`, j?.code);
  const n = j.natija;
  if (n.hisoblanmoqda === true) return { qator: null, yangilanmoqda: true, hisoblandi: null };
  const q = Array.isArray(n.objects) ? (n.objects as ObjectFinancials[]).find((o) => o.obyekt_id === obyektId) : undefined;
  if (!q || !(['smeta', 'fakt', 'f2', 'ostatka'] as const).every((k) => miqdor(q[k]))) throw new ObyektXato('Moliya ma’lumoti noto‘g‘ri shaklda keldi', 'MOLIYA_NOTOGRI');
  return { qator: q, yangilanmoqda: n.eskirgan === true, hisoblandi: typeof n.hisoblandi === 'string' ? n.hisoblandi : null };
}
