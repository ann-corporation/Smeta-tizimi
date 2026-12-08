/**
 * Jarvis suhbat konteksti saqlovi (JARVIS-CTX-SAQLASH-20261203): «shu akt» konteksti sahifa qayta yuklangandan keyin ham tiklanadi (t2_jarvis_ctx),
 * begona kompaniya/yaroqsiz id'lar o'tmaydi, yozuv waitUntil'da (javobni to'smaydi), birinchi token kechikishi o'smaydi.
 * Provider va baza soxta (prod'ga murojaat YO'Q).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ tekshir: vi.fn() }));
vi.mock('../_shared/auth', () => ({ tekshir: m.tekshir }));

import { onRequestPost } from './agent-ish';
import { kontekstKeshTozala } from '../_shared/agent-kontekst-kesh';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const rpc = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
const RPC_MS = 15;
const MODEL_TTFT_MS = 120;
const TOKEN_MS = 40;
const JAVOB = 'Akt bo‘yicha ma’lumot tayyor. Yana savol bo‘lsa ayting, yordam beraman.';
const MODEL_JSON = JSON.stringify({ javob: JAVOB, harakatlar: [] });
const bolaklar = (s: string, n = 6) => Array.from({ length: Math.ceil(s.length / n) }, (_, i) => s.slice(i * n, i * n + n));

type Call = { name: string; at: number; body: Record<string, unknown> };
const st = { calls: [] as Call[], modelText: '', ctxJavob: { ok: true, entities: [] as unknown[] } as Record<string, unknown>, yozMs: 0, yozTugadi: false, t0: 0 };

function sseJavob() {
  const parts = bolaklar(MODEL_JSON); let i = 0; let first = true; const enc = new TextEncoder();
  return new Response(new ReadableStream<Uint8Array>({
    async pull(c) {
      await sleep(first ? MODEL_TTFT_MS : TOKEN_MS); first = false;
      if (i < parts.length) { c.enqueue(enc.encode(`data: ${JSON.stringify({ id: 'gen-1', choices: [{ delta: { content: parts[i++] } }] })}\n\n`)); return; }
      c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\ndata: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 800, completion_tokens: 50, cost: 0.0003 } })}\n\ndata: [DONE]\n\n`));
      c.close();
    },
  }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
}
const kasb = { ok: true, rol: 'prorab', profil: 'prorab', nom: 'Prorab yordamchisi', vazifa: 'Ish borishi.', kategoriyalar: ['obyektlar', 'hajm', 'grafik', 'ombor', 'sifat', 'texnika', 'f2_fakt_pul', 'smeta_pul'],
  namuna_savollar: [], taqiq_izoh: '', boshalar: [], boshqalar: [], harakatlar: [] };

const backend = () => vi.fn(async (u: string, init?: RequestInit) => {
  const url = String(u); const name = url.split('/').at(-1)!;
  const body = init?.body && url.includes('/rest/v1/rpc/') ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
  st.calls.push({ name, at: Date.now() - st.t0, body });
  if (url.includes('openrouter.ai')) { st.modelText = String(init?.body); return sseJavob(); }
  if (!url.includes('/rest/v1/rpc/')) return new Response('{}', { status: 500 });
  await sleep(name === 't2_jarvis_ctx_yoz_v1' ? st.yozMs : RPC_MS);
  if (name === 't2_jarvis_ctx_yoz_v1') { st.yozTugadi = true; return rpc({ ok: true, saqlandi: true }); }
  switch (name) {
    case 't2_jarvis_ctx_ol_v1': return rpc(st.ctxJavob);
    case 't2_agent_kasb_v1': return rpc(kasb);
    case 't2_agent_shaxsiy_v1': return rpc({ ok: true, til: 'uz', uslub: 'qisqa', ishonch: 'jiddiy' });
    case 't2_agent_fakt_v1': return rpc({ ok: true, ishlatilgan: body.p_kategoriyalar, taqiqlangan: [], fakt: { obyektlar: [{ id: 7, nom: 'Navoiy bog‘' }] } });
    case 't2_agent_muhit_v1': return rpc({ ok: true, scope: 'company', qoidalar: [], xotira: [], manbalar: [], model: 'google/gemini-2.5-flash-lite' });
    case 't2_agent_jurnal_yoz_v1': return rpc({ ok: true, id: 55 });
    default: return rpc({ ok: true });
  }
});

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'svc', SESSIYA_KALIT: 's', AGENT_ISH_YOQILGAN: '1', OPENROUTER_API_KEY: 'k' };
const post = (b: Record<string, unknown>, jobs?: Promise<unknown>[]) => onRequestPost({
  request: new Request('https://t/api/agent-ish', { method: 'POST', body: JSON.stringify({ amal: 'kasb_savol', kompaniya_id: 5, oqim: true, ...b }) }), env,
  waitUntil: jobs ? (p: Promise<unknown>) => { jobs.push(p); } : undefined } as never);

type Satr = { t: string; d?: string; javob?: string; ok?: boolean; ctx?: Record<string, number> };
async function oqibOl(r: Response) {
  const out: Array<Satr & { at: number }> = [];
  const reader = r.body!.getReader(); const dec = new TextDecoder(); let buf = '';
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true }); const q = buf.split('\n'); buf = q.pop() ?? '';
    for (const x of q) if (x.trim()) out.push({ ...(JSON.parse(x) as Satr), at: Date.now() - st.t0 });
  }
  return out;
}
const named = (n: string) => st.calls.filter((c) => c.name === n);

beforeEach(() => {
  kontekstKeshTozala(); m.tekshir.mockResolvedValue({ foydalanuvchi_id: 7 });
  st.calls = []; st.modelText = ''; st.ctxJavob = { ok: true, entities: [] }; st.yozMs = 0; st.yozTugadi = false; st.t0 = Date.now();
  vi.stubGlobal('fetch', backend());
});
afterEach(() => vi.unstubAllGlobals());

describe('Jarvis ctx saqlovi', () => {
  it('«reload»: mijoz ctx yo‘q, bazadan tiklanadi — «shu akt» oldingi akt/obyekt id sini oladi', async () => {
    st.ctxJavob = { ok: true, entities: [{ kind: 'obyekt', id: 7, ts: 1 }, { kind: 'akt', id: 12, ts: 2 }] };
    const satr = await oqibOl(await post({ savol: 'Shu akt haqida gapirib ber', suhbat_id: 'conv-A' }));
    expect(satr.at(-1)).toMatchObject({ t: 'yakun', ok: true });
    const ol = named('t2_jarvis_ctx_ol_v1');
    expect(ol).toHaveLength(1);
    expect(ol[0].body).toEqual({ p_actor_id: 7, p_kompaniya_id: 5, p_suhbat_id: 'conv-A' });
    expect(st.modelText).toContain('oldingi-kontekst');
    expect(st.modelText).toContain('akt_id');
    expect(named('t2_agent_fakt_v1')[0].body.p_obyekt_id).toBe(7);
  });

  it('o‘qish KONTEKST RPC bilan parallel boshlanadi (kesh RPC kutilmaydi) va javob yo‘lini sekinlashtirmaydi', async () => {
    st.ctxJavob = { ok: true, entities: [{ kind: 'obyekt', id: 7, ts: 1 }] };
    await oqibOl(await post({ savol: 'Shu obyekt qaysi?', suhbat_id: 'conv-A' }));
    const ol = named('t2_jarvis_ctx_ol_v1')[0]; const kasbRpc = named('t2_agent_kasb_v1')[0];
    expect(Math.abs(ol.at - kasbRpc.at)).toBeLessThan(RPC_MS); // bir vaqtda ketdi
  });

  it('havola yo‘q yoki mijoz ctx yuborgan bo‘lsa bazadan O‘QILMAYDI (qo‘shimcha RPC yo‘q)', async () => {
    await oqibOl(await post({ savol: 'Omborda sement qancha?', suhbat_id: 'conv-A' }));
    await oqibOl(await post({ savol: 'Shu akt haqida', suhbat_id: 'conv-A', ctx: { obyekt_id: 7, akt_id: 12 } }));
    await oqibOl(await post({ savol: 'Shu akt haqida' })); // suhbat_id yo'q
    expect(named('t2_jarvis_ctx_ol_v1')).toHaveLength(0);
  });

  it('begona kompaniya/yaroqsiz id: baza rad etsa yoki qaytarmasa ctx tiklanmaydi, so‘rov baribir ishlaydi; yaroqsiz entity filtrlanadi', async () => {
    st.ctxJavob = { ok: false, code: 'COMPANY_ACCESS_DENIED' };
    const r1 = await oqibOl(await post({ savol: 'Shu akt haqida', suhbat_id: 'conv-A' }));
    expect(r1.at(-1)).toMatchObject({ t: 'yakun', ok: true });
    expect(st.modelText).not.toContain('oldingi-kontekst');
    expect(named('t2_agent_fakt_v1')[0].body.p_obyekt_id).toBeNull();
    // Baza faqat shu kompaniyaning id'larini qaytaradi; qaytgan axlat (kind/id yaroqsiz) mijozda ham ishlatilmaydi.
    st.calls = []; st.modelText = '';
    st.ctxJavob = { ok: true, entities: [{ kind: 'drop', id: 3 }, { kind: 'obyekt', id: -1 }, { kind: 'obyekt', id: '1; --' }, 'x', null] };
    await oqibOl(await post({ savol: 'Shu obyekt haqida', suhbat_id: 'conv-A' }));
    expect(st.modelText).not.toContain('oldingi-kontekst');
    expect(named('t2_agent_fakt_v1')[0].body.p_obyekt_id).toBeNull();
  });

  it('suhbat_id shakli yaroqsiz bo‘lsa (inyeksiya) baza chaqirilmaydi', async () => {
    await oqibOl(await post({ savol: 'Shu akt haqida', suhbat_id: "x'; drop table t2_obyekt;--", obyekt_id: 7 }));
    expect(named('t2_jarvis_ctx_ol_v1')).toHaveLength(0);
    expect(named('t2_jarvis_ctx_yoz_v1')).toHaveLength(0);
  });

  it('yozuv javobdan KEYIN (waitUntil): oqim yakunlanganda hali tugamagan, baribir bajariladi; kompaniya/actor sessiyadan', async () => {
    st.yozMs = 800;
    const jobs: Promise<unknown>[] = [];
    const satr = await oqibOl(await post({ savol: 'Omborda sement qancha?', suhbat_id: 'conv-A', obyekt_id: 7, obyekt_nomi: 'Navoiy   bog‘', akt_id: 12, kompaniya_id: 5 }, jobs));
    expect(satr.at(-1)).toMatchObject({ t: 'yakun', ok: true });
    expect(satr.at(-1)!.ctx).toMatchObject({ obyekt_id: 7 });
    expect(st.yozTugadi).toBe(false);
    await Promise.all(jobs);
    expect(st.yozTugadi).toBe(true);
    const y = named('t2_jarvis_ctx_yoz_v1');
    expect(y).toHaveLength(1);
    expect(y[0].body).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_suhbat_id: 'conv-A' });
    const ent = y[0].body.p_entities as Array<Record<string, unknown>>;
    expect(ent.map((e) => e.kind)).toContain('obyekt');
    expect(ent.find((e) => e.kind === 'obyekt')).toMatchObject({ id: 7, label: 'Navoiy bog‘' });
    expect(JSON.stringify(ent)).not.toMatch(/token|savol|javob/i);
  });

  it('mijoz ctx ni o‘zgartirmagan bo‘lsa (bir xil) yozuv yo‘q; yozuv xatosi javobni buzmaydi', async () => {
    await oqibOl(await post({ savol: 'Omborda sement qancha?', suhbat_id: 'conv-A', obyekt_id: 7, ctx: { obyekt_id: 7 } }, []));
    expect(named('t2_jarvis_ctx_yoz_v1')).toHaveLength(0);
    vi.stubGlobal('fetch', vi.fn(async (u: string, init?: RequestInit) => String(u).includes('t2_jarvis_ctx_yoz_v1') ? Promise.reject(new Error('db down')) : backend()(u, init)));
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const jobs: Promise<unknown>[] = [];
    const satr = await oqibOl(await post({ savol: 'Omborda sement qancha?', suhbat_id: 'conv-B', obyekt_id: 7 }, jobs));
    await Promise.all(jobs);
    expect(satr.at(-1)).toMatchObject({ t: 'yakun', ok: true });
    expect(log).toHaveBeenCalledWith('jarvis ctx: yozilmadi', 'db down');
  });

  it('birinchi ko‘ringan token kechikishi o‘smaydi (saqlovsiz asos bilan solishtirma)', async () => {
    const birinchi = async (b: Record<string, unknown>) => {
      kontekstKeshTozala(); st.calls = []; st.t0 = Date.now(); st.ctxJavob = { ok: true, entities: [{ kind: 'obyekt', id: 7, ts: 1 }] }; st.yozMs = 400;
      const jobs: Promise<unknown>[] = [];
      const satr = await oqibOl(await post(b, jobs)); await Promise.all(jobs);
      return satr.find((x) => x.t === 'matn')!.at;
    };
    const asos: number[] = []; const yangi: number[] = []; const reload: number[] = [];
    for (let i = 0; i < 3; i++) {
      asos.push(await birinchi({ savol: 'Omborda sement qancha?', obyekt_id: 7 }));
      yangi.push(await birinchi({ savol: 'Omborda sement qancha?', obyekt_id: 7, suhbat_id: 'conv-L' }));
      reload.push(await birinchi({ savol: 'Shu obyekt omborida sement qancha?', suhbat_id: 'conv-L' }));
    }
    const min = (a: number[]) => Math.min(...a);
    // Ruxsat: bitta RPC kechikishi + jitter (yozuv javobdan keyin, o'qish parallel).
    expect(min(yangi)).toBeLessThanOrEqual(min(asos) + RPC_MS + 25);
    expect(min(reload)).toBeLessThanOrEqual(min(asos) + RPC_MS + 25);
  });
});
