// AUDIT-TOLIQ-20270212 - 20270212004900 (umumiy audit trigger, oldin/keyin) pglite qabul testi. Prodga TEGMAYDI.
// HAQIQIY migratsiya matni yuklanadi (t2_audit_toliq_trigger, _t2_audit_qisqa_v1, triggerlarni ulash); jadvallar sintetik.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/audit-toliq-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const q = async (text, params = []) => (await db.query(text, params)).rows;
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const audit = (modul) => q('select * from public.t2_audit_log where modul = $1 order by id', [modul]);

await db.exec(`
  set check_function_bodies = off;
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text);
  create table public.t2_obyekt(id bigint generated always as identity primary key, kompaniya_id bigint);
  create table public.t2_audit_log(id bigint generated always as identity primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
    obyekt_id bigint, kim text, amal_turi text not null, modul text not null, tafsilot text, ip_manzil text, yaratilgan_vaqt timestamptz not null default now());
  -- eski holat-only trigger funksiyasi (asl matn qisqartirilgan: faqat qo'sh yozuv isboti uchun)
  create function public.t2_audit_trigger() returns trigger language plpgsql as $$ begin
    insert into public.t2_audit_log(kompaniya_id, amal_turi, modul, tafsilot) values (coalesce(new.kompaniya_id, old.kompaniya_id), 'ESKI', tg_argv[0], 'eski'); return null; end $$;
  create table public.t2_akt(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, tur text, raqam text, hujjat_jami numeric, holat text, izoh text, versiya int default 1, yangilandi timestamptz default now(), kim text);
  create table public.t2_erp_taminot(id bigint generated always as identity primary key, kompaniya_id bigint, holat text, maxsulot text);
  create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, nom text, holat text);
  create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, summa numeric, tur text, holat text, kim text);
  create table public.t2_azolik(id bigint generated always as identity primary key, kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text);
  create table public.t2_bitim(id bigint generated always as identity primary key, egasi_kompaniya_id bigint, holat text, yaratdi_actor_id bigint);
  create table public.t2_bux_provodka(id bigint generated always as identity primary key, kompaniya_id bigint, summa numeric, aktor_id bigint);
  create trigger t2_audit_akt after insert or update or delete on public.t2_akt for each row execute function public.t2_audit_trigger('akt');
  create trigger t2_audit_zayavka after insert or update or delete on public.t2_erp_taminot for each row execute function public.t2_audit_trigger('zayavka');
  create trigger t2_audit_shartnoma after insert or update or delete on public.t2_shartnoma for each row execute function public.t2_audit_trigger('shartnoma');
  create trigger t2_audit_tolov after insert or update or delete on public.t2_tolov for each row execute function public.t2_audit_trigger('tolov');
  create function public._t2_boshqaruv_tekshir(p bigint) returns bigint language sql as $$ select p $$;
  insert into public.t2_kompaniya(nom) values ('A'), ('B');
`);
let src = await readFile(new URL('../migrations/20270212004900_t2_audit_toliq_v1.sql', import.meta.url), 'utf8');
await db.exec(src);
ok('migratsiya yuklandi');

// 1. Eski 4 trigger olib tashlandi, har jadvalda BITTA t2_audit_toliq, provodkada yo'q
const trg = await q(`select c.relname, t.tgname from pg_trigger t join pg_class c on c.oid = t.tgrelid where not t.tgisinternal order by 1, 2`);
assert.equal(trg.filter((x) => x.tgname.startsWith('t2_audit_') && x.tgname !== 't2_audit_toliq').length, 0, 'eski audit triggerlar qolgan');
for (const t of ['t2_akt', 't2_erp_taminot', 't2_shartnoma', 't2_tolov', 't2_azolik', 't2_bitim']) assert.equal(trg.filter((x) => x.relname === t && x.tgname === 't2_audit_toliq').length, 1, t);
assert.equal(trg.filter((x) => x.relname === 't2_bux_provodka').length, 0, 'provodkada audit trigger bo\'lmasin (append-only)');
ok('eski 4 trigger almashtirildi, har jadvalda bitta, provodkada yo\'q');

