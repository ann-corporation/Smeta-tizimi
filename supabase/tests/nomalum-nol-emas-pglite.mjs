// 20270212014000_t2_nomalum_nol_emas_v1 (Q-Z1 + Q-N2, egasi 22.12.2026): noma'lum NULL, 0 emas.
// HAQIQIY: migratsiya .sql / .rollback.sql / .acceptance.sql; t2_qarz_svod_v1, _t2_tolov_zanjir_svod_v1 va t2_nakopitelniy_v2 zanjiri
// migratsiya fayllaridan (lib/migratsiya-yuklash.mjs, lib/pto-zanjir.mjs). STUB faqat: asosiy jadvallar va a'zolik/ruxsat chegarasi (lib/pto-sxema.mjs).
// ISBOT: (1) F-3 sotuvi BOR / baseline BOR holatda chiqish OLDIN = KEYIN (jsonb::text, bayt-bayt);
//        (2) yo'q holatda qiymat NULL + sabab (F3_YOQ / BASELINE_YOQ); farqlar ro'yxati aniq, qo'lda hisoblangan;
//        (3) rollback oldingi tanani AYNAN tiklaydi; qayta qo'llash xavfsiz; drift bo'lsa EXCEPTION; acceptance yashil.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif } from './lib/migratsiya-yuklash.mjs';
import { STUB_SQL, jadvallarYuklash, funksiyalarYuklash, zanjirYuklash } from './lib/pto-sxema.mjs';
import { ZANJIR } from './lib/pto-zanjir.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const Q = async (s, p = []) => (await db.query(s, p)).rows;
const MIG = '../migrations/20270212014000_t2_nomalum_nol_emas_v1';
const fayl = async f => (await readFile(new URL(f, import.meta.url), 'utf8'));
const tranzaksiyasiz = s => s.replace(/^begin;\s*$/m, '').replace(/^(commit|rollback);\s*$/m, '').replace(/^set transaction read only;\s*$/m, '');
const migr = async ext => db.exec(tranzaksiyasiz(await fayl(MIG + ext)));
const J = x => JSON.stringify(x);
/** a -> b farqlari: [{yol, eski, yangi}] (kalit qo'shilsa eski=undefined), kalitlar alifbo tartibida. */
const farqlar = (a, b, yol = '', out = []) => {
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) a.forEach((x, i) => farqlar(x, b[i], `${yol}[${(x && x.qator_id) ?? i}]`, out));
  else if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) { for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) farqlar(a[k], b[k], yol ? `${yol}.${k}` : k, out); }
  else if (J(a) !== J(b)) out.push({ yol, eski: a, yangi: b });
  return out;
};
const num = v => (v == null ? v : Number(v));
let tekshiruv = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); tekshiruv++; };

// ───────────── sxema: nakopitelniy zanjiri (pto-invariant bilan bir xil) + qarz svodi jadvallari ─────────────
await db.exec('set check_function_bodies = off');
await db.exec(STUB_SQL);
await jadvallarYuklash(db, ['t2_nakrutka_koef', 't2_nakrutka_podval', 't2_svod_yaxlit', 't2_akt_podval', 't2_forma3_akt', 't2_f2_reestr_jami', 't2_akt_correction_link']);
await funksiyalarYuklash(db, [
  ['t2_nakrutka_default_v1', null], ['_t2_r2_v1', null], ['_t2_nakrutka_kaskad_v1', null], ['t2_nakrutka_hisobla_v1', null], ['_t2_kaskad_yakun_v1', null],
  ['_t2_summa_paket_hisob_v1', 2], ['_t2_summa_paket_jam_v1', 1], ['_t2_obyekt_nk_v1', 1], ['t2_nakrutka_podval_smeta_nk_v1', null],
  ['t2_qator_asl_v1', null], ['_t2_smeta_qatlam_qator_v1', null], ['_t2_f2_qoralama_qator_v1', null], ['_t2_summa_agg_v1', 8], ['_t2_summa_agg_v1', 7], ['_t2_summa_agg_v1', 5], ['_t2_summa_paket_tashqari_v1', null], ['_t2_summa_paket_v1', 6], ['_t2_summa_paket_v1', 5],
  ['_t2_f2_narxda_v1', null], ['t2_almashtirilgan_oz_hajm', 1], ['t2_zamena_reja_hajm', 1],
]);
await zanjirYuklash(db, ZANJIR);
await db.exec(`
  alter table public.t2_shartnoma add column turi text, add column asosiy boolean not null default true, add column jami_nds_bilan numeric;
  create table public.t2_shartnoma_ds (id bigint primary key, shartnoma_id bigint, holat text, sana date, jami_nds_bilan numeric);
  create table public.t2_shartnoma_tomon (id bigint primary key, shartnoma_id bigint, nom text, rol text, tartib int);
  create table public.t2_shartnoma_qoshimcha_bog (shartnoma_id bigint, obyekt_id bigint, holat text);
  create table public.t2_tolov (id bigint primary key, kompaniya_id bigint not null, shartnoma_id bigint not null, sana date not null,
    summa numeric not null check (summa <> 0), tur text not null check (tur in ('avans','tolov','qaytarim')), holat text not null default 'faol');`);
