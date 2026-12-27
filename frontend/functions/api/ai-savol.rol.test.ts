/**
 * Rol savollari (lib/raqam-manba/tez-rol.ts): tanish, server yo'li (HAQIQIY shlyuzlar: sb, tomon, loyihachi, laboratoriya,
 * sb-yoz, yuk-tashish), RPC argumentlari va o'qilgan maydonlar migratsiyaga mahkamlangan, tenant ajratilishi, tannarx chiqmasligi.
 * Faqat sintetik ma'lumot.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => vi.fn());
const ai = vi.hoisted(() => vi.fn());
vi.mock('../_shared/auth', () => ({ tekshir: auth }));
vi.mock('../_shared/agent-hisob', async (load) => ({ ...(await load<typeof import('../_shared/agent-hisob')>()), aiHisobli: ai }));
/* DB vakolati (t2_men_v1) o'z testlariga ega: bu yerda sessiya vakolati o'zi qaytadi. */
vi.mock('../_shared/role-authority', async (load) => ({ ...(await load<typeof import('../_shared/role-authority')>()), roleAuthority: async (s: unknown) => s }));
vi.mock('../api/_middleware', () => ({ onRequest: (ctx: { next: () => Promise<Response> }) => ctx.next() }));
vi.mock('../../src/lib/aosr-sana', () => ({ bugunToshkent: () => '2026-12-27' }));

import { onRequestPost } from './ai-savol';
import { ROL_TURLAR, keyingiQadamOl, rolHisobla, type RolTur } from '../../src/lib/raqam-manba/tez-rol';
import { tezSavolTani, type TezManba } from '../../src/lib/raqam-manba/tez-savol-yadro';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { t } from '../../src/i18n/til';

type Tana = Record<string, unknown>;

