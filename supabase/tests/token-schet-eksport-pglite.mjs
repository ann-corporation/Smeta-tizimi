// T2-TOKEN-SCHET-001 — pglite: B2B schet (hisob raqam), superadmin "to'landi" (MAVJUD t2_token_toldir_v1, idempotent), bekor, akt raqami,
// rekvizit yo'q holati, mijoz rekvizit yo'q, huquqlar, eksport rate limit (soatiga 1), acceptance, rollback.
// REAL migratsiya matnlari (daftar, toldir, balans, azo/superadmin tekshiruvi, yangi migratsiya); faqat tashqi chegara — fixture.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const M = '../migrations/';
const NEW = '20270212004970_t2_token_schet_eksport_v1';
const extract = (src, start, end) => {
  const a = src.indexOf(start); assert.ok(a >= 0, 'topilmadi: ' + start);
  const b = src.indexOf(end, a); assert.ok(b > a, 'oxiri topilmadi: ' + end);
  return src.slice(a, b + end.length);
};
let checks = 0; const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const u = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const pto = await sql(M + '20261105270000_t2_pto_tijorat_v1.sql');
const tolov = await sql(M + '20261105310000_t2_token_narx_v2_tolov.sql');
const bosh = await sql(M + '20261105300000_t2_boshqaruv_panel_v1.sql');
const sa = await sql(M + '20260914120000_t2_platforma_superadmin_context_v1.sql');
const azo = await sql(M + '20260830052000_t2_company_storage_foundation_v1.sql');
const onlayn = await sql(M + '20270212004930_t2_token_tolov_v1.sql');
const yangi = await sql(M + NEW + '.sql');
const acceptance = await sql(M + NEW + '.acceptance.sql');
const rollback = await sql(M + NEW + '.rollback.sql');
const SA = 99, BOSS = 7, ODDIY = 5, BEGONA = 8;

