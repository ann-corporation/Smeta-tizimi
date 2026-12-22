// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { esfHujjatQur, esfProvayderTanla, esfQoralamaYubor, esfWebhookDepsEnv, esfWebhookImzo, esfWebhookQabul, saqlaJavobTekshir, sozlanmaganProvayder, type EsfProvayder } from './index';

const SIR = 's'.repeat(40);
const HOZIR = 1_798_000_000_000;
const ts = String(Math.floor(HOZIR / 1000));

type Yozuv = { hodisaId: string; sha: string };
/** t2_esf_webhook_qabul_v1 ning xotiradagi o'xshashi (bazadagi haqiqiy idempotentlik — supabase/tests/esf-webhook-pglite.mjs). */
function xotiraOmbor() {
  const m = new Map<string, Yozuv>();
  const saqla = vi.fn(async ({ provider, hodisa, tanaSha256 }: { provider: string; hodisa: { hodisaId: string }; tanaSha256: string }) => {
    const k = `${provider}|${hodisa.hodisaId}`;
    const eski = m.get(k);
    if (eski) return eski.sha === tanaSha256 ? { ok: true, takror: true, natija: 'yangilandi' } : { ok: false, code: 'HODISA_ZIDDIYAT' };
    m.set(k, { hodisaId: hodisa.hodisaId, sha: tanaSha256 });
    return { ok: true, takror: false, natija: 'yangilandi' };
  });
  return { m, saqla };
}
async function sorov(tana: string, opts: { sir?: string; vaqt?: string; imzo?: string; method?: string } = {}) {
  const vaqt = opts.vaqt ?? ts;
  const imzo = opts.imzo ?? await esfWebhookImzo(opts.sir ?? SIR, vaqt, tana);
  return new Request('https://x.test/api/didox-webhook', { method: opts.method ?? 'POST', body: opts.method === 'GET' ? undefined : tana, headers: { 'x-esf-timestamp': vaqt, 'x-esf-signature': imzo } });
}
const tana = JSON.stringify({ hodisa_id: 'ev-1', tashqi_id: 'DX-1', holat: 'qabul' });

describe('ESF webhook', () => {
  it('sozlanmagan: 501, ombor chaqirilmaydi', async () => {
    const o = xotiraOmbor();
    const r = await esfWebhookQabul(await sorov(tana), { sozlama: null, saqla: o.saqla, hozirMs: () => HOZIR });
    expect(r.status).toBe(501);
    expect(await r.json()).toMatchObject({ ok: false, code: 'ESF_NOT_CONFIGURED' });
    expect(o.saqla).not.toHaveBeenCalled();
  });
  it('muhitdan: secret yo‘q yoki qisqa — sozlanmagan', () => {
    expect(esfWebhookDepsEnv({}).sozlama).toBeNull();
    expect(esfWebhookDepsEnv({ ESF_PROVIDER: 'didox', ESF_WEBHOOK_SECRET: 'qisqa', SUPABASE_URL: 'https://a.test', SUPABASE_KEY: 'k' }).sozlama).toBeNull();
    expect(esfWebhookDepsEnv({ ESF_PROVIDER: 'Didox', ESF_WEBHOOK_SECRET: SIR, SUPABASE_URL: 'https://a.test', SUPABASE_KEY: 'k' }).sozlama).toEqual({ provider: 'didox', sir: SIR });
  });
  it('to‘g‘ri imzo — 200, takror — 200 takror:true, bitta yozuv', async () => {
    const o = xotiraOmbor();
    const deps = { sozlama: { provider: 'didox', sir: SIR }, saqla: o.saqla, hozirMs: () => HOZIR };
    const r1 = await esfWebhookQabul(await sorov(tana), deps);
    expect(r1.status).toBe(200); expect(await r1.json()).toEqual({ ok: true, takror: false });
    const r2 = await esfWebhookQabul(await sorov(tana), deps);
    expect(r2.status).toBe(200); expect(await r2.json()).toEqual({ ok: true, takror: true });
    expect(o.m.size).toBe(1);
  });
  it('bir xil hodisa_id, boshqa tana — 409', async () => {
    const o = xotiraOmbor();
    const deps = { sozlama: { provider: 'didox', sir: SIR }, saqla: o.saqla, hozirMs: () => HOZIR };
    await esfWebhookQabul(await sorov(tana), deps);
    const r = await esfWebhookQabul(await sorov(JSON.stringify({ hodisa_id: 'ev-1', tashqi_id: 'DX-1', holat: 'rad' })), deps);
    expect(r.status).toBe(409);
  });
  it('soxta imzo, boshqa sir, o‘zgartirilgan tana, eski vaqt — 401, ombor chaqirilmaydi', async () => {
    const o = xotiraOmbor();
    const deps = { sozlama: { provider: 'didox', sir: SIR }, saqla: o.saqla, hozirMs: () => HOZIR };
    expect((await esfWebhookQabul(await sorov(tana, { imzo: 'sha256=' + '0'.repeat(64) }), deps)).status).toBe(401);
    expect((await esfWebhookQabul(await sorov(tana, { sir: 'b'.repeat(40) }), deps)).status).toBe(401);
    const imzo = await esfWebhookImzo(SIR, ts, tana);
    expect((await esfWebhookQabul(await sorov(tana.replace('qabul', 'rad'), { imzo }), deps)).status).toBe(401);
    const eski = String(Number(ts) - 301);
    const r = await esfWebhookQabul(await sorov(tana, { vaqt: eski }), deps);
    expect(r.status).toBe(401); expect(await r.json()).toMatchObject({ code: 'ESF_TIMESTAMP_INVALID' });
    expect((await esfWebhookQabul(new Request('https://x.test', { method: 'POST', body: tana }), deps)).status).toBe(401);
    expect(o.saqla).not.toHaveBeenCalled();
  });
  it('noto‘g‘ri tana — 400; katta tana — 413; GET — 405', async () => {
    const o = xotiraOmbor();
    const deps = { sozlama: { provider: 'didox', sir: SIR }, saqla: o.saqla, hozirMs: () => HOZIR };
    expect((await esfWebhookQabul(await sorov('{"hodisa_id":"x"}'), deps)).status).toBe(400);
    expect((await esfWebhookQabul(await sorov(JSON.stringify({ hodisa_id: 'a b', tashqi_id: 'D', holat: 'qabul' })), deps)).status).toBe(400);
    expect((await esfWebhookQabul(await sorov('salom'), deps)).status).toBe(400);
    expect((await esfWebhookQabul(await sorov('x'.repeat(70_000)), deps)).status).toBe(413);
    expect((await esfWebhookQabul(await sorov('', { method: 'GET' }), deps)).status).toBe(405);
    expect(o.saqla).not.toHaveBeenCalled();
  });
  it('ombor javobi faqat {ok:true} — 502 (soxta muvaffaqiyat emas)', async () => {
    const deps = { sozlama: { provider: 'didox', sir: SIR }, saqla: async () => ({ ok: true }), hozirMs: () => HOZIR };
    const r = await esfWebhookQabul(await sorov(tana), deps);
    expect(r.status).toBe(502);
    expect(saqlaJavobTekshir({ ok: true })).toEqual({ ok: false, code: 'ESF_STORE_FAILED' });
    expect(saqlaJavobTekshir(null)).toEqual({ ok: false, code: 'ESF_STORE_FAILED' });
    expect(saqlaJavobTekshir([])).toEqual({ ok: false, code: 'ESF_STORE_FAILED' });
    const xato = { sozlama: deps.sozlama, saqla: async () => { throw new Error('tarmoq'); }, hozirMs: () => HOZIR };
    expect((await esfWebhookQabul(await sorov(tana), xato)).status).toBe(502);
  });
});

