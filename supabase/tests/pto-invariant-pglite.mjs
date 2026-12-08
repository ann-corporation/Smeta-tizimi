// PTO QATOR-DARAJASIDAGI MOSLIK INVARIANTLARI (tungi dastur 2.1). Bitta obyekt uchun, tiyingacha va qator-qator:
//   I1  F-2 jami (akt paketi = MCP f2_jami)  =  reestr (t2_f2_reestr_jami)
//   I2  F-2 jami (akt paketlari yig'indisi)  =  obyekt F-2 o'lchovi (_t2_summa_paket_v1 'f2') = nakopitelniy server jami = oracle
//   I3  F-2 (qator)  =  slichitelniy manbasi (t2_qator_holat.f2_*)  =  nakopitelniy (t2_nakopitelniy_v2 qatorlar)
//   I4  F-2 ustamasiz jami  =  F-3 (t2_forma3.bajarilgan_f2_summa; yarat_v1 va qayta_hisobla_v1)
//   I5  podval jami (hujjat_*)  =  F-2 jami (har akt, har blok; storno ishorali)
//   I6  fakt >= F-2 (har qator, ishora hisobga olinadi; salbiy nazorat: buzilish aniqlanadi)
//   I7  smeta qoldig'i = smeta - F-2 (- almashtirilgan): holat va nakopitelniy qator-qator, jami (I7b: narxsiz qator qoldigi NULL; I7c: OLD-vs-NEW ekvivalentlik)
// ESKI/NUSXA YO'Q: hamma funksiya/view HAQIQIY migratsiya fayllaridan o'qiladi (lib/migratsiya-yuklash.mjs: eng oxirgi ta'rif;
// pg_get_*def bilan yamalgan zanjirlar — lib/pto-zanjir.mjs da fayl tartibida qayta o'ynaladi). STUB faqat: asosiy jadvallar
// (migratsiyalarda CREATE TABLE yo'q) va autentifikatsiya/audit chegarasi (t2_actor_kompaniya_azo_tekshir, t2_require_permission_v2,
// t2_audit_yoz, _t2_hujjat_yangila_belgila_v1) — lib/pto-sxema.mjs. Sintetik, sanitarlangan ma'lumot; prodga tegmaydi.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { STUB_SQL, jadvallarYuklash, funksiyalarYuklash, zanjirYuklash } from './lib/pto-sxema.mjs';
import { faylIboralari } from './lib/migratsiya-yuklash.mjs';
import { ZANJIR } from './lib/pto-zanjir.mjs';
import { tiyin, matn, nkBirlash, kaskad, jam } from './lib/pto-oracle.mjs';
import { writeFileSync } from 'node:fs';
// ESKI rejim (faqat OLD-vs-NEW ekvivalentlik uchun, storno-reestr-ekvivalent.mjs): _t2_f2_reestr_avto_v1 ni storno-reestr migratsiyasidan
// OLDINGI HAQIQIY ta'rifga (20261222200000: storno -> «storno_otkazildi») qaytaradi. Oddiy ishga tushirishda — YANGI ta'rif (20270204000500).
const ESKI = process.env.PTO_ESKI_REESTR === '1';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const log = [];
const Q = async (sql, p) => (await db.query(sql, p)).rows;
const J = x => JSON.stringify(x);

// ───────────────────────────── 1. sxema + haqiqiy ta'riflar ─────────────────────────────
await db.exec('set check_function_bodies = off');
await db.exec(STUB_SQL);
await jadvallarYuklash(db, ['t2_nakrutka_koef', 't2_nakrutka_podval', 't2_svod_yaxlit', 't2_akt_podval', 't2_forma3_akt', 't2_f2_reestr_jami', 't2_akt_correction_link']);
const HAQIQIY_FN = [
  ['t2_nakrutka_default_v1', null], ['_t2_r2_v1', null], ['_t2_nakrutka_kaskad_v1', null], ['t2_nakrutka_hisobla_v1', null], ['_t2_kaskad_yakun_v1', null],
  ['_t2_summa_paket_hisob_v1', 2], ['_t2_summa_paket_jam_v1', 1], ['_t2_obyekt_nk_v1', 1], ['t2_nakrutka_podval_smeta_nk_v1', null],
  ['t2_qator_asl_v1', null], ['_t2_smeta_qatlam_qator_v1', null], ['_t2_f2_qoralama_qator_v1', null], ['_t2_summa_agg_v1', 8], ['_t2_summa_agg_v1', 7], ['_t2_summa_agg_v1', 5], ['_t2_summa_paket_tashqari_v1', null], ['_t2_summa_paket_v1', 6], ['_t2_summa_paket_v1', 5],
  ['t2_akt_summa_paket_v1', 2], ['_t2_f2_ustamali', null], ['t2_akt_podval_yoz_v1', null], ['_t2_akt_podval_smeta_v1', null],
  ['_t2_f2_reestr_oldingi_v1', null], ['_t2_f2_reestr_avto_v1', 1], ['_t2_f2_reestr_bekor_v1', 1], ['t2_f2_reestr_storno_toldir_v1', null], ['_t2_f2_taxminiy_v1', null], ['_t2_f2_oy_takror_v1', null],
  ['t2_forma3_yarat_v1', null], ['t2_forma3_qayta_hisobla_v1', null], ['_t2_forma3_f2_versiya_v1', null], ['_t2_forma3_f2_tasdiq_hisob_v1', null],
  ['_t2_f2_narxda_v1', null], ['t2_almashtirilgan_oz_hajm', 1], ['t2_zamena_reja_hajm', 1],
];
await funksiyalarYuklash(db, HAQIQIY_FN, log);
await zanjirYuklash(db, ZANJIR, log);
if (ESKI) await zanjirYuklash(db, [{ fayl: '20261222200000_t2_f2_reestr_correction_v1.sql', faqat: /create or replace function public\._t2_f2_reestr_avto_v1/i }], log);
await db.exec('set check_function_bodies = on');
// yuklangan zanjirning oxirgi holati (yamoqlar ishlaganini tasdiqlash)
const viewDef = (await Q("select pg_get_viewdef('public.t2_qator_holat'::regclass, true) as d"))[0].d;
for (const belgi of ['_t2_f2_mumkin_v1', 'zr.v', 'als.s', 'versiya_holat', '_t2_f2_narxda_v1']) assert.ok(viewDef.includes(belgi), 'view yamog\'i yo\'q: ' + belgi);
const nakDef = (await Q("select pg_get_functiondef('public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure) as d"))[0].d;
for (const belgi of ['t2_pul_bilan_yopiladi_v1', 'zr.v', 'versiya_holat', '_t2_akt_qator_yaxlit_summami_v1', 'hisob_yadro_v2', 'nakop_null_v1']) assert.ok(nakDef.includes(belgi), 'nakopitelniy yamog\'i yo\'q: ' + belgi);