for (const [n, a] of [['t2_qarz_svod_v1', 2], ['_t2_tolov_zanjir_svod_v1', 4]]) await db.exec(songiTarif(n, a).sql);
await db.exec('set check_function_bodies = on');
// prod grantlari (manba migratsiyalardagi revoke/grant bilan bir xil)
for (const f of ['t2_qarz_svod_v1(bigint,bigint)', 't2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)']) {
  await db.exec(`revoke all on function public.${f} from public, anon, authenticated; grant execute on function public.${f} to service_role;`);
}
const QDEF = `'public.t2_qarz_svod_v1(bigint,bigint)'::regprocedure`;
const NDEF = `'public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure`;
const defOl = async r => (await Q(`select pg_get_functiondef(${r}) d`))[0].d;
assert.ok((await defOl(NDEF)).includes('tez_v1'), 'zanjir oxiri tez_v1 bo\'lishi kerak (jonli ta\'rif)');

// ───────────── sintetik ma'lumot ─────────────
// Qarz (kompaniya 2): 10 = F-3 bor (bekor F-3 / bekor to'lov sanalmaydi); 12 = F-3 sotuv yo'q (faqat manba=f2 F-3), to'lov 500;
// 13 = hech narsa yo'q; 14 = F-3 qatori bor, summasi NULL, avans 100; 15 = faqat bekor F-3, to'lov 70 - qaytarim 20; 11 = kreditor.
// Nakopitelniy (kompaniya 1): 11 = hamma qatorda baseline bor; 12 = baseline umuman yo'q; 13 = aralash (1301 bor, 1302 yo'q).
await db.exec(`
  insert into public.t2_kompaniya(id, nom) values (1, 'K1'), (2, 'K2');
  insert into public.t2_obyekt(id, kompaniya_id, nom) values (11,1,'O-11'),(12,1,'O-12'),(13,1,'O-13'),(100,2,'O-100');
  insert into public.t2_shartnoma (id, kompaniya_id, raqam, asosiy, jami_nds_bilan) values
    (10,2,'A-10',true,5000),(11,2,'S-11',false,1000),(12,2,'A-12',true,null),(13,2,'A-13',true,null),(14,2,'A-14',true,700),(15,2,'A-15',true,null);
  insert into public.t2_shartnoma_bog(shartnoma_id, obyekt_id, holat) values (10,100,'faol'),(12,100,'faol');
  insert into public.t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, hujjat_jami, holat, shartnoma_id) values
    (1000,100,2,'f2','1','2020-01-01',1000,'tasdiqlangan',10),(1001,100,2,'f2','2','2020-02-01',300,'tasdiqlangan',12);
  insert into public.t2_forma3 (kompaniya_id, shartnoma_id, raqam, holat, manba, sotuv_summa) values
    (2,10,'F3-1','tasdiqlangan','sotuv',1120),(2,10,'F3-2','tasdiqlangan','sotuv',560),(2,10,'F3-3','bekor','sotuv',999),
    (2,14,'F3-4','qoralama','sotuv',null),(2,15,'F3-5','bekor','sotuv',777),(2,12,'F3-6','tasdiqlangan','f2',1500);
  insert into public.t2_tolov values (1,2,10,'2020-01-10',600,'avans','faol'),(2,2,10,'2020-03-10',840,'tolov','faol'),(3,2,10,'2020-03-11',777,'tolov','bekor'),
    (4,2,12,'2020-02-10',500,'tolov','faol'),(5,2,14,'2020-02-10',100,'avans','faol'),(6,2,15,'2020-02-10',70,'tolov','faol'),(7,2,15,'2020-02-11',20,'qaytarim','faol'),
    (8,2,11,'2020-02-12',300,'tolov','faol');
  insert into public.t2_qator(id, obyekt_id, kompaniya_id, tartib, tur, kat, nom, birlik, birlik_key, hajm, narx, summa) values
    (1101,11,1,1,'rs','ЧЕЛ','Mehnat','ЧЕЛ-ч','чел-ч',100,50,5000),(1102,11,1,2,'mat','МАТ','Material','m3','m3',10,300,3000),
    (1201,12,1,1,'rs','ЧЕЛ','Mehnat','ЧЕЛ-ч','чел-ч',100,50,5000),
    (1301,13,1,1,'rs','ЧЕЛ','Mehnat','ЧЕЛ-ч','чел-ч',10,50,500),(1302,13,1,2,'rs','ЧЕЛ','Mehnat 2','ЧЕЛ-ч','чел-ч',20,40,800);
  insert into public.t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status) values
    (2001,11,1,'f2','1','2026-09-01','tasdiqlangan','approved'),(2002,11,1,'f2','2','2026-10-01','tasdiqlangan','approved'),
    (2101,12,1,'f2','1','2026-10-01','tasdiqlangan','approved'),(2301,13,1,'f2','1','2026-10-01','tasdiqlangan','approved');
  insert into public.t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, summa, baseline_summa) values
    (2001,1101,11,1,40,55,2200,2000),(2001,1102,11,1,5,300,1500,1500),(2002,1101,11,1,10,55,550,500),
    (2101,1201,12,1,30,50,1500,null),
    (2301,1301,13,1,5,50,250,240),(2301,1302,13,1,2,40,80,null);`);

