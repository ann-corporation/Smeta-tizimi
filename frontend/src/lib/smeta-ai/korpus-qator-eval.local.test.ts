// @vitest-environment node
/**
 * LOCAL eval of the experience-driven ROW pick (real approved smetas stay outside the repository; only counts are written).
 *   leave-one-object-out: the index every line sees was built WITHOUT the line's own object (all merged copies of it too).
 *   MOSLASH_EVAL_DIRS=kesh MOSLASH_EVAL_OUT=<scratch folder with dataset.json> NORM_LIBRARY_FIXTURE_ROOT=<release>
 *   npx vitest run src/lib/smeta-ai/korpus-qator-eval.local.test.ts
 * Writes <out>/korpus_qator.json: end-to-end metrics for A (no index), B (index, row rule off), C (index, row rule: proposal),
 * D (index, row rule: dominant row is a decision) + the threshold grid of dominant picks. Deterministic, no LLM.
 */
import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { EVAL_OUT, EVAL_ROOT, datasetOl, katalogOch } from './moslash-eval-io';
import { kodKalit } from './resurs-kalit';
import { fayl2bolak, haqiqiyKod, ishMetrika, takrorsiz, type IshJuft, type Matcher } from './moslash-eval';
import { avtoTanlov, jadvalKalit, type AiKatalog } from './worker';
import { hissaKalit, hissaOchir, holatBosh, kompaktla, obyektQosh, type Holat } from './tajriba-indeks';
import { TajribaIndeks } from './tajriba-qidir';
import { uzRuOrgan } from './tajriba-uzru';
import { lokalObyektlar, obyektOl } from './tajriba-lokal-io';
import { QATOR_SOZLAMA, qatorEngKop, type QatorSozlama } from './qator-tajriba';
import { birlikNormKalit } from './narx-birlik';
import type { Birlik } from './protokol';

const BIRLIK_MAP: Record<string, Birlik> = { 'М3': 'м3', 'М2': 'м2', 'М': 'м', 'Т': 'т', 'КГ': 'кг', 'ШТ': 'шт', 'КОМПЛ': 'компл' };
const birlikEnum = (u: string | null): Birlik | null => BIRLIK_MAP[birlikNormKalit(u).replace(/^\d+(?:\.\d+)?/, '')] ?? null;

