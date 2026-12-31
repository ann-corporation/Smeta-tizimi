/** Android kartasi: `yol_masofa` so‘ralganda yo‘l uzunligi qo‘shiladi; yo‘l olinmasa null (to‘g‘ri chiziq emas). */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../_shared/auth', () => ({ tekshir: async () => ({ foydalanuvchi_id: 7 }) }));
import { onRequestPost } from './yuk-tashish';
import { YT_XATO } from '../../src/lib/yuk-tashish/xato-matn';

const chaqir = async (so: unknown, yol: Response) => {
  vi.stubGlobal('fetch', vi.fn(async (u: string) => (String(u).includes('/rpc/') ? Response.json({ ok: true, yuklar: [{ id: 1, a_lat: 41.3, a_lng: 69.2 }] }) : yol.clone())));
  const r = await onRequestPost({ request: new Request('https://x.test/api/yuk-tashish', { method: 'POST', body: JSON.stringify(so) }), env: { SESSIYA_KALIT: 'k', SUPABASE_URL: 'https://s.supabase.co', SUPABASE_KEY: 'k' }, waitUntil: () => undefined } as never);
  return ((await r.json()) as { natija: { yuklar: Array<Record<string, unknown>> } }).natija.yuklar[0];
};
afterEach(() => vi.unstubAllGlobals());

describe('profil qo‘riqchisi xatosi', () => {
  const saqla = async (xato: object) => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(xato, { status: 400 })));
    const r = await onRequestPost({ request: new Request('https://x.test/api/yuk-tashish', { method: 'POST', body: JSON.stringify({ amal: 'saqla', operation_id: '123e4567-e89b-42d3-a456-426614174000', data: { ism: 'A', kompaniya_id: 5 } }) }), env: { SESSIYA_KALIT: 'k', SUPABASE_URL: 'https://s.supabase.co', SUPABASE_KEY: 'k' }, waitUntil: () => undefined } as never);
    return [r.status, ((await r.json()) as { code: string }).code];
  };
  it('takror firma va reysi bor profil — aniq kod; boshqa xato matni chiqmaydi', async () => {
    expect(await saqla({ code: 'P0001', message: 'YB_FIRMA_BOR' })).toEqual([409, 'YB_FIRMA_BOR']);
    expect(await saqla({ code: 'P0001', message: 'YB_PROFIL_REYSLI' })).toEqual([409, 'YB_PROFIL_REYSLI']);
    expect(await saqla({ code: 'P0001', message: 'ichki matn' })).toEqual([500, 'SERVER_XATO']);
  });
  it('qat’iy narxli yukni olishdagi rad: sababi keladi (sig‘im, mashina, band), begona matn chiqmaydi', async () => {
    for (const kod of ['SIGIM_YETMAYDI', 'MASHINA_KERAK', 'HOLAT', 'TASHUVCHI_BLOKLANGAN']) {
      expect(await saqla({ code: 'P0001', message: 'YB_BRON_RAD:' + kod })).toEqual([409, kod]);
      expect(YT_XATO[kod], kod).toBeTruthy();
    }
    for (const m of ['YB_BRON_RAD:', 'YB_BRON_RAD:select 1', 'YB_BRON_RAD:' + 'A'.repeat(60)]) expect(await saqla({ code: 'P0001', message: m })).toEqual([500, 'SERVER_XATO']);
    expect(await saqla({ code: 'XX000', message: 'YB_BRON_RAD:HOLAT' })).toEqual([500, 'SERVER_XATO']);
  });
});

describe('yuk-tashish yol_km', () => {
  const data = { lat: 40.1, lng: 65.3 };
  it('yo‘l xizmati javob bermasa yol_km null', async () => {
    expect((await chaqir({ amal: 'yaqin', yol_masofa: true, data }, new Response('', { status: 500 }))).yol_km).toBeNull();
  });
  it('so‘ralmasa qator o‘zgarmaydi', async () => {
    expect(await chaqir({ amal: 'yaqin', data }, new Response('', { status: 500 }))).not.toHaveProperty('yol_km');
  });
});
