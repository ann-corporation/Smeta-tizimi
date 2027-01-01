/** Akt foizini tuzatish yo'li: financial.write yo'q so'rov bazaga bormaydi, noto'g'ri yuk rad, `quruq` faqat aniq false bo'lsa yozadi. */
// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { onRequestPost } from './tomon';

const rpc: Array<{ u: string; b: Record<string, unknown> }> = [];
const OP = '11111111-1111-4111-8111-111111111111';
const sorov = async (tana: object, ruxsat = ['financial.write'], kid = 1) => {
  vi.stubGlobal('fetch', vi.fn(async (u: string, i: RequestInit) => { rpc.push({ u: String(u), b: JSON.parse(String(i.body)) }); return new Response('{"ok":true,"id":3}'); }));
  const request = new Request('http://x/api/tomon', { method: 'POST', body: JSON.stringify({ kompaniya_id: 1, ...tana }) });
  const r = await onRequestPost({ request, env: { SUPABASE_URL: 'https://b.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's' }, data: { roleAuthority: { foydalanuvchi_id: 7, rol: 'pto', permissionsByCompany: { [kid]: ruxsat } } } } as unknown as Parameters<typeof onRequestPost>[0]);
  return { status: r.status, d: await r.json() as { code?: string; ok: boolean } };
};
afterEach(() => { vi.unstubAllGlobals(); rpc.length = 0; });
const Y = { amal: 'sub_tuzatish_yubor', sub_akt_id: 5, ushlanma_foiz: 10, avans_foiz: null, operation_id: OP }, J = { amal: 'sub_tuzatish_javob', tuzatish_id: 3, javob: 'qabul' };

it('faqat shu kompaniyada financial.write egasi yozadi ham, javob beradi ham', async () => {
  for (const t of [Y, J]) for (const [r, k] of [[['f2.prepare', 'narx.write'], 1], [['financial.read'], 1], [['financial.write'], 2]] as const) expect(await sorov(t, [...r], k)).toMatchObject({ status: 403, d: { code: 'PUL_YOZISH_YOQ' } });
  expect(rpc).toEqual([]);
});
it('noto‘g‘ri yuk bazaga bormaydi', async () => {
  for (const x of [{ ...Y, sub_akt_id: 0 }, { ...Y, ushlanma_foiz: 101 }, { ...Y, ushlanma_foiz: '10' }, { ...Y, ushlanma_foiz: null }, { ...Y, quruq: false, operation_id: 'x' }, { ...J, javob: 'ha' }, { ...J, tuzatish_id: null }]) expect((await sorov(x)).status).toBe(400);
  expect(rpc).toEqual([]);
});
it('quruq faqat aniq false bo‘lsa yozadi; aktor sessiyadan', async () => {
  await sorov(Y); await sorov({ ...Y, quruq: 0, actor_id: 99 }); await sorov({ ...Y, quruq: false, sabab: ' Xato ' }); await sorov({ ...J, javob: 'rad', izoh: 'Yo‘q' });
  expect(rpc.map((x) => x.u.split('/').pop())).toEqual(['t2_sub_akt_tuzatish_yubor_v1', 't2_sub_akt_tuzatish_yubor_v1', 't2_sub_akt_tuzatish_yubor_v1', 't2_sub_akt_tuzatish_javob_v1']);
  expect(rpc.map((x) => [x.b.p_actor_id, x.b.p_quruq, x.b.p_operation_id])).toEqual([[7, true, null], [7, true, null], [7, false, OP], [7, undefined, undefined]]);
  expect(rpc[2].b).toMatchObject({ p_kompaniya_id: 1, p_sub_akt_id: 5, p_ushlanma_foiz: 10, p_avans_foiz: null, p_sabab: 'Xato' }); expect(rpc[3].b).toMatchObject({ p_tuzatish_id: 3, p_javob: 'rad', p_izoh: 'Yo‘q' });
});
