/**
 * Jarvis tezlik (JARVIS-TEZLIK-RPC-20261203): har RPC/o'qish/model bir xil DELAY (D) kutadi.
 * Avval ketma-ket: o'qishlar → MCP → sahifa konteksti → sarf_tekshir → model → sarf_yoz/telemetriya = 5·D + MODEL.
 * Endi: [o'qishlar ‖ MCP ‖ sahifa ‖ sarf_tekshir] → model; hisob waitUntil'ga (javobni to'smaydi).
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { kasbQuvur } from './chat';

const D = 100;
const MODEL_MS = 100;
const boundary = vi.hoisted(() => ({ model: vi.fn() }));
vi.mock('../ai', async load => ({ ...(await load<typeof import('../ai')>()), aiCall: boundary.model }));
vi.mock('../jarvis-xotira', () => ({ xotiraOqi: async () => ({ tizim: [], kompaniya: [], foydalanuvchi: [] }) }));
vi.mock('../agent-kontekst-kesh', () => ({ kontekstOl: async () => ({
  kasb: { ok: true, status: 200, data: { nom: 'Sinov PTO', rol: 'pto', profil: 'pto_smeta', vazifa: 'Sinov', kategoriyalar: ['smeta_pul', 'f2_fakt_pul'], namuna_savollar: [], boshqalar: [], harakatlar: [] } },
  shaxsiy: { ok: true, status: 200, data: {} },
  men: { ok: true, status: 200, data: { context_kompaniyalar: [{ kompaniya_id: 17, permissions: ['smeta.read', 'f2.read', 'fakt.read', 'document.read', 'narx.read'] }] } },
}) }));

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic', OPENROUTER_API_KEY: 'synthetic',
  jarvisMcp: { open: vi.fn(async () => { await sleep(D); return { tools: [], rules: 'r' }; }), call: vi.fn() } };
const so = { savol: 'Smeta jami qancha?', obyekt_id: 5, akt_id: 9, sahifa: '/admin/f2-tarix' };
let budget: 'ok' | 'tugadi' = 'ok';
let calls: Array<{ name: string; at: number }> = [];
let t0 = 0;

beforeEach(() => {
  vi.useFakeTimers(); budget = 'ok'; calls = []; boundary.model.mockReset(); env.jarvisMcp.open.mockClear();
  boundary.model.mockImplementation(async () => { calls.push({ name: 'MODEL', at: Date.now() - t0 }); await sleep(MODEL_MS);
    return { text: JSON.stringify({ javob: 'Tayyor', harakatlar: [], tool_call: null }), provider: 'x', model: 'm', usage: { inputTokens: 5, outputTokens: 2 } }; });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const name = url.split('/').at(-1)!;
    calls.push({ name, at: Date.now() - t0 });
    await sleep(D);
    switch (name) {
      case 't2_agent_sarf_tekshir_v1': return Response.json(budget === 'ok' ? { ok: true } : { ok: false, code: 'BYUDJET_TUGADI' });
      case 't2_agent_fakt_v1': return Response.json({ ok: true, fakt: { obyektlar: [{ id: 5, nom: 'Sinov' }] }, ishlatilgan: ['smeta_pul'] });
      case 't2_agent_muhit_v1': return Response.json({ ok: true, qoidalar: [], xotira: [], manbalar: [] });
      case 't2_akt_reestr_obyekt_v1': return Response.json({ ok: true, qatorlar: [{ id: 9, tur: 'f2', obyekt_id: 5, kompaniya_id: 17, raqam: '1', oy: '2026-06-01' }] });
      default: return Response.json({ ok: true });
    }
  }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** Soxta soatni D/2 qadamlar bilan yurgizib, kasbQuvur tugagan paytdagi virtual vaqtni qaytaradi. */
async function run(jobs: Promise<unknown>[] | null) {
  t0 = Date.now();
  let done = false; let at = -1;
  const p = kasbQuvur(env as never, 7, 17, so, () => undefined, 'interactive', undefined, jobs ? job => { jobs.push(job); } : undefined)
    .then(r => { done = true; at = Date.now() - t0; return r; }, e => { done = true; at = Date.now() - t0; throw e; });
  p.catch(() => undefined);
  for (let i = 0; i < 200 && !done; i++) await vi.advanceTimersByTimeAsync(10);
  const result = await p;
  return { result, at };
}

