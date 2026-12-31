import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { imzola } from './auth';
import { vakolatKeshTozala } from './role-authority';
import { narxNiqob, oynaJadval, oynaKeshTozala } from './oyna-narx';
import { onRequest } from '../api/_middleware';
import { onRequestPost as sb } from '../api/sb';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

/* Kompaniya 3 = subpudratchi. 1000 = kelishuvdan tug'ilgan oyna obyekt, 55 = o'z obyekti, qator 7001 -> oyna, akt 9001 -> oyna. */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'server-only', SESSIYA_KALIT: 'k'.repeat(32) };
type Tana = Record<string, unknown>;
type Sozlama = { rol?: string; ruxsat?: string[]; qamrov?: 'ok' | 'yiqildi' | 'yoq'; qatorlar?: Tana[]; natija?: unknown };

async function yur(path: string, body: Tana | null, s: Sozlama = {}, oxirigacha = false) {
  const rol = s.rol ?? 'prorab';
  const permissions = [...ROLE_PERMISSIONS[rol as 'prorab'], ...(s.ruxsat ?? [])];
  const sorovlar: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (xom: string) => {
    const u = new URL(xom); sorovlar.push(decodeURIComponent(u.pathname + u.search));
    if (u.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 3, effective_role: rol, permissions, explicit_denials: [] }] });
    if (u.pathname.endsWith('/t2_sub_qamrov')) return s.qamrov === 'yiqildi' ? new Response('x', { status: 500 }) : s.qamrov === 'yoq' ? new Response('{}', { status: 404 }) : Response.json([{ oyna_obyekt_id: 1000 }]);
    const id = u.searchParams.get('id'), sel = u.searchParams.get('select');
    if (id && (sel === 'kompaniya_id' || sel === 'obyekt_id')) return Response.json([{ kompaniya_id: 3, obyekt_id: id === 'eq.7001' || id === 'eq.9001' ? 1000 : 55 }]);
    if (u.pathname.includes('/rpc/')) return Response.json(s.natija ?? { ok: true });
    return Response.json(s.qatorlar ?? [], { headers: { 'content-range': `0-0/${(s.qatorlar ?? []).length}` } });
  }));
  const token = await imzola({ rol: 'prorab', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 3, rol: 'prorab' }] } as never, env.SESSIYA_KALIT);
  const request = new Request('https://site' + path, { method: body ? 'POST' : 'GET', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data: Tana = {};
  const next = vi.fn(async () => (oxirigacha ? sb({ request, env, data } as never) : Response.json({ ok: true })));
  const r = await onRequest({ request, env, data, next, waitUntil: () => undefined } as never);
  return { holat: r.status, javob: (await r.json()) as Tana, next, sorovlar };
}
beforeEach(() => { vakolatKeshTozala(); oynaKeshTozala(); });
afterEach(() => vi.unstubAllGlobals());

describe('subpudratchi prorabi: oyna obyektda hajm bor, narx yo\'q', () => {
  it('rol shabloni o\'zgarmagan: prorabda narx.read bor, financial.read yo\'q', () => {
    expect(ROLE_PERMISSIONS.prorab).toContain('narx.read'); expect(ROLE_PERMISSIONS.prorab).not.toContain('financial.read');
  });
  it.each<[string, Tana | null]>([
    ['/api/obyekt-paket?obyekt_id=1000', null], ['/api/obyekt-tugun-summa?obyekt_id=1000', null], ['/api/object-financials?obyekt_id=1000', null],
    ['/api/sb', { soro: 'obyekt_f2_paket_v1', obyekt_id: 1000 }], ['/api/sb', { soro: 'akt_summa_paket_v1', akt_id: 9001 }], ['/api/sb', { soro: 'ai_kontekst', obyekt_id: 1000 }],
    ['/api/sb-yoz', { amal: 'narx_belgila', qator_id: 7001, narx: 1 }], ['/api/ai-savol', { kompaniya_id: 3, savol: 'x' }],
  ])('pul yo\'li rad: %s %j', async (path, body) => {
    const r = await yur(path, body); expect(r.holat).toBe(403); expect(r.next).not.toHaveBeenCalled();
  });
  it('o\'z obyektida va PTO/rahbarda hech narsa o\'zgarmaydi; financial.read berilgan prorabga ochiq', async () => {
    expect((await yur('/api/obyekt-paket?obyekt_id=55', null)).holat).toBe(200);
    for (const s of [{ rol: 'pto' }, { rol: 'rahbar' }, { ruxsat: ['financial.read'] }]) {
      vakolatKeshTozala(); oynaKeshTozala();
      const r = await yur('/api/obyekt-paket?obyekt_id=1000', null, s); expect(r.holat).toBe(200);
      expect(r.sorovlar.some((x) => x.includes('t2_sub_qamrov'))).toBe(false); // boshqa hech kimga ortiqcha so'rov yo'q
    }
  });
  it('hajm yozish yo\'li ochiq qoladi', async () => {
    // Oyna ro'yxati o'qilmasa ham: hajm yozish bu qoidaga bog'liq emas.
    const r = await yur('/api/sb-yoz', { amal: 'usta_fakt_qaror_v1', obyekt_id: 1000, kompaniya_id: 3 }, { qamrov: 'yiqildi' });
    expect(r.holat).toBe(200); expect(r.sorovlar.some((x) => x.includes('t2_sub_qamrov'))).toBe(false);
  });
  it('ro\'yxat o\'qilmasa yopiq (503), modul bazada yo\'q bo\'lsa cheklov yo\'q', async () => {
    expect((await yur('/api/obyekt-paket?obyekt_id=1000', null, { qamrov: 'yiqildi' })).holat).toBe(503);
    vakolatKeshTozala(); oynaKeshTozala();
    expect((await yur('/api/obyekt-paket?obyekt_id=1000', null, { qamrov: 'yoq' })).holat).toBe(200);
  });
  it('jadval o\'qishi uchidan uchigacha: hajm qaytadi, narx va summa null (0 emas)', async () => {
    const r = await yur('/api/sb', { jadval: 't2_qator', filtr: 'obyekt_id=eq.1000', ustunlar: 'id,nom,hajm,narx,summa' }, { qatorlar: [{ id: 7001, nom: 'Beton', hajm: 70.3, narx: 1000.55, summa: 70372 }] }, true);
    expect(r.holat).toBe(200); expect(r.javob.qatorlar).toEqual([{ id: 7001, nom: 'Beton', hajm: 70.3, narx: null, summa: null, narx_yopiq: true }]);
    const b = await yur('/api/sb', { jadval: 't2_obyekt_jami', filtr: 'kompaniya_id=eq.3' }, { qatorlar: [{ id: 1000, nom: 'Oyna', jami: 70372 }, { id: 55, nom: 'O\'zi', jami: 5 }] }, true);
    expect(b.javob.qatorlar).toEqual([{ id: 1000, nom: 'Oyna', jami: null, narx_yopiq: true }, { id: 55, nom: 'O\'zi', jami: 5 }]);
  });
  it('obyekt ustuni so\'ralmasa yoki pul bo\'yicha qidirilsa yopiq obyekt qatorlari bazadan ham olinmaydi', async () => {
    const r = await yur('/api/sb', { jadval: 't2_qator', filtr: 'kompaniya_id=eq.3', ustunlar: 'id,narx' }, { qatorlar: [] }, true);
    expect(r.sorovlar.some((x) => x.includes('or=(obyekt_id.is.null,obyekt_id.not.in.(1000))'))).toBe(true);
    for (const so of [{ filtr: 'obyekt_id=eq.1000&narx=gt.900' }, { filtr: 'obyekt_id=eq.1000', tartib: 'summa.desc' }]) expect(oynaJadval('t2_qator', so, [1000]).filtr).toMatch(/not\.in\.\(1000\)/);
    expect(oynaJadval('t2_qator', { filtr: 'obyekt_id=eq.55&narx=gt.900' }, [1000]).filtr).toBeUndefined();
  });
  it('kompaniya bo\'yicha RPC javobi: faqat yopiq obyekt qatori niqoblanadi, ichma-ich ham', () => {
    expect(narxNiqob({ ok: true, qatorlar: [{ obyekt_id: 1000, hajm: 2, hujjat_jami: 9, aktlar: [{ summa: 9, hajm: 1 }] }, { obyekt_id: 55, summa: 3 }] }, [1000]))
      .toEqual({ ok: true, qatorlar: [{ obyekt_id: 1000, hajm: 2, hujjat_jami: null, aktlar: [{ summa: null, hajm: 1, narx_yopiq: true }], narx_yopiq: true }, { obyekt_id: 55, summa: 3 }] });
    const x = { a: 1 }; expect(narxNiqob(x, undefined)).toBe(x);
  });
});
