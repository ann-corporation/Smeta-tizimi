// @vitest-environment node
/**
 * LABORANT darvozadan o'tadimi: middleware + shlyuz birga, HAQIQIY rol ruxsatlari bilan (ROLE_PERMISSIONS). 8 - o'z kompaniyasi, 9 - pudratchi (begona).
 * Obyekt bo'yicha yakuniy tekshiruv bazada (supabase/tests/lab-laborant-pglite.mjs): bu yerda so'rov bazagacha yetib borishi yoki borMASligi tekshiriladi.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequest as middleware } from './_middleware';
import { onRequestGet, onRequestPost } from './laboratoriya';
import { onRequestPost as sbYoz } from './sb-yoz';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vebKeshTozala } from '../_shared/veb-seans';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

const KEY = 'k'.repeat(32);
const OP = '00000000-0000-4000-8000-000000000001';
let rol = 'laborant', kalit: string | undefined = '1';
let rpclar: Array<{ nom: string; yuk: Record<string, any> }> = [];

beforeEach(() => {
  rol = 'laborant'; kalit = '1'; rpclar = [];
  vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const u = new URL(String(raw));
    const nom = u.pathname.split('/rpc/')[1];
    if (nom === 't2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
      context_kompaniyalar: [{ kompaniya_id: 8, effective_role: rol, permissions: ROLE_PERMISSIONS[rol as keyof typeof ROLE_PERMISSIONS] }] });
    if (nom?.startsWith('t2_')) { if (/^t2_(lab|aosr|akt|tolov|fakt)/.test(nom)) rpclar.push({ nom, yuk: JSON.parse(String(init?.body ?? '{}')) }); return Response.json({ ok: true, id: 1 }); }
    /* 21 - o'z obyekti, 31 - pudratchining obyekti */
    if (u.pathname.endsWith('/t2_obyekt')) return Response.json([{ id: 1, kompaniya_id: u.searchParams.get('id') === 'eq.31' ? 9 : 8 }]);
    const jadval = /\/(t2_lab_protokol|t2_aosr)$/.test(u.pathname) && /^(eq\.|in\.\()?([0-9]+)/.exec(u.searchParams.get('id') ?? '');
    if (jadval) return Response.json([{ id: Number(jadval[2]), kompaniya_id: 8, obyekt_id: 21 }]);
    return Response.json([]);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala(); });

const env = () => ({ SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: KEY, GAS_URL: 'https://synthetic.invalid', GAS_TOKEN: 's', HAMKOR_YOZISH: kalit });
async function chaqir(api: string, h: (c: never) => unknown, init: RequestInit, qs = '') {
  const cookie = 'sess=' + await imzola({ rol: 'prorab', foydalanuvchi_id: 7 }, KEY);
  const request = new Request(`https://site.test/api/${api}${qs}`, { ...init, headers: { 'Content-Type': 'application/json', Cookie: cookie } });
  const ctx = { request, env: env(), data: {}, waitUntil: vi.fn() } as Record<string, unknown>;
  ctx.next = () => h(ctx as never);
  const res = await middleware(ctx as never) as Response;
  return { status: res.status, json: await res.json() as Record<string, any> };
}
const lab = (b: Record<string, unknown>) => chaqir('laboratoriya', onRequestPost as never, { method: 'POST', body: JSON.stringify({ kompaniya_id: 8, operation_id: OP, ...b }) });
const yoz = (b: Record<string, unknown>) => chaqir('sb-yoz', sbYoz as never, { method: 'POST', body: JSON.stringify({ kompaniya_id: 8, operation_id: OP, ...b }) });

const YUKLA = { amal: 'protokol_yukla', aloqa_id: 2, sinov_turi: 'boshqa', natija: 'mos', document_ids: [5] };
const NAMUNA = { amal: 'namuna_ol', konstruksiya: 'Fm-1', quyish_sana: '2026-12-01' };
const OZ = { amal: 'oz_protokol', obyekt_id: 21, sinov_turi: 'beton_kub', natija: 'mos', protokol_raqam: '1', protokol_sana: '2026-12-29', document_ids: [5], maydon: { olchangan_mpa: '27' } };

