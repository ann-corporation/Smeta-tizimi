import { readFileSync } from 'node:fs';
const j = JSON.parse(readFileSync(`${process.env.YUR}/${process.argv[2]}.json`)); const rad = {};
for (const [y, x] of Object.entries(j.sahifalar)) { if (x.rad) { (rad[x.matn.replace(/\s+/g, ' ').slice(0, 400)] ??= []).push(y.replace('/admin/', '')); continue; } console.log('=== ' + y + '\n' + x.matn.replace(/\n/g, ' ¦ ').slice(0, 2600)); }
for (const [m, y] of Object.entries(rad)) console.log('### RAD (' + y.length + ') ' + m + '\n   ' + y.join(' '));
