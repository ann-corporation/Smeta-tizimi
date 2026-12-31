/**
 * Interfeys tili (egasi, 2026-10-02): o'zbek (lotin — asosiy manba), o'zbek (kirill — avtomatik), rus, ingliz.
 *
 * QOIDA (docs: AGENTS.md "Til qoidasi"):
 *  • Interfeysdagi har matn `t('Oʻzbekcha lotin matn')` orqali — kalit = o'zbek lotin matnning o'zi.
 *  • Rus/ingliz tarjima — `lugat/ru.json`, `lugat/en.json` + YANGI matnlar `lugat/qism/<mavzu>.json` ga
 *    (`{ "kalit": { "ru": "...", "en": "..." } }`, har ish o'z fayli — PR lar ziddiyatsiz). Topilmasa — o'zbekcha ko'rinadi.
 *  • O'zbek kirill — `lotinKirill()` bilan avtomatik; qoidaga sig'maganlari `lugat/kirill-istisno.json`.
 *  • Rasmiy hujjatlar (F2, F3, M-29, akt…) — RUS tilida qoladi, bu yerga kirmaydi; smeta ma'lumoti tarjima qilinmaydi.
 *  • Til almashganda ilova qayta chiziladi (`TilChegarasi`), shuning uchun `t()` ni render ichida chaqirish kifoya.
 */
import { useSyncExternalStore } from 'react';
import { lugatHolat } from './lugat-holat';
import kirillIstisno from './lugat/kirill-istisno.json';
import { lotinKirill, sozIstisnolariniQoy } from './lotin-kirill';

export type Til = 'uz' | 'uz-Cyrl' | 'ru' | 'en';
export const TILLAR: { kod: Til; nom: string; qisqa: string }[] = [
  { kod: 'uz', nom: 'Oʻzbekcha', qisqa: 'UZ' },
  { kod: 'uz-Cyrl', nom: 'Ўзбекча', qisqa: 'ЎЗ' },
  { kod: 'ru', nom: 'Русский', qisqa: 'RU' },
  { kod: 'en', nom: 'English', qisqa: 'EN' },
];

/* Tez yuklash (2026-10-30): ru/en lug'ati (~1 MB) boshlang'ich bundle'da emas — faqat kerak bo'lganda
 * dinamik yuklanadi. O'zbek (lotin/kirill) lug'atsiz ishlaydi. `main.tsx` tanlangan tilni render'dan
 * OLDIN `tilTayyorla()` bilan yuklaydi — tarjimasiz «miltillash» bo'lmaydi. */
type LugatTili = 'ru' | 'en';
const lugatVada: Partial<Record<LugatTili, Promise<void>>> = {};
function lugatKerak(til: Til): til is LugatTili { return til === 'ru' || til === 'en'; }
const lugatBor = (til: LugatTili): boolean => lugatHolat.lugat?.[til] !== undefined;

/** Lug'atni yuklaydi (har til bir marta). `til` berilsa — faqat o'sha til (2026-12-30: rus tilidagi odam ingliz lug'atini kutmaydi). */
export function lugatniYukla(til?: LugatTili): Promise<void> {
  if (!til) return Promise.all([lugatniYukla('ru'), lugatniYukla('en')]).then(() => undefined);
  if (lugatBor(til)) return Promise.resolve();
  return lugatVada[til] ??= (til === 'ru' ? import('./lugat/til-ru') : import('./lugat/til-en'))
    .then((m) => { lugatHolat.lugat = { ...lugatHolat.lugat, [til]: m.default }; })
    .finally(() => { delete lugatVada[til]; });
}
let kutilayotgan: Til | null = null; // lug'at yuklanayotganda oxirgi so'ralgan til
const ISTISNO = kirillIstisno as { sozlar: Record<string, string>; matnlar: Record<string, string> };
sozIstisnolariniQoy(ISTISNO.sozlar ?? {});