// ───────────────────────────── 2. sintetik fixture ─────────────────────────────
const mul = (h, narx) => matn(tiyin(narx) * BigInt(h));          // butun hajm x narx -> aniq 2 xonali matn
const S = {};                                                      // fixture ma'lumoti (oracle ham shundan)
S.kompaniya = [[1, 'Kompaniya-1'], [2, 'Kompaniya-2']];
S.obyekt = [[11, 1, 'Obyekt-11'], [12, 1, 'Obyekt-12'], [21, 2, 'Obyekt-21']];
S.shartnoma = [[1, 1, 11], [2, 1, 12], [3, 2, 21]];               // [shartnoma, kompaniya, obyekt]
// qator: [id, obyekt, ota, tur, kat, nom, birlik, hajm, narx, extra]
const L = (id, ob, ota, tur, kat, nom, birlik, hajm, narx, extra = {}) => ({ id, ob, ota, tur, kat, nom, birlik, hajm, narx, ...extra });
S.qator = [
  L(1101, 11, null, 'rz', null, 'Razdel 1', null, null, null), L(1102, 11, 1101, 'rz', null, 'Podrazdel 1.1', null, null, null),
  L(1103, 11, 1102, 'bl', null, 'Ish A', 'm2', 100, null), L(1104, 11, 1103, 'rs', 'ЧЕЛ', 'Mehnat A', 'ЧЕЛ-ч', 200, '50'), L(1105, 11, 1103, 'rs', 'МАШ', 'Mashina A', 'МАШ-ч', 10, '1500'),
  L(1106, 11, 1103, 'mat', 'МАТ', 'Material A', 'm3', 100, '300'),
  L(1107, 11, 1102, 'bl', null, 'Ish B (narxsiz material)', 'm2', 50, null), L(1108, 11, 1107, 'mat', 'МАТ', 'Material B (narx YOQ)', 'dona', 50, null), L(1109, 11, 1107, 'rs', 'ЧЕЛ', 'Mehnat B', 'ЧЕЛ-ч', 40, '50'),
  L(1110, 11, 1101, 'rz', null, 'Podrazdel 1.2', null, null, null),
  L(1111, 11, 1110, 'bl', null, 'Ish V (zamena qilinadi)', 'm2', 20, null), L(1112, 11, 1111, 'mat', 'МАТ', 'Material V eski', 'dona', 20, '1000'),
  L(1113, 11, 1110, 'bl', null, 'Zamena V', 'm2', 20, null, { change_type: 'REPLACEMENT', zamena: true, replaces_line_id: 1111 }),
  L(1114, 11, 1113, 'mat', 'МАТ', 'Material V yangi', 'dona', 20, '1100', { change_type: 'REPLACEMENT', zamena: true }),
  L(1120, 11, null, 'rz', null, 'Razdel 2', null, null, null), L(1121, 11, 1120, 'bl', null, 'Ish G', 'dona', 2, null), L(1122, 11, 1121, 'ob', 'ОБ', 'Uskuna G', 'dona', 2, '5000'),
  L(1123, 11, 1120, 'bl', null, 'Qo\'shimcha ish', 'm2', 10, null, { change_type: 'ADDITION', qoshimcha: true }), L(1124, 11, 1123, 'mat', 'МАТ', 'Material qo\'shimcha', 'dona', 10, '200', { change_type: 'ADDITION', qoshimcha: true }),
  L(1125, 11, 1120, 'bl', null, 'MINUS ish', 'm2', -10, null), L(1126, 11, 1125, 'rs', 'ЧЕЛ', 'MINUS mehnat', 'ЧЕЛ-ч', -10, '50'),
  L(1201, 12, null, 'rz', null, 'Razdel 1', null, null, null), L(1203, 12, 1201, 'bl', null, 'Ish (norma bilan)', 'm2', 100, null),
  L(1204, 12, 1203, 'rs', 'ЧЕЛ', 'Mehnat norma', 'ЧЕЛ-ч', 200, '50', { norma: 2 }), L(1205, 12, 1203, 'mat', 'МАТ', 'Material norma', 'm3', 100, '400', { norma: 1 }),
  L(2101, 21, null, 'rz', null, 'Razdel 1', null, null, null), L(2102, 21, 2101, 'bl', null, 'Ish', 'm2', 100, null), L(2103, 21, 2102, 'rs', 'ЧЕЛ', 'Mehnat', 'ЧЕЛ-ч', 100, '80'),
];
// yig'ma (bl/rz) summalari — bolalar yig'indisi; NARXSIZ barg bor bo'lsa shu barg summasi NULL qoladi (bl yig'indisi malum qismlardan)
for (const q of S.qator) if (q.narx != null) q.summa = mul(q.hajm, q.narx);
// akt: [id, obyekt, kompaniya, oy, holat, lifecycle, raqam, hujjat_jami]; satr: [qator, hajm, narx|null, extra raw]
S.akt = {
  1001: { ob: 11, k: 1, oy: '2026-09-01', holat: 'tasdiqlangan', life: 'approved', qat: [[1104, 100, '50'], [1105, 5, '1500'], [1106, 40, '300'], [1109, 20, '50'], [1112, 8, '1000']] },
  1002: { ob: 11, k: 1, oy: '2026-10-01', holat: 'tasdiqlangan', life: 'approved', qat: [[1104, 50, '50'], [1106, 30, '300'], [1114, 5, '1100'], [1108, 10, null], [1122, 1, '5000'], [1124, 4, '200'], [1126, -5, '50']] },
  1003: { ob: 11, k: 1, oy: '2026-11-01', holat: 'qoralama', life: 'draft', qat: [[1104, 10, '50'], [1106, 5, '300']] },
  1004: { ob: 11, k: 1, oy: '2026-08-01', holat: 'bekor', life: 'cancelled', qat: [[1104, 999, '50']] },
  1005: { ob: 11, k: 1, oy: '2026-10-01', holat: 'tasdiqlangan', life: 'approved', storno: 1001, qat: [[1104, -100, '50'], [1105, -5, '1500'], [1106, -40, '300'], [1109, -20, '50'], [1112, -8, '1000']] },   // TO'LIQ storno (pereraschet)
  1008: { ob: 12, k: 1, oy: '2026-10-01', holat: 'tasdiqlangan', life: 'approved', qat: [[1204, 3, '12.35'], [1205, 7, '33.37']] },   // tiyinli narx: yaxlitlash sinovi
  1009: { ob: 11, k: 1, oy: '2026-12-01', holat: 'tasdiqlangan', life: 'approved', qat: [[1104, 90, '50'], [1105, 5, '1500'], [1106, 40, '300'], [1109, 20, '50'], [1112, 8, '1000']] },   // pereraschet: A1 qayta
  1006: { ob: 12, k: 1, oy: '2026-09-01', holat: 'tasdiqlangan', life: 'approved', qat: [[1204, 100, '50'], [1205, 50, '400']] },
  2001: { ob: 21, k: 2, oy: '2026-09-01', holat: 'tasdiqlangan', life: 'approved', qat: [[2103, 40, '80']] },
};
S.fakt = { // [qator, hajm, narx]  (tur='fakt')
  1501: { ob: 11, k: 1, qat: [[1104, 160, '50'], [1105, 6, '1500'], [1106, 75, '300'], [1109, 20, '50'], [1112, 8, '1000'], [1114, 5, '1100'], [1108, 10, null], [1122, 1, '5000'], [1124, 4, '200'], [1126, -5, '50']] },
  1502: { ob: 12, k: 1, qat: [[1203, 60, null], [1205, 60, '400']] },                      // norma bo'yicha BL fakt: rs/mat fakt hosila (BL_NORMA)
  2501: { ob: 21, k: 2, qat: [[2103, 40, '80']] },
};
S.nkImport = { 'ТРАНСПОРТ_МАТЕРИАЛ': 3, 'СКЛАДСКИЕ_МАТЕРИАЛ': 0 };      // (ishlatilmaydi; quyida aniq)
const NK_A1 = { 'ТРАНСПОРТ_МАТЕРИАЛ': 3, 'СКЛАДСКИЕ_МАТЕРИАЛ': 2, 'ПРОЧИЕ_ПОДРЯДЧИК': 15, 'СТРАХОВАНИЕ': 0.5, 'НДС': 12 };   // A1 hujjatining O'Z podvali (import)
const NK_A1_TO_LIQ = nkBirlash(Object.fromEntries(Object.keys(nkBirlash()).map(k => [k, 0])), NK_A1);  // hujjatda yo'q foiz = 0 (yoz_v1 qoidasi)
const SMETA_PODVAL = [ // obyekt 11 smeta podvali (faqat manba=smeta, tur=foiz qatorlar nk ga tushadi)
  { manba: 'smeta', tur: 'foiz', koefKod: 'ТРАНСПОРТ_МАТЕРИАЛ', foiz: 4 }, { manba: 'smeta', tur: 'foiz', koefKod: 'РИСК', foiz: 1 },
  { manba: 'smeta', tur: 'foiz', koefKod: 'НДС', foiz: 12 }, { manba: 'qolda', tur: 'foiz', koefKod: 'ПРОЧИЕ_ПОДРЯДЧИК', foiz: 99 }];
