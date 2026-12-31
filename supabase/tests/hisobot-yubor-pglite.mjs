// KUNLIK HISOBOT BUYURTMACHIGA (20270303205200): prorab yuboradi, buyurtmachi faqat yuborilganini va faqat ochiq qismini ko'radi.
// Hamma migratsiya yuklangan toza bazada, HAQIQIY aloqa/ruxsat funksiyalari bilan, ikki tomonlama. PGLITE_DIR - paket papkasi; KH_SNAP - (ixtiyoriy) tayyor baza nusxasi. Sintetik ma'lumot.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID as uid } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const mig = (t = '') => readFileSync(new URL(`../migrations/20270303205200_t2_hisobot_yubor_v1${t}.sql`, import.meta.url), 'utf8');
let db;
if (process.env.KH_SNAP) db = new PGlite({ loadDataDir: new Blob([readFileSync(process.env.KH_SNAP)]), extensions: { pg_trgm: (await import(pathToFileURL(resolve(runtime, 'dist/contrib/pg_trgm.js')).href)).pg_trgm } });
else { db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270303205199' }); }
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
for (let i = 0; i < 2; i++) await db.exec(mig()); await db.exec(mig('.acceptance')); ok('migratsiya ikki marta + acceptance; hech qaysi shablon hisobotni o\'zidan o\'zi ochmaydi');

const kom = async (k, inn) => (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol, inn) values ($1, $1, $1, true, $2) returning id`, [k, inn])).id;
const K = await kom('Pudratchi', '300000101'), B = await kom('Buyurtmachi', '300000102'), T = await kom('Begona', '300000103');
const odam = async (nom, rol, k = K) => { const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, ['kh_' + nom])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u; };
const boss = await odam('boss', 'boss'), prorab = await odam('prorab', 'prorab'), prorabB = await odam('prorab_b', 'prorab'), usta = await odam('usta', 'usta'), kuz = await odam('kuz', 'kuzatuvchi');
const bBoss = await odam('b_boss', 'boss', B), bIshchi = await odam('b_ishchi', 'ishchi', B), tBoss = await odam('t_boss', 'boss', T);
const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov') returning id`, [K])).id;
const obyekt = async (nom) => (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [K, L, nom])).id;
const O1 = await obyekt('A blok'), O2 = await obyekt('B blok');
await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [O2, prorabB]);
const bugun = (await one(`select (now() at time zone 'Asia/Tashkent')::date::text d`)).d, oy = bugun.slice(0, 7);
const kadr = async (ism) => (await one(`insert into t2_kadr_mustaqil(kompaniya_id, ism_sharif, lavozim, holat) values ($1, $2, 'ishchi', 'faol') returning id`, [K, ism])).id;
const X1 = await kadr('Maxfiy Ism Bir'), X2 = await kadr('Maxfiy Ism Ikki');
const br = await rpc('t2_maydon_brigada_saqla_v1', { p_actor_id: boss, p_kompaniya_id: K, p_operation_id: uid(), p_brigada_id: null, p_kutilgan_versiya: null, p_nom: 'Karimov Anvar brigadasi', p_brigadir_kadr_id: null, p_holat: 'faol' }); assert.equal(br.ok, true, JSON.stringify(br));
for (const [k, soat, sabab] of [[X1, 8, null], [X2, 0, 'kasal']]) await q(`insert into t2_maydon_davomat(kompaniya_id, obyekt_id, kadr_id, brigada_id, sana, soat, sabab, kim) values ($1, $2, $3, $4, $5, $6, $7, $8)`, [K, O1, k, br.id, bugun, soat, sabab, prorab]);
const asl = async (o, nom, x = '') => q(`insert into t2_qator(obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm, tartib, qoshimcha) values ($1, $2, 'bl', 'E1', $3, 'm3', 100, 1, $4)`, [o, K, nom, x === 'qosh']);
await asl(O1, 'Beton quyish'); await asl(O2, 'Beton quyish'); await asl(O1, 'Usta Karimov 901234567, 5 000 000 so\'m', 'qosh');
await q(`insert into t2_tr_mashina(kompaniya_id, nomi, davlat_raqami, turi) values ($1, 'Karimov KamAZi', '80A111AA', 'samosval')`, [K]);
const hisobot = async (o, hajm = 12.5) => { const r = await rpc('t2_maydon_kunlik_hisobot_v1', { p_actor_id: prorab, p_kompaniya_id: K, p_operation_id: uid(), p_obyekt_id: o, p_sana: bugun,
  p_bolimlar: { fakt: [{ kod: 'E1', nom: 'Beton quyish', birlik: 'm3', hajm, narx: 777777 }, { kod: '901234567', nom: 'Usta Karimov 901234567, 5 000 000 so\'m', birlik: '5 mln so\'m', hajm: 2 }], texnika: [{ nom: 'Karimov KamAZi', raqam: '80A111AA', reys: 3, soat: 'Karimov 901234567', narx: 888888 }, { nom: 'Aka 901234567', soat: 4 }], foto: { soni: 3 }, izoh: 'ichki maxfiy izoh' } }); assert.equal(r.ok, true, JSON.stringify(r)); return r.id; };
