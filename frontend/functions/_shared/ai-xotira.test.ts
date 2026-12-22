import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiXotiraAmal, aiXotiraKontekst } from './ai-xotira';

const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_KEY: 'test-service-key' };
const javob = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

describe('server: uzoq muddatli xotira', () => {
  it('migratsiya qo‘llanmagan (PGRST202) — null, chat bugungi yo‘ldan yuradi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => javob({ code: 'PGRST202', message: 'Could not find the function' }, 404)));
    expect(await aiXotiraKontekst(env, 10, 1, 100)).toBeNull();
  });
  it('{ ok: true } yolg‘iz javob — null (massiv tekshiriladi, yiqilmaydi)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => javob({ ok: true })));
    expect(await aiXotiraKontekst(env, 10, 1, 100)).toBeNull();
  });
  it('kontekst rejimida aktor, kompaniya va obyekt yuboriladi; boshqa kompaniya yozuvi tanlovda tushadi', async () => {
    const f = vi.fn(async (_u: string, _i: RequestInit) => javob({ ok: true, yozuvlar: [
      { id: 1, doira: 'kompaniya', kompaniya_id: 1, mazmun: 'hujjatlar rus tilida' },
      { id: 2, doira: 'kompaniya', kompaniya_id: 2, mazmun: 'begona' },
    ] }));
    vi.stubGlobal('fetch', f);
    const l = await aiXotiraKontekst(env, 10, 1, 100);
    expect(l?.map((x) => x.id)).toEqual([1, 2]); // server ro'yxati; doira tanlovi xotira.ts da (testlangan)
    expect(String(f.mock.calls[0][0])).toContain('/rpc/t2_ai_xotira_royxat_v1');
    expect(JSON.parse(String(f.mock.calls[0][1].body))).toEqual({ p_actor_id: 10, p_kompaniya_id: 1, p_obyekt_id: 100, p_rejim: 'kontekst' });
  });
  it('ekran: funksiya yo‘q — FUNKSIYA_YOQ (eski ekran ko‘rinadi)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => javob({ code: 'PGRST202' }, 404)));
    expect(await (await aiXotiraAmal(env, 10, 1, { amal: 'ai_xotira' })).json()).toEqual({ ok: false, code: 'FUNKSIYA_YOQ' });
  });
  it('maxfiy yoki jonli matn bazaga umuman yuborilmaydi', async () => {
    const f = vi.fn(async () => javob({ ok: true, id: 1 }));
    vi.stubGlobal('fetch', f);
    const op = 'op-12345678';
    const r1 = await aiXotiraAmal(env, 10, 1, { amal: 'ai_xotira_yoz', operation_id: op, mazmun: 'SMS kod 482913' });
    expect(r1.status).toBe(400); expect((await r1.json() as { code?: string }).code).toBe('XOTIRA_MAXFIY');
    const r2 = await aiXotiraAmal(env, 10, 1, { amal: 'ai_xotira_yoz', operation_id: op, mazmun: '12-akt tasdiqlangan' });
    expect((await r2.json() as { code?: string }).code).toBe('XOTIRA_JONLI');
    const r3 = await aiXotiraAmal(env, 10, 1, { amal: 'ai_xotira_yoz', operation_id: op, mazmun: 'bizning STIR 301234567' });
    expect(await r3.json()).toMatchObject({ code: 'BIR_MARTA_KIRITISH', havola: { yol: '/admin/kompaniya' } });
    expect(f).not.toHaveBeenCalled();
  });
  it('yozish: operation_id majburiy; to‘g‘ri yozuv RPC ga boradi', async () => {
    const f = vi.fn(async (_u: string, _i: RequestInit) => javob({ ok: true, id: 7 }));
    vi.stubGlobal('fetch', f);
    expect((await (await aiXotiraAmal(env, 10, 1, { amal: 'ai_xotira_yoz', mazmun: 'javoblarni qisqa yoz' })).json() as { code?: string }).code).toBe('OPERATION_ID_REQUIRED');
    const r = await aiXotiraAmal(env, 10, 1, { amal: 'ai_xotira_yoz', operation_id: 'op-12345678', mazmun: 'javoblarni qisqa yoz', doira: 'obyekt', obyekt_id: 100, tur: 'qaror' });
    expect(await r.json()).toEqual({ ok: true, id: 7 });
    expect(JSON.parse(String(f.mock.calls[0][1].body))).toMatchObject({ p_doira: 'obyekt', p_obyekt_id: 100, p_tur: 'qaror', p_mazmun: 'javoblarni qisqa yoz', p_manba: 'qolda' });
  });
  it('ro‘yxat { ok: true } yolg‘iz — o‘zgarishsiz uzatiladi, mijoz chegarada rad etadi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => javob({ ok: true })));
    expect(await (await aiXotiraAmal(env, 10, 1, { amal: 'ai_xotira' })).json()).toEqual({ ok: true });
  });
  it('a’zolik rad etilsa (42501) — 403', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => javob({ code: '42501', message: 'COMPANY_ACCESS_DENIED' }, 403)));
    const r = await aiXotiraAmal(env, 13, 1, { amal: 'ai_xotira' });
    expect(r.status).toBe(403);
  });
});
