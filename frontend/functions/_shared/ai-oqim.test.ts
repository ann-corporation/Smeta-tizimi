import { afterEach, describe, expect, it, vi } from 'vitest';
import { javobOqimi, sseOqi } from './ai-oqim';
import { aiCall } from './ai';

const yig = (json: string, n: number) => {
  let out = ''; const o = javobOqimi((s) => { out += s; });
  for (let i = 0; i < json.length; i += n) o.push(json.slice(i, i + n));
  return { out, emitted: o.emitted };
};

describe('javobOqimi — JSON ichidagi top-daraja `javob` maydoni', () => {
  const json = JSON.stringify({ javob: 'Salom "dunyo"\nIkkinchi qator \ \u2028 Oʻzbek 😀 \u0416', harakatlar: [{ amal: 'x', parametrlar: { javob: 'ICHKI' }, tushuntirish: 'javob', aniq: true }], otish: 'javob' });
  it.each([1, 2, 3, 5, 7, 1000])('har qanday bo‘laklash (%i belgi) bir xil matn beradi', (n) => {
    expect(yig(json, n).out).toBe(JSON.parse(json).javob);
  });
  it('kalit tartibi boshqa bo‘lsa ham (javob oxirida) va bo‘sh javobda ishlaydi', () => {
    expect(yig('{"harakatlar":[],"javob":"Oxirida"}', 4).out).toBe('Oxirida');
    expect(yig('{"javob":"","harakatlar":[],"tool_call":{"name":"javob","arguments":{"javob":"x"}}}', 3)).toEqual({ out: '', emitted: 0 });
  });
  it('JSON bo‘lmagan matn va markdown fence — hech narsa chiqmaydi/to‘g‘ri ishlaydi', () => {
    expect(yig('Omborda 10 t sement bor.', 4).out).toBe('');
    expect(yig('```json\n{"javob":"Fence"}\n```', 5).out).toBe('Fence');
  });
});

const sseResp = (lines: string[]) => new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); lines.forEach((l) => c.enqueue(e.encode(l))); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } });
const opts = { qolgan: () => 5000, onTimeout: () => new Error('timeout') };

describe('sseOqi', () => {
  it('bo‘laklar, usage, finish_reason va izohlarni yig‘adi (bo‘lak chegarasi qatorni bo‘lsa ham)', async () => {
    const got: string[] = [];
    const r = sseResp([': OPENROUTER PROCESSING\n\ndata: {"id":"g1","choices":[{"delta":{"content":"Sa"}}]}\n\nda', 'ta: {"choices":[{"delta":{"content":"lom"},"finish_reason":"stop"}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":3,"completion_tokens":2}}\n\ndata: [DONE]\n\n']);
    const tana = await sseOqi(r.body!, (c) => got.push(c), opts);
    expect(got).toEqual(['Sa', 'lom']);
    expect(tana).toMatchObject({ id: 'g1', choices: [{ message: { content: 'Salom' }, finish_reason: 'stop' }], usage: { prompt_tokens: 3, completion_tokens: 2 } });
  });
  it('oqim ichidagi provider xatosi tashlanadi', async () => {
    await expect(sseOqi(sseResp(['data: {"error":{"message":"x"}}\n\n']).body!, () => undefined, opts)).rejects.toThrow();
  });
});

describe('aiCall oqim: bo‘lakdan keyin xato → onReset, keyin boshqa provider', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('birinchi provider uzilsa matn tozalanadi, ikkinchisi to‘liq javob beradi', async () => {
    let n = 0;
    const broken = new Response(new ReadableStream({ pull(c) { if (n++ === 0) c.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Yarim"}}]}\n\n')); else c.error(new Error('uzildi')); } }), { headers: { 'content-type': 'text/event-stream' } });
    const f = vi.fn(async (u: string) => { return String(u).includes('openrouter') ? broken : sseResp(['data: {"choices":[{"delta":{"content":"To‘liq"}}]}\n\ndata: [DONE]\n\n']); });
    vi.stubGlobal('fetch', f);
    const events: string[] = [];
    const r = await aiCall({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: 'g', AI_MAX_RETRIES: '0' }, { text: 'x', model: 'm', onDelta: (c) => events.push(c), onReset: () => events.push('<reset>') });
    expect(events).toEqual(['Yarim', '<reset>', 'To‘liq']);
    expect(r).toMatchObject({ text: 'To‘liq', provider: 'groq' });
  });
  it('signal bekor qilinsa boshqa providerga o‘tilmaydi', async () => {
    const ctrl = new AbortController();
    const f = vi.fn(async (_u: string, init?: RequestInit) => { ctrl.abort(); if (init?.signal?.aborted) throw Object.assign(new Error('a'), { name: 'AbortError' }); return sseResp([]); });
    vi.stubGlobal('fetch', f);
    await expect(aiCall({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: 'g' }, { text: 'x', model: 'm', onDelta: () => undefined, signal: ctrl.signal })).rejects.toBeTruthy();
    expect(f).toHaveBeenCalledTimes(1);
  });
});
