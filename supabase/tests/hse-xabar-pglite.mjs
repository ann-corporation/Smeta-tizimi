// XAVF XABARI, ISHCHI XABARI VA MEHNAT MUHOFAZASI DOIRASI (20270303204000, 20270303204100).
// Hamma migratsiya yuklangan toza bazada, HAQIQIY rollar va HAQIQIY funksiyalar bilan (stub yo'q; prodga TEGMAYDI, sintetik ma'lumot).
// PGLITE_DIR - paket papkasi; HSX_SNAP - (ixtiyoriy) 20270303203999 gacha tayyor baza nusxasi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID as uid } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const M1 = '20270303204000_t2_hse_xabar_v1', M2 = '20270303204100_t2_hse_doira_v1', M3 = '20270303204200_t2_hse_shaxsiy_v1';
const mig = (n, x = '') => readFileSync(new URL(`../migrations/${n}${x}.sql`, import.meta.url), 'utf8');
let db;
if (process.env.HSX_SNAP) db = new PGlite({ loadDataDir: new Blob([readFileSync(process.env.HSX_SNAP)]) });
else { db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270303203999' }); }
await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args).map((x) => (x && typeof x === 'object' && !Array.isArray(x) ? JSON.stringify(x) : x)))).r; };
const def = async (f) => (await one(`select pg_get_functiondef('public.${f}'::regprocedure) d`)).d;
let soni = 0; const ok = (m) => { soni++; console.log('  ok ' + m); };
const rad = (p, m = /PERMISSION_DENIED/) => assert.rejects(p, m);

const YAMOQ = ['t2_hr_hse_royxat_v1(bigint,bigint,bigint)', 't2_hr_hse_instruktaj_yoz_v1(bigint,bigint,uuid,bigint,text,date,text,text,bigint[])', 't2_hr_hse_instruktaj_bekor_v1(bigint,bigint,uuid,bigint,text)',
  't2_hse_kengaytma_v1(bigint,bigint,bigint,text)', 't2_hse_naryad_yoz_v1(bigint,bigint,uuid,bigint,text,text,text,text,date,date,text,text,text,jsonb,bigint[],text)',
  't2_hse_naryad_amal_v1(bigint,bigint,uuid,bigint,text,date,text,bigint[],boolean[])', 't2_hse_siz_yoz_v1(bigint,bigint,uuid,bigint,date,jsonb,boolean)',
  't2_hse_guvohnoma_yoz_v1(bigint,bigint,uuid,bigint,text,text,date,date,integer,text)', 't2_hse_hodisa_yoz_v1(bigint,bigint,uuid,bigint,integer,jsonb)',
  't2_hse_chora_yoz_v1(bigint,bigint,uuid,bigint,jsonb)', 't2_hse_bekor_v1(bigint,bigint,uuid,text,bigint,text)',
  't2_dv_holat_v1(bigint,bigint,jsonb)', 't2_document_canonical_get_v1(bigint,bigint)', 't2_document_registry_v1(bigint,bigint,bigint,bigint,integer)',
  '_t2_disk_tizim_yoz_ich_v1(bigint,bigint,bigint,text,bigint,text,bigint,text)', 't2_disk_yetim_ishla_v1(integer,integer)', 't2_fayl_explorer_v1(bigint,bigint)', 't2_hm_tizim_hujjat_v1(bigint,bigint,integer)', 't2_boss_documents_v1(bigint,bigint,bigint,bigint,boolean,bigint,integer)'];
const ESKI = Object.fromEntries(await Promise.all(YAMOQ.map(async (f) => [f, await def(f)])));

// ── Sintetik kompaniyalar, odamlar, obyektlar ──
const kom = async (n) => (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $1, true) returning id`, [n])).id;
const K = await kom('HSXA'), K2 = await kom('HSXB');
const odam = async (nom, rol, k = K) => { const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, ['hsx_' + nom])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u; };
const HSE = await odam('muhandis', 'mehnat_muhofaza'), HSEO = await odam('muhandis_bir_obyekt', 'mehnat_muhofaza'), PRORAB = await odam('prorab', 'prorab'), PRORAB2 = await odam('prorab_b', 'prorab'),
  ISHCHI = await odam('ishchi', 'ishchi'), ISHCHI2 = await odam('ishchi_ikki', 'ishchi'), QOROVUL = await odam('qorovul', 'qorovul'), BOSS = await odam('boss', 'boss'), BEGONA = await odam('begona', 'mehnat_muhofaza', K2);
const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov') returning id`, [K])).id;
const obyekt = async (nom, k = K, l = L) => (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [k, l, nom])).id;
const A = await obyekt('A blok'), B = await obyekt('B blok');
for (const [u, o] of [[HSEO, A], [PRORAB, A], [PRORAB2, B], [QOROVUL, A]]) await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [o, u]);
const kadr = async (ism, o, u = null) => { const k = (await one(`insert into t2_kadr_mustaqil(kompaniya_id, ism_sharif, lavozim, holat, foydalanuvchi_id) values ($1, $2, 'ishchi', 'faol', $3) returning id`, [K, ism, u])).id;
  if (o) await q(`insert into t2_kadr_bog(kadr_id, obyekt_id, holat) values ($1, $2, 'faol')`, [k, o]); return k; };
