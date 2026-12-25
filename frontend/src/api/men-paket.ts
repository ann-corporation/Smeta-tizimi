/**
 * Yagona «men» paketi klienti (egasi 2026-12-09: har yuklanishda /api/sessiya + t2_men_v1 + modul_holat_v1 + /api/modullarim +
 * tizim ruxsati ALOHIDA ketmasin). Server: `GET /api/men[?kompaniya_id=N]` (ETag, `private, no-cache`). Bu modul:
 *  - bir vaqtdagi barcha so'rovlarni BITTA tarmoq chaqiruviga birlashtiradi (single-flight) va natijani qisqa muddat (DEDUPE_MS)
 *    eslab qoladi — hook'larning o'z react-query keshi (5 daqiqa) uzoq muddatli kesh vazifasini bajaradi;
 *  - bo'lak yetishmasa yoki /api/men yo'q (eski deploy) bo'lsa `null` qaytaradi — chaqiruvchi hook eski endpointga qaytadi.
 * Mutatsiyadan keyingi `invalidateQueries(['men'|'sessiya'|'modullar'|…])` paketni ham tozalaydi (`menPaketniUla`).
 */
import type { QueryClient } from '@tanstack/react-query';
import type { Men } from './t2-men';
import type { Modul } from '../lib/modul-tur';
import type { SessiyaJavob } from '../lib/sessiya-holat';
import { menKeshKuzat, menKeshUrugla, menKeshYoz, type KeshAmal } from './men-kesh';

export type MenPaket = {
  ok: true; v: number;
  sessiya: SessiyaJavob & { platform_role?: string };
  men: Men | null;
  tizim_ruxsat: { ruxsat: boolean; superadmin: boolean } | null;
  kompaniya_id: number | null;
  modullar: Modul[] | null;
  tanlov: { tanlangan: string[]; tartib: string[]; versiya: number } | null;
  balanslar: Record<string, number> | null;
};
/** `sekin` - shlyuz DB javobini vaqtida olmadi (503 + sekin): eski endpointga qaytmasdan qayta so'raladi. */
export type PaketNatija = { holat: 'bor'; paket: MenPaket } | { holat: 'yoq' } | { holat: 'yoq_endpoint' } | { holat: 'sekin' } | { holat: 'xato'; xato: string };

/** Paket shuncha vaqt qayta ishlatiladi (bir yuklanishdagi hook'lar uchun); uzoq kesh — react-query staleTime (5 daqiqa). */
export const PAKET_DEDUPE_MS = 3_000;
const VAQT_MS = 20_000;
const KONTEKST_KALIT = 't2_kompaniya_kontekst'; // KompaniyaKontekst saqlagan oxirgi ish joyi

let songiKid: number | null = null;
const kesh = new Map<number, { t: number; n: PaketNatija }>();
const uchishda = new Map<number, Promise<PaketNatija>>();
const tinglovchilar = new Set<(p: MenPaket) => void>();

function saqlanganKid(): number | null {
  try {
    const p = JSON.parse(localStorage.getItem(KONTEKST_KALIT) || 'null') as { id?: unknown; global?: unknown } | null;
    return p && !p.global && typeof p.id === 'number' && p.id > 0 ? p.id : null;
  } catch { return null; }
}

/** Sinov va mutatsiyadan keyin. */
export function menPaketTozala(): void { kesh.clear(); }

async function sorov(kid: number | null): Promise<PaketNatija> {
  const ac = new AbortController();
  const taymer = setTimeout(() => ac.abort(), VAQT_MS);
  try {
    const r = await fetch('/api/men' + (kid ? `?kompaniya_id=${kid}` : ''), { signal: ac.signal, credentials: 'same-origin' });
    if (r.status === 401 || r.status === 403) return { holat: 'yoq' };
    if (r.status === 404 || r.status === 405) return { holat: 'yoq_endpoint' };
    if (r.status === 503 && (await r.clone().json().catch(() => null) as { sekin?: boolean } | null)?.sekin === true) return { holat: 'sekin' };
    if (!r.ok) return { holat: 'xato', xato: 'Server xatosi: ' + r.status };
    const j = await r.json().catch(() => null) as MenPaket | null;
    if (!j || j.ok !== true || !j.sessiya) return { holat: 'xato', xato: 'Server xatosi: javob oʻqilmadi' };
    return { holat: 'bor', paket: j };
  } catch (e) {
    return { holat: 'xato', xato: ac.signal.aborted ? 'Server javob bermadi (vaqt tugadi)' : (e instanceof Error ? e.message : 'Tarmoq xatosi') };
  } finally { clearTimeout(taymer); }
}

/**
 * Paketni oladi. `kid` — modul/tanlov/balans bo'lagi shu ish joyi uchun (berilmasa — oxirgi ma'lum ish joyi).
 * Bir xil `kid` uchun parallel chaqiruvlar bitta so'rovga birlashadi.
 */
export function menPaketOl(kid?: number | null): Promise<PaketNatija> {
  if (kid && kid > 0) { songiKid = kid; return paketKalit(kid); }
  /* Kid-siz chaqiruvchi (sessiya, men, tizim ruxsati) ish joyi bo'lagini talab qilmaydi: bir tik kutadi — shu paytgacha
   * ish joyi bilan so'rov (modul/tanlov) boshlangan bo'lsa, o'shanga qo'shiladi (bir yuklanishda 1 ta so'rov). */
  return new Promise<void>((r) => setTimeout(r, 0)).then(() => {
    const now = Date.now();
    for (const v of kesh.values()) if (now - v.t < PAKET_DEDUPE_MS) return v.n;
    for (const p of uchishda.values()) return p;
    if (songiKid == null) songiKid = saqlanganKid();
    return paketKalit(songiKid ?? 0);
  });
}

function paketKalit(k: number): Promise<PaketNatija> {
  const bor = kesh.get(k);
  if (bor && Date.now() - bor.t < PAKET_DEDUPE_MS) return Promise.resolve(bor.n);
  const u = uchishda.get(k);
  if (u) return u;
  const p = sorov(k || null).then((n) => {
    uchishda.delete(k);
    if (n.holat === 'bor') { kesh.set(k, { t: Date.now(), n }); tinglovchilar.forEach((f) => f(n.paket)); }
    return n;
  });
  uchishda.set(k, p);
  return p;
}
/** main.tsx: paket kelganda ikki balansni qobiq keshiga qo'yadi; mutatsiya invalidatsiyasi paketni tozalaydi.
 *  Qobiq oxirgi sessiya/profildan darhol chiziladi (men-kesh.ts). */
export function menPaketniUla(qc: QueryClient, amal?: KeshAmal): void {
  menKeshKuzat(amal);
  menKeshUrugla(qc);
  tinglovchilar.add((p) => {
    menKeshYoz(p, qc, amal);
    for (const [id, v] of Object.entries(p.balanslar ?? {})) qc.setQueryData(['qobiq-balans', Number(id)], v);
  });
  const KALITLAR = new Set(['men', 'sessiya', 'modullar', 'modullarim', 'tizim-xaritasi-ruxsat']);
  qc.getQueryCache().subscribe((e) => {
    if (e.type === 'updated' && e.action.type === 'invalidate' && KALITLAR.has(String(e.query.queryKey[0]))) menPaketTozala();
  });
}