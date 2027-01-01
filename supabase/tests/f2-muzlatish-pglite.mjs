// 20270303150100_t2_f2_muzlatish_v1: prod tuzilmasi ustida qo'llanadi, takror qo'llansa o'zgarmaydi, acceptance yashil, rollback AYNAN eski ta'riflar va eski yozuvlar.
// Yuritish: PGLITE_DIR=<@electric-sql/pglite> node supabase/tests/f2-muzlatish-pglite.mjs   (xatti-harakat va summalar: rollar/f2-muzlatish.mjs)
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { bazaQur, kutayotganmi } from './lib/quruvchi-bootstrap.mjs';
import { fayllar } from './lib/migratsiya-yuklash.mjs';

const D = process.env.PGLITE_DIR; if (!D) throw new Error('PGLITE_DIR kerak');
const { PGlite } = await import(pathToFileURL(`${D}/dist/index.js`)); const { pg_trgm } = await import(pathToFileURL(`${D}/dist/contrib/pg_trgm.js`));
const NOM = '20270303150100_t2_f2_muzlatish_v1', o = (q) => readFileSync(new URL(`../migrations/${NOM}${q}.sql`, import.meta.url), 'utf8');
const FN = ['_t2_akt_reestr_avto_trg_v1', 't2_akt_podval_yoz_v1', 't2_akt_podval_nomzod_v1', '_t2_moslash_hisob_v1', 't2_akt_podval_hujjat_yangila_trg', '_t2_nashr_manba_holat_v1', '_t2_nashr_manba_holat_v2', 't2_moliya_tahlil_v1', 't2_pul_tahlil_v1', '_t2_f2_storno_qatormi', '_t2_f2_storno_qator_xato'];
let xato = 0; const ok = (nom, s, izoh = '') => { if (!s) xato++; console.log(`${s ? 'PASS' : 'FAIL'} ${nom}${s ? '' : ' ' + izoh}`); };
const { db } = await bazaQur(PGlite, { rejim: 'prod', ext: { pg_trgm } }); const q = async (s, p) => (await db.query(s, p)).rows;
for (const f of fayllar.filter((x) => kutayotganmi(x) && x < NOM)) { await db.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')); await db.exec('reset role; set search_path = public'); }
const rasm = async () => JSON.stringify([await q(`select oid::regprocedure::text f, pg_get_functiondef(oid) d, proacl::text a from pg_proc where oid = to_regprocedure('snapshot.qaytar(bigint,text,text)') or pronamespace = 'public'::regnamespace and (proname = any($1) or prosrc ~ 'muzlat|qabul_himoya' or proname ~ 'muzla|qabul_himoya|ustama_aktlar|f2_himoyada|foiz_farqli|eskirt') order by 1`, [FN]),
  await q(`select tgname, pg_get_triggerdef(oid) d from pg_trigger where not tgisinternal and tgrelid in ('t2_qator'::regclass, 't2_svod_yaxlit'::regclass, 't2_tomon_taqdim'::regclass) order by 1`)]);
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
// 3-kompaniya: F-2 reestri. Har aktning hozirgi QQS bilan jamisi bir xil (qator 1 x 1 000 000); reestrda: qo'lda aynan / qo'lda 900 so'm farq / qo'lda katta farq / faqat QQS siz, katta farq / yozuvsiz / katta farqlining stornosi / bekor yozuv.
await db.exec(`set session_replication_role = replica;
insert into t2_kompaniya(id, kod, nom) values (903, 'sinov-3', 'Sinov 3'); insert into t2_obyekt(id, kompaniya_id, nom) values (913, 903, 'R'); insert into t2_shartnoma(id, kompaniya_id, raqam) values (943, 903, 'R-1');
insert into t2_qator(id, obyekt_id, kompaniya_id, tur, kat, nom, birlik, hajm, narx, summa, versiya_holat) values (923, 913, 903, 'rs', 'МАТ', 'Beton', 'm3', 100, 1000000, 100000000, 'faol');
insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status) select 950 + g, 913, 903, 'f2', 'R' || g, date '2026-01-01' + make_interval(months => g), 'tasdiqlangan', 'approved' from generate_series(1, 7) g;
insert into t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, certified_quantity, certified_unit_price, certified_amount, raw_snapshot) select 950 + g, 923, 913, 903, s, 1000000, s, 1000000, s * 1000000, case when g = 6 then '{"stornoOf": 953}'::jsonb end from (select g, case when g = 6 then -1 else 1 end s from generate_series(1, 7) g) x;
set session_replication_role = origin;`);
const birQ = (await q(`select (paket->>'qqs_bilan')::numeric b, (paket->>'ustamali')::numeric u from _t2_summa_paket_v1(array[913]::bigint[], 'aktlar', array[951]::bigint[])`))[0];
await db.query(`insert into t2_f2_reestr_jami(kompaniya_id, shartnoma_id, akt_id, raqam, oy, qqssiz, qqs_bilan, holat, kim) select 903, 943, a, a::text, '2026-01-01', u, b, h, k from (values
  (951::bigint, null::numeric, $1::numeric, 'faol', 'pto'), (952, null, $1::numeric - 900, 'faol', 'pto'), (953, null, $1::numeric + 380000, 'faol', 'pto'), (954, $2::numeric - 5000, null, 'faol', null), (957, null, 1, 'bekor', 'pto')) v(a, u, b, h, k)`, [birQ.b, birQ.u]);
const jami = async () => { const r = []; for (const [a, ob] of [[931, 911], [932, 911], [933, 911], [934, 912]]) r.push((await q(`select paket->>'ustamali' u, paket->>'qqs_bilan' b from _t2_summa_paket_v1(array[$1]::bigint[], 'aktlar', array[$2]::bigint[])`, [ob, a]))[0]); return JSON.stringify(r); };
const [eski, pEski, jEski] = [await rasm(), JSON.stringify(await podval()), await jami()];

let xabar = ''; await db.exec(o(''), { onNotice: (n) => { if (/F2_MUZLATISH/.test(n.message)) xabar = n.message; } }); const yangi = await rasm(); ok("qo'llandi va funksiyalar o'zgardi", yangi !== eski);
const jYangi = JSON.parse(await jami()), jOld = JSON.parse(jEski), farq = (a, b) => Math.round(Math.abs(Number(a.b) - Number(b.b)) * 100);
ok("F-2 summalari tiyinigacha o'sha; o'z qatori va storno aralash aktda ko'pi bilan 2 tiyin (ikki qism alohida yaxlitlanadi)", [0, 2, 3].every((i) => farq(jYangi[i], jOld[i]) === 0) && farq(jYangi[1], jOld[1]) === 2, JSON.stringify([jOld, jYangi]));
ok("tiyin farqi jim emas: migratsiya xabarida ikkala raqami bilan aytiladi", /"yaxlitlash": \[\{"keyin": 5676\.6\d, "oldin": 5676\.64, "akt_id": 932\}\]/.test(xabar) && /"farqli": \[\]/.test(xabar)
  && (await q(`select count(*)::int n from t2_audit_log where amal_turi = 'f2_muzlatish' and kompaniya_id = 901`))[0].n === 1, xabar);
const X = JSON.parse(xabar.replace(/^.*?F2_MUZLATISH: /s, '')), idlar = (l) => l.map((x) => x.akt_id).join(), r3 = (l, id) => l.find((x) => x.akt_id === id) ?? {}, uch = (await q(`select akt_id::int a from t2_akt_podval where kompaniya_id = 903 order by 1`)).map((x) => x.a).join();
ok("reestrdagi raqami 1000 so'mdan ortiq farqli akt (qo'lda kiritilgani ham) muzlamadi, ikkala raqami bilan aytildi", idlar(X.reestr_farq) === '953,954' && r3(X.reestr_farq, 953).qolda === true && Number(r3(X.reestr_farq, 953).hozir) === Number(birQ.b) && Number(r3(X.reestr_farq, 953).reestrda) === Number(birQ.b) + 380000 && r3(X.reestr_farq, 954).qqs_bilan === false, xabar);
ok('uning stornosi ham birga kutadi', idlar(X.manba_kutilmoqda) === '956', xabar); ok("aynan, 900 so'm farqli va yozuvsiz (bekor yozuvli ham) aktlar muzladi", uch === '951,952,955,957' && idlar(X.siljigan) === '952' && idlar(X.reestrsiz) === '931,932,955,957', `${uch} ${xabar}`);
const p = (await podval()).filter((x) => x.a < 950); ok("faqat tasdiqlangan va yozuvsiz F-2 muzladi: 931, 932 (o'zi + storno bloki)", JSON.stringify(p.map((x) => [x.a, x.b, x.m])) === JSON.stringify([[931, '', 'smeta'], [932, '', 'smeta'], [932, '931', 'storno'], [934, '', 'import']]), JSON.stringify(p));
ok("qo'lda/hujjatdan yozilgan podvalga tegilmadi", JSON.stringify(p.filter((x) => x.a === 934)) === pEski.replace(/^\[|\]$/g, (m) => m));
const acc = await q(o('.acceptance')); ok(`acceptance (${acc.length} qator), egasini kutayotgani: 3`, acc.length === FN.length + 5 && acc.every((x) => x.ok) && acc.find((x) => /kutadi/.test(x.nom)).tekshirilgan === 3, JSON.stringify(acc.filter((x) => !x.ok)));
await db.exec(`insert into t2_nakrutka_koef(kompaniya_id, koef_kod, qiymat) values (901, 'РИСК', 5)`); const j2 = JSON.parse(await jami()), j1 = jYangi;
ok("foiz o'zgardi: tasdiqlanganlar joyida, qoralama o'zgardi", JSON.stringify([j2[0], j2[1], j2[3]]) === JSON.stringify([j1[0], j1[1], j1[3]]) && j2[2].b !== j1[2].b, JSON.stringify([j1, j2]));
await db.exec(o('')); ok("takror qo'llash hech narsani o'zgartirmaydi", (await rasm()) === yangi && JSON.stringify((await podval()).filter((x) => x.a < 950)) === JSON.stringify(p));
await db.exec(`select _t2_f2_muzlat_toldir_v1(903, array[953, 954])`); ok("egasi tasdiqlagach ular ham, stornosi ham muzladi", (await q(`select count(distinct akt_id)::int n from t2_akt_podval where kompaniya_id = 903`))[0].n === 7);
await db.exec(`delete from t2_nakrutka_koef where kompaniya_id = 901`);
await db.exec(o('.rollback')); ok("rollback: ta'riflar va yozuvlar aynan eski, summalar ham", (await rasm()) === eski && JSON.stringify(await podval()) === pEski && (await jami()) === jEski);
await db.exec(o('.rollback')); ok('takror rollback xavfsiz', (await rasm()) === eski);
console.log(xato ? `\n${xato} ta xato` : '\nHammasi joyida'); process.exit(xato ? 1 : 0);
