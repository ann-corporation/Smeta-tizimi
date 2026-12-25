import { afterEach, describe, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { qulfDarvoza } from '../_shared/qulf-darvoza';
import { xotiraStore } from '../_shared/qulf-xotira';
import type { QulfStore } from '../_shared/qulf-amal';
import { writeCommandPermission } from '../_shared/write-command-policy';
import { PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { onRequest } from './_middleware';
import { onRequestPost } from './sb-yoz';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'server-only', SESSIYA_KALIT: 'k'.repeat(32) };
const op = '11111111-1111-4111-8111-111111111111';
const hujjatlar = [{ manba_tur: 'tolov', manba_id: 5 }];
const asos = { amal: 'bux_qayta_otkazish_v1', kompaniya_id: 3, hujjatlar, operation_id: op };
const hammasi = PERMISSIONS.filter((p) => !p.startsWith('control.global'));
type Rol = Parameters<typeof imzola>[0]['rol'];
const token = (rol: Rol) => imzola({ rol, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 3, rol }] }, env.SESSIYA_KALIT);
const sorov = async (rol: Rol, body: unknown) => new Request('https://test/api/sb-yoz', { method: 'POST', headers: { Cookie: 'sess=' + await token(rol), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const pinli = (): QulfStore => ({ ...xotiraStore(), talab: async () => ({ talab: true, rejim: 'pin', pin: true, kalit: false }) });

function baza(rol: Rol, permissions: string[]) {
  const rpc: Record<string, unknown>[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 3, effective_role: rol, permissions, explicit_denials: [] }] });
    if (url.pathname.endsWith('/rpc/t2_actor_kompaniya_azo_tekshir')) return Response.json(rol);
    if (url.pathname.endsWith('/rpc/t2_bux_qayta_otkazish_v1')) { rpc.push(JSON.parse(String(init?.body))); return Response.json({ ok: true }); }
    return Response.json([{ id: 5, kompaniya_id: 3 }]);
  }));
  return rpc;
}
afterEach(() => vi.unstubAllGlobals());

describe('bux_qayta_otkazish_v1 shlyuzda', () => {
  it('ruxsat: accounting.approve', () => { expect(writeCommandPermission('bux_qayta_otkazish_v1')).toBe('accounting.approve'); });

  it('quruq ko\'rik step-up so\'ramaydi; haqiqiy o\'tkazish (yoki dry ko\'rsatilmasa) so\'raydi', async () => {
    const q = async (dry: unknown) => qulfDarvoza(await sorov('bugalter', { ...asos, dry }), env, 'sb-yoz', { ...asos, dry }, pinli());
    expect(await q(true)).toBeNull();
    for (const dry of [false, undefined, 'true']) {
      const r = await q(dry);
      expect(r?.status).toBe(403);
      expect(await r!.json()).toMatchObject({ code: 'STEP_UP_KERAK' });
    }
  });

  it('buxgalter bo\'lmagan rol (accounting.approve yo\'q) rad etiladi', async () => {
    for (const dry of [true, false]) {
      vakolatKeshTozala();
      baza('pto', hammasi.filter((p) => p !== 'accounting.approve'));
      const next = vi.fn(async () => Response.json({ ok: true }));
      const r = await onRequest({ request: await sorov('pto', { ...asos, dry }), env, data: {}, next } as never);
      expect(r.status).toBe(403);
      expect(next).not.toHaveBeenCalled();
    }
  });

  it('buxgalter: darvozadan o\'tadi; RPC ga actor sessiyadan, dry aniq ketadi', async () => {
    vakolatKeshTozala();
    const rpc = baza('bugalter', ['company.read', 'financial.read', 'financial.write', 'accounting.approve']);
    const next = vi.fn(async () => Response.json({ ok: true }));
    expect((await onRequest({ request: await sorov('bugalter', { ...asos, dry: true }), env, data: {}, next } as never)).status).toBe(200);
    expect(next).toHaveBeenCalled();
    const res = await onRequestPost({ request: await sorov('bugalter', { ...asos, dry: true, actor_id: 999 }), env } as never);
    expect(res.status).toBe(200);
    expect(rpc).toEqual([{ p_actor_id: 7, p_kompaniya_id: 3, p_operation_id: op, p_hujjatlar: hujjatlar, p_dry: true }]);
  });

  it.each([
    ['dry yo\'q', { hujjatlar }],
    ['bo\'sh ro\'yxat', { hujjatlar: [], dry: true }],
    ['noto\'g\'ri hujjat', { hujjatlar: [{ manba_tur: 'x;', manba_id: 1 }], dry: true }],
  ])('%s: 400, RPC chaqirilmaydi', async (_n, yuk) => {
    vakolatKeshTozala();
    const rpc = baza('bugalter', ['company.read', 'financial.write', 'accounting.approve']);
    const res = await onRequestPost({ request: await sorov('bugalter', { amal: asos.amal, kompaniya_id: 3, operation_id: op, ...yuk }), env } as never);
    expect(res.status).toBe(400);
    expect(rpc).toHaveLength(0);
  });
});
