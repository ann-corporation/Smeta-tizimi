// @vitest-environment node
/** Haqiqiy PDF (jspdf bilan yasalgan) pdf.js orqali o'qiladi: vektor uchlari to'g'ri koordinatada chiqishi va skaner sahifa bo'sh bo'lishi. */
import { describe, expect, it } from 'vitest';
import { jsPDF } from 'jspdf';
import { DRAW } from './chizma-pdf';
import { vektorNuqtalar, type Matritsa } from './chizma-vektor';

async function och(bufer: ArrayBuffer) {
  const lib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await lib.getDocument({ data: new Uint8Array(bufer), useSystemFonts: false, isEvalSupported: false }).promise;
  return { lib, doc };
}
const ops = (lib: { OPS: unknown }) => { const o = lib.OPS as Record<string, number>; return { save: o.save, restore: o.restore, transform: o.transform, constructPath: o.constructPath, paintFormXObjectBegin: o.paintFormXObjectBegin, paintFormXObjectEnd: o.paintFormXObjectEnd }; };

describe('pdf.js operator ro‘yxatidan snap nuqtalari', () => {
  it('jspdf to‘rtburchak va chiziq: aniq uchlar, kvadrat bo‘lmagan sahifa', async () => {
    const pdf = new jsPDF({ unit: 'pt', format: [600, 400], orientation: 'landscape' });
    pdf.setLineWidth(1);
    pdf.rect(100, 50, 200, 100);        // y pastga
    pdf.line(10, 300, 410, 300);
    const { lib, doc } = await och(pdf.output('arraybuffer'));
    const page = await doc.getPage(1);
    const vp = page.getViewport({ scale: 1 });
    expect([vp.width, vp.height]).toEqual([600, 400]);
    const ol = await page.getOperatorList();
    const n = vektorNuqtalar(ol.fnArray, ol.argsArray, ops(lib), DRAW, vp.transform as unknown as Matritsa);
    const bor = (x: number, y: number) => n.some(p => Math.abs(p.x - x) < 0.02 && Math.abs(p.y - y) < 0.02);
    for (const [x, y] of [[100, 50], [300, 50], [300, 150], [100, 150], [10, 300], [410, 300]]) expect(bor(x, y), `${x},${y} topilmadi: ${JSON.stringify(n)}`).toBe(true);
  });
  it('burilgan (90°) sahifa: uchlar ko‘rinadigan koordinatada', async () => {
    const pdf = new jsPDF({ unit: 'pt', format: [600, 400], orientation: 'landscape' });
    pdf.line(0, 0, 600, 0);
    const buf = pdf.output('arraybuffer');
    const lib0 = await import('pdfjs-dist/legacy/build/pdf.mjs');
    // /Rotate 90 ni sahifa lug'atiga qo'shamiz
    const matn = new TextDecoder('latin1').decode(new Uint8Array(buf)).replace(/\/Type \/Page\b/, '/Type /Page /Rotate 90');
    const doc = await lib0.getDocument({ data: new Uint8Array([...matn].map(c => c.charCodeAt(0))) }).promise;
    const page = await doc.getPage(1);
    const vp = page.getViewport({ scale: 1 });
    expect([vp.width, vp.height]).toEqual([400, 600]);
    const ol = await page.getOperatorList();
    const n = vektorNuqtalar(ol.fnArray, ol.argsArray, ops(lib0), DRAW, vp.transform as unknown as Matritsa);
    const d = Math.hypot(n[0].x - n[1].x, n[0].y - n[1].y);
    expect(Math.abs(d - 600)).toBeLessThan(0.02);                // uzunlik burilishga bog'liq emas
    expect(Math.abs(n[0].x - n[1].x)).toBeLessThan(0.02);        // endi vertikal
  });
  it('faqat matn sahifasida chiziq uchlari yo‘q', async () => {
    const pdf = new jsPDF({ unit: 'pt', format: [300, 300] });
    pdf.text('Skaner', 20, 20);
    const { lib, doc } = await och(pdf.output('arraybuffer'));
    const page = await doc.getPage(1);
    const ol = await page.getOperatorList();
    expect(vektorNuqtalar(ol.fnArray, ol.argsArray, ops(lib), DRAW, page.getViewport({ scale: 1 }).transform as unknown as Matritsa)).toEqual([]);
  });
});