const NK_OB = { 11: nkBirlash({ 'ТРАНСПОРТ_МАТЕРИАЛ': 4, 'РИСК': 1, 'НДС': 12 }), 12: nkBirlash(), 21: nkBirlash() };

for (const [id, nom] of S.kompaniya) await db.query('insert into public.t2_kompaniya(id, nom) values ($1,$2)', [id, nom]);
for (const [id, k, nom] of S.obyekt) await db.query('insert into public.t2_obyekt(id, kompaniya_id, nom) values ($1,$2,$3)', [id, k, nom]);
for (const [id, k, ob] of S.shartnoma) {
  await db.query("insert into public.t2_shartnoma(id, kompaniya_id, raqam, nom) values ($1,$2,$3,$3)", [id, k, 'SH-' + id]);
  await db.query('insert into public.t2_shartnoma_bog(shartnoma_id, obyekt_id) values ($1,$2)', [id, ob]);
}
const obK = Object.fromEntries(S.obyekt.map(([id, k]) => [id, k]));
for (const q of S.qator) {
  await db.query(`insert into public.t2_qator(id, obyekt_id, kompaniya_id, ota_id, tur, kat, nom, birlik, birlik_key, hajm, narx, summa, norma, qoshimcha, zamena, change_type, replaces_line_id, tartib)
    values ($1::bigint,$2,$3,$4,$5,$6,$7,$8::text,lower($8::text),$9,$10,$11,$12,$13,$14,$15,$16,($1)::int)`,
  [q.id, q.ob, obK[q.ob], q.ota, q.tur, q.kat, q.nom, q.birlik, q.hajm, q.narx, q.summa ?? null, q.norma ?? null, !!q.qoshimcha, !!q.zamena, q.change_type ?? null, q.replaces_line_id ?? null]);
}
// yig'ma summalar (bl/rz): bolalar summasi (faqat MALUM barglar); production'da shu qoida (t2_rollup) — mavjud migratsiya 20261212710000 DO $r$
await db.exec(`update public.t2_qator b set summa = x.j from (select c.ota_id id, sum(c.summa) j from public.t2_qator c where c.tur in ('rs','mat','ob') group by c.ota_id) x where b.id = x.id and b.tur = 'bl';
  update public.t2_qator r set summa = x.j from (select c.ota_id id, sum(c.summa) j from public.t2_qator c where c.tur in ('bl','rs','mat','ob') group by c.ota_id) x where r.id = x.id and r.tur = 'rz';`);
await db.query('insert into public.t2_nakrutka_podval(kompaniya_id, obyekt_id, qatorlar) values (1, 11, $1::jsonb)', [J(SMETA_PODVAL)]);

// ── aktlar: avval QORALAMA (podval yozish faqat qoralamada), keyin tasdiqlash ──
const aqIns = `insert into public.t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, summa, raw_snapshot) values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`;
const aktQator = (a, [qid, h, narx]) => ({ qid, h, narx, summa: narx == null ? null : mul(h, narx) });
for (const [sid, a] of Object.entries(S.akt)) {
  const id = Number(sid);
  const jami = a.qat.reduce((s, r) => s + (aktQator(a, r).summa == null ? 0n : tiyin(aktQator(a, r).summa)), 0n);
  await db.query(`insert into public.t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, hujjat_jami, holat, lifecycle_status, kim) values ($1,$2,$3,'f2',$4,$5,$6,'qoralama',$7,'sintetik')`,
    [id, a.ob, a.k, 'F2-' + id, a.oy, matn(jami), a.life === 'approved' ? 'draft' : a.life]);
  for (const r of a.qat) {
    const x = aktQator(a, r);
    const raw = a.storno ? J({ source: 'storno', stornoOf: String(a.storno) }) : null;
    await db.query(aqIns, [id, x.qid, a.ob, a.k, x.h, x.narx, x.summa, raw]);
  }
}
// A1: hujjatning O'Z (import) podvali — hujjat jamilari MUSTAQIL oracle dan (hujjatdan o'qilgan qiymat o'rnida)
const cats = (qat, narxYoz) => { const c = { chel: 0n, mash: 0n, mat: 0n, ob: 0n }; for (const [qid, h, narx] of qat) { const q = S.qator.find(z => z.id === qid); if (narx == null) continue;
  const k = { 'ЧЕЛ': 'chel', 'МАШ': 'mash', 'МАТ': 'mat', 'ОБ': 'ob' }[q.kat]; c[k] += tiyin(mul(h, narx)); } return c; };
