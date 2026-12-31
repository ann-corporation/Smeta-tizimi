import { strToU8, zipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import type { MatnBo } from '../loyiha-smeta/jadval';
import { MAX_FAYL, royxatFayldan, royxatPdfItemlardan } from './oqish';
import type { RoyxatNatija } from './turlar';

const pdf = vi.hoisted(() => ({ pdfdanMatn: vi.fn() }));
vi.mock('../loyiha-smeta/pdf-oqish', () => pdf);

const ish = (n: RoyxatNatija) => n.ishlar.map(i => [i.raqam, i.bolim, i.nom, i.birlik, i.hajm]);
const buf = (u: Uint8Array): ArrayBuffer => new Uint8Array(u).buffer;

// ---------------------------------------------------------------- PDF
type Opt = { va: 'orta' | 'yuqori' | 'past'; raqamYuqorida: boolean; pad: number; lead: number; h: number; sarlavha: 0 | 1 | 2; bolim: boolean; takror: boolean; siljish: number };
const NOMLAR = [['Разборка кирпичных перегородок толщиной 120 мм'], ['Штукатурка внутренних стен цементно-известковым раствором', 'улучшенная'], ['Устройство бетонной подготовки толщиной', '100 мм, бетон В7,5'],
  ['Кладка наружных стен из керамического кирпича', 'толщиной 380 мм с расшивкой швов', 'с наружной стороны'], ['Окраска стен'], ['Devorlarni gipsokarton bilan qoplash, metall', 'karkasda'], ['Устройство фундаментов из бетона', 'В15 монолитных'],
  ['Монтаж оконных блоков из ПВХ профилей с', 'остеклением двухкамерным,', 'включая подоконники и отливы', 'из оцинкованной стали']];
const BOLIM = ['Кровля', 'Раздел 2. Отделочные работы', '1-qavat', 'ПОЛЫ'];
/** Uydirma defekt akt sahifalari: nom bir necha satr, №/birlik/miqdor katakda turlicha tekislangan. */
function yasa(o: Opt, urug: number): { items: MatnBo[]; kut: unknown[][] } {
  let s = urug; const R = (n: number) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return Math.floor(s / 0x7fffffff * n); };
  const items: MatnBo[] = []; const kut: unknown[][] = []; const lp = o.h * o.lead; let y = 60; let sahifa = 1; let bolim = '';
  const put = (t: string, x: number, yb: number) => { items.push({ s: t, x, y: yb - o.h, w: t.length * o.h * 0.5, h: o.h, sahifa }); };
  const bosh = () => {
    if (o.sarlavha === 0) return;
    if (o.sarlavha === 2) { put('№', 52, y); put('Ед.', 430, y); put('Кол-', 490, y); put('Наименование работ', 180, y + lp / 2); put('п/п', 50, y + lp); put('изм.', 430, y + lp); put('во', 490, y + lp); y += lp * 2 + o.pad + 4; }
    else { put('№', 52, y); put('Наименование работ', 180, y); put('Ед. изм.', 425, y); put('Кол-во', 485, y); y += lp + o.pad; }
    put('1', 54, y); put('2', 220, y); put('3', 435, y); put('4', 500, y); y += lp + o.pad;
  };
  put('ДЕФЕКТНЫЙ АКТ', 200, y); y += 45; bosh();
  for (let i = 1; i <= 24; i++) {
    if (o.bolim && i % 6 === 1) { bolim = BOLIM[(i - 1) / 6]; put(bolim, 85, y); y += lp + o.pad; }
    const nom = NOMLAR[R(NOMLAR.length)]; const birlik = ['м2', 'м3', 'шт', 'т', '100 м2'][R(5)]; const hajm = (R(5000) + 1) / 10; const H = (nom.length - 1) * lp;
    if (y + H > 780) { sahifa++; y = 60; if (o.takror) bosh(); }
    nom.forEach((t, k) => put(t, 85, y + k * lp));
    const yo = o.va === 'yuqori' ? y : o.va === 'past' ? y + H : y + H / 2 + o.siljish;
    put(String(i), 54, o.raqamYuqorida ? y : yo); put(birlik, 430, yo); put(hajm.toFixed(1).replace('.', ','), 490, yo);
    kut.push([String(i), bolim, nom.join(' '), birlik, String(hajm)]); y += H + lp + o.pad;
  }
  put('Составил: Иванов', 85, y + 20);
  return { items, kut };
}

