import { expect, it, vi } from 'vitest';
import { serverQaytar } from './hujjat-sarf';

it('token qaytmasa xabar logda qoladi va takror chaqiruv avvalgi operation ID ni ishlatadi', async () => {
  const fetchMock = vi.fn<typeof fetch>();
  fetchMock.mockResolvedValueOnce(Response.json({ ok: false }, { status: 503 }));
  fetchMock.mockResolvedValueOnce(Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetchMock);
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test' };
    const args = { actorId: 3, kompaniyaId: 9, sarfOperationId: 'original-operation' };
    expect(await serverQaytar(env, args)).toBe(false);
    expect(await serverQaytar(env, args)).toBe(true);
    expect(log).toHaveBeenCalledExactlyOnceWith('HUJJAT_TOKEN_QAYTARILMADI', { kompaniya_id: 9, operation_id: 'original-operation' });
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    expect(fetchMock.mock.calls[0][1]?.body).toBe(fetchMock.mock.calls[1][1]?.body);
  } finally {
    log.mockRestore();
    vi.unstubAllGlobals();
  }
});
