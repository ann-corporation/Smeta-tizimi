// 20270218110000_t2_yuk_reys_yakun_v1 — pglite qabul testi (prodga TEGMAYDI). Haqiqiy migratsiya, acceptance va rollback fayllari yuklanadi;
// rol funksiyasi va t2_xarajat_kirit_v1 asl migratsiyalardan kesib olinadi, jadvallar — minimal stub. Audit chegarasi: lib/audit-fk.mjs.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/yuk-reys-yakun-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditFkSql } from './lib/audit-fk.mjs';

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
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, ism text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text);
  create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text);
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint);
  create table public.t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, rol text);
  create function public.t2_permission_allowed_v2(p_k bigint, p_a bigint, p_p text) returns boolean language sql stable as $$
    select exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a
      and (rol = 'boss' or rol = 'taminotchi' and p_p like 'procurement.%')) $$;
  create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns void language plpgsql as $$
    begin if not exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language plpgsql as $$
    begin if not public.t2_permission_allowed_v2(p_k, p_a, p_p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create table public.t2_buyurtma(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, holat text, yetkazish_narx numeric);
  create table public.t2_erp_taminot(id bigint primary key, kompaniya_id bigint, obyekt_id bigint);
  create table public.t2_xarajat(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, shartnoma_id bigint, sana date, kat text, toifa text,
    summa numeric, manba text, hujjat_ref text, izoh text, operation_id uuid unique, kim text, holat text not null default 'faol');
  create table public.t2_yb_tashuvchi(id bigint primary key, foydalanuvchi_id bigint, kompaniya_id bigint, tur text);
  create table public.t2_yb_yuk(id bigint primary key, kompaniya_id bigint, nom text, buyurtma_id bigint, zayavka_id bigint);
  create table public.t2_yb_bron(id bigint primary key, yuk_id bigint, tashuvchi_id bigint, haydovchi_id bigint, narx_qqs_siz numeric, qqs_foiz numeric, holat text, qadam text,
    yaratildi timestamptz default now(), keldi_vaqt timestamptz, yuklandi_vaqt timestamptz, yetkazildi_vaqt timestamptz);
  create table public.t2_yb_dalil(id bigint primary key, bron_id bigint, tur text, r2_kalit text, yaratildi timestamptz default now());
  create function public._t2_yb_son(p jsonb, k text) returns numeric language sql as $$ select (p ->> k)::numeric $$;
  create function public._t2_yb_tashuvchi_ruxsat(t public.t2_yb_tashuvchi, p_a bigint) returns boolean language sql stable as $$ select t.foydalanuvchi_id = p_a $$;
`);
await db.exec(auditFkSql());
await db.exec(extract(await sql('20270212013400_t2_yuk_bitim_hujjat_v1.sql'), 'create or replace function public._t2_yb_reys_rol_v1(', ['\nend $$;']));
await db.exec(extract(await sql('20261107030000_t2_xarajat_pul_v1.sql'), 'create or replace function public.t2_xarajat_kirit_v1(', ['end $fn$;']));
await db.exec(await sql('20270218110000_t2_yuk_reys_yakun_v1.sql'));
await db.exec(await sql('20270218110000_t2_yuk_reys_yakun_v1.acceptance.sql'));
ok('migratsiya va acceptance');

// Sintetik: 1 Qurilish (boss 1, taminotchi 2), 2 begona (boss 9), tashuvchi 3, haydovchi 4.
await db.exec(`
  insert into public.t2_foydalanuvchi(ism) select 'u' || g from generate_series(1, 9) g;
  insert into public.t2_kompaniya(nom) values ('Qurilish'), ('Begona');
  insert into public.t2_obyekt values (10, 1, 'Obyekt A'), (20, 2, 'Begona obyekt');
  insert into public.t2_azolik values (1, 1, 'boss'), (2, 1, 'taminotchi'), (9, 2, 'boss');
  insert into public.t2_buyurtma values (100, 1, 10, 'topshirildi', null), (101, 1, 10, 'topshirildi', 50000);
  insert into public.t2_yb_tashuvchi values (1, 3, null, 'yakka');
  insert into public.t2_yb_yuk values (1, 1, 'Sement', 100, null), (2, 1, 'Qum', 101, null), (3, 1, 'Shagal', null, null);
  insert into public.t2_yb_bron(id, yuk_id, tashuvchi_id, haydovchi_id, narx_qqs_siz, qqs_foiz, holat, qadam, yetkazildi_vaqt) values
    (5, 1, 1, 4, 1500000, 12, 'yopildi', 'yetkazdi', '2026-12-10 22:00+00'), (6, 2, 1, 4, 700000, 12, 'yetkazildi', 'yetkazdi', now()), (7, 3, 1, 4, 100000, 0, 'bron', 'bron', null);
  insert into public.t2_yb_dalil(id, bron_id, tur, r2_kalit) values (11, 5, 'yuklash', 'yb/u3/a.jpg'), (12, 5, 'yetkazish', 'yb/u3/b.jpg');
`);

let r = await call('t2_yb_p4_yakun_v1', 1, 5);
assert.equal(r.ok, true); assert.equal(r.dalillar.length, 2); assert.equal(r.dalillar[0].r2_kalit, undefined);
assert.equal(Number(r.pul.narx_qqs_siz), 1500000); assert.equal(r.pul.obyekt.nom, 'Obyekt A'); assert.equal(r.pul.xarajat, null); assert.equal(r.pul.yoza_oladi, true);
ok('yuk egasi: fotolar (kalitsiz), narx, obyekt');
r = await call('t2_yb_p4_yakun_v1', 4, 5);
assert.equal(r.mening_rolim, 'haydovchi'); assert.equal(r.pul, null); assert.equal(r.dalillar.length, 2);
r = await call('t2_yb_p4_yakun_v1', 3, 5);
assert.equal(r.mening_rolim, 'tashuvchi'); assert.equal(r.pul, null);
assert.equal((await call('t2_yb_p4_yakun_v1', 9, 5)).code, 'BRON_TOPILMADI');
ok('haydovchi/tashuvchi: pul bloki yo\'q; begona: topilmadi');
assert.equal((await call('t2_yb_p4_dalil_ol_v1', 4, 11)).r2_kalit, 'yb/u3/a.jpg');
assert.equal((await call('t2_yb_p4_dalil_ol_v1', 9, 11)).code, 'DALIL_TOPILMADI');
assert.equal((await call('t2_yb_p4_dalil_ol_v1', 1, 999)).code, 'DALIL_TOPILMADI');
ok('foto kaliti faqat reys qatnashchisiga');

const yoz = (k, a, d) => call('t2_yb_p4_xarajat_yoz_v1', k, a, randomUUID(), JSON.stringify(d));
await assert.rejects(yoz(1, 2, { bron_id: 5 }), /PERMISSION_DENIED/);
assert.equal((await yoz(2, 9, { bron_id: 5 })).code, 'BRON_TOPILMADI');
assert.equal((await yoz(1, 1, { bron_id: 7 })).code, 'YETKAZILMAGAN');
ok('financial.write kerak; begona kompaniya va yetkazilmagan reys rad');
r = await yoz(1, 1, { bron_id: 5 });
assert.equal(r.ok, true); assert.equal(r.takror, false);
r = await yoz(1, 1, { bron_id: 5 });
assert.equal(r.takror, true);
const x = await q('select obyekt_id, kat, summa, sana::text as sana, hujjat_ref from public.t2_xarajat');
assert.equal(x.length, 1); assert.equal(Number(x[0].obyekt_id), 10); assert.equal(x[0].kat, 'МАШ'); assert.equal(Number(x[0].summa), 1500000);
assert.equal(x[0].sana, '2026-12-11', 'sana Toshkent bo\'yicha'); assert.equal(x[0].hujjat_ref, 'ЮТ-5');
assert.ok((await call('t2_yb_p4_yakun_v1', 1, 5)).pul.xarajat.id);
ok('bir reys — bitta xarajat, summa o\'zgarishsiz, raqam ЮТ-5');
assert.equal((await yoz(1, 1, { bron_id: 6 })).code, 'YETKAZISH_NARXI_BOR');
assert.equal((await yoz(1, 1, { bron_id: 6, tasdiq_yetkazish: true })).ok, true);
ok('buyurtmada yetkazish narxi bo\'lsa ochiq tasdiq kerak');

await db.exec(await sql('20270218110000_t2_yuk_reys_yakun_v1.rollback.sql'));
assert.equal((await one(`select count(*)::int as c from pg_proc where proname like 't2_yb_p4_%'`)).c, 0);
ok('rollback');
console.log(n + ' tekshiruv o\'tdi');
await db.close();