const orA1 = kaskad(cats(S.akt[1001].qat), NK_A1_TO_LIQ);
const yoz = async (...a) => (await Q('select public.t2_akt_podval_yoz_v1($1,$2,$3,$4,$5,$6::jsonb,$7) as r', a))[0].r;
let r = await yoz(1, 1, 1001, '', 'import', J({ nk: NK_A1, itogo4: matn(orA1.itogo4), nds: 12, hujjat: { pryamye: Number(matn(orA1.ustamasiz)), itogo4: Number(matn(orA1.itogo4)), nds: Number(matn(orA1.qqs)), vsego: Number(matn(orA1.qqs_bilan)) } }), null);
assert.equal(r.ok, true, 'A1 podval: ' + J(r));
// qolgan aktlar: smeta podvali (tetik _t2_akt_podval_avto_trg_v1 o'rnida real _t2_akt_podval_smeta_v1 ni chaqiramiz)
for (const id of [1002, 1006, 1008, 1009, 2001]) await Q('select public._t2_akt_podval_smeta_v1($1, $2, $3) as r', [id, 'smeta', false]);
r = await yoz(1, 1, 1005, '', 'storno', null, 1001); assert.equal(r.ok, true, 'A5 storno podval: ' + J(r));
for (const [sid, a] of Object.entries(S.akt)) if (a.holat === 'tasdiqlangan') await db.query("update public.t2_akt set holat='tasdiqlangan', lifecycle_status='approved' where id=$1", [Number(sid)]);
await db.query("update public.t2_akt set holat='bekor' where id=1004");
// reestr: tasdiqlanganda yoziladi (haqiqiy _t2_f2_reestr_avto_v1)
const reestrJavob = {};
for (const [sid, a] of Object.entries(S.akt)) if (a.holat === 'tasdiqlangan') reestrJavob[sid] = (await Q('select public._t2_f2_reestr_avto_v1($1) as r', [Number(sid)]))[0].r;
// fakt aktlari
for (const [sid, a] of Object.entries(S.fakt)) {
  await db.query(`insert into public.t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat) values ($1,$2,$3,'fakt',$4,'2026-10-01','tasdiqlangan')`, [Number(sid), a.ob, a.k, 'FAKT-' + sid]);
  for (const r2 of a.qat) { const x = aktQator(a, r2); await db.query(aqIns, [Number(sid), x.qid, a.ob, a.k, x.h, x.narx, x.summa, null]); }
}


// ───────────────────────────── 3. F-3 (haqiqiy t2_forma3_yarat_v1) ─────────────────────────────
const F3 = [[21, 11, 1, [1001, 1002, 1005, 1009], '2026-09-01', '2026-12-31'], [22, 12, 2, [1006, 1008], '2026-09-01', '2026-10-31'], [23, 21, 3, [2001], '2026-09-01', '2026-09-30']];
const F3JAVOB = {};
for (const [n, ob, sh, aktlar, d1, d2] of F3) {
  const rr = (await Q('select public.t2_forma3_yarat_v1($1,null,$2,$3,$4,$5,$6::bigint[],$7,$8::uuid) as r',
    [1, ob, sh, d1, d2, `{${aktlar.join(',')}}`, 'F3-' + n, `00000000-0000-4000-8000-0000000000${n}`]))[0].r;
  assert.equal(rr.ok, true, 'F-3 yaratilmadi: ' + J(rr)); F3JAVOB[n] = rr;
}

// ───────────────────────────── 4. oracle (SQL dan mustaqil) ─────────────────────────────
const PODVAL = { 1001: { '': NK_A1_TO_LIQ }, 1002: { '': NK_OB[11] }, 1005: { 1001: NK_A1_TO_LIQ }, 1009: { '': NK_OB[11] }, 1006: {}, 1008: {}, 2001: {} };
const katKalit = { 'ЧЕЛ': 'chel', 'МАШ': 'mash', 'МАТ': 'mat', 'ОБ': 'ob' };
const qBy = id => S.qator.find(z => z.id === id);
/** akt qatorlari -> guruhlar: {kalit: {nk, cats}} (podvali bor (akt,blok) — alohida kaskad; qolganlari — obyekt smeta podvali, bitta guruh) */
const guruhlar = (aktIds) => {
  const g = new Map();
  for (const aid of aktIds) { const a = S.akt[aid];
    for (const [qid, h, narx] of a.qat) {
      if (narx == null) continue;                                    // NARXSIZ qator pulga kirmaydi (NULL != 0)
      const blok = a.storno ? String(a.storno) : '';
      const pv = PODVAL[aid]?.[blok];
      const kalit = pv ? `${aid}:${blok}` : 'siz'; const nk = pv ?? NK_OB[a.ob];
      const gg = g.get(kalit) ?? { nk, cats: { chel: 0n, mash: 0n, mat: 0n, ob: 0n } };
      gg.cats[katKalit[qBy(qid).kat]] += tiyin(mul(Math.abs(h), narx)) * (h < 0 ? -1n : 1n);
      g.set(kalit, gg);
    } }
  return jam([...g.values()].map(x => kaskad(x.cats, x.nk)));
};
const tasdiqlangan = ob => Object.entries(S.akt).filter(([, a]) => a.ob === ob && a.holat === 'tasdiqlangan').map(([id]) => Number(id));
const norm = x => { const s = String(x); if (!s.includes('.')) return s + '.00'; const [a, b] = s.split('.'); assert.ok(b.length <= 2, 'son 2 xonadan ortiq: ' + s); return a + '.' + b.padEnd(2, '0'); };
const PUL = ['ustamasiz', 'ustamali', 'qqs', 'qqs_bilan'];
const orMatn = o => Object.fromEntries(PUL.map(k => [k, matn(o[k])]));
const pMatn = p => Object.fromEntries(PUL.map(k => [k, norm(p[k])]));

// ───────────────────────────── 5. invariantlar ─────────────────────────────
const NATIJA = []; const BUZ = []; const obJamFarq = {};
const ok = (id, tavsif, n) => NATIJA.push({ id, holat: 'yashil', tavsif, tekshiruv: n });
/** Kutilgan buzilish: DALIL bilan qayd etiladi; agar kutilgan buzilish YO'Q bo'lib qolsa test yiqiladi (hujjat eskirgan). */
const buzilish = (id, tavsif, sabab, dalil) => { BUZ.push({ id, tavsif, sabab, dalil }); NATIJA.push({ id, holat: 'kutilgan_buzilish', tavsif, sabab, dalil }); };
const eq = (a, b, xabar) => assert.deepEqual(a, b, xabar);

