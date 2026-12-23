// 1C nom juftlari va o'rtacha narx (20270217110000) — sintetik PGlite; prodga tegmaydi.
// Haqiqiy fayllar: narx_keyin, narx_kuzatuv, prixod_v3, haqiqiy_narx (214009000), audit_obyekt_id (215130000), shu migratsiya. Audit — haqiqiy FK bilan.
//   PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/narx-nom-juft-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditFkSql, AUDIT_FK_MIGRATSIYA } from './lib/audit-fk.mjs';
const { PGlite } = await import(process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const extract = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, `extract: ${a}`); return s.slice(i, j + b.length); };
const q = async (t, p = []) => (await db.query(t, p)).rows;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const J = (kirim_nom, manba_nom, o = {}) => ({ kirim_nom, kirim_birlik: 'тн', manba_nom, manba_birlik: 'т', ...o });
const juft = async (op, xs, a = 10, k = 1) => (await q('select public.t2_narx_nom_juft_yoz_v1($1,$2,$3,$4::jsonb) r', [a, k, op, JSON.stringify(xs)]))[0].r;
const royxat = async (a = 10, k = 1) => (await q('select public.t2_narx_nom_juft_royxat_v1($1,$2) r', [a, k]))[0].r;
const toldir = async (m) => (await q('select public.t2_haqiqiy_narx_toldir_v1(10,1,100,p_manba_id=>$1) r', [m]))[0].r;
const kuz = async (id) => (await q(`select nds_holati nds, ishonch from public.t2_narx_kuzatuv where manba_tur='prixod' and manba_id=$1 and holat='faol'`, [id]))[0] ?? null;
const audit = async () => (await q("select count(*)::int c from public.t2_audit_log where amal_turi='narx_nom_juft_tasdiqlandi'"))[0].c;

await db.exec(`create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key); insert into public.t2_kompaniya values (1),(2);
  create table public.t2_foydalanuvchi(id bigint primary key); insert into public.t2_foydalanuvchi values (10),(11),(20);
  create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text);
  insert into public.t2_azolik values (1,10,'owner','faol'),(1,11,'prorab','faol'),(2,20,'owner','faol');
  create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint);
  create table public.t2_narx_manba(id bigint primary key, kompaniya_id bigint, tur text, nds_holati text); insert into public.t2_narx_manba values (70,1,'faktura','nds_siz'),(71,1,'faktura','nomalum');
  create table public.t2_narx_manba_qator(id bigint generated always as identity, manba_id bigint, kompaniya_id bigint, nom text, birlik text, narx numeric);
  insert into public.t2_narx_manba_qator(manba_id,kompaniya_id,nom,birlik,narx) values (70,1,'Sement','тн',100),(70,1,'Sement','тн',200),(70,1,'Цемент М400','т',1000),(71,1,'Qum','м3',10),(71,1,'Qum','м3',20);
  create function public.t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql as $$ select a in (10,20) $$;
  create function public.t2_ombor_kirish_v1(a bigint, k bigint, s bigint, yoz boolean) returns text language sql as $$ select 'OK' $$;
  create table public.t2_sklad_harakat (id bigint primary key, kompaniya_id bigint, obyekt_id bigint, operatsiya text, sana date, nomi text, birligi text, obyomi numeric,
    postavshik text, holat text, manba text, c11_sklad_id bigint, narx numeric, op uuid);
  insert into public.t2_sklad_harakat(id,kompaniya_id,operatsiya,sana,nomi,birligi,obyomi,holat,c11_sklad_id)
    select x.id,1,'prixod','2026-05-10',x.nom,x.bir,1,'faol',9 from (values (1,'Sement','тн'),(2,'Sement','тн'),(3,'Portland sement','тн'),(4,'Qum','м3')) x(id,nom,bir);
  create function public.t2_ombor_yozuv_v2(a bigint,k bigint,s bigint,o text,n text,b text,m numeric,d date,p text,t text,i text,sf text,x1 bigint,x2 text,op_ uuid,f boolean,narx_ numeric) returns jsonb language sql as $$ select '{}'::jsonb $$;
  create function public.t2_audit_yoz(bigint,text,text,bigint,text,text,text) returns void language sql as $$ select $$;`);
