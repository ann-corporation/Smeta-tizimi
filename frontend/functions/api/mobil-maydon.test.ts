// @vitest-environment node
/**
 * Android «maydon» ekranlari (naryad imzosi, xavf xabari, suratli hodisa) yuboradigan so'rovlar qurilma shlyuzidan o'tib, saytdagi bilan BIR XIL RPC ga yetadi.
 * Ombor asboblari va «Xavf ko'rdim» (darvoza) qurilmaga hali OCHILMAGAN: shlyuz rad etadi va ilova bo'limni ko'rsatmaydi (OmborAsbobKirish).
 * Yuklar android-native/shared (NaryadImzo.kt, Hodisa.kt, OmborAsbob.kt) dagi shaklda. Faqat sintetik ma'lumot.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as gateway } from './mobil/bff';
import { base64url, deviceHash, ANDROID_ORIGIN } from '../_shared/desktop-device';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vebKeshTozala } from '../_shared/veb-seans';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

const OP = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const token = base64url(new Uint8Array(32).fill(34));
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: 'synthetic-only'.repeat(3), GAS_URL: 'https://synthetic.invalid', GAS_TOKEN: 's' };
let rol: keyof typeof ROLE_PERMISSIONS = 'usta';
let rpclar: { nom: string; body: Record<string, unknown> }[] = [];

beforeEach(() => {
  rol = 'usta'; rpclar = [];
  vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const u = new URL(String(raw)); const b = init?.body ? JSON.parse(String(init.body)) : {};
    const nom = u.pathname.split('/rpc/')[1];
    if (nom === 't2_desktop_qurilma_tekshir_v2') return Response.json(b.p_token_hash === await deviceHash(token)
      ? { ok: true, device_id: '00000000-0000-4000-8000-000000000001', foydalanuvchi_id: 7, tugaydi: Date.now() + 86400_000, sessiya_exp: Date.now() + 86400_000, versiya: 1 } : { ok: false });
    if (nom === 't2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 8, effective_role: rol, permissions: ROLE_PERMISSIONS[rol] }] });
    if (nom) { rpclar.push({ nom, body: { ...Object.fromEntries(u.searchParams), ...b } }); return Response.json({ ok: true, id: 41, qatorlar: [], xabarlar: [] }); }
    return Response.json([{ id: Number(u.searchParams.get('id')?.replace(/\D/g, '')) || 5, kompaniya_id: 8, obyekt_id: 5 }]);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala(); });

const bff = (path: string, body: unknown) => gateway({
  request: new Request('https://site.test/api/mobil/bff', { method: 'POST', headers: { Authorization: 'Bearer ' + token, Origin: ANDROID_ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ path, method: 'POST', body }) }),
  env, data: {}, next: vi.fn(), waitUntil: vi.fn() } as never);
const rpc = (qism: string) => rpclar.filter((r) => r.nom.includes(qism));

describe('naryad imzosi', () => {
  it('ro‘yxat obyekt bo‘yicha o‘qiladi', async () => {
    expect((await bff('/api/sb', { soro: 'maydon_ol_v1', kompaniya_id: 8, bolim: 'naryad_imzo', filtr: { obyekt_id: 5 } })).status).toBe(200);
    expect(rpc('maydon_ol')).toHaveLength(1); expect(rpc('maydon_ol')[0].body).toMatchObject({ p_kompaniya_id: '8', p_bolim: 'naryad_imzo', p_filtr: JSON.stringify({ obyekt_id: 5 }) });
  });
  it('imzo ko‘rilgan versiya bilan yetadi', async () => {
    expect((await bff('/api/sb-yoz', { amal: 'maydon_naryad_imzo_v1', kompaniya_id: 8, naryad_id: 11, rol: 'master', versiya: 7, izoh: null, operation_id: OP })).status).toBe(200);
    expect(rpc('naryad_imzo')).toHaveLength(1); expect(rpc('naryad_imzo')[0].body).toMatchObject({ p_kompaniya_id: 8, p_naryad_id: 11, p_rol: 'master', p_versiya: 7, p_operation_id: OP });
  });
});

describe('xavf xabari va hodisa', () => {
  const hodisa = { obyekt_id: 5, turi: 'yaqin_xavf', sana: '2026-12-31', soat: '14:05', joy: '2-qavat', hodisa_turi: 'elektr', tavsif: 'Ochiq sim', jabrlanuvchilar: [], holat: 'tergov' };
  beforeEach(() => { rol = 'prorab'; });
  it('xabarlar o‘qiladi va muhandis javob beradi', async () => {
    rol = 'mehnat_muhofaza';
    expect((await bff('/api/sb', { soro: 'hse_xabarlar_v1', kompaniya_id: 8 })).status).toBe(200);
    expect((await bff('/api/sb-yoz', { amal: 'hse_xabar_yoz_v1', kompaniya_id: 8, yozuv_id: 3, xabar_amal: 'korildi', izoh: null, operation_id: OP })).status).toBe(200);
    expect(rpc('hse_xabarlar')).toHaveLength(1); expect(rpc('hse_xabar_yoz')[0].body).toMatchObject({ p_kompaniya_id: 8, p_yozuv_id: 3, p_operation_id: OP });
  });
  it('prorab xabarga javob bera olmaydi: ilova tugmani server aytganiga qarab ko‘rsatadi', async () => {
    expect((await bff('/api/sb', { soro: 'hse_xabarlar_v1', kompaniya_id: 8 })).status).toBe(200);
    expect((await bff('/api/sb-yoz', { amal: 'hse_xabar_yoz_v1', kompaniya_id: 8, yozuv_id: 3, xabar_amal: 'korildi', izoh: null, operation_id: OP })).status).toBe(403); expect(rpc('hse_xabar_yoz')).toEqual([]);
  });
  it('hodisa yoziladi, surat unga ulanadi', async () => {
    expect((await bff('/api/sb-yoz', { amal: 'hse_hodisa_yoz_v1', kompaniya_id: 8, operation_id: OP, hodisa, id: null, kutilgan_versiya: null })).status).toBe(200);
    expect((await bff('/api/sb-yoz', { amal: 'hse_hodisa_foto_v1', kompaniya_id: 8, hodisa_id: 41, hujjat_id: 77, operation_id: OP })).status).toBe(200);
    expect(rpc('hse_hodisa_yoz')[0].body).toMatchObject({ p_kompaniya_id: 8, p_operation_id: OP, p_hodisa: hodisa });
    expect(rpc('hse_hodisa_foto')[0].body).toMatchObject({ p_kompaniya_id: 8, p_hodisa_id: 41, p_hujjat_id: 77 });
  });
});

describe('qurilmaga ochilmagan amallar (egasi ruxsatini kutadi)', () => {
  beforeEach(() => { rol = 'prorab'; });
  it.each(['asbob_royxat', 'asbob_kimda', 'asbob_yoz'])('%s bazaga yetmaydi', async (amal) => {
    const r = await bff('/api/ombor-buyruq', { amal, kompaniya_id: 8, sklad_id: 3, operation_id: OP });
    expect(r.status).toBe(400); expect(await r.json()).toMatchObject({ code: 'TARGET_INVALID' }); expect(rpc('asbob')).toEqual([]);
  });
  it('darvoza («Xavf ko‘rdim») bazaga yetmaydi', async () => {
    const r = await bff('/api/darvoza', { amal: 'yoz', kompaniya_id: 8 });
    expect(r.status).toBe(400); expect(rpc('darvoza')).toEqual([]);
  });
});
