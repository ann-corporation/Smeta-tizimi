import { afterEach, describe, expect, it, vi } from 'vitest';
import { birXilRaqam, qatorQarori, raqamBelgisi } from './belgi';
import { ishJoyiStore } from './qulf-store';
import { belgilaJavobi, holatJavobi, qarorJavobi, savolJavobi, topilmaJavobi, type HolatQator, type QarorQator } from './tekshir';

const h = (o: Partial<HolatQator> = {}): HolatQator => ({ kalit: 'k', versiya: 2, qiymat: '10', daraja: 'ustamali', manba: 'sintetik', hisoblangan: '2027-01-01T00:00:00Z', topilma_id: null, tekshiruv: 'tekshirilmagan', ...o });
const q = (o: Partial<QarorQator>): QarorQator => ({ id: 1, obyekt_id: 1, qator_id: 5, mavzu: 'm', qaror: 'q', kim: 'egasi', qaror_sanasi: '2027-01-01', asos: 'a', almashtirdi_id: null, amalda: true, yaratildi: 'x', ...o });

describe('API chegarasi: {ok:true} bilan ham yiqilmaydi', () => {
  it('ro\'yxat massiv bo\'lmasa oddiy xato', () => {
    for (const f of [holatJavobi, qarorJavobi, topilmaJavobi, savolJavobi, belgilaJavobi]) {
      expect(() => f({ ok: true })).toThrow(Error);
      expect(() => f(null)).toThrow(Error);
      expect(() => f({ ok: false, code: 'X' })).toThrow(/X/);
    }
  });
  it('to\'g\'ri javob o\'tadi', () => {
    expect(holatJavobi({ ok: true, qatorlar: [h()] })).toHaveLength(1);
    expect(belgilaJavobi({ ok: true, boshqalar: [] }).ogohlantirish).toBe(false);
  });
});

describe('raqam belgisi', () => {
  it('tekshirilmagan raqam belgilanadi, daraja va manba bor', () => {
    const b = raqamBelgisi(h());
    expect(b).toMatchObject({ tekshirilmagan: true, daraja: 'ustamali', manba: 'sintetik', versiya: 2 });
    expect(raqamBelgisi(h({ tekshiruv: 'egasi_tasdiqlagan' })).tekshirilmagan).toBe(false);
  });
  it('darajasiz raqam jimgina qolmaydi', () => {
    expect(raqamBelgisi(h({ daraja: null })).daraja).toBe('daraja_nomalum');
  });
  it('ikki sessiya bir xil raqamni olganini solishtiradi', () => {
    expect(birXilRaqam(h(), h())).toBe(true);
    expect(birXilRaqam(h(), h({ versiya: 3 }))).toBe(false);
    expect(birXilRaqam(h({ qiymat: null }), h({ qiymat: '0' }))).toBe(false);
  });
});

describe('qator yonidagi qaror', () => {
  it('faqat shu qatorning amaldagi qarorlari, yangisi birinchi', () => {
    const r = qatorQarori([q({ id: 1 }), q({ id: 2, amalda: false }), q({ id: 3 }), q({ id: 4, qator_id: 9 })], 5);
    expect(r.map((x) => x.id)).toEqual([3, 1]);
  });
});

describe('ish joyi do\'koni', () => {
  afterEach(() => vi.useRealTimers());
  it('ikkinchi sessiya ogohlantiriladi', async () => {
    const belgila = vi.fn(async () => ({ ok: true, boshqalar: [{ actor_id: 1, sessiya: 'a', nom: 'A', boshlandi: 'x', yangilandi: 'y' }] }));
    const s = ishJoyiStore({ transport: { belgila, chiq: vi.fn(async () => ({ ok: true })) }, resurs: 'f2:1', sessiya: 'b' });
    const h1 = await s.belgila();
    expect(h1.ogohlantirish).toBe(true);
    expect(belgila).toHaveBeenCalledWith({ resurs: 'f2:1', sessiya: 'b', nom: null });
  });
  it('noto\'g\'ri javob yoki migratsiya yo\'qligi ogohlantirishsiz, xato bilan qoladi', async () => {
    const s = ishJoyiStore({ transport: { belgila: async () => ({ ok: true }), chiq: async () => ({}) }, resurs: 'o', sessiya: 'b' });
    const h1 = await s.belgila();
    expect(h1.ogohlantirish).toBe(false);
    expect(h1.xato).toBeTruthy();
    const s2 = ishJoyiStore({ transport: { belgila: async () => { throw new Error('QULF_YOQ'); }, chiq: async () => ({}) }, resurs: 'o', sessiya: 'b' });
    expect((await s2.belgila()).xato).toBe('QULF_YOQ');
  });
  it('davriy yurak urishi va to\'xtatish', async () => {
    vi.useFakeTimers();
    const belgila = vi.fn(async () => ({ ok: true, boshqalar: [] }));
    const chiq = vi.fn(async () => ({ ok: true }));
    const s = ishJoyiStore({ transport: { belgila, chiq }, resurs: 'o', sessiya: 'b', oraliqMs: 1000 });
    const kuzat = vi.fn();
    s.obuna(kuzat);
    await s.boshlash();
    await vi.advanceTimersByTimeAsync(2100);
    expect(belgila).toHaveBeenCalledTimes(3);
    await s.toxtat();
    await vi.advanceTimersByTimeAsync(3000);
    expect(belgila).toHaveBeenCalledTimes(3);
    expect(chiq).toHaveBeenCalledWith({ resurs: 'o', sessiya: 'b' });
    expect(kuzat).toHaveBeenCalled();
  });
});