const KA = await kadr('Aliyev A.', A, ISHCHI), KB = await kadr('Botirov B.', B, ISHCHI2);
const bugun = (await one(`select (now() at time zone 'Asia/Tashkent')::date::text d`)).d;

const xavf = (u, ob, matn, op = uid(), x = {}) => rpc('t2_dv_yoz_v1', { p_kompaniya_id: K, p_actor_id: u, p_operation_id: op, p_data: { obyekt_id: ob, tur: 'hodisa', matn, ...x } });
const royxat = (u, ob = null, k = K) => rpc('t2_hse_kengaytma_v1', { p_kompaniya_id: k, p_actor_id: u, p_obyekt_id: ob, p_qism: 'hammasi' });

// ── OLDIN: bitta obyektga biriktirilgan muhandis boshqa obyekt odamlarini ham ko'rar va yozar edi (shu isbotlanadi) ──
assert.deepEqual((await royxat(HSEO)).odamlar.map((x) => x.ism), ['Aliyev A.', 'Botirov B.']);
ok('oldin: doirasi tor muhandisga begona obyekt odami ochiq edi');

const audit = () => q('select nom from public.t2_versiya_xabardorlik_audit_v1() order by nom'); const AUDIT = await audit();
for (let i = 0; i < 2; i++) { await db.exec(mig(M1)); await db.exec(mig(M2)); await db.exec(mig(M3)); }
await db.exec(mig(M1, '.acceptance')); await db.exec(mig(M2, '.acceptance')); await db.exec(mig(M3, '.acceptance'));
assert.deepEqual(await audit(), AUDIT);
ok('ikki migratsiya ikki marta + acceptance; versiya auditida yangi yozuv yo\'q');

// ── Ishchi: xavf xabari -> muhandis ko'radi -> ishchi ko'rilganini biladi ──
const xabarlar = (u, ob = null, k = K) => rpc('t2_hse_xabarlar_v1', { p_kompaniya_id: k, p_actor_id: u, p_obyekt_id: ob });
const yoz = (u, yozuv, amal, x = {}, op = uid(), k = K) => rpc('t2_hse_xabar_yoz_v1', { p_actor_id: u, p_kompaniya_id: k, p_operation_id: op, p_yozuv_id: yozuv, p_amal: amal, p_izoh: x.izoh ?? null, p_hodisa: x.hodisa ?? null });
const meniki = (u) => rpc('t2_ishchi_xabarlarim_v1', { p_kompaniya_id: K, p_actor_id: u, p_data: {} });
const op1 = uid();
const X1 = (await xavf(ISHCHI, A, '3-qavat, panjara yo\'q', op1)).id; assert.ok(X1);
assert.equal((await xavf(ISHCHI, A, '3-qavat, panjara yo\'q', op1)).takror, true); // aloqa uzilib qayta ketdi
await rad(xavf(ISHCHI, B, 'begona obyekt')); // boshqa obyekt
const X2 = (await xavf(QOROVUL, A, 'Darvoza oldida kabel ochiq')).id, X3 = (await xavf(ISHCHI2, B, 'Havoza qimirlayapti')).id;
let r = await xabarlar(HSE); assert.equal(r.ochiq_soni, 3); assert.equal(r.yopa_oladi, true);
const x1 = r.xabarlar.find((x) => x.yozuv_id === X1);
assert.deepEqual([x1.matn, x1.kim, x1.kim_rol, x1.obyekt, x1.holat, x1.foto], ['3-qavat, panjara yo\'q', 'hsx_ishchi', 'ishchi', 'A blok', 'yangi', false]);
assert.deepEqual((await xabarlar(HSEO)).xabarlar.map((x) => x.yozuv_id).sort(), [X1, X2].sort());
assert.equal((await xabarlar(HSEO, B)).code, 'OBYEKT_DOIRA');
await rad(xabarlar(ISHCHI)); await rad(xabarlar(BEGONA), /./);
r = await xabarlar(PRORAB); assert.equal(r.yopa_oladi, false); assert.equal(r.ochiq_soni, 2); await rad(yoz(PRORAB, X1, 'korildi')); await rad(yoz(ISHCHI, X1, 'korildi')); await rad(yoz(QOROVUL, X1, 'korildi'));
ok('muhandis qorovul va ishchi xabarini kim, qachon, qayerda bilan ko\'radi; prorab ko\'radi, lekin yopa olmaydi; ishchi ko\'rmaydi; begona obyekt va kompaniya yopiq');

