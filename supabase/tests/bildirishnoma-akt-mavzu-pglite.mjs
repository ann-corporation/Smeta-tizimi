// 20270302200000 (t2_bildirishnoma_akt_mavzu_v1) - pglite. Faqat sun'iy ma'lumot; prodga ulanmaydi.
// Asos: HAQIQIY 20270203000500, 20270212010600 va t2_outbox_ishlov_v1 (20261217700000). Asosiy savol: fon ishi o'chiq turganda to'plangan navbat bilan
// qo'llansa ham birorta eski xabar Telegram/pushga ketmaydi, ilova ichida esa o'z sanasi bilan ko'rinadi; yangisi yuboriladi.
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
const YOQISH = '../manual/NOT_APPLIED_bildirishnoma_fon_ishini_yoqish.sql';
/** Tayyor bildirishnoma: hodisasi allaqachon ishlangan (id manfiy - kursordan oldin). */
let eskiId = 0;
const xabar = async (kim, mavzu, vaqt = 'now()', oqildi = 'null') => {
  await db.exec(`insert into t2_outbox (id, mavzu, yaratildi) overriding system value values (${--eskiId}, '${mavzu}', ${vaqt})`);
  return Number((await q(`insert into t2_bildirishnoma (foydalanuvchi_id, outbox_id, mavzu, sarlavha_kalit, yaratildi, oqildi) values (${kim}, ${eskiId}, '${mavzu}', 'x', ${vaqt}, ${oqildi}) returning id::int as id`))[0].id);
};
/** Hodisa (2-kompaniyaga): `yosh` - necha vaqt oldin yozilgan. */
const hodisa = async (mavzu, yosh, qabul = 2) => Number((await q(`insert into t2_outbox (kompaniya_id, mavzu, actor_id, qabul_kompaniya_idlar, yaratildi)
  values (1, '${mavzu}', 9, array[${qabul}]::bigint[], now() - interval '${yosh}') returning id::int as id`))[0].id);
const xabarlar = (o) => q(`select b.id::int as id, b.foydalanuvchi_id::int as kim, (b.yaratildi = o.yaratildi) as oz_sanasi, b.oqildi from t2_bildirishnoma b join t2_outbox o on o.id = b.outbox_id where o.id = ${o} order by 2`);
const kursor = async () => Number((await q(`select oxirgi_id::int as k from t2_outbox_kursor`))[0].k);
const navbat = async (kanal) => (await q(`select public.t2_bildirishnoma_${kanal}_navbat_v1(100, 3) as r`))[0].r.qatorlar.map((x) => Number(x.id)).sort((a, b) => a - b);
const holat = async (jadval, id) => (await q(`select holat, oxirgi_xato from ${jadval} where bildirishnoma_id = ${id}`))[0];

