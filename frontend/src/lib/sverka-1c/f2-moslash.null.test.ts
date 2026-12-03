import { describe, expect, it } from 'vitest';
import { f2Birliklar, shartnomaMoslash } from './f2-moslash';
import type { MoslashShartnoma } from './turlar';

const akt = (akt_id: number, hujjat_jami: number | null, ustama: unknown = null) =>
  ({ akt_id, obyekt_id: 11, oy: '2025-02-01', raqam: String(akt_id), holat: 'tasdiqlangan', hujjat_jami, ustama }) as MoslashShartnoma['f2'][number];
const reestr = (id: number, akt_id: number | null, qqs_bilan: number | null) =>
  ({ id, akt_id, raqam: String(id), lot: null, obyekt_ish: null, davr: '02.2025', oy: null, qqssiz: qqs_bilan == null ? null : qqs_bilan / 1.12, qqs: null, qqs_bilan, holat_matn: null, forma3_id: null, versiya: 1 }) as MoslashShartnoma['f2_reestr'][number];
const f3 = (id: number, sotuv_summa: number) =>
  ({ id, raqam: String(id), sotuv_sana: '2025-03-01', sotuv_summa, nds_foiz: 12, holat: 'tayyor', versiya: 1, operation_id: null, akt_ids: [] }) as MoslashShartnoma['f3'][number];

/** ESKI (PR oldingi) jami: noma'lum `asosiy` 0 bo'lib qo'shiladi, soni yo'q. */
function eskiJami(m: MoslashShartnoma) {
  const b = f2Birliklar(m);
  const f2 = b.reduce((a, x) => a + (x.asosiy ?? 0), 0);
  const sotuv = m.f3.reduce((a, s) => a + Math.round(s.sotuv_summa * 100), 0);
  return { f2QqsBilan: f2, farq: sotuv - f2 };
}

describe('shartnomaMoslash.jami: eski vs yangi', () => {
  it('hammasi ma\'lum: raqamlar aynan eski bilan bir xil, nomalumSoni 0', () => {
    const m: MoslashShartnoma = { id: 1, raqam: '1', f2: [akt(1, 100), akt(2, 50)], f2_reestr: [reestr(1, 1, 112), reestr(2, 2, 56)], f3: [f3(1, 200)], tolovlar: [] };
    const n = shartnomaMoslash(m); const o = eskiJami(m);
    expect([n.jami.f2QqsBilan, n.jami.farq]).toEqual([o.f2QqsBilan, o.farq]);
    expect(n.jami.nomalumSoni).toBe(0);
  });
  it('summasi noma\'lum F2: raqam eskidek (ma\'lum summalar), lekin nomalumSoni ko\'rinadi', () => {
    const m: MoslashShartnoma = { id: 1, raqam: '1', f2: [akt(1, 100), akt(2, null)], f2_reestr: [reestr(1, 1, 112)], f3: [f3(1, 200)], tolovlar: [] };
    const n = shartnomaMoslash(m); const o = eskiJami(m);
    expect([n.jami.f2QqsBilan, n.jami.farq]).toEqual([o.f2QqsBilan, o.farq]);
    expect(n.jami.nomalumSoni).toBe(1);
    expect(f2Birliklar(m).find((b) => b.aktId === 2)!.asosiy).toBeNull();
  });
});