/* ── Sintetik baza: RPC/view nomi bo'yicha javob. Tannarx maydonlari ataylab qo'shilgan — javobga chiqmasligi kerak. ── */
const SIR = { tannarx: 987654, marja: 876543, ustama_foiz: 765432, narx_usd: 654321, usd_kurs: 543210 };
const BAZA: Record<string, unknown> = {
  t2_zayavka_royxat: [{ id: 1, status: 'approved', required_date: '2026-12-01', ...SIR }, { id: 2, status: 'ordered', required_date: null }, { id: 3, status: 'closed', required_date: '2026-12-01' }],
  t2_obyekt_jami: [{ id: 1, nom: 'A', narxsiz: 4, ...SIR }, { id: 2, nom: 'B', narxsiz: 0 }],
  t2_bux_tolov_muddat_v1: { ok: true, muddatsiz_soni: 0, hafta_summa: 1200, royxat: [{ hafta: true, ...SIR }] },
  t2_akt_reestr_kompaniya_v1: { ok: true, qatorlar: [{ oy: '2026-12-01', holat: 'tasdiqlangan', ...SIR }, { oy: '2026-12-01', holat: 'qoralama' }, { oy: '2026-11-01', holat: 'tasdiqlangan' }] },
  t2_hr_xodimlar_v1: { ok: true, xodimlar: [{ kadr_id: 1, hr_bor: true, grafik: 6, ...SIR }, { kadr_id: 2, hr_bor: true, grafik: 6 }, { kadr_id: 3, hr_bor: true, grafik: 6 }] },
  t2_hr_oy_v1: { ok: true, kunlar: [{ sana: '2026-12-27', tur5: 'dam', tur6: 'ish' }], tabel: [{ kadr_id: 1, kunlar: { 27: 'K' } }, { kadr_id: 2, kunlar: { 27: 'N' } }] },
  t2_nazorat_uy_v1: { ok: true, obyektlar: [], jami: { pred_ochiq: 3, pred_kechikkan: 1, pred_qayta_tekshiruv: 0 } },
  t2_zakazchik_bugun_v1: {
    ok: true, kutayotgan: { taqdim: { f2: 2 }, tolov_xabar_kutilmoqda: 1 },
    obyektlar: [{ obyekt_id: 1, shartnoma_id: 5, shartnoma_raqam: 'BP-1', obyekt_nom: 'Amfiteatr', qarz: 600, f3: { summa: 900 }, tolangan: { summa: 300 }, ...SIR }, { obyekt_id: 2, shartnoma_id: 5, shartnoma_raqam: 'BP-1', qarz: 600, f3: { summa: 900 }, tolangan: { summa: 300 } }],
  },
  t2_sub_qamrov_royxat_v1: { ok: true, qamrovlar: [{ id: 1, tomon: 'sp', mening_navbatim: true, ...SIR }, { id: 2, tomon: 'bp', mening_navbatim: true }] },
  t2_sub_tolov_holati_v1: { ok: true, aktlar: [1, 2].map((id) => ({ akt_id: id, ruxsat: true, shartnoma_id: 4, shartnoma_qabul_qqs_siz: 1000, qqs_foiz: 12, tolangan: 120, ...SIR })) },
  t2_loyihachi_bugun_v1: { ok: true, savol_menga: 2, savol_kechikkan: 1, qaror_kutmoqda: 4, ...SIR },
  t2_lab_ish_v1: { ok: true, namunalar: [{ quyish_sana: '2026-12-01', sinov7_id: 1, sinov28_id: null, oraliq: null, ...SIR }] },
  t2_buyurtmalar_v1: { ok: true, keyingi_id: null, qatorlar: [{ id: 1, holat: 'tayyor', ...SIR }, { id: 2, holat: 'yuborildi' }, { id: 3, holat: 'bekor' }] },
  t2_yet_tolov_holati_v1: { ok: true, qatorlar: [{ buyurtma_id: 1, xaridor_kompaniya_id: 3, shartnoma_id: 2, qarz_qqs_bilan: 500, tolov_holati: 'qisman', ...SIR }, { buyurtma_id: 2, xaridor_kompaniya_id: 3, shartnoma_id: 2, qarz_qqs_bilan: 500, tolov_holati: 'tolanmagan' }] },
  t2_yb_p2_reys_v1: { ok: true, bronlar: [{ yetkazildi_vaqt: null, ...SIR }, { yetkazildi_vaqt: '2026-12-20' }] },
  t2_bux_osv_v1: { ok: true, qatorlar: [{ kod: '5010', yopilish: 100 }, { kod: '6710', yopilish: -40 }] },
  t2_bux_kontragent_v1: { ok: true, qatorlar: [{ kontragent_id: 1, kontragent: 'T', inn: null, kod: '6010', yopilish: -60 }] },
};
const PANEL = { ok: true, natija: { ok: true, kartalar: { debitor: { qiymat: 700, hujjatlangan: 1000, tolangan: 300 }, bajarildi: { davr: { qqs_bilan: 560 } } }, shartnomalar: [], diqqat: [{ kod: 'tolov_kechikkan', obyekt_id: null, nom: 'A obyekt', summa_tasir: 5, soni: null }] } };

/* Ombor va kesh shlyuzlari o'z testlariga ega — bu yerda ular so'rov darajasida almashtiriladi. */
const gate = vi.hoisted(() => vi.fn());
vi.mock('../api/kesh', () => ({ onRequestPost: (ctx: { request: Request }) => gate('kesh', ctx.request) }));
vi.mock('../api/ombor-buyruq', () => ({ onRequestPost: (ctx: { request: Request }) => gate('ombor-buyruq', ctx.request) }));

const rpclar: Array<{ nom: string; arg: Record<string, string> }> = [];
const gateTanalar: Tana[] = [];

