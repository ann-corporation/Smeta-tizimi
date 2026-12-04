// Bux pul yadrosi (_t2_bux_pul_v1): round/::numeric(18,2) bilan AYNAN bir xil; _t2_bux_kerak_v3 natijasi o'zgarmaydi. FAQAT sintetik pglite; prod DB ga tegilmaydi.
// Haqiqiy t2_bux migratsiyalari (asos, rpc, yadro_v2, p2, p3, p4) yuklanadi; tashqi jadvallar - minimal stub.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const BUX = [
  '20261126500000_t2_buxgalteriya_asos_v1', '20261126500100_t2_buxgalteriya_rpc_v1', '20261216200000_t2_buxgalteriya_yadro_v2',
  '20261216210000_t2_buxgalteriya_p2', '20261216220000_t2_buxgalteriya_p3', '20261216230000_t2_buxgalteriya_p4',
];
const YADRO = '20270204001000_t2_bux_pul_yadro_v1';

const STUB = `
create role anon; create role authenticated; create role service_role;
set check_function_bodies = off;
create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text, inn text, faol boolean default true);
create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, kompaniya_id bigint);
create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint, nom text, inn text, qqs_tolovchi boolean, holat text default 'faol');
create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, asosiy boolean default false, zakazchik_inn text, holat text default 'faol');
create table public.t2_shartnoma_tomon(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, kontragent_id bigint, rol text, tartib int, nom text);
create table public.t2_shartnoma_qoshimcha_bog(id bigint generated always as identity primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
create table public.t2_forma3(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, holat text, sotuv_summa numeric, sotuv_sana date, davr_oxiri date, nds_foiz numeric, raqam text);
create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, sana date, summa numeric, tur text, holat text default 'faol', hujjat_raqam text, manba text);
create table public.t2_sklad_harakat(id bigint generated always as identity primary key, kompaniya_id bigint not null, obyekt_id bigint, operatsiya text not null, turi text default 'material', sana date not null,
  nomi text not null, birligi text default 'kg', obyomi numeric not null, narx numeric, postavshik text, manba text, holat text default 'faol');
create table public.t2_qarz_asos(id bigint generated always as identity primary key, kompaniya_id bigint, tur text, sana date, yaratildi timestamptz default now(), summa numeric, shartnoma_id bigint,
  sklad_harakat_id bigint, tolov_id bigint, holat text default 'faol', hujjat_raqam text, nomi text);
create table public.t2_xarajat(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, shartnoma_id bigint, sana date, kat text, summa numeric not null, holat text default 'faol', hujjat_ref text, izoh text);
create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, qabul_qiluvchi_kompaniya_id bigint, taqdim_etuvchi_kompaniya_id bigint, holat text, resurs text, summa numeric, qaror_vaqti timestamptz, taqdim_vaqti timestamptz, oldingi_taqdim_id bigint, nom text);
create table public.t2_hr_oylik(id bigint generated always as identity primary key, kompaniya_id bigint, kadr_id bigint, oy date, holat text, hisoblangan numeric, ndfl numeric, inps numeric);
create table public.t2_azolik_stub(kompaniya_id bigint, actor_id bigint, rol text);
create table public.t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language sql as 'select (select rol from public.t2_azolik_stub where kompaniya_id=k and actor_id=a limit 1)';
create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language sql as 'select 1';
create function public.t2_audit_yoz(k bigint, a text, b text, c bigint, d text, e text, f text) returns void language sql as 'select 1';
create function public._t2_hr_naryad_bor_v1() returns boolean language sql as 'select false';
`;

