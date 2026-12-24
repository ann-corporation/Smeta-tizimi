import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { strToU8, zipSync } from 'fflate';
import { formatAniqla, ichidaOchiladimi } from './turlar';
import { jadvalModel } from './jadval-model';
import { wordModel, xmlOqi, type WordAbzas, type WordJadval } from './word-model';
import { chegarala, indeksTop, joylar, langarScroll, oraliqTop } from './virtual';
import { KESH_SONI, keshOl, keshQoy, keshTozala, natijaOl, type KeshYozuv } from './kesh';

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('format aniqlash', () => {
  it('baytlar imzosi nom va MIME dan ustun', () => {
    expect(formatAniqla('hisobot.xlsx', 'application/zip', PDF).format).toBe('pdf');
    expect(formatAniqla('nomsiz', 'application/octet-stream', PNG)).toEqual({ format: 'rasm', mime: 'image/png' });
  });
  it('nom va MIME bo‘yicha', () => {
    for (const [nom, mime, format] of [
      ['a.pdf', null, 'pdf'], ['a.JPG', null, 'rasm'], ['a.heic', null, 'rasm'], ['a.svg', 'text/html', 'rasm'], ['a.xlsx', null, 'jadval'], ['a.xls', null, 'jadval'], ['a.csv', null, 'jadval'],
      ['a.docx', null, 'word'], ['a.dwg', null, 'yoq'], ['a.html', 'text/html', 'yoq'], ['a.zip', 'application/zip', 'yoq'],
      ['F-2 №5 — 2026-11', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'jadval'],
    ] as const) expect(formatAniqla(nom, mime).format, nom).toBe(format);
    expect(formatAniqla('a.svg', 'text/html').mime).toBe('image/svg+xml');
  });
  it('eski .doc — alohida sabab; ochilmaydigan turda havola avvalgidek qoladi', () => {
    expect(formatAniqla('a.doc', 'application/msword')).toMatchObject({ format: 'yoq', sabab: 'eski_word' });
    expect(ichidaOchiladimi('a.doc')).toBe(true);
    expect(ichidaOchiladimi('arxiv.zip')).toBe(false);
    expect(ichidaOchiladimi('nomsiz hujjat')).toBe(true);
  });
});

const kitob = (ws: XLSX.WorkSheet, tur: XLSX.BookType = 'xlsx') => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Varaq');
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: tur, cellStyles: true }) as ArrayBuffer);
};

