// @vitest-environment node
/**
 * PRORAB, MEHNAT MUHOFAZASI MUHANDISI, ISHCHI - haqiqiy rol ruxsati (ROLE_PERMISSIONS) bilan middleware + handler: o'z kundalik ishi o'tadi,
 * begona kompaniya, pul, boshqalarning shaxsiy ma'lumoti va F-2 tasdig'i yopiq (prorabda f2.approve bor: egasi JQA-10, bu yerda tekshirilmaydi). Obyekt doirasi bazada tekshiriladi (supabase/tests/hse-xabar-pglite.mjs).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequest as middleware } from './_middleware';
import { onRequestPost as sb } from './sb';
import { onRequestPost as sbYoz } from './sb-yoz';
import { onRequestPost as darvoza } from './darvoza';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vebKeshTozala } from '../_shared/veb-seans';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { ishStoliQur } from '../_shared/ish-stoli';

const KEY = 'k'.repeat(32); const OP = '11111111-2222-4333-8444-555555555555';
type Rol = 'prorab' | 'mehnat_muhofaza' | 'ishchi' | 'inspektor' | 'sifat' | 'kuzatuvchi';
let rol: Rol = 'prorab'; let rpc: Array<{ nom: string; body: Record<string, unknown> }> = [];
beforeEach(() => {
  rpc = []; vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string, o?: { body?: string }) => {
    const u = new URL(String(raw)); const nom = u.pathname.split('/rpc/')[1];
    if (nom === 't2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 8, effective_role: rol, permissions: ROLE_PERMISSIONS[rol] }] });
    if (nom === 't2_veb_seans_holat_v1' || nom === 't2_qulf_talab_v1') return Response.json({ ok: true }); // seans va qulf tekshiruvi: amal emas
    if (nom) { rpc.push({ nom, body: JSON.parse(o?.body ?? '{}') as Record<string, unknown> }); return Response.json({ ok: true }); }
    if (Number(u.searchParams.get('offset') ?? 0) > 0) return Response.json([]);
    if (u.pathname.endsWith('/t2_obyekt')) return Response.json([{ id: 21, kompaniya_id: 8 }]);
    if (u.pathname.endsWith('/t2_akt')) return Response.json([{ id: 5, obyekt_id: 21, kompaniya_id: 8, tur: 'f2' }]);
    return Response.json([]);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala(); });
async function yubor(api: string, h: unknown, body: Record<string, unknown>) {
  const cookie = 'sess=' + await imzola({ rol: 'prorab', foydalanuvchi_id: 7 }, KEY);
  const request = new Request('https://site.test/api/' + api, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body) });
  const ctx = { request, env: { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: KEY, GAS_URL: 'https://synthetic.invalid', GAS_TOKEN: 's' }, data: {}, waitUntil: vi.fn() } as Record<string, unknown>;
  ctx.next = () => (h as (c: unknown) => unknown)(ctx);
  return (await middleware(ctx as never) as Response).status;
}
const dv = (amal: string, q: Record<string, unknown> = {}, kid = 8) => yubor('darvoza', darvoza, { amal, kompaniya_id: kid, data: {}, ...q });
const yoz = (amal: string, q: Record<string, unknown> = {}, kid = 8) => yubor('sb-yoz', sbYoz, { amal, kompaniya_id: kid, operation_id: OP, ...q });
const soro = (nom: string, q: Record<string, unknown> = {}, kid = 8) => yubor('sb', sb, { soro: nom, kompaniya_id: kid, ...q });

const XATO = { operation_id: OP, data: { sana: '2026-12-01', matn: 'Men ishlaganman' } };
const YOP = { operation_id: OP, data: { id: 4, holat: 'tuzatildi' } };
const KORDIM = { yozuv_id: 41, xabar_amal: 'korildi' };
const TABEL = { obyekt_id: 21, sana: '2026-12-01', qatorlar: [{ kadr_id: 1, soat: 8, sabab: null }] };

describe.each<[Rol, Record<string, () => Promise<number>>, Record<string, () => Promise<number>>]>([
  ['ishchi',
    { 'o‘z kuni': () => dv('men'), 'xabarlari ko‘rildimi': () => dv('xabarlarim'), '«kun noto‘g‘ri»': () => dv('kun_xato', XATO) },
    { 'boshqalarning kun xabarlari': () => dv('kun_xabarlar', { obyekt_id: 21 }), 'kun xabarini yopish': () => dv('kun_xabar_yop', YOP), 'tabel yozish': () => yoz('maydon_davomat_yoz_v1', TABEL),
      'xavf xabarlari ro‘yxati': () => soro('hse_xabarlar_v1'), 'xavfni yopish': () => yoz('hse_xabar_yoz_v1', KORDIM), 'mehnat muhofazasi ro‘yxati': () => soro('hse_kengaytma_v1'),
      'xodimlar jadvali': () => yubor('sb', sb, { jadval: 't2_kadr', filtr: 'kompaniya_id=eq.8' }), 'ish haqi': () => yubor('sb', sb, { jadval: 't2_hr_tolov', filtr: 'kompaniya_id=eq.8' }), 'F-2 tasdiqlash': () => yoz('akt_tasdiqlash', { akt_id: 5 }), 'begona kompaniya': () => dv('xabarlarim', {}, 9) }],
  ['kuzatuvchi', {}, { 'xavfni yopish': () => yoz('hse_xabar_yoz_v1', KORDIM), 'hisobot yuborish': () => yoz('maydon_hisobot_yubor_v1', { hisobot_id: 1 }) }],
  ['mehnat_muhofaza',
    { 'xavf xabarlari': () => soro('hse_xabarlar_v1', { obyekt_id: 21 }), '«Ko‘rdim»': () => yoz('hse_xabar_yoz_v1', KORDIM), 'hodisa rasmi': () => yoz('hse_hodisa_foto_v1', { hodisa_id: 5, hujjat_id: 6 }), 'mehnat muhofazasi': () => soro('hse_kengaytma_v1') },
    { 'tabel yozish': () => yoz('maydon_davomat_yoz_v1', TABEL), 'kun xabari': () => dv('kun_xabarlar', { obyekt_id: 21 }), 'ish haqi': () => yubor('sb', sb, { jadval: 't2_hr_tolov', filtr: 'kompaniya_id=eq.8' }),
      'akt summasi': () => yubor('sb', sb, { jadval: 't2_akt', filtr: 'obyekt_id=eq.21' }), 'F-2 tasdiqlash': () => yoz('akt_tasdiqlash', { akt_id: 5 }), 'begona kompaniya': () => soro('hse_xabarlar_v1', {}, 9), 'begona kompaniya xabari': () => yoz('hse_xabar_yoz_v1', KORDIM, 9) }],
  ...(['inspektor', 'sifat'] as const).map((r): [Rol, Record<string, () => Promise<number>>, Record<string, () => Promise<number>>] => [r,
    { 'xavf xabariga javob': () => yoz('hse_xabar_yoz_v1', KORDIM), 'bartaraf etildi': () => yoz('hse_xabar_yoz_v1', { yozuv_id: 41, xabar_amal: 'bartaraf', izoh: 'To‘siq qo‘yildi' }) },
    { 'hodisa rasmi': () => yoz('hse_hodisa_foto_v1', { hodisa_id: 5, hujjat_id: 6 }), 'tabel yozish': () => yoz('maydon_davomat_yoz_v1', TABEL), 'F-2 tasdiqlash': () => yoz('akt_tasdiqlash', { akt_id: 5 }), 'begona kompaniya xabari': () => yoz('hse_xabar_yoz_v1', KORDIM, 9) }]),
  ['prorab',
    { 'tabel yozish': () => yoz('maydon_davomat_yoz_v1', TABEL), 'ishchi xabarlari': () => dv('kun_xabarlar', { obyekt_id: 21 }), 'ishchiga javob': () => dv('kun_xabar_yop', YOP), 'darvoza': () => dv('holat', { obyekt_id: 21 }) },
    { 'xavfni yopish (muhandis ishi)': () => yoz('hse_xabar_yoz_v1', KORDIM), 'ish haqi': () => yubor('sb', sb, { jadval: 't2_hr_tolov', filtr: 'kompaniya_id=eq.8' }), 'begona kompaniya': () => dv('kun_xabarlar', { obyekt_id: 21 }, 9) }],
])('%s', (r, mumkin, yopiq) => {
  it.each(Object.keys(mumkin))('mumkin: %s', async (n) => { rol = r; expect(await mumkin[n]()).toBe(200); expect(rpc.length).toBeGreaterThan(0); });
  it.each(Object.keys(yopiq))('yopiq: %s', async (n) => { rol = r; expect(await yopiq[n]()).toBe(403); expect(rpc).toEqual([]); });
});

describe('server kim ekanini o‘zi biladi', () => {
  it('ishchi boshqa odam nomidan yoza olmaydi: aktor sessiyadan, so‘rovdagi kadr va aktor e‘tiborsiz', async () => {
    rol = 'ishchi';
    expect(await dv('kun_xato', { ...XATO, actor_id: 99, kadr_id: 5 })).toBe(200);
    expect(rpc[0].nom).toBe('t2_ishchi_kun_xato_v1'); expect(rpc[0].body.p_actor_id).toBe(7); expect(JSON.stringify(rpc[0].body)).not.toMatch(/99|kadr/);
  });
  it('prorab ish stoli: ombor chiqimi taklif qilinmaydi (huquqi yo‘q), qabul va fakt bor', () => {
    const s = ishStoliQur({ ishJoylari: [{ kompaniya_id: 8, nom: 'Sinov', turi: 'tashkilot', rol: 'prorab' }], ruxsatlar: { 8: [...ROLE_PERMISSIONS.prorab] } } as never);
    const idlar = JSON.stringify(s.amallar.map((x) => x.id));
    expect(idlar).not.toContain('ombor_chiqim'); expect(idlar).toContain('fakt_yoz'); expect(JSON.stringify(s.bolimlar)).not.toContain('ombor_chiqim');
  });
});
