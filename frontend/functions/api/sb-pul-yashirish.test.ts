/** Butun yo'l (middleware -> sb): summa huquqi yo'q odamga null + belgi ketadi, qator qoladi; filtr bilan ham topib bo'lmaydi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from './_middleware';
import { onRequestPost as oqish } from './sb';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';
import { hodisaMatniTozala } from '../_shared/pul-yashirish';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32), QULF_YOQILGAN: '0' };
const tozala = () => { otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); };
afterEach(() => { vi.unstubAllGlobals(); tozala(); });
type Azo = { kompaniya_id: number; rol: string; permissions?: readonly string[] };
const OBYEKTLAR = [{ id: 1, nom: 'A', kompaniya_id: 17, jami: 100, chel: 10, mash: 20, mat: 30, ob: 40, narxsiz: 2 }, { id: 2, nom: 'B', kompaniya_id: 18, jami: 200, chel: null, mash: 1, mat: 2, ob: 3, narxsiz: 0 }];
const SHARTNOMA = [{ id: 5, kompaniya_id: 17, raqam: 'S-1', nom: 'Bosh', summa_bez_nds: 1000, nds: 120, jami_nds_bilan: 1120, chel_stavka: 9, spravka_qarz: 7, spravka_tolangan: 3, spravka_prognoz: 1 }];
const XARITA = { tugunlar: [{ id: 'obyekt:1', tur: 'obyekt', nom: 'A', meta: { smeta: 100, fakt: 5, f2: 4, narxsiz: 2 } }, { id: 'shartnoma:5', tur: 'shartnoma', nom: 'S-1', meta: { summa: 1120, taraf: 'T' } }], bogichlar: [], jamlanma: { smeta_jami: 100, obyekt_soni: 1 } };
const HODISA = [{ id: 1, modul: 'tolov', amal_turi: 'yaratildi', tafsilot: '700,000 so\'m · tolov', satr: 'To\'lov: 700,000 so\'m · tolov' }, { id: 2, modul: 'zayavka', amal_turi: 'yaratildi', tafsilot: 'Z-1 · Taxta - 5 m3', satr: 'Z-1' }];

const HOLAT = [{ qator_id: 9, obyekt_id: 1, tur: 'mat', nom: 'Beton', smeta_hajm: 10, smeta_summa: 1000, fakt_hajm: 6, fakt_summa: 600, f2_hajm: 4, f2_summa: 440, f2_mumkin_hajm: 2, f2_mumkin_summa: 160, qoldiq_hajm: 6, qoldiq_summa: 560, f2_summa_yoq: 0 }];
const AI_KONTEKST = { ok: true, bajarish: { fakt_summa: 600, f2_summa: 440, f2_mumkin_summa: 160, fakt_foiz: 60, f2_foiz: 44 }, ogohlantirish: [{ tur: 'narx_yoq', matn: 'x' }, { tur: 'f2_faktdan_oshdi', matn: '1 qatorda' }] };
const AI_UMUMIY = { ok: true, obyektlar: [{ id: 1, nom: 'A', smeta: 1000, fakt: 600, f2: 440 }] };

/** Dala odamida (usta) avval biriktirilgan obyektlar so'raladi (_shared/dala-doira.ts). */
const jamiUrl = (url: URL[]) => url.find((u) => u.pathname.endsWith('/t2_obyekt_jami'))!;
async function yubor(azolar: Azo[], body: Record<string, unknown>, platforma = 'none') {
  tozala(); const url: URL[] = [];
  const huquq = (a: Azo) => a.permissions ?? ROLE_PERMISSIONS[a.rol as keyof typeof ROLE_PERMISSIONS];
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
    const u = new URL(String(raw)), yol = u.pathname.replace('/rest/v1/', '');
    if (yol === 'rpc/t2_men_v1') return Response.json({ ok: true, platform_role: platforma, foydalanuvchi: { holat: 'faol' }, azoliklar: azolar.map((a) => ({ ...a, faol: true })), context_kompaniyalar: azolar.map((a) => ({ kompaniya_id: a.kompaniya_id, effective_role: a.rol, permissions: huquq(a), modullar_off: [] })) });
    if (yol === 'rpc/t2_modul_holat_v1') return Response.json({ ok: true, modullar: [] });
    if (yol === 't2_obyekt' && u.searchParams.get('id')) return Response.json([{ id: 1, kompaniya_id: 17 }]);
    if (yol === 'rpc/t2_veb_seans_holat_v1') return Response.json({ ok: true, faol: true });
    url.push(u);
    if (yol === 'rpc/t2_mindmap_grafi') return Response.json(XARITA);
    if (yol === 'rpc/t2_ai_kontekst') return Response.json(AI_KONTEKST);
    if (yol === 'rpc/t2_ai_umumiy') return Response.json(AI_UMUMIY);
    if (yol === 'rpc/t2_hodisa_obyekt_lenta') return Response.json(HODISA);
    const manba = ({ t2_obyekt_jami: OBYEKTLAR, t2_shartnoma: SHARTNOMA, t2_kadr_royxat: [{ id: 1, kompaniya_id: 17, ism_sharif: 'Sinov Odam', lavozim: 'usta', oylik_maosh: 5000000 }], t2_qator_holat: HOLAT, t2_sklad_harakat: [{ id: 1, kompaniya_id: 17, nomi: 'Taxta', obyomi: 5, narx: 2000 }] } as Record<string, Record<string, unknown>[]>)[yol] ?? [];
    const sel = u.searchParams.get('select') ?? '*', k = u.searchParams.getAll('kompaniya_id').map((x) => /^eq\.(\d+)$/.exec(x)?.[1]).find(Boolean);
    const rows = manba.filter((x) => !k || String(x.kompaniya_id) === k).map((x) => (sel === '*' ? x : Object.fromEntries(sel.split(',').map((c) => [c, x[c]]))));
    return Response.json(rows, { headers: { 'content-range': `0-${rows.length - 1}/${rows.length}` } });
  }));
  const token = await imzola({ rol: azolar[0].rol as never, foydalanuvchi_id: 7, kompaniyalar: azolar.map(({ kompaniya_id, rol }) => ({ kompaniya_id, rol })) }, env.SESSIYA_KALIT);
  const request = new Request('https://site/api/sb', { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const ctx = { request, env, data: {} as Record<string, unknown>, waitUntil: () => undefined, next: async () => oqish({ request, env, data: ctx.data } as never) };
  const res = await onRequest(ctx as never);
  return { status: res.status, url, json: await res.json() as { ok: boolean; code?: string; qatorlar?: Record<string, unknown>[]; yashirin?: string[]; natija?: unknown } };
}
const bitta = (rol: string, permissions?: readonly string[]): Azo[] => [{ kompaniya_id: 17, rol, permissions }];
const K = { filtr: 'kompaniya_id=eq.17' };

describe('obyektlar ro‘yxati', () => {
  it.each(['laborant', 'usta', 'brigadir', 'omborchi', 'taminotchi', 'mexanik', 'kadr', 'inspektor', 'sifat', 'dispetcher', 'yurist'])('%s: nom ko‘rinadi, summa null + belgi', async (rol) => {
    const r = await yubor(bitta(rol), { jadval: 't2_obyekt_jami', ...K });
    expect(r.json.qatorlar).toEqual([{ id: 1, nom: 'A', kompaniya_id: 17, jami: null, chel: null, mash: null, mat: null, ob: null, narxsiz: 2, pul_yashirin: true }]);
    expect(r.json.yashirin).toEqual(['jami', 'chel', 'mash', 'mat', 'ob']);
  });
  it.each(['boss', 'rahbar', 'pto', 'prorab', 'bugalter', 'bosh_muhandis', 'smetachi', 'kuzatuvchi', 'buyurtmachi'])('%s: javob avvalgidek', async (rol) => {
    const r = await yubor(bitta(rol), { jadval: 't2_obyekt_jami', ...K }); expect(r.json.qatorlar).toEqual([OBYEKTLAR[0]]); expect('yashirin' in r.json).toBe(false);
  });
  it('faqat nom so‘ralsa hech narsa o‘zgarmaydi; summa so‘ralsa kompaniya_id serverda qo‘shiladi va javobdan olinadi', async () => {
    const a = await yubor(bitta('usta'), { jadval: 't2_obyekt_jami', ...K, ustunlar: 'id,nom,narxsiz' }); expect(a.json.qatorlar).toEqual([{ id: 1, nom: 'A', narxsiz: 2 }]); expect(jamiUrl(a.url).searchParams.get('select')).toBe('id,nom,narxsiz');
    const b = await yubor(bitta('usta'), { jadval: 't2_obyekt_jami', ...K, ustunlar: 'id,jami' }); expect(b.json.qatorlar).toEqual([{ id: 1, jami: null, pul_yashirin: true }]); expect(jamiUrl(b.url).searchParams.get('select')).toBe('id,jami,kompaniya_id');
  });
  it('ikki kompaniya: har qator o‘z kompaniyasidagi huquq bilan', async () => {
    const r = await yubor([{ kompaniya_id: 17, rol: 'usta' }, { kompaniya_id: 18, rol: 'boss' }], { jadval: 't2_obyekt_jami' });
    expect(r.json.qatorlar!.map((x) => [x.id, x.jami, x.pul_yashirin])).toEqual([[1, null, true], [2, 200, undefined]]);
    const f = await yubor([{ kompaniya_id: 17, rol: 'usta' }, { kompaniya_id: 18, rol: 'boss' }], { jadval: 't2_obyekt_jami', filtr: 'kompaniya_id=eq.18' }); expect(f.json.qatorlar).toEqual([OBYEKTLAR[1]]);
  });
  it.each([{ filtr: 'kompaniya_id=eq.17&jami=gt.50' }, { ...K, tartib: 'jami.desc' }, { filtr: 'kompaniya_id=eq.17&mat=not.is.null' }])('yashirin ustun bo‘yicha filtr/tartib rad: %j', async (x) => {
    const r = await yubor(bitta('laborant'), { jadval: 't2_obyekt_jami', ...x }); expect([r.status, r.json.code, r.url]).toEqual([403, 'USTUN_YOPIQ', []]);
    expect((await yubor(bitta('pto'), { jadval: 't2_obyekt_jami', ...x })).status).toBe(200);
  });
  it('begona kompaniya avvalgidek rad; superadmin hammasini ko‘radi', async () => {
    expect((await yubor(bitta('laborant'), { jadval: 't2_obyekt_jami', filtr: 'kompaniya_id=eq.18' })).status).toBe(403);
    expect((await yubor(bitta('superadmin'), { jadval: 't2_obyekt_jami', ...K }, 'superadmin')).json.qatorlar![0].jami).toBe(100);
  });
  it('shaxsiy ruxsat ikki tomonga ishlaydi', async () => {
    const pto = ROLE_PERMISSIONS.pto.filter((p) => !['smeta.read', 'narx.read'].includes(p)); expect((await yubor(bitta('pto', pto), { jadval: 't2_obyekt_jami', ...K })).json.qatorlar![0].jami).toBeNull();
    expect((await yubor(bitta('laborant', [...ROLE_PERMISSIONS.laborant, 'narx.read']), { jadval: 't2_obyekt_jami', ...K })).json.qatorlar![0].jami).toBe(100);
  });
});

describe('shartnoma, kirim narxi, maosh', () => {
  it('shartnoma: laborantga raqam va nom; PTO ga summa, qarz ma‘lumotnomasi esa yopiq; buxgalterga hammasi', async () => {
    const l = (await yubor(bitta('laborant'), { jadval: 't2_shartnoma', ...K })).json.qatorlar![0]; expect(l).toMatchObject({ raqam: 'S-1', nom: 'Bosh', summa_bez_nds: null, nds: null, jami_nds_bilan: null, chel_stavka: null, spravka_qarz: null });
    const p = (await yubor(bitta('pto'), { jadval: 't2_shartnoma', ...K })).json; expect(p.qatorlar![0]).toMatchObject({ jami_nds_bilan: 1120, spravka_qarz: null, spravka_tolangan: null }); expect(p.yashirin).toEqual(['spravka_tolangan', 'spravka_qarz', 'spravka_prognoz']);
    expect((await yubor(bitta('bugalter'), { jadval: 't2_shartnoma', ...K })).json.qatorlar).toEqual(SHARTNOMA);
  });
  it('kirim narxi: omborchi, ta‘minotchi, PTO ko‘radi; usta va laborant ko‘rmaydi', async () => {
    for (const [rol, narx] of [['omborchi', 2000], ['taminotchi', 2000], ['pto', 2000], ['bugalter', 2000], ['usta', null], ['laborant', null], ['mexanik', null]] as const) expect((await yubor(bitta(rol), { jadval: 't2_sklad_harakat', ...K })).json.qatorlar![0], rol).toMatchObject({ nomi: 'Taxta', obyomi: 5, narx });
  });
  it('kadrlar ro‘yxati: hr.read bilan ism, maosh faqat payroll.read bilan; laborant va ustaga yopiq', async () => {
    for (const rol of ['kadr', 'pto', 'prorab']) expect((await yubor(bitta(rol), { jadval: 't2_kadr_royxat', ...K })).json.qatorlar![0], rol).toMatchObject({ ism_sharif: 'Sinov Odam', oylik_maosh: null });
    for (const rol of ['boss', 'rahbar', 'bugalter']) expect((await yubor(bitta(rol), { jadval: 't2_kadr_royxat', ...K })).json.qatorlar![0].oylik_maosh, rol).toBe(5000000);
    for (const rol of ['laborant', 'usta', 'omborchi', 'geodezist', 'smetachi', 'bosh_muhandis']) { const r = await yubor(bitta(rol), { jadval: 't2_kadr_royxat', ...K }); expect([r.status, r.url], rol).toEqual([403, []]); }
  });
});

describe('RPC javobi', () => {
  it('xarita: moliya huquqi yo‘q odamga summa kalitlari ketmaydi, tuzilma qoladi', async () => {
    const r = (await yubor(bitta('laborant'), { soro: 'mindmap_grafi', kompaniya_id: 17 })).json.natija as typeof XARITA & { korinish: { pul: boolean } };
    expect(r.tugunlar.map((x) => x.meta)).toEqual([{ narxsiz: 2 }, { taraf: 'T' }]); expect(r.jamlanma).toEqual({ obyekt_soni: 1 }); expect(r.korinish.pul).toBe(false);
    expect((await yubor(bitta('rahbar'), { soro: 'mindmap_grafi', kompaniya_id: 17 })).json.natija).toEqual(XARITA);
  });
  it('hodisa lentasi: to‘lov summasi matndan olinadi, boshqa hodisa o‘zgarmaydi', async () => {
    const r = (await yubor(bitta('laborant'), { soro: 'hodisa_obyekt_lenta', kompaniya_id: 17, obyekt_id: 1 })).json.natija as Record<string, unknown>[];
    expect(JSON.stringify(r)).not.toContain('700'); expect(r[0]).toMatchObject({ modul: 'tolov', tafsilot: 'tolov', pul_yashirin: true }); expect(r[1]).toEqual(HODISA[1]);
    expect((await yubor(bitta('pto'), { soro: 'hodisa_obyekt_lenta', kompaniya_id: 17, obyekt_id: 1 })).json.natija).toEqual(HODISA);
    const u = await yubor(bitta('usta'), { soro: 'hodisa_obyekt_lenta', kompaniya_id: 17, obyekt_id: 1 }); expect([u.status, u.url]).toEqual([403, []]); // dala odamida lenta butunlay yopiq (_shared/dala-doira.ts)
  });
  it('hodisa matni', () => {
    expect([hodisaMatniTozala('F2 12 · 1,234,567 so\'m'), hodisaMatniTozala('sorov=1 summa=5000 usul=naqd'), hodisaMatniTozala('S-1 · Hokimlik'), hodisaMatniTozala('F2 7 · -5,000 so\'m · o\'zgargan: summa, sana')]).toEqual(['F2 12', 'sorov=1 summa=— usul=naqd', 'S-1 · Hokimlik', 'F2 7 · o\'zgargan: summa, sana']);
  });
  it.each(['ai_umumiy', 'qarz_svod_v1'])('%s laborantga berilmaydi, bazaga so‘rov bormaydi', async (soro) => { const r = await yubor(bitta('laborant'), { soro, kompaniya_id: 17 }); expect([r.status, r.url]).toEqual([403, []]); });
});

describe('F-2 yopiq, smeta ochiq odam (ekspert, tender)', () => {
  const H = { jadval: 't2_qator_holat', filtr: 'obyekt_id=eq.1' };
  const YOPIQ = { f2_hajm: null, f2_summa: null, f2_mumkin_hajm: null, f2_mumkin_summa: null, qoldiq_hajm: null, qoldiq_summa: null, f2_summa_yoq: null };
  it.each(['ekspert', 'tender'])('%s: smeta va fakt ko‘rinadi, F-2 va undan chiqadigan qoldiq null + belgi', async (rol) => {
    const r = await yubor(bitta(rol), H); expect(r.json.qatorlar).toEqual([{ ...HOLAT[0], ...YOPIQ, pul_yashirin: true }]); expect(r.json.yashirin).toContain('f2_summa');
    const a = await yubor(bitta(rol), { ...H, ustunlar: 'qator_id,f2_summa' }); expect(a.json.qatorlar).toEqual([{ qator_id: 9, f2_summa: null, pul_yashirin: true }]); // kompaniya_id bu jadvalda yo'q - qo'shilmaydi
    expect(a.url.find((u) => u.pathname.endsWith('/t2_qator_holat'))!.searchParams.get('select')).toBe('qator_id,f2_summa');
  });
  it.each(['boss', 'rahbar', 'pto', 'prorab', 'bugalter', 'bosh_muhandis', 'smetachi', 'buyurtmachi'])('%s: javob avvalgidek', async (rol) => {
    const r = await yubor(bitta(rol), H); expect(r.json.qatorlar).toEqual(HOLAT); expect('yashirin' in r.json).toBe(false);
  });
  it.each(['omborchi', 'sifat'])('%s (smeta.read yo‘q): hajm o‘qishi avvalgidek, F-2 hajmi ham, summa so‘ralmaydi', async (rol) => {
    const r = await yubor(bitta(rol), { ...H, ustunlar: 'qator_id,smeta_hajm,fakt_hajm,f2_hajm,f2_summa' }); expect(r.json.qatorlar).toEqual([{ qator_id: 9, smeta_hajm: 10, fakt_hajm: 6, f2_hajm: 4 }]);
  });
  it('yopiq ustun bo‘yicha filtr va tartib rad; PTO ga ochiq; `or` ichida ham o‘tmaydi (shlyuz `or` ni umuman qabul qilmaydi)', async () => {
    for (const x of [{ filtr: 'obyekt_id=eq.1&f2_summa=gt.400' }, { filtr: 'obyekt_id=eq.1', tartib: 'qoldiq_summa.desc' }]) {
      const r = await yubor(bitta('ekspert'), { ...H, ...x }); expect([r.status, r.json.code, r.url]).toEqual([403, 'USTUN_YOPIQ', []]); expect((await yubor(bitta('pto'), { ...H, ...x })).status).toBe(200);
    }
    const r = await yubor(bitta('ekspert'), { ...H, filtr: 'obyekt_id=eq.1&or=(f2_hajm.neq.0,f2_summa.neq.0)' }); expect([r.json.ok, r.url]).toEqual([false, []]);
  });
  it('yordamchi konteksti: F-2 null, F-2 ogohlantirishi olib tashlanadi; PTO ga avvalgidek', async () => {
    const k = { soro: 'ai_kontekst', obyekt_id: 1 }, u = { soro: 'ai_umumiy', kompaniya_id: 17 };
    for (const rol of ['ekspert', 'tender']) {
      expect((await yubor(bitta(rol), k)).json.natija).toEqual({ ok: true, f2_yopiq: true, bajarish: { ...AI_KONTEKST.bajarish, f2_summa: null, f2_mumkin_summa: null, f2_foiz: null }, ogohlantirish: [AI_KONTEKST.ogohlantirish[0]] });
      expect((await yubor(bitta(rol), u)).json.natija).toEqual({ ok: true, f2_yopiq: true, obyektlar: [{ ...AI_UMUMIY.obyektlar[0], f2: null }] });
    }
    expect((await yubor(bitta('pto'), k)).json.natija).toEqual(AI_KONTEKST); expect((await yubor(bitta('pto'), u)).json.natija).toEqual(AI_UMUMIY);
  });
});