// 2. INSERT: butun qator keyin-da, qo'sh yozuv yo'q, aktor t2.kim dan
await db.exec(`select set_config('t2.kim', 'actor:42', false)`);
await db.exec(`insert into public.t2_akt(kompaniya_id, tur, raqam, hujjat_jami, holat) values (1, 'f2', '7', 1500000, 'qoralama')`);
let a = await audit('akt');
assert.equal(a.length, 1, 'qo\'sh yozuv: ' + a.length);
assert.equal(a[0].amal_turi, 'yaratildi'); assert.equal(a[0].kim, 'actor:42'); assert.equal(a[0].oldin, null);
assert.equal(a[0].keyin.raqam, '7'); assert.equal(Number(a[0].kompaniya_id), 1); assert.match(a[0].tafsilot, /^F2 7 .{1,3} 1,500,000 so'm/u);
ok('INSERT: bitta yozuv, keyin to\'liq, aktor t2.kim dan');

// 3. UPDATE: faqat o'zgargan kalitlar; holat o'zgarsa amal holat matni
await db.exec(`update public.t2_akt set holat = 'tasdiqlangan', izoh = 'ok' where id = 1`);
a = await audit('akt');
assert.equal(a.length, 2);
assert.deepEqual(a[1].oldin, { holat: 'qoralama', izoh: null }); assert.deepEqual(a[1].keyin, { holat: 'tasdiqlangan', izoh: 'ok' });
assert.match(a[1].amal_turi, /^holat: qoralama .{1,3} tasdiqlangan$/u);
ok('UPDATE: oldin/keyin faqat o\'zgargan kalitlar, holat amali');

// 4. Faqat shovqin (versiya/yangilandi) o'zgarsa yozuv yo'q; o'zgarmagan UPDATE ham yo'q
await db.exec(`update public.t2_akt set versiya = versiya + 1, yangilandi = now() + interval '1 min' where id = 1`);
await db.exec(`update public.t2_akt set holat = holat where id = 1`);
assert.equal((await audit('akt')).length, 2, 'shovqin yozilmasin');
ok('shovqin/o\'zgarmagan UPDATE yozuv qoldirmaydi');

// 5. Boshqa o'zgarish - amal 'ozgardi'; DELETE - oldin
await db.exec(`update public.t2_akt set hujjat_jami = 2000000 where id = 1`);
await db.exec(`delete from public.t2_akt where id = 1`);
a = await audit('akt');
assert.equal(a[2].amal_turi, 'ozgardi'); assert.deepEqual(a[2].oldin, { hujjat_jami: 1500000 }); assert.deepEqual(a[2].keyin, { hujjat_jami: 2000000 });
assert.equal(a[3].amal_turi, 'ochirildi'); assert.equal(a[3].oldin.raqam, '7'); assert.equal(a[3].keyin, null);
ok('UPDATE ozgardi + DELETE oldin');

// 6. Kompaniya egasi_kompaniya_id orqali (t2_bitim), kim zaxirasi (yaratdi_actor_id), t2.kim yo'q
await db.exec(`select set_config('t2.kim', '', false)`);
await db.exec(`insert into public.t2_bitim(egasi_kompaniya_id, holat, yaratdi_actor_id) values (2, 'ochiq', 9)`);
a = await audit('bitim');
assert.equal(a.length, 1); assert.equal(Number(a[0].kompaniya_id), 2); assert.equal(a[0].kim, 'actor:9');
ok('t2_bitim: egasi_kompaniya_id va aktor zaxirasi');

// 7. Kompaniyasiz yozuv qoldirilmaydi; asosiy amal yiqilmaydi
await db.exec(`insert into public.t2_tolov(kompaniya_id, summa, tur, holat) values (null, 5, 'x', 'a')`);
assert.equal((await audit('tolov')).length, 0);
await db.exec(`insert into public.t2_tolov(kompaniya_id, summa, tur, holat) values (999, 5, 'x', 'a')`); // FK buzilishi audit ichida yutiladi
assert.equal((await q('select count(*)::int c from public.t2_tolov'))[0].c, 2);
ok('kompaniyasiz yozuv yo\'q; audit xatosi asosiy amalni yiqitmaydi');

// 8. Qirqish: katta matn va umumiy hajm
await db.exec(`select set_config('t2.kim', 'actor:1', false)`);
await db.exec(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom, holat) values (1, 'S-1', repeat('x', 5000), 'faol')`);
a = await audit('shartnoma');
assert.equal(a.length, 1);
assert.ok(a[0].keyin.nom.length < 320 && a[0].keyin.nom.endsWith('[qirqildi]'), 'katta matn qirqilmagan');
assert.ok(JSON.stringify(a[0].keyin).length < 6000);
const katta = (await q(`select public._t2_audit_qisqa_v1((select jsonb_object_agg('k'||i, repeat('z', 290)) from generate_series(1, 40) i)) r`))[0].r;
assert.equal(katta._qirqildi, true); assert.ok(katta._kalitlar.length === 40);
ok('qirqish: katta matn 300 belgi, umumiy 6000 dan oshsa faqat kalitlar');

// 9. Append-only daftar: trigger yo'q -> audit yozilmaydi, qatorda aktor bor
await db.exec(`insert into public.t2_bux_provodka(kompaniya_id, summa, aktor_id) values (1, 100, 7)`);
assert.equal((await audit('bux_provodka')).length, 0);
ok('t2_bux_provodka: audit_log ga yozilmaydi (qatorning o\'zi daftar, aktor_id bor)');

// 10. Superadmin ko'rinishi oldin/keyin qaytaradi
const rpc = (await q(`select public.t2_boshqaruv_audit_v1(1, null, null, null) r`))[0].r;
assert.ok(rpc.length > 0 && 'oldin' in rpc[0] && 'keyin' in rpc[0]);
assert.ok(rpc.some((x) => x.modul === 'akt' && x.amal === 'ozgardi' && x.oldin?.hujjat_jami === 1500000));
ok('t2_boshqaruv_audit_v1: oldin/keyin qaytadi');

// 11. Indeks
assert.equal((await q(`select indexdef from pg_indexes where indexname = 't2_audit_log_komp_vaqt_idx'`)).length, 1);
ok('(kompaniya_id, yaratilgan_vaqt) indeksi bor');

// 12. Rollback.sql ham toza ishlaydi (eski triggerlar qaytadi)
await db.exec(await readFile(new URL('../migrations/20270212004900_t2_audit_toliq_v1.rollback.sql', import.meta.url), 'utf8'));
const t2 = await q(`select c.relname, t.tgname from pg_trigger t join pg_class c on c.oid = t.tgrelid where not t.tgisinternal and t.tgname like 't2_audit_%'`);
assert.equal(t2.filter((x) => x.tgname === 't2_audit_toliq').length, 0); assert.equal(t2.length, 4);
ok('rollback: eski 4 trigger qaytdi');

console.log(`audit-toliq-pglite: ${n} tekshiruv OK`);
