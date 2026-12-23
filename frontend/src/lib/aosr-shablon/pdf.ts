/**
 * pdf.ts — АОСР PDF: egasining АКТ shabloni (xlsx) mavjud yagona PDF dvigateli (`hujjat-pdf/pdf.ts`) orqali. Ikkinchi shablon yo'q.
 */
import { aosrFaylNomi, type AosrKirish } from '../aosr-export';
import { korinishdanPdf } from '../hujjat-pdf/pdf';
import { hujjatKorinishi } from '../hujjat-yozuvchi/korinish';
import { aosrShablonXlsx } from './yoz';

export type AosrShablonPdf = { pdf: Uint8Array; xlsx: Uint8Array; faylNomi: string };

export const aosrShablonPdfNomi = (k: Pick<AosrKirish, 'obyektNomi' | 'raqam' | 'sana'>) => aosrFaylNomi(k.obyektNomi, k.raqam, k.sana).replace(/\.xlsx$/i, '.pdf');

export async function aosrShablonPdf(k: AosrKirish, o: { sanasiz?: boolean; qrHavola?: (xlsx: Uint8Array, faylNomi: string) => Promise<string | null> } = {}): Promise<AosrShablonPdf> {
  const akt = o.sanasiz ? { ...k, sana: null, boshlanishSana: null, tugashSana: null } : k;
  const xlsx = aosrShablonXlsx(akt);
  const faylNomi = aosrShablonPdfNomi(akt);
  const havola = await o.qrHavola?.(xlsx, faylNomi);
  const pdf = await korinishdanPdf(hujjatKorinishi(xlsx), { faylNomi, sarlavha: `АОСР № ${k.raqam ?? ''}`.trim(), ...(havola ? { tekshirHavola: havola } : {}) });
  return { pdf, xlsx, faylNomi };
}
