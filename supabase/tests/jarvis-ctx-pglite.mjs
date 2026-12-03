import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = file => readFile(new URL(file, import.meta.url), 'utf8');
const base = '../migrations/20270202000200_t2_jarvis_ctx_v1';
const ol = async (actor, company, id) => (await db.query('select public.t2_jarvis_ctx_ol_v1($1,$2,$3) as r', [actor, company, id])).rows[0].r;
const yoz = async (actor, company, id, entities) => (await db.query('select public.t2_jarvis_ctx_yoz_v1($1,$2,$3,$4::jsonb) as r', [actor, company, id, JSON.stringify(entities)])).rows[0].r;
const e = (kind, id, ts = 1, label) => ({ kind, id, ts, ...(label ? { label } : {}) });

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create table public.t2_kompaniya(id bigint primary key);
    create table public.t2_foydalanuvchi(id bigint primary key);
    create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint not null);
    create table public.t2_akt(id bigint primary key, obyekt_id bigint not null);
    create table public.t2_smeta_paket(id bigint primary key, kompaniya_id bigint not null);
    insert into public.t2_kompaniya values (17),(99);
    insert into public.t2_foydalanuvchi values (7),(8),(9);
    insert into public.t2_obyekt select g, 17 from generate_series(1,40) g;
    insert into public.t2_obyekt values (500, 99);
    insert into public.t2_akt values (11, 1), (12, 2), (900, 500);
    insert into public.t2_smeta_paket values (21, 17), (901, 99);
    create function public.t2_agent_scope_guard_v1(bigint,bigint) returns jsonb language sql stable as
      'select case when $1 in (7,8) and $2=17 then ''{"ok":true}''::jsonb when $1=9 and $2=99 then ''{"ok":true}''::jsonb
              else ''{"ok":false,"code":"COMPANY_ACCESS_DENIED"}''::jsonb end';
  `);
  await db.exec(await sql(base + '.sql'));
  await db.exec('begin'); await db.exec(await sql(base + '.acceptance.sql')); await db.exec('rollback');

  // 1) Yozish + o'qish (reload keyin ham): entity'lar eskidan yangiga.
  assert.equal((await yoz(7, 17, 'conv-1', [e('obyekt', 1, 100, '  Navoiy   bog‘  '), e('akt', 11, 101)])).saqlandi, true);
  const r1 = await ol(7, 17, 'conv-1');
  assert.deepEqual(r1.entities.map(x => [x.kind, x.id]), [['obyekt', 1], ['akt', 11]]);
  assert.equal(r1.entities[0].label, 'Navoiy bog‘');

  // 2) Idempotent: bir xil payload qayta yozilsa o'zgarmaydi (takror yo'q).
  await yoz(7, 17, 'conv-1', [e('obyekt', 1, 100), e('akt', 11, 101)]);
  await yoz(7, 17, 'conv-1', [e('obyekt', 1, 100), e('akt', 11, 101)]);
  assert.equal((await ol(7, 17, 'conv-1')).entities.length, 2);
  assert.equal((await db.query('select count(*)::int c from public.t2_jarvis_ctx')).rows[0].c, 1);

  // 3) Yangi akt qo'shilsa oldingilar saqlanadi, takror (kind,id) eng yangisiga ko'chadi.
  await yoz(7, 17, 'conv-1', [e('akt', 12, 102), e('akt', 11, 103)]);
  assert.deepEqual((await ol(7, 17, 'conv-1')).entities.map(x => x.id), [1, 12, 11]);

  // 4) Cap N=10: faqat oxirgi 10 ta.
  const many = Array.from({ length: 30 }, (_, i) => e('obyekt', i + 1, 200 + i));
  assert.equal((await yoz(7, 17, 'conv-cap', many.slice(0, 20))).ok, true);
  await yoz(7, 17, 'conv-cap', many.slice(20));
  const cap = (await ol(7, 17, 'conv-cap')).entities;
  assert.equal(cap.length, 10);
  assert.deepEqual(cap.map(x => x.id), [21, 22, 23, 24, 25, 26, 27, 28, 29, 30]);

  // 5) Izolyatsiya: boshqa actor / boshqa kompaniya / boshqa suhbat — ko'rmaydi.
  assert.deepEqual((await ol(8, 17, 'conv-1')).entities, []);
  assert.deepEqual((await ol(7, 17, 'conv-boshqa')).entities, []);
  assert.equal((await ol(7, 99, 'conv-1')).code, 'COMPANY_ACCESS_DENIED');
  assert.equal((await yoz(7, 99, 'conv-1', [e('obyekt', 500)])).code, 'COMPANY_ACCESS_DENIED');
  assert.deepEqual((await ol(9, 99, 'conv-1')).entities, []);

  // 6) Begona kompaniya id'lari yozilmaydi (obyekt/akt/smeta) va o'qishda ham filtrlanadi.
  const foreign = await yoz(7, 17, 'conv-x', [e('obyekt', 500), e('akt', 900), e('smeta', 901), e('obyekt', 3), e('smeta', 21)]);
  assert.equal(foreign.ok, true);
  assert.deepEqual((await ol(7, 17, 'conv-x')).entities.map(x => [x.kind, x.id]), [['obyekt', 3], ['smeta', 21]]);
  assert.equal((await yoz(7, 17, 'conv-y', [e('obyekt', 500)])).saqlandi, false);
  await db.exec("update public.t2_obyekt set kompaniya_id = 99 where id = 3"); // o'qishda qayta tekshiruv
  assert.deepEqual((await ol(7, 17, 'conv-x')).entities.map(x => [x.kind, x.id]), [['smeta', 21]]);
  await db.exec("update public.t2_obyekt set kompaniya_id = 17 where id = 3");

  // 7) Payload/shakl himoyasi.
  assert.equal((await yoz(7, 17, 'conv-z', [e('obyekt', 1, 1, 'x'.repeat(5000))])).code, 'CTX_TOO_LARGE');
  assert.equal((await yoz(7, 17, 'bad id!', [e('obyekt', 1)])).code, 'CTX_INVALID');
  assert.equal((await ol(7, 17, 'bad id!')).code, 'CTX_INVALID');
  assert.equal((await yoz(7, 17, 'conv-z', [{ kind: 'drop', id: 1 }, { kind: 'obyekt', id: -3 }, { kind: 'obyekt', id: '1; drop' }, 'x', null])).saqlandi, false);
  assert.equal((await yoz(7, 17, 'conv-z', [e('obyekt', 1, 1, 'y'.repeat(300))])).ok, true);
  assert.equal((await ol(7, 17, 'conv-z')).entities[0].label.length, 80);
  await assert.rejects(db.query("insert into public.t2_jarvis_ctx(kompaniya_id,actor_id,suhbat_id,entities) select 17,7,'big',jsonb_agg(jsonb_build_object('k',g)) from generate_series(1,11) g"));

  // 8) Foydalanuvchi boshiga <=20 qator.
  for (let i = 0; i < 25; i++) await yoz(8, 17, 'c' + i, [e('obyekt', 1 + (i % 30), i)]);
  assert.equal((await db.query('select count(*)::int c from public.t2_jarvis_ctx where actor_id = 8')).rows[0].c, 20);

  // 9) TTL: 30 kundan eski qatorlar o'qilmaydi va tozalash o'chiradi; yangilari qoladi.
  await db.exec("update public.t2_jarvis_ctx set updated_at = now() - interval '31 days' where suhbat_id in ('conv-1','conv-cap')");
  assert.deepEqual((await ol(7, 17, 'conv-1')).entities, []);
  const before = (await db.query('select count(*)::int c from public.t2_jarvis_ctx')).rows[0].c;
  const deleted = (await db.query('select public.t2_jarvis_ctx_tozala_v1() as n')).rows[0].n;
  assert.equal(deleted, 2);
  assert.equal((await db.query('select count(*)::int c from public.t2_jarvis_ctx')).rows[0].c, before - 2);
  assert.equal((await db.query('select public.t2_jarvis_ctx_tozala_v1() as n')).rows[0].n, 0);
  assert.ok((await ol(7, 17, 'conv-x')).entities.length > 0);

  // 10) RLS: anon/authenticated jadvalni ko'ra olmaydi; service_role RPC orqali ishlaydi.
  await db.exec('set role authenticated');
  await assert.rejects(db.query('select * from public.t2_jarvis_ctx'));
  await assert.rejects(db.query("select public.t2_jarvis_ctx_ol_v1(7,17,'conv-x')"));
  await db.exec('reset role'); await db.exec('set role anon');
  await assert.rejects(db.query('select * from public.t2_jarvis_ctx'));
  await db.exec('reset role');

  // 11) Rollback qoldiq qoldirmaydi.
  await db.exec(await sql(base + '.rollback.sql'));
  assert.equal((await db.query("select to_regclass('public.t2_jarvis_ctx') is null as g")).rows[0].g, true);
  assert.equal((await db.query("select to_regprocedure('public.t2_jarvis_ctx_ol_v1(bigint,bigint,text)') is null as g")).rows[0].g, true);
  await db.exec(await sql(base + '.sql'));
  console.log('JARVIS_CTX_PGLITE_PASS');
} finally { await db.close(); }
