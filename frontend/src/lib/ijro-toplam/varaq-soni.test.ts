// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { jsPDF } from 'jspdf';
vi.mock('../loyihachi/chizma-pdf', () => ({ pdfOch: async (b: ArrayBuffer) => { const lib = await import('pdfjs-dist/legacy/build/pdf.mjs'); return { lib, doc: await lib.getDocument({ data: new Uint8Array(b) }).promise }; } }));
import { pdfVaraqSoni } from './varaq-soni';

it('haqiqiy PDF varaqlari sanaladi; PDF emas yoki buzuq — null', async () => {
  const d = new jsPDF(); d.addPage(); d.addPage();
  expect(await pdfVaraqSoni(new Uint8Array(d.output('arraybuffer')))).toBe(3);
  expect(await pdfVaraqSoni(new Uint8Array([0x50, 0x4b, 3, 4]))).toBeNull();
  expect(await pdfVaraqSoni(new TextEncoder().encode('%PDF-1.4 buzuq'))).toBeNull();
}, 30_000);
