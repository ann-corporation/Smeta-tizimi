// Q1 (20270208000800) - pglite: platforma oylik xarajatlari. Sintetik, prodga ulanmaydi.
// Tekshiradi: faqat superadmin; NULL summa = noma'lum (jami ham NULL); manfiy rad; (oy, manba, nom) bitta yozuv - qayta saqlash yangilaydi;
// operation_id idempotent; audit; grantlar; acceptance; rollback; qayta qo'llash.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/platforma-xarajat-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s, p) => (await db.query(s, p)).rows;
const r = async (s, p) => (await q(s, p))[0].r;
const NOM = '20270208000800_t2_platforma_xarajat_v1';
let ok = 0; const t = (c, n) => { assert.ok(c, n); ok++; console.log('OK  ', n); };

try {
  await db.exec(`create role service_role; create role anon; create role authenticated;
    create table public.t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text);
    insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (1, 100, 'superadmin', 'faol'), (2, 200, 'boss', 'faol');
    create function public.t2_platforma_superadmin(bigint) returns boolean language sql as 'select $1 = 1';
    create table public.audit_fix (kid bigint, amal text, obyekt text, id bigint, matn text);
    create function public.t2_audit_yoz(bigint, text, text, bigint, text, text, text) returns void language sql
      as 'insert into public.audit_fix values ($1, $2, $3, $4, $5)';`);
  const panel = await sql('../migrations/20261105300000_t2_boshqaruv_panel_v1.sql');
  const a = panel.indexOf('create or replace function public._t2_boshqaruv_tekshir(');
  await db.exec(panel.slice(a, panel.indexOf('end $$;', a) + 7));
  const mig = await sql(`../migrations/${NOM}.sql`);
  await db.exec(mig);

  const saqla = (actor, oy, manba, nom, summa, val, op) =>
    r('select public.t2_boshqaruv_xarajat_saqla_v1($1,$2,$3,$4,$5,$6,null,$7) as r', [actor, oy, manba, nom, summa, val, op]);
  const royxat = (actor) => r('select public.t2_boshqaruv_xarajat_royxat_v1($1, null, null) as r', [actor]);

  await assert.rejects(saqla(2, '2026-12-01', 'supabase', 'Pro', 25, 'USD', randomUUID()), /SUPERADMIN_KERAK/); t(true, 'superadmin emas -> rad');
  await assert.rejects(royxat(null), /SUPERADMIN_KERAK/); t(true, 'actor yo\'q -> rad');
  const op1 = randomUUID();
  const s1 = await saqla(1, '2026-12-15', 'supabase', 'Pro', 25, 'USD', op1);
  t(s1.ok && s1.yangi === true, 'yangi yozuv (oy boshiga keltiriladi)');
  t((await saqla(1, '2026-12-15', 'supabase', 'Pro', 99, 'USD', op1)).idempotent === true, 'takror operation_id - idempotent, qiymat o\'zgarmaydi');
  const s2 = await saqla(1, '2026-12-01', 'supabase', ' Pro ', 30, 'USD', randomUUID());
  t(s2.ok && s2.yangi === false && s2.id === s1.id, '(oy, manba, nom) bitta yozuv - qayta saqlash yangilaydi');
  t((await saqla(1, '2026-12-01', 'cloudflare_r2', 'R2', -1, 'USD', randomUUID())).code === 'SUMMA_NOTOGRI', 'manfiy summa rad');
  t((await saqla(1, '2026-12-01', 'noma', 'X', 1, 'USD', randomUUID())).code === 'QIYMAT_NOTOGRI', 'noma\'lum manba rad');
  t((await saqla(1, '2026-12-01', 'ai_openrouter', 'AI', null, 'USD', randomUUID())).ok, 'NULL summa (noma\'lum) saqlanadi');
  await saqla(1, '2026-12-01', 'claude_obuna', 'Max', 2500000, 'UZS', randomUUID());
  const l = await royxat(1);
  t(l.qatorlar.length === 3, 'ro\'yxat: 3 yozuv');
  t(l.jami.USD.summa === null && l.jami.USD.nomalum_soni === 1, 'USD jami: noma\'lum bor -> NULL (0 emas)');
  t(Number(l.jami.UZS.summa) === 2500000, 'UZS jami alohida');
  t(Number(l.qatorlar.find((x) => x.manba === 'supabase').summa) === 30, 'yangilangan qiymat');
  t((await q(`select count(*)::int c from public.audit_fix where amal = 'platforma_xarajat'`))[0].c === 4, 'har saqlash audit qilinadi (idempotent emas)');
  const g = (await q(`select has_function_privilege('authenticated','public.t2_boshqaruv_xarajat_royxat_v1(bigint,date,date)','execute') a,
    has_table_privilege('authenticated','public.t2_platforma_xarajat','select') b,
    has_function_privilege('service_role','public.t2_boshqaruv_xarajat_saqla_v1(bigint,date,text,text,numeric,text,text,uuid)','execute') c`))[0];
  t(!g.a && !g.b && g.c, 'grantlar: faqat service_role');
  for (const blok of (await sql(`../migrations/${NOM}.acceptance.sql`)).split(/;\s*\n/).map((s) => s.trim()).filter((s) => /select/i.test(s))) {
    const row = (await q(blok.replace(/^(--[^\n]*\n)+/, '')))[0]; t(row.ok === true, `acceptance ${row.t}`);
  }
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  t((await q(`select to_regclass('public.t2_platforma_xarajat') r`))[0].r === null, 'rollback');
  await db.exec(mig); await db.exec(mig);
  t((await royxat(1)).qatorlar.length === 0, 'qayta qo\'llash idempotent');
  console.log(`\n${ok} OK, 0 FAIL`);
} catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await db.close(); }
