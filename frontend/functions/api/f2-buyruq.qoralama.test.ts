// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Sess } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { stepUpKerak } from '../_shared/write-command-policy';
import { QORALAMA_NOMLARI, QORALAMA_VOSITALAR, qoralamaSorov } from '../../src/lib/jarvis/qoralama-vositalar';
import { jarvisWriteTools, parseJarvisWriteCall } from '../../src/lib/jarvis/write-tools';
import { onRequestPost } from './f2-buyruq';

// Faqat sintetik ma'lumot. Qoralama vositalari: preview (yozmaydi) -> token -> tasdiq (nomli RPC) + audit + step-up yo'nalishi.
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-service', SESSIYA_KALIT: 'k'.repeat(32) };
const mk = (perms: string[]): Sess => ({ rol: 'pto', exp: Date.now() + 600000, jti: 'synthetic', foydalanuvchi_id: 7,
  kompaniyalar: [{ kompaniya_id: 1, rol: 'pto' }], permissionsByCompany: { 1: perms }, explicitDenialsByCompany: { 1: [] } } as unknown as Sess);
const post = (body: unknown, sess: Sess) => onRequestPost({
  request: new Request('https://smeta.example/api/f2-buyruq', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kompaniya_id: 1, ...(body as object) }) }),
  env, data: { roleAuthority: structuredClone(sess) },
} as never);
const F3 = { amal: 'vosita', nom: 'f3_qoralama_yarat', args: { obyekt_id: 5, davr_boshi: '2026-11-01', davr_oxiri: '2026-11-30', akt_ids: [11, 12] } };
const TOP = { amal: 'vosita', nom: 'topshiriq_yarat', args: { sarlavha: 'Armatura keltirish', obyekt_id: 5, muddat: '2026-12-20' } };
const AOSR = { amal: 'vosita', nom: 'aosr_qoralama_yarat', args: { obyekt_id: 5, aktlar: [{ ish_nomi: 'Poydevor', hajm_natural: 12.5, birlik: 'm3' }] } };
const YOZUVCHI = mk(['financial.write', 'document.write', 'fakt.write']);

let ch: Array<{ nom: string; body: Record<string, any> }>; let aktlar: Array<Record<string, unknown>>;
beforeEach(() => {
  ch = [];
  aktlar = [{ id: 11, raqam: 'S-1', oy: '2026-11-01', holat: 'tasdiqlangan', lifecycle_status: 'approved' }, { id: 12, raqam: 'S-2', oy: '2026-11-01', holat: 'tasdiqlangan', lifecycle_status: 'approved' }];
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url); const nom = /\/rpc\/([a-z0-9_]+)/.exec(u)?.[1];
    if (nom) { ch.push({ nom, body: JSON.parse(String(init?.body ?? '{}')) }); return Response.json(nom === 't2_audit_yoz' ? null : { ok: true, id: 99 }); }
    if (u.includes('/rest/v1/t2_obyekt?')) return Response.json(u.includes('kompaniya_id=eq.1') && u.includes('id=eq.5') ? [{ id: 5, nom: 'Sintetik obyekt' }] : []);
    if (u.includes('/rest/v1/t2_akt?')) return Response.json(aktlar);
    return Response.json([]);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); });
const yozuv = () => ch.filter(c => QORALAMA_VOSITALAR.some(v => v.rpc === c.nom));
const auditlar = () => ch.filter(c => c.nom === 't2_audit_yoz');

it('reestrda to‘lov/pul yozuvchi vosita yo‘q va model chaqira oladigan ro‘yxatga qoralama vositalari kirgan', () => {
  expect(QORALAMA_NOMLARI).toEqual(['f3_qoralama_yarat', 'aosr_qoralama_yarat', 'topshiriq_yarat']);
  expect(QORALAMA_VOSITALAR.every(v => !/tolov|provodka|bux|payment/i.test(v.nom + v.rpc))).toBe(true);
  for (const n of QORALAMA_NOMLARI) expect(jarvisWriteTools.some(t => t.nom === n)).toBe(true);
  expect(jarvisWriteTools.some(t => (t.nom as string) === 'f2_tasdiq')).toBe(false);
});

