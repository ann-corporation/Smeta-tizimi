// @vitest-environment node
/** t2_men_v1 bir so'rovda BIR marta; vakolat qarorlari (401/403/503) o'zgarmagan. Sintetik ma'lumot. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { roleAuthority, sessiyaSekinmi, vakolatKeshTozala } from '../_shared/role-authority';
import { vebKeshTozala } from '../_shared/veb-seans';
import { onRequest } from './_middleware';
import { onRequestGet as men } from './men';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'server-only', SESSIYA_KALIT: 'k'.repeat(32) };
const javob = { ok: true, platform_role: 'none', foydalanuvchi: { id: 7, holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'pto', faol: true }],
  context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'pto', membership_role: 'pto', permissions: ['company.read'], explicit_denials: [], turi: 'tashkilot', faol: true }] };
let chaqiruvlar: string[] = [];
function baza(o: { men?: () => Response | Promise<Response>; veb?: unknown } = {}) {
  chaqiruvlar = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
    const nom = String(raw).split('/rpc/')[1] ?? String(raw).split('/rest/v1/')[1]; chaqiruvlar.push(nom);
    if (nom === 't2_men_v1') return o.men ? o.men() : Response.json(javob);
    if (nom === 't2_veb_seans_holat_v1') return Response.json(o.veb ?? { ok: true, bekor: false });
    if (nom.startsWith('t2_kompaniya?')) return Response.json([]);
    if (nom === 't2_token_balans') return Response.json(1);
    return Response.json({ ok: true });
  }));
}
const menSoni = () => chaqiruvlar.filter((c) => c === 't2_men_v1').length;
async function sorov(yol = '/api/men', cookie?: string) {
  const token = cookie ?? await imzola({ rol: 'pto', foydalanuvchi_id: 7 }, env.SESSIYA_KALIT);
  const data: Record<string, unknown> = {};
  const request = new Request('https://site' + yol, { headers: { Cookie: 'sess=' + token } });
  const next = async () => men({ request, env, data } as never) as Promise<Response>;
  return onRequest({ request, env, data, next } as never) as Promise<Response>;
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vakolatKeshTozala(); vebKeshTozala(); });

describe('/api/men: middleware + handler', () => {
  it('sovuq keshda t2_men_v1 bir marta (avval ikki marta), javob to\'liq', async () => {
    baza();
    const r = await sorov('/api/men?kompaniya_id=17');
    expect(r.status).toBe(200);
    const j = await r.json() as any;
    expect(j.men.context_kompaniyalar[0].kompaniya_id).toBe(17);
    expect(j.sessiya).toMatchObject({ ok: true, rol: 'pto', foydalanuvchi_id: 7 });
    expect(menSoni()).toBe(1);
  });
  it('vakolat keshdan bo\'lsa ham so\'rovga bittadan ortiq o\'qish yo\'q', async () => {
    baza();
    await sorov(); chaqiruvlar = [];
    expect((await sorov()).status).toBe(200);
    expect(menSoni()).toBe(1);
  });
  it('cookie yaroqsiz → 401, bazaga bormaydi', async () => {
    baza();
    expect((await sorov('/api/men', 'soxta.token')).status).toBe(401);
    expect(menSoni()).toBe(0);
  });
  it('yopilgan veb sessiya → 401 (vakolat parallel o\'qilgan bo\'lsa ham ma\'lumot qaytmaydi)', async () => {
    baza({ veb: { ok: true, bekor: true } });
    const r = await sorov();
    expect(r.status).toBe(401);
    expect(await r.json()).not.toHaveProperty('men');
  });
  it('hisob faol emas → 401 SESSIYA_YAROQSIZ', async () => {
    baza({ men: () => Response.json({ ...javob, foydalanuvchi: { holat: 'bloklangan' } }) });
    const r = await sorov();
    expect(r.status).toBe(401);
    expect(await r.json()).toMatchObject({ code: 'SESSIYA_YAROQSIZ' });
  });
  it('DB xatosi → 503, sekin belgisisiz', async () => {
    baza({ men: () => new Response('', { status: 500 }) });
    const r = await sorov();
    expect(r.status).toBe(503);
    const j = await r.json() as any;
    expect(j.code).toBe('AUTHORITY_UNAVAILABLE'); expect(j.sekin).toBeUndefined();
  });
  it('DB muddatida javob bermasa: 5 s da 503 + sekin, jim qayta urinish yo\'q', async () => {
    vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {});
    baza({ men: () => new Promise<Response>(() => {}) });
    const token = await imzola({ rol: 'pto', foydalanuvchi_id: 7 }, env.SESSIYA_KALIT);
    let tayyor: Response | null = null;
    void sorov('/api/men', token).then((r) => { tayyor = r; });
    await vi.waitFor(() => expect(menSoni()).toBe(1));
    await vi.advanceTimersByTimeAsync(5_100);
    await vi.waitFor(() => expect(tayyor).not.toBeNull());
    expect(tayyor!.status).toBe(503);
    expect(await tayyor!.json()).toMatchObject({ ok: false, code: 'AUTHORITY_UNAVAILABLE', sekin: true });
    expect(menSoni()).toBe(1);
  });
  it('qayta urinmaydigan o\'qishga qo\'shilgan oddiy so\'rov o\'z qayta urinishini saqlaydi', async () => {
    vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {});
    let n = 0;
    baza({ men: () => (++n === 1 ? new Promise<Response>(() => {}) : Response.json(javob)) });
    const s = { rol: 'pto' as const, foydalanuvchi_id: 7, jti: 'j2', exp: Date.now() + 3_600_000 };
    const tez = { ...s }; const oddiy = { ...s };
    const a = roleAuthority(tez, env, { sekinQaytasiz: true });
    const b = roleAuthority(oddiy, env);
    await vi.advanceTimersByTimeAsync(5_100);
    expect(await a).toBeNull(); expect(sessiyaSekinmi(tez)).toBe(true);
    expect((await b)?.rol).toBe('pto'); expect(sessiyaSekinmi(oddiy)).toBe(false);
    expect(menSoni()).toBe(2);
  });
  it('ruxsatsiz yozuv → 403 o\'zgarmagan', async () => {
    baza();
    const token = await imzola({ rol: 'pto', foydalanuvchi_id: 7 }, env.SESSIYA_KALIT);
    const request = new Request('https://site/api/sb-yoz', { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ amal: 'akt_tasdiqlash', kompaniya_id: 17 }) });
    const next = vi.fn(async () => Response.json({ ok: true }));
    const r = await onRequest({ request, env, data: {}, next } as never) as Response;
    expect(r.status).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });
});
