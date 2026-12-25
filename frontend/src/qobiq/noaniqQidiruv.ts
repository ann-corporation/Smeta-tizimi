/**
 * Xatoli yozuvga chidamli qidiruv (sof, bog'liqliksiz): aniq moslik topilmaganda ishlatiladi. Har so'rov so'zi nomdagi
 * biror so'zga (yoki uning boshiga) yaqin bo'lishi shart; lotin/kirill va apostrof farqi `qidiruvKaliti` bilan yo'qoladi.
 */
import { qidiruvKaliti } from '../i18n/lotin-kirill';

/** Damerau-Levenshtein (qo'shni harf almashishi — bitta xato). So'zlar qisqa, shuning uchun to'liq jadval. */
export function tahrirMasofasi(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

const sozlar = (s: string) => qidiruvKaliti(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const ruxsat = (n: number) => (n < 4 ? 0 : n < 7 ? 1 : 2);

/** Xatolar soni (kichik — yaqinroq); mos kelmasa null. */
export function noaniqBall(qidiruv: string, nom: string): number | null {
  const q = sozlar(qidiruv);
  const n = sozlar(nom);
  if (!q.length || !n.length) return null;
  let jami = 0;
  for (const s of q) {
    const eng = Math.min(...n.map((w) => (w.startsWith(s) ? 0 : Math.min(tahrirMasofasi(s, w), tahrirMasofasi(s, w.slice(0, s.length))))));
    if (eng > ruxsat(s.length)) return null;
    jami += eng;
  }
  return jami;
}

/** Eng yaqin `cheklov` ta element. */
export function noaniqSarala<T>(qidiruv: string, royxat: readonly T[], nom: (x: T) => string, cheklov: number): T[] {
  return royxat
    .flatMap((x) => { const b = noaniqBall(qidiruv, nom(x)); return b == null ? [] : [{ x, b }]; })
    .sort((p, r) => p.b - r.b)
    .slice(0, cheklov)
    .map((p) => p.x);
}
