/**
 * YAGONA pul yaxlitlash va ANIQ o'nli arifmetika (SQL numeric bilan bir xil natija).
 *
 * Qoida: pul hisobi hech qachon ikkilik float bilan yig'ilmaydi. Har son o'zining eng qisqa o'nli yozuviga
 * (String(x): 0.1 -> 0.1, 1.005 -> 1.005) o'giriladi, qo'shish/ko'paytirish/bo'lish BigInt bilan aniq bajariladi
 * va faqat kerakli qadamda ROUND(x, 2) qilinadi: yarmi noldan uzoqqa (SQL round(numeric, 2)).
 * Natija yana number: 15 muhim raqamgacha (|x| < 1e13 so'm, 2 xona) aniq; yig'indi qatorlar tartibiga bog'liq emas.
 * Tezlik: allaqachon 2 xonali sonlar uchun BigInt ishlatilmaydi (butun tiyin bilan qo'shiladi).
 */

/** Aniq o'nli son: qiymat = m / 10^s (s >= 0). */
export type Aniq = { m: bigint; s: number };

const POW: bigint[] = [1n];
const p10 = (n: number): bigint => { while (POW.length <= n) POW.push(POW[POW.length - 1] * 10n); return POW[n]; };
const SON = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/;
const XAVFSIZ = 9007199254740991;

/** Takrorlanuvchi sonlar (narx, Kf, foiz) uchun kichik kesh: matn tahlili qayta bajarilmaydi. */
const KESH = new Map<number, Aniq | null>();

/** number -> aniq o'nli (eng qisqa yozuvi bo'yicha). Cheksiz/NaN — null. */
export function aniqOl(x: number): Aniq | null {
  if (!Number.isFinite(x)) return null;
  if (Number.isInteger(x) && Math.abs(x) <= XAVFSIZ) return { m: BigInt(x), s: 0 };
  const k = KESH.get(x);
  if (k !== undefined) return k;
  const t = SON.exec(String(x));
  let r: Aniq | null = null;
  if (t) {
    let m = BigInt(t[2] + (t[3] ?? ''));
    if (t[1]) m = -m;
    let s = (t[3]?.length ?? 0) - Number(t[4] ?? 0);
    if (s < 0) { m *= p10(-s); s = 0; }
    r = { m, s };
  }
  if (KESH.size >= 2048) KESH.clear();
  KESH.set(x, r);
  return r;
}

const P10N = [1, 10, 100, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8];
/** x ni <= 6 xonali butun (v, d) ko'rinishida topadi (x === v / 10^d); topilmasa null. Tez yo'l uchun. */
function kichikOnli(x: number): [number, number] | null {
  for (const d of [0, 2, 3, 4, 6]) {
    const v = Math.round(x * P10N[d]);
    if (v / P10N[d] === x && Math.abs(v) < 9e15) return [v, d];
  }
  return null;
}
/** Tez yo'l: ikki kichik o'nlining ko'paytmasi < 2^53 bo'lsa BigInt'siz tiyin. Aks holda undefined. */
function tezKopTiyin(a: number, b: number): number | undefined {
  const x = kichikOnli(a), y = kichikOnli(b);
  if (!x || !y) return undefined;
  const P = x[0] * y[0], s = x[1] + y[1];
  if (Math.abs(P) >= 9e15) return undefined;
  if (s <= 2) return P * P10N[2 - s];
  const div = 10 ** (s - 2); // s <= 12
  const ab = Math.abs(P), r = ab % div, q = (ab - r) / div;
  const c = 2 * r >= div ? q + 1 : q;
  return P < 0 ? -c : c;
}

export const aniqQosh = (a: Aniq, b: Aniq): Aniq => {
  const s = Math.max(a.s, b.s);
  return { m: a.m * p10(s - a.s) + b.m * p10(s - b.s), s };
};
export const aniqIshora = (a: Aniq): Aniq => ({ m: -a.m, s: a.s });
export const aniqKop = (a: Aniq, b: Aniq): Aniq => ({ m: a.m * b.m, s: a.s + b.s });
/** a / 100 (masshtabni oshiradi, aniq). */
export const aniqFoiz = (a: Aniq): Aniq => ({ m: a.m, s: a.s + 2 });

/** Butun songa bo'lib yaxlitlash: yarmi noldan uzoqqa. */
export function yarimUzoq(num: bigint, den: bigint): bigint {
  if (den < 0n) { num = -num; den = -den; }
  const neg = num < 0n, a = neg ? -num : num;
  let q = a / den;
  if ((a % den) * 2n >= den) q += 1n;
  return neg ? -q : q;
}

/** ROUND(a, 2) -> tiyin (bigint), yarmi noldan uzoqqa. */
export function aniqTiyin(a: Aniq): bigint {
  if (a.s <= 2) return a.m * p10(2 - a.s);
  return yarimUzoq(a.m, p10(a.s - 2));
}

/** ROUND(a / b, 2) -> tiyin; b = 0 — null. Aniq ratsional bo'lish. */
export function aniqBolTiyin(a: Aniq, b: Aniq): bigint | null {
  if (b.m === 0n) return null;
  return yarimUzoq(a.m * p10(b.s) * 100n, b.m * p10(a.s));
}

/** Aniq o'nli -> number (eng yaqin double; 15 raqamgacha aynan). */
export function aniqSon(a: Aniq): number {
  const neg = a.m < 0n, v = neg ? -a.m : a.m;
  if (v <= 9007199254740992n && a.s <= 22) { const r = Number(v) / 10 ** a.s; return neg ? -r : r; }
  const d = v.toString().padStart(a.s + 1, '0');
  const r = Number(a.s ? d.slice(0, -a.s) + '.' + d.slice(-a.s) : d);
  return neg ? -r : r;
}
export const tiyinSon = (c: bigint): number => aniqSon({ m: c, s: 2 });

