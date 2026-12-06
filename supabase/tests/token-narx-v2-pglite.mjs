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
assert.ok(rows.length >= 60);
assert.ok(rows.filter(r => r.amal_kodi !== 'disk_ortiqcha').every(r => Number(r.token) === 0 && r.holat === 'tasdiqlanmagan'), 'sukut 0/tasdiqlanmagan');
const disk = rows.find(r => r.amal_kodi === 'disk_ortiqcha');
assert.ok(disk && disk.komissiya_turi === 'koeff' && Number(disk.token) === 2 && disk.birlik === 'gb_oy' && disk.parametr.bepul_mb_foydalanuvchi === 100 && disk.parametr.bepul_mb_kompaniya === 300 && disk.parametr.xarajat_usd_gb_oy === 10, 'disk: 100/300 MB bepul, 2 x xarajat');
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set parametr='[1]' where amal_kodi='disk_ortiqcha'`));
assert.deepEqual(rows.filter(r => r.yechish_nuqtasi).map(r => r.amal_kodi + '/' + r.tolovchi).sort(), ['tolov_yoz/gc', 'tolov_yoz/sub'], 'v3 (c): yechish nuqtasi = to\'lov yozilganda');
const payers = async a => (await q('select tolovchi from public.t2_token_narx_tolovchi where amal_kodi=$1 order by 1', [a])).map(r => r.tolovchi);
const toifa = async a => (await q('select toifa from public.t2_token_narx_tolovchi where amal_kodi=$1', [a]))[0]?.toifa;
assert.deepEqual(await payers('tolov_yoz'), ['gc', 'sub']);
assert.deepEqual(await payers('naryad_hisoblandi'), ['brigada', 'gc']);
// v3 (a): bepul qotirilgan - imzo (ikki daraja), qaror, ko'rish, havola, o'z ma'lumoti, eksport
for (const k of ['imzo_tizim', 'imzo_eri', 'hujjat_imzo', 'eri_imzo_sorov', 'tasdiq', 'rad', 'qaytarish', 'izoh', 'javob', 'hujjat_korish', 'kutilmoqda_korish',
  's7_panel_korish', 'havola_amal', 'havola_tasdiq', 'royxatdan_otish', 'azo_rol', 'fakt_yoz', 'sub_kunlik_yoz', 'foto_yoz', 'ombor_yoz', 'eksport',
  'sub_akt_qaror', 'usta_fakt_qaror_v1', 'tolov_qaror', 'texnadzor_qabul', 'nuqson_karta', 'kafolat_dalvo', 'qabul_zanjir'])
  assert.equal(await toifa(k), 'bepul', k);
for (const k of ['tender_elon', 'pudratchi_tanlash', 'f2_tekshiruv', 'lab_protokol', 'yakuniy_qabul', 'defekt_vedomost', 'topshirish_paket', 'pasport_ochish', 'buyurtmachi_nazorat_panel'])
  assert.equal(await toifa(k), 'pullik', k);
assert.equal((await q(`select birlik from public.t2_token_narx_tolovchi where amal_kodi='buyurtmachi_nazorat_panel'`))[0].birlik, 'obyekt_oy');
await db.exec((await sql(base + '.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, ''));
const jadval = await code('select public.t2_token_narx_jadval_v1($1) as r', ['tolov_yoz']);
assert.equal(jadval.qatorlar.length, 2); assert.equal(jadval.qatorlar[0].toifa, 'pullik');
// Bepul qotirilgan: narx ham, yechish nuqtasi ham, to'lovchi ham qo'yib bo'lmaydi (CHECK).
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set token=1 where amal_kodi='hujjat_imzo'`), /bepul/);
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set pul_oqimi='x', yechish_nuqtasi=true where amal_kodi='tasdiq'`), /bepul/);
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set tolovchi='gc' where amal_kodi='sub_kunlik_yoz'`), /bepul/);
// Davlat organlari to'lamaydi.
await assert.rejects(db.exec(`insert into public.t2_token_narx_tolovchi (amal_kodi, tolovchi) values ('x_amal', 'inspeksiya')`), /davlat/);
// Yechish nuqtasi: bir oqim + to'lovchi = bitta amal.
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set pul_oqimi='tolov', yechish_nuqtasi=true where amal_kodi='naryad_hisoblandi' and tolovchi='gc'`), /t2_token_narx_tolovchi_yechish_uq|duplicate/);
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set yechish_nuqtasi=true, pul_oqimi=null where amal_kodi='tender_elon'`), /yechish/);
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set token=-1 where amal_kodi='tender_elon'`));
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set komissiya_turi='foiz', token=150 where amal_kodi='tender_elon'`));
await db.exec(`update public.t2_token_narx_tolovchi set yechish_nuqtasi = (amal_kodi = 'tolov_yoz')`);
// Tasdiqlash: faqat superadmin, idempotent.
const op = randomUUID();
const tasdiq = (actor, a, p, t, o) => code('select public.t2_token_narx_tasdiqla_v1($1,$2,$3,$4,$5) as r', [actor, a, p, t, o]);
await assert.rejects(tasdiq(2, 'tolov_yoz', 'gc', 5, op), /SUPERADMIN_KERAK/);
await assert.rejects(tasdiq(null, 'tolov_yoz', 'gc', 5, op), /SUPERADMIN_KERAK/);
assert.equal((await tasdiq(1, 'tolov_yoz', 'gc', 5, null)).code, 'OPERATION_REQUIRED');
assert.equal((await tasdiq(1, 'yoq_kod', 'gc', 5, op)).code, 'TOPILMADI');
assert.equal((await tasdiq(1, 'tolov_yoz', 'gc', -1, op)).code, 'QIYMAT_NOTOGRI');
assert.equal((await tasdiq(1, 'hujjat_imzo', 'hech_kim', 5, randomUUID())).code, 'BEPUL_QOTIRILGAN');
assert.equal((await tasdiq(1, 'tolov_yoz', 'gc', 5, op)).idempotent, false);
assert.equal((await tasdiq(1, 'tolov_yoz', 'gc', 5, op)).idempotent, true);
assert.equal((await tasdiq(1, 'tolov_yoz', 'gc', 9, op)).idempotent, true); // takror operation qiymatni o'zgartirmaydi
const t = (await q(`select token, holat from public.t2_token_narx_tolovchi where amal_kodi='tolov_yoz' and tolovchi='gc'`))[0];
assert.equal(Number(t.token), 5); assert.equal(t.holat, 'tasdiqlangan');
assert.equal((await q(`select * from public.audit_fix where amal='tasdiq'`)).length, 1);
assert.equal(Number((await q(`select token from public.t2_token_narx_tolovchi where amal_kodi='tolov_yoz' and tolovchi='sub'`))[0].token), 0);
// Yechish nuqtasi RPC
const yn = (actor, a, p, y, o) => code('select public.t2_token_narx_yechish_nuqtasi_v1($1,$2,$3,$4,$5) as r', [actor, a, p, y, o]);
await assert.rejects(yn(2, 'tolov_yoz', 'gc', false, randomUUID()), /SUPERADMIN_KERAK/);
assert.equal((await yn(1, 'tolov_qaror', 'hech_kim', true, randomUUID())).code, 'BEPUL_QOTIRILGAN');
assert.equal((await yn(1, 'tolov_yoz', 'gc', true, randomUUID())).idempotent, true);
assert.equal((await yn(1, 'tolov_yoz', 'gc', false, randomUUID())).ok, true);
assert.equal((await yn(1, 'tolov_yoz', 'gc', true, randomUUID())).ok, true);
await db.exec(`update public.t2_token_narx_tolovchi set pul_oqimi='tolov' where amal_kodi='naryad_hisoblandi' and tolovchi='gc'`);
assert.equal((await yn(1, 'naryad_hisoblandi', 'gc', true, randomUUID())).code, 'OQIM_BAND');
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
assert.ok((await q('select count(*)::int c from public.t2_token_narx_tolovchi'))[0].c >= 60);
console.log('token-narx-v2 pglite OK');
