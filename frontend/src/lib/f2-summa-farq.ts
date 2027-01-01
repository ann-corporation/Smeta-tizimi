/**
 * F-2 QATORIDA SUMMA ≠ HAJM × NARX: tasdiqlovchi farqni ikkala raqami bilan TASDIQDAN OLDIN ko'radi, tasdiq to'xtamaydi (egasi 2026-12-31).
 * Qoida serverniki bilan bir xil (20270303150400 `_t2_f2_qator_farq_v1`): 1 so'm yoki narx tiyinga yaxlitlanganda chiqadigan farqdan (hajm × yarim tiyin)
 * katta bo'lsa aytiladi; storno qatori sanalmaydi (summasi manba F-2 dan). Hujjatdagi summa o'zgartirilmaydi, qayta hisoblanmaydi.
 */
import { t } from '../i18n/til';
import { pulMatni } from './format-yagona';
import { ayir, kop2 } from './hisob-yadro/yaxlit';

type Son = number | string | null | undefined;
export type SummaQator = {
  qator_id: number | null; hajm?: Son; narx?: Son; summa?: Son; certified_quantity?: Son; certified_unit_price?: Son; certified_amount?: Son; raw_snapshot?: unknown;
};
export type SummaFarq = { qatorId: number | null; summa: number; hisob: number; farq: number };

const son = (v: Son): number | null => { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const storno = (q: SummaQator) => Boolean((q.raw_snapshot as { stornoOf?: unknown } | null | undefined)?.stornoOf);

/** Eng katta farq birinchi. Hajm, narx yoki summa noma'lum qator bu yerda sanalmaydi (u «narxsiz» deb alohida aytiladi). */
export function summaFarqlari(qatorlar: readonly SummaQator[]): SummaFarq[] {
  const out: SummaFarq[] = [];
  for (const q of qatorlar) {
    const hajm = son(q.certified_quantity ?? q.hajm), narx = son(q.certified_unit_price ?? q.narx), summa = son(q.certified_amount ?? q.summa);
    if (hajm == null || narx == null || summa == null || storno(q)) continue;
    const hisob = kop2(hajm, narx), farq = ayir(summa, hisob);
    if (Math.abs(farq) > Math.max(1, Math.abs(hajm) * 0.005)) out.push({ qatorId: q.qator_id, summa, hisob, farq });
  }
  return out.sort((a, b) => Math.abs(b.farq) - Math.abs(a.farq));
}

/** «nom» (№id): hujjatda X, hajm × narx Y, farq Z; eng ko'pi `n` qator, qolgani soni bilan. */
export function summaFarqRoyxati(f: readonly SummaFarq[], nom: (qatorId: number) => string | null | undefined, n = 5): string {
  const bir = (x: SummaFarq) => `«${((x.qatorId != null ? nom(x.qatorId) : null) ?? '?').slice(0, 60)}» (№${x.qatorId ?? '?'}): ${t('hujjatda {a}, hajm × narx {b}, farq {c}', { a: pulMatni(x.summa), b: pulMatni(x.hisob), c: pulMatni(x.farq) })}`;
  return f.slice(0, n).map(bir).join('; ') + (f.length > n ? `; ${t('yana {n} ta', { n: f.length - n })}` : '');
}

export const summaFarqMatni = (f: readonly SummaFarq[], nom: (qatorId: number) => string | null | undefined): string =>
  t('{n} ta qatorda summa hajm × narxga teng emas: ', { n: f.length }) + summaFarqRoyxati(f, nom) + '.';
