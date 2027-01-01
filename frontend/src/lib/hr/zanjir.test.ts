import { describe, expect, it } from 'vitest';
import type { MDavomat } from '../quruvchi/maydon';
import type { SmetaQator } from '../ish-kartasi';
import type { Naryad } from '../naryad';
import {
  davomatdanTabel, davrSoati, eskirganUlushlar, serverUlushlari, jamiDaromad, naryaddagiHajm, naryadTakliflari, naryadUlushi, oyUlushlari, taqsimla, taqsimVariantlari,
  taqsimotYoz, taqsimotlarOl, tolovVariantlari, yetishmayotganBayramlar, type VaraqaQator,
} from './zanjir';

const dav = (sana: string, kadr_id: number, soat: number, sabab: MDavomat['sabab'] = null): MDavomat => ({ sana, kadr_id, ism: 'x', brigada_id: null, soat, sabab, izoh: null, versiya: 1 });

describe('davomatdan tabel', () => {
  it('faqat bo‘sh katakka; kelgan kun K, sababli kun belgisi, noma’lum sabab — bo‘sh', () => {
    const r = davomatdanTabel([
      dav('2026-12-01', 1, 0, 'boshqa_obyekt'), dav('2026-12-01', 1, 8), dav('2026-12-02', 1, 0, 'kasal'), dav('2026-12-03', 1, 0, 'ob_havo'),
      dav('2026-12-04', 1, 8), dav('2026-11-30', 1, 8), dav('2026-12-05', 2, 8),
    ], '2026-12', (id): Record<string, string> => (id === 1 ? { '4': 'O' } : { '5': 'K' }));
    expect(r).toEqual({ 1: { '1': 'K', '2': 'B', '4': 'O' } });
  });
});

it('yetishmayotgan bayram: oy ichidagi, kalendarda yo‘q va istisnosi yo‘q', () => {
  const kun = (sana: string, tur: string) => ({ sana, hafta: 1, tur5: tur, tur6: tur, nom: null }) as never;
  const kunlar = [kun('2026-12-08', 'ish'), kun('2026-12-09', 'ish')];
  expect(yetishmayotganBayramlar('2026-12', kunlar, []).map((b) => b.sana)).toEqual(['2026-12-08']);
  expect(yetishmayotganBayramlar('2026-12', kunlar, [{ sana: '2026-12-08' }])).toEqual([]);
  expect(yetishmayotganBayramlar('2026-12', [kun('2026-12-08', 'bayram')], [])).toEqual([]);
});

describe('taqsimlash', () => {
  it('yig‘indi aniq saqlanadi, qoldiq oxirgi vaznga', () => {
    expect(taqsimla(100, [1, 1, 1])).toEqual([33.33, 33.33, 33.34]);
    expect(taqsimla(100, [1, 1, 0])).toEqual([50, 50, 0]);
  });
  it('noma’lum summa yoki nol vazn — null (0 emas)', () => {
    expect(taqsimla(null, [1, 1])).toEqual([null, null]);
    expect(taqsimla(100, [0, 0])).toEqual([null, null]);
  });
  it('uch variant: teng, soat, KTU×soat', () => {
    const v = taqsimVariantlari(1000, [{ kadr_id: 1, soat: 30, ktu: 1 }, { kadr_id: 2, soat: 10, ktu: 2 }]);
    expect(v.teng).toEqual([500, 500]);
    expect(v.soat).toEqual([750, 250]);
    expect(v.ktu).toEqual([600, 400]);
    expect(v.ktuSoatBilan).toBe(true);
  });
  it('soat yozilmagan bo‘lsa soat varianti yo‘q, KTU o‘zi ishlaydi', () => {
    const v = taqsimVariantlari(900, [{ kadr_id: 1, soat: null, ktu: 1 }, { kadr_id: 2, soat: null, ktu: 2 }]);
    expect(v.soat).toEqual([null, null]);
    expect(v.ktu).toEqual([300, 600]);
  });
  it('davr soati chegaradan tashqarini olmaydi', () => {
    expect([...davrSoati([dav('2026-12-01', 1, 8), dav('2026-12-02', 1, 4), dav('2026-12-09', 1, 8)], '2026-12-01', '2026-12-05')]).toEqual([[1, 12]]);
  });
});

const qator = (id: number, mehnat: number | null): SmetaQator => ({
  id, obyekt_id: 1, kod: 'E', nom: `ish ${id}`, birlik: 'm2', hajm: 100, summa: null,
  bolalar: mehnat == null ? [] : [{ kat: 'ЧЕЛ', birlik: 'чел-ч', hajm: 200, norma: 2, summa: mehnat }],
}) as unknown as SmetaQator;
const naryad = (holat: Naryad['holat'], hajm: number): Naryad => ({ holat, qatorlar: [{ qator_id: 1, kat: 'ЧЕЛ', hajm, bajarilgan_hajm: null, qabul_hajm: null }] }) as unknown as Naryad;