const yubor = (u, id, op = uid(), k = K) => rpc('t2_maydon_hisobot_yubor_v1', { p_actor_id: u, p_kompaniya_id: k, p_operation_id: op, p_hisobot_id: id });
const kor = (u = bBoss, k = B, o = null) => rpc('t2_tomon_kunlik_hisobot_v1', { p_kompaniya_id: k, p_actor_id: u, p_oy: o });
const H1 = await hisobot(O1);

// ── Ruxsat ochilmaguncha hech narsa ketmaydi
assert.equal(await kod(yubor(prorab, H1)), 'OLUVCHI_YOQ');
const al = await rpc('t2_tomon_taklif_v1', { p_actor_id: boss, p_kompaniya_id: K, p_qabul_kompaniya_id: B, p_qabul_inn: '300000102', p_qabul_nom: null, p_taklif_rol: 'pudratchi', p_qabul_rol: 'zakazchik', p_turi: 'shartnoma', p_nom: 'Sinov', p_izoh: null, p_kod_xesh: null, p_operation_id: uid() }); assert.equal(al.ok, true, JSON.stringify(al));
assert.equal((await rpc('t2_tomon_javob_v1', { p_actor_id: bBoss, p_kompaniya_id: B, p_aloqa_id: al.id, p_qaror: 'qabul', p_izoh: null })).ok, true);
assert.equal(await kod(yubor(prorab, H1)), 'OLUVCHI_YOQ'); assert.deepEqual((await kor()).hisobotlar, []);
const gr = await rpc('t2_tomon_grant_saqla_v1', { p_actor_id: boss, p_kompaniya_id: K, p_aloqa_id: al.id, p_grantlar: [{ resurs: 'kunlik_hisobot', amallar: ['korish'], obyekt_id: O1 }] }); assert.equal(gr.ok, true, JSON.stringify(gr));
assert.deepEqual((await kor()).hisobotlar, []); // ochilgani o'zi yetmaydi: yuborilmagan hisobot ko'rinmaydi
ok('aloqaning o\'zi hisobotni ochmaydi; rahbar ochgandan keyin ham faqat yuborilgani ko\'rinadi');

// ── Yuborish
for (const [u, k, kutilgan] of [[usta, K, 'RUXSAT'], [kuz, K, 'RUXSAT'], [bBoss, K, 'RUXSAT'], [bBoss, B, 'TOPILMADI'], [prorabB, K, 'OBYEKT_DOIRA']]) assert.equal(await kod(yubor(u, H1, uid(), k)), kutilgan);
const op = uid(), y1 = await yubor(prorab, H1, op); assert.deepEqual([y1.ok, y1.oluvchilar], [true, ['Buyurtmachi']]); assert.deepEqual(await yubor(prorab, H1, op), { ...y1, takror: true }); assert.equal((await yubor(prorab, H1)).yuborildi, y1.yuborildi);
assert.deepEqual(await q(`select k, o, kim from sinov_audit where amal = 'maydon_hisobot_yuborildi'`), [{ k: K, o: O1, kim: `actor:${prorab}` }]);
const oz = await rpc('t2_maydon_ol_v1', { p_actor_id: prorab, p_kompaniya_id: K, p_bolim: 'hisobotlar', p_filtr: { obyekt_id: O1, dan: bugun, gacha: bugun } }); assert.equal(oz.qatorlar[0].yuborildi, y1.yuborildi);
ok('prorab o\'z obyektida yuboradi, kimga ketgani aytiladi; usta, kuzatuvchi, boshqa obyekt prorabi, begona kompaniya - rad; qayta bosish ikkinchi marta yubormaydi');

