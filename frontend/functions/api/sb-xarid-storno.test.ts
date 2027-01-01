import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { onRequestPost as oqish } from './sb';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';
import { writeCommandPermission } from '../_shared/write-command-policy';
import { dataPermission } from '../_shared/permission-policy';

/** Xarid kirimini qaytarish va zanjir (20270303131000): shlyuz shakli, actor sessiyadan, argument nomlari migratsiya imzosi bilan bir xil, FUNKSIYA_YOQ. */
const SQL = readFileSync(join(process.cwd(), '../supabase/migrations/20270303131000_t2_zayavka_xarid_storno_v1.sql'), 'utf8');
/** Migratsiyadagi imzodan argument nomlari (default lilari alohida). */
function imzo(fn: string): { hammasi: string[]; majburiy: string[] } {
  const m = SQL.match(new RegExp(`create or replace function public\\.${fn}\\(([^)]*)\\)`));
  if (!m) throw new Error(fn + ' migratsiyada topilmadi');
  const args = m[1].split(',').map((a) => a.trim());
  return { hammasi: args.map((a) => a.split(/\s+/)[0]).sort(), majburiy: args.filter((a) => !/\bdefault\b/i.test(a)).map((a) => a.split(/\s+/)[0]).sort() };
}
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '22222222-2222-4222-8222-222222222222';
const IZIN: Record<string, string[]> = {
  omborchi: ['company.read', 'object.read', 'document.read', 'warehouse.read', 'warehouse.receive'],
  bugalter: ['company.read', 'object.read', 'document.read', 'accounting.read', 'accounting.write'],
  /* ombor yozuviga document.write yetmaydi, fakt.write ham kerak (20270303210800) */
  pto: ['company.read', 'object.read', 'document.read', 'document.write', 'fakt.write'],
  taminotchi: ['company.read', 'object.read', 'document.read', 'procurement.read', 'procurement.write'],
  kuzatuvchi: ['company.read', 'object.read', 'document.read'],
};
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

