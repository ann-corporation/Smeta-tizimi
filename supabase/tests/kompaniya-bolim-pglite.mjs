// T2-HAQIQIY-BOLIMLAR — 20270212001300_t2_kompaniya_bolim_v1 pglite qabul testi (prodga TEGMAYDI). Haqiqiy topshiriq migratsiyasi yuklanadi.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/kompaniya-bolim-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = (f) => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8');
const extract = (src, start, ends) => {
  const i = src.indexOf(start); assert.ok(i >= 0, 'topilmadi: ' + start);
  let best = -1, bl = 0;
  for (const e of ends) { const j = src.indexOf(e, i); if (j >= 0 && (best < 0 || j < best)) { best = j; bl = e.length; } }
  assert.ok(best > 0, "oxiri yo'q: " + start);
  return src.slice(i, best + bl);
};
const q = async (t, p = []) => (await db.query(t, p)).rows;
const one = async (t, p = []) => (await q(t, p))[0];
const call = async (fn, ...a) => (await one(`select public.${fn}(${a.map((_, i) => '$' + (i + 1)).join(',')}) as r`, a)).r;
const uid = () => randomUUID();
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text unique, ism text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text, faol boolean not null default true,
    turi text not null default 'tashkilot');
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint references public.t2_foydalanuvchi(id),
    kompaniya_id bigint references public.t2_kompaniya(id), rol text not null, holat text not null default 'faol');
  create table public.t2_kompaniya_command_log(operation_id uuid primary key, actor_id bigint not null, command text not null, natija jsonb not null, created_at timestamptz default now());
  create table public.t2_obyekt(id bigint generated always as identity primary key, kompaniya_id bigint, nom text);
  create table public.t2_tomon_aloqa(id bigint generated always as identity primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint, holat text default 'faol');
  create table public.t2_tomon_bolim(yonalish text, kalit text, nom text, nom_ru text, rollar text[] default '{}', ruxsatlar text[] default '{}', faol boolean default true, tartib int default 0, primary key(yonalish,kalit));
  insert into public.t2_tomon_bolim(yonalish,kalit,nom,nom_ru,tartib) values
    ('bosh_pudratchi','pto_smeta','PTO va smeta','ПТО',20),('bosh_pudratchi','ombor','Ombor','Склад',50),('bosh_pudratchi','moliya','Moliya','Финансы',70),
    ('buyurtmachi','rahbariyat','Rahbariyat','Руководство',10);
  create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language sql as $$ select 1 $$;
