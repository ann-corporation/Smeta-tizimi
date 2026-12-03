/**
 * Jarvis OQIM (JARVIS-STREAM-20261203): model tokenlari gateway → kasbQuvur → NDJSON → mijoz orqali oxirigacha oqadi.
 * Provider soxta (OpenRouter 402 bo'lgani uchun): SSE'ni kechikish bilan chiqaradi. O'lchov: birinchi bayt (TTFB) va birinchi ko'ringan matn.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ tekshir: vi.fn() }));
vi.mock('../../functions/_shared/auth', () => ({ tekshir: m.tekshir }));

/* Handler `PagesFunction` (Workers turi) ishlatadi — app tsconfig'iga kirmasin: yuklash faqat runtime'da. */
const yuk = async <T,>(yol: string) => vi.importActual<T>(yol);
let onRequestPost: (c: unknown) => Promise<Response>;
let kontekstKeshTozala: () => void;
import { kasbSavolOqim } from './t2-agent-ish';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const rpc = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
const RPC_MS = 15;       // har bir baza chaqiruvi
const MODEL_TTFT_MS = 120; // modelning birinchi token oldidan «o'ylashi» (prompt)
const TOKEN_MS = 40;     // tokenlar orasida
const JAVOB = 'Omborda 10 t sement bor, qoldiq yetarli. Yangi partiya ertaga keladi, buyurtma berish shart emas. Yana savol bo‘lsa ayting.';
const MODEL_JSON = JSON.stringify({ javob: JAVOB, harakatlar: [] });
const bolaklar = (s: string, n = 6) => Array.from({ length: Math.ceil(s.length / n) }, (_, i) => s.slice(i * n, i * n + n));

type Prov = { turi: 'sse' | 'json'; modelUrls: string[]; cancelled: boolean; aborted: boolean; calls: Array<{ name: string; at: number }> };
let prov: Prov;
let t0 = 0;

