import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ qatorlar: vi.fn(), oqi: vi.fn() }));
vi.mock('../api/f2-oylik-paket', () => ({ aktQatorlariOl: m.qatorlar }));
vi.mock('../api/supabase', () => ({ sbOqi: m.oqi }));
import { f2SummaFarqOl } from '../api/t2-f2-summa-farq';
import { summaFarqlari, summaFarqMatni } from './f2-summa-farq';
import { tasdiqBloklari, tasdiqSabablari } from './f2-tasdiq-sabab';

/** Uydirma qatorlar; hisoblar qo'lda. */
const q = (qator_id: number, h: number, n: number | null, s: number | null, x = {}) => ({ qator_id, certified_quantity: h, certified_unit_price: n, certified_amount: s, ...x });

describe('F-2: summa hajm × narxga teng emas — faqat ogohlantirish (egasi 2026-12-31)', () => {
  it('ikkala raqam va farq: 2 × 500 000 = 1 000 000, hujjatda 100 000 000', () => {
    expect(summaFarqlari([q(1, 2, 500000, 1e8), q(2, 3, 10, 30)])).toEqual([{ qatorId: 1, summa: 1e8, hisob: 1e6, farq: 99e6 }]);
    expect(summaFarqMatni(summaFarqlari([q(1, 2, 500000, 1e8)]), () => 'Beton').replace(/\s/g, ' ')).toBe('1 ta qatorda summa hajm × narxga teng emas: «Beton» (№1): hujjatda 100 000 000,00, hajm × narx 1 000 000,00, farq 99 000 000,00.');
  });
  it('yaxlitlash aytilmaydi: 1 so‘mgacha va narx tiyinga yaxlitlangan katta hajm', () => {
    expect(summaFarqlari([q(1, 3, 33.33, 100), q(2, 1, 100, 101), q(3, 10000, 12.35, 123456), q(4, 10000, 12.35, 123449)])).toMatchObject([{ qatorId: 4, farq: -51 }]); // 3: 123 500 − 44 < 50; 4: −51
  });
  it('minus qator ham, narxi yo‘q qator va storno sanalmaydi; kattasi birinchi', () => {
    expect(summaFarqlari([q(1, -2, 100, -150), q(2, 1, null, null), q(3, -2, 100, -1, { raw_snapshot: { stornoOf: '7' } }), q(4, 1, 100, 400)]).map((x) => [x.qatorId, x.farq])).toEqual([[4, 300], [1, 50]]);
  });
  it('certified ustunlari yo‘q eski qator hajm, narx va summadan o‘qiladi; 6-qator soni bilan aytiladi', () => {
    const f = summaFarqlari([1, 2, 3, 4, 5, 6].map((i) => ({ qator_id: i, hajm: '1', narx: '10', summa: String(100 * i) })));
    expect(f).toHaveLength(6); expect(summaFarqMatni(f, () => null)).toMatch(/«\?» \(№6\).*yana 1 ta\.$/);
  });
  it('tasdiqlash sabablarida ko‘rinadi, tugma yopilmaydi; qoldiq o‘qilmagan bo‘lsa ham', () => {
    for (const holat of [null, [{ qator_id: 1, nom: 'Beton', f2_hajm: 0, fakt_hajm: 9, fakt_manbasi: 'DIRECT' }]]) {
      const s = tasdiqSabablari({ aktQatorlar: [q(1, 2, 10, 500)], holat, avtoNarxsizIdlar: [], tuzatish: false, nom: () => 'Beton' });
      expect(s.find((x) => x.kod === 'summa_farq')).toMatchObject({ daraja: 'ogoh', qatorIdlar: [1], matn: expect.stringContaining('«Beton» (№1)') }); expect(tasdiqBloklari(s)).toEqual([]);
    }
  });
});

describe('yordamchi kartasi uchun o‘qish', () => {
  beforeEach(() => { m.qatorlar.mockReset(); m.oqi.mockReset(); });
  it('farq bo‘lsa nomi bilan, bo‘lmasa null, o‘qilmasa tekshirilmagani aytiladi', async () => {
    m.qatorlar.mockResolvedValue(new Map([[5, [q(1, 2, 10, 500)]], [6, [q(1, 2, 10, 20)]]])); m.oqi.mockResolvedValue({ ok: true, qatorlar: [{ id: 1, nom: 'Beton' }] });
    expect(await f2SummaFarqOl(3, 5)).toContain('«Beton» (№1): hujjatda 500,00'); expect(await f2SummaFarqOl(3, 6)).toBeNull();
    m.qatorlar.mockRejectedValue(new Error('tarmoq')); expect(await f2SummaFarqOl(3, 5)).toMatch(/tekshirilmadi/);
  });
});
