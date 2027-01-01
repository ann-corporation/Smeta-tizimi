import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as kesh } from './kesh';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { KESH_RPC } from '../_shared/kesh-rpc';
import { dataPermission, requestPermission, SCOPED_APIS } from '../_shared/permission-policy';
import { PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); });

type Chaqiriq = { nom: string; body: Record<string, unknown>; method: string };
async function chaqir(body: unknown, opts: { cookie?: boolean; obyektKompaniya?: number | null; upstream?: Response } = {}) {
  const rpc: Chaqiriq[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'boss', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'boss' }] });
    if (url.pathname === '/rest/v1/t2_obyekt') return Response.json(opts.obyektKompaniya === null ? [] : [{ kompaniya_id: opts.obyektKompaniya ?? 17 }]);
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      rpc.push({ nom: url.pathname.split('/').pop()!, body: JSON.parse(String(init?.body ?? '{}')), method: String(init?.method) });
      return opts.upstream ?? Response.json({ ok: true, qatorlar: [{ id: 1 }] });
    }
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: 'boss' as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'boss' }] }, env.SESSIYA_KALIT);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(opts.cookie === false ? {} : { Cookie: 'sess=' + token }) };
  const res = await kesh({ request: new Request('https://test/api/kesh', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), env } as never);
  return { res, rpc };
}

describe('/api/kesh: 6 ta t2_kesh_* o\'ram, POST/RPC, actor sessiyadan', () => {
  it('rahbar paneli: nomli RPC POST, p_actor_id sessiyadan (tanadagisi e\'tiborsiz), javob {ok, natija}', async () => {
    const { res, rpc } = await chaqir({ rpc: 't2_kesh_rahbar_panel_v1', kompaniya_id: 17, obyekt_id: 4, davr_dan: '2026-01', p_actor_id: 999 });
    expect(res.status).toBe(200);
    const j = await res.json() as { ok: boolean; natija: unknown };
    expect(j.ok).toBe(true); expect(j.natija).toEqual({ ok: true, qatorlar: [{ id: 1 }] });
    expect(rpc).toEqual([{ nom: 't2_kesh_rahbar_panel_v1', method: 'POST', body: { p_kompaniya_id: 17, p_obyekt_id: 4, p_davr_dan: '2026-01-01', p_actor_id: 7 } }]);
  });
  it('akt reestri (obyekt, tur) va akt summasi', async () => {
    const a = await chaqir({ rpc: 't2_kesh_akt_reestr_v1', obyekt_id: 5, tur: 'f2' });
    expect(a.rpc[0]).toMatchObject({ nom: 't2_kesh_akt_reestr_v1', body: { p_obyekt_id: 5, p_tur: 'f2', p_actor_id: 7 } });
    const b = await chaqir({ rpc: 't2_kesh_akt_summa_v1', akt_id: 5, p_actor_id: 1 });
    expect(b.rpc[0]).toMatchObject({ nom: 't2_kesh_akt_summa_v1', body: { p_akt_id: 5, p_actor_id: 7 } });
  });
  it('nakopitelniy, ostatka paketi, moliya paketi', async () => {
    expect((await chaqir({ rpc: 't2_kesh_nakopitelniy_v1', obyekt_id: 5, davr: '2026-06', limit: 10, offset: 0, faqat_faol: true })).rpc[0].body)
      .toEqual({ p_obyekt_id: 5, p_davr: '2026-06-01', p_limit: 10, p_offset: 0, p_faqat_faol: true, p_actor_id: 7 });
    expect((await chaqir({ rpc: 't2_kesh_ostatka_paket_v1', kompaniya_id: 17, object_ids: [1, 2] })).rpc[0].body).toEqual({ p_kompaniya_id: 17, p_object_ids: [1, 2], p_actor_id: 7 });
    expect((await chaqir({ rpc: 't2_kesh_financials_v1', kompaniya_id: 17, object_ids: [3] })).rpc[0].body).toEqual({ p_kompaniya_id: 17, p_object_ids: [3], p_actor_id: 7 });
  });
  it.each([['t2_akt_reestr_obyekt_v1'], ['t2_hisob_kesh_tozala_v1'], ['t2_kesh_yoz'], ['rahbar_panel_v1'], [undefined], [42]])('oq ro\'yxatdan tashqari nom RPC ga yetmaydi %#', async (nom) => {
    const { res, rpc } = await chaqir({ rpc: nom, kompaniya_id: 17, obyekt_id: 5, akt_id: 5 });
    expect(res.status).toBe(400); expect(rpc).toHaveLength(0);
  });
  it.each([
    [{ rpc: 't2_kesh_akt_summa_v1', akt_id: 0 }], [{ rpc: 't2_kesh_akt_summa_v1', akt_id: 'x' }], [{ rpc: 't2_kesh_akt_reestr_v1', obyekt_id: 5, tur: 'boshqa' }],
    [{ rpc: 't2_kesh_rahbar_panel_v1', kompaniya_id: 17, davr_dan: 'kecha' }], [{ rpc: 't2_kesh_rahbar_panel_v1' }],
    [{ rpc: 't2_kesh_financials_v1', kompaniya_id: 17, object_ids: [] }], [{ rpc: 't2_kesh_ostatka_paket_v1', kompaniya_id: 17, object_ids: Array.from({ length: 51 }, (_, i) => i + 1) }],
    [{ rpc: 't2_kesh_financials_v1', kompaniya_id: 17, object_ids: [1, -2] }], [{ rpc: 't2_kesh_nakopitelniy_v1', obyekt_id: 5, limit: 99999 }],
  ])('noto\'g\'ri argument RPC ga yetmaydi %#', async (body) => {
    const { res, rpc } = await chaqir(body);
    expect(res.status).toBe(400); expect(rpc).toHaveLength(0);
  });
  it('sessiyasiz 401; JSON bo\'lmagan tana 400; begona kompaniya/obyekt 403 - RPC ga hech narsa yetmaydi', async () => {
    const a = await chaqir({ rpc: 't2_kesh_akt_summa_v1', akt_id: 5 }, { cookie: false });
    expect(a.res.status).toBe(401); expect(a.rpc).toHaveLength(0);
    expect((await chaqir('[1]')).res.status).toBe(400);
    const b = await chaqir({ rpc: 't2_kesh_rahbar_panel_v1', kompaniya_id: 99 });
    expect(b.res.status).toBe(403); expect(b.rpc).toHaveLength(0);
    const c = await chaqir({ rpc: 't2_kesh_akt_reestr_v1', obyekt_id: 5 }, { obyektKompaniya: 99 });
    expect(c.res.status).toBe(403); expect(c.rpc).toHaveLength(0);
    const d = await chaqir({ rpc: 't2_kesh_akt_reestr_v1', obyekt_id: 5 }, { obyektKompaniya: null });
    expect(d.res.status).toBe(403); expect(d.rpc).toHaveLength(0);
  });
  it('baza rad etsa (403/ichki xato) xom matn brauzerga chiqmaydi', async () => {
    const { res } = await chaqir({ rpc: 't2_kesh_akt_summa_v1', akt_id: 5 }, { upstream: new Response('{"code":"42501","message":"secret detail"}', { status: 403 }) });
    expect(res.status).toBe(403);
    expect(JSON.stringify(await res.json())).not.toContain('secret detail');
  });
});

