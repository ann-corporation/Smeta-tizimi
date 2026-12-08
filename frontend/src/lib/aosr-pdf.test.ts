import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { aosrPdfFaylNomi, aosrPdfYasa } from './aosr-pdf';
import type { AosrKirish } from './aosr-export';

const AKT: AosrKirish = {
  raqam: '58', sana: '2025-12-14', ishNomi: 'Устройство парапета из кирпича', obyektNomi: 'Амфитеатр',
  ishTavsifi: 'Кладка парапета — 12,5 м3', materiallar: 'Кирпич М-100', boshlanishSana: '2025-12-01', tugashSana: '2025-12-10',
  komissiya: [{ rol: 'smo', fio: 'Бозоров Ш.', lavozim: 'Начальник участка' }, { rol: 'texnadzor', fio: 'Жумаев Ж.' }],
};

describe('АОСР PDF (6-ilova shakli, mavjud PDF dvigateli)', () => {
  it('fayl nomi .pdf, xlsx nomi bilan bir xil asos', () => {
    expect(aosrPdfFaylNomi('Амфитеатр', '58', '2025-12-14')).toBe('Амфитеатр_АОСР_58_2025-12-14.pdf');
    expect(aosrPdfFaylNomi('Амфитеатр', '58', null)).toBe('Амфитеатр_АОСР_58.pdf');
  });

  it('PDF yaroqli, kirill shrift joylangan; xlsx 6-ilova sarlavhasini o‘z ichiga oladi (PDF aynan shundan chiqadi)', async () => {
    const r = await aosrPdfYasa(AKT);
    expect(new TextDecoder().decode(r.pdf.slice(0, 5))).toBe('%PDF-');
    expect(r.pdf.length).toBeGreaterThan(5000);
    expect(new TextDecoder('latin1').decode(r.pdf)).toMatch(/LiberationSans/);
    expect(r.faylNomi).toMatch(/\.pdf$/);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(r.xlsx.buffer.slice(r.xlsx.byteOffset, r.xlsx.byteOffset + r.xlsx.byteLength) as ArrayBuffer);
    const matn: string[] = [];
    wb.worksheets[0].eachRow((row) => row.eachCell((c) => { if (typeof c.value === 'string') matn.push(c.value); }));
    expect(matn).toContain('АКТ ОСВИДЕТЕЛЬСТВОВАНИЯ СКРЫТЫХ РАБОТ № 58');
  });

  it('«sanasiz» PDF: nomda sana yo‘q', async () => {
    const r = await aosrPdfYasa(AKT, { sanasiz: true });
    expect(r.faylNomi).toBe('Амфитеатр_АОСР_58.pdf');
  });
});
