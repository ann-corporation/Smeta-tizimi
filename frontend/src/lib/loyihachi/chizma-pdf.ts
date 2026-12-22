/**
 * Chizma PDF: pdf.js FAQAT shu fayl orqali, dinamik import bilan yuklanadi (chizma asbobini ochmagan foydalanuvchi pdf.js ni yuklamaydi).
 * Faqat PDF. DWG qo'llab-quvvatlanmaydi (UI matnida aytiladi).
 */
import type { Nuqta } from './chizma-olchov';
import { vektorNuqtalar, type DrawNomlari, type Matritsa, type OpsNomlari } from './chizma-vektor';

type Lib = typeof import('pdfjs-dist');
export type PdfHujjat = Awaited<ReturnType<Lib['getDocument']>['promise']>;
export type PdfSahifa = Awaited<ReturnType<PdfHujjat['getPage']>>;

/** pdf.js 5.x yo'l buyruqlari kodlari (DrawOPS): moveTo, lineTo, curveTo, closePath. */
export const DRAW: DrawNomlari = { moveTo: 0, lineTo: 1, curveTo: 2, closePath: 3 };

export async function pdfOch(bufer: ArrayBuffer): Promise<{ lib: Lib; doc: PdfHujjat }> {
  const lib = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  // Ishlab chiqarish yig'ishida `?url` matn beradi; dev serverda ayrim sozlamalarda yo'q — u holda dev serverning o'z yo'li.
  lib.GlobalWorkerOptions.workerSrc = typeof worker.default === 'string' ? worker.default : '/node_modules/pdfjs-dist/build/pdf.worker.min.mjs';
  const doc = await lib.getDocument({ data: new Uint8Array(bufer.slice(0)) }).promise;
  return { lib, doc };
}

export function opsNomlari(lib: Pick<Lib, 'OPS'>): OpsNomlari {
  const o = lib.OPS as unknown as Record<string, number>;
  return { save: o.save, restore: o.restore, transform: o.transform, constructPath: o.constructPath,
    paintFormXObjectBegin: o.paintFormXObjectBegin, paintFormXObjectEnd: o.paintFormXObjectEnd };
}

/** Sahifaning vektor uchlari (sahifa koordinatasida). Skaner/rasm sahifada bo'sh ro'yxat. */
export async function sahifaVektori(lib: Pick<Lib, 'OPS'>, sahifa: PdfSahifa): Promise<Nuqta[]> {
  const vp = sahifa.getViewport({ scale: 1 });
  const ol = await sahifa.getOperatorList();
  return vektorNuqtalar(ol.fnArray, ol.argsArray, opsNomlari(lib), DRAW, vp.transform as unknown as Matritsa);
}