/** Excel ROUND(x;2): yarmi noldan uzoqqa, aniq (1,005 -> 1,01; -2,675 -> -2,68). */
export function yaxlit2(x: number): number {
  if (!Number.isFinite(x)) return x;
  if (Math.abs(x) < 1e13) { const r = Math.round(x * 100) / 100; if (r === x) return x === 0 ? 0 : x; }
  const a = aniqOl(x) as Aniq;
  const c = aniqTiyin(a);
  return c === 0n ? 0 : tiyinSon(c);
}

/**
 * FAQAT SQL float8 yo'li uchun (`_t2_f2_narxda_v1`: (fakt::float8 * summa::float8) / hajm::float8, so'ng
 * round((abs(x) * 100)::numeric) — float8 -> numeric 15 muhim raqamga olinadi). SQL shu yerda ataylab float8
 * (Excel pariteti); TS uni aynan takrorlaydi. Boshqa joyda ishlatilmaydi — hamma joyda `yaxlit2` (aniq).
 */
export function yaxlitFloat8(x: number): number {
  if (!Number.isFinite(x)) return x;
  const a = Number((Math.abs(x) * 100).toPrecision(15));
  const r = Math.round(a) / 100;
  if (r === 0) return 0;
  return x < 0 ? -r : r;
}

/** ROUND(a x b, n) (n xona), aniq, yarmi noldan uzoqqa. Cheksiz/NaN - NaN. */
export function kopN(a: number, b: number, n: number): number {
  const x = aniqOl(a), y = aniqOl(b);
  if (!x || !y) return NaN;
  const p = aniqKop(x, y);
  const c = p.s <= n ? p.m * p10(n - p.s) : yarimUzoq(p.m, p10(p.s - n));
  return aniqSon({ m: c, s: n });
}

/** null-saqlovchi variant: noma'lum (null/undefined/NaN) — null, 0 emas. */
export function yaxlit2N(x: number | null | undefined): number | null {
  return x == null || !Number.isFinite(x) ? null : yaxlit2(x);
}

/** ANIQ yig'indi a + b (yaxlitlamasdan; tartibga bog'liq emas). Cheksiz/NaN — float natija. */
export function qosh(a: number, b: number): number {
  const ca = Math.round(a * 100), cb = Math.round(b * 100);
  if (ca / 100 === a && cb / 100 === b && Math.abs(ca) < 4e15 && Math.abs(cb) < 4e15) return (ca + cb) / 100;
  const x = aniqOl(a), y = aniqOl(b);
  return x && y ? aniqSon(aniqQosh(x, y)) : a + b;
}
/** ANIQ ayirma a - b. */
export const ayir = (a: number, b: number): number => qosh(a, -b);
/** ANIQ ko'p hadli yig'indi (yaxlitlamasdan). */
export function jami(xs: Iterable<number>): number { let t = 0; for (const x of xs) t = qosh(t, x); return t; }

/** ROUND(a x b, 2), aniq. Biri cheksiz/NaN — NaN. */
export function kop2(a: number, b: number): number {
  const tz = tezKopTiyin(a, b);
  if (tz !== undefined) return tz === 0 ? 0 : tz / 100;
  const x = aniqOl(a), y = aniqOl(b);
  return x && y ? tiyinSon(aniqTiyin(aniqKop(x, y))) : NaN;
}
/** ROUND(a x foiz / 100, 2), aniq. */
export function foiz2(asos: number, foiz: number): number {
  const x = aniqOl(asos), y = aniqOl(foiz);
  return x && y ? tiyinSon(aniqTiyin(aniqFoiz(aniqKop(x, y)))) : NaN;
}
/** ROUND(a / b, 2), aniq ratsional. b = 0 yoki cheksiz — NaN. */
export function bol2(a: number, b: number): number {
  const x = aniqOl(a), y = aniqOl(b);
  const c = x && y ? aniqBolTiyin(x, y) : null;
  return c == null ? NaN : tiyinSon(c);
}
/** ROUND(a x b / c, 2), aniq. */
export function kopBol2(a: number, b: number, c: number): number {
  const x = aniqOl(a), y = aniqOl(b), z = aniqOl(c);
  const t = x && y && z ? aniqBolTiyin(aniqKop(x, y), z) : null;
  return t == null ? NaN : tiyinSon(t);
}

/** Qator summasi = ROUND(hajm x narx, 2), aniq. Hajm yoki narx noma'lum — null. */
export function qatorSumma(hajm: number | null | undefined, narx: number | null | undefined): number | null {
  if (hajm == null || narx == null || !Number.isFinite(hajm) || !Number.isFinite(narx)) return null;
  return kop2(hajm, narx);
}

/** Yig'indi (ROUND 2), aniq. null qiymatlar o'tkazib yuboriladi (summa doim ko'rinadi qoidasi). */
export function yigindi2(xs: Iterable<number | null | undefined>): number {
  let t = 0;
  for (const x of xs) if (x != null && Number.isFinite(x)) t = qosh(t, x);
  return yaxlit2(t);
}

/** Qat'iy yig'indi: birorta noma'lum bo'lsa — null (NULL != 0). Bo'sh ro'yxat — 0. */
export function yigindi2Qatiy(xs: Iterable<number | null | undefined>): number | null {
  let t = 0;
  for (const x of xs) { if (x == null || !Number.isFinite(x)) return null; t = qosh(t, x); }
  return yaxlit2(t);
}

/** Ayirma (ROUND 2), ikkalasi ma'lum bo'lsagina. */
export function ayirma2(a: number | null | undefined, b: number | null | undefined): number | null {
  return a == null || b == null ? null : yaxlit2(ayir(a, b));
}
