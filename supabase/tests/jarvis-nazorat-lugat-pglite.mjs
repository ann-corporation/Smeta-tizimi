// 20270218130000_t2_jarvis_haftalik_nazorat_v1 va undan keyingi 20270219170100 (narx_tannarx): sintetik PGlite. Yangi lug'at sanaydi, har vositaning yorlig'i bor, rollback avvalgi ta'rifni tiklaydi.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = file => readFile(new URL(file, import.meta.url), 'utf8');
const body = async file => (await sql(file)).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, '');
const extract = (source, start, end) => { const from = source.indexOf(start), to = source.indexOf(end, from); assert.ok(from >= 0 && to > from); return source.slice(from, to + end.length); };
const names = [...(await sql('../../frontend/src/lib/jarvis/tool-registry.ts')).matchAll(/^  ([a-z0-9_]+): \{ mode: 'read'/gm)].map(m => m[1]);
const migration = '../migrations/20270218130000_t2_jarvis_haftalik_nazorat_v1', keyingi = '../migrations/20270219170100_t2_jarvis_haftalik_tannarx_v1';
try {
  await db.exec(`begin; set local timezone='UTC';
    create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key);
    create table public.t2_agent_profile(kod text primary key);
    insert into public.t2_agent_profile values ('platform_orchestrator');
    insert into public.t2_kompaniya select generate_series(1,8);
    create function public.t2_agent_scope_guard_v1(bigint,bigint) returns jsonb language sql as
      'select case when $1=7 and $2 is null then ''{"ok":true}''::jsonb else ''{"ok":false,"code":"GLOBAL_SCOPE_DENIED"}''::jsonb end';
    create table public.t2_tajriba_sozlama(kompaniya_id bigint primary key, oqish boolean, hissa boolean);
    insert into public.t2_tajriba_sozlama select i,true,true from generate_series(1,8) i;
    create table public.t2_friksiya(kun date, kompaniya_id bigint, sahifa text, amal text, hodisa text, kod text, soni bigint);
    create table public.t2_friksiya_hafta(hafta date, kompaniya_id bigint, sahifa text, amal text, hodisa text, kod text, soni bigint);`);
  const existing = await sql('../migrations/20261106260000_t2_agent_ish_muhiti_v1.sql');
  await db.exec(extract(existing, 'create table if not exists public.t2_agent_taklif (', '\n);'));
  await db.exec(extract(existing, 'create or replace function public.t2_agent_taklif_yarat_v1(', '\nend $$;'));
  await db.exec(await sql('../migrations/20270121000100_t2_jarvis_haftalik_taklif_v1.sql'));
  await db.exec(await sql(migration + '.sql'));
  await db.exec(await body(migration + '.acceptance.sql'));
  await db.exec(await sql(keyingi + '.sql')); // lug'atni oxirgi to'ldirgan migratsiya: reyestrdagi HAMMA o'qish vositasi shu ta'rifda bo'lishi shart
  await db.exec(await body(keyingi + '.acceptance.sql'));
  await db.query(`insert into public.t2_friksiya select date_trunc('week',current_date)::date-7,i,'jarvis',a,'xato','NO_ANSWER',2
    from unnest($1::text[]) a cross join generate_series(1,5) i`, [names.map(n => 'read.' + n)]);
  const run = (await db.query('select public.t2_jarvis_haftalik_taklif_v1(7,$1) as r', [randomUUID()])).rows[0].r;
  assert.equal(run.yaratildi, true);
  const p = (await db.query('select mazmun, dalil, length(mazmun::text) as m, length(dalil::text) as d from public.t2_agent_taklif')).rows[0];
  assert.ok(p.m <= 8000 && p.d <= 6000);
  // Hisobot sig'masa ham soni ochiq aytiladi: saqlangan + chiqarilgan = hammasi.
  const tushdi = Number(p.mazmun.tushirilgan_signallar ?? 0);
  assert.equal(p.mazmun.signallar.length + tushdi, names.length);
  assert.ok(p.dalil.every(d => !d.guruh.startsWith('read.')));
  await db.exec(await sql(keyingi + '.rollback.sql'));
  const o = (await db.query("select pg_get_functiondef('public.t2_jarvis_haftalik_taklif_v1(bigint,uuid)'::regprocedure) as d")).rows[0].d;
  assert.ok(o.includes('read.pul_qotgan') && !o.includes('read.narx_tannarx'));
  await db.exec(await sql(migration + '.rollback.sql'));
  const d = (await db.query("select pg_get_functiondef('public.t2_jarvis_haftalik_taklif_v1(bigint,uuid)'::regprocedure) as d")).rows[0].d;
  assert.ok(d.includes('read.yuk_holat') && !d.includes('read.pul_qotgan'));
  console.log('JARVIS_NAZORAT_LUGAT_PASS vositalar=' + names.length + ' tushirilgan=' + tushdi);
} finally { await db.close(); }
