import { describe, it, expect, vi, afterEach } from 'vitest';
import { bitimlarOl, bitimOl, mijozlarOl, sotuvPanelOl } from './t2-sotuv';
import { solishtiruvOl } from './t2-solishtiruv';
import { priceControlOl } from './t2-price-control';
import { obunaRejalarOl, obunaYukOl } from './t2-obuna';
import { modellarOl, takliflarOl, jurnalOl, bilimOl, sarfHisobotiOl } from './t2-agent-ish';

afterEach(() => vi.unstubAllGlobals());
const fetchJson = (j: unknown) => vi.stubGlobal('fetch', vi.fn(async () => ({ status: 200, ok: true, json: async () => j, text: async () => JSON.stringify(j) })));
const sb = (natija: unknown) => ({ ok: true, natija });

describe('sotuv - chegara tekshiruvi', () => {
  const panel = { ok: true, zaxira: {}, sotuv: {}, qarz: {}, voronka: {}, kechikkanlar: [], prognoz: [], manbalar: [], menejerlar: [], binolar: [], loyihalar: [], tushum: null };
  const karta = { ok: true, bitim: { id: 1 }, mijoz: { fio: 'A' }, birlik: null, bron: null, grafik: [], tolovlar: [], audit: [], jami: { summa: null } };
  const holatlar: Array<[string, () => Promise<{ ok: boolean }>, object]> = [
    ['bitimlarOl', () => bitimlarOl(1), { ok: true, bitimlar: [] }],
    ['mijozlarOl', () => mijozlarOl(1), { ok: true, mijozlar: [] }],
    ['bitimOl (birlik/bron null)', () => bitimOl(1, 2), karta],
    ['sotuvPanelOl (tushum null)', () => sotuvPanelOl(1), panel],
  ];
  for (const [nom, chaqir, togri] of holatlar) {
    it(`${nom}: faqat { ok: true } - oddiy xato`, async () => { fetchJson(sb({ ok: true })); expect(await chaqir()).toMatchObject({ ok: false, error: 'Noto‘g‘ri javob' }); });
    it(`${nom}: to'g'ri shakl o'tadi`, async () => { fetchJson(sb(togri)); expect((await chaqir()).ok).toBe(true); });
  }
  it('bitimOl: massiv o\'rniga obyekt - xato', async () => { fetchJson(sb({ ...karta, grafik: {} })); expect((await bitimOl(1, 2)).ok).toBe(false); });
});

describe('solishtiruv / narx nazorati / obuna', () => {
  it('solishtiruvOl: faqat { ok: true } - xato; to\'g\'ri shakl o\'tadi', async () => {
    fetchJson(sb({ ok: true })); expect((await solishtiruvOl({ kompaniyaId: 1 })).ok).toBe(false);
    fetchJson(sb({ ok: true, hisob: { ochiq: 0 }, royxat: [] })); expect((await solishtiruvOl({ kompaniyaId: 1 })).ok).toBe(true);
  });
  it('priceControlOl: massivsiz va noto\'g\'ri turdagi qatorlar - bo\'sh massiv, yiqilmaydi', async () => {
    fetchJson(sb({ ok: true })); expect(await priceControlOl(901, { yangi: true })).toMatchObject({ ok: true, qatorlar: [] });
    fetchJson(sb({ ok: true, qatorlar: 'x' })); expect(await priceControlOl(902, { yangi: true })).toMatchObject({ ok: true, qatorlar: [] });
  });
  it('obunaRejalarOl / obunaYukOl: massiv bo\'lmasa bo\'sh massiv', async () => {
    fetchJson(sb({ ok: true })); expect(await obunaRejalarOl(1)).toMatchObject({ ok: true, natija: { rejalar: [] } });
    fetchJson(sb({ ok: true, rejalar: 'x' })); expect(await obunaRejalarOl(1)).toMatchObject({ ok: true, natija: { rejalar: [] } });
    fetchJson(sb({ ok: true, jami_som: 5, yuk: {}, qoshimcha: {} })); expect(await obunaYukOl(1)).toMatchObject({ ok: true, natija: { qoshimcha: [] } });
  });
});

describe('agentOqi - chegara tekshiruvi', () => {
  const bolimlar: Array<[string, () => Promise<{ ok: boolean }>, object]> = [
    ['takliflar', () => takliflarOl(1), { ok: true, natija: [] }],
    ['jurnal', () => jurnalOl(1), { ok: true, hamma: false, natija: [] }],
    ['bilim', () => bilimOl(1), { ok: true, natija: [] }],
    ['modellar', () => modellarOl(1), { ok: true, agentlar: [], katalog: [] }],
    ['hisobot', () => sarfHisobotiOl(1), { ok: true, oy_token: 0, agentlar: [], kunlar: [] }],
  ];
  for (const [nom, chaqir, togri] of bolimlar) {
    it(`${nom}: faqat { ok: true } - oddiy xato`, async () => { fetchJson({ ok: true }); expect(await chaqir()).toMatchObject({ ok: false, error: 'Noto‘g‘ri javob' }); });
    it(`${nom}: to'g'ri shakl o'tadi`, async () => { fetchJson(togri); expect((await chaqir()).ok).toBe(true); });
  }
});
