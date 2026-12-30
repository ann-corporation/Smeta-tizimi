// 20270302200000 (t2_bildirishnoma_akt_mavzu_v1) - pglite. Faqat sun'iy ma'lumot; prodga ulanmaydi.
// Asos: HAQIQIY 20270203000500 va 20270212010600 migratsiyalari. Asosiy savol: qo'llanganda eski akt xabarlari yuborilmaydi, yangisi yuboriladi.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const M = (f) => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8').then((s) => s.replace(/\r/g, ''));
const q = async (s) => (await db.query(s)).rows;
let n = 0; const ok = (m) => { n++; console.log('ok -', m); };
const YANGI = '20270302200000_t2_bildirishnoma_akt_mavzu_v1';
const YANGI_MAVZU = 'akt.tasdiqlandi';
const FAQAT_ILOVA = ['akt.rad_etildi', 'akt.bekor_qilindi', 'tekshiruv.akt_yangilandi'];
const xabar = async (kim, mavzu, vaqt = 'now()', oqildi = 'null') =>
  Number((await q(`insert into t2_bildirishnoma (foydalanuvchi_id, mavzu, yaratildi, oqildi) values (${kim}, '${mavzu}', ${vaqt}, ${oqildi}) returning id::int as id`))[0].id);
const navbat = async (kanal) => (await q(`select public.t2_bildirishnoma_${kanal}_navbat_v1(100, 3) as r`))[0].r.qatorlar.map((x) => Number(x.id)).sort((a, b) => a - b);
const holat = async (jadval, id) => (await q(`select holat, oxirgi_xato from ${jadval} where bildirishnoma_id = ${id}`))[0];

