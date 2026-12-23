/**
 * aosr-pdf.ts — АОСР PDF (ШНК 3.01.01-22, Прил. № 6). Yangi shablon YO'Q: akt `aosrExcel` (rasmiy 6-ilova blanki) dan yasaladi,
 * PDF esa mavjud yagona dvigatel (`hujjat-pdf/pdf.ts`: Excel → ko'rinish → jsPDF) orqali shu faylning AYNAN o'zidan chiqadi.
 * Qaytadi: PDF baytlari, asl xlsx (token hisobi uchun — xlsx kataklari sanaladi) va PDF fayl nomi.
 */
import { aosrExcel, aosrFaylNomi, type AosrKirish } from './aosr-export';
import { hujjatKorinishi } from './hujjat-yozuvchi/korinish';
import { korinishdanPdf } from './hujjat-pdf/pdf';

export type AosrPdfNatija = { pdf: Uint8Array; xlsx: Uint8Array; faylNomi: string };

export const aosrPdfFaylNomi = (obyekt: string | null | undefined, raqam: string | null | undefined, sana: string | null | undefined) =>
  aosrFaylNomi(obyekt, raqam, sana).replace(/\.xlsx$/i, '') + '.pdf';

export async function aosrPdfYasa(k: AosrKirish, o: { sanasiz?: boolean; /** QR havolasi shu PDF ning xlsx mazmunidan olinadi (null - QR siz). */ qrHavola?: (xlsx: Uint8Array, faylNomi: string) => Promise<string | null> } = {}): Promise<AosrPdfNatija> {
  const faylNomi = aosrPdfFaylNomi(k.obyektNomi, k.raqam, o.sanasiz ? null : k.sana);
  const xlsx = await aosrExcel(k, { sanasiz: o.sanasiz });
  const havola = await o.qrHavola?.(xlsx, faylNomi);
  const pdf = await korinishdanPdf(hujjatKorinishi(xlsx), { faylNomi, sarlavha: `АОСР № ${k.raqam ?? ''}`.trim(), ...(havola ? { tekshirHavola: havola } : {}) });
  return { pdf, xlsx, faylNomi };
}
