/**
 * t2-tolov-dublikat.ts — ehtimoliy dublikat to'lovlar (WP-06, M-09). Migratsiya 20270212011800.
 * Faqat OGOHLANTIRISH: to'lovni bloklamaydi va o'zgartirmaydi. O'qish: /api/sb (tolov_dublikat_royxat_v1, tolov_dublikat_tekshir_v1).
 * Yozish (faqat «dublikat emas» belgisi): /api/sb-yoz bux_tolov_dublikat_inkor_v1 (operation_id bilan idempotent).
 * Migratsiya hali qo'llanmagan bo'lsa server xato qaytaradi: tekshiruv JIM o'tkazib yuboriladi (ok:false), sahifa avvalgidek ishlaydi.
 * Har server javobi chegarada tekshiriladi: kutilgan ro'yxat massiv bo'lmasa oddiy xato (qoida 16).
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yozAmali } from './supabase';

export type DublikatSabab = 'bir_xil_hujjat' | 'bir_xil_sana' | 'yaqin_sana';
export type DublikatTolovYon = { sana: string | null; hujjat_raqam: string | null; manba: string | null; obyekt_id: number | null };
export type DublikatJuft = { a_id: number; b_id: number; sabab: DublikatSabab; shartnoma_id: number; tur: string; summa: number; a: DublikatTolovYon; b: DublikatTolovYon };
export type DublikatRoyxat = { soni: number; juftlar: DublikatJuft[] };
export type DublikatTolov = { id: number; sana: string | null; summa: number | null; hujjat_raqam: string | null; manba: string | null; sabab: DublikatSabab };

const SABABLAR: ReadonlySet<string> = new Set(['bir_xil_hujjat', 'bir_xil_sana', 'yaqin_sana']);
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const son = (x: unknown): number | null => { if (x == null || x === '') return null; const n = Number(x); return Number.isFinite(n) ? n : null; };
const matn = (x: unknown): string | null => (typeof x === 'string' && x !== '' ? x : null);
const sabab = (x: unknown): DublikatSabab => (typeof x === 'string' && SABABLAR.has(x) ? (x as DublikatSabab) : 'yaqin_sana');

function yon(x: unknown): DublikatTolovYon {
  const o = obj(x) ?? {};
  return { sana: matn(o.sana), hujjat_raqam: matn(o.hujjat_raqam), manba: matn(o.manba), obyekt_id: son(o.obyekt_id) };
}

/** Ro'yxat javobini tekshiradi; ro'yxat massiv bo'lmasa xato tashlaydi. Yaroqsiz qatorlar tashlanadi (id/summa yo'q). */
export function royxatTekshir(natija: unknown): DublikatRoyxat {
  const o = obj(natija);
  if (!o || !Array.isArray(o.juftlar)) throw new Error('Dublikat to‘lovlar ro‘yxati noto‘g‘ri javob berdi.');
  const juftlar: DublikatJuft[] = [];
  for (const raw of o.juftlar) {
    const j = obj(raw); if (!j) continue;
    const a = son(j.a_id), b = son(j.b_id), summa = son(j.summa);
    if (a == null || b == null || summa == null) continue;
    juftlar.push({ a_id: a, b_id: b, sabab: sabab(j.sabab), shartnoma_id: son(j.shartnoma_id) ?? 0, tur: matn(j.tur) ?? 'tolov', summa, a: yon(j.a), b: yon(j.b) });
  }
  return { soni: son(o.soni) ?? juftlar.length, juftlar };
}

/** Kiritish tekshiruvi javobi: `dublikatlar` massiv bo'lishi shart (`{ ok: true }` yolg'iz — xato). */
export function tekshirTekshir(natija: unknown): DublikatTolov[] {
  const o = obj(natija);
  if (!o || !Array.isArray(o.dublikatlar)) throw new Error('Dublikat tekshiruvi noto‘g‘ri javob berdi.');
  const r: DublikatTolov[] = [];
  for (const raw of o.dublikatlar) {
    const d = obj(raw); const id = d ? son(d.id) : null;
    if (!d || id == null) continue;
    r.push({ id, sana: matn(d.sana), summa: son(d.summa), hujjat_raqam: matn(d.hujjat_raqam), manba: matn(d.manba), sabab: sabab(d.sabab) });
  }
  return r;
}

async function oqi(tana: Record<string, unknown>): Promise<unknown> {
  const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tana) });
  const j = obj(await r.json());
  if (!j || j.ok !== true) throw new Error(typeof j?.error === 'string' && j.error ? j.error : 'Dublikat ma‘lumotini o‘qib bo‘lmadi.');
  return j.natija;
}

export async function tolovDublikatRoyxat(kompaniyaId: number, limit = 100): Promise<{ ok: true; natija: DublikatRoyxat } | { ok: false; error: string }> {
  try { return { ok: true, natija: royxatTekshir(await oqi({ soro: 'tolov_dublikat_royxat_v1', kompaniya_id: kompaniyaId, limit })) }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export async function tolovDublikatTekshir(p: { kompaniyaId: number; shartnomaId: number; summa: number; sana: string; hujjatRaqam?: string | null; tur?: string }):
  Promise<{ ok: true; dublikatlar: DublikatTolov[] } | { ok: false; error: string }> {
  try {
    const t: Record<string, unknown> = { soro: 'tolov_dublikat_tekshir_v1', kompaniya_id: p.kompaniyaId, shartnoma_id: p.shartnomaId, summa: p.summa, sana: p.sana };
    if (p.hujjatRaqam) t.hujjat_raqam = p.hujjatRaqam;
    if (p.tur) t.tur = p.tur;
    return { ok: true, dublikatlar: tekshirTekshir(await oqi(t)) };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export async function tolovDublikatEmas(p: { kompaniyaId: number; tolovA: number; tolovB: number; sabab: string; operationId: string }) {
  return yozAmali({ amal: 'bux_tolov_dublikat_inkor_v1', kompaniya_id: p.kompaniyaId, tolov_a: p.tolovA, tolov_b: p.tolovB, sabab: p.sabab, operation_id: p.operationId });
}

/** Foydalanuvchiga qisqa matn (server matniga bog'liq emas). */
export function dublikatSababMatni(s: DublikatSabab, t: (k: string) => string): string {
  if (s === 'bir_xil_hujjat') return t('bir xil hujjat raqami');
  if (s === 'bir_xil_sana') return t('bir xil sana');
  return t('sana bir necha kun farqda');
}