assert.equal((await meniki(ISHCHI)).xavf[0].holat, 'yangi');
const opk = uid(); assert.equal((await yoz(HSE, X1, 'korildi', {}, opk)).holat, 'korildi'); assert.equal((await yoz(HSE, X1, 'korildi', {}, opk)).takror, true);
r = (await meniki(ISHCHI)).xavf; assert.equal(r.length, 1); assert.equal(r[0].holat, 'korildi'); assert.equal(r[0].kim, 'hsx_muhandis');
assert.deepEqual((await meniki(ISHCHI2)).xavf.map((x) => x.matn), ['Havoza qimirlayapti']);
ok('ishchi o\'z xabari ko\'rilganini va kim ko\'rganini biladi; boshqa ishchinikini ko\'rmaydi');

assert.equal((await yoz(HSEO, X3, 'korildi')).code, 'XABAR_YOQ'); assert.equal((await yoz(BEGONA, X1, 'korildi', {}, uid(), K2)).code, 'XABAR_YOQ');
assert.equal((await yoz(HSE, X2, 'bartaraf')).code, 'SABAB_KERAK'); assert.equal((await yoz(HSE, X2, 'bartaraf', { izoh: 'Kabel izolyatsiya qilindi' })).ok, true);
const HOD = { turi: 'yaqin_xavf', sana: bugun, soat: '10:15', joy: '3-qavat', hodisa_turi: 'yiqilish_balandlik', tavsif: 'Panjara yo\'q', guvohlar: [{ ism: 'hsx_ishchi' }], obyekt_id: B, holat: 'yopildi' };
assert.equal((await yoz(HSE, X1, 'hodisa', { hodisa: { ...HOD, joy: '' } })).code, 'JOY_KERAK'); // hodisa funksiyasi rad etsa bog' ham yozilmaydi
assert.equal((await one('select holat from t2_hse_xabar where yozuv_id = $1', [X1])).holat, 'korildi');
const oph = uid(); r = await yoz(HSE, X1, 'hodisa', { hodisa: HOD }, oph); assert.equal(r.ok, true); assert.match(r.raqam, /^ПР-/); const H1 = r.id;
assert.deepEqual(await one('select obyekt_id, holat from t2_hse_hodisa where id = $1', [H1]), { obyekt_id: A, holat: 'tergov' }); // obyekt xabarniki, yopiq ochilmaydi
assert.equal((await yoz(HSE, X1, 'hodisa', { hodisa: HOD }, oph)).id, H1);
r = await yoz(HSE, X1, 'hodisa', { hodisa: HOD }); assert.equal(r.code, 'XABAR_YOPILGAN'); assert.equal(r.hodisa_id, H1);
assert.equal((await one('select count(*)::int n from t2_hse_hodisa where kompaniya_id = $1', [K])).n, 1);
r = await xabarlar(HSE); assert.equal(r.ochiq_soni, 1); assert.equal(r.xabarlar[0].yozuv_id, X3); assert.match(r.xabarlar.find((x) => x.yozuv_id === X1).hodisa_raqam, /^ПР-/);
assert.equal((await meniki(ISHCHI)).xavf[0].holat, 'hodisa');
ok('hodisa faqat muhandis bosganda ochiladi, xabarga bog\'lanadi; takror bosish ikkinchi hodisa ochmaydi; bartaraf - izohsiz emas');

// Jurnal qotirilgan holicha; to'g'ridan yozib bo'lmaydi
await rad(q('update t2_dv_yozuv set matn = $1 where id = $2', ['x', X1]), /DARVOZA_YOZUVI_OZGARMAYDI/);
await db.exec('set role service_role'); await rad(q(`update t2_hse_xabar set holat = 'korildi'`), /permission denied/); await rad(q(`insert into t2_hr_kun_xabar(kompaniya_id) values (1)`), /permission denied/); await db.exec('reset role');

// ── Hodisa surati ──
const hujjat = async (k, u, o, tur = 'hse_hodisa_surat', mime = 'image/jpeg') => (await one(`insert into t2_document_registry(kompaniya_id, actor_id, obyekt_id, document_type, mime_type, status, canonical_storage_status, r2_key, original_filename)
  values ($1, $2, $3, $4, $5, 'active', 'stored', 'sinov/' || gen_random_uuid(), 'sinov') returning id::int id`, [k, u, o, tur, mime])).id;
const D1 = await hujjat(K, HSE, A), D2 = await hujjat(K2, BEGONA, null);
const SHARTNOMA = await hujjat(K, HSE, A, 'shartnoma', 'application/pdf'), ODDIY = await hujjat(K, HSE, A, 'hujjat'), DB = await hujjat(K, HSE, B), DBOSHQA = await hujjat(K, PRORAB, A);
const foto = (u, h, d, op = uid()) => rpc('t2_hse_hodisa_foto_v1', { p_actor_id: u, p_kompaniya_id: K, p_operation_id: op, p_hodisa_id: h, p_hujjat_id: d });
for (const d of [D2, SHARTNOMA, ODDIY, DB, DBOSHQA]) assert.equal((await foto(HSE, H1, d)).code, 'HUJJAT_YOQ'); assert.equal((await foto(PRORAB2, H1, D1)).code, 'HODISA_YOQ'); await rad(foto(ISHCHI, H1, D1));
assert.equal((await foto(HSE, H1, D1)).ok, true); assert.equal((await foto(HSE, H1, D1)).takror, true);
assert.deepEqual((await xabarlar(HSE)).fotolar, [{ hodisa_id: H1, hujjat_id: Number(D1) }]);
ok('hodisaga surat: faqat shu obyektga o\'zi yuklagan «hodisa surati» rasmi (shartnoma, oddiy hujjat, boshqa obyekt, birovniki - rad); takror ikki marta yozilmaydi');

