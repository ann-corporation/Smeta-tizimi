/**
 * Web Worker: begona smetani asosiy oqimdan tashqarida o'qiydi va fayl ichidagi tekshiruvlarni bajaradi
 * (27 000 qatorli smeta sahifani qotirmasin). Katalog bilan solishtirish asosiy oqimda (kataloglar u yerda).
 */
import { readXlsx } from '../f2-import-parse/xlsxReader';
import { faylFaktlari, kitobgaAylantir } from './fayl-tahlil';

type Kirish = { id: number; bytes: ArrayBuffer; fayl: string };

self.onmessage = async (e: MessageEvent<Kirish>) => {
  const { id, bytes, fayl } = e.data;
  try {
    const faktlar = faylFaktlari(kitobgaAylantir(await readXlsx(bytes), fayl));
    (self as unknown as Worker).postMessage({ id, ok: true, faktlar });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
