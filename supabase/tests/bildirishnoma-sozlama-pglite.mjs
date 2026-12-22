// 20270212010600 (t2_bildirishnoma_sozlama_v1) - pglite. Faqat sun'iy ma'lumot; prodga ulanmaydi.
// Asos: HAQIQIY 20270203000500 (outbox yetkazish) migratsiyasi to'liq qo'llanadi, ustidan sozlama migratsiyasi.
// Ishga tushirish: PGLITE_DIR=D:/Dev/pgl/node_modules/@electric-sql/pglite node supabase/tests/bildirishnoma-sozlama-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const M = (f) => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8').then((s) => s.replace(/\r/g, ''));
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rpc = async (s, p) => (await one(`select ${s} r`, p)).r;
const HASH = `md5(regexp_replace(substring(pg_get_functiondef(p.oid) from '\\$[a-z_]*\\$(.*)\\$[a-z_]*\\$'), '\\s+', '', 'g'))`;
let n = 0; const ok = (m) => { n++; console.log('ok -', m); };
const uuid = (i) => `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`;

try {
  await db.exec(`
    create role service_role; create role anon; create role authenticated;
    create table t2_foydalanuvchi (id bigint generated always as identity primary key, login text, holat text not null default 'faol');
    create table t2_azolik (foydalanuvchi_id bigint, kompaniya_id bigint, holat text);
    create table t2_bildirishnoma (id bigint generated always as identity primary key, foydalanuvchi_id bigint not null, kompaniya_id bigint, mavzu text not null,
      parametrlar jsonb, oqildi timestamptz, yaratildi timestamptz not null default now());
    create table t2_bildirishnoma_tg (
      bildirishnoma_id bigint primary key references t2_bildirishnoma(id) on delete cascade,
      holat text not null default 'navbat' check (holat in ('navbat','yuborilmoqda','yuborildi','xato','xato_yakuniy','otkazildi','nomalum')),
      urinish integer not null default 0 check (urinish between 0 and 10), oxirgi_xato text check (oxirgi_xato is null or length(oxirgi_xato) <= 200),
      yaratildi timestamptz not null default now(), yangilandi timestamptz not null default now());
  `);
  const eski = await M('20270203000500_t2_outbox_yetkazish_v1.sql');
  await db.exec(eski);
  const SIG = ['public.t2_bildirishnoma_tg_navbat_v1(integer,integer)', 'public.t2_bildirishnoma_tg_natija_v1(jsonb,integer)',
    'public.t2_bildirishnoma_push_navbat_v1(integer,integer)', 'public.t2_bildirishnoma_push_natija_v1(jsonb,integer)'];
  const eskiHash = {}; for (const s of SIG) eskiHash[s] = (await one(`select ${HASH} h from pg_proc p where p.oid = to_regprocedure('${s}')`)).h;
  ok('asos: haqiqiy 20270203000500 qo\'llandi');

  await db.exec(await M('20270212010600_t2_bildirishnoma_sozlama_v1.sql'));
  ok('migratsiya qo\'llandi');

  await db.exec(`insert into t2_foydalanuvchi (login) values ('a'), ('b'), ('c'); update t2_foydalanuvchi set holat = 'nofaol' where login = 'c';`);
  const A = 1; const B = 2; const C = 3;

  // ---- o'qish: qator yo'q = bugungidek ----
  let r = await rpc('public.t2_bildirishnoma_sozlama_ol_v1($1)', [A]);
  assert.equal(r.ok, true); assert.equal(r.mavjud, false); assert.deepEqual(r.guruhlar, {}); assert.equal(r.tinch.yoqilgan, false);
  assert.equal((await one('select count(*)::int c from t2_bildirishnoma_sozlama')).c, 0); ok('qator yo\'q: bugungi holat, yozuv yaratilmaydi');

  // ---- yozish ----
  r = await rpc('public.t2_bildirishnoma_sozlama_yoz_v1($1, $2::jsonb, $3::jsonb, $4::uuid)', [A, JSON.stringify({ hujjat: { push: false, telegram: true }, narx: { telegram: false } }), JSON.stringify({ yoqilgan: true, boshi: '22:00', oxiri: '07:00' }), uuid(1)]);
  assert.equal(r.ok, true); assert.equal(r.takror, false); assert.deepEqual(r.guruhlar, { hujjat: { push: false }, narx: { telegram: false } });
  assert.deepEqual(r.tinch, { yoqilgan: true, boshi: '22:00', oxiri: '07:00' }); ok('yozildi: faqat o\'chirilganlar saqlanadi');
  r = await rpc('public.t2_bildirishnoma_sozlama_yoz_v1($1, $2::jsonb, $3::jsonb, $4::uuid)', [A, '{}', JSON.stringify({ yoqilgan: false, boshi: '22:00', oxiri: '07:00' }), uuid(1)]);
  assert.equal(r.takror, true); assert.deepEqual((await rpc('public.t2_bildirishnoma_sozlama_ol_v1($1)', [A])).guruhlar, { hujjat: { push: false }, narx: { telegram: false } });
  ok('takror operation_id: qayta yozilmaydi');
  const y0 = (await one('select yangilandi from t2_bildirishnoma_sozlama where foydalanuvchi_id = $1', [A])).yangilandi;
  r = await rpc('public.t2_bildirishnoma_sozlama_yoz_v1($1, $2::jsonb, $3::jsonb, $4::uuid)', [A, JSON.stringify({ hujjat: { push: false }, narx: { telegram: false } }), JSON.stringify({ yoqilgan: true, boshi: '22:00', oxiri: '07:00' }), uuid(2)]);
  assert.equal(r.yozildi, 0); assert.equal((await one('select yangilandi from t2_bildirishnoma_sozlama where foydalanuvchi_id = $1', [A])).yangilandi.getTime(), y0.getTime());
  ok('o\'zgarmagan qiymat: jadvalga yozilmaydi (IS DISTINCT FROM)');
  r = await rpc('public.t2_bildirishnoma_sozlama_yoz_v1($1, null, $2::jsonb)', [A, JSON.stringify({ yoqilgan: false, boshi: '23:00', oxiri: '06:30' })]);
  assert.deepEqual(r.guruhlar, { hujjat: { push: false }, narx: { telegram: false } }); assert.deepEqual(r.tinch, { yoqilgan: false, boshi: '23:00', oxiri: '06:30' });
  ok('null qism o\'zgarmaydi');

  // ---- tekshiruvlar ----
  const rad = async (g, t, kod) => assert.equal((await rpc('public.t2_bildirishnoma_sozlama_yoz_v1($1, $2::jsonb, $3::jsonb)', [A, g, t])).code, kod);
  await rad('{"yoq":{"push":false}}', null, 'GURUH_NOTOGRI');
  await rad('{"hujjat":{"sms":false}}', null, 'KANAL_NOTOGRI');
  await rad('{"hujjat":{"push":"yoq"}}', null, 'KANAL_NOTOGRI');
  await rad('[]', null, 'GURUH_NOTOGRI');
  await rad(null, '{"yoqilgan":true,"boshi":"25:00","oxiri":"07:00"}', 'TINCH_NOTOGRI');
  await rad(null, '{"yoqilgan":true,"boshi":"22:00","oxiri":"22:00"}', 'TINCH_NOTOGRI');
  await rad(null, '{"boshi":"22:00","oxiri":"07:00"}', 'TINCH_NOTOGRI');
  await rad(null, '{"yoqilgan":true}', 'TINCH_NOTOGRI');   // vaqt umuman kelmasa ham ichki xato emas, rad
  await rad(null, '{"yoqilgan":true,"boshi":"22:00"}', 'TINCH_NOTOGRI');
  ok('yaroqsiz guruh/kanal/vaqt rad etiladi');

  // ---- begona qator ----
  assert.equal((await rpc('public.t2_bildirishnoma_sozlama_ol_v1($1, $2)', [A, B])).code, 'BEGONA_QATOR');
  assert.equal((await rpc('public.t2_bildirishnoma_sozlama_yoz_v1($1, $2::jsonb, null, null, $3)', [A, '{"hujjat":{"push":false}}', B])).code, 'BEGONA_QATOR');
  assert.equal((await one('select count(*)::int c from t2_bildirishnoma_sozlama where foydalanuvchi_id = $1', [B])).c, 0);
  assert.equal((await rpc('public.t2_bildirishnoma_sozlama_ol_v1($1, $1)', [A])).ok, true);
  ok('boshqa foydalanuvchi qatori rad etiladi (o\'qish ham, yozish ham)');
  assert.equal((await rpc('public.t2_bildirishnoma_sozlama_ol_v1($1)', [C])).code, 'AUTH_REQUIRED');
  assert.equal((await rpc('public.t2_bildirishnoma_sozlama_yoz_v1($1, null, null)', [999])).code, 'AUTH_REQUIRED');
  assert.equal((await rpc('public.t2_bildirishnoma_sozlama_ol_v1(null)')).code, 'AUTH_REQUIRED'); ok('nofaol/yo\'q/null actor rad etiladi');

  // ---- partiya o'qish: bitta so'rov ----
  await rpc('public.t2_bildirishnoma_sozlama_yoz_v1($1, $2::jsonb, null)', [B, '{"chizma":{"telegram":false}}']);
  const t = await rpc('public.t2_bildirishnoma_sozlama_toplam_v1($1::bigint[])', [[A, B, 777]]);
  assert.equal(t.qatorlar.length, 2); assert.equal(t.qatorlar[0].foydalanuvchi_id, A); assert.equal(t.qatorlar[1].tinch.boshi, '22:00');
  assert.equal((await rpc('public.t2_bildirishnoma_sozlama_toplam_v1($1::bigint[])', [Array.from({ length: 401 }, (_, i) => i + 1)])).code, 'ROYXAT');
  ok('toplam: qatori borlar qaytadi, 401 ta rad');

  // ---- grantlar ----
  for (const f of ['t2_bildirishnoma_sozlama_ol_v1(bigint,bigint)', 't2_bildirishnoma_sozlama_yoz_v1(bigint,jsonb,jsonb,uuid,bigint)', 't2_bildirishnoma_sozlama_toplam_v1(bigint[])']) {
    assert.deepEqual(await one(`select has_function_privilege('anon', 'public.${f}', 'execute') a, has_function_privilege('authenticated', 'public.${f}', 'execute') b, has_function_privilege('service_role', 'public.${f}', 'execute') c`), { a: false, b: false, c: true });
  }
  assert.equal((await one(`select has_table_privilege('authenticated', 'public.t2_bildirishnoma_sozlama', 'select') s, has_table_privilege('anon', 'public.t2_bildirishnoma_sozlama', 'insert') i`)).s, false);
  ok('faqat service_role; jadval anon/authenticated ga yopiq');

  // ---- ushlash: navbat -> natija(ushlandi) -> kutish -> qayta olinadi, urinish sarflanmaydi ----
  const bn = async (k, mavzu) => (await one(`insert into t2_bildirishnoma (foydalanuvchi_id, mavzu) values ($1, $2) returning id`, [k, mavzu])).id;
  const b1 = await bn(A, 'hujjat.xat_keldi'); const b2 = await bn(A, 'hujjat.muddat_yaqin');
  let nv = await rpc('public.t2_bildirishnoma_tg_navbat_v1(50, 3)');
  assert.equal(nv.qatorlar.length, 2); assert.equal(nv.qatorlar[0].ushlangan, false); assert.equal(nv.qatorlar[0].urinish, 1);
  const kelajak = new Date(Date.now() + 3 * 3600_000).toISOString();
  await rpc('public.t2_bildirishnoma_tg_natija_v1($1::jsonb, 3)', [JSON.stringify([{ id: b1, holat: 'ushlandi', qadar: kelajak }, { id: b2, holat: 'ushlandi', qadar: kelajak }])]);
  let g = await one('select * from t2_bildirishnoma_tg where bildirishnoma_id = $1', [b1]);
  assert.equal(g.holat, 'navbat'); assert.equal(g.urinish, 0); assert.equal(g.oxirgi_xato, 'USHLANDI'); assert.ok(g.keyingi_urinish > new Date(Date.now() + 2 * 3600_000));
  assert.equal((await rpc('public.t2_bildirishnoma_tg_navbat_v1(50, 3)')).qatorlar.length, 0); ok('ushlandi: navbatga qaytadi, tinch soat tugaguncha olinmaydi, urinish sarflanmaydi');
  await db.exec(`update t2_bildirishnoma_tg set keyingi_urinish = now() - interval '1 minute'`);
  nv = await rpc('public.t2_bildirishnoma_tg_navbat_v1(50, 3)');
  assert.equal(nv.qatorlar.length, 2); assert.ok(nv.qatorlar.every((x) => x.ushlangan === true && x.urinish === 1)); ok('vaqti kelgach qayta olinadi, `ushlangan` belgisi bilan (umumiy xabar uchun)');
  await rpc('public.t2_bildirishnoma_tg_natija_v1($1::jsonb, 3)', [JSON.stringify([{ id: b1, holat: 'yuborildi' }, { id: b2, holat: 'yuborildi' }])]);
  g = await one('select * from t2_bildirishnoma_tg where bildirishnoma_id = $1', [b1]);
  assert.equal(g.holat, 'yuborildi'); assert.equal(g.oxirgi_xato, null);
  assert.equal((await rpc('public.t2_bildirishnoma_tg_natija_v1($1::jsonb, 3)', [JSON.stringify([{ id: b1, holat: 'ushlandi', qadar: kelajak }])])).yangilandi, 0); ok('yuborilgan qator qayta ochilmaydi');
  // qadar yaroqsiz / uzoq: 14 soat bilan cheklanadi
  const b3 = await bn(A, 'hujjat.xat_keldi'); await rpc('public.t2_bildirishnoma_tg_navbat_v1(50, 3)');
  await rpc('public.t2_bildirishnoma_tg_natija_v1($1::jsonb, 3)', [JSON.stringify([{ id: b3, holat: 'ushlandi', qadar: '2099-01-01T00:00:00Z' }])]);
  assert.ok((await one(`select keyingi_urinish <= now() + interval '14 hours 1 minute' ok from t2_bildirishnoma_tg where bildirishnoma_id = $1`, [b3])).ok); ok('qadar 14 soat bilan cheklangan');
  // ilovada o'qilsa, ushlangan qator otkazildi
  await db.exec(`update t2_bildirishnoma set oqildi = now() where id = ${b3}`);
  await rpc('public.t2_bildirishnoma_tg_navbat_v1(50, 3)');
  assert.equal((await one('select holat from t2_bildirishnoma_tg where bildirishnoma_id = $1', [b3])).holat, 'otkazildi'); ok('ilovada o\'qilgan ushlangan qator yetkazilmaydi');

  // ---- push: xuddi shunday ----
  await db.exec(`insert into t2_bildirishnoma_qurilma (foydalanuvchi_id, platforma, token) values (${A}, 'web', repeat('t', 30))`);
  const b4 = await bn(A, 'tomon.taqdim');
  nv = await rpc('public.t2_bildirishnoma_push_navbat_v1(25, 3)');
  const p4 = (x) => x.qatorlar.find((y) => y.id === b4); assert.equal(p4(nv).ushlangan, false); assert.equal(p4(nv).qurilmalar.length, 1);
  await rpc('public.t2_bildirishnoma_push_natija_v1($1::jsonb, 3)', [JSON.stringify([{ id: b4, holat: 'ushlandi', qadar: kelajak }])]);
  assert.equal(p4(await rpc('public.t2_bildirishnoma_push_navbat_v1(25, 3)')), undefined);
  await db.exec(`update t2_bildirishnoma_push set keyingi_urinish = now() - interval '1 minute'`);
  nv = await rpc('public.t2_bildirishnoma_push_navbat_v1(25, 3)'); assert.equal(p4(nv).ushlangan, true); assert.equal(p4(nv).urinish, 1); ok('push: ushlash va qayta olish');

  // ---- rollback: 4 navbat/natija funksiyasi aynan eski tanaga qaytadi ----
  await db.exec(await M('20270212010600_t2_bildirishnoma_sozlama_v1.rollback.sql'));
  for (const s of SIG) assert.equal((await one(`select ${HASH} h from pg_proc p where p.oid = to_regprocedure('${s}')`)).h, eskiHash[s], s);
  assert.equal((await one(`select to_regclass('public.t2_bildirishnoma_sozlama') t, to_regprocedure('public.t2_bildirishnoma_sozlama_ol_v1(bigint,bigint)') f`)).t, null);
  ok('rollback: eski tanalar aynan qaytdi, jadval va RPC lar olib tashlandi');
  console.log(`\n${n} tekshiruv o'tdi`);
} catch (e) { console.error('XATO:', e); process.exitCode = 1; }
