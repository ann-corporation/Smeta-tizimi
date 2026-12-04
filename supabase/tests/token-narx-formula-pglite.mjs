import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = file => readFile(new URL(file, import.meta.url), 'utf8');
const v2 = '../migrations/20270208000300_t2_token_narx_v2';
const base = '../migrations/20270208001500_t2_token_narx_formula_v1';
const extract = (source, start, end) => {
  const from = source.indexOf(start); const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, start); return source.slice(from, to + end.length);
};
const q = async (text, params) => (await db.query(text, params)).rows;
const code = async (text, params) => (await q(text, params))[0].r;
await db.exec(`create role anon; create role authenticated; create role service_role;
  create table public.t2_azolik(id serial primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text);
  insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values (1, 10, 'superadmin', 'faol'), (2, 10, 'boss', 'faol');
  create function public.t2_platforma_superadmin(p bigint) returns boolean language sql as 'select p = 1';
  create table public.audit_fix(amal text, tafsilot text);
  create function public.t2_audit_yoz(bigint, text, text, bigint, text, text, text) returns void language sql as
    'insert into public.audit_fix values ($3, $5)';`);
const panel = await sql('../migrations/20261105300000_t2_boshqaruv_panel_v1.sql');
await db.exec(extract(panel, 'create or replace function public._t2_boshqaruv_tekshir(', '\nend $$;'));
await db.exec(await sql(v2 + '.sql'));
const apply = async () => db.exec(await sql(base + '.sql'));
await apply();
await apply(); // qayta qo'llash xavfsiz
await db.exec((await sql(base + '.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, ''));

// Seed: shakl tayyor, raqamlar 0 / tasdiqlanmagan.
const seed = await q(`select amal_kodi, formula_turi, x_manba, baza, stavka, holat, pogonalar from public.t2_token_narx_tolovchi where formula_turi is not null order by 1`);
assert.deepEqual(seed.map(r => r.amal_kodi), ['f2_hujjat', 'f3_hujjat']);
assert.ok(seed.every(r => r.holat === 'tasdiqlanmagan' && Number(r.baza) === 0 && Number(r.stavka) === 0 && r.x_manba === 'summa'));

const hisob = (a, x, p = 'hujjat_yasovchi') => code('select public.t2_token_narx_hisob_v1($1,$2,$3) as r', [a, p, x]);
assert.equal((await hisob('yoq', 5)).code, 'TOPILMADI');
assert.equal((await hisob('f2_hujjat', -1)).code, 'QIYMAT_NOTOGRI');
const bep = await hisob('hujjat_imzo', 100, 'hech_kim');
assert.equal(bep.bepul, true); assert.equal(Number(bep.narx), 0);
// Formula yo'q qator -> qatiy token.
assert.equal(Number((await hisob('tolov_yoz', 999, 'gc')).narx), 0);

// Tasdiq: faqat superadmin, idempotent, CHECK -> QIYMAT_NOTOGRI.
const tasdiq = (actor, a, f, o) => code('select public.t2_token_narx_formula_tasdiqla_v1($1,$2,$3,$4,$5) as r', [actor, a, 'hujjat_yasovchi', f, o]);
const pog = { formula_turi: 'pogona', x_manba: 'summa', baza: 2, pogonalar: [{ gacha: 100, stavka: 0.5 }, { gacha: 1000, stavka: 0.2 }, { stavka: 0.1 }], min_narx: 5, max_narx: 400 };
await assert.rejects(tasdiq(2, 'f2_hujjat', pog, randomUUID()), /SUPERADMIN_KERAK/);
assert.equal((await tasdiq(1, 'f2_hujjat', pog, null)).code, 'OPERATION_REQUIRED');
assert.equal((await tasdiq(1, 'f2_hujjat', null, randomUUID())).code, 'QIYMAT_NOTOGRI');
assert.equal((await tasdiq(1, 'hujjat_imzo', pog, randomUUID())).code, 'TOPILMADI'); // to'lovchi hech_kim
for (const bad of [
  { ...pog, pogonalar: [{ gacha: 100, stavka: 0.5 }, { gacha: 50, stavka: 0.1 }] },   // o'smaydi
  { ...pog, pogonalar: [{ stavka: 0.5 }, { gacha: 50, stavka: 0.1 }] },                // cheksiz oxirida emas
  { ...pog, pogonalar: [{ gacha: 100, stavka: -1 }] },                                 // manfiy stavka
  { ...pog, pogonalar: { gacha: 1 } },                                                 // massiv emas
  { ...pog, pogonalar: [{ gacha: 'a', stavka: 1 }] },
  { ...pog, min_narx: 50, max_narx: 10 },                                              // min > max
  { ...pog, x_manba: 'pul' },
  { ...pog, x_manba: null },
  { ...pog, formula_turi: 'kvadrat' },
  { ...pog, baza: -1 },
  { formula_turi: 'pogona', x_manba: 'summa' },                                        // pogonalar yo'q
  { ...pog, baza: 'abc' },
]) assert.equal((await tasdiq(1, 'f2_hujjat', bad, randomUUID())).code, 'QIYMAT_NOTOGRI', JSON.stringify(bad));
assert.equal((await q(`select holat from public.t2_token_narx_tolovchi where amal_kodi='f2_hujjat'`))[0].holat, 'tasdiqlanmagan', 'noto\'g\'ri formula hech narsa yozmaydi');
const op = randomUUID();
assert.equal((await tasdiq(1, 'f2_hujjat', pog, op)).idempotent, false);
assert.equal((await tasdiq(1, 'f2_hujjat', { ...pog, baza: 99 }, op)).idempotent, true);
assert.equal((await q(`select * from public.audit_fix where amal='formula_tasdiq'`)).length, 1);

// Pog'onali marginal hisob: baza 2; 0..100 x0.5, 100..1000 x0.2, 1000+ x0.1; min 5, max 400.
const n = async x => Number((await hisob('f2_hujjat', x)).narx);
assert.equal(await n(0), 5);                       // 2 -> min 5
assert.equal(await n(50), 27);                     // 2 + 25
assert.equal(await n(100), 52);                    // 2 + 50
assert.equal(await n(600), 152);                   // 2 + 50 + 100
assert.equal(await n(1000), 232);                  // 2 + 50 + 180
assert.equal(await n(1500), 282);                  // 232 + 50
assert.equal(await n(10000), 400);                 // max
const r = await hisob('f2_hujjat', 10000);
assert.equal(r.chegara, 'max'); assert.equal(r.tasdiqlangan, true); assert.equal(r.x_manba, 'summa');
// Noma'lum X -> min, bayroq; hech qachon 0 emas.
const nom = await hisob('f2_hujjat', null);
assert.equal(Number(nom.narx), 5); assert.equal(nom.nomalum_x, true);

// Chiziqli + min yo'q: noma'lum X -> baza.
assert.equal((await tasdiq(1, 'f3_hujjat', { formula_turi: 'chiziqli', x_manba: 'hajm', baza: 3, stavka: 0.25 }, randomUUID())).ok, true);
assert.equal(Number((await hisob('f3_hujjat', 40)).narx), 13);
assert.equal(Number((await hisob('f3_hujjat', null)).narx), 3);

// Bepul qotirilgan - formula ham yo'q (CHECK).
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set formula_turi='chiziqli', x_manba='summa' where amal_kodi='tasdiq'`), /bepul_formula/);
await assert.rejects(db.exec(`update public.t2_token_narx_tolovchi set baza=1 where amal_kodi='tasdiq'`), /bepul_formula/);

// Grantlar
const g = (await q(`select has_function_privilege('authenticated','public.t2_token_narx_hisob_v1(text,text,numeric)','execute') a,
  has_function_privilege('anon','public.t2_token_narx_formula_tasdiqla_v1(bigint,text,text,jsonb,uuid)','execute') b,
  has_function_privilege('service_role','public.t2_token_narx_hisob_v1(text,text,numeric)','execute') s`))[0];
assert.deepEqual(g, { a: false, b: false, s: true });

// Rollback: tasdiqlangan qator saqlanadi, tasdiqlanmagan seed o'chadi; #886 jadvali butun.
await db.exec(`update public.t2_token_narx_tolovchi set holat='tasdiqlanmagan', token=0 where amal_kodi='f3_hujjat'`);
await db.exec(await sql(base + '.rollback.sql'));
assert.deepEqual((await q(`select amal_kodi from public.t2_token_narx_tolovchi where amal_kodi in ('f2_hujjat','f3_hujjat')`)).map(x => x.amal_kodi), ['f2_hujjat']);
assert.equal((await q(`select count(*)::int c from information_schema.columns where table_name='t2_token_narx_tolovchi' and column_name in ('formula_turi','pogonalar','baza')`))[0].c, 0);
assert.equal((await q(`select count(*)::int c from pg_proc where proname in ('t2_token_narx_hisob_v1','t2_token_narx_formula_tasdiqla_v1','_t2_token_narx_pogona_togri')`))[0].c, 0);
assert.ok((await q('select count(*)::int c from public.t2_token_narx_tolovchi'))[0].c >= 60);
await apply();
assert.equal((await q(`select count(*)::int c from public.t2_token_narx_tolovchi where formula_turi is not null`))[0].c, 1); // f3 qayta seed; f2 tasdiqlangan qator formulasiz qoldi
console.log('token-narx-formula pglite OK');
