#!/usr/bin/env node
// namuna-smeta.xlsx ni smeta.mjs dagi SUN'IY ma'lumotdan qayta yasaydi: node ops/qollanma/namuna/yasash.mjs
// Format — LRV_PLUS (ТИП ustuni: rz / bl / rs / mat), import ekrani to'g'ridan-to'g'ri o'qiydi.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { OBYEKT_NOMI, qatorlar } from './smeta.mjs';

const require = createRequire(new URL('../../../frontend/package.json', import.meta.url));
const ExcelJS = require('exceljs');

const Q = qatorlar();
const jami = Math.round(Q.reduce((s, q) => s + (q.summa ?? 0), 0) * 100) / 100;
const wb = new ExcelJS.Workbook();
wb.creator = 'QURAI namuna';
wb.created = wb.modified = new Date(Date.UTC(2026, 0, 1));
const ws = wb.addWorksheet('LRV');
ws.columns = [6, 16, 62, 10, 12, 12, 14, 16, 6].map((width) => ({ width }));
ws.addRow([`НАИМЕНОВАНИЕ ОБЪЕКТА: ${OBYEKT_NOMI}`]);
ws.addRow(['ЛОКАЛЬНАЯ РЕСУРСНАЯ ВЕДОМОСТЬ № 01 (намуна, сунъий маълумот)']);
ws.addRow(['№№', 'ОБОСНОВАНИЕ', 'НАИМЕНОВАНИЕ РАБОТ И РЕСУРСОВ', 'ЕД.ИЗМ', 'КОЛ-ВО', null, 'ЦЕНА', 'СУММА', 'ТИП']);
ws.addRow([null, null, null, null, 'НА ЕДИНИЦУ', 'ПО ПРОЕКТУ']);
ws.addRow([1, 2, 3, 4, 5, 6, 7, 8, 9]);
let ish = 0, res = 0;
for (const q of Q) {
  if (q.tur === 'rz') ws.addRow([q.nom, 0, q.nom.replace('РАЗДЕЛ: ', ''), null, 0, 0, 0, 0, 'rz']);
  else if (q.tur === 'bl') { ish += 1; res = 0; ws.addRow([ish, q.kod, q.nom, q.birlik, q.hajm, q.hajm, 0, 0, 'bl']); }
  else { res += 1; ws.addRow([`${ish}.${res}`, q.kod, q.nom, q.birlik, q.norma, q.hajm, q.narx, q.summa, q.tur]); }
}
ws.addRow(['ИТОГО ПРЯМЫЕ ЗАТРАТЫ', null, null, null, null, null, null, jami, null]);
await wb.xlsx.writeFile(fileURLToPath(new URL('./namuna-smeta.xlsx', import.meta.url)));
console.log('namuna-smeta.xlsx:', ish, 'ish,', Q.filter((q) => q.tur === 'rs' || q.tur === 'mat').length, 'resurs');
