// 20270303150200_t2_f2_imzolangan_jami_v1: 20270303150100 ustida qo'llanadi, hech bir summani o'zgartirmaydi, takror qo'llansa o'zgarmaydi, acceptance yashil, rollback AYNAN eski ta'riflar.
// Yuritish: PGLITE_DIR=<@electric-sql/pglite> node supabase/tests/f2-imzo-pglite.mjs   (hamma ko'rinishdagi summalar: rollar/f2-muzlatish.mjs)
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { bazaQur, kutayotganmi } from './lib/quruvchi-bootstrap.mjs';
import { fayllar } from './lib/migratsiya-yuklash.mjs';

const D = process.env.PGLITE_DIR; if (!D) throw new Error('PGLITE_DIR kerak');
const { PGlite } = await import(pathToFileURL(`${D}/dist/index.js`)); const { pg_trgm } = await import(pathToFileURL(`${D}/dist/contrib/pg_trgm.js`));
const NOM = '20270303150200_t2_f2_imzolangan_jami_v1', o = (q) => readFileSync(new URL(`../migrations/${NOM}${q}.sql`, import.meta.url), 'utf8');
let xato = 0; const ok = (nom, s, izoh = '') => { if (!s) xato++; console.log(`${s ? 'PASS' : 'FAIL'} ${nom}${s ? '' : ' ' + izoh}`); };
const { db } = await bazaQur(PGlite, { rejim: 'prod', ext: { pg_trgm } }); const q = async (s, p) => (await db.query(s, p)).rows;
for (const f of fayllar.filter((x) => kutayotganmi(x) && x < NOM)) { await db.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')); await db.exec('reset role; set search_path = public'); }
// Uydirma: 1 000 000 so'mlik F-2 (961), uning tuzatuv stornosi (962), qisman minus akt (963), qoralama (964), QQS i reestrda mos emas (965), ichida storno bor (966).
await db.exec(`set session_replication_role = replica;
insert into t2_kompaniya(id, kod, nom) values (904, 'sinov-4', 'Sinov 4'); insert into t2_obyekt(id, kompaniya_id, nom) values (914, 904, 'I'); insert into t2_shartnoma(id, kompaniya_id, raqam) values (944, 904, 'I-1');
insert into t2_qator(id, obyekt_id, kompaniya_id, tur, kat, nom, birlik, hajm, narx, summa, versiya_holat) values (924, 914, 904, 'rs', 'МАТ', 'Beton', 'm3', 100, 1000000, 100000000, 'faol');
insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status, correction_of_akt_id) values (961, 914, 904, 'f2', '1', '2026-01-01', 'tasdiqlangan', 'approved', null), (962, 914, 904, 'f2', '1-П', '2026-02-01', 'tasdiqlangan', 'approved', 961),
  (963, 914, 904, 'f2', '1-Q', '2026-03-01', 'tasdiqlangan', 'approved', 961), (964, 914, 904, 'f2', '4', '2026-03-01', 'qoralama', 'draft', null), (965, 914, 904, 'f2', '5', '2026-03-01', 'tasdiqlangan', 'approved', null), (966, 914, 904, 'f2', '6', '2026-04-01', 'tasdiqlangan', 'approved', null);
insert into t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, certified_quantity, certified_unit_price, certified_amount, raw_snapshot) select a, 924, 914, 904, h, 1000000, h, 1000000, h * 1000000, s::jsonb
  from (values (961, 1, null), (962, -1, null), (963, -0.5, null), (964, 1, null), (965, 1, null), (966, 1, null), (966, -1, '{"stornoOf": 965}')) v(a, h, s);
insert into t2_f2_reestr_jami(kompaniya_id, shartnoma_id, akt_id, raqam, oy, qqssiz, qqs_bilan, holat, kim) values (904, 944, 961, '1', '2026-01-01', 1500000, 1680000, 'faol', 'actor:1'), (904, 944, 965, '5', '2026-01-01', 1500000, 1600000, 'faol', 'actor:1'), (904, 944, 966, '6', '2026-01-01', 1500000, 1680000, 'faol', null);
-- 971: ikki qisman storno (972, 973) birga to'liq qaytaradi. 981 tuzatuvchi F-2 (asli 965), qoralama stornosi 983. 982 ning stornosini (984) buyurtmachi qabul qilgan.
insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status, correction_of_akt_id, hujjat_jami) select a, 914, 904, 'f2', a::text, ('2027-01-01'::date + make_interval(months => n))::date, h, case h when 'qoralama' then 'draft' else 'approved' end, c, j
  from (values (971, 1, 'tasdiqlangan', null, 1e6), (972, 2, 'tasdiqlangan', null, -4e5), (973, 3, 'tasdiqlangan', null, -6e5), (981, 4, 'tasdiqlangan', 965, 1e6), (982, 5, 'tasdiqlangan', null, 1e6), (983, 6, 'qoralama', null, -1e6), (984, 7, 'tasdiqlangan', null, -1e6)) v(a, n, h, c, j);
insert into t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, certified_quantity, certified_unit_price, certified_amount, raw_snapshot) select a, 924, 914, 904, h, 1000000, h, 1000000, h * 1000000, case when s is null then null else jsonb_build_object('source', 'storno', 'stornoOf', s) end
  from (values (971, 1, null), (972, -0.4, 971), (973, -0.6, 971), (981, 1, null), (982, 1, null), (983, -1, 981), (984, -1, 982)) v(a, h, s);
insert into t2_f2_reestr_jami(kompaniya_id, shartnoma_id, akt_id, raqam, oy, qqssiz, qqs_bilan, holat, kim) select 904, 944, a, a::text, '2027-01-01', 1500000, 1680000, 'faol', 'actor:1' from unnest(array[971, 981, 982]) a;
insert into t2_tomon_taqdim(aloqa_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, manba_jadval, manba_id, nom, holat, taqdim_actor_id) values (1, 904, 905, 'f2', 't2_akt', 984, 'F-2', 'qabul', 1);
set session_replication_role = origin;`);
const rasm = async () => JSON.stringify(await q(`select oid::regprocedure::text f, pg_get_functiondef(oid) d, proacl::text a from pg_proc where pronamespace = 'public'::regnamespace and (proname in ('_t2_summa_paket_v1', '_t2_akt_podval_muzlat_v1', '_t2_f2_ustama_aktlar_v1', 't2_raqam_hisob_izoh_v1') or proname like '%imzo%') order by 1`));
const holat = async () => JSON.stringify([await q(`select * from t2_akt_podval order by akt_id, blok`), await q(`select * from t2_akt_qator order by id`), await q(`select count(*)::int n from t2_audit_log`)]);
const jami = async () => (await q(`select a.id::int, x.paket->>'ustamali' u, x.paket->>'qqs' n, x.paket->>'qqs_bilan' b, x.paket->'ustama'->>'vsego' v from t2_akt a, _t2_summa_paket_v1(array[a.obyekt_id], 'aktlar', array[a.id]) x where a.kompaniya_id = 904 order by 1`)).map((x) => [x.id, ...[x.u, x.n, x.b, x.v].map(Number)]);
const tikla = async (ids, yoz = false, t = {}) => (await q(`select _t2_f2_imzo_tikla_v1($1::bigint[], $2, $3::jsonb) x`, [ids, yoz, yoz ? { kim: 'sinovchi', summa: { 961: 1680000, 971: 1680000, 981: 1680000, 982: 1680000 }, ...t } : null]))[0].x;
const sabab = async (ids, yoz, t) => { try { const x = await tikla(ids, yoz, t); return x.rad.map((y) => y.sabab); } catch (e) { return e.message; } };
const [eski, h0, j0] = [await rasm(), await holat(), await jami()], bir = (j, id) => j.find((x) => x[0] === id).slice(1);

await db.exec(o('')); const yangi = await rasm(); ok("qo'llandi, funksiyalar o'zgardi", yangi !== eski); ok("migratsiyaning o'zi bironta summa yoki yozuvni o'zgartirmaydi", (await holat()) === h0 && JSON.stringify(await jami()) === JSON.stringify(j0));
await db.exec(o('')); ok("takror qo'llash hech narsani o'zgartirmaydi", (await rasm()) === yangi && (await holat()) === h0);
const kor = await tikla([961, 964, 965, 966, 999]);
ok("ko'rish: oldingi va reestrdagi summa aytiladi, bazada o'zgarish yo'q", kor.aktlar.length === 1 && Number(kor.aktlar[0].oldin) === bir(j0, 961)[2] && Number(kor.aktlar[0].keyin) === 1680000 && !kor.yozildi && (await holat()) === h0, JSON.stringify(kor));
ok("noto'g'ri nishonlar sababi bilan rad", JSON.stringify(kor.rad.map((x) => [x.akt_id, x.sabab])) === JSON.stringify([[964, 'TASDIQLANGAN_F2_EMAS'], [965, 'REESTR_QQS_MOS_EMAS'], [966, 'ICHIDA_STORNO_BOR'], [999, 'TASDIQLANGAN_F2_EMAS']]), JSON.stringify(kor.rad));
ok("yozish: kim va summa aytilmasa, summa boshqa bo'lsa, tuzatuvchi F-2 alohida ko'rsatilmasa yozilmaydi", /IMZO_TASDIQ_KERAK/.test(await sabab([961], true, { kim: ' ' })) && /IMZO_TASDIQ_KERAK/.test(await sabab([961], true, { summa: null }))
  && JSON.stringify([await sabab([961], true, { summa: { 961: 1680001 } }), await sabab([981], true), await sabab([982], true, { tuzatuvchi: [981] })]) === JSON.stringify([['TASDIQLANGAN_SUMMA_MOS_EMAS'], ['TUZATUVCHI_F2_ALOHIDA_TASDIQ'], ['STORNOSINI_BUYURTMACHI_QABUL_QILGAN']]) && (await holat()) === h0);
const tz = (await tikla([981])).aktlar[0]; ok("ko'rigida tuzatuvchi ekani va qoralama stornosi aytiladi", tz.tuzatuvchi_asli === 965 && JSON.stringify(tz.qoralama_storno) === '[983]', JSON.stringify(tz));
ok("to'liq storno topildi, qismani tegilmasligi aytildi", JSON.stringify(kor.aktlar[0].storno.map((x) => [x.akt_id, x.toliq]).sort()) === '[[962,true],[963,false]]', JSON.stringify(kor.aktlar[0].storno));
const y = await tikla([961], true), j1 = await jami();
ok('yozildi: F-2 va stornosi imzolangan summada, tarkibiy jami ham', y.ok && JSON.stringify([bir(j1, 961), bir(j1, 962)]) === JSON.stringify([[1500000, 180000, 1680000, 1680000], [-1500000, -180000, -1680000, -1680000]]), JSON.stringify(j1));
ok('boshqa aktlar tiyinigacha joyida', JSON.stringify([963, 964, 965, 966].map((i) => bir(j1, i))) === JSON.stringify([963, 964, 965, 966].map((i) => bir(j0, i))));
ok("akt qatorlariga tegilmadi, auditda bitta yozuv", JSON.stringify(JSON.parse(await holat())[1]) === JSON.stringify(JSON.parse(h0)[1]) && (await q(`select count(*)::int n from t2_audit_log where amal_turi = 'f2_imzo_tikla' and kompaniya_id = 904 and kim = 'egasi:sinovchi'`))[0].n === 1);
{ const z = await tikla([971], true), jz = await jami(), n = [971, 972, 973].map((i) => bir(jz, i)); ok("ikki qisman storno birga hammasini qaytarsa jami aynan nol", z.ok && JSON.stringify(z.aktlar[0].storno.map((x) => [x.akt_id, x.toliq])) === '[[972,false],[973,true]]' && n[0].every((_, i) => Math.round((n[0][i] + n[1][i] + n[2][i]) * 100) === 0) && n[0][2] === 1680000, JSON.stringify([z, n])); }
// Tahlil yig'indisidagi tuzatma: davr, belgi faolligi va «faqat resurslar» sharti (har biri olib tashlansa shu yer qizaradi).
{ const farq = async (o, h, dan, gacha, res = false) => (await q(`select _t2_f2_imzo_farq_v1($1, $2::jsonb, $3::date, $4::date, null, $5) x`, [o, h, dan, gacha, res]))[0].x, nol = { nds: 0, vsego: 0, itogo4: 0 };
  const yan = await farq(914, nol, '2026-01-01', '2026-01-31'); ok('tuzatma davr ichidagi aktga qo\'shiladi, davrdan tashqarida yo\'q', Number(yan.vsego) > 0 && JSON.stringify([await farq(914, nol, '2025-01-01', '2025-12-31'), await farq(914, nol, '2030-01-01', null)]) === JSON.stringify([nol, nol]), JSON.stringify(yan));
  await db.exec(`set session_replication_role = replica; update t2_akt_qator set certified_amount = 1000001 where akt_id = 961; set session_replication_role = origin`);
  ok("qatorlari o'zgargan aktning belgisi faol emas: tuzatma ham yo'q", JSON.stringify(await farq(914, nol, '2026-01-01', '2026-01-31')) === JSON.stringify(nol)); await db.exec(`set session_replication_role = replica; update t2_akt_qator set certified_amount = 1000000 where akt_id = 961; set session_replication_role = origin`);
  // 991: resurs 1 000 000 + resurssiz ish 500 000. Moliya tahlili faqat resurslarni yig'adi, shunda ham yakun imzolangan jami bo'lishi kerak.
  await db.exec(`set session_replication_role = replica; insert into t2_obyekt(id, kompaniya_id, nom) values (916, 904, 'R'); insert into t2_qator(id, obyekt_id, kompaniya_id, tur, kat, nom, birlik, hajm, narx, summa, versiya_holat) values (926, 916, 904, 'rs', 'МАТ', 'Beton', 'm3', 1, 1000000, 1000000, 'faol'), (927, 916, 904, 'bl', 'МАШ', 'Resurssiz ish', 'm3', 1, 500000, 500000, 'faol');
  insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status) values (991, 916, 904, 'f2', '991', '2026-01-01', 'tasdiqlangan', 'approved'); insert into t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, certified_quantity, certified_unit_price, certified_amount) values (991, 926, 916, 904, 1, 1000000, 1, 1000000, 1000000), (991, 927, 916, 904, 1, 500000, 1, 500000, 500000); set session_replication_role = origin;
  select _t2_akt_podval_muzlat_v1(991, true); select _t2_f2_muhr_yoz_v1(991, '', 2500000, 300000, 2800000, 'reestr');`);
  const cats = (mash) => ({ chel: 0, mash, mat: 1000000, ob: 0, mk: 0, kab: 0, bez: 0 }), his = async (c) => (await q(`select t2_nakrutka_hisobla_v1($1::jsonb, nk) x from t2_akt_podval where akt_id = 991`, [c]))[0].x;
  ok("«faqat resurslar» yig'indisida ham, to'liq yig'indida ham yakun imzolangan jami", JSON.stringify([await farq(916, await his(cats(0)), null, null, true), await farq(916, await his(cats(500000)), null, null, false)].map((x) => [x.itogo4, x.vsego].map(Number))) === '[[2500000,2800000],[2500000,2800000]]');
  await db.exec(`set session_replication_role = replica; delete from t2_akt_podval where akt_id = 991; delete from t2_akt_qator where akt_id = 991; delete from t2_akt where id = 991; set session_replication_role = origin`); }
{ const m0 = await jami(); const yoz = (s) => db.exec(s).then(() => 'ok').catch((e) => e.message);
  ok("qaytarilmagan F-2 (965) da puli bor qator to'liq qaytarilganlari bo'lsa ham yopiq", /F2_QABUL_QILINGAN: Beton/.test(await yoz(`select _t2_akt_podval_muzlat_v1(965, true); update t2_qator set transport_usul = 'narx_ichida' where id = 924`)) && JSON.stringify(await jami()) === JSON.stringify(m0)); }
await db.exec(`insert into t2_nakrutka_koef(kompaniya_id, koef_kod, qiymat) values (904, 'РИСК', 7)`); const j2 = await jami();
ok("foiz o'zgardi: imzolanganlar joyida, qoralama o'zgardi", JSON.stringify([bir(j2, 961), bir(j2, 962)]) === JSON.stringify([bir(j1, 961), bir(j1, 962)]) && bir(j2, 964)[2] !== bir(j1, 964)[2]); await db.exec(`delete from t2_nakrutka_koef where kompaniya_id = 904`);
const acc = await q(o('.acceptance')); ok(`acceptance (${acc.length} qator)`, acc.length === 7 && acc.every((x) => x.ok) && acc.some((x) => /imzolangan F-2/.test(x.nom) && x.tekshirilgan === 3), JSON.stringify(acc));
await db.exec(o('.rollback')); ok("rollback: ta'riflar aynan eski, F-2 yana qatorlardan hisoblanadi", (await rasm()) === eski && bir(await jami(), 961)[2] === bir(j0, 961)[2]);
await db.exec(o('.rollback')); ok('takror rollback xavfsiz', (await rasm()) === eski);
await db.exec(o('')); ok("qayta qo'llansa tiklangan summa ham qaytadi", JSON.stringify(bir(await jami(), 961)) === JSON.stringify(bir(j1, 961)));
console.log(xato ? `\n${xato} ta xato` : '\nHammasi joyida'); process.exit(xato ? 1 : 0);
