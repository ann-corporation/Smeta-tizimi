// Material izi 2-bosqich: MJSh, topshirish akti, kirim tasdig'i, spisaniya zanjiri, partiya izi (20270212009200).
// FAQAT sintetik pglite; prod DB ga tegilmaydi. Haqiqiy M-29 v1 + material izi 1-bosqich + yangi migratsiya yuklanadi.
// Ishga tushirish: npm i --prefix "$TMP/m29" @electric-sql/pglite && PGLITE_DIR="$TMP/m29/node_modules/@electric-sql/pglite" node supabase/tests/sklad-mjsh-spisaniya-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const MIG = ['20261106680000_t2_m29_chiqim_v1', '20270212009100_t2_m29_chiqim_qator_v1', '20270212009200_t2_sklad_mjsh_spisaniya_v1'];

// Aktorlar: 10 prorab (fakt.write, f2.approve, warehouse.receive), 11 PTO (f2.approve), 12 omborchi (warehouse.receive),
// 13 bugalter (accounting.approve), 14 boshqa omborchi (warehouse.receive), 20 — B kompaniya.
const STUB = `
do $r$ begin create role anon; exception when duplicate_object then null; end $r$;
do $r$ begin create role authenticated; exception when duplicate_object then null; end $r$;
do $r$ begin create role service_role; exception when duplicate_object then null; end $r$;
create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text);
create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, kompaniya_id bigint not null);
create table public.t2_foydalanuvchi(id bigint primary key, ism text);
create table public.t2_qator(id bigint generated always as identity primary key, obyekt_id bigint, kompaniya_id bigint, ota_id bigint,
  tur text, kod text, nom text, birlik text, hajm numeric, norma numeric, versiya_holat text default 'faol');
create table public.t2_akt_qator(id bigint generated always as identity primary key);
create table public.t2_buyurtma_qator(id bigint primary key, zayavka_id bigint);
create table public.t2_sklad_harakat(id bigint generated always as identity primary key, kompaniya_id bigint not null, obyekt_id bigint,
  operatsiya text not null, turi text default 'mat', sana date not null, nomi text not null, birligi text, obyomi numeric not null,
  izoh text, manba text, holat text default 'faol', kim text, postavshik text, buyurtma_id bigint, buyurtma_qator_id bigint,
  c11_sklad_id bigint, c11_juft_id bigint, c11_kontragent_id bigint);
create table public.t2_sklad_qoldiq(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, turi text,
  nomi text, birligi text, qoldiq numeric default 0, versiya int default 0, oxirgi_harakat timestamptz, unique (obyekt_id, nomi));
create table public.t2_azolik_stub(kompaniya_id bigint, actor_id bigint, perm text);
create table public.t2_audit_stub(amal text, izoh text);
create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $f$
begin if not exists (select 1 from public.t2_azolik_stub where kompaniya_id = k and actor_id = a) then raise exception 'NOT_MEMBER' using errcode = '42501'; end if;
  return 'azo'; end $f$;
create function public.t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql stable as
  $f$ select exists (select 1 from public.t2_azolik_stub where kompaniya_id = k and actor_id = a and perm = p) $f$;
create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $f$
begin if not public.t2_permission_allowed_v2(k, a, p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $f$;
create function public.t2_audit_yoz(k bigint, a text, b text, c bigint, d text, e text, f text) returns void language sql
  as $f$ insert into public.t2_audit_stub values (a, d) $f$;
`;

// Mavjud nom kaliti funksiyalari (ostatka guruhlashi) haqiqiy migratsiyadan olinadi — partiya izi ular bilan bir xil guruhlashi shart.
const KALIT_MIG = '20270101000000_t2_ombor_tayyor_v1';
async function kalitFunksiyalar() {
  const m = await sql(`../migrations/${KALIT_MIG}.sql`);
  const ol = (nom) => {
    const i = m.indexOf(`CREATE OR REPLACE FUNCTION public.${nom}(`);
    assert.ok(i >= 0, nom);
    const j = m.indexOf('$function$;', m.indexOf('$function$', m.indexOf('AS $function$', i) + 13)) + '$function$;'.length;
    return m.slice(i, j);
  };
  return `create table public.t2_material_alias(id bigint generated always as identity primary key, alias_nom text not null,
    kanonik_nom_key text not null, kanonik_birlik_key text, kompaniya_id bigint, holat text not null default 'faol');
  ${ol('t2_ombor_kalit_v1')}
  ${ol('t2_ombor_guruh_kaliti_v1')}`;
}

