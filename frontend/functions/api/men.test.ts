// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { onRequestGet } from './men';

const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: 'synthetic-only'.repeat(3) };
const sess = { rol: 'pto', email: 'a@b.c', exp: Date.now() + 1e6, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 8, rol: 'pto' }, { kompaniya_id: 9, rol: 'pto' }], permissionsByCompany: { 8: ['company.read'], 9: [] } };
let calls: string[] = [];
beforeEach(() => {
  calls = []; vakolatKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
    const nom = String(raw).split('/rpc/')[1] ?? String(raw).split('/rest/v1/')[1]; calls.push(nom);
    if (nom === 't2_men_v1') return Response.json({ ok: true, azoliklar: [], context_kompaniyalar: [{ kompaniya_id: 3, turi: 'shaxsiy', faol: true, membership_role: 'boss' }] });
    if (nom === 't2_tizim_xaritasi_ruxsat_tekshir_v1') return Response.json({ ok: true, ruxsat: false, superadmin: false });
    if (nom === 't2_modul_holat_v1') return Response.json({ ok: true, modullar: [{ kod: 'moliya', holat: 'on' }] });
    if (nom === 't2_modul_tanlov_oqi_v1') return Response.json({ ok: true, tanlangan: ['a'], tartib: ['a'], versiya: 2 });
    if (nom === 't2_token_balans') return Response.json(120);
    throw new Error('kutilmagan: ' + nom);
  }));
});
afterEach(() => vi.unstubAllGlobals());
const chaq = (qs = '', h: Record<string, string> = {}) => onRequestGet({ request: new Request('https://x.test/api/men' + qs, { headers: h }), env, data: { roleAuthority: sess } } as never);

describe('/api/men', () => {
  it('bitta javobda sessiya, men, tizim ruxsati, modul, tanlov va ikki balans', async () => {
    const r = await chaq('?kompaniya_id=8'); const j = await r.json() as any;
    expect(r.headers.get('ETag')).toMatch(/^"/); expect(r.headers.get('Cache-Control')).toContain('no-cache');
    expect(j.sessiya).toMatchObject({ ok: true, rol: 'pto', foydalanuvchi_id: 7 });
    expect(j.men.ok).toBe(true); expect(j.tizim_ruxsat).toEqual({ ruxsat: false, superadmin: false });
    expect(j.kompaniya_id).toBe(8); expect(j.modullar).toHaveLength(1); expect(j.tanlov.versiya).toBe(2);
    expect(j.balanslar).toEqual({ 8: 120 }); // shaxsiy ish joyi (3) sessiya a'zoligida yo'q -> balans so'ralmaydi
  });
  it('If-None-Match bir xil bo\'lsa 304', async () => {
    const a = await chaq('?kompaniya_id=8'); const tag = a.headers.get('ETag')!;
    const b = await chaq('?kompaniya_id=8', { 'If-None-Match': tag });
    expect(b.status).toBe(304);
  });
  it('begona kompaniya yoki company.read yo\'q — modul/tanlov/balans berilmaydi', async () => {
    for (const q of ['?kompaniya_id=99', '?kompaniya_id=9']) {
      const j = await (await chaq(q)).json() as any;
      expect(j.modullar).toBeNull();
      if (q.endsWith('99')) { expect(j.tanlov).toBeNull(); expect(j.kompaniya_id).toBeNull(); }
    }
    expect(calls.filter((c) => c === 't2_modul_holat_v1')).toHaveLength(0);
  });
  it('bo\'lak yiqilsa u null, qolgani ishlaydi', async () => {
    (fetch as any).mockImplementation(async (raw: string) => { const nom = String(raw).split('/rpc/')[1]; if (nom === 't2_modul_holat_v1') throw new Error('x'); return Response.json({ ok: true, azoliklar: [], context_kompaniyalar: [] , ruxsat: true}); });
    const j = await (await chaq('?kompaniya_id=8')).json() as any;
    expect(j.modullar).toBeNull(); expect(j.sessiya.ok).toBe(true);
  });
});