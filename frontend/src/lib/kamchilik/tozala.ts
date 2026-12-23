/**
 * «Kamchilik ayting» — tozalash (mijoz VA server uchun yagona manba). Sir, token, email, telefon va uzun raqam yashiriladi;
 * URL dan query/hash olib tashlanadi, raqamli bo'laklar `:id` bo'ladi. Bazada ham ikkinchi qatlam bor (_t2_kamchilik_sir_tozala_v1).
 */
import { yolMaxfiy } from '../maxfiy-yol';

export const MAX_HARAKAT = 20;
export const MAX_XATO = 10;

export function sirTozala(s: unknown, max = 300): string {
  return String(s ?? '')
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}(\.[A-Za-z0-9_-]*)?/g, '[token]')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '$1 [token]')
    .replace(/\b(sb_[A-Za-z0-9_-]{12,}|sk-[A-Za-z0-9_-]{12,}|[A-Fa-f0-9]{32,}|[A-Za-z0-9_-]{40,})\b/g, '[kalit]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\+?\d[\d ()-]{8,}\d/g, '[tel]')
    .replace(/\d[\d ,.]{4,}\d/g, '[raqam]')
    .replace(/\s+/g, ' ').trim().slice(0, max);
}

/** URL/yo'l: faqat pathname; raqamli va uzun bo'laklar `:id`. Tana, query, hash — hech qachon. */
export function yolTozala(url: unknown): string {
  const xom = yolMaxfiy(String(url ?? '').split('#')[0].split('?')[0].replace(/^[a-z]+:\/\/[^/]+/i, ''));
  const yol = xom.split('/').map((b) => (/^\d+$/.test(b) || /^[0-9a-f-]{16,}$/i.test(b) || b.length > 32 ? ':id' : b)).join('/');
  return yol.slice(0, 200) || '/';
}

export type Harakat = { t: 'nav' | 'bosish' | 'forma'; yol: string; belgi?: string; ago: number };
export type KonsolXato = { xabar: string; ago: number };
export type ApiXato = { m: string; yol: string; s: number; ago: number };

/** Konsol xatosi matni: sirlar va raqamlar tozalanadi, uzunligi cheklanadi. */
export const konsolXatoTozala = (xabar: unknown, ago: number): KonsolXato => ({ xabar: sirTozala(xabar, 200), ago: Math.max(0, Math.round(ago)) });
/** Muvaffaqiyatsiz API chaqiruvi: FAQAT usul + yo'l + status (tana, query, sarlavha, token yo'q). */
export const apiXatoTozala = (m: unknown, url: unknown, s: unknown, ago: number): ApiXato => ({
  m: String(m ?? 'GET').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8) || 'GET', yol: yolTozala(url), s: Number.isFinite(Number(s)) ? Math.trunc(Number(s)) : 0, ago: Math.max(0, Math.round(ago)),
});

/** Halqa bufer: oxirgi `n` ta yozuv. */
export function halqa<T>(n: number) {
  const a: T[] = [];
  return { push(x: T) { a.push(x); if (a.length > n) a.shift(); }, ol: (): T[] => a.slice(), tozala() { a.length = 0; } };
}
