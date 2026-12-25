import { describe, expect, it } from 'vitest';
import { balansXulosa, osvXulosa, sverkaXulosa, tekshiruvBandlari, tenglikF2, tenglikF3 } from './tekshiruv';
import { hujjatYol } from './hisob';
import type { BuxHisobot, BuxOsv, BuxProvodka, BuxSverka } from '../../api/t2-bux-hisob';

const f3 = { soni: 0, daftar: null, manba: null, farq: null, sinxronlanmagan_soni: 0, nds_siz: null, qqs: null };
const f2 = { saqlangan: null, jonli: null, farq: null, nomalum_soni: 0 };

describe('uch holat: bo‘sh kirishda yashil emas', () => {
  it('F-2/F-3 tengligi', () => {
    expect(tenglikF3(f3 as never).holat).toBe('nomalum');
    expect(tenglikF2(f2 as never, 0).holat).toBe('nomalum');
    expect(tenglikF3({ ...f3, soni: 1, daftar: 100, manba: 100, farq: 0 } as never).holat).toBe('mos');
    expect(tenglikF3({ ...f3, soni: 1, daftar: 100, manba: 120, farq: 20 } as never).holat).toBe('farq');
    expect(tenglikF2({ ...f2, saqlangan: 5, jonli: 5, farq: 0, nomalum_soni: 1 } as never, 2).holat).toBe('nomalum');
  });
  it('OSV, balans, sverka', () => {
    expect(osvXulosa({ jami_dt: 0, jami_kt: 0 }, true).holat).toBe('nomalum');
    expect(osvXulosa({ jami_dt: 5, jami_kt: 5 }, true).holat).toBe('mos');
    const h = { forma: 'balans', tekshiruv: 0, xaritalanmagan: [], qatorlar: [] } as unknown as BuxHisobot;
    expect(balansXulosa(h).holat).toBe('nomalum');
    const q = { tur: 'hisob', hisoblar: ['5110'], summa: -10 };
    expect(balansXulosa({ ...h, qatorlar: [q] } as never)).toMatchObject({ holat: 'nomalum', amal: 'tekshiruv' });
    expect(balansXulosa({ ...h, qatorlar: [{ ...q, hisoblar: ['0200'] }] } as never).holat).toBe('mos');
    const s = { ogohlantirish: ['inn'], farqli_soni: 0, qatorlar: [] } as unknown as BuxSverka;
    expect(sverkaXulosa(s).holat).toBe('nomalum');
    expect(sverkaXulosa({ ...s, ogohlantirish: [] }).holat).toBe('nomalum');
  });
});

describe('tekshiruv oldi', () => {
  const r = (kod: string, tur: string, yopilish: number) => ({ kod, tur, yopilish, nom_uz: kod });
  const p = (id: number, dt: string, kt: string, extra: Partial<BuxProvodka> = {}) =>
    ({ id, sana: '2026-01-02', dt, kt, summa: 100, kontragent_id: 1, manba_tur: 'ombor_kirim', manba_id: id, tur: 'oddiy', storno_id: null, hujjat: null, izoh: null, ...extra }) as BuxProvodka;

  it('manfiy pul, teskari hisob, QQSsiz xarid, ish haqi, kontragentsiz', () => {
    const osv = { qatorlar: [r('5110', 'aktiv', -5), r('4010', 'aktiv', -7), r('0200', 'passiv', 3), r('6710', 'passiv', 9)], jami_dt: 1, jami_kt: 1 } as unknown as BuxOsv;
    const j = [p(1, '1010', '6010'), p(2, '2010', '6010'), p(3, '4410', '6010', { manba_id: 2 }), p(4, '4010', '9030', { manba_tur: 'forma3', kontragent_id: null })];
    const b = Object.fromEntries(tekshiruvBandlari(osv, j, j.length).map((x) => [x.id, x]));
    expect(b.manfiy_pul.qatorlar.map((x) => x.kalit)).toEqual(['5110']);
    expect(b.teskari.qatorlar.map((x) => x.kalit)).toEqual(['4010']);
    expect(b.qqssiz.qatorlar.map((x) => x.kalit)).toEqual(['1']);
    expect(b.ish_haqi.holat).toBe('farq');
    expect(b.kontragentsiz.qatorlar.map((x) => x.kalit)).toEqual(['4']);
  });
  it('ma’lumot yo‘q yoki kesilgan jurnal — «mos» emas', () => {
    expect(tekshiruvBandlari(null, null, 0).every((x) => x.holat === 'nomalum')).toBe(true);
    const osv = { qatorlar: [r('5110', 'aktiv', 5)] } as unknown as BuxOsv;
    expect(tekshiruvBandlari(osv, [p(1, '5110', '4010', { manba_tur: 'tolov' })], 900).find((x) => x.id === 'kontragentsiz')?.holat).toBe('nomalum');
  });
});

describe('hujjat havolasi', () => {
  it('to‘lov aynan o‘z yozuviga; xarajat havolasiz', () => {
    expect(hujjatYol('tolov', 164)).toEqual({ yol: '/admin/moliya?tab=tolov&tolov=164', aniq: true });
    expect(hujjatYol('xarajat', 3)).toBeNull();
    expect(hujjatYol('forma3', 1, 7)).toEqual({ yol: '/admin/nakopitelniy?obyekt=7', aniq: false });
  });
});
