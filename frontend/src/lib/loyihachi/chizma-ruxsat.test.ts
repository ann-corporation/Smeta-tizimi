import { afterEach, describe, expect, it, vi } from 'vitest';
import { amalToplam, amaldami, buyurtmachiSukut, yetkaziladiganlar, zanjirHolati } from './chizma-ruxsat';
import { joriyRevizyasi } from './chizma-yadro';

const zanjir = (holat: string, p: Array<string | null> = [null]) => ({ holat: holat as never, pudratchilar: p.map((h) => ({ holat: h as never })) });

describe('zanjir holati', () => {
  it('uch qadam: buyurtmachida → ruxsat → pudratchiga', () => {
    expect(zanjirHolati(zanjir('yuborilgan'))).toEqual({ qadam: 0, tur: 'kutilmoqda' });
    expect(zanjirHolati(zanjir('ko_rilmoqda'))).toEqual({ qadam: 0, tur: 'kutilmoqda' });
    expect(zanjirHolati(zanjir('tuzatish'))).toEqual({ qadam: 0, tur: 'qaytarildi' });
    expect(zanjirHolati(zanjir('rad'))).toEqual({ qadam: 0, tur: 'qaytarildi' });
    expect(zanjirHolati(zanjir('qaytarilgan'))).toEqual({ qadam: 0, tur: 'almashtirildi' });
    expect(zanjirHolati(zanjir('qabul', [null]))).toEqual({ qadam: 2, tur: 'ruxsat' });
    expect(zanjirHolati(zanjir('qabul', ['yuborilgan']))).toEqual({ qadam: 2, tur: 'yetdi' });
    expect(zanjirHolati(zanjir('qabul', ['yuborilgan', 'ko_rilmoqda']))).toEqual({ qadam: 3, tur: 'korildi' });
  });
});

describe('tasdiqlanmagan revizya amalda emas', () => {
  const rev = (revizya: number, qoshimcha: Record<string, unknown> = {}) => ({ id: revizya, revizya, holat: 'ruxsat', ...qoshimcha });
  it('egasi: kutilayotgan revizya joriyni almashtirmaydi; asl ro‘yxat o‘zgarmaydi', () => {
    const toplam = { egasi: true, revizyalar: [rev(0), rev(1, { zanjir: zanjir('yuborilgan') })] };
    expect(joriyRevizyasi(amalToplam(toplam).revizyalar)?.revizya).toBe(0);
    expect(toplam.revizyalar[1].holat).toBe('ruxsat');
  });
  it('buyurtmachi: o‘ziga so‘rov bo‘lib kelgani amalda emas, qabul qilgach amalda', () => {
    expect(amaldami(rev(1, { ruxsat_kerak: true, taqdim_holat: 'yuborilgan' }), false)).toBe(false);
    expect(amaldami(rev(1, { ruxsat_kerak: true, taqdim_holat: 'qabul' }), false)).toBe(true);
  });
  it('eski server (maydonlar yo‘q) — avvalgidek', () => {
    const toplam = { egasi: false, revizyalar: [rev(0), rev(1)] };
    expect(amalToplam(toplam)).toBe(toplam);
  });
});

describe('kalit sukuti va qabul qiluvchilar', () => {
  it('obyektga bog‘liq buyurtmachi bo‘lsa yoniq, bo‘lmasa o‘chiq', () => {
    expect(buyurtmachiSukut([{ aloqa_id: 4, bogliq: false }, { aloqa_id: 5, bogliq: true }])).toEqual({ yoniq: true, aloqaId: 5 });
    expect(buyurtmachiSukut([{ aloqa_id: 4, bogliq: false }])).toEqual({ yoniq: false, aloqaId: 4 });
    expect(buyurtmachiSukut([])).toEqual({ yoniq: false, aloqaId: null });
  });
  it('yoniq bo‘lsa buyurtmachi aloqasi ro‘yxatdan chiqadi', () => {
    const bm = [{ aloqa_id: 5, bogliq: true }];
    expect(yetkaziladiganlar([5, 7], bm, true)).toEqual([7]);
    expect(yetkaziladiganlar([5, 7], bm, false)).toEqual([5, 7]);
  });
});

describe('server chegarasi', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const javob = (body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => ({ status: 200, text: async () => JSON.stringify(body) })));
  it('faqat { ok: true } — xato javob (soxta «yuborildi» yo‘q), istisno emas', async () => {
    javob({ ok: true });
    const a = await import('../../api/t2-loyihachi');
    for (const r of [await a.chizmaBuyurtmachilariOl(1, 2), await a.revizyaChiqarBuyurtmachiga(1, 2, 3, [4])]) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe('JAVOB_NOTOGRI');
    }
  });
  it('to‘g‘ri javob o‘tadi va buyurtmachi aloqasi yuboriladi', async () => {
    javob({ ok: true, ruxsat_kutilmoqda: true });
    const a = await import('../../api/t2-loyihachi');
    expect((await a.revizyaChiqarBuyurtmachiga(1, 2, 3, [4])).ok).toBe(true);
    const tana = JSON.parse((vi.mocked(fetch).mock.calls[0][1] as RequestInit).body as string);
    expect(tana).toMatchObject({ amal: 'chiqar', revizya_id: 2, aloqa_idlar: [4], buyurtmachi_aloqa_id: 3 });
  });
});
