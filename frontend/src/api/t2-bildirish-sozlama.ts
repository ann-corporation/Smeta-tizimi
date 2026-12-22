/**
 * Bildirishnoma sozlamasi klienti: /api/profil (amal: bildirish_sozlama_ol | bildirish_sozlama_yoz). Actor — sessiyadan.
 * Server hali yangilanmagan (migratsiya yo'q, 404 / SERVER_YANGILANMAGAN) bo'lsa — `yangilanmagan`: ekran bugungidek ishlaydi, sozlama ko'rsatilmaydi.
 */
import { sozlamaniOqi, type Sozlama } from '../lib/bildirishnoma-sozlama';

export type SozlamaJavob = { ok: true; sozlama: Sozlama; mavjud: boolean } | { ok: false; yangilanmagan?: boolean; xato: string };

async function chaqir(yuk: Record<string, unknown>): Promise<SozlamaJavob> {
  try {
    const r = await fetch('/api/profil', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) });
    const j = await r.json().catch(() => null) as Record<string, unknown> | null;
    if (!j || typeof j !== 'object') return { ok: false, xato: 'SERVER_XATO' };
    if (j.ok !== true) return { ok: false, xato: String(j.code ?? 'SERVER_XATO'), yangilanmagan: j.code === 'SERVER_YANGILANMAGAN' || r.status === 404 };
    // Chegarada tekshiruv: kutilgan shakl bo'lmasa (masalan `{ ok: true }`) — oddiy xato, sahifani yiqitmaydi.
    if (j.guruhlar === undefined && j.tinch === undefined) return { ok: false, xato: 'JAVOB_NOTOGRI' };
    const s = sozlamaniOqi({ guruhlar: j.guruhlar, tinch: j.tinch });
    if (!s) return { ok: false, xato: 'JAVOB_NOTOGRI' };
    return { ok: true, sozlama: s, mavjud: j.mavjud === true };
  } catch { return { ok: false, xato: 'TARMOQ' }; }
}

export const bildirishSozlamaOl = () => chaqir({ amal: 'bildirish_sozlama_ol' });

/** To'liq holatni yozadi. `tinch: null` bo'lsa tinch soat o'chiriladi (qiymatlar saqlanadi). */
export function bildirishSozlamaYoz(s: Sozlama, ochiqVaqt: { boshi: string; oxiri: string } = { boshi: '22:00', oxiri: '07:00' }): Promise<SozlamaJavob> {
  const guruhlar: Record<string, Record<string, boolean>> = {};
  for (const [g, k] of Object.entries(s.guruhlar)) guruhlar[g] = Object.fromEntries(Object.entries(k).map(([a, v]) => [a, v !== false]));
  return chaqir({
    amal: 'bildirish_sozlama_yoz', operation_id: crypto.randomUUID(), guruhlar,
    tinch: s.tinch ? { yoqilgan: true, boshi: s.tinch.boshi, oxiri: s.tinch.oxiri } : { yoqilgan: false, boshi: ochiqVaqt.boshi, oxiri: ochiqVaqt.oxiri },
  });
}
