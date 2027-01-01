/**
 * Yetkazuvchining uch savoli (bepul, LLMsiz): «bugun nima jo'natishim kerak», «kim menga to'lamagan», «qaysi so'rovlar keldi».
 * Tanish, HAQIQIY shlyuzlar (sb, sb-yoz), RPC argumentlari va maydonlari migratsiyaga mahkamlangan, tenant, pul chiqmasligi. Faqat sintetik ma'lumot.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => vi.fn());
const ai = vi.hoisted(() => vi.fn());
vi.mock('../_shared/auth', () => ({ tekshir: auth }));
vi.mock('../_shared/agent-hisob', async (load) => ({ ...(await load<typeof import('../_shared/agent-hisob')>()), aiHisobli: ai }));
vi.mock('../_shared/role-authority', async (load) => ({ ...(await load<typeof import('../_shared/role-authority')>()), roleAuthority: async (s: unknown) => s }));
vi.mock('../api/_middleware', () => ({ onRequest: (ctx: { next: () => Promise<Response> }) => ctx.next() }));
vi.mock('../../src/lib/aosr-sana', () => ({ bugunToshkent: () => '2026-12-27' }));

import { onRequestPost } from './ai-savol';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { YETKAZUVCHI_TURLAR, rolHisobla } from '../../src/lib/raqam-manba/tez-rol';
import { tezSavolTani, type TezManba } from '../../src/lib/raqam-manba/tez-savol-yadro';
import { t } from '../../src/i18n/til';

const SIR = { byudjet_qqs_bilan: 987654, tannarx: 876543, marja: 765432 };
const sorov = (id: number, o: Record<string, unknown> = {}) => ({ id, nom: `So‘rov ${id}`, effektiv_holat: 'elon', muddat: null, mening_taklifim: null, ...SIR, ...o });
const BAZA_ASL: Record<string, unknown> = {
  t2_buyurtmalar_v1: { ok: true, qatorlar: [{ id: 49, holat: 'tayyor', ...SIR }, { id: 50, holat: 'yuborildi' }, { id: 51, holat: 'topshirildi' }], keyingi_id: null },
  t2_yet_tolov_holati_v1: { ok: true, qatorlar: [{ buyurtma_id: 1, xaridor_kompaniya_id: 3, xaridor_nom: 'Xaridor A', shartnoma_id: 2, qarz_qqs_bilan: 500, tolov_holati: 'qisman', ...SIR }] },
  t2_tender_royxat_v1: { ok: true, qatorlar: [sorov(1, { muddat: '2026-12-29T20:00:00+00:00' }), sorov(2, { mening_taklifim: { holat: 'berildi' } }), sorov(3, { effektiv_holat: 'yopildi' })], keyingi_id: null },
};
let BAZA: Record<string, unknown> = {};
const rpclar: Array<{ nom: string; arg: Record<string, unknown> }> = [];
beforeEach(() => {
  rpclar.length = 0; BAZA = { ...BAZA_ASL };
  vi.stubGlobal('fetch', vi.fn(async (kirish: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(kirish instanceof Request ? kirish.url : kirish));
    const nom = url.pathname.split('/').pop()!;
    rpclar.push({ nom, arg: init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : Object.fromEntries(url.searchParams) });
    return Response.json(nom in BAZA ? BAZA[nom] : []);
  }));
  auth.mockResolvedValue({ foydalanuvchi_id: 7, superadmin: false, kompaniyalar: [{ kompaniya_id: 17, rol: 'boss' }], permissionsByCompany: { 17: [...ROLE_PERMISSIONS.boss] } });
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });
const run = async (savol: string, kompaniya_id = 17) => {
  const r = await onRequestPost({
    request: new Request('https://unit.test/api/ai-savol', { method: 'POST', headers: { Cookie: 'sess=x' }, body: JSON.stringify({ savol, kompaniya_id }) }),
    env: { SESSIYA_KALIT: 'test', SUPABASE_URL: 'https://unit.supabase.co', SUPABASE_KEY: 'test' },
  } as never);
  return { status: r.status, body: await r.json() as { ok: boolean; javob?: string; model?: string; dalil?: { yol: string } } };
};

/** O'zbekchasi — sahifadagi tayyor tugmalar matni (src/admin/yetkazuvchi/yet-toliq-yol.test.tsx shu uchtasini tekshiradi).
 * [niyat, o'zbekcha, ruscha, inglizcha, kutilgan matn, RPC] */
const HOLAT: Array<['jonatish' | 'yetTolov' | 'kelganSorov', string, string, string, string, string]> = [
  ['jonatish', 'Bugun nima jo‘natishim kerak?', 'что нужно отгрузить сегодня?', 'what must I ship today?', '**1** ta, javobingizni kutayotgani: **1** ta. Jo‘natiladigan: #49.', 't2_buyurtmalar_v1'],
  ['yetTolov', 'Kim menga to‘lamagan?', 'кто мне не заплатил?', 'who has not paid me?', 'To‘lamagan: Xaridor A.', 't2_yet_tolov_holati_v1'],
  ['kelganSorov', 'Menga qaysi so‘rovlar keldi?', 'какие запросы пришли мне?', 'which requests came to me?', '**1** ta — «So‘rov 1» (2026-12-30)', 't2_tender_royxat_v1'],
];