const q = async (db, text, params = []) => (await db.query(text, params)).rows;
async function nuevo(withYadro) {
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of BUX) await db.exec(await sql(`../migrations/${f}.sql`));
  if (withYadro) await db.exec(await sql(`../migrations/${YADRO}.sql`));
  await db.exec(`
    insert into public.t2_kompaniya(nom,kod) values ('A','a');
    insert into public.t2_obyekt(nom,kompaniya_id) values ('O1',1),('O2',1);
    insert into public.t2_azolik_stub values (1,10,'bugalter');`);
  await q(db, `select public.t2_bux_boshlash_v1(10,1,$1) as r`, [randomUUID()]);
  // ish haqi: kasr ulushlar (yaxlitlash qoldig'i obyektsiz qatorga tushadi) + ish beruvchi badali (kasr foiz)
  await db.exec(`
    insert into public.t2_hr_oylik(kompaniya_id,kadr_id,oy,holat,hisoblangan,ndfl,inps) values
      (1,1,'2026-03-01','tasdiqlangan',1000.01,120,1),(1,2,'2026-03-01','tasdiqlangan',333.33,40,0.5),(1,3,'2026-03-01','tasdiqlangan',777.77,null,null);
    insert into public.t2_bux_ish_haqi_taqsim(kompaniya_id,kadr_id,obyekt_id,ulush) values (1,1,1,33.333),(1,1,2,33.333),(1,2,1,12.5);
    update public.t2_bux_moslik set qiymat = 12.345 where kompaniya_id = 1 and kalit = 'param.ish_beruvchi_foiz';
    insert into public.t2_bux_moslik(kompaniya_id,kalit,qiymat) select 1,'param.ish_beruvchi_foiz',12.345
      where not exists (select 1 from public.t2_bux_moslik where kompaniya_id=1 and kalit='param.ish_beruvchi_foiz');`);
  return db;
}
const kerak = async (db) => (await q(db, `select e::text e from jsonb_array_elements(public._t2_bux_kerak_v3(1)) e where e->>'manba_tur'='ish_haqi' order by 1`)).map((r) => r.e);

const oldDb = await nuevo(false);
const newDb = await nuevo(true);
const a = await kerak(oldDb);
const b = await kerak(newDb);
assert.ok(a.length >= 3, 'ish haqi provodkalari bor: ' + a.length);
assert.deepEqual(b, a, 'OLD-vs-NEW: _t2_bux_kerak_v3 natijasi aynan bir xil');

// yadro = round = ::numeric(18,2); NULL -> NULL
for (const [x, y, z] of [['3.333', '7.77', '1'], ['1.005', '1', '1'], ['-2.345', '1', '1'], ['12345.678', '13.5', '100'], ['1000', '2', '36'], ['10', '1', '3'], ['-0.005', '1', '1']]) {
  const r = (await q(newDb, `select public._t2_bux_pul_v1($1::numeric,$2::numeric,$3::numeric)::text y, round($1::numeric*$2::numeric/$3::numeric,2)::text r, ($1::numeric*$2::numeric/$3::numeric)::numeric(18,2)::text c`, [x, y, z]))[0];
  assert.equal(r.y, r.r, `round: ${x}*${y}/${z}`);
  assert.equal(r.y, r.c, `cast: ${x}*${y}/${z}`);
}
assert.equal((await q(newDb, `select public._t2_bux_pul_v1(null, 5) is null n`))[0].n, true);
assert.equal((await q(newDb, `select public._t2_bux_pul_v1(2.5, 4)::text v`))[0].v, '10.00');
await newDb.exec(await sql(`../migrations/${YADRO}.acceptance.sql`));
// rollback: avvalgi holatga qaytadi, natija o'zgarmaydi
await newDb.exec(await sql(`../migrations/${YADRO}.rollback.sql`));
assert.deepEqual(await kerak(newDb), a, 'rollback dan keyin ham bir xil');
assert.equal((await q(newDb, `select count(*)::int n from pg_proc where proname = '_t2_bux_pul_v1'`))[0].n, 0, 'rollback yadroni o\'chiradi');
console.log('bux-pul-yadro-pglite: OK (' + a.length + ' ish haqi qatori)');
