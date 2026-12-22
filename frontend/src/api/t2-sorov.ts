/**
 * t2-sorov.ts - «So'rov paketi» server mijozi (migratsiya 20270212013200_t2_sorov_v1, `t2_sorov_*`).
 * Server funksiyasi bo'lmasa (migratsiya qo'llanmagan) - xato EMAS: `FUNKSIYA_YOQ`, ekran brauzer qoralamasi bilan ishlaydi (ogohlantirish bilan).
 * Har server javobi chegarada tekshiriladi (qoida 16): kutilgan ro'yxat massiv emas bo'lsa - oddiy xato.
 */
import { paketMi } from '../lib/sorov/yadro';
import type { SorovPaket } from '../lib/sorov/tur';
import { vaqtliOqish } from './vaqtli-fetch';

export type SorovNatija<T> = { ok: true; natija: T } | { ok: false; code: 'FUNKSIYA_YOQ' | 'VERSIYA' | 'XATO'; error: string };

const YOQ_RE = /PGRST202|could not find the function|Noma.lum amal|Noma.lum so.ro|42883/i;
const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Server javobi -> paketlar ro'yxati. `{ ok: true }` (paketlar yo'q) - xato, jim bo'sh ro'yxat emas. */
export function paketlarTozala(n: unknown): SorovPaket[] {
  if (!obyektmi(n) || !Array.isArray(n.paketlar)) throw new Error('SOROV_JAVOB_BUZUQ');
  return n.paketlar.filter(paketMi);
}

function xato(j: { error?: unknown; code?: unknown } | null, zaxira: string): { ok: false; code: 'FUNKSIYA_YOQ' | 'VERSIYA' | 'XATO'; error: string } {
  const matn = String(j?.error ?? '');
  if (YOQ_RE.test(matn) || j?.code === 'FUNKSIYA_YOQ') return { ok: false, code: 'FUNKSIYA_YOQ', error: 'Server hali tayyor emas' };
  if (j?.code === 'VERSIYA') return { ok: false, code: 'VERSIYA', error: 'Boshqa qurilmada o‘zgargan: avval yangilang' };
  return { ok: false, code: 'XATO', error: matn || zaxira };
}

/** Har paketning server versiyasi (`versiyalar`: { sorov_id: son }); yo'q/buzuq yozuv - 0. */
export function versiyalarTozala(n: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  const v = obyektmi(n) && obyektmi(n.versiyalar) ? n.versiyalar : {};
  for (const [k, x] of Object.entries(v)) { const s = Number(x); if (Number.isInteger(s) && s > 0) out[k] = s; }
  return out;
}

export async function sorovOl(kompaniyaId: number): Promise<SorovNatija<{ paketlar: SorovPaket[]; versiyalar: Record<string, number> }>> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'sorov_ol_v1', kompaniya_id: kompaniyaId }) });
    const j = await r.json().catch(() => null) as { ok?: boolean; natija?: unknown; error?: string; code?: string } | null;
    const n = j?.natija;
    if (!j?.ok || !obyektmi(n)) return xato(j, 'So‘rovlar o‘qilmadi');
    if (n.ok !== true) return xato(n as { error?: unknown; code?: unknown }, 'So‘rovlar o‘qilmadi');
    return { ok: true, natija: { paketlar: paketlarTozala(n), versiyalar: versiyalarTozala(n) } };
  } catch (e) { return { ok: false, code: 'XATO', error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export async function sorovSaqla(kompaniyaId: number, paket: SorovPaket, kutilganVersiya: number): Promise<SorovNatija<{ versiya: number }>> {
  try {
    const r = await fetch('/api/sb-yoz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal: 'sorov_saqla', kompaniya_id: kompaniyaId, sorov_id: paket.id, hujjat: paket, kutilgan_versiya: kutilganVersiya }) });
    const j = await r.json().catch(() => null) as { ok?: boolean; natija?: unknown; error?: string; code?: string } | null;
    if (!j?.ok) return xato(j, 'Saqlanmadi');
    const n = j.natija;
    if (obyektmi(n) && n.ok === false) return xato(n as { error?: unknown; code?: unknown }, 'Saqlanmadi');
    const v = obyektmi(n) ? Number(n.versiya) : NaN;
    /* `{ ok: true }` (versiyasiz) - saqlandi deb olinadi, lekin versiya noma'lum: kutilgan versiya o'zgarmaydi. */
    return { ok: true, natija: { versiya: Number.isInteger(v) && v > 0 ? v : kutilganVersiya } };
  } catch (e) { return { ok: false, code: 'XATO', error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}
