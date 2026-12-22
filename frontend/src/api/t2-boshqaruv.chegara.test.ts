import { describe, it, expect, vi, afterEach } from 'vitest';
import { boshqaruvOqi, boshqaruvChegara, obunalarOl } from './t2-boshqaruv';

const javob = (j: unknown) => vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => j })));
afterEach(() => vi.unstubAllGlobals());

type Bolim = Parameters<typeof boshqaruvOqi>[0];
const tolaMisol: Partial<Record<Bolim, unknown>> = {
  umumiy: { foydalanuvchi: {}, kompaniya: {}, token: {}, token_amal: [], royxat_oxirgi: [] },
  foydalanuvchilar: [{ id: 1, azoliklar: [] }],
  kompaniyalar: [], token: { harakatlar: [], oylar: [] }, audit: [], tolovlar: [],
  token_saga: { kutilmoqda: [] }, xarajat: { qatorlar: [] }, disk: { jami: {}, qatorlar: [] }, hujjat_daromad: { qatorlar: [] },
  manba: { kanal: [], jadval: [], oxirgi: [] }, stir_navbat: { kompaniyalar: [] }, kamchilik: { qatorlar: [], soni: {} },
  kamchilik_sozlama: [], sinov_shubhali: { qatorlar: [], sozlama: [] }, schetlar: [], rekvizit: { nom: 'x' },
  rozilik: { hujjatlar: [], foydalanuvchilar: [{ id: 1, hujjatlar: [] }] }, obuna: { rejalar: [], sorovlar: [], obunalar: [] }, obuna_usd: { sozlama: {} },
};

describe('boshqaruvOqi - chegara tekshiruvi (qoida 16)', () => {
  for (const [bolim, misol] of Object.entries(tolaMisol)) {
    it(`${bolim}: to'g'ri javob o'tadi`, async () => {
      javob({ ok: true, natija: misol });
      const r = await boshqaruvOqi(bolim as Bolim);
      expect(r.ok).toBe(true);
    });
    it(`${bolim}: faqat { ok: true } - oddiy xato`, async () => {
      javob({ ok: true });
      const r = await boshqaruvOqi(bolim as Bolim);
      expect(r).toEqual({ ok: false, error: 'Noto‘g‘ri javob' });
    });
    it(`${bolim}: noto'g'ri shakl - oddiy xato`, async () => {
      javob({ ok: true, natija: bolim === 'rekvizit' ? [] : {} });
      const r = await boshqaruvOqi(bolim as Bolim);
      expect(r.ok).toBe(false);
    });
  }

  it('tizim_ruxsat: ro\'yxat ob\'ekt sifatida keladi, faqat { ok: true } o\'tadi (iste\'molchi qatorlar yo\'qligini o\'zi hal qiladi)', async () => {
    javob({ ok: true, natija: { ok: true, qatorlar: [] } });
    expect((await boshqaruvOqi('tizim_ruxsat')).ok).toBe(true);
  });

  it('ikki marta o\'ralgan { ok, natija: { ok, natija } } bitta qatlamga ochiladi', async () => {
    javob({ ok: true, natija: { ok: true, natija: [] } });
    const r = await boshqaruvOqi('tolovlar');
    expect(r).toEqual({ ok: true, natija: [] });
  });

  it('ikki marta o\'ralgan, ichi noto\'g\'ri - xato', async () => {
    javob({ ok: true, natija: { ok: true, natija: { kutilmoqda: 5 } } });
    expect((await boshqaruvOqi('token_saga')).ok).toBe(false);
  });

  it('ichki { ok: false } xato sifatida o\'tadi, yiqilmaydi', async () => {
    javob({ ok: true, natija: { ok: false, error: 'Ruxsat yo\'q', code: 'X' } });
    expect(await boshqaruvOqi('umumiy')).toEqual({ ok: false, error: 'Ruxsat yo\'q', code: 'X' });
  });

  it('foydalanuvchilar: a\'zoliklarsiz element - xato', async () => {
    javob({ ok: true, natija: [{ id: 1 }] });
    expect((await boshqaruvOqi('foydalanuvchilar')).ok).toBe(false);
  });

  it('kamchilik_paket: bo\'sh natija xato, har qanday qiymat o\'tadi', async () => {
    javob({ ok: true });
    expect((await boshqaruvOqi('kamchilik_paket', { id: 1 })).ok).toBe(false);
    javob({ ok: true, natija: { id: 1 } });
    expect((await boshqaruvOqi('kamchilik_paket', { id: 1 })).ok).toBe(true);
  });

  it('server { ok: false } va tarmoq xatosi o\'zgarmagan', async () => {
    javob({ ok: false, error: 'Kirish talab qilinadi', code: 'AUTH' });
    expect(await boshqaruvOqi('umumiy')).toEqual({ ok: false, error: 'Kirish talab qilinadi', code: 'AUTH' });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('x'); }));
    expect(await boshqaruvOqi('umumiy')).toEqual({ ok: false, error: 'Tarmoq xatosi' });
  });

  it('boshqaruvChegara: obunalarOl o\'qiladigan obuna javobi buzilmaydi', () => {
    const r = boshqaruvChegara<{ rejalar: unknown[]; sorovlar: unknown[] } & Record<string, unknown>>('obuna', { rejalar: [], sorovlar: [], obunalar: [{ id: 1 }] });
    expect(r.ok && obunalarOl(r.natija as never).length).toBe(1);
  });
});
