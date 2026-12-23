// NARX-DINAMIKA-F2: t2_ombor_prixod_v3 — prixod + haqiqiy xarid kuzatuvi (sintetik PGlite; prodga tegmaydi).
// Haqiqiy fayllar: F1 migratsiya, 20270107000000 (t2_ombor_yozuv_v2), 20270201000200 (v3). Fixture: tenant/a'zolik/audit/ombor kirish/qoldiq.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/prixod-narx-kuzatuv-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditFkSql, AUDIT_FK_MIGRATSIYA } from './lib/audit-fk.mjs';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = (file) => readFile(new URL(file, import.meta.url), 'utf8');
const extract = (source, start, end) => {
  const from = source.indexOf(start); const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `extract: ${start}`); return source.slice(from, to + end.length);
};
const q = async (text, params = []) => (await db.query(text, params)).rows;
const K = 1, A = 10, SK = 9;
// prixod(): narx / nds / xom ixtiyoriy
const prixod = async (o = {}, op = randomUUID()) => (await q(
  'select public.t2_ombor_prixod_v3($1,$2,$3,$4,$5,$6,$7::date,$8,$9,$10,$11,$12,$13,$14,$15,$16) as r',
  [o.actor ?? A, o.komp ?? K, SK, o.nom ?? 'Sement M400', o.birlik ?? 'tn', o.miqdor ?? 10, o.sana ?? '2026-12-01', o.postavshik ?? 'Ahmad MCHJ', null, null, null,
    o.narx ?? null, o.nds ?? null, o.xom ?? null, op, o.ishonch ?? null]))[0].r;