// --- I1/I2: akt paketlari (MCP f2_jami yo'li: t2_akt_summa_paket_v1) ---
const paketAkt = {}; let n1 = 0;
for (const sid of Object.keys(S.akt)) {
  const r0 = (await Q('select public.t2_akt_summa_paket_v1($1, 1) as r', [Number(sid)]))[0].r; assert.equal(r0.ok, true);
  paketAkt[sid] = r0.paket;
  eq(pMatn(r0.paket), orMatn(guruhlar(S.akt[sid].holat === 'bekor' || S.akt[sid].holat === 'qoralama' ? [Number(sid)] : [Number(sid)])), `akt ${sid}: paket != oracle`); n1 += 4;
}
// bekor/qoralama aktlar o'zining paketini beradi (o'lchov 'aktlar'), lekin obyekt jamiga KIRMAYDI (quyida I2)
ok('I1a', 'akt F-2 jami (t2_akt_summa_paket_v1 = f2_jami) = mustaqil oracle, har akt, 4 ustun (ustamasiz/ustamali/QQS/QQS bilan)', n1);
// reestr
const reestr = await Q(`select akt_id, qqssiz::text a, qqs::text b, qqs_bilan::text c, kim, holat_matn from public.t2_f2_reestr_jami where holat='faol' order by akt_id`);
let n2 = 0;
for (const sid of Object.keys(S.akt)) {
  const a = S.akt[sid]; const row = reestr.find(z => z.akt_id == sid);
  if (a.holat !== 'tasdiqlangan' || (ESKI && a.storno)) { assert.equal(row, undefined, `akt ${sid}: reestrda bo'lmasligi kerak`); continue; }
  assert.ok(row, `akt ${sid}: reestr qatori yo'q`);
  if (a.storno) { assert.ok(tiyin(row.a) < 0n && tiyin(row.c) < 0n, `akt ${sid}: storno reestr qatori MANFIY bo'lishi kerak`); assert.ok(tiyin(row.b) < 0n, `akt ${sid}: storno QQS manfiy`);
    assert.equal(row.kim, 'avto:' + sid); assert.equal(row.holat_matn, 'Сторно'); }
  eq([row.a, row.b, row.c], [norm(paketAkt[sid].ustamali), norm(paketAkt[sid].qqs), norm(paketAkt[sid].qqs_bilan)], `akt ${sid}: reestr != paket`);
  n2 += 3;
}
ok('I1b', 'reestr (t2_f2_reestr_jami: qqssiz=ustamali, qqs, qqs_bilan) = akt paketi, har tasdiqlangan akt (storno akt — MANFIY qator, holat_matn «Сторно»); draft/bekor aktlar reestrda YO\'Q', n2);
// storno: reestrda O'Z manfiy qatori bor (egasi qarori 04.12) -> obyekt darajasida F-2 jami = reestr jami (ustamali = qqssiz, QQS, QQS bilan), tiyingacha
{
  const ob = 11; const f2 = guruhlar(tasdiqlangan(ob)); const rj = reestr.filter(z => tasdiqlangan(ob).includes(Number(z.akt_id)));
  const sum = k => rj.reduce((s, z) => s + tiyin(z[k]), 0n);
  const stornoJami = tiyin(norm(paketAkt[1005].ustamali));
  if (ESKI) {
    assert.equal(matn(f2.ustamali - sum('a')), matn(stornoJami), 'F-2(ustamali, storno bilan) - reestr = storno akt ustamalisi');
    assert.notEqual(f2.ustamali, sum('a'));
    buzilish('I1c', 'obyekt F-2 jami (storno akt bilan) = reestr jami', 'ESKI rejim: STORNO AKT REESTRGA YOZILMAYDI (_t2_f2_reestr_avto_v1 20261222200000 «storno_otkazildi»).',
      { obyekt: ob, tizim_f2_ustamali: matn(f2.ustamali), reestr_qqssiz: matn(sum('a')), farq: matn(f2.ustamali - sum('a')), storno_akt: 1005 });
  } else {
    eq([matn(sum('a')), matn(sum('b')), matn(sum('c'))], [matn(f2.ustamali), matn(f2.qqs), matn(f2.qqs_bilan)], "obyekt 11: reestr jami != F-2 jami (storno bilan)");
    assert.ok(stornoJami < 0n && rj.some(z => Number(z.akt_id) === 1005), 'storno akt reestrda manfiy qator bilan');
    ok('I1c', "obyekt F-2 jami (storno akt bilan) = reestr jami: ustamali (qqssiz), QQS, QQS bilan tiyingacha; storno qatori manfiy", 3);
  }
}
// --- I1d: storno reestr qatori — takror xavfsiz, bekor qilinsa yopiladi, mavjud storno aktlar uchun alohida backfill (dry-run + yozish, takror xavfsiz) ---
if (!ESKI) {
  const soni = async () => Number((await Q("select count(*)::int c from public.t2_f2_reestr_jami where holat='faol'"))[0].c);
  const n0 = await soni();
  assert.equal((await Q('select public._t2_f2_reestr_avto_v1(1005) as r'))[0].r.holat, 'bor', 'takror chaqiruv: bor');
  assert.equal(await soni(), n0, 'takror chaqiruv yangi qator ochmaydi');
  await db.exec('begin');
  assert.equal((await Q('select public._t2_f2_reestr_bekor_v1(1005) as r'))[0].r.holat, 'bekor', 'storno akt bekor -> avto qator bekor');
  assert.equal(await soni(), n0 - 1);
  await db.exec('rollback');
  await db.exec('begin');
  await db.exec("update public.t2_f2_reestr_jami set holat='bekor' where akt_id = 1005");   // prodagi holatni modellashtiradi: storno akt bor, reestr qatori yo'q
  const qu = (await Q('select public.t2_f2_reestr_storno_toldir_v1(1, true) as r'))[0].r;
  assert.equal(qu.nomzod_jami, 1); assert.equal(qu.nomzodlar[0].akt_id, 1005); assert.equal(norm(qu.nomzodlar[0].ustamali), '-39873.38'); assert.deepEqual(qu.nomzodlar[0].asl_aktlar, ['1001']);
  assert.equal(await soni(), n0 - 1, 'dry-run hech narsa yozmaydi');
  const yo = (await Q('select public.t2_f2_reestr_storno_toldir_v1(1, false) as r'))[0].r;
  assert.equal(yo.yangi, 1); assert.equal(await soni(), n0);
  const yana = (await Q('select public.t2_f2_reestr_storno_toldir_v1(1, false) as r'))[0].r;
  assert.equal(yana.nomzod_jami, 0); assert.equal(yana.yangi, 0); assert.equal(await soni(), n0, 'backfill takrori xavfsiz');
  const tiklangan = (await Q("select qqssiz::text a, qqs::text b, qqs_bilan::text c from public.t2_f2_reestr_jami where akt_id = 1005 and holat='faol'"))[0];
  eq([tiklangan.a, tiklangan.b, tiklangan.c], [norm(paketAkt[1005].ustamali), norm(paketAkt[1005].qqs), norm(paketAkt[1005].qqs_bilan)], 'backfill qatori = akt paketi');
  await db.exec('rollback');
  eq(await soni(), n0, 'rollbackdan keyin holat tiklandi');
  ok('I1d', "storno reestr qatori: takror chaqiruv xavfsiz; storno bekor -> qator bekor; mavjud storno aktlar uchun backfill (dry-run yozmaydi, yozish takror xavfsiz, qator = akt paketi)", 12);
}
// --- I2: obyekt F-2 jami: akt paketlari yig'indisi = _t2_summa_paket_v1 'f2' = nakopitelniy jami = oracle ---
const nak = {}; for (const ob of [11, 12, 21]) { const n = (await Q('select public.t2_nakopitelniy_v2($1, 1, null, 5000, true, 0) as n', [ob]))[0].n; assert.equal(n.ok, true); assert.equal(n.keyingi_offset ?? null, null); nak[ob] = n; }
let n3 = 0;
for (const ob of [11, 12, 21]) {
  const aktlar = tasdiqlangan(ob);
  const orObj = guruhlar(aktlar);
  const jamAkt = jam(aktlar.map(id => guruhlar([id])));
  const f2 = (await Q(`select paket from public._t2_summa_paket_v1(array[$1::bigint], 'f2')`, [ob]))[0].paket;
  // ustamasiz: har doim aniq (qator yig'indisi) — barcha yo'llarda bir xil
  eq(norm(f2.ustamasiz), matn(orObj.ustamasiz), `obyekt ${ob}: 'f2' o'lchovi ustamasiz != oracle`);
  eq(norm(nak[ob].jami.jami_tasdiqlangan_summa), matn(orObj.ustamasiz), `obyekt ${ob}: nakopitelniy jami_tasdiqlangan_summa != F-2 ustamasiz`);
  eq(norm(nak[ob].jami.jami_tasdiqlangan_summa), matn(jamAkt.ustamasiz), `obyekt ${ob}: nakopitelniy != Σ akt paketlari (ustamasiz)`);
  n3 += 3;
  // ustamali/QQS/QQS bilan: obyekt o'lchovi oracle ga teng; Σ akt (har aktda alohida yaxlitlash) bilan farqi — alohida qayd
  eq(pMatn(f2), orMatn(orObj), `obyekt ${ob}: 'f2' o'lchovi != oracle`); n3 += 4;
  const sumAkt = jam(aktlar.map(id => ({ ...Object.fromEntries(PUL.map(k => [k, tiyin(norm(paketAkt[id][k]))])) })));
  eq(Object.fromEntries(PUL.map(k => [k, matn(sumAkt[k])])), orMatn(jamAkt), `obyekt ${ob}: Σ akt paketlari != oracle Σ`); n3 += 4;
  obJamFarq[ob] = Object.fromEntries(PUL.map(k => [k, matn(orObj[k] - sumAkt[k])]));
}
ok('I2a', 'obyekt F-2 jami: ustamasiz = Σ akt paketlari = _t2_summa_paket_v1(f2) = nakopitelniy.jami_tasdiqlangan_summa = oracle (storno, bekor, qoralama hisobga olinib)', n3);
// obyekt o'lchovi (aggregat kaskad) vs Σ har akt (alohida kaskad): tiyin darajasidagi farq
{
  const nolmas = Object.entries(obJamFarq).filter(([, f]) => PUL.some(k => f[k] !== '0.00'));
  if (nolmas.length) buzilish('I2b', 'obyekt F-2 o\'lchovi (ustamali/QQS/QQS bilan) = Σ akt paketlari', 'YAXLITLASH: obyekt o\'lchovi \'f2\' bitta aggregat kaskad (podvalsiz aktlar bitta guruhga yig\'iladi, har pog\'onada ROUND 2), akt paketi esa har aktni alohida kaskadlaydi — ikkalasi tiyin darajasida farq qilishi mumkin. Ustamasiz (qator yig\'indisi) doim teng.', obJamFarq);
  else ok('I2b', 'obyekt F-2 o\'lchovi = Σ akt paketlari (ustamali/QQS/QQS bilan)', 12);
}

