/**
 * Ro'yxat manbasi (first-touch) - SERVER tomoni: mijoz yukini tekshirish, uzunlikni cheklash, referrerdan PII ni olib tashlash va
 * KANALni aniqlash. Mijozga ishonilmaydi: kanal doim shu yerda qayta hisoblanadi (mijoz yuborgan `kanal` e'tiborsiz).
 * Sof funksiyalar (Cloudflare Pages Functions va Vitest uchun umumiy). Mijoz tomoni: frontend/public/manba.js.
 */
import { yolMaxfiy } from '../maxfiy-yol';

export const KANALLAR =['google_ads', 'facebook', 'instagram', 'telegram', 'organic_search', 'direct', 'referral', 'ilova', 'boshqa', 'nomalum'] as const;
export type Kanal = (typeof KANALLAR)[number];
export const KLIK_TURLARI = ['gclid', 'fbclid', 'yclid', 'ttclid'] as const;

export type ManbaYuk = {
  kanal: Kanal;
  utm_source?: string; utm_medium?: string; utm_campaign?: string; utm_content?: string; utm_term?: string;
  klik_turi?: (typeof KLIK_TURLARI)[number]; klik_id?: string;
  referrer?: string; landing?: string; birinchi_tashrif?: string; til?: string; platforma: 'veb' | 'ilova'; ref_kod?: string;
};

const TOZA = (v: unknown, n: number): string => {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  // eslint-disable-next-line no-control-regex
  const s = String(v).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (s.includes('@')) return '';   // email ko'rinishidagi qiymat (PII) saqlanmaydi
  return s.slice(0, n);
};

/** "host/yo'l": query, hash, userinfo, port yo'q; '@' li va uzun raqamli (id) segmentlar tozalanadi; o'z domenimizdan o'tish - manba emas. */
export function referrerTozala(ref: unknown, ownHost = 'qurai.uz'): string {
  if (typeof ref !== 'string' || !ref) return '';
  let u: URL;
  try { u = new URL(ref); } catch {
    // «host/yo'l» ko'rinishi (mijoz allaqachon tozalagan) - https:// qo'shib qayta tekshiriladi
    try { u = new URL('https://' + ref); } catch { return ''; }
  }
  if (!['http:', 'https:', 'android-app:'].includes(u.protocol)) return '';
  const host = u.hostname.toLowerCase();
  if (!host || !host.includes('.') && u.protocol !== 'android-app:') return '';
  const h = host.replace(/^www\./, ''); const own = ownHost.toLowerCase().replace(/^www\./, '');
  if (h === own || h.endsWith('.' + own)) return '';
  let yol = u.pathname; try { yol = decodeURIComponent(u.pathname); } catch { /* xom yo'l */ }
  const segs = yol.split('/').filter(Boolean).map((s) => (s.includes('@') ? '' : /^\d{6,}$/.test(s) ? ':id' : s)).filter(Boolean);
  return (host + (segs.length ? yolMaxfiy('/' + segs.join('/')) : '')).slice(0, 200);
}

const landingTozala = (v: unknown): string => {
  const s = TOZA(v, 400).split('?')[0].split('#')[0];
  return s.startsWith('/') ? yolMaxfiy(s).slice(0, 200) : '';
};

const QIDIRUV = /(^|\.)(google|bing|yandex|duckduckgo|yahoo|ecosia|baidu|search\.brave)\.[a-z.]+$|^(www\.)?(google|bing|yandex|duckduckgo|yahoo|ecosia)\./;
const hostMos = (host: string, ...nomlar: string[]) => nomlar.some((n) => host === n || host.endsWith('.' + n));