describe('laborant: o\'z laboratoriyasi', () => {
  it('o\'z obyektidan namuna oladi va protokol yozadi; actor sessiyadan, pul maydoni o\'tmaydi', async () => {
    expect((await lab({ ...NAMUNA, obyekt_id: 21 })).status).toBe(200);
    expect((await lab({ ...OZ, summa: 5000, invoys_raqam: 'X', p_actor_id: 99 })).status).toBe(200);
    expect(rpclar.map((x) => x.nom)).toEqual(['t2_lab_namuna_ol_v1', 't2_lab_oz_protokol_v1']);
    expect(rpclar[0].yuk).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 8, p_operation_id: OP, p_malumot: { obyekt_id: 21, sorov_id: null } });
    expect(rpclar[1].yuk).toMatchObject({ p_actor_id: 7, p_obyekt_id: 21, p_document_ids: [5] });
    expect(JSON.stringify(rpclar[1].yuk)).not.toMatch(/summa|invoys|5000/);
  });
  it('begona kompaniya nomidan yoki begona obyektni o\'ziniki deb yozolmaydi (bazagacha bormaydi)', async () => {
    for (const b of [{ ...OZ, obyekt_id: 31 }, { ...NAMUNA, obyekt_id: 31 }, { ...OZ, kompaniya_id: 9 }]) expect((await lab(b)).status).toBe(403);
    expect(rpclar).toEqual([]);
  });
  it('operation_id, fayl va sana majburiy', async () => {
    for (const b of [{ ...OZ, operation_id: undefined }, { ...OZ, document_ids: [] }, { ...OZ, protokol_sana: null }, { ...OZ, natija: 'nomalum' }, { ...NAMUNA }, { ...NAMUNA, obyekt_id: 21, operation_id: 'x' }]) expect((await lab(b)).status).toBe(400);
    expect(rpclar).toEqual([]);
  });
  it('protokolning akt bog\'ini to\'g\'ridan-to\'g\'ri almashtira olmaydi (tasdiqlangan aktga tegmasin); PTO avvalgidek', async () => {
    const b = { amal: 'lab_protokol_bog_saqla', protokol_id: 1, aosr_ids: [6], qator_ids: [] };
    const r = await yoz(b); expect([r.status, r.json.code]).toEqual([403, 'PTO_KERAK']); expect(rpclar).toEqual([]);
    rol = 'pto'; vakolatKeshTozala();
    expect((await yoz(b)).status).toBe(200); expect(rpclar.map((x) => x.nom)).toEqual(['t2_lab_protokol_bog_saqla_v1']);
  });
  it('hamma varaq tartibi bilan bazaga boradi; 10 tadan ko\'pi rad', async () => {
    expect((await lab({ ...OZ, document_ids: [9, 5, 7] })).status).toBe(200); expect(rpclar[0].yuk.p_document_ids).toEqual([9, 5, 7]);
    expect((await lab({ ...OZ, document_ids: Array.from({ length: 11 }, (_, i) => i + 1) })).status).toBe(400);
  });
  it('fakt, F-2 va to\'lov darvozada rad etiladi', async () => {
    for (const b of [{ amal: 'fakt_yoz_v2', obyekt_id: 21 }, { amal: 'akt_yarat_v2', obyekt_id: 21 }, { amal: 'tolov_yoz', obyekt_id: 21 }]) expect((await yoz(b)).status, b.amal).toBe(403);
    expect(rpclar).toEqual([]);
  });
});

