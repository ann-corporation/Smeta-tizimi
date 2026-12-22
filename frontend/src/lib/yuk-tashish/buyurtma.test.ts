import { describe, expect, it } from 'vitest';
import { manzilEsla, manzilTop, narxSabablari, narxTanla, narxYetishmaydi, urlNuqta } from './buyurtma';
import { SUKUT_PARAMETR, tavsiyaNarx } from '../yuk-birjasi/narx';
import { narxP2 } from './narx-p2';

const bahoYoq = tavsiyaNarx({ masofaKm: 42, tonna: 20, parametr: SUKUT_PARAMETR }); // stavka NULL — tavsiya yo'q
const bahoBor = tavsiyaNarx({ masofaKm: 10, tonna: 2, parametr: { ...SUKUT_PARAMETR, stavkaTkm: 1000 } });
const p2Bor = narxP2({ km: 10, sinf: 'orta' }, { baza: 50000, kmSinf: { orta: 6500 }, yuklash: null, kutishSoat: null });
const p2Yoq = narxP2({ km: null, sinf: 'orta' }, { baza: 50000, kmSinf: { orta: 6500 }, yuklash: null, kutishSoat: null });

describe('narxTanla — mavjud narx dvigatelidan tanlaydi, o\'zi hisoblamaydi', () => {
  it('tavsiya: 10 km × 2 t × 1000 × bir tomon 1.7 = 34 000 (QQS siz); QQS 12% bilan 38 080', () => {
    expect(narxTanla(bahoBor, p2Bor, '')).toEqual({ qqsSiz: 34000, qqsBilan: 38080, manba: 'tavsiya' });
  });
  it('tavsiya yo\'q — taxminiy baho: 50 000 + 10 × 6 500 = 115 000', () => {
    expect(narxTanla(bahoYoq, p2Bor, '')).toEqual({ qqsSiz: 115000, qqsBilan: null, manba: 'taxminiy' });
  });
  it('qo\'lda narx ustun; bo\'sh joy va vergul tushunadi; 0 — yo\'q', () => {
    expect(narxTanla(bahoBor, p2Bor, '120 000')).toMatchObject({ qqsSiz: 120000, manba: 'qolda' });
    expect(narxTanla(bahoBor, p2Bor, '0').manba).toBe('tavsiya');
  });
  it('hech biri yo\'q — null (0 emas) va nima yetishmasligi formulasiz', () => {
    expect(narxTanla(bahoYoq, p2Yoq, '')).toEqual({ qqsSiz: null, qqsBilan: null, manba: null });
    expect(narxYetishmaydi(bahoYoq, p2Yoq)).toEqual(['narx sozlamasi', 'manzillar']);
  });
});

describe('narxSabablari — faqat nimaga bog\'liqligi, stavka/koeffitsiyent yo\'q', () => {
  it('masofa, og\'irlik, sinf, shoshilinchlik', () => {
    const s = narxSabablari({ km: 42, tonna: 20, shoshilinch: 'bugun', sinfNom: 'Samosval' });
    expect(s).toEqual([{ kalit: '{n} km yo‘l', n: '42' }, { kalit: '{n} t yuk', n: '20' }, { kalit: 'Samosval' }, { kalit: 'bugun yuklash' }]);
    expect(JSON.stringify(s)).not.toMatch(/stavka|×|koef|k_/);
  });
  it('taxminiy (to\'g\'ri chiziq) masofa aytiladi; oddiy muddat qo\'shilmaydi', () => {
    expect(narxSabablari({ km: 5, kmTaxminiy: true, tonna: null, shoshilinch: 'oddiy' })).toEqual([{ kalit: '{n} km (to‘g‘ri chiziq bo‘yicha)', n: '5' }]);
  });
});

describe('manzil xotirasi (bir marta kiritish)', () => {
  const ombor = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
  it('nom bo\'yicha topadi (katta-kichik harf, bo\'sh joy farqi yo\'q), kompaniyalar alohida', () => {
    const o = ombor();
    manzilEsla(o, 8, 'Navoiy  Sement Zavodi', { lat: 40.1, lng: 65.4 });
    expect(manzilTop(o, 8, 'navoiy sement zavodi')).toEqual({ lat: 40.1, lng: 65.4 });
    expect(manzilTop(o, 9, 'navoiy sement zavodi')).toBeNull();
  });
  it('koordinata matni va qisqa nom eslanmaydi; buzuq xotira — bo\'sh', () => {
    const o = ombor();
    manzilEsla(o, 8, '40.1000, 65.4000', { lat: 40.1, lng: 65.4 });
    manzilEsla(o, 8, 'ab', { lat: 1, lng: 1 });
    expect(o.getItem('yuk-taksi:manzil:8')).toBeNull();
    o.setItem('yuk-taksi:manzil:8', '{buzuq');
    expect(manzilTop(o, 8, 'nimadir')).toBeNull();
    expect(manzilTop(null, 8, 'nimadir')).toBeNull();
  });
  it('urlNuqta: faqat to\'g\'ri koordinata', () => {
    expect(urlNuqta('41.3', '69.2')).toEqual({ lat: 41.3, lng: 69.2 });
    expect(urlNuqta('95', '69')).toBeNull();
    expect(urlNuqta('', '69')).toBeNull();
    expect(urlNuqta(null, null)).toBeNull();
  });
});
