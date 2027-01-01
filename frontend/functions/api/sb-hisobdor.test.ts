import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as oqish } from './sb';
import { onRequestPost as yozish } from './sb-yoz';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';
import { hisobdorYuk } from '../_shared/hisobdor-yuk';
import { STEP_UP_BUYRUQLAR } from '../_shared/write-command-policy';

/** Xodimdagi naqd pul (20270304110500): actor sessiyadan, oq ro'yxat, moliya huquqi, migratsiya qo'llanmagan holat. */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '11111111-1111-4111-8111-111111111111';
const IZIN: Record<string, string[]> = { bugalter: ['company.read', 'object.read', 'document.read', 'financial.read', 'financial.write', 'accounting.read', 'accounting.write'], prorab: ['company.read', 'object.read', 'document.read', 'fakt.read', 'fakt.write'] };
const tozala = () => { otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); };
afterEach(() => { vi.unstubAllGlobals(); tozala(); });

async function chaqir(qayer: 'sb' | 'sb-yoz', body: Record<string, unknown>, { rol = 'bugalter', yoq = false } = {}) {
  tozala();
  const rpc: { yol: string; q: URLSearchParams; tana: Record<string, unknown> | null }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol, faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions: IZIN[rol] }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (!url.pathname.includes('hisobdor')) return Response.json([]);
    rpc.push({ yol: url.pathname, q: url.searchParams, tana: init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null });
    return yoq ? new Response('{"code":"PGRST202"}', { status: 404 }) : Response.json({ ok: true });
  }));
  const token = await imzola({ rol: rol as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] }, env.SESSIYA_KALIT);
  const res = await (qayer === 'sb' ? oqish : yozish)({ request: new Request(`https://test/api/${qayer}`, { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ kompaniya_id: 17, ...body }) }), env } as never);
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}
const order = { amal: 'order', tur: 'chiqim', sana: '2026-11-02', summa: '150000.50', kadr_id: 4, asos: ' yoqilg‘i ' };
const YOZ = (data: unknown) => ({ amal: 'bux_hisobdor_yoz_v1', operation_id: OP, data, p_actor_id: 999 });

describe('o‘qish', () => {
  it('actor sessiyadan, xodim id tekshiriladi', async () => {
    const { json, rpc } = await chaqir('sb', { soro: 'bux_hisobdor_v1', kadr_id: 4, actor_id: 999 });
    expect(json.ok).toBe(true); expect(Object.fromEntries(rpc[0].q)).toEqual({ p_kompaniya_id: '17', p_actor_id: '7', p_kadr_id: '4' });
    for (const kadr_id of ['x', -1, 1.5]) expect((await chaqir('sb', { soro: 'bux_hisobdor_v1', kadr_id })).rpc).toHaveLength(0);
  });
  it('moliya huquqi yo‘q rol bazagacha yetmaydi; migratsiyasiz FUNKSIYA_YOQ', async () => {
    const p = await chaqir('sb', { soro: 'bux_hisobdor_v1' }, { rol: 'prorab' }); expect(p.res.status).toBe(403); expect(p.rpc).toHaveLength(0);
    expect((await chaqir('sb', { soro: 'bux_hisobdor_v1' }, { yoq: true })).json.code).toBe('FUNKSIYA_YOQ');
  });
});
describe('yozish', () => {
  it('actor sessiyadan, pul matn bo‘lib ketadi, ortiqcha maydon tashlanadi', async () => {
    const { json, rpc } = await chaqir('sb-yoz', YOZ({ ...order, qarshi: '5110', kompaniya_id: 5 }));
    expect(json.ok).toBe(true); expect(rpc[0].yol).toContain('t2_bux_hisobdor_yoz_v1');
    expect(rpc[0].tana).toEqual({ p_kompaniya_id: 17, p_actor_id: 7, p_operation_id: OP, p_data: { amal: 'order', tur: 'chiqim', sana: '2026-11-02', summa: '150000.50', kadr_id: 4, asos: 'yoqilg‘i' } });
  });
  it('huquqsiz rol va noto‘g‘ri shakl bazagacha yetmaydi; migratsiyasiz 501', async () => {
    const p = await chaqir('sb-yoz', YOZ(order), { rol: 'prorab' }); expect(p.res.status).toBe(403); expect(p.rpc).toHaveLength(0);
    for (const d of [null, [], { ...order, summa: '1.005' }, { ...order, sana: '2026-02-31' }, { ...order, kadr_id: 0 }, { amal: 'ochir' }]) { const r = await chaqir('sb-yoz', YOZ(d)); expect(r.res.status).toBe(400); expect(r.rpc).toHaveLength(0); }
    const y = await chaqir('sb-yoz', YOZ(order), { yoq: true }); expect([y.res.status, y.json.code]).toEqual([501, 'FUNKSIYA_YOQ']);
  });
  it('pul amali PIN tasdig‘ini talab qiladigan ro‘yxatda', () => expect(STEP_UP_BUYRUQLAR.has('bux_hisobdor_yoz_v1')).toBe(true));
});
describe('hisobdorYuk', () => {
  const chek = { chek_raqam: '7', chek_sana: '2026-11-03', summa: 100, izoh: '' };
  const h = (c: unknown, q = {}) => hisobdorYuk({ amal: 'hisobot', kadr_id: 4, sana: '2026-11-05', cheklar: [c], ...q });
  it('har tur faqat o‘z maydonini oladi', () => {
    expect(h({ ...chek, tur: 'xarajat', xarajat_id: 9, dt_kod: '9420' })).toMatchObject({ cheklar: [{ tur: 'xarajat', chek_raqam: '7', chek_sana: '2026-11-03', summa: '100', izoh: null, xarajat_id: 9 }] });
    expect((h({ ...chek, tur: 'xarajat', xarajat_id: 9, dt_kod: '9420' }) as { cheklar: object[] }).cheklar[0]).not.toHaveProperty('dt_kod');
    expect(h({ ...chek, tur: 'yangi', kat: 'МАШ', obyekt_id: 2 })).not.toBeNull();
    for (const c of [{ ...chek, tur: 'yangi', kat: 'МАШ' }, { ...chek, tur: 'ombor' }, { ...chek, tur: 'hisob', dt_kod: '94' }, { ...chek, tur: 'boshqa' }, { ...chek, tur: 'xarajat', xarajat_id: 9, chek_raqam: ' ' }, { ...chek, tur: 'xarajat', xarajat_id: 9, summa: 0 }]) expect(h(c)).toBeNull();
  });
  it('faqat ma’lum tasdiq kodlari o‘tadi', () => expect(h({ ...chek, tur: 'xarajat', xarajat_id: 9 }, { tasdiq: ['TAKROR_CHEK', 'DAVR_YOPIQ', 5] })).toMatchObject({ tasdiq: ['TAKROR_CHEK'] }));
});