// ── Shaxsiy ma'lumot: hodisaning o'zi hammaga, odamning ismi, tashxisi, mastligi va surati faqat kerakli odamga ──
const BEGONALAR = {}; for (const rl of ['usta', 'omborchi', 'laborant', 'kuzatuvchi', 'pto', 'bugalter', 'sifat']) { BEGONALAR[rl] = await odam('sh_' + rl, rl); }
await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [A, BEGONALAR.usta]);
const KADR = await odam('sh_kadr', 'kadr'), RAHBAR = await odam('sh_rahbar', 'rahbar');
const SHAX = { ...HOD, turi: 'baxtsiz', obyekt_id: A, holat: 'tergov', tavsif: 'SIR-TAVSIF', jabrlanuvchilar: [{ ism: 'SIR-ISM', tashxis: 'SIR-TASHXIS' }], guvohlar: [{ ism: 'SIR-GUVOH' }], javobgarlar: [{ ism: 'SIR-JAVOB' }],
  komissiya: [{ ism: 'SIR-KOM' }], sababIzoh: null, sabab_izoh: 'SIR-IZOH', buzilgan_talab: 'SIR-TALAB', mast: true, sabablar: ['mast'] };
const hyoz = (u, h, id = null, v = null) => rpc('t2_hse_hodisa_yoz_v1', { p_actor_id: u, p_kompaniya_id: K, p_operation_id: uid(), p_id: id, p_kutilgan_versiya: v, p_hodisa: h });
const HS = await hyoz(HSE, SHAX); assert.equal(HS.ok, true, JSON.stringify(HS)); const DS = await hujjat(K, HSE, A); assert.equal((await foto(HSE, HS.id, DS)).ok, true);
const shuHodisa = async (u) => (await royxat(u)).hodisalar.find((x) => x.id === HS.id);
const ochish = (u, d) => rpc('t2_document_canonical_get_v1', { p_actor_id: u, p_document_id: d });
const royxatda = async (u, d) => (await rpc('t2_document_registry_v1', { p_actor_id: u, p_kompaniya_id: K })).documents.some((x) => Number(x.id) === d);
/** Hujjat nomi chiqadigan qolgan ro'yxatlar: Fayllar, Disk tizim papkasi, rahbar hujjatlari (ruxsat bo'lmasa null). */
const nomda = async (u, d) => { const f = (await rpc('t2_fayl_explorer_v1', { p_actor_id: u, p_kompaniya_id: K })).fayllar.some((x) => Number(x.id) === d), t = await rpc('t2_hm_tizim_hujjat_v1', { p_actor: u, p_kompaniya: K });
  const b = await rpc('t2_boss_documents_v1', { p_kompaniya_id: K, p_actor_id: u, p_loyiha_id: null, p_obyekt_id: null, p_without_project: false, p_before_id: null, p_limit: 100 }).catch(() => null); return [f, t.ok ? t.royxat.some((x) => Number(x.document_id) === d) : null, b ? new RegExp(`"id": ?"?${d}\\b`).test(JSON.stringify(b)) : null].filter((x) => x !== null); };
