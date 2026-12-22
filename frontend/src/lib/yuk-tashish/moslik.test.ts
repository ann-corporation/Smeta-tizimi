import { describe, expect, it } from 'vitest';
import { JOY_ESKIRISH_DAQ, joyHolati, moslikBilanTartib, yukMoslik } from './moslik';

const HOZIR = Date.parse('2026-12-22T10:00:00Z');
const daqOldin = (d: number) => new Date(HOZIR - d * 60_000).toISOString();

describe('joyHolati', () => {
  it('chegara: 10 daqiqa — yangi, 10 daqiqa 1 soniya — eskirgan', () => {
    expect(JOY_ESKIRISH_DAQ).toBe(10);
    expect(joyHolati({ lat: 0, lng: 0, vaqt: daqOldin(10) }, HOZIR)).toBe('yangi');
    expect(joyHolati({ lat: 0, lng: 0, vaqt: new Date(HOZIR - 601_000).toISOString() }, HOZIR)).toBe('eskirgan');
  });
  it('vaqtsiz yoki buzuq vaqtli joy eskirgan; joy yo\'q — yoq', () => {
    expect(joyHolati({ lat: 0, lng: 0, vaqt: null }, HOZIR)).toBe('eskirgan');
    expect(joyHolati({ lat: 0, lng: 0, vaqt: 'kecha' }, HOZIR)).toBe('eskirgan');
    expect(joyHolati(null, HOZIR)).toBe('yoq');
    expect(joyHolati({ lat: Number.NaN, lng: 0, vaqt: daqOldin(1) }, HOZIR)).toBe('yoq');
  });
});

describe('yukMoslik — sig\'im, tur, masofa', () => {
  it('sig\'im: 20 t yukka 25 t mashina mos, 10 t yetmaydi (server SIGIM_YETMAYDI bilan bir xil), sig\'imi yo\'q — noma\'lum', () => {
    expect(yukMoslik({ tonna: 20 }, [{ yuk_t: 25 }], null, HOZIR)).toMatchObject({ sigim: 'mos', mumkin: true });
    expect(yukMoslik({ tonna: 20 }, [{ yuk_t: 10 }], null, HOZIR)).toMatchObject({ sigim: 'yetmaydi', mumkin: false });
    expect(yukMoslik({ tonna: 20 }, [{ yuk_t: null }], null, HOZIR)).toMatchObject({ sigim: 'nomalum', mumkin: true });
    expect(yukMoslik({ tonna: null }, [{ yuk_t: 10 }], null, HOZIR).sigim).toBe('nomalum');
    expect(yukMoslik({ tonna: 20 }, [{ yuk_t: 20 }], null, HOZIR).sigim).toBe('mos'); // teng — yetadi (server: yuk_t < tonna rad)
  });
  it('hajm ham tekshiriladi: 30 m³ yukka 25 m³ kuzov yetmaydi', () => {
    expect(yukMoslik({ tonna: 5, hajm_m3: 30 }, [{ yuk_t: 10, yuk_m3: 25 }], null, HOZIR).sigim).toBe('yetmaydi');
  });
  it('bir nechta mashina: eng mosi tanlanadi', () => {
    expect(yukMoslik({ tonna: 20, mashina_sinf: 'samosval' }, [{ yuk_t: 10, turi: 'samosval' }, { yuk_t: 30, turi: 'yuk' }, { yuk_t: 25, turi: 'samosval' }], null, HOZIR))
      .toMatchObject({ sigim: 'mos', tur: 'mos' });
  });
  it('tur: samosval so\'ralgan — tent boshqa (to\'siq emas), og\'irlik sinfi (orta) — har qanday tur mos, sinf yo\'q — mos', () => {
    expect(yukMoslik({ tonna: 5, mashina_sinf: 'samosval' }, [{ yuk_t: 10, turi: 'tent' }], null, HOZIR)).toMatchObject({ tur: 'boshqa', mumkin: true });
    expect(yukMoslik({ tonna: 5, mashina_sinf: 'orta' }, [{ yuk_t: 10, turi: 'ref' }], null, HOZIR).tur).toBe('mos');
    expect(yukMoslik({ tonna: 5, mashina_sinf: null }, [{ yuk_t: 10, turi: 'ref' }], null, HOZIR).tur).toBe('mos');
    expect(yukMoslik({ tonna: 5, mashina_sinf: 'ref' }, [], null, HOZIR).tur).toBe('nomalum');
  });
  it('masofa qo\'lda hisoblangan: meridian bo\'ylab 1° = 6371·π/180 = 111.19 km; ekvator bo\'ylab 1° ham 111.19 km', () => {
    expect(yukMoslik({ tonna: 1, a_lat: 1, a_lng: 0 }, [], { lat: 0, lng: 0, vaqt: daqOldin(1) }, HOZIR).km).toBe(111.19);
    expect(yukMoslik({ tonna: 1, a_lat: 0, a_lng: 1 }, [], { lat: 0, lng: 0, vaqt: daqOldin(1) }, HOZIR).km).toBe(111.19);
    // 0.5° kenglik = 55.6 km (111.195 / 2 = 55.5975 -> 55.6)
    expect(yukMoslik({ tonna: 1, a_lat: 41.5, a_lng: 69 }, [], { lat: 41, lng: 69, vaqt: daqOldin(1) }, HOZIR).km).toBe(55.6);
  });
  it('eskirgan joy: masofa hisoblanmaydi (null), taxmin yo\'q', () => {
    const m = yukMoslik({ tonna: 1, a_lat: 1, a_lng: 0 }, [], { lat: 0, lng: 0, vaqt: daqOldin(45) }, HOZIR);
    expect(m).toMatchObject({ joy: 'eskirgan', km: null });
  });
  it('yuk koordinatasi yo\'q — masofa null', () => {
    expect(yukMoslik({ tonna: 1 }, [], { lat: 0, lng: 0, vaqt: daqOldin(1) }, HOZIR).km).toBeNull();
  });
});

