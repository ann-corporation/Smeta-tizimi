/** Narx uchun faqat yo‘l masofasi: xato — YOL_TOPILMADI, ikkinchi provayder, oraliq bekatlar, kesh. Raqamlar o‘ylab topilgan. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keshTozala, marshrutHisobla } from './yuk-marshrut';
import { zaxiraManba } from './saqlanadigan-masofa';

const A = { lat: 40.1, lng: 65.37 }, B = { lat: 39.77, lng: 64.42 }, C = { lat: 39.9, lng: 64.9 };
const osrmJavob = (km: number) => new Response(JSON.stringify({ code: 'Ok', routes: [{ distance: km * 1000, duration: km * 60, geometry: { coordinates: [[65.37, 40.1], [64.42, 39.77]] } }] }));
const yiqilgan = () => vi.fn(async () => { throw new Error('vaqt tugadi'); }) as unknown as typeof fetch;
beforeEach(() => keshTozala());

describe('faqatYol', () => {
  it('xizmat javob bermasa raqam emas, xato', async () => {
    expect(await marshrutHisobla(A, B, { faqatYol: true, fetchFn: yiqilgan() })).toEqual({ ok: false, code: 'YOL_TOPILMADI' });
    expect(await marshrutHisobla(A, B, { faqatYol: true, baza: 'yoq', fetchFn: yiqilgan() })).toEqual({ ok: false, code: 'YOL_TOPILMADI' });
  });
  it('asosiy yiqilsa sozlangan ikkinchi provayder so‘raladi', async () => {
    const f = vi.fn(async (url: string) => {
      if (url.startsWith('https://asosiy.example.test')) throw new Error('yiqildi');
      return new Response(JSON.stringify({ trip: { summary: { length: 131, time: 7200 } } }));
    }) as unknown as typeof fetch;
    const r = await marshrutHisobla(A, B, { faqatYol: true, baza: 'https://asosiy.example.test', valhalla: 'https://zaxira.example.test', fetchFn: f });
    expect(r).toMatchObject({ ok: true, natija: { km: 131, daqiqa: 120, manba: 'yol' } });
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('zaxira faqat ochiq sozlangan bo‘lsa; Google va «yoq» — yo‘q', () => {
    expect(zaxiraManba({})).toBeNull();
    expect(zaxiraManba({ valhalla: 'https://maps.googleapis.com' })).toBeNull();
    expect(zaxiraManba({ saqlanadigan: 'yoq', valhalla: 'https://v.example.test' })).toBeNull();
    expect(zaxiraManba({ saqlanadigan: 'valhalla', valhalla: 'https://v.example.test', baza: 'https://o.example.test' })).toEqual({ tur: 'osrm', url: 'https://o.example.test' });
  });
  it('oraliq bekatlar bitta so‘rovda, ikkinchi marta keshdan', async () => {
    const f = vi.fn(async () => osrmJavob(150)) as unknown as typeof fetch;
    const o = { faqatYol: true, orqali: [C], fetchFn: f };
    expect(await marshrutHisobla(A, B, o)).toMatchObject({ ok: true, natija: { km: 150, kesh: false } });
    expect(await marshrutHisobla(A, B, o)).toMatchObject({ natija: { kesh: true } });
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(vi.mocked(f).mock.calls[0][0])).toContain('65.370000,40.100000;64.900000,39.900000;64.420000,39.770000');
    await marshrutHisobla(A, B, { faqatYol: true, fetchFn: f });
    expect(f).toHaveBeenCalledTimes(2);
  });
});