try {
  await db.exec(`
    do $r$ begin create role service_role; exception when duplicate_object then null; end $r$;
    do $r$ begin create role anon; exception when duplicate_object then null; end $r$;
    do $r$ begin create role authenticated; exception when duplicate_object then null; end $r$;
    create table t2_foydalanuvchi (id bigint generated always as identity primary key, login text, holat text not null default 'faol');
    create table t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text);
    create table t2_outbox_mavzu_ruxsat (mavzu_naqsh text primary key, ruxsatlar text[] not null);
    create function public.t2_azolik_permissions_v2(p bigint) returns text[] language sql stable as $$ select '{}'::text[] $$;
    create schema cron;
    create table cron.job (jobid bigint generated always as identity primary key, jobname text, active boolean not null);
    create function cron.alter_job(job_id bigint, active boolean) returns void language sql as $$ update cron.job j set active = $2 where j.jobid = $1 $$;
    insert into cron.job (jobname, active) values ('t2-outbox-bildirishnoma', false), ('boshqa', false);
    create table t2_bildirishnoma (id bigint generated always as identity primary key, foydalanuvchi_id bigint not null, kompaniya_id bigint, outbox_id bigint not null, mavzu text not null,
      sarlavha_kalit text not null, parametrlar jsonb not null default '{}', oqildi timestamptz, yaratildi timestamptz not null default now(), unique (foydalanuvchi_id, outbox_id));
    create table t2_bildirishnoma_tg (
      bildirishnoma_id bigint primary key references t2_bildirishnoma(id) on delete cascade,
      holat text not null default 'navbat' check (holat in ('navbat','yuborilmoqda','yuborildi','xato','xato_yakuniy','otkazildi','nomalum')),
      urinish integer not null default 0 check (urinish between 0 and 10), oxirgi_xato text check (oxirgi_xato is null or length(oxirgi_xato) <= 200),
      yaratildi timestamptz not null default now(), yangilandi timestamptz not null default now());
    create table t2_outbox (id bigint generated always as identity primary key, kompaniya_id bigint, mavzu text not null, payload jsonb not null default '{}', actor_id bigint,
      qabul_kompaniya_idlar bigint[] not null default '{}', foydalanuvchi_idlar bigint[] not null default '{}', yaratildi timestamptz not null default now());
    create table t2_outbox_kursor (iste_molchi text primary key, oxirgi_id bigint not null default 0, yangilandi timestamptz not null default now());
    insert into t2_outbox_kursor (iste_molchi) values ('bildirishnoma');
    insert into t2_outbox (mavzu, yaratildi) values ('urug', now() - interval '90 days');
    update t2_outbox_kursor set oxirgi_id = 1;
    insert into t2_foydalanuvchi (login) values ('qurilmali'), ('qurilmasiz');
    insert into t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (1, 2, 'boss', 'faol'), (2, 2, 'pto', 'faol'), (2, 3, 'usta', 'faol');`);
  const ishlov = await M('20261217700000_t2_tomon_uzilish_tuzatish_v1.sql');
  await db.exec(ishlov.match(/create or replace function public\.t2_outbox_ishlov_v1[\s\S]*?\$fn\$;/)[0]);
  await db.exec(await M('20270203000500_t2_outbox_yetkazish_v1.sql'));
  await db.exec(await M('20270212010600_t2_bildirishnoma_sozlama_v1.sql'));
  const QURILMALI = 1, QURILMASIZ = 2;
  await db.exec(`insert into t2_bildirishnoma_qurilma (foydalanuvchi_id, platforma, token) values (${QURILMALI}, 'android', repeat('a', 30))`);

  // Qo'llashdan OLDIN: tasdiqlangan akt xabarlari ikki odamga, oynaning turli joyida; bitta o'qilgan; bitta oldindan yetkaziladigan mavzu.
  const eski = [];
  for (const kim of [QURILMALI, QURILMASIZ]) for (const soat of [1, 25, 49, 70]) eski.push(await xabar(kim, YANGI_MAVZU, `now() - interval '${soat} hours'`));
  const oqilgan = await xabar(QURILMALI, YANGI_MAVZU, `now() - interval '1 hour'`, 'now()');
  const hujjat = await xabar(QURILMALI, 'hujjat.xat_keldi');

  // Jarayon o'chiq turganda to'plangan navbat (prod manzarasi): yetkaziladigan ham, faqat ilovada ko'rinadigan mavzular.
  const YETKAZILADIGAN = ['hujjat.muddat_otdi', 'hujjat.muddat_yaqin', 'tomon.taqdim', 'tomon.qaror', 'chizma.qaror', YANGI_MAVZU];
  const kutgan0 = [];
  for (const m of YETKAZILADIGAN) for (const y of ['16 days', '2 days', '3 hours']) kutgan0.push(await hodisa(m, y));
  const ilovada = [await hodisa('tomon.murojaat', '3 days'), await hodisa('akt.bekor_qilindi', '2 days')];
  const kursor0 = await kursor();

  // Nazorat: eski yo'riqnoma (avval t2_outbox_ishlov_v1 ni alohida yurgizish) 36 ta eski xabarni navbatga qo'yardi. Test shuni ushlashi kerak.
  // (Qaytarilgan tranzaksiya ichida o'lchanadi: natija bazada qolmaydi.)
  await db.exec(`do $n$ declare v integer; begin
    perform public.t2_outbox_ishlov_v1('bildirishnoma', 2000);
    select jsonb_array_length(public.t2_bildirishnoma_tg_navbat_v1(100, 3)->'qatorlar') into v;
    raise exception 'NAZORAT:%', v; exception when others then
      if sqlerrm not like 'NAZORAT:%' then raise; end if;
      if split_part(sqlerrm, ':', 2)::integer < 30 then raise exception 'nazorat sinovi eski xatoni ko''rmadi: %', sqlerrm; end if;
    end $n$;`);
  assert.equal(await kursor(), kursor0);
  ok('nazorat: navbat alohida bo‘shatilsa eski xabarlar Telegram navbatiga tushadi (shu xato takrorlandi)');

  // Hozirgina yozilgan akt hodisasi: migratsiya to'xtaydi va hech narsa o'zgarmaydi (bo'shatish ham qaytadi).
  const hozir = await hodisa(YANGI_MAVZU, '5 seconds');
  await assert.rejects(db.exec(await M(YANGI + '.sql')), /T2_ESKI_NAVBAT/);
  await db.exec('rollback').catch(() => undefined);
  assert.equal(await kursor(), kursor0);
  assert.equal(Number((await q('select count(*)::int as c from t2_bildirishnoma_tg'))[0].c), 0);
  assert.equal(Number((await q('select count(*)::int as c from t2_bildirishnoma where outbox_id > 0'))[0].c), 0);
  assert.equal((await q(`select public.t2_bildirishnoma_yetkaz_mavzu_v1('${YANGI_MAVZU}') as r`))[0].r, false);
  await db.exec(`update t2_outbox set yaratildi = now() - interval '61 seconds' where id = ${hozir}`);
  ok('oxirgi daqiqada akt hodisasi bor - migratsiya to‘xtaydi, bo‘shatish ham qaytadi');

  await db.exec(await M(YANGI + '.sql'));
  assert.deepEqual(await navbat('tg'), [hujjat]); assert.deepEqual(await navbat('push'), [hujjat]);
  ok('qo‘llangandan keyingi birinchi yuborish: na navbatdagi, na eski akt xabarlari ketadi; navbatdan tashqari yangi xabar odatdagidek ketadi');
  assert.equal(await kursor(), hozir);
  for (const o of [...kutgan0, hozir]) {
    const x = await xabarlar(o); assert.deepEqual(x.map((y) => [y.kim, y.oz_sanasi, y.oqildi]), [[1, true, null], [2, true, null]]);
    for (const y of x) for (const j of ['t2_bildirishnoma_tg', 't2_bildirishnoma_push']) assert.deepEqual(await holat(j, y.id), { holat: 'otkazildi', oxirgi_xato: 'ESKI_YUBORILMAYDI' });
  }
  for (const o of ilovada) { const x = await xabarlar(o); assert.equal(x.length, 2); assert.ok(x.every((y) => y.oz_sanasi)); assert.equal(await holat('t2_bildirishnoma_tg', x[0].id), undefined); }
  ok('to‘plangan navbat: hammasi ilova ichida o‘z sanasi bilan, barcha yetkaziladigan mavzular Telegram va push uchun yopilgan');
  for (const id of eski) for (const j of ['t2_bildirishnoma_tg', 't2_bildirishnoma_push']) assert.deepEqual(await holat(j, id), { holat: 'otkazildi', oxirgi_xato: 'ESKI_YUBORILMAYDI' });
  assert.equal(await holat('t2_bildirishnoma_tg', oqilgan), undefined);
  assert.equal(Number((await q(`select count(*)::int as c from t2_bildirishnoma where oqildi is null and outbox_id < 0 and mavzu = '${YANGI_MAVZU}'`))[0].c), 8);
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

  // Fon ishini yoqish (alohida qaror): qo'llashdan yoqishgacha to'planganlar ham ketmaydi, ish yoqiladi, undan keyingi hodisa ketadi.
  assert.deepEqual(await q('select jobname, active from cron.job order by jobid'), [{ jobname: 't2-outbox-bildirishnoma', active: false }, { jobname: 'boshqa', active: false }]);
  const oraliq = [await hodisa('hujjat.muddat_otdi', '20 hours'), await hodisa(YANGI_MAVZU, '2 hours')];
  await navbat('tg'); await navbat('push');
  await db.exec(await M(YOQISH));
  assert.deepEqual(await q('select jobname, active from cron.job order by jobid'), [{ jobname: 't2-outbox-bildirishnoma', active: true }, { jobname: 'boshqa', active: false }]);
  assert.deepEqual(await navbat('tg'), []); assert.deepEqual(await navbat('push'), []);
  for (const o of oraliq) assert.ok((await xabarlar(o)).every((y) => y.oz_sanasi));
  const keyin = await hodisa(YANGI_MAVZU, '61 seconds');
  await q(`select public.t2_outbox_ishlov_v1('bildirishnoma', 500) as r`);
  assert.deepEqual(await navbat('tg'), (await xabarlar(keyin)).map((x) => x.id).sort((a, b) => a - b));
  ok('fon ishini yoqish: oradagi eski xabarlar ketmaydi, yoqilgandan keyingi voqea ketadi');

  const kutgan = await xabar(QURILMALI, YANGI_MAVZU);
  await db.exec(`insert into t2_bildirishnoma_tg (bildirishnoma_id) values (${kutgan}); insert into t2_bildirishnoma_push (bildirishnoma_id) values (${kutgan});`);
  await db.exec(await M(YANGI + '.rollback.sql'));
  await xabar(QURILMALI, YANGI_MAVZU); const h2 = await xabar(QURILMALI, 'hujjat.xat_keldi');
  assert.deepEqual(await navbat('tg'), [h2]); assert.deepEqual(await navbat('push'), [h2]);
  assert.equal((await holat('t2_bildirishnoma_tg', kutgan)).oxirgi_xato, 'MAVZU_QAYTARILDI');
  assert.equal((await q(`select to_regprocedure('public.t2_bildirishnoma_eski_yop_v1()')::text as r`))[0].r, null);
  await assert.rejects(db.exec(await M(YOQISH)), /T2_TALAB/); await db.exec('rollback').catch(() => undefined);
  ok('rollback: navbatda turgani ham, yangisi ham yuborilmaydi; yoqish skripti migratsiyasiz to‘xtaydi');
  console.log(`bildirishnoma-akt-mavzu-pglite: ${n} ta tekshiruv OK`);
} finally { await db.close?.(); }
