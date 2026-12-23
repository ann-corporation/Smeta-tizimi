import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { RpcNatija } from '../agent-rpc';
import type { JarvisEnv } from './chat';
import { firstReadTool, jarvisReadTools } from './read-tools';
import { tannarxAnswer, tannarxIntent, type TannarxIntent } from './real-tannarx';
import { obyektNamuna, tannarxNamuna, tarixNamuna } from '../../../src/lib/real-tannarx/namuna.fixture';
import { f2Namuna, taminotNamuna } from '../../../src/lib/real-tannarx/server.fixture';
import { jarvisToolNames } from '../../../src/lib/jarvis/tool-registry';

const m = vi.hoisted(() => ({ rpc: vi.fn(), metric: vi.fn() }));
vi.mock('../agent-rpc', () => ({ rpcData: (...a: unknown[]) => m.rpc(...a) }));
vi.mock('../ai-telemetriya', () => ({ telemetriyaYoz: m.metric }));

const ok = (data: unknown): RpcNatija => ({ ok: true, status: 200, data: data as Record<string, unknown> });
const men = (permissions = ['financial.read'], company = 902): RpcNatija => ok({ context_kompaniyalar: [{ kompaniya_id: company, permissions }] });
const MANBA: Record<string, RpcNatija> = {
  t2_agent_fakt_v1: ok({ ok: true, fakt: { obyektlar: [{ id: 1, nom: 'Obyekt A' }] } }), t2_kesh_pul_tannarx_v1: ok({ ok: true, ...tannarxNamuna() }),
  t2_kesh_pul_tannarx_obyekt_v1: ok({ ok: true, ...obyektNamuna() }), t2_kesh_pul_narx_tarixi_v1: ok({ ok: true, ...tarixNamuna() }),
  t2_kesh_pul_yopilgan_narx_v1: ok(f2Namuna()), t2_kesh_pul_taminot_v1: ok(taminotNamuna()),
};
const chaqiruv: [string, Record<string, unknown>][] = [];
const sora = (i: TannarxIntent, q = 'Obyekt A', ustiga: Record<string, RpcNatija> = {}, u: RpcNatija | null = men(), objectId: number | null = 1) =>
  tannarxAnswer(async (nom, b) => { chaqiruv.push([nom, b]); return { ...MANBA, ...ustiga }[nom] ?? { ok: false, status: 502, data: {} }; }, { actor: 901, company: 902, question: q, history: [], objectId }, i, u);