// --- I3: qator darajasi: F-2 (akt qatorlari) = t2_qator_holat (slichitelniy manbasi) = nakopitelniy ---
const holat = await Q(`select * from public.t2_qator_holat where obyekt_id in (11,12,21) order by qator_id`);
const H = Object.fromEntries(holat.map(h => [h.qator_id, h]));
const nakQ = {}; for (const ob of [11, 12, 21]) for (const q of nak[ob].qatorlar) nakQ[q.qator_id] = q;
const kutF2 = qid => { let h = 0n, s = 0n, nomalum = 0; const oldingi = { h: 0n, s: 0n }; // hajm — o'ninchi kasr yo'q (butun)
  for (const id of Object.keys(S.akt)) { const a = S.akt[id]; if (a.holat !== 'tasdiqlangan') continue;
    for (const [q, hh, narx] of a.qat) if (q === qid) { h += BigInt(hh); if (narx == null) nomalum++; else s += tiyin(mul(Math.abs(hh), narx)) * (hh < 0 ? -1n : 1n); } }
  return { h, s, nomalum }; };
let n4 = 0, n5 = 0;
for (const q of S.qator) {
  const h = H[q.id]; assert.ok(h, 'holat qatori yo\'q: ' + q.id);
  const leaf = ['rs', 'mat', 'ob'].includes(q.tur); const k = kutF2(q.id);
  eq([norm(h.f2_summa), String(Number(h.f2_hajm))], [matn(k.s), String(Number(k.h))], `qator ${q.id}: holat F-2 != akt qatorlari`); n4 += 2;
  eq(Number(h.f2_summa_yoq) > 0, k.nomalum > 0, `qator ${q.id}: F-2 summasi noma'lum belgisi`); n4 += 1;
  if (leaf) { const nq = nakQ[q.id]; assert.ok(nq, 'nakopitelniy qatori yo\'q: ' + q.id);
    eq([norm(nq.jami_summa), String(Number(nq.jami_hajm))], [matn(k.s), String(Number(k.h))], `qator ${q.id}: nakopitelniy jami != akt qatorlari`);
    eq([norm(nq.jami_summa), String(Number(nq.jami_hajm))], [norm(h.f2_summa), String(Number(h.f2_hajm))], `qator ${q.id}: nakopitelniy != holat`);
    eq(norm(Number(nq.oldingi_summa) + Number(nq.joriy_summa) === Number(nq.jami_summa) ? nq.jami_summa : 'x.xx'), norm(nq.jami_summa), `qator ${q.id}: oldingi + joriy != jami`); n5 += 3; }
}
ok('I3a', 'F-2 (akt qatorlari: tasdiqlangan, storno ishorali, bekor/qoralama chiqarilgan) = t2_qator_holat.f2_hajm/f2_summa (slichitelniy manbasi), har qator; F-2 summasi noma\'lum belgisi (f2_summa_yoq) = narxsiz qator bor', n4);
ok('I3b', 'F-2 = t2_nakopitelniy_v2 qatori (jami_hajm/jami_summa) = holat; oldingi + joriy = jami, har bargda', n5);
// NULL != 0: narxsiz 1108 — F-2 summasi 0 EMAS, noma'lum belgisi bilan
assert.ok(Number(H[1108].f2_summa_yoq) > 0 && Number(nakQ[1108].f2_summa_nomalum) > 0);
// slichitelniy: TS lib/slichitelniy-vedomost.ts shu holat ustunlarini (f2_hajm, f2_summa, f2_summa_nomalum, f2_summa_yoq) o'qiydi (YAGONA_HOLAT_USTUNLAR)

// --- I4: F-3 ---
let n6 = 0;
for (const [n, ob, , aktlar] of F3) {
  const f3 = (await Q('select bajarilgan_f2_summa::text s, holat, obyekt_id from public.t2_forma3 where id = $1', [(await Q('select id from public.t2_forma3 where raqam = $1', ['F3-' + n]))[0].id]))[0];
  const kut = guruhlar(aktlar).ustamasiz;
  eq(norm(f3.s), matn(kut), `F-3 ${n}: bajarilgan_f2_summa != oracle ustamasiz`);
  eq(norm(f3.s), norm(nak[ob].jami.jami_tasdiqlangan_summa), `F-3 ${n}: != nakopitelniy jami (F-3 barcha tasdiqlangan aktlarni o'z ichiga olgan)`);
  eq(norm(f3.s), matn(jam(aktlar.map(id => ({ ustamasiz: tiyin(norm(paketAkt[id].ustamasiz)), ustamali: 0n, qqs: 0n, qqs_bilan: 0n }))).ustamasiz), `F-3 ${n}: != Σ akt paketlari`);
  const fid = (await Q('select id from public.t2_forma3 where raqam = $1', ['F3-' + n]))[0].id;
  const q = (await Q('select public.t2_forma3_qayta_hisobla_v1($1, $2, 1, null, null, false) as r', [fid, obK[ob]]))[0].r;
  assert.equal(q.ok, true, 'qayta_hisobla: ' + J(q));
  eq([norm(q.yadro.ustamasiz), norm(q.oldingi_ustamasiz)], [matn(kut), matn(kut)], `F-3 ${n}: qayta_hisobla yadrosi != saqlangan`);
  n6 += 5;
}
ok('I4', 'F-3 (t2_forma3.bajarilgan_f2_summa) = Σ F-2 ustamasiz = nakopitelniy jami; t2_forma3_qayta_hisobla_v1 (yagona yadro) saqlangan qiymatga teng', n6);