describe.skipIf(!EVAL_OUT || !EVAL_ROOT)('korpus qator eval', () => {
  it('A/B/C/D + threshold grid, leave-one-object-out', async () => {
    const d = datasetOl();
    const katalog = await katalogOch();
    const ak = katalog as unknown as AiKatalog;
    const keys = new Set(katalog.allWorks().map(w => kodKalit(w.code)));
    const birlikli = takrorsiz(d.ishlar).filter(j => keys.has(haqiqiyKod(j)!)).filter(j => birlikEnum(j.birlik));
    const { obyektlar, harita } = lokalObyektlar({});
    const full = holatBosh();
    for (const o of obyektlar) obyektQosh(full, o.kompaniya, o.id, o.qatorlar);
    const kalitOf = new Map(obyektlar.map(o => [o.id, hissaKalit(o.kompaniya, o.id)]));
    const objOf = (j: IshJuft) => harita.get(obyektOl(j.fayl)) ?? obyektOl(j.fayl);
    const idxCache = new Map<string, TajribaIndeks>();
    const idxFor = (j: IshJuft): TajribaIndeks => {
      const id = objOf(j);
      let x = idxCache.get(id);
      if (!x) {
        const h: Holat = structuredClone(full);
        const k = kalitOf.get(id);
        if (k) hissaOchir(h, k);
        const kk = kompaktla(h, null);
        x = new TajribaIndeks(kk, uzRuOrgan(kk));
        idxCache.set(id, x);
      }
      return x;
    };
    const diag = new Map<string, { sanoq: { kod: string; n: number }[]; lead: string; want: string }>();
    const autoLog = new Map<string, Map<string, string>>();
    const run = (tajriba: boolean, soz: QatorSozlama | false, rec = false, tag = ''): Matcher => j => {
      const r = avtoTanlov(ak, { qidiruv: [j.nom], birlik: birlikEnum(j.birlik)!, toplam: [], bolim: j.bolim.join(' / ') }, [], 20, null, tajriba ? idxFor(j) : null, soz)!;
      if (rec && r.qatorSanoq) diag.set(j.id, { sanoq: r.qatorSanoq, lead: r.qatorSanoq[0]?.kod ?? '', want: haqiqiyKod(j)! });
      if (tag && r.avto && !r.avto.taxmin) (autoLog.get(tag) ?? autoLog.set(tag, new Map()).get(tag)!).set(j.id, r.avto.kod);
      const top3 = r.holat === 'TOPILMADI' ? [] : r.nomzodlar.slice(0, 3);
      return { nomzodlar: top3.map(x => ({ id: x.id, kod: x.kod })), tanlangan: r.avto && !r.avto.taxmin ? { id: r.avto.workId, kod: r.avto.kod } : null };
    };
    const { test } = fayl2bolak(birlikli);
    const ts = new Set(test.map(j => j.id));
    const met = (m: Matcher) => { const a = ishMetrika(birlikli, m), t = ishMetrika(birlikli.filter(j => ts.has(j.id)), m); const f = (x: typeof a) => ({ n: x.n, avtoulush: x.avtoulush, avtoAniqlik: x.avtoAniqlik, top1: x.top1, top3: x.top3, avtoTogri: x.avtoTogri }); return { hammasi: f(a), test: f(t) }; };
    const out: Record<string, unknown> = { obyekt: obyektlar.length };
    out.A_indekssiz = met(run(false, false, false, 'A'));
    out.B_indeks_qoidasiz = met(run(true, false, false, 'B'));
    {
      // auto picks of B that A did not make: how many, how many wrong (the index lifted them over the threshold)
      const a = autoLog.get('A') ?? new Map<string, string>(), b = autoLog.get('B') ?? new Map<string, string>();
      const want = new Map(birlikli.map(j => [j.id, haqiqiyKod(j)!]));
      const yangi = [...b].filter(([id]) => !a.has(id));
      out.avtoFarqi = { A_avto: a.size, B_avto: b.size, Bda_yangi: yangi.length, yangidaXato: yangi.filter(([id, kod]) => kodKalit(kod) !== want.get(id)).length,
        ikkalasidaAvtoLekinFarqli: [...b].filter(([id, kod]) => a.has(id) && kodKalit(a.get(id)!) !== kodKalit(kod)).length };
    }
    // C records the usage of every settled-table/row-not-stated case; the grid is computed from it.
    out.C_taklif = met(run(true, { ...QATOR_SOZLAMA, ishonchli: false }, true));
    const rows = [...diag.values()];
    const sinov = rows.filter(r => r.sanoq.some(s => s.n > 0));
    out.qatorHolatlari = { jadvalAniqQatorYoq: rows.length, tajribaBilan: sinov.length };
    const grid: unknown[] = [];
    for (const minN of [1, 2, 3, 4, 5, 8]) for (const ulush of [0.5, 0.6, 0.7, 0.8, 0.9]) {
      const dom = rows.map(r => ({ r, e: qatorEngKop(r.sanoq, { minN, ulush }) })).filter(x => x.e?.ustun);
      const togri = dom.filter(x => kodKalit(x.e!.kod) === x.r.want).length;
      const leadTogri = dom.filter(x => kodKalit(x.r.lead) === x.r.want).length;
      const farq = dom.filter(x => kodKalit(x.e!.kod) !== kodKalit(x.r.lead));
      grid.push(`minN=${minN} ulush=${ulush} n=${dom.length} dominantTogri=${togri} oldingiLeadTogri=${leadTogri} | farqli=${farq.length} dominantTogri=${farq.filter(x => kodKalit(x.e!.kod) === x.r.want).length} leadTogri=${farq.filter(x => kodKalit(x.r.lead) === x.r.want).length}`);
    }
    out.grid = grid;
    // ordering alone: is the most-used row (any n>=1) the truth more often than the blind leading row?
    const eng = rows.map(r => ({ r, e: qatorEngKop(r.sanoq, { minN: 1, ulush: 0 }) })).filter(x => x.e);
    out.tartib = { n: eng.length, engKopTogri: eng.filter(x => kodKalit(x.e!.kod) === x.r.want).length, oldingiTogri: eng.filter(x => kodKalit(x.r.lead) === x.r.want).length };
    out.qatorlarJadvalKalit = jadvalKalit('15-01-090-3');
    const sel = process.env.QATOR_MIN_N ? { minN: Number(process.env.QATOR_MIN_N), ulush: Number(process.env.QATOR_ULUSH ?? 0.7), ishonchli: true } : null;
    if (sel) out.D_qaror = { soz: sel, ...met(run(true, sel)) };
    fs.writeFileSync(path.join(EVAL_OUT!, 'korpus_qator.json'), JSON.stringify(out, null, 2), 'utf8');
    expect(birlikli.length).toBeGreaterThan(0);
  }, 3_600_000);
});
