import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost } from './xato';

const chaqir = (tana: unknown, env: Record<string, string> = {}, sarlavha: Record<string, string> = {}) =>
  (onRequestPost as unknown as (c: unknown) => Promise<Response>)({
    request: new Request('https://qurai.uz/api/xato', { method: 'POST', headers: { 'Content-Type': 'application/json', ...sarlavha }, body: JSON.stringify(tana) }),
    env,
  });

describe('/api/xato', () => {
  afterEach(() => vi.restoreAllMocks());

  it('GAS sozlanmagan bo‘lsa ham xato Cloudflare jurnaliga yoziladi (avval 503 bilan yo‘qolardi)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await chaqir({ manba: 'ErrorBoundary', xabar: 'oq ekran', url: '/admin/f2' });
    expect(r.status).toBe(200);
    expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({ tur: 'frontend_xato', manba: 'ErrorBoundary', xabar: 'oq ekran', url: '/admin/f2' });
  });
  it('GAS sozlangan bo‘lsa unga ham uzatadi', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    const r = await chaqir({ manba: 'js', xabar: 'x' }, { GAS_URL: 'https://gas.example/exec', GAS_TOKEN: 't' });
    expect(r.status).toBe(200);
    expect(JSON.parse(String((f.mock.calls[0][1] as RequestInit).body))).toMatchObject({ fn: 'apiXatoYoz' });
  });
  it('begona saytdan qabul qilinmaydi', async () => {
    expect((await chaqir({ xabar: 'x' }, {}, { Origin: 'https://yomon.example' })).status).toBe(403);
  });
});
