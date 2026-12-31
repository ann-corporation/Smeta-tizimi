// @vitest-environment node
/**
 * OBYEKT TOMONI (docs/OBYEKT_TOMONI_YOLI.md): usta, brigadir, prorab, omborchi, ta'minotchi o'z HAQIQIY roli ruxsati bilan kundalik ishini
 * qila oladimi - middleware + handler birga. Ruxsatlar ROLE_PERMISSIONS dan olinadi (qo'lda ko'chirilmagan).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequest as middleware } from './_middleware';
import { onRequestPost as sb } from './sb';
import { onRequestPost as yukla } from './hujjat-yukla';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vebKeshTozala } from '../_shared/veb-seans';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

const KEY = 'k'.repeat(32);
let rol = 'usta';
let sorovlar: URL[] = [];
let put = vi.fn(async () => ({}));
const PULLI = { qator_id: 5, obyekt_id: 21, nom: 'Beton quyish', smeta_hajm: 10, smeta_summa: 999, smeta_narx: 99 };

beforeEach(() => {
  rol = 'usta'; sorovlar = []; put = vi.fn(async () => ({}));
  vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
    const u = new URL(String(raw)); sorovlar.push(u);
    const nom = u.pathname.split('/rpc/')[1];
    if (nom === 't2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
      context_kompaniyalar: [{ kompaniya_id: 8, effective_role: rol, permissions: ROLE_PERMISSIONS[rol as keyof typeof ROLE_PERMISSIONS] }] });
    if (nom === 't2_document_canonical_reserve_v1') return Response.json({ ok: true, document_id: 50, r2_key: 'docs/8/_/21/d50/r1', canonical_storage_status: 'reserved' });
    if (nom === 't2_document_canonical_share_v1') return Response.json({ ok: false, code: 'NO_SHARED_SOURCE' });
    if (nom === 't2_document_canonical_finalize_v1') return Response.json({ ok: true, revision_seq: 1, sha256: 'x', sha256_verified: true, versiya: 1 });
    if (nom) return Response.json({ ok: true });
    if (Number(u.searchParams.get('offset') ?? 0) > 0) return Response.json([]); // sb.ts oxirgi bo'sh sahifagacha o'qiydi
    if (u.pathname.endsWith('/t2_obyekt_foydalanuvchi_ruxsat')) return Response.json([{ obyekt_id: 21 }]); // dala odami faqat biriktirilgan obyektini o'qiydi (dala-doira.test.ts)
    if (u.pathname.endsWith('/t2_obyekt')) return Response.json([{ id: 21, kompaniya_id: 8 }]);
    if (u.pathname.endsWith('/t2_qator_holat')) {
      const s = (u.searchParams.get('select') ?? '*').split(',');
      return Response.json([s.includes('*') ? PULLI : Object.fromEntries(Object.entries(PULLI).filter(([k]) => s.includes(k)))]);
    }
    if (u.pathname.endsWith('/t2_usta_fakt_qoralama')) return Response.json([{ id: 1, kompaniya_id: 8, obyekt_id: 21, holat: 'qoralama' }]);
    return Response.json([]);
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
const oqi = (b: Record<string, unknown>) => yubor('sb', sb as never, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
const holatSorovi = () => sorovlar.find((u) => u.pathname.endsWith('/t2_qator_holat'));
const ISH = { jadval: 't2_qator_holat', filtr: 'obyekt_id=eq.21&tur=eq.bl', tartib: 'qator_id.asc', limit: 600 };
const MAT = { ...ISH, filtr: 'obyekt_id=eq.21&tur=in.(mat,rs)' };

describe('bugungi ishlar va materiallar ro\'yxati (hajm)', () => {
  it.each(['usta', 'brigadir', 'omborchi'])('%s ishlar ro\'yxatini oladi, pul ustunlari UMUMAN so\'ralmaydi', async (r) => {
    rol = r;
    const { status, json } = await oqi({ ...ISH, ustunlar: 'qator_id,nom,smeta_hajm,smeta_summa,smeta_narx' });
    expect(status).toBe(200);
    expect(json.qatorlar).toEqual([{ qator_id: 5, nom: 'Beton quyish', smeta_hajm: 10 }]);
    expect(holatSorovi()!.searchParams.get('select')).toBe('qator_id,nom,smeta_hajm');
  });
  it('ustunlar berilmasa ham (\'*\') pul chiqmaydi', async () => {
    const { json } = await oqi(ISH);
    expect(json.qatorlar).toHaveLength(1);
    expect(JSON.stringify(json)).not.toMatch(/summa|narx/);
  });
  it('ta\'minotchi faqat materiallarni oladi, ishlarni emas', async () => {
    rol = 'taminotchi';
    expect((await oqi(MAT)).status).toBe(200);
    expect((await oqi(ISH)).status).toBe(403);
  });
  it.each<[string, Record<string, unknown>]>([
    ['pul bo\'yicha filtr', { ...ISH, filtr: 'obyekt_id=eq.21&smeta_summa=gt.500' }],
    ['pul bo\'yicha tartib', { ...ISH, tartib: 'smeta_summa.desc' }],
    ['obyektsiz', { ...ISH, filtr: 'tur=eq.bl' }],
    ['ichki or-filtr', { ...ISH, filtr: 'obyekt_id=eq.21&or=(smeta_summa.gt.5,qator_id.gt.1)' }],
    ['smeta daraxti (t2_qator)', { jadval: 't2_qator', filtr: 'obyekt_id=eq.21' }],
  ])('ustaga yopiq: %s', async (_n, b) => { expect((await oqi(b)).status).toBe(403); expect(holatSorovi()).toBeUndefined(); });
  it.each(['haydovchi', 'qorovul'])('%s - avvalgidek rad', async (r) => { rol = r; expect((await oqi(ISH)).status).toBe(403); });
  it('prorab (smeta.read) avvalgidek hamma ustunni oladi', async () => {
    rol = 'prorab';
    expect((await oqi({ ...ISH, ustunlar: 'qator_id,smeta_summa' })).json.qatorlar).toEqual([{ qator_id: 5, smeta_summa: 999 }]);
  });
});

describe('usta yuborgan hajmlar navbati', () => {
  it.each(['prorab', 'usta', 'brigadir'])('%s navbatni o\'qiydi', async (r) => {
    rol = r;
    const { status, json } = await oqi({ jadval: 't2_usta_fakt_qoralama', filtr: 'kompaniya_id=eq.8&holat=eq.qoralama' });
    expect([status, json.qatorlar?.length]).toEqual([200, 1]);
  });
  it('haydovchi - rad', async () => { rol = 'haydovchi'; expect((await oqi({ jadval: 't2_usta_fakt_qoralama', filtr: 'kompaniya_id=eq.8' })).status).toBe(403); });
});

describe('kirim hujjatining asl fayli (nakladnoy, prixod)', () => {
  const PDF = new TextEncoder().encode('%PDF-1.7 sinov'), XLSX = new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3]), JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
  async function fayl(turi: string, bayt: Uint8Array, qoshimcha: Record<string, string> = {}) {
    const f = new FormData();
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bayt));
    f.set('fayl', new File([bayt], 'a.bin')); f.set('kompaniya_id', '8'); f.set('turi', turi); f.set('size', String(bayt.length));
    f.set('operation_id', '11111111-2222-4333-8444-555555555555'); f.set('sha256', [...h].map((x) => x.toString(16).padStart(2, '0')).join(''));
    for (const [k, v] of Object.entries(qoshimcha)) f.set(k, v);
    return yubor('hujjat-yukla', yukla as never, { body: f });
  }
  it.each(['omborchi', 'taminotchi'])('%s nakladnoy surati, PDF, ESF JSON va prixod Excelini saqlaydi', async (r) => {
    rol = r;
    for (const [turi, b] of [['asl_boshqa', JPEG], ['asl_boshqa', PDF], ['asl_boshqa', new TextEncoder().encode('{"a":1}')], ['warehouse_receipt', XLSX]] as const) {
      const { status, json } = await fayl(turi, b);
      expect([turi, status, json.document_id]).toEqual([turi, 200, 50]);
    }
    expect(put).toHaveBeenCalled();
  });
  it.each<[string, string, Uint8Array, Record<string, string>]>([
    ['smeta', 'smeta', XLSX, {}], ['shartnoma', 'shartnoma', PDF, {}], ['F-2', 'f2_hujjat', PDF, {}],
    ['HTML niqobda', 'asl_boshqa', new TextEncoder().encode('<html><script>'), {}],
    ['tizim hujjati maydoni', 'asl_boshqa', PDF, { hujjat_kalit: 'f2:41' }],
  ])('omborchi yuklay olmaydi: %s', async (_n, turi, b, q) => {
    rol = 'omborchi';
    const { status, json } = await fayl(turi, b, q);
    expect([status, json.code]).toEqual([403, 'KIRIM_FAQAT_ASL_FAYL']);
    expect(put).not.toHaveBeenCalled();
  });
  it('usta kirim hujjatini yuklay olmaydi (o\'z ishi surati qoidasi o\'zgarmagan)', async () => {
    expect((await fayl('warehouse_receipt', JPEG)).json.code).toBe('OZ_ISH_FAQAT_SURAT');
  });
});
