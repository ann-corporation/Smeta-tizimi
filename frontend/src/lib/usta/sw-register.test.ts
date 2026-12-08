import { afterEach, describe, expect, it, vi } from 'vitest';
import { swRoyxat, swRoyxatMumkin, tauridami } from './sw-register';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const w = window as unknown as Record<string, unknown>;
afterEach(() => { delete w.__TAURI__; delete w.__TAURI_INTERNALS__; vi.restoreAllMocks(); });

describe('servis-worker ro\u2018yxati (guard)', () => {
  it('Tauri ichida aniqlanadi va ro\u2018yxatdan o\u2018tmaydi', () => {
    expect(tauridami()).toBe(false);
    w.__TAURI__ = {};
    expect(tauridami()).toBe(true);
    expect(swRoyxatMumkin(true)).toBe(false);
  });

  it('production emas — ro\u2018yxatdan o\u2018tmaydi', () => {
    expect(swRoyxatMumkin(false)).toBe(false);
  });

  it('swRoyxat Tauri/dev da register chaqirmaydi', () => {
    const register = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true });
    w.__TAURI_INTERNALS__ = {};
    swRoyxat();
    window.dispatchEvent(new Event('load'));
    expect(register).not.toHaveBeenCalled();
  });
});

describe('public/sw.js: pul ma\u2019lumoti keshlanmaydi', () => {
  const kod = readFileSync(join(__dirname, '..', '..', '..', 'public', 'sw.js'), 'utf8');
  it('/api/, /functions/ va supabase tarmoqqa o\u2018tadi, faqat qobiq va /assets keshlanadi, kesh versiyali', () => {
    expect(kod).toMatch(/VERSIYA = 'smeta-qobiq-v\d+'/);
    expect(kod).toContain("startsWith('/api/')");
    expect(kod).toContain("startsWith('/functions/')");
    expect(kod).toMatch(/supabase/i);
    expect(kod).toContain("r.method !== 'GET'");
    expect(kod).toContain("startsWith('/assets/')");
  });
});
describe('public/sw.js: deploy paytidagi HTML fallback asset sifatida keshlanmaydi', () => {
  const kod = readFileSync(join(__dirname, '..', '..', '..', 'public', 'sw.js'), 'utf8');
  // turiTogri ni sw.js dan ajratib olib, haqiqiy Response bilan tekshiramiz
  const boshi = kod.indexOf('function turiTogri');
  const oxiri = kod.indexOf('\n}\n', boshi) + 2;
  const turiTogri = new Function(`${kod.slice(boshi, oxiri)}; return turiTogri;`)() as (yol: string, res: Response) => boolean;
  const javob = (ct: string) => new Response('x', { headers: { 'content-type': ct } });
  it('.js uchun faqat javascript; HTML hech qachon', () => {
    expect(turiTogri('/assets/a-1.js', javob('application/javascript'))).toBe(true);
    expect(turiTogri('/assets/a-1.js', javob('text/html; charset=utf-8'))).toBe(false);
    expect(turiTogri('/assets/a-1.css', javob('text/css'))).toBe(true);
    expect(turiTogri('/assets/a-1.css', javob('text/html'))).toBe(false);
    expect(turiTogri('/ikonlar/i.png', javob('image/png'))).toBe(true);
  });
  it('versiya v3+ (v2 dagi buzuq yozuvlar o\u2018chadi) va kesh chegaralangan', () => {
    const v = Number(/smeta-qobiq-v(\d+)/.exec(kod)?.[1]);
    expect(v).toBeGreaterThanOrEqual(3);
    expect(kod).toMatch(/ASSET_MAX = \d+/);
    expect(kod).toContain('kesimla(');
  });
});