// Har yuklangan hujjat Diskka ham yoziladi: hodisa surati u yerga tushmaydi (papka ruxsati bor odam ochib olardi), oddiy hujjat tushadi; kunlik ulash ham qo'shmaydi va aylanib qolmaydi
const diskka = (d) => rpc('t2_disk_tizim_yoz_v1', { p_actor: HSE, p_kompaniya: K, p_registry_id: d, p_manba_turi: null, p_manba_id: null, p_hujjat_kalit: null, p_shartnoma_id: null, p_nom: null }), diskda = async (d) => (await one('select count(*)::int n from t2_hm_versiya where registry_id = $1', [d])).n;
r = await diskka(DS); assert.deepEqual([r.ok, r.code, r.fayl_id, await diskda(DS)], [true, 'DISKKA_TUSHMAYDI', null, 0]); r = await diskka(ODDIY); assert.deepEqual([r.ok, r.code, await diskda(ODDIY)], [true, undefined, 1], JSON.stringify(r));
await rpc('t2_disk_yetim_ishla_v1', { p_limit: 500, p_kutish_daqiqa: 0 }); assert.equal((await rpc('t2_disk_yetim_ishla_v1', { p_limit: 500, p_kutish_daqiqa: 0 })).korildi, 0, 'navbat bo\'shaydi'); assert.equal((await one(`select count(*)::int n from t2_hm_versiya v join t2_document_registry d on d.id = v.registry_id where d.document_type = 'hse_hodisa_surat'`)).n, 0);
for (const [rl, u] of Object.entries(BEGONALAR)) {
  assert.ok((await nomda(u, DS)).every((x) => !x), rl + ' surat nomi'); assert.ok((await nomda(u, ODDIY))[0], rl + ' oddiy hujjat'); assert.ok((await nomda(HSE, DS))[0]);
  const h = await shuHodisa(u); assert.ok(h, rl); assert.equal(h.yopiq, true, rl); assert.equal(h.mast, null, rl); assert.ok(!/SIR-|"mast"\]/.test(JSON.stringify(h)), rl); assert.deepEqual([h.raqam, h.holat, h.joy], [HS.raqam, 'tergov', '3-qavat'], rl);
  assert.equal((await ochish(u, DS)).code, 'DOCUMENT_FORBIDDEN', rl); assert.equal(await royxatda(u, DS), false, rl); assert.equal((await ochish(u, ODDIY)).ok, true, rl); assert.equal(await royxatda(u, ODDIY), true, rl);
}
for (const [rl, u] of Object.entries({ HSE, HSEO, PRORAB, BOSS, KADR, RAHBAR })) {
  const h = await shuHodisa(u); assert.equal(h.yopiq, undefined, rl); assert.deepEqual([h.jabrlanuvchilar[0].ism, h.jabrlanuvchilar[0].tashxis, h.mast, h.tavsif], ['SIR-ISM', 'SIR-TASHXIS', true, 'SIR-TAVSIF'], rl);
  assert.equal((await ochish(u, DS)).ok, true, rl); assert.equal(await royxatda(u, DS), true, rl); assert.ok((await nomda(u, DS))[0], rl);
}
assert.equal((await royxat(PRORAB2)).hodisalar.length, 0); assert.equal((await ochish(PRORAB2, DS)).code, 'DOCUMENT_FORBIDDEN'); // boshqa obyekt prorabi
// Ko'ra olmagan odam bo'sh shaklni saqlab yozuvni o'chira olmaydi, bekor ham qila olmaydi, surat ham ilolmaydi
assert.equal((await hyoz(BEGONALAR.laborant, { ...SHAX, tavsif: null, jabrlanuvchilar: [{ ism: 'Boshqa' }] }, HS.id, 1)).code, 'HODISA_YOPIQ'); assert.equal((await foto(BEGONALAR.laborant, HS.id, await hujjat(K, BEGONALAR.laborant, A))).code, 'HODISA_YOQ');
assert.equal((await rpc('t2_hse_bekor_v1', { p_actor_id: BEGONALAR.laborant, p_kompaniya_id: K, p_operation_id: uid(), p_jadval: 'hodisa', p_id: HS.id, p_sabab: 'xato' })).code, 'HODISA_YOPIQ');
// PTO o'zi yozgan hodisasini to'liq ko'radi va tuzatadi
const HP = await hyoz(BEGONALAR.pto, SHAX); let hp = (await royxat(BEGONALAR.pto)).hodisalar.find((x) => x.id === HP.id); assert.equal(hp.jabrlanuvchilar[0].ism, 'SIR-ISM'); assert.equal((await hyoz(BEGONALAR.pto, SHAX, HP.id, 1)).ok, true);
await q('delete from t2_hse_hodisa where id = any($1)', [[HP.id]]); await q('delete from t2_hse_hodisa_foto where hodisa_id = $1', [HS.id]); await q('delete from t2_hse_hodisa where id = $1', [HS.id]);
// Xavf xabarini kim bergani: muhandis, rahbariyat va o'zi biladi; prorab, omborchi va qorovul xabarning o'zini ko'radi
const kimligi = async (u) => (await xabarlar(u)).xabarlar.find((x) => x.yozuv_id === X1)?.kim;
for (const u of [HSE, HSEO, BOSS, RAHBAR]) assert.equal(await kimligi(u), 'hsx_ishchi'); for (const u of [PRORAB, BEGONALAR.omborchi, BEGONALAR.laborant, QOROVUL]) assert.equal(await kimligi(u), null);
const lenta = async (u) => (await rpc('t2_dv_holat_v1', { p_kompaniya_id: K, p_actor_id: u, p_data: { obyekt_id: A } })).yozuvlar.filter((x) => x.tur === 'hodisa');
let l = await lenta(PRORAB); assert.equal(l.length, 2); assert.ok(l.every((x) => x.kim === null && x.matn)); l = await lenta(QOROVUL); assert.deepEqual(l.map((x) => [x.meniki, x.kim]).sort(), [[false, null], [true, 'hsx_qorovul']]);
assert.ok((await lenta(BOSS)).every((x) => x.kim));
ok('shaxsiy ma\'lumot: 7 begona rol hodisani ko\'radi, lekin ism, tashxis, mastlik, tavsif va suratni emas; muhandis, rahbariyat, kadr, shu obyekt prorabi va yozgan odam to\'liq; xabar bergan odam faqat muhandis va rahbarga');