async function nuevo() {
  const db = new PGlite();
  await db.exec(STUB);
  await db.exec(await kalitFunksiyalar());
  for (const m of MIG) await db.exec(await sql(`../migrations/${m}.sql`));
  await db.exec(`
    insert into public.t2_kompaniya(nom) values ('A'), ('B');
    insert into public.t2_obyekt(nom, kompaniya_id) values ('O1', 1), ('O2', 1), ('OB', 2);
    insert into public.t2_foydalanuvchi values (10, 'Prorab'), (11, 'PTO'), (12, 'Omborchi'), (13, 'Bugalter'), (14, 'Omborchi 2'), (20, 'B');
    insert into public.t2_azolik_stub values
      (1, 10, 'fakt.write'), (1, 10, 'fakt.read'), (1, 10, 'f2.approve'), (1, 10, 'warehouse.receive'), (1, 10, 'warehouse.read'),
      (1, 11, 'f2.approve'), (1, 11, 'fakt.read'), (1, 11, 'warehouse.read'),
      (1, 12, 'warehouse.receive'), (1, 12, 'warehouse.read'),
      (1, 13, 'accounting.approve'), (1, 13, 'warehouse.read'),
      (1, 14, 'warehouse.receive'), (1, 14, 'warehouse.read'),
      (2, 20, 'accounting.approve'), (2, 20, 'warehouse.read');
    insert into public.t2_qator(obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik) values
      (1, 1, null, 'bl', 'E06-001', 'Rigel opalubkasi', 'm2'),   -- 1
      (1, 1, 1, 'mat', 'C201', 'Mix 4 mm', 'kg'),                 -- 2
      (2, 1, null, 'mat', 'C201', 'Mix 4 mm', 'kg');              -- 3 (boshqa obyekt)
    insert into public.t2_buyurtma_qator values (501, 77);
    -- Markaziy ombor #5: ikki yetkazuvchidan kirim; BERDIM obyektga (juft qator).
    insert into public.t2_sklad_harakat(kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, manba, postavshik, c11_sklad_id, c11_kontragent_id) values
      (1, null, 'prixod', '2026-11-20', 'Mix 4 mm', 'kg', 100, 'c11_warehouse_receipt_v1', 'Metiz MChJ', 5, 900);             -- 1
    insert into public.t2_sklad_harakat(kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, manba, postavshik) values
      (1, 1, 'prixod', '2026-12-01', 'Mix 4 mm', 'kg', 30, 'c11_berdim_obyekt_v1', 'Markaziy ombor #5');                    -- 2
    insert into public.t2_sklad_harakat(kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, manba, c11_sklad_id, c11_juft_id) values
      (1, null, 'rasxod', '2026-12-01', 'Mix 4 mm', 'kg', 30, 'c11_warehouse_berdim_v1', 5, 2);                              -- 3
    insert into public.t2_sklad_harakat(kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, manba, postavshik, buyurtma_id, buyurtma_qator_id) values
      (1, 1, 'prixod', '2026-12-05', 'Mix 4 mm', 'kg', 20, 'buyurtma_qabul', 'Temir savdo', 41, 501);                       -- 4
    insert into public.t2_sklad_qoldiq(kompaniya_id, obyekt_id, turi, nomi, birligi, qoldiq) values (1, 1, 'mat', 'Mix 4 mm', 'kg', 50);
  `);
  return db;
}
const q = async (db, text, params = []) => (await db.query(text, params)).rows;
const r1 = async (db, text, params) => Object.values((await q(db, text, params))[0])[0];
const tayinla = (db, actor, obyekt, kim, op = randomUUID()) =>
  r1(db, `select public.t2_sklad_mjsh_tayinla_v1($1, 1, $2, $3, 'buyruq #7', $4::uuid) r`, [actor, obyekt, kim, op]);
