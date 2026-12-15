/**
 * xlsx-oqim.ts — OQIMLI (xotirani to'ldirmaydigan) .xlsx yozuvchi: katta jadval (140 ming+ qator) Cloudflare Worker xotirasiga sig'adi.
 * Faqat fflate (Worker'da ishlaydi); qatorlar kelishi bilan sheet XML siqiladi va `sink` ga uzatiladi. Qiymat: matn (inlineStr) | son | null (bo'sh katak).
 * Pul/hisob YO'Q: sonlar bazadan qanday kelsa shunday yoziladi.
 */
import { Zip, ZipDeflate } from 'fflate';

export type Katak = string | number | boolean | null | undefined;
export type XlsxSink = (chunk: Uint8Array, final: boolean) => void;
/** Excel varaq limiti 1 048 576 qator (sarlavha bilan). */
export const XLSX_MAX_QATOR = 1_000_000;

const enc = new TextEncoder();
// eslint-disable-next-line no-control-regex
const YOMON = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
const esc = (s: string) => s.replace(YOMON, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 0 -> A, 25 -> Z, 26 -> AA */
export function ustunHarfi(i: number): string {
  let s = ''; let n = i;
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}

export function katakXml(r: number, c: number, v: Katak): string {
  if (v == null || v === '') return '';
  const ref = ustunHarfi(c) + r;
  if (typeof v === 'number') return Number.isFinite(v) ? `<c r="${ref}"><v>${v}</v></c>` : '';
  if (typeof v === 'boolean') return `<c r="${ref}" t="b"><v>${v ? 1 : 0}</v></c>`;
  // Matn: Excel formula sifatida o'qimasligi uchun inlineStr (formula emas).
  const m = esc(String(v).slice(0, 32000));
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${m}</t></is></c>`;
}

export type XlsxYozuvchi = { qator: (qiymatlar: readonly Katak[]) => void; soni: () => number; tugat: () => void };

/** Bitta varaqli xlsx. `sarlavha` — 1-qator. tugat() chaqirilganda sink ga final=true keladi. */
export function xlsxOqim(sink: XlsxSink, varaqNomi: string, sarlavha: readonly string[]): XlsxYozuvchi {
  const zip = new Zip((err, data, final) => { if (err) throw err; sink(data, final); });
  const fayl = (nom: string, matn: string) => { const f = new ZipDeflate(nom, { level: 6 }); zip.add(f); f.push(enc.encode(matn), true); };
  fayl('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
  fayl('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  const nom = esc(varaqNomi.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet1');
  fayl('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${nom}" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  fayl('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');

  const sheet = new ZipDeflate('xl/worksheets/sheet1.xml', { level: 6 });
  zip.add(sheet);
  let bufer = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>';
  let r = 0; let tugadi = false;
  const yuvish = (oxirgi: boolean) => { sheet.push(enc.encode(bufer), oxirgi); bufer = ''; };
  const yoz = (qiymatlar: readonly Katak[]) => {
    if (tugadi) throw new Error('xlsx tugagan');
    r++;
    let x = `<row r="${r}">`;
    for (let c = 0; c < qiymatlar.length; c++) x += katakXml(r, c, qiymatlar[c]);
    bufer += x + '</row>';
    if (bufer.length > 65536) yuvish(false);
  };
  yoz(sarlavha);
  return {
    qator: (q) => yoz(q),
    soni: () => r - 1,
    tugat: () => { if (tugadi) return; tugadi = true; bufer += '</sheetData></worksheet>'; yuvish(true); zip.end(); },
  };
}
