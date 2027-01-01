// @vitest-environment node
/**
 * GEODEZIST (20270303202000) - haqiqiy darvoza (middleware) + handlerlar: o'z sxema va aktini yozadi, faylini yuklaydi; boshqa hech narsa ochilmaydi.
 * Rol ruxsatlari HAQIQIY migratsiyadan (20270303210000, idora rollari) o'qiladi, qo'lda ko'chirilmaydi.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequest as middleware } from './_middleware';
import { onRequestPost as sb } from './sb';
import { onRequestPost as yoz } from './sb-yoz';
import { onRequestPost as yukla } from './hujjat-yukla';
import { requestPermission } from '../_shared/permission-policy';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vebKeshTozala } from '../_shared/veb-seans';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

const patch = readFileSync(resolve(__dirname, '../../../supabase/migrations/20270303210000_t2_idora_rollar_v1.sql'), 'utf8');
const GEODEZIST = [...(/when 'geodezist'\s+then array\[([^\]]+)\]/.exec(patch)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((x) => x[1]);
const KEY = 'k'.repeat(32), OP = '11111111-2222-4333-8444-555555555555';
let rol = 'geodezist', biriktirilgan = [21], funksiyaYoq = false;
let rpclar: { nom: string; args: Record<string, unknown> }[] = [];
let put = vi.fn(async () => ({}));

beforeEach(() => {
  rol = 'geodezist'; biriktirilgan = [21]; funksiyaYoq = false; rpclar = []; put = vi.fn(async () => ({}));
  vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const u = new URL(String(raw)); const nom = u.pathname.split('/rpc/')[1];
    const args = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : Object.fromEntries(u.searchParams);
    if (nom) rpclar.push({ nom, args });
    if (nom === 't2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
      context_kompaniyalar: [{ kompaniya_id: 8, effective_role: rol, permissions: rol === 'geodezist' ? GEODEZIST : ROLE_PERMISSIONS[rol as keyof typeof ROLE_PERMISSIONS] }] });
    if (nom === 't2_document_canonical_reserve_v1') return Response.json({ ok: true, document_id: 50, r2_key: 'docs/8/_/21/d50/r1', canonical_storage_status: 'reserved' });
    if (nom === 't2_document_canonical_share_v1') return Response.json({ ok: false, code: 'NO_SHARED_SOURCE' });
    if (nom === 't2_document_canonical_finalize_v1') return Response.json({ ok: true, revision_seq: 1, sha256: 'x', sha256_verified: true, versiya: 1 });
    if (nom && funksiyaYoq && nom.includes('geodezist')) return Response.json({ code: 'PGRST202', message: 'yo‘q' }, { status: 404 });
    if (nom) return Response.json({ ok: true, id: 3 });
    if (u.pathname.endsWith('/t2_obyekt_foydalanuvchi_ruxsat')) return Response.json(biriktirilgan.includes(Number(u.searchParams.get('obyekt_id')!.slice(3))) ? [{ obyekt_id: 21 }] : []);
    if (Number(u.searchParams.get('offset') ?? 0) > 0) return Response.json([]);
    const kerak = u.searchParams.get('id') ?? ''; const idlar = [...kerak.matchAll(/\d+/g)].map((x) => Number(x[0]));
    return Response.json((idlar.length ? idlar : [21]).map((id) => ({ id, kompaniya_id: id === 99 ? 9 : 8, obyekt_id: 21 })));
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala(); });

const env = () => ({ SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: KEY, GAS_URL: 'https://synthetic.invalid', GAS_TOKEN: 's',
  R2_CANONICAL: { put, get: vi.fn(), head: vi.fn(), delete: vi.fn() } as unknown as R2Bucket });
async function yubor(api: string, h: (c: never) => unknown, init: RequestInit) {
  const cookie = 'sess=' + await imzola({ rol: 'prorab', foydalanuvchi_id: 7 }, KEY);
  const request = new Request('https://site.test/api/' + api, { method: 'POST', ...init, headers: { ...(init.headers as Record<string, string>), Cookie: cookie } });
  const ctx = { request, env: env(), data: {}, waitUntil: vi.fn() } as Record<string, unknown>;
  ctx.next = () => h(ctx as never);
  const res = await middleware(ctx as never) as Response;
  return { status: res.status, json: await res.json() as Record<string, any> };
}
const json = (b: unknown) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
const oqi = (b: Record<string, unknown>) => yubor('sb', sb as never, json(b));
const yozish = (b: Record<string, unknown>) => yubor('sb-yoz', yoz as never, json({ kompaniya_id: 8, operation_id: OP, ...b }));
const chaqirildi = (nom: string) => rpclar.find((x) => x.nom === nom);

const SXEMA = { amal: 'aosr_ijro_sxema_yoz_v1', obyekt_id: 21, qator_id: 5, malumot: { nom: 'Sxema', chizdi_fio: 'Sinov', chetlanishlar: [] } };
const AKT = { amal: 'aosr_ijro_geodez_yoz_v1', obyekt_id: 21, malumot: { tur: 'syomka', raqam: 'IS-1', nuqtalar: [{ nom: 'A1', x_l: '1' }] } };
const HAJM = { amal: 'aosr_ijro_hajm_yoz_v1', obyekt_id: 21, malumot: { raqam: 'H-1', sana: '2027-03-01', joy: 'Kotlovan', usul: 'setka', kiritma: { a: '10', b: '10', ustun: 2, qator: 2, tugunlar: [{ z1: '1', z2: '2' }, { z1: '1', z2: '2' }, { z1: '1', z2: '2' }, { tashqi: true }] } } };
const HAJM_TAKLIF = { amal: 'aosr_ijro_hajm_holat_v1', hajm_id: 3, hajm_amal: 'taklif', malumot: { qator_id: 5, olchov: 'kesish' } };
const CHOKISH = { amal: 'aosr_ijro_chokish_yoz_v1', obyekt_id: 21, chokish_amal: 'olchov', malumot: { sana: '2027-03-01', reper: 'Rp-1', olchovlar: [{ marka_id: 1, h: '100,1' }] } };
const BEKOR = { amal: 'aosr_ijro_bekor_v1', tur: 'sxema', yozuv_id: 3, sabab: 'Xato o‘lchov' };

describe('geodezist: mumkin', () => {
  it('rol tor: 3 ta huquq, hujjat/smeta/fakt/pul yo‘q', () => expect(GEODEZIST).toEqual(['company.read', 'self.work.read', 'survey.write']));
  it('ekran va reja o‘qiladi; aktor sessiyadan', async () => {
    expect((await oqi({ soro: 'aosr_ijro_geodezist_v1', kompaniya_id: 8 })).json.ok).toBe(true);
    expect(chaqirildi('t2_aosr_ijro_geodezist_v1')!.args).toEqual({ p_actor_id: '7', p_kompaniya_id: '8' });
    expect((await oqi({ soro: 'aosr_ijro_geodezist_v1', kompaniya_id: 8, obyekt_id: 21 })).status).toBe(200);
    expect(rpclar.at(-1)!.args).toMatchObject({ p_obyekt_id: '21' });
    expect((await oqi({ soro: 'aosr_ijro_geodezist_reja_v1', kompaniya_id: 8, obyekt_id: 21 })).json.ok).toBe(true);
  });
  it('hajm va cho‘kish o‘qiladi; yozuv_id faqat musbat butun son', async () => {
    expect((await oqi({ soro: 'aosr_ijro_geodezist_hajm_v1', kompaniya_id: 8, obyekt_id: 21, yozuv_id: 4 })).json.ok).toBe(true); expect(rpclar.at(-1)!.args).toEqual({ p_actor_id: '7', p_kompaniya_id: '8', p_obyekt_id: '21', p_yozuv_id: '4' });
    expect((await oqi({ soro: 'aosr_ijro_geodezist_chokish_v1', kompaniya_id: 8, obyekt_id: 21 })).json.ok).toBe(true);
    rpclar = []; expect((await oqi({ soro: 'aosr_ijro_geodezist_hajm_v1', kompaniya_id: 8, obyekt_id: 21, yozuv_id: '4 or 1' })).json.ok).toBe(false); expect(chaqirildi('t2_aosr_ijro_geodezist_hajm_v1')).toBeUndefined();
  });
  it('migratsiya qo‘llanmagan - sababli javob', async () => {
    funksiyaYoq = true;
    expect((await oqi({ soro: 'aosr_ijro_geodezist_v1', kompaniya_id: 8 })).json.code).toBe('FUNKSIYA_YOQ');
  });
  it.each([['sxema', SXEMA], ['geodezik akt', AKT], ['bekor', BEKOR], ['hajm hisobi', HAJM], ['hajm taklifi', HAJM_TAKLIF], ['cho‘kish o‘lchovi', CHOKISH]])('%s yozadi', async (_n, b) => {
    const { status, json: j } = await yozish(b);
    expect([status, j.ok]).toEqual([200, true]);
    expect(chaqirildi('t2_' + b.amal)!.args).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 8 });
  });
  it.each(['pto', 'prorab'])('%s avvalgidek yozadi va ekranni o‘qiy oladi', async (r) => {
    rol = r; expect((await yozish(SXEMA)).json.ok).toBe(true); expect((await oqi({ soro: 'aosr_ijro_geodezist_v1', kompaniya_id: 8 })).json.ok).toBe(true);
  });
});

describe('geodezist: mumkin emas', () => {
  it.each<[string, Record<string, unknown>]>([
    ['yashirin ish aktini tasdiqlash', { amal: 'aosr_tasdiqla_v1', aosr_ids: [1] }], ['yashirin ish akti matni', { amal: 'aosr_yoz_v2', obyekt_id: 21, malumot: {} }],
    ['F-2 tayyorlash', { amal: 'akt_yarat_v2', obyekt_id: 21 }], ['F-2 tasdiqlash', { amal: 'akt_tasdiqlash', akt_id: 1 }], ['fakt', { amal: 'akt_yarat', tur: 'fakt', obyekt_id: 21 }],
    ['kirish nazorati', { amal: 'sklad_kirish_nazorat_yoz_v1', obyekt_id: 21, harakat_id: 1, malumot: { natija: 'qabul' } }], ['ombor', { amal: 'skladga_yozish', obyekt_id: 21 }],
    ['to‘lov', { amal: 'tolov_yoz' }], ['laboratoriya', { amal: 'lab_protokol_yoz', obyekt_id: 21 }], ['o‘qish nomi bilan yozish', { amal: 'aosr_ijro_geodezist_v1' }],
  ])('yozish: %s', async (_n, b) => {
    const { status, json: j } = await yozish(b);
    expect([status, j.code]).toEqual([403, 'PERMISSION_DENIED']);
    expect(rpclar.filter((x) => !/^t2_(men|veb_seans|qulf)_/.test(x.nom))).toEqual([]);
  });
  it.each(['t2_shartnoma', 't2_obyekt_jami', 't2_qator', 't2_qator_holat', 't2_akt', 't2_tolov', 't2_aosr_reestr_v2', 't2_nakrutka'])('o‘qish: %s', async (jadval) => {
    expect((await oqi({ jadval, filtr: 'kompaniya_id=eq.8' })).status).toBe(403);
  });
  it('hujjatlar ro‘yxati, fayli, F-2 yasash, grafik (summalari bor) va qolgan API lar yopiq', () => {
    for (const [api, m] of [['hujjat-royxat', 'GET'], ['hujjat-ol', 'GET'], ['hujjat-yarat', 'POST'], ['grafik', 'GET'], ['smeta-ai', 'POST'], ['boss-dashboard', 'GET'], ['obyekt-paket', 'GET'], ['foto-dalil', 'POST'], ['hujjat-nazorat', 'POST']] as const)
      expect(requestPermission(api, m, {}, new URLSearchParams())!.split('|').some((p) => GEODEZIST.includes(p)), api).toBe(false);
  });
  it('boshqa kompaniya obyekti va kompaniyasi', async () => {
    for (const b of [SXEMA, HAJM, CHOKISH]) expect((await yozish({ ...b, obyekt_id: 99 })).status, b.amal).toBe(403); expect((await yozish({ ...SXEMA, kompaniya_id: 9 })).status).toBe(403);
    expect((await oqi({ soro: 'aosr_ijro_geodezist_v1', kompaniya_id: 9 })).status).toBe(403); expect((await oqi({ soro: 'aosr_ijro_geodezist_v1', kompaniya_id: 8, obyekt_id: 99 })).status).toBe(403);
    expect(rpclar.some((x) => x.nom.includes('aosr_ijro'))).toBe(false);
  });
  it.each(['laborant', 'yurist', 'ekspert', 'loyihachi', 'smetachi', 'mehnat_muhofaza'])('%s hajm va cho‘kish yozolmaydi (document.write yetmaydi), sxemani avvalgidek yozadi', async (r) => {
    rol = r; for (const b of [HAJM, HAJM_TAKLIF, CHOKISH]) { const x = await yozish(b); expect([x.status, x.json.code], b.amal).toEqual([403, 'PERMISSION_DENIED']); }
    expect(rpclar.some((x) => /hajm|chokish/.test(x.nom))).toBe(false); expect((await yozish(SXEMA)).status).toBe(200);
  });
  it.each(['pto', 'prorab', 'bosh_muhandis', 'boss'])('%s hajm va cho‘kishni yozadi', async (r) => {
    rol = r; for (const b of [HAJM, HAJM_TAKLIF, CHOKISH]) expect((await yozish(b)).status, b.amal).toBe(200);
  });
  it.each(['usta', 'omborchi', 'kuzatuvchi', 'qorovul'])('%s ekranni ham, yozuvni ham ololmaydi', async (r) => {
    rol = r; expect((await yozish(SXEMA)).status).toBe(403); expect((await oqi({ soro: 'aosr_ijro_geodezist_v1', kompaniya_id: 8 })).status).toBe(403);
    for (const b of [HAJM, HAJM_TAKLIF, CHOKISH]) expect((await yozish(b)).status, b.amal).toBe(403);
    for (const soro of ['aosr_ijro_geodezist_hajm_v1', 'aosr_ijro_geodezist_chokish_v1']) expect((await oqi({ soro, kompaniya_id: 8, obyekt_id: 21 })).status, soro).toBe(403);
  });
});

describe('geodezist: fayl', () => {
  const enc = new TextEncoder();
  const PDF = enc.encode('%PDF-1.7 sinov'), JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]), DWG = enc.encode('AC1032\0\0\0'), DXF = enc.encode('  0\r\nSECTION\r\n  2\r\nHEADER'), DXF9 = enc.encode('999\nSinov dastur\n0\nSECTION\n');
  async function fayl(p: { nom?: string; turi?: string; bayt?: Uint8Array; obyekt?: number | null; kompaniya?: string; q?: Record<string, string> } = {}) {
    const bayt = p.bayt ?? PDF; const f = new FormData(); const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bayt));
    f.set('fayl', new File([bayt], p.nom ?? 'a.bin')); f.set('kompaniya_id', p.kompaniya ?? '8'); f.set('turi', p.turi ?? 'ijro_sxema'); f.set('size', String(bayt.length));
    if (p.obyekt !== null) f.set('obyekt_id', String(p.obyekt ?? 21));
    f.set('operation_id', OP); f.set('sha256', [...h].map((x) => x.toString(16).padStart(2, '0')).join(''));
    for (const [k, v] of Object.entries(p.q ?? {})) f.set(k, v);
    return yubor('hujjat-yukla', yukla as never, { body: f });
  }
  it('rasm, PDF, DWG, DXF - o‘z obyektiga', async () => {
    for (const [turi, bayt] of [['ijro_sxema', PDF], ['ijro_sxema', DWG], ['ijro_sxema', DXF], ['ijro_sxema', DXF9], ['geodezik_akt', JPEG]] as const) expect((await fayl({ turi, bayt })).json.document_id).toBe(50);
    expect(chaqirildi('t2_document_canonical_reserve_v1')!.args).toMatchObject({ p_actor_id: 7, p_obyekt_id: 21, p_document_type: 'ijro_sxema' });
  });
  it.each<[string, Parameters<typeof fayl>[0], string]>([
    ['boshqa obyekt', { obyekt: 22 }, 'OBYEKT_BIRIKTIRILMAGAN'], ['obyektsiz', { obyekt: null }, 'GEODEZ_FAQAT_SXEMA'], ['shartnoma', { turi: 'shartnoma' }, 'GEODEZ_FAQAT_SXEMA'],
    ['oddiy hujjat', { turi: 'hujjat', bayt: JPEG }, 'GEODEZ_FAQAT_SXEMA'], ['F-2', { turi: 'f2_hujjat' }, 'GEODEZ_FAQAT_SXEMA'], ['nakladnoy', { turi: 'warehouse_receipt' }, 'GEODEZ_FAQAT_SXEMA'],
    ['HTML niqobda', { bayt: enc.encode('<html>0\nSECTION') }, 'GEODEZ_FAQAT_SXEMA'], ['Excel', { bayt: new Uint8Array([0x50, 0x4b, 3, 4, 1]) }, 'GEODEZ_FAQAT_SXEMA'],
    ['tizim hujjati maydoni', { q: { hujjat_kalit: 'f2:41' } }, 'GEODEZ_FAQAT_SXEMA'], ['loyiha hujjati', { q: { loyiha_id: '3' } }, 'GEODEZ_FAQAT_SXEMA'], ['boshqa kompaniya', { kompaniya: '9' }, 'PERMISSION_DENIED'],
  ])('rad: %s', async (_n, p, code) => {
    const { status, json: j } = await fayl(p);
    expect([status, j.code]).toEqual([403, code]); expect(put).not.toHaveBeenCalled(); expect(chaqirildi('t2_document_canonical_reserve_v1')).toBeUndefined();
  });
  const ZIP = new Uint8Array([0x50, 0x4b, 3, 4, 1]);
  it.each([['Excel', { nom: 'syomka.xlsx', bayt: ZIP }], ['asbob matn fayli', { nom: 'M1.TXT', bayt: enc.encode('T1;0;0;100,5;101\nT2;10;0;100,4;101') }], ['CSV sarlavha bilan', { nom: 'a.csv', bayt: enc.encode('Marka,H\nM1,100.1234\n') }]] as [string, Parameters<typeof fayl>[0]][])('geodezik aktga o‘lchov jadvalining asli: %s', async (_n, p) => { expect((await fayl({ turi: 'geodezik_akt', ...p })).json.document_id).toBe(50); });
  it.each([['sxema turiga', { turi: 'ijro_sxema', nom: 'a.xlsx', bayt: ZIP }], ['boshqa arxiv', { nom: 'a.zip', bayt: ZIP }], ['docx', { nom: 'a.docx', bayt: ZIP }], ['ichida HTML', { nom: 'a.csv', bayt: enc.encode('M1;100\n'.repeat(60) + '<script>1</script>') }], ['sonsiz matn', { nom: 'a.txt', bayt: enc.encode('salom dunyo') }], ['boshqa obyekt', { nom: 'a.xlsx', bayt: ZIP, obyekt: 22 }]] as [string, Parameters<typeof fayl>[0]][])('jadval rad: %s', async (_n, p) => {
    expect((await fayl({ turi: 'geodezik_akt', ...p })).status).toBe(403); expect(put).not.toHaveBeenCalled(); });
  it('usta sxema yuklay olmaydi (qoidasi o‘zgarmagan)', async () => { rol = 'usta'; expect((await fayl({ bayt: JPEG })).json.code).toBe('OZ_ISH_FAQAT_SURAT'); });
});