const qabul = (db, actor, akt, farqlar = [], op = randomUUID()) =>
  r1(db, `select public.t2_sklad_mjsh_qabul_v1($1, 1, $2, $3::jsonb, $4::uuid) r`, [actor, akt, farqlar, op]);
const yarat = (db, qatorlar, op = randomUUID(), actor = 10) =>
  r1(db, `select public.t2_m29_tasdiq_yarat_v1($1, 1, 1, '2026-12', $2::jsonb, $3::uuid) r`, [actor, qatorlar, op]);
const pto = (db, actor, id, qaror, sabablar = [], izoh = null, op = randomUUID()) =>
  r1(db, `select public.t2_m29_tasdiq_pto_v1($1, 1, $2, $3, $4::jsonb, $5, $6::uuid) r`, [actor, id, qaror, sabablar, izoh, op]);
const mjsh = (db, actor, id, qaror, izoh = null, op = randomUUID()) =>
  r1(db, `select public.t2_m29_tasdiq_mjsh_v1($1, 1, $2, $3, $4, $5::uuid) r`, [actor, id, qaror, izoh, op]);
const bug = (db, actor, id, qaror, izoh = null, op = randomUUID()) =>
  r1(db, `select public.t2_m29_tasdiq_bugalter_v1($1, 1, $2, $3, $4, $5::uuid) r`, [actor, id, qaror, izoh, op]);
const throws = async (p, re) => { await assert.rejects(p, re); };
const MIX = (miqdor, norma) => [{ nomi: 'Mix 4 mm', birligi: 'kg', miqdor, norma, qatorlar: [{ qator_id: 2 }] }];
async function faolMjsh(db, kim = 12) { const t = await tayinla(db, 13, 1, kim); await qabul(db, kim, t.akt_id); return t; }

let ok = 0;
async function sinov(nom, fn) { const db = await nuevo(); try { await fn(db); ok++; console.log('OK ', nom); } finally { await db.close?.(); } }

await sinov('tayinlash: qoldiq surati bilan akt; qabul qilinmaguncha MJSh faol emas; idempotent', async (db) => {
  const op = randomUUID();
  const t = await tayinla(db, 13, 1, 12, op);
  assert.equal(t.ok, true); assert.equal(t.material_soni, 1); assert.equal(t.oldingi_mjsh_id, null);
  assert.deepEqual(await tayinla(db, 13, 1, 12, op), { ok: true, takror: true, mjsh_id: t.mjsh_id, akt_id: t.akt_id });
  assert.equal((await tayinla(db, 13, 1, 14, op)).code, 'OPERATION_ID_CONFLICT');
  const akt = (await q(db, `select qoldiq, holat from public.t2_sklad_mjsh_akt where id = $1`, [t.akt_id]))[0];
  assert.deepEqual(akt.qoldiq, [{ nomi: 'Mix 4 mm', birligi: 'kg', qoldiq: 50 }]); assert.equal(akt.holat, 'kutilmoqda');
  assert.equal((await q(db, `select count(*)::int n from public.t2_sklad_mjsh where holat = 'faol'`))[0].n, 0);
});

await sinov('ruxsat: tayinlash faqat accounting.approve; a\'zo bo\'lmagan shaxs MJSh bo\'lolmaydi; begona kompaniya obyekti rad', async (db) => {
  await throws(tayinla(db, 10, 1, 12), /PERMISSION_DENIED/);
  await throws(tayinla(db, 13, 1, 20), /NOT_MEMBER/);
  assert.equal((await tayinla(db, 13, 3, 12)).code, 'OBYEKT_BEGONA');
});

