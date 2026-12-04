/**
 * Qator tanlovi tajribadan: norma JADVALI aniq, lekin QATOR (diametr, qalinlik, grunt guruhi …) foydalanuvchi matnida yo'q bo'lsa,
 * tajriba indeksi (tasdiqlangan smetalar) shu jadvalning qaysi qatorini eng ko'p ishlatganini aytadi. Deterministik, LLM yo'q.
 *
 * Faqat shu jadvalning qatorlari taqqoslanadi: tajriba boshqa jadvalga o'tkaza olmaydi (jadvalni tanlash avvalgi qadam).
 */
import { kodKalit } from './resurs-kalit';

/** One row of the settled table as the shortlist shows it, with how often estimators used it for a similar wording. */
export type QatorSanoq = { kod: string; n: number };
export type QatorSozlama = {
  /** the leading row must have been used at least this many times (lines of the best matching exemplar) */ minN: number;
  /** ... and hold at least this share of all the table's row usage */ ulush: number;
  /** true: a dominant row is a decision (no `taxmin`); false: it is only the best-ordered proposal */ ishonchli: boolean;
};
/** Chosen on held-out data (leave-one-object-out, real approved lines) — see the PR description. */
export const QATOR_SOZLAMA: QatorSozlama = { minN: 3, ulush: 0.8, ishonchli: false };

/** Usage of every row of the table in `qatorlar`, taken from the experience index hits (`tajribaKodlar`: code + lines). */
export function qatorSanoqlari(qatorlar: readonly { kod: string }[], tajribaKodlar: readonly QatorSanoq[]): QatorSanoq[] {
  const n = new Map<string, number>();
  for (const t of tajribaKodlar) { const k = kodKalit(t.kod); if (k) n.set(k, Math.max(n.get(k) ?? 0, t.n)); }
  return qatorlar.map(q => ({ kod: q.kod, n: n.get(kodKalit(q.kod) ?? '') ?? 0 }));
}

export type QatorUstun = { kod: string; n: number; jami: number; ulush: number;
  /** the row clearly dominates (threshold met) */ ustun: boolean };
/** The most-used row (ties: the earlier one, i.e. the better-ranked); null when no row has any recorded usage. */
export function qatorEngKop(sanoq: readonly QatorSanoq[], soz: Pick<QatorSozlama, 'minN' | 'ulush'> = QATOR_SOZLAMA): QatorUstun | null {
  let eng: QatorSanoq | null = null, jami = 0;
  for (const s of sanoq) { jami += s.n; if (s.n > 0 && (!eng || s.n > eng.n)) eng = s; }
  if (!eng) return null;
  const ulush = eng.n / jami;
  return { kod: eng.kod, n: eng.n, jami, ulush, ustun: eng.n >= soz.minN && ulush >= soz.ulush };
}

/**
 * Reorders the rows of the settled table by usage (most used first; ties keep the existing rank) WITHOUT moving the other tables'
 * candidates: the table's rows (those present in `sanoq`) are redistributed over the slots the table already occupies.
 */
export function qatorTartibla<T extends { kod: string }>(royxat: readonly T[], sanoq: readonly QatorSanoq[]): T[] {
  const key = (kod: string) => kodKalit(kod) ?? kod;
  const n = new Map(sanoq.map(s => [key(s.kod), s.n] as const));
  const slots: number[] = [], rows: T[] = [];
  royxat.forEach((x, i) => { if (n.has(key(x.kod))) { slots.push(i); rows.push(x); } });
  const sorted = rows.map((x, i) => ({ x, i })).sort((a, b) => n.get(key(b.x.kod))! - n.get(key(a.x.kod))! || a.i - b.i).map(e => e.x);
  const out = [...royxat];
  slots.forEach((s, i) => { out[s] = sorted[i]; });
  return out;
}

export const qatorTajribaSababi = (n: number): string => `eng ko‘p ishlatilgan variant: ${n} marta`;