describe('yetkazuvchi savollari', () => {
  it('YETKAZUVCHI_TURLAR ning har niyati jadvalda', () => {
    for (const x of YETKAZUVCHI_TURLAR) expect(HOLAT.map((h) => h[0])).toContain(x);
  });
  it.each(HOLAT)('%s: uz / ru / en taniladi', (tur, uz, ru, en) => { for (const s of [uz, ru, en]) expect(tezSavolTani(s)?.tur, s).toBe(tur); });
  it.each(['Kim menga to‘ladi?', 'who paid me?', 'Alfa menga to‘lamaganmi?', 'menga xat jo‘natishim kerakmi?', 'men kimga to‘lamaganman?', 'so‘rov yarat', 'какие заявки пришли?'])(
    'boshqa ma’no — yetkazuvchi niyatiga tushmaydi: %s', (s) => expect(['jonatish', 'yetTolov', 'kelganSorov']).not.toContain(tezSavolTani(s)?.tur));
  it.each(HOLAT)('%s: haqiqiy shlyuzdan javob, tokensiz, dalil sahifasi, maxfiy pul yo‘q', async (_tur, uz, _ru, _en, matn, rpc) => {
    const { body } = await run(uz);
    expect(body).toMatchObject({ ok: true, model: 'tez-savol', dalil: { yol: '/admin/yetkazuvchi' } });
    expect(body.javob).toContain(matn);
    expect(rpclar.map((r) => r.nom)).toContain(rpc);
    expect(ai).not.toHaveBeenCalled();
    for (const v of Object.values(SIR)) expect(body.javob!.replace(/[\s\u00a0]/g, '')).not.toContain(String(v));
  });
  it.each(HOLAT)('%s: tenant — sessiya aktori va so‘ralgan kompaniya; begona — 403', async (_tur, uz) => {
    await run(uz);
    for (const r of rpclar) {
      if (r.arg.p_kompaniya_id != null) expect(Number(r.arg.p_kompaniya_id), r.nom).toBe(17);
      if (r.arg.p_actor_id != null) expect(Number(r.arg.p_actor_id), r.nom).toBe(7);
    }
    rpclar.length = 0;
    expect((await run(uz, 99)).status).toBe(403);
    expect(rpclar).toHaveLength(0);
  });
  it.each(HOLAT)('%s: faqat {ok:true} javobdan son chiqarilmaydi', async (tur) => {
    expect(await rolHisobla({ tur }, { kompaniyaId: 17, bugun: '2026-12-27' }, { oqi: async () => ({ ok: true }) } as unknown as TezManba, t)).toHaveProperty('sabab');
  });
  it('yetkazib bergan buyurtmasi yo‘q kompaniya (pudratchi): «hammasi to‘langan» deb aldanmaydi', async () => {
    BAZA.t2_yet_tolov_holati_v1 = { ok: true, qatorlar: [] };
    const j = (await run(HOLAT[1][1])).body.javob!;
    expect(j).toContain('Buyurtmachi qarzi qancha?');
    expect(j).not.toContain('**');
  });
  it('xaridor to‘lov holatini ochmagan — «noma’lum», 0 emas', async () => {
    BAZA.t2_yet_tolov_holati_v1 = { ok: true, qatorlar: [{ buyurtma_id: 1, xaridor_kompaniya_id: 3, ruxsat: false, tolov_holati: null }] };
    expect((await run(HOLAT[1][1])).body.javob).toContain('To‘lov holati noma’lum: 1 ta');
  });
});

describe('migratsiyaga mahkamlash', () => {
  const PAPKA = resolve(__dirname, '../../../supabase/migrations');
  const fayllar = readdirSync(PAPKA).filter((f) => f.endsWith('.sql') && !/rollback|acceptance/i.test(f)).sort().map((f) => readFileSync(resolve(PAPKA, f), 'utf8'));
  const funksiya = (nom: string) => {
    const re = new RegExp(`create (?:or replace )?function\\s+(?:public\\.)?${nom}\\s*\\(`, 'gi');
    for (let i = fayllar.length - 1; i >= 0; i--) { const m = [...fayllar[i].matchAll(re)].pop(); if (m) return fayllar[i].slice(m.index).split(/\n\s*(?:create|grant|revoke|comment|do)\s/i)[0]; }
    throw new Error(`migratsiyada yo‘q: ${nom}`);
  };
  it('kelganSorov: argumentlar imzoda, o‘qiladigan maydonlar javobda bor', async () => {
    await run(HOLAT[2][1]);
    const f = funksiya('t2_tender_royxat_v1'), imzo = f.split(/\breturns\b/i)[0];
    const ch = rpclar.filter((r) => r.nom === 't2_tender_royxat_v1');
    expect(ch.map((r) => r.arg.p_yonalish).sort()).toEqual(['menga', 'ochiq']);
    for (const a of Object.keys(ch[0].arg)) expect(imzo, a).toMatch(new RegExp(`\\b${a}\\b`));
    for (const m of ['nom', 'muddat', 'effektiv_holat', 'mening_taklifim', 'holat', 'qatorlar']) expect(f, m).toMatch(new RegExp(`\\b${m}\\b`));
    expect(funksiya('t2_yet_tolov_holati_v1')).toContain("'xaridor_nom'");
  });
});
