import { describe, expect, it } from 'vitest';
import { boshqaBirliklar, chegaraOqi, kelajakSana, narxSakrashi, ortiqMiqdor, takrorHujjat, yetmaganQoldiq, type HujjatQatoriSf } from './tekshiruv';
import { tuzatishQoralama, farqDalolatnomasi } from './sanoq-farq';

const q = (id: number, x: Partial<HujjatQatoriSf> = {}): HujjatQatoriSf => ({ id, sana: '2026-12-01', nomi: 'Sement', postavshik: 'Alfa', holat: 'faol', manba: null, operatsiya: 'prixod', c11_sf_tasdiq: '45 / 2026-12-01', c11_storno_of_id: null, c11_juft_id: null, ...x });

describe('saqlashdan oldingi tekshiruvlar', () => {
  it('kelajak sana', () => { expect(kelajakSana('2026-12-29', '2026-12-28')).toBe(true); expect(kelajakSana('2026-12-28', '2026-12-28')).toBe(false); });
  it('chegara faqat musbat son; bo‘sh yoki buzuq — null', () => {
    expect(chegaraOqi({ narx_foiz: 10 })).toEqual({ narxFoiz: 10, miqdorFoiz: null });
    expect(chegaraOqi({ narx_foiz: '10', miqdor_foiz: 0 })).toEqual({ narxFoiz: null, miqdorFoiz: null });
    expect(narxSakrashi(200, 100, null)).toBeNull();
    expect(narxSakrashi(120, 100, 10)).toBe(20);
    expect(narxSakrashi(105, 100, 10)).toBeNull();
    expect(ortiqMiqdor(12, 10, 5)).toBe(20);
  });
  it('birlik farqi va qoldiq yetmasligi', () => {
    const r = [{ nomi: 'Sement', birligi: 't', qoldiq: 5 }];
    expect(boshqaBirliklar(r, 'sement', 'kg')).toEqual(['t']);
    expect(boshqaBirliklar(r, 'sement', 't')).toEqual([]);
    expect(yetmaganQoldiq(r, 'Sement', 't', 6)).toBe(5);
    expect(yetmaganQoldiq(r, 'Sement', 't', 5)).toBeNull();
    expect(yetmaganQoldiq(r, 'Armatura', 't', 6)).toBeNull();
  });
  it('takror hujjat: sf yoki izohdagi raqam; storno qilingan va boshqa yetkazuvchi hisoblanmaydi', () => {
    expect(takrorHujjat([q(1)], '45', 'alfa')?.id).toBe(1);
    expect(takrorHujjat([q(2, { c11_sf_tasdiq: null, izoh: 'Накладная № 45; заявка №3' })], '45', '')?.id).toBe(2);
    expect(takrorHujjat([q(1)], '45', 'Beta')).toBeNull();
    expect(takrorHujjat([q(1), q(3, { c11_storno_of_id: 1, manba: 'x_storno' })], '45', 'Alfa')).toBeNull();
    expect(takrorHujjat([q(1)], '4', 'Alfa')).toBeNull();
  });
  it('sanoq: kamomad → chiqim, ortiqcha → kirim; birliksiz va teng qator kirmaydi; dalolatnoma yasaladi', () => {
    const s = [
      { kalit: 'a', nom: 'A', birlik: 't', hisobda: 5, sanaldi: 4.7, farq: -0.3 }, { kalit: 'b', nom: 'B', birlik: 'kg', hisobda: 1, sanaldi: 3, farq: 2 },
      { kalit: 'c', nom: 'C', birlik: null, hisobda: 1, sanaldi: 0, farq: -1 }, { kalit: 'd', nom: 'D', birlik: 't', hisobda: 1, sanaldi: 1, farq: 0 },
    ];
    expect(tuzatishQoralama(s).map((x) => [x.kalit, x.operatsiya, x.miqdor])).toEqual([['a', 'chiqim', 0.3], ['b', 'prixod', 2]]);
    expect(farqDalolatnomasi({ sklad: 'S', sana: '2026-12-28', qatorlar: s }).byteLength).toBeGreaterThan(1000);
  });
});
