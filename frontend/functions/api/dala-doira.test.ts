// @vitest-environment node
/**
 * DALA ODAMI (usta, brigadir) shlyuzda, HAQIQIY rol ruxsatlari bilan (ROLE_PERMISSIONS), middleware + handler birga:
 * o'z obyektini va hajmni ko'radi; boshqa obyekt, boshqa kompaniya, pul, kompaniya hujjati, o'z faktini tasdiqlash va odam biriktirish - rad.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequest as middleware } from './_middleware';
import { onRequestPost as sb } from './sb';
import { onRequestPost as sbYoz } from './sb-yoz';
import { onRequestGet as hujjatOl } from './hujjat-ol';
import { onRequestGet as hujjatRoyxat } from './hujjat-royxat';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vebKeshTozala } from '../_shared/veb-seans';
import { pulUstuni } from '../_shared/dala-doira';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

const KEY = 'k'.repeat(32), MEN = 7;
let azolik: Record<number, string>; let biriktirilgan: number[] | null; let sorovlar: URL[]; let rpclar: { nom: string; args: Record<string, unknown> }[];
const OBYEKT: Record<number, number> = { 21: 8, 22: 8, 31: 9 };
const HUJJAT = [{ id: 50, actor_id: MEN, obyekt_id: 21, document_type: 'hujjat' }, { id: 51, actor_id: 3, obyekt_id: 21, document_type: 'foto_dalil' },
  { id: 52, actor_id: 3, obyekt_id: 22, document_type: 'foto_dalil' }, { id: 53, actor_id: 3, obyekt_id: 21, document_type: 'smeta_lrv' }, { id: 54, actor_id: 3, obyekt_id: null, document_type: 'shartnoma' }];

beforeEach(() => {
  azolik = { 8: 'usta' }; biriktirilgan = [21]; sorovlar = []; rpclar = [];
  vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const u = new URL(String(raw)); sorovlar.push(u);
    const nom = u.pathname.split('/rpc/')[1];
    if (nom) rpclar.push({ nom, args: init?.body ? JSON.parse(String(init.body)) : {} });
    if (nom === 't2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
      context_kompaniyalar: Object.entries(azolik).map(([k, r]) => ({ kompaniya_id: Number(k), effective_role: r, permissions: ROLE_PERMISSIONS[r as keyof typeof ROLE_PERMISSIONS] })) });
    if (nom === 't2_document_canonical_get_v1') return Response.json({ ok: true, kompaniya_id: 8, r2_key: 'k', mime_type: 'image/jpeg', original_filename: 'a.jpg' });
    if (nom === 't2_document_registry_v1') return Response.json({ ok: true, documents: HUJJAT.map((h) => ({ id: String(h.id), filename: `h${h.id}` })), health: [{ x: 1 }], jami: HUJJAT.length });
    if (nom === 't2_hr_taqsim_ol_v1') return Response.json({ ok: true, hammasi: false, taqsimlar: [{ naryad_id: 9, raqam: 'N-1', oy: '2026-12', qatorlar: [{ kadr_id: 3, summa: 500 }] }] });
    if (nom && /hujjat_ol_v1|fayl_ol_v1/.test(nom)) return Response.json({ ok: false, code: 'DOCUMENT_FORBIDDEN' });
    if (nom) return Response.json({ ok: true, id: 1 });
    if (Number(u.searchParams.get('offset') ?? 0) > 0) return Response.json([]);
    if (u.pathname.endsWith('/t2_obyekt_foydalanuvchi_ruxsat')) return biriktirilgan ? Response.json(biriktirilgan.map((obyekt_id) => ({ obyekt_id }))) : new Response('x', { status: 500 });
    if (u.pathname.endsWith('/t2_document_registry')) {
      const idlar = /^in\.\((.*)\)$/.exec(u.searchParams.get('id') ?? '')?.[1].split(',').map(Number) ?? [];
      return Response.json(HUJJAT.filter((h) => idlar.includes(h.id)));
    }
    if (u.pathname.endsWith('/t2_obyekt') && /kompaniya_id/.test(u.searchParams.get('select') ?? '')) {
      return Response.json((u.searchParams.get('id')!.match(/\d+/g) ?? []).map((x) => ({ id: Number(x), kompaniya_id: OBYEKT[Number(x)] })));
    }
    if (u.pathname.endsWith('/t2_obyekt_jami')) return Response.json([{ id: 21, nom: 'A blok', kompaniya_id: 8, ish: 4, jami: 999, narxsiz: 2, chel: 1, mash: 2, mat: 3, ob: 4 }]);
    if (u.pathname.endsWith('/t2_shartnoma')) return Response.json([{ id: 5, kompaniya_id: 8, raqam: '01', nom: 'Shartnoma', summa: 5000, summa_bez_nds: 4000 }]);
    return Response.json([{ id: 1, kompaniya_id: 8 }, { id: 3, kompaniya_id: 8 }, { id: 5, kompaniya_id: 8 }, { id: 50, kompaniya_id: 8 }]);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala(); });

async function chaqir(api: string, h: (c: never) => unknown, init: RequestInit, query = '') {
  const cookie = 'sess=' + await imzola({ rol: 'prorab', foydalanuvchi_id: MEN }, KEY);
  const request = new Request(`https://site.test/api/${api}${query}`, { ...init, headers: { ...(init.headers as Record<string, string>), Cookie: cookie } });
  const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: KEY, GAS_URL: 'https://synthetic.invalid', GAS_TOKEN: 's',
    R2_CANONICAL: { get: vi.fn(async () => ({ body: 'rasm' })), put: vi.fn(), head: vi.fn(), delete: vi.fn() } as unknown as R2Bucket };
  const ctx = { request, env, data: {}, waitUntil: vi.fn() } as Record<string, unknown>;
  ctx.next = () => h(ctx as never);
  const res = await middleware(ctx as never) as Response;
  const matn = await res.text();
  let json: Record<string, any> = {}; try { json = JSON.parse(matn); } catch { /* rasm */ }
  return { status: res.status, json, matn };
}
const post = (b: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
const oqi = (b: Record<string, unknown>) => chaqir('sb', sb as never, post(b));
const yoz = (b: Record<string, unknown>) => chaqir('sb-yoz', sbYoz as never, post(b));
const jadvalSorovi = (j: string) => sorovlar.find((u) => u.pathname.endsWith('/rest/v1/' + j) && u.searchParams.get('select') !== 'kompaniya_id');
const ishRpc = () => rpclar.filter((r) => !['t2_men_v1', 't2_veb_seans_holat_v1', 't2_modul_holat_v1'].includes(r.nom));
const YOPIQ_JAMI = { jami: null, chel: null, mash: null, mat: null, ob: null, narxsiz: 2, pul_yashirin: true };
const RO = { jadval: 't2_obyekt_jami', filtr: 'kompaniya_id=eq.8', tartib: 'nom.asc' };
const ISH = (o: number) => ({ jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${o}&tur=eq.bl`, tartib: 'qator_id.asc' });
const OP = '11111111-2222-4333-8444-555555555555';

describe.each(['usta', 'brigadir'])('%s', (rol) => {
  beforeEach(() => { azolik = { 8: rol }; });

  it('obyektlar: faqat biriktirilgani so\'raladi, smeta jamlari qaytmaydi', async () => {
    const { status, json } = await oqi(RO);
    expect(status).toBe(200);
    expect(jadvalSorovi('t2_obyekt_jami')!.searchParams.get('id')).toBe('in.(21)');
    expect(json.qatorlar).toEqual([{ id: 21, nom: 'A blok', kompaniya_id: 8, ish: 4, ...YOPIQ_JAMI }]); // null + belgi: ekran «yopiq» deydi
  });
  it('biriktirilmagan: obyekt ro\'yxati bo\'sh so\'raladi (hammasi emas)', async () => {
    biriktirilgan = [];
    await oqi(RO);
    expect(jadvalSorovi('t2_obyekt_jami')!.searchParams.get('id')).toBe('in.(0)');
  });
  it('biriktirish o\'qilmasa - 503, «hamma obyekt» emas', async () => {
    biriktirilgan = null;
    expect((await oqi(RO)).status).toBe(503);
    expect(jadvalSorovi('t2_obyekt_jami')).toBeUndefined();
  });
  it('o\'z obyekti ishlari ochiq, boshqa obyekt va boshqa kompaniya - rad', async () => {
    expect((await oqi(ISH(21))).status).toBe(200);
    const boshqa = await oqi(ISH(22));
    expect([boshqa.status, boshqa.json.code]).toEqual([403, 'OBYEKT_BIRIKTIRILMAGAN']);
    expect((await oqi(ISH(31))).status).toBe(403);
    expect(new Set(sorovlar.filter((u) => u.pathname.endsWith('/t2_qator_holat')).map((u) => u.searchParams.get('obyekt_id')))).toEqual(new Set(['eq.21']));
  });
  it('yuborilgan hajmlar - faqat o\'z obyektlari', async () => {
    await oqi({ jadval: 't2_usta_fakt_qoralama', filtr: 'kompaniya_id=eq.8' });
    expect(jadvalSorovi('t2_usta_fakt_qoralama')!.searchParams.get('obyekt_id')).toBe('in.(21)');
  });
  it('shartnoma nomi qoladi, summasi yo\'q; pul bo\'yicha filtr va tartib - rad', async () => {
    expect((await oqi({ jadval: 't2_shartnoma', filtr: 'kompaniya_id=eq.8' })).json.qatorlar).toEqual([{ id: 5, kompaniya_id: 8, raqam: '01', nom: 'Shartnoma', summa_bez_nds: null, pul_yashirin: true }]);
    for (const b of [{ jadval: 't2_shartnoma', filtr: 'kompaniya_id=eq.8&summa=gt.100' }, { ...RO, tartib: 'jami.desc' }, { ...RO, filtr: 'kompaniya_id=eq.8&mat=gt.1' }]) expect((await oqi(b)).status).toBe(403);
  });
  it.each(['t2_audit_reestr', 't2_korzinka', 't2_ozgarish'])('%s - rad', async (jadval) => { expect((await oqi({ jadval, filtr: 'kompaniya_id=eq.8' })).status).toBe(403); expect(jadvalSorovi(jadval)).toBeUndefined(); });
  it.each<Record<string, unknown>>([{ soro: 'ai_umumiy', kompaniya_id: 8 }, { soro: 'ai_kontekst', obyekt_id: 21 }, { soro: 'mindmap_grafi', kompaniya_id: 8 }, { soro: 'shartnoma_svod_v1', kompaniya_id: 8 }, { soro: 'qarz_svod_v1', kompaniya_id: 8 }])('%o - rad', async (b) => {
    expect((await oqi(b)).status).toBe(403); expect(ishRpc()).toEqual([]);
  });

  it('o\'zi yuklagan va obyektidagi ish surati ochiladi; boshqa obyekt surati, smeta, shartnoma - rad', async () => {
    const ol = (id: number) => chaqir('hujjat-ol', hujjatOl as never, { method: 'GET' }, `?id=${id}&korish=1`);
    for (const id of [50, 51]) { const r = await ol(id); expect([id, r.status, r.matn]).toEqual([id, 200, 'rasm']); }
    for (const id of [52, 53, 54]) expect([id, (await ol(id)).status]).toEqual([id, 403]);
  });
  it('hujjatlar ro\'yxatida faqat o\'zi ocha oladiganlari', async () => {
    const { json } = await chaqir('hujjat-royxat', hujjatRoyxat as never, { method: 'GET' }, '?kompaniya_id=8');
    expect([json.documents.map((d: { id: string }) => d.id), json.jami, json.health]).toEqual([['50', '51'], 2, []]);
  });

  it('hajm va material so\'rovi o\'tadi (actor sessiyadan)', async () => {
    expect((await yoz({ amal: 'usta_fakt_qoralama_v1', kompaniya_id: 8, obyekt_id: 21, sana: '2026-12-30', qatorlar: [{ qator_id: 5, hajm: 2 }], foto_hujjat_id: 50, operation_id: OP, p_actor_id: 1 })).status).toBe(200);
    expect(rpclar.find((r) => r.nom === 't2_usta_fakt_qoralama_v1')!.args).toMatchObject({ p_actor_id: MEN, p_obyekt_id: 21, p_foto_hujjat_id: 50, p_operation_id: OP });
    expect((await yoz({ amal: 'usta_zayavka_v1', kompaniya_id: 8, obyekt_id: 21, nomi: 'Sement', miqdor: 2, operation_id: OP })).status).toBe(200);
  });
  it.each<[string, Record<string, unknown>]>([
    ['o\'z faktini tasdiqlash', { amal: 'usta_fakt_qaror_v1', kompaniya_id: 8, idlar: [1], qaror: 'tasdiqlangan', operation_id: OP }],
    ['to\'g\'ridan-to\'g\'ri fakt', { amal: 'fakt_yoz_v2', kompaniya_id: 8, obyekt_id: 21, sana: '2026-12-30', qatorlar: [{ qator_id: 5, hajm: 2 }], operation_id: OP }],
    ['odam biriktirish', { amal: 'mindmap_masul', kompaniya_id: 8, obyekt_id: 21, foydalanuvchi_id: 9, ruxsat: 'write', operation_id: OP }],
    ['so\'rovni tasdiqlash', { amal: 'zayavka_tasdiq_v1', kompaniya_id: 8, zayavka_id: 1, qaror: 'tasdiq', operation_id: OP }],
  ])('rad: %s', async (_n, b) => { expect((await yoz(b)).status).toBe(403); expect(ishRpc()).toEqual([]); });
});

it.each([['usta', 403], ['brigadir', 200]] as const)('tabel: %s -> %i', async (rol, kod) => {
  azolik = { 8: rol };
  expect((await yoz({ amal: 'hr_tabel_saqla_v1', kompaniya_id: 8, oy: '2026-12', qatorlar: [{ kadr_id: 3, kunlar: { 30: 'K' }, holat: 'qoralama' }], operation_id: OP })).status).toBe(kod);
});

it('tabel: ko\'ringan qiymat (kun_asos) bazaga yetadi, noto\'g\'risi rad; asossiz chaqiruv avvalgidek', async () => {
  azolik = { 8: 'brigadir' };
  const T = (qosh: Record<string, unknown>) => yoz({ amal: 'hr_tabel_saqla_v1', kompaniya_id: 8, oy: '2026-12', qatorlar: [{ kadr_id: 3, kunlar: { 30: 'K' }, holat: 'qoralama', ...qosh }], operation_id: OP });
  expect((await T({ kun_asos: { 30: ['', 'N'] }, begona: 1 })).status).toBe(200); expect((await T({})).status).toBe(200);
  expect(rpclar.filter((r) => r.nom === 't2_hr_tabel_saqla_v1').map((r) => (r.args.p_qatorlar as unknown[])[0])).toEqual([{ kadr_id: 3, kunlar: { 30: 'K' }, holat: 'qoralama', kun_asos: { 30: ['', 'N'] } }, { kadr_id: 3, kunlar: { 30: 'K' }, holat: 'qoralama' }]);
  for (const kun_asos of ['x', [], { 30: 'N' }, { 30: ['KK'] }, { a: [''] }, { 30: [1] }]) expect((await T({ kun_asos })).status).toBe(400);
});

it('kadr xodimi HR yozuvi: document.write so\'ralmaydi (hr.write yetarli), brigadir ish haqini tasdiqlay olmaydi', async () => {
  azolik = { 8: 'kadr' };
  expect((await yoz({ amal: 'hr_tabel_saqla_v1', kompaniya_id: 8, oy: '2026-12', qatorlar: [{ kadr_id: 3, kunlar: { 30: 'K' } }], operation_id: OP })).status).toBe(200);
  azolik = { 8: 'brigadir' }; vakolatKeshTozala();
  expect((await yoz({ amal: 'hr_oylik_v1', kompaniya_id: 8, oy: '2026-12', oylik_amal: 'tasdiqla', operation_id: OP })).status).toBe(403);
});

describe('boshqalarga ta\'sir qilmaydi', () => {
  it('prorab: hamma obyekt va smeta jami avvalgidek, biriktirish so\'ralmaydi', async () => {
    azolik = { 8: 'prorab' };
    expect((await oqi(RO)).json.qatorlar[0].jami).toBe(999);
    expect(sorovlar.some((u) => u.pathname.endsWith('/t2_obyekt_foydalanuvchi_ruxsat'))).toBe(false);
  });
  it('bir kompaniyada direktor, boshqasida usta: direktor kompaniyasi to\'liq, usta kompaniyasi - biriktirilgani', async () => {
    azolik = { 9: 'boss', 8: 'usta' };
    await oqi({ jadval: 't2_obyekt_jami', tartib: 'nom.asc' });
    expect(jadvalSorovi('t2_obyekt_jami')!.searchParams.get('or')).toBe('(kompaniya_id.in.(9),id.in.(21))');
  });
  it('omborchi: obyektlar hammasi, lekin smeta jami yo\'q', async () => {
    azolik = { 8: 'omborchi' };
    const { json } = await oqi(RO);
    expect(json.qatorlar).toEqual([{ id: 21, nom: 'A blok', kompaniya_id: 8, ish: 4, ...YOPIQ_JAMI }]);
    expect(jadvalSorovi('t2_obyekt_jami')!.searchParams.get('id')).toBeNull();
  });
  it('buxgalter: jami avvalgidek', async () => { azolik = { 8: 'bugalter' }; expect((await oqi(RO)).json.qatorlar[0].jami).toBe(999); });
});

it('pulUstuni: pul nomlari yopiq, hajm va ID nomlari ochiq', () => {
  for (const n of ['jami', 'summa', 'smeta_summa', 'summa_bez_nds', 'narx', 'narx_birlik', 'smeta_jami', 'byudjet', 'mat', 'chel']) expect([n, pulUstuni(n)]).toEqual([n, true]);
  for (const n of ['id', 'obyekt_id', 'mat_id', 'hajm', 'narxsiz', 'jami_natural', 'qator_soni', 'nom', 'sana', 'kompaniya_id', 'holat', 'material']) expect([n, pulUstuni(n)]).toEqual([n, false]);
});

describe('ombor yozuvi (aktorni bilmaydigan eski RPC): obyekt doirasi shlyuzda', () => {
  const KIRIM = (o: number) => ({ amal: 'skladga_yozish', kompaniya_id: 8, operatsiya: 'prixod', obyekt_id: o, nomi: 'Qum', birligi: 'm3', obyomi: 1, sana: '2026-12-31', operation_id: OP });
  const ketdimi = () => sorovlar.some((u) => u.pathname.endsWith('/t2_skladga_yozish'));
  it('omborchi A ga biriktirilgan: A ga yozadi, B ga rad va bazaga yozuv ketmaydi', async () => {
    azolik = { 8: 'omborchi' }; biriktirilgan = [21];
    expect((await yoz(KIRIM(21))).status).toBe(200); expect(ketdimi()).toBe(true);
    sorovlar.length = 0; const r = await yoz(KIRIM(22)); expect([r.status, r.json.code, ketdimi()]).toEqual([403, 'OBYEKT_DOIRA', false]);
  });
  it('biriktirilmagan omborchi avvalgidek hammasiga; biriktirishni o\'qib bo\'lmasa - 503', async () => {
    azolik = { 8: 'omborchi' }; biriktirilgan = [];
    expect((await yoz(KIRIM(22))).status).toBe(200);
    biriktirilgan = null; expect((await yoz(KIRIM(22))).status).toBe(503);
  });
});

describe('brigada ulushi (KTU)', () => {
  const TAQSIM = (x: Record<string, unknown> = {}) => ({ amal: 'maydon_naryad_taqsim_v1', kompaniya_id: 8, naryad_id: 1, kutilgan_versiya: 0, usul: 'ktu', asos: 'narx', jami: 500, qatorlar: [{ kadr_id: 3, ktu: 1, soat: null, summa: 500 }], operation_id: OP, p_actor_id: 99, ...x });
  it('ro\'yxat: prorab va buxgalterga ochiq (actor sessiyadan); usta, ishchi, kassir, kuzatuvchiga yopiq (o\'z ulushi «Mening oyligim»da)', async () => {
    for (const rol of ['prorab', 'bugalter']) { azolik = { 8: rol }; biriktirilgan = []; vakolatKeshTozala(); expect([rol, (await oqi({ soro: 'hr_taqsim_ol_v1', kompaniya_id: 8, oy: '2026-12', p_actor_id: 99 })).status]).toEqual([rol, 200]); }
    const u = sorovlar.find((x) => x.pathname.endsWith('/t2_hr_taqsim_ol_v1'))!; const a = rpclar.find((x) => x.nom === 't2_hr_taqsim_ol_v1')!.args;
    expect(String(u.searchParams.get('p_actor_id') ?? a.p_actor_id)).toBe(String(MEN));
    for (const rol of ['usta', 'ishchi', 'kassir', 'kuzatuvchi']) { azolik = { 8: rol }; vakolatKeshTozala(); expect([rol, (await oqi({ soro: 'hr_taqsim_ol_v1', kompaniya_id: 8 })).status]).toEqual([rol, 403]); }
  });
  it('yozuv: prorab o\'tadi (actor sessiyadan); usta, ishchi, kuzatuvchi rad; shakli buzuq - 400', async () => {
    azolik = { 8: 'prorab' }; expect((await yoz(TAQSIM())).status).toBe(200);
    expect(rpclar.find((r) => r.nom === 't2_maydon_naryad_taqsim_v1')!.args).toMatchObject({ p_actor_id: MEN, p_naryad_id: 1, p_jami: 500, p_kutilgan_versiya: 0 });
    for (const x of [{ jami: '500' }, { qatorlar: [] }, { kutilgan_versiya: -1 }, { operation_id: 'x' }]) expect([x, (await yoz(TAQSIM(x))).status]).toEqual([x, 400]);
    for (const rol of ['usta', 'ishchi', 'kuzatuvchi']) { azolik = { 8: rol }; vakolatKeshTozala(); expect([rol, (await yoz(TAQSIM())).status]).toEqual([rol, 403]); }
  });
});

describe('kunlik hisobot buyurtmachiga', () => {
  it('buyurtmachi o\'z kompaniyasi bilan o\'qiydi, begona obyekt raqami so\'ralmaydi; ishchiga yopiq', async () => {
    azolik = { 8: 'buyurtmachi' }; biriktirilgan = [];
    expect((await oqi({ soro: 'tomon_kunlik_hisobot_v1', kompaniya_id: 8, oy: '2026-12' })).status).toBe(200);
    expect(rpclar.some((r) => r.nom === 't2_tomon_kunlik_hisobot_v1')).toBe(true);
    for (const rol of ['ishchi', 'qorovul']) { azolik = { 8: rol }; vakolatKeshTozala(); expect([rol, (await oqi({ soro: 'tomon_kunlik_hisobot_v1', kompaniya_id: 8 })).status]).toEqual([rol, 403]); }
  });
  it('yuborish: prorab (actor sessiyadan); usta, buyurtmachi - rad', async () => {
    const Y = { amal: 'maydon_hisobot_yubor_v1', kompaniya_id: 8, hisobot_id: 1, operation_id: OP, p_actor_id: 99 };
    azolik = { 8: 'prorab' }; biriktirilgan = []; expect((await yoz(Y)).status).toBe(200); expect(rpclar.find((r) => r.nom === 't2_maydon_hisobot_yubor_v1')!.args).toEqual({ p_actor_id: MEN, p_kompaniya_id: 8, p_operation_id: OP, p_hisobot_id: 1 });
    expect((await yoz({ ...Y, hisobot_id: 'x' })).status).toBe(400);
    for (const rol of ['usta', 'buyurtmachi']) { azolik = { 8: rol }; vakolatKeshTozala(); expect([rol, (await yoz(Y)).status]).toEqual([rol, 403]); }
  });
});

describe('prorab o\'z obyektiga odam biriktiradi', () => {
  const B = { amal: 'maydon_odam_biriktir_v1', kompaniya_id: 8, obyekt_id: 21, foydalanuvchi_id: 9, biriktir: true, operation_id: OP, p_actor_id: 99 };
  it('prorab: actor sessiyadan, ro\'yxat ham; dala va idora rollari, begona kompaniya - rad', async () => {
    azolik = { 8: 'prorab' }; expect((await yoz(B)).status).toBe(200);
    expect(rpclar.find((r) => r.nom === 't2_obyekt_odam_biriktir_v1')!.args).toEqual({ p_actor_id: MEN, p_kompaniya_id: 8, p_operation_id: OP, p_obyekt_id: 21, p_foydalanuvchi_id: 9, p_biriktir: true });
    expect((await oqi({ soro: 'maydon_ol_v1', kompaniya_id: 8, bolim: 'obyekt_odamlar', filtr: { obyekt_id: 21 } })).status).toBe(200);
    rpclar = []; expect((await yoz({ ...B, kompaniya_id: 9, obyekt_id: 31 })).status).toBe(403);
    for (const rol of ['usta', 'brigadir', 'ishchi', 'qorovul', 'kuzatuvchi', 'buyurtmachi', 'omborchi']) { azolik = { 8: rol }; vakolatKeshTozala(); expect([rol, (await yoz(B)).status]).toEqual([rol, 403]); }
    expect(ishRpc().filter((r) => r.nom === 't2_obyekt_odam_biriktir_v1')).toEqual([]);
  });
  it('rahbar buyrug\'i prorabga ochilmagan; shakli buzuq - 400', async () => {
    azolik = { 8: 'prorab' };
    expect((await yoz({ amal: 'mindmap_masul', kompaniya_id: 8, obyekt_id: 21, foydalanuvchi_id: 9, ruxsat: 'manage', operation_id: OP })).status).toBe(403);
    for (const x of [{ biriktir: 'ha' }, { obyekt_id: 0 }, { foydalanuvchi_id: null }, { operation_id: 'x' }]) expect([x, (await yoz({ ...B, ...x })).status]).toEqual([x, 400]);
  });
});
