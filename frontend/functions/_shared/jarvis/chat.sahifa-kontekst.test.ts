/** Jarvis quvuri + sahifa konteksti: model faqat tekshirilgan havolalarni oladi; «qayerdan olingan?» modelsiz (token yo'q). */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { umumiyKontekst } from '../../../src/lib/jarvis/sahifa-kontekst';
import { kasbQuvur } from './chat';

const boundary = vi.hoisted(() => ({ model: vi.fn() }));
vi.mock('../ai', async load => ({ ...(await load<typeof import('../ai')>()), aiCall: boundary.model }));
vi.mock('../jarvis-xotira', () => ({ xotiraOqi: async () => ({ tizim: [], kompaniya: [], foydalanuvchi: [] }) }));
vi.mock('../agent-kontekst-kesh', () => ({ kontekstOl: async () => ({
  kasb: { ok: true, status: 200, data: { nom: 'Sinov PTO', rol: 'pto', profil: 'pto_smeta', vazifa: 'Sinov', kategoriyalar: ['smeta_pul', 'f2_fakt_pul'], namuna_savollar: [], boshqalar: [], harakatlar: [] } },
  shaxsiy: { ok: true, status: 200, data: {} },
  men: { ok: true, status: 200, data: { context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'pto', permissions: ['smeta.read', 'f2.read', 'fakt.read', 'document.read'] }] } },
}) }));

const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic', OPENROUTER_API_KEY: 'synthetic' };
const ktx = (kid: number) => umumiyKontekst({ kompaniyaId: kid, pathname: '/admin/f2-tarix', search: '?akt=9', obyektId: 5 });
const modelMatni = () => JSON.stringify(boundary.model.mock.calls);

beforeEach(() => {
  boundary.model.mockReset();
  boundary.model.mockImplementation(async () => ({ text: JSON.stringify({ javob: 'Tayyor', harakatlar: [], tool_call: null }), provider: 'x', model: 'm', usage: { inputTokens: 5, outputTokens: 2 } }));
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const name = url.split('/').at(-1)!;
    switch (name) {
      case 't2_agent_fakt_v1': return Response.json({ ok: true, fakt: { obyektlar: [{ id: 5, nom: 'Sinov' }] }, ishlatilgan: ['smeta_pul'] });
      case 't2_agent_muhit_v1': return Response.json({ ok: true, qoidalar: [], xotira: [], manbalar: [] });
      default: return Response.json({ ok: true });
    }
  }));
});
afterEach(() => { vi.unstubAllGlobals(); });

const quvur = (so: Record<string, unknown>) => kasbQuvur(env as never, 7, 17, { savol: 'Bu yerda nima yetishmaydi?', obyekt_id: 5, sahifa: '/admin/f2-tarix', ...so }, () => undefined);

it('o‘z kompaniyasi konteksti modelga ixcham blok bo‘lib boradi (qiymatsiz)', async () => {
  const r = await quvur({ sahifa_kontekst: ktx(17) });
  expect(r.body).toMatchObject({ ok: true, javob: 'Tayyor' });
  const m = modelMatni();
  expect(m).toContain('sahifa-konteksti');
  expect(m).toContain('f2_register');
  expect(m).toContain('SAHIFA KONTEKSTI');
});

it('boshqa kompaniyaning konteksti modelga umuman bormaydi', async () => {
  await quvur({ sahifa_kontekst: ktx(39) });
  expect(boundary.model).toHaveBeenCalled();
  expect(modelMatni()).not.toContain('sahifa-konteksti');
});

it('«qayerdan olingan?»: model chaqirilmaydi, javob mahalliy', async () => {
  const r = await quvur({ savol: '«F2 holati» qayerdan olingan?', sahifa_kontekst: ktx(17), izoh_korsatkich: 'f2_holat' });
  expect(boundary.model).not.toHaveBeenCalled();
  expect(r.body).toMatchObject({ ok: true, model: 'local', provider: 'local' });
  expect(typeof r.body.javob).toBe('string');
});

it('boshqa kompaniya kontekstidagi ko‘rsatkich tushuntirilmaydi (rad), model chaqirilmaydi', async () => {
  const r = await quvur({ savol: '«F2 holati» qayerdan olingan?', sahifa_kontekst: ktx(39), izoh_korsatkich: 'f2_holat' });
  expect(boundary.model).not.toHaveBeenCalled();
  expect(r.body).toMatchObject({ ok: true, rad: true, model: 'local' });
});
