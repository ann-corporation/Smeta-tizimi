import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from './_middleware';
import { onRequestPost as yozish } from './sb-yoz';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';

/**
 * Faqat ko‘rish rollari (kuzatuvchi va boshq.): UI dagi tahrir tugmalari ortidagi HAR BIR yozish amali server
 * darajasida rad etiladi. Ruxsatlar — t2_role_permissions_v2 (20270220100000) natijasining nusxasi.
 * Nazorat: boss shu amallarning har birida darvozadan o‘tadi (ya’ni 403 «amal ro‘yxatda yo‘q» tufayli emas).
 */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '11111111-1111-4111-8111-111111111111';
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

const OQISH = ['company.read', 'project.read', 'object.read', 'document.read', 'f2.read', 'smeta.read', 'fakt.read'];
const ROLLAR: Record<string, string[]> = {
  kuzatuvchi: OQISH,
  pudratchi: [...OQISH, 'narx.read'],
  buyurtmachi: [...OQISH, 'narx.read', 'financial.read', 'accounting.read'],
  rahbar: [...OQISH, 'narx.read', 'control.company.read', 'financial.read', 'accounting.read', 'procurement.read', 'logistics.read', 'warehouse.read', 'quality.read', 'design.read', 'hr.read', 'payroll.read', 'machinery.read', 'sales.read'],
  inspektor: ['company.read', 'object.read', 'document.read', 'quality.read', 'quality.inspect', 'quality.decide'],
};
const BOSS = [...new Set(Object.values(ROLLAR).flat()), 'company.profile.update', 'company.member.manage', 'project.write', 'object.write', 'document.write', 'smeta.write', 'fakt.write', 'narx.write',
  'financial.write', 'accounting.write', 'f2.import', 'f2.prepare', 'f2.approve', 'f2.cancel', 'f2.correct', 'hr.write', 'hr.tabel.write', 'hr.pii.write', 'payroll.write'];

/** [UI amali, API, so‘rov tanasi]. */
const YOZUVLAR: Array<[string, string, Record<string, unknown>]> = [
  ['obyekt yaratish', 'sb-yoz', { amal: 'obyekt_yarat', kompaniya_id: 17, nom: 'x' }],
  ['obyektni tahrirlash / lokatsiya', 'sb-yoz', { amal: 'obyekt_yangila', id: 5, kutilgan_versiya: 1, nom: 'x' }],
  ['obyektni korzinkaga', 'sb-yoz', { amal: 'arxivla_v1', tur: 'obyekt', id: 5 }],
  ['obyektni loyihaga biriktirish', 'sb-yoz', { amal: 'obyekt_loyihaga_biriktir', obyekt_id: 5, loyiha_id: 5 }],
  ['loyiha yaratish', 'sb-yoz', { amal: 'loyiha_yarat', kompaniya_id: 17, nom: 'x' }],
  ['loyihani tahrirlash', 'sb-yoz', { amal: 'loyiha_yangila', id: 5, kutilgan_versiya: 1, nom: 'x' }],
  ['loyihani o‘chirish', 'sb-yoz', { amal: 'loyiha_ochir', id: 5 }],
  ['loyiha ishtirokchisi qo‘shish', 'sb-yoz', { amal: 'loyiha_qatnashchi_biriktir', loyiha_id: 5, tenant_id: 17, kontragent_id: 5, rol: 'subpudratchi', expected_version: 1, operation_id: OP }],
  ['loyiha ishtirokchisini chiqarish', 'sb-yoz', { amal: 'loyiha_qatnashchi_ochir', id: 5, kutilgan_versiya: 1 }],
  ['smeta qatorini tahrirlash', 'sb-yoz', { amal: 'qator_tahrir', qator_id: 5, kutilgan_versiya: 1, maydon: 'nom', qiymat: 'x' }],
  ['fakt yozish', 'sb-yoz', { amal: 'fakt_yoz_v2', kompaniya_id: 17, obyekt_id: 5, sana: '2026-12-01', operation_id: OP, qatorlar: [{ qator_id: 5, hajm: 1 }] }],
  ['bajarilmaydi deb belgilash', 'sb-yoz', { amal: 'bajarilmadi_belgila', kompaniya_id: 17, obyekt_id: 5, sabab_kod: 'boshqa', sabab: 'sinov sababi', qatorlar: [{ qator_id: 5, hajm: 1 }], operation_id: OP }],
  ['F-2 qoralama yaratish', 'sb-yoz', { amal: 'akt_yarat_v2', kompaniya_id: 17, obyekt_id: 5, oy: '2026-12-01', tur: 'f2', operation_id: OP, qatorlar: [{ qator_id: 5, hajm: 1, certified_quantity: 1 }] }],
  ['F-2 tasdiqlash', 'sb-yoz', { amal: 'akt_lifecycle_transition_v1', kompaniya_id: 17, akt_id: 5, operation_id: OP, to_status: 'approved', kutilgan_versiya: 1 }],
  ['F-2 bekor qilish', 'sb-yoz', { amal: 'akt_bekor', akt_id: 5 }],
  ['kontragent saqlash', 'sb-yoz', { amal: 'kontragent_saqla', kompaniya_id: 17, inn: '123456789', nom: 'x' }],
  ['kontragent o‘chirish', 'sb-yoz', { amal: 'kontragent_ochir', id: 5 }],
  ['xodim saqlash', 'sb-yoz', { amal: 'hr_xodim_saqla_v1', kompaniya_id: 17, kadr_id: 5, operation_id: OP }],
  ['tabel saqlash', 'sb-yoz', { amal: 'hr_tabel_saqla_v1', kompaniya_id: 17, oy: '2026-12', qatorlar: [], operation_id: OP }],
  ['ish haqi hisoblash / tasdiqlash', 'sb-yoz', { amal: 'hr_oylik_v1', kompaniya_id: 17, oy: '2026-12', operation_id: OP }],
  ['ushlanma stavkasi / KPI sxemasi', 'sb-yoz', { amal: 'hr_sxema_saqla_v1', kompaniya_id: 17, operation_id: OP }],
  ['KPI qoidasi', 'sb-yoz', { amal: 'hr_kpi_qoida_saqla_v1', kompaniya_id: 17, operation_id: OP }],
  ['ish kalendari / tatil', 'sb-yoz', { amal: 'hr_kalendar_saqla_v1', kompaniya_id: 17, operation_id: OP }],
  ['jarima / bonus', 'sb-yoz', { amal: 'hr_tuzatma_saqla_v1', kompaniya_id: 17, operation_id: OP }],
  ['instruktaj yozish', 'sb-yoz', { amal: 'hse_instruktaj_yoz_v1', kompaniya_id: 17, operation_id: OP }],
  ['naryad-dopusk', 'sb-yoz', { amal: 'hse_naryad_yoz_v1', kompaniya_id: 17, operation_id: OP }],
  ['bajarilmadi belgisini bekor qilish', 'sb-yoz', { amal: 'bajarilmadi_bekor', kompaniya_id: 17, id: 5, sabab: 'sinov sababi', operation_id: OP }],
  ['smeta versiyasini yuklash', 'sb-yoz', { amal: 'smeta_versiya_yarat_v1', kompaniya_id: 17, obyekt_id: 5, nom: 'x', tur: 'dastlabki', operation_id: OP }],
  ['ostatkadan chiqarish (istisno)', 'hujjat-nazorat', { amal: 'ozgarish-yarat', obyekt_id: 5, operation_id: OP }],
  ['a’zo qo‘shish', 'company', { action: 'member_add', kompaniya_id: 17 }],
  ['a’zo taklif qilish', 'company', { action: 'member_invite', kompaniya_id: 17 }],
  ['a’zo roli / chiqarish', 'company', { action: 'member_role', kompaniya_id: 17, azolik_id: 5 }],
  ['a’zo ruxsati', 'company', { action: 'azolik_ruxsat_ber', kompaniya_id: 17, azolik_id: 5 }],
  ['bo‘lim o‘chirish', 'company', { action: 'bolim_ochir', kompaniya_id: 17, id: 5 }],
  ['kompaniya profili', 'company', { action: 'profile_update', kompaniya_id: 17 }],
  ['smeta yuklash', 'smeta-yukla', { obyekt_id: 5 }],
  ['transport belgilash', 'transport', { amal: 'belgila', obyekt_id: 5 }],
  ['shartnoma doirasi', 'contract-scope', { obyekt_id: 5 }],
];

