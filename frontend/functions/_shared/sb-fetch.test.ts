import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sbUrinish, SbTimeoutError } from './sb-fetch';
import { roleAuthority, sessiyaYaroqsizmi, vakolatKeshTozala } from './role-authority';
import { meBirUchish } from './men-oqish';
import type { Sess } from './auth';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'server-only' };
const sess: Sess = { rol: 'superadmin', foydalanuvchi_id: 7, jti: 't', exp: Date.now() + 3_600_000, kompaniyalar: [{ kompaniya_id: 1, rol: 'superadmin' }] };
const model = { ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'pto', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'pto' }] };
const osilgan = () => new Promise<Response>(() => {}); // hech qachon yechilmaydi, signalga ham e'tibor bermaydi

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); vakolatKeshTozala(); });

describe('sbUrinish', () => {
  it('osilgan chaqiruv timeout bilan rad etiladi, 1 marta qayta uriniladi va ms bilan ogohlantiriladi (token yo\'q)', async () => {
    const run = vi.fn(() => osilgan());
    const p = sbUrinish('t2_x', run).catch((e) => e);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await p).toBeInstanceOf(SbTimeoutError);
    expect(run).toHaveBeenCalledTimes(2);
    const log = (console.warn as any).mock.calls.map((c: unknown[]) => c.join(' ')).join('\n');
    expect(log).toMatch(/rpc=t2_x ms=5000/);
    expect(log).not.toMatch(/server-only/);
  });
  it('birinchi urinish tarmoq xatosi bo\'lsa ikkinchisi muvaffaqiyatli; mantiqiy xato (TypeError emas) qayta urinilmaydi', async () => {
    const run = vi.fn().mockRejectedValueOnce(new TypeError('network')).mockResolvedValueOnce('ok');
    expect(await sbUrinish('a', run)).toBe('ok');
    const mantiq = vi.fn().mockRejectedValue(new Error('boom'));
    await expect(sbUrinish('b', mantiq)).rejects.toThrow('boom');
    expect(mantiq).toHaveBeenCalledTimes(1);
  });
});

describe('roleAuthority: timeout fail-closed + self-healing', () => {
  it('osilgan t2_men_v1 → muddat ichida null (503 yo\'li), yaroqsiz EMAS, ruxsat/sukut rol YO\'Q; keyingi chaqiruv yangidan urinadi va muvaffaqiyatli', async () => {
    const fetcher = vi.fn(osilgan);
    vi.stubGlobal('fetch', fetcher);
    const p = roleAuthority(sess, env);
    await vi.advanceTimersByTimeAsync(10_000);
    const natija = await p;
    expect(natija).toBeNull();
    expect(sessiyaYaroqsizmi(sess)).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(2);
    // Map yozuvi tozalangan: ikkinchi chaqiruv yangi fetch qiladi va muvaffaqiyatli bo'ladi
    fetcher.mockImplementation(async () => Response.json(model));
    expect((await roleAuthority(sess, env))?.rol).toBe('pto');
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it('parallel so\'rovlar osilgan umumiy va\'dani ulashadi, hammasi null bilan tugaydi va keyingisi poyga qilmaydi', async () => {
    const fetcher = vi.fn(osilgan);
    vi.stubGlobal('fetch', fetcher);
    const ps = [roleAuthority(sess, env), roleAuthority(sess, env), roleAuthority(sess, env)];
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await Promise.all(ps)).toEqual([null, null, null]);
    expect(fetcher).toHaveBeenCalledTimes(2); // 1 single-flight × 2 urinish
    fetcher.mockImplementation(async () => Response.json(model));
    expect((await roleAuthority(sess, env))?.rol).toBe('pto');
  });
});

describe('meBirUchish: single-flight o\'zini tuzatadi', () => {
  it('osilsa rad etiladi (muddat ichida), keyin yangi chaqiruv ishlaydi', async () => {
    const fetcher = vi.fn(osilgan);
    vi.stubGlobal('fetch', fetcher);
    const p = meBirUchish(env, 9).catch((e) => e);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(await p).toBeInstanceOf(SbTimeoutError);
    fetcher.mockImplementation(async () => Response.json({ ok: true }));
    const { r, j } = await meBirUchish(env, 9);
    expect(r.ok).toBe(true);
    expect(j).toEqual({ ok: true });
  });
});
