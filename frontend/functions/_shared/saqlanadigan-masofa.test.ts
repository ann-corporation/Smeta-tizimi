/** Saqlanadigan masofa Google'dan olinmasligi va o'z Valhalla serveri javobi (yozib olingan shakl; jonli chaqiruv yo'q). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { saqlanadiganManba } from './saqlanadigan-masofa';
import { keshTozala, marshrutHisobla } from './yuk-marshrut';

const A = { lat: 40.1, lng: 65.37 }, B = { lat: 39.77, lng: 64.42 };
beforeEach(() => keshTozala());

describe('saqlanadigan masofa manbasi', () => {
  it('Google hech qanday sozlama bilan chaqirilmaydi', async () => {
    const f = vi.fn(async () => new Response('{}')) as unknown as typeof fetch;
    for (const o of [{ saqlanadigan: 'google' }, { baza: 'https://routes.googleapis.com/directions/v2' }, { saqlanadigan: 'valhalla', valhalla: 'https://maps.googleapis.com' }]) {
      keshTozala();
      const r = await marshrutHisobla(A, B, { ...o, fetchFn: f });
      expect(r).toMatchObject({ ok: true, natija: { manba: 'taxminiy' } });
    }
    expect(f).not.toHaveBeenCalled();
  });
  it('sukut — hozirgi holat (OSRM); «yoq» — tashqi so‘rov yo‘q', () => {
    expect(saqlanadiganManba({})).toEqual({ tur: 'osrm', url: '' });
    expect(saqlanadiganManba({ saqlanadigan: 'yoq' }).tur).toBe('yoq');
    expect(saqlanadiganManba({ baza: 'yoq' }).tur).toBe('yoq');
    expect(saqlanadiganManba({ saqlanadigan: 'valhalla' }).tur).toBe('yoq');
  });
  it('o‘z Valhalla: yuk profili; 0 masofa — taxminiy', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ trip: { summary: { length: 128.44, time: 9000 } } }))) as unknown as typeof fetch;
    const r = await marshrutHisobla(A, B, { saqlanadigan: 'valhalla', valhalla: 'https://yol.example.test/', fetchFn: f });
    expect(r).toMatchObject({ ok: true, natija: { km: 128.4, daqiqa: 150, manba: 'yol' } });
    expect(vi.mocked(f).mock.calls[0][0]).toBe('https://yol.example.test/route');
    expect(JSON.parse(String((vi.mocked(f).mock.calls[0][1] as RequestInit).body))).toMatchObject({ costing: 'truck', units: 'kilometers' });
    keshTozala();
    const nol = vi.fn(async () => new Response(JSON.stringify({ trip: { summary: { length: 0, time: 0 } } }))) as unknown as typeof fetch;
    expect(await marshrutHisobla(A, B, { saqlanadigan: 'valhalla', valhalla: 'https://yol.example.test', fetchFn: nol })).toMatchObject({ natija: { manba: 'taxminiy' } });
  });
  it('masofani yozadigan modullar Google yo‘l qatlamini import qilmaydi', () => {
    for (const fayl of ['src/api/t2-yuk-birjasi.ts', 'src/lib/yuk-tashish/geo.ts', 'src/admin/yuk-birjasi/YukTahrir.tsx', 'functions/_shared/yuk-marshrut.ts', 'functions/api/yuk-marshrut.ts']) {
      expect(readFileSync(resolve(__dirname, '../..', fayl), 'utf8'), fayl).not.toMatch(/xarita\/yol|google-marshrut|YolPaneli|api\/xarita/);
    }
  });
});