// ── Ishchi «bu kun noto'g'ri» -> tabel yurituvchi ──
const kunXato = (u, d, op = uid()) => rpc('t2_ishchi_kun_xato_v1', { p_kompaniya_id: K, p_actor_id: u, p_operation_id: op, p_data: d });
const kunlar = (u, d = {}) => rpc('t2_hr_kun_xabarlar_v1', { p_kompaniya_id: K, p_actor_id: u, p_data: d });
const yop = (u, id, holat, javob = null) => rpc('t2_hr_kun_xabar_yop_v1', { p_kompaniya_id: K, p_actor_id: u, p_operation_id: uid(), p_data: { id, holat, ...(javob ? { javob } : {}) } });
const opx = uid(); const kx = (await kunXato(ISHCHI, { sana: bugun, matn: 'Ishladim', kadr_id: KB }, opx)).id;
assert.equal((await one('select kadr_id from t2_hr_kun_xabar where id = $1', [kx])).kadr_id, KA); // boshqa odam nomidan emas
assert.equal((await kunXato(ISHCHI, { sana: bugun, matn: 'Ishladim' }, opx)).takror, true); assert.equal((await kunXato(ISHCHI, { sana: bugun, matn: 'Ishladim, 8 soat' })).id, kx);
assert.equal((await kunXato(ISHCHI, { sana: '2099-01-01', matn: 'xx' })).code, 'SANA_NOTOGRI'); assert.equal((await kunXato(HSE, { sana: bugun, matn: 'xx' }).catch((e) => ({ code: e.message.slice(0, 17) }))).code, 'PERMISSION_DENIED');
r = await kunlar(PRORAB, { obyekt_id: A }); assert.equal(r.qatorlar.length, 1); assert.deepEqual([r.qatorlar[0].ism, r.qatorlar[0].matn, r.qatorlar[0].soat, r.qatorlar[0].belgi], ['Aliyev A.', 'Ishladim, 8 soat', null, null]);
assert.deepEqual((await kunlar(PRORAB2)).qatorlar, []); assert.equal((await kunlar(PRORAB, { obyekt_id: B })).code, 'OBYEKT_DOIRA'); await rad(kunlar(ISHCHI)); await rad(kunlar(HSE));
assert.equal((await yop(PRORAB2, kx, 'tuzatildi')).code, 'XABAR_YOQ'); await rad(yop(ISHCHI, kx, 'tuzatildi')); assert.equal((await yop(PRORAB, kx, 'togri')).code, 'SABAB_KERAK');
assert.equal((await yop(PRORAB, kx, 'togri', 'Darvozadan o\'tmagansiz')).ok, true);
r = (await meniki(ISHCHI)).kunlar[0]; assert.deepEqual([r.holat, r.javob, r.kim], ['togri', 'Darvozadan o\'tmagansiz', 'hsx_prorab']); assert.deepEqual((await meniki(ISHCHI2)).kunlar, []);
assert.equal((await one('select count(*)::int n from t2_maydon_davomat')).n, 0);
// Ishchi tabelni o'zi yoza olmaydi; prorab o'z obyektida yozadi
const tabel = (u, ob, kd) => rpc('t2_maydon_davomat_yoz_v1', { p_actor_id: u, p_kompaniya_id: K, p_operation_id: uid(), p_obyekt_id: ob, p_sana: bugun, p_qatorlar: JSON.stringify([{ kadr_id: kd, soat: 8, sabab: null }]) });
await rad(tabel(ISHCHI, A, KA)); await rad(tabel(HSE, A, KA)); assert.equal((await tabel(PRORAB, A, KA)).ok, true); assert.equal((await tabel(PRORAB, B, KB)).code, 'DOIRA_YOQ');
r = await rpc('t2_ishchi_men_v1', { p_kompaniya_id: K, p_actor_id: ISHCHI, p_data: {} }); assert.equal(r.ism, 'Aliyev A.'); assert.equal(Number(r.davomat[0].soat), 8); assert.ok(!/summa|oylik|narx|maosh/i.test(JSON.stringify(r)));
ok('ishchi xato kunni aytadi: faqat o\'zi haqida, tabel o\'zgarmaydi; prorab o\'z obyektida ko\'radi va javob beradi; ishchi va muhandis tabel yozolmaydi');