it('o‘qishlar, MCP, sahifa konteksti va sarf_tekshir PARALLEL: javob vaqti 5·D+M dan D+M ga tushadi', async () => {
  const jobs: Promise<unknown>[] = [];
  const { result, at } = await run(jobs);
  expect(result.body).toMatchObject({ ok: true, javob: 'Tayyor' });
  // Eng uzun zanjir: sahifa konteksti 2·D (qolganlari parallel) → model → jurnal yozuvi (D). Avval: 5·D + model + 2·D.
  expect(at).toBeLessThanOrEqual(2 * D + MODEL_MS + D + 20);
  const modelAt = calls.find(c => c.name === 'MODEL')!.at;
  expect(modelAt).toBeLessThanOrEqual(2 * D + 20);
  for (const n of ['t2_agent_sarf_tekshir_v1', 't2_agent_fakt_v1', 't2_agent_muhit_v1']) expect(calls.find(c => c.name === n)!.at).toBeLessThan(10);
  expect(env.jarvisMcp.open).toHaveBeenCalledTimes(1);
  await vi.runAllTimersAsync(); await Promise.all(jobs);
});

it('sarf_yoz va telemetriya waitUntil orqali yoziladi (javobdan keyin), baribir bajariladi', async () => {
  const jobs: Promise<unknown>[] = [];
  const { at } = await run(jobs);
  // hisob javobdan OLDIN kutilmaydi: sarf_yoz modeldan keyin darrov boshlanadi va jurnal yozuvi bilan bir vaqtda (avval ketma-ket: +D)
  const yozAt = calls.find(c => c.name === 't2_agent_sarf_yoz_v1')!.at;
  expect(yozAt).toBe(calls.find(c => c.name === 'MODEL')!.at + MODEL_MS);
  expect(calls.find(c => c.name === 't2_agent_jurnal_yoz_v1')!.at).toBe(yozAt);
  expect(at).toBeLessThanOrEqual(yozAt + D + 20);
  expect(jobs.length).toBeGreaterThan(0);
  await vi.runAllTimersAsync(); await Promise.all(jobs);
  const yoz = calls.filter(c => c.name === 't2_agent_sarf_yoz_v1');
  expect(yoz).toHaveLength(1);
  expect(calls.filter(c => c.name === 't2_ai_telemetriya_yoz_v1').length).toBeGreaterThan(0);
});

it('waitUntil yo‘q bo‘lsa hisob avvalgidek javobdan OLDIN kutiladi', async () => {
  const { result, at } = await run(null);
  expect(result.body).toMatchObject({ ok: true });
  expect(calls.some(c => c.name === 't2_agent_sarf_yoz_v1')).toBe(true);
  expect(at).toBeGreaterThanOrEqual(2 * D + MODEL_MS + 2 * D); // + hisob yozuvi (D) javobdan oldin
});

it('byudjet tugagan bo‘lsa model CHAQIRILMAYDI (erta preflight ham model oldidan kutiladi)', async () => {
  budget = 'tugadi';
  const jobs: Promise<unknown>[] = [];
  // kasbQuvur ByudjetXatosi tashlaydi (agent-ish uni 402 ga aylantiradi) — avvalgidek.
  await expect(run(jobs)).rejects.toMatchObject({ kod: 'BYUDJET_TUGADI' });
  expect(boundary.model).not.toHaveBeenCalled();
  await vi.runAllTimersAsync(); await Promise.all(jobs);
  expect(calls.some(c => c.name === 't2_agent_sarf_yoz_v1')).toBe(false);
});

it('hisob yozuvi xato bersa waitUntil ichida logga yoziladi, javob buzilmaydi', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const base = globalThis.fetch as unknown as (u: string, i?: RequestInit) => Promise<Response>;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('t2_agent_sarf_yoz_v1')) throw new Error('db down');
    return base(url, init);
  }));
  const jobs: Promise<unknown>[] = [];
  const { result } = await run(jobs);
  expect(result.body).toMatchObject({ ok: true });
  await vi.runAllTimersAsync(); await Promise.all(jobs);
  expect(log).toHaveBeenCalledWith('aiHisobli: hisob yozuvi bajarilmadi', 'kasb_savol', 'db down');
  log.mockRestore();
});