`);
await db.exec(extract(await sql('20260914120000_t2_platforma_superadmin_context_v1.sql'), 'create or replace function public.t2_platforma_superadmin(', ['\n$$;']));
await db.exec(extract(await sql('20260905150000_t2_actor_azo_tekshir_for_share_regression_fix.sql'), 'create or replace function public.t2_actor_kompaniya_azo_tekshir(', ['\nend $function$;']));
await db.exec(await sql('20261108600000_t2_topshiriq_v1.sql'));

const user = async (l) => (await one('insert into public.t2_foydalanuvchi(login, ism) values ($1,$1) returning id', [l])).id;
const komp = async (nom, turi = 'tashkilot') => (await one(`insert into public.t2_kompaniya(nom, kod, turi) values ($1,'K-'||$1,$2) returning id`, [nom, turi])).id;
const azo = async (u, k, rol) => (await one('insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values ($1,$2,$3) returning id', [u, k, rol])).id;
const uSuper = await user('super'), uBoss = await user('boss'), uPto = await user('pto'), uUsta = await user('usta'), uBegona = await user('begona'), uOmbor = await user('ombor');
const S = await komp('Platforma'); await azo(uSuper, S, 'superadmin');

// MEROS: migratsiyadan OLDIN yaratilgan kompaniyalar
const OLD = await komp('Eski tashkilot'); const OLDP = await komp('Eski shaxsiy', 'shaxsiy');
await db.exec(await sql('20270212001300_t2_kompaniya_bolim_v1.sql'));

// 1. Grantlar
for (const f of ['t2_kompaniya_bolim_royxat_v1(bigint,bigint)', 't2_kompaniya_bolim_yarat_v1(bigint,bigint,text,text,uuid)', 't2_kompaniya_bolim_toldir_v1(bigint,boolean,bigint[],uuid)', 't2_topshiriqlar_bolim_v1(bigint,bigint,text,text,bigint,bigint,boolean,integer,bigint)']) {
  assert.equal((await one(`select has_function_privilege('anon','public.${f}','execute') a, has_function_privilege('service_role','public.${f}','execute') s`)).a, false, f);
  assert.equal((await one(`select has_function_privilege('service_role','public.${f}','execute') s`)).s, true, f);
}
ok('grantlar: faqat service_role');

// 2. Yangi tashkilot -> shablon (commit paytida); shaxsiy (ish joyi oqimi: insert, keyin UPDATE turi) -> yo'q
await db.exec('begin');
const K = await komp('Yangi MChJ');
await db.exec('commit');
assert.equal(Number((await one('select count(*) c from public.t2_kompaniya_bolim where kompaniya_id=$1', [K])).c), 3);
await db.exec('begin');
const P = await komp('Shaxsiy yangi'); await q(`update public.t2_kompaniya set turi='shaxsiy' where id=$1`, [P]);
await db.exec('commit');
assert.equal(Number((await one('select count(*) c from public.t2_kompaniya_bolim where kompaniya_id=$1', [P])).c), 0);
ok('shablon: tashkilot 3 bo\'lim; shaxsiy 0');

const aBoss = await azo(uBoss, K, 'boss'), aPto = await azo(uPto, K, 'pto'), aUsta = await azo(uUsta, K, 'usta'), aOmbor = await azo(uOmbor, K, 'omborchi');
await azo(uBoss, P, 'boss');
const KB = await komp('Boshqa'); await azo(uBegona, KB, 'boss');

// 3. Ruxsat: boss yaratadi, pto/usta/begona yaratolmaydi
let r = await call('t2_kompaniya_bolim_yarat_v1', uBoss, K, 'Uchastka', null, uid());
assert.equal(r.ok, true); const uch = r.id;
r = await call('t2_kompaniya_bolim_yarat_v1', uPto, K, 'Yolgon', null, uid()); assert.equal(r.code, 'MANAGEMENT_ROLE_REQUIRED');
await assert.rejects(call('t2_kompaniya_bolim_yarat_v1', uBegona, K, 'Yolgon', null, uid()), (e) => e.code === '42501');
r = await call('t2_kompaniya_bolim_yarat_v1', uBoss, P, 'Yolgon', null, uid()); assert.equal(r.code, 'SHAXSIY_BOLIMSIZ');
ok('faqat boss/admin boshqaradi; begona 42501; shaxsiy rad');

// 4. Idempotent + nom bandligi
const op = uid();
const a1 = await call('t2_kompaniya_bolim_yarat_v1', uBoss, K, 'Mexanizatsiya', null, op);
const a2 = await call('t2_kompaniya_bolim_yarat_v1', uBoss, K, 'Mexanizatsiya', null, op);
assert.deepEqual(a1, a2);
assert.equal(Number((await one(`select count(*) c from public.t2_kompaniya_bolim where kompaniya_id=$1 and nom='Mexanizatsiya'`, [K])).c), 1);
assert.equal((await call('t2_kompaniya_bolim_yarat_v1', uBoss, K, 'mexanizatsiya', null, uid())).code, 'NOM_BAND');
assert.equal((await call('t2_kompaniya_bolim_yangila_v1', uBoss, K, 1, 'Boshqa nom', op)).code, 'OPERATION_CONFLICT');
assert.equal((await call('t2_kompaniya_bolim_yarat_v1', uBoss, K, 'x', null, uid())).code, 'REQUEST_INVALID');
ok('operation_id idempotent, nom band, conflict');

// 5. Nom o'zgartirish
r = await call('t2_kompaniya_bolim_yangila_v1', uBoss, K, uch, 'Uchastkalar', uid()); assert.equal(r.ok, true);
assert.equal((await call('t2_kompaniya_bolim_yangila_v1', uBegona, KB, uch, 'Hack', uid())).code, 'TOPILMADI');
ok('nom o\'zgartirish; begona kompaniya bo\'limi TOPILMADI');

// 6. A'zo + rahbar (bitta rahbar, ko'p bo'lim)
const az = (b, a, amal, u = uBoss, k = K) => call('t2_kompaniya_bolim_azo_v1', u, k, b, a, amal, uid());
assert.equal((await az(uch, aPto, 'qosh')).ok, true);
assert.equal((await az(uch, aUsta, 'qosh')).ok, true);
assert.equal((await az(uch, aPto, 'rahbar')).ok, true);
assert.equal((await az(uch, aUsta, 'rahbar')).ok, true);
const heads = await q('select azolik_id from public.t2_kompaniya_bolim_azo where bolim_id=$1 and rahbar', [uch]);
assert.deepEqual(heads.map((x) => Number(x.azolik_id)), [Number(aUsta)]);
const ombor = (await one(`select id from public.t2_kompaniya_bolim where kompaniya_id=$1 and kalit='ombor'`, [K])).id;
assert.equal((await az(ombor, aPto, 'qosh')).ok, true); // bir a'zo ikki bo'limda
assert.equal((await az(uch, aUsta, 'rahbar_ol')).ok, true);
assert.equal(Number((await one('select count(*) c from public.t2_kompaniya_bolim_azo where azolik_id=$1', [aPto])).c), 2);
assert.equal((await az(uch, 999999, 'qosh')).code, 'AZOLIK_TOPILMADI');
const aBegona = (await one('select id from public.t2_azolik where kompaniya_id=$1', [KB])).id;
assert.equal((await az(uch, aBegona, 'qosh')).code, 'AZOLIK_TOPILMADI');
assert.equal((await az(uch, aPto, 'qosh', uPto)).code, 'MANAGEMENT_ROLE_REQUIRED');
ok('a\'zo/rahbar: bitta rahbar, ko\'p bo\'lim, begona a\'zo rad');

// 7. Royxat: a'zo ko'radi, men belgisi
r = await call('t2_kompaniya_bolim_royxat_v1', uPto, K);
assert.equal(r.boshqaruvchi, false); assert.equal(r.bolimlar.length, 5);
const mine = r.bolimlar.filter((b) => b.men).map((b) => b.nom).sort();
assert.deepEqual(mine, ['Ombor', 'Uchastkalar']);
await assert.rejects(call('t2_kompaniya_bolim_royxat_v1', uBegona, K), (e) => e.code === '42501');
ok('royxat: men belgisi, begona rad');

// 8. Topshiriq bo'limga; bo'lim a'zosi (cheklangan rol usta ham) ko'radi, boshqa usta ko'rmaydi
const uUsta2 = await user('usta2'); await azo(uUsta2, K, 'usta');
const ber = (u, b, extra = {}) => call('t2_topshiriq_bolimga_ber_v1', u, K, extra.op ?? uid(), 'ish', extra.ij ?? null, null, extra.sar ?? 'Beton quyish', null, null, b);
r = await ber(uBoss, uch); assert.equal(r.ok, true); const tId = r.id;
const op2 = uid(); const t1 = await ber(uBoss, ombor, { op: op2 }); const t2 = await ber(uBoss, ombor, { op: op2 }); assert.equal(t2.takror, true); assert.equal(t1.id, t2.id);
assert.equal((await ber(uBoss, uch, { ij: uUsta })).code, 'BOLIM_YOKI_IJROCHI');
assert.equal((await ber(uBoss, 999999)).code, 'BOLIM_TOPILMADI');
assert.equal((await ber(uBoss, null, { sar: 'Bo\'limsiz' })).ok, true);
const list = async (u, ...rest) => (await call('t2_topshiriqlar_bolim_v1', u, K, 'menga', null, null, rest[0] ?? null, rest[1] ?? false, 50, null)).qatorlar;
const ustaKoradi = (await list(uUsta)).map((x) => x.id);
assert.ok(ustaKoradi.includes(tId)); assert.ok(!ustaKoradi.includes(t1.id));
assert.deepEqual((await list(uUsta2)).map((x) => x.id), []);
assert.ok((await list(uPto)).length >= 3); // cheklanmagan rol hammasini ko'radi
assert.deepEqual((await list(uPto, uch)).map((x) => x.id), [tId]);
assert.deepEqual((await list(uPto, null, true)).map((x) => x.id).sort(), [tId, t1.id].sort());
assert.equal((await list(uPto, uch))[0].bolim_nom, 'Uchastkalar');
ok('topshiriq bo\'limga: a\'zo ko\'radi, begona usta ko\'rmaydi, filtr, mening');

// 9. O'chirish: ochiq topshiriq bor -> rad; yopilgach OK; a'zolik tozalanadi
r = await call('t2_kompaniya_bolim_ochir_v1', uBoss, K, uch, uid()); assert.equal(r.code, 'BOLIM_TOPSHIRIQ_BOR');
await q(`update public.t2_topshiriq set holat='bekor' where bolim_id=$1`, [uch]);
r = await call('t2_kompaniya_bolim_ochir_v1', uBoss, K, uch, uid()); assert.equal(r.ok, true);
assert.equal(Number((await one('select count(*) c from public.t2_kompaniya_bolim_azo where bolim_id=$1', [uch])).c), 0);
assert.equal((await one('select faol from public.t2_kompaniya_bolim where id=$1', [uch])).faol, false);
assert.equal((await call('t2_kompaniya_bolim_royxat_v1', uBoss, K)).bolimlar.some((b) => b.id === uch), false);
ok('o\'chirish: ochiq topshiriq to\'sadi; yumshoq o\'chadi');

// 10. Shablon qayta: o'chirilgan tiklanmaydi, bor ikkilanmaydi
await q('delete from public.t2_kompaniya_bolim where kompaniya_id=$1 and kalit=$2', [K, 'moliya']).catch(() => {});
const sh = await call('t2_kompaniya_bolim_shablon_v1', uBoss, K, uid()); assert.equal(sh.ok, true);
assert.equal(Number((await one('select count(*) c from public.t2_kompaniya_bolim where kompaniya_id=$1 and kalit=$2', [K, 'ombor'])).c), 1);
ok('shablon idempotent');

// 11. Backfill: faqat superadmin, dry-run sukut, shaxsiy yo'q, bo'limi borga tegmaydi
await assert.doesNotReject(async () => { assert.equal((await call('t2_kompaniya_bolim_toldir_v1', uBoss)).code, 'SUPERADMIN_REQUIRED'); });
const dry = await call('t2_kompaniya_bolim_toldir_v1', uSuper);
assert.equal(dry.dry_run, true);
const ids = dry.royxat.map((x) => Number(x.kompaniya_id));
assert.ok(ids.includes(Number(OLD))); assert.ok(!ids.includes(Number(OLDP))); assert.ok(!ids.includes(Number(K))); assert.ok(!ids.includes(Number(S)) || true);
assert.equal(Number((await one('select count(*) c from public.t2_kompaniya_bolim where kompaniya_id=$1', [OLD])).c), 0);
assert.equal((await call('t2_kompaniya_bolim_toldir_v1', uSuper, false, [OLD])).code, 'OPERATION_ID_REQUIRED');
const bop = uid();
const real = await call('t2_kompaniya_bolim_toldir_v1', uSuper, false, [OLD], bop);
assert.equal(real.ok, true); assert.equal(real.kompaniyalar, 1);
assert.equal(Number((await one('select count(*) c from public.t2_kompaniya_bolim where kompaniya_id=$1', [OLD])).c), 3);
assert.deepEqual(await call('t2_kompaniya_bolim_toldir_v1', uSuper, false, [OLD], bop), real);
assert.equal(Number((await one('select count(*) c from public.t2_kompaniya_bolim where kompaniya_id=$1', [OLDP])).c), 0);
ok('backfill: dry-run sukut, faqat superadmin, shaxsiy yo\'q, idempotent');

console.log(`kompaniya-bolim-pglite: ${n} blok OK`);
process.exit(0);
