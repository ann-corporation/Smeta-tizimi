import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { xatoYubor, xatoYuborTozala } from './kuzatuv';

describe('xatoYubor: brauzer xatosi /api/xato ga (superadmin shart emas)', () => {
  const f = vi.fn(async () => new Response('{"ok":true}'));
  beforeEach(() => { xatoYuborTozala(); f.mockClear(); vi.stubGlobal('fetch', f); });
  afterEach(() => vi.unstubAllGlobals());

  it('/api/xato ga POST qiladi, /api/gas ga emas', () => {
    expect(xatoYubor('js', 'x is not a function', { url: '/admin/f2', line: 7 })).toBe(true);
    const [yol, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(yol).toBe('/api/xato');
    expect(init.method).toBe('POST');
    expect(init.keepalive).toBe(true);
    expect(JSON.parse(String(init.body))).toMatchObject({ manba: 'js', xabar: 'x is not a function', url: '/admin/f2', line: 7 });
  });
  it('bir xil xabar bir marta; sessiyada ko‘pi bilan 5 ta', () => {
    expect(xatoYubor('js', 'a')).toBe(true);
    expect(xatoYubor('js', 'a')).toBe(false);
    for (const x of ['b', 'c', 'd', 'e']) expect(xatoYubor('js', x)).toBe(true);
    expect(xatoYubor('js', 'f')).toBe(false);
    expect(f).toHaveBeenCalledTimes(5);
  });
  it('bo‘sh xabar yuborilmaydi; uzun xabar qirqiladi; fetch yiqilsa ham xato tashlamaydi', () => {
    expect(xatoYubor('js', '')).toBe(false);
    f.mockImplementationOnce(async () => { throw new Error('tarmoq'); });
    expect(xatoYubor('promise', 'y'.repeat(5000))).toBe(true);
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body)).xabar).toHaveLength(2000);
  });
});
