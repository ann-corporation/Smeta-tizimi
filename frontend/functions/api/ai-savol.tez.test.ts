/** Bepul sonli savollar server yo'li (mobil ilova / Telegram). Faqat sintetik ma'lumot. */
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

describe('ai-savol: tokensiz sonli javob', () => {
  it('namuna (uydirma) obyekt obyektlar soniga kirmaydi', async () => {
    javoblar = (api, tana) => tana.jadval === 't2_obyekt' && String(tana.filtr).includes('namuna=is.true') ? { ok: true, qatorlar: [{ id: 3 }] }
      : tana.jadval === 't2_obyekt_jami' ? { ok: true, jamiServerda: 3, qatorlar: [{ id: 1, nom: 'A' }, { id: 2, nom: 'B' }, { id: 3, nom: 'Namuna obyekt' }] } : ombor(api, tana);
    const { body } = await run('nechta obyekt bor?');
    expect(body.javob).toContain('**2**'); expect(body.javob).not.toContain('Namuna');
  });
  it.each<[string, string, string]>([
    ['kassa va bankda qancha pul bor', '**125', '/admin/buxgalteriya?tab=kassa'],
    ['buyurtmachi qarzi qancha', '**700', '/admin/qarzdorlik'],
    ['men qancha qarzman?', '**100', '/admin/buxgalteriya?tab=hisobkitob'],
    ['bu oy F-2 qancha?', '**560', '/admin/f2-reestr'],
    ['omborda sement qancha', '**12** t', '/admin/logistika'],
    ['nechta obyekt bor?', '**3**', '/admin/obyektlar'],
  ])('%s', async (savol, son, yol) => {
    const { body } = await run(savol);
    expect(body).toMatchObject({ ok: true, model: 'tez-savol', dalil: { yol } });
    expect(body.javob).toContain(son);
    expect(body.javob).toContain('token sarflanmadi');
    expect(ai).not.toHaveBeenCalled();
    expect(chaqiruvlar.every((c) => c.cookie === 'sess=x')).toBe(true);
  });

  it('faqat so‘ralgan kompaniya: begona ombor va kompaniya o‘qilmaydi', async () => {
    const { body } = await run('omborda sement qancha');
    expect(body.javob).not.toContain('Begona');
    await run('kassa va bankda qancha pul bor');
    for (const c of chaqiruvlar) if ('kompaniya_id' in c.tana) expect(c.tana.kompaniya_id).toBe(17);
    expect(chaqiruvlar.filter((c) => c.tana.sklad_id != null).map((c) => c.tana.sklad_id)).toEqual([8]);
  });

  it('begona kompaniya_id — 403, hech narsa o‘qilmaydi', async () => {
    const r = await run('kassa va bankda qancha pul bor', { kompaniya_id: 99 });
    expect(r.status).toBe(403);
    expect(chaqiruvlar).toHaveLength(0);
  });

  it('ruxsat yo‘q — manba o‘qilmaydi', async () => {
    auth.mockResolvedValue({ foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17 }], permissionsByCompany: { 17: ['project.read'] } });
    const { body } = await run('kassa va bankda qancha pul bor');
    expect(body.javob).toContain('ruxsatingiz yo‘q');
    expect(body.javob).not.toContain('**');
    expect(chaqiruvlar).toHaveLength(0);
  });

  it('shlyuz rad etdi yoki xato — son o‘ylab topilmaydi', async () => {
    javoblar = () => Response.json({ ok: false, error: 'Bu amal uchun ruxsatingiz yo‘q.' }, { status: 403 });
    for (const savol of ['kassa va bankda qancha pul bor', 'bu oy F-2 qancha?', 'omborda sement qancha', 'nechta obyekt bor?']) {
      const { body } = await run(savol);
      expect(body.javob).toContain('Hozir hisoblab bo‘lmadi');
      expect(body.javob).not.toContain('**');
    }
  });

  it('javob shakli buzuq ({ok:true}) — hisoblanmadi', async () => {
    javoblar = () => ({ ok: true });
    for (const savol of ['kassa va bankda qancha pul bor', 'buyurtmachi qarzi qancha', 'men qancha qarzman?', 'bu oy F-2 qancha?', 'omborda sement qancha', 'nechta obyekt bor?']) {
      const { body } = await run(savol);
      expect(body.javob).not.toContain('**');
    }
  });

  it('tanilmagan savol — mavjud oqim (tez javob emas)', async () => {
    const { body } = await run('o‘tgan oy F-2 qancha');
    expect(body.model).not.toBe('tez-savol');
  });
});
