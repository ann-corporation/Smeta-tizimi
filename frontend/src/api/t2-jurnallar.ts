/**
 * t2-jurnallar.ts — ish jurnallari saqlash (migratsiya 20270222180000). O'qish: /api/sb `aosr_jurnal_ol_v1` (fakt.read RPC ichida);
 * yozish: /api/sb-yoz `aosr_jurnal_*_v1` (fakt.write, obyekt doirasi, operation_id idempotentligi RPC ichida).
 * Server yangilanmagan bo'lsa — FUNKSIYA_YOQ: UI brauzer qoralamasiga qaytadi va buni ochiq aytadi.
 * Har javob chegarada tekshiriladi: `{ ok: true }` xolos yoki buzuq shakl — `{ ok: false, code: 'SHAKL' }`.
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yozAmali } from './supabase';
import { jurnalTuriMi, type JurnalTuri } from '../lib/jurnallar/turlar';
import type { Boglam, JurnalYozuv } from '../lib/jurnallar/taklif';
import type { KunQoshimcha } from '../lib/ish-jurnali/qoshimcha';

export type JurnalXato = { ok: false; code: string; xato?: string };
export type ServerKun = KunQoshimcha & { sana: string; versiya: number };
export type JurnalQator = { kod: string | null; nom: string; birlik: string | null; razdelId: number | null; razdel: string | null };
export type JurnalMalumot = { ok: true; kunlar: ServerKun[]; yozuvlar: JurnalYozuv[]; qatorlar: Record<number, JurnalQator>; toliq: boolean };

const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const matn = (x: unknown): string => (typeof x === 'string' ? x : '');
const son = (x: unknown): number | null => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null);
const shakl: JurnalXato = { ok: false, code: 'SHAKL' };
const SANA = /^\d{4}-\d{2}-\d{2}$/;

export function serverKunOqi(x: unknown): ServerKun | null {
  if (!obj(x) || typeof x.sana !== 'string' || !SANA.test(x.sana.slice(0, 10)) || son(x.versiya) == null) return null;
  return { sana: x.sana.slice(0, 10), versiya: son(x.versiya)!, obHavo: matn(x.ob_havo), harorat: matn(x.harorat), sharoit: matn(x.sharoit), toxtash: matn(x.toxtash),
    toxtashSoat: son(x.toxtash_soat), izoh: matn(x.izoh), tasdiq: x.tasdiq === true };
}
function yozuvOqi(x: unknown): JurnalYozuv | null {
  if (!obj(x) || son(x.id) == null || !jurnalTuriMi(x.tur) || typeof x.sana !== 'string' || son(x.versiya) == null || !obj(x.qiymatlar)) return null;
  const q: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(x.qiymatlar)) if (typeof v === 'string' || typeof v === 'number') q[k] = v;
  return { id: son(x.id)!, tur: x.tur, sana: x.sana.slice(0, 10), qiymatlar: q, qator_id: son(x.qator_id), akt_id: son(x.akt_id), lab_id: son(x.lab_id),
    kirim_id: son(x.kirim_id), manba_kalit: typeof x.manba_kalit === 'string' ? x.manba_kalit : null, versiya: son(x.versiya)! };
}

export function jurnalJavobOqi(n: unknown): JurnalMalumot | JurnalXato {
  if (!obj(n)) return shakl;
  if (n.ok !== true) return { ok: false, code: typeof n.code === 'string' ? n.code : 'XATO' };
  if (!Array.isArray(n.kunlar) || !Array.isArray(n.yozuvlar) || !obj(n.qatorlar)) return shakl;
  const qatorlar: Record<number, JurnalQator> = {};
  for (const [k, v] of Object.entries(n.qatorlar)) {
    if (obj(v)) qatorlar[Number(k)] = { kod: matn(v.kod) || null, nom: matn(v.nom), birlik: matn(v.birlik) || null, razdelId: son(v.razdel_id), razdel: matn(v.razdel) || null };
  }
  return { ok: true, kunlar: n.kunlar.map(serverKunOqi).filter((x): x is ServerKun => !!x), yozuvlar: n.yozuvlar.map(yozuvOqi).filter((x): x is JurnalYozuv => !!x), qatorlar, toliq: n.toliq !== false };
}

export async function jurnalOl(kompaniyaId: number, obyektId: number, dan: string, gacha: string, qatorIds: readonly number[] = []): Promise<JurnalMalumot | JurnalXato> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soro: 'aosr_jurnal_ol_v1', kompaniya_id: kompaniyaId, obyekt_id: obyektId, dan, gacha, qator_ids: qatorIds.slice(0, 500) }) });
    const j = await r.json().catch(() => null) as { ok?: boolean; code?: string; error?: string; natija?: unknown } | null;
    if (!j || j.ok !== true) return { ok: false, code: j?.code ?? (r.status === 501 ? 'FUNKSIYA_YOQ' : 'XATO'), xato: j?.error };
    return jurnalJavobOqi(j.natija);
  } catch { return { ok: false, code: 'TARMOQ' }; }
}

type Yoz = ({ ok: true } & Record<string, unknown>) | (JurnalXato & { kun?: unknown });
async function yoz(amal: string, yuk: Record<string, unknown>, operationId?: string): Promise<Yoz> {
  try {
    const r = await yozAmali({ amal, ...yuk, operation_id: operationId ?? crypto.randomUUID() }) as unknown as Record<string, unknown> | null;
    if (!obj(r)) return shakl;
    /* sb-yoz RPC javobini yo to'g'ridan, yo `natija` ichida qaytaradi. */
    const n = obj(r.natija) ? r.natija : r;
    if (r.ok === true && n.ok !== false) return { ...n, ok: true };
    const code = typeof n.code === 'string' ? n.code : typeof r.code === 'string' ? r.code : r.status === 501 ? 'FUNKSIYA_YOQ' : 'XATO';
    return { ok: false, code, xato: typeof r.error === 'string' ? r.error : undefined, kun: n.kun };
  } catch { return { ok: false, code: 'TARMOQ' }; }
}

