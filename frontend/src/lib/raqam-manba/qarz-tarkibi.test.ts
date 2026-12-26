import { describe, expect, it } from 'vitest';
import { qarz } from './index';
import { qarzTarkibi } from './qarz-tarkibi';
import { yaxlit2, yigindi2 } from '../hisob-yadro/yaxlit';
import type { RahbarPanel } from '../../api/t2-rahbar-panel';

// Faqat sintetik ma'lumot.
type Sh = { id: number; f2: number | null; tolangan: number | null; obyektlar: number[] };
const panel = (hujjat: number, tolangan: number, sh: Sh[], qabul?: unknown): RahbarPanel => ({
  kartalar: { debitor: { qiymat: yaxlit2(hujjat - tolangan), hujjatlangan: hujjat, tolangan, yosh: null } },
  shartnomalar: sh.map((s) => ({ id: s.id, raqam: `T-${s.id}`, nom: null, qqs_bilan: null, obyektlar: s.obyektlar, f2_qqs_bilan: s.f2, tolangan: s.tolangan })),
  obyektlar: [],
  qabul,
}) as unknown as RahbarPanel;

const HOLATLAR: Array<[string, RahbarPanel]> = [
  ['bitta shartnoma qarzi', panel(1000.5, 200.25, [{ id: 1, f2: 1000.5, tolangan: 200.25, obyektlar: [1] }])],
  ['boshqa shartnoma avansi', panel(5000, 1200, [{ id: 1, f2: 5000, tolangan: 0, obyektlar: [1] }, { id: 2, f2: 0, tolangan: 1200, obyektlar: [2] }])],
  ['umumiy avans (manfiy)', panel(100, 900.99, [{ id: 1, f2: 100, tolangan: 900.99, obyektlar: [1] }])],
  ['shartnomaga bog‘lanmagan F-2 va to‘lov', panel(3000, 700, [{ id: 1, f2: 2000, tolangan: 500, obyektlar: [1] }])],
  ['noma’lum shartnoma summasi', panel(3000, 700, [{ id: 1, f2: null, tolangan: 500, obyektlar: [1] }, { id: 2, f2: 10.1, tolangan: 0.2, obyektlar: [2] }])],
  ['qabul asosi', panel(9999, 300, [{ id: 1, f2: 800, tolangan: 100, obyektlar: [1] }, { id: 2, f2: 400, tolangan: 200, obyektlar: [2] }], {
    jami: { tasdiqlangan: 1200, qabul: 800, qabul_qilinmagan: 400, yuborilgan: 0, akt_soni: 2, qabul_soni: 1, yosh: null },
    obyektlar: [{ obyekt_id: 1, qabul: 800, akt_soni: 1, qabul_soni: 1 }, { obyekt_id: 2, qabul: 0, akt_soni: 1, qabul_soni: 0 }],
  })],
];

describe('qarz tarkibi', () => {
  it.each(HOLATLAR)('qatorlar yig‘indisi sarlavhaga teng: %s', (_n, p) => {
    expect(yigindi2(qarzTarkibi(p).map((r) => r.summa))).toBe(qarz(p).qiymat);
  });
  it('avans alohida qator, shartnomasi bilan', () => {
    const x = qarzTarkibi(HOLATLAR[1][1]).find((r) => r.kalit === 'avans:2');
    expect(x?.summa).toBe(-1200);
    expect(x?.nom).toContain('T-2');
    expect(x?.nom).toContain('shartnoma bo‘yicha');
  });
});