// --- I5: podval ---
const pod = await Q(`select akt_id, blok, manba, hujjat_pryamye::text p, hujjat_itogo4::text i4, hujjat_nds::text n, hujjat_vsego::text v, itogo4::text itogo4, nk from public.t2_akt_podval order by akt_id, blok`);
let n7 = 0, nullPodval = 0;
for (const row of pod) {
  const p = paketAkt[row.akt_id];
  if (row.v == null) { assert.equal(row.manba, 'smeta'); assert.equal(row.p, null); nullPodval++; continue; }   // smeta podvali: hujjat jamilari NULL (noma'lum, 0 emas)
  eq([norm(row.p), norm(row.i4), norm(row.n), norm(row.v)], [norm(p.ustamasiz), norm(p.ustamali), norm(p.qqs), norm(p.qqs_bilan)], `podval ${row.akt_id}/${row.blok}: hujjat != akt paketi`); n7 += 4;
}
for (const row of pod.filter(r => r.v == null)) eq(Object.fromEntries(Object.entries(row.nk).map(([k, v]) => [k, Number(v)])), Object.fromEntries(Object.entries(NK_OB[11]).map(([k, v]) => [k, Number(v)])), `smeta podvali nk != obyekt nk (akt ${row.akt_id})`) ;
assert.ok(nullPodval >= 2);
ok('I5', 'podval jami (hujjat_pryamye/itogo4/nds/vsego; import va storno ishorali) = akt F-2 paketi; smeta podvali hujjat jamilari NULL (0 emas) va nk = obyekt smeta podvali', n7);

// --- I6: fakt >= F-2 (qator-qator, ishora hisobga olinadi) ---
const faktKam = rows => rows.filter(h => { const f2 = Number(h.f2_hajm), fk = h.fakt_hajm == null ? null : Number(h.fakt_hajm);
  if (f2 === 0) return false; if (fk == null) return true; return Math.sign(fk) !== Math.sign(f2) || Math.abs(fk) < Math.abs(f2); }).map(h => h.qator_id);
eq(faktKam(holat), [], 'fakt < F-2 qatorlar bor: ' + J(faktKam(holat)));
let n8 = 0; for (const h of holat) if (Number(h.f2_hajm) !== 0 && h.f2_summa_yoq == 0 && h.fakt_summa != null) { assert.ok(Math.abs(Number(h.fakt_summa)) >= Math.abs(Number(h.f2_summa)) - 1e-9, `qator ${h.qator_id}: fakt_summa < f2_summa`); n8++; }
ok('I6a', 'fakt >= F-2 har qatorda (hajm ishora bilan; narx malum bo\'lsa summa ham); BL_NORMA (norma bo\'yicha hosila fakt) qatorlar ham', holat.length + n8);
// salbiy nazorat: F-2 ni fakt dan oshirib, detektor aynan shu qatorni topishi shart (tranzaksiya, ROLLBACK)
await db.exec('begin');
await db.query("update public.t2_akt_qator set hajm = 41, summa = 3280 where akt_id = 2001 and qator_id = 2103");
const buzuq = faktKam(await Q('select * from public.t2_qator_holat where obyekt_id = 21'));
await db.exec('rollback');
eq(buzuq, [2103], 'salbiy nazorat: detektor faqat 2103 ni topishi kerak');
eq(faktKam(await Q('select * from public.t2_qator_holat where obyekt_id = 21')), [], 'rollbackdan keyin toza');
ok('I6b', 'salbiy nazorat: F-2 hajmi faktdan oshirilsa detektor aynan o\'sha qatorni topadi (rollback)', 1);

// --- I7: smeta qoldig'i = smeta - F-2 (- almashtirilgan) ---
let n9 = 0; const nullQoldiq = [];
for (const q of S.qator) {
  const h = H[q.id];
  const zam = Number(h.almashtirilgan_hajm);
  if (['rs', 'mat', 'ob'].includes(q.tur)) {
    const k = kutF2(q.id);
    // mustaqil: smeta hajmi - F-2 hajmi (zamena/almashtirilgan bo'lmagan qatorlar uchun), aks holda view ustunlari bilan
    if (!q.zamena && q.id !== 1112) eq(String(Number(h.qoldiq_hajm)), String(q.hajm - Number(k.h) - zam), `qator ${q.id}: qoldiq_hajm != smeta - F-2`);
    eq(String(Number(h.qoldiq_hajm)), String(Number(h.smeta_hajm) - Number(h.f2_hajm) - zam), `qator ${q.id}: qoldiq_hajm formulasi`);
    if (q.summa != null && !q.zamena) eq(norm(h.qoldiq_summa), matn(tiyin(norm(q.summa)) - k.s - (h.almashtirilgan_summa == null ? 0n : tiyin(norm(h.almashtirilgan_summa)))), `qator ${q.id}: qoldiq_summa != smeta - F-2`);
    const nq = nakQ[q.id];
    if (h.qoldiq_summa == null) { nullQoldiq.push({ qator: q.id, holat_qoldiq_summa: h.qoldiq_summa, nakopitelniy_qoldiq_summa: nq.qoldiq_summa, smeta_summa: h.smeta_summa }); eq(String(Number(nq.qoldiq_hajm)), String(Number(h.qoldiq_hajm))); n9 += 1; continue; }
    eq([String(Number(nq.qoldiq_hajm)), norm(nq.qoldiq_summa)], [String(Number(h.qoldiq_hajm)), norm(h.qoldiq_summa)], `qator ${q.id}: nakopitelniy qoldiq != holat qoldiq`); n9 += 3;
  }
}
for (const ob of [11, 12, 21]) {
  const j = nak[ob].jami;
  const bargSmeta = holat.filter(h => h.obyekt_id == ob && ['rs', 'mat', 'ob'].includes(h.tur)).reduce((s, h) => s + (h.smeta_summa == null ? 0n : tiyin(norm(h.smeta_summa))), 0n);
  eq(norm(j.smeta_summa), matn(bargSmeta), `obyekt ${ob}: nakopitelniy smeta jami != Σ barg smeta`);
  const almSum = holat.filter(h => h.obyekt_id == ob && ['rs', 'mat', 'ob'].includes(h.tur)).reduce((s, h) => s + (h.almashtirilgan_summa == null ? 0n : tiyin(norm(h.almashtirilgan_summa))), 0n);
  eq(norm(j.qoldiq_summa), matn(bargSmeta - tiyin(norm(j.jami_tasdiqlangan_summa)) - almSum), `obyekt ${ob}: jami qoldiq != smeta - F-2 - almashtirilgan`);
  const qoldSum = holat.filter(h => h.obyekt_id == ob && ['rs', 'mat', 'ob'].includes(h.tur)).reduce((s, h) => s + (h.qoldiq_summa == null ? 0n : tiyin(norm(h.qoldiq_summa))), 0n);
  eq(norm(j.qoldiq_summa), matn(qoldSum), `obyekt ${ob}: jami qoldiq != Σ qator qoldig'i`); n9 += 3;
}
assert.deepEqual(nullQoldiq.map(x => x.qator), [1108], 'narxsiz qator qoldigi: kutilgan faqat 1108');
// I7b (20270203000105_t2_nakopitelniy_qoldiq_null_v1): narxsiz qatorda smeta summasi NOMA'LUM -> qoldiq_summa NULL (0 emas), holat bilan bir xil
assert.equal(nullQoldiq[0].holat_qoldiq_summa, null); assert.equal(nullQoldiq[0].nakopitelniy_qoldiq_summa, null);
for (const ob of [11, 12, 21]) for (const q of nak[ob].qatorlar) { const h = H[q.qator_id]; if (h && ['rs', 'mat', 'ob'].includes(q.tur) && h.qoldiq_summa == null) assert.equal(q.qoldiq_summa, null, "qator " + q.qator_id + ": nakopitelniy qoldiq_summa NULL bo'lishi kerak"); }
// jami konvensiyasi O'ZGARMAGAN: faqat malum qismlar yig'indisi + narxsiz qator hisoblagichi (yangi bayroq yo'q)
assert.equal(Number(nak[11].jami.smeta_summa_nomalum), 1); n9 += 3;
ok('I7b', "narxsiz qatorda smeta qoldigi: nakopitelniy qoldiq_summa = holat = NULL (0 emas); jami = malum qismlar yig'indisi + smeta_summa_nomalum hisoblagichi", n9);
ok('I7', 'smeta qoldig\'i = smeta - F-2 (- almashtirilgan): qator-qator (holat va nakopitelniy bir xil) va obyekt jami = Σ qatorlar', n9);

