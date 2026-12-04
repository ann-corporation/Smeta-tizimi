// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SESSIYA_VAQT_MS, sessiyaOl, sessiyaQaytaOl } from './sessiya-holat';

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('sessiyaOl', () => {
  it('bir vaqtdagi chaqiruvlar -> 1 ta fetch; 401 -> yoq; 500 -> xato', async () => {
    const f = vi.fn(async () => json({}, 401));
    vi.stubGlobal('fetch', f);
    const [a, b] = await Promise.all([sessiyaOl(), sessiyaOl()]);
    expect(f).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ holat: 'yoq' }); expect(b).toEqual({ holat: 'yoq' });
    sessiyaQaytaOl();
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 500)));
    expect(await sessiyaOl()).toEqual({ holat: 'xato', xato: 'Server xatosi: 500' });
  });

  it('javob kelmasa SESSIYA_VAQT_MS dan so\'ng uziladi (xato), qayta urinish yangi so\'rov boshlaydi', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_u: string, init?: { signal?: AbortSignal }) => new Promise((_r, rej) => { init?.signal?.addEventListener('abort', () => rej(new Error('abort'))); })));
    const p = sessiyaOl();
    await vi.advanceTimersByTimeAsync(SESSIYA_VAQT_MS);
    expect((await p).holat).toBe('xato');
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: true, rol: 'pto' })));
    expect((await sessiyaOl()).holat).toBe('bor');
  });
});
