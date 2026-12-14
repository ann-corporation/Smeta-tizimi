// T2-IMZO-ZANJIR-V1 — 20270212004910_t2_imzo_zanjir_v1 pglite qabul testi (sintetik ma'lumot, prodga TEGMAYDI). HAQIQIY migratsiya yuklanadi.
// Isbot: (1) shartnoma/bitim imzo holat mashinasi + imzolangan hujjat pul/shartlari o'zgarmasligi; backfill (kompaniya 17 tegilmaydi);
//        (2) F-2 tasdiqlash/bekor _v1 (tekshirilgan actor, f2.approve/f2.cancel), maker-checker, eski funksiya o'rami;
//        (3) tasdiqlandi / rad / bekor bildirishnomasi (yaratuvchiga + qarshi tomonga).
// FIKSTURA (chegaradagi tashqi tizim): a'zolik, ruxsat matritsasi (t2_permission_allowed_v2 / t2_require_permission_v2), audit; t2_outbox_yoz — haqiqiy ta'rif.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/imzo-zanjir-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { jadvalDDL, songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const MIG = '../migrations/20270212004910_t2_imzo_zanjir_v1';
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p = []) => (await q(s, p))[0];
const OP = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const rejects = async (s, p, re) => { await db.exec('savepoint x'); await assert.rejects(() => db.query(s, p), re); await db.exec('rollback to savepoint x'); };
const shImzo = async (a, k, sh, amal, op) => (await one('select public.t2_shartnoma_imzo_v1($1,$2,$3,$4,$5::uuid) r', [a, k, sh, amal, op])).r;
const btImzo = async (a, b, amal, usul, op) => (await one('select public.t2_bitim_imzo_v1($1,$2,$3,$4,$5::uuid) r', [a, b, amal, usul, op])).r;
const tasdiq = async (akt, a, op = null) => (await one('select public.t2_akt_tasdiqlash_v1($1,$2,null,$3::uuid) r', [akt, a, op])).r;
const bekor = async (akt, a, sabab = 'xato') => (await one('select public.t2_akt_bekor_v1($1,$2,$3,null) r', [akt, a, sabab])).r;
const outbox = (mavzu, id) => q('select * from public.t2_outbox where mavzu = $1 and entity_id = $2 order by id', [mavzu, id]);

