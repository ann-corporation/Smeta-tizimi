/** Mijoz qatlami: masofa yozuvi, chiziq ochish, yo'l javobi, qidiruv seansi, zaxira, navigator havolalari. Jonli chaqiruv yo'q. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { masofaMatni, vaqtSoniyadan } from '../logistika/masofa';
import { navigatorHavola } from '../logistika/navigator';
import { polylineOch } from './polyline';
import { yolOqi, yolSora } from './yol';
import { googleHolati, googleTozala, googleYukla, qidiruvSeansi, sozlamaOqi } from './google';

const A = { lat: 40.1, lng: 65.3 }, B = { lat: 40.2, lng: 65.4 };

describe('masofa yozuvi', () => {
  it('0 va noma’lum — null; metr, bir xona, butun km; to‘g‘ri chiziq belgilanadi', () => {
    expect([masofaMatni(0, 'yol'), masofaMatni(null, 'yol'), masofaMatni(-1, 'chiziq')]).toEqual([null, null, null]);
    expect(masofaMatni(0.42, 'yol')).toBe('400 m'); expect(masofaMatni(2.44, 'yol')).toBe('2,4 km'); expect(masofaMatni(17.6, 'yol')).toBe('18 km');
    expect(masofaMatni(2.4, 'chiziq')).toBe('2,4 km (to‘g‘ri chiziq bo‘yicha)');
    expect(vaqtSoniyadan(0)).toBeNull(); expect(vaqtSoniyadan(1500)).toBe('25 daqiqa'); expect(vaqtSoniyadan(15300)).toBe('4 soat 15 daqiqa');
  });
});

describe('yo‘l', () => {
  it('Google hujjatidagi namuna chizig‘i; buzuq matn — bo‘sh', () => {
    expect(polylineOch('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
    expect(polylineOch('_p~iF')).toEqual([]);
  });
  it('javob chegarada: {ok:true} — xato, 0 masofa — yo‘l yo‘q', () => {
    expect(yolOqi({ ok: true })).toEqual({ ok: false, code: 'PROVAYDER' });
    expect(yolOqi({ ok: true, marshrutlar: [{ metr: 0, soniya: 5, polyline: 'a' }] })).toEqual({ ok: false, code: 'YOL_TOPILMADI' });
    expect(yolOqi({ ok: false, code: 'CHEGARA' })).toEqual({ ok: false, code: 'CHEGARA' });
  });
  it('bir vaqtdagi bir xil so‘rov bitta chaqiruv; keyingisi yangidan (saqlanmaydi)', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true, marshrutlar: [{ metr: 1000, soniya: 60, polyline: 'a' }] }))) as unknown as typeof fetch;
    await Promise.all([yolSora({ n: 1 }, f), yolSora({ n: 1 }, f)]);
    expect(f).toHaveBeenCalledTimes(1);
    await yolSora({ n: 1 }, f);
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe('qidiruv seansi', () => {
  it('harflar bo‘yicha bitta token; nuqta olingach yangi token; O‘zbekiston bilan cheklangan', async () => {
    let tokenlar = 0;
    const sorov: Array<{ sessionToken: unknown; includedRegionCodes: string[] }> = [];
    const lib = {
      AutocompleteSessionToken: class { n = ++tokenlar; },
      AutocompleteSuggestion: { fetchAutocompleteSuggestions: async (q: { sessionToken: unknown; includedRegionCodes: string[] }) => {
        sorov.push(q);
        return { suggestions: [{ placePrediction: { placeId: 'p1', text: { toString: () => 'Navoiy' }, toPlace: () => ({ fetchFields: async () => ({}), location: { lat: () => 40.1, lng: () => 65.3 } }) } }] };
      } },
    };
    const s = qidiruvSeansi(() => lib);
    expect(await s('Na')).toEqual([]);
    await s('Nav'); const r = await s('Navo');
    expect(tokenlar).toBe(1); expect(sorov[0].sessionToken).toBe(sorov[1].sessionToken); expect(sorov[0].includedRegionCodes).toEqual(['uz']);
    expect(await r[0].joy()).toEqual({ lat: 40.1, lng: 65.3 });
    await s('Samar'); expect(tokenlar).toBe(2);
  });
});

describe('zaxira (OSM)', () => {
  beforeEach(() => googleTozala());
  it('kalit yo‘q, server xatosi yoki skript yuklanmadi — «yoq», skript so‘ralmaydi yoki rad', async () => {
    expect(sozlamaOqi({ ok: true })).toBeNull(); expect(sozlamaOqi({ ok: true, provayder: 'google' })).toBeNull();
    const qosh = vi.fn(), hujjat = { createElement: () => ({}), head: { appendChild: qosh } } as unknown as Document;
    await googleYukla(vi.fn(async () => new Response(JSON.stringify({ ok: true, provayder: 'osm' }))) as unknown as typeof fetch, hujjat, {});
    expect(googleHolati()).toBe('yoq'); expect(qosh).not.toHaveBeenCalled();
    googleTozala();
    const yiqildi = { createElement: () => ({} as { onerror?: () => void }), head: { appendChild: (s: { onerror?: () => void }) => { queueMicrotask(() => s.onerror?.()); } } } as unknown as Document;
    await googleYukla(vi.fn(async () => new Response(JSON.stringify({ ok: true, provayder: 'google', kalit: 'SINOV' }))) as unknown as typeof fetch, yiqildi, {});
    expect(googleHolati()).toBe('yoq');
  });
});

describe('navigator: Google Maps, 2GIS, geo nomi', () => {
  it('hujjatlashtirilgan shakllar', () => {
    const h = navigatorHavola([B], 'Qum (karyer)')!;
    expect(h.google).toBe('https://www.google.com/maps/dir/?api=1&destination=40.200000%2C65.400000&travelmode=driving');
    expect(h.gis).toBe('dgis://2gis.ru/routeSearch/rsType/car/to/65.400000,40.200000');
    expect(h.geo).toBe('geo:0,0?q=40.200000,65.400000(Qum%20%20karyer)');
  });
  it('ko‘p bekat: Google 3 tagacha oraliq; 2GIS — yo‘q (bekat tashlab yuborilmaydi)', () => {
    const h = navigatorHavola([A, B])!;
    expect(h.google).toContain('&waypoints=40.100000%2C65.300000'); expect(h.gis).toBeNull();
    expect(navigatorHavola([A, B, A, B, A])!.google).toBeNull();
  });
});
