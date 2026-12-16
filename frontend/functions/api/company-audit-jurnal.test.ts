/** GET /api/company?audit_jurnal= — aktor FAQAT sessiyadan, filtrlar RPC ga o'tadi (cheklangan), rol rad etilsa 403, POST orqali chaqirib bo'lmaydi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { onRequestGet, onRequestPost } from './company';

const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key', SESSIYA_KALIT: 'a'.repeat(32) };
async function getCtx(qs: string, actorId = 3) {
  const token = await imzola({ rol: 'boss', email: 'boss@sinov', foydalanuvchi_id: actorId }, ENV.SESSIYA_KALIT);
  return { request: new Request('http://x/api/company' + qs, { headers: { Cookie: `sess=${token}` } }), env: ENV } as never;
}
afterEach(() => { vi.unstubAllGlobals(); });

describe('company ?audit_jurnal=', () => {
  it('aktor sessiyadan; filtrlar t2_audit_jurnal_v1 ga o\'tadi; limit 100 bilan cheklanadi', async () => {
    const f = vi.fn(async (u: string, init: RequestInit) => {
      expect(u).toContain('/rpc/t2_audit_jurnal_v1');
      expect(JSON.parse(init.body as string)).toMatchObject({
        p_actor_id: 3, p_kompaniya_id: 123, p_obyekt_id: 151, p_modul: 'akt', p_kim: 'Aziz', p_hujjat: 'F2 40', p_limit: 100,
        p_dan: '2026-12-16T00:00:00.000Z', p_gacha: null, p_oldin_vaqt: null, p_oldin_id: 55,
      });
      return Response.json({ ok: true, qatorlar: [], yana_bor: false, keyingi: null });
    });
    vi.stubGlobal('fetch', f);
    const r = await onRequestGet(await getCtx('?audit_jurnal=123&p_actor_id=999&obyekt=151&modul=akt&kim=Aziz&hujjat=F2%2040&limit=5000&dan=2026-12-16T00:00:00.000Z&gacha=xato&oldin_id=55'));
    expect(r.status).toBe(200); expect(f).toHaveBeenCalledTimes(1);
    expect(((await r.json()) as { ok: boolean }).ok).toBe(true);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
  });
  it('noto\'g\'ri kompaniya id — RPC chaqirilmaydi (400)', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const r = await onRequestGet(await getCtx('?audit_jurnal=abc'));
    expect(r.status).toBe(400); expect(f).not.toHaveBeenCalled();
  });
  it('MANAGEMENT_ROLE_REQUIRED — 403 (kirish kengaytirilmaydi)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: false, code: 'MANAGEMENT_ROLE_REQUIRED' })));
    const r = await onRequestGet(await getCtx('?audit_jurnal=123'));
    expect(r.status).toBe(403);
  });
  it('RPC 42501 (a\'zo emas) — 403', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: '42501', message: 'x' }), { status: 400 })));
    const r = await onRequestGet(await getCtx('?audit_jurnal=123'));
    expect(r.status).toBe(403);
  });
  it('POST action=audit_jurnal rad etiladi (faqat GET o\'qish)', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const token = await imzola({ rol: 'boss', email: 'boss@sinov', foydalanuvchi_id: 3 }, ENV.SESSIYA_KALIT);
    const r = await onRequestPost({ request: new Request('http://x/api/company', { method: 'POST', headers: { Cookie: `sess=${token}` }, body: JSON.stringify({ action: 'audit_jurnal', kompaniya_id: 1 }) }), env: ENV } as never);
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(f).not.toHaveBeenCalled();
  });
});
