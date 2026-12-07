// Storno/minus F-2 akt reestrda MANFIY qator (migratsiya 20270204000500): F-2 ↔ reestr moslashi manfiy qatorni to'g'ri o'qiydi.
// Sintetik namuna; so'mda (server numeric). Reader kodi o'zgarmagan — bu test shu xatti-harakatni qotiradi.
import { describe, expect, it } from 'vitest';
import { f2Birliklar, shartnomaMoslash } from './f2-moslash';
import type { MoslashShartnoma } from './turlar';

const m = (reestr: MoslashShartnoma['f2_reestr']): MoslashShartnoma => ({
  id: 1, raqam: '1', f3: [], tolovlar: [],
  f2: [
    { akt_id: 1, obyekt_id: 11, oy: '2026-09-01', raqam: 'F2-1', holat: 'tasdiqlangan', hujjat_jami: 1000, ustama: { pryamye: 1000, katsiz: 0, ustamali: 1200, podval: { itogo4: 1200, nds: 144, vsego: 1344 } } },
    { akt_id: 5, obyekt_id: 11, oy: '2026-10-01', raqam: 'F2-5', holat: 'tasdiqlangan', hujjat_jami: -1000, ustama: { pryamye: -1000, katsiz: 0, ustamali: -1200, podval: { itogo4: -1200, nds: -144, vsego: -1344 } } },
  ],
  f2_reestr: reestr,
});
const qator = (id: number, aktId: number, raqam: string, a: number, b: number, c: number, holat: string) =>
  ({ id, akt_id: aktId, raqam, lot: null, obyekt_ish: null, davr: null, oy: aktId === 1 ? '2026-09-01' : '2026-10-01', qqssiz: a, qqs: b, qqs_bilan: c, holat_matn: holat, forma3_id: null, versiya: 1 });

describe('storno reestr qatori (manfiy)', () => {
  it('manfiy reestr qatori storno aktga bog\'lanadi: ogohlantirishsiz, jami = reestr jami (netto)', () => {
    const b = f2Birliklar(m([qator(1, 1, '1', 1200, 144, 1344, 'Активно'), qator(2, 5, '2', -1200, -144, -1344, 'Сторно')]));
    const s = b.find((x) => x.aktId === 5)!;
    expect(s.reestrQqssiz).toBe(-120000); expect(s.reestrQqsBilan).toBe(-134400); expect(s.asosiy).toBe(-134400); expect(s.asosiyManba).toBe('reestr');
    expect(s.ogoh).toEqual([]); expect(s.holat).toBe('tasdiqlangan'); expect(s.raqam).toBe('F2-5');
    expect(shartnomaMoslash(m([qator(1, 1, '1', 1200, 144, 1344, 'Активно'), qator(2, 5, '2', -1200, -144, -1344, 'Сторно')])).jami.f2QqsBilan).toBe(0);
  });
  it('eski holat (storno qatori yo\'q): REESTR_YOQ belgisi; qatorlardan olingan manfiy summa ham netto 0 beradi', () => {
    const mm = m([qator(1, 1, '1', 1200, 144, 1344, 'Активно')]);
    const s = f2Birliklar(mm).find((x) => x.aktId === 5)!;
    expect(s.ogoh).toContain('REESTR_YOQ'); expect(s.asosiy).toBe(-134400); expect(s.asosiyManba).toBe('qatorlar');
    expect(shartnomaMoslash(mm).jami.f2QqsBilan).toBe(0);
  });
  it('tartib: oy bo\'yicha, keyin raqam (manfiy qator o\'z oyida)', () => {
    const b = f2Birliklar(m([qator(2, 5, '10', -1200, -144, -1344, 'Сторно'), qator(1, 1, '9', 1200, 144, 1344, 'Активно')]));
    expect(b.map((x) => x.aktId)).toEqual([1, 5]);
  });
});
