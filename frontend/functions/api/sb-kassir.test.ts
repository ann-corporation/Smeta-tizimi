/** Kassir so'rovi butun yo'ldan: middleware -> sb / sb-yoz -> RPC (actor sessiyadan). Rad etilgani RPC gacha bormaydi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from './_middleware';
import { onRequestPost as oqish } from './sb';
import { onRequestPost as yozish } from './sb-yoz';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32), QULF_YOQILGAN: '0' };
const OP = '11111111-1111-4111-8111-111111111111';
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

async function yubor(api: 'sb' | 'sb-yoz', body: Record<string, unknown>, { rol = 'kassir', permissions = ['company.read', 'cash.read', 'cash.write'], off = [] as string[] } = {}) {
  otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala();
  const rpc: { nom: string; arg: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw)), yol = url.pathname.replace('/rest/v1/', '');
    if (yol === 'rpc/t2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol, faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions, modullar_off: off }] });
    if (yol === 'rpc/t2_modul_holat_v1') return Response.json({ ok: true, modullar: [] });
    if (yol === 't2_kontragent') return Response.json([{ id: 5, kompaniya_id: 17 }]);
    if (yol.startsWith('rpc/t2_bux')) { rpc.push({ nom: yol.slice(4), arg: init?.body ? JSON.parse(String(init.body)) : Object.fromEntries(url.searchParams) }); return Response.json({ ok: true, id: 1, raqam: 1 }); }
    return Response.json([]);
  }));
  const token = await imzola({ rol: rol as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] }, env.SESSIYA_KALIT);
  const request = new Request('https://site/api/' + api, { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const ctx = { request, env, data: {} as Record<string, unknown>, waitUntil: () => undefined, next: async () => (api === 'sb' ? oqish : yozish)({ request, env, data: ctx.data } as never) };
  const res = await onRequest(ctx as never);
  return { status: res.status, rpc, json: await res.json() as Record<string, unknown> };
}
const order = { amal: 'bux_kassa_yoz_v1', kompaniya_id: 17, tur: 'kirim', sana: '2026-12-01', summa: 500, qarshi: '4010', kontragent_id: 5, asos: 'tushum', operation_id: OP };

describe('kassir so‘rovi', () => {
  it('kitob, ro‘yxat va order RPC ga yetadi; actor sessiyadan', async () => {
    const k = await yubor('sb', { soro: 'bux_kassa_kitob_v1', kompaniya_id: 17, dan: '2026-12-01', gacha: '2026-12-30', p_actor_id: 99 });
    expect(k.rpc).toEqual([{ nom: 't2_bux_kassa_kitob_v1', arg: { p_kompaniya_id: '17', p_actor_id: '7', p_dan: '2026-12-01', p_gacha: '2026-12-30' } }]);
    expect((await yubor('sb', { soro: 'bux_kassa_royxat_v1', kompaniya_id: 17 })).rpc).toEqual([{ nom: 't2_bux_kassa_royxat_v1', arg: { p_kompaniya_id: '17', p_actor_id: '7' } }]);
    const y = await yubor('sb-yoz', order);
    expect(y.json.ok).toBe(true); expect(y.rpc[0]).toMatchObject({ nom: 't2_bux_kassa_yoz_v1', arg: { p_actor_id: 7, p_kompaniya_id: 17, p_tur: 'kirim', p_summa: 500, p_qarshi: '4010', p_kontragent_id: 5, p_operation_id: OP } });
  });
  it.each([
    ['storno', 'sb-yoz', { amal: 'bux_kassa_bekor_v1', kompaniya_id: 17, order_id: 1, operation_id: OP }],
    ['qo‘lda provodka', 'sb-yoz', { amal: 'bux_qolda_v1', kompaniya_id: 17, sana: '2026-12-01', dt_kod: '5010', kt_kod: '4010', summa: 1, izoh: 'abc', operation_id: OP }],
    ['bank', 'sb', { soro: 'bux_bank_taklif_v1', kompaniya_id: 17 }], ['ОСВ', 'sb', { soro: 'bux_osv_v1', kompaniya_id: 17 }], ['qarzlar', 'sb', { soro: 'bux_kontragent_v1', kompaniya_id: 17 }],
    ['begona kompaniya kitobi', 'sb', { soro: 'bux_kassa_kitob_v1', kompaniya_id: 18 }], ['begona kompaniyaga order', 'sb-yoz', { ...order, kompaniya_id: 18 }],
  ] as const)('%s — rad, RPC chaqirilmaydi', async (_n, api, body) => {
    const r = await yubor(api, body); expect(r.status).toBe(403); expect(r.rpc).toEqual([]);
  });
  it('faqat cash.read — yozolmaydi; buxgalter avvalgidek yozadi va storno qiladi', async () => {
    const faqat = { permissions: ['company.read', 'cash.read'] };
    expect((await yubor('sb', { soro: 'bux_kassa_kitob_v1', kompaniya_id: 17 }, faqat)).rpc).toHaveLength(1);
    expect((await yubor('sb-yoz', order, faqat)).status).toBe(403); expect((await yubor('sb', { soro: 'bux_kassa_royxat_v1', kompaniya_id: 17 }, faqat)).status).toBe(403);
    const bux = { rol: 'bugalter', permissions: ['company.read', 'financial.read', 'financial.write', 'document.read'] };
    expect((await yubor('sb-yoz', order, bux)).rpc.map((x) => x.nom)).toEqual(['t2_bux_kassa_yoz_v1']);
    expect((await yubor('sb', { soro: 'bux_kassa_kitob_v1', kompaniya_id: 17 }, bux)).rpc).toHaveLength(1);
  });
});