async function baza() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key, nom text, toliq_nom text, inn text, manzil text, rahbar text, telefon text, bank text, hisob_raqam text, mfo text, faol boolean default true);
    create table public.t2_foydalanuvchi(id bigint primary key, login text, email text, telefon text, holat text default 'faol');
    create table public.t2_azolik(id bigint generated always as identity primary key, kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text);
    create table public.t2_audit_log(id bigint generated always as identity primary key, kompaniya_id bigint, kim text, amal_turi text, modul text, tafsilot text);
    create function public.t2_audit_yoz(k bigint, amal text, tur text, o bigint, izoh text, kim text, ip text) returns void language sql as
      'insert into public.t2_audit_log(kompaniya_id, kim, amal_turi, modul, tafsilot) values ($1,$6,$2,$3,$5)';
    create table public.t2_token_sozlama(id int primary key, qqs_foiz numeric(5,2));
    insert into public.t2_token_sozlama values (1, 12);
    insert into public.t2_kompaniya(id, nom, toliq_nom, inn, manzil, rahbar, bank, hisob_raqam, mfo) values
      (1, 'Mijoz', 'Mijoz MCHJ', '300000001', 'Toshkent', 'Aliyev', 'Bank A', '20208000000000000001', '00014'),
      (2, 'Boshqa', 'Boshqa MCHJ', '300000002', null, null, null, null, null),
      (3, 'INNsiz', null, null, null, null, null, null, null);
    insert into public.t2_foydalanuvchi(id, login) values (${BOSS},'boss'),(${ODDIY},'oddiy'),(${BEGONA},'begona'),(${SA},'sa');
    insert into public.t2_azolik(kompaniya_id, foydalanuvchi_id, rol, holat) values (1,${BOSS},'boss','faol'),(1,${ODDIY},'pto','faol'),(2,${BEGONA},'boss','faol'),(3,${BOSS},'boss','faol'),(1,${SA},'superadmin','faol'),(2,${SA},'superadmin','faol');`);
  await db.exec(extract(azo, 'create or replace function public.t2_actor_kompaniya_azo_tekshir', 'end $$;'));
  await db.exec(extract(sa, 'create or replace function public.t2_platforma_superadmin', '$$;'));
  await db.exec(extract(bosh, 'create or replace function public._t2_boshqaruv_tekshir', 'end $$;'));
  await db.exec(extract(tolov, 'create table if not exists public.t2_token_paket (', 'revoke all on public.t2_token_paket from anon, authenticated;'));
  await db.exec(extract(onlayn, 'alter table public.t2_token_paket add column if not exists placeholder', ';'));
  await db.exec(`insert into public.t2_token_paket(kod, nom, token, narx_som, tartib, placeholder) values ('p500','500 token',500,50000,1,false),('p1100','1 100 token',1100,100000,2,true);`);
  await db.exec(extract(pto, 'create table if not exists public.t2_token_harakat (', 'for each row execute function public.t2_token_harakat_ozgarmas_trg();'));
  await db.exec(extract(pto, 'create or replace function public.t2_token_balans', 'where kompaniya_id = p_kompaniya_id $$;'));
  await db.exec(extract(pto, 'create or replace function public.t2_token_toldir_v1', 'end $$;'));
  await db.exec(yangi);
  return db;
}
const mk = (db) => ({
  q: async (s, p = []) => (await db.query(s, p)).rows,
  r: async (s, p = []) => (await db.query(`select ${s} r`, p)).rows[0].r,
  xato: async (f) => { try { await f(); } catch (e) { return String(e.message); } return null; },
});
const toliqRekvizit = (r) => r(`public.t2_token_rekvizit_saqla_v1($1,'Bizning MCHJ','200000001','00450','20208000900000000001','Bank B','Toshkent, Navoiy 1','Karimov', $2)`, [SA, u(900)]);

{
  const db = await baza(); const { q, r, xato } = mk(db);
  const balans = async (k = 1) => Number((await q('select public.t2_token_balans($1) b', [k]))[0].b);
  const yarat = (a, k, p, op) => r('public.t2_token_schet_yarat_v1($1,$2,$3,$4)', [a, k, p, op]);
  await db.exec(acceptance);

  // 1. Rekvizit yo'q — halol xabar, schet yaratilmaydi
  let y = await yarat(BOSS, 1, 'p500', u(1));
  eq([y.ok, y.code], [false, 'REKVIZIT_YOQ'], 'rekvizit yoq');
  ok(typeof y.xabar === 'string' && y.xabar.length > 10, 'xabar bor');
  eq(Number((await q('select count(*)::int c from public.t2_token_schet'))[0].c), 0, 'schet yaratilmadi');
  // rekvizit: faqat superadmin
  ok(await xato(() => r(`public.t2_token_rekvizit_saqla_v1($1,'x','1','2','3','4','5','6',$2)`, [BOSS, u(901)])), 'boss rekvizit yozolmaydi');
  ok(await xato(() => r('public.t2_token_rekvizit_ol_v1($1)', [BOSS])), 'boss rekvizit oqiy olmaydi');
  // qisman to'ldirilgan — hali tayyor emas
  await r(`public.t2_token_rekvizit_saqla_v1($1,'Bizning MCHJ','200000001','','','','','',$2)`, [SA, u(899)]);
  eq((await r('public.t2_token_rekvizit_ol_v1($1)', [SA])).tayyor, false, 'qisman = tayyor emas');
  eq((await yarat(BOSS, 1, 'p500', u(1))).code, 'REKVIZIT_YOQ', 'qisman rekvizitda ham yoq');
  eq((await toliqRekvizit(r)).tayyor, true, 'toliq');
  eq((await toliqRekvizit(r)).takror, true, 'rekvizit takror op');
  // QQS konfigi (egasi: QQS to'lovchisi): standart 12% va narx QQS ichida; o'zgartirish; noto'g'ri qiymat rad etiladi
  let rk = await r('public.t2_token_rekvizit_ol_v1($1)', [SA]);
  eq([Number(rk.qqs_foiz), rk.narx_qqs_bilan], [12, false], 'QQS standart 12%, narx QQS siz (ustiga)');
  eq((await r('public.t2_token_rekvizit_saqla_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [SA, 'Bizning MCHJ', '200000001', '00450', '20208000900000000001', 'Bank B', 'Toshkent, Navoiy 1', 'Karimov', u(910), 18, true])).ok, true, 'QQS saqlandi');
  rk = await r('public.t2_token_rekvizit_ol_v1($1)', [SA]);
  eq([Number(rk.qqs_foiz), rk.narx_qqs_bilan], [18, true], 'QQS 18% narx ichida (ixtiyoriy rejim)');
  for (const [i, bad] of [[911, 101], [912, -1]]) eq((await r('public.t2_token_rekvizit_saqla_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [SA, 'x', '1', '2', '3', '4', '5', '6', u(i), bad, true])).code, 'QQS_NOTOGRI', 'QQS notogri ' + bad);
  await r('public.t2_token_rekvizit_saqla_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [SA, 'Bizning MCHJ', '200000001', '00450', '20208000900000000001', 'Bank B', 'Toshkent, Navoiy 1', 'Karimov', u(913), 12, false]);

  // 2. Yaratish: raqam, snapshot, takror op, paket/mijoz tekshiruvlari, a'zolik
  y = await yarat(BOSS, 1, 'p500', u(1));
  eq(y.ok, true, 'yaratildi'); ok(/^S-\d{4}-\d{6}$/.test(y.raqam), 'raqam shakli ' + y.raqam);
  eq((await yarat(BOSS, 1, 'p500', u(1))).id, y.id, 'takror op bitta schet'); eq((await yarat(BOSS, 1, 'p500', u(1))).takror, true, 'takror belgisi');
  const s1 = (await q('select * from public.t2_token_schet where id = $1', [y.id]))[0];
  eq([Number(s1.token), Number(s1.summa_som), Number(s1.qqs_foiz), s1.holat], [500, 50000, 12, 'kutilmoqda'], 'paketdan nusxa');
  eq([s1.bizning.inn, s1.mijoz.inn, s1.mijoz.nom], ['200000001', '300000001', 'Mijoz MCHJ'], 'rekvizit snapshot');
  eq(s1.bizning.narx_qqs_bilan, false, 'schetda QQS bayrogi snapshot (standart: ustiga)');
  eq((await yarat(BOSS, 1, 'p1100', u(2))).code, 'PAKET_NARX_PLACEHOLDER', 'placeholder narx');
  eq((await yarat(BOSS, 1, 'yoq', u(3))).code, 'PAKET_YOQ', 'paket yoq');
  eq((await yarat(BOSS, 3, 'p500', u(4))).code, 'MIJOZ_REKVIZIT_YOQ', 'mijoz INN yoq');
  ok(await xato(() => yarat(BEGONA, 1, 'p500', u(5))), 'begona kompaniya');
  // keyin bizning rekvizit o'zgarsa ham schet o'zgarmaydi
  await r(`public.t2_token_rekvizit_saqla_v1($1,'Yangi nom','1','2','3','4','5','6',$2)`, [SA, u(902)]);
  eq((await q('select bizning->>\'nom\' n from public.t2_token_schet where id=$1', [y.id]))[0].n, 'Bizning MCHJ', 'snapshot ozgarmaydi');
  await toliqRekvizit(r).catch(() => {}); await r(`public.t2_token_rekvizit_saqla_v1($1,'Bizning MCHJ','200000001','00450','20208000900000000001','Bank B','Toshkent','Karimov',$2)`, [SA, u(903)]);
  ok(await xato(() => db.exec(`update public.t2_token_schet set summa_som = 1 where id = ${y.id}`)), 'summa ozgarmas');
  ok(await xato(() => db.exec(`delete from public.t2_token_schet where id = ${y.id}`)), 'ochirilmaydi');

  // 3. Mijoz ko'radi (faqat o'z kompaniyasi)
  const m = await r('public.t2_token_schet_royxat_v1($1,$2)', [BOSS, 1]);
  eq([m.schetlar.length, m.rekvizit_tayyor], [1, true], 'mijoz royxat');
  ok(!('operation_id' in m.schetlar[0]) && !('actor_id' in m.schetlar[0]), 'ichki maydon yoq');
  ok(await xato(() => r('public.t2_token_schet_royxat_v1($1,$2)', [BEGONA, 1])), 'begona royxat');
  ok(await xato(() => r('public.t2_token_schet_boshqaruv_royxat_v1($1,null)', [BOSS])), 'boss boshqaruv royxat');
  eq((await r('public.t2_token_schet_boshqaruv_royxat_v1($1,$2)', [SA, 'kutilmoqda'])).length, 1, 'superadmin royxat');

  // 4. To'landi: faqat superadmin; kredit BIR marta (md5('schet:'||id)); akt raqami; audit
  ok(await xato(() => r(`public.t2_token_schet_holat_v1($1,$2,'tolandi',null,$3)`, [BOSS, y.id, u(10)])), 'boss tolandi qila olmaydi');
  eq(await balans(), 0, 'oldin 0');
  let h = await r(`public.t2_token_schet_holat_v1($1,$2,'tolandi',null,$3)`, [SA, y.id, u(10)]);
  eq(h.ok, true, 'tolandi'); eq(await balans(), 500, 'token kredit');
  const hr = (await q(`select * from public.t2_token_harakat where operation_id = md5('schet:' || $1::text)::uuid`, [y.id]));
  eq([hr.length, hr[0].tur, Number(hr[0].miqdor)], [1, 'toldirish', 500], 'daftarda bitta qator');
  h = await r(`public.t2_token_schet_holat_v1($1,$2,'tolandi',null,$3)`, [SA, y.id, u(11)]);
  eq(h.takror, true, 'takror tolandi'); eq(await balans(), 500, 'takror kredit yoq');
  const s2 = (await q('select * from public.t2_token_schet where id = $1', [y.id]))[0];
  eq([s2.holat, s2.akt_raqam], ['tolandi', 'A-' + y.raqam], 'akt raqami'); ok(s2.tolandi_vaqt, 'tolandi vaqt');
  eq((await r(`public.t2_token_schet_holat_v1($1,$2,'bekor','xato',$3)`, [SA, y.id, u(12)])).code, 'ALLAQACHON_HAL_QILINGAN', 'tolangan bekor bolmaydi');
  ok(Number((await q(`select count(*)::int c from public.t2_audit_log where amal_turi in ('token_schet_yarat','token_schet_tolandi')`))[0].c) >= 2, 'audit');

  // 5. Bekor: sabab majburiy; kredit yo'q
  const y2 = await yarat(BOSS, 1, 'p500', u(20));
  eq((await r(`public.t2_token_schet_holat_v1($1,$2,'bekor','',$3)`, [SA, y2.id, u(21)])).code, 'IZOH_MAJBURIY', 'sabab majburiy');
  eq((await r(`public.t2_token_schet_holat_v1($1,$2,'bekor','Xato schet',$3)`, [SA, y2.id, u(22)])).ok, true, 'bekor');
  eq(await balans(), 500, 'bekor kredit bermaydi');
  eq((await r(`public.t2_token_schet_holat_v1($1,$2,'tolandi',null,$3)`, [SA, y2.id, u(23)])).code, 'ALLAQACHON_HAL_QILINGAN', 'bekor schet tolanmaydi');
  eq((await r(`public.t2_token_schet_holat_v1($1,999,'tolandi',null,$2)`, [SA, u(24)])).code, 'TOPILMADI', 'yoq schet');
  eq((await r(`public.t2_token_schet_holat_v1($1,$2,'x',null,$3)`, [SA, y.id, u(25)])).code, 'QAROR_NOTOGRI', 'qaror notogri');

  // 6. Kutilayotgan limit (5)
  for (let i = 0; i < 5; i++) eq((await yarat(BOSS, 1, 'p500', u(40 + i))).ok, true, 'limitgacha ' + i);
  eq((await yarat(BOSS, 1, 'p500', u(50))).code, 'KUTILAYOTGAN_KOP', 'limit');

  // 7. Eksport: faqat boss/admin/superadmin, soatiga 1, xato slotni bo'shatadi, audit
  const eb = (a, k, op) => r('public.t2_kompaniya_eksport_boshla_v1($1,$2,$3)', [a, k, op]);
  eq((await eb(ODDIY, 1, u(60))).code, 'RUXSAT_YOQ', 'oddiy a\'zo yuklay olmaydi');
  ok(await xato(() => eb(BEGONA, 1, u(61))), 'begona');
  const e1 = await eb(BOSS, 1, u(62)); eq([e1.ok, e1.kompaniya], [true, 'Mijoz'], 'boss boshladi');
  const e2 = await eb(SA, 1, u(63)); eq([e2.ok, e2.code], [false, 'LIMIT_SOAT'], 'ikkinchisi limit'); ok(e2.keyingi, 'keyingi vaqt');
  eq((await eb(BEGONA, 2, u(64))).ok, true, 'boshqa kompaniya mustaqil');
  eq((await r(`public.t2_kompaniya_eksport_tugat_v1($1,$2,'xato',null)`, [BOSS, e1.id])).ok, true, 'xato bilan tugadi');
  const e3 = await eb(BOSS, 1, u(65)); eq(e3.ok, true, 'xato slotni bosatadi');
  const tk = (a, id) => r('public.t2_kompaniya_eksport_tekshir_v1($1,$2)', [a, id]);
  eq([(await tk(BOSS, e3.id)).ok, (await tk(BOSS, e3.id)).kompaniya_id], [true, 1], 'tekshir: egasi');
  eq((await tk(ODDIY, e3.id)).code, 'TOPILMADI', 'tekshir: boshqa aktor korolmaydi');
  eq((await r(`public.t2_kompaniya_eksport_tugat_v1($1,$2,'tugadi',$3::jsonb)`, [BOSS, e3.id, JSON.stringify({ obyektlar: 3 })])).ok, true, 'tugadi');
  eq((await eb(BOSS, 1, u(66))).code, 'LIMIT_SOAT', 'tugagan ham soat limitida');
  await db.exec(`update public.t2_kompaniya_eksport_log set boshlandi = now() - interval '2 hours' where kompaniya_id = 1`);
  eq((await eb(BOSS, 1, u(67))).ok, true, 'soat otgach yana mumkin');
  eq(Number((await q(`select count(*)::int c from public.t2_audit_log where amal_turi like 'kompaniya_eksport_%'`))[0].c) >= 4, true, 'eksport audit');

  // 8. Huquqlar + rollback
  ok(!(await q(`select has_function_privilege('authenticated','public.t2_token_schet_yarat_v1(bigint,bigint,text,uuid)','execute') x`))[0].x, 'authenticated yopiq');
  ok((await q(`select has_function_privilege('service_role','public.t2_token_schet_yarat_v1(bigint,bigint,text,uuid)','execute') x`))[0].x, 'service_role ochiq');
  await db.exec(rollback);
  eq((await q(`select to_regclass('public.t2_token_schet') a, to_regclass('public.t2_kompaniya_eksport_log') b`))[0], { a: null, b: null }, 'rollback jadvallar');
  eq(await balans(), 500, 'rollback daftarga tegmaydi');
}
console.log(`token-schet-eksport pglite: ${checks} tekshiruv OK`);
