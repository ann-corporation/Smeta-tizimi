/**
 * «Nega narx yo'q?» — narxsiz kirimlar sabab bo'yicha sanaladi (har kirim bitta sababda). Hisob serverda (20270219120000), etaloni — etalon.ts.
 * Asos: tizimdagi narx kuzatuvlari (faktura va kirim narxlari) va tasdiqlangan nom juftlari. Manba fayllari qayta o'qilmaydi.
 */
export type NarxsizSabab = { nomsiz: number; nomTopilmadi: number; sanaUzoq: number; yozilmagan: number };

/** Etalon hisob eski nomi bilan: faqat testlar uchun. Ilova kodi import qilmaydi (etalon.test.ts). */
export { narxsizSabablari } from './etalon';
