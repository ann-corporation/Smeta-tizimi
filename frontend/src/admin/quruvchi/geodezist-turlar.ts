/** Hajm va cho'kish bo'limlarining turlari va jadval faylini o'qish (telefon va ofis uchun bitta). */
import type { GeoOqish } from '../../api/t2-geodezist';
import type { GeodezYuk } from '../../lib/quruvchi/geodezist-navbat';
import type { AsbobMalumot } from './sifat-korinish';

type Toza<U> = U extends unknown ? Omit<U, 'aktorId' | 'aosrId' | 'qatorId' | 'ish' | 'navbatKaliti'> : never;
export type GeoYuk = Toza<Extract<GeodezYuk, { shakl: 'hajm' | 'chokish' }>>;
export type SaqlashNatija = { t: 'ketdi'; oshgan?: number } | { t: 'telefonda' } | { t: 'rad'; xato: string };
/** Bo'limga tashqaridan beriladigan narsalar. `yubor` — telefonda navbat orqali, ofisda to'g'ridan-to'g'ri. */
export type BolimProps = { kompaniyaId: number; obyektId: number; obyektNom: string; uid: number | null; men: string | null; asboblar: readonly AsbobMalumot[]; yozadi: boolean; yangilik?: number; yubor: (y: GeoYuk, fayl: File | null) => Promise<SaqlashNatija> };
/** Javobi kutiladigan amal (forma saqlangach yopiladi). */
export type Amal<A extends unknown[]> = (...a: A) => Promise<void>;
export type GeoOlish<T> = () => Promise<GeoOqish<T>>;
export type HaYoq = Promise<boolean>;

/** Ro'yxatning bitta elementini almashtirish. */
export const almashtir = <T,>(l: readonly T[], i: number, x: Partial<T>): T[] => l.map((y, j) => (j === i ? { ...y, ...x } : y));

/** Excel dan ko'chirilgan jadval, CSV, TXT yoki xlsx (birinchi varaq) → matn. */
export async function jadvalFayli(f: File): Promise<string> {
  if (!/\.xlsx?$/i.test(f.name)) return f.text();
  const { readXlsx } = await import('../../lib/f2-import-parse/xlsxReader'); const k = await readXlsx(await f.arrayBuffer());
  /* Excel sonlari 100.10000000000001 ko'rinishida kelishi mumkin: mikrongacha yaxlitlanadi. Yashirin varaq olinmaydi. */
  const v = (x: unknown) => (typeof x === 'number' ? String(Math.round(x * 1e6) / 1e6) : String(x ?? '').replace(/[\t\r\n]+/g, ' ').trim());
  return (k.sheets.find((x) => !x.hidden && x.rows.length) ?? k.sheets[0])?.rows.map((q) => q.map(v).join('\t').replace(/\t+$/, '')).filter((q) => q.trim()).join('\n') ?? '';
}
