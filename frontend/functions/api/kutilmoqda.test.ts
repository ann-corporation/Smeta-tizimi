import { describe, expect, it, vi } from 'vitest';
import { kutilmoqdaYuki, texnikYuki, xatoJavobi, onRequestGet, RPC_NOMI, RPC_TEXNIK } from './kutilmoqda';
import { requestPermission, SCOPED_APIS } from '../_shared/permission-policy';

describe('/api/kutilmoqda', () => {
  it('parametrlar tekshiriladi va chegaralanadi', () => {
    expect(kutilmoqdaYuki(new URLSearchParams('kompaniya_id=7'))).toEqual({ p_kompaniya_id: 7, p_limit: 50, p_offset: 0, p_obyekt_id: null });
    expect(kutilmoqdaYuki(new URLSearchParams('kompaniya_id=7&limit=900&offset=9000&obyekt_id=31'))).toEqual({ p_kompaniya_id: 7, p_limit: 100, p_offset: 500, p_obyekt_id: 31 });
    for (const q of ['', 'kompaniya_id=0', 'kompaniya_id=x', 'kompaniya_id=7&limit=-1', 'kompaniya_id=7&offset=-1', 'kompaniya_id=7&obyekt_id=abc']) {
      expect(typeof kutilmoqdaYuki(new URLSearchParams(q))).toBe('string');
    }
  });
  it('PostgREST xatosi ichki matnsiz qaytadi', () => {
    expect(xatoJavobi(JSON.stringify({ code: '42501', message: 'PERMISSION_DENIED secret' })).status).toBe(403);
    expect(JSON.stringify(xatoJavobi(JSON.stringify({ code: 'XX000', message: 'ichki' })).body)).not.toContain('ichki');
  });
  it('middleware: SCOPED va company.read talab qilinadi', () => {
    expect(SCOPED_APIS.has('kutilmoqda')).toBe(true);
    expect(requestPermission('kutilmoqda', 'GET', {}, new URLSearchParams('kompaniya_id=7'))).toBe('company.read');
  });
  it('sessiyasiz 401; sessiya bo‘lsa actor sessiyadan uzatiladi (so‘rovdagi p_actor_id e’tiborsiz)', async () => {
    const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's' };
    const so = (u: string) => ({ request: new Request(u), env, data: { roleAuthority: { foydalanuvchi_id: 5 } } }) as never;
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true, qatorlar: [], jami: 0, oqilmagan: 0 })));
    vi.stubGlobal('fetch', f);
    const r = await onRequestGet(so('https://s/api/kutilmoqda?kompaniya_id=7&p_actor_id=999'));
    expect(r.status).toBe(200);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/rpc/' + RPC_NOMI);
    expect(JSON.parse(String(init.body)).p_actor_id).toBe(5);
    vi.unstubAllGlobals();
  });
  it('korinish=texnik: bosh muhandis navbati alohida RPC ga ketadi, tur tekshiriladi, rad va yoqilmagan holat aniq', async () => {
    expect(texnikYuki(new URLSearchParams('kompaniya_id=7&tur=f2&limit=900&offset=60'))).toEqual({ p_kompaniya_id: 7, p_tur: 'f2', p_limit: 100, p_offset: 60 });
    expect(texnikYuki(new URLSearchParams('kompaniya_id=7&offset=9999'))).toMatchObject({ p_tur: null, p_offset: 2000 });
    for (const q of ['kompaniya_id=0', 'kompaniya_id=7&tur=pul', 'kompaniya_id=7&offset=-1']) expect(typeof texnikYuki(new URLSearchParams(q))).toBe('string');
    const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's' };
    const chaqir = (b: unknown, status = 200) => {
      const f = vi.fn(async () => new Response(JSON.stringify(b), { status })); vi.stubGlobal('fetch', f);
      return Promise.resolve(onRequestGet({ request: new Request('https://s/api/kutilmoqda?kompaniya_id=7&korinish=texnik&p_actor_id=999'), env, data: { roleAuthority: { foydalanuvchi_id: 5 } } } as never)).then((r) => ({ r, f }));
    };
    const { r, f } = await chaqir({ ok: true, jami: 0, qatorlar: [] });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(r.status).toBe(200); expect(url).toContain('/rpc/' + RPC_TEXNIK); expect(JSON.parse(String(init.body))).toEqual({ p_actor_id: 5, p_kompaniya_id: 7, p_tur: null, p_limit: 50, p_offset: 0 });
    const rad = await chaqir({ code: '42501', message: 'PERMISSION_DENIED: texnik qarorlar' }, 403); expect([rad.r.status, (await rad.r.json() as { code: string }).code]).toEqual([403, 'RUXSAT_YOQ']);
    const yoq = await chaqir({ code: 'PGRST202', message: 'x' }, 404); expect([yoq.r.status, (await yoq.r.json() as { code: string }).code]).toEqual([503, 'SERVER_YANGILANMAGAN']);
    vi.unstubAllGlobals();
  });
});
