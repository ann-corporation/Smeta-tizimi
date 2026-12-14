import { describe, expect, it } from 'vitest';
import { kampaniyalar, ulush } from './manba-hisob';

describe('manba-hisob', () => {
  it('kun x kanal x kampaniya -> kanal x kampaniya yig\'indisi (soni kamayish tartibida; kampaniyasiz alohida)', () => {
    const r = kampaniyalar([
      { kun: '2026-12-14', kanal: 'google_ads', utm_campaign: 'bahor', soni: 2 },
      { kun: '2026-12-13', kanal: 'google_ads', utm_campaign: 'bahor', soni: 3 },
      { kun: '2026-12-13', kanal: 'direct', utm_campaign: null, soni: 4 },
      { kun: '2026-12-13', kanal: 'google_ads', utm_campaign: null, soni: 1 },
    ]);
    expect(r).toEqual([
      { kanal: 'google_ads', utm_campaign: 'bahor', soni: 5 },
      { kanal: 'direct', utm_campaign: null, soni: 4 },
      { kanal: 'google_ads', utm_campaign: null, soni: 1 },
    ]);
  });
  it('bo\'sh/null kirish -> []; ulush: jami 0 -> null (noma\'lum, 0 emas)', () => {
    expect(kampaniyalar(null)).toEqual([]); expect(kampaniyalar([])).toEqual([]);
    expect(ulush(1, 0)).toBeNull(); expect(ulush(1, 4)).toBe(25);
  });
});