// ── HSE doirasi: tor muhandis faqat A; cheklanmagan muhandis avvalgidek hammasi ──
const ins = (u, ob, ids) => rpc('t2_hr_hse_instruktaj_yoz_v1', { p_actor_id: u, p_kompaniya_id: K, p_operation_id: uid(), p_obyekt_id: ob, p_tur: 'kirish', p_sana: bugun, p_instruktor: 'Sinov I.', p_mavzu: null, p_kadr_ids: ids });
assert.equal((await ins(HSEO, B, [KB])).code, 'OBYEKT_DOIRA'); assert.equal((await ins(HSEO, A, [KA])).soni, 1); assert.equal((await ins(HSE, B, [KB])).soni, 1); await rad(ins(ISHCHI, A, [KA]));
const insB = (await one('select id from t2_hr_hse_instruktaj where kadr_id = $1', [KB])).id;
const insBekor = (u, id) => rpc('t2_hr_hse_instruktaj_bekor_v1', { p_actor_id: u, p_kompaniya_id: K, p_operation_id: uid(), p_id: id, p_sabab: 'xato yozilgan' });
assert.equal((await insBekor(HSEO, insB)).code, 'OBYEKT_DOIRA');
const sizYoz = (u, kd) => rpc('t2_hse_siz_yoz_v1', { p_actor_id: u, p_kompaniya_id: K, p_operation_id: uid(), p_kadr_id: kd, p_berildi: bugun, p_qatorlar: JSON.stringify([{ kod: 'kaska', soni: 1 }]), p_imzo: true });
const guv = (u, kd, tur = 'tibbiy') => rpc('t2_hse_guvohnoma_yoz_v1', { p_actor_id: u, p_kompaniya_id: K, p_operation_id: uid(), p_kadr_id: kd, p_tur: tur, p_raqam: null, p_berilgan: null, p_amal_gacha: '2099-01-01', p_guruh: null, p_tashkilot: null });
assert.equal((await sizYoz(HSEO, KB)).code, 'OBYEKT_DOIRA'); assert.equal((await sizYoz(HSEO, KA)).ok, true); assert.equal((await guv(HSEO, KB)).code, 'OBYEKT_DOIRA');
for (const k of [KA, KB]) for (const tr of ['tibbiy', 'mm_bilim']) assert.equal((await guv(HSE, k, tr)).ok, true);
const birl = (ob, kd) => rpc('t2_hr_hse_instruktaj_yoz_v1', { p_actor_id: HSE, p_kompaniya_id: K, p_operation_id: uid(), p_obyekt_id: ob, p_tur: 'birlamchi', p_sana: bugun, p_instruktor: 'Sinov I.', p_mavzu: null, p_kadr_ids: [kd] });
await birl(A, KA); await birl(B, KB);
const nar = (u, ob, kd) => rpc('t2_hse_naryad_yoz_v1', { p_actor_id: u, p_kompaniya_id: K, p_operation_id: uid(), p_obyekt_id: ob, p_ish_turi: 'boshqa', p_ish_nomi: 'Demontaj', p_ish_joyi: '1-qavat', p_xavf: null, p_dan: bugun, p_gacha: bugun, p_beruvchi: 'Bir B.', p_rahbar: 'Ikki I.', p_ishlab_chiqaruvchi: 'Uch U.', p_choralar: JSON.stringify([{ matn: 'Hudud o\'ralgan', bajarildi: true }]), p_kadr_ids: [kd], p_raqam: null });
const nAmal = (u, id, amal, x = {}) => rpc('t2_hse_naryad_amal_v1', { p_actor_id: u, p_kompaniya_id: K, p_operation_id: uid(), p_id: id, p_amal: amal, p_gacha: x.gacha ?? null, p_izoh: x.izoh ?? null, p_kadr_ids: null, p_bajarildi: null });
assert.equal((await nar(HSEO, B, KB)).code, 'OBYEKT_DOIRA'); const NB = await nar(HSE, B, KB), NA = await nar(HSEO, A, KA); assert.equal(NB.ok, true, JSON.stringify(NB)); assert.equal(NA.ok, true, JSON.stringify(NA));
assert.equal((await nAmal(HSEO, NB.id, 'yop')).code, 'OBYEKT_DOIRA');
const ertaga = (await one(`select ($1::date + 3)::text d`, [bugun])).d;
assert.equal((await nAmal(HSEO, NA.id, 'uzaytir', { gacha: ertaga, izoh: 'ish tugamadi' })).ok, true); assert.equal((await nAmal(HSEO, NA.id, 'yop')).ok, true);
const hod = (u, ob, id = null, v = null) => rpc('t2_hse_hodisa_yoz_v1', { p_actor_id: u, p_kompaniya_id: K, p_operation_id: uid(), p_id: id, p_kutilgan_versiya: v, p_hodisa: { ...HOD, obyekt_id: ob, holat: 'tergov' } });
assert.equal((await hod(HSEO, B)).code, 'OBYEKT_DOIRA'); const HB = await hod(HSE, B); assert.equal(HB.ok, true);
assert.equal((await hod(HSEO, A, HB.id, 1)).code, 'OBYEKT_DOIRA'); // begona hodisani o'z obyektiga «ko'chirib» ham bo'lmaydi
const chora = (u, id, c) => rpc('t2_hse_chora_yoz_v1', { p_actor_id: u, p_kompaniya_id: K, p_operation_id: uid(), p_id: id, p_chora: c });
assert.equal((await chora(HSEO, null, { manba: 'hodisa', hodisa_id: HB.id, matn: 'Panjara qo\'yish', masul: 'Bir B.', muddat: ertaga })).code, 'OBYEKT_DOIRA');
const CB = await chora(HSE, null, { manba: 'hodisa', hodisa_id: HB.id, matn: 'Panjara qo\'yish', masul: 'Bir B.', muddat: ertaga }); assert.equal(CB.ok, true); assert.equal((await chora(HSEO, CB.id, { holat: 'bajarildi' })).code, 'OBYEKT_DOIRA');
assert.equal((await rpc('t2_hse_bekor_v1', { p_actor_id: HSEO, p_kompaniya_id: K, p_operation_id: uid(), p_jadval: 'hodisa', p_id: HB.id, p_sabab: 'xato' })).code, 'OBYEKT_DOIRA');
r = await royxat(HSEO); assert.deepEqual([r.odamlar.map((x) => x.ism), r.obyektlar.map((x) => x.nom), r.naryadlar.map((x) => x.obyekt_id), r.hodisalar.map((x) => x.obyekt_id), r.choralar.length, new Set(r.guvohnomalar.map((x) => x.kadr_id)).size], [['Aliyev A.'], ['A blok'], [A], [A], 0, 1]);
assert.equal((await royxat(HSEO, B)).code, 'OBYEKT_DOIRA'); assert.equal((await rpc('t2_hr_hse_royxat_v1', { p_kompaniya_id: K, p_actor_id: HSEO, p_obyekt_id: B })).code, 'OBYEKT_DOIRA');
r = await royxat(HSE); assert.deepEqual([r.odamlar.length, r.obyektlar.length, r.naryadlar.length, r.hodisalar.length, r.choralar.length], [2, 2, 2, 2, 1]);
r = await royxat(BOSS); assert.equal(r.odamlar.length, 2); await rad(royxat(ISHCHI)); await rad(royxat(BEGONA), /./);
assert.ok(!/summa|oylik|maosh|narx/i.test(JSON.stringify(await royxat(HSE))));
ok('doira: bitta obyekt muhandisi faqat o\'z obyekti odami, naryadi, hodisasi va chorasini ko\'radi va yozadi; cheklanmagan muhandis va rahbar avvalgidek hammasini');

