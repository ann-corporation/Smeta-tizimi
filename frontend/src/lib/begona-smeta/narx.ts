/**
 * Begona smeta — NARX tekshiruvi: fayldagi resurs narxi tanlangan davr/hudud katalog narxi bilan.
 * Solishtirish yadrosi — mavjud `compareMarket` (resurs moslashtirish, NDSsiz takliflar, birlik o'tkazish); bu yerda yangi
 * moslashtiruvchi yo'q. Pul farqi — mavjud `qatorSumma` + `yaxlit2` (hajm × narx, 2 xonaga) orqali.
 * Qoidalar: katalog narxi yo'q → «narx topilmadi» (hech qachon 0 emas); mehnat/mashina material katalogida yo'q → solishtirilmadi;
 * miqdori noma'lum qatorning pul farqi noma'lum (jamiga qo'shilmaydi, alohida sanaladi). Pul QQS siz.
 */
import type { PriceCatalog } from '../narx-katalog/price-remote';
import { compareMarket, marketPeriods, marketRegions, type MarketComparison, type MarketPeriod } from '../smeta-studio/market-comparison';
import { qatorSumma, yaxlit2 } from '../hisob-yadro';
import { fmtSon } from './format';
import type { FaylFaktlari, NarxNatija, Qamrov, ResFakt, Topilma } from './turlar';

export interface NarxOpsiya {
  davr: MarketPeriod | null;
  hudud: string | null;
  /** Shu foizdan kichik farq «mos» (katalog sanasi va fayl sanasi har doim bir xil emas). 0 — har farq. */
  chegaraFoiz: number;
  signal?: AbortSignal;
  progress?: (tayyor: number, jami: number) => void;
}

export type Solishtiruvchi = (lines: ReadonlyArray<{ id: string; name: string | null; unit: string | null; price: number | null }>) => MarketComparison[];

/** Narx katalogi: ishda — `PriceCatalog` o'rami (`narxManbasiniYasa`), testda — fixture. */
export interface NarxManba {
  davrlar: readonly MarketPeriod[];
  hududlar: ReadonlyArray<[string, string]>;
  solishtir(lines: Parameters<Solishtiruvchi>[0], davr: MarketPeriod | null, hudud: string | null): MarketComparison[];
}

export function narxManbasiniYasa(cat: PriceCatalog): NarxManba {
  return { davrlar: marketPeriods(cat), hududlar: marketRegions(cat), solishtir: (lines, davr, hudud) => compareMarket(lines, cat, davr, hudud) };
}

const kalit = (r: ResFakt) => `${r.nom}\u0001${r.birlik ?? ''}`;

export async function narxTekshir(f: FaylFaktlari, m: NarxManba, o: NarxOpsiya): Promise<NarxNatija> {
  const sabablar: Record<string, number> = {};
  const yoq = (s: string) => { sabablar[s] = (sabablar[s] ?? 0) + 1; };
  const topilmalar: Topilma[] = [];
  const qamrov: Qamrov = { jami: f.resurslar.length, solishtirildi: 0, sabablar };
  let yuqoriJami = 0, pastJami = 0, yuqoriSoni = 0, pastSoni = 0, pulsiz = 0, n = 0;

  // Takrorlanuvchi resurslar bitta marta solishtiriladi (compareMarket ham keshlaydi).
  const noyob = new Map<string, number>();
  const satrlar: Array<{ id: string; name: string | null; unit: string | null; price: number | null }> = [];
  for (const r of f.resurslar) if (!noyob.has(kalit(r))) { noyob.set(kalit(r), satrlar.length); satrlar.push({ id: String(satrlar.length), name: r.nom, unit: r.birlik, price: null }); }
  const natijalar: MarketComparison[] = [];
  const yigim = 20;
  for (let i = 0; i < satrlar.length; i += yigim) {
    if (o.signal?.aborted) break;
    const parcha = satrlar.slice(i, i + yigim);
    natijalar.push(...m.solishtir(parcha, o.davr, o.hudud));
    o.progress?.(Math.min(i + yigim, satrlar.length), satrlar.length);
    await new Promise<void>((r) => setTimeout(r, 0));
  }

  for (const r of f.resurslar) {
    const c = natijalar[noyob.get(kalit(r))!];
    if (!c) { yoq('toxtatildi'); continue; }
    if (c.status === 'unsupported') { yoq('mehnat_mashina'); continue; }
    if (r.narx == null || !Number.isFinite(r.narx) || r.narx < 0) { yoq('fayl_narx_yoq'); continue; }
    if (r.narx === 0) { yoq('fayl_narx_nol'); continue; }
    if (c.status === 'no-offers') {
      // «Narx topilmadi» — hech qachon 0 emas: solishtirilmadi deb sanaladi va ro'yxatda ko'rinadi.
      yoq('katalog_narx_yoq');
      topilmalar.push({
        id: `nx${n++}`, tur: 'narx', kichik: 'narx_topilmadi', varaq: r.varaq, qator: r.qator, kod: r.kod, nom: r.nom,
        fayl: `${fmtSon(r.narx)} / ${r.birlik ?? '—'}`, solishtirilgan: '—', koef: null, pul: null,
      });
      continue;
    }
    if (c.status !== 'compared' || c.average == null || !(c.average > 0)) {
      yoq(c.status === 'review' ? 'moslik_noaniq' : c.status === 'unknown-unit' ? 'birlik_nomalum'
        : c.status === 'unknown-period' ? 'davr_nomalum' : c.status === 'unknown-name' ? 'nom_yoq' : 'boshqa');
      continue;
    }
    qamrov.solishtirildi++;
    const foiz = (r.narx - c.average) / c.average * 100;
    if (Math.abs(foiz) <= o.chegaraFoiz || r.narx === c.average) continue;
    const yuqori = r.narx > c.average;
    let pul: number | null = null;
    if (r.hajm != null && Number.isFinite(r.hajm)) {
      const a = qatorSumma(r.hajm, r.narx), b = qatorSumma(r.hajm, c.average);
      if (a != null && b != null) pul = Math.abs(yaxlit2(a - b));
    }
    if (pul == null) pulsiz++;
    else if (yuqori) { yuqoriJami += pul; yuqoriSoni++; } else { pastJami += pul; pastSoni++; }
    topilmalar.push({
      id: `nx${n++}`, tur: 'narx', kichik: yuqori ? 'narx_yuqori' : 'narx_past', varaq: r.varaq, qator: r.qator, kod: r.kod, nom: r.nom,
      fayl: `${fmtSon(r.narx)} / ${r.birlik ?? '—'} × ${r.hajm != null ? fmtSon(r.hajm, 4) : '—'}`,
      solishtirilgan: `${fmtSon(c.average)} (${fmtSon(c.min)}–${fmtSon(c.max)}, n=${c.offers.length})`,
      koef: Number((r.narx / c.average).toFixed(4)), pul,
    });
  }
  return {
    topilmalar, qamrov, yuqoriJami: yaxlit2(yuqoriJami), pastJami: yaxlit2(pastJami), yuqoriSoni, pastSoni, pulsiz,
    davr: o.davr ? { yil: o.davr.year, chorak: o.davr.quarter } : null, hudud: o.hudud, chegaraFoiz: o.chegaraFoiz,
  };
}