/** O‘qishdan boshqa har qanday bazaga murojaat shu ro‘yxatga tushadi. */
function soxtaBaza(rol: string, permissions: string[]) {
  const yozildi: string[] = [];
  vi.stubGlobal('console', { ...console, error: () => undefined, warn: () => undefined });
  vi.stubGlobal('fetch', vi.fn(async (raw: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(raw instanceof Request ? raw.url : raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (!url.pathname.startsWith('/rest/v1/rpc/') && (init?.method ?? 'GET') === 'GET') return Response.json([{ id: 5, kompaniya_id: 17 }]);
    yozildi.push(url.pathname.replace('/rest/v1/', ''));
    return Response.json({ ok: true });
  }));
  return yozildi;
}

async function sorov(api: string, body: Record<string, unknown>, rol: string) {
  const token = await imzola({ rol: rol as never, email: 'a@b.uz', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] } as never, env.SESSIYA_KALIT);
  return new Request('https://test/api/' + api, { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

async function darvoza(api: string, body: Record<string, unknown>, rol: string) {
  const next = vi.fn(async () => Response.json({ ok: true }));
  const res = await onRequest({ request: await sorov(api, body, rol), env, data: {}, next, waitUntil: () => undefined } as never);
  return { res, otdi: next.mock.calls.length > 0 };
}

describe.each(Object.keys(ROLLAR))('%s: yozish amallari serverda yopiq', (rol) => {
  it.each(YOZUVLAR)('%s (%s) — 403, handlerga yetmaydi', async (_nom, api, body) => {
    soxtaBaza(rol, ROLLAR[rol]);
    const { res, otdi } = await darvoza(api, body, rol);
    expect(res.status).toBe(403);
    expect(otdi).toBe(false);
  });

  // HR (kalendar/tabel/xodimdan tashqari) va HSE amallarida sb-yoz ichida ikkinchi tekshiruv yo‘q: ikkinchi qatlam — RPC.
  const faqatDarvoza = /^(hr_(oylik|sxema|kpi_qoida|tuzatma)|hse_)/;
  it.each(YOZUVLAR.filter(([, api, body]) => api === 'sb-yoz' && !faqatDarvoza.test(String(body.amal))))('%s — sb-yoz o‘zi ham bazaga yozmaydi', async (_nom, _api, body) => {
    const yozildi = soxtaBaza(rol, ROLLAR[rol]);
    const res = await yozish({ request: await sorov('sb-yoz', body, rol), env, data: {}, waitUntil: () => undefined } as never);
    expect(res.status).toBe(403);
    expect(yozildi).toEqual([]);
  });
});

describe('nazorat: boss shu amallarda darvozadan o‘tadi', () => {
  it.each(YOZUVLAR)('%s (%s)', async (_nom, api, body) => {
    soxtaBaza('boss', BOSS);
    const { otdi } = await darvoza(api, body, 'boss');
    expect(otdi).toBe(true);
  });
});
