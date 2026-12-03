import { describe, expect, it } from 'vitest';
import { PROGNOZ_MIN_OY, prognozQur } from './prognoz';

const m = (oy: string, ortacha_narx: number) => ({ oy, ortacha_narx });
describe('prognozQur', () => {
  it('chiziqli trend: 100,110,120 (oyiga +10) -> 2026-06 uchun 150', () => {
    const p = prognozQur([m('2026-01-01', 100), m('2026-02-01', 110), m('2026-03-01', 120)], '2026-06-30');
    expect(p).toMatchObject({ ok: true, yorliq: 'PROGNOZ', oySoni: 3, dan: '2026-01', oxirgi: '2026-03', tugash: '2026-06' });
    if (p.ok) { expect(p.narx).toBeCloseTo(150, 9); expect(p.qiyaOy).toBeCloseTo(10, 9); expect(p.r2).toBeCloseTo(1, 9); }
  });
  it('oylar orasida teshik bo\'lsa x — haqiqiy oy farqi (yan, mar, apr)', () => {
    const p = prognozQur([m('2026-01-01', 100), m('2026-03-01', 120), m('2026-04-01', 130)], '2026-05');
    expect(p.ok).toBe(true);
    if (p.ok) expect(p.narx).toBeCloseTo(140, 9);
  });
  it('3 tadan kam OYLIK nuqta -> prognoz YO\'Q (taxmin yo\'q)', () => {
    expect(PROGNOZ_MIN_OY).toBe(3);
    expect(prognozQur([m('2026-01-01', 100), m('2026-02-01', 110)], '2026-06')).toEqual({ ok: false, sabab: 'KAM_NUQTA', oySoni: 2 });
    expect(prognozQur([], '2026-06')).toMatchObject({ ok: false, sabab: 'KAM_NUQTA', oySoni: 0 });
  });
  it('bir oyning takror nuqtalari bitta hisoblanadi; noto\'g\'ri/nol/NaN narx tashlanadi', () => {
    const p = prognozQur([m('2026-01-01', 100), m('2026-01-15', 100), m('2026-02-01', 0), m('2026-03-01', NaN)], '2026-06');
    expect(p).toMatchObject({ ok: false, sabab: 'KAM_NUQTA', oySoni: 1 });
  });
  it('tugash sanasi noto\'g\'ri yoki oxirgi kuzatuvdan oldin', () => {
    const pts = [m('2026-01-01', 100), m('2026-02-01', 110), m('2026-03-01', 120)];
    expect(prognozQur(pts, 'ertaga')).toMatchObject({ ok: false, sabab: 'TUGASH_NOTOGRI' });
    expect(prognozQur(pts, '2026-02-10')).toMatchObject({ ok: false, sabab: 'TUGASH_OTGAN' });
  });
  it('trend manfiy narxga olib kelsa prognoz berilmaydi', () => {
    expect(prognozQur([m('2026-01-01', 30), m('2026-02-01', 20), m('2026-03-01', 10)], '2026-12')).toMatchObject({ ok: false, sabab: 'TREND_MANFIY' });
  });
  it('barcha narx bir xil: qiya 0, r2 null', () => {
    const p = prognozQur([m('2026-01-01', 50), m('2026-02-01', 50), m('2026-03-01', 50)], '2026-09');
    expect(p).toMatchObject({ ok: true, narx: 50, qiyaOy: 0, r2: null });
  });
});