await sinov('qabul: faqat yangi MJSh; farq yoziladi, qoldiq o\'zgarmaydi; qabul qilingan akt o\'zgarmaydi', async (db) => {
  const t = await tayinla(db, 13, 1, 12);
  assert.equal((await qabul(db, 14, t.akt_id)).code, 'MJSH_EMAS');
  assert.equal((await qabul(db, 12, t.akt_id, [{ nomi: 'Mix 4 mm', birligi: 'kg', haqiqiy: -1 }])).code, 'FARQLAR_NOTOGRI');
  const op = randomUUID();
  const r = await qabul(db, 12, t.akt_id, [{ nomi: 'Mix 4 mm', birligi: 'kg', haqiqiy: 48, izoh: '2 kg yo\'q' }], op);
  assert.equal(r.ok, true); assert.equal(r.farq_soni, 1); assert.equal(r.farqlar[0].farq, -2);
  assert.equal((await qabul(db, 12, t.akt_id, [], op)).takror, true);
  assert.equal((await qabul(db, 12, t.akt_id)).code, 'AKT_QABUL_QILINGAN');
  assert.equal((await q(db, `select qoldiq::float8 q from public.t2_sklad_qoldiq where obyekt_id = 1`))[0].q, 50);
  assert.equal((await q(db, `select holat from public.t2_sklad_mjsh where id = $1`, [t.mjsh_id]))[0].holat, 'faol');
  await throws(db.exec(`update public.t2_sklad_mjsh_akt set izoh = 'x' where id = ${t.akt_id}`), /TASDIQLANGAN_OZGARMAYDI/);
});

await sinov('almashtirish: yangi MJSh qabul qilmaguncha eskisi javobgar; qabulda eskisi topshirildi; kutilgani qayta tayinlashda bekor', async (db) => {
  const a = await faolMjsh(db, 12);
  const b = await tayinla(db, 13, 1, 14);
  assert.equal(b.oldingi_mjsh_id, a.mjsh_id);
  assert.equal((await q(db, `select foydalanuvchi_id from public.t2_sklad_mjsh where holat = 'faol'`))[0].foydalanuvchi_id, 12);
  const c = await tayinla(db, 13, 1, 10);           // 14 ning kutilayotgan tayinlashi bekor bo'ladi
  assert.equal((await q(db, `select holat from public.t2_sklad_mjsh where id = $1`, [b.mjsh_id]))[0].holat, 'bekor');
  assert.equal((await qabul(db, 14, b.akt_id)).code, 'AKT_BEKOR');
  assert.equal((await qabul(db, 10, c.akt_id)).ok, true);
  assert.deepEqual((await q(db, `select foydalanuvchi_id f, holat from public.t2_sklad_mjsh order by id`)).map((x) => [x.f, x.holat]),
    [[12, 'topshirildi'], [14, 'bekor'], [10, 'faol']]);
  assert.equal((await tayinla(db, 13, 1, 10)).code, 'MJSH_ALLAQACHON');
});

await sinov('kirim tasdig\'i: faqat faol MJSh, faqat obyekt prixodi, bir marta; farq saqlanadi', async (db) => {
  const kirim = (actor, id, haqiqiy, op = randomUUID()) =>
    r1(db, `select public.t2_sklad_mjsh_kirim_tasdiq_v1($1, 1, $2, $3, null, $4::uuid) r`, [actor, id, haqiqiy, op]);
  assert.equal((await kirim(12, 2, 30)).code, 'MJSH_YOQ');
  await faolMjsh(db, 12);
  assert.equal((await kirim(14, 2, 30)).code, 'MJSH_EMAS');
  assert.equal((await kirim(12, 3, 30)).code, 'KIRIM_TOPILMADI');   // markaziy rasxod
  const op = randomUUID();
  const r = await kirim(12, 2, 29.5, op);
  assert.equal(r.ok, true); assert.equal(r.farq, -0.5);
  assert.equal((await kirim(12, 2, 29.5, op)).takror, true);
  assert.equal((await kirim(12, 2, 30)).code, 'KIRIM_TASDIQLANGAN');
});