const KALIT = 'til';
function boshlangich(): Til {
  // Statik /ru landing «Начать» tugmasi `/?til=ru` ga olib keladi: shu havola tilni belgilaydi (va eslab qoladi).
  try {
    const q = typeof document !== 'undefined' ? new URLSearchParams(document.location.search).get('til') : null;
    if (q === 'uz' || q === 'ru' || q === 'en') { try { localStorage.setItem(KALIT, q); } catch { /* xotira yopiq */ } return q; }
  } catch { /* URL o'qilmadi */ }
  try {
    const s = localStorage.getItem(KALIT);
    if (s && TILLAR.some((x) => x.kod === s)) return s as Til;
  } catch { /* xotira yopiq */ }
  return 'uz';
}

let joriy: Til = boshlangich();
if (typeof document !== 'undefined') document.documentElement.lang = joriy;
const tinglovchilar = new Set<() => void>();
const kirillKesh = new Map<string, string>();

function yangila(til: Til, saqla: boolean): void {
  // Lug'at hali yuklanmagan bo'lsa — avval yuklab, keyin almashtiramiz (yarim tarjima ko'rinmasin).
  if (lugatKerak(til) && !lugatBor(til)) {
    kutilayotgan = til;
    xabarBer(); // til tanlagichi «yuklanmoqda» holatini ko'rsatadi
    void lugatniYukla(til).then(
      () => {
        if (kutilayotgan !== til) return;
        kutilayotgan = null;
        const oldin = joriy;
        yangila(til, saqla);
        // Boshlang'ich yuklash yiqilgan (joriy allaqachon ru/en) — til o'zgarmadi, lekin lug'at keldi: qayta chizamiz.
        if (oldin === til) xabarBer();
      },
      (e) => { if (kutilayotgan === til) { kutilayotgan = null; xabarBer(); } console.error('[til] lug\'at yuklanmadi', e); });
    return;
  }
  if (kutilayotgan !== null) { kutilayotgan = null; xabarBer(); }
  if (til === joriy) return;
  joriy = til;
  kirillKesh.clear();
  if (saqla) try { localStorage.setItem(KALIT, til); } catch { /* xotira yopiq */ }
  if (typeof document !== 'undefined') document.documentElement.lang = til;
  xabarBer();
}
function xabarBer(): void { tinglovchilar.forEach((f) => f()); }

/** Bitta foydalanuvchi bir necha tabda ishlasa, ko‘rinish tili ham bir xil qoladi. */
if (typeof window !== 'undefined') window.addEventListener('storage', (event: { key: string | null; newValue: string | null }) => {
  if (event.key !== KALIT || !event.newValue) return;
  if (TILLAR.some((x) => x.kod === event.newValue)) yangila(event.newValue as Til, false);
});

export function tilOl(): Til { return joriy; }

/** Ilova chizilishidan oldin: joriy til ru/en bo'lsa lug'atni yuklaydi. Xato bo'lsa ham ilova ochiladi (o'zbekcha). */
export function tilTayyorla(): Promise<void> {
  return lugatKerak(joriy) ? lugatniYukla(joriy).catch((e) => console.error('[til] lug\'at yuklanmadi', e)) : Promise.resolve();
}

export function tilQoy(til: Til): void {
  yangila(til, true);
}

function tilObuna(f: () => void): () => void { tinglovchilar.add(f); return () => { tinglovchilar.delete(f); }; }

/** Joriy til uchun lug'at tayyormi (uz/uz-Cyrl — doim). `TilChegarasi` kaliti: lug'at kech kelsa ham qayta chiziladi. */
export function lugatTayyormi(): boolean { return !lugatKerak(joriy) || lugatBor(joriy); }
/** Lug'at yuklanayotgan bo'lsa — so'ralgan til (til tanlagichidagi kichik «yuklanmoqda» holati uchun). */
export function kutilayotganTil(): Til | null { return kutilayotgan; }
export function useTilHolati(): { tayyor: boolean; kutilayotgan: Til | null } {
  const tayyor = useSyncExternalStore(tilObuna, lugatTayyormi, lugatTayyormi);
  const kut = useSyncExternalStore(tilObuna, kutilayotganTil, kutilayotganTil);
  return { tayyor, kutilayotgan: kut };
}

