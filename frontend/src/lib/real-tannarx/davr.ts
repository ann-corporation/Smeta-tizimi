/**
 * Haqiqiy tannarx davrlar bo'yicha (docs/REAL_TANNARX.md §2, §4). Toza funksiyalar; pul amallari faqat hisob-yadro orqali.
 * Narxsiz kirim summaga kirmaydi, soni alohida: jami «dan kam emas». Prognoz bu yerda yo'q (prognoz.ts).
 */
import { ayir, jami } from '../hisob-yadro';
import { choragi, foizFarq } from '../taminot-nazorat/statistika';
import type { QoldiqQisqa, Son, TannarxMaterial, TannarxObyekt, TannarxOy } from './turlar';

export type Daraja = 'yil' | 'chorak' | 'oy';
export type Yigma = {
  /** material + boshqa; ikkalasi ham noma'lum bo'lsa null. */ jami: Son; material: Son; boshqa: Son; kirim: number;
  /** Summaga kirmagan, narxi noma'lum kirimlar. */ narxsiz: number;
  haqiqiy: Son; smeta: Son; /** haqiqiy - smeta: + qimmatga olingan. */ farq: Son; foiz: Son; smetasiz: number;
};
export type DavrQator = Yigma & { davr: string | null };

export const yig = (xs: readonly Son[]): Son => { const b = xs.filter((x): x is number => x != null); return b.length ? jami(b) : null; };
const farqi = (a: Son, b: Son): Son => (a == null || b == null ? null : ayir(a, b));
export const davrKaliti = (oy: string | null, d: Daraja): string | null => (oy == null ? null : d === 'yil' ? oy.slice(0, 4) : d === 'chorak' ? choragi(`${oy}-01`) : oy);

type Oy = TannarxOy & { bux: boolean };
/** Material buxgalteriyadan olingan obyektda narxsiz kirim jamini kamaytirmaydi, shuning uchun sanalmaydi. */
export const oylari = (xs: readonly TannarxObyekt[]): Oy[] => xs.flatMap((o) => o.oylar.map((x) => ({ ...x, bux: o.mat_manba === 'bux' })));

export function yigma(xs: readonly Oy[]): Yigma {
  const material = yig(xs.map((x) => x.material)), boshqa = yig(xs.map((x) => x.boshqa)), haqiqiy = yig(xs.map((x) => x.solish_haqiqiy)), smeta = yig(xs.map((x) => x.solish_smeta));
  return {
    jami: yig([material, boshqa]), material, boshqa, kirim: xs.reduce((s, x) => s + x.kirim_soni, 0), narxsiz: xs.reduce((s, x) => s + (x.bux ? 0 : x.narxsiz_soni), 0),
    haqiqiy, smeta, farq: farqi(haqiqiy, smeta), foiz: foizFarq(haqiqiy, smeta), smetasiz: xs.reduce((s, x) => s + x.smetasiz_soni, 0),
  };
}

/** Yil / chorak / oy qatorlari, eskisidan yangisiga. Sanasi yozilmagani oxirida (`davr: null`). */
export function davrlarga(xs: readonly TannarxObyekt[], d: Daraja): DavrQator[] {
  const m = new Map<string, Oy[]>();
  for (const x of oylari(xs)) { const k = davrKaliti(x.oy, d) ?? ''; const a = m.get(k); if (a) a.push(x); else m.set(k, [x]); }
  return [...m.entries()].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b))).map(([k, ys]) => ({ davr: k || null, ...yigma(ys) }));
}

export type QoldiqYigma = { malumBaza: Son; malumJoriy: Son; farq: Son; foiz: Son; nomalumBaza: Son; hisoblangan: number; hisoblanmagan: number; eskirgan: number };
export function qoldiqYigma(xs: readonly { qoldiq: QoldiqQisqa | null }[]): QoldiqYigma {
  const q = xs.flatMap((x) => (x.qoldiq ? [x.qoldiq] : []));
  const malumBaza = yig(q.map((x) => x.malum_baza)), malumJoriy = yig(q.map((x) => x.malum_joriy));
  return { malumBaza, malumJoriy, farq: yig(q.map((x) => x.malum_farq)), foiz: foizFarq(malumJoriy, malumBaza), nomalumBaza: yig(q.map((x) => x.nomalum_baza)),
    hisoblangan: q.length, hisoblanmagan: xs.length - q.length, eskirgan: q.filter((x) => x.eskirgan).length };
}

export type MaterialYigma = { nomi: string; birligi: string | null; smetaNarx: Son; hajm: Son; summa: Son; farq: Son; foiz: Son; narxsiz: number; oylar: TannarxMaterial['oylar'] };
export type RazdelGuruh = { tur: 'razdel' | 'kop' | 'smetasiz'; nom: string | null; summa: Son; farq: Son; narxsiz: number; materiallar: MaterialYigma[] };

function materialYigma(m: TannarxMaterial): MaterialYigma {
  const s = m.oylar.filter((x) => x.summa != null && x.smeta_summa != null), haqiqiy = yig(s.map((x) => x.summa)), smeta = yig(s.map((x) => x.smeta_summa));
  return { nomi: m.nomi, birligi: m.birligi, smetaNarx: m.smeta_narx, hajm: yig(m.oylar.map((x) => x.hajm)), summa: yig(m.oylar.map((x) => x.summa)), farq: farqi(haqiqiy, smeta), foiz: foizFarq(haqiqiy, smeta),
    narxsiz: m.oylar.reduce((n, x) => n + x.narxsiz_soni, 0), oylar: m.oylar };
}

/** Kirim razdelga bog'lanmagan: material smetada bitta razdelda bo'lsa o'shaniki, bir nechtasida bo'lsa bo'linmaydi (taxmin qilinmaydi). */
export function razdellarga(xs: readonly TannarxMaterial[]): RazdelGuruh[] {
  const m = new Map<string, { tur: RazdelGuruh['tur']; nom: string | null; q: MaterialYigma[] }>();
  for (const x of xs) {
    const n = [...new Set(x.razdellar)], tur = n.length === 1 ? 'razdel' : n.length > 1 || x.smeta_narx != null ? 'kop' : 'smetasiz', nom = tur === 'razdel' ? n[0] : null, k = `${tur}|${nom ?? ''}`;
    const g = m.get(k) ?? { tur, nom, q: [] }; g.q.push(materialYigma(x)); m.set(k, g);
  }
  const T = { razdel: 0, kop: 1, smetasiz: 2 } as const;
  return [...m.values()].map((g) => ({ tur: g.tur, nom: g.nom, summa: yig(g.q.map((x) => x.summa)), farq: yig(g.q.map((x) => x.farq)), narxsiz: g.q.reduce((n, x) => n + x.narxsiz, 0),
    materiallar: [...g.q].sort((a, b) => (b.summa ?? -1) - (a.summa ?? -1) || a.nomi.localeCompare(b.nomi)) }))
    .sort((a, b) => T[a.tur] - T[b.tur] || (b.summa ?? -1) - (a.summa ?? -1));
}

/** Eng ko'p qimmatlagan olingan materiallar (smeta narxiga nisbatan ortiqcha to'langan pul bo'yicha). */
export const engQimmatlagan = (xs: readonly TannarxMaterial[], n = 5): MaterialYigma[] => xs.map(materialYigma).filter((x) => (x.farq ?? 0) > 0).sort((a, b) => b.farq! - a.farq!).slice(0, n);
