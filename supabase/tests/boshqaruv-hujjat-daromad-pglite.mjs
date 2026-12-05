// Q1 (20270208001400) - pglite: superadmin pult, hujjat daromadi (oy x kompaniya x amal, sof token). Sintetik, prodga ulanmaydi.
// Tekshiradi: faqat superadmin; sof = sarf - qaytarish; oy chegaralari (NULL = ochiq); amal NULL; token_som NULL (noma'lum) != 0;
// tartib; grantlar; acceptance; rollback.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/boshqaruv-hujjat-daromad-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s, p) => (await db.query(s, p)).rows;
const r = async (s, p) => (await q(s, p))[0].r;
const NOM = '20270208001400_t2_boshqaruv_hujjat_daromad_v1';
const SIG = 'public.t2_boshqaruv_hujjat_daromad_v1(bigint,date,date)';
let ok = 0; const t = (c, n) => { assert.ok(c, n); ok++; console.log('OK  ', n); };
const slice = (src, head) => { const a = src.indexOf(head); assert.ok(a >= 0, head); return src.slice(a, src.indexOf('end $$;', a) + 7); };
const uid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

try {
  await db.exec(`create role service_role; create role anon; create role authenticated;
    create table public.t2_kompaniya (id bigint primary key, nom text);
    create table public.t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text);
    create table public.t2_token_sozlama (id int primary key default 1 check (id = 1), token_som numeric(12,2) not null default 100 check (token_som > 0));
    create table public.t2_token_harakat (id bigint generated always as identity primary key, kompaniya_id bigint not null, foydalanuvchi_id bigint,
      miqdor numeric(14,2) not null check (miqdor <> 0), tur text not null, amal text, birlik_soni numeric(14,2), izoh text,
      operation_id uuid not null unique, bogliq_operation_id uuid, yaratildi timestamptz not null default now());
    create unique index on public.t2_token_harakat(bogliq_operation_id) where tur = 'qaytarish';
    create function public.t2_platforma_superadmin(bigint) returns boolean language sql as 'select $1 = 1';
    insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (1, 10, 'superadmin', 'faol'), (2, 20, 'admin', 'faol');
    insert into public.t2_kompaniya values (10, 'Platforma'), (20, 'Katta'), (30, 'Kichik');`);
  const panel = await sql('../migrations/20261105300000_t2_boshqaruv_panel_v1.sql');
  await db.exec(slice(panel, 'create or replace function public._t2_boshqaruv_tekshir('));
  const mig = await sql(`../migrations/${NOM}.sql`);
  await db.exec(mig);
  const rpc = (actor, a = null, b = null) => r(`select public.t2_boshqaruv_hujjat_daromad_v1($1,$2,$3) as r`, [actor, a, b]);
  const ins = (n, komp, miqdor, tur, amal, birlik, bogliq, sana) => db.query(
    `insert into public.t2_token_harakat (kompaniya_id, miqdor, tur, amal, birlik_soni, operation_id, bogliq_operation_id, yaratildi) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [komp, miqdor, tur, amal, birlik, uid(n), bogliq ? uid(bogliq) : null, sana]);

  await assert.rejects(rpc(2), /SUPERADMIN_KERAK/); t(true, 'superadmin emas -> rad');
  await assert.rejects(rpc(null), /SUPERADMIN_KERAK/); t(true, "actor yo'q -> rad");

  // token_som: qator yo'q -> NULL (0 emas), bo'sh daftar -> bo'sh ro'yxat
  const e = await rpc(1);
  t(e.ok === true && Array.isArray(e.qatorlar) && e.qatorlar.length === 0, "bo'sh daftar -> qatorlar []");
  t(e.token_som === null, "token_som noma'lum -> NULL (0 emas)");
  await db.exec(`insert into public.t2_token_sozlama(id, token_som) values (1, 150)`);
  t(Number((await rpc(1)).token_som) === 150, 'token_som sozlamadan');

  // Ma'lumot. 2026-10: komp 20 f2_hujjat x3 (1 tasi to'liq qaytarilgan), komp 30 hujjat x1; 2026-11: komp 20 f2_hujjat x1, amal NULL x2; 2026-12: komp 20 hujjat x1
  await ins(1, 20, -300, 'sarf', 'f2_hujjat', 100, null, '2026-10-05T10:00:00Z');
  await ins(2, 20, -200, 'sarf', 'f2_hujjat', 50, null, '2026-10-20T10:00:00Z');
  await ins(3, 20, -100, 'sarf', 'f2_hujjat', 20, null, '2026-10-31T10:00:00Z');
  await ins(4, 20, 100, 'qaytarish', 'f2_hujjat', null, 3, '2026-11-01T01:00:00Z');   // oy chegarasidan o'tgan qaytarish: sarf oyiga yoziladi
  await ins(5, 30, -80, 'sarf', 'hujjat', null, null, '2026-10-10T10:00:00Z');
  await ins(6, 20, -50, 'sarf', 'f2_hujjat', 10, null, '2026-11-15T10:00:00Z');
  await ins(7, 20, -40, 'sarf', null, null, null, '2026-11-16T10:00:00Z');
  await ins(8, 20, -10, 'sarf', null, null, null, '2026-11-17T10:00:00Z');
  await ins(9, 20, -70, 'sarf', 'hujjat', null, null, '2026-12-02T10:00:00Z');
  await ins(10, 20, 500, 'toldirish', null, null, null, '2026-10-01T00:00:00Z');         // sarf emas — hisobga kirmaydi
  await ins(11, 20, 5, 'bonus', null, null, null, '2026-10-02T00:00:00Z');

  const all = await rpc(1);
  const key = (z) => `${z.oy}|${z.kompaniya_id}|${z.amal}`;
  t(all.qatorlar.map((z) => key(z)).join(' ') ===
    '2026-12-01|20|hujjat 2026-11-01|20|f2_hujjat 2026-11-01|20|null 2026-10-01|20|f2_hujjat 2026-10-01|30|hujjat',
    'tartib: oy desc, token desc (guruhlar: oy x kompaniya x amal)');
  const row = (oy, k, a) => all.qatorlar.find((z) => z.oy === oy && z.kompaniya_id === k && z.amal === a);
  const o = row('2026-10-01', 20, 'f2_hujjat');
  t(o.soni === 3 && Number(o.token) === 500 && o.qaytarilgan_soni === 1 && Number(o.birlik) === 170 && o.kompaniya === 'Katta',
    'net = sarf - qaytarish: (300+200+100) - 100 = 500; soni=3 (sarf qatorlari), qaytarilgan_soni=1, birlik=170');
  t(row('2026-11-01', 20, 'f2_hujjat').soni === 1 && Number(row('2026-11-01', 20, 'f2_hujjat').token) === 50, "qaytarish keyingi oyga yozilmaydi: noyabr 50");
  const nul = row('2026-11-01', 20, null);
  t(nul && nul.amal === null && nul.soni === 2 && Number(nul.token) === 50 && nul.birlik === null, "amal NULL NULL qoladi; birlik hammasi NULL -> NULL (0 emas)");
  const k30 = row('2026-10-01', 30, 'hujjat');
  t(Number(k30.token) === 80 && k30.birlik === null && k30.qaytarilgan_soni === 0 && k30.kompaniya === 'Kichik', 'boshqa kompaniya alohida; qaytarilmagan = 0 soni');
  t(all.qatorlar.every((z) => Number(z.token) >= 0), 'token musbat');
  t(!all.qatorlar.some((z) => z.oy === '2026-09-01'), "qatori yo'q oy ro'yxatda yo'q (0 bilan to'ldirilmaydi)");

  // To'liq qaytarilgan sarf: token 0, soni hisobda, qaytarilgan_soni 1
  await ins(12, 30, -60, 'sarf', 'smeta_import', 7, null, '2026-08-03T10:00:00Z');
  await ins(13, 30, 60, 'qaytarish', 'smeta_import', null, 12, '2026-08-03T10:05:00Z');
  const full = (await rpc(1)).qatorlar.find((z) => z.oy === '2026-08-01');
  t(full.soni === 1 && Number(full.token) === 0 && full.qaytarilgan_soni === 1, "to'liq qaytarilgan sarf: token 0, soni 1, qaytarilgan 1");

  // Oy chegaralari (kunning qaysi sanasi berilmasin, oyning boshiga keltiriladi)
  const oy = async (a, b) => [...new Set((await rpc(1, a, b)).qatorlar.map((z) => z.oy))].join(' ');
  t(await oy('2026-10-15', '2026-11-03') === '2026-11-01 2026-10-01', "[oktyabr, noyabr] oraliq, kun e'tiborga olinmaydi (oy to'liq)");
  t(await oy('2026-11-01', null) === '2026-12-01 2026-11-01', "p_oy_gacha NULL = ochiq tepadan");
  t(await oy(null, '2026-08-31') === '2026-08-01', "p_oy_dan NULL = ochiq pastdan");
  t(await oy('2026-11-15', '2026-10-01') === '', "teskari oraliq = bo'sh");
  t(await oy('2026-12-01', '2026-12-31') === '2026-12-01', "bitta oy");
  t(await oy() === '2026-12-01 2026-11-01 2026-10-01 2026-08-01', 'ikkalasi NULL = hammasi');

  const g = (await q(`select has_function_privilege('authenticated','${SIG}','execute') a, has_function_privilege('anon','${SIG}','execute') b,
    has_function_privilege('service_role','${SIG}','execute') c`))[0];
  t(!g.a && !g.b && g.c, 'grantlar: faqat service_role');
  for (const blok of (await sql(`../migrations/${NOM}.acceptance.sql`)).split(/;\s*\n/).map((s) => s.trim()).filter((s) => /select/i.test(s))) {
    const rw = (await q(blok.replace(/^(--[^\n]*\n)+/, '')))[0]; t(rw.ok === true, `acceptance ${rw.t}`);
  }
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  t((await q(`select to_regprocedure('${SIG}') r`))[0].r === null, "rollback: funksiya o'chdi");
  await db.exec(mig);
  t((await rpc(1)).qatorlar.length === 6, "qayta qo'llash ishlaydi");
  console.log(`\n${ok} OK, 0 FAIL`);
} catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await db.close(); }