await db.exec(`begin;
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya (id bigint primary key, nom text);
  create table public.t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text not null default 'faol');
  -- ruxsat matritsasi fikturasi: (foydalanuvchi, permission)
  create table public.fx_perm (foydalanuvchi_id bigint, perm text);
  create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns text language plpgsql as $f$
    declare v text; begin select rol into v from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and holat = 'faol';
      if v is null then raise exception 'AZO_EMAS' using errcode = '42501'; end if; return v; end $f$;
  create function public.t2_permission_allowed_v2(p_k bigint, p_a bigint, p_p text) returns boolean language sql as $f$
    select exists (select 1 from public.t2_azolik z join public.fx_perm x on x.foydalanuvchi_id = z.foydalanuvchi_id
                    where z.kompaniya_id = p_k and z.foydalanuvchi_id = p_a and z.holat = 'faol' and x.perm = p_p) $f$;
  create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language plpgsql as $f$
    begin if not public.t2_permission_allowed_v2(p_k, p_a, p_p) then raise exception 'PERMISSION_DENIED %', p_p using errcode = '42501'; end if; end $f$;
  create table public.audit_chaqiruv (k bigint, amal text, matn text, kim text);
  create function public.t2_audit_yoz(p_k bigint, p_amal text, p_tur text, p_id bigint, p_matn text, p_kim text, p_x text) returns void language sql as $f$
    insert into public.audit_chaqiruv values (p_k, p_amal, p_matn, p_kim) $f$;
  -- jonli sxemadagi kabi (prod): holat cheklovi eski; imzo ustunlari YO'Q (migratsiya qo'shadi)
  create table public.t2_shartnoma (id bigint generated always as identity primary key, kompaniya_id bigint not null references public.t2_kompaniya(id),
    raqam text not null, nom text, taraf text, summa_bez_nds numeric, nds numeric, jami_nds_bilan numeric, holat text not null default 'faol',
    chel_stavka numeric, izoh text, versiya integer not null default 1, yaratildi timestamptz default now(), yangilandi timestamptz default now(), kim text,
    loyiha_id bigint, zakazchik_kompaniya_id bigint, zakazchik_inn text, sana date, predmet text, retention_foiz numeric, retention_baza text,
    avans_zachet_foiz numeric, kafolat_oy integer,
    constraint t2_shartnoma_holat_check check (holat in ('faol','yopilgan','bekor')));
  create table public.t2_shartnoma_bog (id bigint generated always as identity primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_bitim (id bigint generated always as identity primary key, turi text not null, egasi_kompaniya_id bigint not null,
    ota_bitim_id bigint, manba_jadval text not null, manba_id bigint not null, holat text not null default 'faol', yaratdi_actor_id bigint, operation_id uuid,
    yaratildi timestamptz not null default now(), constraint t2_bitim_holat_check check (holat in ('faol','yopilgan','bekor')), check (ota_bitim_id is distinct from id));
  create table public.t2_bitim_tomon (id bigint generated always as identity primary key, bitim_id bigint not null references public.t2_bitim(id), rol text, kompaniya_id bigint);
  create table public.t2_akt (id bigint generated always as identity primary key, obyekt_id bigint, kompaniya_id bigint, tur text, raqam text, oy date,
    hujjat_jami numeric, holat text, izoh text, versiya integer not null default 1, operation_id uuid, kim text, shartnoma_id bigint,
    lifecycle_status text, lifecycle_reason text, lifecycle_updated_at timestamptz);
  create table public.t2_akt_holat_tarix (id bigint generated always as identity primary key, akt_id bigint, from_status text, to_status text, actor_id bigint);
  create table public.t2_akt_qator (id bigint generated always as identity primary key, akt_id bigint, qator_id bigint, summa numeric);
  create table public.t2_qator_holat (id bigint primary key, obyekt_id bigint, nom text, fakt_hajm numeric, f2_hajm numeric, smeta_hajm numeric);`);
await db.exec(jadvalDDL('t2_onboarding_command_log')[0].sql);
await db.exec(jadvalDDL('t2_outbox')[0].sql);
await db.exec(songiTarif('t2_outbox_yoz', 11).sql);

// ── Migratsiyadan OLDINGI ma'lumot (prod ko'rinishi): faol shartnoma/bitim; kompaniya 17 va bekor qator ──
await db.exec(`insert into public.t2_kompaniya values (1,'GC'),(2,'Zakazchik'),(3,'Yakka'),(17,'Platforma');
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (7,1,'boss'),(8,1,'pto'),(9,1,'usta'),(10,2,'boss'),(11,3,'boss');
  insert into public.fx_perm values (7,'f2.approve'),(7,'f2.cancel'),(8,'f2.approve'),(8,'f2.cancel'),(11,'f2.approve');
  insert into public.t2_shartnoma (kompaniya_id, raqam, summa_bez_nds, jami_nds_bilan, holat, zakazchik_kompaniya_id) values
    (1,'A-10',1000.5,1120.56,'faol',2),(17,'P-17',700,784,'faol',null),(1,'B-12',50,56,'bekor',null);
  insert into public.t2_shartnoma_bog (shartnoma_id, obyekt_id) values (1, 5);
  insert into public.t2_bitim (turi, egasi_kompaniya_id, manba_jadval, manba_id, holat) values ('pudrat',1,'t2_shartnoma',1,'faol'),('pudrat',17,'t2_shartnoma',2,'faol');`);

