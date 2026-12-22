import { describe, it, expect, vi, afterEach } from 'vitest';
import { bitimOl, suhbatOl } from './t2-bitim';
import { shaxsiyStolOl } from './t2-ekotizim';
import { markazOl } from './t2-agent-ish';
import { tokenHolatOl } from './t2-token';

afterEach(() => vi.unstubAllGlobals());
const fetchJson = (j: unknown) => vi.stubGlobal('fetch', vi.fn(async () => ({ status: 200, ok: true, json: async () => j, text: async () => JSON.stringify(j) })));

describe('bitim / ekotizim - chegara tekshiruvi', () => {
  it('bitimOl: faqat { ok: true } - xato, yiqilmaydi', async () => {
    fetchJson({ ok: true });
    expect((await bitimOl(1, 2)).ok).toBe(false);
  });
  it('bitimOl: tomonlar yo\'q - xato; to\'g\'ri javob o\'tadi', async () => {
    fetchJson({ ok: true, bitim: { id: 2 } });
    expect((await bitimOl(1, 2)).ok).toBe(false);
    fetchJson({ ok: true, bitim: { id: 2, tomonlar: [], asboblar: [] } });
    expect((await bitimOl(1, 2)).ok).toBe(true);
  });
  it('suhbatOl: faqat { ok: true } - xato; to\'g\'ri javob o\'tadi', async () => {
    fetchJson({ ok: true });
    expect((await suhbatOl(1, 2)).ok).toBe(false);
    fetchJson({ ok: true, mening_rolim: 'egasi', kartalar: [], takliflar: [], mehmonlar: [] });
    expect((await suhbatOl(1, 2)).ok).toBe(true);
  });
  it('shaxsiyStolOl: massivlarsiz javob - xato; to\'g\'ri javob o\'tadi', async () => {
    fetchJson({ ok: true });
    expect(await shaxsiyStolOl()).toMatchObject({ ok: false, error: 'Noto‘g‘ri javob' });
    fetchJson({ ok: true, shaxsiy: null, tashkilotlar: [], kelgan_takliflar: [], modullar: [] });
    expect((await shaxsiyStolOl()).ok).toBe(true);
  });
});

describe('AI markaz / token holati - chegara tekshiruvi', () => {
  it('markazOl: kompaniyalarsiz javob - xato; to\'g\'ri javob o\'tadi', async () => {
    fetchJson({ ok: true });
    expect(await markazOl()).toMatchObject({ ok: false, error: 'Noto‘g‘ri javob' });
    fetchJson({ ok: true, kompaniyalar: [], kunlar: [], agentlar: [], modellar: [], sonlar: {}, oy_sarfi_usd: 0 });
    expect((await markazOl()).ok).toBe(true);
  });
  it('tokenHolatOl: narxlar/sozlama yo\'q - xato; to\'g\'ri javob o\'tadi', async () => {
    fetchJson({ ok: true, natija: { balans: 5 } });
    expect(await tokenHolatOl(1)).toMatchObject({ ok: false, error: 'Noto‘g‘ri javob' });
    fetchJson({ ok: true });
    expect((await tokenHolatOl(1)).ok).toBe(false);
    fetchJson({ ok: true, natija: { balans: 5, narxlar: [], sozlama: { usd_kurs: 1 } } });
    expect((await tokenHolatOl(1)).ok).toBe(true);
  });
});