try {
  await db.exec(`
    do $r$ begin create role service_role; exception when duplicate_object then null; end $r$;
    do $r$ begin create role anon; exception when duplicate_object then null; end $r$;
    do $r$ begin create role authenticated; exception when duplicate_object then null; end $r$;
    create table t2_foydalanuvchi (id bigint generated always as identity primary key, login text, holat text not null default 'faol');
    create table t2_azolik (foydalanuvchi_id bigint, kompaniya_id bigint, holat text);
    create table t2_bildirishnoma (id bigint generated always as identity primary key, foydalanuvchi_id bigint not null, kompaniya_id bigint, mavzu text not null,
      parametrlar jsonb, oqildi timestamptz, yaratildi timestamptz not null default now());
    create table t2_bildirishnoma_tg (
      bildirishnoma_id bigint primary key references t2_bildirishnoma(id) on delete cascade,
      holat text not null default 'navbat' check (holat in ('navbat','yuborilmoqda','yuborildi','xato','xato_yakuniy','otkazildi','nomalum')),
      urinish integer not null default 0 check (urinish between 0 and 10), oxirgi_xato text check (oxirgi_xato is null or length(oxirgi_xato) <= 200),
      yaratildi timestamptz not null default now(), yangilandi timestamptz not null default now());
    create table t2_outbox (id bigint generated always as identity primary key, mavzu text not null, yaratildi timestamptz not null default now());
    create table t2_outbox_kursor (iste_molchi text primary key, oxirgi_id bigint not null default 0, yangilandi timestamptz not null default now());
    insert into t2_outbox_kursor (iste_molchi) values ('bildirishnoma');
    insert into t2_foydalanuvchi (login) values ('qurilmali'), ('qurilmasiz');`);
  await db.exec(await M('20270203000500_t2_outbox_yetkazish_v1.sql'));
  await db.exec(await M('20270212010600_t2_bildirishnoma_sozlama_v1.sql'));
  const QURILMALI = 1, QURILMASIZ = 2;
  await db.exec(`insert into t2_bildirishnoma_qurilma (foydalanuvchi_id, platforma, token) values (${QURILMALI}, 'android', repeat('a', 30))`);

  // Qo'llashdan OLDIN: tasdiqlangan akt xabarlari ikki odamga, oynaning turli joyida; bitta o'qilgan; bitta oldindan yetkaziladigan mavzu.
  const eski = [];
  for (const kim of [QURILMALI, QURILMASIZ]) for (const soat of [1, 25, 49, 70]) eski.push(await xabar(kim, YANGI_MAVZU, `now() - interval '${soat} hours'`));
  const oqilgan = await xabar(QURILMALI, YANGI_MAVZU, `now() - interval '1 hour'`, 'now()');
  const hujjat = await xabar(QURILMALI, 'hujjat.xat_keldi');

  // Qayta ishlanmagan hodisa: migratsiya to'xtaydi va hech narsa o'zgarmaydi (aks holda eski hodisa keyin xabar bo'lib ketardi).
  await db.exec(`insert into t2_outbox (mavzu, yaratildi) values ('${YANGI_MAVZU}', now() - interval '20 days')`);
  await assert.rejects(db.exec(await M(YANGI + '.sql')), /T2_ESKI_NAVBAT/);
  await db.exec('rollback').catch(() => undefined);
  assert.equal(Number((await q('select count(*)::int as c from t2_bildirishnoma_tg'))[0].c), 0);
  assert.equal((await q(`select public.t2_bildirishnoma_yetkaz_mavzu_v1('${YANGI_MAVZU}') as r`))[0].r, false);
  await db.exec(`update t2_outbox_kursor set oxirgi_id = (select max(id) from t2_outbox)`);
  ok('navbatda qayta ishlanmagan eski hodisa bor - migratsiya to‘xtaydi, hech narsa yozilmaydi');

  await db.exec(await M(YANGI + '.sql'));
  assert.deepEqual(await navbat('tg'), [hujjat]); assert.deepEqual(await navbat('push'), [hujjat]);
  ok('qo‘llangandan keyingi birinchi yuborish: eski 8 ta akt xabari ketmaydi, boshqa mavzu odatdagidek ketadi');
  for (const id of eski) for (const j of ['t2_bildirishnoma_tg', 't2_bildirishnoma_push']) assert.deepEqual(await holat(j, id), { holat: 'otkazildi', oxirgi_xato: 'ESKI_YUBORILMAYDI' });
  assert.equal(await holat('t2_bildirishnoma_tg', oqilgan), undefined);
  assert.equal(Number((await q(`select count(*)::int as c from t2_bildirishnoma where oqildi is null and mavzu = '${YANGI_MAVZU}'`))[0].c), 8);
  ok('eskilari sababi bilan belgilangan; ilova ichida o‘qilmagan holicha qoladi');

  await db.exec(`insert into t2_bildirishnoma_qurilma (foydalanuvchi_id, platforma, token) values (${QURILMASIZ}, 'web', repeat('b', 30))`);
  assert.deepEqual(await navbat('push'), []);
  ok('qurilma keyin ulansa ham eski xabar push bo‘lib ketmaydi');

  for (const m of FAQAT_ILOVA) await xabar(QURILMALI, m);
  const yangi = await xabar(QURILMALI, YANGI_MAVZU);
  assert.deepEqual(await navbat('tg'), [yangi]); assert.deepEqual(await navbat('push'), [yangi]); assert.deepEqual(await navbat('tg'), []);
  ok('yangi «F-2 tasdiqlandi» bir marta ketadi; rad etildi, bekor qilindi va qoralama saqlandi - faqat ilova ichida');

  await db.exec(await M(YANGI + '.sql'));
  assert.equal((await holat('t2_bildirishnoma_tg', yangi)).holat, 'yuborilmoqda');
  ok('ikkinchi marta qo‘llash xatosiz; yo‘ldagi xabar holati o‘zgarmaydi');
  await db.exec((await M(YANGI + '.acceptance.sql')).replace(/^begin;\s*$/m, '').replace(/^rollback;\s*$/m, '')); ok('acceptance');

  const kutgan = await xabar(QURILMALI, YANGI_MAVZU);
  await db.exec(`insert into t2_bildirishnoma_tg (bildirishnoma_id) values (${kutgan}); insert into t2_bildirishnoma_push (bildirishnoma_id) values (${kutgan});`);
  await db.exec(await M(YANGI + '.rollback.sql'));
  await xabar(QURILMALI, YANGI_MAVZU); const h2 = await xabar(QURILMALI, 'hujjat.xat_keldi');
  assert.deepEqual(await navbat('tg'), [h2]); assert.deepEqual(await navbat('push'), [h2]);
  assert.equal((await holat('t2_bildirishnoma_tg', kutgan)).oxirgi_xato, 'MAVZU_QAYTARILDI');
  ok('rollback: navbatda turgani ham, yangisi ham yuborilmaydi');
  console.log(`bildirishnoma-akt-mavzu-pglite: ${n} ta tekshiruv OK`);
} finally { await db.close?.(); }
