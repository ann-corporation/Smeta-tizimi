/**
 * QOBIQ REESTRI — sof ma'lumot va sof funksiyalar (React yo'q). Yangi Telegramsimon qobiq (/q/*) eski admin qobig'iga
 * PARALLEL quriladi (egasi 08.12: eski menyu turadi). Bo'limlar, chiplar, «+» bandlari va Asboblar panjarasi
 * `qobiq-reestr.json` da — Windows (Compose) keyingi qadamda shu faylni o'qiydi. Sahifa kalitlari lib/reestr/sahifa.ts
 * (SAHIFALAR) dan; ruxsat va modul filtri menyu bilan BIR xil funksiya (navFiltr.sahifaKorinadi) — yangi ruxsat qoidasi yo'q.
 */
import reestrJson from './qobiq-reestr.json';
import { SAHIFALAR } from '../lib/reestr/sahifa';
import { NAV_SAHIFALAR } from '../lib/nav/navReestr';
import { ruxsatlar, sahifaKorinadi, type NavKontekst } from '../lib/nav/navFiltr';
import { sozlamaOl, sozlamaYoz } from '../lib/sozlama/foydalanuvchi-sozlama';

/** v3 (Variant A): 7 bo'lim. elgi — lucide nomi (ikonlar.ts / QIcons.kt); kim — ko'rinish qoidasi (bolimKorinish.ts); 	abbar:false — telefon tabbariga chiqmaydi. */
export type QobiqBolimKod = 'bosh' | 'suhbat' | 'asboblar' | 'logistika' | 'ai' | 'kompaniya' | 'pult' | 'men';
export type QobiqBolim = { kod: QobiqBolimKod; belgi: string; nom: string; yol: string; uy?: true; kim: 'hamma' | 'ruxsatli' | 'superadmin'; platforma: string[]; tabbar?: false };
export type SuhbatChipKod = 'hammasi' | 'obyektlar' | 'shaxsiy' | 'kanallar' | 'botlar';
export type BoshChipKod = 'hammasi' | 'obyektlar' | 'odamlar';
export type ObyektTab = { kod: string; nom: string; sahifa: string; obyektYolda?: true };
export type QoshishBand = { kod: string; nom: string; yol?: string; sahifa?: string };
export type AsbobGuruhi = { guruh: string; sahifalar: readonly string[] };
/** F2 Obyekt sahifasi: `sahifa: null` — tab o'z ekraniga ega; `faqatTomon` — obyekt egasi bo'lmagan tomonga ham ko'rinadi (munosabat belgilaydi). */
export type ObyektSahifaTab = { kod: 'holat' | 'fakt' | 'hujjatlar' | 'boshqa' | 'bitimlar'; nom: string; sahifa: string | null; faqatTomon?: true };
export type ObyektHujjatTugma = { kod: string; nom: string; sahifa: string };
/** `boshqaTugmalari` — eski obyekt tablari (F-2 tayyorlash, Pul, Ombor): «Boshqa» tabida plitkalar, mavjud sahifa o'ng oynada. */
export type ObyektSahifaReestr = { tablar: ObyektSahifaTab[]; hujjatTugmalari: ObyektHujjatTugma[]; boshqaTugmalari: ObyektHujjatTugma[] };

export type SozlamaQatlamKod = 'men' | 'kompaniya' | 'pult';
export type SozlamaQatlam = { kod: SozlamaQatlamKod; belgi: string; nom: string; yol: string; kim: 'hamma' | 'ruxsatli' | 'superadmin'; platforma: string[] };
export type SozlamaBolim = { qatlam: SozlamaQatlamKod; kod: string; nom: string; izoh?: string; ruxsat?: string };
export type SozlamaReestr = { qatlamlar: SozlamaQatlam[]; bolimlar: SozlamaBolim[] };
type Reestr = {
  versiya: number;
  bolimlar: QobiqBolim[];
  boshChiplari: { kod: BoshChipKod; nom: string }[];
  suhbatChiplari: { kod: SuhbatChipKod; nom: string }[];
  obyektTablari: ObyektTab[];
  asbobNomlari: Record<string, string>;
  qoshish: QoshishBand[];
  tarmoq: string[];
  sozlama: SozlamaReestr;
  obyektlarUmumiy: string;
  obyektSahifa: ObyektSahifaReestr;
  asboblar: AsbobGuruhi[];
};

export const QOBIQ_REESTR = reestrJson as unknown as Reestr;
export const QOBIQ_BOLIMLAR: readonly QobiqBolim[] = QOBIQ_REESTR.bolimlar;
export const QOBIQ_UY: QobiqBolim = QOBIQ_BOLIMLAR.find((b) => b.uy) ?? QOBIQ_BOLIMLAR[0];

