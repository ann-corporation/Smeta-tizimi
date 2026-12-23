// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jarvisOqi } from './nazorat';

const env = { SUPABASE_URL: 'https://sinov.supabase.co', SUPABASE_KEY: 'sinov' } as never;
const s = { jadval: 't2_sklad_harakat', filtr: 'kompaniya_id=eq.7&holat=eq.faol', ustunlar: 'id', tartib: 'id.asc' };
const javob = (body: unknown, range: string | null) => new Response(JSON.stringify(body), { headers: range ? { 'Content-Range': range } : {} });
afterEach(() => vi.unstubAllGlobals());

describe('jarvisOqi (server jadval o‘qishi)', () => {
  it('ruxsatsiz jadval va boshqa kompaniya filtri serverga bormaydi', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const signal = AbortSignal.timeout(1000);
    expect((await jarvisOqi(env, 7, () => false, signal)(s)).ok).toBe(false);
    for (const filtr of ['holat=eq.faol', 'kompaniya_id=eq.70', 'kompaniya_id=eq.8']) {
      expect((await jarvisOqi(env, 7, () => true, signal)({ ...s, filtr })).ok, filtr).toBe(false);
    }
    expect(f).not.toHaveBeenCalled();
  });
  it('to‘liqlik umumiy sondan olinadi; chala javob ({ok:true}, son yo‘q) - xato', async () => {
    const oqi = () => jarvisOqi(env, 7, () => true, AbortSignal.timeout(1000))(s);
    vi.stubGlobal('fetch', vi.fn(async () => javob([{ id: 1 }], '0-0/3')));
    expect(await oqi()).toMatchObject({ ok: true, toliq: false, jamiServerda: 3 });
    vi.stubGlobal('fetch', vi.fn(async () => javob([{ id: 1 }], '0-0/1')));
    expect(await oqi()).toMatchObject({ ok: true, toliq: true });
    vi.stubGlobal('fetch', vi.fn(async () => javob({ ok: true }, '0-0/1')));
    expect((await oqi()).ok).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => javob([], null)));
    expect((await oqi()).ok).toBe(false);
  });
});