describe('tashqi laboratoriya: pudratchi obyekti', () => {
  it('pudratchi obyekti `obyekt_id` bilan kelsa umumiy darvoza to\'xtatadi; `hamkor_obyekt_id` bazagacha yetadi (ruxsatni baza beradi)', async () => {
    kalit = '0'; expect((await lab({ ...YUKLA, obyekt_id: 31 })).json.code).toBe('PERMISSION_DENIED'); kalit = '1';
    expect((await lab({ ...YUKLA, hamkor_obyekt_id: 31 })).status).toBe(200);
    expect((await lab({ ...NAMUNA, aloqa_id: 2, hamkor_obyekt_id: 31 })).status).toBe(200);
    expect((await lab({ ...NAMUNA, sorov_id: 77 })).status).toBe(200);
    expect(rpclar.map((x) => [x.nom, x.yuk.p_kompaniya_id, x.yuk.p_obyekt_id ?? x.yuk.p_malumot.obyekt_id, x.yuk.p_malumot.sorov_id ?? null])).toEqual([
      ['t2_lab_protokol_yukla_v1', 8, 31, null], ['t2_lab_namuna_ol_v1', 8, 31, null], ['t2_lab_namuna_ol_v1', 8, null, 77]]);
  });
  it.each([undefined, '0', 'true', ' 1'])('hamkor yozuvi kaliti yopiq (%s): saytning o\'z so\'rovi ham bazaga bormaydi; pudratchi so\'roviga javob va o\'qish ochiq', async (k) => {
    kalit = k;
    for (const b of [{ ...YUKLA, hamkor_obyekt_id: 31 }, { ...YUKLA, obyekt_id: 21, hamkor_qator_id: 5 }, { ...YUKLA, obyekt_id: 21, asl_sorov_id: 5 }, { ...YUKLA, obyekt_id: 21 }, { ...NAMUNA, sorov_id: '9999999999999999', aloqa_id: 2, hamkor_obyekt_id: 31 }, { ...NAMUNA, aloqa_id: 2, hamkor_obyekt_id: 31 }, { ...NAMUNA, amal: 'namuna_yoz', aloqa_id: 2, hamkor_obyekt_id: 31 }]) {
      const r = await lab(b); expect([r.status, r.json.code, r.json.sabab]).toEqual([403, 'PERMISSION_DENIED', 'HAMKOR_YOZISH_YOPIQ']);
    }
    expect(rpclar).toEqual([]);
    expect((await lab({ ...NAMUNA, sorov_id: 77, aloqa_id: 2, hamkor_obyekt_id: 31 })).status).toBe(200);
    expect((await lab({ ...NAMUNA, obyekt_id: 21 })).status).toBe(200); expect((await lab({ ...OZ })).status).toBe(200);
    expect((await chaqir('laboratoriya', onRequestGet as never, { method: 'GET' }, '?bolim=royxat&kompaniya_id=8&yonalish=kelgan&hamkor_obyekt_id=31')).status).toBe(200);
  });
  it('kelgan so\'rovlarni pudratchi obyekti bo\'yicha ajratadi', async () => {
    const r = await chaqir('laboratoriya', onRequestGet as never, { method: 'GET' }, '?bolim=royxat&kompaniya_id=8&yonalish=kelgan&hamkor_obyekt_id=31');
    expect(r.status).toBe(200);
    expect(rpclar[0]).toMatchObject({ nom: 't2_lab_sorov_royxat_v1', yuk: { p_kompaniya_id: 8, p_obyekt_id: 31, p_yonalish: 'kelgan' } });
  });
});

describe('akt egasi: ilovani tanlash va uzish', () => {
  it('PTO yuboradi; noto\'g\'ri amal rad', async () => {
    rol = 'pto';
    expect((await lab({ amal: 'aosr_ilova_yoz', protokol_id: 4, aosr_id: 6, ilova_amal: 'ula' })).status).toBe(200);
    expect((await lab({ amal: 'aosr_ilova_yoz', protokol_id: 4, aosr_id: 6, ilova_amal: 'ochir' })).status).toBe(400);
    expect(rpclar).toEqual([{ nom: 't2_lab_aosr_ilova_yoz_v1', yuk: { p_actor_id: 7, p_kompaniya_id: 8, p_protokol_id: 4, p_aosr_id: 6, p_amal: 'ula', p_operation_id: OP } }]);
  });
});
