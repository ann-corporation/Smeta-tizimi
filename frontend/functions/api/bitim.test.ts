import { describe, expect, it, vi } from 'vitest';
import { bitimSorovi, xatoJavobi, onRequestGet, RPC } from './bitim';
import { requestPermission, SCOPED_APIS } from '../_shared/permission-policy';

describe('/api/bitim', () => {
  it('so‘rov -> RPC va tekshirilgan parametrlar', () => {
    expect(bitimSorovi(new URLSearchParams('kompaniya_id=7'))).toEqual({ rpc: RPC.royxat, yuk: { p_kompaniya_id: 7, p_obyekt_id: null } });
    expect(bitimSorovi(new URLSearchParams('kompaniya_id=7&obyekt_id=31'))).toEqual({ rpc: RPC.royxat, yuk: { p_kompaniya_id: 7, p_obyekt_id: 31 } });
    expect(bitimSorovi(new URLSearchParams('kompaniya_id=7&bitim_id=12'))).toEqual({ rpc: RPC.ol, yuk: { p_kompaniya_id: 7, p_bitim_id: 12 } });
    expect(bitimSorovi(new URLSearchParams('kompaniya_id=7&obyekt_id=31&pasport=1'))).toEqual({ rpc: RPC.pasport, yuk: { p_kompaniya_id: 7, p_obyekt_id: 31 } });
    for (const q of ['', 'kompaniya_id=0', 'kompaniya_id=x', 'kompaniya_id=7&obyekt_id=abc', 'kompaniya_id=7&bitim_id=-1', 'kompaniya_id=7&pasport=1']) {
      expect(typeof bitimSorovi(new URLSearchParams(q))).toBe('string');
    }
  });
  it('PostgREST xatosi ichki matnsiz qaytadi', () => {
    expect(xatoJavobi(JSON.stringify({ code: '42501', message: 'secret' })).status).toBe(403);
    expect(JSON.stringify(xatoJavobi(JSON.stringify({ code: 'XX000', message: 'ichki' })).body)).not.toContain('ichki');
  });
  it('middleware: SCOPED va company.read (kompaniya + obyekt egasi middleware da tekshiriladi)', () => {
    expect(SCOPED_APIS.has('bitim')).toBe(true);
    expect(requestPermission('bitim', 'GET', {}, new URLSearchParams('kompaniya_id=7&bitim_id=1'))).toBe('company.read');
  });
  it('sessiyasiz 401; actor faqat sessiyadan (so‘rovdagi p_actor_id e’tiborsiz)', async () => {
    const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's' };
    const nosess = await onRequestGet({ request: new Request('https://s/api/bitim?kompaniya_id=7'), env, data: {} } as never);
    expect(nosess.status).toBe(401);
    const so = (u: string) => ({ request: new Request(u), env, data: { roleAuthority: { foydalanuvchi_id: 5 } } }) as never;
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true, bitimlar: [] })));
    vi.stubGlobal('fetch', f);
    const r = await onRequestGet(so('https://s/api/bitim?kompaniya_id=7&bitim_id=3&p_actor_id=999'));
    expect(r.status).toBe(200);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/rpc/' + RPC.ol);
    expect(JSON.parse(String(init.body))).toEqual({ p_actor_id: 5, p_kompaniya_id: 7, p_bitim_id: 3 });
    vi.unstubAllGlobals();
  });
});