describe('royxatPdfItemlardan', () => {
  const variantlar = (['orta', 'yuqori', 'past'] as const).flatMap(va => [false, true].flatMap(raqamYuqorida => [0, 3, 8].flatMap(pad => ([0, 1, 2] as const).map(sarlavha => ({ va, raqamYuqorida, pad, sarlavha })))));
  it.each(variantlar)('bo‘lingan nom: $va, № yuqorida=$raqamYuqorida, oraliq $pad, sarlavha $sarlavha', v => {
    [1, 2, 3, 4].forEach(k => {
      const { items, kut } = yasa({ ...v, lead: k % 2 ? 1.15 : 1.33, h: k === 4 ? 11 : 9, bolim: k > 1, takror: k === 3, siljish: k % 2 ? 1.2 : 0 }, k * 7919);
      const n = royxatPdfItemlardan(items, 'a.pdf');
      expect(ish(n)).toEqual(kut); expect(n.skanSahifalar).toEqual([]);
    });
  });
  it('nomning bir qismi sonli satrdan yuqorida (namunadagi 6-qator)', () => {
    const b = (s: string, x: number, y: number): MatnBo => ({ s, x, y, w: s.length * 4.9, h: 9, sahifa: 1 });
    const q = (r: string, nom: string, birlik: string, hajm: string, y: number) => [b(r, 53.6, y), b(nom, 83.6, y - 1.2), b(birlik, 433.6, y), b(hajm, 493.6, y)];
    const n = royxatPdfItemlardan([b('ДЕФЕКТНЫЙ АКТ', 208, 78), b('Объект: условный', 78, 94), ...q('№', 'Наименование работ', 'Ед. изм.', 'Кол-во', 117), ...q('1', 'Кладка наружных стен', 'м3', '42', 135),
      b('Штукатурка внутренних стен цементно-известковым раствором', 83.6, 151.8), ...q('2', 'улучшенная', 'м2', '320', 165), ...q('3', 'Окраска стен за 2 раза', 'м2', '14,4', 183)], 'a.pdf');
    expect(ish(n)).toEqual([['1', '', 'Кладка наружных стен', 'м3', '42'], ['2', '', 'Штукатурка внутренних стен цементно-известковым раствором улучшенная', 'м2', '320'], ['3', '', 'Окраска стен за 2 раза', 'м2', '14.4']]);
    expect(n.ishlar[1]).toMatchObject({ ogoh: ['KOP_QATORLI'], manba: { tur: 'pdf', sahifa: 1 } });
  });
  it('ko‘tarilgan daraja «м» + «2»', () => {
    const b = (s: string, x: number, y: number, h = 9): MatnBo => ({ s, x, y: y - h, w: s.length * h * 0.5, h, sahifa: 1 });
    const n = royxatPdfItemlardan([b('№', 50, 60), b('Наименование работ', 90, 60), b('Ед. изм.', 400, 60), b('Кол-во', 470, 60), b('1', 50, 80), b('Стяжка пола', 90, 80), b('м', 405, 80), b('2', 409.6, 75.5, 6), b('95', 475, 80)], 'a.pdf');
    expect(ish(n)).toEqual([['1', '', 'Стяжка пола', 'м2', '95']]);
  });
  it('jadvalsiz matnli PDF', () => {
    const b = (s: string, y: number): MatnBo => ({ s, x: 60, y, w: s.length * 4.5, h: 9, sahifa: 1 });
    expect(ish(royxatPdfItemlardan([b('1. Разборка полов - 95 м2', 60), b('2. Кладка стен - 4,5 м3', 75)], 'a.pdf'))).toEqual([['1', '', 'Разборка полов', 'м2', '95'], ['2', '', 'Кладка стен', 'м3', '4.5']]);
  });
  it('skan sahifalar', () => {
    const { items } = yasa({ va: 'orta', raqamYuqorida: false, pad: 4, lead: 1.2, h: 9, sarlavha: 1, bolim: false, takror: false, siljish: 0 }, 5);
    expect(royxatPdfItemlardan(items.filter(i => i.sahifa === 1), 'a.pdf', 3)).toMatchObject({ skanSahifalar: [2, 3], xato: null });
    expect(royxatPdfItemlardan([], 'a.pdf', 2)).toEqual({ ishlar: [], otkazilgan: [], skanSahifalar: [1, 2], xato: 'MATN_QATLAMI_YOQ' });
  });
});

