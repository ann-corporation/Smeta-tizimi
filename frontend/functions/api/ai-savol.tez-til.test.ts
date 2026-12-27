/** Bepul javob so'rovchi tilida. Faqat sintetik ma'lumot. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => vi.fn());
const ai = vi.hoisted(() => vi.fn());
const gate = vi.hoisted(() => vi.fn());
vi.mock('../_shared/auth', () => ({ tekshir: auth }));
vi.mock('../_shared/agent-hisob', async (load) => ({
  ...(await load<typeof import('../_shared/agent-hisob')>()), aiHisobli: ai,
}));
/* Shlyuzlarning o'z ruxsat/tenant testlari bor — bu yerda ichki o'qishlar ro'yxatga olinadi. */
vi.mock('../api/_middleware', () => ({ onRequest: (ctx: { next: () => Promise<Response> }) => ctx.next() }));
vi.mock('../api/sb', () => ({ onRequestPost: (ctx: { request: Request }) => gate('sb', ctx.request) }));
vi.mock('../api/kesh', () => ({ onRequestPost: (ctx: { request: Request }) => gate('kesh', ctx.request) }));
vi.mock('../api/ombor-buyruq', () => ({ onRequestPost: (ctx: { request: Request }) => gate('ombor-buyruq', ctx.request) }));
vi.mock('../../src/lib/aosr-sana', () => ({ bugunToshkent: () => '2026-12-26' }));

import { onRequestPost } from './ai-savol';

type Tana = Record<string, unknown>;
const chaqiruvlar: Array<{ api: string; tana: Tana; cookie: string | null }> = [];
let javoblar: (api: string, tana: Tana) => unknown;

const ombor = (api: string, tana: Tana) => {
  if (api === 'ombor-buyruq' && tana.amal === 'kontekst') return { ok: true, omborlar: [{ id: 8, kompaniya_id: 17, nomi: 'Markaz' }, { id: 9, kompaniya_id: 99, nomi: 'Begona' }] };
  if (api === 'ombor-buyruq') return { ok: true, jami: 1, qatorlar: [{ nomi: 'Sinov sement', birligi: 't', qoldiq: 12 }] };
  if (api === 'kesh') return { ok: true, natija: { ok: true, kartalar: { debitor: { qiymat: 700, hujjatlangan: 1000, tolangan: 300 }, bajarildi: { davr: { qqs_bilan: 560, ustamali: 500, ustamasiz: 400 } } }, shartnomalar: [] } };
  if (tana.jadval === 't2_obyekt_jami') return { ok: true, qatorlar: [{ id: 1 }, { id: 2 }, { id: 3 }] };
  if (tana.soro === 'bux_osv_v1') return { ok: true, natija: { qatorlar: [{ kod: '5010', yopilish: 100 }, { kod: '5110', yopilish: 25 }, { kod: '6710', yopilish: -40 }] } };
  return { ok: true, natija: { qatorlar: [{ kontragent_id: 1, kontragent: 'T', inn: null, kod: '6010', yopilish: -60 }] } };
};

beforeEach(() => {
  chaqiruvlar.length = 0;
  javoblar = ombor;
  gate.mockImplementation(async (api: string, request: Request) => {
    const tana = await request.json() as Tana;
    chaqiruvlar.push({ api, tana, cookie: request.headers.get('Cookie') });
    const j = javoblar(api, tana);
    return j instanceof Response ? j : Response.json(j);
  });
  auth.mockResolvedValue({ foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17 }] });
});
afterEach(() => vi.clearAllMocks());

const run = async (savol: string, extra: Tana = { kompaniya_id: 17 }) => {
  const r = await onRequestPost({
    request: new Request('https://unit.test/api/ai-savol', { method: 'POST', headers: { Cookie: 'sess=x' }, body: JSON.stringify({ savol, ...extra }) }),
    env: { SESSIYA_KALIT: 'test', SUPABASE_URL: 'https://unit.supabase.co', SUPABASE_KEY: 'test' },
  } as never);
  return { status: r.status, body: await r.json() as { ok: boolean; javob?: string; model?: string; dalil?: { yol: string }; xabar?: string } };
};

import { readFileSync } from 'node:fs';
import { LUGAT_RU, LUGAT_EN } from '../../src/i18n/lugat';
import { tarjimon } from '../_shared/tez-savol-server';

describe('ai-savol: tokensiz javob tili', () => {
  it.each(['ru', 'en'] as const)('%s — so‘rovdagi til bilan', async (til) => {
    const { body } = await run('nechta obyekt bor?', { kompaniya_id: 17, til });
    const lugat = til === 'ru' ? LUGAT_RU : LUGAT_EN;
    expect(body.javob).toContain(lugat['Obyektlar soni']);
    expect(body.javob).toContain(lugat['Bepul — token sarflanmadi.']);
    expect(body.javob).toContain('**3**');
    expect(body.javob).not.toContain('Obyektlar soni');
  });

  it('til berilmasa — hisob profilidagi til; parallel so‘rov tili aralashmaydi', async () => {
    const asl = globalThis.fetch;
    globalThis.fetch = (async () => Response.json({ ok: true, profil: { til: 'ru' } })) as typeof fetch;
    try {
      const [a, b] = await Promise.all([run('nechta obyekt bor?'), run('nechta obyekt bor?', { kompaniya_id: 17, til: 'uz' })]);
      expect(a.body.javob).toContain(LUGAT_RU['Obyektlar soni']);
      expect(b.body.javob).toContain('Obyektlar soni');
    } finally { globalThis.fetch = asl; }
  });

  it('server javobidagi har bir matn ru va en lug‘atda bor', async () => {
    const manbalar = ['src/lib/raqam-manba/tez-savol-yadro.ts', 'functions/_shared/tez-savol-server.ts'].map((f) => readFileSync(f, 'utf8'));
    const tarif = readFileSync('src/lib/raqam-manba/index.ts', 'utf8');
    manbalar.push(tarif.slice(tarif.indexOf('export const TARIF'), tarif.indexOf('avans: ()')));
    const matnlar = manbalar.flatMap((s) => [...s.matchAll(/(?<![\w.])(?:t|tr)\('((?:[^'\\]|\\.)*)'/g)].map((x) => x[1]));
    expect(matnlar.length).toBeGreaterThan(30);
    expect(matnlar.filter((x) => !LUGAT_RU[x] || !LUGAT_EN[x])).toEqual([]);
    const ru = await tarjimon('ru');
    expect(ru('Kirmagan: {m}', { m: 'x' })).toContain('x');
  });
});
