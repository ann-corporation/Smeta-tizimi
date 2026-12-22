import { afterEach, describe, expect, it, vi } from 'vitest';
import { almashtirganRevizya, javobsizSavollar, loyihachiIzohi, royxatniTekshir, taasirRoyxati, varaqHolati } from './chizma-davom';

// Sintetik ma'lumot (haqiqiy mijoz ma'lumoti emas).
const rev = (id: number, revizya: number, holat: string, ozgarish: string | null = null, taasir: string | null = null, vaqt: string | null = null) =>
  ({ id, revizya, holat, ozgarish_izohi: ozgarish, taasir_izoh: taasir, ruxsat_vaqti: vaqt });
const varaq = { id: 1, egasi_nom: 'Sinov loyiha MChJ', revizyalar: [rev(10, 0, 'ruxsat'), rev(11, 1, 'ruxsat', 'Kesim o‘zgardi', 'Bir qator hajmi', '2026-12-01T08:00:00Z'), rev(12, 2, 'qoralama'), rev(13, 0, 'bekor')] };

describe('L-01: varaqda aynan bitta joriy revizya', () => {
  it('ruxsatli eng yuqori joriy; pastlari almashtirilgan (o‘chirilmaydi); qoralama va bekor almashtirilgan emas', () => {
    const h = varaqHolati(varaq);
    expect(h.joriy).toBe(1);
    expect(h.joriySoni).toBe(1);
    expect(h.almashtirilgan).toEqual([10]);
    expect(varaq.revizyalar).toHaveLength(4); // hech narsa o'chirilmadi
    expect(almashtirganRevizya(varaq).get(10)).toBe(1);
    expect(almashtirganRevizya(varaq).has(11)).toBe(false);
  });
  it('har qanday ruxsatli to‘plamda joriy soni 1 dan oshmaydi; ruxsatsiz varaqda 0', () => {
    for (let n = 0; n < 6; n++) {
      const t = { id: 2, revizyalar: Array.from({ length: n }, (_, i) => rev(100 + i, i, 'ruxsat')) };
      const h = varaqHolati(t);
      expect(h.joriySoni).toBe(n === 0 ? 0 : 1);
      expect(h.almashtirilgan.length).toBe(Math.max(0, n - 1));
    }
    expect(varaqHolati({ id: 3, revizyalar: [rev(1, 0, 'qoralama')] }).joriy).toBeNull();
  });
});

describe('L-02: revizya o‘zgarganda ta’sir ro‘yxati', () => {
  const bog = [
    { toplam_id: 1, ishlatilgan: 0, joriy: 1, qator_id: 5, qator_kod: 'K-1', qator_nom: 'Ish A', aosr_id: null },
    { toplam_id: 1, ishlatilgan: 1, joriy: 1, qator_id: 6, qator_nom: 'Ish B', aosr_id: null },
    { toplam_id: 1, ishlatilgan: 0, joriy: 1, qator_id: null, aosr_id: 9, aosr_raqam: '7' },
    { toplam_id: 2, ishlatilgan: 0, joriy: 1, qator_id: 7, qator_nom: 'Boshqa varaq', aosr_id: null },
  ];
  it('faqat eski revizyaga tayangan qator, АОСР va o‘lchovlar; joriyga tayangani va boshqa varaq kirmaydi', () => {
    const r = taasirRoyxati(varaq, bog, { 10: 3, 11: 8 });
    expect(r.map((x) => `${x.tur}:${x.id}`)).toEqual(['qator:5', 'aosr:9', 'olchov:10']);
    expect(r[0]).toMatchObject({ ishlatilgan: 0, joriy: 1, matn: 'K-1 Ish A' });
    expect(r[2]).toMatchObject({ soni: 3 });
  });
  it('joriy revizya yo‘q bo‘lsa ro‘yxat bo‘sh', () => {
    expect(taasirRoyxati({ id: 1, revizyalar: [rev(1, 0, 'qoralama')] }, bog)).toEqual([]);
  });
});

describe('L-05: javobsiz savollar bitta ro‘yxat', () => {
  const s = (id: number, turi: string, holat: string, muddat: string | null) => ({ id, turi, sarlavha: 'Savol ' + id, holat, muddat });
  it('faqat ochiq savol; muddati birinchi; o‘tgani kechikkan; muddatsiz oxirida', () => {
    const r = javobsizSavollar([s(1, 'savol', 'ochiq', null), s(2, 'savol', 'ochiq', '2026-12-30'), s(3, 'mualliflik_remark', 'ochiq', '2026-12-01'),
      s(4, 'savol', 'yopildi', '2026-12-01'), s(5, 'savol', 'ochiq', '2026-12-10')], '2026-12-22');
    expect(r.map((x) => x.id)).toEqual([5, 2, 1]);
    expect(r.map((x) => x.kechikdi)).toEqual([true, false, false]);
  });
  it('ro‘yxat emas — oddiy xato (jim 0 emas)', () => {
    expect(() => javobsizSavollar({ ok: true }, '2026-12-22')).toThrow(/ro'yxat/);
    expect(() => royxatniTekshir(undefined, 'x')).toThrow();
  });
});

describe('L-06: loyihachi izohi ishlatilgan joyda', () => {
  it('ko‘rsatilgan revizyaniki; yo‘q bo‘lsa joriyniki; kim va qachon bilan', () => {
    const j = loyihachiIzohi(varaq, 1);
    expect(j).toMatchObject({ revizya: 1, kim: 'Sinov loyiha MChJ', qachon: '2026-12-01T08:00:00Z' });
    expect(j?.matn).toContain('Kesim o‘zgardi');
    expect(j?.matn).toContain('Bir qator hajmi');
    expect(loyihachiIzohi(varaq)?.revizya).toBe(1);
  });
  it('izohsiz revizya — null (bo‘sh qator chiqmaydi)', () => {
    expect(loyihachiIzohi(varaq, 0)).toBeNull();
  });
});

describe('API chegarasi: faqat { ok: true } kelsa ham sahifa yiqilmaydi', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const javob = (body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => ({ status: 200, text: async () => JSON.stringify(body) })));
  it('chizmalarOl / chizmaTaasiriOl / chizmaTakliflariOl: massiv yo‘q — xato javob, istisno emas', async () => {
    javob({ ok: true });
    const a = await import('../../api/t2-loyihachi');
    for (const r of [await a.chizmalarOl(1, null), await a.chizmaTaasiriOl(1, null), await a.chizmaTakliflariOl(1, 5)]) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe('JAVOB_NOTOGRI');
    }
  });
  it('to‘g‘ri javob o‘tadi', async () => {
    javob({ ok: true, toplamlar: [] });
    const a = await import('../../api/t2-loyihachi');
    const r = await a.chizmalarOl(1, null);
    expect(r.ok && r.natija.toplamlar).toEqual([]);
  });
  it('javobsizSavollarOl: { ok: true } yolg‘iz — xato; massiv bo‘lsa birlashadi va takrorsiz', async () => {
    javob({ ok: true });
    const a = await import('../../api/t2-loyihachi');
    const x = await a.javobsizSavollarOl(1, '2026-12-22');
    expect(x.ok).toBe(false);
    javob({ ok: true, natija: [{ id: 1, turi: 'savol', holat: 'ochiq', sarlavha: 'S', muddat: null }] });
    const y = await a.javobsizSavollarOl(1, '2026-12-22');
    expect(y.ok && y.natija.map((q) => q.id)).toEqual([1]);
  });
});
