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
set session_replication_role = origin;`);
const rasm = async () => JSON.stringify(await q(`select oid::regprocedure::text f, pg_get_functiondef(oid) d, proacl::text a from pg_proc where pronamespace = 'public'::regnamespace and (proname in ('_t2_summa_paket_v1', '_t2_akt_podval_muzlat_v1', '_t2_f2_ustama_aktlar_v1', 't2_raqam_hisob_izoh_v1') or proname like '%imzo%') order by 1`));
const holat = async () => JSON.stringify([await q(`select * from t2_akt_podval order by akt_id, blok`), await q(`select * from t2_akt_qator order by id`), await q(`select count(*)::int n from t2_audit_log`)]);
const jami = async () => (await q(`select a.id::int, x.paket->>'ustamali' u, x.paket->>'qqs' n, x.paket->>'qqs_bilan' b, x.paket->'ustama'->>'vsego' v from t2_akt a, _t2_summa_paket_v1(array[a.obyekt_id], 'aktlar', array[a.id]) x where a.kompaniya_id = 904 order by 1`)).map((x) => [x.id, ...[x.u, x.n, x.b, x.v].map(Number)]);
const tikla = async (ids, yoz = false) => (await q(`select _t2_f2_imzo_tikla_v1($1::bigint[], $2) x`, [ids, yoz]))[0].x;
const [eski, h0, j0] = [await rasm(), await holat(), await jami()], bir = (j, id) => j.find((x) => x[0] === id).slice(1);

await db.exec(o('')); const yangi = await rasm(); ok("qo'llandi, funksiyalar o'zgardi", yangi !== eski); ok("migratsiyaning o'zi bironta summa yoki yozuvni o'zgartirmaydi", (await holat()) === h0 && JSON.stringify(await jami()) === JSON.stringify(j0));
await db.exec(o('')); ok("takror qo'llash hech narsani o'zgartirmaydi", (await rasm()) === yangi && (await holat()) === h0);
const kor = await tikla([961, 964, 965, 966, 999]);
ok("ko'rish: oldingi va reestrdagi summa aytiladi, bazada o'zgarish yo'q", kor.aktlar.length === 1 && Number(kor.aktlar[0].oldin) === bir(j0, 961)[2] && Number(kor.aktlar[0].keyin) === 1680000 && !kor.yozildi && (await holat()) === h0, JSON.stringify(kor));
ok("noto'g'ri nishonlar sababi bilan rad", JSON.stringify(kor.rad.map((x) => [x.akt_id, x.sabab])) === JSON.stringify([[964, 'TASDIQLANGAN_F2_EMAS'], [965, 'REESTR_QQS_MOS_EMAS'], [966, 'ICHIDA_STORNO_BOR'], [999, 'TASDIQLANGAN_F2_EMAS']]), JSON.stringify(kor.rad));
ok("to'liq storno topildi, qismani tegilmasligi aytildi", JSON.stringify(kor.aktlar[0].storno.map((x) => [x.akt_id, x.toliq]).sort()) === '[[962,true],[963,false]]', JSON.stringify(kor.aktlar[0].storno));
const y = await tikla([961], true), j1 = await jami();
ok('yozildi: F-2 va stornosi imzolangan summada, tarkibiy jami ham', y.ok && JSON.stringify([bir(j1, 961), bir(j1, 962)]) === JSON.stringify([[1500000, 180000, 1680000, 1680000], [-1500000, -180000, -1680000, -1680000]]), JSON.stringify(j1));
ok('boshqa aktlar tiyinigacha joyida', JSON.stringify([963, 964, 965, 966].map((i) => bir(j1, i))) === JSON.stringify([963, 964, 965, 966].map((i) => bir(j0, i))));
ok("akt qatorlariga tegilmadi, auditda bitta yozuv", JSON.stringify(JSON.parse(await holat())[1]) === JSON.stringify(JSON.parse(h0)[1]) && (await q(`select count(*)::int n from t2_audit_log where amal_turi = 'f2_imzo_tikla' and kompaniya_id = 904`))[0].n === 1);
await db.exec(`insert into t2_nakrutka_koef(kompaniya_id, koef_kod, qiymat) values (904, 'РИСК', 7)`); const j2 = await jami();
ok("foiz o'zgardi: imzolanganlar joyida, qoralama o'zgardi", JSON.stringify([bir(j2, 961), bir(j2, 962)]) === JSON.stringify([bir(j1, 961), bir(j1, 962)]) && bir(j2, 964)[2] !== bir(j1, 964)[2]); await db.exec(`delete from t2_nakrutka_koef where kompaniya_id = 904`);
const acc = await q(o('.acceptance')); ok(`acceptance (${acc.length} qator)`, acc.length === 7 && acc.every((x) => x.ok) && acc.some((x) => /imzolangan F-2/.test(x.nom) && x.tekshirilgan === 2), JSON.stringify(acc));
await db.exec(o('.rollback')); ok("rollback: ta'riflar aynan eski, F-2 yana qatorlardan hisoblanadi", (await rasm()) === eski && bir(await jami(), 961)[2] === bir(j0, 961)[2]);
await db.exec(o('.rollback')); ok('takror rollback xavfsiz', (await rasm()) === eski);
await db.exec(o('')); ok("qayta qo'llansa tiklangan summa ham qaytadi", JSON.stringify(bir(await jami(), 961)) === JSON.stringify(bir(j1, 961)));
console.log(xato ? `\n${xato} ta xato` : '\nHammasi joyida'); process.exit(xato ? 1 : 0);
