/** AOSR ilovasi: «Сертификат / паспорт №» ustunlari kirish nazoratidan to'ladi. Sintetik ma'lumot. */
import { expect, it } from 'vitest';
import { aosrIlovaExcel, type AosrKirish } from './aosr-export';
import { labIlovaQur } from './aosr-ilova';
import type { NazoratYozuv } from './quruvchi/sifat';

it('armatura va material jadvali: raqam, sana, kim bergan; hujjatsiz material katagi bo‘sh', async () => {
  const nazorat = [{ id: 1, holat: 'faol', natija: 'qabul', nomi: 'Арматура А500', qatorId: 20, sertifikatTuri: 'sertifikat', sertifikatRaqam: '55', sertifikatSana: '2026-05-01', sertifikatBergan: 'Sinov zavodi' }] as unknown as NazoratYozuv[];
  const lab = labIlovaQur({ ish_nomi: 'Армирование плиты', ish_tavsifi: null, materiallar: 'Арматура А500 — 1,2 т; Проволока — 5 кг' }, [], { qatorlar: [{ qator_id: 20, nom: 'Арматура А500' }], nazorat, ishOf: () => 10 });
  const b = await aosrIlovaExcel({ tur: 'aosr', raqam: '1', komissiya: [], ilova: { hajm: [], lab } } as unknown as AosrKirish);
  const ExcelJS = (await import('exceljs')).default; const wb = new ExcelJS.Workbook(); await wb.xlsx.load(b!.slice().buffer as ArrayBuffer);
  const satr: string[] = []; wb.worksheets[0].eachRow((r) => satr.push([1, 2, 3, 4, 5].map((i) => String(r.getCell(i).value ?? '')).join('|')));
  expect(satr).toContain('1|Арматура А500 — 1,2 т|55|01.05.2026|Sinov zavodi');
  expect(satr).toContain('2|Проволока — 5 кг|||');
  expect(satr.some((s) => /^\d+\|Диаметры\|.*\|55 \/ 01\.05\.2026\|$/.test(s))).toBe(true);
  expect(satr.some((s) => s.endsWith('|Кем выдан'))).toBe(true);
}, 60_000);
