/** Rasmiy hujjat harfi yo'qolmaydi: PDF matni qayta o'qiladi (o'zbek kirill/lotin, rus Ё, № «»), to'rtala shrift uslubida. */
import { describe, expect, it } from 'vitest';
import type { KorinishVaraq } from '../hujjat-yozuvchi/korinish';
import { korinishdanPdf } from './pdf';

// Rus alifbosi (33), o'zbek kirilining qo'shimcha harflari, o'zbek lotini va apostroflari.
const RUS = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
const OZBEK = 'ЎҚҒҲ';
const LOTIN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const HARFLAR = `${RUS}${RUS.toLowerCase()}${OZBEK}${OZBEK.toLowerCase()}${LOTIN}${LOTIN.toLowerCase()}№«»ʻʼ’‘'`;
const USLUBLAR = [[false, false], [true, false], [false, true], [true, true]] as const;

async function pdfMatni(pdf: Uint8Array): Promise<string> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await getDocument({ data: pdf, useSystemFonts: false }).promise;
  let matn = '';
  for (let i = 1; i <= doc.numPages; i++) matn += (await (await doc.getPage(i)).getTextContent()).items.map((x) => ('str' in x ? x.str : '')).join('');
  return matn;
}

describe('hujjat-pdf shrifti', () => {
  it('har bir harf to‘rtala uslubda PDF matnida qoladi', async () => {
    const v = {
      // Bir qatorga sig'ishi uchun keng (albom) jadval: 6 ustun, matn birlashgan katakda.
      ustunlar: [1, 2, 3, 4, 5, 6].map((c) => ({ c, kenglik: 40 })), raqamQatori: null,
      qatorlar: USLUBLAR.map(([qalin, kursiv], i) => ({ r: i + 1, turi: '', kataklar: [{ c: 1, span: 6, matn: `[${HARFLAR}]`, qalin, kursiv, tekis: 'left' }] })),
    } as unknown as KorinishVaraq;
    const matn = await pdfMatni(await korinishdanPdf([v], { faylNomi: 'sinov.xlsx' }));
    const bolaklar = [...matn.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1]);
    expect(bolaklar).toEqual(USLUBLAR.map(() => HARFLAR));
  });
});
