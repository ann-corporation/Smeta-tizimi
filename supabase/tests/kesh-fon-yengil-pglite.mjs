// 20270228120000 — fon kesh ishchisi: pglite qabul testi (prodga TEGMAYDI). Eski (20270212002800) va yangi ishchi bir xil ma'lumotda
// yurgiziladi: kesh mazmuni BIR XIL bo'lishi shart; yangi ishchi bo'sh va takror hisobni qilmaydi.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/kesh-fon-yengil-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = async (f) => (await readFile(new URL('../migrations/' + f, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const kes = (src, nom, oxir) => { const i = src.indexOf('create or replace function public.' + nom + '('); assert.ok(i >= 0, 'topilmadi: ' + nom); const j = src.indexOf(oxir, i); assert.ok(j > i); return src.slice(i, j + oxir.length); };
const jadval = (src, nom) => { const i = src.indexOf('create table if not exists public.' + nom); assert.ok(i >= 0, nom); return src.slice(i, src.indexOf('\n);', i) + 3); };
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

const asos = await sql('20270212002400_t2_hisob_kesh_v1.sql');
const fon = await sql('20270212002800_t2_kesh_fon_hisob_v1.sql');
const M = '20270228120000_t2_kesh_fon_yengil_v1';

async function baza(yangi) {
  const db = new PGlite();
  const q = async (t, p = []) => (await db.query(t, p)).rows;
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.t2_qator(id bigint); create table public.t2_akt_qator(id bigint); create table public.t2_akt(id bigint);
    create schema cron;
    create table cron.job(jobid bigint, jobname text, schedule text, active boolean default true);
    create function cron.alter_job(job_id bigint, schedule text default null) returns void language sql as
      'update cron.job set schedule = coalesce($2, cron.job.schedule) where jobid = $1';
    insert into cron.job values (1, 't2_hisob_kesh_fon', '30 seconds');
    create sequence public.kod_soni; create sequence public.hisob_soni;
    create table public.holat(obyekt_id bigint primary key, ver int not null default 1, rejim text not null default 'ok');
    create function public._t2_hisob_kod_v1() returns text language sql as $$ select nextval('public.kod_soni'); select 'kod'::text $$;
    create function public._t2_hisob_versiya_v1(p_komp bigint, p_obyekt bigint, p_kod text, p_zona text default null, p_qosh text default null) returns text language sql stable as
      $$ select 'v' || ver from public.holat where obyekt_id = p_obyekt $$;
    create function public.t2_nakopitelniy_v2(p_obyekt bigint, p_actor bigint, p_davr date, p_limit integer, p_faol boolean, p_offset integer) returns jsonb language plpgsql as $$
      declare r text; v int;
      begin
        perform nextval('public.hisob_soni');
        select rejim, ver into r, v from public.holat where obyekt_id = p_obyekt;
        if r = 'xato' then raise exception 'PERMISSION_DENIED'; end if;
        if r = 'katta' then return jsonb_build_object('ok', true, 'b', (select string_agg(md5(i::text || 'x'), '') from generate_series(1, 90000) i)); end if;
        return jsonb_build_object('ok', true, 'obyekt', p_obyekt, 'ver', v, 'limit', p_limit, 'offset', p_offset);
      end $$;
  `);
  await db.exec(jadval(asos, 't2_hisob_kesh'));
  await db.exec(jadval(fon, 't2_hisob_navbat'));
  await db.exec(kes(asos, '_t2_kesh_yoz', 'end $$;'));
  await db.exec(kes(fon, 't2_kesh_fon_ishchi_v1', 'end $function$;'));
  if (yangi) await db.exec(await sql(M + '.sql'));
  const ishchi = async () => (await q('select public.t2_kesh_fon_ishchi_v1() as r'))[0].r;
  const soni = async (s) => Number((await q(`select case when is_called then last_value else 0 end as v from public.${s}`))[0].v);
  const vaqt = (oraliq) => q(`update public.t2_hisob_navbat set oxirgi_urinish = oxirgi_urinish - interval '${oraliq}'`);
  const qosh = async (ob, rejim = 'ok', kalit = 'k', args = {}) => {
    await q('insert into public.holat(obyekt_id, rejim) values ($1, $2) on conflict (obyekt_id) do nothing', [ob, rejim]);
    await q(`insert into public.t2_hisob_navbat(tur, obyekt_id, kalit, kompaniya_id, actor_id, argumentlar, so_ralgan) values ('nakopitelniy', $1, $2, 1, 1, $3, now() - make_interval(secs => $4::int))`, [ob, kalit, JSON.stringify(args), 1000 - ob]);
  };
  const kesh = () => q('select tur, obyekt_id, kalit, kompaniya_id, versiya, natija from public.t2_hisob_kesh order by 1, 2, 3');
  return { db, q, ishchi, soni, vaqt, qosh, kesh };
}

// 1. bir xil kirish -> bir xil kesh
async function stsenariy(b) {
  await b.qosh(1); await b.qosh(2, 'ok', 'l=1', { limit: 1 }); await b.qosh(3, 'katta'); await b.qosh(4, 'xato'); await b.qosh(5, 'ok', 'o=5', { offset: 5 });
  for (let i = 0; i < 8; i++) { await b.ishchi(); await b.vaqt('11 minutes'); }
  await b.q('update public.holat set ver = 2 where obyekt_id in (1, 4)');
  await b.q(`update public.holat set rejim = 'ok' where obyekt_id = 4`);
  for (let i = 0; i < 4; i++) { await b.ishchi(); await b.vaqt('11 minutes'); }
  return b.kesh();
}
const eski = await baza(false), yangi = await baza(true);
const ke = await stsenariy(eski), ky = await stsenariy(yangi);
assert.deepEqual(ky, ke); assert.equal(ky.length, 4);
ok('eski va yangi ishchi: kesh mazmuni bir xil (4 yozuv)');
const he = await eski.soni('hisob_soni'), hy = await yangi.soni('hisob_soni');
assert.ok(hy < he, `hisob soni kamaymadi: ${he} -> ${hy}`);
ok(`og'ir hisob chaqiruvi: eski ${he}, yangi ${hy}`);
assert.equal((await yangi.q('select oxirgi_xato from public.t2_hisob_navbat where obyekt_id = 3'))[0].oxirgi_xato, 'SAQLANMADI');
ok('saqlanmagan natija SAQLANMADI deb belgilanadi');

// 2. takror urinish qoidasi
const b = await baza(true);
assert.equal((await b.q('select schedule from cron.job'))[0].schedule, '*/2 * * * *');
ok('cron jadvali 2 daqiqa');
await b.ishchi(); await b.ishchi();
assert.equal(await b.soni('kod_soni'), 0); ok("bo'sh navbatda kod xeshi hisoblanmaydi");
await b.qosh(3, 'katta');
await b.ishchi(); assert.equal(await b.soni('hisob_soni'), 1);
await b.vaqt('11 minutes'); await b.q('update public.t2_hisob_navbat set so_ralgan = now()'); await b.ishchi();
assert.equal(await b.soni('hisob_soni'), 1);
assert.equal((await b.q('select so_ralgan from public.t2_hisob_navbat'))[0].so_ralgan, null);
ok("shu versiya qayta hisoblanmaydi, so'rov yopiladi");
await b.vaqt('6 hours'); await b.ishchi(); assert.equal(await b.soni('hisob_soni'), 2); ok('6 soatdan keyin bir marta qayta sinaladi');
await b.q('update public.holat set ver = 2'); await b.vaqt('11 minutes'); await b.ishchi();
assert.equal(await b.soni('hisob_soni'), 3); ok("versiya o'zgarsa darhol hisoblanadi");
await b.q(`update public.holat set rejim = 'ok', ver = 3`); await b.vaqt('11 minutes'); await b.ishchi();
assert.equal((await b.q('select urinish_versiya, oxirgi_xato from public.t2_hisob_navbat'))[0].urinish_versiya, null);
await b.q('delete from public.t2_hisob_kesh'); await b.vaqt('11 minutes'); await b.ishchi();
assert.equal((await b.kesh()).length, 1); ok('tozalangan kesh qayta hisoblanadi');
// o'tkazib yuborilganlar 10 talik o'ringa sanalmaydi
const c = await baza(true);
for (let i = 1; i <= 12; i++) await c.qosh(i, 'xato');
for (let i = 0; i < 12; i++) await c.ishchi();
await c.vaqt('11 minutes'); await c.qosh(20);
await c.q(`update public.t2_hisob_navbat set so_ralgan = now() - interval '2 hours' where obyekt_id < 20`);
await c.ishchi();
assert.equal((await c.kesh()).length, 1); ok("12 ta o'tkazib yuborilgan yozuv yangisini to'smaydi");

// 3. acceptance va rollback
const natija = await b.db.exec(await sql(M + '.acceptance.sql'));
assert.ok(natija[0].rows.length >= 4 && natija[0].rows.every((r) => r.ok === true), JSON.stringify(natija[0].rows)); ok('acceptance: hamma qator ok');
await b.db.exec(await sql(M + '.rollback.sql'));
assert.equal((await b.q('select schedule from cron.job'))[0].schedule, '30 seconds');
assert.equal((await b.q(`select count(*)::int c from information_schema.columns where table_name = 't2_hisob_navbat' and column_name = 'urinish_versiya'`))[0].c, 0);
await b.ishchi(); ok('rollback: eski ishchi va jadval qaytdi');
console.log(`kesh-fon-yengil: ${n} tekshiruv o'tdi`);
