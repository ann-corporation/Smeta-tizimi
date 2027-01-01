// Local synthetic-only contract test: 20270304110200_t2_tr_shina_v1 (real ma'lumot yo'q, prodga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/shina-pglite.mjs
// Tekshiriladi: o'rnatish/yechish, yurgan km (noma'lum = null), joy va ombor chiqimi ikki marta band bo'lmasligi, qaytarish, ruxsat, tenant, idempotentlik, rollback.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, S, sql, one, rpc, op } = await ptoDunyo();
let soni = 0; const ok = (m) => { soni++; console.log('ok', m); };
const NOM = '20270304110200_t2_tr_shina_v1';
const fayl = (q) => readFile(migratsiya(`${NOM}${q}.sql`), 'utf8');
await db.exec(await fayl('')); await db.exec(await fayl('.acceptance')); ok('migratsiya qayta qo‘llanadi, acceptance o‘tadi');

const boss = S.u.boss;
const yoz = (amal, d = {}, { kim = boss, k = S.k, o = op() } = {}) => rpc('t2_tr_shina_yoz_v1', { p_kompaniya_id: k, p_actor_id: kim, p_operation_id: o, p_data: { j: { ...d, amal } } });
const ol = (bolim = 'royxat', f = {}, kim = boss, k = S.k) => rpc('t2_tr_shina_ol_v1', { p_kompaniya_id: k, p_actor_id: kim, p_bolim: bolim, p_filtr: { j: f } });
const top = async (id) => (await ol()).shinalar.find((x) => Number(x.id) === Number(id));
const yaxshi = async (...a) => { const r = await yoz(...a); assert.equal(r.ok, true, JSON.stringify(r)); return r; };
const kod = async (k, ...a) => assert.equal((await yoz(...a)).code, k);
const mashina = async (nom, km, k = S.k) => Number((await one(`insert into t2_tr_mashina(kompaniya_id, nomi, turi, odometr_km) values ($1, $2, 'samosval', $3) returning id`, [k, nom, km])).id);
const m1 = await mashina('KamAZ sinov', 52000), m2 = await mashina('Kran sinov', 0);
const D = (n) => `2026-0${n}-01`;

// 1. O'rnatilgan shina: km kartadan; yechilgach davr km si; ikkinchi mashinada davom etadi
const a = await yaxshi('qosh', { olcham: '315/80 R22.5', marka: 'Sinov', seriya: 'S-1', resurs_km: 80000, mashina_id: m1, joy: 'Old chap', sana: D(3), km: 50000 });
let s = await top(a.id); assert.equal(s.holat, 'ornatilgan'); assert.equal(Number(s.yurgan_km), 2000); assert.equal(s.joy, 'Old chap'); assert.equal(s.ombordan, false);
await kod('KM_KICHIK', 'yech', { id: a.id, versiya: s.versiya, sana: D(5), km: 49999, sabab: 'almashdi' });
await kod('SANA_TARTIBI', 'yech', { id: a.id, versiya: s.versiya, sana: D(2), km: 51000, sabab: 'almashdi' });
await kod('SABAB_KERAK', 'yech', { id: a.id, versiya: s.versiya, sana: D(5), km: 51500 });
let y = await yaxshi('yech', { id: a.id, versiya: s.versiya, sana: D(5), km: 51500, sabab: 'mavsum almashdi' }); assert.equal(y.holat, 'zaxira');
assert.equal(Number((await top(a.id)).yurgan_km), 1500);
await kod('VERSIYA_ESKI', 'ornat', { id: a.id, versiya: s.versiya, mashina_id: m2, joy: '1', sana: D(6) });
await kod('SANA_TARTIBI', 'ornat', { id: a.id, versiya: y.versiya, mashina_id: m2, joy: '1', sana: D(4) });
y = await yaxshi('ornat', { id: a.id, versiya: y.versiya, mashina_id: m2, joy: '1', sana: D(6) });
s = await top(a.id); assert.equal(s.yurgan_km, null); assert.equal(s.davrlar.length, 2); assert.equal(Number(s.davrlar[1].km), 1500);
ok('yurgan km davrlar bo‘yicha; km yozilmagan davr bo‘lsa jami noma’lum (0 emas)');

