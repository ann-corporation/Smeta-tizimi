import { beforeAll, describe, expect, it } from 'vitest';
import { sinovRejimi, sinovYopiq } from './rejim';
import { buyurtmaYarat, tolovSozlama } from './tolov-veb';
import { imzola } from './auth';
import { REKVIZIT, rekvizitParse } from '../../src/lib/sayt/rekvizit';

/** Sinov rejimi (kompaniya-rekvizit.json: rejim = "sinov"): onlayn to'lov va schet mijozga yopiq; sessiyasiz so'rov avvalgidek 401. */
const ENV = { PAYME_MERCHANT_ID: 'mid', PAYME_KEY: 'k', CLICK_SERVICE_ID: '1', CLICK_MERCHANT_ID: '2', CLICK_SECRET_KEY: 's', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's'.repeat(40), PUBLIC_ORIGIN: 'https://qurai.uz' };

describe('sinov rejimi', () => {
  let Cookie = '';
  beforeAll(async () => { Cookie = 'sess=' + await imzola({ rol: 'admin', email: 'a@b.uz', foydalanuvchi_id: 5, kompaniyalar: [] } as never, ENV.SESSIYA_KALIT); });
  it('konfig bo\'yicha sinov rejimi yoqilgan', () => { expect(REKVIZIT.rejim).toBe('sinov'); expect(sinovRejimi()).toBe(true); });
  it('rejim noma\'lum/yo\'q bo\'lsa xavfsiz tomon: sinov; faqat "ishchi" ishchi rejim', () => {
    expect(rekvizitParse({ rejim: 'ishchi' })?.rejim).toBe('ishchi');
    expect(rekvizitParse({ rejim: 'xato' })?.rejim).toBe('sinov');
    expect(rekvizitParse({})?.rejim).toBe('sinov');
  });
  it('sinovYopiq: 403 SINOV_REJIMI + aloqa', async () => {
    const r = sinovYopiq(); const j = await r.json() as { code: string; aloqa: object };
    expect(r.status).toBe(403); expect(j.code).toBe('SINOV_REJIMI'); expect(j.aloqa).toBeTruthy();
  });
  it('buyurtma (Payme/Click): sessiyasiz 401, sessiya bilan 403 SINOV_REJIMI (RPC chaqirilmaydi)', async () => {
    const yoq = await buyurtmaYarat(new Request('https://qurai.uz/api/tolov/buyurtma', { method: 'POST' }), ENV, async () => { throw new Error('RPC chaqirilmasligi kerak'); });
    expect(yoq.status).toBe(401);
    const r = await buyurtmaYarat(new Request('https://qurai.uz/api/tolov/buyurtma', { method: 'POST', headers: { Cookie, 'content-type': 'application/json' }, body: '{}' }), ENV, async () => { throw new Error('RPC chaqirilmasligi kerak'); });
    expect(r.status).toBe(403); expect((await r.json() as { code: string }).code).toBe('SINOV_REJIMI');
  });
  it('tolovSozlama: payme/click tugmalari o\'chirilgan', async () => {
    const r = await tolovSozlama(new Request('https://qurai.uz/api/tolov/sozlama', { headers: { Cookie } }), ENV, async () => ({}));
    const j = await r.json() as { payme: boolean; click: boolean };
    expect(j.payme).toBe(false); expect(j.click).toBe(false);
  });
});
