// pglite: 20261203000500 (haqiqiy) + 20270203000500 (yangi) + acceptance. Hech qanday haqiqiy baza/tarmoq YO'Q.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = file => readFile(new URL(file, import.meta.url), 'utf8');
const eski = '../migrations/20261203000500_t2_hujjat_eslatma_cron_v1';
const yangi = '../migrations/20270203000500_t2_outbox_yetkazish_v1';
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text);
    create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text not null, holat text not null default 'faol');
    create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, holat text, rol text);
    create table public.t2_outbox(id bigint generated always as identity primary key, kompaniya_id bigint, mavzu text not null, entity_jadval text not null, entity_id bigint not null, yaratildi timestamptz not null default now());
    create table public.t2_bildirishnoma(
      id bigint generated always as identity primary key, foydalanuvchi_id bigint not null references public.t2_foydalanuvchi(id),
      kompaniya_id bigint, outbox_id bigint not null references public.t2_outbox(id), mavzu text not null, sarlavha_kalit text not null,
      parametrlar jsonb not null default '{}'::jsonb, havola text, oqildi timestamptz, yaratildi timestamptz not null default now(),
      unique (foydalanuvchi_id, outbox_id));`);
  await db.exec(await sql(eski + '.sql'));   // haqiqiy avvalgi migratsiya (pg_cron yo'q — faqat ogohlantirish)
  await db.exec(await sql(yangi + '.sql'));
  await db.exec(await sql(yangi + '.sql'));  // idempotent: ikkinchi marta xatosiz
  await db.exec((await sql(yangi + '.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, ''));
  // Rollback ham xatosiz ishlaydi va push jadvallari ketadi.
  await db.exec(await sql(yangi + '.rollback.sql'));
  assert.equal((await db.query(`select to_regclass('public.t2_bildirishnoma_qurilma') as a, to_regclass('public.t2_bildirishnoma_push') as b`)).rows[0].a, null);
  console.log('outbox-yetkazish-pglite: OK');
} finally { await db.close?.(); }