const svodMatn = async () => Object.fromEntries((await Q(`select (e->>'shartnoma_id')::int id, e::text t from jsonb_array_elements(public.t2_qarz_svod_v1(2, 7)->'qatorlar') e`)).map(r => [r.id, r.t]));
const zanjirMatn = async () => Object.fromEntries((await Q(`select (e->>'shartnoma_id')::int id, e::text t from jsonb_array_elements(public._t2_tolov_zanjir_svod_v1(2, 7, null, null)) e`)).map(r => [r.id, r.t]));
const nakMatn = async ob => (await Q(`select (public.t2_nakopitelniy_v2($1, 7, null, 5000, true, 0) - 'generated_at')::text t`, [ob]))[0].t;
const nakHammasi = async () => { const o = {}; for (const ob of [11, 12, 13]) o[ob] = await nakMatn(ob); return o; };

// ───────────── OLDIN ─────────────
const ESKI_Q = await defOl(QDEF); const ESKI_N = await defOl(NDEF);
const eskiSvod = await svodMatn(); const eskiZanjir = await zanjirMatn(); const eskiNak = await nakHammasi();
// muammo (qo'lda): 12 qarz = 0 - 500; 13 = 0; 14 = 0 - 100; 15 = 0 - (70 - 20); 10 = 1120 + 560 - (600 + 840) = 240
eq([12, 13, 14, 15, 10].map(id => num(JSON.parse(eskiSvod[id]).qarz)), [-500, 0, -100, -50, 240], 'oldingi qarz (muammo holati)');
const e12 = JSON.parse(eskiNak[12]);
eq([num(e12.jami.baseline_summa), num(e12.jami.narx_variance_summa), num(e12.qatorlar[0].jami_baseline_summa)], [0, 1500, 0], 'oldingi nakopitelniy (muammo)');

// ───────────── KEYIN ─────────────
await migr('.sql');
const yangiSvod = await svodMatn(); const yangiZanjir = await zanjirMatn(); const yangiNak = await nakHammasi();

// A(1) F-3 BOR (10) va kreditor (11): bayt-bayt bir xil
for (const id of [10, 11]) { eq(yangiSvod[id], eskiSvod[id], `svod ${id}: o'zgarmasligi kerak`); eq(yangiZanjir[id], eskiZanjir[id], `zanjir ${id}: o'zgarmasligi kerak`); }
eq(num(JSON.parse(yangiSvod[10]).qarz), 240, 'F-3 bor: qarz = 1680 - 1440');
eq([JSON.parse(yangiSvod[11]).qarz, 'qarz_sabab' in JSON.parse(yangiSvod[11])], [null, false], 'kreditor: qarz avvalgidek NULL, sabab qo\'shilmaydi');
// A(2) F-3 yo'q: faqat qarz -> NULL va qarz_sabab; to'lov/F-3/boshqa kalitlar bir xil
for (const [id, eskiQarz] of [[12, -500], [13, 0], [14, -100], [15, -50]]) {
  eq(farqlar(JSON.parse(eskiSvod[id]), JSON.parse(yangiSvod[id])), [{ yol: 'qarz', eski: eskiQarz, yangi: null }, { yol: 'qarz_sabab', eski: undefined, yangi: 'F3_YOQ' }], `svod ${id} farqi`);
  eq(farqlar(JSON.parse(eskiZanjir[id]), JSON.parse(yangiZanjir[id])), [{ yol: 'qarz_qqs_bilan', eski: eskiQarz, yangi: null }, { yol: 'qarz_sabab', eski: undefined, yangi: 'F3_YOQ' }], `zanjir ${id} farqi`);
}
const z12 = JSON.parse(yangiZanjir[12]);
eq([num(z12.tolangan_qqs_bilan), z12.f3_sotuv_qqs_bilan, num(z12.f3_soni), num(z12.tolov_soni)], [500, null, 0, 1], 'zanjir 12: to\'lov ko\'rinadi, F-3 NULL, soni 0');
eq([num(JSON.parse(yangiSvod[14]).tolangan), num(JSON.parse(yangiSvod[15]).tolangan)], [100, 50], 'avans va to\'lov - qaytarim ko\'rinadi');

