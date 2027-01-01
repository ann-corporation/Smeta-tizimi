import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';
import { writeCommandPermission } from '../_shared/write-command-policy';
import { dataPermission } from '../_shared/permission-policy';

/** Qurilish maydoni (20270212014100): shlyuz shakli, actor sessiyadan, ruxsat reyestri, FUNKSIYA_YOQ (migratsiya qo'llanmagan). */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '22222222-2222-4222-8222-222222222222';
const IZIN: Record<string, string[]> = {
  usta: ['company.read', 'object.read', 'document.read', 'fakt.read', 'self.work.read', 'self.work.write'],
  brigadir: ['company.read', 'object.read', 'document.read', 'fakt.read', 'self.work.read', 'self.work.write', 'hr.tabel.write'],
  prorab: ['company.read', 'object.read', 'document.read', 'document.write', 'fakt.read', 'fakt.write', 'smeta.write', 'hr.tabel.write', 'procurement.write'],
  kuzatuvchi: ['company.read', 'object.read', 'document.read', 'fakt.read'],
};
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

async function chaqir(body: unknown, { rol = 'prorab', rpcJavob = { ok: true, id: 1 } as unknown, rpcStatus = 200 }: { rol?: string; rpcJavob?: unknown; rpcStatus?: number } = {}) {
  const rpc: { yol: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol, faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions: IZIN[rol] ?? [] }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (url.pathname === '/rest/v1/t2_obyekt') return Response.json([{ id: 5, kompaniya_id: 17 }]);
    if (url.pathname === '/rest/v1/t2_naryad') return Response.json([{ id: 9, kompaniya_id: 17 }]);
    if (url.pathname === '/rest/v1/t2_qator') return Response.json([{ id: 301, kompaniya_id: 17 }, { id: 302, kompaniya_id: 17 }]);
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      rpc.push({ yol: url.pathname, body: init?.body ? JSON.parse(String(init.body)) : {} });
      return rpcStatus === 200 ? Response.json(rpcJavob) : new Response(JSON.stringify(rpcJavob), { status: rpcStatus });
    }
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: rol as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] }, env.SESSIYA_KALIT);
  const res = await yozish({ request: new Request('https://test/api/sb-yoz', { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never);
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}

describe('maydon_* ruxsat reyestri', () => {
  it('RPC bilan bir xil capability', () => {
    expect(writeCommandPermission('maydon_brigada_saqla_v1')).toBe('hr.tabel.write');
    expect(writeCommandPermission('maydon_brigada_azo_v1')).toBe('hr.tabel.write');
    expect(writeCommandPermission('maydon_davomat_yoz_v1')).toBe('hr.tabel.write');
    expect(writeCommandPermission('maydon_prostoy_yoz_v1')).toBe('self.work.write|fakt.write');
    expect(writeCommandPermission('maydon_prostoy_bekor_v1')).toBe('self.work.write|fakt.write');
    expect(writeCommandPermission('maydon_material_sorov_v1')).toBe('self.work.write|procurement.write');
    expect(writeCommandPermission('maydon_naryad_imzo_v1')).toBe('self.work.write|smeta.write');
    expect(writeCommandPermission('maydon_kunlik_hisobot_v1')).toBe('fakt.write');
    expect(dataPermission('maydon_ol_v1', false, {})).toBe('fakt.read');
  });
});

describe('maydon_* yozish shlyuzi', () => {
  it('master to\'xtalish yozadi: {ok:true}, actor sessiyadan, faqat oq ro\'yxat', async () => {
    const { res, rpc, json } = await chaqir({ amal: 'maydon_prostoy_yoz_v1', kompaniya_id: 17, operation_id: OP, obyekt_id: 5, sana: '2026-12-20', soat: 3.5, sabab: 'ob_havo', qator_id: 301, p_actor_id: 999, ortiqcha: 1 }, { rol: 'usta' });
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(rpc[0].yol).toBe('/rest/v1/rpc/t2_maydon_prostoy_yoz_v1');
    expect(rpc[0].body).toEqual({ p_actor_id: 7, p_kompaniya_id: 17, p_operation_id: OP, p_obyekt_id: 5, p_sana: '2026-12-20', p_soat: 3.5, p_sabab: 'ob_havo', p_javobgar: null, p_qator_id: 301, p_brigada_id: null, p_odam_soni: null, p_izoh: null });
  });
  it('master talabnomasi: ish -> resurs -> miqdor', async () => {
    const { res, rpc } = await chaqir({ amal: 'maydon_material_sorov_v1', kompaniya_id: 17, operation_id: OP, obyekt_id: 5, ish_qator_id: 301, resurs_qator_id: 302, miqdor: 4.5 }, { rol: 'usta' });
    expect(res.status).toBe(200);
    expect(rpc[0].body).toEqual({ p_actor_id: 7, p_kompaniya_id: 17, p_operation_id: OP, p_obyekt_id: 5, p_ish_qator_id: 301, p_resurs_qator_id: 302, p_miqdor: 4.5, p_kerak_sana: null, p_izoh: null });
  });
  it('brigadir tabel yozadi', async () => {
    const { res, rpc } = await chaqir({ amal: 'maydon_davomat_yoz_v1', kompaniya_id: 17, operation_id: OP, obyekt_id: 5, sana: '2026-12-20', qatorlar: [{ kadr_id: 501, soat: 8 }, { kadr_id: 502, soat: 0, sabab: 'kasal' }, { kadr_id: 503, ochir: true }] }, { rol: 'brigadir' });
    expect(res.status).toBe(200);
    expect(rpc[0].body.p_qatorlar).toEqual([{ kadr_id: 501, soat: 8, sabab: null, izoh: null }, { kadr_id: 502, soat: 0, sabab: 'kasal', izoh: null }, { kadr_id: 503, ochir: true }]);
  });
  it('usta tabel yoza olmaydi (hr.tabel.write yo\'q) вЂ” RPC chaqirilmaydi', async () => {
    const { res, rpc } = await chaqir({ amal: 'maydon_davomat_yoz_v1', kompaniya_id: 17, operation_id: OP, obyekt_id: 5, sana: '2026-12-20', qatorlar: [{ kadr_id: 501, soat: 8 }] }, { rol: 'usta' });
    expect(rpc).toHaveLength(0); expect(res.status).toBeGreaterThanOrEqual(400);
  });
  it('imzo: ko\'rilgan versiya bo\'lsa uzatiladi, bo\'lmasa parametr umuman ketmaydi (eski baza)', async () => {
    const so = { amal: 'maydon_naryad_imzo_v1', kompaniya_id: 17, operation_id: OP, naryad_id: 9, rol: 'master' };
    const a = await chaqir({ ...so, versiya: 4 }, { rol: 'usta' }); const b = await chaqir(so, { rol: 'usta' });
    expect(a.rpc[0].body).toMatchObject({ p_naryad_id: 9, p_versiya: 4 }); expect('p_versiya' in b.rpc[0].body).toBe(false);
  });
  it('kuzatuvchi to\'xtalish ham, imzo ham yoza olmaydi', async () => {
    const a = await chaqir({ amal: 'maydon_prostoy_yoz_v1', kompaniya_id: 17, operation_id: OP, obyekt_id: 5, sana: '2026-12-20', soat: 1, sabab: 'texnika' }, { rol: 'kuzatuvchi' });
    const b = await chaqir({ amal: 'maydon_naryad_imzo_v1', kompaniya_id: 17, operation_id: OP, naryad_id: 9, rol: 'master' }, { rol: 'kuzatuvchi' });
    expect(a.rpc).toHaveLength(0); expect(b.rpc).toHaveLength(0);
  });
  it.each([
    ['operation_id yo\'q', { amal: 'maydon_prostoy_bekor_v1', kompaniya_id: 17, operation_id: 'x', prostoy_id: 3, sabab: 'xato' }],
    ['soat 25', { amal: 'maydon_prostoy_yoz_v1', kompaniya_id: 17, operation_id: OP, obyekt_id: 5, sana: '2026-12-20', soat: 25, sabab: 'texnika' }],
    ['imzo roli noma\'lum', { amal: 'maydon_naryad_imzo_v1', kompaniya_id: 17, operation_id: OP, naryad_id: 9, rol: 'direktor' }],
    ['imzo versiyasi noto\'g\'ri', { amal: 'maydon_naryad_imzo_v1', kompaniya_id: 17, operation_id: OP, naryad_id: 9, rol: 'master', versiya: 'x' }],
    ['tabel qatorsiz', { amal: 'maydon_davomat_yoz_v1', kompaniya_id: 17, operation_id: OP, obyekt_id: 5, sana: '2026-12-20', qatorlar: [] }],
  ])('%s вЂ” 400, RPC yo\'q', async (_n, body) => {
    const { res, rpc } = await chaqir(body);
    expect(res.status).toBe(400); expect(rpc).toHaveLength(0);
  });
  it('migratsiya qo\'llanmagan (PGRST202) вЂ” 501 FUNKSIYA_YOQ, xom matn qaytmaydi', async () => {
    const { res, json } = await chaqir({ amal: 'maydon_kunlik_hisobot_v1', kompaniya_id: 17, operation_id: OP, obyekt_id: 5, sana: '2026-12-20', bolimlar: {} },
      { rpcStatus: 404, rpcJavob: { code: 'PGRST202', message: 'Could not find the function public.t2_maydon_kunlik_hisobot_v1' } });
    expect(res.status).toBe(501);
    expect(json.code).toBe('FUNKSIYA_YOQ');
    expect(JSON.stringify(json)).not.toContain('Could not find');
  });
});



describe('maydon_ol_v1 (o\'qish)', () => {
  async function oqi(body: unknown, rpcStatus = 200, rol = 'usta') {
    const { onRequestPost: oqish } = await import('./sb');
    const yol: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
      const url = new URL(String(raw));
      if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol, faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions: IZIN[rol] ?? [] }] });
      if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
      if (url.pathname === '/rest/v1/t2_obyekt') return Response.json([{ id: 5, kompaniya_id: 17 }]);
      if (url.pathname.startsWith('/rest/v1/rpc/')) {
        yol.push(url.pathname + url.search);
        return rpcStatus === 200 ? Response.json({ ok: true, bolim: 'prostoy', qatorlar: [] }) : new Response('{"code":"PGRST202","message":"Could not find"}', { status: rpcStatus });
      }
      throw new Error('Unexpected upstream ' + url.pathname);
    }));
    const token = await imzola({ rol: rol as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] }, env.SESSIYA_KALIT);
    const res = await oqish({ request: new Request('https://test/api/sb', { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never);
    return { res, yol, json: await res.json() as Record<string, unknown> };
  }
  it('{ok:true}: actor sessiyadan, filtr oq ro\'yxat', async () => {
    const { json, yol } = await oqi({ soro: 'maydon_ol_v1', kompaniya_id: 17, bolim: 'prostoy', filtr: { obyekt_id: 5, dan: '2026-12-01', gacha: '2026-12-20', ortiqcha: 'x' }, p_actor_id: 999 });
    expect(json.ok).toBe(true);
    const q = new URL('https://x' + yol[0]);
    expect(q.pathname).toBe('/rest/v1/rpc/t2_maydon_ol_v1');
    expect(q.searchParams.get('p_actor_id')).toBe('7');
    expect(q.searchParams.get('p_bolim')).toBe('prostoy');
    expect(JSON.parse(q.searchParams.get('p_filtr') || '{}')).toEqual({ obyekt_id: 5, dan: '2026-12-01', gacha: '2026-12-20' });
  });
  it('noma\'lum bo\'lim va yomon sana RPC ga yetmaydi', async () => {
    expect((await oqi({ soro: 'maydon_ol_v1', kompaniya_id: 17, bolim: 'pul', filtr: {} })).yol).toHaveLength(0);
    expect((await oqi({ soro: 'maydon_ol_v1', kompaniya_id: 17, bolim: 'davomat', filtr: { obyekt_id: 5, dan: '20.12.2026' } })).yol).toHaveLength(0);
  });
  it('migratsiya qo\'llanmagan — FUNKSIYA_YOQ', async () => {
    const { json } = await oqi({ soro: 'maydon_ol_v1', kompaniya_id: 17, bolim: 'brigadalar', filtr: {} }, 404);
    expect(json.ok).toBe(false);
    expect(json.code).toBe('FUNKSIYA_YOQ');
  });
});