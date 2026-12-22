/**
 * quruvchi/umumiy.ts — «Qurilish maydoni» (quruvchi tomoni) modellari uchun umumiy turlar va sof yordamchilar.
 * Tarmoq yo'q, pul yo'q. Noma'lum — null yoki `{ ok: false, sabab }` (0 emas, «yo'q» emas).
 */
export type Manba<T> = { ok: true; qatorlar: T[]; toliqEmas?: boolean } | { ok: false; sabab: string };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isoMi = (s: unknown): s is string => typeof s === 'string' && ISO.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
export const kun10 = (s: string | null | undefined): string | null => (typeof s === 'string' && isoMi(s.slice(0, 10)) ? s.slice(0, 10) : null);

/** YYYY-MM-DD ga kun qo'shadi (UTC kalendar; Toshkent sanasi bilan ishlatiladi). */
export function kunQosh(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
/** Ikki sana orasidagi kun farqi (b − a). */
export const kunFarqi = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Hafta (dushanba–yakshanba) boshi va oxiri. */
export function haftaOraligi(iso: string): { dan: string; gacha: string } {
  const d = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = yakshanba
  const dan = kunQosh(iso, -((d + 6) % 7));
  return { dan, gacha: kunQosh(dan, 6) };
}

/** Hajm (pul emas) yaxlitlash: 3 xona. */
export const r3 = (x: number): number => Math.round(x * 1000) / 1000;

export type BirlikJami = { birlik: string; hajm: number };
/** Hajmlarni birlik bo'yicha yig'adi (birliksiz — '' kaliti). Pul emas. */
export function birlikBoyicha(qatorlar: ReadonlyArray<{ birlik: string | null; hajm: number }>): BirlikJami[] {
  const m = new Map<string, number>();
  for (const q of qatorlar) {
    if (!Number.isFinite(q.hajm)) continue;
    const b = (q.birlik ?? '').trim();
    m.set(b, (m.get(b) ?? 0) + q.hajm);
  }
  return [...m.entries()].map(([birlik, hajm]) => ({ birlik, hajm: r3(hajm) })).sort((a, b) => a.birlik.localeCompare(b.birlik, 'ru'));
}

export const matnMi = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';