const kunYuk = (k: KunQoshimcha) => ({ ob_havo: k.obHavo, harorat: k.harorat, sharoit: k.sharoit, toxtash: k.toxtash, toxtash_soat: k.toxtashSoat, izoh: k.izoh });

export async function kunSaqla(kompaniyaId: number, obyektId: number, sana: string, versiya: number | null, k: KunQoshimcha): Promise<{ ok: true; kun: ServerKun } | (JurnalXato & { server?: ServerKun })> {
  const r = await yoz('aosr_jurnal_kun_yoz_v1', { kompaniya_id: kompaniyaId, obyekt_id: obyektId, sana, kutilgan_versiya: versiya, malumot: kunYuk(k), tasdiq: k.tasdiq });
  if (r.ok === false) return { ok: false, code: r.code, xato: r.xato, server: serverKunOqi(r.kun) ?? undefined };
  const kun = serverKunOqi(r.kun);
  return kun ? { ok: true, kun } : shakl;
}

export async function kunlarImport(kompaniyaId: number, obyektId: number, kunlar: Array<{ sana: string } & KunQoshimcha>): Promise<{ ok: true; yozildi: string[]; bor: string[] } | JurnalXato> {
  const r = await yoz('aosr_jurnal_import_v1', { kompaniya_id: kompaniyaId, obyekt_id: obyektId, kunlar: kunlar.map((k) => ({ sana: k.sana, ...kunYuk(k), tasdiq: k.tasdiq })) });
  if (r.ok === false) return r;
  if (!Array.isArray(r.yozildi) || !Array.isArray(r.bor)) return shakl;
  return { ok: true, yozildi: r.yozildi.map(String), bor: r.bor.map(String) };
}

export type YozuvKirish = { id?: number; versiya?: number; tur: JurnalTuri; sana: string; qiymatlar: Record<string, string | number>; boglam: Boglam };
export async function yozuvSaqla(kompaniyaId: number, obyektId: number, y: YozuvKirish, operationId?: string): Promise<{ ok: true; id: number } | JurnalXato> {
  const r = await yoz('aosr_jurnal_yozuv_yoz_v1', { kompaniya_id: kompaniyaId, obyekt_id: obyektId, yozuv_id: y.id ?? null, kutilgan_versiya: y.versiya ?? null,
    tur: y.tur, sana: y.sana, qiymatlar: y.qiymatlar, boglam: y.boglam }, operationId);
  if (r.ok === false) return r;
  return son(r.id) != null ? { ok: true, id: son(r.id)! } : shakl;
}
export async function yozuvBekor(kompaniyaId: number, yozuvId: number, sabab: string): Promise<{ ok: true } | JurnalXato> {
  const r = await yoz('aosr_jurnal_yozuv_bekor_v1', { kompaniya_id: kompaniyaId, yozuv_id: yozuvId, sabab });
  return r.ok === false ? r : { ok: true };
}

const KOD: Record<string, string> = {
  FUNKSIYA_YOQ: 'Server hali yangilanmagan: maxsus jurnallar bazada yoqilmagan.',
  TARMOQ: 'Internet yo‘q — yuborilmadi. Qayta urinib ko‘ring.',
  SHAKL: 'Server javobi kutilgan shaklda emas.',
  PERMISSION_DENIED: 'Jurnalga yozish huquqingiz yo‘q.',
  DOIRA_YOQ: 'Bu obyekt sizga biriktirilmagan.',
  OBYEKT_BEGONA: 'Obyekt bu kompaniyaga tegishli emas.',
  SANA_NOTOGRI: 'Sana ruxsat etilgan oraliqda emas (kelajak sana bo‘lmaydi).',
  VERSIYA_ESKI: 'Boshqa odam o‘zgartirgan — sahifani yangilang.',
  MANBA_BOR: 'Bu ish jurnalga allaqachon yozilgan.',
  QIYMAT_NOTOGRI: 'Yozuv maydonlari noto‘g‘ri yoki bo‘sh.',
  SABAB_KERAK: 'Sabab yozilishi kerak.',
};
export const jurnalKodMatni = (code: string | undefined): string => KOD[code ?? ''] ?? 'Saqlanmadi. Qayta urinib ko‘ring.';
