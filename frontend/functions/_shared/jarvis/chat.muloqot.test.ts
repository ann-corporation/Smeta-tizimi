/**
 * Jarvis muloqot (JARVIS-MULOQOT-20261203): kechiktirilgan jurnal, statik prompt prefiksi, harorat tanlovi, «shu akt» konteksti.
 * Hech qanday LLM/provayder chaqirilmaydi (aiCall soxta).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { kasbQuvur } from './chat';
import { jarvisTemperature, promptTartibla } from './muloqot';
import { ctxBirlash, ctxHavolasi, ctxQollash, ctxTozala } from '../../../src/lib/jarvis/entity-ctx';

const boundary = vi.hoisted(() => ({ model: vi.fn() }));
vi.mock('../ai', async load => ({ ...(await load<typeof import('../ai')>()), aiCall: boundary.model }));
const state = vi.hoisted(() => ({ perms: [] as string[], xotira: [] as unknown[] }));
vi.mock('../jarvis-xotira', () => ({ xotiraOqi: async () => ({ tizim: [], kompaniya: [], foydalanuvchi: state.xotira }) }));
vi.mock('../agent-kontekst-kesh', () => ({ kontekstOl: async () => ({
  kasb: { ok: true, status: 200, data: { nom: 'Sinov PTO', rol: 'pto', profil: 'pto_smeta', vazifa: 'Sinov', kategoriyalar: ['smeta_pul', 'f2_fakt_pul'], namuna_savollar: [], boshqalar: [], harakatlar: [] } },
  shaxsiy: { ok: true, status: 200, data: {} },
  men: { ok: true, status: 200, data: { context_kompaniyalar: [{ kompaniya_id: 17, permissions: state.perms }] } },
}) }));

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic', OPENROUTER_API_KEY: 'synthetic' };
let rpcs: Array<{ name: string; body: Record<string, unknown> }> = [];
let journalDelay = 0;
let journalFails = false;
type Sent = { system: string; text: string; temperature?: number };
let sent: Sent[] = [];

beforeEach(() => {
  rpcs = []; sent = []; journalDelay = 0; journalFails = false; state.perms = []; state.xotira = []; boundary.model.mockReset();
  boundary.model.mockImplementation(async (_env: unknown, req: Sent) => { sent.push(req);
    return { text: JSON.stringify({ javob: 'Tayyor', harakatlar: [], tool_call: null }), provider: 'x', model: 'm', usage: { inputTokens: 5, outputTokens: 2 } }; });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const name = url.split('/').at(-1)!;
    rpcs.push({ name, body: init?.body ? JSON.parse(String(init.body)) : {} });
    if (name === 't2_agent_jurnal_yoz_v1') { await sleep(journalDelay); if (journalFails) throw new Error('db down'); return Response.json({ ok: true, id: 41 }); }
    switch (name) {
      case 't2_agent_sarf_tekshir_v1': return Response.json({ ok: true });
      case 't2_agent_fakt_v1': return Response.json({ ok: true, fakt: { obyektlar: [{ id: 5, nom: 'Sinov' }] }, ishlatilgan: ['smeta_pul'] });
      case 't2_agent_muhit_v1': return Response.json({ ok: true, qoidalar: [], xotira: [], manbalar: [] });
      default: return Response.json({ ok: true });
    }
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function ask(so: Record<string, unknown>, jobs?: Promise<unknown>[]) {
  return kasbQuvur(env as never, 7, 17, { savol: 'Bugun ob-havo qanday bo‘ladi?', ...so }, () => undefined, 'interactive', undefined, jobs ? job => { jobs.push(job); } : undefined);
}

describe('1. jurnal yozuvi javobni to‘smaydi (waitUntil)', () => {
  it('javob jurnal RPC tugamasdan qaytadi; job waitUntil\'ga beriladi va baribir bajariladi', async () => {
    journalDelay = 400;
    const jobs: Promise<unknown>[] = [];
    const t = Date.now();
    const r = await ask({}, jobs);
    expect(Date.now() - t).toBeLessThan(300);
    expect(r.body).toMatchObject({ ok: true, javob: 'Tayyor' });
    expect(rpcs.some(c => c.name === 't2_agent_jurnal_yoz_v1')).toBe(true);
    await Promise.all(jobs);
    expect(rpcs.filter(c => c.name === 't2_agent_jurnal_yoz_v1')).toHaveLength(1);
  });
  it('jurnal xatosi javobni buzmaydi, logga yoziladi', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    journalFails = true;
    const jobs: Promise<unknown>[] = [];
    const r = await ask({}, jobs);
    expect(r.status).toBe(200);
    await Promise.all(jobs);
    expect(log).toHaveBeenCalledWith('jarvis jurnal: yozilmadi', 'savol', 'db down');
  });
  it('waitUntil yo‘q bo‘lsa avvalgidek kutiladi', async () => {
    journalDelay = 150;
    const t = Date.now();
    await ask({});
    expect(Date.now() - t).toBeGreaterThanOrEqual(140);
  });
});

describe('3. prompt: statik prefiks birinchi', () => {
  it('ikki xil foydalanuvchi/sahifa/savol — system boshi bir xil, o‘zgaruvchan qism keyin', async () => {
    await ask({ obyekt_nomi: 'Alfa-123', sahifa: '/admin/alfa', savol: 'Birinchi savol?' });
    state.xotira = [];
    await ask({ obyekt_nomi: 'Beta-456', sahifa: '/admin/beta', savol: 'Ikkinchi, boshqa savol?' });
    const [a, b] = [sent[0].system, sent[1].system];
    let n = 0; while (n < a.length && a[n] === b[n]) n++;
    const prefix = a.slice(0, n);
    expect(prefix).toContain('QOIDALAR:');
    expect(prefix).toContain('JAVOB FORMATI');
    expect(prefix.length).toBeGreaterThan(a.length * 0.5);
    for (const v of ['Alfa-123', 'Beta-456', '/admin/alfa', '/admin/beta']) expect(prefix).not.toContain(v);
    expect(a.indexOf('Alfa-123')).toBeGreaterThan(a.indexOf('JAVOB FORMATI'));
    expect(b.indexOf('Beta-456')).toBeGreaterThan(b.indexOf('JAVOB FORMATI'));
  });
  it('promptTartibla: statik avval, dinamik keyin, bo‘sh qismlar tashlanadi', () => {
    expect(promptTartibla(['A', '', 'B'], ['', 'C'])).toBe('A\n\nB\n\nC');
    expect(promptTartibla(['A'], [])).toBe('A');
  });
});

describe('2. uslub va harorat', () => {
  it('standart uslubda «6 gapdan oshmasin» yo‘q; tabiiy suhbat ishorasi bor; faktlar qoidasi saqlangan', async () => {
    await ask({});
    expect(sent[0].system).not.toContain('6 gapdan oshmasin');
    expect(sent[0].system).toContain('Odam bilan gaplashgandek tabiiy yoz');
    expect(sent[0].system).toContain('FAKTLARDAN olinsin');
    expect(sent[0].system).toContain('BITTA qisqa aniqlashtiruvchi savol');
    expect(sent[0].system).not.toContain('hech narsani bajarmaysan');
  });
  it('asbobsiz navbat 0.3, asbobli (o‘qish ruxsati) navbat 0.1', async () => {
    await ask({});
    expect(sent[0].temperature).toBe(0.3);
    state.perms = ['smeta.read', 'f2.read', 'fakt.read', 'document.read', 'narx.read'];
    await ask({ obyekt_id: 5 });
    expect(sent[1].system).toContain('READ TOOLS');
    expect(sent[1].temperature).toBe(0.1);
  });
  it('jarvisTemperature', () => { expect(jarvisTemperature(false)).toBe(0.3); expect(jarvisTemperature(true)).toBe(0.1); });
});

describe('4. kontekst ko‘chishi: «shu akt/obyekt»', () => {
  it('«shu akt» + id yo‘q: oldingi obyekt_id fakt so‘roviga o‘tadi, akt_id modelga «oldingi-kontekst» sifatida, javobda ctx', async () => {
    const r = await ask({ savol: 'Shu aktni qisqacha tushuntirib ber', ctx: { obyekt_id: 5, akt_id: 9 } });
    expect(rpcs.find(c => c.name === 't2_agent_fakt_v1')!.body.p_obyekt_id).toBe(5);
    expect(sent[0].text).toContain('oldingi-kontekst');
    expect(sent[0].text).toContain('"akt_id":9');
    expect(r.body.ctx).toEqual({ obyekt_id: 5, akt_id: 9 });
  });
  it('id berilgan («akt 12») yoki havola yo‘q bo‘lsa oldingi id ishlatilmaydi', async () => {
    await ask({ savol: 'Shu akt 12 ni tushuntir', ctx: { obyekt_id: 5, akt_id: 9 } });
    await ask({ savol: 'Ob-havo qanday?', ctx: { obyekt_id: 5, akt_id: 9 } });
    const fakt = rpcs.filter(c => c.name === 't2_agent_fakt_v1');
    expect(fakt[0].body.p_obyekt_id).toBeNull();
    expect(fakt[1].body.p_obyekt_id).toBeNull();
    expect(sent.every(s => !s.text.includes('oldingi-kontekst'))).toBe(true);
  });
  it('sahifadagi obyekt_id ustun; ruscha «этот акт» ham ishlaydi', async () => {
    await ask({ savol: 'Объясни этот акт', obyekt_id: 8, ctx: { obyekt_id: 5, akt_id: 9 } });
    expect(rpcs.find(c => c.name === 't2_agent_fakt_v1')!.body.p_obyekt_id).toBe(8);
  });
});

describe('entity-ctx (sof)', () => {
  it('ctxTozala faqat butun musbat sonlar', () => {
    expect(ctxTozala({ obyekt_id: '5', akt_id: -1, smeta_id: 1.5, x: 1 })).toEqual({ obyekt_id: 5 });
    expect(ctxTozala(null)).toBeNull(); expect(ctxTozala([1])).toBeNull(); expect(ctxTozala({ obyekt_id: true })).toBeNull();
  });
  it('ctxHavolasi', () => {
    expect(ctxHavolasi('shu aktni ko‘rsat')).toEqual({ obyekt: false, akt: true, smeta: false });
    expect(ctxHavolasi('Shu obʻyekt bo‘yicha')).toEqual({ obyekt: true, akt: false, smeta: false }); // apostrof tozalanadi
    expect(ctxHavolasi('shu smetada qancha')).toEqual({ obyekt: false, akt: false, smeta: true });
    expect(ctxHavolasi('этого акта сумма')).toMatchObject({ akt: true });
    expect(ctxHavolasi('akt 12 qancha')).toEqual({ obyekt: false, akt: false, smeta: false });
  });
  it('ctxBirlash: obyekt almashsa akt/smeta tashlanadi', () => {
    expect(ctxBirlash({ obyekt_id: 1, akt_id: 2 }, { obyekt_id: 3 })).toEqual({ obyekt_id: 3 });
    expect(ctxBirlash({ obyekt_id: 1, akt_id: 2 }, { obyekt_id: 1 })).toEqual({ obyekt_id: 1, akt_id: 2 });
  });
  it('ctxQollash: so o‘zgarmaydi, ctx yo‘q bo‘lsa', () => {
    const so = { savol: 'x' };
    expect(ctxQollash(so, 'shu akt', null)).toEqual({ so, oldingi: null });
  });
});