function sseJavob(init: RequestInit | undefined, matn: string) {
  const parts = bolaklar(matn);
  let i = 0; let first = true;
  const signal = init?.signal as AbortSignal | undefined;
  signal?.addEventListener('abort', () => { prov.aborted = true; });
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(c) {
      await sleep(first ? MODEL_TTFT_MS : TOKEN_MS); first = false;
      if (i < parts.length) { c.enqueue(enc.encode(`data: ${JSON.stringify({ id: 'gen-1', choices: [{ delta: { content: parts[i++] } }] })}\n\n`)); return; }
      c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\ndata: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 800, completion_tokens: 50, cost: 0.0003 } })}\n\ndata: [DONE]\n\n`));
      c.close();
    },
    cancel() { prov.cancelled = true; },
  });
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

const kasb = { ok: true, rol: 'prorab', profil: 'prorab', nom: 'Prorab yordamchisi', vazifa: 'Ish borishi va ombor.', kategoriyalar: ['obyektlar', 'hajm', 'grafik', 'ombor', 'sifat', 'texnika'],
  namuna_savollar: [], taqiq_izoh: '', boshalar: [], boshqalar: [], harakatlar: [] };

function backend(model: (init?: RequestInit) => Promise<Response>) {
  return vi.fn(async (u: string, init?: RequestInit) => {
    const url = String(u); const name = url.split('/').at(-1)!;
    prov.calls.push({ name, at: Date.now() - t0 });
    if (url.includes('openrouter.ai')) { prov.modelUrls.push(url); return model(init); }
    if (url.includes('/rest/v1/rpc/')) {
      await sleep(RPC_MS);
      if (name === 't2_agent_kasb_v1') return rpc(kasb);
      if (name === 't2_agent_shaxsiy_v1') return rpc({ ok: true, til: 'uz', uslub: 'qisqa', ishonch: 'jiddiy' });
      if (name === 't2_agent_fakt_v1') { const y = JSON.parse(String(init?.body)); return rpc({ ok: true, ishlatilgan: y.p_kategoriyalar, taqiqlangan: [], fakt: { ombor_qoldiq: [{ nomi: 'Sement M400', qoldiq: 10 }] } }); }
      if (name === 't2_agent_muhit_v1') return rpc({ ok: true, scope: 'company', qoidalar: [], xotira: [], manbalar: [], model: 'google/gemini-2.5-flash-lite' });
      if (name === 't2_agent_jurnal_yoz_v1') return rpc({ ok: true, id: 55 });
      return rpc({ ok: true });
    }
    return new Response('{}', { status: 500 });
  });
}
const sse = () => backend(async (init) => sseJavob(init, MODEL_JSON));
/** Oqimsiz provider: butun javob model tugagach (TTFT + hamma tokenlar) birdan keladi — avvalgi xulq. */
const jsonProv = () => backend(async () => {
  await sleep(MODEL_TTFT_MS + bolaklar(MODEL_JSON).length * TOKEN_MS);
  return new Response(JSON.stringify({ choices: [{ message: { content: MODEL_JSON } }], usage: { prompt_tokens: 800, completion_tokens: 50, cost: 0.0003 } }), { status: 200 });
});

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'svc', SESSIYA_KALIT: 's', AGENT_ISH_YOQILGAN: '1', OPENROUTER_API_KEY: 'k' };
const body = { amal: 'kasb_savol', kompaniya_id: 5, savol: 'Omborda sement qancha?', oqim: true };
const post = (jobs?: Promise<unknown>[], signal?: AbortSignal) => onRequestPost({
  request: new Request('https://t/api/agent-ish', { method: 'POST', body: JSON.stringify(body), signal }), env,
  waitUntil: jobs ? (p: Promise<unknown>) => { jobs.push(p); } : undefined });

beforeEach(async () => {
  onRequestPost = (await yuk<{ onRequestPost: typeof onRequestPost }>('../../functions/api/agent-ish')).onRequestPost;
  kontekstKeshTozala = (await yuk<{ kontekstKeshTozala: () => void }>('../../functions/_shared/agent-kontekst-kesh')).kontekstKeshTozala;
  kontekstKeshTozala(); m.tekshir.mockResolvedValue({ foydalanuvchi_id: 7 });
  prov = { turi: 'sse', modelUrls: [], cancelled: false, aborted: false, calls: [] }; t0 = Date.now();
});
afterEach(() => vi.unstubAllGlobals());

type Satr = { t: string; d?: string; javob?: string; ok?: boolean; ms?: number };
async function oqibOl(r: Response) {
  const out: Array<Satr & { at: number }> = [];
  const reader = r.body!.getReader(); const dec = new TextDecoder(); let buf = '';
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true }); const q = buf.split('\n'); buf = q.pop() ?? '';
    for (const x of q) if (x.trim()) out.push({ ...(JSON.parse(x) as Satr), at: Date.now() - t0 });
  }
  return out;
}

describe('Jarvis oqim (o‘lchov)', () => {
  it('O‘LCHOV: birinchi bayt va birinchi ko‘ringan matn (mijoz kasbSavolOqim) — oqim vs oqimsiz', async () => {
    const olchov = async (turi: 'sse' | 'json') => {
      const mock = turi === 'sse' ? sse() : jsonProv();
      prov = { turi, modelUrls: [], cancelled: false, aborted: false, calls: [] };
      vi.stubGlobal('fetch', vi.fn(async (u: string, init?: RequestInit) => {
        if (String(u) === '/api/agent-ish') return onRequestPost({ request: new Request('https://t/api/agent-ish', { method: 'POST', body: init?.body as string }), env });
        return mock(u, init);
      }));
      t0 = Date.now();
      let ttfb = -1; let birinchi = -1; let jami = '';
      const real = fetch;
      vi.stubGlobal('fetch', vi.fn(async (...a: Parameters<typeof fetch>) => { const r = await real(...a); if (String(a[0]) === '/api/agent-ish') ttfb = Date.now() - t0; return r; }));
      const yakun = await kasbSavolOqim(5, 'Omborda sement qancha?', { matn: (x) => { if (birinchi < 0 && x) birinchi = Date.now() - t0; jami = x; } });
      const butun = Date.now() - t0;
      // Oqimsiz: matn faqat yakun bilan ko'rinadi (avvalgi UI) — birinchi ko'rinish = butun javob vaqti.
      if (birinchi < 0) birinchi = butun;
      vi.unstubAllGlobals();
      return { ttfb, birinchi, butun, yakun, jami };
    };
    const oldin = await olchov('json');
    const keyin = await olchov('sse');
    console.info('JARVIS_OQIM_OLCHOV', JSON.stringify({ oldin: { ttfb: oldin.ttfb, birinchiMatn: oldin.birinchi, butun: oldin.butun }, keyin: { ttfb: keyin.ttfb, birinchiMatn: keyin.birinchi, butun: keyin.butun } }));
    expect(keyin.yakun.javob).toBe(oldin.yakun.javob);
    expect(keyin.jami).toBe(JAVOB);
    expect(keyin.ttfb).toBeLessThan(RPC_MS * 3);                 // sarlavha: pipeline tugashini kutmaydi
    expect(keyin.birinchi).toBeLessThan(oldin.birinchi - 400);   // birinchi token modelning to'liq javobidan ancha oldin
    expect(keyin.birinchi).toBeLessThan(oldin.butun * 0.5);
  }, 20000);
});
