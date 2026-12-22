/**
 * Begona smeta testlari uchun SINTETIK fixture'lar (raqamlar to'qima, real smeta ma'lumoti yo'q).
 * Shakl real LRV (ЛРВ) ga o'xshaydi: ish (1), ostida resurslar (1.1, 1.2…), ustunlar — №, шифр, наименование, ед., норма, объём, цена, сумма.
 */
import type { Katak, KirishKitob } from '../smeta-anatomiya/turlar';

export const LRV_SARLAVHA: Katak[][] = [
  ['ЛОКАЛЬНАЯ РЕСУРСНАЯ ВЕДОМОСТЬ № 01-01'],
  ['№№', 'ОБОСНОВАНИЕ', 'НАИМЕНОВАНИЕ РАБОТ И РЕСУРСОВ', 'ЕД.ИЗМ', 'КОЛ-ВО', null, 'ЦЕНА', 'СУММА'],
  [null, null, null, null, 'НА ЕДИНИЦУ', 'ПО ПРОЕКТУ', null, null],
  [1, 2, 3, 4, 5, 6, 7, 8],
];

/**
 * Asosiy fixture:
 *  - ish 1: E6-1-1 «БЕТОНИРОВАНИЕ» 100 м3 (hajm 2): beton B15 (norma 101,5), armatura, mehnat.
 *  - ish 2: E1-1-195-20 «РАЗРАБОТКА ГРУНТА» 1000 м3.
 *  - ish 3: ZZ-NOMA'LUM (katalogda yo'q).
 *  - ish 4: E6-1-1 bilan bir xil shifr va hajm (TAKROR) — bir bo'limda.
 */
export function asosiyLrv(o: { betonNorma?: number; betonNarx?: number; betonSumma?: number } = {}): Katak[][] {
  const betonNorma = o.betonNorma ?? 101.5;
  const betonNarx = o.betonNarx ?? 700_000;
  const betonHajm = Math.round(betonNorma * 2 * 1e5) / 1e5;
  const betonSumma = o.betonSumma ?? betonHajm * betonNarx;
  return [
    ...LRV_SARLAVHA,
    ['РАЗДЕЛ 1. ФУНДАМЕНТЫ'],
    ['1', 'E6-1-1', 'БЕТОНИРОВАНИЕ ФУНДАМЕНТОВ', '100М3', null, 2, null, null],
    ['1.1', '1', 'ЗАТРАТЫ ТРУДА РАБОЧИХ-СТРОИТЕЛЕЙ', 'ЧЕЛ-Ч', 20, 40, 20_000, 800_000],
    ['1.2', '615-1', 'БЕТОН ТЯЖЁЛЫЙ КЛАССА В15', 'М3', betonNorma, betonHajm, betonNarx, betonSumma],
    ['1.3', '700-1', 'АРМАТУРА КЛАССА А500', 'Т', 1, 2, 9_000_000, 18_000_000],
    ['2', 'E1-1-195-20', 'РАЗРАБОТКА ГРУНТА', '1000М3', null, 3, null, null],
    ['2.1', '1', 'ЗАТРАТЫ ТРУДА РАБОЧИХ-СТРОИТЕЛЕЙ', 'ЧЕЛ-Ч', 5, 15, 20_000, 300_000],
    ['3', 'ZZ-777-1', 'МЕСТНАЯ РАСЦЕНКА', 'М2', null, 10, null, null],
    ['3.1', '700-1', 'АРМАТУРА КЛАССА А500', 'Т', 0.1, 1, 9_000_000, 9_000_000],
    ['4', 'E6-1-1', 'БЕТОНИРОВАНИЕ ФУНДАМЕНТОВ', '100М3', null, 2, null, null],
    ['4.1', '615-1', 'БЕТОН ТЯЖЁЛЫЙ КЛАССА В15', 'М3', 101.5, 203, 700_000, 142_100_000],
  ];
}

export const kitobOl = (rows: Katak[][], nom = 'ЛРВ', fayl = 'sinov.xlsx'): KirishKitob => ({ fayl, varaqlar: [{ nom, rows }] });