const tekis = (s: string) => s.replace(/\s/g, ' ');
beforeEach(() => { chaqiruv.length = 0; vi.clearAllMocks(); vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T08:00:00Z') }); });
afterEach(() => { vi.useRealTimers(); });

it.each([
  ['Obyekt aslida qancha turdi?', 'turdi'], ['Haqiqiy tannarx qancha?', 'turdi'], ['Сколько реально стоил объект?', 'turdi'], ['Qolgan ish bugungi narxda qancha turadi?', 'qolgan'], ['Qaysi F-2 qatorlari arzon yopilgan?', 'yopilgan'],
  ['Какие строки закрыты дешевле?', 'yopilgan'], ['Beton narxi qanday o‘zgargan?', 'tarix'], ['Yetkazib beruvchi 12 oyda qimmat berganmi?', 'yetkazuvchi'], ['Поставщик завышает цены?', 'yetkazuvchi'],
])('savol tanilad: %s', (q, tur) => { expect(tannarxIntent(q)?.tur).toBe(tur); });
it.each(['Obyekt aslida qancha turdi?', 'Beton narxi qanday o‘zgargan?', 'Yetkazib beruvchi 12 oyda qimmat berganmi?', 'Qolgan ish bugungi narxda qancha turadi?', 'Qaysi F-2 qatorlari arzon yopilgan?'])('suhbat tartibida shu vositaga boradi: %s', (q) => {
  expect(firstReadTool(['narx_dinamika', 'narx_tannarx', 'work_usage', 'cumulative', 'f2_register', 'warehouse_balance', 'discrepancy', 'material_prices', 'estimate_price', 'catalog_price', 'estimate_row'], q)?.name).toBe('narx_tannarx'); expect(jarvisToolNames).toContain('narx_tannarx');
});
it.each(['Sement 20% oshsa tannarx qancha oshadi?', 'Beton narxini o‘zgartir', 'Smetada M200 beton narxi?', 'Obyekt foyda va zarari qancha?', 'Sement narxi prognozi 2027-06 gacha'])('boshqa vositaniki: %s', (q) => expect(tannarxIntent(q)).toBeNull());

it('aslida qancha turdi: ekrandagi raqamlar, noma’lumi aytiladi, manba havolasi bilan', async () => {
  const j = tekis((await sora({ tur: 'turdi' })).javob);
  expect(j).toContain('kamida 8 965,00 so‘m'); expect(j).toContain('1 ta kirimning narxi noma’lum'); expect(j).toContain('2025: 5 900,00 so‘m (material smetadan +700,00 so‘m)'); expect(j).toContain('/admin/moliya?tab=tannarx&savol=turdi&obyekt=1');
  expect(chaqiruv.find(([n]) => n === 't2_kesh_pul_tannarx_v1')![1]).toEqual({ p_kompaniya_id: 902, p_actor_id: 901 });
});
it('qolgan ish, yopilgan qatorlar, narx tarixi, yetkazib beruvchi', async () => {
  expect(tekis((await sora({ tur: 'qolgan' })).javob)).toMatch(/qoldi 2 000,00 so‘m, bugungi narxda 2 800,00 so‘m, farq \+800,00 so‘m.*noma’lum qism.*5 600,00/);
  expect(tekis((await sora({ tur: 'yopilgan' })).javob)).toMatch(/500,00 so‘m yo‘qotilgan.*50,00 so‘m yutilgan.*1 ta qatorda/);
  const kir = tarixNamuna(); kir.kuzatuvlar.forEach((k) => { if (k.manba_snapshot?.nom === 'Beton') k.manba_snapshot.nom = 'Бетон'; });
  expect(tekis((await sora({ tur: 'tarix', resurs: ['БЕТОН'] }, '', { t2_kesh_pul_narx_tarixi_v1: ok({ ok: true, ...kir }) })).javob)).toContain('2026-02: eng arzon 65,00 so‘m, mediana 67,50 so‘m');
  expect((await sora({ tur: 'yetkazuvchi' })).javob).toContain('Zavod A: solishtirilgan kirim kam (1 ta), xulosa yo‘q');
});
it('kirimda lotincha yozilgan resurs ham topiladi', async () => { expect(tekis((await sora({ tur: 'tarix', resurs: ['БЕТОН'] })).javob)).toContain('mediana 67,50 so‘m'); });
it('ruxsatsiz, begona yoki buzuq javobda raqam yo‘q', async () => {
  expect(await sora({ tur: 'turdi' }, '', {}, men(['smeta.read']))).toMatchObject({ rad: true }); expect(await sora({ tur: 'turdi' }, '', {}, men(['financial.read'], 5))).toMatchObject({ rad: true }); expect(chaqiruv).toHaveLength(0);
  expect(await sora({ tur: 'turdi' }, 'Obyekt A', { t2_kesh_pul_tannarx_v1: { ok: false, status: 403, data: {} } })).toMatchObject({ rad: true });
  for (const x of [ok({ ok: true }), { ok: false, status: 404, data: {} } as RpcNatija]) expect((await sora({ tur: 'turdi' }, 'Obyekt A', { t2_kesh_pul_tannarx_v1: x })).javob).toContain('tekshirib bo‘lmadi');
  expect((await sora({ tur: 'yopilgan' }, 'savol', {}, men(), null)).javob).toContain('Obyekt nomini yozing');
});
it('vosita ro‘yxatdan o‘tgan va ruxsat bilan ishlaydi', async () => {
  m.rpc.mockImplementation(async (_e: unknown, nom: string) => MANBA[nom]);
  const t = jarvisReadTools({ SUPABASE_URL: 'https://x.invalid', SUPABASE_KEY: 'x' } as unknown as JarvisEnv, { actor: 901, company: 902, question: 'Obyekt A', history: [], objectId: 1 }, men(), []);
  expect((await t.run({ name: 'narx_tannarx', args: { tur: 'turdi' } }))!.javob).toContain('kamida');
});