// ---------------------------------------------------------------- fayllar
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const p = (t: string) => `<w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="5"/></w:tabs></w:pPr><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const tc = (t: string | string[], eni = 1) => `<w:tc><w:tcPr>${eni > 1 ? `<w:gridSpan w:val="${eni}"/>` : ''}</w:tcPr>${[t].flat().map(p).join('')}</w:tc>`;
const tr = (...c: string[]) => `<w:tr>${c.join('')}</w:tr>`;
const docx = (tana: string) => buf(zipSync({ '[Content_Types].xml': strToU8('<Types/>'), 'word/document.xml': strToU8(`<w:document ${W}><w:body>${tana}</w:body></w:document>`) }));

describe('royxatFayldan', () => {
  it('xlsx: birlashgan sarlavha, formula, yashirin varaq', async () => {
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Акт');
    ws.addRow(['ДЕФЕКТНЫЙ АКТ']); ws.mergeCells('A1:E1');
    ws.addRow(['№ п/п', 'Наименование работ', 'Ед. изм.', 'Количество']); ws.addRow([null, null, null, 'всего', 'в т.ч. 1 этаж']);
    ws.mergeCells('A2:A3'); ws.mergeCells('B2:B3'); ws.mergeCells('C2:C3'); ws.mergeCells('D2:E2');
    ws.addRow(['Кровля']); ws.mergeCells('A4:E4');
    ws.addRow([1, 'Разборка стяжки', 'м2', { formula: '2.5*4', result: 10 }, 5]);
    ws.addRow([2, 'Устройство стяжки', 'м2', { formula: '12*0.6' }]);
    ws.addRow([3, 'Монтаж воронок', 'шт', { formula: 'SUM(D5:D6)' }]);
    ws.addRow([4, 'Окраска труб', '100 м2', '0,125']);
    wb.addWorksheet('eski', { state: 'hidden' }).addRow(['черновик']);
    const n = await royxatFayldan({ name: 'акт.xlsx', bytes: buf(new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer)) });
    expect(n.xato).toBeNull();
    expect(ish(n)).toEqual([['1', 'Кровля', 'Разборка стяжки', 'м2', '10'], ['2', 'Кровля', 'Устройство стяжки', 'м2', '7.2'], ['3', 'Кровля', 'Монтаж воронок', 'шт', null], ['4', 'Кровля', 'Окраска труб', '100 м2', '0.125']]);
    expect(n.ishlar[2].ogoh).toEqual(['HAJM_NOANIQ']);
    expect(n.ishlar[0].manba).toEqual({ fayl: 'акт.xlsx', tur: 'excel', varaq: 'Акт', qator: 5 });
    expect(n.otkazilgan.at(-1)).toMatchObject({ matn: 'eski', sabab: 'YASHIRIN', manba: { varaq: 'eski' } });
  });
  it('xlsx: yashirilgan qator va ustun hisobga kirmaydi, lekin ko‘rinib turadi', async () => {
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Акт');
    ws.addRow(['№', 'Наименование работ', 'Ед. изм.', 'Старое кол-во', 'Количество']);
    ws.addRow([1, 'Разборка стяжки', 'м2', 99, 10]); ws.addRow([2, 'Устройство стяжки', 'м2', 98, 20]); ws.addRow([3, 'Монтаж воронок', 'шт', 97, 3]);
    ws.getRow(3).hidden = true; ws.getColumn(4).hidden = true;
    const n = await royxatFayldan({ name: 'акт.xlsx', bytes: buf(new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer)) });
    expect(n.ishlar.map(i => [i.nom, i.hajm, i.manba.qator])).toEqual([['Разборка стяжки', '10', 2], ['Монтаж воронок', '3', 4]]);
    const y = n.otkazilgan.filter(o => o.sabab === 'YASHIRIN');
    expect(y).toHaveLength(2);
    expect(y.find(o => o.manba.qator === 3)!.matn).toContain('Устройство стяжки');
    expect(y.find(o => o.manba.qator === 1)!.matn).toContain('D');
  });
  it('docx: jadval, birlashgan katak, jadvallar orasidagi bo‘lim, davom jadvali', async () => {
    const n = await royxatFayldan({ name: 'акт.docx', bytes: docx([p('ДЕФЕКТНЫЙ АКТ'), p('на ремонт условного здания'),
      '<w:tbl>', tr(tc('№'), tc('Наименование работ'), tc(['Ед.', 'изм.']), tc('Кол-во')), tr(tc('Раздел 1. Полы', 4)), tr(tc('1'), tc(['Устройство стяжки', 'толщиной 50 мм']), tc('м²'), tc('14,4')), tr(tc('2'), tc('Плитка &lt;30х30&gt; &amp; затирка'), tc('м2'), tc('8')), '</w:tbl>',
      p('Кровля'), '<w:tbl>', tr(tc('3'), tc('Монтаж кровли'), tc('м2'), tc('120')), '</w:tbl>', p('Составил: ____________')].join('')) });
    expect(ish(n)).toEqual([['1', 'Раздел 1. Полы', 'Устройство стяжки толщиной 50 мм', 'м²', '14.4'], ['2', 'Раздел 1. Полы', 'Плитка <30х30> & затирка', 'м2', '8'], ['3', 'Кровля', 'Монтаж кровли', 'м2', '120']]);
    expect(n.otkazilgan.map(o => o.sabab)).toEqual(['IZOH', 'IZOH', 'SARLAVHA', 'SARLAVHA', 'SARLAVHA', 'IZOH']);
  });
  it('docx: jadvalsiz ro‘yxat', async () => {
    expect(ish(await royxatFayldan({ name: 'a.docx', bytes: docx(p('1. Pol quyish - 12 kub') + p('2. Devor suvash - 45,5 m2')) }))).toEqual([['1', '', 'Pol quyish', 'kub', '12'], ['2', '', 'Devor suvash', 'm2', '45.5']]);
  });
  it('pdf: matn va skan', async () => {
    const b = strToU8('%PDF-1.7 namuna');
    const { items, kut } = yasa({ va: 'orta', raqamYuqorida: false, pad: 4, lead: 1.2, h: 9, sarlavha: 1, bolim: true, takror: false, siljish: 1 }, 77);
    pdf.pdfdanMatn.mockResolvedValueOnce({ items, sahifalar: 2 });
    expect(ish(await royxatFayldan({ name: 'a.pdf', bytes: buf(b) }))).toEqual(kut);
    pdf.pdfdanMatn.mockResolvedValueOnce({ items: [], sahifalar: 2 });
    expect((await royxatFayldan({ name: 'a.pdf', bytes: buf(b) })).xato).toBe('MATN_QATLAMI_YOQ');
    pdf.pdfdanMatn.mockRejectedValueOnce(new Error('InvalidPDF'));
    expect((await royxatFayldan({ name: 'a.pdf', bytes: buf(b) })).xato).toBe('FAYL_BUZUQ');
  });
  it('File obyekti va matn fayli (cp1251)', async () => {
    expect(ish(await royxatFayldan(new File(['1. Pol quyish - 12 kub'], 'a.txt')))).toEqual([['1', '', 'Pol quyish', 'kub', '12']]);
    const cp = Uint8Array.from('Стяжка;м2;5\nПлитка;м2;6', c => { const k = c.charCodeAt(0); return k > 0x400 ? k - 0x350 : k; });
    expect(ish(await royxatFayldan({ name: 'a.csv', bytes: buf(cp) }))).toEqual([[null, '', 'Стяжка', 'м2', '5'], [null, '', 'Плитка', 'м2', '6']]);
  });
  it('rad etiladigan fayllar', async () => {
    const x = async (name: string, b: Uint8Array) => (await royxatFayldan({ name, bytes: buf(b) })).xato;
    expect(await x('a.doc', Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0))).toBe('FAYL_TURI');
    expect(await x('a.jpg', Uint8Array.of(0xff, 0xd8, 0xff))).toBe('FAYL_TURI');
    expect(await x('a.xlsx', strToU8('salom'))).toBe('FAYL_BUZUQ');
    expect(await x('a.docx', Uint8Array.of(0x50, 0x4b, 3, 4, 0, 0))).toBe('FAYL_BUZUQ');
    expect(await x('a.pdf', new Uint8Array())).toBe('FAYL_BUZUQ');
    expect(await x('a.xlsx', new Uint8Array(MAX_FAYL + 1))).toBe('FAYL_KATTA');
  });
});
