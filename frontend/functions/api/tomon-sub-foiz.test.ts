/** Subpudrat foizini yozish: `financial.write` yo'q (PTO, prorab, brigadir) yoki vakolat o'qilmagan so'rov bazaga bormaydi. */
// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { onRequestPost } from './tomon';

const rpc: string[] = [];
const OP = '11111111-1111-4111-8111-111111111111';
const sorov = async (sess: unknown) => {
  vi.stubGlobal('fetch', vi.fn(async (u: string) => { rpc.push(String(u)); return new Response('{"ok":true,"id":3}'); }));
  const request = new Request('http://x/api/tomon', { method: 'POST', body: JSON.stringify({ amal: 'sub_qamrov_foiz', kompaniya_id: 1, shartnoma_id: 3, versiya: 2, param: { retention_foiz: 5 }, operation_id: OP }) });
  const r = await onRequestPost({ request, env: { SUPABASE_URL: 'https://b.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's' }, data: { roleAuthority: sess } } as unknown as Parameters<typeof onRequestPost>[0]);
  return { status: r.status, d: await r.json() as { code?: string; ok: boolean } };
};
afterEach(() => { vi.unstubAllGlobals(); rpc.length = 0; });
const s = (ruxsat: string[], kid = 1, rol = 'pto') => ({ foydalanuvchi_id: 7, rol, permissionsByCompany: { [kid]: ruxsat } });

it('faqat shu kompaniyada financial.write egasi yozadi', async () => {
  for (const x of [s(['f2.prepare', 'narx.write']), s(['financial.read']), s(['financial.write'], 2)]) expect(await sorov(x)).toMatchObject({ status: 403, d: { code: 'PUL_YOZISH_YOQ' } });
  expect(rpc).toEqual([]);
  expect((await sorov(s(['financial.write'], 1, 'bugalter'))).d.ok).toBe(true);
  expect(rpc).toEqual(['https://b.supabase.co/rest/v1/rpc/t2_shartnoma_tolov_param_v1']);
});