it('model aktor/kompaniya/token/tasdiq maydonini bera olmaydi', () => {
  for (const k of ['actor_id', 'p_actor_id', 'kompaniya_id', 'token', 'tasdiqlayman', 'operation_id'])
    expect(qoralamaSorov('topshiriq_yarat', { sarlavha: 'Sinov topshiriq', [k]: 1 })).toMatchObject({ xato: 'ARGUMENT_TAQIQLANGAN' });
  expect(parseJarvisWriteCall({ name: 'topshiriq_yarat', arguments: { sarlavha: 'Sinov topshiriq', actor_id: 9 } })).toBeNull();
  expect(parseJarvisWriteCall({ name: 'topshiriq_yarat', arguments: { sarlavha: 'Sinov topshiriq' } })).toMatchObject({ name: 'topshiriq_yarat' });
  expect(qoralamaSorov('f3_qoralama_yarat', { obyekt_id: 5, davr_boshi: '2026-12-01', davr_oxiri: '2026-11-01', akt_ids: [1] })).toMatchObject({ xato: 'DAVR_NOTOGRI' });
});

it('ruxsatsiz 403: F-3 financial.write, AOSR document.write, topshiriq fakt.write; RPC chaqirilmaydi', async () => {
  const oqish = mk(['financial.read', 'document.read', 'fakt.read']);
  for (const b of [F3, AOSR, TOP]) expect((await post(b, oqish)).status).toBe(403);
  expect(ch.length).toBe(0);
});

it('preview HECH NARSA yozmaydi, token + matnli korinish + preview audit; tasdiq nomli RPC ni aktor bilan chaqiradi va tasdiq audit yozadi', async () => {
  for (const [b, rpc] of [[F3, 't2_forma3_yarat_v1'], [AOSR, 't2_aosr_qoralama_v2'], [TOP, 't2_topshiriq_ber_v1']] as const) {
    ch = [];
    const p = await (await post(b, YOZUVCHI)).json() as Record<string, any>;
    expect(p).toMatchObject({ ok: true, holat: 'tasdiq_kerak', vosita: b.nom, step_up: true });
    expect(typeof p.token).toBe('string'); expect(typeof p.korinish).toBe('string');
    expect(yozuv()).toHaveLength(0);
    expect(auditlar().some(a => JSON.stringify(a.body).includes('f2_buyruq_preview'))).toBe(true);
    expect(stepUpKerak('f2-buyruq', { amal: 'tasdiq', token: p.token })).toBe(true);
    expect((await post({ amal: 'tasdiq', token: p.token }, YOZUVCHI)).status).toBe(400);
    const t = await post({ amal: 'tasdiq', token: p.token, tasdiqlayman: true }, YOZUVCHI);
    expect(t.status).toBe(200);
    expect(await t.json()).toMatchObject({ ok: true, holat: 'yozildi', yozildi: 1, sarflandi: 0 });
    expect(yozuv()).toHaveLength(1);
    expect(yozuv()[0]).toMatchObject({ nom: rpc, body: { p_actor_id: 7 } });
    expect(typeof yozuv()[0].body.p_operation_id).toBe('string');
    expect(auditlar().some(a => JSON.stringify(a.body).includes('f2_buyruq_tasdiq'))).toBe(true);
  }
});

it('tenant: boshqa kompaniya obyekti 404, F-3 ga begona/mos kelmaydigan akt 422; preview dan keyin akt o‘zgarsa 409', async () => {
  expect((await post({ ...TOP, args: { sarlavha: 'Sinov topshiriq', obyekt_id: 6 } }, YOZUVCHI)).status).toBe(404);
  aktlar = [aktlar[0]];
  expect((await post(F3, YOZUVCHI)).status).toBe(422);
  aktlar = [{ id: 11, raqam: 'S-1', oy: '2026-11-01', holat: 'tasdiqlangan', lifecycle_status: 'approved' }, { id: 12, raqam: 'S-2', oy: '2026-11-01', holat: 'tasdiqlangan', lifecycle_status: 'approved' }];
  const { token } = await (await post(F3, YOZUVCHI)).json() as { token: string };
  aktlar = aktlar.map(a => ({ ...a, holat: 'qoralama', lifecycle_status: 'draft' }));
  const r = await post({ amal: 'tasdiq', token, tasdiqlayman: true }, YOZUVCHI);
  expect(r.status).toBe(409); expect(await r.json()).toMatchObject({ code: 'MALUMOT_OZGARGAN' });
  expect(yozuv()).toHaveLength(0);
});

it('step-up faqat qoralama tokeni uchun: oddiy preview/boshqa token step-up talab qilmaydi (mavjud xatti-harakat saqlanadi)', () => {
  expect(stepUpKerak('f2-buyruq', { amal: 'vosita', nom: 'topshiriq_yarat' })).toBe(false);
  expect(stepUpKerak('f2-buyruq', { amal: 'tasdiq', token: 'x.y' })).toBe(false);
  expect(stepUpKerak('f2-buyruq', { amal: 'tasdiq' })).toBe(false);
});
