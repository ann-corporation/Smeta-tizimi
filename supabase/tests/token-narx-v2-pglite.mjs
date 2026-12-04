import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = file => readFile(new URL(file, import.meta.url), 'utf8');
const base = '../migrations/20270208000300_t2_token_narx_v2';
const extract = (source, start, end) => {
  const from = source.indexOf(start); const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, start); return source.slice(from, to + end.length);
};
const q = async (text, params) => (await db.query(text, params)).rows;
const code = async (text, params) => (await q(text, params))[0].r;
// Tashqi vakolat chegarasi (superadmin, audit) — fixture; _t2_boshqaruv_tekshir — HAQIQIY funksiya matni.
await db.exec(`create role anon; create role authenticated; create role service_role;
  create table public.t2_azolik(id serial primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text);
  insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values (1, 10, 'superadmin', 'faol'), (2, 10, 'boss', 'faol');
  create function public.t2_platforma_superadmin(p bigint) returns boolean language sql as 'select p = 1';
  create table public.audit_fix(amal text, tafsilot text);
  create function public.t2_audit_yoz(bigint, text, text, bigint, text, text, text) returns void language sql as
    'insert into public.audit_fix values ($3, $5)';`);
const panel = await sql('../migrations/20261105300000_t2_boshqaruv_panel_v1.sql');
await db.exec(extract(panel, 'create or replace function public._t2_boshqaruv_tekshir(', '\nend $$;'));
const apply = async () => db.exec(await sql(base + '.sql'));
await apply();
await apply(); // qayta qo'llash xavfsiz
const rows = await q('select * from public.t2_token_narx_tolovchi');
assert.ok(rows.length >= 24);
assert.ok(rows.every(r => Number(r.token) === 0 && r.holat === 'tasdiqlanmagan' && r.yechish_nuqtasi === false), 'sukut 0/tasdiqlanmagan/yechish=false');
const payers = async a => (await q('select tolovchi from public.t2_token_narx_tolovchi where amal_kodi=$1 order by 1', [a])).map(r => r.tolovchi);
assert.deepEqual(await payers('tolov_yoz'), ['gc', 'sub']);
assert.deepEqual(await payers('sub_akt_qaror'), ['gc', 'sub']);
assert.deepEqual(await payers('naryad_hisoblandi'), ['brigada', 'gc']);
assert.deepEqual(await payers('havola_tasdiq'), ['boshlovchi', 'qiymat_oluvchi']);
assert.equal((await payers('s7_panel_korish')).length, 0);
await db.exec((await sql(base + '.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, ''));
const jadval = await code('select public.t2_token_narx_jadval_v1($1) as r', ['tolov_yoz']);
assert.equal(jadval.qatorlar.length, 2);
assert.ok((await code('select public.t2_token_narx_jadval_v1() as r')).qatorlar.length >= 24);
// Yechish nuqtasi: bir oqim + to'lovchi = bitta amal.
await db.exec(`update public.t2_token_narx_tolovchi set yechish_nuqtasi=true where amal_kodi='tolov_qaror' and tolovchi='gc'`);
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set yechish_nuqtasi=true where amal_kodi='tolov_yoz' and tolovchi='gc'`), /t2_token_narx_tolovchi_yechish_uq|duplicate/);
await db.exec(`update public.t2_token_narx_tolovchi set yechish_nuqtasi=true where amal_kodi='tolov_yoz' and tolovchi='sub'`); // boshqa to'lovchi — mumkin
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set yechish_nuqtasi=true, pul_oqimi=null where amal_kodi='sub_topshir'`), /yechish/);
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set token=-1 where amal_kodi='sub_topshir'`));
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set komissiya_turi='foiz', token=150 where amal_kodi='sub_topshir'`));
await db.exec(`update public.t2_token_narx_tolovchi set yechish_nuqtasi=false`);
// Tasdiqlash: faqat superadmin, idempotent.
const op = randomUUID();
const tasdiq = (actor, a, p, t, o) => code('select public.t2_token_narx_tasdiqla_v1($1,$2,$3,$4,$5) as r', [actor, a, p, t, o]);
await assert.rejects(tasdiq(2, 'tolov_yoz', 'gc', 5, op), /SUPERADMIN_KERAK/);
await assert.rejects(tasdiq(null, 'tolov_yoz', 'gc', 5, op), /SUPERADMIN_KERAK/);
assert.equal((await tasdiq(1, 'tolov_yoz', 'gc', 5, null)).code, 'OPERATION_REQUIRED');
assert.equal((await tasdiq(1, 'yoq_kod', 'gc', 5, op)).code, 'TOPILMADI');
assert.equal((await tasdiq(1, 'tolov_yoz', 'gc', -1, op)).code, 'QIYMAT_NOTOGRI');
assert.equal((await tasdiq(1, 'tolov_yoz', 'gc', 5, op)).idempotent, false);
assert.equal((await tasdiq(1, 'tolov_yoz', 'gc', 5, op)).idempotent, true);
assert.equal((await tasdiq(1, 'tolov_yoz', 'gc', 9, op)).idempotent, true); // takror operation qiymatni o'zgartirmaydi
const t = (await q(`select token, holat from public.t2_token_narx_tolovchi where amal_kodi='tolov_yoz' and tolovchi='gc'`))[0];
assert.equal(Number(t.token), 5); assert.equal(t.holat, 'tasdiqlangan');
assert.equal((await q(`select * from public.audit_fix where amal='tasdiq'`)).length, 1);
assert.equal(Number((await q(`select token from public.t2_token_narx_tolovchi where amal_kodi='tolov_yoz' and tolovchi='sub'`))[0].token), 0);
// Yechish nuqtasi RPC
const yn = (actor, a, p, y, o) => code('select public.t2_token_narx_yechish_nuqtasi_v1($1,$2,$3,$4,$5) as r', [actor, a, p, y, o]);
await assert.rejects(yn(2, 'tolov_qaror', 'gc', true, randomUUID()), /SUPERADMIN_KERAK/);
assert.equal((await yn(1, 'tolov_qaror', 'gc', true, randomUUID())).ok, true);
assert.equal((await yn(1, 'tolov_yoz', 'gc', true, randomUUID())).code, 'OQIM_BAND');
assert.equal((await yn(1, 'tolov_qaror', 'gc', true, randomUUID())).idempotent, true);
// Grantlar
const g = (await q(`select has_function_privilege('authenticated','public.t2_token_narx_jadval_v1(text)','execute') a,
  has_function_privilege('service_role','public.t2_token_narx_tasdiqla_v1(bigint,text,text,numeric,uuid)','execute') s,
  has_table_privilege('authenticated','public.t2_token_narx_tolovchi','select') t`))[0];
assert.deepEqual(g, { a: false, s: true, t: false });
// Rollback + qayta qo'llash
await db.exec(await sql(base + '.rollback.sql'));
assert.equal((await q(`select to_regclass('public.t2_token_narx_tolovchi') as r`))[0].r, null);
assert.equal((await q(`select count(*)::int c from pg_proc where proname like 't2_token_narx_%'`))[0].c, 0);
await apply();
assert.ok((await q('select count(*)::int c from public.t2_token_narx_tolovchi'))[0].c >= 24);
console.log('token-narx-v2 pglite OK');
