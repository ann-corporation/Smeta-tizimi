// 20270303150100_t2_f2_muzlatish_v1: prod tuzilmasi ustida qo'llanadi, takror qo'llansa o'zgarmaydi, acceptance yashil, rollback AYNAN eski ta'riflar va eski yozuvlar.
// Yuritish: PGLITE_DIR=<@electric-sql/pglite> node supabase/tests/f2-muzlatish-pglite.mjs   (xatti-harakat va summalar: rollar/f2-muzlatish.mjs)
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { bazaQur, kutayotganmi } from './lib/quruvchi-bootstrap.mjs';
import { fayllar } from './lib/migratsiya-yuklash.mjs';

const D = process.env.PGLITE_DIR; if (!D) throw new Error('PGLITE_DIR kerak');
const { PGlite } = await import(pathToFileURL(`${D}/dist/index.js`)); const { pg_trgm } = await import(pathToFileURL(`${D}/dist/contrib/pg_trgm.js`));
const NOM = '20270303150100_t2_f2_muzlatish_v1', o = (q) => readFileSync(new URL(`../migrations/${NOM}${q}.sql`, import.meta.url), 'utf8');
const FN = ['_t2_akt_reestr_avto_trg_v1', 't2_akt_podval_yoz_v1', 't2_akt_podval_nomzod_v1', '_t2_moslash_hisob_v1', 't2_akt_podval_hujjat_yangila_trg', '_t2_nashr_manba_holat_v1', '_t2_nashr_manba_holat_v2', 't2_moliya_tahlil_v1', 't2_pul_tahlil_v1'];
let xato = 0; const ok = (nom, s, izoh = '') => { if (!s) xato++; console.log(`${s ? 'PASS' : 'FAIL'} ${nom}${s ? '' : ' ' + izoh}`); };
const { db } = await bazaQur(PGlite, { rejim: 'prod', ext: { pg_trgm } }); const q = async (s, p) => (await db.query(s, p)).rows;
for (const f of fayllar.filter((x) => kutayotganmi(x) && x < NOM)) { await db.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')); await db.exec('reset role; set search_path = public'); }
const rasm = async () => JSON.stringify([await q(`select oid::regprocedure::text f, pg_get_functiondef(oid) d, proacl::text a from pg_proc where pronamespace = 'public'::regnamespace and (proname = any($1) or prosrc ~ 'muzlat|qabul_himoya' or proname ~ 'muzlat|qabul_himoya|ustama_aktlar') order by 1`, [FN]),
  await q(`select tgname, pg_get_triggerdef(oid) d from pg_trigger where not tgisinternal and tgrelid in ('t2_qator'::regclass, 't2_svod_yaxlit'::regclass) order by 1`)]);
const podval = () => q(`select akt_id::int a, blok b, manba m, nk->>'РИСК' r, tekshiruv t from t2_akt_podval order by 1, 2`);

// Uydirma: ikki kompaniya. 1 da smeta podvali yo'q, ikkita tasdiqlangan F-2 (biri storno), bitta qoralama; 2 da qo'lda yozilgan podvalli F-2.
await db.exec(`set session_replication_role = replica;
insert into t2_kompaniya(id, kod, nom) values (901, 'sinov-1', 'Sinov 1'), (902, 'sinov-2', 'Sinov 2');
insert into t2_obyekt(id, kompaniya_id, nom) values (911, 901, 'A'), (912, 902, 'B');
insert into t2_qator(id, obyekt_id, kompaniya_id, tur, kat, nom, birlik, hajm, narx, summa, versiya_holat) values (921, 911, 901, 'rs', 'МАТ', 'Beton', 'm3', 10, 1000.37, 10003.70, 'faol'), (922, 912, 902, 'rs', 'МАТ', 'Beton', 'm3', 10, 1000, 10000, 'faol');
insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status) values (931, 911, 901, 'f2', '1', '2026-01-01', 'tasdiqlangan', 'approved'), (932, 911, 901, 'f2', '2', '2026-02-01', 'tasdiqlangan', 'approved'),
  (933, 911, 901, 'f2', '3', '2026-03-01', 'qoralama', 'draft'), (934, 912, 902, 'f2', '1', '2026-01-01', 'tasdiqlangan', 'approved'), (935, 911, 901, 'f2', '0', '2026-01-01', 'bekor', 'cancelled');
insert into t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, certified_quantity, certified_unit_price, certified_amount, raw_snapshot) values (931, 921, 911, 901, 3, 1000.37, 3, 1000.37, 3001.11, null),
  (932, 921, 911, 901, 5, 1000.37, 5, 1000.37, 5001.85, null), (932, 921, 911, 901, -1, 1000.37, -1, 1000.37, -1000.37, '{"stornoOf": 931}'), (933, 921, 911, 901, 1, 1000.37, 1, 1000.37, 1000.37, null), (934, 922, 912, 902, 1, 1000, 1, 1000, 1000, null);
insert into t2_akt_podval(akt_id, blok, kompaniya_id, obyekt_id, manba, nk, nds_foiz) values (934, '', 902, 912, 'import', '{"НДС": 12, "РИСК": 3}', 12);
set session_replication_role = origin;`);
const jami = async () => { const r = []; for (const [a, ob] of [[931, 911], [932, 911], [933, 911], [934, 912]]) r.push((await q(`select paket->>'ustamali' u, paket->>'qqs_bilan' b from _t2_summa_paket_v1(array[$1]::bigint[], 'aktlar', array[$2]::bigint[])`, [ob, a]))[0]); return JSON.stringify(r); };
const [eski, pEski, jEski] = [await rasm(), JSON.stringify(await podval()), await jami()];

let xabar = ''; await db.exec(o(''), { onNotice: (n) => { if (/F2_MUZLATISH/.test(n.message)) xabar = n.message; } }); const yangi = await rasm(); ok("qo'llandi va funksiyalar o'zgardi", yangi !== eski);
const jYangi = JSON.parse(await jami()), jOld = JSON.parse(jEski), farq = (a, b) => Math.round(Math.abs(Number(a.b) - Number(b.b)) * 100);
ok("F-2 summalari tiyinigacha o'sha; o'z qatori va storno aralash aktda ko'pi bilan 2 tiyin (ikki qism alohida yaxlitlanadi)", [0, 2, 3].every((i) => farq(jYangi[i], jOld[i]) === 0) && farq(jYangi[1], jOld[1]) === 2, JSON.stringify([jOld, jYangi]));
ok("tiyin farqi jim emas: migratsiya xabarida ikkala raqami bilan aytiladi", /"yaxlitlash": \[\{"keyin": 5676\.6\d, "oldin": 5676\.64, "akt_id": 932\}\]/.test(xabar) && /"farqli": \[\]/.test(xabar)
  && (await q(`select count(*)::int n from t2_audit_log where amal_turi = 'f2_muzlatish' and kompaniya_id = 901`))[0].n === 1, xabar);
const p = await podval(); ok("faqat tasdiqlangan va yozuvsiz F-2 muzladi: 931, 932 (o'zi + storno bloki)", JSON.stringify(p.map((x) => [x.a, x.b, x.m])) === JSON.stringify([[931, '', 'smeta'], [932, '', 'smeta'], [932, '931', 'storno'], [934, '', 'import']]), JSON.stringify(p));
ok("qo'lda/hujjatdan yozilgan podvalga tegilmadi", JSON.stringify(p.filter((x) => x.a === 934)) === pEski.replace(/^\[|\]$/g, (m) => m));
const acc = await q(o('.acceptance')); ok(`acceptance (${acc.length} qator)`, acc.length === FN.length + 3 && acc.every((x) => x.ok), JSON.stringify(acc.filter((x) => !x.ok)));
await db.exec(`insert into t2_nakrutka_koef(kompaniya_id, koef_kod, qiymat) values (901, 'РИСК', 5)`); const j2 = JSON.parse(await jami()), j1 = jYangi;
ok("foiz o'zgardi: tasdiqlanganlar joyida, qoralama o'zgardi", JSON.stringify([j2[0], j2[1], j2[3]]) === JSON.stringify([j1[0], j1[1], j1[3]]) && j2[2].b !== j1[2].b, JSON.stringify([j1, j2]));
await db.exec(o('')); ok("takror qo'llash hech narsani o'zgartirmaydi", (await rasm()) === yangi && JSON.stringify(await podval()) === JSON.stringify(p));
await db.exec(`delete from t2_nakrutka_koef where kompaniya_id = 901`);
await db.exec(o('.rollback')); ok("rollback: ta'riflar va yozuvlar aynan eski, summalar ham", (await rasm()) === eski && JSON.stringify(await podval()) === pEski && (await jami()) === jEski);
await db.exec(o('.rollback')); ok('takror rollback xavfsiz', (await rasm()) === eski);
console.log(xato ? `\n${xato} ta xato` : '\nHammasi joyida'); process.exit(xato ? 1 : 0);
