// 20270303150400_t2_f2_qator_farq_ogoh_v1: F-2 qatorida summa hajm x narxga teng bo'lmasa ogohlantirish. Ekran qoidasi (frontend/src/lib/f2-summa-farq.test.ts) bilan bir xil raqamlar.
// Yuritish: PGLITE_DIR=<@electric-sql/pglite> node supabase/tests/f2-qator-farq-pglite.mjs   (shlyuz orqali: rollar/f2-brauzer-belgi.mjs)
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { bazaQur, kutayotganmi } from './lib/quruvchi-bootstrap.mjs';
import { fayllar } from './lib/migratsiya-yuklash.mjs';

const D = process.env.PGLITE_DIR; if (!D) throw new Error('PGLITE_DIR kerak');
const { PGlite } = await import(pathToFileURL(`${D}/dist/index.js`)); const { pg_trgm } = await import(pathToFileURL(`${D}/dist/contrib/pg_trgm.js`));
const NOM = '20270303150400_t2_f2_qator_farq_ogoh_v1', o = (q) => readFileSync(new URL(`../migrations/${NOM}${q}.sql`, import.meta.url), 'utf8');
let xato = 0; const ok = (nom, s, izoh = '') => { if (!s) xato++; console.log(`${s ? 'PASS' : 'FAIL'} ${nom}${s ? '' : ' ' + izoh}`); };
const { db } = await bazaQur(PGlite, { rejim: 'prod', ext: { pg_trgm } }); const q = async (s, p) => (await db.query(s, p)).rows;
const kut = fayllar.filter(kutayotganmi), yurit = async (f) => { await db.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')); await db.exec('reset role; set search_path = public'); };
for (const f of kut.filter((x) => x < NOM)) await yurit(f);
const rasm = async () => JSON.stringify(await q(`select p.oid::regprocedure::text f, md5(pg_get_functiondef(p.oid)) d, p.proacl::text a, obj_description(p.oid) i from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' order by 1`));
const eski = await rasm(); await db.exec(o('')); const yangi = await rasm(); await db.exec(o('')); ok("takror qo'llash hech narsani o'zgartirmaydi", (await rasm()) === yangi && yangi !== eski);
// Uydirma qatorlar: [hajm, narx, summa, stornoOf]
const Q = [[2, 500000, 1e8], [3, 33.33, 100], [1, 100, 101], [10000, 12.35, 123456], [10000, 12.35, 123449], [-2, 100, -150], [-2, 100, -1, '7'], [1, null, null]];
await db.exec(`set session_replication_role = replica; insert into t2_kompaniya(id, kod, nom) values (904, 's4', 'Sinov'); insert into t2_obyekt(id, kompaniya_id, nom) values (914, 904, 'O');
insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status) values (961, 914, 904, 'f2', '1', '2026-01-01', 'qoralama', 'draft'), (962, 914, 904, 'f2', '2', '2026-02-01', 'qoralama', 'draft');
${Q.map(([h, n, s, st], i) => `insert into t2_qator(id, obyekt_id, kompaniya_id, tur, kat, nom, birlik, versiya_holat) values (${920 + i}, 914, 904, 'mat', 'МАТ', 'Qator ${i + 1}', 'm3', 'faol'); insert into t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, certified_quantity, certified_unit_price, certified_amount, raw_snapshot) values (961, ${920 + i}, 914, 904, ${h}, ${n}, ${h}, ${n}, ${s}, ${st ? `'{"stornoOf": "${st}"}'` : 'null'});`).join('\n')}
insert into t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, certified_quantity, certified_unit_price, certified_amount) values (962, 920, 914, 904, 2, 10, 2, 10, 20); set session_replication_role = origin;`);
const farq = async (id) => (await q('select _t2_f2_qator_farq_v1($1) x', [id]))[0].x, f = (await farq(961))?.[0];
ok("yaxlitlash, storno va narxsiz qator aytilmaydi, kattasi birinchi", JSON.stringify(f?.qatorlar.map((x) => [x.qator_id, Number(x.farq)])) === '[[920,99000000],[924,-51],[925,50]]' && f.soni === 3, JSON.stringify(f));
ok('matnda ikkala raqam va farq', f.xabar.includes('«Qator 1» (№920): hujjatda 100 000 000.00, hajm x narx 1 000 000.00, farq 99 000 000.00') && f.xabar.includes('farq -51.00'), f.xabar);
ok("farqsiz F-2 da ogohlantirish yo'q", (await farq(962)) === null);
const acc = await q(o('.acceptance')); ok(`acceptance (${acc.length} qator)`, acc.length === 3 && acc.every((x) => x.ok), JSON.stringify(acc));
for (const x of kut.filter((y) => y > NOM)) await yurit(x); ok('keyingi migratsiyalardan keyin ham joyida', (await q(o('.acceptance'))).every((x) => x.ok));
await db.exec(o('.rollback')); if (!kut.some((y) => y > `${NOM}.sql`)) ok("rollback: ta'riflar aynan eski", (await rasm()) === eski); await db.exec(o('.rollback')); ok("takror rollback xavfsiz, funksiya yo'q", (await q(`select to_regprocedure('_t2_f2_qator_farq_v1(bigint)') x`))[0].x === null);
console.log(xato ? `\n${xato} ta xato` : '\nHammasi joyida'); process.exit(xato ? 1 : 0);