// --- I7c: OLD-vs-NEW ekvivalentlik: t2_nakopitelniy_v2 20270203000105 dan OLDIN (haqiqiy .rollback.sql) va KEYIN (haqiqiy .sql) ---
// Butun #826 fixture, har obyekt, ikki rejim (faqat faol / hammasi): har qator/ustun/jami BIR XIL, faqat eski qiymati NOMA'LUMDAN (coalesce(summa,0)) kelgan katak farq qiladi.
{
  const MIG = '20270203000105_t2_nakopitelniy_qoldiq_null_v1';
  const yoz = async f => { for (const x of faylIboralari(f)) await db.exec(x); };
  const chaq = async () => { const out = {}; for (const ob of [11, 12, 21]) for (const faol of [true, false]) { const n = (await Q('select public.t2_nakopitelniy_v2($1, 1, null, 5000, $2, 0) as n', [ob, faol]))[0].n; assert.equal(n.ok, true); delete n.generated_at; out[ob + '/' + (faol ? 'faol' : 'hammasi')] = n; } return out; };
  const farqlar = (a, b, yol = '', out = []) => {
    if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) a.forEach((x, i) => farqlar(x, b[i], yol + '[' + ((x && x.qator_id) ?? i) + ']', out));
    else if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) farqlar(a[k], b[k], yol ? yol + '.' + k : k, out); }
    else if (J(a) !== J(b)) out.push({ yol, eski: a, yangi: b });
    return out;
  };
  const YANGI = await chaq();
  await yoz(MIG + '.rollback.sql');
  const ESKI = await chaq();
  assert.ok(!(await Q("select pg_get_functiondef('public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure) as d"))[0].d.includes('nakop_null_v1'), "rollback eski ta'rifni tiklamadi");
  await yoz(MIG + '.sql'); await yoz(MIG + '.sql');                  // qayta qo'llash (idempotent: ikkinchi marta ham xato bermaydi)
  eq(farqlar(YANGI, await chaq()), [], "rollback -> qayta qo'llash natijani o'zgartirdi");
  const F = farqlar(ESKI, YANGI);
  // 1108 (narxsiz material, ikkala rejim) va 1101 (Razdel 1: fixture rollup'i bitta daraja — ichki rz 1102/1110 summasi NULL, shuning uchun 1101 summasi ham NOMA'LUM; faqat 'hammasi' rejimida qatorga kiradi)
  const kutilgan = [{ yol: '11/faol.qatorlar[1108].qoldiq_summa', eski: 0, yangi: null }, { yol: '11/hammasi.qatorlar[1101].qoldiq_summa', eski: 0, yangi: null }, { yol: '11/hammasi.qatorlar[1108].qoldiq_summa', eski: 0, yangi: null }];
  eq(F, kutilgan, 'OLD-vs-NEW: faqat narxsiz qator (1108; hammasi-rejimida yigma 1101 ham) qoldiq_summa: 0 -> NULL; boshqa HAMMA katak bir xil. Farqlar: ' + J(F));
  let nKatak = 0; for (const k of Object.keys(ESKI)) nKatak += J(ESKI[k]).split('":').length - 1;
  ok('I7c', "OLD-vs-NEW (haqiqiy rollback.sql / .sql): butun fixture, 3 obyekt x 2 rejim — faqat 11/qator 1108 (+ 'hammasi' rejimida yig'ma 1101) qoldiq_summa 0 -> NULL; qolgan barcha qator/ustun/jami bir xil; rollback va qayta qo'llash idempotent", nKatak);
}

// ───────────────────────────── 6. hisobot ─────────────────────────────
if (process.env.PTO_SNAPSHOT) {   // OLD-vs-NEW ekvivalentlik uchun to'liq holat surati (vaqt tamg'alari chiqarilgan)
  const toza = rows => rows.map(r => Object.fromEntries(Object.entries(r).filter(([k]) => !/(^|_)(yaratildi|yangilandi|created_at|updated_at|at)$/.test(k))));
  const surat = {
    reestr: toza(await Q("select akt_id, shartnoma_id, kompaniya_id, raqam, davr, oy::text, qqssiz::text, qqs::text, qqs_bilan::text, holat, holat_matn, kim, forma3_id from public.t2_f2_reestr_jami order by akt_id, id")),
    reestrJavob, paketAkt,
    nak,
    holat: toza(await Q('select * from public.t2_qator_holat order by qator_id')),
    forma3: toza(await Q('select * from public.t2_forma3 order by id')), forma3Akt: await Q('select forma3_id, akt_id from public.t2_forma3_akt order by 1, 2'),
    podval: toza(await Q('select akt_id, blok, manba, ishora, nk::text, hujjat_pryamye::text, hujjat_itogo4::text, hujjat_nds::text, hujjat_vsego::text from public.t2_akt_podval order by akt_id, blok')),
    akt: toza(await Q('select id, obyekt_id, holat, lifecycle_status, hujjat_jami::text, oy::text from public.t2_akt order by id')),
    invariantlar: NATIJA.map(x => ({ id: x.id, holat: x.holat })),
  };
  writeFileSync(process.env.PTO_SNAPSHOT, JSON.stringify(surat));
}
console.log(J(NATIJA.map(x => ({ id: x.id, holat: x.holat, tekshiruv: x.tekshiruv, ...(x.sabab ? { sabab: x.sabab.slice(0, 120) } : {}) })), null, 1));
console.log('KUTILGAN BUZILISHLAR:', J(BUZ.map(b => ({ id: b.id, dalil: b.dalil })), null, 1));
assert.ok(NATIJA.length >= 10);
