// T2-SOTUV-OCHIQ-V1 (20270212004300) - pglite: ochiq sahifa snapshot, muhr, so'rov (lid). Faqat sintetik, prodga ulanmaydi.
// Asl DDL: t2_sotuv_* jadvallari va yordamchilari (20261124000000) o'sha fayldan kesib olinadi; t2_loyiha/t2_obyekt/outbox - minimal fixture.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/sotuv-ochiq-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const NOM = '20270212004300_t2_sotuv_ochiq_v1';
let ok = 0;
const tekshir = (shart, nom) => { assert.ok(shart, nom); ok++; console.log('OK  ', nom); };
const rpc = async (s, p) => (await one(`select ${s} as r`, p)).r;

try {
  await db.exec(`create role service_role; create role anon; create role authenticated;
    create table public.t2_kompaniya (id bigint primary key);
    create table public.t2_loyiha (id bigint primary key, kompaniya_id bigint not null, nom text not null, hudud text);
    create table public.t2_obyekt (id bigint primary key, kompaniya_id bigint not null, loyiha_id bigint, nom text not null, manzil text);
    insert into public.t2_kompaniya values (1), (2);
    insert into public.t2_loyiha values (10, 1, 'JK Sintetik', 'Navoiy'), (20, 2, 'Boshqa JK', null);
    insert into public.t2_obyekt values (100, 1, 10, 'A blok', 'Ko''cha 1'), (101, 1, 10, 'B blok', null), (200, 2, 20, 'X blok', null);
    create table public.t2_outbox (id bigint generated always as identity primary key, kompaniya_id bigint, mavzu text, entity_jadval text, entity_id bigint,
      payload jsonb, operation_id uuid, qabul_kompaniya_idlar bigint[], unique (kompaniya_id, mavzu, operation_id));
    create function public.t2_outbox_yoz(p_komp bigint, p_mavzu text, p_ent text, p_id bigint, p_payload jsonb, p_actor bigint, p_op uuid,
      p_ob bigint default null, p_al bigint default null, p_q bigint[] default '{}', p_u bigint[] default '{}') returns bigint language sql as
      $$ insert into public.t2_outbox (kompaniya_id, mavzu, entity_jadval, entity_id, payload, operation_id, qabul_kompaniya_idlar) values (p_komp, p_mavzu, p_ent, p_id, p_payload, p_op, p_q) returning id $$;
    create table public.t2_outbox_mavzu_ruxsat (mavzu_naqsh text primary key, ruxsatlar text[] not null, izoh text);
    create function public.t2_actor_kompaniya_azo_tekshir(bigint, bigint) returns void language sql as $$ select $$;
    create function public.t2_require_permission_v2(bigint, bigint, text) returns void language sql as $$ select $$;`);
  const uy = (await sql('../migrations/20261124000000_t2_uy_sotuv_v1.sql')).split('\n');
  await db.exec(uy.slice(112, 343).join('\n'));   // 1. Jadvallar + 2. Yordamchilar (asl)
  await db.exec(await sql(`../migrations/${NOM}.sql`));
  tekshir(true, 'migratsiya qo\'llandi');
  await db.exec(await sql(`../migrations/${NOM}.sql`));
  tekshir(true, 'migratsiya qayta qo\'llanadi (idempotent)');

  // Birliklar (1 blok A: 3 ta, B: 1 ta, boshqa kompaniya: 1 ta)
  await db.exec(`insert into public.t2_sotuv_birlik (kompaniya_id, obyekt_id, qavat, raqam, xona_soni, maydon, narx_m2, holat) values
    (1, 100, 1, '1', 2, 60, 10000000, 'bosh'), (1, 100, 2, '2', 3, 80, 11000000, 'sotilgan'), (1, 100, 2, '3', 1, 40, null, 'bosh'),
    (1, 101, 1, '1', 2, 55, 9000000, 'zaxira'), (2, 200, 1, '1', 2, 50, 8000000, 'bosh');`);
  const id = async (raqam, ob) => (await one('select id from public.t2_sotuv_birlik where raqam=$1 and obyekt_id=$2', [raqam, ob])).id;
  const u1 = await id('1', 100); const u2 = await id('2', 100);

  // 1. Sozlama: sotuvga chiqarilmagan ochiq bo'lmaydi; yoqilgach snapshot
  const e = '00000000-0000-4000-8000-0000000000';
  const op = (n) => e + String(n).padStart(2, '0');
  let r = await rpc(`public.t2_sotuv_ochiq_sozla_v1(1, 1, 10, '{"ochiq_slug":"jk-sintetik","ochiq_yoqilgan":true,"ochiq_tel":"+998901234567"}', $1)`, [op(1)]);
  tekshir(r.code === 'SOTUVGA_CHIQARILMAGAN', 'sotuvga chiqarilmagan loyiha ochiq bo\'lmaydi');
  await db.exec(`insert into public.t2_sotuv_loyiha (loyiha_id, kompaniya_id, reyestr_raqam, sotuvda, bron_soat) values (10, 1, 'R-1', true, 48)`);
  r = await rpc(`public.t2_sotuv_ochiq_sozla_v1(1, 1, 10, '{"ochiq_slug":"JK-Sintetik","ochiq_yoqilgan":true,"ochiq_tel":"+998901234567","ochiq_nom":"Sintetik quruvchi"}', $1)`, [op(2)]);
  tekshir(r.ok === true && r.slug === 'jk-sintetik', 'sozla: slug kichik harfga keltirildi');
  r = await rpc(`public.t2_sotuv_ochiq_sozla_v1(1, 1, 10, '{"ochiq_slug":"Bad Slug!"}', $1)`, [op(3)]);
  tekshir(r.code === 'SLUG_NOTOGRI', 'noto\'g\'ri slug rad');
  await db.exec(`insert into public.t2_sotuv_loyiha (loyiha_id, kompaniya_id, reyestr_raqam, sotuvda) values (20, 2, 'R-2', true)`);
  r = await rpc(`public.t2_sotuv_ochiq_sozla_v1(2, 1, 20, '{"ochiq_slug":"jk-sintetik","ochiq_yoqilgan":true,"ochiq_tel":"+998901234500"}', $1)`, [op(4)]);
  tekshir(r.code === 'SLUG_BAND', 'slug boshqa loyihada band');

  // 2. Snapshot: faqat bo'sh/bron/sotilgan, sotilganda narx yo'q, shaxsiy maydon yo'q, boshqa kompaniya birligi yo'q
  const s = await rpc(`public.t2_sotuv_ochiq_snapshot_v1('jk-sintetik')`);
  tekshir(s.ok && s.birliklar.length === 3, 'snapshot: 3 birlik (zaxira va boshqa kompaniya chiqmaydi)');
  tekshir(s.hisob.bosh === 2 && s.hisob.sotilgan === 1 && s.hisob.min_m2 === 10000000, 'snapshot: hisob (bosh 2, sotilgan 1, min m2)');
  const sot = s.birliklar.find((b) => b.h === 's');
  tekshir(sot && !('n' in sot) && !('j' in sot), 'sotilgan birlikda narx YO\'Q');
  const narxsiz = s.birliklar.find((b) => b.r === '3');
  tekshir(narxsiz && !('n' in narxsiz) && !('j' in narxsiz), 'narxsiz birlik: n/j yo\'q (NULL != 0)');
  tekshir(!/telefon|mijoz|fio|pinfl|pasport|eskrou/i.test(JSON.stringify(s)), 'snapshotda shaxsiy/bank maydon yo\'q');
  tekshir(s.loyiha.reyestr_raqam === 'R-1' && s.loyiha.tel === '+998901234567' && s.binolar.length === 1, 'loyiha: reyestr raqam, aloqa; faqat birligi bor bino');
  tekshir((await rpc(`public.t2_sotuv_ochiq_snapshot_v1('yoq-slug')`)).code === 'TOPILMADI', 'noma\'lum slug: TOPILMADI');

  // 3. Muhr
  const muhr = async () => (await rpc(`public.t2_sotuv_ochiq_muhr_v1('jk-sintetik')`)).muhr;
  const m0 = Number(await muhr());
  tekshir(m0 === Number(s.muhr), 'muhr snapshot muhriga teng');
  await db.exec(`update public.t2_sotuv_birlik set narx_m2 = 12000000 where id = ${u1}`);
  const m1 = Number(await muhr());
  tekshir(m1 > m0, 'birlik narxi o\'zgardi -> muhr o\'sdi');
  await db.exec(`update public.t2_sotuv_birlik set narx_m2 = 12000000 where id = ${u1}`);
  tekshir(Number(await muhr()) === m1, 'o\'zgarmagan UPDATE muhrni o\'stirmaydi');
  await db.exec(`update public.t2_sotuv_birlik set versiya = versiya + 1, yangilandi = now() where id = ${u1}`);
  tekshir(Number(await muhr()) === m1, 'faqat versiya/yangilandi o\'zgarishi muhrni o\'stirmaydi');
  await db.exec(`insert into public.t2_sotuv_birlik (kompaniya_id, obyekt_id, qavat, raqam, maydon, narx_m2) values (1, 100, 3, '9', 30, 5000000)`);
  const m2 = Number(await muhr());
  tekshir(m2 > m1, 'yangi birlik -> muhr o\'sdi');
  await db.exec(`update public.t2_sotuv_birlik set holat = 'sotuvda_emas' where raqam = '9' and obyekt_id = 100`);
  tekshir(Number(await muhr()) > m2, 'holat o\'zgardi -> muhr o\'sdi');
  const m3 = Number(await muhr());
  await db.exec(`update public.t2_sotuv_birlik set narx_m2 = 1 where obyekt_id = 200`);
  tekshir(Number(await muhr()) === m3, 'boshqa loyiha birligi muhrni o\'stirmaydi');
  await db.exec(`insert into public.t2_sotuv_planirovka (kompaniya_id, loyiha_id, nom, xona_soni, maydon) values (1, 10, '2 xonali A', 2, 60)`);
  tekshir(Number(await muhr()) > m3, 'planirovka qo\'shildi -> muhr o\'sdi');

  // Bron muddati: faol bron o'tmagan -> 'r' + e; o'tgan -> bo'sh
  await db.exec(`insert into public.t2_sotuv_mijoz (kompaniya_id, fio, telefon, telefon_norm) values (1, 'Sintetik', '+998900000000', '998900000000');
    insert into public.t2_sotuv_bitim (kompaniya_id, mijoz_id, birlik_id, bosqich) values (1, 1, ${u1}, 'bron');
    update public.t2_sotuv_birlik set holat = 'bron' where id = ${u1};
    insert into public.t2_sotuv_bron (kompaniya_id, birlik_id, bitim_id, tugaydi) values (1, ${u1}, 1, now() + interval '2 hours');`);
  let s2 = await rpc(`public.t2_sotuv_ochiq_snapshot_v1('jk-sintetik')`);
  const b1 = s2.birliklar.find((b) => b.i === u1);
  tekshir(b1.h === 'r' && Number(b1.e) > Date.now() / 1000, 'faol bron: holat r va tugash vaqti bor');
  await db.exec(`update public.t2_sotuv_bron set boshlandi = now() - interval '5 hours', tugaydi = now() - interval '1 hour'`);
  s2 = await rpc(`public.t2_sotuv_ochiq_snapshot_v1('jk-sintetik')`);
  tekshir(s2.birliklar.find((b) => b.i === u1).h === 'b', 'muddati o\'tgan bron snapshotda bo\'sh');

  // 4. So'rov (lid)
  const lid = (yuk, n) => rpc(`public.t2_sotuv_ochiq_lid_v1('jk-sintetik', $1::jsonb, $2)`, [JSON.stringify(yuk), op(n)]);
  r = await lid({ ism: 'Sintetik Xaridor', telefon: '+998 90 123-45-67', usul: 'qongiroq', birlik_id: u1, rozilik: true }, 10);
  tekshir(r.ok && r.takror === false && r.birlik_band === false, 'so\'rov qabul qilindi');
  let b = await one(`select b.bosqich, b.manba, b.birlik_id, b.utm, m.telefon_norm, m.rozilik_sana from public.t2_sotuv_bitim b join public.t2_sotuv_mijoz m on m.id = b.mijoz_id where b.utm->>'via'='ochiq'`);
  tekshir(b.bosqich === 'lid' && b.manba === 'sayt' && b.birlik_id === u1 && b.telefon_norm === '998901234567' && b.rozilik_sana, 'bitim: lid, manba sayt, birlik, telefon normallashgan, rozilik');
  r = await lid({ ism: 'Sintetik Xaridor', telefon: '901234567', usul: 'telegram', telegram: '@sintetik_x', rozilik: true }, 11);
  tekshir(r.ok && r.takror === true, 'takror so\'rov (24 soat) - takror=true');
  tekshir((await one(`select count(*)::int n from public.t2_sotuv_bitim where utm->>'via'='ochiq'`)).n === 1, 'takror yangi bitim ochmadi');
  tekshir((await one(`select count(*)::int n from public.t2_sotuv_mijoz where telefon_norm='998901234567'`)).n === 1, 'mijoz dublikatsiz');
  r = await lid({ ism: 'Sintetik Xaridor', telefon: '901234567', usul: 'qongiroq', rozilik: true }, 11);
  tekshir(r.ok && r.takror === true, 'bir xil operation_id: idempotent natija');
  r = await lid({ ism: 'Telegram Xaridor', telefon: '+998909998877', usul: 'telegram', telegram: 'tg_user', rozilik: true }, 12);
  b = await one(`select b.manba from public.t2_sotuv_bitim b join public.t2_sotuv_mijoz m on m.id = b.mijoz_id where m.telefon_norm = '998909998877'`);
  tekshir(r.ok && b.manba === 'telegram', 'Telegram usuli: manba telegram');
  r = await lid({ ism: 'Band', telefon: '+998901110000', birlik_id: u2, rozilik: true }, 13);
  tekshir(r.ok && r.birlik_band === true, 'sotilgan birlik: so\'rov qabul, birlik_band=true');
  tekshir((await rpc(`public.t2_sotuv_ochiq_lid_v1('jk-sintetik', $1::jsonb, $2)`, [JSON.stringify({ ism: 'Boshqa', telefon: '+998901110001', birlik_id: await id('1', 200), rozilik: true }), op(14)])).ok === true
    && (await one(`select birlik_id from public.t2_sotuv_bitim b join public.t2_sotuv_mijoz m on m.id=b.mijoz_id where m.telefon_norm='998901110001'`)).birlik_id === null,
    'boshqa loyiha birligi bog\'lanmaydi');
  tekshir((await lid({ ism: 'X Y', telefon: '+998901112233', rozilik: false }, 15)).code === 'ROZILIK_KERAK', 'rozilik shart');
  tekshir((await lid({ ism: 'X Y', telefon: '12', rozilik: true }, 16)).code === 'TELEFON_NOTOGRI', 'telefon tekshiruvi');
  tekshir((await lid({ ism: 'X', telefon: '+998901112233', rozilik: true }, 17)).code === 'ISM_NOTOGRI', 'ism tekshiruvi');
  tekshir((await lid({ ism: 'X Y', telefon: '+998901112233', usul: 'telegram', rozilik: true }, 18)).code === 'TELEGRAM_KERAK', 'telegram usulida username shart');
  tekshir((await lid({ ism: 'X Y', telefon: '+998901112233', usul: 'sms', rozilik: true }, 19)).code === 'USUL_NOTOGRI', 'noma\'lum usul rad');
  tekshir((await one(`select count(*)::int n from public.t2_outbox where mavzu = 'sotuv.lid'`)).n >= 3, 'outbox sotuv.lid yozildi (yangi bitimlar)');
  tekshir((await one(`select count(*)::int n from public.t2_sotuv_audit where amal = 'ochiq_lid'`)).n >= 3, 'audit yozildi');
  // telefon chegarasi: sutkasiga 5 bitim; takror so'rovlar bitim sonini oshirmaydi
  await db.exec(`insert into public.t2_sotuv_mijoz (kompaniya_id, fio, telefon, telefon_norm) values (1, 'Spam', '+998907770000', '998907770000');
    insert into public.t2_sotuv_bitim (kompaniya_id, mijoz_id, loyiha_id, bosqich, utm)
    select 1, (select id from public.t2_sotuv_mijoz where telefon_norm = '998907770000'), 10, 'bekor', '{"via":"ochiq"}' from generate_series(1, 5);`);
  tekshir((await lid({ ism: 'Spam Spam', telefon: '+998907770000', rozilik: true }, 30)).code === 'KOP_SOROV', 'telefon bo\'yicha sutkalik chegara (5 bitim) -> KOP_SOROV');
  // L1: mavjud mijozda rozilik_sana uydirilmaydi
  await db.exec(`insert into public.t2_sotuv_mijoz (kompaniya_id, fio, telefon, telefon_norm) values (1, 'Eski Mijoz', '+998905550000', '998905550000')`);
  r = await lid({ ism: 'Boshqa Ism', telefon: '+998905550000', rozilik: true }, 70);
  b = await one(`select m.rozilik_sana, m.fio from public.t2_sotuv_mijoz m where m.telefon_norm = '998905550000'`);
  tekshir(r.ok && b.rozilik_sana === null && b.fio === 'Eski Mijoz', 'mavjud mijoz: rozilik_sana o\'rnatilmadi, fio saqlandi');
  // L1: takror (birlashtirilgan) so'rovlar telefon chegarasiga kiradi; qo'shilgan matn kesiladi
  const uzun = 'x'.repeat(5000);
  for (let i = 0; i < 4; i++) tekshir((await lid({ ism: 'Takror', telefon: '+998905550000', izoh: uzun, rozilik: true }, 71 + i)).ok === true, `takror ${i + 1} qabul`);
  tekshir((await lid({ ism: 'Takror', telefon: '+998905550000', rozilik: true }, 80)).code === 'KOP_SOROV', 'takror so\'rovlar ham sutkalik chegaraga kiradi (1 + 4 = 5) -> KOP_SOROV');
  b = await one(`select length(izoh) n, (utm->>'takror')::int t from public.t2_sotuv_bitim b where b.mijoz_id = (select id from public.t2_sotuv_mijoz where telefon_norm = '998905550000') and b.utm->>'via' = 'ochiq'`);
  tekshir(b.n <= 1000 && b.t === 4, 'bitim izohi 1000 dan oshmaydi, takror hisoblagichi yuritiladi');
  // L1: ism/izoh dagi <> va boshqaruv belgilari olib tashlanadi
  r = await lid({ ism: '<b>Hacker</b>\nX', telefon: '+998906660000', izoh: '<script>a</script>', rozilik: true }, 81);
  b = await one(`select m.fio, b.izoh from public.t2_sotuv_bitim b join public.t2_sotuv_mijoz m on m.id = b.mijoz_id where m.telefon_norm = '998906660000'`);
  tekshir(r.ok && !/[<>\n]/.test(b.fio) && !/[<>]/.test(b.izoh), 'ism va izohda <, > va yangi qator yo\'q');
  tekshir(!/[<>]/.test((await one(`select payload::text p from public.t2_outbox where mavzu = 'sotuv.lid' order by id desc limit 1`)).p), 'outbox payload da <> yo\'q');
  // 5. Sahifa o'chiriladi
  r = await rpc(`public.t2_sotuv_ochiq_sozla_v1(1, 1, 10, '{"ochiq_yoqilgan":false}', $1)`, [op(60)]);
  tekshir(r.ok && (await rpc(`public.t2_sotuv_ochiq_snapshot_v1('jk-sintetik')`)).code === 'TOPILMADI', 'o\'chirilgan sahifa: TOPILMADI');
  tekshir((await rpc(`public.t2_sotuv_ochiq_lid_v1('jk-sintetik', '{"ism":"Aa Bb","telefon":"+998900001111","rozilik":true}', $1)`, [op(61)])).code === 'TOPILMADI', 'o\'chirilgan sahifada so\'rov qabul qilinmaydi');
  tekshir(Number((await rpc(`public.t2_sotuv_ochiq_slug_royxat_v1(1)`)).sahifalar.length) === 0, 'sahifalar ro\'yxati: o\'chirilganda bo\'sh');

  // 6. Grantlar
  const g = await one(`select has_function_privilege('service_role','public.t2_sotuv_ochiq_lid_v1(text,jsonb,uuid)','execute') s,
    has_function_privilege('anon','public.t2_sotuv_ochiq_snapshot_v1(text)','execute') a, has_function_privilege('authenticated','public.t2_sotuv_ochiq_lid_v1(text,jsonb,uuid)','execute') u`);
  tekshir(g.s && !g.a && !g.u, 'RPC faqat service_role');

  // 7. Acceptance faylida prodga xos qism bor - bu yerda faqat sintaksis tekshiruvi uchun rollback faylini ishga tushiramiz
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  tekshir((await one(`select count(*)::int n from information_schema.columns where table_name='t2_sotuv_loyiha' and column_name like 'ochiq%'`)).n === 0, 'rollback: ochiq maydonlari olib tashlandi');
  tekshir((await one(`select count(*)::int n from pg_proc where proname like 't2_sotuv_ochiq%' or proname like '_t2_sotuv_ochiq%'`)).n === 0, 'rollback: funksiyalar olib tashlandi');
  await db.exec(await sql(`../migrations/${NOM}.sql`));
  tekshir(true, 'rollbackdan keyin qayta qo\'llash');
  console.log(`\n${ok} tekshiruv o'tdi`);
} catch (err) {
  console.error('XATO:', err?.message ?? err);
  process.exitCode = 1;
}