await db.exec((await sql(MIG + '.sql')).replace(/^begin;\s*/m, '').replace(/^commit;\s*$/m, ''));
await db.exec((await sql(MIG + '.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*$/m, '').replace(/assert not has_function_privilege\([^;]*;/g, ''));
ok('migratsiya + acceptance (anon/authenticated tekshiruvi pglite rolsiz o\'tkazildi)');

// ── 1. Backfill ──
let sh = await q('select id, holat, imzo_usul, imzo_vaqti is not null as imzo from public.t2_shartnoma order by id');
assert.deepEqual(sh.map((r) => [r.imzo_usul, r.imzo]), [['migratsiya', true], [null, false], [null, false]]);
assert.equal((await q('select imzo_usul from public.t2_bitim order by id')).map((r) => r.imzo_usul).join(), 'migratsiya,');
ok('backfill: faol -> imzolangan (migratsiya); kompaniya 17 va bekor tegilmadi');

// ── 2. Eski (migratsiya) imzolangan: joriy ish jarayoni BLOKLANMAYDI, lekin audit yoziladi ──
await db.exec('update public.t2_shartnoma set jami_nds_bilan = 1200.00 where id = 1');
assert.equal((await one('select jami_nds_bilan::text v from public.t2_shartnoma where id = 1')).v, '1200.00');
assert.equal(Number((await one("select count(*) c from public.audit_chaqiruv where amal = 'imzolangan_ozgardi'")).c), 1);
ok('migratsiya qatori o\'zgardi -> ruxsat + audit (joriy jarayon buzilmaydi)');

// ── 3. Yangi shartnoma: qoralama -> imzolashda -> imzolangan -> faol ──
await db.exec(`insert into public.t2_shartnoma (kompaniya_id, raqam, summa_bez_nds, nds, jami_nds_bilan, holat, zakazchik_kompaniya_id, retention_foiz, kafolat_oy)
  values (1,'N-100',500,60,560,'qoralama',2,5,null)`);
const NS = (await one("select id from public.t2_shartnoma where raqam = 'N-100'")).id;
await db.exec(`update public.t2_shartnoma set summa_bez_nds = 520 where id = ${NS}`);
ok('qoralamada summa erkin o\'zgaradi');
assert.equal((await shImzo(9, 1, NS, 'yubor', OP(1))).code, 'WRITE_ROLE_REQUIRED');
await rejects('select public.t2_shartnoma_imzo_v1(99,1,$1,$2,$3::uuid)', [NS, 'yubor', OP(2)], /AZO_EMAS/);
assert.equal((await shImzo(7, 1, NS, 'imzola', OP(3))).code, 'HOLAT_NOTOGRI');
let r = await shImzo(7, 1, NS, 'yubor', OP(4)); assert.equal(r.holat, 'imzolashda');
assert.deepEqual(await shImzo(7, 1, NS, 'yubor', OP(4)), r);
ok('yubor idempotent; usta/begona rad etiladi; noto\'g\'ri tartib HOLAT_NOTOGRI');
r = await shImzo(7, 1, NS, 'imzola', OP(5));
assert.equal(r.holat, 'imzolangan'); assert.equal(r.imzo_usul, 'hisob');
let row = await one('select imzoladi_actor, imzo_vaqti is not null as v from public.t2_shartnoma where id = $1', [NS]);
assert.equal(String(row.imzoladi_actor), '7'); assert.equal(row.v, true);
ok('imzola: imzoladi_actor=7, imzo_usul=hisob');

// imzolangan: pul va shartlar o'zgarmaydi
for (const upd of ['summa_bez_nds = 1', 'nds = 0', "jami_nds_bilan = 1", "raqam = 'X'", 'retention_foiz = 7', 'zakazchik_kompaniya_id = 3', "sana = '2027-01-01'"]) {
  if (upd.startsWith('sana')) { await db.exec(`update public.t2_shartnoma set sana = '2027-01-01' where id = ${NS}`); continue; } // sana NULL edi -> to'ldirish mumkin
  await rejects(`update public.t2_shartnoma set ${upd} where id = ${NS}`, [], /IMZOLANGAN_HUJJAT/);
}
ok('imzolangan: summa/nds/jami/raqam/shart/tomon o\'zgarmaydi (IMZOLANGAN_HUJJAT)');
await db.exec(`update public.t2_shartnoma set kafolat_oy = 24 where id = ${NS}`); // NULL (noma'lum) -> to'ldirish
await rejects(`update public.t2_shartnoma set kafolat_oy = 12 where id = ${NS}`, [], /IMZOLANGAN_HUJJAT/);
await db.exec(`update public.t2_shartnoma set nom = 'Yangi nom', izoh = 'eslatma' where id = ${NS}`);
await db.exec(`update public.t2_shartnoma set summa_bez_nds = 520, jami_nds_bilan = 560 where id = ${NS}`); // bir xil qiymat — o'zgarish emas
ok('NULL -> qiymat to\'ldirish va pulsiz maydonlar (nom/izoh) mumkin; bir xil qiymat o\'zgarish emas');
await rejects(`update public.t2_shartnoma set holat = 'qoralama' where id = ${NS}`, [], /IMZO_ORQAGA_YOQ/);
await rejects(`update public.t2_shartnoma set imzo_vaqti = null, imzo_usul = null where id = ${NS}`, [], /IMZO_IZI_OZGARMAYDI/);
await rejects(`update public.t2_shartnoma set imzoladi_actor = 8 where id = ${NS}`, [], /IMZO_IZI_OZGARMAYDI/);
await rejects("update public.t2_shartnoma set holat = 'imzolangan', imzo_vaqti = now(), imzo_usul = 'hisob' where id = 3", [], /IMZO_FAQAT_RPC/);
await rejects("insert into public.t2_shartnoma (kompaniya_id, raqam, holat, imzo_vaqti, imzo_usul) values (1,'FORGE','imzolangan', now(), 'hisob')", [], /IMZO_FAQAT_RPC/);
ok('imzo izi o\'zgarmaydi/orqaga qaytmaydi; imzoni RPC dan boshqa yo\'l bilan qo\'yib bo\'lmaydi');
assert.equal((await shImzo(7, 1, NS, 'faollashtir', OP(6))).holat, 'faol');
await db.exec(`update public.t2_shartnoma set holat = 'yopilgan' where id = ${NS}`);
await rejects(`update public.t2_shartnoma set summa_bez_nds = 9 where id = ${NS}`, [], /IMZOLANGAN_HUJJAT/);
ok('faol -> yopilgan ishlaydi, pul baribir muzlagan');
// Qo'shimcha kelishuv (DS) yo'li: asl qator o'zgarmaydi, DS alohida jadvalda
await db.exec('create table public.t2_shartnoma_ds (id bigint generated always as identity primary key, shartnoma_id bigint, raqam text, jami_nds_bilan numeric)');
await db.exec(`insert into public.t2_shartnoma_ds (shartnoma_id, raqam, jami_nds_bilan) values (${NS}, 'DS-1', 100)`);
assert.equal((await one('select jami_nds_bilan::text v from public.t2_shartnoma where id = $1', [NS])).v, '560');
ok('DS qatori asl shartnomaga tegmaydi (o\'zgarish faqat qo\'shimcha kelishuv orqali)');

// ── 4. Bitim ──
await db.exec(`insert into public.t2_bitim (turi, egasi_kompaniya_id, manba_jadval, manba_id, holat) values ('pudrat',1,'t2_shartnoma',${NS},'qoralama')`);
const BT = (await one('select max(id) id from public.t2_bitim')).id;
await db.exec(`insert into public.t2_bitim_tomon (bitim_id, rol, kompaniya_id) values (${BT}, 'buyurtmachi', 2)`);
assert.equal((await btImzo(7, BT, 'imzola', 'hisob', OP(10))).code, 'HOLAT_NOTOGRI');
assert.equal((await btImzo(null, BT, 'yubor', 'hisob', OP(11))).code, 'ACTOR_REQUIRED');
assert.equal((await btImzo(9, BT, 'yubor', 'hisob', OP(12))).code, 'WRITE_ROLE_REQUIRED');
assert.equal((await btImzo(7, BT, 'yubor', 'hisob', OP(13))).holat, 'imzolashda');
assert.equal((await btImzo(7, BT, 'imzola', 'havola', OP(14))).code, 'HAVOLA_FAQAT_IMZO'); // havola + actor
assert.equal((await btImzo(null, BT, 'faollashtir', 'havola', OP(15))).code, 'HAVOLA_FAQAT_IMZO');
r = await btImzo(null, BT, 'imzola', 'havola', OP(16));
assert.equal(r.holat, 'imzolangan'); assert.equal(r.imzo_usul, 'havola'); assert.equal(r.tasdiqlangan, false);
row = await one('select imzoladi_actor, imzo_usul from public.t2_bitim where id = $1', [BT]);
assert.equal(row.imzoladi_actor, null); assert.equal(row.imzo_usul, 'havola');
ok('bitim: mehmon imzosi usul=havola, tasdiqlangan=false, actor yo\'q; havola faqat imzolash uchun');
await rejects(`update public.t2_bitim set manba_id = 999 where id = ${BT}`, [], /IMZOLANGAN_HUJJAT/);
await rejects(`update public.t2_bitim set turi = 'subpudrat' where id = ${BT}`, [], /IMZOLANGAN_HUJJAT/);
await db.exec(`update public.t2_bitim set ota_bitim_id = 1 where id = ${BT}`); // NULL -> to'ldirish (asl bitimga bog'lash)
await db.exec(`insert into public.t2_bitim (turi, egasi_kompaniya_id, manba_jadval, manba_id, ota_bitim_id, holat) values ('pudrat',1,'t2_shartnoma',${NS},${BT},'qoralama')`);
assert.equal((await btImzo(10, BT, 'faollashtir', 'hisob', OP(17))).holat, 'faol'); // 2-tomon (tomon kompaniyasi a'zosi) ham boshqaradi
ok('imzolangan bitim shartlari muzlagan; qo\'shimcha kelishuv = ota_bitim_id bilan bog\'langan yangi bitim');

// ── 5. F-2: tasdiqlash _v1, maker-checker, o'ram ──
const aktYarat = async (komp, kim, sh = 1, holat = 'qoralama') => {
  const id = (await one(`insert into public.t2_akt (kompaniya_id, obyekt_id, tur, raqam, holat, kim, shartnoma_id, lifecycle_status)
    values ($1::bigint, 5, 'f2', 'F-' || $1::text, $3, $2, $4, 'draft') returning id`, [komp, 'actor:' + kim, holat, sh])).id;
  await db.exec(`insert into public.t2_akt_holat_tarix (akt_id, to_status, actor_id) values (${id}, 'draft', ${kim})`);
  return id;
};
const A1 = await aktYarat(1, 7);
let t = await tasdiq(A1, 7, OP(20)); assert.equal(t.code, 'MAKER_CHECKER');
assert.equal((await one('select holat from public.t2_akt where id = $1', [A1])).holat, 'qoralama');
await rejects('select public.t2_akt_tasdiqlash_v1($1,9,null,null)', [A1], /PERMISSION_DENIED/);
await rejects('select public.t2_akt_tasdiqlash_v1($1,10,null,null)', [A1], /AZO_EMAS|PERMISSION_DENIED/);
ok('maker-checker: yaratuvchi o\'zi tasdiqlamaydi (2 tasdiqlovchi bor); f2.approve siz va begona actor rad');
t = await tasdiq(A1, 8, OP(21)); assert.equal(t.ok, true); assert.equal(t.holat, 'tasdiqlangan');
let ob = await outbox('akt.tasdiqlandi', A1);
assert.equal(ob.length, 1);
assert.deepEqual(ob[0].foydalanuvchi_idlar.map(String), ['7']); assert.deepEqual(ob[0].qabul_kompaniya_idlar.map(String), ['2']);
assert.equal(String(ob[0].actor_id), '8');
t = await tasdiq(A1, 8, OP(22)); assert.equal(t.takror, true);
assert.equal((await outbox('akt.tasdiqlandi', A1)).length, 1);
ok('tasdiqlandi -> yaratuvchi (7) + qarshi tomon (kompaniya 2); takror yangi xabar yaratmaydi');

// Yakka tasdiqlovchi kompaniya (faqat 1 ta f2.approve): o'z F-2 sini tasdiqlaydi
await db.exec("insert into public.t2_shartnoma (kompaniya_id, raqam, holat) values (3,'Y-1','faol')");
const A3 = await aktYarat(3, 11, (await one("select id from public.t2_shartnoma where raqam='Y-1'")).id);
assert.equal((await tasdiq(A3, 11, OP(23))).ok, true);
ok('kompaniyada bitta f2.approve a\'zosi bo\'lsa — o\'z F-2 sini tasdiqlay oladi');

// Bekor
const A2 = await aktYarat(1, 7);
await rejects('select public.t2_akt_bekor_v1($1,9,$2,null)', [A2, 'x'], /PERMISSION_DENIED/);
let b = await bekor(A2, 8, 'noto\'g\'ri hajm'); assert.equal(b.holat, 'bekor');
ob = await outbox('akt.bekor_qilindi', A2); assert.equal(ob.length, 1);
assert.deepEqual(ob[0].foydalanuvchi_idlar.map(String), ['7']); assert.deepEqual(ob[0].qabul_kompaniya_idlar.map(String), ['2']);
const A6 = await aktYarat(1, 7);
const b1 = (await one('select public.t2_akt_bekor_v1($1,8,$2,null,$3::uuid) r', [A6, 'x', OP(30)])).r;
const b2 = (await one('select public.t2_akt_bekor_v1($1,8,$2,null,$3::uuid) r', [A6, 'x', OP(30)])).r;
assert.deepEqual(b1, b2); assert.equal((await outbox('akt.bekor_qilindi', A6)).length, 1);
ok('bekor _v1: f2.cancel talab, bildirishnoma yaratuvchi + qarshi tomon; operation_id takrori bir xil natija');

// Rad (lifecycle yo'li — bitta AFTER trigger barcha yo'llarni qamraydi)
const A4 = await aktYarat(1, 7);
await db.exec(`update public.t2_akt set lifecycle_status = 'rejected', lifecycle_reason = 'hajm mos emas', lifecycle_updated_at = now() where id = ${A4}`);
ob = await outbox('akt.rad_etildi', A4); assert.equal(ob.length, 1);
assert.equal(ob[0].payload.sabab, 'hajm mos emas');
assert.ok(!JSON.stringify(ob[0].payload).match(/summa|jami/i));
ok('rad etildi -> bildirishnoma (sabab bilan, pul maydonlarisiz)');

// Eski imzolar o'ram
const A5 = await aktYarat(1, 7);
let w = (await one("select public.t2_akt_tasdiqlash($1,null,'a@b.uz',null) r", [A5])).r; assert.equal(w.code, 'ACTOR_REQUIRED');
w = (await one("select public.t2_akt_bekor($1,'x',null,'a@b.uz') r", [A5])).r; assert.equal(w.code, 'ACTOR_REQUIRED');
assert.equal((await one('select holat from public.t2_akt where id = $1', [A5])).holat, 'qoralama');
w = (await one("select public.t2_akt_tasdiqlash($1,null,'actor:7',null) r", [A5])).r; assert.equal(w.code, 'MAKER_CHECKER');
w = (await one("select public.t2_akt_tasdiqlash($1,null,'actor:8',null) r", [A5])).r; assert.equal(w.holat, 'tasdiqlangan');
ok('eski t2_akt_tasdiqlash/bekor — yupqa o\'ram: tekshirilmagan chaqiruv rad, actor:<id> _v1 qoidalariga bo\'ysunadi');

console.log(`imzo-zanjir-pglite: ${n} ta tekshiruv o'tdi`);
await db.close();