/** /q/<bo'lim>/… yo'lidan bo'lim kodi (aniqlanmasa — uy bo'limi). */
export function bolimYoldan(pathname: string): QobiqBolimKod {
  const m = /^\/q\/([^/?#]+)/.exec(pathname);
  const kod = m?.[1] === 'a' ? 'asboblar' : m?.[1] === 'bitim' ? 'suhbat' : m?.[1];
  if (/^\/q\/a\/(yuk-(birjasi|chaqirish|dispetcher|reys)|haydovchi)(\/|$)/.test(pathname)) return 'logistika';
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
  return { kalit: sh.kalit, nom: QOBIQ_REESTR.asbobNomlari[sh.kalit] ?? sh.nom, yol: sh.yol, qobiqYol: qobiqYoliga(sh.yol) };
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

/** Obyekt ocha oladimi (server ham aynan `object.write` so'raydi). Ish joyi tanlanmagan odam — o'zinikini ochadi, to'silmaydi. Faqat ko'rinish. */
export const obyektOchaOladi = (nk: NavKontekst): boolean => nk.superadmin || !nk.rol || ruxsatlar(nk).includes('object.write');

/** «+» tugmasi: mavjud oqimi bor bandlar (sahifasi ko'rinmaydigan va ruxsati yo'q band yashiriladi). */
export type QoshishKorinadi = { kod: string; nom: string; qobiqYol: string };
export function qoshishBandlari(nk: NavKontekst): QoshishKorinadi[] {
  return QOBIQ_REESTR.qoshish.flatMap((b): QoshishKorinadi[] => {
    const s = b.sahifa ? sahifaKalitKorinadi(b.sahifa, nk) : null;
    if (b.kod === 'obyekt' && !obyektOchaOladi(nk)) return []; // buxgalter, buyurtmachi...: sahifani ko'radi, obyekt ochmaydi
    if (b.sahifa && !s) return []; // sahifa ruxsati/moduli yo'q — band yashiriladi (yol bo'lsa ham)
    if (b.yol) return [{ kod: b.kod, nom: b.nom, qobiqYol: b.yol }];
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

/** 17.12 (egasi qarori): yangi ko'rinish (/q) — sukut. Faqat «Eski ko'rinish» ni ochiq tanlagan ('0') foydalanuvchi /admin da qoladi. */
export function qobiqTanlandimi(uid: number | null | undefined): boolean {
  try { return localStorage.getItem(k(uid)) !== '0'; } catch { return true; }
}
export function qobiqTanlovQoy(uid: number | null | undefined, yoqiq: boolean): void {
  try { localStorage.setItem(k(uid), yoqiq ? '1' : '0'); } catch { /* xotira yopiq */ }
}

/** Qobiq asbob oynasi (iframe) ichidamizmi: faqat BIZ ochgan oyna (`name`) — Telegram Mini App kabi boshqa iframelar emas. */
export const QOBIQ_OYNA_NOMI = 'qobiq-oyna';
export function qobiqOynaMi(w: { name?: string; self?: unknown; top?: unknown } | undefined = typeof window === 'undefined' ? undefined : window): boolean {
  try { return !!w && w.name === QOBIQ_OYNA_NOMI && w.self !== w.top; } catch { return false; }
}

/* ---------- Obyekt konteksti (PR-A): tab -> mavjud sahifa SHU obyekt bilan ---------- */

/** Obyekt tabi manzili: sahifa o'z `?obyekt=` (PTO scope) parametrini o'qiydi; holat sahifasi yo'lda (`/admin/holat/<id>`). */
export function obyektSahifaManzili(adminYol: string, obyektId: number, loyihaId?: number | null, obyektYolda = false): string {
  const q = new URLSearchParams();
  if (!obyektYolda) q.set('obyekt', String(obyektId));
  if (loyihaId != null && loyihaId > 0) q.set('loyiha', String(loyihaId));
  const yol = obyektYolda ? `${adminYol}/${obyektId}` : adminYol;
  const qs = q.toString();
  return qs ? `${yol}?${qs}` : yol;
}

export type ObyektTabKorinadi = { kod: string; nom: string; manzil: string };

/** Obyekt tablari: faqat shu foydalanuvchiga ko'rinadigan sahifalar (ruxsat/modul — menyu bilan bir xil filtr). */
export function obyektTablari(nk: NavKontekst, obyektId: number, loyihaId?: number | null): ObyektTabKorinadi[] {
  return QOBIQ_REESTR.obyektTablari.flatMap((tb): ObyektTabKorinadi[] => {
    const s = sahifaKalitKorinadi(tb.sahifa, nk);
    return s ? [{ kod: tb.kod, nom: tb.nom, manzil: obyektSahifaManzili(s.yol, obyektId, loyihaId, tb.obyektYolda === true) }] : [];
  });
}

/** Asbob (obyekt sahifasi) uchun `?obyekt=` qo'shilgan manzil; sahifada obyekt allaqachon bo'lsa — o'zgarmaydi. */
export function obyektQoshilgan(manzil: string, obyektId: number | null): string {
  if (obyektId == null || !/^\/admin\/[A-Za-z0-9_\-/]+(\?[^#\s]*)?$/.test(manzil)) return manzil;
  const [yol, qs = ''] = manzil.split('?');
  const q = new URLSearchParams(qs);
  if (q.has('obyekt')) return manzil;
  q.set('obyekt', String(obyektId));
  return `${yol}?${q.toString()}`;
}

/** Sahifa obyektga bog'liqmi (asbob oynasidagi «Obyekt» tanlagichi shuning uchun chiqadi). */
export function obyektSahifasiMi(adminYol: string): boolean {
  const sh = SAHIFALAR.find((x) => x.yol === adminYol.split('?')[0]);
  return sh?.ishJoyi === 'obyekt';
}

/* ---------- Brauzer xotirasi: qadab qo'yish, oxirgi ishlatilganlar, oxirgi obyekt (har foydalanuvchi + ish joyi) ---------- */

const xKalit = (nom: string, uid: number | null | undefined, kid: number | null | undefined) => `qurai-qobiq-${nom}:${uid ?? 'anon'}:${kid ?? 'g'}`;
function xOl<T>(kalit: string, boshlangich: T): T {
  try { const v = localStorage.getItem(kalit); return v ? (JSON.parse(v) as T) : boshlangich; } catch { return boshlangich; }
}
function xYoz(kalit: string, v: unknown): void { try { localStorage.setItem(kalit, JSON.stringify(v)); } catch { /* xotira yopiq */ } }

export const pinOl = (uid: number | null | undefined, kid: number | null | undefined): string[] => {
  const v = xOl<unknown>(xKalit('pin', uid, kid), []);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
};
export function pinAlmashtir(uid: number | null | undefined, kid: number | null | undefined, kalit: string): string[] {
  const hozir = pinOl(uid, kid);
  const yangi = hozir.includes(kalit) ? hozir.filter((x) => x !== kalit) : [...hozir, kalit];
  xYoz(xKalit('pin', uid, kid), yangi);
  return yangi;
}

export type Oxirgi = { tur: 'asbob' | 'obyekt'; kalit: string; nom: string; yol: string };
export const OXIRGI_MAX = 6;
export const oxirgiOl = (uid: number | null | undefined, kid: number | null | undefined): Oxirgi[] => {
  const v = xOl<unknown>(xKalit('oxirgi', uid, kid), []);
  return Array.isArray(v) ? (v as Oxirgi[]).filter((x) => x && typeof x.kalit === 'string' && typeof x.yol === 'string' && typeof x.nom === 'string') : [];
};
/** Oxirgi ishlatilganlar ro'yxati (sof): yangisi boshida, takror yo'q, OXIRGI_MAX gacha. */
export function oxirgiQosh(royxat: readonly Oxirgi[], yangi: Oxirgi): Oxirgi[] {
  return [yangi, ...royxat.filter((x) => !(x.tur === yangi.tur && x.kalit === yangi.kalit))].slice(0, OXIRGI_MAX);
}
export function oxirgiYoz(uid: number | null | undefined, kid: number | null | undefined, yangi: Oxirgi): Oxirgi[] {
  const r = oxirgiQosh(oxirgiOl(uid, kid), yangi);
  xYoz(xKalit('oxirgi', uid, kid), r);
  return r;
}

/** Oxirgi obyekt — YAGONA sozlama (`oxirgi_obyekt`, umumiy/kontekst/oxirgiObyekt.ts bilan bir xil yozuv): mahalliy darhol, server fonda. */
export const oxirgiObyektOl = (uid: number | null | undefined, kid: number | null | undefined): number | null => {
  const v = sozlamaOl<{ objectId?: unknown }>(uid, kid, 'oxirgi_obyekt');
  const id = Number(v?.objectId);
  if (Number.isSafeInteger(id) && id > 0) return id;
  const eski = Number(xOl<unknown>(xKalit('oxirgi-obyekt', uid, kid), null));   // eski mahalliy kalit: qiymat yo'qolmasin
  return Number.isSafeInteger(eski) && eski > 0 ? eski : null;
};
export const oxirgiObyektYoz = (uid: number | null | undefined, kid: number | null | undefined, id: number): void => {
  const v = sozlamaOl<{ objectId?: unknown; periodId?: unknown }>(uid, kid, 'oxirgi_obyekt');
  sozlamaYoz(uid, kid, 'oxirgi_obyekt', { objectId: id, periodId: v?.objectId === id && typeof v.periodId === 'string' ? v.periodId : null });
};
