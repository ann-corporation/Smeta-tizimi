import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as oqish } from './sb';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { dataPermission } from '../_shared/permission-policy';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); });

async function sb(body: unknown) {
  const rpc: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'boss', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'boss' }] });
    if (url.pathname.startsWith('/rest/v1/t2_obyekt')) return Response.json([{ kompaniya_id: 17 }]);
    if (url.pathname.startsWith('/rest/v1/rpc/')) { rpc.push(url.pathname + url.search); return Response.json({ ok: true }); }
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const cookie = 'sess=' + await imzola({ rol: 'boss' as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'boss' }] }, env.SESSIYA_KALIT);
  const res = await oqish({ request: new Request('https://test/api/sb', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never);
  return { res, q: rpc[0] ? new URL('https://x' + rpc[0]) : null, n: rpc.length };
}

describe('rahbar_pult_pnl_v1 (o‘qish shlyuzi)', () => {
  it('actor sessiyadan, obyekt/manba/hudud/davr RPC parametrlariga', async () => {
    const { res, q } = await sb({ soro: 'rahbar_pult_pnl_v1', kompaniya_id: 17, obyekt_id: 4, manba: 'katalog', hudud: ' Navoiy ', yil: 2026, kvartal: 4, p_actor_id: 999 });
    expect(res.status).toBe(200);
    expect(q!.pathname).toBe('/rest/v1/rpc/t2_rahbar_pult_pnl_v1');
    expect(q!.searchParams.get('p_actor_id')).toBe('7');
    expect(q!.searchParams.get('p_kompaniya_id')).toBe('17');
    expect(q!.searchParams.get('p_obyekt_id')).toBe('4');
    expect(q!.searchParams.get('p_manba')).toBe('katalog');
    expect(q!.searchParams.get('p_hudud')).toBe('Navoiy');
    expect(q!.searchParams.get('p_yil')).toBe('2026');
    expect(q!.searchParams.get('p_kvartal')).toBe('4');
  });
  it('noto‘g‘ri manba/davr/obyekt RPC ga yetmaydi; ruxsat — financial.read', async () => {
    for (const b of [{ manba: 'xato' }, { manba: 'smeta', kvartal: 5 }, { manba: 'smeta', yil: 1999 }, { obyekt_id: -1 }]) {
      const r = await sb({ soro: 'rahbar_pult_pnl_v1', kompaniya_id: 17, obyekt_id: 4, ...b });
      expect(r.n).toBe(0);
    }
    expect(dataPermission('rahbar_pult_pnl_v1', false)).toBe('financial.read');
  });
});
