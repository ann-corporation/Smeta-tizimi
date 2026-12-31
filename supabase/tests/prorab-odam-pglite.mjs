// PRORAB ODAM BIRIKTIRADI (20270303205300): o'z obyektiga, faqat kompaniyadagi dala odamini. Hamma migratsiya yuklangan toza bazada, HAQIQIY rollar bilan, ikki tomonlama.
// PGLITE_DIR - paket papkasi; PO_SNAP - (ixtiyoriy) tayyor baza nusxasi. Sintetik ma'lumot, hech qaysi bazaga ulanmaydi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID as uid } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const mig = (t = '') => readFileSync(new URL(`../migrations/20270303205300_t2_prorab_odam_v1${t}.sql`, import.meta.url), 'utf8');
let db;
if (process.env.PO_SNAP) db = new PGlite({ loadDataDir: new Blob([readFileSync(process.env.PO_SNAP)]), extensions: { pg_trgm: (await import(pathToFileURL(resolve(runtime, 'dist/contrib/pg_trgm.js')).href)).pg_trgm } });
else { db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270303205299' }); }
await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args).map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : x)))).r; };
const kod = (p) => p.then((r) => (r.ok ? 'ok' : r.code), (e) => (/PERMISSION_DENIED|42501|AUTHORIZATION|a'zo|AZO/i.test(String(e.message) + e.code) ? 'RUXSAT' : 'XATO ' + e.message));
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
// Sinov bazasida audit yozuvchisi bo'sh nusxa: iz haqiqatan yozilishini ko'rish uchun shu yerda jadvalga yozadigan qilinadi.
await db.exec(`create table sinov_audit(k bigint, amal text, modul text, o bigint, izoh text, kim text); create or replace function public.t2_audit_yoz(p_kompaniya_id bigint, p_amal_turi text, p_modul text default null, p_obyekt_id bigint default null, p_tafsilot text default null, p_kim text default null, p_ip text default null)
  returns jsonb language sql set search_path to 'public', 'extensions', 'pg_temp' as $$ insert into public.sinov_audit values (p_kompaniya_id, p_amal_turi, p_modul, p_obyekt_id, p_tafsilot, p_kim) returning '{}'::jsonb $$`);
const def = async () => (await one(`select pg_get_functiondef('public.t2_maydon_ol_v1(bigint,bigint,text,jsonb)'::regprocedure) d`)).d;
const ESKI = await def();
for (let i = 0; i < 2; i++) await db.exec(mig());
await db.exec(mig('.acceptance')); ok('migratsiya ikki marta + acceptance');

const kom = async (k) => (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $1, true) returning id`, [k])).id;
const K = await kom('PO1'), K2 = await kom('PO2');
const odam = async (nom, rol, k = K, holat = 'faol') => { const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, ['po_' + nom])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, $4)`, [u, k, rol, holat]); return u; };
const obyekt = async (nom, k = K) => { const l = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, $2) returning id`, [k, nom])).id;
  return (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [k, l, nom])).id; };
const boss = await odam('boss', 'boss'), pA = await odam('prorab_a', 'prorab'), pA2 = await odam('prorab_a2', 'prorab'), pB = await odam('prorab_b', 'prorab'), pErkin = await odam('prorab_erkin', 'prorab'), pOqi = await odam('prorab_oqish', 'prorab');
const O1 = await obyekt('A blok'), O2 = await obyekt('B blok'), O3 = await obyekt('Begona', K2);
const rahbar = (u, o, ruxsat = 'write', kim = boss) => rpc('t2_mindmap_masul_v1', { p_actor_id: kim, p_kompaniya_id: K, p_obyekt_id: o, p_loyiha_id: null, p_foydalanuvchi_id: u, p_ruxsat: ruxsat, p_operation_id: uid() });
for (const [u, o, r] of [[pA, O1, 'write'], [pA2, O1, 'manage'], [pB, O2, 'write'], [pOqi, O1, 'read']]) assert.equal((await rahbar(u, o, r)).ok, true);
const DALA = ['usta', 'brigadir', 'ishchi', 'haydovchi', 'qorovul', 'geodezist'];
const D = {}; for (const r of DALA) D[r] = await odam(r, r);
const biriktir = (kim, u, o = O1, ha = true, op = uid(), k = K) => rpc('t2_obyekt_odam_biriktir_v1', { p_actor_id: kim, p_kompaniya_id: k, p_operation_id: op, p_obyekt_id: o, p_foydalanuvchi_id: u, p_biriktir: ha });
const chiqar = (kim, u, o = O1) => biriktir(kim, u, o, false);
const royxat = (kim, o = O1, k = K) => rpc('t2_maydon_ol_v1', { p_actor_id: kim, p_kompaniya_id: k, p_bolim: 'obyekt_odamlar', p_filtr: o ? { obyekt_id: o } : {} });
const yozuv = (u, o = O1) => one(`select ruxsat, holat, berilgan_by, versiya from t2_obyekt_foydalanuvchi_ruxsat where obyekt_id = $1 and foydalanuvchi_id = $2`, [o, u]);
const koradi = async (u, o) => (await one(`select public._t2_obyekt_doira_ok($1, $2, $3) x`, [u, K, o])).x;
const sana = async () => (await one(`select count(*)::int n from t2_obyekt_foydalanuvchi_ruxsat`)).n;

// ── Qila oladi
// Geodezist faqat biriktirilganini ko'rishi 20270303210000 dan keyin yoqiladi: undan oldingi bazada u hali idora roli.
const cheklangan = async (r) => (await one(`select public._t2_obyekt_doira_ok($1, $2, $3) x`, [D[r], K, O2])).x === false;
for (const r of DALA) { if (r !== 'geodezist' || await cheklangan(r)) assert.equal(await koradi(D[r], O1), false); assert.equal(await kod(biriktir(pA, D[r])), 'ok', r); assert.equal(await koradi(D[r], O1), true); assert.equal(await koradi(D[r], O2), false); }
assert.deepEqual(await yozuv(D.usta), { ruxsat: 'write', holat: 'faol', berilgan_by: pA, versiya: 1 });
assert.equal(await kod(chiqar(pA, D.ishchi)), 'ok'); assert.equal(await koradi(D.ishchi, O1), false);
assert.equal(await kod(biriktir(pA2, D.ishchi)), 'ok'); assert.equal(await kod(chiqar(pA, D.ishchi)), 'ok'); // shu obyektning ikkinchi prorabi ham
assert.equal(await kod(biriktir(pB, D.usta, O2)), 'ok'); assert.equal(await koradi(D.usta, O1), true); // ikkinchi obyekt birinchisini uzmaydi
ok('prorab o\'z obyektiga olti dala rolini biriktiradi va chiqaradi: odam faqat shu obyektni ko\'radi');

// ── Rad: kim, qayerga, kimni
const oldin = await sana(); const yangi = await odam('yangi_usta', 'usta');
for (const [kim, nom] of [[D.usta, 'usta'], [D.brigadir, 'brigadir'], [await odam('kuz', 'kuzatuvchi'), 'kuzatuvchi'], [await odam('omb', 'omborchi'), 'omborchi']]) assert.equal(await kod(biriktir(kim, yangi)), 'RUXSAT', nom);
const pto = await odam('pto', 'pto'); await rahbar(pto, O1); assert.equal(await kod(biriktir(pto, yangi)), 'FAQAT_PRORAB');
assert.equal(await kod(biriktir(pB, yangi)), 'OBYEKT_SIZGA_EMAS'); assert.equal(await kod(biriktir(pErkin, yangi)), 'OBYEKT_SIZGA_EMAS'); assert.equal(await kod(biriktir(pOqi, yangi)), 'OBYEKT_SIZGA_EMAS');
assert.equal(await kod(biriktir(pA, yangi, O3)), 'OBYEKT_SIZGA_EMAS'); assert.equal(await kod(biriktir(pA, yangi, 999999)), 'OBYEKT_SIZGA_EMAS'); assert.equal(await kod(biriktir(pA, yangi, O3, true, uid(), K2)), 'RUXSAT');
for (const r of ['boss', 'admin', 'rahbar', 'bugalter', 'pto', 'prorab', 'omborchi', 'kadr', 'taminotchi', 'mexanik', 'inspektor', 'laborant', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'dispetcher']) assert.equal(await kod(biriktir(pA, await odam('nishon_' + r, r))), 'DALA_ODAMI_EMAS', r);
assert.equal(await kod(biriktir(pA, await odam('begona_usta', 'usta', K2))), 'DALA_ODAMI_EMAS'); assert.equal(await kod(biriktir(pA, 999999)), 'DALA_ODAMI_EMAS');
const ketgan = await odam('ketgan', 'usta', K, 'bekor').catch(() => odam('ketgan2', 'usta', K, 'toxtatilgan')); assert.equal(await kod(biriktir(pA, ketgan)), 'DALA_ODAMI_EMAS');
const bloklangan = await odam('bloklangan', 'usta'); await q(`update t2_foydalanuvchi set holat = 'bloklangan' where id = $1`, [bloklangan]).catch(() => q(`update t2_foydalanuvchi set holat = 'bekor' where id = $1`, [bloklangan])); assert.equal(await kod(biriktir(pA, bloklangan)), 'DALA_ODAMI_EMAS');
assert.equal(await kod(biriktir(pA, pA)), 'OZINI_MUMKIN_EMAS'); assert.equal(await kod(chiqar(pA, pA)), 'OZINI_MUMKIN_EMAS'); assert.equal(await kod(chiqar(pA, pA2)), 'DALA_ODAMI_EMAS'); assert.equal(await kod(chiqar(pA, pto)), 'DALA_ODAMI_EMAS');
assert.equal(await sana(), oldin + 1, 'radlarda yozuv yo\'q (bittasi - rahbar qo\'shgan PTO)');
ok('rad: boshqa rol, boshqa va begona obyekt, biriktirilmagan yoki faqat ko\'radigan prorab, idora xodimi, inspektor, begona, ketgan va bloklangan odam, o\'zi');

// ── Rahbar qarori ustun
const rU = await odam('rahbar_ustasi', 'usta'); await rahbar(rU, O1, 'manage');
assert.equal(await kod(biriktir(pA, rU)), 'ok'); assert.deepEqual(await yozuv(rU), { ruxsat: 'manage', holat: 'faol', berilgan_by: boss, versiya: 1 }); // bor odam: hech narsa o'zgarmaydi
assert.equal(await kod(chiqar(pA, rU)), 'RAHBAR_BIRIKTIRGAN'); await rahbar(rU, O1, null); assert.equal(await kod(biriktir(pA, rU)), 'RAHBAR_CHIQARGAN'); assert.equal(await koradi(rU, O1), false);
await rahbar(D.qorovul, O1, null); assert.equal(await kod(biriktir(pA, D.qorovul)), 'RAHBAR_CHIQARGAN'); // prorab qo'shgan, rahbar chiqargan
await rahbar(D.qorovul, O1); assert.equal(await koradi(D.qorovul, O1), true);
assert.equal(await kod(chiqar(pA, yangi)), 'ok'); assert.equal(await yozuv(yangi), undefined); // yo'q odamni chiqarish yozuv yaratmaydi
{ // Biriktirgan rahbar keyin prorab bo'lib qoladi: qarori rahbar qarori bo'lib turadi. Prorab keyin rahbar bo'lsa, u qo'shgan odamni boshqa prorab chiqara oladi.
  const eskiRahbar = await odam('eski_rahbar', 'boss'), u1 = await odam('u1', 'usta'), u2 = await odam('u2', 'usta'); await rahbar(u1, O1, 'write', eskiRahbar); await q(`update t2_azolik set rol = 'prorab' where foydalanuvchi_id = $1`, [eskiRahbar]);
  assert.equal(await kod(chiqar(pA, u1)), 'RAHBAR_BIRIKTIRGAN'); assert.equal((await royxat(pA)).odamlar.find((x) => x.id === u1).ozgartira_oladi, false);
  assert.equal(await kod(biriktir(pA2, u2)), 'ok'); await q(`update t2_azolik set rol = 'boss' where foydalanuvchi_id = $1`, [pA2]); assert.equal(await kod(chiqar(pA, u2)), 'ok'); await q(`update t2_azolik set rol = 'prorab' where foydalanuvchi_id = $1`, [pA2]); }
ok('rahbar biriktirganini prorab chiqarmaydi, rahbar chiqarganini qaytarmaydi, rahbar bergan daraja o\'zgarmaydi');

// ── Takror bosish va iz
const op = uid(), a1 = await biriktir(pA, yangi, O1, true, op); assert.deepEqual(await biriktir(pA, yangi, O1, true, op), { ...a1, takror: true }); assert.equal((await yozuv(yangi)).versiya, 1);
assert.equal(await kod(biriktir(pA, D.haydovchi, O1, true, op)), 'OPERATION_ID_ZIDDIYAT'); assert.equal(await kod(biriktir(pA, yangi, O1, false, op)), 'OPERATION_ID_ZIDDIYAT'); assert.equal(await kod(biriktir(pA, yangi, O1, true, null)), 'OPERATION_ID_KERAK'); assert.equal(await kod(biriktir(pA, yangi, O1, null)), 'SHAKL');
assert.deepEqual(await q(`select amal, o, kim from sinov_audit where izoh like $1`, [`foydalanuvchi=${yangi};%`]), [{ amal: 'prorab_odam_biriktirdi', o: O1, kim: `actor:${pA}` }]);
await rahbar(pA, O1, null); assert.equal(await kod(biriktir(pA, yangi, O1, true, op)), 'OBYEKT_SIZGA_EMAS'); assert.equal((await royxat(pA).then((r) => r.biriktiradi, () => false)) ?? false, false); await rahbar(pA, O1);
ok('takror bosish bitta yozuv, begona raqam bilan takror rad, audit bor; obyektdan chiqarilgan prorab eski javobni ham olmaydi');

// ── Ro'yxat
const r1 = await royxat(pA); assert.equal(r1.biriktiradi, true); assert.ok(r1.odamlar.every((x) => DALA.includes(x.rol) && Object.keys(x).sort().join() === 'biriktirilgan,id,nom,ozgartira_oladi,rol'));
const bor = Object.fromEntries(r1.odamlar.map((x) => [x.id, x])); for (const x of [pA, pto, boss, ketgan, bloklangan]) assert.equal(bor[x], undefined);
assert.deepEqual([bor[yangi].biriktirilgan, bor[yangi].ozgartira_oladi, bor[D.qorovul].biriktirilgan, bor[D.qorovul].ozgartira_oladi, bor[rU].biriktirilgan, bor[rU].ozgartira_oladi, bor[D.ishchi].biriktirilgan], [true, true, true, false, false, false, false]);
for (const u of [pErkin, pOqi, pto, D.usta, boss]) { const r = await royxat(u); assert.deepEqual([r.biriktiradi, r.odamlar], [false, []]); }
assert.equal(await kod(royxat(pB)), 'DOIRA_YOQ'); assert.equal(await kod(royxat(pA, null)), 'OBYEKT_KERAK'); assert.equal(await kod(royxat(pA, O3)), 'OBYEKT_BEGONA'); assert.equal(await kod(royxat(await odam('begona_boss', 'boss', K2))), 'RUXSAT');
ok('ro\'yxat faqat biriktira oladigan prorabga, ism va rol bilan; qolganlarga bo\'sh');

const qoldi = await sana(); await db.exec(mig('.rollback')); assert.equal(await def(), ESKI); assert.equal(await sana(), qoldi);
assert.equal((await one(`select count(*)::int n from pg_proc where proname in ('t2_obyekt_odam_biriktir_v1', '_t2_obyekt_prorabmi_v1', '_t2_obyekt_prorab_yozgani_v1', '_t2_obyekt_prorabniki_v1', '_t2_obyekt_dala_odami_v1', '_t2_obyekt_dala_odamlari_v1')`)).n, 0); await db.exec(mig()); await db.exec(mig('.acceptance'));
ok('rollback eski funksiyani belgisigacha qaytaradi, biriktirilgan odamlar qoladi; qayta qo\'llanadi');
console.log(`prorab-odam: ${n} guruh OK`);
