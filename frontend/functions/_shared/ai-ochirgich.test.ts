/* AI o'chirgich: qopqoq (aiHisobli ikkala varianti + Workers AI), provayderga so'rov yo'q, token yechilmaydi, o'qib bo'lmasa — avvalgidek,
   ruxsatsizlik rad etilishi (bazaning javobi), foydalanuvchi xabarida narx yo'q, ovoz yo'li keshlangan tekshiruvi. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock('./ai', async (orig) => ({ ...(await orig<typeof import('./ai')>()), aiCall: m.call }));

import { aiHisobli as meteredA, AiByudjetXatosi } from './ai-hisobli';
import { aiHisobli as meteredB, ByudjetXatosi, aiXatoMalumoti } from './agent-hisob';
import { workersAiHisobli } from './ai-bepul-hisob';
import { AI_OCHIQ_XABAR, aiOchirgichHolati, aiOchirgichKeshTozala, aiOchirgichRad } from './ai-ochirgich';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'fake-test', OPENROUTER_API_KEY: 'fake-test' };
type Sozlama = { tekshir?: unknown; holat?: unknown; holatXato?: boolean };
function setup(s: Sozlama = {}) {
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith('t2_agent_sarf_tekshir_v1')) return Response.json(s.tekshir ?? { ok: true });
    if (url.endsWith('t2_ai_ochirgich_holat_v1')) { if (s.holatXato) throw new Error('tarmoq'); return Response.json(s.holat ?? { ok: true, ai_ochiq: true }); }
    if (url.endsWith('t2_agent_muhit_v1')) return Response.json({ ok: true });
    return Response.json({ ok: true });
  });
  vi.stubGlobal('fetch', fetch);
  m.call.mockResolvedValue({ text: 'javob', model: 'm', provider: 'openrouter', usage: { inputTokens: 5, outputTokens: 5, cost: 0.001 } });
  return fetch;
}
const sarfYozilgan = (f: ReturnType<typeof setup>) => f.mock.calls.filter((x) => String(x[0]).endsWith('t2_agent_sarf_yoz_v1')).length;
beforeEach(() => { aiOchirgichKeshTozala(); });
afterEach(() => { vi.unstubAllGlobals(); m.call.mockReset(); });

const PL = { ok: false, code: 'PLATFORMA_AI_OCHIQ', xabar: 'AI vaqtincha o‘chirilgan', kim_yoqadi: 'platforma_admini' };
const KO = { ok: false, code: 'KOMPANIYA_AI_OCHIQ', xabar: 'Kompaniya admini AI ni o‘chirgan', kim_yoqadi: 'kompaniya_admini' };

describe('qopqoq: o‘chiq bo‘lsa provayderga so‘rov ketmaydi va token yechilmaydi', () => {
  for (const [nom, javob, kod] of [['platforma', PL, 'PLATFORMA_AI_OCHIQ'], ['kompaniya', KO, 'KOMPANIYA_AI_OCHIQ']] as const) {
    it(`${nom}: aiHisobli (smeta/Jarvis yo‘li)`, async () => {
      const f = setup({ tekshir: javob });
      await expect(meteredA(env, 7, 17, 'smeta_ai', 'smeta_suhbat', { text: 'x', tier: 'fast' })).rejects.toMatchObject({ kod, xabar: AI_OCHIQ_XABAR[kod] });
      expect(m.call).not.toHaveBeenCalled();
      expect(sarfYozilgan(f)).toBe(0);
      expect(f.mock.calls.some((x) => /openrouter|anthropic|groq|openai|googleapis/.test(String(x[0])))).toBe(false);
    });
    it(`${nom}: agent-hisob aiHisobli (Jarvis kasb, agent-ish, fon ishchi)`, async () => {
      const f = setup({ tekshir: javob });
      await expect(meteredB(env, 7, 17, 'company_access', 'kasb_savol', { text: 'x' })).rejects.toMatchObject({ kod, xabar: AI_OCHIQ_XABAR[kod] });
      expect(m.call).not.toHaveBeenCalled();
      expect(sarfYozilgan(f)).toBe(0);
    });
    it(`${nom}: Workers AI (Jarvis bepul yo‘li) binding chaqirilmaydi`, async () => {
      const f = setup({ tekshir: javob });
      const binding = vi.fn(async () => ({ usage: {} }));
      await expect(workersAiHisobli(env, 7, 17, binding)).rejects.toMatchObject({ kod, xabar: AI_OCHIQ_XABAR[kod] });
      expect(binding).not.toHaveBeenCalled();
      expect(sarfYozilgan(f)).toBe(0);
    });
  }

  it('oldindan boshlangan tekshiruv (Jarvis preflight) ham modelni to‘xtatadi', async () => {
    setup();
    const rad = Promise.resolve({ ok: false, status: 400, data: PL as unknown as Record<string, unknown> });
    await expect(meteredB(env, 7, 17, 'company_access', 'kasb_savol', { text: 'x' }, undefined, { preflightRpc: rad })).rejects.toBeInstanceOf(ByudjetXatosi);
    expect(m.call).not.toHaveBeenCalled();
  });

  it('yoqiq bo‘lsa — avvalgidek: model chaqiriladi, sarf yoziladi', async () => {
    const f = setup();
    await meteredA(env, 7, 17, 'smeta_ai', 'smeta_suhbat', { text: 'x', tier: 'fast' });
    await meteredB(env, 7, 17, 'company_access', 'kasb_savol', { text: 'x' });
    expect(m.call).toHaveBeenCalledTimes(2);
    expect(sarfYozilgan(f)).toBe(2);
  });

  it('o‘chirgich maydonlarini bilmaydigan (eski) sarf_tekshir javobi — AI avvalgidek ishlaydi', async () => {
    setup({ tekshir: { ok: true, platforma_qoldi_usd: 10, ogohlantirish: false } });
    await expect(meteredA(env, 7, 17, 'smeta_ai', 'smeta_suhbat', { text: 'x' })).resolves.toMatchObject({ text: 'javob' });
  });

  it('tekshiruv o‘qilmasa (RPC xatosi) — avvalgi xatti-harakat: fail-closed hisob xatosi, model chaqirilmaydi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 500 })));
    await expect(meteredA(env, 7, 17, 'smeta_ai', 'smeta_suhbat', { text: 'x' })).rejects.toBeInstanceOf(AiByudjetXatosi);
    expect(m.call).not.toHaveBeenCalled();
  });
});

describe('o‘chiq xabari: oddiy matn, narx/USD yo‘q', () => {
  it('aiXatoMalumoti: kod, tushunarli matn, ai_ochirilgan belgisi', () => {
    const r = aiXatoMalumoti(new ByudjetXatosi('PLATFORMA_AI_OCHIQ', AI_OCHIQ_XABAR.PLATFORMA_AI_OCHIQ));
    expect(r.body).toEqual({ ok: false, code: 'PLATFORMA_AI_OCHIQ', error: AI_OCHIQ_XABAR.PLATFORMA_AI_OCHIQ, ai_ochirilgan: true });
    expect(aiXatoMalumoti(new ByudjetXatosi('BYUDJET_TUGADI', 'x')).body).not.toHaveProperty('ai_ochirilgan');
    for (const x of Object.values(AI_OCHIQ_XABAR)) expect(x).not.toMatch(/usd|\$|narx|marja|foyda|cost/i);
  });
});

describe('ovoz yo‘li: keshlangan alohida tekshiruv (sarf_tekshir dan o‘tmaydi)', () => {
  it('o‘chiq: 402 va oddiy xabar; ikkinchi chaqiruv keshdan (qo‘shimcha so‘rov yo‘q)', async () => {
    const f = setup({ holat: { ok: true, ai_ochiq: false, daraja: 'kompaniya' } });
    const r = await aiOchirgichRad(env, 7, 17);
    expect(r?.status).toBe(402);
    expect(await r!.json()).toEqual({ ok: false, code: 'KOMPANIYA_AI_OCHIQ', error: AI_OCHIQ_XABAR.KOMPANIYA_AI_OCHIQ, ai_ochirilgan: true });
    expect(await aiOchirgichRad(env, 7, 17)).not.toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('platforma darajasi — platforma xabari', async () => {
    setup({ holat: { ok: true, ai_ochiq: false, daraja: 'platforma' } });
    expect(await aiOchirgichHolati(env, 7, 17)).toEqual({ ochiq: false, kod: 'PLATFORMA_AI_OCHIQ', xabar: AI_OCHIQ_XABAR.PLATFORMA_AI_OCHIQ });
  });
  it('kesh ~1 daqiqada tugaydi', async () => {
    const f = setup({ holat: { ok: true, ai_ochiq: true } });
    const t0 = 1_000_000;
    await aiOchirgichHolati(env, 7, 17, t0); await aiOchirgichHolati(env, 7, 17, t0 + 59_000);
    expect(f).toHaveBeenCalledTimes(1);
    await aiOchirgichHolati(env, 7, 17, t0 + 61_000);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('FAIL-SAFE: o‘qib bo‘lmasa (tarmoq xatosi, 404, kutilmagan shakl, env yo‘q) — AI yoqiq, keshlanmaydi', async () => {
    setup({ holatXato: true });
    expect(await aiOchirgichRad(env, 7, 17)).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    expect(await aiOchirgichRad(env, 7, 17)).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: true })));
    expect(await aiOchirgichRad(env, 7, 17)).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: false, code: 'COMPANY_ACCESS_DENIED' })));
    expect(await aiOchirgichRad(env, 7, 17)).toBeNull();
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    expect(await aiOchirgichRad({}, 7, 17)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
});

describe('provayder hisobi muammosi (audit 2026-12-30)', () => {
  it('401/402/403: «qayta urinib ko‘ring» emas, administratorga yo‘naltiradi; belgi qo‘yiladi', async () => {
    const { AiGatewayError, aiHisobMuammosi, aiPublicError } = await import('./ai');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const st of [401, 402, 403]) {
      const e = new AiGatewayError('provider_unavailable', 'x', st);
      expect(aiHisobMuammosi(e)).toBe(true);
      expect(aiPublicError(e).message).toMatch(/administrator/);
      expect(aiPublicError(e).message).not.toMatch(/Keyinroq/);
      expect(aiXatoMalumoti(e)).toMatchObject({ status: 502, body: { code: 'provider_unavailable', provayder_hisob: true } });
    }
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
  it('429/500: avvalgidek vaqtinchalik xabar', async () => {
    const { AiGatewayError, aiHisobMuammosi, aiPublicError } = await import('./ai');
    const e = new AiGatewayError('provider_unavailable', 'x', 429);
    expect(aiHisobMuammosi(e)).toBe(false);
    expect(aiPublicError(e).message).toMatch(/Keyinroq/);
    expect(aiXatoMalumoti(e).body).not.toHaveProperty('provayder_hisob');
  });
});
