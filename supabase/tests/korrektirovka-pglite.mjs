// KORREKTIROVKA va F-2 chegara ogohlantirishlari (20270303220000): HAQIQIY funksiyalar ustida (baseline + hamma migratsiya), ma'lumot to'liq uydirma. Prodga ulanmaydi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/korrektirovka-pglite.mjs     (ixtiyoriy: SINOV_SNAP=<fayl.tgz> tezroq)
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const RT = process.env.PGLITE_DIR;
const { PGlite } = await import(RT ? pathToFileURL(resolve(RT, 'dist/index.js')).href : '@electric-sql/pglite');
const NOM = '20270303220000_t2_korrektirovka_v1'; const mig = (q = '') => readFileSync(new URL(`../migrations/${NOM}${q}.sql`, import.meta.url), 'utf8');
const SNAP = process.env.SINOV_SNAP; let db;
if (SNAP && existsSync(SNAP)) db = new PGlite({ loadDataDir: new Blob([readFileSync(SNAP)]) });
else {
  db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db);
  if (SNAP) writeFileSync(SNAP, Buffer.from(await (await db.dumpDataDir('gzip')).arrayBuffer()));
}
await db.exec(`create or replace function public.t2_manba_belgila(text) returns void language sql as $$ select $$`); // prodda bor, repoda yo'q (trigger belgisi)
await db.exec(mig()); // ikkinchi marta: fayl qayta qo'llansa ham xato bermaydi

let checks = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; }; const ok = (c, m) => { assert.ok(c, m); checks++; };
const sql = async (s, p = []) => (await db.query(s, p)).rows; const one = async (s, p = []) => (await sql(s, p))[0];
const id = async (s, p = []) => Number((await one(s, p)).id); const son = (x) => (x == null ? null : Number(x)); const op = () => crypto.randomUUID();
const J = (x) => JSON.stringify(x);

