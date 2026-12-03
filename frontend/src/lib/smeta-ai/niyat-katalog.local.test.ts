// @vitest-environment node
/**
 * LOCAL: the catalogue step of the Studio estimator ALONE (no model) on the intent set.
 *   NORM_LIBRARY_FIXTURE_ROOT="<norm-library release folder>"   npx vitest run src/lib/smeta-ai/niyat-katalog.local.test.ts
 * Two inputs per case: «ideal» = the normative phrase a correct model reply carries; «xom» = the user's own sentence (no understanding).
 * Measured: auto-selection (the system decides one work without asking), its precision, and gold in the 3 candidates the user sees.
 */
import { describe, expect, it } from 'vitest';
import { EVAL_ROOT, katalogOch } from './moslash-eval-io';
import { avtoTanlov, type AiKatalog } from './worker';
import { NIYAT_NAZORAT, NIYAT_TOPLAMI, jadvaldami, type NiyatHolat } from './niyat-eval';
import { tezNiyat } from './tez-niyat';

describe.skipIf(!EVAL_ROOT)('niyat eval: catalogue step', () => {
  it('ideal phrase vs raw sentence', async () => {
    const katalog = await katalogOch() as unknown as AiKatalog;
    for (const rejim of ['ideal', 'xom'] as const) {
      let avto = 0, avtoTogri = 0, taklif = 0, taklifTogri = 0, top1 = 0, top3 = 0;
      const satrlar: string[] = [];
      for (const h of NIYAT_TOPLAMI) {
        const r = avtoTanlov(katalog, { id: 'w1', bolim: '', tavsif: h.matn, birlik: h.birlik, qidiruv: rejim === 'ideal' ? h.qidiruv : [h.matn] });
        const n = r?.nomzodlar ?? [];
        const ok1 = jadvaldami(n[0]?.kod, h), ok3 = n.slice(0, 3).some(x => jadvaldami(x.kod, h));
        if (r?.avto && !r.avto.taxmin) { avto++; if (jadvaldami(r.avto.kod, h)) avtoTogri++; } else if (r?.avto) { taklif++; if (jadvaldami(r.avto.kod, h)) taklifTogri++; }
        if (ok1) top1++; if (ok3) top3++;
        satrlar.push(`${r?.avto ? (r.avto.taxmin ? 'T' : 'A') + (jadvaldami(r.avto.kod, h) ? '✔' : '✘') : ok1 ? ' ✔' : ok3 ? ' 3' : ' ✘'} ${r?.holat ?? '-'} | ${h.matn} → ${n.slice(0, 3).map(x => `${x.kod} ${x.nom.slice(0, 50)}${x.ishonch != null ? ` (${Math.round(x.ishonch * 100)}%)` : ''}`).join(' || ')}`);
      }
      const N = NIYAT_TOPLAMI.length;
      console.log(`\n=== ${rejim}: avto ${avto}/${N}, avto to'g'ri ${avtoTogri}/${avto}, bitta taklif (TAXMIN) ${taklif}, to'g'ri jadval ${taklifTogri}/${taklif}, top1 ${top1}/${N}, top3 ${top3}/${N}\n${satrlar.join('\n')}`);
    }
    // Fast path (no model): glossary intent → catalogue decision. «qo'shiladi» = norm decided + quantity equals the stated one.
    for (const [nom, set] of [['tez / asosiy', NIYAT_TOPLAMI], ['tez / nazorat (held-out)', NIYAT_NAZORAT]] as Array<[string, readonly NiyatHolat[]]>) {
      let tushundi = 0, qoshildi = 0, xato = 0, taklif = 0;
      const satrlar: string[] = [];
      for (const h of set) {
        const tn = tezNiyat(h.matn);
        if (!tn) { satrlar.push(` → model | ${h.matn}`); continue; }
        tushundi++;
        const r = avtoTanlov(katalog, { ...tn.ish });
        const hajmOk = h.hajm == null || Math.abs(Number(tn.ish.hajmIfoda!.replace(',', '.')) - h.hajm) < 1e-9;
        const ok = !!r?.avto && !r.avto.taxmin && jadvaldami(r.avto.kod, h) && hajmOk;
        if (r?.avto?.taxmin && jadvaldami(r.avto.kod, h) && hajmOk) taklif++;
        if (ok) qoshildi++; else if (r?.avto && !r.avto.taxmin) xato++;
        satrlar.push(`${ok ? ' ✔' : r?.avto?.taxmin ? ' T' : r?.avto ? ' ✘' : ' ?'} ${r?.avto?.kod ?? '—'} ${tn.ish.hajmIfoda} ${tn.ish.birlik} | ${h.matn} → ${tn.ish.qidiruv[0]}`);
      }
      console.log(`\n=== ${nom}: tushundi ${tushundi}/${set.length}, aniq qo'shiladi ${qoshildi}/${set.length}, bitta to'g'ri jadval taklifi (1 bosish) ${taklif}/${set.length}, noto'g'ri avto ${xato}\n${satrlar.join('\n')}`);
    }
    expect(NIYAT_TOPLAMI.length).toBeGreaterThan(30);
  }, 600_000);
});
