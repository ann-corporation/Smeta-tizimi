// @vitest-environment node
/**
 * Ustaning O'Z ISHI surati (kunlik hisobot, foto-dalil) - middleware + kanonik yuklash handleri birga.
 * document.write KENGAYTIRILMAGAN: rol ruxsatlari t2_role_permissions_v2 (20270212004905) dan so'zma-so'z.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequest as middleware } from './_middleware';
import { onRequestPost as yukla } from './hujjat-yukla';
import { onRequestPost as mobil } from './mobil/yukla';
import { imzola } from '../_shared/auth';
import { base64url, deviceHash, ANDROID_ORIGIN } from '../_shared/desktop-device';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vebKeshTozala } from '../_shared/veb-seans';

const ROL: Record<string, string[]> = {
  usta: ['company.read', 'object.read', 'document.read', 'fakt.read', 'self.work.read', 'self.work.write'],
  brigadir: ['company.read', 'object.read', 'document.read', 'fakt.read', 'self.work.read', 'self.work.write', 'hr.tabel.write'],
  haydovchi: ['company.read', 'self.work.read', 'self.work.write', 'logistics.trip', 'machinery.log'],
  kuzatuvchi: ['company.read', 'project.read', 'object.read', 'document.read'],
  prorab: ['company.read', 'object.read', 'object.write', 'document.read', 'document.write', 'fakt.write'],
};
const KEY = 'k'.repeat(32);
const token = base64url(new Uint8Array(32).fill(33));
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

let azoliklar: { kompaniya_id: number; rol: string }[] = [];
let biriktirilgan: number[] = [];
let rpclar: { nom: string; args: Record<string, unknown> }[] = [];
let put = vi.fn(async () => ({}));

beforeEach(() => {
  azoliklar = [{ kompaniya_id: 8, rol: 'usta' }]; biriktirilgan = [21]; rpclar = []; put = vi.fn(async () => ({}));
  vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const u = new URL(String(raw));
    const b = init?.body ? JSON.parse(String(init.body)) : {};
    const nom = u.pathname.split('/rpc/')[1];
    if (nom) rpclar.push({ nom, args: b });
    if (nom === 't2_desktop_qurilma_tekshir_v2') return Response.json(b.p_token_hash === await deviceHash(token)
      ? { ok: true, device_id: '00000000-0000-4000-8000-000000000001', foydalanuvchi_id: 7, tugaydi: Date.now() + 86400_000, sessiya_exp: Date.now() + 86400_000, versiya: 1 } : { ok: false });
    if (nom === 't2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
      context_kompaniyalar: azoliklar.map((a) => ({ kompaniya_id: a.kompaniya_id, effective_role: a.rol, permissions: ROL[a.rol] })) });
    if (u.pathname.endsWith('/rest/v1/t2_obyekt')) return Response.json([{ kompaniya_id: 8 }]);
    if (u.pathname.endsWith('/rest/v1/t2_obyekt_foydalanuvchi_ruxsat')) {
      const obyekt = Number(u.searchParams.get('obyekt_id')!.slice(3));
      const men = u.searchParams.get('foydalanuvchi_id') === 'eq.7' && u.searchParams.get('holat') === 'eq.faol';
      return Response.json(men && biriktirilgan.includes(obyekt) ? [{ obyekt_id: obyekt }] : []);
    }
    if (nom === 't2_document_canonical_reserve_v1') return Response.json({ ok: true, document_id: 50, r2_key: 'docs/8/_/21/d50/r1', canonical_storage_status: 'reserved' });
    if (nom === 't2_document_canonical_share_v1') return Response.json({ ok: false, code: 'NO_SHARED_SOURCE' });
    if (nom === 't2_document_canonical_finalize_v1') return Response.json({ ok: true, revision_seq: 1, sha256: 'x', sha256_verified: true, versiya: 1 });
    return Response.json({ ok: true });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala(); });

const env = () => ({ SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: KEY, GAS_URL: 'https://synthetic.invalid', GAS_TOKEN: 's',
  R2_CANONICAL: { put, get: vi.fn(), head: vi.fn(), delete: vi.fn() } as unknown as R2Bucket });
async function sha(b: Uint8Array) { const d = await crypto.subtle.digest('SHA-256', b); return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join(''); }

type Opt = { turi?: string; kompaniya?: number; obyekt?: number | null; bayt?: Uint8Array; nom?: string; mime?: string; qoshimcha?: Record<string, string>; query?: string };
async function forma(o: Opt) {
  const bayt = o.bayt ?? JPEG;
  const f = new FormData();
  f.set('fayl', new File([bayt], o.nom ?? 'foto.jpg', { type: o.mime ?? 'image/jpeg' }));
  f.set('kompaniya_id', String(o.kompaniya ?? 8));
  if (o.obyekt !== null) f.set('obyekt_id', String(o.obyekt ?? 21));
  f.set('turi', o.turi ?? 'foto_dalil');
  f.set('operation_id', '11111111-2222-4333-8444-555555555555'); f.set('sha256', await sha(bayt)); f.set('size', String(bayt.length));
  for (const [k, v] of Object.entries(o.qoshimcha ?? {})) f.set(k, v);
  return f;
}
/** Sayt yo'li: brauzer -> middleware -> /api/hujjat-yukla. */
async function sayt(o: Opt = {}) {
  const sess = await imzola({ rol: 'prorab', foydalanuvchi_id: 7 }, KEY);
  const request = new Request('https://site.test/api/hujjat-yukla' + (o.query ?? ''), { method: 'POST', headers: { Cookie: 'sess=' + sess }, body: await forma(o) });
  const ctx = { request, env: env(), data: {}, waitUntil: vi.fn() } as Record<string, unknown>;
  ctx.next = () => yukla(ctx as never);
  const res = await middleware(ctx as never);
  return { res, json: await res.json() as Record<string, any> };
}
/** Android yo'li: qurilma Bearer -> /api/mobil/yukla -> o'sha middleware -> o'sha handler. */
async function android(o: Opt = {}) {
  const enc = new Request('https://x', { method: 'POST', body: await forma(o) });
  const body = new Uint8Array(await enc.arrayBuffer());
  const obyekt = o.obyekt === null ? '' : `&obyekt_id=${o.obyekt ?? 21}`;
  const request = new Request(`https://site.test/api/mobil/yukla?kompaniya_id=${o.kompaniya ?? 8}${obyekt}`, { method: 'POST', body,
    headers: { Authorization: 'Bearer ' + token, Origin: ANDROID_ORIGIN, 'Content-Type': enc.headers.get('Content-Type')!, 'Content-Length': String(body.byteLength) } });
  const res = await mobil({ request, env: env(), data: {}, next: vi.fn(), waitUntil: vi.fn() } as never);
  return { res, json: await res.json() as Record<string, any> };
}
const reserve = () => rpclar.find((x) => x.nom === 't2_document_canonical_reserve_v1');

