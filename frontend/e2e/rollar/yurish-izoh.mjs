// Matnni GitHub ish izohlariga (annotation) bo'lib chiqaradi: har qadamda 10 tadan, har biri 60 KB gacha.
import { readFileSync } from 'node:fs';
const [f, nom, tur = 'notice'] = process.argv.slice(2); const t = readFileSync(f, 'utf8'); const b = []; let x = '';
for (const q of t.split('\n')) { if (Buffer.byteLength(x + q) > 58000) { b.push(x); x = ''; } x += q.slice(0, 6000) + '\n'; } b.push(x);
b.slice(0, 10).forEach((m, i) => console.log(`::${tur} title=${nom}-${String(i).padStart(2, '0')}::` + m.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')));
