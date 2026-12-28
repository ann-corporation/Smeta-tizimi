/**
 * Yangi o'qish savollari (20270302190000 va logistika qaydi): tanish, HAQIQIY shlyuzlar (sb, yuk-tashish, tomon), RPC
 * argumentlari va javob maydonlari migratsiyaga mahkamlangan, tenant, aralash kompaniya, pul chiqmasligi. Faqat sintetik ma'lumot.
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
import { QOSHIMCHA_TURLAR, keyingiQadamOl, rolHisobla, type QoshimchaTur } from '../../src/lib/raqam-manba/tez-rol';
import { tezSavolTani, type TezManba } from '../../src/lib/raqam-manba/tez-savol-yadro';
import { t } from '../../src/i18n/til';

const SIR = { tannarx: 987654, marja: 876543, ustama_foiz: 765432, narx_usd: 654321, narx_qqs_siz: 543210 };
const BAZA_ASL: Record<string, unknown> = {
  t2_prorab_bugun_v1: { ok: true, sana: '2026-12-27', rejali_obyekt: 2, rejali_ish: 5, kiritgan_obyekt: 1, kiritilgan_ish: 3, kiritmagan_obyekt: 1, kiritmaganlar: [{ obyekt_id: 2, obyekt_nom: 'Obyekt B', rejali_ish: 2, ...SIR }] },
  t2_aosr_yetishmaydi_v1: { ok: true, oy: '2026-12', jami: 4, obyekt_soni: 1, obyektlar: [{ obyekt_id: 2, obyekt_nom: 'Obyekt B', soni: 4, ...SIR }] },
  t2_bux_yozilmagan_v1: { ok: true, boshlangan: true, forma3: 1, tolov: 2, qarz: 3, jami: 6, toliq: true, ...SIR },
  t2_yb_bosh_v1: { ok: true, tashuvchi_id: 1, jami_mashina: 3, bosh_mashina: 2, raqamlar: ['T-1', 'T-2'], jami_haydovchi: 4, bosh_haydovchi: 1, dam_haydovchi: 1, ...SIR },
  t2_yb_park_qayd_ol_v1: {
    ok: true,
    haydovchilar: [{ haydovchi_karta_id: 1, mashina_id: null, dam: false, guvohnoma_raqam: 'X', guvohnoma_muddat: '2026-12-01', ...SIR }],
    hujjatlar: [{ mashina_id: 1, turi: 'sugurta', muddat: '2027-01-10' }, { mashina_id: 1, turi: 'texkoruv', muddat: '2028-01-01' }],
  },
  t2_yb_p2_reys_v1: { ok: true, bronlar: [{ yetkazildi_vaqt: null, ...SIR }, { yetkazildi_vaqt: '2026-12-26T20:30:00+00:00' }, { yetkazildi_vaqt: '2026-12-20T08:00:00+00:00' }] },
};
let BAZA: Record<string, unknown> = {};
let yoqFunksiya = false;
const rpclar: Array<{ nom: string; arg: Record<string, unknown> }> = [];

beforeEach(() => {
  rpclar.length = 0; yoqFunksiya = false; BAZA = { ...BAZA_ASL };
  vi.stubGlobal('fetch', vi.fn(async (kirish: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(kirish instanceof Request ? kirish.url : kirish));
    const nom = url.pathname.split('/').pop()!;
    const arg = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : Object.fromEntries(url.searchParams);
    rpclar.push({ nom, arg });
    if (yoqFunksiya && nom in BAZA_ASL) return Response.json({ code: 'PGRST202', message: 'function not found' }, { status: 404 });
    if (!(nom in BAZA)) return Response.json([]);
    const j = BAZA[nom];
    if (!Array.isArray(j)) return Response.json(j);
    const off = Number(url.searchParams.get('offset') ?? 0);
    return Response.json(j.slice(off), { headers: { 'Content-Range': `${off}-${Math.max(off, j.length - 1)}/${j.length}` } });
  }));
  auth.mockResolvedValue({
    foydalanuvchi_id: 7, superadmin: false, kompaniyalar: [{ kompaniya_id: 17, rol: 'boss' }],
    permissionsByCompany: { 17: [...ROLE_PERMISSIONS.boss] },
  });
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

const run = async (savol: string, kompaniya_id = 17) => {
  const r = await onRequestPost({
    request: new Request('https://unit.test/api/ai-savol', { method: 'POST', headers: { Cookie: 'sess=x' }, body: JSON.stringify({ savol, kompaniya_id }) }),
    env: { SESSIYA_KALIT: 'test', SUPABASE_URL: 'https://unit.supabase.co', SUPABASE_KEY: 'test' },
  } as never);
  return { status: r.status, body: await r.json() as { ok: boolean; javob?: string; model?: string; dalil?: { yol: string } } };
};

/** [niyat, o'zbekcha, ruscha, inglizcha, kutilgan matn, sahifa, RPC] */
const HOLAT: Array<[QoshimchaTur, string, string, string, string, string, string]> = [
  ['prorabBugun', 'bugun qaysi obyektda fakt kiritilmagan?', 'на каких объектах сегодня не внесен факт?', 'which objects have no fact entered today?', 'rejalangan ish: **5** ta, fakt kiritilgan ish: **3**', '/admin/naryad', 't2_prorab_bugun_v1'],
  ['aosrYoq', 'qaysi obyektda AOSR yetishmayapti?', 'где не хватает АОСР?', 'which AOSR are missing?', '**4** ta, **1** ta obyektda', '/admin/aosr', 't2_aosr_yetishmaydi_v1'],
  ['buxYozilmagan', 'o‘tkazilmagan hujjatlar qancha?', 'сколько непроведенных документов?', 'how many unposted documents?', '**6** ta (F-3: 1, to‘lov: 2, qarz hujjati: 3)', '/admin/buxgalteriya', 't2_bux_yozilmagan_v1'],
  ['yukBosh', 'bo‘sh mashinalar bormi?', 'какие машины свободны?', 'which vehicles are free?', 'mashina: **2** ta (jami 3), bo‘sh haydovchi: **1** ta (jami 4)', '/admin/yuk-dispetcher', 't2_yb_bosh_v1'],
  ['hujjatMuddat', 'qaysi mashina sug‘urtasi muddati tugayapti?', 'у каких машин истекает страховка?', 'which vehicle insurance is expiring?', 'o‘tgan hujjat: **1** ta, 30 kun ichida tugaydigani: **1**', '/admin/yuk-dispetcher', 't2_yb_park_qayd_ol_v1'],
  ['reysBugun', 'bugun nechta reys yetkazildi?', 'сколько рейсов доставлено сегодня?', 'how many trips delivered today?', 'Bugun yetkazilgan reys: **1** ta, hali yetkazilmagani: **1**', '/admin/yuk-reys', 't2_yb_p2_reys_v1'],
];

