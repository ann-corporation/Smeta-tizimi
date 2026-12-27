/** Android kartasi: `yol_masofa` so‘ralganda yo‘l uzunligi qo‘shiladi; yo‘l olinmasa null (to‘g‘ri chiziq emas). */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../_shared/auth', () => ({ tekshir: async () => ({ foydalanuvchi_id: 7 }) }));
import { onRequestPost } from './yuk-tashish';

const chaqir = async (so: unknown, yol: Response) => {
  vi.stubGlobal('fetch', vi.fn(async (u: string) => (String(u).includes('/rpc/') ? Response.json({ ok: true, yuklar: [{ id: 1, a_lat: 41.3, a_lng: 69.2 }] }) : yol.clone())));
  const r = await onRequestPost({ request: new Request('https://x.test/api/yuk-tashish', { method: 'POST', body: JSON.stringify(so) }), env: { SESSIYA_KALIT: 'k', SUPABASE_URL: 'https://s.supabase.co', SUPABASE_KEY: 'k' }, waitUntil: () => undefined } as never);
  return ((await r.json()) as { natija: { yuklar: Array<Record<string, unknown>> } }).natija.yuklar[0];
};
afterEach(() => vi.unstubAllGlobals());

describe('yuk-tashish yol_km', () => {
  const data = { lat: 40.1, lng: 65.3 };
  it('yo‘l xizmati javob bermasa yol_km null', async () => {
    expect((await chaqir({ amal: 'yaqin', yol_masofa: true, data }, new Response('', { status: 500 }))).yol_km).toBeNull();
  });
  it('so‘ralmasa qator o‘zgarmaydi', async () => {
    expect(await chaqir({ amal: 'yaqin', data }, new Response('', { status: 500 }))).not.toHaveProperty('yol_km');
  });
});