await sinov('spisaniya: to\'liq zanjir prorab -> PTO -> MJSh (bajar_v2) -> bugalter; qabul qilingani o\'zgarmaydi', async (db) => {
  await faolMjsh(db, 12);
  const t = await yarat(db, MIX(12, 15));
  assert.equal(t.ok, true); assert.deepEqual(t.norma_ortiq, []);
  assert.equal((await pto(db, 10, t.tasdiq_id, 'tasdiq')).code, 'OZI_TEKSHIRMAYDI');
  assert.equal((await mjsh(db, 12, t.tasdiq_id, 'tasdiq')).code, 'HOLAT_NOTOGRI');
  assert.equal((await pto(db, 11, t.tasdiq_id, 'tasdiq')).holat, 'mjsh_kutmoqda');
  assert.equal((await mjsh(db, 14, t.tasdiq_id, 'tasdiq')).code, 'MJSH_EMAS');
  const m = await mjsh(db, 12, t.tasdiq_id, 'tasdiq');
  assert.equal(m.holat, 'bugalter_kutmoqda'); assert.ok(m.m29_hujjat_id > 0); assert.equal(m.bog_soni, 1);
  assert.equal((await q(db, `select qoldiq::float8 q from public.t2_sklad_qoldiq where obyekt_id = 1`))[0].q, 38);
  const h = (await q(db, `select bajardi from public.t2_m29_hujjat where id = $1`, [m.m29_hujjat_id]))[0];
  assert.equal(Number(h.bajardi), 10);  // chiqim tuzuvchi nomidan; MJSh imzosi tasdiq yozuvida
  await throws(bug(db, 10, t.tasdiq_id, 'qabul'), /PERMISSION_DENIED/);
  const b = await bug(db, 13, t.tasdiq_id, 'qabul');
  assert.equal(b.holat, 'qabul_qilindi');
  await throws(db.exec(`update public.t2_m29_tasdiq set rad_sabab = 'x' where id = ${t.tasdiq_id}`), /TASDIQLANGAN_OZGARMAYDI/);
  const audit = (await q(db, `select amal from public.t2_audit_stub where amal like 'm29_tasdiq%' order by 1`)).map((x) => x.amal);
  assert.deepEqual(audit, ['m29_tasdiq_bugalter', 'm29_tasdiq_mjsh', 'm29_tasdiq_pto', 'm29_tasdiq_yarat']);
});

await sinov('PTO: norma oshgan yoki noma\'lum (NULL != 0) materialga sabab majburiy; rad sabab bilan', async (db) => {
  const t = await yarat(db, [...MIX(20, 15), { nomi: 'Sim', birligi: 'kg', miqdor: 1 }]);
  assert.deepEqual(t.norma_ortiq.map((x) => [x.nomi, x.sabab]), [['Mix 4 mm', 'norma_oshgan'], ['Sim', 'norma_nomalum']]);
  const r = await pto(db, 11, t.tasdiq_id, 'tasdiq', [{ nomi: 'Mix 4 mm', birligi: 'kg', sabab: 'Opalubka qayta yig\'ildi' }]);
  assert.equal(r.code, 'NORMA_SABAB_KERAK'); assert.deepEqual(r.materiallar, [{ nomi: 'Sim', birligi: 'kg' }]);
  assert.equal((await pto(db, 11, t.tasdiq_id, 'rad')).code, 'SABAB_KERAK');
  const ok2 = await pto(db, 11, t.tasdiq_id, 'tasdiq', [{ nomi: 'Mix 4 mm', birligi: 'kg', sabab: 'Opalubka qayta yig\'ildi' },
    { nomi: 'Sim', birligi: 'kg', sabab: 'Bog\'lash uchun, smetada yo\'q' }]);
  assert.equal(ok2.holat, 'mjsh_kutmoqda');
  const s = (await q(db, `select pto_sabablar from public.t2_m29_tasdiq where id = $1`, [t.tasdiq_id]))[0].pto_sabablar;
  assert.equal(s.length, 2);
});