// Muhandis F-2 ni tasdiqlay olmaydi, kadr va maosh ro'yxatini ocholmaydi (haqiqiy ruxsat funksiyasi)
const bor = async (u, p) => (await one('select public.t2_permission_allowed_v2($1, $2, $3) b', [K, u, p])).b;
for (const p of ['f2.approve', 'f2.prepare', 'f2.read', 'payroll.read', 'hr.read', 'hr.tabel.write', 'fakt.write', 'smeta.read', 'narx.read', 'financial.read']) for (const u of [HSE, ISHCHI]) assert.equal(await bor(u, p), false, p);
await rad(rpc('t2_hr_xodimlar_v1', { p_kompaniya_id: K, p_actor_id: HSE })); await rad(rpc('t2_hr_xodimlar_v1', { p_kompaniya_id: K, p_actor_id: ISHCHI }));
for (const p of ['warehouse.write', 'financial.read', 'payroll.read', 'company.member.manage']) assert.equal(await bor(PRORAB, p), false, p);
ok('muhandis va ishchida F-2, smeta, narx, maosh va tabel huquqi yo\'q; prorabda ombor chiqimi, moliya va maosh yo\'q');

// ── Rollback ──
await rad(db.exec(mig(M1, '.rollback')), /HSE_XABAR_ROLLBACK_NONEMPTY/); await db.exec('rollback');
await rad(db.exec(mig(M3, '.rollback')), /HSE_SHAXSIY_ROLLBACK_NONEMPTY/); await db.exec('rollback'); await db.exec('delete from t2_hse_hodisa_foto; update t2_hm_fayl set joriy_versiya_id = null; delete from t2_hm_versiya; delete from t2_hm_fayl; delete from t2_document_registry');
await db.exec(mig(M3, '.rollback')); await db.exec(mig(M2, '.rollback')); for (const f of YAMOQ) assert.equal(await def(f), ESKI[f], f);
await db.exec('delete from t2_hse_hodisa_foto; delete from t2_hse_xabar; delete from t2_hr_kun_xabar'); await db.exec(mig(M1, '.rollback'));
assert.equal((await one(`select to_regclass('public.t2_hse_xabar') t`)).t, null);
for (const m of [M1, M2, M3]) await db.exec(mig(m)); for (const m of [M1, M2, M3]) await db.exec(mig(m, '.acceptance'));
ok('rollback: yozuv bor - to\'xtaydi; 19 funksiya harfma-harf avvalgi holiga qaytadi; qayta qo\'llanadi');
await db.close();
console.log(`hse-xabar: ${soni} guruh OK`);