describe('/api/kesh: siyosat va sb kafolati', () => {
  it('darvoza (SCOPED_APIS) va ruxsat: har o\'ram asl o\'qish ruxsatiga bog\'liq, hammasi ma\'lum capability', () => {
    expect(SCOPED_APIS.has('kesh')).toBe(true);
    for (const nom of KESH_RPC) for (const p of String(requestPermission('kesh', 'POST', { rpc: nom }, new URLSearchParams())).split('|')) expect(PERMISSIONS, nom).toContain(p);
    // Obyekt daraxti buxgalterga ham: /api/sb dagi obyekt ro'yxati bilan bir xil qaror (20270303210990).
    expect(requestPermission('kesh', 'POST', { rpc: 't2_kesh_iyerarxiya_v1' }, new URLSearchParams())).toBe(requestPermission('sb', 'POST', { jadval: 't2_obyekt' }, new URLSearchParams()));
    expect(requestPermission('kesh', 'POST', { rpc: 't2_kesh_akt_summa_v1' }, new URLSearchParams())).toBe(dataPermission('akt_summa_paket_v1', false));
    expect(requestPermission('kesh', 'POST', { rpc: 't2_kesh_rahbar_panel_v1' }, new URLSearchParams())).toBe(dataPermission('rahbar_panel_v1', false));
  });
  it('/api/sb o\'zgarmagan: GET-proksi, t2_kesh_* o\'ramlari unda YO\'Q (yozuvchi funksiya sb orqali chaqirilmaydi)', () => {
    const src = readFileSync(resolve(process.cwd(), 'functions/api/sb.ts'), 'utf8');
    expect(src).not.toMatch(/t2_kesh_/);
    expect(src).toMatch(/GET bilan chaqiriladi, POST bilan EMAS/);
  });
});

describe('/api/kesh: ogir nakopitelniy uzilsa - fon navbatiga, 502 emas', () => {
  it('upstream 5xx: t2_kesh_navbatga_v1 chaqiriladi va {ok, natija:{hisoblanmoqda}} qaytadi', async () => {
    const { res, rpc } = await chaqir({ rpc: 't2_kesh_nakopitelniy_v1', obyekt_id: 153, limit: 500 }, { upstream: new Response('timeout', { status: 500 }) });
    expect(res.status).toBe(200);
    const j = await res.json() as { ok: boolean; natija: { hisoblanmoqda?: boolean } };
    expect(j.ok).toBe(true); expect(j.natija.hisoblanmoqda).toBe(true);
    expect(rpc.map((x) => x.nom)).toEqual(['t2_kesh_nakopitelniy_v1', 't2_kesh_navbatga_v1']);
    expect(rpc[1].body).toMatchObject({ p_obyekt_id: 153, p_actor_id: 7, p_og_ir: true });
  });
  it('boshqa o\'ram 5xx berganda oldingidek xato (navbatga yozilmaydi)', async () => {
    const { res, rpc } = await chaqir({ rpc: 't2_kesh_akt_summa_v1', akt_id: 5 }, { upstream: new Response('x', { status: 500 }) });
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(rpc.map((x) => x.nom)).toEqual(['t2_kesh_akt_summa_v1']);
  });
});