// ── Buyurtmachi nimani ko'radi
const r = (await kor()).hisobotlar; assert.equal(r.length, 1);
assert.deepEqual({ ...r[0], yuborildi: 0, id: 0, raqam: 0 }, { id: 0, raqam: 0, yuborildi: 0, obyekt_id: O1, obyekt: 'A blok', beruvchi: 'Pudratchi', sana: bugun, versiya: 1, odam_soni: 1, odam_soat: 8, brigadalar: [{ tartib: 1, soni: 1 }],
  ishlar: [{ kod: 'E1', nom: 'Beton quyish', birlik: 'm3', hajm: 12.5 }, { kod: null, nom: null, birlik: null, hajm: 2 }], texnika: [{ tur: 'samosval', reys: 3, soat: null }, { tur: 'boshqa', reys: null, soat: 4 }], prostoy_soat: null, foto_soni: 3 });
assert.doesNotMatch(JSON.stringify(r), /Maxfiy|maxfiy|kasal|777777|888888|Karimov|901234567|000 000|mln|80A111AA|Aka/);
assert.deepEqual((await kor(tBoss, T)).hisobotlar, []); assert.equal(await kod(kor(tBoss, B)), 'RUXSAT'); assert.equal(await kod(kor(bIshchi)), 'RUXSAT'); assert.deepEqual((await kor(boss, K)).hisobotlar, []); assert.deepEqual((await kor(bBoss, B, '2026-01')).hisobotlar, []); assert.equal((await kor(bBoss, B, 'x')).code, 'OY_NOTOGRI');
ok('buyurtmachi ishlar, hajm, odam soni, texnika turini ko\'radi; ism, brigada va mashina nomi, qo\'lda yozilgan ish nomi, telefon, kelmaganlik sababi, narx va ichki izoh ketmaydi; begona kompaniya hech narsa ko\'rmaydi');

// ── Kompaniyaga qo'shilgan tashqi odam ichki yozuvni o'qimaydi, xodim o'qiydi
{ const oq = (u, b, f = {}) => rpc('t2_maydon_ol_v1', { p_actor_id: u, p_kompaniya_id: K, p_bolim: b, p_filtr: { obyekt_id: O1, dan: bugun, gacha: bugun, ...f } }); const mijoz = await odam('mijoz', 'buyurtmachi'), pudr = await odam('pudr', 'pudratchi'), rahbar = await odam('rahbar', 'rahbar'), pto = await odam('pto', 'pto');
  for (const u of [kuz, mijoz, pudr]) for (const b of ['hisobot', 'hisobotlar', 'davomat', 'brigadalar', 'prostoy', 'naryad_imzo']) assert.equal(await kod(oq(u, b, { id: H1 })), 'ICHKI_YOZUV', b); assert.equal(await kod(oq(kuz, 'ishlar')), 'ok');
  for (const u of [boss, prorab, rahbar, pto]) for (const b of ['hisobot', 'hisobotlar', 'davomat', 'brigadalar', 'prostoy', 'naryad_imzo']) assert.equal(await kod(oq(u, b, { id: H1 })), 'ok', b); }
ok('pudratchi kompaniyasiga qo\'shilgan buyurtmachi, kuzatuvchi, pudratchi to\'liq hisobot, davomat va brigadani o\'qimaydi; rahbar, boss, prorab, PTO avvalgidek');

