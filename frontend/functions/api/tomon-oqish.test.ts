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

describe('tashqi tomon pudratchining obyektini o‘qiydi', () => {
  it.each([
    t('obyektlar', '&obyekt_id=101&ustama=1'), t('hajm', '&aloqa_id=1&obyekt_id=101'), t('sverka', '&aloqa_id=1&obyekt_id=101'), t('nazorat_qabul', '&aloqa_id=1&obyekt_id=101'),
    t('izohlar', '&akt_id=5'), t('imzochilar'), t('nazorat_aosr_stol'), t('tekshiruvlar'), t('eslatmalar'),
  ])('%s — rahbar va inspektor uchun ochiq', async (yol) => {
    expect([await yurgiz('boss', 'GET', yol), await yurgiz('inspektor', 'GET', yol)]).toEqual(['otdi', 'otdi']);
  });
  it('foto lenta va grafikning tomon ko‘rinishi — rahbar uchun ochiq', async () => {
    expect(await yurgiz('boss', 'GET', `/api/foto-dalil?kompaniya_id=${BIZ}&obyekt_id=101`)).toBe('otdi');
    expect(await yurgiz('boss', 'GET', `/api/grafik?kompaniya_id=${BIZ}&obyekt_id=101&beruvchi_kompaniya_id=${PUDRATCHI}`)).toBe('otdi');
  });
  it.each([
    ['egasining rejasi', `/api/grafik?kompaniya_id=${BIZ}&obyekt_id=101`], ['egasining kalendari', `/api/grafik?kompaniya_id=${BIZ}&obyekt_id=101&beruvchi_kompaniya_id=1&kalendar=1`],
    ['ro‘yxatda yo‘q o‘qish', t('ulashlar')], ['pudratchi nomidan', `/api/tomon?bolim=nazorat_qabul&kompaniya_id=${PUDRATCHI}&aloqa_id=1&obyekt_id=101`],
    ['ikki kompaniya', t('nazorat_qabul', `&kompaniya_id=${PUDRATCHI}&obyekt_id=101`)], ['ikki bo‘lim', t('hajm', '&bolim=ulashlar&obyekt_id=101')],
    ['kompaniyasiz', '/api/tomon?bolim=nazorat_qabul&obyekt_id=101'], ['begona hujjatlar', `/api/hujjat-royxat?kompaniya_id=${BIZ}&obyekt_id=101`],
  ])('%s — yopiq', async (_nom, yol) => { expect(await yurgiz('boss', 'GET', yol)).toBe('403'); });
  it('o‘z kompaniyasida ruxsati yo‘q xodimga ochilmaydi', async () => {
    expect(await yurgiz('haydovchi', 'GET', t('nazorat_qabul', '&aloqa_id=1&obyekt_id=101'))).toBe('403');
    expect(await yurgiz('haydovchi', 'GET', `/api/foto-dalil?kompaniya_id=${BIZ}&obyekt_id=101`)).toBe('403');
  });
});
