// 20270304140000_t2_sub_akt_tuzatish_v1 - xato foiz bilan qabul qilingan subpudrat aktini tuzatish akti. Sintetik pglite (real ma'lumot yo'q).
// Tekshiradi: akt va muhrlar o'zgarmaydi, ikkinchi firma tasdiqlaydi, o'zinikini tasdiqlab bo'lmaydi, ushlanma + avans + to'lanadi + jurnal bir xil, boshqa aktlar qimirlamaydi.
// STUB: buxgalteriya jurnalining hujjat to'plami (_t2_bux_kerak_v3_s4asos) va analitikasi; avans zachoti qoidasi (_t2_bux_kerak_v4) haqiqiy.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/sub-akt-tuzatish-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { db, q, V, call, J, tiyin, f, KOMP, imzola, qat, fakt, faktJami, f2, yub, qaror, hk } from './fixtures/sub-oyna-muhit.mjs';
import { oqi } from './lib/migratsiya-yuklash.mjs';
const MIG = '20270304140000_t2_sub_akt_tuzatish_v1';
const yon = (tur) => readFileSync(new URL(`../migrations/${MIG}.${tur}.sql`, import.meta.url), 'utf8');
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const sentinel = async (nom, fn) => { await db.exec('begin'); await fn(); await db.exec('rollback'); ok(nom); };

// ───── Buxgalteriya: haqiqiy zachet qoidasi, sodda hujjat to'plami ─────
await db.exec(`
  alter table t2_tolov add column if not exists yaratildi timestamptz default now();
  create table public.t2_bux_moslik(kompaniya_id bigint, kalit text, dt_kod text, kt_kod text);
  create table public.t2_bux_sozlama(kompaniya_id bigint primary key, shablon text);
  create table public.t2_bux_eski_qoida(kompaniya_id bigint, manba_tur text, manba_id bigint, qayta_vaqt timestamptz);
  insert into t2_bux_moslik select k, x.* from unnest(array[1,3,6]) k, (values ('tolov.avans_chiqim','4310','5110'),('avans.zachet_chiqim','6010','4310')) x(kalit, d, c);
  create function public._t2_bux_manba_analitika(a bigint, b text, c bigint, d bigint) returns jsonb language sql stable as $$ select '{"kontragent_id":null,"obyekt_id":null}'::jsonb $$;
  create function public._t2_bux_kerak_v3_s4asos(p bigint) returns jsonb language sql stable as $$
    select coalesce(jsonb_agg(z), '[]'::jsonb) from (
      select 'qarz_ish' as manba_tur, id as manba_id, 'asosiy' as qism, sana, '2010' as dt_kod, '6010' as kt_kod, summa, 7 as kontragent_id, shartnoma_id, 1 as obyekt_id from t2_qarz_asos where kompaniya_id = p and holat = 'faol'
      union all select 'tolov', id, 'asosiy', sana, '6010', '5110', summa, 7, shartnoma_id, 1 from t2_tolov where kompaniya_id = p and holat = 'faol' and tur <> 'qaytarim') z $$;`);
for (const [nom, k] of [['_t2_bux_pul_v1', 3], ['_t2_bux_zachet_foiz', 1], ['_t2_bux_kerak_v4', 3]]) await f(nom, k);