const reg = await sql('../migrations/20261013090000_t2_resurs_kategoriya_registry_v1.sql');
await db.exec(extract(reg, 'create or replace function public.t2_resurs_nom_kalit', '$$;'));
await db.exec(extract(reg, 'create or replace function public.t2_resurs_birlik_kalit', '$$;'));
await db.exec(extract(await sql('../migrations/20260903050000_t2_actor_azo_tekshir_remove_for_share_p0.sql'), 'create or replace function public.t2_actor_kompaniya_azo_tekshir', 'end $function$;'));
await db.exec(extract(await sql('../migrations/20270204000900_t2_rahbar_pult_pnl_v1.sql'), 'create or replace function public._t2_pul_yaxlit_v1', '$$;'));
for (const f of ['20270201000100_t2_narx_kuzatuv_v1', '20270107000100_t2_ombor_narx_keyin_v1', '20270201000200_t2_prixod_narx_kuzatuv_v1', '20270214009000_t2_haqiqiy_narx_v1']) await db.exec(await sql(`../migrations/${f}.sql`));
await db.exec(auditFkSql()); // audit FK proddagidek
await db.exec(await sql(AUDIT_FK_MIGRATSIYA + '.sql'));
await db.exec("insert into public.t2_ombor_narx_keyin(kompaniya_id,harakat_id,narx,kim) values (1,1,150,'x'),(1,2,250,'x'),(1,3,1000.5,'x'),(1,4,15,'x')");

const mig = '../migrations/20270217110000_t2_narx_nom_juft_v1';
await db.exec(await sql(mig + '.sql')); await db.exec(await sql(mig + '.sql')); // qayta qo'llash xavfsiz
await db.exec(await sql(mig + '.acceptance.sql'));

// 1) Juft: yoziladi, takrori yozilmaydi (audit ham), yangi tasdiq almashtiradi; bitta paketda takror — oxirgisi
assert.deepEqual(await juft(U(1), [J('Portland  sement', 'Sement'), J('portland sement', 'Цемент М400')]), { ok: true, yozildi: 1 });
assert.deepEqual(await juft(U(1), [J('Portland sement', 'Цемент М400')]), { ok: true, yozildi: 0 });
assert.equal(await audit(), 1);
assert.deepEqual((await royxat()).juftlar.map((x) => x.manba_nom), ['Цемент М400']);
assert.deepEqual((await royxat(20, 2)).juftlar, []); // boshqa kompaniya ko'rmaydi
for (const bad of [[], [J('', 'x')], [J('x', 'y', { manba_birlik: ' ' })]]) assert.equal((await juft(U(2), bad)).code, 'INVALID_INPUT');
assert.equal((await juft(null, [J('a', 'b')])).code, 'OPERATION_ID_REQUIRED');
await assert.rejects(juft(U(2), [J('a', 'b')], 11), /PERMISSION_DENIED/);
await assert.rejects(juft(U(2), [J('a', 'b')], 20, 1)); await assert.rejects(royxat(20, 1));

// 2) O'rtacha narx: QQS siz manbada 100..200 oralig'idagi 150 — nds_siz; 250 — tashqarida; juft orqali oraliq 1000..1000, 1000.5 sig'maydi
const oldin = JSON.stringify(await q('select * from public.t2_sklad_harakat order by id'));
assert.deepEqual(await toldir(70), { ok: true, yozildi: 1, xato: 0, qoldi: 0 });
assert.deepEqual(await kuz(1), { nds: 'nds_siz', ishonch: 'taxminiy' }); assert.equal(await kuz(2), null); assert.equal(await kuz(3), null);
await db.exec('update public.t2_ombor_narx_keyin set narx = 1000 where harakat_id = 3');
assert.equal((await toldir(70)).yozildi, 1); assert.equal((await kuz(3)).nds, 'nds_siz'); // tasdiqlangan juft orqali
// QQS holati yozilmagan manbada o'rtacha narx olinmaydi
assert.equal((await toldir(71)).yozildi, 0); assert.equal(await kuz(4), null);
assert.equal(JSON.stringify(await q('select * from public.t2_sklad_harakat order by id')), oldin);

// 3) Qaytarish: juftlar qoladi, toldir eski holatida
await db.exec(await sql(mig + '.rollback.sql'));
assert.equal((await q("select to_regprocedure('public.t2_narx_nom_juft_yoz_v1(bigint,bigint,uuid,jsonb)') r"))[0].r, null);
assert.equal((await q('select count(*)::int c from public.t2_narx_nom_juft'))[0].c, 1);
assert.equal((await toldir(70)).ok, true);
await db.close();
console.log('narx-nom-juft: OK');
