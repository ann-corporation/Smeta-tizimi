import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { strFromU8, unzipSync } from 'fflate';
import { katakXml, ustunHarfi, xlsxOqim } from './xlsx-oqim';

const yig = (varaq: string, sarlavha: string[], qatorlar: Array<Array<string | number | null>>) => {
  const bo: Uint8Array[] = [];
  const x = xlsxOqim((c) => bo.push(c.slice()), varaq, sarlavha);
  for (const q of qatorlar) x.qator(q);
  x.tugat();
  const n = bo.reduce((s, b) => s + b.length, 0); const out = new Uint8Array(n); let o = 0;
  for (const b of bo) { out.set(b, o); o += b.length; }
  return { bayt: out, soni: x.soni() };
};

describe('xlsx-oqim', () => {
  it('ustun harflari', () => { expect([0, 25, 26, 27, 701, 702].map(ustunHarfi)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']); });
  it('matn XML-xavfsiz, formula emas (inlineStr); null — bo\'sh katak; son o\'zgarmaydi', () => {
    expect(katakXml(2, 0, '=1+1')).toContain('t="inlineStr"');
    expect(katakXml(2, 0, 'a<b&c\u0001')).toContain('a&lt;b&amp;c');
    expect(katakXml(2, 1, null)).toBe('');
    expect(katakXml(2, 1, 12345.67)).toBe('<c r="B2"><v>12345.67</v></c>');
  });
  it('yaroqli xlsx: exceljs ochadi, qiymatlar saqlangan (kirill va 0 ham)', async () => {
    const { bayt, soni } = yig('Smeta', ['id', 'nom', 'summa'], [[1, 'Бетон М300', 0], [2, 'A & B', 1500.5], [3, null, null]]);
    expect(soni).toBe(3);
    const f = unzipSync(bayt);
    expect(Object.keys(f)).toContain('xl/worksheets/sheet1.xml');
    expect(strFromU8(f['xl/worksheets/sheet1.xml'])).toContain('<pane ySplit="1"');
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(bayt.buffer as ArrayBuffer);
    const ws = wb.getWorksheet('Smeta')!;
    expect(ws.getRow(1).values).toEqual([undefined, 'id', 'nom', 'summa']);
    expect(ws.getRow(2).getCell(2).value).toBe('Бетон М300'); expect(ws.getRow(2).getCell(3).value).toBe(0);
    expect(ws.getRow(3).getCell(3).value).toBe(1500.5);
    expect(ws.rowCount).toBe(4);
  });
  it('katta jadval oqim bilan: 30 000 qator, ko\'p chunk', () => {
    const bo: number[] = []; const x = xlsxOqim((c) => bo.push(c.length), 'X', ['a', 'b']);
    for (let i = 0; i < 30000; i++) x.qator([i, 'qator ' + i]);
    x.tugat();
    expect(x.soni()).toBe(30000); expect(bo.length).toBeGreaterThan(3);
  });
});
