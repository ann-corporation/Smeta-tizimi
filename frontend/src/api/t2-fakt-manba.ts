/**
 * t2-fakt-manba.ts - fakt manbasi va prorab tasdig'i klienti (WP-15). Shlyuz: /api/fakt-manba (migratsiya 20270212012900).
 * Server funksiyasi yo'q bo'lsa (FUNKSIYA_YOQ / 404 / 501) - `{ yoq: true }`: chaqiruvchi bo'limni sababi bilan yashiradi va eski xulq saqlanadi.
 * Har javob chegarada tekshiriladi (lib/fakt-manba/mantiq): kutilgan ro'yxat massiv bo'lmasa oddiy xato tashlanadi.
 */
import { yangiOperationId } from './supabase';
import { ijroTekshir, royxatOqi, ulushOqi, type FaktManba, type FaktManbaQator, type FaktUlush, type IjroTekshiruv } from '../lib/fakt-manba/mantiq';

export type Yoq = { yoq: true; sabab: string };
export const FUNKSIYA_YOQ_SABABI = 'Fakt manbasi serverda hali yoqilmagan';
type Xom = { status: number; json: unknown };

async function chaqir(url: string, init?: RequestInit): Promise<Xom> {
  const r = await fetch(url, init);
  const json: unknown = await r.json().catch(() => null);
  return { status: r.status, json };
}
const yoqMi = (x: Xom) => (x.json as { code?: string } | null)?.code === 'FUNKSIYA_YOQ' || x.status === 404 || x.status === 501;
const xato = (x: Xom, bor: string): Error => new Error(((x.json as { error?: string } | null)?.error) || bor);

const q = (kompaniyaId: number, obyektId: number, bolim: string, qosh: Record<string, string> = {}) =>
  `/api/fakt-manba?${new URLSearchParams({ bolim, kompaniya_id: String(kompaniyaId), obyekt_id: String(obyektId), ...qosh }).toString()}`;

export async function faktUlushOl(kompaniyaId: number, obyektId: number): Promise<FaktUlush | Yoq> {
  const x = await chaqir(q(kompaniyaId, obyektId, 'ulush'));
  if (yoqMi(x)) return { yoq: true, sabab: FUNKSIYA_YOQ_SABABI };
  if (x.status >= 400) throw xato(x, 'Fakt manbasi o\u2018qilmadi');
  return ulushOqi(x.json);
}

export async function faktManbaRoyxatOl(kompaniyaId: number, obyektId: number, p: { qatorIdlar?: readonly number[]; limit?: number } = {}): Promise<FaktManbaQator[] | Yoq> {
  const qosh: Record<string, string> = {};
  if (p.qatorIdlar?.length) qosh.qator_idlar = p.qatorIdlar.join(',');
  if (p.limit) qosh.limit = String(p.limit);
  const x = await chaqir(q(kompaniyaId, obyektId, 'royxat', qosh));
  if (yoqMi(x)) return { yoq: true, sabab: FUNKSIYA_YOQ_SABABI };
  if (x.status >= 400) throw xato(x, 'Fakt manbasi ro\u2018yxati o\u2018qilmadi');
  return royxatOqi(x.json);
}

async function yoz(yuk: Record<string, unknown>): Promise<{ ok: true } | Yoq | { ok: false; xato: string }> {
  const x = await chaqir('/api/fakt-manba', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) });
  if (yoqMi(x)) return { yoq: true, sabab: FUNKSIYA_YOQ_SABABI };
  const j = x.json as { ok?: boolean; error?: string } | null;
  if (x.status < 400 && j?.ok === true) return { ok: true };
  return { ok: false, xato: j?.error || 'Saqlanmadi' };
}

/** Fakt yozilgach (t2_fakt_yoz_v2 muvaffaqiyatli) shu qatorlarga manba belgilanadi. Yoz xatosi faktni bekor qilmaydi: manba «noma'lum» qoladi. */
export const faktManbaYoz = (p: { kompaniyaId: number; obyektId: number; aktId: number; qatorIdlar: readonly number[]; manba: Exclude<FaktManba, 'nomalum'>; kelishdiKim?: string | null; ishSana?: string | null; operationId?: string }) =>
  yoz({ amal: 'yoz', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, akt_id: p.aktId, qator_idlar: [...p.qatorIdlar], manba: p.manba,
    kelishdi_kim: p.kelishdiKim ?? null, ish_sana: p.ishSana ?? null, operation_id: p.operationId ?? yangiOperationId() });

export const faktManbaTasdiq = (p: { kompaniyaId: number; obyektId: number; qatorIdlar: readonly number[]; sabab?: string | null; operationId?: string }) =>
  yoz({ amal: 'tasdiq', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, qator_idlar: [...p.qatorIdlar], sabab: p.sabab ?? null, operation_id: p.operationId ?? yangiOperationId() });

/**
 * Ijro hujjati (AOSR) oldidan: bog'langan smeta qatorlarining fakt qatorlarida prorab tasdig'i bormi.
 * `yoq` - server funksiyasi yo'q: tekshiruv o'tkazilmaydi (eski xulq). Xato tashlanadi: chaqiruvchi eksportni to'xtatib sababini ko'rsatadi.
 */
export async function ijroUchunTekshir(kompaniyaId: number, obyektId: number, qatorIdlar: readonly number[]): Promise<IjroTekshiruv | Yoq> {
  if (qatorIdlar.length === 0) return ijroTekshir([]);
  const hammasi: FaktManbaQator[] = [];
  for (let i = 0; i < qatorIdlar.length; i += 100) {
    const r = await faktManbaRoyxatOl(kompaniyaId, obyektId, { qatorIdlar: qatorIdlar.slice(i, i + 100), limit: 500 });
    if ('yoq' in r) return r;
    // Server limitga yetgan bo'lsa ro'yxat to'liq emas: «toza» deb hisoblash xavfli - eksport to'xtatiladi.
    if (r.length >= 500) throw new Error('Fakt qatorlari juda ko\u2018p: tekshiruv to\u2018liq emas');
    hammasi.push(...r);
  }
  return ijroTekshir(hammasi);
}