/* «Yashirin ishlar dalolatnomasi» qisqartmasi YAGONA imloda (QA 2026-11-15): rus tilida rasmiy kirill «АОСР»,
 * o'zbek lotin (va ingliz) interfeysida lotin «AOSR». Kirill harflarli «АОСР» lotin matn ichida (yoki lotin «AOCP»
 * yozilishi) — aralash imlo. Manba matnlar kirillda yozilgan bo'lishi mumkin — shu yerda til bo'yicha bir xillanadi. */
const AOSR_KIR = 'АОСР';
const AOSR_LOT = /(?<![A-Za-z])AOSR(?![A-Za-z])/g;

/** Tarjima: `manba` — o'zbek lotin matn (kalit). `{nom}` o'rinbosarlari `p` dan to'ldiriladi. */
export function t(manba: string, p?: Record<string, string | number>): string {
  let s: string;
  if (joriy === 'uz') s = manba.includes(AOSR_KIR) ? manba.replaceAll(AOSR_KIR, 'AOSR') : manba;
  else if (joriy === 'uz-Cyrl') {
    s = kirillKesh.get(manba) ?? '';
    if (!s) { s = ISTISNO.matnlar?.[manba] ?? lotinKirill(manba); kirillKesh.set(manba, s); }
  } else {
    const tarjima = lugatHolat.lugat?.[joriy]?.[manba];
    if (tarjima !== undefined) s = tarjima;
    else if (joriy === 'ru') s = manba.includes('AOSR') ? manba.replace(AOSR_LOT, AOSR_KIR) : manba;
    else s = manba.includes(AOSR_KIR) ? manba.replaceAll(AOSR_KIR, 'AOSR') : manba;
    if (joriy === 'en' && s.includes(AOSR_KIR)) s = s.replaceAll(AOSR_KIR, 'AOSR');   // ingliz lug'ati qiymatlari ham lotin imloda
  }
  return p ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in p ? String(p[k]) : m)) : s;
}

/** Komponent tilni kuzatadi (almashganda qayta chiziladi). */
export function useTil(): { til: Til; t: typeof t; tilQoy: typeof tilQoy } {
  const til = useSyncExternalStore(tilObuna, tilOl, tilOl);
  return { til, t, tilQoy };
}

/** Sanalar va raqamlar uchun locale. */
export function tilLocale(til: Til = joriy): string {
  return til === 'ru' ? 'ru-RU' : til === 'en' ? 'en-GB' : til === 'uz-Cyrl' ? 'uz-Cyrl-UZ' : 'uz-Latn-UZ';
}

/** UI sonlari tanlangan tilga mos ko‘rsatiladi; hisoblash yoki Excelga ta’sir qilmaydi. */
export function raqamFormatla(qiymat: number | null | undefined, opts: Intl.NumberFormatOptions = {}): string {
  if (qiymat == null || !Number.isFinite(qiymat)) return '—';
  return new Intl.NumberFormat(tilLocale(), opts).format(qiymat);
}

/** UI sanasi; rasmiy Excel/PDF hujjatlari o‘z template tilini saqlaydi. */
export function sanaFormatla(qiymat: string | number | Date | null | undefined, opts: Intl.DateTimeFormatOptions = {}): string {
  if (qiymat == null || qiymat === '') return '—';
  const sana = qiymat instanceof Date ? qiymat : new Date(qiymat);
  if (Number.isNaN(sana.getTime())) return '—';
  return new Intl.DateTimeFormat(tilLocale(), opts).format(sana);
}

/** Testlar uchun: tilni xotirasiz o'rnatish. */
export function _tilniTestdaQoy(til: Til): void { yangila(til, false); }
