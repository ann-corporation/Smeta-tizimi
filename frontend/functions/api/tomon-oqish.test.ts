/**
 * Haqiqiy tashqi tomon: buyurtmachi/nazorat kompaniyasi 11, obyekt PUDRATCHINIKI (kompaniya 1). So'rov haqiqiy _middleware orqali o'tadi.
 * Begona obyektni bazaning o'zi yopishi — supabase/tests/tashqi-tomon-pglite.mjs.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { onRequest } from './_middleware';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'server-only', SESSIYA_KALIT: 'k'.repeat(32) };
const PUDRATCHI = 1; const BIZ = 11;

async function yurgiz(rol: string, method: string, yol: string, body?: unknown): Promise<string> {
  vakolatKeshTozala();
  const next = vi.fn(async () => Response.json({ ok: true }));
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => (new URL(raw).pathname.endsWith('/rpc/t2_men_v1')
    ? Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: BIZ, effective_role: rol, permissions: (ROLE_PERMISSIONS as Record<string, readonly string[]>)[rol], explicit_denials: [] }] })
    : Response.json([{ kompaniya_id: PUDRATCHI }]))));
  const token = await imzola({ rol, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: BIZ, rol }] } as never, env.SESSIYA_KALIT);
  const request = new Request('https://sayt' + yol, { method, headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const r = await onRequest({ request, env, data: {}, next } as never) as Response;
  return next.mock.calls.length ? 'otdi' : String(r.status);
}
afterEach(() => vi.unstubAllGlobals());

const t = (bolim: string, qolgan = '&obyekt_id=101') => `/api/tomon?bolim=${bolim}&kompaniya_id=${BIZ}${qolgan}`;

/** Birlashtirishda jim yo'qolmasin: qoida fayli ham, _middleware.ts dagi chaqiruv ham kerak (biri olib tashlansa shu yerda 403). */
const OCHIQ: [string, string][] = [
  ['foto lenta', `/api/foto-dalil?kompaniya_id=${BIZ}&obyekt_id=101`],
  ['grafikning tomon ko‘rinishi', `/api/grafik?kompaniya_id=${BIZ}&obyekt_id=101&beruvchi_kompaniya_id=${PUDRATCHI}`],
];
describe('tashqi tomon pudratchining obyektini o‘qiydi: foto va grafik', () => {
  it.each(OCHIQ)('%s ochiq: qoida va uning _middleware.ts dagi chaqiruvi joyida', async (nom, yol) => {
    expect(await yurgiz('boss', 'GET', yol), `${nom}: _shared/tomon-oqish.ts yoki _middleware.ts dagi ozKompaniyaOqishi chaqiruvi yo‘qolgan`).toBe('otdi');
  });
  it.each(OCHIQ)('%s: o‘z kompaniyasida ruxsati yo‘q xodimga ochilmaydi', async (_nom, yol) => { expect(await yurgiz('haydovchi', 'GET', yol)).toBe('403'); });
  it.each([
    ['egasining rejasi', `/api/grafik?kompaniya_id=${BIZ}&obyekt_id=101`], ['egasining kalendari', `/api/grafik?kompaniya_id=${BIZ}&obyekt_id=101&beruvchi_kompaniya_id=1&kalendar=1`],
    ['foto pudratchi nomidan', `/api/foto-dalil?kompaniya_id=${PUDRATCHI}&obyekt_id=101`], ['ikki kompaniya', `/api/foto-dalil?kompaniya_id=${BIZ}&kompaniya_id=${PUDRATCHI}&obyekt_id=101`],
    ['ikki obyekt', `/api/foto-dalil?kompaniya_id=${BIZ}&obyekt_id=101&obyekt_id=102`], ['kompaniyasiz', '/api/foto-dalil?obyekt_id=101'],
    ['yana boshqa yozuv bilan', `/api/foto-dalil?kompaniya_id=${BIZ}&obyekt_id=101&document_id=5`],
    ['ulashlar', t('ulashlar')], ['begona hujjatlar', `/api/hujjat-royxat?kompaniya_id=${BIZ}&obyekt_id=101`],
  ])('%s — yopiq', async (_nom, yol) => { expect(await yurgiz('boss', 'GET', yol)).toBe('403'); });
  it('yozish yopiq: suratni begona obyektga bog‘lab bo‘lmaydi', async () => {
    expect(await yurgiz('boss', 'POST', '/api/foto-dalil', { amal: 'bogla', kompaniya_id: BIZ, obyekt_id: 101, document_id: 5, manba_turi: 'obyekt' })).toBe('403');
  });
});
