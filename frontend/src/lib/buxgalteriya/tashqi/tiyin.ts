/**
 * Tashqi eksport: pul tiyinigacha aniq (bigint). Yangi pul formulasi YOZILMAYDI: `aniqOl` / `aniqTiyin` — lib/hisob-yadro.
 * Server `numeric` ni JSON son sifatida beradi; 2 xonadan ko'p kasr (masalan 0.30000000000000004) — «tiyinga sig'maydi»:
 * jim yaxlitlanmaydi, eksport bloklanadi (null qaytadi).
 */
import { aniqOl } from '../../hisob-yadro';

/** Son -> tiyin (bigint). Tiyinga aniq sig'masa yoki son bo'lmasa — null (yaxlitlash YO'Q). */
export function tiyinOl(n: number | null | undefined): bigint | null {
  if (n == null || typeof n !== 'number') return null;
  const a = aniqOl(n);
  if (!a || a.s > 2) return null;
  return a.s === 2 ? a.m : a.m * (a.s === 1 ? 10n : 100n);
}

/** Tiyin -> "1234.50" (nuqta ajratgich, doim 2 xona, minus oldida). Tashqi formatlar (bank, 1C) shuni kutadi. */
export function tiyinMatn(c: bigint): string {
  const manfiy = c < 0n;
  const m = manfiy ? -c : c;
  const butun = m / 100n;
  const kasr = (m % 100n).toString().padStart(2, '0');
  return `${manfiy ? '-' : ''}${butun.toString()}.${kasr}`;
}

/** Yig'indi tiyinda (aniq). */
export function tiyinYigindi(xs: Iterable<bigint>): bigint {
  let t = 0n;
  for (const x of xs) t += x;
  return t;
}

/** Tiyin -> JS son (faqat ko'rsatish / Excel katagi uchun; 15 raqamgacha aniq). */
export function tiyinSonga(c: bigint): number {
  return Number(c) / 100;
}

/** Foydalanuvchiga ko'rsatiladigan matn: "1 234 567,89". */
export function tiyinKorsat(c: bigint): string {
  const manfiy = c < 0n;
  const m = manfiy ? -c : c;
  const butun = (m / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  const kasr = (m % 100n).toString().padStart(2, '0');
  return `${manfiy ? '−' : ''}${butun},${kasr}`;
}
