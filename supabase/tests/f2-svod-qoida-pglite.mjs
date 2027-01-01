// 20270303150300_t2_f2_svod_qoida_v1: avval muzlatish, keyin tuzatish. Tasdiqlangan F-2 lar tiyinigacha joyida qoladi, keyingi importlar imzolangan hujjat bilan bir xil hisoblanadi.
// Yuritish: PGLITE_DIR=<@electric-sql/pglite> node supabase/tests/f2-svod-qoida-pglite.mjs   (shlyuz orqali: rollar/f2-muzlatish.mjs)
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { bazaQur, kutayotganmi } from './lib/quruvchi-bootstrap.mjs';
import { fayllar } from './lib/migratsiya-yuklash.mjs';

const D = process.env.PGLITE_DIR; if (!D) throw new Error('PGLITE_DIR kerak');
const { PGlite } = await import(pathToFileURL(`${D}/dist/index.js`)); const { pg_trgm } = await import(pathToFileURL(`${D}/dist/contrib/pg_trgm.js`));
const NOM = '20270303150300_t2_f2_svod_qoida_v1', o = (q) => readFileSync(new URL(`../migrations/${NOM}${q}.sql`, import.meta.url), 'utf8');
let xato = 0; const ok = (nom, s, izoh = '') => { if (!s) xato++; console.log(`${s ? 'PASS' : 'FAIL'} ${nom}${s ? '' : ' ' + izoh}`); };
const { db } = await bazaQur(PGlite, { rejim: 'prod', ext: { pg_trgm } }); const q = async (s, p) => (await db.query(s, p)).rows;
const kut = fayllar.filter(kutayotganmi), yurit = async (f) => { await db.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')); await db.exec('reset role; set search_path = public'); };
for (const f of kut.filter((x) => x < NOM)) await yurit(f);
// Uydirma: 914-obyektda «svod» bo'limi (mehnat 1000, material 500) va ichida emas, alohida «ustamasiz» bo'lim (200). 915 — nazorat: xuddi shu qatorlar svod belgisisiz.
const NK = `(t2_nakrutka_default_v1() || '{"ПРОЧИЕ_ПОДРЯДЧИК": 18, "НДС": 12, "РИСК": 0}')`;
await db.exec(`set session_replication_role = replica;
insert into t2_kompaniya(id, kod, nom) values (904, 'sinov-4', 'Sinov 4'); insert into t2_obyekt(id, kompaniya_id, nom) values (914, 904, 'Svodli'), (915, 904, 'Nazorat'); insert into t2_shartnoma(id, kompaniya_id, raqam) values (944, 904, 'I-1');
insert into t2_qator(id, obyekt_id, kompaniya_id, tur, kat, nom, birlik, hajm, narx, summa, ota_id, versiya_holat) values
 (920, 914, 904, 'rz', null, 'Svod', null, null, null, null, null, 'faol'), (921, 914, 904, 'rs', 'ЧЕЛ', 'Mehnat', 'ЧЕЛ.-Ч', 100, 100, 10000, 920, 'faol'), (922, 914, 904, 'mat', 'МАТ', 'Material', 'm3', 50, 100, 5000, 920, 'faol'),
 (923, 914, 904, 'rz', null, 'Ekspert', null, null, null, null, null, 'faol'), (924, 914, 904, 'mat', 'МАТ', 'Xizmat', 'sht', 10, 200, 2000, 923, 'faol'),
 (931, 915, 904, 'rs', 'ЧЕЛ', 'Mehnat', 'ЧЕЛ.-Ч', 100, 100, 10000, null, 'faol'), (932, 915, 904, 'mat', 'МАТ', 'Material', 'm3', 50, 100, 5000, null, 'faol'), (933, 915, 904, 'rz', null, 'Ekspert', null, null, null, null, null, 'faol'), (934, 915, 904, 'mat', 'МАТ', 'Xizmat', 'sht', 10, 200, 2000, 933, 'faol');
insert into t2_svod_yaxlit(kompaniya_id, obyekt_id, qator_id, sabab, turi, faol) values (904, 914, 920, 'sinov', 'svod', true), (904, 914, 923, 'sinov', 'ustamasiz', true), (904, 915, 933, 'sinov', 'ustamasiz', true);
insert into t2_nakrutka_koef(kompaniya_id, koef_kod, qiymat) values (904, 'ПРОЧИЕ_ПОДРЯДЧИК', 18), (904, 'РИСК', 0);
set session_replication_role = origin;`);
/** Akt: mehnat 1000, material 500, xizmat 200 (ishora bilan); manba — podval manbasi (null — podvalsiz). `eski` — triggersiz (migratsiyadan oldingi yozuv). */
let oyN = 0;
const akt = async (id, { ob = 914, holat = 'tasdiqlangan', manba = 'import', ish = 1, blok = '', src = null, tek = '{}', eski = false } = {}) => {
  const b = ob === 914 ? 920 : 930, oy = new Date(Date.UTC(2026, oyN++, 1)).toISOString().slice(0, 10);
  await db.exec(`set session_replication_role = replica;
  insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status) values (${id}, ${ob}, 904, 'f2', '${id}', '${oy}', '${holat}', '${holat === 'qoralama' ? 'draft' : 'approved'}');
  insert into t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, certified_quantity, certified_unit_price, certified_amount, raw_snapshot) select ${id}, ${b} + d, ${ob}, 904, h, n, h, n, h * n, ${blok ? `'{"source": "storno", "stornoOf": "${blok}"}'::jsonb` : 'null'} from (values (1, ${10 * ish}, 100), (2, ${5 * ish}, 100), (4, ${ish}, 200)) v(d, h, n);
  set session_replication_role = origin;`);
  if (manba) { if (eski) await db.exec('set session_replication_role = replica'); await db.exec(`insert into t2_akt_podval(akt_id, blok, kompaniya_id, obyekt_id, manba, manba_akt_id, ishora, nk, nds_foiz, tekshiruv) values (${id}, '${blok}', 904, ${ob}, '${manba}', ${src ?? 'null'}, ${ish}, ${NK}, 12, '${tek}')`); await db.exec('set session_replication_role = origin'); }
};
await akt(961, { eski: true }); await akt(962, { eski: true, manba: 'storno', ish: -1, blok: '961', src: 961 }); await akt(963, { eski: true, manba: 'smeta', tek: '{"avto": "sukut", "muzlatildi": true}' }); await akt(964, { manba: null });
await akt(965, { eski: true, holat: 'qoralama' }); await akt(970, { ob: 915, eski: true });
const rasm = async () => JSON.stringify(await q(`select oid::regprocedure::text f, pg_get_functiondef(oid) d, proacl::text a from pg_proc where pronamespace = 'public'::regnamespace and (proname in ('_t2_summa_agg_v1', '_t2_f2_imzo_tikla_v1') or proname like '%svod_qoida%') order by 1`)) + JSON.stringify(await q(`select tgname from pg_trigger where tgname like '%svod_qoida%'`));
const jami = async () => Object.fromEntries((await q(`select a.id::int, x.paket p from t2_akt a, _t2_summa_paket_v1(array[a.obyekt_id], 'aktlar', array[a.id]) x where a.kompaniya_id = 904 order by 1`)).map((x) => [x.id, [x.p.ustamasiz, x.p.ustamali, x.p.qqs_bilan].map(Number)]));
const belgi = async (id) => (await q(`select tekshiruv->>'svod_qoida' s from t2_akt_podval where akt_id = $1`, [id]))[0]?.s ?? null, bir = (x) => JSON.stringify(x), teskari = (x) => x.map((y) => -y);
const eski = await rasm(), j0 = await jami(), pod0 = bir(await q(`select * from t2_akt_podval where akt_id <> 965 order by akt_id, blok`));
ok("kamchilik takrorlandi: svod bo'limli F-2 imzolangan hujjatdan (nazoratdan) kam", j0[961][0] === 1700 && j0[961][1] < j0[970][1], bir(j0));

await db.exec('begin'); await db.exec(`set session_replication_role = replica; update t2_akt_podval set tekshiruv = '{"svod_qoida": "hujjat"}' where akt_id = 961; set session_replication_role = origin`); await db.exec('commit');
const rad = await db.exec(o('')).then(() => null).catch((e) => e.message); await db.exec('rollback').catch(() => null);
ok("muzlamagan F-2 bo'lsa migratsiya o'zini bekor qiladi va qaysi F-2 ekanini aytadi", /F2_SVOD_QOIDA.*961/.test(rad ?? '') && (await rasm()) === eski, rad);
await db.exec(`set session_replication_role = replica; update t2_akt_podval set tekshiruv = '{}' where akt_id = 961; set session_replication_role = origin`);

await db.exec(o('')); const yangi = await rasm(), j1 = await jami();
ok("tasdiqlangan F-2, stornosi, smeta foizli va podvalsiz aktlar tiyinigacha joyida", [961, 962, 963, 964, 970].every((i) => bir(j1[i]) === bir(j0[i])) && yangi !== eski, bir([j0, j1]));
ok("tasdiqlangan F-2 larning podval yozuviga tegilmadi", bir(await q(`select * from t2_akt_podval where akt_id <> 965 order by akt_id, blok`)) === pod0);
ok("tasdiqlanmagan import qoralama yangi qoidada: nazorat bilan bir xil", bir(j1[965]) === bir(j0[970]) && (await belgi(965)) === 'hujjat', bir(j1[965]));
await db.exec(o('')); ok("takror qo'llash hech narsani o'zgartirmaydi", (await rasm()) === yangi && bir(await jami()) === bir(j1));

await akt(971); await akt(972, { manba: 'storno', ish: -1, blok: '971', src: 971 }); await akt(973, { manba: 'backfill' }); await akt(974, { manba: 'smeta', tek: '{"avto": "sukut"}' }); await akt(975, { manba: 'storno', ish: -1, blok: '961', src: 961 }); await akt(976, { manba: 'import', tek: '{"svod_qoida": "smeta"}' });
const j2 = await jami();
ok("yangi import imzolangan hujjat bilan bir xil (nazorat), «ustamasiz» bo'lim ustamasiz qoladi", bir(j2[971]) === bir(j0[970]), bir([j2[971], j0[970]]));
ok("yangi importning stornosi aynan teskarisi", bir(j2[972]) === bir(teskari(j2[971])), bir(j2[972]));
ok("fayldan tiklangan podval ham hujjat qoidasida, tashqaridan kelgan belgi hisobga olinmaydi", bir(j2[973]) === bir(j0[970]) && bir(j2[976]) === bir(j0[970]));
ok("smetadan tuzilgan F-2 svod qoidasida qoladi (tasdiqda summasi siljimaydi)", bir(j2[974]) === bir(j0[963]) && bir(j2[974]) === bir(j0[964]) && (await belgi(974)) === 'smeta', bir(j2[974]));
ok("eski (muzlagan) F-2 ning keyingi stornosi uning o'z summasini qaytaradi", bir(j2[975]) === bir(teskari(j0[961])), bir(j2[975]));
await db.exec(`update t2_akt_podval set tekshiruv = '{"yoq_kodlar": []}', versiya = versiya + 1 where akt_id in (961, 971)`);
ok("belgini tushirib qoldirgan yozuv qoidani o'zgartirmaydi", (await belgi(961)) === null && (await belgi(971)) === 'hujjat' && bir(await jami()) === bir(j2));

const [siz, bil] = j0[970].slice(1); await db.exec(`insert into t2_f2_reestr_jami(kompaniya_id, shartnoma_id, akt_id, raqam, oy, qqssiz, qqs_bilan, holat, kim) values (904, 944, 961, '961', '2026-01-01', ${siz}, ${bil}, 'faol', 'actor:1')`);
const tikla = async (yoz) => (await q(`select _t2_f2_imzo_tikla_v1(array[961]::bigint[], $1, $2::jsonb) x`, [yoz, { kim: 'sinov', summa: { 961: bil } }]))[0].x;
const k = await tikla(false); ok("tiklash ko'rigi: oldin, keyin, bazada o'zgarish yo'q", k.ok && Number(k.aktlar[0].oldin) === j0[961][2] && Number(k.aktlar[0].keyin) === bil && bir(await jami()) === bir(j2), bir(k));
const y = await tikla(true), j3 = await jami(); ok("egasining «ha» sidan keyin F-2 va to'liq stornolari imzolangan summada, boshqasi joyida", y.ok && bir(j3[961]) === bir(j0[970]) && [962, 975].every((i) => bir(j3[i]) === bir(teskari(j0[970]))) && [963, 964, 965, 971, 972, 973, 974].every((i) => bir(j3[i]) === bir(j2[i])), bir([y, j3]));
const pz = (await q(`select _t2_summa_paket_hisob_v1(g.agg, p.nk) x from t2_akt_podval p, _t2_summa_agg_v1(array[914]::bigint[], 'aktlar', array[961]::bigint[], null, null, 'bor', '') g where p.akt_id = 961`))[0].x;
ok("foiz satrlari ham hujjatdagidek: muhrsiz hisob ham imzolangan summani beradi", (await belgi(961)) === 'hujjat' && Number(pz.qqs_bilan) === bil, bir(pz));

const acc = await q(o('.acceptance')); ok(`acceptance (${acc.length} qator)`, acc.length === 5 && acc.every((x) => x.ok), bir(acc));
for (const f of kut.filter((x) => x > NOM)) await yurit(f); ok("keyingi migratsiyalar qoidani yana o'chirib yubormaydi", (await q(o('.acceptance'))).every((x) => x.ok) && bir(await jami()) === bir(j3));
await db.exec(o('.rollback')); ok("rollback: ta'riflar aynan eski", (await rasm()) === eski); await db.exec(o('.rollback')); ok('takror rollback xavfsiz', (await rasm()) === eski);
console.log(xato ? `\n${xato} ta xato` : '\nHammasi joyida'); process.exit(xato ? 1 : 0);