describe('tanish: uz / ru / en', () => {
  it('har niyat jadvalda bor', () => expect(HOLAT.map((h) => h[0]).sort()).toEqual([...QOSHIMCHA_TURLAR].sort()));
  it.each(HOLAT)('%s', (tur, uz, ru, en) => {
    for (const s of [uz, ru, en]) expect(tezSavolTani(s)?.tur, s).toBe(tur);
  });
  it.each(['Yevropa 1 obyektida AOSR yetishmayaptimi?', 'o‘tgan oy fakt kiritilmaganmi?', 'bo‘sh mashinaga yuk yoz', 'AOSR yarat', 'kecha nechta reys yetkazildi?'])(
    'tanilmaydi: %s', (s) => expect(tezSavolTani(s)).toBeNull());
});

describe('server yo‘li', () => {
  it.each(HOLAT)('%s', async (_tur, uz, _ru, _en, matn, yol, rpc) => {
    const { body } = await run(uz);
    expect(body).toMatchObject({ ok: true, model: 'tez-savol', dalil: { yol } });
    expect(body.javob).toContain(matn);
    expect(rpclar.map((r) => r.nom)).toContain(rpc);
    expect(ai).not.toHaveBeenCalled();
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
  it.each(HOLAT)('%s: pul va tannarx chiqmaydi', async (_tur, uz) => {
    const javob = (await run(uz)).body.javob!.replace(/[\s\u00a0]/g, '');
    for (const v of Object.values(SIR)) expect(javob).not.toContain(String(v));
    expect(javob).not.toMatch(/USD|\$|tannarx|marja|ustama/i);
  });
  /* Logistika qaydi va reyslar allaqachon qo'llangan funksiyalar; qolgan to'rttasi serverda hali yo'q bo'lishi mumkin. */
  it.each(HOLAT)('%s: funksiya serverda yo‘q — «hali javob bera olmayman», son emas', async (_tur, uz) => {
    yoqFunksiya = true;
    const j = (await run(uz)).body.javob!;
    expect(j).toContain('hali javob bera olmayman');
    expect(j).not.toContain('**');
  });
  it.each(HOLAT)('%s: faqat {ok:true} javobdan son chiqarilmaydi', async (tur) => {
    const manba = { oqi: async () => ({ ok: true }) } as unknown as TezManba;
    expect(await rolHisobla({ tur }, { kompaniyaId: 17, bugun: '2026-12-27' }, manba, t)).toHaveProperty('sabab');
  });
  it('muddati yozilmagan hujjat 0 emas, «kiritilmagan»', async () => {
    BAZA.t2_yb_park_qayd_ol_v1 = { ok: true, haydovchilar: [], hujjatlar: [] };
    const j = (await run(HOLAT[4][1])).body.javob!;
    expect(j).toContain('kiritilmagan');
    expect(j).not.toContain('**');
  });
  it('buxgalteriya boshlanmagan — son yo‘q', async () => {
    BAZA.t2_bux_yozilmagan_v1 = { ok: true, boshlangan: false, jami: null };
    expect((await run(HOLAT[2][1])).body.javob).toContain('hali boshlanmagan');
  });
});

describe('aralash kompaniya: o‘z obyekti ham, ulashilgani ham bor', () => {
  beforeEach(() => {
    BAZA.t2_obyekt_jami = [{ id: 1, nom: 'A', narxsiz: 4, ...SIR }];
    BAZA.t2_zakazchik_obyektlar_v2 = [{ obyekt_id: 4, obyekt_nom: 'Ulashilgan' }];
    BAZA.t2_akt_reestr_kompaniya_v1 = { ok: true, qatorlar: [{ oy: '2026-12-01', holat: 'tasdiqlangan' }] };
    BAZA.t2_zakazchik_bugun_v1 = {
      ok: true, kutayotgan: { taqdim: { f2: 2 }, tolov_xabar_kutilmoqda: 1 },
      obyektlar: [{ obyekt_id: 4, shartnoma_id: 5, shartnoma_raqam: 'BP-1', obyekt_nom: 'Ulashilgan', qarz: 600, f2: { soni: 3 }, f3: { summa: 900 }, tolangan: { summa: 300 }, ...SIR }],
    };
    BAZA.t2_shartnoma = [{ id: 1, raqam: 'OZ-1' }, { id: 2, raqam: 'OZ-2' }];
  });
  it('F-2: o‘z aktlari + ulashilgan obyektlar aktlari', async () => {
    const j = (await run('bu oy F-2 aktlari tayyormi?')).body.javob!;
    expect(j).toContain('tasdiqlangani **1**');
    expect(j).toContain('barcha oylar): **3**, tasdiqingizni kutayotgani: **2**');
  });
  it('narxsiz: o‘z soni va ulashilgan obyekt kirmagani aytiladi', async () => {
    const j = (await run('narxsiz qatorlar nechta?')).body.javob!;
    expect(j).toContain('**4**');
    expect(j).toContain('1 ta obyekt yuqoridagi hisobga kirmagan');
  });
  it('shartnoma: ulashilgan + o‘ziniki', async () => {
    const j = (await run('shartnomam bormi?')).body.javob!;
    expect(j).toContain('BP-1');
    expect(j).toContain('O‘z faol shartnomalaringiz: **2**');
  });
});

describe('«Keyingi qadam»: usta, brigadir, haydovchi', () => {
  const manba = (j: Record<string, unknown>): TezManba => ({ oqi: async () => j } as unknown as TezManba);
  const k = { kompaniyaId: 17, bugun: '2026-12-27' };
  it.each(['usta', 'brigadir'])('%s: fakt kiritilmagan bo‘lsa naryad qatori', async (rol) => {
    expect(await keyingiQadamOl(rol, k, manba({ ok: true, natija: BAZA_ASL.t2_prorab_bugun_v1 }), t)).toMatchObject({ yol: '/admin/naryad' });
    expect(await keyingiQadamOl(rol, k, manba({ ok: false, code: 'FUNKSIYA_YOQ' }), t)).toBeNull();
  });
  it('haydovchi: faol reys', async () => {
    expect(await keyingiQadamOl('haydovchi', k, manba({ ok: true, bronlar: [{}] }), t)).toMatchObject({ yol: '/admin/yuk-reys' });
  });
});

describe('migratsiyaga mahkamlash', () => {
  const PAPKA = resolve(__dirname, '../../../supabase/migrations');
  const fayllar = readdirSync(PAPKA).filter((f) => f.endsWith('.sql') && !/rollback|acceptance/i.test(f)).sort().map((f) => readFileSync(resolve(PAPKA, f), 'utf8'));
  const funksiya = (nom: string) => {
    const re = new RegExp(`create (?:or replace )?function\\s+(?:public\\.)?${nom}\\s*\\(`, 'gi');
    for (let i = fayllar.length - 1; i >= 0; i--) {
      const m = [...fayllar[i].matchAll(re)].pop();
      if (m) return fayllar[i].slice(m.index).split(/\n\s*(?:create|grant|revoke|comment|do)\s/i)[0];
    }
    throw new Error(`migratsiyada yo‘q: ${nom}`);
  };
  it('har RPC argumenti funksiya imzosida bor', async () => {
    for (const h of HOLAT) {
      rpclar.length = 0;
      await run(h[1]);
      const r = rpclar.find((x) => x.nom === h[6])!;
      const imzo = funksiya(h[6]).split(/\breturns\b/i)[0];
      for (const a of Object.keys(r.arg)) expect(imzo, `${h[6]}(${a})`).toMatch(new RegExp(`\\b${a}\\b`));
    }
  });
  it.each<[string, string[]]>([
    ['t2_prorab_bugun_v1', ['rejali_ish', 'kiritilgan_ish', 'kiritmagan_obyekt', 'kiritmaganlar', 'obyekt_nom']],
    ['t2_aosr_yetishmaydi_v1', ['jami', 'obyekt_soni', 'obyektlar', 'obyekt_nom', 'soni']],
    ['t2_bux_yozilmagan_v1', ['boshlangan', 'forma3', 'tolov', 'qarz', 'jami', 'toliq']],
    ['t2_yb_bosh_v1', ['jami_mashina', 'bosh_mashina', 'raqamlar', 'jami_haydovchi', 'bosh_haydovchi']],
    ['t2_yb_park_qayd_ol_v1', ['haydovchilar', 'hujjatlar', 'haydovchi_karta_id', 'guvohnoma_muddat', 'mashina_id', 'turi', 'muddat']],
    ['t2_yb_p2_reys_v1', ['bronlar', 'yetkazildi_vaqt']],
  ])('%s o‘qiladigan maydonlarni qaytaradi', (nom, maydonlar) => {
    const tana = funksiya(nom);
    for (const m of maydonlar) expect(tana, `${nom}.${m}`).toMatch(new RegExp(`\\b${m}\\b`));
  });
});