describe('jadval modeli', () => {
  it('birlashma, son formati, saqlangan formula qiymati, ustun eni va yashirin ustun', async () => {
    const ws = XLSX.utils.aoa_to_sheet([['Sarlavha', null, null, null], ['Nomi', 'maxfiy', 'Hajm', 'Jami'], ['Sinov ishi', 'x', 1234.5, 0]]);
    ws.C3.z = '#,##0.00';
    ws.D3 = { t: 'n', v: 2469, f: 'C3*2', z: '0' };
    ws['!merges'] = [XLSX.utils.decode_range('A1:D1')];
    ws['!cols'] = [{ wpx: 200 }, { hidden: true }, { wpx: 80 }, { wpx: 90 }];
    const [v] = await jadvalModel(kitob(ws));
    expect(v.ustunlar).toHaveLength(3);
    expect(v.ustunlar[0]).toBeGreaterThan(150);
    expect(v.birlashmalar).toEqual([{ r: 0, c: 0, rs: 1, cs: 3 }]);
    expect(v.qatorlar[2].m).toEqual({ 0: 'Sinov ishi', 1: '1,234.50', 2: '2469' });
    expect(v.qatorlar[2].s).toEqual([1, 2]);
  });
  it('avtofiltr sarlavhasi qotib turadi', async () => {
    const ws = XLSX.utils.aoa_to_sheet([['Titul'], ['Nomi', 'Soni'], ['a', 1]]);
    ws['!autofilter'] = { ref: 'A2:B3' };
    expect((await jadvalModel(kitob(ws)))[0].muzlatilgan).toBe(2);
  });
  it('freeze panes XML dan o‘qiladi', async () => {
    const x = zipSync({
      '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
      '_rels/.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
      'xl/workbook.xml': strToU8('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      'xl/_rels/workbook.xml.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
      'xl/worksheets/sheet1.xml': strToU8('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><sheetData><row r="1"><c r="A1" t="str"><v>Nomi</v></c></row><row r="2"><c r="A2"><v>1</v></c></row></sheetData></worksheet>'),
    });
    expect((await jadvalModel(x))[0].muzlatilgan).toBe(1);
  });
  it('CSV: kirill (windows-1251) va qiymatlar o‘zgarmaydi', async () => {
    const b = new Uint8Array([0xc8, 0xec, 0xff, 0x3b, 0x30, 0x30, 0x31, 0x32, 0x0a]); // «Имя;0012»
    expect((await jadvalModel(b, 'text/csv'))[0].qatorlar[0].m).toEqual({ 0: 'Имя', 1: '0012' });
  });
  it('20 000 qatorli varaq: hammasi modelda, oynaga faqat bir necha o‘ntasi tushadi', async () => {
    const ws = XLSX.utils.aoa_to_sheet(Array.from({ length: 20_000 }, (_, i) => [i + 1, `ish ${i + 1}`]));
    const [v] = await jadvalModel(kitob(ws));
    expect(v.qatorlar).toHaveLength(20_000);
    expect(v.kesilgan).toBe(false);
    const y = joylar(v.balandlik);
    const [dan, gacha] = oraliqTop(y, y[10_000], 600, 4);
    expect(dan).toBe(9996);
    expect(gacha - dan).toBeLessThan(45);
  }, 30_000);
});

describe('virtual hisob', () => {
  const y = joylar([10, 20, 30], 1);
  it('joylar va indeks', () => {
    expect([...y]).toEqual([0, 10, 30, 60]);
    expect([indeksTop(y, 0), indeksTop(y, 10), indeksTop(y, 29), indeksTop(y, 999)]).toEqual([0, 1, 1, 2]);
    expect(oraliqTop(y, 12, 5)).toEqual([1, 1]);
    expect(oraliqTop(joylar([]), 0, 100)).toEqual([0, -1]);
  });
  it('masshtab langari va chegara', () => {
    expect(langarScroll(100, 50, 1, 2)).toBe(250);
    expect(langarScroll(0, 50, 2, 1)).toBe(0);
    expect(chegarala(9, 0.5, 3)).toBe(3);
  });
});

const W = (body: string, qoshimcha: Record<string, Uint8Array> = {}) => zipSync({
  'word/document.xml': strToU8(`<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${body}<w:sectPr><w:pgSz w:w="11906"/><w:pgMar w:left="1701" w:right="850" w:top="1134"/></w:sectPr></w:body></w:document>`),
  ...qoshimcha,
});
const p = (matn: string, pPr = '', rPr = '') => `<w:p><w:pPr>${pPr}</w:pPr><w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${matn}</w:t></w:r></w:p>`;

describe('Word modeli', () => {
  it('sarlavha, qalin, ro‘yxat raqami, jadval birlashmasi, sahifa o‘lchami', () => {
    const tc = (m: string, tcPr = '') => `<w:tc><w:tcPr>${tcPr}</w:tcPr>${p(m)}</w:tc>`;
    const h = wordModel(W(
      p('Sinov sarlavhasi', '<w:pStyle w:val="H"/><w:jc w:val="center"/>')
      + p('birinchi', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>', '<w:b/>')
      + p('ikkinchi', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>')
      + `<w:tbl><w:tblGrid><w:gridCol w:w="1500"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr>${tc('A', '<w:vMerge w:val="restart"/>')}${tc('B')}</w:tr><w:tr>${tc('', '<w:vMerge/>')}${tc('C')}</w:tr></w:tbl>`,
      {
        'word/styles.xml': strToU8('<w:styles><w:style w:type="paragraph" w:styleId="H"><w:name w:val="heading 2"/></w:style></w:styles>'),
        'word/numbering.xml': strToU8('<w:numbering><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1)"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>'),
      }));
    const [s, a, b, j] = h.bloklar as [WordAbzas, WordAbzas, WordAbzas, WordJadval];
    expect(s).toMatchObject({ sarlavha: 2, tekis: 'center' });
    expect([a.belgi, b.belgi]).toEqual(['1)', '2)']);
    expect(a.bolaklar[0]).toMatchObject({ m: 'birinchi', q: true });
    expect(j.qatorlar[0][0].rs).toBe(2);
    expect(j.qatorlar[1]).toHaveLength(1);
    expect(h.sahifa).toMatchObject({ w: 794, chap: 113 });
  });

  it('ishonchsiz mazmun: HTML matn bo‘lib qoladi; tashqi rasm, havola manzili, maydon buyrug‘i va o‘chirilgan matn olinmaydi', () => {
    const rasm = (rid: string) => `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="952500" cy="952500"/><a:blip r:embed="${rid}"/></wp:inline></w:drawing></w:r></w:p>`;
    const h = wordModel(W(
      p('&lt;img src=x onerror=alert(1)&gt;') + rasm('rTashqi') + rasm('rIchki') + rasm('rSvg')
      + '<w:p><w:hyperlink r:id="rHavola"><w:r><w:t>havola</w:t></w:r></w:hyperlink><w:del><w:r><w:delText>eski</w:delText></w:r></w:del><w:r><w:instrText>INCLUDEPICTURE "http://example.test/x.png"</w:instrText></w:r></w:p>'
      + '<w:altChunk r:id="rHtml"/>',
      {
        'word/_rels/document.xml.rels': strToU8('<Relationships><Relationship Id="rTashqi" Type="x/image" Target="http://example.test/t.png" TargetMode="External"/><Relationship Id="rIchki" Type="x/image" Target="media/i.png"/><Relationship Id="rSvg" Type="x/image" Target="media/s.svg"/><Relationship Id="rHavola" Type="x/hyperlink" Target="javascript:alert(1)" TargetMode="External"/></Relationships>'),
        'word/media/i.png': PNG, 'word/media/s.svg': strToU8('<svg onload="alert(1)"/>'),
      }));
    const matn = JSON.stringify(h.bloklar);
    expect((h.bloklar[0] as WordAbzas).bolaklar[0]).toMatchObject({ tur: 'matn', m: '<img src=x onerror=alert(1)>' });
    expect(matn).not.toMatch(/example\.test|javascript:|eski|INCLUDEPICTURE/);
    expect(h.rasmlar.map((r) => [r.mime, !!r.bayt])).toEqual([['image/png', true], ['', false]]);
  });

  it('DTD entity kengaytirilmaydi; docx bo‘lmagan arxiv rad etiladi', () => {
    const t = xmlOqi('<!DOCTYPE x [<!ENTITY a "aaaa">]><x>&a;</x>');
    expect(t.b[0].matn).toBe('&a;');
    expect(() => wordModel(zipSync({ 'a.txt': strToU8('1') }))).toThrow();
  });
});

describe('kesh: tahlil bir marta', () => {
  const y = (n = 1): KeshYozuv => ({ bayt: new Uint8Array(n), mime: 'x' });
  it('qayta ochishda qayta hisoblanmaydi; xato keshlanmaydi', async () => {
    keshTozala();
    const a = y(); keshQoy('a', a);
    let soni = 0;
    await expect(natijaOl(a, async () => { throw new Error('x'); })).rejects.toThrow('x');
    await natijaOl(a, async () => ++soni);
    expect(await natijaOl(keshOl('a')!, async () => ++soni)).toBe(1);
  });
  it('sig‘imdan oshsa eng eskisi chiqadi va tozalanadi', () => {
    keshTozala();
    let tozalandi = 0;
    keshQoy('0', { ...y(), tozala: () => { tozalandi++; } });
    for (let i = 1; i <= KESH_SONI; i++) keshQoy(String(i), y());
    expect(keshOl('0')).toBeUndefined();
    expect(tozalandi).toBe(1);
  });
});