type Sorov = { rol?: string; rpcJavob?: unknown; rpcStatus?: number; egasi?: number };
async function chaqir(qayer: 'yoz' | 'oqi', body: unknown, { rol = 'omborchi', rpcJavob = { ok: true } as unknown, rpcStatus = 200, egasi = 17 }: Sorov = {}) {
  const rpc: { fn: string; args: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol, faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions: IZIN[rol] ?? [] }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      rpc.push({ fn: url.pathname.split('/').pop()!, args: init?.body ? JSON.parse(String(init.body)) : Object.fromEntries(url.searchParams) });
      return new Response(JSON.stringify(rpcJavob), { status: rpcStatus, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.pathname.startsWith('/rest/v1/')) return Response.json([...new Set([...(url.searchParams.get('id') ?? '').matchAll(/\d+/g)].map((x) => Number(x[0])))].map((id) => ({ id, kompaniya_id: egasi }))); // egalik tekshiruvi
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: rol as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] }, env.SESSIYA_KALIT);
  const request = new Request(`https://test/api/${qayer === 'yoz' ? 'sb-yoz' : 'sb'}`, { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const res = await (qayer === 'yoz' ? yozish : oqish)({ request, env } as never);
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}
const PGRST202 = { rpcStatus: 404, rpcJavob: { code: 'PGRST202', message: 'Could not find the function' } };
const STORNO = { amal: 'zayavka_xarid_storno_v1', kompaniya_id: 17, operation_id: OP, xarid_id: 9, sabab: ' boshqa mol kelgan ' };
const TOLOV = { amal: 'zayavka_xarid_tolov_bekor_v1', kompaniya_id: 17, operation_id: OP, xarid_id: 9, sabab: ' xato belgi ' };
const BOGLA = { amal: 'zayavka_qator_bogla_v1', kompaniya_id: 17, operation_id: OP, zayavka_id: 4, qator_id: 301 };

describe('ruxsat reyestri', () => {
  it('RPC ichidagi capability bilan bir xil', () => {
    expect(writeCommandPermission('zayavka_xarid_storno_v1')).toBe('warehouse.receive');
    expect(writeCommandPermission('zayavka_qator_bogla_v1')).toBe('procurement.write');
    expect(writeCommandPermission('zayavka_xarid_tolov_bekor_v1')).toBe('accounting.write');
    for (const s of ['zayavka_zanjir_v1', 'zayavka_kirimlar_v1', 'zayavka_tolangan_v1']) expect(dataPermission(s, false, {})).toBe('document.read');
    const tana = (fn: string) => SQL.slice(SQL.indexOf(`function public.${fn}(`)).split('$function$')[1];
    expect(tana('t2_zayavka_xarid_storno_v1')).toContain("t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive')");
    expect(tana('t2_zayavka_qator_bogla_v1')).toContain("t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.write')");
    expect(tana('t2_zayavka_kirimlar_v1')).toContain("t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive')");
    for (const f of ['t2_zayavka_xarid_tolov_bekor_v1', 't2_zayavka_tolangan_v1']) expect(tana(f)).toContain("t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'accounting.write')");
  });
});

describe('yozish shlyuzi', () => {
  it('storno: actor sessiyadan, argumentlar migratsiya imzosi bilan aynan bir xil', async () => {
    const { res, rpc, json } = await chaqir('yoz', { ...STORNO, p_actor_id: 999, ortiqcha: 1 }, { rpcJavob: { ok: true, xarid_id: 9, holat: 'olindi' } });
    expect(res.status).toBe(200); expect(json).toMatchObject({ ok: true, holat: 'olindi' });
    expect(rpc).toEqual([{ fn: 't2_zayavka_xarid_storno_v1', args: { p_actor_id: 7, p_kompaniya_id: 17, p_operation_id: OP, p_xarid_id: 9, p_sabab: 'boshqa mol kelgan' } }]);
    expect(Object.keys(rpc[0].args).sort()).toEqual(imzo('t2_zayavka_xarid_storno_v1').hammasi);
  });
  it('to‘lov belgisini qaytarish: faqat buxgalter, argumentlar migratsiya imzosi bilan bir xil', async () => {
    const { rpc } = await chaqir('yoz', TOLOV, { rol: 'bugalter' });
    expect(rpc).toEqual([{ fn: 't2_zayavka_xarid_tolov_bekor_v1', args: { p_actor_id: 7, p_kompaniya_id: 17, p_operation_id: OP, p_xarid_id: 9, p_sabab: 'xato belgi' } }]);
    expect(Object.keys(rpc[0].args).sort()).toEqual(imzo('t2_zayavka_xarid_tolov_bekor_v1').hammasi);
    expect((await chaqir('yoz', TOLOV, { rol: 'bugalter', ...PGRST202 })).json).toMatchObject({ ok: false, code: 'FUNKSIYA_YOQ' });
  });
  it.each([['korzinkadan_tiklash', 'KIRIM_QAYTARILGAN'], ['butunlay_ochirish', 'KIRIM_QAYTARILGAN'], ['korzinkaga_tashlash', 'KIRIM_XARIDDAN']])('korzinka %s: qaytarilgan yoki xaridga bog‘langan kirim — 409 %s va yo‘l-yo‘riq', async (amal, code) => {
    const { res, json } = await chaqir('yoz', { amal, jadval: 't2_sklad_harakat', id: 55 }, { rol: 'pto', rpcStatus: 400, rpcJavob: { code: 'P0001', message: code } });
    expect(res.status).toBe(409); expect(json).toMatchObject({ ok: false, code }); expect(String(json.error)).toContain('Xarid');
  });
  it('rad kodi va raqamlari ekranga to‘liq yetadi', async () => {
    const { json } = await chaqir('yoz', STORNO, { rpcJavob: { ok: false, code: 'QOLDIQ_YETMAYDI', qoldiq: 2, karantin: 0, kirim: 5, birligi: 't' } });
    expect(json).toMatchObject({ ok: false, code: 'QOLDIQ_YETMAYDI', qoldiq: 2, karantin: 0, kirim: 5, birligi: 't' });
  });
  it('bog‘lash va uzish: qator_id null aniq yuboriladi', async () => {
    const a = await chaqir('yoz', BOGLA, { rol: 'taminotchi' });
    expect(a.rpc[0]).toEqual({ fn: 't2_zayavka_qator_bogla_v1', args: { p_actor_id: 7, p_kompaniya_id: 17, p_operation_id: OP, p_zayavka_id: 4, p_qator_id: 301 } });
    expect(Object.keys(a.rpc[0].args).sort()).toEqual(imzo('t2_zayavka_qator_bogla_v1').hammasi);
    const b = await chaqir('yoz', { ...BOGLA, qator_id: null }, { rol: 'taminotchi' });
    expect(b.rpc[0].args.p_qator_id).toBeNull();
  });
  it.each([
    ['operation_id yaroqsiz', { ...STORNO, operation_id: 'x' }, 'omborchi'],
    ['xarid yo‘q', { ...STORNO, xarid_id: undefined }, 'omborchi'],
    ['sabab yo‘q', { ...STORNO, sabab: undefined }, 'omborchi'],
    ['qator_id umuman berilmagan (jim uzilmaydi)', { ...BOGLA, qator_id: undefined }, 'taminotchi'],
    ['qator_id manfiy', { ...BOGLA, qator_id: -1 }, 'taminotchi'],
  ])('%s — 400, RPC yo‘q', async (_n, body, rol) => {
    const { res, rpc } = await chaqir('yoz', body, { rol });
    expect(res.status).toBe(400); expect(rpc).toHaveLength(0);
  });
  // Har holat alohida test: vakolat keshi (foydalanuvchi bo'yicha) orada tozalanadi.
  it.each([[STORNO, 'taminotchi'], [STORNO, 'kuzatuvchi'], [TOLOV, 'omborchi'], [TOLOV, 'taminotchi'], [BOGLA, 'omborchi'], [BOGLA, 'kuzatuvchi']] as const)('ruxsatsiz rol RPC ga yetmaydi (%#)', async (body, rol) => {
    const { res, rpc } = await chaqir('yoz', body, { rol });
    expect(res.status).toBe(403); expect(rpc).toHaveLength(0);
  });
  it('begona kompaniyaning smeta qatori — RPC yo‘q', async () => {
    const { res, rpc } = await chaqir('yoz', BOGLA, { rol: 'taminotchi', egasi: 18 });
    expect(res.status).toBe(403); expect(rpc).toHaveLength(0);
  });
  it.each([[STORNO, 'omborchi'], [BOGLA, 'taminotchi']] as const)('migratsiya qo‘llanmagan — 501 FUNKSIYA_YOQ, xom matn yo‘q (%#)', async (body, rol) => {
    const { res, json } = await chaqir('yoz', body, { rol, ...PGRST202 });
    expect(res.status).toBe(501); expect(json.code).toBe('FUNKSIYA_YOQ'); expect(JSON.stringify(json)).not.toContain('Could not find');
  });
});

/* «Keldi», «Sotib oldim»: middleware'dan o'tgan so'rov ijaradorlik tekshiruvida document.write talab qilinib 403 olardi (omborchi va ta'minotchida u yo'q). */
describe('xarid yo‘li: reyestrdagi capability ikkala tekshiruvda bir xil', () => {
  const asos = { kompaniya_id: 17, operation_id: OP };
  const KELDI = { ...asos, amal: 'zayavka_xarid_keldi_v1', xarid_id: 9, sklad_id: 3, miqdor: 5 };
  const OLDIM = { ...asos, amal: 'zayavka_xarid_oldim_v1', zayavka_id: 4, miqdor: 5, yetkazuvchi: 'Sinov' };
  it.each([[KELDI, 'omborchi'], [OLDIM, 'taminotchi']] as const)('o‘z roli bajaradi (%#)', async (body, rol) => {
    const { res, rpc } = await chaqir('yoz', body, { rol });
    expect(res.status).toBe(200); expect(rpc.map((x) => x.fn)).toEqual(['t2_' + body.amal]);
  });
  it.each([[KELDI, 'taminotchi'], [KELDI, 'kuzatuvchi'], [OLDIM, 'omborchi'], [OLDIM, 'kuzatuvchi']] as const)('boshqa rol — 403, RPC yo‘q (%#)', async (body, rol) => {
    const { res, rpc } = await chaqir('yoz', body, { rol }); expect(res.status).toBe(403); expect(rpc).toHaveLength(0);
  });
});

describe('o‘qish shlyuzi', () => {
  it.each([
    ['zanjir: so‘rov', { soro: 'zayavka_zanjir_v1', zayavka_id: 4 }, 't2_zayavka_zanjir_v1', { p_zayavka_id: '4' }],
    ['zanjir: smeta qatori', { soro: 'zayavka_zanjir_v1', smeta_qator_id: 301 }, 't2_zayavka_zanjir_v1', { p_qator_id: '301' }],
    ['kirimlar', { soro: 'zayavka_kirimlar_v1' }, 't2_zayavka_kirimlar_v1', {}],
    ['to‘langanlar', { soro: 'zayavka_tolangan_v1' }, 't2_zayavka_tolangan_v1', {}],
    ['to‘langanlar: qidiruv', { soro: 'zayavka_tolangan_v1', qidiruv: ' sement ' }, 't2_zayavka_tolangan_v1', { p_qidiruv: 'sement' }],
    ['kirimlar: obyekt', { soro: 'zayavka_kirimlar_v1', obyekt_id: 5 }, 't2_zayavka_kirimlar_v1', { p_obyekt_id: '5' }],
  ])('%s: actor sessiyadan, argumentlar imzoda bor', async (_n, body, fn, kut) => {
    const { json, rpc } = await chaqir('oqi', { ...body, kompaniya_id: 17, p_actor_id: 999 });
    expect(json.ok).toBe(true);
    expect(rpc).toEqual([{ fn, args: { p_actor_id: '7', p_kompaniya_id: '17', ...kut } }]);
    const s = imzo(fn); const berildi = Object.keys(rpc[0].args);
    expect(berildi.filter((a) => !s.hammasi.includes(a))).toEqual([]);
    expect(s.majburiy.filter((a) => !berildi.includes(a))).toEqual([]);
  });
  it('zanjir: ikkalasi yoki hech biri berilmasa, id yaroqsiz bo‘lsa — RPC yo‘q', async () => {
    for (const p of [{}, { zayavka_id: 4, smeta_qator_id: 301 }, { zayavka_id: 'x' }]) {
      const { json, rpc } = await chaqir('oqi', { soro: 'zayavka_zanjir_v1', kompaniya_id: 17, ...p });
      expect(json.ok).toBe(false); expect(rpc).toHaveLength(0);
    }
  });
  it.each(['zayavka_zanjir_v1', 'zayavka_kirimlar_v1', 'zayavka_tolangan_v1'])('%s: migratsiya qo‘llanmagan — FUNKSIYA_YOQ', async (soro) => {
    const { json } = await chaqir('oqi', { soro, kompaniya_id: 17, ...(soro === 'zayavka_zanjir_v1' ? { zayavka_id: 4 } : {}) }, PGRST202);
    expect(json).toMatchObject({ ok: false, code: 'FUNKSIYA_YOQ' }); expect(JSON.stringify(json)).not.toContain('Could not find');
  });
});
