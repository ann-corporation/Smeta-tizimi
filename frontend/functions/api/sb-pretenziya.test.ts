import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { onRequestPost as oqish } from './sb';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';
import { writeCommandPermission } from '../_shared/write-command-policy';
import { dataPermission } from '../_shared/permission-policy';
import { PRETENZIYA_AMALLAR } from '../_shared/pretenziya-yuk';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

/** Pretenziya shlyuzi: ruxsat (yurist yozadi, summa yozmaydi), oq ro'yxat, egalik, actor sessiyadan, FUNKSIYA_YOQ. */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '33333333-3333-4333-8333-333333333333';
type Rol = 'yurist' | 'bugalter' | 'kuzatuvchi' | 'haydovchi' | 'usta' | 'brigadir' | 'omborchi' | 'mexanik' | 'rahbar' | 'pto' | 'prorab' | 'boss' | 'laborant' | 'ekspert' | 'loyihachi' | 'mehnat_muhofaza';
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

async function chaqir(qaysi: 'sb' | 'sb-yoz', body: unknown, { rol = 'yurist' as Rol, status = 200, egasi = 17 } = {}) {
  otaKeshTozala(); vakolatKeshTozala(); // bitta testda bir necha rol
  const rpc: Array<{ yol: string; q: URLSearchParams; body: Record<string, unknown> }> = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol, faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions: ROLE_PERMISSIONS[rol] }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (url.pathname === '/rest/v1/t2_shartnoma') return Response.json([{ id: 9, kompaniya_id: egasi }]);
    if (url.pathname === '/rest/v1/t2_shartnoma_pretenziya') return Response.json([{ id: 5, kompaniya_id: egasi }]);
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      rpc.push({ yol: url.pathname.split('/').pop()!, q: url.searchParams, body: init?.body ? JSON.parse(String(init.body)) : {} });
      return status === 200 ? Response.json({ ok: true, id: 5, versiya: 2 }) : new Response('{"code":"PGRST202","message":"Could not find the function"}', { status });
    }
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: rol as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] }, env.SESSIYA_KALIT);
  const so = { request: new Request('https://test/api/' + qaysi, { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never;
  const res = await (qaysi === 'sb' ? oqish(so) : yozish(so));
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}
const M = { yonalish: 'bizdan', mavzu: 'kechikish', tomon_nom: 'Buyurtmachi-Test', matn: 'Не передан фронт', obyekt_id: 4, javob_muddati: '2027-01-15', talab: '' };
const YANGI = { amal: 'shartnoma_pretenziya_saqla_v1', kompaniya_id: 17, shartnoma_id: 9, operation_id: OP, malumot: M, dalillar: [{ tur: 'prostoy', id: 1, izoh: 'x' }] };
const HOLAT = { amal: 'shartnoma_pretenziya_holat_v1', kompaniya_id: 17, id: 5, kutilgan_versiya: 1, operation_id: OP };
const SUMMA = { amal: 'shartnoma_pretenziya_summa_v1', kompaniya_id: 17, id: 5, kutilgan_versiya: 1, operation_id: OP, tur: 'talab', summa: 100.5, qqs: 'siz', asos: 'п. 7.2' };

describe('ruxsat', () => {
  it('reyestr RPC bilan bir xil: qayd — document.write, summa — financial.write, o‘qish — document.write yoki financial.read', () => {
    for (const [a, p] of Object.entries(PRETENZIYA_AMALLAR)) expect(writeCommandPermission(a)).toBe(p);
    for (const s of ['royxat', 'ol', 'manba']) expect(dataPermission(`shartnoma_pretenziya_${s}_v1`, false, {})).toBe('document.write|financial.read');
  });
  it('yurist qayd qiladi, summa yozolmaydi; buxgalter aksincha; haydovchi o‘qiy olmaydi', async () => {
    expect((await chaqir('sb-yoz', YANGI)).rpc).toHaveLength(1); expect((await chaqir('sb-yoz', SUMMA)).res.status).toBe(403);
    expect((await chaqir('sb-yoz', SUMMA, { rol: 'bugalter' })).rpc).toHaveLength(1); expect((await chaqir('sb-yoz', YANGI, { rol: 'bugalter' })).res.status).toBe(403);
    expect((await chaqir('sb-yoz', YANGI, { rol: 'kuzatuvchi' })).rpc).toHaveLength(0);
    expect((await chaqir('sb', { soro: 'shartnoma_pretenziya_royxat_v1', kompaniya_id: 17, shartnoma_id: 9 }, { rol: 'haydovchi' })).rpc).toHaveLength(0);
  });
  it('o‘qish: document.read yetmaydi — usta, brigadir, ombor, mexanik, kuzatuvchi so‘rovi bazaga bormaydi va aniq kod bilan qaytadi; hujjat yozadigan yoki moliyani ko‘radigan rol o‘qiydi', async () => {
    const soro = [{ soro: 'shartnoma_pretenziya_royxat_v1', shartnoma_id: 9 }, { soro: 'shartnoma_pretenziya_royxat_v1' }, { soro: 'shartnoma_pretenziya_ol_v1', id: 5 }, { soro: 'shartnoma_pretenziya_manba_v1', obyekt_id: 4 }];
    for (const rol of ['usta', 'brigadir', 'omborchi', 'mexanik', 'kuzatuvchi'] as const) {
      expect(ROLE_PERMISSIONS[rol]).toContain('document.read');
      for (const b of soro) { const { res, rpc, json } = await chaqir('sb', { kompaniya_id: 17, ...b }, { rol }); expect(rpc).toHaveLength(0); expect(res.status).toBe(403); expect(json).toMatchObject({ ok: false, code: 'PERMISSION_DENIED' }); }
    }
    for (const rol of ['yurist', 'bugalter', 'rahbar', 'pto'] as const) for (const b of soro) expect((await chaqir('sb', { kompaniya_id: 17, ...b }, { rol })).rpc).toHaveLength(1);
  });
  it.each(['laborant', 'ekspert', 'loyihachi', 'mehnat_muhofaza'] as const)('%s: document.write bor, lekin pretenziyani o‘qimaydi ham, yozmaydi ham', async (rol) => {
    expect(ROLE_PERMISSIONS[rol]).toContain('document.write');
    for (const b of [{ soro: 'shartnoma_pretenziya_royxat_v1', shartnoma_id: 9 }, { soro: 'shartnoma_pretenziya_royxat_v1' }, { soro: 'shartnoma_pretenziya_ol_v1', id: 5 }, { soro: 'shartnoma_pretenziya_manba_v1', obyekt_id: 4 }]) {
      const { res, rpc, json } = await chaqir('sb', { kompaniya_id: 17, ...b }, { rol }); expect(rpc).toHaveLength(0); expect(res.status).toBe(403); expect(json.code).toBe('PERMISSION_DENIED');
    }
    for (const b of [YANGI, { ...HOLAT, holat_amal: 'yop', sabab: 'x' }, { ...HOLAT, amal: 'shartnoma_pretenziya_dalil_v1', olish: [3], sabab: 'x' }, SUMMA]) {
      const { res, rpc, json } = await chaqir('sb-yoz', b, { rol }); expect(rpc).toHaveLength(0); expect(res.status).toBe(403); expect(json.code).toBe('PERMISSION_DENIED');
    }
  });
  it.each(['boss', 'pto', 'prorab', 'yurist'] as const)('%s: qayd, holat va dalil yozadi', async (rol) => {
    for (const b of [YANGI, { ...HOLAT, holat_amal: 'yop', sabab: 'x' }, { ...HOLAT, amal: 'shartnoma_pretenziya_dalil_v1', olish: [3], sabab: 'x' }]) expect((await chaqir('sb-yoz', b, { rol })).rpc).toHaveLength(1);
  });
  it('pretenziya yoki shartnoma boshqa kompaniyaniki — RPC chaqirilmaydi', async () => {
    for (const b of [YANGI, { ...HOLAT, holat_amal: 'yop', sabab: 'x' }]) { const { res, rpc } = await chaqir('sb-yoz', b, { egasi: 18 }); expect(res.status).toBe(403); expect(rpc).toHaveLength(0); }
  });
});

describe('yozish shakli', () => {
  it('yangi: actor sessiyadan, bo‘sh matn null, dalil faqat tur va id', async () => {
    const { rpc } = await chaqir('sb-yoz', { ...YANGI, p_actor_id: 999 });
    expect(rpc[0].yol).toBe('t2_shartnoma_pretenziya_saqla_v1');
    expect(rpc[0].body).toEqual({ p_actor_id: 7, p_kompaniya_id: 17, p_id: null, p_shartnoma_id: 9, p_malumot: { ...M, talab: null }, p_dalillar: [{ tur: 'prostoy', id: 1 }], p_sabab: null, p_kutilgan_versiya: null, p_operation_id: OP });
  });
  it('topshirish, javob, dalil va summa', async () => {
    expect((await chaqir('sb-yoz', { ...HOLAT, holat_amal: 'topshir', malumot: { sana: '2026-12-30', raqam: 'П-1' } })).rpc[0].body).toEqual({ p_actor_id: 7, p_kompaniya_id: 17, p_id: 5, p_amal: 'topshir', p_malumot: { sana: '2026-12-30', raqam: 'П-1' }, p_sabab: null, p_kutilgan_versiya: 1, p_operation_id: OP });
    expect((await chaqir('sb-yoz', { ...HOLAT, amal: 'shartnoma_pretenziya_dalil_v1', qosh: null, olish: [3], sabab: 'xato' })).rpc[0].body).toEqual({ p_actor_id: 7, p_kompaniya_id: 17, p_id: 5, p_qosh: null, p_olish: [3], p_sabab: 'xato', p_operation_id: OP });
    expect((await chaqir('sb-yoz', SUMMA, { rol: 'bugalter' })).rpc[0].body).toEqual({ p_actor_id: 7, p_kompaniya_id: 17, p_id: 5, p_tur: 'talab', p_summa: 100.5, p_qqs: 'siz', p_asos: 'п. 7.2', p_sabab: null, p_kutilgan_versiya: 1, p_operation_id: OP });
    expect((await chaqir('sb-yoz', { ...SUMMA, summa: null, asos: null, sabab: 'xato' }, { rol: 'bugalter' })).rpc[0].body).toMatchObject({ p_tur: 'talab', p_summa: null, p_qqs: null, p_asos: null, p_sabab: 'xato' });
  });
  it.each([
    ['pul kaliti qaydda', { ...YANGI, malumot: { ...M, talab_summa: 5 } }], ['uzun matn kesilmaydi', { ...YANGI, malumot: { ...M, matn: 'x'.repeat(4001) } }], ['buzuq sana', { ...YANGI, malumot: { ...M, javob_muddati: '2027-02-31' } }],
    ['noma‘lum dalil turi', { ...YANGI, dalillar: [{ tur: 'oylik', id: 1 }] }], ['shartnomasiz', { ...YANGI, shartnoma_id: null }], ['tuzatish versiyasiz', { ...YANGI, id: 5, dalillar: null }], ['operation_id yo‘q', { ...YANGI, operation_id: '' }],
    ['noma‘lum holat amali', { ...HOLAT, holat_amal: 'yubor' }], ['bo‘sh dalil amali', { ...HOLAT, amal: 'shartnoma_pretenziya_dalil_v1' }],
  ])('%s — 400, RPC chaqirilmaydi', async (_n, b) => { const { res, rpc } = await chaqir('sb-yoz', b); expect(res.status).toBe(400); expect(rpc).toHaveLength(0); });
  it.each([['kalit yo‘q', undefined], ['satr', '100'], ['nol', 0], ['manfiy', -1]])('summa %s — 400 (jimgina «noma‘lum» bo‘lmaydi)', async (_n, summa) => {
    const { res, rpc } = await chaqir('sb-yoz', { ...SUMMA, summa }, { rol: 'bugalter' }); expect(res.status).toBe(400); expect(rpc).toHaveLength(0);
  });
  it.each([['yo‘q', undefined], ['bo‘sh', ''], ['noma‘lum', 'ha'], ['mantiqiy', true]])('QQS belgisi %s — 400, taxmin qilinmaydi', async (_n, qqs) => {
    const { res, rpc } = await chaqir('sb-yoz', { ...SUMMA, qqs }, { rol: 'bugalter' }); expect(res.status).toBe(400); expect(rpc).toHaveLength(0);
  });
  it('migratsiya qo‘llanmagan — 501 FUNKSIYA_YOQ', async () => {
    const { res, json } = await chaqir('sb-yoz', YANGI, { status: 404 }); expect(res.status).toBe(501); expect(json.code).toBe('FUNKSIYA_YOQ'); expect(JSON.stringify(json)).not.toContain('Could not find');
  });
});

describe('o‘qish', () => {
  it('shartnoma bo‘yicha, kompaniya bo‘yicha, bitta qayd va manba', async () => {
    const q = async (b: Record<string, unknown>) => { const { rpc } = await chaqir('sb', { kompaniya_id: 17, p_actor_id: 999, ...b }); return [rpc[0].yol, Object.fromEntries(rpc[0].q)]; };
    const asos = { p_kompaniya_id: '17', p_actor_id: '7' };
    expect(await q({ soro: 'shartnoma_pretenziya_royxat_v1', shartnoma_id: 9 })).toEqual(['t2_shartnoma_pretenziya_royxat_v1', { ...asos, p_shartnoma_id: '9' }]);
    expect(await q({ soro: 'shartnoma_pretenziya_royxat_v1' })).toEqual(['t2_shartnoma_pretenziya_royxat_v1', asos]);
    expect(await q({ soro: 'shartnoma_pretenziya_ol_v1', id: 5 })).toEqual(['t2_shartnoma_pretenziya_ol_v1', { ...asos, p_id: '5' }]);
    expect(await q({ soro: 'shartnoma_pretenziya_manba_v1', obyekt_id: 4 })).toEqual(['t2_shartnoma_pretenziya_manba_v1', { ...asos, p_obyekt_id: '4' }]);
  });
  it('id siz — bazaga bormaydi; funksiya yo‘q — FUNKSIYA_YOQ', async () => {
    expect((await chaqir('sb', { soro: 'shartnoma_pretenziya_ol_v1', kompaniya_id: 17 })).rpc).toHaveLength(0);
    expect((await chaqir('sb', { soro: 'shartnoma_pretenziya_royxat_v1', kompaniya_id: 17 }, { status: 404 })).json.code).toBe('FUNKSIYA_YOQ');
  });
});