// 2. Bir g'ildirakda bitta shina, bitta seriya bir marta
await yaxshi('qosh', { olcham: '315/80', mashina_id: m1, joy: 'Old chap', sana: D(6), km: 51600 });
await kod('JOY_BAND', 'qosh', { olcham: '315/80', mashina_id: m1, joy: ' old CHAP ', sana: D(7) });
await kod('JOY_BAND', 'qosh', { olcham: '315/80', mashina_id: m2, joy: '1', sana: D(7) });
await kod('SERIYA_BOR', 'qosh', { olcham: '315/80', seriya: 's-1' });
await kod('SHINA_BAND', 'ornat', { id: a.id, versiya: y.versiya, mashina_id: m1, joy: 'Old o‘ng', sana: D(7) });
await kod('SANA_KERAK', 'qosh', { olcham: '315/80', mashina_id: m1, joy: 'x' }); await kod('JOY_KERAK', 'qosh', { olcham: '315/80', mashina_id: m1, sana: D(7) });
await kod('DATE_IN_FUTURE', 'qosh', { olcham: '315/80', mashina_id: m1, joy: 'x', sana: '2099-01-01' });
await kod('INVALID_INPUT', 'qosh', { olcham: '' }); await kod('INVALID_INPUT', 'qosh', { olcham: '315/80', soni: 41 }); await kod('INVALID_INPUT', 'qosh', { olcham: '315/80', resurs_km: 'abc' });
ok('band joy, takror seriya va noto‘g‘ri maydon rad etiladi');

// 3. Xato amalni qaytarish: o'rnatish, yechish, chiqarish, karta
y = await yaxshi('qaytar', { id: a.id, versiya: y.versiya, sabab: 'xato mashina' }); assert.equal(y.holat, 'zaxira'); assert.equal(Number((await top(a.id)).yurgan_km), 1500);
y = await yaxshi('chiqar', { id: a.id, versiya: y.versiya, sana: D(8), sabab: 'yaroqsiz' }); assert.equal(y.holat, 'chiqarilgan'); assert.equal((await top(a.id)).chiqarilgan_sana, D(8));
await kod('SHINA_BAND', 'ornat', { id: a.id, versiya: y.versiya, mashina_id: m2, joy: '1', sana: D(9) });
y = await yaxshi('qaytar', { id: a.id, versiya: y.versiya, sabab: 'xato chiqarildi' }); assert.equal(y.holat, 'zaxira');
y = await yoz('qaytar', { id: a.id, versiya: y.versiya, sabab: 'yechilmagan edi' }); assert.equal(y.code, 'JOY_BAND'); // o'rniga boshqa shina qo'yilgan
const b = await yaxshi('qosh', { olcham: '12.00 R20', mashina_id: m1, joy: 'Orqa 1', sana: D(3), km: 50000 });
y = await yaxshi('yech', { id: b.id, versiya: b.versiya, sana: D(4), km: 50500, sabab: 'yorildi', chiqar: true }); assert.equal(y.holat, 'chiqarilgan');
y = await yaxshi('qaytar', { id: b.id, versiya: y.versiya, sabab: 'xato' }); assert.equal(y.holat, 'ornatilgan'); s = await top(b.id); assert.equal(s.joy, 'Orqa 1'); assert.equal(Number(s.yurgan_km), 2000); assert.equal(s.chiqarilgan_sana, null);
const c = await yaxshi('qosh', { olcham: 'xato karta' }); await yaxshi('qaytar', { id: c.id, versiya: c.versiya, sabab: 'xato karta' }); assert.equal(await top(c.id), undefined);
ok('xato o‘rnatish, yechish, chiqarish va karta sabab bilan ortga qaytadi');

