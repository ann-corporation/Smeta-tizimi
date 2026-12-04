import { KOMPANIYA_ID, OBYEKT_ID, type Qator } from './mock-bff';

/**
 * Sintetik obyekt (haqiqiy kompaniya/shaxs/obyekt/narx yo'q): 1 bo'lim, 3 ish.
 * Ish narxi resurslar yig'indisi (ISH o'zi narxsiz — Ф-2 qatorlari resurslar); uchinchi ishning narxi ATAYLAB noma'lum (null).
 */
export const QATOR = {
  razdel: 101, beton: 102, shtukaturka: 103, narxsiz: 104,
  betonChel: 105, betonMat: 106, shtukMat: 107, shtukChel: 108, narxsizMat: 109,
} as const;

const asos = { obyekt_id: OBYEKT_ID, obyekt: 'Sinov obyekti', kompaniya_id: KOMPANIYA_ID, kat: null, narx_usul: null, qoshimcha: false, zamena: false, d1: null, d2: null, d3: null, manba_id: null, versiya: 1, raqam: null, norma: null, yangilandi: '2026-12-01T08:00:00Z' };

export const daraxt: Qator[] = [
  { ...asos, id: QATOR.razdel, ota_id: null, daraja: 0, tartib: 1, tur: 'rz', kod: 'RZ-1', nom: 'Poydevor va devor ishlari', birlik: null, hajm: null, narx: null, summa: 59_880_000, xom_qator: 1 },
  { ...asos, id: QATOR.beton, ota_id: QATOR.razdel, daraja: 1, tartib: 2, tur: 'bl', kod: 'E-101', nom: 'Beton poydevor quyish', birlik: 'm3', hajm: 100, narx: 498_800, summa: 49_880_000, xom_qator: 2 },
  { ...asos, id: QATOR.betonChel, ota_id: QATOR.beton, daraja: 2, tartib: 3, tur: 'rs', kat: 'ЧЕЛ', kod: '1-100-10', nom: 'Mehnat xarajati (ishchilar)', birlik: 'kishi-soat', hajm: 250, narx: 20_000, summa: 5_000_000, xom_qator: 3, norma: 2.5 },
  { ...asos, id: QATOR.betonMat, ota_id: QATOR.beton, daraja: 2, tartib: 4, tur: 'mat', kat: 'МАТ', kod: 'M-201', nom: 'Beton B25', birlik: 'm3', hajm: 102, narx: 440_000, summa: 44_880_000, xom_qator: 4, norma: 1.02 },
  { ...asos, id: QATOR.shtukaturka, ota_id: QATOR.razdel, daraja: 1, tartib: 5, tur: 'bl', kod: 'E-102', nom: 'Devor suvoq ishi', birlik: 'm2', hajm: 40, narx: 250_000, summa: 10_000_000, xom_qator: 5 },
  { ...asos, id: QATOR.shtukMat, ota_id: QATOR.shtukaturka, daraja: 2, tartib: 6, tur: 'mat', kat: 'МАТ', kod: 'M-202', nom: 'Suvoq qorishmasi', birlik: 'm3', hajm: 12, narx: 700_000, summa: 8_400_000, xom_qator: 6, norma: 0.3 },
  { ...asos, id: QATOR.shtukChel, ota_id: QATOR.shtukaturka, daraja: 2, tartib: 7, tur: 'rs', kat: 'ЧЕЛ', kod: '1-100-11', nom: 'Mehnat xarajati (suvoqchilar)', birlik: 'kishi-soat', hajm: 80, narx: 20_000, summa: 1_600_000, xom_qator: 7, norma: 2 },
  { ...asos, id: QATOR.narxsiz, ota_id: QATOR.razdel, daraja: 1, tartib: 8, tur: 'bl', kod: 'E-103', nom: 'Narxi aniqlanmagan ish', birlik: 'dona', hajm: 10, narx: null, summa: null, xom_qator: 8 },
  { ...asos, id: QATOR.narxsizMat, ota_id: QATOR.narxsiz, daraja: 2, tartib: 9, tur: 'mat', kat: 'МАТ', kod: 'M-203', nom: 'Narxi noma\u2018lum material', birlik: 'dona', hajm: 10, narx: null, summa: null, xom_qator: 9, norma: 1 },
];

const holatAsos = { obyekt_id: OBYEKT_ID, fakt_hajm: 0, fakt_summa: 0, f2_hajm: 0, f2_summa: 0, f2_mumkin_hajm: 0, f2_mumkin_summa: 0, f2_summa_yoq: 0, almashtirilgan_hajm: 0, fakt_manbasi: null };
export const holat: Qator[] = daraxt.map((q) => ({
  ...holatAsos, id: q.id, qator_id: q.id, tur: q.tur, kod: q.kod, nom: q.nom, birlik: q.birlik, kat: q.kat,
  smeta_hajm: q.hajm, smeta_summa: q.summa, smeta_narx: q.narx, qoldiq_hajm: q.hajm, qoldiq_summa: q.summa,
}));

export const obyekt: Qator = {
  id: OBYEKT_ID, nom: 'Sinov obyekti', tur: null, kompaniya_id: KOMPANIYA_ID, qator_soni: daraxt.length, razdel: 1, ish: 3, resurs: 5,
  jami: 59_880_000, narxsiz: 1, chel: 6_600_000, mash: 0, mat: 53_280_000, ob: 0, yangilandi: '2026-12-01T08:00:00Z', lat: null, lng: null, versiya: 1, loyiha_id: null,
};
