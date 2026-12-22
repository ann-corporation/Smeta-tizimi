import { describe, expect, it } from 'vitest';
import { qoralamaKaliti, qoralamaOqi, qoralamaTekshir, qoralamaYoz, type KalendarQoralama } from './qoralama';
import { kalendarJavobi } from '../../api/t2-grafik-avto';

const asl: KalendarQoralama = {
  v: 1, tuzildi: '2026-12-22', kalendar: { hafta: 6, bayramlar: ['2027-01-01'] },
  boglanishlar: [{ oldingi: 11, keyingi: 12, tur: 'SS', lag: -2 }], baza: { sana: '2026-12-22', tugash: '2027-02-01', ishlar: { 11: { bosh: '2026-12-22', tugash: '2026-12-30' } } },
};
function xotira() { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, m }; }

describe('kalendar reja qoralamasi', () => {
  it('to\'g\'ri qoralama o\'zgarmay o\'tadi; bayramlar saralanadi va takror olib tashlanadi', () => {
    expect(qoralamaTekshir(asl)).toEqual(asl);
    expect(qoralamaTekshir({ ...asl, kalendar: { hafta: 5, bayramlar: ['2027-03-21', '2027-01-01', '2027-01-01', 'yomon'] } })!.kalendar.bayramlar).toEqual(['2027-01-01', '2027-03-21']);
  });
  it('yaroqsiz tuzilish rad etiladi', () => {
    for (const x of [null, 1, { ...asl, v: 2 }, { ...asl, kalendar: { hafta: 7, bayramlar: [] } }, { ...asl, boglanishlar: [{ oldingi: 1, keyingi: 1, tur: 'FS', lag: 0 }] },
      { ...asl, boglanishlar: [{ oldingi: 1, keyingi: 2, tur: 'SF', lag: 0 }] }, { ...asl, boglanishlar: [{ oldingi: 1, keyingi: 2, tur: 'FS', lag: 1.5 }] },
      { ...asl, baza: { sana: '2026-13-01', tugash: null, ishlar: {} } }, { ...asl, tuzildi: '22.12.2026' }]) expect(qoralamaTekshir(x)).toBeNull();
  });
  it('brauzer xotirasi: kompaniya va obyekt bo\'yicha alohida; buzilgan yozuv — null', () => {
    const x = xotira();
    expect(qoralamaYoz(3, 9, asl, x)).toBe(true);
    expect(qoralamaOqi(3, 9, x)).toEqual(asl);
    expect(qoralamaOqi(3, 10, x)).toBeNull();
    x.m.set(qoralamaKaliti(3, 9), '{buzuq');
    expect(qoralamaOqi(3, 9, x)).toBeNull();
    expect(qoralamaOqi(3, 9, null)).toBeNull();
  });
});

describe('server javobi chegarada tekshiriladi (rule 16)', () => {
  it('{ ok: true } — ro\'yxat yo\'q: oddiy xato, sahifa yiqilmaydi', () => {
    expect(() => kalendarJavobi({ ok: true })).toThrow();
    expect(() => kalendarJavobi({ ok: true, ulush: {} })).toThrow();
    expect(() => kalendarJavobi(null)).toThrow();
  });
  it('to\'g\'ri javob: ulush xaritaga, noma\'lum — null (0 emas), yaroqsiz reja — null', () => {
    const s = kalendarJavobi({ ok: true, reja: { v: 9 }, versiya: 2, ulush: [{ razdel_id: 5, fakt: 0.5, akt: null }, { razdel_id: 'x' }] });
    expect(s).toMatchObject({ mavjud: true, reja: null, versiya: 2 });
    if (s.mavjud) { expect(s.fakt.get(5)).toBe(0.5); expect(s.akt.get(5)).toBeNull(); expect(s.fakt.size).toBe(1); }
  });
});