describe('ESF provayder', () => {
  afterEach(() => vi.unstubAllGlobals());
  const hujjat = esfHujjatQur({ davr: '2026-11', sotuvchi: {}, xaridor: {}, shartnoma: {}, qqsFoiz: 12, qatorlar: [] }).hujjat;
  it('sukut: sozlanmagan, hech qanday fetch yo‘q', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const p = esfProvayderTanla({});
    expect(p.sozlangan).toBe(false);
    expect(await p.qoralamaYarat(hujjat, { kompaniyaId: 1, operationId: 'op' })).toMatchObject({ ok: false, code: 'ESF_NOT_CONFIGURED' });
    expect(await p.holatOl('DX-1')).toMatchObject({ ok: false, code: 'ESF_NOT_CONFIGURED' });
    expect(await p.imzolanganYuklab('DX-1')).toMatchObject({ ok: false, code: 'ESF_NOT_CONFIGURED' });
    expect(await esfQoralamaYubor(p, hujjat, { kompaniyaId: 1, operationId: 'op' })).toMatchObject({ ok: false, code: 'ESF_NOT_CONFIGURED' });
    expect(f).not.toHaveBeenCalled();
  });
  it('nomi bor, adapteri yo‘q — «yozilmagan»', async () => {
    expect(await esfProvayderTanla({ ESF_PROVIDER: 'didox' }).holatOl('x')).toMatchObject({ ok: false, code: 'ESF_PROVIDER_NOT_IMPLEMENTED' });
    expect(esfProvayderTanla({ ESF_PROVIDER: 'constructor' }).sozlangan).toBe(false);
  });
  it('sozlangan adapter: yaroqsiz hujjat operatorga bormaydi; ID siz {ok:true} — xato', async () => {
    const yarat = vi.fn(async () => ({ ok: true as const }) as never);
    const soxta: EsfProvayder = { ...sozlanmaganProvayder(), id: 'sinov', sozlangan: true, qoralamaYarat: yarat };
    const p = esfProvayderTanla({ ESF_PROVIDER: 'sinov' }, { sinov: () => soxta });
    expect(await esfQoralamaYubor(p, hujjat, { kompaniyaId: 1, operationId: 'op' })).toMatchObject({ ok: false, code: 'ESF_INVALID' });
    expect(yarat).not.toHaveBeenCalled();
    const toza = esfHujjatQur({ forma3Raqam: '1', davr: '2026-11', hujjatSana: '2026-11-30', sotuvchi: { stir: '301234567' }, xaridor: { stir: '207654321' },
      shartnoma: { raqam: '1', sana: '2026-01-01' }, qqsFoiz: 12,
      qatorlar: [{ nom: 'Ish', ikpu: '10305001001000000', birlikKodi: '1', miqdor: 1, summaNdsiz: 100, qqsSumma: 12, summaNdsBilan: 112 }] }).hujjat;
    expect(await esfQoralamaYubor(p, toza, { kompaniyaId: 1, operationId: 'op' })).toMatchObject({ ok: false, code: 'ESF_PROVIDER_ERROR' });
    expect(yarat).toHaveBeenCalledTimes(1);
  });
});
