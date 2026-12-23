/** Bekatlar tartibi taklifi va umumiy masofa (sof). Masofa — to'g'ri chiziqdan taxmin; nuqtasi noma'lum bekat taxmin qilinmaydi. */
import { haversine, taxminiyMarshrut, togriNuqta, type Nuqta } from '../transport/geo';

export type BekatNuqta = { p: Nuqta | null };

const uzunlik = (a: Nuqta, y: Nuqta[]) => y.reduce((k, p, i) => k + haversine(i === 0 ? a : y[i - 1], p), 0);

/**
 * Qulay tartib: eng yaqin keyingi joy, so'ng kesishgan yo'llarni to'g'rilash (2-opt). Nuqtasi yo'q bekatlar kiritilgan tartibda oxirida qoladi.
 * Boshlanish nuqtasi noma'lum bo'lsa — tartib o'zgarmaydi.
 */
export function qulayTartib<T extends BekatNuqta>(a: Nuqta | null, bekatlar: readonly T[]): T[] {
  if (!togriNuqta(a) || bekatlar.length < 2) return [...bekatlar];
  const bor = bekatlar.filter((b) => togriNuqta(b.p)), yoq = bekatlar.filter((b) => !togriNuqta(b.p));
  const r: T[] = []; const qolgan = [...bor]; let joy: Nuqta = a;
  while (qolgan.length) {
    let eng = 0;
    for (let i = 1; i < qolgan.length; i++) if (haversine(joy, qolgan[i].p as Nuqta) < haversine(joy, qolgan[eng].p as Nuqta)) eng = i;
    const [k] = qolgan.splice(eng, 1); r.push(k); joy = k.p as Nuqta;
  }
  const nuq = (x: T[]) => x.map((b) => b.p as Nuqta);
  for (let yaxshi = true; yaxshi;) {
    yaxshi = false;
    for (let i = 0; i < r.length - 1; i++) for (let j = i + 1; j < r.length; j++) {
      const y = [...r.slice(0, i), ...r.slice(i, j + 1).reverse(), ...r.slice(j + 1)];
      if (uzunlik(a, nuq(y)) < uzunlik(a, nuq(r)) - 1e-6) { r.splice(0, r.length, ...y); yaxshi = true; }
    }
  }
  return [...r, ...yoq];
}

export function surish<T>(x: readonly T[], dan: number, ga: number): T[] {
  if (dan === ga || dan < 0 || ga < 0 || dan >= x.length || ga >= x.length) return [...x];
  const r = [...x]; const [e] = r.splice(dan, 1); r.splice(ga, 0, e); return r;
}

/** Ko'p bekatli yo'l: taxminiy km va daqiqa; bitta nuqta ham noma'lum bo'lsa null. */
export function yolTaxmini(a: Nuqta | null, bekatlar: readonly BekatNuqta[]): { km: number; daqiqa: number; manba: 'taxminiy' } | null {
  const r = taxminiyMarshrut([a ?? {}, ...bekatlar.map((b) => b.p ?? {})]);
  return r ? { km: r.km, daqiqa: r.daqiqa, manba: 'taxminiy' } : null;
}