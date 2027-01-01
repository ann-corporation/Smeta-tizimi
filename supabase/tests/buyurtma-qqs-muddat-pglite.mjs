// 20270304100000: to'g'ridan-to'g'ri buyurtmada QQS stavkasi va yetkazish muddati (pglite, FAQAT sintetik ma'lumot).
// HAQIQIY: migratsiya .sql/.rollback/.acceptance; t2_buyurtma, t2_buyurtma_qator, t2_qarz_asos jadvallari va buyurtma yaratish / ro'yxat / tafsilot / qabul / qabul yakuni.
// STUB: ruxsat, obyekt doirasi, hodisa, ombor kirimi va narx manbasi.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { jadvalDDL, songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const MIG = '../migrations/20270304100000_t2_buyurtma_qqs_muddat_v1';
const mig = async (f) => (await readFile(new URL(f, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const q1 = async (s, p = []) => (await db.query(s, p)).rows[0];
const r = async (s, p = []) => (await q1(`select ${s} r`, p)).r;
const num = (v) => (v == null ? null : Number(v));
let opn = 0;
const op = () => `00000000-0000-4000-8000-${String(++opn).padStart(12, '0')}`;
const fk = (s) => s.replace(/\s+references\s+public\.\w+\s*(\(\w+\))?(\s+on delete (cascade|set null|restrict))?/gi, '');

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya (id bigint primary key, nom text, faol boolean not null default true);
    create table public.t2_obyekt (id bigint primary key, kompaniya_id bigint);
    create table public.t2_shartnoma (id bigint primary key, kompaniya_id bigint, asosiy boolean, holat text, taraf text);
    create table public.t2_tomon_aloqa (id bigint primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint, holat text, turi text);
    create table public.t2_birja_rfq (id bigint primary key, kompaniya_id bigint, versiya int); create table public.t2_birja_taklif (id bigint primary key, rfq_id bigint);
    create table public.t2_sklad_harakat (id bigserial primary key, kompaniya_id bigint, nomi text, obyomi numeric, narx numeric, buyurtma_id bigint, buyurtma_qator_id bigint, holat text default 'faol');
    create table public.t2_primitiv_tur (primitiv text, kalit text, faol boolean); insert into public.t2_primitiv_tur values ('buyurtma','material',true);
    create table public.rux (actor bigint, perm text); create table public.audit (amal text, izoh text);
    create function public.t2_permission_allowed_v2(bigint, bigint, text) returns boolean language sql stable as $f$ select exists (select 1 from public.rux where actor = $2 and perm = $3) $f$;
    create function public.t2_actor_kompaniya_azo_tekshir(bigint, bigint) returns void language sql as $f$ select $f$;
    create function public._t2_obyekt_doira_ok(bigint, bigint, bigint) returns boolean language sql stable as $f$ select true $f$;
    create function public._t2_yet_hodisa(bigint, text, text, bigint, jsonb, bigint, uuid, bigint, bigint, bigint[]) returns void language sql as $f$ select $f$;
    create function public.t2_audit_yoz(bigint, text, text, bigint, text, text, text) returns void language sql as $f$ insert into public.audit values ($2, $5) $f$;
    create function public.t2_skladga_yozish(k bigint, o text, ob bigint, t text, s date, n text, b text, m numeric, p text, x text, y text, i text, op uuid, mn text, kim text) returns jsonb language sql as
      $f$ with h as (insert into public.t2_sklad_harakat (kompaniya_id, nomi, obyomi) values (k, n, m) returning id) select jsonb_build_object('ok', true, 'harakat_id', id) from h $f$;
    create function public.t2_narx_manba_yoz_v1(bigint, jsonb, jsonb, text, bigint, bigint, uuid, text) returns jsonb language sql as $f$ select '{"ok": true, "id": 1}'::jsonb $f$;`);
  for (const n of ['t2_buyurtma', 't2_buyurtma_qator', 't2_qarz_asos']) for (const d of jadvalDDL(n)) await db.exec(fk(d.sql));
  await db.exec(`alter table public.t2_qarz_asos add column if not exists buyurtma_qator_id bigint; set check_function_bodies = off`);
  for (const [n, a] of [['_t2_yet_azo', 3], ['_t2_yet_tur_ok', 2], ['_t2_yet_qator_xato', 1], ['_t2_yet_aloqa_faol', 2], ['_t2_pul_yaxlit_v1', 1], ['t2_buyurtma_yarat_v1', 10], ['_t2_buyurtma_yarat_ichki', 14], ['t2_buyurtmalar_v1', 7],
    ['t2_buyurtma_tafsilot_v1', 3], ['t2_buyurtma_qabul_yakunla_v1', 5]]) await db.exec(songiTarif(n, a, { gacha: '20270304090000' }).sql);
  const defs = async () => (await db.query(`select p.oid::regprocedure::text n, md5(p.prosrc) h from pg_proc p where pronamespace = 'public'::regnamespace order by 1`)).rows;
  const oldin = await defs();
  await db.exec(await mig(MIG + '.sql')); await db.exec(await mig(MIG + '.acceptance.sql')); const bir = await defs();
  await db.exec(await mig(MIG + '.sql')); assert.deepEqual(await defs(), bir, 'qayta qo\'llash xavfsiz');

  // 11 — ta'minotchi, 12 — omborchi (faqat qabul), 31 — yetkazuvchi.
  await db.exec(`insert into public.rux values (11,'procurement.write'),(11,'procurement.read'),(12,'warehouse.receive'),(12,'procurement.read'),(31,'supply.fulfil');
    insert into public.t2_kompaniya values (1,'Quruvchi'),(3,'Zavod'); insert into public.t2_obyekt values (100,1); insert into public.t2_tomon_aloqa values (5,1,3,'faol','yetkazib_beruvchi');
    insert into public.t2_shartnoma values (7,1,false,'faol','Zavod');`);
  const yarat = (shart, qatorlar = [{ nom: 'Sement', birlik: 't', miqdor: 10, narx: 100000 }], o = op()) => r(`public.t2_buyurtma_yarat_v1(11,1,$1,'material',3,5,null,100,$2::jsonb,$3::jsonb)`, [o, JSON.stringify(qatorlar), shart && JSON.stringify(shart)]);
  const buy = (id) => q1(`select qqs_foiz, shart, versiya, summa_nds_siz from public.t2_buyurtma where id = $1`, [id]);
  const qabul = async (id, m) => { await db.query(`update public.t2_buyurtma set holat = 'qisman' where id = $1`, [id]); await db.query(`update public.t2_buyurtma_qator set qabul_miqdor = coalesce($2, miqdor), qabul_holat = 'kam' where buyurtma_id = $1`, [id, m ?? null]); };
  const yakun = (id, qqs = null, a = 11) => r(`public.t2_buyurtma_qabul_yakunla_v1($1,1,$2,$3,null,$4)`, [a, op(), id, qqs]);
  const qarz = async (id) => (await db.query(`select a.hajm, a.narx, a.summa from public.t2_qarz_asos a join public.t2_buyurtma_qator q on q.id = a.buyurtma_qator_id where q.buyurtma_id = $1 order by a.id`, [id])).rows.map((x) => [num(x.hajm), num(x.narx), num(x.summa)]);

  // 1. Stavka va sana yoziladi; stavka shart ichida takrorlanmaydi; ro'yxatda muddat ko'rinadi. Berilmasa — noma'lum. 0 — ongli QQSsiz.
  let j = await yarat({ qqs_foiz: 12, oyna_gacha: '2027-02-01' }); assert.equal(j.ok, true, JSON.stringify(j)); const b1 = Number(j.id); let b = await buy(b1);
  assert.deepEqual([num(b.qqs_foiz), b.shart, num(b.summa_nds_siz)], [12, { oyna_gacha: '2027-02-01' }, 1000000]);
  const b2 = Number((await yarat({})).id); b = await buy(b2); assert.deepEqual([b.qqs_foiz, b.shart], [null, {}]); const b0 = Number((await yarat({ qqs_foiz: '0' })).id); assert.equal(num((await buy(b0)).qqs_foiz), 0);
  assert.equal((await buy(Number((await yarat(null)).id))).qqs_foiz, null);
  const royxat = (await r(`public.t2_buyurtmalar_v1(11,1,'meniki',null,null,50,null)`)).qatorlar; assert.deepEqual([b1, b2].map((id) => { const x = royxat.find((t) => Number(t.id) === id); return [num(x.qqs_foiz), x.muddat]; }), [[12, '2027-02-01'], [null, null]]);
  for (const x of ['abc', -1, 100, 150, 12.345]) assert.equal((await yarat({ qqs_foiz: x })).code, 'QQS_NOTOGRI', String(x));

  // 2. Kelishilgan stavka: qarz shu stavkada (12 % va 0 %); o'zgartirib bo'lmaydi, o'sha stavka qayta yuborilsa — zararsiz.
  await qabul(b1); j = await yakun(b1); assert.deepEqual([j.ok, j.qarz_soni, j.ogohlantirish], [true, 1, []], JSON.stringify(j)); assert.deepEqual(await qarz(b1), [[10, 112000, 1120000]]);
  await qabul(b0); await yakun(b0); assert.deepEqual(await qarz(b0), [[10, 100000, 1000000]]);
  j = await yakun(b1, 15); assert.deepEqual([j.ok, j.code, num(j.qqs_foiz)], [false, 'QQS_KELISHILGAN', 12]); assert.equal((await yakun(b1, 12)).ok, true); assert.deepEqual(await qarz(b1), [[10, 112000, 1120000]]);

  // 3. Stavka noma'lum: miqdor yoziladi, pul noma'lum (12 ham, 0 ham emas) va ogohlantiriladi. Keyin aytilsa — to'ladi, bir marta.
  await qabul(b2, 7); j = await yakun(b2); assert.deepEqual([j.ok, j.qarz_soni, j.ogohlantirish], [true, 1, ['QQS_NOMALUM']]); assert.deepEqual(await qarz(b2), [[7, null, null]]);
  await assert.rejects(yakun(b2, 12, 12), /PERMISSION_DENIED/, 'omborchi stavkani belgilamaydi'); assert.equal((await buy(b2)).qqs_foiz, null);
  assert.equal((await yakun(b2, 100)).code, 'QQS_NOTOGRI'); assert.equal((await yakun(b2, 12.345)).code, 'QQS_NOTOGRI'); assert.deepEqual(await qarz(b2), [[7, null, null]]);
  const v = (await buy(b2)).versiya; j = await yakun(b2, 12); assert.deepEqual([j.ok, j.sklad_soni, j.qarz_soni, j.ogohlantirish], [true, 0, 0, []]); assert.deepEqual(await qarz(b2), [[7, 112000, 784000]]); b = await buy(b2); assert.deepEqual([num(b.qqs_foiz), b.versiya], [12, v + 1]);
  assert.match((await q1(`select izoh from public.audit where amal = 'buyurtma_qqs_belgilandi'`)).izoh, /QQS 12(\.00)? %/); assert.equal((await yakun(b2, 0)).code, 'QQS_KELISHILGAN');
  // Omborchi stavkasiz odatdagidek yakunlay oladi.
  const b3 = Number((await yarat({}, [{ nom: 'Mix', birlik: 'kg', miqdor: 3, narx: 33.33 }, { nom: 'Bo\'yoq', birlik: 'kg', miqdor: 5 }])).id); await qabul(b3); j = await yakun(b3, null, 12); assert.deepEqual(j.ogohlantirish, ['QQS_NOMALUM', 'NARX_YOQ']);
  // 4. Qaytarilgan (minus) qator ham to'ladi: jami = qolgan miqdor x narx, tiyinigacha; buxgalter yozgan summaga tegilmaydi; narxsiz qator noma'lumligicha.
  const qm = Number((await q1(`select id from public.t2_buyurtma_qator where buyurtma_id = $1 and qator_no = 1`, [b3])).id);
  await db.exec(`drop index if exists public.t2_qarz_asos_buyurtma_qator_uq`); await db.query(`insert into public.t2_qarz_asos (kompaniya_id, shartnoma_id, tur, hajm, buyurtma_qator_id) values (1,7,'yetkazib_berish',-1,$1)`, [qm]);
  await yakun(b3, 12); const q3 = await qarz(b3); assert.deepEqual(q3, [[3, 37.33, 111.99], [5, null, null], [-1, 37.33, -37.33]]); assert.equal(Math.round((q3[0][2] + q3[2][2]) * 100), 7466, '2 x 33,33 x 1,12 = 74,66');
  const b4 = Number((await yarat({})).id); await qabul(b4); await yakun(b4); await db.query(`update public.t2_qarz_asos set summa = 999 where buyurtma_qator_id = (select id from public.t2_buyurtma_qator where buyurtma_id = $1)`, [b4]); await yakun(b4, 12); assert.deepEqual(await qarz(b4), [[10, null, 999]]);

  // 5. Tender g'olibi: sana aytilmagan bo'lsa taklifdagi eng uzoq kundan; aytilgan bo'lsa o'sha; biror qatorda kun yo'q yoki taklif yo'q — noma'lum.
  const sh = (s, q, t) => r(`public._t2_buyurtma_shart_muddat_v1($1::jsonb,$2::jsonb,$3)`, [JSON.stringify(s), JSON.stringify(q), t]); const kun = (await q1(`select to_char((now() at time zone 'Asia/Tashkent')::date + 5, 'YYYY-MM-DD') d`)).d;
  assert.deepEqual(await sh({ manzil: 'A' }, [{ muddat_kun: 2 }, { muddat_kun: 5 }], 1), { manzil: 'A', oyna_gacha: kun, oyna_manba: 'taklif' });
  assert.deepEqual(await sh({ oyna_gacha: '2027-03-01' }, [{ muddat_kun: 2 }], 1), { oyna_gacha: '2027-03-01' }); assert.deepEqual(await sh({}, [{ muddat_kun: 2 }, { muddat_kun: null }], 1), {}); assert.deepEqual(await sh({}, [{ muddat_kun: 2 }], null), {}); assert.deepEqual(await sh({}, [], 1), {});
  j = await r(`public._t2_buyurtma_yarat_ichki(11,1,$1,'material',3,5,1,1,100,'[{"nom":"Qum","birlik":"m3","miqdor":1,"narx":5,"muddat_kun":5}]'::jsonb,'{}'::jsonb,null,12,null)`, [op()]); assert.equal((await buy(Number(j.id))).shart.oyna_gacha, kun);

  // 6. Orqaga: funksiyalar aynan avvalgidek, yozilgan ma'lumot qoladi.
  await db.exec(await mig(MIG + '.rollback.sql')); assert.deepEqual(await defs(), oldin); assert.equal(num((await buy(b1)).qqs_foiz), 12);
  console.log('buyurtma-qqs-muddat-pglite: OK');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await db.close();
}