/** Kanalni aniqlash: platforma -> to'lovli reklama belgilari (click id / utm) -> referrer -> ref kod -> direct. */
export function kanalAniqla(m: Omit<ManbaYuk, 'kanal'>): Kanal {
  if (m.platforma === 'ilova') return 'ilova';
  const src = (m.utm_source ?? '').toLowerCase(); const med = (m.utm_medium ?? '').toLowerCase();
  const pullik = /^(cpc|ppc|paid|paidsearch|paid_search|paidsocial|paid_social|cpm|display|banner|retargeting|ads?)$/.test(med);
  const organik = /^(organic|seo|none|search)$/.test(med);
  if (m.klik_turi === 'gclid') return 'google_ads';
  if (m.klik_turi === 'fbclid') return /insta|^ig$/.test(src) ? 'instagram' : 'facebook';
  if (/^google/.test(src)) return pullik ? 'google_ads' : organik ? 'organic_search' : 'boshqa';
  if (/instagram|^ig$/.test(src)) return 'instagram';
  if (/facebook|^fb$|^meta$/.test(src)) return 'facebook';
  if (/telegram|^tg$|^t\.me$/.test(src)) return 'telegram';
  if (m.klik_turi === 'yclid' || m.klik_turi === 'ttclid') return 'boshqa';
  if (src && /^(yandex|bing|duckduckgo|yahoo)/.test(src) && organik) return 'organic_search';
  if (src || med || m.utm_campaign) return 'boshqa';
  const host = (m.referrer ?? '').split('/')[0].toLowerCase();
  if (host) {
    if (QIDIRUV.test(host)) return 'organic_search';
    if (hostMos(host, 'instagram.com')) return 'instagram';
    if (hostMos(host, 'facebook.com', 'fb.com', 'fb.me', 'messenger.com')) return 'facebook';
    if (hostMos(host, 't.me', 'telegram.org', 'telegram.me', 'telegra.ph')) return 'telegram';
    return 'referral';
  }
  if (m.ref_kod) return 'referral';
  return 'direct';
}

export type ManbaKirish = { raw?: unknown; ilovaSarlavha?: string | null; ownHost?: string };

/** Xom mijoz yukini (yoki cookie JSON) tekshirib, cheklab va kanalni aniqlab qaytaradi. Platforma sarlavhasi (`X-Smeta-Desktop-Version`) -> 'ilova'. */
export function manbaTozala({ raw, ilovaSarlavha, ownHost = 'qurai.uz' }: ManbaKirish): ManbaYuk {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const m: Omit<ManbaYuk, 'kanal'> = { platforma: ilovaSarlavha && ilovaSarlavha.trim() ? 'ilova' : 'veb' };
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const) { const v = TOZA(o[k], 100); if (v) m[k] = v; }
  const turi = KLIK_TURLARI.find((x) => x === o.klik_turi);
  const klikId = TOZA(o.klik_id, 100);
  if (turi && klikId) { m.klik_turi = turi; m.klik_id = klikId; }
  const refKod = TOZA(o.ref_kod, 100); if (refKod) m.ref_kod = refKod;
  const referrer = referrerTozala(o.referrer, ownHost); if (referrer) m.referrer = referrer;
  const landing = landingTozala(o.landing); if (landing) m.landing = landing;
  const til = TOZA(o.til, 10); if (til) m.til = til;
  if (typeof o.birinchi_tashrif === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(o.birinchi_tashrif) && !Number.isNaN(Date.parse(o.birinchi_tashrif))) m.birinchi_tashrif = new Date(o.birinchi_tashrif).toISOString();
  return { kanal: kanalAniqla(m), ...m };
}

/** `qurai_manba` cookie qiymatidan xom yuk (decode + JSON). Yaroqsiz - undefined. */
export function manbaCookieOqi(cookieSarlavha: string | null | undefined): unknown {
  const mt = /(?:^|;\s*)qurai_manba=([^;]*)/.exec(cookieSarlavha ?? '');
  if (!mt || mt[1].length > 3000) return undefined;
  try { return JSON.parse(decodeURIComponent(mt[1])); } catch { return undefined; }
}