describe.each(['usta', 'brigadir'])('%s: o\'z ishining surati (document.write YO\'Q)', (rol) => {
  beforeEach(() => { azoliklar = [{ kompaniya_id: 8, rol }]; });
  it('sayt «Bugun» kunlik hisobot surati (turi=hujjat)', async () => {
    const { res, json } = await sayt({ turi: 'hujjat' });
    expect(res.status).toBe(200);
    expect(json).toMatchObject({ ok: true, document_id: 50 });
    expect(reserve()!.args).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 8, p_obyekt_id: 21 });
    expect(put).toHaveBeenCalledTimes(1);
  });
  it('sayt foto-dalil (naryad surati, turi=foto_dalil)', async () => {
    const { res, json } = await sayt();
    expect(res.status).toBe(200);
    expect(json.document_id).toBe(50);
  });
  it('Android ilova foto-dalil (/api/mobil/yukla)', async () => {
    const { res, json } = await android();
    expect(res.status).toBe(200);
    expect(json.document_id).toBe(50);
  });
});

describe('o\'z ishi yo\'lining chegaralari', () => {
  const rad = async (o: Opt, code: string, status = 403) => {
    const { res, json } = await sayt(o);
    expect([res.status, json.code]).toEqual([status, code]);
    expect(reserve()).toBeUndefined();
    expect(put).not.toHaveBeenCalled();
  };
  it('biriktirilmagan obyekt - rad', () => rad({ obyekt: 22 }, 'OBYEKT_BIRIKTIRILMAGAN'));
  it('biriktirilmagan obyekt - Android yo\'lida ham rad', async () => {
    biriktirilgan = [];
    const { res, json } = await android();
    expect([res.status, json.code]).toEqual([403, 'OBYEKT_BIRIKTIRILMAGAN']);
    expect(reserve()).toBeUndefined();
  });
  it('obyektsiz - rad', () => rad({ obyekt: null }, 'OZ_ISH_FAQAT_SURAT'));
  it.each(['smeta', 'shartnoma', 'f2_hujjat', 'f3', 'asl_boshqa'])('boshqa hujjat turi (%s) - rad', (turi) => rad({ turi }, 'OZ_ISH_FAQAT_SURAT'));
  it('PDF foto_dalil niqobida - rad (baytlar tekshiriladi)', () => rad({ bayt: new TextEncoder().encode('%PDF-1.7 soxta'), nom: 'a.jpg' }, 'OZ_ISH_FAQAT_SURAT'));
  it.each<Record<string, string>>([{ hujjat_kalit: 'f2:41' }, { manba_turi: 'f2' }, { korinish_nom: 'F-2' }, { shartnoma_id: '5' }, { loyiha_id: '3' }, { revision: '2' }])('tizim hujjati maydoni %o - rad', (q) => rad({ qoshimcha: q }, 'OZ_ISH_FAQAT_SURAT'));
  it('12 MB dan katta surat - rad', async () => {
    const katta = new Uint8Array(12 * 1024 * 1024 + 1); katta.set(JPEG);
    await rad({ bayt: katta }, 'FILE_TOO_LARGE', 413);
  });
  it('kuzatuvchi (self.work.write ham yo\'q) - rad', async () => {
    azoliklar = [{ kompaniya_id: 8, rol: 'kuzatuvchi' }];
    await rad({}, 'PERMISSION_DENIED');
  });
  it('query da boshqa kompaniya ko\'rsatib formadagi kompaniyada document.write olib bo\'lmaydi', async () => {
    azoliklar = [{ kompaniya_id: 3, rol: 'prorab' }, { kompaniya_id: 8, rol: 'usta' }];
    await rad({ query: '?kompaniya_id=3', turi: 'smeta' }, 'OZ_ISH_FAQAT_SURAT');
  });
  it('a\'zo bo\'lmagan kompaniya formada - rad', async () => {
    azoliklar = [{ kompaniya_id: 3, rol: 'prorab' }];
    await rad({ query: '?kompaniya_id=3', kompaniya: 8 }, 'PERMISSION_DENIED');
  });
  it('prorab (document.write) - avvalgidek istalgan hujjat, biriktirish so\'ralmaydi', async () => {
    azoliklar = [{ kompaniya_id: 8, rol: 'prorab' }]; biriktirilgan = [];
    const { res } = await sayt({ turi: 'smeta', nom: 'x.xls', mime: 'application/vnd.ms-excel', bayt: new TextEncoder().encode('smeta') });
    expect(res.status).toBe(200);
    expect(rpclar.some((x) => x.nom === 't2_obyekt_foydalanuvchi_ruxsat')).toBe(false);
  });
});
