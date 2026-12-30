import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ rpc: vi.fn(), ai: vi.fn(), tekshir: vi.fn() }));
vi.mock('../_shared/agent-rpc', () => ({ rpcData: m.rpc }));
vi.mock('../_shared/agent-hisob', async (asl) => ({ ...(await asl<typeof import('../_shared/agent-hisob')>()), aiHisobli: m.ai, sarfTekshirBoshla: m.tekshir }));

import { ByudjetXatosi } from '../_shared/agent-hisob';
import { AiGatewayError } from '../_shared/ai';
import { infraXatomi, onRequestPost } from './kamchilik-triage';

const KALIT = 'k'.repeat(32);
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k', BILDIRISHNOMA_CRON_KALIT: KALIT, KUZATUV_ACTOR_ID: '1' };
const chaqir = async () => {
  const r = await (onRequestPost as unknown as (c: unknown) => Promise<Response>)({ request: new Request('https://qurai.uz/api/kamchilik-triage', { method: 'POST', headers: { 'X-Cron-Kalit': KALIT } }), env });
  return (await r.json()) as Record<string, unknown>;
};
const qator = (id: number) => ({ id, matn: 'Tugma ishlamaydi', sahifa: '/admin/f2', rol: 'pto', versiya: '1', harakatlar: [], xatolar: [], api_xatolar: [] });
const nomlar = () => m.rpc.mock.calls.map((c) => c[1] as string);

describe('kamchilik-triage: AI ishlamasa hisobotlar yonib ketmaydi', () => {
  beforeEach(() => {
    m.rpc.mockReset(); m.ai.mockReset(); m.tekshir.mockReset();
    m.tekshir.mockResolvedValue({ ok: true, data: {} });
    m.rpc.mockImplementation(async (_e: unknown, nom: string) => {
      if (nom === 't2_kamchilik_xabar_ol_v1') return { ok: true, data: { natija: [] } };
      if (nom === 't2_kamchilik_triage_ol_v1') return { ok: true, data: { natija: [qator(1), qator(2), qator(3)] } };
      return { ok: true, data: {} };
    });
  });

  it('byudjet/o‘chirgich yopiq: navbatdan olinmaydi, model chaqirilmaydi', async () => {
    m.tekshir.mockResolvedValue({ ok: false, data: { code: 'PLATFORMA_AI_OCHIQ' } });
    const j = await chaqir();
    expect(j).toMatchObject({ ok: true, ai: 'ochirilgan', sabab: 'PLATFORMA_AI_OCHIQ' });
    expect(nomlar()).not.toContain('t2_kamchilik_triage_ol_v1');
    expect(m.ai).not.toHaveBeenCalled();
  });

  it('provayder hisobi (402): olingan uchala qator urinishsiz navbatga qaytadi, «xato» yozilmaydi, keyingisi chaqirilmaydi', async () => {
    m.ai.mockRejectedValue(new AiGatewayError('provider_unavailable', 'x', 402));
    const j = await chaqir();
    expect(j).toMatchObject({ ok: true, ai: 'vaqtincha_yoq', qaytarildi: 3, xato: 0 });
    expect(m.ai).toHaveBeenCalledTimes(1);
    expect(m.rpc.mock.calls.find((c) => c[1] === 't2_kamchilik_triage_qaytar_v1')?.[2]).toEqual({ p_idlar: [1, 2, 3] });
    expect(nomlar()).not.toContain('t2_kamchilik_triage_yoz_v1');
  });

  it('qaytarish RPC hali qo‘llanmagan: avvalgi yo‘l (xato yoziladi), yiqilmaydi', async () => {
    m.ai.mockRejectedValue(new ByudjetXatosi('BYUDJET_TUGADI', 'x'));
    m.rpc.mockImplementation(async (_e: unknown, nom: string) => {
      if (nom === 't2_kamchilik_xabar_ol_v1') return { ok: true, data: { natija: [] } };
      if (nom === 't2_kamchilik_triage_ol_v1') return { ok: true, data: { natija: [qator(1)] } };
      if (nom === 't2_kamchilik_triage_qaytar_v1') return { ok: false, data: { code: 'PGRST202' } };
      return { ok: true, data: {} };
    });
    const j = await chaqir();
    expect(j).toMatchObject({ ok: true, xato: 1 });
    expect(m.rpc.mock.calls.find((c) => c[1] === 't2_kamchilik_triage_yoz_v1')?.[2]).toMatchObject({ p_id: 1, p_ok: false, p_xato_kod: 'BYUDJET_TUGADI' });
  });

  it('model yaroqsiz javob bersa (hisobotga bog‘liq) urinish sanaladi - qaytarilmaydi', async () => {
    m.ai.mockResolvedValue({ text: 'json emas' });
    await chaqir();
    expect(nomlar()).not.toContain('t2_kamchilik_triage_qaytar_v1');
    expect(nomlar().filter((n) => n === 't2_kamchilik_triage_yoz_v1')).toHaveLength(3);
  });

  it('infraXatomi', () => {
    expect(infraXatomi(new ByudjetXatosi('X', 'x'))).toBe(true);
    expect(infraXatomi(new AiGatewayError('timeout', 'x'))).toBe(true);
    expect(infraXatomi(new AiGatewayError('provider_unavailable', 'x', 401))).toBe(true);
    expect(infraXatomi(new AiGatewayError('invalid_response', 'x'))).toBe(false);
    expect(infraXatomi(new Error('x'))).toBe(false);
  });
});
