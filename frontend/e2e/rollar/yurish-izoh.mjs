// Matnni GitHub ish izohlariga (annotation, 4 KB gacha) bo'lib chiqaradi: qadamda 10 notice + 10 warning. node yurish-izoh.mjs <fayl> <nom> <qadam 0..>
import { readFileSync } from 'node:fs';
const [f, nom, q = '0'] = process.argv.slice(2); const b = []; let x = '';
for (const s of readFileSync(f, 'utf8').split('\n')) for (let i = 0; i === 0 || i < s.length; i += 1200) { const p = s.slice(i, i + 1200) + '\n'; if (Buffer.byteLength(x + p) > 3900) { b.push(x); x = ''; } x += p; } b.push(x);
const k = Number(q) * 20; b.slice(k, k + 20).forEach((m, i) => console.log(`::${i < 10 ? 'notice' : 'warning'} title=${nom}-${String(k + i).padStart(3, '0')}::` + m.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')));
console.log('bolak', b.length);
