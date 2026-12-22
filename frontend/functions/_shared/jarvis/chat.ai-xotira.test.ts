/**
 * Jarvis quvuri + uzoq muddatli xotira (20270212013600). LLM chaqirilmaydi (aiCall soxta), baza — soxta fetch.
 * Migratsiyasiz: bugungi xotira bloki va tartib o'zgarmaydi. Migratsiya bilan: qat'iy doira, barqaror prefiks, o'chirilgan yozuv yo'q.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { kasbQuvur } from './chat';

const boundary = vi.hoisted(() => ({ model: vi.fn() }));
vi.mock('../ai', async load => ({ ...(await load<typeof import('../ai')>()), aiCall: boundary.model }));
vi.mock('../jarvis-xotira', () => ({ xotiraOqi: async () => ({ tizim: [], kompaniya: [{ kalit: 'smeta.eski', mazmun: 'ESKI YO‘L XOTIRASI' }], foydalanuvchi: [] }) }));
vi.mock('../agent-kontekst-kesh', () => ({ kontekstOl: async () => ({
  kasb: { ok: true, status: 200, data: { nom: 'Sinov PTO', rol: 'pto', profil: 'pto_smeta', vazifa: 'Sinov', kategoriyalar: ['smeta_pul', 'f2_fakt_pul'], namuna_savollar: [], boshqalar: [], harakatlar: [] } },
  shaxsiy: { ok: true, status: 200, data: {} },
  men: { ok: true, status: 200, data: { context_kompaniyalar: [{ kompaniya_id: 17, permissions: [] }] } },
}) }));

const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic', OPENROUTER_API_KEY: 'synthetic' };
type Sent = { system: string; text: string };
let sent: Sent[] = [];
let xotiraJavob: () => Response = () => Response.json({ ok: true });
let xotiraSorov: Record<string, unknown> | null = null;

beforeEach(() => {
  sent = []; xotiraSorov = null; boundary.model.mockReset();
  boundary.model.mockImplementation(async (_env: unknown, req: Sent) => { sent.push(req);
    return { text: JSON.stringify({ javob: 'Tayyor', harakatlar: [], tool_call: null }), provider: 'x', model: 'm', usage: { inputTokens: 5, outputTokens: 2 } }; });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const name = url.split('/').at(-1)!;
    if (name === 't2_ai_xotira_royxat_v1') { xotiraSorov = JSON.parse(String(init?.body)); return xotiraJavob(); }
    switch (name) {
      case 't2_agent_jurnal_yoz_v1': return Response.json({ ok: true, id: 41 });
      case 't2_agent_fakt_v1': return Response.json({ ok: true, fakt: { obyektlar: [{ id: 5, nom: 'Sinov' }] }, ishlatilgan: ['smeta_pul'] });
      case 't2_agent_muhit_v1': return Response.json({ ok: true, qoidalar: [], xotira: [], manbalar: [] });
      default: return Response.json({ ok: true });
    }
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const ask = (so: Record<string, unknown> = {}) => kasbQuvur(env as never, 7, 17, { savol: 'Bugun ob-havo qanday bo‘ladi?', ...so }, () => undefined, 'interactive');
const YOZUVLAR = [
  { id: 1, doira: 'kompaniya', kompaniya_id: 17, mazmun: 'hujjatlar rus tilida', tur: 'qaror' },
  { id: 2, doira: 'kompaniya', kompaniya_id: 99, mazmun: 'BEGONA KOMPANIYA QARORI' },
  { id: 3, doira: 'foydalanuvchi', kompaniya_id: 17, foydalanuvchi_id: 7, mazmun: 'javoblarni qisqa yoz' },
  { id: 4, doira: 'foydalanuvchi', kompaniya_id: 17, foydalanuvchi_id: 8, mazmun: 'BOSHQA ODAM AFZALLIGI' },
  { id: 5, doira: 'obyekt', kompaniya_id: 17, obyekt_id: 5, mazmun: 'tom chizmasi kutilmoqda', tur: 'ochiq_masala' },
  { id: 6, doira: 'obyekt', kompaniya_id: 17, obyekt_id: 6, mazmun: 'BOSHQA OBYEKT MASALASI' },
];

describe('migratsiyasiz — bugungidek', () => {
  it('{ ok: true } yolg‘iz javob: eski xotira bloki, yangi blok yo‘q', async () => {
    const r = await ask();
    expect(r.body).toMatchObject({ ok: true, javob: 'Tayyor' });
    expect(sent[0].system).toContain('ESKI YO‘L XOTIRASI');
    expect(sent[0].system).not.toContain('UZOQ MUDDATLI XOTIRA');
  });
  it('funksiya yo‘q (404 PGRST202): eski yo‘l', async () => {
    xotiraJavob = () => Response.json({ code: 'PGRST202' }, { status: 404 });
    await ask();
    expect(sent[0].system).toContain('ESKI YO‘L XOTIRASI');
    expect(sent[0].system).not.toContain('UZOQ MUDDATLI XOTIRA');
  });
  it('qisqa tarixda suhbat xulosasi bloki yo‘q (matn bugungidek)', async () => {
    xotiraJavob = () => Response.json({ ok: true });
    await ask({ tarix: [{ rol: 'user', matn: 'salom' }, { rol: 'assistant', matn: 'salom!' }] });
    expect(sent[0].text).not.toContain('suhbat-xulosasi');
  });
});

describe('migratsiya bilan', () => {
  beforeEach(() => { xotiraJavob = () => Response.json({ ok: true, yozuvlar: YOZUVLAR }); });
  it('qat‘iy doira: begona kompaniya, boshqa odam, boshqa obyekt yozuvlari modelga bormaydi', async () => {
    await ask({ obyekt_id: 5 });
    expect(xotiraSorov).toEqual({ p_actor_id: 7, p_kompaniya_id: 17, p_obyekt_id: 5, p_rejim: 'kontekst' });
    const s = sent[0].system;
    for (const x of ['hujjatlar rus tilida', 'javoblarni qisqa yoz', 'tom chizmasi kutilmoqda']) expect(s).toContain(x);
    for (const x of ['BEGONA KOMPANIYA', 'BOSHQA ODAM', 'BOSHQA OBYEKT', 'ESKI YO‘L XOTIRASI']) expect(s).not.toContain(x);
  });
  it('xotira barqaror prefiksda: savol va sahifa o‘zgarsa ham blokgacha bo‘lgan qism bir xil', async () => {
    await ask({ obyekt_id: 5, sahifa: '/admin/f2', savol: 'birinchi savol haqida' });
    await ask({ obyekt_id: 5, sahifa: '/admin/ombor', savol: 'butunlay boshqa mavzu' });
    const oxir = (s: string) => s.indexOf('</OBYEKT XOTIRASI>') + '</OBYEKT XOTIRASI>'.length;
    expect(oxir(sent[0].system)).toBeGreaterThan(100);
    expect(sent[0].system.slice(0, oxir(sent[0].system))).toBe(sent[1].system.slice(0, oxir(sent[1].system)));
  });
  it('o‘chirilgan yozuv keyingi navbatda yuborilmaydi', async () => {
    await ask({ obyekt_id: 5 });
    expect(sent[0].system).toContain('tom chizmasi');
    xotiraJavob = () => Response.json({ ok: true, yozuvlar: YOZUVLAR.filter(x => x.id !== 5) });
    await ask({ obyekt_id: 5 });
    expect(sent[1].system).not.toContain('tom chizmasi');
  });
  it('uzun tarix: sig‘magan eski xabarlar xulosa bloki bilan beriladi', async () => {
    const tarix = Array.from({ length: 40 }, (_, i) => ({ rol: i % 2 ? 'assistant' : 'user', matn: `xabar-${i}` }));
    await ask({ tarix });
    expect(sent[0].text).toContain('suhbat-xulosasi');
    expect(sent[0].text).toContain('xabar-1');
  });
});