// ── Keyin ulangan kompaniya eski hisobotni ko'rmaydi; bitta amal raqami boshqa hisobotni yubormaydi
const B2 = await kom('Ikkinchi buyurtmachi', '300000104'), b2Boss = await odam('b2_boss', 'boss', B2);
{ const a2 = await rpc('t2_tomon_taklif_v1', { p_actor_id: boss, p_kompaniya_id: K, p_qabul_kompaniya_id: B2, p_qabul_inn: '300000104', p_qabul_nom: null, p_taklif_rol: 'pudratchi', p_qabul_rol: 'zakazchik', p_turi: 'shartnoma', p_nom: 'Sinov 2', p_izoh: null, p_kod_xesh: null, p_operation_id: uid() }); assert.equal(a2.ok, true, JSON.stringify(a2));
  assert.equal((await rpc('t2_tomon_javob_v1', { p_actor_id: b2Boss, p_kompaniya_id: B2, p_aloqa_id: a2.id, p_qaror: 'qabul', p_izoh: null })).ok, true); assert.equal((await rpc('t2_tomon_grant_saqla_v1', { p_actor_id: boss, p_kompaniya_id: K, p_aloqa_id: a2.id, p_grantlar: [{ resurs: 'kunlik_hisobot', amallar: ['korish'], obyekt_id: O1 }] })).ok, true); }
assert.deepEqual((await kor(b2Boss, B2)).hisobotlar, []); assert.equal((await kor()).hisobotlar.length, 1);
assert.deepEqual((await yubor(prorab, H1)).oluvchilar, ['Buyurtmachi', 'Ikkinchi buyurtmachi']); assert.equal((await kor(b2Boss, B2)).hisobotlar.length, 1); assert.equal((await one('select yuborildi::text = $2 b from t2_maydon_kunlik_hisobot where id = $1', [H1, y1.yuborildi])) !== null, true);
{ const hx = await hisobot(O2), x = await yubor(prorab, hx, op); assert.deepEqual([x.ok, x.code], [false, 'OPERATION_ID_ZIDDIYAT']); assert.equal((await one('select yuborildi from t2_maydon_kunlik_hisobot where id = $1', [hx])).yuborildi, null); }
ok('keyin ulangan buyurtmachi faqat o\'ziga yuborilganini ko\'radi; bir amal raqami bilan kelgan boshqa hisobot «yuborildi» demaydi');

// ── Tuzatilgan hisobot, boshqa obyekt, ruxsat bekor
const H2 = await hisobot(O1, 20); assert.equal(await kod(yubor(prorab, H1)), 'HISOBOT_ESKI'); assert.equal((await kor()).hisobotlar[0].ishlar[0].hajm, 12.5); assert.equal(await kod(yubor(prorab, H2)), 'ok');
{ const x = (await kor()).hisobotlar; assert.deepEqual([x.length, x[0].versiya, x[0].ishlar[0].hajm], [1, 2, 20]); }
const H3 = await hisobot(O2); assert.equal(await kod(yubor(boss, H3)), 'OLUVCHI_YOQ'); { const x = (await kor()).hisobotlar; assert.equal(x.length, 1); }
const G = (await one(`select id from t2_tomon_grant where aloqa_id = $1 and resurs = 'kunlik_hisobot'`, [al.id])).id; assert.equal((await rpc('t2_tomon_grant_bekor_v1', { p_actor_id: boss, p_kompaniya_id: K, p_grant_id: G })).ok, true); assert.deepEqual((await kor()).hisobotlar, []);
ok('tuzatilgani qayta yuborilguncha buyurtmachi eskisini ko\'radi, keyin yangisini; ochilmagan obyekt ketmaydi; ruxsat olib tashlansa darhol yopiladi');

await db.exec(mig('.rollback')); assert.equal(await def(), ESKI); assert.equal((await one('select count(*)::int n from t2_maydon_kunlik_hisobot where yuborildi is not null')).n, 2); await db.exec(mig()); await db.exec(mig('.acceptance'));
ok('rollback: o\'qish funksiyasi harfma-harf qaytadi, yuborilgan vaqt saqlanadi; qayta qo\'llanadi');
await db.close();
console.log(`hisobot-yubor: ${n} guruh OK`);
