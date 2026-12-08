/**
 * QOBIQ REESTRI — sof ma'lumot va sof funksiyalar (React yo'q). Yangi Telegramsimon qobiq (/q/*) eski admin qobig'iga
 * PARALLEL quriladi (egasi 08.12: eski menyu turadi). Bo'limlar, chiplar, «+» bandlari va Asboblar panjarasi
 * `qobiq-reestr.json` da — Windows (Compose) keyingi qadamda shu faylni o'qiydi. Sahifa kalitlari lib/reestr/sahifa.ts
 * (SAHIFALAR) dan; ruxsat va modul filtri menyu bilan BIR xil funksiya (navFiltr.sahifaKorinadi) — yangi ruxsat qoidasi yo'q.
 */
import reestrJson from './qobiq-reestr.json';
import { SAHIFALAR } from '../lib/reestr/sahifa';
import { NAV_SAHIFALAR } from '../lib/nav/navReestr';
import { sahifaKorinadi, type NavKontekst } from '../lib/nav/navFiltr';

export type QobiqBolimKod = 'suhbatlar' | 'obyektlar' | 'tarmoq' | 'asboblar';
export type QobiqBolim = { kod: QobiqBolimKod; belgi: string; nom: string; yol: string; uy?: true };
export type SuhbatChipKod = 'hammasi' | 'obyektlar' | 'shaxsiy' | 'kanallar' | 'botlar';
export type QoshishBand = { kod: string; nom: string; yol?: string; sahifa?: string };
export type AsbobGuruhi = { guruh: string; sahifalar: readonly string[] };

type Reestr = {
  versiya: number;
  bolimlar: QobiqBolim[];
  suhbatChiplari: { kod: SuhbatChipKod; nom: string }[];
  qoshish: QoshishBand[];
  tarmoq: string[];
  obyektlarUmumiy: string;
  asboblar: AsbobGuruhi[];
};

export const QOBIQ_REESTR = reestrJson as unknown as Reestr;
export const QOBIQ_BOLIMLAR: readonly QobiqBolim[] = QOBIQ_REESTR.bolimlar;
export const QOBIQ_UY: QobiqBolim = QOBIQ_BOLIMLAR.find((b) => b.uy) ?? QOBIQ_BOLIMLAR[0];