await sinov('tuzish: begona qator, noto\'g\'ri miqdor, bajarilgan davr va ochiq spisaniya rad; idempotent', async (db) => {
  assert.equal((await yarat(db, [{ nomi: 'Mix 4 mm', birligi: 'kg', miqdor: 1, qatorlar: [{ qator_id: 3 }] }])).code, 'QATORLAR_NOTOGRI');
  assert.equal((await yarat(db, [{ nomi: 'Mix 4 mm', birligi: 'kg', miqdor: 0 }])).code, 'QATORLAR_NOTOGRI');
  const op = randomUUID();
  const t = await yarat(db, MIX(5, 10), op);
  assert.equal((await yarat(db, MIX(5, 10), op)).takror, true);
  assert.equal((await yarat(db, MIX(5, 10))).code, 'TASDIQ_OCHIQ');
  await throws(yarat(db, MIX(5, 10), randomUUID(), 12), /PERMISSION_DENIED/);
  assert.ok(t.tasdiq_id);
});

await sinov('MJSh rad va qoldiq yetmasa: ombor o\'zgarmaydi, holat saqlanadi; bugalter rad -> bekor kerak', async (db) => {
  await faolMjsh(db, 12);
  const t = await yarat(db, MIX(500, 600));
  await pto(db, 11, t.tasdiq_id, 'tasdiq');
  const yetmaydi = await mjsh(db, 12, t.tasdiq_id, 'tasdiq');
  assert.equal(yetmaydi.code, 'CHIQIM_YOZILMADI'); assert.equal(yetmaydi.sabab.code, 'QOLDIQ_YETMAYDI');
  assert.equal((await q(db, `select holat from public.t2_m29_tasdiq where id = $1`, [t.tasdiq_id]))[0].holat, 'mjsh_kutmoqda');
  assert.equal((await mjsh(db, 12, t.tasdiq_id, 'rad', 'Hajm noto\'g\'ri')).holat, 'rad_etildi');
  const t2 = await yarat(db, MIX(10, 10));
  await pto(db, 11, t2.tasdiq_id, 'tasdiq'); await mjsh(db, 12, t2.tasdiq_id, 'tasdiq');
  assert.equal((await bug(db, 13, t2.tasdiq_id, 'rad')).code, 'SABAB_KERAK');
  const b = await bug(db, 13, t2.tasdiq_id, 'rad', 'Hujjat to\'liq emas');
  assert.equal(b.holat, 'bugalter_rad'); assert.equal(b.bekor_kerak, true);
  assert.equal((await q(db, `select qoldiq::float8 q from public.t2_sklad_qoldiq where obyekt_id = 1`))[0].q, 40);
});

await sinov('navbat: har kim faqat o\'z ishini ko\'radi', async (db) => {
  await faolMjsh(db, 12);
  const t = await yarat(db, MIX(5, 10));
  const nav = (a) => r1(db, `select public.t2_sklad_navbatim_v1($1, 1) r`, [a]);
  assert.equal((await nav(11)).pto_kutmoqda.length, 1);
  assert.equal((await nav(10)).pto_kutmoqda.length, 0);      // o'zi tuzganini o'zi tekshirmaydi
  await pto(db, 11, t.tasdiq_id, 'tasdiq');
  assert.equal((await nav(12)).mjsh_kutmoqda.length, 1);
  assert.equal((await nav(14)).mjsh_kutmoqda.length, 0);
  assert.equal((await nav(12)).balans[0].material_soni, 1);
  await mjsh(db, 12, t.tasdiq_id, 'tasdiq');
  assert.equal((await nav(13)).bugalter_kutmoqda.length, 1);
  assert.equal((await nav(11)).bugalter_kutmoqda.length, 0);
  const b = await tayinla(db, 13, 2, 14);
  assert.equal((await nav(14)).aktlar[0].akt_id, b.akt_id);
});

