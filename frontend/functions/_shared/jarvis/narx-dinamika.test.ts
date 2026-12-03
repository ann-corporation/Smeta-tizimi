import { beforeEach, expect, it, vi } from 'vitest';
import { narxDinamikaAnswer, narxDinamikaIntent, type NarxDinamikaIntent } from './narx-dinamika';
import { jarvisReadTools, readToolCall } from './read-tools';
import { paketFix } from '../../../src/lib/narx-dinamika/test-fix';
import type { RpcNatija } from '../agent-rpc';
import type { JarvisEnv } from './chat';

const m = vi.hoisted(() => ({ rpc: vi.fn(), metric: vi.fn() }));
vi.mock('../agent-rpc', () => ({ rpcData: (...a: unknown[]) => m.rpc(...a) }));
vi.mock('../ai-telemetriya', () => ({ telemetriyaYoz: m.metric }));

const scope = { actor: 901, company: 902, question: 'Navoiy bog‘ qolgan ish', objectId: null, history: [] };
const ctx = (permissions = ['smeta.read'], company = 902): RpcNatija => ({ ok: true, status: 200, data: { context_kompaniyalar: [{ kompaniya_id: company, permissions }] } });
const objects = { ok: true, status: 200, data: { ok: true, fakt: { obyektlar: [{ id: 7, nom: 'Navoiy bog‘' }] } } };
const dinamika = (over: Record<string, unknown> = {}): RpcNatija => ({ ok: true, status: 200, data: { ok: true, obyekt_id: 7, hisob_sana: '2026-12-03', kesh: 'toza', paket: paketFix(), ...over } });
type Call = { name: string; body: Record<string, unknown> };
const calls: Call[] = [];
function rpcWith(map: Record<string, RpcNatija>) {
  return async (name: string, body: Record<string, unknown>): Promise<RpcNatija> => {
    calls.push({ name, body });
    return map[name] ?? { ok: false, status: 502, data: { ok: false } };
  };
}
const ask = (intent: NarxDinamikaIntent, map: Record<string, RpcNatija>, men: RpcNatija | null = ctx(), q = scope.question) =>
  narxDinamikaAnswer(rpcWith({ t2_agent_fakt_v1: objects, ...map }), { ...scope, question: q }, intent, men);
beforeEach(() => { calls.length = 0; vi.clearAllMocks(); });

it('intent: uchta savol + prognoz; yozish va boshqa vositalar savollari bu yerga tushmaydi', () => {
  expect(narxDinamikaIntent('Navoiy bog‘ obyektida qolgan ish qancha qimmatlashadi?')).toEqual({ tur: 'osish' });
  expect(narxDinamikaIntent('Sement 20% oshsa foydamiz qancha kamayadi?')).toEqual({ tur: 'sezgirlik', resurs: ['ЦЕМЕНТ'], foiz: 20 });
  expect(narxDinamikaIntent('Если цемент вырастет на 12,5% насколько упадёт прибыль?')).toMatchObject({ tur: 'sezgirlik', foiz: 12.5 });
  expect(narxDinamikaIntent('Beton 10% tushsa foyda qancha oshadi?')).toMatchObject({ tur: 'sezgirlik', foiz: -10 });
  expect(narxDinamikaIntent('Qaysi resurslar narxi noma’lum?')).toEqual({ tur: 'nomalum' });
  expect(narxDinamikaIntent('Sement narxi prognozi 2027-06 gacha')).toEqual({ tur: 'prognoz', resurs: ['ЦЕМЕНТ'], tugash: '2027-06' });
  for (const q of ['Smetada M200 beton narxi?', 'Sement narxini 20% ga o‘zgartir', 'Transport tekshir', 'Smeta qiymati ustama va QQS bilan', 'Ombor #7 qoldig‘i: sement'])
    expect(narxDinamikaIntent(q)).toBeNull();
});