const cnt = async (t) => (await q(`select count(*)::int c from public.${t}`))[0].c;
const num = (v) => (v === null || v === undefined ? null : Number(v));

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key); insert into public.t2_kompaniya values (1),(2);
    create table public.t2_foydalanuvchi(id bigint primary key); insert into public.t2_foydalanuvchi values (10),(20);
    create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text);
    insert into public.t2_azolik values (1,10,'owner','faol'),(2,20,'owner','faol');
    create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint);
    create table public.audit_fix(hodisa text);
    create function public.t2_audit_yoz(bigint,text,text,bigint,text,text,text) returns void language sql as $$ insert into public.audit_fix values ($2) $$;
    -- ombor fixture: a'zo = kirish OK; qoldiq 0
    create function public.t2_ombor_kirish_v1(a bigint, k bigint, s bigint, yoz boolean) returns text language sql as
      $$ select case when exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = a and z.kompaniya_id = k and z.holat = 'faol') then 'OK' else 'FORBIDDEN' end $$;
    create function public.t2_ombor_guruh_qoldiq_v1(k bigint, s bigint, n text, b text) returns numeric language sql as $$ select 0::numeric $$;
    create table public.t2_sklad_harakat (
      id bigserial primary key, kompaniya_id bigint not null, obyekt_id bigint, operatsiya text not null, turi text, sana date, nomi text, birligi text,
      obyomi numeric, postavshik text, qabul_qiluvchi text, qabul_turi text, izoh text, holat text, manba text, kim text,
      c11_sklad_id bigint, c11_operation_id uuid, c11_request_hash text, c11_actor_id bigint, c11_manba_turi text, c11_sf_tasdiq text,
      c11_hedef_obyekt_id bigint, narx numeric);`);
  const reg = await sql('../migrations/20261013090000_t2_resurs_kategoriya_registry_v1.sql');
  await db.exec(extract(reg, 'create or replace function public.t2_resurs_nom_kalit', '$$;'));
  await db.exec(extract(reg, 'create or replace function public.t2_resurs_birlik_kalit', '$$;'));
  const azo = await sql('../migrations/20260903050000_t2_actor_azo_tekshir_remove_for_share_p0.sql');
  await db.exec(extract(azo, 'create or replace function public.t2_actor_kompaniya_azo_tekshir', 'end $function$;'));
  await db.exec(auditFkSql({ nusxa: 'insert into public.audit_fix values (p_amal_turi);' })); // audit FK proddagidek
  await db.exec(await sql('../migrations/20270201000100_t2_narx_kuzatuv_v1.sql'));
  await db.exec(await sql('../migrations/20270107000000_t2_ombor_kirim_narx_v1.sql'));
  const mig = '../migrations/20270201000200_t2_prixod_narx_kuzatuv_v1';
  await db.exec(await sql(mig + '.sql'));
  await db.exec((await sql(mig + '.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, ''));
  await db.exec(await sql(AUDIT_FK_MIGRATSIYA + '.sql'));

  // ── 1) QQS siz narx: prixod + kuzatuv BIR MARTA; harakat.narx = narx ──
  const op1 = randomUUID();
  let r = await prixod({ narx: 1200000, nds: 'nds_siz' }, op1);
  assert.equal(r.ok, true); assert.equal(r.kuzatuv.ok, true); assert.equal(r.kuzatuv.takror, false);
  let kz = await q('select * from public.t2_narx_kuzatuv');
  assert.equal(kz.length, 1);
  assert.equal(num(kz[0].narx), 1200000); assert.equal(kz[0].nds_holati, 'nds_siz'); assert.equal(kz[0].narx_xom, null);
  assert.equal(kz[0].manba_tur, 'prixod'); assert.equal(Number(kz[0].manba_id), Number(r.harakat_id)); assert.equal(kz[0].ishonch, 'kuzatilgan');
  assert.equal(kz[0].sana.toISOString().slice(0, 10), '2026-12-01'); assert.equal(kz[0].nom_key.length > 0, true);
  assert.equal(num((await q('select narx from public.t2_sklad_harakat where id = $1', [r.harakat_id]))[0].narx), 1200000);
  assert.equal((await q('select count(*)::int c from public.t2_narx_davr'))[0].c, 1, 'davr yangilandi');

  // ── 2) Idempotent qayta yuborish: ikkinchi prixod ham, ikkinchi kuzatuv ham yozilmaydi ──
  r = await prixod({ narx: 1200000, nds: 'nds_siz' }, op1);
  assert.equal(r.ok, true); assert.equal(r.takror, true); assert.equal(r.kuzatuv.takror, true);
  assert.equal(await cnt('t2_narx_kuzatuv'), 1); assert.equal(await cnt('t2_sklad_harakat'), 1);

  // ── 3) Narxsiz prixod: kuzatuv YOZILMAYDI, harakat.narx NULL (0 emas) ──
  r = await prixod({ nom: 'Armatura' });
  assert.equal(r.ok, true); assert.equal(r.kuzatuv, null);
  assert.equal(await cnt('t2_narx_kuzatuv'), 1);
  assert.equal((await q('select narx from public.t2_sklad_harakat where id = $1', [r.harakat_id]))[0].narx, null);
  r = await prixod({ nom: 'Armatura 2', narx: 0 });
  assert.equal(r.code, 'INVALID_INPUT', '0 narx — noma\'lum emas, rad'); assert.equal(await cnt('t2_narx_kuzatuv'), 1);
  r = await prixod({ nom: 'Armatura 3', narx: -5 });
  assert.equal(r.code, 'INVALID_INPUT');
  assert.equal(await cnt('t2_sklad_harakat'), 2, 'rad etilgan prixodlar yozilmadi');

  // ── 4) QQS bilan: xom + QQS siz ikkalasi majburiy; QQS hisoblanmaydi ──
  const h0 = await cnt('t2_sklad_harakat');
  r = await prixod({ nom: 'Beton', narx: 1000, nds: 'nds_bilan', xom: null });
  assert.equal(r.code, 'NARX_XOM_REQUIRED');
  r = await prixod({ nom: 'Beton', narx: 1000, nds: 'nds_bilan', xom: 900 });
  assert.equal(r.code, 'NARX_XOM_REQUIRED', 'xom < QQS siz — rad');
  assert.equal(await cnt('t2_sklad_harakat'), h0, 'QQS xatosida prixod ham yozilmadi'); assert.equal(await cnt('t2_narx_kuzatuv'), 1);
  r = await prixod({ nom: 'Beton', narx: 1000000, nds: 'nds_bilan', xom: 1120000 });
  assert.equal(r.ok, true); assert.equal(r.kuzatuv.ok, true);
  kz = await q(`select * from public.t2_narx_kuzatuv where nom_key like '%BETON%' or nom_key like '%beton%'`);
  assert.equal(kz.length, 1); assert.equal(num(kz[0].narx), 1000000); assert.equal(num(kz[0].narx_xom), 1120000); assert.equal(kz[0].nds_holati, 'nds_bilan');
  assert.equal(num((await q('select narx from public.t2_sklad_harakat where id = $1', [r.harakat_id]))[0].narx), 1000000, 'harakat.narx = QQS siz qiymat');

  // ── 4b) Hisoblangan QQS siz qiymat: ishonch taxminiy; tasdiqlangan/noto'g'ri qiymat rad; default kuzatilgan ──
  r = await prixod({ nom: 'Armatura A500', narx: 1000, nds: 'nds_bilan', xom: 1120, ishonch: 'taxminiy' });
  assert.equal(r.ok, true);
  assert.equal((await q('select ishonch from public.t2_narx_kuzatuv where manba_id = $1', [r.harakat_id]))[0].ishonch, 'taxminiy');
  assert.equal((await q(`select ishonch from public.t2_narx_kuzatuv where nom_key not like '%ARMATURA%' and nom_key not like '%armatura%' and nds_holati = 'nds_bilan' limit 1`))[0].ishonch, 'kuzatilgan');
  assert.equal((await prixod({ nom: 'Y', narx: 5, nds: 'nds_siz', ishonch: 'tasdiqlangan' })).code, 'INVALID_INPUT');

  // ── 5) QQS noma'lum: kuzatuv bor (nomalum), harakat.narx NULL, ishonch tasdiqlangan emas ──
  r = await prixod({ nom: 'Shebyon', narx: 250000 });
  assert.equal(r.ok, true); assert.equal(r.kuzatuv.ok, true);
  kz = await q(`select * from public.t2_narx_kuzatuv where manba_id = $1`, [r.harakat_id]);
  assert.equal(kz[0].nds_holati, 'nomalum'); assert.equal(num(kz[0].narx), 250000); assert.equal(kz[0].ishonch, 'kuzatilgan');
  assert.equal((await q('select narx from public.t2_sklad_harakat where id = $1', [r.harakat_id]))[0].narx, null);
  assert.equal((await prixod({ nom: 'X', narx: 5, nds: 'boshqa' })).code, 'INVALID_INPUT');

  // ── 6) joriy_v1 shu kuzatuvni «xarid» qatlami (daraja 2) sifatida ko'radi: manba_tur + sana + QQS holati ──
  const j = (await q(`select public.t2_narx_joriy_v1($1,null,$2,$3,null,'2026-12-03') as r`, [K, 'Sement M400', 'tn']))[0].r;
  assert.equal(num(j.narx), 1200000); assert.equal(j.manba, 'xarid'); assert.equal(j.daraja, 2); assert.equal(j.manba_tur, 'prixod');
  assert.equal(j.nds_holati, 'nds_siz'); assert.equal(j.sana, '2026-12-01');

  // ── 7) Tenant/aktor: boshqa kompaniya a'zosi yozolmaydi; boshqa kompaniya kuzatuvni ko'rmaydi ──
  r = await prixod({ actor: 20 });
  assert.notEqual(r.ok, true, 'a\'zo bo\'lmagan aktor');
  const j2 = (await q(`select public.t2_narx_joriy_v1(2,null,$1,$2,null,'2026-12-03') as r`, ['Sement M400', 'tn']))[0].r;
  assert.equal(j2.narx, null);

  // ── 8) Ruxsatlar ──
  const g = (await q(`select has_function_privilege('anon','public.t2_ombor_prixod_v3(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,numeric,text,numeric,uuid,text)','execute') a,
    has_function_privilege('service_role','public.t2_ombor_prixod_v3(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,numeric,text,numeric,uuid,text)','execute') s`))[0];
  assert.deepEqual(g, { a: false, s: true });

  // ── 9) Rollback fayli faqat v3 ni olib tashlaydi; kuzatuvlar qoladi ──
  const kBefore = await cnt('t2_narx_kuzatuv');
  await db.exec((await sql(mig + '.rollback.sql')).replace(/^begin;\s*/m, '').replace(/^commit;\s*/m, ''));
  assert.equal((await q(`select to_regprocedure('public.t2_ombor_prixod_v3(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,numeric,text,numeric,uuid,text)') as p`))[0].p, null);
  assert.equal(await cnt('t2_narx_kuzatuv'), kBefore);
  console.log('prixod-narx-kuzatuv-pglite: OK');
} finally { await db.close(); }
