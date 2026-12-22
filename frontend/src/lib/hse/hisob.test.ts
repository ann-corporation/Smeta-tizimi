import { describe, expect, it } from 'vitest';
import { davrOqiOmbor, davrOyOqi, davrYozOmbor, davrdaMi, guruhlar, kunQosh, odamHolati, oyQosh, type Odam, type Yozuv } from './hisob';

const y = (id: number, kadrId: number, tur: Yozuv['tur'], sana: string, oz: Partial<Yozuv> = {}): Yozuv => ({ id, kadrId, obyektId: 1, tur, sana, instruktor: 'Sidikov S.', mavzu: null, bekor: false, ...oz });

describe('sana hisobi', () => {
  it('oy qo‘shishda oy oxiri kesiladi, yil o‘tadi, noto‘g‘ri kirish null', () => {
    expect(oyQosh('2026-01-31', 1)).toBe('2026-02-28');
    expect(oyQosh('2028-01-31', 1)).toBe('2028-02-29');
    expect(oyQosh('2026-11-15', 3)).toBe('2027-02-15');
    expect(oyQosh('2026-12-31', 12)).toBe('2027-12-31');
    expect(oyQosh('2026-13-01', 1)).toBeNull();
    expect(oyQosh('abc', 1)).toBeNull();
    expect(oyQosh('2026-01-01', -1)).toBeNull();
    expect(kunQosh('2026-12-22', 14)).toBe('2027-01-05');
  });
  it('davr maydoni: faqat 1..60 butun son', () => {
    expect(davrOyOqi('6')).toBe(6);
    for (const v of ['', null, undefined, '0', '-1', '2.5', 'abc', '61']) expect(davrOyOqi(v), String(v)).toBeNull();
  });
  it('davr brauzer omborida kompaniya bo‘yicha saqlanadi, ombor buzilsa jim null', () => {
    const m = new Map<string, string>();
    const ombor = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    davrYozOmbor(ombor, 7, 6);
    expect(davrOqiOmbor(ombor, 7)).toBe(6);
    expect(davrOqiOmbor(ombor, 8)).toBeNull();
    davrYozOmbor(ombor, 7, null);
    expect(davrOqiOmbor(ombor, 7)).toBeNull();
    expect(davrOqiOmbor({ getItem: () => { throw new Error('x'); }, setItem: () => undefined, removeItem: () => undefined }, 7)).toBeNull();
  });
});

describe('takroriy instruktaj holati', () => {
  const bugun = '2026-12-22';
  it('yozuv yo‘q — «ma‘lumot yo‘q», muddat o‘ylab topilmaydi (davr bor bo‘lsa ham)', () => {
    const h = odamHolati(1, [], bugun, 6);
    expect(h).toMatchObject({ holat: 'yoq', keyingi: null, asos: null, oxirgi: null, kirishBor: false });
  });
  it('faqat kirish instruktaji muddat boshlamaydi', () => {
    const h = odamHolati(1, [y(1, 1, 'kirish', '2026-01-01')], bugun, 6);
    expect(h.holat).toBe('yoq'); expect(h.kirishBor).toBe(true); expect(h.oxirgi?.tur).toBe('kirish');
  });
  it('davr kiritilmagan — muddat hisoblanmaydi', () => {
    for (const davr of [null, 0, 2.5]) expect(odamHolati(1, [y(1, 1, 'birlamchi', '2026-06-01')], bugun, davr as number | null)).toMatchObject({ holat: 'davr_yoq', keyingi: null });
  });
  it('o‘tgan / yaqin / joyida: chegara kunlari aniq', () => {
    expect(odamHolati(1, [y(1, 1, 'birlamchi', '2026-06-01')], bugun, 6)).toMatchObject({ holat: 'otgan', keyingi: '2026-12-01' });
    expect(odamHolati(1, [y(1, 1, 'takroriy', '2026-06-22')], bugun, 6)).toMatchObject({ holat: 'yaqin', keyingi: '2026-12-22' }); // bugun — hali o'tmagan
    expect(odamHolati(1, [y(1, 1, 'takroriy', '2026-06-23')], bugun, 6).holat).toBe('yaqin'); // 2026-12-23
    expect(odamHolati(1, [y(1, 1, 'takroriy', '2026-07-05')], bugun, 6)).toMatchObject({ holat: 'yaqin', keyingi: '2027-01-05' }); // aynan 14 kun
    expect(odamHolati(1, [y(1, 1, 'takroriy', '2026-07-06')], bugun, 6)).toMatchObject({ holat: 'joyida', keyingi: '2027-01-06' });
  });
  it('muddat oxirgi birlamchi/takroriydan; rejadan tashqari va maqsadli muddatni qayta boshlamaydi; bekor yozuv hisobga olinmaydi', () => {
    const arr = [y(1, 1, 'birlamchi', '2026-01-10'), y(2, 1, 'takroriy', '2026-06-10'), y(3, 1, 'rejadan_tashqari', '2026-12-01'), y(4, 1, 'maqsadli', '2026-12-10'),
      y(5, 1, 'takroriy', '2026-12-20', { bekor: true })];
    const h = odamHolati(1, arr, bugun, 6);
    expect(h.asos?.id).toBe(2); expect(h.keyingi).toBe('2026-12-10'); expect(h.holat).toBe('otgan');
    expect(h.oxirgi?.id).toBe(4);
  });
  it('boshqa odam yozuvi aralashmaydi; noto‘g‘ri sanali yozuv tashlanadi', () => {
    expect(odamHolati(1, [y(1, 2, 'birlamchi', '2026-12-01'), y(2, 1, 'birlamchi', 'noto‘g‘ri')], bugun, 6).holat).toBe('yoq');
  });
});

describe('guruhlash va davr kesishmasi', () => {
  const odam = (kadrId: number, oz: Partial<Odam> = {}): Odam => ({ kadrId, ism: `Odam ${kadrId}`, lavozim: null, dan: null, gacha: null, ...oz });
  it('kerak / ma‘lumot yo‘q / kirish yo‘q alohida sanaladi', () => {
    const odamlar = [odam(1), odam(2), odam(3), odam(4)];
    const yoz = [y(1, 1, 'birlamchi', '2026-05-01'), y(2, 2, 'takroriy', '2026-12-01'), y(3, 2, 'kirish', '2026-11-01')];
    const g = guruhlar(odamlar, yoz, '2026-12-22', 6);
    expect(g.kerak.map((q) => q.odam.kadrId)).toEqual([1]);
    expect(g.malumotYoq.map((q) => q.odam.kadrId)).toEqual([3, 4]);
    expect(g.kirishYoq.map((q) => q.odam.kadrId)).toEqual([1, 3, 4]);
  });
  it('davr kiritilmasa hech kim «kerak» ro‘yxatiga tushmaydi', () => {
    expect(guruhlar([odam(1)], [y(1, 1, 'birlamchi', '2020-01-01')], '2026-12-22', null).kerak).toEqual([]);
  });
  it('obyektga biriktirilgan sanalar davr bilan kesishadi (sana yo‘q — ochiq chegara)', () => {
    expect(davrdaMi({ dan: null, gacha: null }, '2026-12-01', '2026-12-31')).toBe(true);
    expect(davrdaMi({ dan: '2027-01-01', gacha: null }, '2026-12-01', '2026-12-31')).toBe(false);
    expect(davrdaMi({ dan: null, gacha: '2026-11-30' }, '2026-12-01', '2026-12-31')).toBe(false);
    expect(davrdaMi({ dan: '2026-12-31', gacha: '2026-12-31' }, '2026-12-01', '2026-12-31')).toBe(true);
  });
});