it('Q: qolgan ish qancha qimmatlashadi? — deterministik raqamlar, ustamali TAXMINIY, noma’lum qism alohida', async () => {
  const r = await ask({ tur: 'osish' }, { t2_narx_dinamika_v1: dinamika() });
  expect(r.javob).toContain('+1 500 000,50 so‘m');
  expect(r.javob).toContain('Ustamali (TAXMINIY): +2 100 000,00 so‘m');
  expect(r.javob).toContain('300 000,00 so‘m (12,5%)');
  expect(r.javob).toContain('97,1%');
  expect(r.javob).toContain('Navoiy bog‘');
  expect(calls.filter(c => c.name === 't2_narx_dinamika_v1')).toEqual([{ name: 't2_narx_dinamika_v1', body: expect.objectContaining({ p_kompaniya_id: 902, p_actor_id: 901, p_obyekt_id: 7 }) }]);
  expect(calls.map(c => c.name).every(n => ['t2_agent_fakt_v1', 't2_narx_dinamika_v1'].includes(n))).toBe(true); // yangilash/yozish RPC yo'q
});

it('Q: sement 20% oshsa foydamiz qancha kamayadi? — 1 400 000,00; kompensatsiya hisobga olinmagan; ustamali hisoblanmagan', async () => {
  const r = await ask({ tur: 'sezgirlik', resurs: ['ЦЕМЕНТ'], foiz: 20 }, { t2_narx_dinamika_v1: dinamika() });
  expect(r.javob).toContain('taxminan 1 400 000,00 so‘m ko‘payadi');
  expect(r.javob).toContain('Цемент М400');
  expect(r.javob).toContain('= +1 000 000,00 so‘m');
  expect(r.javob).toContain('(narx TAXMINIY)');
  expect(r.javob).toContain('kompensatsiya hisobga olinmadi');
  expect(r.javob).toContain('Ustamali summa: hisoblanmadi');
});

it('narxi noma’lum resurs: ma’lumot yo‘q, 0 EMAS', async () => {
  const r = await ask({ tur: 'sezgirlik', resurs: ['КИРПИЧ'], foiz: 10 }, { t2_narx_dinamika_v1: dinamika() });
  expect(r.javob).toContain('noma’lum');
  expect(r.javob).toContain('ma’lumot yo‘q');
  expect(r.javob).not.toMatch(/\b0,00 so‘m/);
});

it('ro‘yxat kesilgan va resurs yo‘q: «ma’lumot yo‘q» + kesilgan izohi (nol deb aytilmaydi)', async () => {
  const paket = paketFix({ kesilgan: { malum_jami: 120, malum_royxatda: 75, nomalum_jami: 2, nomalum_royxatda: 2, limit: 75 } });
  const r = await ask({ tur: 'sezgirlik', resurs: ['ФАНЕР'], foiz: 10 }, { t2_narx_dinamika_v1: dinamika({ paket }) });
  expect(r.javob).toContain('ma’lumot yo‘q');
  expect(r.javob).toContain('Ro‘yxat kesilgan (75 / 120)');
  expect(r.javob).toContain('nolga teng deb hisoblanmadi');
});

it('Q: qaysi resurslar narxi noma’lum? — qoldiq qiymati bo‘yicha', async () => {
  const r = await ask({ tur: 'nomalum' }, { t2_narx_dinamika_v1: dinamika() });
  expect(r.javob).toContain('jami 2 ta');
  expect(r.javob.indexOf('Кирпич')).toBeGreaterThan(-1);
  expect(r.javob.indexOf('Кирпич')).toBeLessThan(r.javob.indexOf('Гвозди'));
  expect(r.javob).toContain('299 000,00 so‘m');
});

it('kesh yo‘q: hisoblanmagan (jonli hisob/yangilash chaqirilmaydi); eskirgan: ogohlantirish', async () => {
  const yoq = await ask({ tur: 'osish' }, { t2_narx_dinamika_v1: dinamika({ kesh: 'yoq', paket: null }) });
  expect(yoq.javob).toContain('hali hisoblanmagan');
  const esk = await ask({ tur: 'osish' }, { t2_narx_dinamika_v1: dinamika({ kesh: 'eskirgan' }) });
  expect(esk.javob).toContain('Hisob eskirgan');
  expect(calls.some(c => /yangila/.test(c.name))).toBe(false);
});