// ───── Migratsiya: takror, rollback, acceptance ─────
const tarif = async () => ({
  fn: await q(`select p.oid::regprocedure::text as imzo, md5(replace(pg_get_functiondef(p.oid), chr(13), '')) as xesh, has_function_privilege('service_role', p.oid, 'execute') as s, has_function_privilege('anon', p.oid, 'execute') as a
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.prokind = 'f' order by 1`),
  indeks: await q(`select indexname, indexdef from pg_indexes where schemaname = 'public' order by 1`), trigger: await q(`select tgname from pg_trigger where not tgisinternal order by 1`),
});
const oldin = await tarif();
await db.exec(oqi(MIG + '.sql')); const birinchi = await tarif();
await db.exec(oqi(MIG + '.sql')); assert.deepEqual(await tarif(), birinchi, 'takror qo\'llash');
await db.exec(yon('rollback')); assert.deepEqual(await tarif(), oldin); await db.exec(yon('rollback')); assert.deepEqual(await tarif(), oldin, 'rollback takrori');
await db.exec(oqi(MIG + '.sql')); for (const x of await q(yon('acceptance'))) assert.equal(x.ok, true, x.nom);
assert.deepEqual(oldin.fn.filter((x) => birinchi.fn.find((y) => y.imzo === x.imzo)?.xesh !== x.xesh).map((x) => x.imzo.replace(/\(.*/, '')).sort(),
  ['_t2_akt_hisob_v1', '_t2_bux_kerak_v4', '_t2_kutilmoqda_asos', '_t2_sub_avans_zachet_v1', 't2_sub_qamrov_hisob_kitob_v1']);
ok('migratsiya: takror, rollback aynan avvalgidek, acceptance; o\'zgargan funksiyalar ro\'yxati aniq');

// ───── Holat: A-B 60 m3 x 1000 (12% QQS), B-C 30 x 800. Foiz xato: ushlanma 5 (kelishilgani 10), avans 10 (kelishilgani 50) ─────
await db.exec(`insert into t2_foydalanuvchi(id, login, ism) values (13,'g2','Ikkinchi rahbar'),(46,'bux','Buxgalter A'),(36,'bb','Buxgalter B'),(35,'pt','PTO B'),(34,'pr','Prorab B'),(41,'iki','Ikki firma');
  insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values (13,1,'boss'),(46,1,'bugalter'),(36,3,'bugalter'),(35,3,'pto'),(34,3,'prorab'),(41,1,'boss'),(41,3,'boss');
  update t2_shartnoma set retention_foiz = 5, avans_zachet_foiz = 10 where id = 202; update t2_shartnoma set retention_foiz = 5, avans_zachet_foiz = 20 where id = 302;
  insert into t2_tolov(kompaniya_id, shartnoma_id, sana, summa, tur, yaratildi) values (1,202,'2026-12-01',10000,'avans','2026-12-01'),(3,302,'2026-12-01',1000,'avans','2026-12-01')`);
const ab = await imzola('A', 'B', 2, 101, [{ qator_id: 2, hajm: 60, narx: 1000 }], { shartnoma: 202 });
const bIsh = Number((await qat(ab.oyna, 'Beton ishi')).id);
const bc = await imzola('B', 'C', 4, ab.oyna, [{ qator_id: bIsh, hajm: 30, narx: 800 }], { shartnoma: 302 });
const cIsh = Number((await qat(bc.oyna, 'Beton ishi')).id);
const akt = async (past, qm, ust, ish, hajm, narx, raqam) => {
  await fakt(past, qm.oyna, ish, hajm); const y = await yub(past, qm, await f2(past, qm.oyna, hajm, narx, raqam)); assert.equal(y.ok, true, J(y));
  const k = await qaror(ust, y.taqdim_id); assert.equal(k.ok, true, J(k)); return Number(y.sub_akt_id);
};
const a1 = await akt('B', ab, 'A', bIsh, 10, 1000, '1'), a2 = await akt('B', ab, 'A', bIsh, 5, 1000, '2'), c1 = await akt('C', bc, 'B', cIsh, 5, 800, '1');
const yubor = (kim, id, u, a, o = {}) => call('t2_sub_akt_tuzatish_yubor_v1', o.actor ?? KOMP[kim][0], KOMP[kim][1], id, u, a, o.sabab === undefined ? 'Foiz shartnomadan xato ko\'chirilgan' : o.sabab, o.quruq ?? false, o.op ?? randomUUID());
const javob = (actor, k, id, j, izoh = null) => call('t2_sub_akt_tuzatish_javob_v1', actor, k, Number(id), j, izoh);
const s = (x) => (x == null ? null : tiyin(x));
const kor = async (kim, qm) => Object.fromEntries((await hk(kim, qm.id)).aktlar.map((x) => [Number(x.id), [Number(x.ushlanma.foiz), s(Math.round(Number(x.ushlanma.summa_qqs_siz) * 100) / 100), Number(x.avans_zachet.foiz), s(x.avans_zachet.summa_qqs_bilan), s(x.tolanadi_qqs_bilan)]]));
const qoldiq = async (kim = 'A', qm = ab) => s((await hk(kim, qm.id)).shartlar.avans_qoldiq_qqs_bilan);
const asos = (id) => V(`select id from t2_qarz_asos where operation_id = md5('sub_akt_qarz:' || $1::text)::uuid`, [String(id)]).then(Number);
// Jurnal: aktning hujjati bo'yicha zachet yig'indisi (tiyin) va kunlari.
const jurnal = async (k = 1) => { const r = {}; for (const x of (await call('_t2_bux_kerak_v4', k, false, '[]')).filter((y) => y.manba_tur === 'zachet_xarid')) { assert.equal(x.dt_kod + x.kt_kod, '60104310'); assert.equal(x.qism, 'asosiy'); (r[Number(x.manba_id)] ??= []).push([x.sana, s(x.summa)]); } return r; };
const jam = (j, id) => (j[id] ?? []).reduce((a, x) => a + x[1], 0);
const aktQatori = async () => J(await q('select * from t2_sub_akt order by id')) + J(await q('select * from t2_sub_akt_qator order by id')) + J(await q('select * from t2_qarz_asos order by id')) + J(await q('select * from t2_xarajat order by id')) + J(await q('select * from t2_tolov order by id')) + J(await q('select * from t2_akt order by id'));
// Akt 1: 10 000 / 11 200; ushlanma 500; avans 1 120; to'lanadi 9 580. Akt 2: 5 000 / 5 600; 250; 560; 4 790. Qoldiq 8 320.
const asl = { [a1]: [5, 50000, 10, 112000, 958000], [a2]: [5, 25000, 10, 56000, 479000] };
assert.deepEqual(await kor('A', ab), asl); assert.deepEqual(await kor('B', ab), asl); assert.equal(await qoldiq(), 832000);
const [d1, d2] = [await asos(a1), await asos(a2)]; assert.deepEqual([jam(await jurnal(), d1), jam(await jurnal(), d2)], [112000, 56000]);
ok('boshlang\'ich holat: ikki akt xato foizda qabul qilingan, ekran va jurnal bir xil');

await sentinel('taklif hech narsani o\'zgartirmaydi; tasdiqdan keyin ushlanma, avans, to\'lanadi va jurnal mos; akt, qarz, xarajat, to\'lov qatorlari o\'zgarmagan', async () => {
  const xom = await aktQatori(), jOldin = await jurnal();
  const kq = await yubor('A', a1, 10, 50, { quruq: true, sabab: null }); assert.equal(kq.ok, true, J(kq)); assert.equal(kq.quruq, true);
  assert.deepEqual([s(kq.eski.tolanadi_qqs_bilan), s(kq.yangi.ushlanma_qqs_siz), s(kq.yangi.avans_qqs_bilan), s(kq.yangi.tolanadi_qqs_bilan), s(kq.zachet_farq), s(kq.zachet_toliq)], [958000, 100000, 560000, 460000, 448000, 560000]);
  assert.equal(await V('select count(*)::int from t2_sub_akt_tuzatish'), 0, 'quruq hisob yozmaydi');
  const op = randomUUID(); const y = await yubor('A', a1, 10, 50, { op }); assert.equal(y.ok, true, J(y)); const y2 = await yubor('A', a1, 10, 50, { op }); assert.equal(y2.qayta, true); assert.equal(Number(y2.id), Number(y.id));
  assert.equal(await aktQatori(), xom); assert.deepEqual(await kor('A', ab), asl, 'taklif hali kuchda emas'); assert.deepEqual(await jurnal(), jOldin);
  assert.equal((await yubor('A', a1, 20, null)).code, 'TUZATISH_OCHIQ'); assert.equal((await yubor('B', a1, 20, null)).code, 'TUZATISH_OCHIQ');
  const q1 = await javob(31, 3, y.id, 'qabul'); assert.equal(q1.ok, true, J(q1)); assert.equal((await javob(31, 3, y.id, 'qabul')).qayta, true); assert.equal((await javob(31, 3, y.id, 'rad', 'kech')).code, 'TUZATISH_HOLAT');
  assert.equal(await aktQatori(), xom, 'akt, muhr, qarz, xarajat, to\'lov va fakt qatorlari aynan o\'sha');
  const yangi = { [a1]: [10, 100000, 50, 560000, 460000], [a2]: asl[a2] };
  assert.deepEqual(await kor('A', ab), yangi); assert.deepEqual(await kor('B', ab), yangi); assert.equal(await qoldiq(), 384000);
  // 6-qoida bilan birga: har akt to'lanadi = akt - ushlanma - avans; avans = ayirilgan + qoldiq.
  assert.equal(Object.values(yangi).reduce((a, x) => a + x[3], 0) + await qoldiq(), 1000000);
  const bx = (await call('_t2_akt_hisob_v1', 1, J([{ shartnoma_id: 202, yonalish: 'kreditor' }]), '[]', J([a1, a2].map((id) => ({ id, oy: '2026-12-01', obyekt_id: 101, shartnoma_id: 202, holat: 'qabul', jami_qqs_siz: id === a1 ? 10000 : 5000 })))))[0];
  assert.deepEqual([s(bx.retention_jami), s(bx.zachet_jami_qqs_bilan), s(bx.avans_qoldiq_qqs_bilan)], [125000, 616000, 384000], 'buxgalteriya to\'lov zanjiri ham shu raqam');
  const j = await jurnal(); assert.deepEqual([jam(j, d1), jam(j, d2)], [560000, 56000]);
  const bugun = await V(`select (now() at time zone 'Asia/Tashkent')::date::text`); assert.equal(j[d1].length, 2); assert.deepEqual(j[d1][1], [bugun, 448000], 'farq tuzatish kuni yoziladi, eski yozuv joyida'); assert.deepEqual(j[d1][0], jOldin[d1][0]);
  // Shartnoma foizi keyin tuzatiladi: eski aktlar qimirlamaydi, jurnal ham.
  await db.exec(`update t2_shartnoma set avans_zachet_foiz = 50, retention_foiz = 10 where id = 202`); assert.deepEqual(await kor('A', ab), yangi); assert.deepEqual(await jurnal(), j);
  const a3 = await akt('B', ab, 'A', bIsh, 5, 1000, '3'); assert.deepEqual((await kor('B', ab))[a3], [10, 50000, 50, 280000, 230000], 'keyingi akt to\'g\'ri foizda, qoldiqdan'); assert.equal(await qoldiq(), 104000);
  // Ekranga tuzatish tarixi ikki tomonga bir xil chiqadi.
  const [ha, hb] = [await hk('A', ab.id), await hk('B', ab.id)]; assert.deepEqual(ha.aktlar, hb.aktlar); const t = ha.aktlar.find((x) => Number(x.id) === a1).tuzatishlar;
  assert.equal(t.length, 1); assert.deepEqual([t[0].holat, t[0].kim_tomon, t[0].sabab, s(t[0].eski.tolanadi_qqs_bilan), s(t[0].yangi.tolanadi_qqs_bilan)], ['qabul', 'bp', 'Foiz shartnomadan xato ko\'chirilgan', 958000, 460000]);
  await db.exec('savepoint k'); await assert.rejects(db.exec(`update t2_sub_akt_tuzatish set zachet_farq = 1`), /OZGARMAS/); await db.exec('rollback to savepoint k');
  await assert.rejects(db.exec(`delete from t2_sub_akt_tuzatish`), /OZGARMAS/); await db.exec('rollback to savepoint k');
  await assert.rejects(db.exec(`update t2_sub_akt set holat = 'tuzatish' where id = ${a1}`), /SUB_TUZATISH_BOR/); await db.exec('rollback to savepoint k');
  await assert.rejects(db.exec(yon('rollback').replace(/^(begin|commit);$/gm, '')), /ROLLBACK_NONEMPTY/); await db.exec('rollback to savepoint k');
});

await sentinel('teskari yo\'nalish: ortiqcha ayirilgan avans qoldiqqa qaytadi, ortiqcha to\'lov ko\'rsatiladi, pul yozilmaydi; ikkinchi tuzatish birinchisining ustiga', async () => {
  const y1 = await yubor('B', a1, null, 60); assert.equal(y1.ok, true, J(y1)); assert.equal((await javob(11, 1, y1.id, 'qabul')).ok, true);
  assert.deepEqual((await kor('B', ab))[a1], [5, 50000, 60, 672000, 398000]); assert.equal(await qoldiq(), 272000);
  await db.exec(`insert into t2_tolov(kompaniya_id, shartnoma_id, sana, summa, tur, sub_akt_id) values (1,202,'2026-12-28',3980,'tolov',${a1})`); const n0 = await V('select count(*)::int from t2_tolov');
  // Ushlanma 5 -> 20 va avans 60 -> 0: to'lanadi 11 200 - 2 000 = 9 200.
  const y2 = await yubor('A', a1, 20, 0); assert.equal(y2.ok, true, J(y2)); assert.equal(Number(y2.raqam), 2); assert.equal(s(y2.ortiqcha_tolangan), 0);
  assert.equal((await javob(31, 3, y2.id, 'qabul')).ok, true); assert.deepEqual((await kor('A', ab))[a1], [20, 200000, 0, 0, 920000]); assert.equal(await qoldiq(), 944000);
  const j = await jurnal(); assert.equal(jam(j, d1), 0); assert.equal(jam(j, d2), 56000);
  const y3 = await yubor('A', a1, 80, null, { quruq: true }); assert.equal(s(y3.yangi.tolanadi_qqs_bilan), 320000); assert.equal(s(y3.ortiqcha_tolangan), 78000, '3 980 to\'langan, 3 200 to\'lanishi kerak');
  assert.equal(await V('select count(*)::int from t2_tolov'), n0);
});

await sentinel('avans yetmasa faqat hozirgi qoldiq qo\'shiladi, keyingi aktning ayirmasi olinmaydi; keyin kiritilgan avans shu aktniki emas', async () => {
  await db.exec(`update t2_tolov set summa = 2000 where shartnoma_id = 202`); assert.equal(await qoldiq(), 32000);
  const y = await yubor('A', a1, null, 50); assert.equal(y.ok, true, J(y)); assert.deepEqual([s(y.zachet_farq), s(y.zachet_toliq), s(y.yangi.avans_qqs_bilan)], [32000, 200000, 144000]);
  assert.equal((await javob(36, 3, y.id, 'qabul')).ok, true, 'subpudratchi buxgalteri ham tasdiqlaydi'); const k = await kor('A', ab); assert.deepEqual(k[a2], asl[a2]); assert.equal(k[a1][3], 144000); assert.equal(await qoldiq(), 0);
  const j = await jurnal(); assert.deepEqual([jam(j, d1), jam(j, d2)], [144000, 56000]);
  // Aktdan keyin, orqa sana bilan 5 000 avans: birinchi aktga tushmaydi (6-qoida).
  await db.exec(`insert into t2_tolov(kompaniya_id, shartnoma_id, sana, summa, tur, yaratildi) values (1,202,'2026-12-02',5000,'avans', now() + interval '1 day')`); assert.equal(await qoldiq(), 500000);
  const y2 = await yubor('A', a1, null, 90, { quruq: true }); assert.deepEqual([s(y2.zachet_toliq), s(y2.yangi.avans_qqs_bilan)], [200000, 200000], 'qabul paytida bor bo\'lgan 2 000 dan oshmaydi');
});

await sentinel('ushlanma oshsa «to\'lanadi» manfiy bo\'lmaydi; bekor qilingan avans va qaytgan ushlanma bilan ham mos', async () => {
  const y = await yubor('A', a1, 0, 100); assert.equal((await javob(31, 3, y.id, 'qabul')).ok, true, J(y)); assert.deepEqual((await kor('A', ab))[a1], [0, 0, 100, 944000, 176000], '10 000 avansdan 560 ikkinchi aktda');
  const z = await yubor('A', a1, 100, null); assert.equal(z.ok, true, J(z)); assert.equal((await javob(31, 3, z.id, 'qabul')).ok, true); const k = (await kor('A', ab))[a1]; assert.deepEqual(k, [100, 1000000, 100, 120000, 0]); assert.equal(jam(await jurnal(), d1), 120000);
  await db.exec(`update t2_shartnoma set yakuniy_qabul_sana = '2020-01-01', kafolat_oy = 12 where id = 202`); assert.equal((await kor('B', ab))[a1][4], 1000000, 'ushlanma qaytadigan vaqt kelgan');
  await db.exec(`update t2_tolov set holat = 'bekor' where shartnoma_id = 202`); assert.deepEqual((await kor('B', ab))[a1].slice(3), [null, 1120000], 'avans yo\'q: ayirma ham yo\'q'); assert.equal(jam(await jurnal(), d1), 0);
});

await sentinel('kim: tasdiqni ikkinchi firma beradi, o\'ziniki va ikki firmada a\'zo bo\'lgan odam tasdiqlay olmaydi, PTO va prorab yozmaydi ham ko\'rmaydi ham', async () => {
  const y = await yubor('A', a1, 10, 50); const id = y.id;
  assert.equal((await javob(11, 1, id, 'qabul')).code, 'NAVBAT_EMAS'); assert.equal((await javob(13, 1, id, 'qabul')).code, 'NAVBAT_EMAS', 'o\'z firmasidagi boshqa rahbar ham emas');
  const r = await javob(41, 3, id, 'qabul'); assert.equal(r.code, 'OZ_TUZATISH_QABUL', J(r)); assert.deepEqual(r.kim_qabul_qiladi, ['Buxgalter B', 'S', 'SR'].filter((x) => r.kim_qabul_qiladi.includes(x))); assert.ok(r.kim_qabul_qiladi.includes('S') && !r.kim_qabul_qiladi.includes('Ikki firma')); assert.match(r.error, /Tasdiqlay oladi: /);
  for (const kim of [35, 34, 33]) { assert.equal((await javob(kim, 3, id, 'qabul')).code, 'RUXSAT_YOQ'); assert.equal((await yubor('B', a2, 10, null, { actor: kim })).code, 'RUXSAT_YOQ'); }
  for (const kim of [35, 34]) { const h = J(await call('t2_sub_qamrov_hisob_kitob_v1', kim, 3, ab.id)); assert.doesNotMatch(h, /tuzatishlar/); assert.doesNotMatch(J(await call('t2_kutilmoqda_v1', 3, kim, 50, 0, null)), /t2_sub_akt_tuzatish/); }
  const kut = (await call('t2_kutilmoqda_v1', 3, 36, 50, 0, null)).qatorlar.filter((x) => x.manba_jadval === 't2_sub_akt_tuzatish'); assert.equal(kut.length, 1); assert.equal(Number(kut[0].obyekt_id), ab.oyna); assert.equal(kut[0].summa, null); assert.equal(Number(kut[0].navbat.qamrov_id), ab.id); assert.equal(kut[0].kimdan, 'Sinov Qurilish');
  assert.doesNotMatch(J(await call('t2_kutilmoqda_v1', 1, 11, 50, 0, null)), /t2_sub_akt_tuzatish/, 'yuborgan tomonda navbat yo\'q');
  assert.equal((await javob(91, 9, id, 'qabul')).code, 'TOPILMADI'); assert.equal((await javob(61, 6, id, 'qabul')).code, 'TOPILMADI', 'zanjirdagi boshqa kompaniya ko\'rmaydi'); assert.equal((await yubor('C', a1, 10, null)).code, 'TOPILMADI');
  await db.exec('savepoint k'); await assert.rejects(javob(31, 1, id, 'qabul'), /a'zo|42501/i); await db.exec('rollback to savepoint k');
  assert.equal((await javob(31, 3, id, 'rad')).code, 'IZOH_KERAK'); assert.equal((await javob(31, 3, id, 'bekor')).code, 'NAVBAT_EMAS'); assert.equal((await javob(31, 3, id, 'rad', 'Shartnomada 5%')).ok, true); assert.deepEqual(await kor('A', ab), asl);
  const y2 = await yubor('A', a1, 10, null); assert.equal(Number(y2.raqam), 2); assert.equal((await javob(46, 1, y2.id, 'bekor')).ok, true, 'o\'z firmasi qaytarib oladi'); assert.deepEqual(await kor('A', ab), asl);
  // Yuborgan odam o'z firmasidan chiqib, ikkinchi firmaga o'tsa ham tasdiqlay olmaydi.
  const y3 = await yubor('A', a1, 10, null, { actor: 46 }); await db.exec(`update t2_azolik set kompaniya_id = 3 where foydalanuvchi_id = 46`); assert.equal((await javob(46, 3, y3.id, 'qabul')).code, 'OZ_TUZATISH_QABUL');
});

await sentinel('taklifdan keyin hisob o\'zgarsa ko\'rilmagan raqam tasdiqlanmaydi: taklif eskiradi va qayta yuboriladi', async () => {
  const y = await yubor('A', a1, 10, 50); await db.exec(`update t2_tolov set summa = 2000 where shartnoma_id = 202`);
  const r = await javob(31, 3, y.id, 'qabul'); assert.equal(r.code, 'TUZATISH_ESKIRGAN', J(r)); assert.deepEqual(await kor('A', ab), asl); const y2 = await yubor('A', a1, 10, 50); assert.equal(y2.ok, true, J(y2)); assert.equal((await javob(31, 3, y2.id, 'qabul')).ok, true); assert.equal((await kor('A', ab))[a1][3], 144000);
});

await sentinel('shartlar: 0-100, sabab, o\'zgarish, ta\'sir, yozilmagan foiz, qabul qilinmagan akt, umumiy shartnoma, yopiq to\'lov holati, noma\'lum hisob', async () => {
  const kod = async (kut, p) => { const r = await p; assert.equal(r.code, kut, J(r)); assert.ok(r.error); };
  await kod('FOIZ_0_100', yubor('A', a1, 101, null)); await kod('FOIZ_0_100', yubor('A', a1, null, -1)); await kod('OZGARISH_YOQ', yubor('A', a1, null, null)); await kod('OZGARISH_YOQ', yubor('A', a1, 5, 10)); await kod('SABAB_KERAK', yubor('A', a1, 10, null, { sabab: ' a ' }));
  assert.equal((await yubor('A', a1, 5, 50, { quruq: true })).yangi.ushlanma_foiz, 5, 'bir xil foiz tuzatishga kirmaydi');
  await db.exec('savepoint k'); await db.exec(`update t2_tolov set holat = 'bekor' where shartnoma_id = 202`); await kod('TASIR_YOQ', yubor('A', a1, null, 50)); await db.exec('rollback to savepoint k');
  await db.exec(`update t2_sub_akt set muhr_avans_foiz = null; update t2_shartnoma set avans_zachet_foiz = null where id = 202; update t2_sub_akt set muhr_avans_foiz = null`); await kod('FOIZ_YOZILMAGAN', yubor('A', a1, null, 50)); await db.exec('rollback to savepoint k');
  await db.exec(`insert into t2_tolov(kompaniya_id, shartnoma_id, sana, summa, tur) values (1,202,'2026-12-20',null,'avans')`); await kod('HISOB_NOMALUM', yubor('A', a1, 10, 50)); await db.exec('rollback to savepoint k');
  await db.exec(`update t2_tomon_grant set holat = 'bekor' where resurs = 'tolov_holati'`); await kod('TOLOV_YOPIQ', yubor('B', a1, 10, null)); const yo = await yubor('A', a1, 10, null); assert.equal((await javob(31, 3, yo.id, 'qabul')).ok, true); await db.exec('rollback to savepoint k');
  await fakt('B', ab.oyna, bIsh, 1); const oc = await yub('B', ab, await f2('B', ab.oyna, 1, 1000, '9')); await kod('AKT_QABUL_EMAS', yubor('A', Number(oc.sub_akt_id), 10, null)); await db.exec('rollback to savepoint k');
  await db.exec(`update t2_tomon_aloqa set holat = 'toxtatilgan' where id = 2`); await kod('ALOQA_YOQ', yubor('A', a1, 10, null)); await db.exec('rollback to savepoint k');
  const ac = await imzola('A', 'C', 3, 101, [{ qator_id: 2, hajm: 5, narx: 900 }]); await db.exec(`update t2_sub_qamrov set shartnoma_id = 202 where id = ${ac.id}`); await kod('SHARTNOMA_UMUMIY', yubor('A', a1, 10, null)); await db.exec('rollback to savepoint k');
});

await sentinel('zanjir: B-C aktidagi tuzatish A-B hisobini ham, hajmni ham qimirlatmaydi; C raqamni A dan yashirin holda ko\'radi', async () => {
  const oldinA = J(await hk('A', ab.id)), h0 = [await faktJami(2), await faktJami(bIsh)], jA = J(await jurnal(1));
  assert.deepEqual((await kor('C', bc))[c1], [5, 20000, 20, 89600, 338400]); const y = await yubor('C', c1, 10, 15); assert.equal(y.ok, true, J(y)); assert.equal((await javob(61, 6, y.id, 'qabul')).code, 'NAVBAT_EMAS'); assert.equal((await javob(31, 3, y.id, 'qabul')).ok, true);
  assert.deepEqual((await kor('B', bc))[c1], [10, 40000, 15, 67200, 340800]); assert.equal(await qoldiq('B', bc), 32800); assert.equal(jam(await jurnal(3), await asos(c1)), 67200);
  assert.equal(J(await hk('A', ab.id)), oldinA); assert.equal(J(await jurnal(1)), jA); assert.deepEqual([await faktJami(2), await faktJami(bIsh)], h0);
});

// ───── Aralash tasodifiy holatlar: har qadamdan keyin invariantlar ─────
await sentinel('tasodifiy aralash holatlar (avans, akt, foiz, tuzatish, bekor): invariantlar har qadamda saqlanadi', async () => {
  await db.exec(`update t2_tolov set summa = 3000 where shartnoma_id = 202`); let seed = Number(process.env.URUG ?? 20261231); const rnd = (m) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % m; };
  const aktlar = [a1, a2]; let hajm = 15, qabul = 0, rad = 0, cheklangan = 0; const farqli = new Set();
  const tekshir = async (izoh) => {
    const h = await hk('A', ab.id); assert.deepEqual(h.aktlar, (await hk('B', ab.id)).aktlar, izoh); const j = await jurnal(); let jamiZ = 0;
    for (const x of h.aktlar) {
      const g = s(x.jami_qqs_bilan), u = s(Math.round(Number(x.ushlanma.summa_qqs_siz) * 100) / 100), z = s(x.avans_zachet.summa_qqs_bilan); jamiZ += z;
      assert.equal(s(x.tolanadi_qqs_bilan), g - u - z, izoh); assert.ok(z >= 0 && g - u - z >= 0, izoh); assert.equal(u, tiyin(Math.round(Number(x.jami_qqs_siz) * Number(x.ushlanma.foiz)) / 100), izoh);
      const t = (x.tuzatishlar ?? []).filter((y) => y.holat === 'qabul').at(-1); if (t) assert.equal(s(t.yangi.tolanadi_qqs_bilan), g - u - z, izoh + ': oxirgi tasdiqlangan raqam ekranda');
      if (farqli.size) assert.equal(jam(j, await asos(x.id)), z, izoh + ': jurnal = ekran');
    }
    assert.equal(jamiZ + s(h.shartlar.avans_qoldiq_qqs_bilan), s(h.shartlar.avans_jami_qqs_bilan), izoh); assert.ok(Number(h.shartlar.avans_qoldiq_qqs_bilan) >= 0, izoh);
  };
  for (let i = 0; i < 160; i++) {
    const amal = rnd(10); let izoh = `${i}:${amal}`;
    if (amal === 0) await db.exec(`insert into t2_tolov(kompaniya_id, shartnoma_id, sana, summa, tur, yaratildi) values (1,202,'2026-12-0${1 + rnd(8)}',${100 + rnd(700)},'avans', clock_timestamp())`);
    else if (amal === 1 && hajm < 55) { const v = 1 + rnd(4); aktlar.push(await akt('B', ab, 'A', bIsh, v, 1000, 't' + i)); hajm += v; }
    else if (amal === 2) await db.exec(`update t2_shartnoma set ${rnd(2) ? 'retention_foiz' : 'avans_zachet_foiz'} = ${rnd(60)} where id = 202`);
    else {
      const id = aktlar[rnd(aktlar.length)], kimA = rnd(2) === 0, u = rnd(3) ? rnd(41) : null, a = rnd(4) ? rnd(101) : null;
      const y = await yubor(kimA ? 'A' : 'B', id, u, a); izoh += ' ' + J([id, u, a, y.code]);
      if (!y.ok) { assert.ok(['OZGARISH_YOQ', 'TASIR_YOQ'].includes(y.code), izoh); continue; }
      if (s(y.yangi.avans_qqs_bilan) < s(y.zachet_toliq)) cheklangan++;
      if (rnd(5) === 0) { assert.equal((await (kimA ? javob(31, 3, y.id, 'rad', 'yo\'q') : javob(11, 1, y.id, 'rad', 'yo\'q'))).ok, true); rad++; }
      else { const r = await (kimA ? javob(31, 3, y.id, 'qabul') : javob(11, 1, y.id, 'qabul')); assert.equal(r.ok, true, izoh + J(r)); qabul++; farqli.add(id); }
    }
    await tekshir(izoh);
  }
  assert.ok(qabul > 40 && rad > 5 && cheklangan > 2, J([qabul, rad, cheklangan])); console.log('     ', J({ akt: aktlar.length, qabul, rad, cheklangan }));
});
console.log(`sub-akt-tuzatish: ${n} guruh o'tdi`);