await sinov('partiya izi: chiqim -> kirim (FIFO, belgilangan) -> markaziy ombor -> yetkazuvchi / buyurtma -> zayavka; smeta qatori', async (db) => {
  await faolMjsh(db, 12);
  await r1(db, `select public.t2_sklad_mjsh_kirim_tasdiq_v1(12, 1, 2, 30, null, $1::uuid) r`, [randomUUID()]);
  const t = await yarat(db, MIX(35, 40));
  await pto(db, 11, t.tasdiq_id, 'tasdiq'); await mjsh(db, 12, t.tasdiq_id, 'tasdiq'); await bug(db, 13, t.tasdiq_id, 'qabul');
  const roy = await r1(db, `select public.t2_sklad_partiya_izi_v1(11, 1, 1, null) r`);
  assert.deepEqual(roy.materiallar, [{ nomi: 'Mix 4 mm', birligi: 'kg', kirim: 50, chiqim: 35, kirim_soni: 2, chiqim_soni: 1, variantlar: null }]);
  const iz = await r1(db, `select public.t2_sklad_partiya_izi_v1(11, 1, 1, 'Mix 4 mm') r`);
  assert.equal(iz.usul, 'fifo');
  const [k1, k2] = iz.kirimlar;
  assert.equal(k1.markaziy_sklad_id, 5); assert.equal(k1.markaz_kirimlar[0].postavshik, 'Metiz MChJ');
  assert.equal(k1.qabul.haqiqiy, 30); assert.equal(k1.qolgan, 0);
  assert.equal(k2.zayavka_id, 77); assert.equal(k2.postavshik, 'Temir savdo'); assert.equal(k2.qolgan, 15); assert.equal(k2.qabul, null);
  const [c] = iz.chiqimlar;
  assert.deepEqual(c.partiyalar, [{ kirim_id: 2, miqdor: 30 }, { kirim_id: 4, miqdor: 5 }]);
  assert.equal(c.aniq, false); assert.equal(c.kirimsiz, 0);
  assert.equal(c.smeta[0].ish_nom, 'Rigel opalubkasi');
  assert.equal(c.spisaniya.holat, 'qabul_qilindi'); assert.equal(c.spisaniya.mjsh_kim, 12); assert.equal(c.spisaniya.pto_kim, 11);
  await throws(r1(db, `select public.t2_sklad_partiya_izi_v1(13, 2, 1, null) r`), /NOT_MEMBER/);
});

await sinov('partiya izi: nom variantlari ostatka kabi bitta material (tasdiqlangan alias), kirim va chiqim bog\'lanadi', async (db) => {
  await db.exec(`
    insert into public.t2_material_alias(alias_nom, kanonik_nom_key, kompaniya_id) values ('ПЭ труба Д25', 'Полиэтилен труба ф25', 1);
    insert into public.t2_sklad_harakat(kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, manba, postavshik) values
      (1, 1, 'prixod', '2026-12-02', 'ПЭ труба Д25', 'm', 100, 'buyurtma_qabul', 'Plast MChJ'),
      (1, 1, 'rasxod', '2026-12-06', 'Полиэтилен труба ф25', 'm', 40, 'm29_chiqim', null);`);
  const roy = await r1(db, `select public.t2_sklad_partiya_izi_v1(11, 1, 1, null) r`);
  const truba = roy.materiallar.filter((m) => m.birligi === 'm');
  assert.equal(truba.length, 1);
  assert.equal(truba[0].kirim, 100); assert.equal(truba[0].chiqim, 40);
  assert.deepEqual([...truba[0].variantlar].sort(), ['Полиэтилен труба ф25', 'ПЭ труба Д25'].sort());
  const iz = await r1(db, `select public.t2_sklad_partiya_izi_v1(11, 1, 1, $1) r`, [truba[0].nomi]);
  assert.equal(iz.kirimlar.length, 1); assert.equal(iz.kirimlar[0].postavshik, 'Plast MChJ'); assert.equal(iz.kirimlar[0].qolgan, 60);
  assert.equal(iz.chiqimlar.length, 1); assert.equal(iz.chiqimlar[0].nomi, 'Полиэтилен труба ф25');
  assert.deepEqual(iz.chiqimlar[0].partiyalar, [{ kirim_id: iz.kirimlar[0].harakat_id, miqdor: 40 }]);
  // Mix boshqa material bo'lib qoladi.
  const mix = await r1(db, `select public.t2_sklad_partiya_izi_v1(11, 1, 1, 'Mix 4 mm') r`);
  assert.equal(mix.kirimlar.length, 2); assert.deepEqual(mix.variantlar, ['Mix 4 mm']);
});