describe('moslikBilanTartib', () => {
  const mashina = [{ yuk_t: 15, turi: 'samosval' }];
  const joy = { lat: 41, lng: 69, vaqt: daqOldin(2) };
  const yuklar = [
    { id: 1, tonna: 20, a_lat: 41.01, a_lng: 69 },                              // sig'im yetmaydi — oxirida
    { id: 2, tonna: 10, a_lat: 41.5, a_lng: 69 },                               // mos, 55.6 km
    { id: 3, tonna: 10, a_lat: 41.1, a_lng: 69 },                               // mos, 11.12 km
    { id: 4, tonna: 10, mashina_sinf: 'tent', a_lat: 41.05, a_lng: 69 },        // tur boshqa — mos turdan keyin
    { id: 5, tonna: null, a_lat: 41.02, a_lng: 69 },                            // sig'im noma'lum — aniq mosdan keyin
    { id: 6, tonna: 10 },                                                       // mos, masofa noma'lum — masofasi ma'lumdan keyin
  ];
  it('tartib: mumkin > sig\'im mos > tur mos > ma\'lum masofa (yaqini) > noma\'lum masofa > id', () => {
    const r = moslikBilanTartib(yuklar, (y) => yukMoslik(y, mashina, joy, HOZIR));
    expect(r.map((x) => x.id)).toEqual([3, 2, 6, 4, 5, 1]);
    expect(r[0].moslik.km).toBe(11.12);
  });
  it('zaxira masofa (server joydan_km) mijoz masofasi yo\'q bo\'lsa ishlatiladi; kirish massivi o\'zgarmaydi', () => {
    const q = [{ id: 1, tonna: 5, joydan_km: 30 }, { id: 2, tonna: 5, joydan_km: 4 }, { id: 3, tonna: 5, joydan_km: 4 }];
    const nusxa = JSON.stringify(q);
    expect(moslikBilanTartib(q, (y) => yukMoslik(y, mashina, null, HOZIR), (y) => y.joydan_km).map((x) => x.id)).toEqual([2, 3, 1]);
    expect(JSON.stringify(q)).toBe(nusxa);
  });
});
