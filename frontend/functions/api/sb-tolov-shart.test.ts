import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { onRequestPost as oqish } from './sb';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';
import { writeCommandPermission } from '../_shared/write-command-policy';
import { dataPermission } from '../_shared/permission-policy';

/** Ushlanma/avans/kafolat parametrlari va yakuniy qabul sanasi: shlyuz shakli, actor sessiyadan, ruxsat, FUNKSIYA_YOQ. */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '33333333-3333-4333-8333-333333333333';
const IZIN: Record<string, string[]> = {
  bugalter: ['company.read', 'object.read', 'document.read', 'financial.read', 'financial.write'],
  kuzatuvchi: ['company.read', 'object.read', 'document.read', 'financial.read'],
  usta: ['company.read', 'object.read', 'document.read', 'fakt.read'],
};
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

async function chaqir(qaysi: 'sb' | 'sb-yoz', body: unknown, { rol = 'bugalter', status = 200, egasi = 17 }: { rol?: string; status?: number; egasi?: number } = {}) {
  const rpc: Array<{ yol: string; q: URLSearchParams; body: Record<string, unknown>; metod: string }> = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol, faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions: IZIN[rol] ?? [] }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (url.pathname === '/rest/v1/t2_shartnoma') return Response.json([{ id: 9, kompaniya_id: egasi }]);
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      rpc.push({ yol: url.pathname.split('/').pop()!, q: url.searchParams, body: init?.body ? JSON.parse(String(init.body)) : {}, metod: init?.method ?? 'GET' });
      return status === 200 ? Response.json({ ok: true, id: 9, versiya: 4 }) : new Response('{"code":"PGRST202","message":"Could not find the function"}', { status });
    }
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: rol as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] }, env.SESSIYA_KALIT);
  const so = { request: new Request('https://test/api/' + qaysi, { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never;
  const res = await (qaysi === 'sb' ? oqish(so) : yozish(so));
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}
const PARAM = { amal: 'shartnoma_tolov_param_v1', kompaniya_id: 17, shartnoma_id: 9, kutilgan_versiya: 3, operation_id: OP };
const QABUL = { amal: 'shartnoma_tolov_qabul_yoz_v1', kompaniya_id: 17, shartnoma_id: 9, kutilgan_versiya: 3, operation_id: OP, sana: '2026-06-30', hujjat_ref: ' Акт № 5 ' };

describe('ruxsat reyestri', () => {
  it('yozish — financial.write, o‘qish — financial.read', () => {
    expect(writeCommandPermission('shartnoma_tolov_param_v1')).toBe('financial.write');
    expect(writeCommandPermission('shartnoma_tolov_qabul_yoz_v1')).toBe('financial.write');
    expect(dataPermission('shartnoma_tolov_qabul_holat_v1', false, {})).toBe('financial.read');
    expect(dataPermission('tolov_zanjir_v1', false, {})).toBe('financial.read');
  });
});

describe('shartnoma_tolov_param_v1', () => {
  it('faqat oq ro‘yxat kalitlari; null (belgilanmagan) null bo‘lib o‘tadi, yo‘q kalit qo‘shilmaydi; actor sessiyadan', async () => {
    const { res, rpc } = await chaqir('sb-yoz', { ...PARAM, param: { retention_foiz: 5, kafolat_oy: null, yakuniy_qabul_sana: '2026-01-01', ortiqcha: 1 }, p_actor_id: 999 });
    expect(res.status).toBe(200);
    expect(rpc[0].yol).toBe('t2_shartnoma_tolov_param_v1');
    expect(rpc[0].body).toEqual({ p_actor_id: 7, p_kompaniya_id: 17, p_shartnoma_id: 9, p_kutilgan_versiya: 3, p_param: { retention_foiz: 5, kafolat_oy: null }, p_manba: 'qolda', p_tasdiq: false, p_operation_id: OP });
  });
  it.each([
    ['satr foiz', { ...PARAM, param: { retention_foiz: '5' } }], ['noma‘lum baza', { ...PARAM, param: { retention_baza: 'f2' } }], ['bo‘sh param', { ...PARAM, param: {} }],
    ['versiyasiz', { ...PARAM, kutilgan_versiya: null, param: { retention_foiz: 5 } }], ['operation_id yo‘q', { ...PARAM, operation_id: 'x', param: { retention_foiz: 5 } }],
  ])('%s — 400, RPC chaqirilmaydi', async (_n, b) => {
    const { res, rpc } = await chaqir('sb-yoz', b);
    expect(res.status).toBe(400); expect(rpc).toHaveLength(0);
  });
});

describe('shartnoma_tolov_qabul_yoz_v1', () => {
  it('sana va hujjat asosi o‘tadi', async () => {
    const { rpc } = await chaqir('sb-yoz', QABUL);
    expect(rpc[0].yol).toBe('t2_shartnoma_tolov_qabul_yoz_v1');
    expect(rpc[0].body).toEqual({ p_actor_id: 7, p_kompaniya_id: 17, p_shartnoma_id: 9, p_sana: '2026-06-30', p_hujjat_ref: 'Акт № 5', p_sabab: null, p_kutilgan_versiya: 3, p_operation_id: OP });
  });
  it('bekor qilish faqat aniq null bilan; sana kaliti yo‘q yoki buzuq — 400 (jimgina bekor bo‘lmaydi)', async () => {
    expect((await chaqir('sb-yoz', { ...QABUL, sana: null, sabab: 'xato' })).rpc[0].body).toMatchObject({ p_sana: null, p_sabab: 'xato' });
    const { sana: _s, ...sanasiz } = QABUL;
    for (const b of [sanasiz, { ...QABUL, sana: '' }, { ...QABUL, sana: '30.06.2026' }]) {
      const { res, rpc } = await chaqir('sb-yoz', b); expect(res.status).toBe(400); expect(rpc).toHaveLength(0);
    }
  });
  it('yozish huquqi yo‘q yoki shartnoma boshqa kompaniyaniki — RPC chaqirilmaydi', async () => {
    for (const o of [{ rol: 'kuzatuvchi' }, { egasi: 18 }]) { const { res, rpc } = await chaqir('sb-yoz', QABUL, o); expect(res.status).toBe(403); expect(rpc).toHaveLength(0); }
  });
  it('migratsiya qo‘llanmagan — 501 FUNKSIYA_YOQ, xom matn qaytmaydi', async () => {
    const { res, json } = await chaqir('sb-yoz', QABUL, { status: 404 });
    expect(res.status).toBe(501); expect(json.code).toBe('FUNKSIYA_YOQ'); expect(JSON.stringify(json)).not.toContain('Could not find');
  });
});

describe('o‘qish: hisob va yakuniy qabul', () => {
  it.each(['tolov_zanjir_v1', 'shartnoma_tolov_qabul_holat_v1'])('%s — bitta shartnoma, actor sessiyadan', async (soro) => {
    const { json, rpc } = await chaqir('sb', { soro, kompaniya_id: 17, shartnoma_id: 9, p_actor_id: 999 });
    expect(json.ok).toBe(true);
    expect(rpc[0].yol).toBe('t2_' + soro);
    expect(Object.fromEntries(rpc[0].q)).toEqual({ p_kompaniya_id: '17', p_actor_id: '7', p_shartnoma_id: '9' });
  });
  it('shartnomasiz so‘rov (butun kompaniya) bazaga bormaydi', async () => {
    const { json, rpc } = await chaqir('sb', { soro: 'tolov_zanjir_v1', kompaniya_id: 17 });
    expect(json.ok).toBe(false); expect(rpc).toHaveLength(0);
  });
  it('funksiya yo‘q — FUNKSIYA_YOQ', async () => {
    for (const soro of ['tolov_zanjir_v1', 'shartnoma_tolov_qabul_holat_v1']) expect((await chaqir('sb', { soro, kompaniya_id: 17, shartnoma_id: 9 }, { status: 404 })).json.code).toBe('FUNKSIYA_YOQ');
  });
  it('moliya ruxsati yo‘q rolga hisob berilmaydi', async () => {
    const { rpc } = await chaqir('sb', { soro: 'tolov_zanjir_v1', kompaniya_id: 17, shartnoma_id: 9 }, { rol: 'usta' });
    expect(rpc).toHaveLength(0);
  });
});