// B(1) baseline BOR: bayt-bayt bir xil; qo'lda: baseline 2000 + 1500 + 500 = 4000; vr 2200 + 1500 + 550 = 4250; farq 250
eq(yangiNak[11], eskiNak[11], 'obyekt 11 (baseline bor): chiqish bayt-bayt bir xil');
const y11 = JSON.parse(yangiNak[11]);
eq([num(y11.jami.baseline_summa), num(y11.jami.narx_variance_summa)], [4000, 250], 'obyekt 11 jami baseline/variance');
eq(y11.qatorlar.map(q => [q.qator_id, num(q.jami_baseline_summa), num(q.narx_variance_summa)]), [[1101, 2500, 250], [1102, 1500, 0]], 'obyekt 11 qatorlar');
// B(2) baseline YO'Q: aniq farqlar (jami va qator)
eq(farqlar(JSON.parse(eskiNak[12]), JSON.parse(yangiNak[12])), [
  { yol: 'jami.baseline_sabab', eski: undefined, yangi: 'BASELINE_YOQ' },
  { yol: 'jami.baseline_summa', eski: 0, yangi: null },
  { yol: 'jami.narx_variance_summa', eski: 1500, yangi: null },
  { yol: 'qatorlar[1201].baseline_sabab', eski: undefined, yangi: 'BASELINE_YOQ' },
  { yol: 'qatorlar[1201].jami_baseline_summa', eski: 0, yangi: null },
], 'obyekt 12 farqi');
// B(3) aralash: jami baseline 240 bor -> jami bir xil (vr 250 + 80 = 330, farq 90); faqat 1302 qatori NULL + sabab
eq(farqlar(JSON.parse(eskiNak[13]), JSON.parse(yangiNak[13])), [
  { yol: 'qatorlar[1302].baseline_sabab', eski: undefined, yangi: 'BASELINE_YOQ' },
  { yol: 'qatorlar[1302].jami_baseline_summa', eski: 0, yangi: null },
], 'obyekt 13 farqi');
const y13 = JSON.parse(yangiNak[13]);
eq([num(y13.jami.baseline_summa), num(y13.jami.narx_variance_summa)], [240, 90], 'obyekt 13 jami');

// ───────────── acceptance, idempotentlik, rollback, drift ─────────────
await migr('.acceptance.sql'); tekshiruv++;
const YANGI_Q = await defOl(QDEF); const YANGI_N = await defOl(NDEF);
await migr('.sql');
eq([await defOl(QDEF), await defOl(NDEF)], [YANGI_Q, YANGI_N], 'qayta qo\'llash tanalarni o\'zgartirmadi');
await migr('.rollback.sql');
eq([await defOl(QDEF), await defOl(NDEF)], [ESKI_Q, ESKI_N], 'rollback oldingi tanalarni AYNAN tiklaydi');
eq([await svodMatn(), await zanjirMatn(), await nakHammasi()], [eskiSvod, eskiZanjir, eskiNak], 'rollbackdan keyin chiqish oldingidek');
await migr('.rollback.sql');
eq([await defOl(QDEF), await defOl(NDEF)], [ESKI_Q, ESKI_N], 'rollback qayta xavfsiz');
await assert.rejects(migr('.acceptance.sql'), /ACC A1/); tekshiruv++;   // qo'llanmagan bazada acceptance qizil
for (const [def, eski, yangi, re] of [
  [ESKI_Q, `'qarz', case when s.asosiy then`, `'qarz', case when (s.asosiy) then`, /NOMALUM_NOL_EMAS: t2_qarz_svod_v1 drift/],
  [ESKI_N, `'narx_variance_summa', vr_summa - baseline_summa,`, `'narx_variance_summa', (vr_summa - baseline_summa),`, /NOMALUM_NOL_EMAS: t2_nakopitelniy_v2 drift/],
]) {
  await db.exec('begin');
  await db.exec(def.replace(eski, yangi));
  await assert.rejects(migr('.sql'), re); tekshiruv++;
  await db.exec('rollback');
}
await migr('.sql');
eq([await defOl(QDEF), await defOl(NDEF)], [YANGI_Q, YANGI_N], 'rollback -> qayta qo\'llash bir xil tanalar');
await db.close();
console.log(`nomalum-nol-emas-pglite: OK (${tekshiruv} tekshiruv)`);
