import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';

/**
 * Ombor yozuvlari: write-command-policy «warehouse.write|document.write» (ikkalasidan biri) deydi —
 * ijaradorlik tekshiruvi ham shu talabni qo'llashi kerak (omborchida faqat warehouse.write bor). document.write yo'lida fakt.write ham kerak.
 */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const EGALI = ['t2_sklad_mustaqil', 't2_sklad_mjsh_akt', 't2_zayavka_xarid', 't2_sklad_harakat'];
const OP = '11111111-1111-4111-8111-111111111111';
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

async function chaqir(body: Record<string, unknown>, permissions: string[]) {
  const rpc: string[] = [];
  vi.stubGlobal('console', { ...console, error: () => undefined });
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'omborchi', permissions }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (url.pathname === '/rest/v1/t2_obyekt' || EGALI.includes(url.pathname.replace('/rest/v1/', ''))) return Response.json([{ id: 5, kompaniya_id: 17 }]);
    if (url.pathname === '/rest/v1/t2_obyekt_foydalanuvchi_ruxsat') return Response.json([]); // biriktirilmagan: obyekt cheklovi yo'q
    if (url.pathname.startsWith('/rest/v1/rpc/')) { rpc.push(url.pathname.replace('/rest/v1/rpc/', '')); return Response.json({ ok: true }); }
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: 'omborchi' as never, email: 'a@b.uz', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'omborchi' }] } as never, env.SESSIYA_KALIT);
  const res = await yozish({ request: new Request('https://test/api/sb-yoz', { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never);
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}

const HOLATLAR = [
  { amal: 'sklad_berdim_v1', rpc: 't2_sklad_markaziy_berdim_v1',
    body: { amal: 'sklad_berdim_v1', kompaniya_id: 17, sklad_id: 5, obyekt_id: 5, nomi: 'S', birligi: 'qop', miqdor: '12.5', sana: '2026-11-15', operation_id: OP } },
  { amal: 'skladga_yozish', rpc: 't2_skladga_yozish',
    body: { amal: 'skladga_yozish', kompaniya_id: 17, operatsiya: 'prixod', obyekt_id: 5, turi: 'mat', sana: '2026-11-15', nomi: 'S', birligi: 'qop', obyomi: 12.5, operation_id: OP } },
];

describe.each(HOLATLAR)('$amal ruxsati', ({ rpc: nom, body }) => {
  it.each([['warehouse.write'], ['document.write', 'fakt.write']])('%s %s bor foydalanuvchi yoza oladi', async (...ruxsat) => {
    const { res, rpc, json } = await chaqir(body, ['company.read', ...ruxsat.filter(Boolean)]);
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(rpc).toContain(nom);
  });
  /* 20270303210800: document.write ning o'zi (geodezist, smetachi, yurist ...) omborga yozishga yetmaydi. */
  it.each(['warehouse.read', 'document.write'])('faqat %s — 403, bazaga yetmaydi', async (ruxsat) => {
    const { res, rpc, json } = await chaqir(body, ['company.read', ruxsat]);
    expect(res.status).toBe(403);
    expect(json.code).toBe('PERMISSION_DENIED');
    expect(rpc).not.toContain(nom);
  });
});

/* sb-yoz ichki tekshiruvi middleware bilan bitta manbadan: huquqi bor rol ikkinchi eshikda document.write yo'qligi uchun qaytarilmaydi. */
describe('mexanik va omborchi o‘z yozuvini bosa oladi, boshqalar yo‘q', () => {
  const PARK = ['transport_mashina_holat_v1', 'transport_varaq_v1', 'transport_mashina_saqla_v1', 'transport_haydovchi_saqla_v1', 'transport_hujjat_saqla_v1'];
  const OMBOR = ['sklad_mjsh_qabul_v1', 'zayavka_xarid_keldi_v1'];
  /** 'otdi' — so'rov haqiqatan bazaga yetdi (200 + rpc); 'rad' — 403 va bazaga yetmadi; boshqasi — test tanasi noto'g'ri. */
  const holat = async (amal: string, rol: keyof typeof ROLE_PERMISSIONS) => {
    vakolatKeshTozala(); otaKeshTozala(); // har rol o'z vakolati bilan, oldingisining keshisiz
    const { res, rpc, json } = await chaqir({ amal, kompaniya_id: 17, akt_id: 5, xarid_id: 5, data: { mashina_id: 5 }, operation_id: OP }, [...ROLE_PERMISSIONS[rol]]);
    const yozildi = rpc.filter((n) => n !== 't2_men_v1' && n !== 't2_modul_holat_v1');
    if (res.status === 200 && yozildi.length) return 'otdi';
    return res.status === 403 && json.code === 'PERMISSION_DENIED' && !yozildi.length ? 'rad' : JSON.stringify([res.status, json, rpc]);
  };
  it.each(PARK)('%s', async (amal) => { for (const [rol, k] of [['mexanik', 'otdi'], ['boss', 'otdi'], ['usta', 'rad'], ['kadr', 'rad'], ['laborant', 'rad'], ['bugalter', 'rad']] as const) expect(await holat(amal, rol), rol).toBe(k); });
  it.each(OMBOR)('%s', async (amal) => { for (const [rol, k] of [['omborchi', 'otdi'], ['boss', 'otdi'], ['usta', 'rad'], ['mexanik', 'rad'], ['laborant', 'rad'], ['yurist', 'rad']] as const) expect(await holat(amal, rol), rol).toBe(k); });
});
