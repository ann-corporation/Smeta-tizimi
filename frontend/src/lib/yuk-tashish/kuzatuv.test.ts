import { describe, expect, it } from 'vitest';
import { egaKuzatTekshir, holatChizigi, joyKorinish, soatToshkent } from './kuzatuv';
import type { EgaKuzat } from '../../api/t2-yuk-tashish';

const bron = (qadam: string): NonNullable<EgaKuzat['bron']> => ({ id: 5, holat: 'bron', qadam: qadam as never, qabul_kod: '4821', tashuvchi: 'Ali', telefon: null, reyting: null, reyting_soni: 0, qabul_nom: null, yetkazildi_vaqt: null });
const joy = (soniya: number, extra: Partial<NonNullable<EgaKuzat['joy']>> = {}): NonNullable<EgaKuzat['joy']> => ({ lat: 41.3, lng: 69.2, vaqt: '2026-12-22T05:00:00Z', soniya_oldin: soniya, iz: [], ...extra });

describe('egaKuzatTekshir (qoida 16: javob chegarada tekshiriladi)', () => {
  it('{ ok: true } yolg\'iz — normal xato, sahifa yiqilmaydi', () => {
    expect(() => egaKuzatTekshir({ ok: true })).toThrow('JAVOB_NOTOGRI');
    expect(() => egaKuzatTekshir(null)).toThrow();
    expect(() => egaKuzatTekshir([])).toThrow();
  });
  it('bron yoki joy noto\'g\'ri shaklda — xato; iz massiv bo\'lmasa — xato', () => {
    expect(() => egaKuzatTekshir({ ok: true, yuk_holat: 'bron', bron: 'x' })).toThrow();
    expect(() => egaKuzatTekshir({ ok: true, yuk_holat: 'bron', bron: bron('bron'), joy: { lat: 'a', lng: 1, vaqt: 'x' } })).toThrow();
    expect(() => egaKuzatTekshir({ ok: true, yuk_holat: 'bron', bron: bron('bron'), joy: { ...joy(1), iz: 'x' } })).toThrow();
  });
  it('to\'g\'ri javob: numeric matn (Postgres numeric) songa aylanadi, buzuq iz nuqtalari tashlanadi', () => {
    const d = egaKuzatTekshir({ ok: true, yuk_holat: 'yolda', buyurtma_id: 3, qabul_so_rov: false, bron: bron('yolda'), joy: { ...joy(30), lat: '41.300000', lng: '69.200000', iz: [[41.3, 69.2, 1], ['x'], [41.31, 69.21]] } });
    expect(d.joy).toMatchObject({ lat: 41.3, lng: 69.2, iz: [[41.3, 69.2, 1], [41.31, 69.21, 0]] });
    expect(d.buyurtma_id).toBe(3);
  });
  it('bronsiz e\'lon javobi', () => {
    expect(egaKuzatTekshir({ ok: true, yuk_holat: 'elon', bron: null, joy: null, qabul_so_rov: false, buyurtma_id: null })).toMatchObject({ yuk_holat: 'elon', bron: null, joy: null });
  });
});

describe('holatChizigi', () => {
  const holat = (d: Pick<EgaKuzat, 'yuk_holat' | 'bron'>) => holatChizigi(d).qadamlar.map((q) => q.holat[0]).join('');
  it('e\'lon: birinchi qadam joriy', () => { expect(holat({ yuk_holat: 'elon', bron: null })).toBe('jkkkkkk'); });
  it('yuklandi: oldingilar o\'tdi, yuklandi joriy', () => { expect(holat({ yuk_holat: 'yolda', bron: bron('yuklandi') })).toBe('oooj' + 'kkk'); });
  it('yopildi: hammasi o\'tdi', () => { expect(holat({ yuk_holat: 'yopildi', bron: bron('yetkazdi') })).toBe('ooooooo'); });
  it('bekor: alohida yakuniy matn', () => { expect(holatChizigi({ yuk_holat: 'bekor', bron: null }).alohida).toBe('Bekor qilingan'); });
});

describe('joyKorinish — eskirgan joy ko\'rsatilmaydi', () => {
  it('2 daqiqalik joy — yangi, nuqta bilan', () => {
    expect(joyKorinish({ bron: bron('yolda'), joy: joy(120) })).toEqual({ tur: 'yangi', lat: 41.3, lng: 69.2, daqiqa: 2, vaqt: '2026-12-22T05:00:00Z' });
  });
  it('chegara: 600 s — yangi, 601 s — eskirgan (nuqta yo\'q, faqat vaqt)', () => {
    expect(joyKorinish({ bron: bron('yolda'), joy: joy(600) }).tur).toBe('yangi');
    const e = joyKorinish({ bron: bron('yolda'), joy: joy(601) });
    expect(e).toEqual({ tur: 'eskirgan', vaqt: '2026-12-22T05:00:00Z', daqiqa: 10 });
    expect('lat' in e).toBe(false);
  });
  it('joy yo\'q, bron yo\'q, yetkazilgan yoki arxivlangan — yoq', () => {
    expect(joyKorinish({ bron: bron('yolda'), joy: null }).tur).toBe('yoq');
    expect(joyKorinish({ bron: null, joy: joy(5) }).tur).toBe('yoq');
    expect(joyKorinish({ bron: bron('yetkazdi'), joy: joy(5) }).tur).toBe('yoq');
    expect(joyKorinish({ bron: bron('yolda'), joy: joy(5, { arxivlandi: true }) }).tur).toBe('yoq');
  });
});

describe('soatToshkent', () => {
  it('UTC+5', () => { expect(soatToshkent('2026-12-22T05:07:00Z')).toBe('10:07'); expect(soatToshkent('2026-12-22T21:30:00Z')).toBe('02:30'); expect(soatToshkent('x')).toBe('—'); });
});