// 4. Ombor chiqimi: ikkinchi hisob yo'q, miqdordan ortiq bog'lanmaydi, qaytgani ayriladi
const chiqim = async (nomi, n, { manba = 'ombor_chiqim_v1', opn = 'rasxod', juft = null, k = S.k } = {}) => Number((await one(`insert into t2_sklad_harakat(kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, manba, c11_juft_id, holat) values ($1, $7, $2, '2026-09-10', $3, 'шт', $4, $5, $6, 'faol') returning id`, [k, opn, nomi, n, manba, juft, S.o])).id);
const h1 = await chiqim('Шина 315/80 R22.5', 4), h2 = await chiqim('Кирпич', 100);
await chiqim('Шина 315/80 R22.5', 1, { manba: 'ombor_chiqim_qaytarish_v1', opn: 'prixod', juft: h1 });
let ch = await ol('chiqimlar'); assert.deepEqual(ch.qatorlar.map((x) => [Number(x.id), Number(x.qoldi)]), [[h1, 3]]);
assert.equal((await ol('chiqimlar', { qidir: 'kirpich' })).qatorlar.length, 1);
await yaxshi('qosh', { olcham: '315/80', harakat_id: h1, soni: 2 }); await kod('CHIQIM_YETMAYDI', 'qosh', { olcham: '315/80', harakat_id: h1, soni: 2 });
await yaxshi('qosh', { olcham: '315/80', harakat_id: h1 }); assert.equal((await ol('chiqimlar')).qatorlar.length, 0);
await kod('CHIQIM_TOPILMADI', 'qosh', { olcham: '315/80', harakat_id: 999999 });
// Ta'mir qismi jadvali #1361 da: u hali yo'q bazada shu shakldagi o'rinbosar, bor bazada haqiqiy ta'mir yozuvi bilan
if ((await one(`select to_regclass('public.t2_tr_tamir') as v`)).v) {
  const tamirYoz = async (d) => { const v = await rpc('t2_tr_tamir_yoz_v1', { p_kompaniya_id: S.k, p_actor_id: boss, p_operation_id: op(), p_data: { j: d } }); assert.equal(v.ok, true, JSON.stringify(v)); return v; };
  const tamir = await tamirYoz({ amal: 'tamir_och', mashina_id: m1, buzilgan_sana: D(5), tavsif: 'sinov ta’miri' });
  await tamirYoz({ amal: 'qism_bogla', id: tamir.id, harakat_idlar: [h2] });
} else {
  await sql(`create table t2_tr_tamir_qism(id bigint generated always as identity, kompaniya_id bigint, harakat_id bigint, holat text)`); await sql(`insert into t2_tr_tamir_qism(kompaniya_id, harakat_id, holat) values ($1, $2, 'faol')`, [S.k, h2]);
}
await kod('CHIQIM_TOPILMADI', 'qosh', { olcham: 'x-x', harakat_id: h2 });
assert.equal(Number((await one(`select count(*) n from t2_sklad_harakat where id in ($1, $2) and holat = 'faol'`, [h1, h2])).n), 2);
ok('ombor chiqimi: miqdoridan ortiq bog‘lanmaydi, ta’mirga ketgani shina bo‘lmaydi, ombor qatori o‘zgarmaydi');

// 5. Ruxsat, tenant, takror
const begona = Number((await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Begona', 'Begona', 'BGN', true) returning id`)).id), bm = await mashina('Begona mashina', 1, begona);
await kod('MASHINA_TOPILMADI', 'qosh', { olcham: '315/80', mashina_id: bm, joy: '1', sana: D(7) });
for (const kim of [S.u.pto, S.u.prorab, S.u.bugalter, S.u.kuzatuvchi]) assert.match((await yoz('qosh', { olcham: '315/80' }, { kim })).rad ?? '', /PERMISSION|RUXSAT/i);
for (const kim of [S.u.bugalter, S.u.kuzatuvchi]) assert.match((await ol('royxat', {}, kim)).rad ?? '', /PERMISSION_DENIED/);
const pr = await ol('royxat', {}, S.u.prorab); assert.equal(pr.ok, true); assert.equal(pr.yozish, false);
assert.ok((await yoz('qosh', { olcham: '315/80' }, { k: begona })).rad); assert.ok((await ol('royxat', {}, boss, begona)).rad);
const o = op(), t1 = await yaxshi('qosh', { olcham: 'takror' }, { o }), t2 = await yoz('qosh', { olcham: 'takror' }, { o }); assert.equal(t2.takror, true); assert.equal(t2.id, t1.id);
await kod('OPERATION_ID_CONFLICT', 'qosh', { olcham: 'boshqa' }, { o });
assert.equal((await ol('nimadir')).code, 'BOLIM_INVALID'); assert.ok(!JSON.stringify(await ol()).match(/narx|summa/));
ok('ruxsatsiz va begona kompaniya rad, takror yuborish ikkinchi yozuv bermaydi, pul chiqmaydi');

// 6. Rollback: yozuv bor - jadval qoladi; bo'sh - to'liq ketadi
await db.exec(await fayl('.rollback')); assert.equal((await one(`select to_regclass('public.t2_tr_shina') is not null as v`)).v, true);
await db.exec(await fayl('')); await sql('delete from t2_tr_shina'); await db.exec(await fayl('.rollback'));
assert.deepEqual(await one(`select to_regclass('public.t2_tr_shina') as a, to_regprocedure('public.t2_tr_shina_yoz_v1(bigint,bigint,uuid,jsonb)') as b`), { a: null, b: null });
ok('rollback yozuvni saqlaydi, bo‘sh bo‘lsa to‘liq oladi');
console.log(`${soni} ta tekshiruv o'tdi`);
