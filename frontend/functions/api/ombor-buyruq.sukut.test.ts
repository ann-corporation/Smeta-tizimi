// @vitest-environment node
// Ekranda tanlangan «Kirim/Chiqim»: matnda yo'nalish aytilmasa ishlatiladi, aytilgan so'z esa ustun.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Sess } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';

const ai = vi.hoisted(() => ({ aiHisobli: vi.fn() }));
vi.mock('../_shared/ai-hisobli', () => ({ aiHisobli: ai.aiHisobli, AiByudjetXatosi: class extends Error {} }));
import { onRequestPost, taklifKeshTozala } from './ombor-buyruq';

const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-service', SESSIYA_KALIT: 'k'.repeat(32) };
const sess = { rol: 'omborchi', exp: Date.now() + 600000, jti: 'synthetic', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 1, rol: 'omborchi' }],
  permissionsByCompany: { 1: ['warehouse.write', 'warehouse.read'] }, explicitDenialsByCompany: { 1: [] } } as unknown as Sess;
const tahlil = async (matn: string, sukut_amal?: string) => {
  const r = await onRequestPost({ request: new Request('https://smeta.example/api/ombor-buyruq', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amal: 'tahlil', kompaniya_id: 1, sklad_id: 9, matn, sukut_amal }) }), env, data: { roleAuthority: structuredClone(sess) } } as never);
  return await r.json() as { holat?: string; preview?: Record<string, unknown> };
};
beforeEach(() => {
  ai.aiHisobli.mockReset();
  vi.stubGlobal('fetch', vi.fn(async (url: unknown) => {
    const nom = /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1];
    if (nom === 't2_ombor_qoldiq_v2') return Response.json({ ok: true, jami: 1, qatorlar: [{ kalit: 'k:mix', nomi: 'Тест миx', birligi: 'кг', tur: null, qoldiq: 120, kirim: 120, chiqim: 0, variantlar_soni: 1, ball: 0.97, oxirgi_sana: '2026-11-01' }] });
    return Response.json(nom ? { ok: true } : []);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); taklifKeshTozala(1, 9); });

it('yo‘nalishsiz matn + tanlangan Chiqim: chiqim preview, AI chaqirilmaydi, qoldiq kamayadi', async () => {
  const j = await tahlil('50 kg mix', 'chiqim');
  expect(j.preview).toMatchObject({ tur: 'chiqim', miqdor: 50, qoldiq_keyin: 70 });
  expect(ai.aiHisobli).not.toHaveBeenCalled();
});

it('matndagi «keldi» tanlangan Chiqimdan ustun', async () => {
  const j = await tahlil('50 kg mix keldi', 'chiqim');
  expect(j.preview).toMatchObject({ tur: 'prixod' });
});
