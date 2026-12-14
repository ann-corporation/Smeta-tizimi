/**
 * t2-bitim-eshik.ts — ikkinchi tomon eshigi klienti (hisobsiz mehmon): POST /api/bitim-eshik. Cookie yo'q — sessiya siri localStorage da,
 * faqat shu qurilmada; so'rovlarga body orqali boradi. Bepul (token yechilmaydi).
 */
import type { EshikKorinish } from '../lib/bitim/bitim';

export type EshikNatija<T> = { ok: true; natija: T } | { ok: false; code: string; error: string };
const KALIT = (token: string) => `qurai.bitimEshik.${token.slice(0, 12)}`;

const INDEKS = 'qurai.bitimEshik.indeks';
type Yozuv = { token: string; sir: string; nom: string };
const indeksOl = (): Yozuv[] => { try { const a = JSON.parse(localStorage.getItem(INDEKS) || '[]') as Yozuv[]; return Array.isArray(a) ? a.filter((x) => x && typeof x.sir === 'string') : []; } catch { return []; } };

export const sessiyaOl = (token: string): string | null => { try { return localStorage.getItem(KALIT(token)); } catch { return null; } };
export const sessiyaSaqla = (token: string, sir: string, nom = '') => {
  try {
    localStorage.setItem(KALIT(token), sir);
    localStorage.setItem(INDEKS, JSON.stringify([...indeksOl().filter((x) => x.token !== token), { token, sir, nom }].slice(-10)));
  } catch { /* xotira yopiq: sahifa yangilanguncha ishlaydi */ }
};
export const sessiyaTozala = (token: string) => { try { localStorage.removeItem(KALIT(token)); localStorage.setItem(INDEKS, JSON.stringify(indeksOl().filter((x) => x.token !== token))); } catch { /* */ } };
/** Shu qurilmada saqlangan mehmon sessiyalari — keyin kompaniya hisobiga bog'lash (da'vo) uchun. */
export const mehmonSessiyalar = (): { token: string; sir: string; nom: string }[] => indeksOl();

const XATO: Record<string, string> = {
  TAKLIF_YOQ: 'Taklif topilmadi yoki muddati tugagan. Yuboruvchidan yangi havola so‘rang.', SESSIYA_YOQ: 'Sessiya tugagan. Havolani qayta oching.',
  LIMIT: 'Juda ko‘p urinish. Birozdan keyin qayta urinib ko‘ring.', MEHMON_LIMIT: 'Bu taklif orqali kirganlar soni chegaraga yetdi.',
  RUXSAT_YOQ: 'Bu amal mehmon uchun yopiq.', SIZ_EMAS: 'Bu karta sizdan kutilmayapti.', ISM_KERAK: 'Ismingizni yozing.',
};

async function post<T>(yuk: Record<string, unknown>): Promise<EshikNatija<T>> {
  try {
    const r = await fetch('/api/bitim-eshik', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) });
    const d = await r.json().catch(() => null) as (Record<string, unknown> & { ok?: boolean; code?: string; error?: string }) | null;
    if (!d || d.ok === false) { const code = d?.code ?? 'XATO'; return { ok: false, code, error: XATO[code] ?? d?.error ?? `Server javob bermadi (HTTP ${r.status})` }; }
    return { ok: true, natija: d as T };
  } catch (e) { return { ok: false, code: 'TARMOQ', error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

export const eshikKir = (token: string, ism: string) => post<{ sessiya: string; bitim_id: number; tomon_rol: string }>({ amal: 'kir', token, ism });
export const eshikOl = (sessiya: string) => post<EshikKorinish>({ amal: 'ol', sessiya });
export const eshikKarta = (sessiya: string, k: { qadam: string; turi: string; sarlavha: string; matn?: string; malumot?: Record<string, unknown>; ota_karta_id?: number }) =>
  post<{ karta_id: number }>({ amal: 'karta', sessiya, operation_id: crypto.randomUUID(), ...k });
export const eshikKartaAmal = (sessiya: string, kartaId: number, amalTuri: 'imzola' | 'korildi') =>
  post<{ karta_id: number }>({ amal: 'karta_amal', sessiya, karta_id: kartaId, amal_turi: amalTuri });
