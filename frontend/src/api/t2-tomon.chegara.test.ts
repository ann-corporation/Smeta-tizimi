import { describe, it, expect, vi, afterEach } from 'vitest';
import { taqdimlarOl, zakazchikObyektlarOl, aloqalarOl, bugunOl, taqdimTafsilotOl, murojaatTafsilotOl, nazoratTayinlarOl, qatorIzohlariOl, tolovXabarlariOl } from './t2-tomon';
import { subIshlarimOl, subAktlarOl, subKunNavbatOl } from './t2-sub';
import { ijaralarOl, ijaraOl } from './t2-texnika-ijara';
import { aosrQamrovOl, nazoratUyOl } from './t2-nazorat';
import { tomonQidir } from './t2-ekotizim';

const javob = (j: unknown) => vi.stubGlobal('fetch', vi.fn(async () => ({ status: 200, text: async () => JSON.stringify(j) })));
afterEach(() => vi.unstubAllGlobals());
const xato = { ok: false, error: 'Server javobi noto‘g‘ri' };

describe('tomonOqi - chegara tekshiruvi', () => {
  const massivlar: Array<[string, () => Promise<unknown>]> = [
    ['taqdimlarOl', () => taqdimlarOl(1)],
    ['zakazchikObyektlarOl', () => zakazchikObyektlarOl(1)],
    ['aloqalarOl', () => aloqalarOl(1)],
    ['tolovXabarlariOl', () => tolovXabarlariOl(1)],
  ];
  for (const [nom, chaqir] of massivlar) {
    it(`${nom}: faqat { ok: true } - oddiy xato`, async () => { javob({ ok: true }); expect(await chaqir()).toEqual(xato); });
    it(`${nom}: obyekt (massiv emas) - oddiy xato`, async () => { javob({ ok: true, natija: { qatorlar: [] } }); expect(await chaqir()).toEqual(xato); });
    it(`${nom}: to'g'ri massiv o'tadi`, async () => { javob({ ok: true, natija: [] }); expect(await chaqir()).toEqual({ ok: true, natija: [] }); });
  }

  const obyektlar: Array<[string, () => Promise<unknown>, unknown]> = [
    ['bugunOl', () => bugunOl(1), { obyektlar: [], kutayotgan: {}, sana: '2026-01-01' }],
    ['taqdimTafsilotOl', () => taqdimTafsilotOl(1, 2), { taqdim: {}, qatorlar: [], hodisalar: [] }],
    ['murojaatTafsilotOl', () => murojaatTafsilotOl(1, 2), { murojaat: {}, hujjatlar: [], hodisalar: [] }],
    ['nazoratTayinlarOl', () => nazoratTayinlarOl(1), { bergan: [], olgan: [], xodimlar: [], kim_tekshiradi: [] }],
    ['qatorIzohlariOl', () => qatorIzohlariOl(1, 2), { izohlar: [] }],
    ['subIshlarimOl', () => subIshlarimOl(1), { ishlar: [] }],
    ['subAktlarOl', () => subAktlarOl(1, 'kelgan'), { aktlar: [] }],
    ['subKunNavbatOl', () => subKunNavbatOl(1), { aktlar: [] }],
    ['ijaralarOl', () => ijaralarOl(1), { ijaralar: [] }],
    ['ijaraOl', () => ijaraOl(1, 5), { ijara: {}, kunlar: [], aktlar: [] }],
    ['aosrQamrovOl', () => aosrQamrovOl(1, { aktId: 3 }), { qatorlar: [], xulosa: {} }],
    ['nazoratUyOl', () => nazoratUyOl(1), { obyektlar: [], jami: {} }],
    ['tomonQidir', () => tomonQidir(1, 'abc'), { odamlar: [], tashkilotlar: [] }],
  ];
  for (const [nom, chaqir, togri] of obyektlar) {
    it(`${nom}: faqat { ok: true } - oddiy xato`, async () => { javob({ ok: true }); expect(await chaqir()).toEqual(xato); });
    it(`${nom}: to'g'ri shakl o'tadi`, async () => { javob({ ok: true, ...(togri as object) }); expect((await chaqir() as { ok: boolean }).ok).toBe(true); });
  }

  it('server { ok: false } oldingidek o\'tadi', async () => {
    javob({ ok: false, error: 'Ruxsat yo\'q', code: 'RUXSAT_YOQ' });
    expect(await taqdimlarOl(1)).toEqual({ ok: false, error: 'Ruxsat yo\'q', code: 'RUXSAT_YOQ' });
  });
});