await sinov('obyekt holati: MJSh, ochiq spisaniya qatorlari, tasdiqlanmagan kirimlar ro\'yxati; ruxsatsiz rad', async (db) => {
  const h0 = await r1(db, `select public.t2_sklad_mjsh_holat_v1(13, 1, 1) r`);
  assert.equal(h0.mjsh, null); assert.equal(h0.kutilmoqda, null); assert.equal(h0.tasdiqlanmagan_kirim, 2);
  assert.deepEqual(h0.kirimlar.map((k) => k.sklad_harakat_id), [4, 2]);
  const t0 = await tayinla(db, 13, 1, 12);
  const h1 = await r1(db, `select public.t2_sklad_mjsh_holat_v1(12, 1, 1) r`);
  assert.equal(h1.kutilmoqda.men, true); assert.equal(h1.kutilmoqda.akt_id, t0.akt_id);
  assert.deepEqual(h1.aktlar[0].qoldiq, [{ nomi: 'Mix 4 mm', birligi: 'kg', qoldiq: 50 }]);
  await qabul(db, 12, t0.akt_id);
  await r1(db, `select public.t2_sklad_mjsh_kirim_tasdiq_v1(12, 1, 2, 30, null, $1::uuid) r`, [randomUUID()]);
  const t = await yarat(db, MIX(5, 10));
  const h2 = await r1(db, `select public.t2_sklad_mjsh_holat_v1(10, 1, 1) r`);
  assert.equal(h2.mjsh.men, false); assert.equal(h2.mjsh.ism, 'Omborchi'); assert.equal(h2.aktlar[0].qoldiq, null);
  assert.equal(h2.spisaniyalar[0].id, t.tasdiq_id); assert.equal(h2.spisaniyalar[0].men_tuzdim, true);
  assert.equal(h2.spisaniyalar[0].qatorlar[0].nomi, 'Mix 4 mm');
  assert.equal(h2.tasdiqlanmagan_kirim, 1); assert.deepEqual(h2.kirimlar.map((k) => k.sklad_harakat_id), [4]);
  await pto(db, 11, t.tasdiq_id, 'rad', [], 'Qayta hisoblang');
  assert.equal((await r1(db, `select public.t2_sklad_mjsh_holat_v1(10, 1, 1) r`)).spisaniyalar[0].qatorlar, null);
  assert.equal((await r1(db, `select public.t2_sklad_mjsh_holat_v1(13, 1, 3) r`)).code, 'OBYEKT_BEGONA');
  await throws(r1(db, `select public.t2_sklad_mjsh_holat_v1(20, 1, 1) r`), /NOT_MEMBER/);
});

await sinov('rollback: 2-bosqich obyektlari olib tashlanadi, M-29 v1/v2 va ombor yozuvlari qoladi', async (db) => {
  await faolMjsh(db, 12);
  const t = await yarat(db, MIX(5, 10));
  await pto(db, 11, t.tasdiq_id, 'tasdiq'); await mjsh(db, 12, t.tasdiq_id, 'tasdiq');
  await db.exec(await sql(`../migrations/${MIG[2]}.rollback.sql`));
  const qoldi = await q(db, `select to_regclass('public.t2_m29_tasdiq') is null a, to_regclass('public.t2_sklad_mjsh') is null b,
    to_regprocedure('public.t2_m29_bajar_v2(bigint,bigint,bigint,text,jsonb,uuid,boolean,boolean)') is not null c,
    (select count(*)::int from public.t2_m29_hujjat where holat = 'bajarildi') d`);
  assert.deepEqual(qoldi[0], { a: true, b: true, c: true, d: 1 });
});

console.log(`\nsklad-mjsh-spisaniya: ${ok} ta sinov o'tdi`);
