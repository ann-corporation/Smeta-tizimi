import { beforeEach, describe, expect, it, vi } from 'vitest';
import { kechikish, MAX_URINISH, qaytaUrinsaBoladi, urinishTugadi } from './qayta-urinish';
import { navbatniYubor, xotiraOmbor, type NavbatYozuv } from './usta/navbat';
import { navbatniBajarish } from '../_shared/navbat';
import { yozAmali } from '../api/supabase';

const saqlangan = vi.hoisted(() => ({ navbat: [] as unknown[] }));
vi.mock('idb-keyval', () => ({
  get: async () => structuredClone(saqlangan.navbat),
  update: async (_k: string, f: (v: unknown) => unknown[]) => { saqlangan.navbat = f(structuredClone(saqlangan.navbat)); },
}));

const yozuv = (ustiga: Partial<NavbatYozuv> = {}): NavbatYozuv => ({ id: 'op-1', tur: 'fakt', kompaniyaId: 1, obyektId: 2, payload: {}, yaratildi: Date.now(), urinish: 0, ...ustiga });
beforeEach(() => { vi.unstubAllGlobals(); saqlangan.navbat = []; });

describe('umumiy qoida', () => {
  it('faqat tarmoq/408/429/5xx; 4xx va ziddiyat yakuniy', () => {
    for (const s of [0, undefined, 408, 429, 500, 503]) expect(qaytaUrinsaBoladi(s)).toBe(true);
    for (const s of [200, 400, 403, 409, 422]) expect(qaytaUrinsaBoladi(s)).toBe(false);
  });
  it('eksponensial, jitterli, 15 daqiqadan oshmaydi', () => {
    expect(kechikish(1, () => 0)).toBe(7_500);
    expect(kechikish(3, () => 1)).toBe(60_000);
    expect(kechikish(40, () => 1)).toBe(900_000);
  });
  it('urinish yoki muddat chegarasi', () => {
    expect(urinishTugadi(MAX_URINISH - 1, 0, 1)).toBe(false);
    expect(urinishTugadi(MAX_URINISH, 0, 1)).toBe(true);
    expect(urinishTugadi(1, 0, 8 * 86_400_000)).toBe(true);
  });
});

describe('ziddiyat bir marta yuboriladi', () => {
  it('yozAmali: 409 javob qayta yuborilmaydi', async () => {
    const f = vi.fn(async () => Response.json({ ok: false, code: 'CONFLICT', error: 'x' }, { status: 409 }));
    vi.stubGlobal('fetch', f);
    const r = await yozAmali({ amal: 'erp_amal', operation_id: '11111111-1111-4111-8111-111111111111' });
    expect(r.ok).toBe(false); expect(r.code).toBe('CONFLICT'); expect(f).toHaveBeenCalledTimes(1);
  });
  it('eski navbat: biznes rad etgan buyruq ikkinchi marta yuborilmaydi', async () => {
    const f = vi.fn(async () => Response.json({ ok: false, error: 'versiya ziddiyati' }));
    vi.stubGlobal('fetch', f);
    saqlangan.navbat = [{ id: 'a', fn: 'apiHolatSaqla', args: [], vaqt: Date.now(), holat: 'kutmoqda' }];
    await navbatniBajarish(); await navbatniBajarish();
    expect(f).toHaveBeenCalledTimes(1);
    expect(saqlangan.navbat).toMatchObject([{ holat: 'rad', xatoXabar: 'versiya ziddiyati' }]);
  });
});

describe('usta navbati chegarasi', () => {
  it('oxirgi urinishdan keyin rad ro‘yxatiga o‘tadi va qayta yuborilmaydi', async () => {
    const o = xotiraOmbor(); await o.qosh(yozuv({ urinish: MAX_URINISH - 1 }));
    const yubor = vi.fn(async () => ({ ok: false as const, qayta: true as const, xato: 'Server javob bermadi' }));
    expect(await navbatniYubor(o, yubor, () => true)).toEqual({ yuborildi: 0, qoldi: 0, rad: 1 });
    await navbatniYubor(o, yubor, () => true);
    expect(yubor).toHaveBeenCalledTimes(1);
    expect((await o.hammasi())[0].xato).toBe('Server javob bermadi');
  });
});