it('tenant: boshqa kompaniya konteksti yoki ruxsat yo‘q — manbaga murojaat qilinmaydi; javob obyekti mos kelmasa — tekshirib bo‘lmadi', async () => {
  const foreign = await ask({ tur: 'osish' }, { t2_narx_dinamika_v1: dinamika() }, ctx(['smeta.read'], 999));
  expect(foreign).toMatchObject({ rad: true }); expect(calls).toHaveLength(0);
  const noPerm = await ask({ tur: 'osish' }, { t2_narx_dinamika_v1: dinamika() }, ctx(['company.read']));
  expect(noPerm).toMatchObject({ rad: true }); expect(calls).toHaveLength(0);
  const mismatch = await ask({ tur: 'osish' }, { t2_narx_dinamika_v1: dinamika({ obyekt_id: 8 }) });
  expect(mismatch.javob).toContain('tekshirib bo‘lmadi');
  const forbidden = await ask({ tur: 'osish' }, { t2_narx_dinamika_v1: { ok: false, status: 403, data: { ok: false } } });
  expect(forbidden).toMatchObject({ rad: true });
});

const davr = (oylar: Array<[string, number]>): RpcNatija => ({ ok: true, status: 200, data: { ok: true, kalit: 'k:C400', oylar: oylar.map(([oy, n]) => ({ oy, n: 2, ortacha_narx: n })) } });
it('PROGNOZ: >=3 oylik nuqta — yorliq va trend; <3 — prognoz yo‘q; tugash sanasi yo‘q — so‘raydi', async () => {
  const base = { t2_narx_dinamika_v1: dinamika() };
  const intent = { tur: 'prognoz', resurs: ['ЦЕМЕНТ', 'М400'], tugash: '2027-06' } as const;
  const ok = await ask(intent, { ...base, t2_narx_davr_v1: davr([['2026-09-01', 100], ['2026-10-01', 110], ['2026-11-01', 120]]) });
  expect(ok.javob).toContain('**PROGNOZ** (fakt emas');
  expect(ok.javob).toContain('2027-06 oyiga taxminan 190,00 so‘m');
  expect(ok.javob).toContain('R²: 1,00');
  expect(calls.find(c => c.name === 't2_narx_davr_v1')?.body).toMatchObject({ p_kompaniya_id: 902, p_actor_id: 901, p_kalit: 'k:C400' });
  const kam = await ask(intent, { ...base, t2_narx_davr_v1: davr([['2026-10-01', 110], ['2026-11-01', 120]]) });
  expect(kam.javob).toContain('PROGNOZ yo‘q'); expect(kam.javob).toContain('ma’lumot yetarli emas'); expect(kam.javob).not.toContain('oyiga taxminan');
  const nosana = await ask({ ...intent, tugash: null }, base);
  expect(nosana.javob).toContain('tugash sanasini yozing');
  const kop = await ask({ tur: 'prognoz', resurs: ['ЦЕМЕНТ'], tugash: '2027-06' }, base);
  expect(kop.javob).toContain('Bir nechta mos resurs');
});

it('ro‘yxatdan o‘tish: registry, ko‘rinish (smeta_pul toifasi), AI’siz deterministik marshrut, telemetriya', async () => {
  m.rpc.mockImplementation(async (_e: unknown, name: string) => name === 't2_agent_fakt_v1' ? objects : dinamika());
  const env = {} as JarvisEnv;
  const noCat = jarvisReadTools(env, scope, ctx(), []);
  expect(noCat.visible('narx_dinamika')).toBe(false);
  expect(await noCat.run({ name: 'narx_dinamika', args: { tur: 'osish' } })).toMatchObject({ rad: true });
  const tools = jarvisReadTools(env, scope, ctx(), ['smeta_pul']);
  expect(tools.visible('narx_dinamika')).toBe(true);
  const call = readToolCall('narx_dinamika', 'Navoiy bog‘ obyektida qolgan ish qancha qimmatlashadi?');
  expect(call).toEqual({ name: 'narx_dinamika', args: { tur: 'osish' } });
  const r = await tools.run(call!);
  expect(r?.javob).toContain('+1 500 000,50 so‘m');
  expect(m.metric).toHaveBeenLastCalledWith(env, expect.objectContaining({ vositalar: ['narx_dinamika'], ok: true }));
});