describe('naryad takliflari', () => {
  const fakt = new Map([[1, { fakt_hajm: 40, smeta_hajm: 100 }], [2, { fakt_hajm: null, smeta_hajm: 100 }]]);
  it('qolgan: smeta − fakt − ochiq naryad; mehnat smetadagi ЧЕЛ dan', () => {
    const r = naryadTakliflari([qator(1, 1000), qator(2, null)], fakt, naryaddagiHajm([naryad('berildi', 10), naryad('bekor', 50)]), 'qolgan');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ hajm: 50, faktBoshida: 40, mehnatBirlik: 10, mehnat: 500, normaSoat: 100 });
  });
  it('bajarilgan: faqat naryadsiz qism; fakt_boshida qayta yozishga yo‘l qo‘ymaydi', () => {
    const r = naryadTakliflari([qator(1, 1000)], fakt, naryaddagiHajm([naryad('qabul', 15)]), 'bajarilgan');
    expect(r[0]).toMatchObject({ hajm: 25, faktBoshida: 15 });
  });
});

const q: VaraqaQator = {
  kadr_id: 7, ism: 'A', lavozim: null, baza_turi: 'kunlik', baza_summa: 100, norma_kun: 26, kun_ishlagan: 10, baza: 1000,
  bonus: 0, jarima: 0, hisoblangan: 1000, ndfl_foiz: 12, inps_foiz: 0.1, ndfl: 120, inps: 1, sof: 879, naryad_summa: null,
};
describe('hisob varaqasi', () => {
  it('tanlangan ulush serverdagi naryad summasini almashtiradi', () => {
    expect(naryadUlushi({ ...q, naryad_summa: 500 }, 200)).toBe(200);
    expect(naryadUlushi({ ...q, naryad_summa: 500 }, 0)).toBe(0);
    expect(jamiDaromad(q, 200)).toBe(1200);
    expect(jamiDaromad({ ...q, hisoblangan: null }, 200)).toBeNull();
  });
  it('eskirgan ulush: yig‘indiga kirmaydi, o‘rniga butun naryad summasi chiqmaydi (noma’lum, 0 emas)', () => {
    const t = [{ oy: '2026-12', eskirgan: true, qatorlar: [{ kadr_id: 1, summa: 600 }] }, { oy: '2026-12', eskirgan: false, qatorlar: [{ kadr_id: 1, summa: 50 }, { kadr_id: 2, summa: 70 }] }, { oy: '2026-11', eskirgan: true, qatorlar: [{ kadr_id: 2, summa: 9 }] }];
    expect([...serverUlushlari(t, '2026-12')]).toEqual([[1, 50], [2, 70]]); expect([...eskirganUlushlar(t, '2026-12')]).toEqual([1]);
    const x = { hisoblangan: 1000, naryad_summa: 900 } as unknown as VaraqaQator;
    expect([naryadUlushi(x, null, true), jamiDaromad(x, null, true), jamiDaromad(x, 50, true), jamiDaromad(x, null)]).toEqual([null, 1000, 1050, 1900]);
  });
  it('qabul qilinmagan naryad ulushi daromad emas; eski server (kalit yo‘q) avvalgidek', () => {
    const t = [{ oy: '2026-12', qabul: false, qatorlar: [{ kadr_id: 1, summa: 600 }] }, { oy: '2026-12', qabul: false, eskirgan: true, qatorlar: [{ kadr_id: 1, summa: 5 }] }, { oy: '2026-12', qabul: true, qatorlar: [{ kadr_id: 1, summa: 50 }] }, { oy: '2026-12', qatorlar: [{ kadr_id: 2, summa: 7 }] }];
    expect([...serverUlushlari(t, '2026-12')]).toEqual([[1, 50], [2, 7]]); expect([...eskirganUlushlar(t, '2026-12')]).toEqual([]);
  });
  it('to‘lov turi variantlari: noma’lum qism bo‘lsa aralash ham noma’lum', () => {
    expect(tolovVariantlari(q, 200).map((v) => [v.kod, v.summa, v.joriy])).toEqual([['vaqtbay', 1000, false], ['donabay', 200, false], ['aralash', 1200, true]]);
    expect(tolovVariantlari(q, null).map((v) => v.summa)).toEqual([1000, null, null]);
  });
  it('tanlov shu qurilmada saqlanadi, oy bo‘yicha yig‘iladi; buzuq yozuv bo‘sh', () => {
    const m = new Map<string, string>();
    const o = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    taqsimotYoz(1, 10, { oy: '2026-12', usul: 'teng', raqam: 'N-1', ulush: { '7': 100 } }, o);
    taqsimotYoz(1, 11, { oy: '2026-12', usul: 'soat', raqam: 'N-2', ulush: { '7': 50.5 } }, o);
    taqsimotYoz(1, 12, { oy: '2026-11', usul: 'soat', raqam: 'N-3', ulush: { '7': 9 } }, o);
    expect([...oyUlushlari(1, '2026-12', o)]).toEqual([[7, 150.5]]);
    m.set('qurai.hr.taqsimot.2', '{x');
    expect(taqsimotlarOl(2, o)).toEqual({});
  });
});
