import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

/** Shartnoma/AOSR/ombor yozuvi document.write ning o'zi bilan o'tmaydi; a'zoga taklif qilinadigan har lavozim beriladi. */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '11111111-1111-4111-8111-111111111111';
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

async function chaqir(rol: string, body: Record<string, unknown>, yoqRpc: string[] = []) {
  const rpc: { nom: string; yuk: Record<string, unknown> }[] = [];
  vi.stubGlobal('console', { ...console, error: () => undefined });
  const permissions = [...((ROLE_PERMISSIONS as Record<string, readonly string[]>)[rol] ?? [])];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const nom = url.pathname.replace('/rest/v1/rpc/', '');
      rpc.push({ nom, yuk: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown> });
      return yoqRpc.includes(nom) ? Response.json({ code: 'PGRST202', message: 'yo‘q' }, { status: 404 }) : Response.json({ ok: true });
    }
    if (url.pathname.startsWith('/rest/v1/t2_')) return Response.json([{ id: 5, kompaniya_id: 17 }]);
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: rol as never, email: 'a@b.uz', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] } as never, env.SESSIYA_KALIT);
  const res = await yozish({ request: new Request('https://test/api/sb-yoz', { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never);
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}
const SHARTNOMA = { amal: 'shartnoma_saqla', kompaniya_id: 17, raqam: 'SH-1', nom: 'Sinov', operation_id: OP };

describe('shartnoma_saqla', () => {
  it.each(['geodezist', 'smetachi', 'laborant', 'mehnat_muhofaza', 'ekspert', 'bosh_muhandis'])('%s — 403, bazaga yetmaydi', async (rol) => {
    const { res, rpc, json } = await chaqir(rol, SHARTNOMA);
    expect(res.status).toBe(403);
    expect(json).toMatchObject({ code: 'PERMISSION_DENIED', soha: 'shartnoma' });
    expect(rpc.map((r) => r.nom)).not.toContain('t2_shartnoma_saqla_v3');
  });
  it.each(['boss', 'admin', 'pto', 'prorab', 'yurist'])('%s — yozadi, kim yozgani bazaga boradi', async (rol) => {
    const { res, rpc } = await chaqir(rol, SHARTNOMA);
    expect(res.status).toBe(200);
    expect(rpc.find((r) => r.nom === 't2_shartnoma_saqla_v3')?.yuk).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 17, p_raqam: 'SH-1', p_operation_id: OP });
  });
  it('migratsiya hali qo‘llanmagan bazada avvalgi RPC, actor siz', async () => {
    const { res, rpc } = await chaqir('pto', SHARTNOMA, ['t2_shartnoma_saqla_v3']);
    expect(res.status).toBe(200);
    const eski = rpc.find((r) => r.nom === 't2_shartnoma_saqla');
    expect(eski?.yuk).toMatchObject({ p_kompaniya_id: 17, p_raqam: 'SH-1' });
    expect(eski?.yuk).not.toHaveProperty('p_actor_id');
    expect(eski?.yuk).not.toHaveProperty('p_operation_id');
  });
});

describe('azolik_rol_ozgartir', () => {
  const body = (yangi_rol: string) => ({ amal: 'azolik_rol_ozgartir', kompaniya_id: 17, azolik_id: 5, yangi_rol, operation_id: OP });
  it.each(['geodezist', 'smetachi', 'kassir', 'bosh_muhandis', 'usta', 'admin'])('%s lavozimi rad etilmaydi', async (rol) => {
    const { json } = await chaqir('boss', body(rol));
    expect(String(json.error ?? '')).not.toContain('noto\'g\'ri');
    expect(json.ok).toBe(true);
  });
  it.each(['superadmin', 'director', 'tekshiruvchi', ''])('«%s» — rad', async (rol) => {
    const { json, rpc } = await chaqir('boss', body(rol));
    expect(json.ok).toBe(false);
    expect(rpc.some((r) => /membership|azolik/.test(r.nom))).toBe(false);
  });
});
