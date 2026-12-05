import { describe, expect, it } from 'vitest';
import { deklaratsiyaTekshir, eTiborTalab, kiruvchiQqsHolati, QQS_HOLATLAR, QQS_HOLAT_NOM } from './qqs';

describe('kiruvchiQqsHolati (2026: yuqori xavfli ESF — faqat to‘langandan keyin)', () => {
  const g = '2027-02-28';
  it('past/o‘rta xavf va qabul qilingan ESF — hisobga olinadi', () => {
    expect(kiruvchiQqsHolati({ nds: 120, esfHolat: 'qabul', esfXavf: 'past', tolanganSana: null }, g)).toBe('tan_olingan');
    expect(kiruvchiQqsHolati({ nds: 120, esfHolat: 'qabul', esfXavf: 'orta', tolanganSana: null }, g)).toBe('tan_olingan');
  });
  it('yuqori xavf: to‘lovsiz — kutiladi; to‘langan — hisobga olinadi; davr oxiridan keyin to‘langan — kutiladi', () => {
    expect(kiruvchiQqsHolati({ nds: 120, esfHolat: 'qabul', esfXavf: 'yuqori', tolanganSana: null }, g)).toBe('tolov_kutilmoqda');
    expect(kiruvchiQqsHolati({ nds: 120, esfHolat: 'qabul', esfXavf: 'yuqori', tolanganSana: '2027-02-20' }, g)).toBe('tan_olingan');
    expect(kiruvchiQqsHolati({ nds: 120, esfHolat: 'qabul', esfXavf: 'yuqori', tolanganSana: '2027-02-28' }, g)).toBe('tan_olingan');
    expect(kiruvchiQqsHolati({ nds: 120, esfHolat: 'qabul', esfXavf: 'yuqori', tolanganSana: '2027-03-05' }, g)).toBe('tolov_kutilmoqda');
  });
  it('null = noma‘lum: xavf kiritilmagan ESF «past» emas', () => {
    expect(kiruvchiQqsHolati({ nds: 120, esfHolat: 'qabul', esfXavf: null, tolanganSana: null }, g)).toBe('xavf_nomalum');
  });
  it('ESF yo‘q / kutilmoqda / rad — hisobga olinmaydi; QQS 0 — alohida', () => {
    expect(kiruvchiQqsHolati({ nds: 120, esfHolat: null, esfXavf: 'past', tolanganSana: null }, g)).toBe('esf_yoq');
    expect(kiruvchiQqsHolati({ nds: 120, esfHolat: 'kutilmoqda', esfXavf: 'past', tolanganSana: null }, g)).toBe('esf_kutilmoqda');
    expect(kiruvchiQqsHolati({ nds: 120, esfHolat: 'rad', esfXavf: 'past', tolanganSana: null }, g)).toBe('esf_rad');
    expect(kiruvchiQqsHolati({ nds: 0, esfHolat: null, esfXavf: null, tolanganSana: null }, g)).toBe('qqs_yoq');
  });
  it('har holatning nomi bor', () => { for (const k of QQS_HOLATLAR) expect(QQS_HOLAT_NOM[k].nom.length).toBeGreaterThan(0); });
});

describe('deklaratsiyaTekshir', () => {
  const h = { sotuv_nds_reyestr: 1000.1, xarid_jami: { tan_olingan: { soni: 2, nds: 400.2 }, tolov_kutilmoqda: { soni: 1, nds: 99 } } };
  it('kiritilmagan summa — tekshirilmagan (null), 0 emas', () => {
    expect(deklaratsiyaTekshir(h, { chiqarilgan: null, kirish: null })).toEqual({ chiqarilganFarq: null, kirishFarq: null, mos: null });
  });
  it('kiruvchi QQS faqat hisobga olinadigan qism bilan solishtiriladi', () => {
    expect(deklaratsiyaTekshir(h, { chiqarilgan: 1000.1, kirish: 400.2 })).toEqual({ chiqarilganFarq: 0, kirishFarq: 0, mos: true });
    const x = deklaratsiyaTekshir(h, { chiqarilgan: 1000.1, kirish: 499.2 });
    expect(x.kirishFarq).toBe(-99); expect(x.mos).toBe(false);
  });
  it('tan olingan QQS umuman yo‘q bo‘lsa farq = −deklaratsiya', () => {
    expect(deklaratsiyaTekshir({ sotuv_nds_reyestr: 0, xarid_jami: {} }, { chiqarilgan: null, kirish: 10 }).kirishFarq).toBe(-10);
  });
  it('0.1+0.2 yaxlitlash', () => {
    expect(deklaratsiyaTekshir({ sotuv_nds_reyestr: 0.1 + 0.2, xarid_jami: {} }, { chiqarilgan: 0.3, kirish: null }).chiqarilganFarq).toBe(0);
  });
});

describe('eTiborTalab', () => {
  it('faqat hisobga olinmagan holatlar yig‘iladi', () => {
    const r = eTiborTalab({ xarid_jami: { tan_olingan: { soni: 5, nds: 500 }, tolov_kutilmoqda: { soni: 2, nds: 240 }, xavf_nomalum: { soni: 1, nds: 0.1 }, esf_yoq: { soni: 1, nds: 0.2 }, qqs_yoq: { soni: 3, nds: 0 } } });
    expect(r).toEqual({ soni: 4, nds: 240.3 });
  });
});
