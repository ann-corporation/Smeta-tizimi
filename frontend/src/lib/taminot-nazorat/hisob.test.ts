import { describe, expect, it } from 'vitest';
import { nazoratHisobla } from './etalon';
import { materialKaliti, type Kirim } from './hisob';
import { excelNarxOqi, narxQiymati, summadanNarx } from './narx-kiritish';
import { choraklar, davrBoshi, foizFarq, mediana, oylar } from './statistika';

const K = (id: number, o: Partial<Kirim> = {}): Kirim => ({ id, sana: '2026-05-10', nomi: 'Sement', birligi: 'tn', miqdor: 1, narx: 100, taminotchi: 'Alfa', obyektId: 1, hujjat: null, ...o });

describe('statistika', () => {
  it('mediana: toq, juft, bitta, bo\'sh; tartib muhim emas', () => {
    expect(mediana([30, 10, 20])).toBe(20); expect(mediana([40, 10, 20, 30])).toBe(25); expect(mediana([7])).toBe(7); expect(mediana([])).toBeNull();
    expect(mediana([100, 9, 20])).toBe(20); // son sifatida tartiblanadi, matn emas
  });
  it('foiz farq: noma\'lum yoki 0 asos — null', () => {
    expect(foizFarq(123, 100)).toBe(23); expect(foizFarq(80, 100)).toBe(-20); expect(foizFarq(10, 0)).toBeNull(); expect(foizFarq(null, 10)).toBeNull();
  });
  it('oylar, davr, chorak', () => {
    expect(oylar('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(davrBoshi('2026-12-23', '12')).toBe('2026-01-01'); expect(davrBoshi('2026-02-01', '3')).toBe('2025-12-01'); expect(davrBoshi('2026-02-01', 'hammasi')).toBeNull();
    expect(choraklar('2025-Q3', '2026-Q1')).toEqual(['2025-Q3', '2025-Q4', '2026-Q1']);
  });
});

describe('xulosa qoidalari', () => {
  const x = (ks: Kirim[], sm: number | null = null) => nazoratHisobla(ks, sm == null ? {} : { [materialKaliti('Sement', 'tn')!]: [{ obyektId: 1, narx: sm }] }).materiallar[0];
  it('bitta narxli kirim — ma\'lumot kam', () => { expect(x([K(1)]).xulosa).toEqual({ daraja: 'kam', sabablar: [{ kod: 'KAM', soni: 1 }] }); });
  it('ikkita kirim: oldingi kirimga nisbatan; solishtirishsiz hech qachon «shubhali» emas', () => {
    expect(x([K(1, { sana: '2026-04-01' }), K(2, { narx: 104 })]).xulosa).toEqual({ daraja: 'normal', sabablar: [{ kod: 'ODATDA', foiz: 4 }] });
    expect(x([K(1, { sana: '2026-04-01' }), K(2, { narx: 180 })]).xulosa).toEqual({ daraja: 'kuzatuv', sabablar: [{ kod: 'OLDINGI_KIRIM', foiz: 80 }] });
  });
  it('yagona ta\'minotchi: 15% — kuzatuv, 30% — shubhali', () => {
    const asos = [K(1, { sana: '2026-01-01' }), K(2, { sana: '2026-02-01' }), K(3, { sana: '2026-03-01' })];
    expect(x([...asos, K(4, { narx: 120 })]).xulosa).toEqual({ daraja: 'kuzatuv', sabablar: [{ kod: 'MEDIANA_YOLGIZ', foiz: 20 }] });
    expect(x([...asos, K(4, { narx: 130 })]).xulosa.daraja).toBe('shubhali');
    expect(x([...asos, K(4, { narx: 1000 })]).xulosa.sabablar).toContainEqual({ kod: 'XATO', soni: 10 });
  });
  it('shu oyda boshqa ta\'minotchi arzon: 5% — kuzatuv, 15% — shubhali; teng bo\'lsa normal', () => {
    expect(x([K(1, { taminotchi: 'Beta', sana: '2026-05-01' }), K(2, { narx: 105 })]).xulosa.daraja).toBe('kuzatuv');
    expect(x([K(1, { taminotchi: 'Beta', sana: '2026-05-01' }), K(2, { narx: 115 })]).xulosa.daraja).toBe('shubhali');
    expect(x([K(1, { taminotchi: 'Beta', sana: '2026-05-01' }), K(2)]).xulosa.daraja).toBe('normal');
  });
  it('bozor bilan ko\'tarilgan, lekin smetadan yuqori: birinchi sabab — darajani belgilagani', () => {
    // Har ikki ta'minotchi 100 -> 120 (+20%); mediana 100; smeta 100 dan +20%.
    const ks = [K(1, { sana: '2026-01-01' }), K(2, { sana: '2026-01-02', taminotchi: 'Beta' }), K(3, { sana: '2026-02-01' }), K(4, { narx: 120 }), K(5, { narx: 120, sana: '2026-05-11', taminotchi: 'Beta' })];
    expect(x(ks, 100).xulosa).toEqual({ daraja: 'kuzatuv', sabablar: [{ kod: 'SMETA', foiz: 20 }, { kod: 'BOZOR', foiz: 20, soni: 2 }] });
  });
  it('smetadan 15% yuqori — kuzatuv', () => { expect(x([K(1, { sana: '2026-04-01' }), K(2)], 80).xulosa).toEqual({ daraja: 'kuzatuv', sabablar: [{ kod: 'SMETA', foiz: 25 }] }); });
});

describe('ortiqcha to\'lov va birliklar', () => {
  it('miqdor 0/noma\'lum — hisobga kirmaydi; ta\'minotchisiz kirim solishtirilmaydi', () => {
    const r = nazoratHisobla([K(1, { taminotchi: 'Beta', narx: 100 }), K(2, { narx: 120, miqdor: 0 }), K(3, { narx: 120, miqdor: null }), K(4, { narx: 900, taminotchi: null })], {});
    expect(r.materiallar[0].solishtirilgan).toBe(1); expect(r.materiallar[0].ortiqcha).toBe(0);
    expect(r.ortiqcha).toEqual({ summa: null, solishtirilgan: 1, kerak: 5 }); // N = 5 dan kam — «noma'lum», 0 emas
  });
  it('turli birlik alohida; bir birlikning yozilishlari birga; birliksiz kirim tashlanadi va sanaladi', () => {
    const r = nazoratHisobla([K(1), K(2, { birligi: 'т' }), K(3, { birligi: 'kg' }), K(4, { birligi: 'quti' }), K(5, { birligi: ' ' })], {});
    expect(r.materiallar.map((m) => m.kirimSoni).sort()).toEqual([1, 1, 2]); expect(r.tashlangan).toBe(1);
  });
  it('bo\'sh ma\'lumot', () => { expect(nazoratHisobla([], {})).toMatchObject({ materiallar: [], taminotchilar: [], jamiSumma: null, ortiqcha: { summa: null } }); });
});

describe('narx kiritish', () => {
  it('summadan birlik narxi; nol miqdor — null', () => { expect(summadanNarx(1000, 3)).toBe(333.33); expect(summadanNarx(1000, 0)).toBeNull(); expect(summadanNarx(null, 3)).toBeNull(); });
  it('QQS bilan 1 120 000 -> QQS siz 1 000 000 (12%), xom qiymat saqlanadi', () => {
    expect(narxQiymati(1_120_000, 'bilan')).toEqual({ narx: 1_000_000, narx_xom: 1_120_000, nds_holati: 'nds_bilan' });
    expect(narxQiymati(1_000, 'nomalum')).toEqual({ narx: 1_000, narx_xom: null, nds_holati: 'nomalum' }); // taxmin qilinmaydi
    expect(narxQiymati(1_000, 'siz')).toEqual({ narx: 1_000, narx_xom: null, nds_holati: 'nds_siz' }); expect(narxQiymati(0, 'siz')).toBeNull();
  });
  const varaq = [['Prixod 2026'], ['№', 'Наименование', 'Ед. изм.', 'Дата', 'Поставщик', 'Кол-во', 'Цена', 'Сумма'],
    [1, 'Цемент', 'т', '10.05.2026', 'Alfa', 5, '1 200 000,50', ''], [2, 'Цемент', 'т', '2026-05-20', 'Beta', 4, '', 400], [3, 'Қум', '', '2026-05-20', '', 1, 5], [4, 'Щебень', 'м3', '2026-05-20', '', 1, ''], [], [5, 'Щебень', 'м3', '32.05.2026', '', 1, 5]];
  it('Excel: sarlavha topiladi, summa/miqdor dan narx, xato qatorlar sababi bilan', () => {
    const r = excelNarxOqi(varaq);
    expect(r.qatorlar).toEqual([
      { qator: 3, kod: null, nomi: 'Цемент', birligi: 'т', sana: '2026-05-10', taminotchi: 'Alfa', narx: 1_200_000.5, hujjat: null },
      { qator: 4, kod: null, nomi: 'Цемент', birligi: 'т', sana: '2026-05-20', taminotchi: 'Beta', narx: 100, hujjat: null }]);
    expect(r.xatolar).toEqual([{ qator: 5, kod: 'BIRLIK_YOQ' }, { qator: 6, kod: 'NARX_YOQ' }, { qator: 8, kod: 'SANA_XATO' }]);
    expect(excelNarxOqi([['a', 'b']]).sarlavha).toBe('topilmadi');
  });
});