/** /q/<bo'lim>/… yo'lidan bo'lim kodi (aniqlanmasa — uy bo'limi). */
export function bolimYoldan(pathname: string): QobiqBolimKod {
  const m = /^\/q\/([^/?#]+)/.exec(pathname);
  const kod = m?.[1] === 'a' ? 'asboblar' : m?.[1];
  const topildi = QOBIQ_BOLIMLAR.find((b) => b.kod === kod);
  return (topildi ?? QOBIQ_UY).kod;
}

/* ---------- Sahifalar (asboblar) ---------- */

export type AsbobSahifa = { kalit: string; nom: string; yol: string; qobiqYol: string };

/** `/admin/xyz?x=1` -> `/q/a/xyz?x=1` (asbob qobiq ichida, o'ng oynada ochiladi). */
export function qobiqYoliga(adminYol: string): string {
  return adminYol.startsWith('/admin/') ? '/q/a/' + adminYol.slice('/admin/'.length) : adminYol;
}

/**
 * `/q/a/<splat>` dan iframe manzili. Faqat `/admin/` ichki yo'li (harf, raqam, - _ / :) — boshqa hech narsa o'tmaydi
 * (ochiq yo'naltirish/`..` yo'q). Yaroqsiz bo'lsa null.
 */
export function oynaManzili(splat: string, search = ''): string | null {
  const s = splat.replace(/^\/+|\/+$/g, '');
  if (!s || !/^[A-Za-z0-9_\-/]+$/.test(s) || s.split('/').some((x) => x === '' || x === '.' || x === '..')) return null;
  return `/admin/${s}${/^\?[^#\s]*$/.test(search) ? search : ''}`;
}

/** Sahifa kaliti shu kontekstda KO'RINADIMI (modul, ruxsat, rol — menyu bilan bir xil filtr). Reestrda yo'q kalit -> yo'q. */
export function sahifaKalitKorinadi(kalit: string, nk: NavKontekst): AsbobSahifa | null {
  const sh = SAHIFALAR.find((x) => x.kalit === kalit);
  if (!sh) return null;
  const nav = NAV_SAHIFALAR.find((x) => x.yol === sh.yol);
  if (!nav || !sahifaKorinadi(nav.guruh, nav.yol, nk)) return null;
  return { kalit: sh.kalit, nom: sh.nom, yol: sh.yol, qobiqYol: qobiqYoliga(sh.yol) };
}

export type AsbobGuruhiKorinadi = { guruh: string; sahifalar: AsbobSahifa[] };

/** Asboblar panjarasi: bo'sh guruhlar tushib qoladi. */
export function asboblarPanjarasi(nk: NavKontekst, guruhlar: readonly AsbobGuruhi[] = QOBIQ_REESTR.asboblar): AsbobGuruhiKorinadi[] {
  return guruhlar
    .map((g) => ({ guruh: g.guruh, sahifalar: g.sahifalar.flatMap((k) => { const s = sahifaKalitKorinadi(k, nk); return s ? [s] : []; }) }))
    .filter((g) => g.sahifalar.length > 0);
}

/** Tarmoq bo'limi sahifalari (katalog va hamkorlar — reestrda bo'lsa; yo'q bo'lsa jim tushib qoladi). */
export function tarmoqSahifalari(nk: NavKontekst): AsbobSahifa[] {
  return QOBIQ_REESTR.tarmoq.flatMap((k) => { const s = sahifaKalitKorinadi(k, nk); return s ? [s] : []; });
}

/** «+» tugmasi: mavjud oqimi bor bandlar (sahifasi ko'rinmaydigan band yashiriladi). */
export type QoshishKorinadi = { kod: string; nom: string; qobiqYol: string };
export function qoshishBandlari(nk: NavKontekst): QoshishKorinadi[] {
  return QOBIQ_REESTR.qoshish.flatMap((b): QoshishKorinadi[] => {
    if (b.yol) return [{ kod: b.kod, nom: b.nom, qobiqYol: b.yol }];
    const s = b.sahifa ? sahifaKalitKorinadi(b.sahifa, nk) : null;
    return s ? [{ kod: b.kod, nom: b.nom, qobiqYol: s.qobiqYol }] : [];
  });
}

/* ---------- Suhbat chiplari ---------- */

export type ChipElement = { turi: 'dm' | 'guruh'; kompaniya_id: number | null };

/**
 * Suhbat qaysi chipga tegishli (mavjud ma'lumotdan). Hozir suhbat ma'lumotida obyekt, kanal yoki bot belgisi YO'Q,
 * shuning uchun faqat «Shaxsiy» (1:1 va shaxsiy guruh) hosil bo'ladi; qolgan chiplar ma'lumot paydo bo'lguncha yashirin.
 */
export function suhbatSinfi(e: ChipElement): SuhbatChipKod | null {
  if (e.turi === 'dm') return 'shaxsiy';
  return e.kompaniya_id == null ? 'shaxsiy' : null;
}

export type ChipSoni = { kod: SuhbatChipKod; nom: string; soni: number };

/** Ma'lumoti bor chiplar (Hammasi — doim, ro'yxat bo'sh bo'lmasa). */
export function suhbatChiplari(royxat: readonly ChipElement[]): ChipSoni[] {
  const soni = new Map<SuhbatChipKod, number>();
  for (const e of royxat) { const k = suhbatSinfi(e); if (k) soni.set(k, (soni.get(k) ?? 0) + 1); }
  return QOBIQ_REESTR.suhbatChiplari
    .map((c) => ({ ...c, soni: c.kod === 'hammasi' ? royxat.length : (soni.get(c.kod) ?? 0) }))
    .filter((c) => c.soni > 0);
}

export function chipFiltr<T extends ChipElement>(royxat: readonly T[], chip: SuhbatChipKod): T[] {
  return chip === 'hammasi' ? [...royxat] : royxat.filter((e) => suhbatSinfi(e) === chip);
}

/* ---------- Ish joyi tanlagichi ---------- */

/** Sinov (test) ish joylari («SINOV — … (test)») ro'yxatda ko'rsatilmaydi; hozir tanlangani istisno (yo'qolib qolmasin). */
export const sinovIshJoyi = (nom: string): boolean => /^\s*SINOV\b/i.test(nom);

export function korinadiganIshJoylari<T extends { id: number; nom: string }>(royxat: readonly T[], joriyId: number | null): T[] {
  return royxat.filter((k) => k.id === joriyId || !sinovIshJoyi(k.nom));
}

/* ---------- Ko'rinish tanlovi (har foydalanuvchi uchun, brauzerda) ---------- */

const KALIT = 'qurai-qobiq-korinish';
const k = (uid: number | null | undefined) => `${KALIT}:${uid ?? 'anon'}`;

export function qobiqTanlandimi(uid: number | null | undefined): boolean {
  try { return localStorage.getItem(k(uid)) === '1'; } catch { return false; }
}
export function qobiqTanlovQoy(uid: number | null | undefined, yoqiq: boolean): void {
  try { localStorage.setItem(k(uid), yoqiq ? '1' : '0'); } catch { /* xotira yopiq */ }
}

/** Qobiq asbob oynasi (iframe) ichidamizmi: faqat BIZ ochgan oyna (`name`) — Telegram Mini App kabi boshqa iframelar emas. */
export const QOBIQ_OYNA_NOMI = 'qobiq-oyna';
export function qobiqOynaMi(w: { name?: string; self?: unknown; top?: unknown } | undefined = typeof window === 'undefined' ? undefined : window): boolean {
  try { return !!w && w.name === QOBIQ_OYNA_NOMI && w.self !== w.top; } catch { return false; }
}
