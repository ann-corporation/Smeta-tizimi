/**
 * Begona smeta — faylni o'qish + fayl ichidagi tahlil. Katta fayl sahifani qotirmasin: Web Worker'da (o'qish ham, tahlil ham);
 * Worker yo'q (test/jsdom/eski brauzer) yoki yiqilsa — asosiy oqimda, natija bir xil. PDF qo'llab-quvvatlanmaydi.
 */
import { readXlsx } from '../f2-import-parse/xlsxReader';
import { faylFaktlari, kitobgaAylantir } from './fayl-tahlil';
import type { FaylFaktlari } from './turlar';

export const MAKS_BAYT = 60 * 1024 * 1024;

export class OqishXatosi extends Error {
  readonly kod: 'pdf' | 'format' | 'katta' | 'bosh' | 'oqilmadi';
  constructor(kod: 'pdf' | 'format' | 'katta' | 'bosh' | 'oqilmadi') { super(kod); this.kod = kod; }
}

/** Fayl turi: PDF aniq rad etiladi (UI bir qatorda aytadi), Excel imzosi (zip / OLE) tekshiriladi. */
export function faylTuri(bytes: Uint8Array): 'xlsx' | 'xls' | 'pdf' | 'nomalum' {
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return 'pdf';
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b) return 'xlsx';
  if (bytes.length >= 8 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) return 'xls';
  return 'nomalum';
}

async function asosiyOqimda(bytes: Uint8Array, fayl: string): Promise<FaylFaktlari> {
  return faylFaktlari(kitobgaAylantir(await readXlsx(bytes), fayl));
}

let keyingiId = 1;

export async function faylniOqiVaTahlilQil(bytes: Uint8Array, fayl: string): Promise<FaylFaktlari> {
  const tur = faylTuri(bytes);
  if (tur === 'pdf') throw new OqishXatosi('pdf');
  if (tur === 'nomalum') throw new OqishXatosi('format');
  if (bytes.length > MAKS_BAYT) throw new OqishXatosi('katta');
  try {
    // Eski .xls: SheetJS natijasini Worker'dan qaytarish call-stack'ni to'ldirishi mumkin (xlsxFonda bilan bir xil qoida).
    if (tur === 'xls' || typeof Worker === 'undefined' || typeof URL === 'undefined') return await asosiyOqimda(bytes, fayl);
    let worker: Worker;
    try { worker = new Worker(new URL('./begona.worker.ts', import.meta.url), { type: 'module' }); } catch { return await asosiyOqimda(bytes, fayl); }
    const id = keyingiId++;
    const nusxa = bytes.slice().buffer;
    try {
      return await new Promise<FaylFaktlari>((resolve, reject) => {
        worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; faktlar?: FaylFaktlari; error?: string }>) => {
          if (e.data.id !== id) return;
          if (e.data.ok && e.data.faktlar) resolve(e.data.faktlar); else reject(new Error(e.data.error || 'BEGONA_WORKER_XATO'));
        };
        worker.onerror = (e) => { e.preventDefault?.(); reject(new Error('BEGONA_WORKER_YIQILDI')); };
        worker.postMessage({ id, bytes: nusxa, fayl }, [nusxa]);
      });
    } catch { return await asosiyOqimda(bytes, fayl); } finally { worker.terminate(); }
  } catch (e) {
    if (e instanceof OqishXatosi) throw e;
    throw new OqishXatosi('oqilmadi');
  }
}
