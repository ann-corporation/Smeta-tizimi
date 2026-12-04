/**
 * «QURAI ОСВ ↔ 1C ОСВ» parallel sverka (S6, 1–2 oy): har hisob bo'yicha ochilish / Dt / Kt / yopilish farqi (tiyin, butun son).
 * Manba: mavjud `t2_bux_osv_v1` (BuxOsv) va `osv-parser` natijasi. Yangi RPC yo'q; hisob-kitob brauzerda, solishtirish uchun yetarli (≤ 500 hisob).
 * Ishora: ochilish/yopilish = Debet − Kredit (plyus Dt tomonda). null ≠ 0: QURAI da qator YO'Q ≠ QURAI da 0 — «faqat_1c» holati alohida.
 */
import { tiyin } from '../nakopitelniy-svod';
import type { BuxOsv } from '../../api/t2-bux-hisob';
import { osvOchilish, osvYopilish, type OsvParse } from './osv-parser';

export type SverkaHolat = 'mos' | 'farq' | 'faqat_1c' | 'faqat_qurai';
export type SverkaTomon = { ochilish: number; dt: number; kt: number; yopilish: number };
export type SverkaQatori = { hisob: string; nom: string; c1: SverkaTomon | null; qurai: SverkaTomon | null; farq: SverkaTomon; holat: SverkaHolat };
export type OsvSverkaNatija = {
  daraja: 2 | 4; davrMos: boolean | null;
  qatorlar: SverkaQatori[];
  soni: Record<SverkaHolat, number>;
  /** Σ|yopilish farqi| (tiyin) — «qancha tafovut bor» ko'rsatkichi. */
  jamiFarqTiyin: number;
};

const nolTomon = (): SverkaTomon => ({ ochilish: 0, dt: 0, kt: 0, yopilish: 0 });
const NOL_MAYDON: ReadonlyArray<keyof SverkaTomon> = ['ochilish', 'dt', 'kt', 'yopilish'];

/** QURAI BuxOsv ni 1C darajasiga keltiradi (4 raqam: aynan; 2 raqam: kod prefiksi bo'yicha yig'indi). Pul tiyinga aylantirilib qo'shiladi. */
function quraiYigindi(osv: Pick<BuxOsv, 'qatorlar'>, daraja: 2 | 4): Map<string, { nom: string; t: SverkaTomon }> {
  const m = new Map<string, { nom: string; t: SverkaTomon }>();
  for (const q of osv.qatorlar) {
    const kod = daraja === 4 ? q.kod : q.kod.slice(0, 2);
    if (daraja === 4 && !/^\d{4}$/.test(q.kod)) continue;
    const e = m.get(kod) ?? { nom: (daraja === 4 ? q.nom_ru ?? q.nom_uz : null) ?? '', t: nolTomon() };
    e.t.ochilish += tiyin(q.ochilish); e.t.dt += tiyin(q.dt); e.t.kt += tiyin(q.kt); e.t.yopilish += tiyin(q.yopilish);
    m.set(kod, e);
  }
  return m;
}

export function osvSverka(c1: OsvParse, qurai: Pick<BuxOsv, 'qatorlar'> & Partial<Pick<BuxOsv, 'dan' | 'gacha'>>, chegaraTiyin = 0): OsvSverkaNatija {
  const daraja = c1.daraja ?? 4;
  const Q = quraiYigindi(qurai, daraja);
  const kodlar = new Set<string>([...c1.qatorlar.map((q) => q.hisob), ...Q.keys()]);
  const c1Map = new Map(c1.qatorlar.map((q) => [q.hisob, q] as const));
  const qatorlar: SverkaQatori[] = [];
  for (const kod of kodlar) {
    const a = c1Map.get(kod); const b = Q.get(kod);
    const ta: SverkaTomon | null = a ? { ochilish: osvOchilish(a), dt: a.dt, kt: a.kt, yopilish: osvYopilish(a) } : null;
    const tb = b?.t ?? null;
    const farq = nolTomon(); // QURAI − 1C (yo'q tomon 0 deb olinadi FAQAT farq hisobida; holat alohida)
    for (const k of NOL_MAYDON) farq[k] = (tb?.[k] ?? 0) - (ta?.[k] ?? 0);
    const barchasiNol = (s: SverkaTomon | null) => !s || NOL_MAYDON.every((k) => s[k] === 0);
    const bir = NOL_MAYDON.every((k) => Math.abs(farq[k]) <= chegaraTiyin);
    let holat: SverkaHolat;
    if (bir) holat = 'mos';
    else if (!tb || barchasiNol(tb)) holat = 'faqat_1c';
    else if (!ta || barchasiNol(ta)) holat = 'faqat_qurai';
    else holat = 'farq';
    qatorlar.push({ hisob: kod, nom: a?.nom || b?.nom || '', c1: ta, qurai: tb, farq, holat });
  }
  const tartib = (h: SverkaHolat) => (h === 'mos' ? 1 : 0);
  qatorlar.sort((x, y) => tartib(x.holat) - tartib(y.holat) || Math.abs(y.farq.yopilish) - Math.abs(x.farq.yopilish) || x.hisob.localeCompare(y.hisob));
  const soni: Record<SverkaHolat, number> = { mos: 0, farq: 0, faqat_1c: 0, faqat_qurai: 0 };
  let jamiFarqTiyin = 0;
  for (const q of qatorlar) { soni[q.holat]++; jamiFarqTiyin += Math.abs(q.farq.yopilish); }
  const davrMos = c1.davr && qurai.dan && qurai.gacha ? c1.davr.dan === qurai.dan && c1.davr.gacha === qurai.gacha : null;
  return { daraja, davrMos, qatorlar, soni, jamiFarqTiyin };
}
