import { describe, expect, it } from 'vitest';
import { aosrSanaXatosi, bugunToshkent, bugungiOyToshkent } from './aosr-sana';

describe('АОСР sana qoidasi (trigger bilan bir xil)', () => {
  const bugun = '2026-12-08';
  it('toza sanalar va bo‘sh qiymatlar xatosiz', () => {
    expect(aosrSanaXatosi({ sana: '2026-03-01', boshlanish_sana: '2026-03-01', tugash_sana: '2026-03-01' }, bugun)).toBeNull();
    expect(aosrSanaXatosi({}, bugun)).toBeNull();
    expect(aosrSanaXatosi({ sana: null, boshlanish_sana: null, tugash_sana: null }, bugun)).toBeNull();
    expect(aosrSanaXatosi({ sana: '2026-12-08' }, bugun)).toBeNull(); // bugun — kelajak emas
  });
  it('teskari: boshlanish > tugash yoki boshlanish > akt sanasi', () => {
    expect(aosrSanaXatosi({ boshlanish_sana: '2026-03-05', tugash_sana: '2026-03-02' }, bugun)).toBe('teskari');
    expect(aosrSanaXatosi({ sana: '2026-02-28', boshlanish_sana: '2026-03-01' }, bugun)).toBe('teskari');
    expect(aosrSanaXatosi({ sana: '2026-03-05', boshlanish_sana: '2026-03-01', tugash_sana: '2026-03-02' }, bugun)).toBeNull();
  });
  it('kelajak: sana, boshlanish yoki tugash bugundan keyin', () => {
    expect(aosrSanaXatosi({ sana: '2026-12-09' }, bugun)).toBe('kelajak');
    expect(aosrSanaXatosi({ tugash_sana: '2027-01-01' }, bugun)).toBe('kelajak');
    expect(aosrSanaXatosi({ boshlanish_sana: '2027-01-01' }, bugun)).toBe('kelajak');
  });
  it('ISO vaqt qo‘shimchasi e‘tiborga olinmaydi; bugun Toshkent sanasi (UTC+5)', () => {
    expect(aosrSanaXatosi({ sana: '2026-03-01T19:00:00.000Z' }, bugun)).toBeNull();
    expect(bugunToshkent(new Date('2026-12-08T20:30:00Z'))).toBe('2026-12-09');
    expect(bugunToshkent(new Date('2026-12-08T10:00:00Z'))).toBe('2026-12-08');
  });
});

describe('Toshkent oyi/kuni (UTC emas)', () => {
  it('UTC da oy oxiri, Toshkentda yangi oy boshi', () => {
    const d = new Date('2026-12-31T20:30:00Z');
    expect(bugunToshkent(d)).toBe('2027-01-01');
    expect(bugungiOyToshkent(d)).toBe('2027-01');
  });
});
