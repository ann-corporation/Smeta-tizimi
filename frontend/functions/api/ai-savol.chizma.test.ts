/** Bepul savol «eskirgan chizmalar»: tanish (uz/ru/en), HAQIQIY loyihachi shlyuzi, tenant, tasdiqlanmagan revizya joriy emas. Sintetik. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => vi.fn());
const ai = vi.hoisted(() => vi.fn());
vi.mock('../_shared/auth', () => ({ tekshir: auth }));
vi.mock('../_shared/agent-hisob', async (load) => ({ ...(await load<typeof import('../_shared/agent-hisob')>()), aiHisobli: ai }));
vi.mock('../_shared/role-authority', async (load) => ({ ...(await load<typeof import('../_shared/role-authority')>()), roleAuthority: async (s: unknown) => s }));
vi.mock('../api/_middleware', () => ({ onRequest: (ctx: { next: () => Promise<Response> }) => ctx.next() }));

import { onRequestPost } from './ai-savol';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { CHIZMA_TURLAR } from '../../src/lib/raqam-manba/tez-rol';
import { tezSavolTani } from '../../src/lib/raqam-manba/tez-savol-yadro';

const rev = (id: number, revizya: number, x: object = {}) => ({ id, revizya, holat: 'ruxsat', taqdim_holat: 'qabul', ruxsat_kerak: false, ...x });
let BAZA: Record<string, unknown>;
const rpclar: Array<{ nom: string; arg: Record<string, unknown> }> = [];
beforeEach(() => {
  rpclar.length = 0;
  BAZA = {
    t2_chizma_royxat_v1: { ok: true, toplamlar: [
      { id: 1, marka: 'КЖ', varaq: '1', egasi: false, revizyalar: [rev(1, 0), rev(2, 1)] },
      { id: 2, marka: 'КЖ', varaq: '2', egasi: false, revizyalar: [rev(3, 0), rev(4, 1, { ruxsat_kerak: true, taqdim_holat: 'yuborilgan' })] },
      { id: 3, marka: 'КЖ', varaq: '3', egasi: false, revizyalar: [rev(5, 0)] }] },
    t2_loyihachi_bugun_v1: { ok: true, eskirgan_boglanish: 4 },
  };
  vi.stubGlobal('fetch', vi.fn(async (u: string | URL, init?: RequestInit) => {
    const nom = new URL(String(u)).pathname.split('/').pop()!;
    rpclar.push({ nom, arg: init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {} });
    return Response.json(nom in BAZA ? BAZA[nom] : []);
  }));
  auth.mockResolvedValue({ foydalanuvchi_id: 7, superadmin: false, kompaniyalar: [{ kompaniya_id: 17, rol: 'boss' }], permissionsByCompany: { 17: [...ROLE_PERMISSIONS.boss] } });
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });
const run = async (savol: string, kompaniya_id = 17) => {
  const r = await onRequestPost({ request: new Request('https://unit.test/api/ai-savol', { method: 'POST', headers: { Cookie: 'sess=x' }, body: JSON.stringify({ savol, kompaniya_id }) }),
    env: { SESSIYA_KALIT: 'test', SUPABASE_URL: 'https://unit.supabase.co', SUPABASE_KEY: 'test' } } as never);
  return { status: r.status, body: await r.json() as { ok: boolean; javob?: string; model?: string; dalil?: { yol: string } } };
};

describe('eskirgan chizmalar', () => {
  it.each(['eskirgan chizmalar bormi?', 'qaysi chizmalar eskirgan?', 'eskirgan chizmaga tayangan ishlar qancha?', 'какие чертежи устарели?', 'сколько устаревших чертежей?', 'which drawings are outdated?'])('taniladi: %s', (s) => expect(tezSavolTani(s)?.tur).toBe(CHIZMA_TURLAR[0]));
  it.each(['eskirgan chizmani o‘chir', 'chizmalar holati', 'smeta qaysi joyda eskirgan', 'eskirgan chizmalar'])('tanilmaydi: %s', (s) => expect(tezSavolTani(s)?.tur).not.toBe(CHIZMA_TURLAR[0]));
  it('modelsiz javob: faqat tasdiqlangan revizya eskisini almashtiradi', async () => {
    const { body } = await run('eskirgan chizmalar bormi?');
    expect(body).toMatchObject({ ok: true, model: 'tez-savol', dalil: { yol: '/admin/chizmalar?holat=eskirgan' } });
    expect(body.javob).toContain('**1** ta, amaldagisi: КЖ-1 (rev. 1)');
    expect(body.javob).toContain('AOSR: **4** ta');
    expect(ai).not.toHaveBeenCalled();
    for (const r of rpclar.filter((x) => x.nom in BAZA)) expect(r.arg).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 17 });
  });
  it('begona kompaniya — 403, o‘qilmaydi; buzuq javobdan son chiqmaydi', async () => {
    expect((await run('eskirgan chizmalar bormi?', 99)).status).toBe(403);
    expect(rpclar).toHaveLength(0);
    BAZA.t2_chizma_royxat_v1 = { ok: true };
    expect((await run('eskirgan chizmalar bormi?')).body.javob ?? '').not.toContain('**');
  });
});
