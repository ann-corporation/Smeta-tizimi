// @vitest-environment node
/**
 * IKKI FILTR: tanada o'z obyekti / kompaniyasi, `filtr` da esa boshqa kompaniyaniki. Odam A kompaniyada rahbar, B da faqat usta (narx, smeta, F-2 ruxsati yo'q).
 * Darvoza tanadagi raqamga qarab o'tkazsa ham, sb.ts so'rovga faqat RUXSATI BOR kompaniyalarni qo'shadi - B qatorlari hech qaysi shaklda chiqmasligi shart.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequest as middleware } from './_middleware';
import { onRequestPost as sb } from './sb';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vebKeshTozala } from '../_shared/veb-seans';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

const KEY = 'k'.repeat(32), A = 8, B = 9, OB_A = 21, OB_B = 22;
const EGASI: Record<string, number> = { [OB_A]: A, [OB_B]: B };
const QATORLAR = [{ id: 1, obyekt_id: OB_A, kompaniya_id: A, narx: 11, summa: 110, versiya_holat: 'faol' }, { id: 2, obyekt_id: OB_B, kompaniya_id: B, narx: 77, summa: 770, versiya_holat: 'faol' }];
const royxat = (f: string) => f.replace(/^(eq\.|in\.\()/, '').replace(/\)$/, '').split(',').map(Number);
/** PostgREST ning shu sinovga kerak qismi: hamma filtrlar AND bilan. */
const bajar = (p: URLSearchParams) => QATORLAR.filter((q) => (['id', 'obyekt_id', 'kompaniya_id'] as const).every((u) => p.getAll(u).every((f) => (/^(eq\.|in\.\()/.test(f) ? royxat(f).includes(q[u]) : true))));

beforeEach(() => {
  vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
    const u = new URL(String(raw)); const p = u.searchParams;
    if (u.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
      context_kompaniyalar: [{ kompaniya_id: A, effective_role: 'boss', permissions: ROLE_PERMISSIONS.boss }, { kompaniya_id: B, effective_role: 'usta', permissions: ROLE_PERMISSIONS.usta }] });
    if (u.pathname.endsWith('/t2_obyekt')) { const k = EGASI[String(p.get('id')).replace('eq.', '')]; return Response.json(k ? [{ kompaniya_id: k }] : []); }
    if (/\/(t2_qator|t2_akt|t2_akt_qator)$/.test(u.pathname)) return Number(p.get('offset') ?? 0) > 0 ? Response.json([]) : Response.json(bajar(p));
    return Response.json([]);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala(); });

async function oqi(b: Record<string, unknown>) {
  const request = new Request('https://site.test/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: 'sess=' + await imzola({ rol: 'boss', foydalanuvchi_id: 7 }, KEY) }, body: JSON.stringify(b) });
  const ctx = { request, env: { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 's', SESSIYA_KALIT: KEY }, data: {}, waitUntil: vi.fn() } as Record<string, unknown>;
  ctx.next = () => sb(ctx as never);
  const r = await middleware(ctx as never) as Response;
  return { status: r.status, matn: await r.text() };
}

describe('tanadagi raqam bilan filtrdagi raqam har xil bo\'lsa', () => {
  it('nazorat: o\'z kompaniyasi narxi chiqadi (sinov ko\'r emas)', async () => {
    const r = await oqi({ jadval: 't2_qator', filtr: `obyekt_id=eq.${OB_A}` });
    expect(r.status).toBe(200); expect(r.matn).toContain('110');
  });
  for (const jadval of ['t2_qator', 't2_akt', 't2_akt_qator']) for (const filtr of [`obyekt_id=eq.${OB_B}`, `obyekt_id=in.(${OB_A},${OB_B})`, `kompaniya_id=in.(${B})`, 'id=eq.2', ''])
    for (const tana of [{ obyekt_id: OB_A }, { kompaniya_id: A }, { obyekt_id: OB_A, kompaniya_id: A }]) it(`${jadval} «${filtr}» + ${JSON.stringify(tana)}: B puli chiqmaydi`, async () => {
      expect((await oqi({ jadval, filtr, ...tana })).matn).not.toContain('770');
    });
});