beforeEach(() => {
  rpclar.length = 0; gateTanalar.length = 0;
  gate.mockImplementation(async (api: string, request: Request) => {
    const b = await request.json() as Tana;
    gateTanalar.push(b);
    if (api === 'kesh') return Response.json(PANEL);
    if (b.amal === 'kontekst') return Response.json({ ok: true, omborlar: [{ id: 8, kompaniya_id: 17, nomi: 'Markaz' }, { id: 9, kompaniya_id: 99, nomi: 'Begona' }] });
    return Response.json({ ok: true, jami: { kirim_soni: 1 }, qatorlar: [{ sana: '2026-12-27', nomi: 'Sinov sement', birligi: 't', obyomi: 5, narx: 800, kontragent: 'Ta’minot', ...SIR }] });
  });
  vi.stubGlobal('fetch', vi.fn(async (kirish: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(kirish instanceof Request ? kirish.url : kirish));
    const nom = url.pathname.split('/').pop()!;
    const arg = init?.body ? JSON.parse(String(init.body)) as Record<string, string> : Object.fromEntries(url.searchParams);
    rpclar.push({ nom, arg });
    if (!(nom in BAZA)) return Response.json([]);
    const j = BAZA[nom];
    /* Jadval o'qishi: PostgREST kabi offset bo'yicha sahifalanadi. */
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

/** [niyat, o'zbekcha, ruscha, inglizcha, kutilgan matn, sahifa, o'qiladigan RPC'lar] */
const HOLAT: Array<[RolTur, string, string, string, string, string, string[]]> = [
  ['zayavka', 'ochiq zayavkalar qancha?', 'сколько открытых заявок?', 'how many open requests?', '**2** ta, muddati o‘tgani: **1**', '/admin/xarid', ['t2_zayavka_royxat']],
  ['narx', 'sementning oxirgi narxi qancha?', 'последняя цена цемента?', 'what is the last price of cement?', 'Oxirgi narx', '/admin/logistika', []],
  ['kirimBugun', 'bugun omborga nima keldi?', 'что сегодня пришло на склад?', 'what arrived today?', '**1** ta yozuv', '/admin/logistika', []],
  ['muddat', 'shu haftada qaysi to‘lovlar bor?', 'какие платежи на этой неделе?', 'what payments are due this week?', '1 ta hujjat', '/admin/buxgalteriya?tab=hisobkitob', ['t2_bux_tolov_muddat_v1']],
  ['f2akt', 'bu oy F-2 aktlari tayyormi?', 'какие акты Ф-2 готовы в этом месяце?', 'which F-2 acts are approved this month?', 'tasdiqlangani **1** ta, tasdiqlanmagani **1**', '/admin/f2-reestr', ['t2_akt_reestr_kompaniya_v1']],
  ['narxsiz', 'narxsiz qatorlar nechta?', 'сколько строк без цены?', 'how many unpriced rows?', '**4** ta, **1** ta obyektda', '/admin/smeta-narxlash', ['t2_obyekt_jami']],
  ['davomat', 'bugun kim kelmadi?', 'кто сегодня не вышел?', 'who is absent today?', 'Bugun kelgan: **1**, kelmagan yoki ta’tilda: **1**, tabelda belgilanmagan: **1**', '/admin/hr', ['t2_hr_xodimlar_v1', 't2_hr_oy_v1']],
  ['tort', 'to‘rt raqam qanday?', 'какие четыре цифры?', 'what are the four numbers?', 'menga qarz: **', '/admin/dashboard', ['t2_bux_osv_v1', 't2_bux_kontragent_v1']],
  ['xavf', 'asosiy xavflar qaysi?', 'какие главные риски?', 'what are the top risks?', 'A obyekt', '/admin/qarzdorlik', []],
  ['tasdiq', 'tasdiqimni nima kutyapti?', 'что ждет моего согласования?', 'what is awaiting my approval?', 'hujjat: **2** ta, to‘lov xabari: **1**', '/admin/zakazchik', ['t2_zakazchik_bugun_v1']],
  ['qabulTolov', 'qabul qilingan va to‘langan qancha?', 'сколько принято и оплачено?', 'how much is accepted and paid?', 'Qabul qilingan (F-3)', '/admin/zakazchik', ['t2_zakazchik_bugun_v1']],
  ['predpisaniya', 'ochiq predpisaniyalar qancha?', 'сколько открытых предписаний?', 'how many open prescriptions?', '**3** ta, muddati o‘tgani: **1**', '/admin/nazorat', ['t2_nazorat_uy_v1']],
  ['rfi', 'javobsiz RFI qancha?', 'сколько RFI без ответа?', 'how many unanswered RFI?', '**2** ta, muddati o‘tgani: **1** ta; tasdiq kutayotgan reviziya: **4**', '/admin/loyihachi', ['t2_loyihachi_bugun_v1']],
  ['namuna', 'shu haftada qaysi namunalar sinaladi?', 'какие образцы на этой неделе?', 'which samples are due this week?', 'kechikkani **', '/admin/laboratoriya', ['t2_lab_ish_v1']],
  ['jonatish', 'jo‘natiladigan buyurtmalar qancha?', 'сколько заказов отгрузить?', 'how many orders to ship?', '**1** ta, javobingizni kutayotgani: **1**', '/admin/yetkazuvchi', ['t2_buyurtmalar_v1']],
  ['yetTolov', 'to‘lanmagan buyurtmalar qancha?', 'сколько неоплаченных заказов?', 'how many unpaid orders?', '**2** ta', '/admin/yetkazuvchi', ['t2_yet_tolov_holati_v1']],
  ['subTaklif', 'javob kutayotgan takliflar qancha?', 'сколько предложений ждут ответа?', 'how many offers are waiting?', '**1** ta', '/admin/subpudratchi', ['t2_sub_qamrov_royxat_v1']],
  ['subQarz', 'subpudrat bo‘yicha menga qancha qarz?', 'какой долг мне по субподряду?', 'how much am I owed for subcontract?', '**1', '/admin/subpudratchi', ['t2_sub_tolov_holati_v1']],
  ['reys', 'bugungi reyslar qancha?', 'сколько рейсов сегодня?', 'how many trips today?', '**1** ta', '/admin/yuk-reys', ['t2_yb_p2_reys_v1']],
  ['shartnoma', 'shartnomam bormi?', 'какие договоры есть?', 'what contracts do we have?', 'BP-1', '/admin/zakazchik', ['t2_zakazchik_bugun_v1']],
  ['pudratchiQarz', 'pudratchiga qancha qarzim bor?', 'какой долг подрядчику?', 'how much do we owe the contractor?', 'BP-1', '/admin/zakazchik', ['t2_zakazchik_bugun_v1']],
];

describe('tanish: uz / ru / en', () => {
  it('har niyat jadvalda bor', () => expect(HOLAT.map((h) => h[0]).sort()).toEqual([...ROL_TURLAR].sort()));
  it.each(HOLAT)('%s', (tur, uz, ru, en) => {
    for (const s of [uz, ru, en]) expect(tezSavolTani(s)?.tur, s).toBe(tur);
  });
  it.each([
    'Yevropa 1 obyektida ochiq zayavkalar qancha?', 'o‘tgan oy F-2 aktlari tayyormi?', 'zayavka yarat', 'zayavka ber', 'sement narxi qancha',
    'nega predpisaniyalar ko‘paydi?', 'Alfa buyurtmalari to‘lanmaganmi?', 'bugun kirim yoz', 'reys yarat', 'salom', 'smetani narxlab ber',
    'kecha kim kelmadi?', 'RFI nima degani va uni qanday yozaman?',
  ])('tanilmaydi (mavjud oqimga o‘tadi): %s', (s) => expect(tezSavolTani(s)).toBeNull());
});

describe('server yo‘li: javob, havola, tokensiz', () => {
  it.each(HOLAT)('%s', async (_tur, uz, _ru, _en, matn, yol, nomlar) => {
    const { body } = await run(uz);
    expect(body).toMatchObject({ ok: true, model: 'tez-savol', dalil: { yol } });
    expect(body.javob).toContain(matn);
    expect(body.javob).toContain('token sarflanmadi');
    for (const n of nomlar) expect(rpclar.map((r) => r.nom)).toContain(n);
    expect(ai).not.toHaveBeenCalled();
  });

  it('shartnoma bo‘yicha qarz ikki marta qo‘shilmaydi', async () => {
    expect((await run('to‘lanmagan buyurtmalar qancha?')).body.javob).toMatch(/: \*\*500\D/);
    expect((await run('qabul qilingan va to‘langan qancha?')).body.javob).toMatch(/\*\*900\D/);
    /* 2 akt, bitta shartnoma: 1000*1.12 − 120 = 1000 */
    expect((await run('subpudrat bo‘yicha menga qancha qarz?')).body.javob).toMatch(/\*\*1\s?000\D/);
  });

  /* Chegara (qoida 16): har shlyuz {ok:true} qaytarsa — niyat son chiqarmaydi. */
  it.each(HOLAT)('%s: faqat {ok:true} javobdan son chiqarilmaydi', async (tur) => {
    const ok = async () => ({ ok: true as const });
    const manba = { oqi: ok, buxOsvOl: ok, buxKontragentOl: ok, rahbarPanelOl: async () => ({ ok: true as const, natija: {} }) } as unknown as TezManba;
    const r = await rolHisobla({ tur, material: 'sement' }, { kompaniyaId: 17, bugun: '2026-12-27' }, manba, t);
    expect(r, JSON.stringify(r)).toHaveProperty('sabab');
  });

  it.each(HOLAT)('%s: tenant — faqat so‘ralgan kompaniya va sessiya aktori', async (tur, uz) => {
    await run(uz);
    for (const r of rpclar) {
      if (r.arg.p_kompaniya_id != null) expect(Number(r.arg.p_kompaniya_id), r.nom).toBe(17);
      if (r.arg.p_actor_id != null) expect(Number(r.arg.p_actor_id), r.nom).toBe(7);
      if (r.arg.kompaniya_id != null) expect(r.arg.kompaniya_id, r.nom).toContain('17');
    }
    for (const b of gateTanalar) {
      if (b.kompaniya_id != null) expect(b.kompaniya_id).toBe(17);
      if (b.sklad_id != null) expect(b.sklad_id).toBe(8);
    }
    expect(rpclar.length + gateTanalar.length, tur).toBeGreaterThan(0);
  });

  it.each(HOLAT)('%s: begona kompaniya — 403, hech narsa o‘qilmaydi', async (_tur, uz) => {
    const r = await run(uz, 99);
    expect(r.status).toBe(403);
    expect(rpclar).toHaveLength(0);
    expect(gateTanalar).toHaveLength(0);
  });

  it.each(HOLAT)('%s: tannarx, ustama va USD javobga chiqmaydi', async (_tur, uz) => {
    const javob = (await run(uz)).body.javob!.replace(/[\s\u00a0]/g, '');
    for (const v of Object.values(SIR)) expect(javob).not.toContain(String(v));
    expect(javob).not.toMatch(/USD|\$|tannarx|marja|ustama/i);
  });
});

/* Jonli sinov topilmasi (r5-buyurtmachi): o'z obyekti 0, bitta ulashilgan obyekt. */
describe('tomon kompaniyasi: o‘z obyekti yo‘q, bitta ulashilgan', () => {
  const ulashilgan = [{ obyekt_id: 4, obyekt_nom: 'Amfiteatr' }];
  beforeEach(() => { BAZA.t2_obyekt_jami = []; BAZA.t2_zakazchik_obyektlar_v2 = ulashilgan; });
  const asl = BAZA.t2_obyekt_jami;
  afterEach(() => { BAZA.t2_obyekt_jami = asl; delete BAZA.t2_zakazchik_obyektlar_v2; });

  it('obyektlar soni 1, «sizga ulashilgan»', async () => {
    const { body } = await run('menda nechta obyekt bor?');
    expect(body.javob).toContain('**1**');
    expect(body.javob).toContain('sizga ulashilgan: 1');
  });
  it('shartnoma va pudratchi qarzi topiladi', async () => {
    expect((await run('shartnomam bormi?')).body.javob).toContain('BP-1');
    for (const s of ['pudratchiga qancha qarzim bor?', 'men qancha qarzman?']) {
      const j = (await run(s)).body.javob!;
      expect(j).toContain('BP-1');
      expect(j).toMatch(/\*\*600\D/);
    }
  });
  it.each(['buyurtmachi qarzi qancha', 'bu oy F-2 qancha?', 'bu oy F-2 aktlari tayyormi?', 'narxsiz qatorlar nechta?', 'asosiy xavflar qaysi?', 'to‘rt raqam qanday?'])(
    '«%s» — o‘z ma’lumotidan 0 chiqarilmaydi', async (s) => {
      const j = (await run(s)).body.javob!;
      expect(j).toContain('javob bera olmayman');
      expect(j).not.toContain('**');
    });
  it('ulashilgan ro‘yxat o‘qilmasa — 0 emas, javob bera olmayman', async () => {
    BAZA.t2_zakazchik_obyektlar_v2 = { ok: false, code: 'RUXSAT_YOQ' };
    const j = (await run('nechta obyekt bor?')).body.javob!;
    expect(j).toContain('javob bera olmayman');
    expect(j).not.toContain('**0**');
  });
  it('tenant: faqat so‘ralgan kompaniya; begona — 403', async () => {
    await run('menda nechta obyekt bor?');
    await run('shartnomam bormi?');
    for (const r of rpclar) if (r.arg.p_kompaniya_id != null) expect(Number(r.arg.p_kompaniya_id)).toBe(17);
    rpclar.length = 0;
    expect((await run('shartnomam bormi?', 99)).status).toBe(403);
    expect(rpclar).toHaveLength(0);
  });
});

describe('«Keyingi qadam»', () => {
  const manba = (j: Tana | null): TezManba => ({ oqi: async () => j } as unknown as TezManba);
  const k = { kompaniyaId: 17, bugun: '2026-12-27' };
  it('ish bo‘lsa — bitta qator, ish yoki ma’lumot bo‘lmasa — hech narsa', async () => {
    expect(await keyingiQadamOl('dispetcher', k, manba({ ok: true, bronlar: [{}] }), t)).toMatchObject({ yol: '/admin/yuk-reys' });
    expect(await keyingiQadamOl('dispetcher', k, manba({ ok: true, bronlar: [] }), t)).toBeNull();
    expect(await keyingiQadamOl('dispetcher', k, manba({ ok: true }), t)).toBeNull();
    expect(await keyingiQadamOl('dispetcher', k, manba(null), t)).toBeNull();
    expect(await keyingiQadamOl('noma', k, manba(null), t)).toBeNull();
  });
});

describe('migratsiyaga mahkamlash', () => {
  const PAPKA = resolve(__dirname, '../../../supabase/migrations');
  let sql = '';
  let fayllar: string[] = [];
  beforeAll(() => { fayllar = readdirSync(PAPKA).filter((f) => f.endsWith('.sql') && !/rollback/i.test(f)).sort().map((f) => readFileSync(resolve(PAPKA, f), 'utf8')); sql = fayllar.join('\n'); });
  /** Funksiyaning eng oxirgi ta'rifi: parametrlar va tanasi. */
  const funksiya = (nom: string) => {
    const re = new RegExp(`create (?:or replace )?function\\s+(?:public\\.)?${nom}\\s*\\(`, 'gi');
    for (let i = fayllar.length - 1; i >= 0; i--) {
      const m = [...fayllar[i].matchAll(re)].pop();
      if (m) return fayllar[i].slice(m.index);
    }
    throw new Error(`migratsiyada yo‘q: ${nom}`);
  };

  it('har RPC argumenti funksiya imzosida bor', async () => {
    const korilgan = new Map<string, Set<string>>();
    for (const h of HOLAT) {
      rpclar.length = 0;
      await run(h[1]);
      for (const r of rpclar) if (h[6].includes(r.nom) && r.nom.endsWith('_v1')) korilgan.set(r.nom, new Set([...(korilgan.get(r.nom) ?? []), ...Object.keys(r.arg)]));
    }
    expect(korilgan.size).toBeGreaterThan(10);
    for (const [nom, args] of korilgan) {
      const bosh_ = funksiya(nom).split(/\breturns\b/i)[0];
      for (const a of args) expect(bosh_, `${nom}(${a})`).toMatch(new RegExp(`\\b${a}\\b`));
    }
  });

  it.each<[string, string[]]>([
    ['t2_bux_tolov_muddat_v1', ['royxat', 'hafta', 'hafta_summa', 'muddatsiz_soni']],
    ['t2_akt_reestr_kompaniya_v1', ['qatorlar', 'oy', 'holat']],
    ['t2_hr_xodimlar_v1', ['xodimlar', 'kadr_id', 'hr_bor', 'grafik']],
    ['t2_hr_oy_v1', ['tabel', 'kunlar', 'kadr_id', 'sana', 'tur5', 'tur6']],
    ['t2_nazorat_uy_v1', ['jami', 'pred_ochiq', 'pred_kechikkan', 'pred_qayta_tekshiruv']],
    ['t2_zakazchik_obyektlar_v2', ['obyekt_id', 'obyekt_nom']],
    ['t2_zakazchik_bugun_v1', ['shartnoma_raqam', 'qarz', 'kutayotgan', 'taqdim', 'tolov_xabar_kutilmoqda', 'obyektlar', 'shartnoma_id', 'f3', 'tolangan', 'summa']],
    ['t2_sub_qamrov_royxat_v1', ['qamrovlar', 'tomon', 'mening_navbatim']],
    ['t2_sub_tolov_holati_v1', ['aktlar', 'ruxsat', 'shartnoma_id', 'shartnoma_qabul_qqs_siz', 'qqs_foiz', 'tolangan']],
    ['t2_loyihachi_bugun_v1', ['savol_menga', 'savol_kechikkan', 'qaror_kutmoqda']],
    ['t2_lab_ish_v1', ['namunalar', 'quyish_sana', 'sinov7_id', 'sinov28_id', 'oraliq']],
    ['t2_buyurtmalar_v1', ['qatorlar', 'holat', 'keyingi_id']],
    ['t2_yet_tolov_holati_v1', ['qatorlar', 'xaridor_kompaniya_id', 'shartnoma_id', 'qarz_qqs_bilan', 'tolov_holati']],
    ['t2_yb_p2_reys_v1', ['bronlar', 'yetkazildi_vaqt']],
  ])('%s o‘qiladigan maydonlarni qaytaradi', (nom, maydonlar) => {
    /* O'ramli funksiyalar: maydonlar oldingi ta'rif yoki view ichida. */
    const ta = (f: string) => funksiya(f).split(/\n\s*(?:create|grant|revoke)\s/i)[0];
    const bolaklar = (re: RegExp) => sql.split(re).slice(1).map((x) => x.slice(0, 6000)).join('\n');
    const qoshimcha = nom === 't2_sub_tolov_holati_v1' ? bolaklar(/function\s+(?:public\.)?t2_sub_tolov_holati_v1\s*\(/i)
      : nom === 't2_akt_reestr_kompaniya_v1' ? bolaklar(/view\s+(?:public\.)?t2_akt_reestr\b/i) : '';
    const tana = `${ta(nom)}\n${qoshimcha}`;
    for (const m of maydonlar) expect(tana, `${nom}.${m}`).toMatch(new RegExp(`\\b${m}\\b`));
  });

  it('view ustunlari bor', () => {
    for (const [view, ustunlar] of [['t2_zayavka_royxat', ['id', 'status', 'required_date', 'kompaniya_id']], ['t2_obyekt_jami', ['id', 'nom', 'narxsiz', 'kompaniya_id']]] as const) {
      const i = sql.toLowerCase().lastIndexOf(`view public.${view}`);
      expect(i, view).toBeGreaterThan(-1);
      const tana = sql.slice(i, i + 6000);
      for (const u of ustunlar) expect(tana, `${view}.${u}`).toMatch(new RegExp(`\\b${u}\\b`));
    }
  });
});
