// Bir martalik: egasining namuna aktidan (Google Sheets eksporti) toza bir varaqli shablon xlsx yasaydi.
// Ishlatish: node aosr-shablon-qur.mjs <kirish.xlsx> <chiqish.xlsx>
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import fs from 'node:fs';
const [kir, chiq] = process.argv.slice(2);
const z0 = unzipSync(new Uint8Array(fs.readFileSync(kir)));
const z = Object.fromEntries(Object.entries(z0).map(([k, v]) => [k.replace(/\\/g, '/'), v]));
const shYol = Object.keys(z).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k));
const relYol = Object.keys(z).find((k) => /^xl\/worksheets\/_rels\/sheet\d+\.xml\.rels$/.test(k));
let sh = strFromU8(z[shYol]);
const sst = strFromU8(z['xl/sharedStrings.xml']);
const si = [...sst.matchAll(/<si>[\s\S]*?<\/si>|<si\/>/g)].map((m) => m[0]);
const ishlatilgan = new Map();
sh = sh.replace(/(<c [^>]*?)t="s"([^>]*>)<v>(\d+)<\/v>/g, (_, a, b, i) => {
  if (!ishlatilgan.has(i)) ishlatilgan.set(i, ishlatilgan.size);
  return `${a}t="s"${b}<v>${ishlatilgan.get(i)}</v>`;
});
const yangi = [...ishlatilgan.keys()].map((i) => si[Number(i)]);
const sstYangi = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${yangi.length}" uniqueCount="${yangi.length}">${yangi.join('')}</sst>`;
const out = { ...z };
delete out[shYol]; delete out[relYol];
out['xl/worksheets/sheet1.xml'] = strToU8(sh);
out['xl/worksheets/_rels/sheet1.xml.rels'] = z[relYol];
out['xl/sharedStrings.xml'] = strToU8(sstYangi);
let wb = strFromU8(z['xl/workbook.xml']).replace(/<sheet [^>]*name="[^"]*"/, (m) => m.replace(/name="[^"]*"/, 'name="АКТ"'));
out['xl/workbook.xml'] = strToU8(wb);
let rels = strFromU8(z['xl/_rels/workbook.xml.rels']).replace(/worksheets\/sheet\d+\.xml/, 'worksheets/sheet1.xml');
out['xl/_rels/workbook.xml.rels'] = strToU8(rels);
let ct = strFromU8(z['[Content_Types].xml']).replace(/\/xl\/worksheets\/sheet\d+\.xml/, '/xl/worksheets/sheet1.xml');
out['[Content_Types].xml'] = strToU8(ct);
fs.writeFileSync(chiq, zipSync(out, { level: 9 }));
console.log(chiq, fs.statSync(chiq).size, 'bayt; satrlar', yangi.length);