// ── sahna
const odam = (l) => id(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, [l]);
const komp = (n) => id(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $1, true) returning id`, [n]);
const K = await komp('SINOVK'), X = await komp('SINOVX'); const U = {};
for (const [k, r, komp_] of [['boss', 'boss', K], ['pto', 'pto', K], ['kuzatuvchi', 'kuzatuvchi', K], ['begona', 'boss', X]]) { U[k] = await odam('kor_' + k); await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [U[k], komp_, r]); }
const L = await id(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov loyiha') returning id`, [K]);
const O = await id(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom) values ($1, $2, 'Sinov obyekt') returning id`, [K, L]);
const OX = await id(`insert into t2_obyekt(kompaniya_id, nom) values ($1, 'Begona obyekt') returning id`, [X]);
const SH = await id(`insert into t2_shartnoma(kompaniya_id, loyiha_id, raqam, nom, jami_nds_bilan, holat, sana, izoh) values ($1, $2, 'SH-1', 'Sinov shartnoma', 50000000, 'faol', '2026-01-10', '2026 yil qismi; 2027 yil qismi alohida') returning id`, [K, L]);
await sql(`insert into t2_shartnoma_bog(shartnoma_id, obyekt_id, holat) values ($1, $2, 'faol')`, [SH, O]);
let tartib = 0;
const qator = (o, tur, nom, x = {}) => { const u = { ...(x.hajm != null && x.narx != null ? { summa: x.hajm * x.narx } : {}), obyekt_id: o, kompaniya_id: o === O ? K : X, tur, nom, tartib: ++tartib, daraja: 0, ...x }; const k = Object.keys(u);
  return id(`insert into t2_qator(${k}) values (${k.map((_, i) => '$' + (i + 1))}) returning id`, Object.values(u)); };
/** Ish + bitta material: material hajmi = ish hajmi x norma. */
const ish = async (nom, ota, hajm, narx, norma = 1, x = {}, o = O) => { const b = await qator(o, 'bl', nom, { ota_id: ota, birlik: 'm3', hajm, ...x }); const m = await qator(o, 'mat', nom + ' materiali', { ota_id: b, birlik: 'm3', hajm: hajm == null ? null : hajm * norma, narx, norma, kat: 'МАТ', ...x }); return { b, m }; };
const RZ = await qator(O, 'rz', 'Poydevor'), RS = await qator(O, 'rz', 'Favvora (svod)');
const A = await ish('Beton', RZ, 100, 1000), B = await ish('Qazish', RZ, 50, 200), C = await ish('Suvoq', RZ, 40, 500), S1 = await ish('Favvora ishi', RS, 10, 1000000);
const Q = await ish('Qo‘shimcha devor', RZ, 20, 3000, 1, { qoshimcha: true, change_type: 'ADDITIONAL' }), N = await ish('Narxsiz qo‘shimcha', RZ, 5, null, 1, { qoshimcha: true, change_type: 'ADDITIONAL' });
const Z = await ish('Yangi suvoq', RZ, 30, 800, 1, { zamena: true, change_type: 'REPLACEMENT', replaces_line_id: C.b });
eq(son((await one('select summa from t2_qator where id = $1', [A.m])).summa), 100000, 'sahna: smeta summasi 100 x 1000');
const fakt = (q, h) => sql(`with a as (insert into t2_akt(kompaniya_id, obyekt_id, tur, oy, holat, raqam) values ($1, $2, 'fakt', '2026-11-01', 'tasdiqlangan', gen_random_uuid()::text) returning id) insert into t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm) select a.id, $3, $2, $1, $4 from a`, [K, O, q, h]);
const f2 = async (qat, holat = 'qoralama', raqam = 'F') => { const a = await id(`insert into t2_akt(kompaniya_id, obyekt_id, tur, oy, holat, raqam, lifecycle_approved_at) values ($1, $2, 'f2', '2026-11-01', $3, $4, case when $3 = 'tasdiqlangan' then now() - interval '2 day' end) returning id`, [K, O, holat, raqam]);
  for (const [q, h, n] of qat) await sql(`insert into t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, certified_quantity, certified_unit_price, certified_amount) values ($1, $2, $3, $4, $5, $6, $5, $6, $7)`, [a, q, O, K, h, n ?? null, n == null ? null : h * n]); return a; };
const nomzod = async (u = U.pto, k = K, o = O) => (await one('select t2_korrektirovka_nomzod_v1($1, $2, $3) v', [k, u, o])).v;
const ol = async (p = null, u = U.pto, k = K, o = O) => (await one('select t2_korrektirovka_ol_v1($1, $2, $3, $4) v', [k, u, o, p])).v;
const yoz = async (amal, yuk = {}, { p = null, v = null, u = U.pto, k = K, o = O, o_id = op() } = {}) => (await one('select t2_korrektirovka_yoz_v1($1, $2, $3, $4, $5, $6, $7, $8) v', [k, u, o, p, amal, J(yuk), v, o_id])).v;
const ogoh = async (a = null, qat = null, u = U.pto, k = K, o = O) => (await one('select t2_f2_ogoh_v1($1, $2, $3, $4, $5) v', [k, u, o, a, qat == null ? null : J(qat)])).v;
const paket = async (qat) => (await one(`select paket from _t2_summa_paket_v1(array[$1]::bigint[], 'qoralama_yangi', null, null, null, $2)`, [O, J(qat.map(([q, h, n]) => ({ qator_id: q, certified_quantity: h, certified_unit_price: n, certified_amount: h * n })))])).paket;
const asl = async () => (await one(`select md5(string_agg(t::text, '|' order by id)) h from t2_qator t where obyekt_id = $1`, [O])).h;
const kodlar = (r) => r.ogohlar.map((x) => x.kod); const top = (r, k) => r.ogohlar.find((x) => x.kod === k);

// 1) nomzodlar: fakt 130 > smeta 100; 12 ta bajarilmadi; qo'shimcha; zamena. Resurs qatorlari alohida chiqmaydi
await fakt(A.b, 130); await fakt(Q.b, 24);
await sql(`insert into t2_qator_bajarilmadi(kompaniya_id, obyekt_id, qator_id, hajm, sabab_kod, actor_id, operation_id) values ($1, $2, $3, 12, 'buyurtmachi_chiqardi', $4, $5)`, [K, O, B.b, U.pto, op()]);
const h0 = await asl(); let n = await nomzod();
eq(Object.fromEntries(n.nomzodlar.map((x) => [x.nom, [x.tur, son(x.taklif_hajm)]])), { Beton: ['oshgan', 30], Qazish: ['kamaygan', -12], 'Qo‘shimcha devor': ['qoshimcha', 24], 'Narxsiz qo‘shimcha': ['qoshimcha', 5], 'Yangi suvoq': ['zamena', 30] });
const nz = n.nomzodlar.find((x) => x.tur === 'zamena'); eq([nz.asl_qator_id, son(nz.asl_farq_hajm), nz.asl_nom, nz.bolim], [C.b, -30, 'Suvoq', 'Poydevor'], 'birlik bir xil: 30 m3 almashdi');
await assert.rejects(nomzod(U.begona)); checks++; eq((await nomzod(U.begona, X)).code, 'TOPILMADI', 'begona o‘z kompaniyasi nomidan ham ko‘rmaydi');

// 2) paket: yaratish, ruxsat, versiya, takror so'rov
const o1 = op(); let r = await yoz('yarat', { nom: '1-korrektirovka' }, { o_id: o1 }); eq([r.ok, r.raqam, r.holat, r.versiya], [true, 'K-1', 'qoralama', 1]); const P = r.id;
r = await yoz('yarat', { nom: '1-korrektirovka' }, { o_id: o1 }); eq([r.id, r.takror], [P, true]); eq((await yoz('holat', {}, { o_id: o1, p: P, v: 1 })).code, 'OPERATION_ID_BAND');
await assert.rejects(yoz('yarat', { nom: 'x' }, { u: U.kuzatuvchi }), /PERMISSION_DENIED/); checks++; await assert.rejects(yoz('yarat', { nom: 'x' }, { u: U.begona })); checks++;
eq((await yoz('yarat', { nom: 'x' }, { u: U.begona, k: X })).code, 'TOPILMADI'); eq((await yoz('yarat', { nom: '2', raqam: ' k-1 ' })).code, 'RAQAM_BAND');
eq((await yoz('sarlavha', { nom: 'a', raqam: 'b' }, { p: P, v: 9 })).code, 'VERSIYA_ZIDDIYAT');
const tanlov = n.nomzodlar.map((x) => ({ qator_id: x.qator_id, farq_hajm: x.taklif_hajm, asl_farq_hajm: x.asl_farq_hajm, asos_matn: x.tur === 'oshgan' ? 'Geodeziya o‘lchovi' : null }));
r = await yoz('qator_qosh', { qatorlar: [...tanlov, { tur: 'yozma', nom: 'Ma’muriy bino zinapoyasi', birlik: 'm2', farq_hajm: 7, joy: 'Kirish', sabab_tur: 'loyihada_yoq' }] }, { p: P, v: 1 }); eq([r.ok, r.soni, r.versiya], [true, 6, 2]);
r = await yoz('qator_qosh', { qatorlar: tanlov }, { p: P, v: 2 }); eq([r.soni, r.versiya], [0, 3], 'ro‘yxatda bor qator takror qo‘shilmaydi');
eq((await nomzod()).nomzodlar.length, 0, 'paketdagi hajm nomzodlardan chiqadi'); await fakt(A.b, 5); eq((await nomzod()).nomzodlar.map((x) => [x.nom, son(x.taklif_hajm), son(x.paketda)]), [['Beton', 5, 30]], 'keyingi ortish alohida');
for (const [q, re] of [[{ qator_id: S1.b, farq_hajm: -11 }, /HAJM_KOP/], [{ qator_id: Q.b, farq_hajm: 0 }, /HAJM_KERAK/], [{ qator_id: RZ, farq_hajm: 1 }, /QATOR_YOQ/], [{ tur: 'yozma', nom: 'x', farq_hajm: 1 }, /YOZMA_NOTOGRI/], [{ qator_id: B.b, farq_hajm: 1, hujjat_id: 999 }, /HUJJAT_YOQ/]]) { { const j = await yoz('qator_qosh', { qatorlar: [q] }, { p: P, v: 3 }); ok(j.ok === false && re.test(j.code) && j.error.length > 5 && !re.test(j.error), `${re}: ${JSON.stringify(j)}`); } }

// 3) hisob: yadro bilan aynan bir xil; plyus va minus alohida; narxsiz qator 0 deb sanalmaydi
let k = (await ol(P)).paketlar[0]; const st = Object.fromEntries(k.qatorlar.map((x) => [x.nom, x]));
const plus = await paket([[A.m, 30, 1000], [Q.m, 24, 3000], [Z.m, 30, 800]]), minus = await paket([[B.m, -12, 200], [C.m, -30, 500]]);
eq([k.hisob.qoshiladi.ustamasiz, k.hisob.qoshiladi.qqs_bilan], [plus.ustamasiz, plus.qqs_bilan]); eq(son(k.hisob.qoshiladi.ustamasiz), 126000, '30000 + 72000 + 24000'); eq(son(k.hisob.ayriladi.ustamasiz), -17400, '-2400 - 15000');
eq(son(k.hisob.jami.qqs_bilan), Math.round((son(plus.qqs_bilan) + son(minus.qqs_bilan)) * 100) / 100); ok(son(k.hisob.jami.qqs_bilan) > son(k.hisob.jami.ustamasiz), 'ustama va QQS qo‘shilgan');
eq([k.hisob.narxsiz_soni, k.hisob.smetasiz_soni, k.hisob.toliq, k.hisob.qatorlar[st['Narxsiz qo‘shimcha'].id].ustamasiz], [1, 1, false, null]);
eq(await asl(), h0, 'ASL SMETA o‘zgarmadi');

// 4) holat: asos, smetaga kiritish va kelishuv shart
const V = async () => (await ol(P)).paketlar[0].versiya;
r = await yoz('holat', { holat: 'kelishuvda' }, { p: P, v: await V() }); eq([r.code, r.soni], ['ASOS_YOQ', 5]);
for (const x of k.qatorlar) if (!x.asos_matn) await yoz('qator_tahrir', { satr_id: x.id, asos_matn: 'Loyihachi xati' }, { p: P, v: await V() });
eq((await yoz('qator_tahrir', { satr_id: st.Beton.id, farq_hajm: -5 }, { p: P, v: await V() })).code, 'HAJM_ISHORA');
r = await yoz('holat', { holat: 'kelishildi', kelishgan_kim: 'Buyurtmachi', kelishuv_sana: '2026-12-01' }, { p: P, v: await V() }); eq([r.code, r.soni], ['SMETADA_YOQ', 1]);
const yz = st['Ma’muriy bino zinapoyasi']; r = await yoz('qator_ish', { satr_id: yz.id, sana: '2026-11-20' }, { p: P, v: await V() }); eq(r.ok, true, J(r)); const YQ = r.idlar[0];
const yq = await one(`select q.nom, q.change_type, q.hajm::float8 h, p.nom ota from t2_qator q join t2_qator p on p.id = q.ota_id where q.id = $1`, [YQ]); eq(yq, { nom: 'Ma’muriy bino zinapoyasi', change_type: 'ADDITIONAL', h: 7, ota: 'СМЕТАДАН ТАШҚАРИ ИШЛАР' });
k = (await ol(P)).paketlar[0]; eq(k.qatorlar.find((x) => x.id === yz.id).tur, 'qoshimcha'); eq((await yoz('qator_ish', { satr_id: yz.id }, { p: P, v: await V() })).code, 'YOZMA_EMAS');
eq((await yoz('holat', { holat: 'kelishildi' }, { p: P, v: await V() })).code, 'KELISHUV_KERAK'); eq((await yoz('ds_bogla', { ds_id: 1 }, { p: P, v: await V() })).code, 'KELISHILMAGAN');

// 5) F-2 ogohlantirishi: kelishuvsiz ish — kelishilib, faol ДС ga bog'langach yo'qoladi
const yuk = (l) => l.map(([q, h, nx]) => ({ qator_id: q, certified_quantity: h, ...(nx == null ? { price_intentionally_absent: true } : { certified_unit_price: nx, certified_amount: h * nx }) }));
const qoral = yuk([[A.b, 120], [A.m, 120, 1000], [Q.b, 24], [Q.m, 24, 3000]]);
r = await ogoh(null, qoral); eq(kodlar(r), ['KELISHUVSIZ_ISH']); let w = top(r, 'KELISHUVSIZ_ISH');
eq([w.soni, w.yangi_soni, w.oshgan_soni, w.kutilmoqda_soni, w.qatorlar.map((x) => [x.nom, son(x.ortiq_hajm), son(x.kutilmoqda_hajm)])], [2, 1, 1, 2, [['Beton', 20, 30], ['Qo‘shimcha devor', 24, 24]]]);
eq(w.yangi_qqs_bilan, (await paket([[Q.m, 24, 3000]])).qqs_bilan, 'kelishuvsiz ish summasi yadrodan');
eq((await yoz('holat', { holat: 'kelishildi', kelishgan_kim: 'Buyurtmachi vakili', kelishuv_sana: '2026-12-01' }, { p: P, v: await V() })).ok, true); eq(kodlar(await ogoh(null, qoral)), ['KELISHUVSIZ_ISH'], 'kelishuv bor, ДС hali yo‘q');
eq((await yoz('qator_olib_tashla', { satr_id: yz.id }, { p: P, v: await V() })).code, 'QORALAMA_EMAS');
const DS = await id(`insert into t2_shartnoma_ds(kompaniya_id, shartnoma_id, raqam, sana, jami_nds_bilan, holat) values ($1, $2, 'DS-1', '2026-12-05', 60000000, 'faol') returning id`, [K, SH]);
const SHX = await id(`insert into t2_shartnoma(kompaniya_id, raqam, nom, holat) values ($1, 'X-1', 'x', 'faol') returning id`, [X]); const DSX = await id(`insert into t2_shartnoma_ds(kompaniya_id, shartnoma_id, raqam, sana, jami_nds_bilan, holat) values ($1, $2, 'X', '2026-12-05', 1, 'faol') returning id`, [X, SHX]);
eq((await yoz('ds_bogla', { ds_id: DSX }, { p: P, v: await V() })).code, 'DS_YOQ', 'begona ДС'); eq((await yoz('ds_bogla', { ds_id: DS }, { p: P, v: await V() })).ok, true);
eq(kodlar(await ogoh(null, qoral)), [], 'kelishilgan va ДС bilan: ogohlantirish yo‘q'); w = top(await ogoh(null, yuk([[A.b, 131], [A.m, 131, 1000]])), 'KELISHUVSIZ_ISH'); eq([son(w.qatorlar[0].ortiq_hajm), son(w.qatorlar[0].kelishilgan_hajm)], [1, 30], '131 - 100 - 30');
eq((await yoz('holat', { holat: 'qoralama' }, { p: P, v: await V() })).code, 'DS_BOGLANGAN'); await sql(`update t2_shartnoma_ds set holat = 'bekor' where id = $1`, [DS]); eq(kodlar(await ogoh(null, qoral)), ['KELISHUVSIZ_ISH'], 'ДС bekor qilinsa qoplama ham yo‘q'); await sql(`update t2_shartnoma_ds set holat = 'faol' where id = $1`, [DS]);
eq(kodlar(await ogoh(null, yuk([[A.b, 50], [A.m, 50, 1000]]))), [], 'smeta ichidagi hajm jim'); eq(kodlar(await ogoh(null, yuk([[Q.b, -3], [Q.m, -3, 3000]]))), [], 'minus F-2 jim');

// 6) shartnoma: qaysi qism olingani aytiladi, boshqasi yo'qotilmaydi
let q0 = (await ol()).shartnoma; eq([son(q0.jami_nds_bilan), q0.qismlar.map((x) => [x.tur, x.raqam, x.olindi, x.izoh])], [60000000, [['shartnoma', 'SH-1', false, '2026 yil qismi; 2027 yil qismi alohida'], ['ds', 'DS-1', true, null]]]);
const SH2 = await id(`insert into t2_shartnoma(kompaniya_id, loyiha_id, raqam, nom, jami_nds_bilan, holat, asosiy, turi) values ($1, $2, 'SH-2', '2027 yil', 70000000, 'faol', false, 'pudrat') returning id`, [K, L]); await sql(`insert into t2_shartnoma_qoshimcha_bog(kompaniya_id, shartnoma_id, obyekt_id, holat) values ($1, $2, $3, 'faol')`, [K, SH2, O]);
const SUBSH = await id(`insert into t2_shartnoma(kompaniya_id, loyiha_id, raqam, nom, jami_nds_bilan, holat, asosiy, turi) values ($1, $2, 'SUB-9', 'Subpudrat', 9000000, 'faol', false, 'subpudrat') returning id`, [K, L]); await sql(`insert into t2_shartnoma_qoshimcha_bog(kompaniya_id, shartnoma_id, obyekt_id, holat) values ($1, $2, $3, 'faol')`, [K, SUBSH, O]);
const katta = yuk([[A.b, 100], [A.m, 100, 700000]]); r = await ogoh(null, katta); w = top(r, 'SHARTNOMA_SUMMASI');
eq([w.boshqa_soni, son(w.boshqa_nds_bilan), w.qismlar.filter((x) => x.olindi).map((x) => x.raqam), w.qismlar.filter((x) => !x.olindi).map((x) => [x.raqam, x.mos])], [1, 70000000, ['DS-1'], [['SH-1', true], ['SH-2', true], ['SUB-9', false]]], 'olinmagan qismlar ham qaytadi; subpudrat buyurtmachi summasiga qo‘shilmaydi');
eq(son(w.farq_qqs_bilan), Math.round((son(w.f2_jami_qqs_bilan) - 60000000) * 100) / 100); ok(son(w.farq_qqs_bilan) > 0);
await sql(`update t2_shartnoma_ds set holat = 'bekor' where id = $1`, [DS]); await sql(`update t2_shartnoma set jami_nds_bilan = null where id = $1`, [SH]); r = await ogoh(null, katta); eq([top(r, 'SHARTNOMA_SUMMASI'), r.tekshirilmadi], [undefined, [{ kod: 'SHARTNOMA_SUMMASI', sabab: 'SHARTNOMA_SUMMA_YOQ' }]], 'summa kiritilmagan: tekshirilmadi, 0 emas');
await sql(`update t2_shartnoma_ds set holat = 'faol' where id = $1`, [DS]);

// 7) ekspertiza svodi: bo'lim chegarasi (QQS bilan yakuniy), oldin tasdiqlangan F-2, ustama
const eski = await f2([[S1.b, 4], [S1.m, 4, 1000000]], 'tasdiqlangan', '30');
await sql(`insert into t2_svod_yaxlit(kompaniya_id, obyekt_id, qator_id, svod_summa, qqs_stavka, dalil, sabab, turi) values ($1, $2, $3, 8960000, 12, '{"fayl":"ekspertiza.xlsx","varaq":"свод","katak":"O20"}', 'Ekspertiza svodi', 'svod')`, [K, O, RS]);
await sql(`update t2_shartnoma_ds set jami_nds_bilan = 900000000 where id = $1`, [DS]);
r = await ogoh(null, yuk([[S1.b, 3], [S1.m, 3, 1000000]])); eq(kodlar(r), ['BOLIM_OLDINGI_F2'], '(4 + 3) mln x 1,12 = 7,84 mln < 8,96 mln: chegara jim, lekin eski F-2 aytiladi'); eq(top(r, 'BOLIM_OLDINGI_F2').aktlar.map((x) => x.raqam), ['30']);
r = await ogoh(null, yuk([[S1.b, 6], [S1.m, 6, 1000000]])); w = top(r, 'BOLIM_EKSPERTIZA'); eq([son(w.chegara_qqs_bilan), son(w.f2_jami_qqs_bilan), son(w.farq_qqs_bilan), w.manba.katak], [8960000, 11200000, 2240000, 'O20'], '(4 + 6) x 1,12');
const chel = await qator(O, 'rs', 'Ishchi', { ota_id: S1.b, birlik: 'soat', hajm: 100, narx: 10000, kat: 'ЧЕЛ' });
r = await ogoh(await f2([[S1.b, 1], [S1.m, 1, 1000000], [chel, 10, 10000]], 'qoralama', '32')); w = top(r, 'BOLIM_USTAMA'); ok(w, 'svod bo‘limidagi mehnatga ustama qo‘yildi: aytiladi'); eq(son(w.ustamasiz), 1100000); eq(son(w.ustama), Math.round((son(w.ustamali) - 1100000) * 100) / 100); ok(son(w.ustama) > 1);
const qo = await f2([[S1.b, 6], [S1.m, 6, 1000000]], 'qoralama', '31'); r = await ogoh(qo); eq([son(top(r, 'BOLIM_EKSPERTIZA').f2_jami_qqs_bilan), r.akt_id], [11200000, qo], 'saqlangan qoralama ham xuddi shu raqam');
await db.exec(`set session_replication_role = replica; update t2_akt set holat = 'tasdiqlangan', lifecycle_approved_at = now() + interval '1 minute' where id = ${qo}; set session_replication_role = origin`); eq(son(top(await ogoh(qo), 'BOLIM_EKSPERTIZA').f2_jami_qqs_bilan), 11200000, 'tasdiqlangan F-2 ikki marta sanalmaydi');
// Bitta qator ikkita tasdiqlangan aktda (30 va 31): birga o'qilganda ham qo'shiladi.
r = await ogoh(null, yuk([[S1.b, 1], [S1.m, 1, 1000000]])); eq(son(top(r, 'BOLIM_EKSPERTIZA').f2_jami_qqs_bilan), 12320000, '(4 + 6 + 1) x 1,12');
// Akt o'z podvaliga (blok '') ega bo'lsa alohida o'qiladi: koeffitsientlari obyektnikidan olingan, shuning uchun yig'indi o'zgarmaydi.
await db.exec(`insert into t2_akt_podval(akt_id, blok, kompaniya_id, obyekt_id, manba, nk) select a.id, '', a.kompaniya_id, a.obyekt_id, 'smeta', _t2_obyekt_nk_v1(a.obyekt_id)->'nk' from t2_akt a where a.id = ${qo}`);
r = await ogoh(null, yuk([[S1.b, 1], [S1.m, 1, 1000000]])); eq(son(top(r, 'BOLIM_EKSPERTIZA').f2_jami_qqs_bilan), 12320000, 'o‘z podvali bor akt bilan ham (4 + 6 + 1) x 1,12');
await assert.rejects(ogoh(qo, null, U.begona)); checks++; eq((await ogoh(qo, null, U.begona, X, OX)).code, 'AKT_YOQ'); eq((await ogoh(null, yuk([[A.b, 1]]), U.begona, X, OX)).code, 'QATOR_YOQ');

// 7b) mustaqil ko'riklar topganlari. Yangi ishlar alohida bo'limda, summalar qo'lda hisoblangan.
const RM = await qator(O, 'rz', 'Pardozlash'); const yp = async (nom, qatorlar) => { const y = await yoz('yarat', { nom }); const a = await yoz('qator_qosh', { qatorlar }, { p: y.id, v: 1 }); return { id: y.id, r: a, k: a.ok ? (await ol(y.id)).paketlar[0] : null }; };
const bekor = async (p) => yoz('holat', { holat: 'bekor' }, { p, v: (await ol(p)).paketlar[0].versiya });
const res = (o, nom, hajm, narx, x) => qator(O, 'mat', nom, { ota_id: o, birlik: 'm3', hajm, narx, kat: 'МАТ', ...x });
// Resursi almashtirilgan ish 10 m3 oshdi: faqat yangi resurs (10 x 1500), eskisi emas
const W1 = await ish('Bo‘yoq', RM, 100, 1000); const W1z = await res(W1.b, 'Yangi bo‘yoq', 100, 1500, { zamena: true, change_type: 'REPLACEMENT', replaces_line_id: W1.m });
let x = await yp('almash', [{ qator_id: W1.b, farq_hajm: 10 }]); eq(son(x.k.hisob.jami.ustamasiz), 15000, '10 x 1500 (25 000 emas)');
r = await yoz('qator_qosh', { qatorlar: [{ qator_id: W1z, farq_hajm: 100, asl_farq_hajm: -100 }] }, { p: x.id, v: 2 }); eq(son((await ol(x.id)).paketlar[0].hisob.jami.ustamasiz), 65000, '10 x 1500 + 100 x (1500 - 1000)'); await bekor(x.id);
const W2 = await ish('Sirlash', RM, 100, 1000); await res(W2.b, 'Yangi sir', 40, 1500, { zamena: true, change_type: 'REPLACEMENT', replaces_line_id: W2.m });
x = await yp('qisman', [{ qator_id: W2.b, farq_hajm: 10 }]); eq(son(x.k.hisob.jami.ustamasiz), 12000, '6 x 1000 + 4 x 1500'); await bekor(x.id);
// Ishga qo'shilgan resurs: o'z qatori ham ro'yxatda bo'lsa bir marta
const W3 = await ish('Plitka', RM, 100, 1000); const W3q = await res(W3.b, 'Yelim', 20, 1000, { qoshimcha: true, change_type: 'ADDITIONAL' });
x = await yp('resurs', [{ qator_id: W3.b, farq_hajm: 10 }]); eq(son(x.k.hisob.jami.ustamasiz), 12000, 'yolg‘iz: 10 x 1000 + 2 x 1000'); await yoz('qator_qosh', { qatorlar: [{ qator_id: W3q, farq_hajm: 22 }] }, { p: x.id, v: 2 });
eq(son((await ol(x.id)).paketlar[0].hisob.jami.ustamasiz), 32000, '10 x 1000 + 22 x 1000 (34 000 emas)'); await yoz('qator_tahrir', { satr_id: (await ol(x.id)).paketlar[0].qatorlar[1].id, farq_hajm: 20 }, { p: x.id, v: 3 }); eq(son((await ol(x.id)).paketlar[0].hisob.jami.ustamasiz), 32000, 'resurs qatori 20: qolgan 2 tasi ish ichida'); await bekor(x.id);
x = await yp('kamaydi', [{ qator_id: W3.b, farq_hajm: -10 }, { qator_id: W3q, farq_hajm: 20 }]); eq(son(x.k.hisob.jami.ustamasiz), 8000, '-10 x 1000 - 2 x 1000 + 20 x 1000'); await bekor(x.id);
// Bitta hajm ikki korrektirovkada kelishilmaydi (P da: devor 24, qazish -12, suvoq -30)
eq((await yp('takror', [{ qator_id: Q.b, farq_hajm: 24 }])).r.code, 'HAJM_BAND'); eq((await yp('takror2', [{ qator_id: B.b, farq_hajm: -39 }])).r.code, 'HAJM_KOP', '12 + 39 > 50'); eq((await yp('takror3', [{ qator_id: C.b, farq_hajm: -11 }])).r.code, 'HAJM_KOP', 'almashtirilgan 30 ham hisobda');
x = await yp('qolgani', [{ qator_id: B.b, farq_hajm: -38 }]); eq(x.r.ok, true); r = await yoz('qator_tahrir', { satr_id: x.k.qatorlar[0].id, farq_hajm: -38.5 }, { p: x.id, v: 2 }); eq([r.code, son((await ol(x.id)).paketlar[0].qatorlar[0].farq_hajm)], ['HAJM_KOP', -38], 'rad etilgan tahrir yozilmaydi'); await bekor(x.id);
await fakt(Z.b, 35); let nx = (await nomzod()).nomzodlar.find((q) => q.qator_id === Z.b); eq([son(nx.taklif_hajm), son(nx.asl_farq_hajm) + 0], [5, 0], 'asl suvoq ikkinchi marta ayrilmaydi');
x = await yp('nisbat', [{ qator_id: Z.b, farq_hajm: 5, asl_farq_hajm: -5 }]); r = await yoz('qator_tahrir', { satr_id: x.k.qatorlar[0].id, farq_hajm: 4 }, { p: x.id, v: 2 }); eq([r.ok, son((await ol(x.id)).paketlar[0].qatorlar[0].asl_farq_hajm)], [true, -4], 'almashtirilgan hajm ham shu nisbatda'); await bekor(x.id);
// Kelishilgan summa muhrlangan: narx o'zgarsa ham o'sha; tahrirga qaytarilsa yangidan hisoblanadi
x = await yp('muhr', [{ qator_id: W3.b, farq_hajm: 10, asos_matn: 'xat' }]); eq(x.k.muhrlandi, false); r = await yoz('holat', { holat: 'kelishildi', kelishgan_kim: 'Vakil', kelishuv_sana: '2026-12-10' }, { p: x.id, v: 2 }); await sql('update t2_qator set narx = 5000, summa = 500000 where id = $1', [W3.m]);
let km = (await ol(x.id)).paketlar[0]; eq([km.muhrlandi, son(km.hisob.jami.ustamasiz), son(km.asos_shartnoma_jami)], [true, 12000, 900000000]); await yoz('holat', { holat: 'qoralama' }, { p: x.id, v: 3 }); km = (await ol(x.id)).paketlar[0]; eq([km.muhrlandi, son(km.hisob.jami.ustamasiz), km.asos_shartnoma_jami], [false, 52000, null]); await bekor(x.id);
// Almashtirilgan asl ish F-2 da eski hajmida: kelishuv uni kamaytirgan
w = top(await ogoh(null, yuk([[C.b, 40], [C.m, 40, 500]])), 'KELISHUVSIZ_ISH'); eq([w.oshgan_soni, son(w.qatorlar[0].kelishilgan_hajm), son(w.qatorlar[0].ortiq_hajm)], [1, -30, 30], '40 olingan, kelishuvdan keyin 10 qolgan'); eq(top(await ogoh(null, yuk([[C.b, 10], [C.m, 10, 500]])), 'KELISHUVSIZ_ISH'), undefined);
// Smeta qatorini o'chirish: tuzilayotgan paketda «smetada yo'q» bo'lib qoladi, kelishilganda to'xtaydi
const D1 = await qator(O, 'bl', 'O‘chadigan ish', { ota_id: RM, birlik: 'm2', hajm: 3, qoshimcha: true, change_type: 'ADDITIONAL' }), D2 = await qator(O, 'bl', 'O‘chadigan ish 2', { ota_id: RM, birlik: 'm2', hajm: 3, qoshimcha: true, change_type: 'ADDITIONAL' });
x = await yp('ochirish', [{ qator_id: D1, farq_hajm: 3 }, { qator_id: D2, farq_hajm: 3 }]); await yoz('qator_olib_tashla', { satr_id: x.k.qatorlar[0].id }, { p: x.id, v: 2 }); await sql('delete from t2_qator where id = $1', [D1]); checks++; await sql('delete from t2_qator where id = $1', [D2]);
km = (await ol(x.id)).paketlar[0]; eq([km.qator_soni, km.qatorlar[0].tur, km.qatorlar[0].qator_id, km.hisob.smetasiz_soni], [1, 'yozma', null, 1]); await bekor(x.id);
await assert.rejects(sql(`delete from t2_qator where id = $1`, [N.m]).then(() => sql(`delete from t2_qator where id = $1`, [N.b])), /KORREKTIROVKADA_BOR.*K-1/); checks++;
// Hajmi yozilmagan ish yo'qolmaydi, 0 ham deyilmaydi
const H1 = await qator(O, 'bl', 'Hajmsiz qo‘shimcha', { ota_id: RM, birlik: 'm2', qoshimcha: true, change_type: 'ADDITIONAL' }), H2 = await qator(O, 'bl', 'Hajmsiz asl', { ota_id: RM, birlik: 'm2' }), H3 = await qator(O, 'bl', 'Hajmsiz bajarilmagan', { ota_id: RM, birlik: 'm2' }); await fakt(H2, 9);
await sql(`insert into t2_qator_bajarilmadi(kompaniya_id, obyekt_id, qator_id, sabab_kod, actor_id, operation_id) values ($1, $2, $3, 'buyurtmachi_chiqardi', $4, $5)`, [K, O, H3, U.pto, op()]);
n = await nomzod(); eq([H1, H2, H3].map((q) => { const z = n.nomzodlar.find((v) => v.qator_id === q); return [z?.tur, z?.taklif_hajm]; }), [['qoshimcha', null], ['oshgan', null], ['kamaygan', null]]); eq((await ogoh(null, yuk([[H2, 9]]))).tekshirilmadi, [{ kod: 'HAJM_NOMALUM', soni: 1 }]);
// Dalil: faqat amaldagi, shu obyektniki yoki umumiy hujjat
const huj = (h, t, o) => id(`insert into t2_document_registry(kompaniya_id, obyekt_id, provider, external_file_id, external_parent_id, document_type, status, original_filename) values ($1, $2, 'cloudflare_r2', gen_random_uuid()::text, 'x', $3, $4, 'Sinov.pdf') returning id`, [K, o, t, h]);
const O2 = await id(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom) values ($1, $2, 'Boshqa obyekt') returning id`, [K, L]);
for (const [h, kutil] of [[await huj('deleted', 'ozgarish_dalili', O), 'HUJJAT_YOQ'], [await huj('active', 'ozgarish_dalili', O2), 'HUJJAT_YOQ'], [await huj('active', 'hr_pasport', null), 'HUJJAT_YOQ'], [await huj('active', 'chizma', null), undefined], [await huj('active', 'ozgarish_dalili', O), undefined]]) { x = await yp('dalil', [{ qator_id: W2.b, farq_hajm: 1, hujjat_id: h }]); eq(x.r.code, kutil); if (x.k) await bekor(x.id); }
// Pul huquqi yo'q odam: hajm va asos ko'rinadi, summa hech qayerda yo'q
const kz = await ol(P, U.kuzatuvchi); eq([kz.ok, kz.pul_yashirin, kz.paketlar[0].hisob.jami, kz.paketlar[0].hisob.qatorlar, kz.paketlar[0].ds.jami_nds_bilan, kz.shartnoma.jami_nds_bilan, kz.shartnoma.boshqa_nds_bilan], [true, true, null, {}, null, null, null]); ok(kz.paketlar[0].qatorlar.length > 3 && kz.shartnoma.qismlar.every((q) => q.jami_nds_bilan === null && q.izoh === null)); ok(!('asos_shartnoma_jami' in kz.paketlar[0]));
r = await ogoh(null, yuk([[S1.b, 6], [S1.m, 6, 1000000], [W3q, 5, 1000]]), U.kuzatuvchi); eq([r.pul_yashirin, r.shu_f2_qqs_bilan, kodlar(r), top(r, 'KELISHUVSIZ_ISH')?.yangi_qqs_bilan ?? null], [true, null, ['KELISHUVSIZ_ISH'], null]); ok(r.ogohlar[0].qatorlar.every((q) => q.ustamasiz === null)); eq((await ol(P)).pul_yashirin, false);

// 8) rollback: yozuv bor bo'lsa jadval saqlanadi; qayta qo'llanadi
await db.exec(mig('.rollback')); eq((await one(`select to_regproc('public.t2_f2_ogoh_v1') f, to_regclass('public.t2_korrektirovka')::text t`)), { f: null, t: 't2_korrektirovka' }); await db.exec(mig()); ok((await ol()).paketlar.length > 1); await db.exec(mig('.acceptance')); checks++;
console.log(`OK: ${checks} tekshiruv`);
