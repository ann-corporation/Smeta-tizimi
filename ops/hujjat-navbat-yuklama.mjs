// Yangi lokal PostgreSQL klasteri. Production manzili yoki DSN qabul qilinmaydi.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { strict as assert } from 'node:assert';
import { setTimeout as delay } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
const require = createRequire(new URL('../mcp/smeta-mcp/package.json', import.meta.url));
const { Pool } = require('pg');

const bin = process.env.QURAI_TEST_PG_BIN
  ? resolve(process.env.QURAI_TEST_PG_BIN)
  : execFileSync('pg_config', ['--bindir'], { encoding: 'utf8' }).trim();
const port = Number(process.env.QURAI_TEST_PG_PORT ?? 35432);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('QURAI_TEST_PG_PORT noto‘g‘ri');
const environment = { ...process.env, LD_LIBRARY_PATH: join(dirname(bin), 'lib') };
const root = mkdtempSync(join('/tmp', 'qurai-queue-pg-'));
const data = join(root, 'data');
const run = (command, args) => execFileSync(join(bin, command), args, { env: environment, encoding: 'utf8' });
const prefix = fileURLToPath(new URL('../supabase/migrations/', import.meta.url));
const old = readFileSync(prefix + '20270119000001_t2_hujjat_yangila_navbat_v1.sql', 'utf8');
const migration = prefix + '20270124000100_t2_hujjat_yangila_band_v1';
const config = { host: "127.0.0.1", port, database: 'postgres', user: 'queue_test', max: 64, application_name: 'qurai-synthetic-test' };
let started = false;
let pool;
try {
  run('initdb', ['-D', data, '-U', config.user, '-A', 'trust', '--no-locale', '-E', 'UTF8']);
  run('pg_ctl', ['-D', data, '-l', join(root, 'postgres.log'), '-o', "-c listen_addresses=127.0.0.1 -c unix_socket_directories= -c max_connections=85 -p " + port, '-w', 'start']);
  started = true;
  pool = new Pool(config);
  const one = async (sql, vals = []) => (await pool.query(sql, vals)).rows[0]?.v;
  await pool.query(`
    create role anon;
    create role authenticated;
    create role service_role;
    create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text);
    create table public.t2_akt(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, tur text, holat text, lifecycle_status text, oy date, raqam text, izoh text);
    create table public.qurai_ready_fixture(akt bigint primary key, file_id bigint, versiya integer, holat text);
    create function public._t2_f2_taxminiy_v1(text, text) returns boolean language sql as $$ select coalesce($1 = 'taxminiy', false) $$;
    create function public._t2_hujjat_yangila_aktor_v1(bigint) returns bigint language sql as $$ select 17::bigint $$;
    create function public.t2_actor_kompaniya_azo_tekshir(bigint,bigint) returns void language plpgsql as $$
      begin if $1 <> 17 or $2 not in (9,10) then raise insufficient_privilege; end if; end $$;
    create function public.t2_require_permission_v2(bigint,bigint,text) returns void language plpgsql as $$
      begin if $2 <> 9 or $3 <> 'f2.read' then raise insufficient_privilege; end if; end $$;
    create function public.t2_hujjat_tayyor_ol_v1(bigint,bigint,bigint) returns jsonb language sql as $$
      select jsonb_build_object('ok',true,'fayl_id',file_id,'versiya',versiya,'navbat_holat',holat) from qurai_ready_fixture where akt=$3 $$;
    create function public.t2_hm_yuklab_v1(bigint,bigint,integer) returns jsonb language sql as $$
      select jsonb_build_object('ok', $1=9 and $2=4 and $3=7, 'kalit', 'isolated/version7', 'nom','F-2.xlsx') $$;
  `);
  await pool.query(old.slice(old.indexOf('create table if not exists public.t2_hujjat_yangila_navbat'), old.indexOf('-- Bitta belgi')));
  for (const name of ['_t2_hujjat_yangila_f2_toplam_v1', 't2_hujjat_yangila_tugat_v1', 't2_hujjat_yangila_backfill_v1']) {
    const start = old.indexOf('create or replace function public.' + name);
    await pool.query(old.slice(start, old.indexOf('end $fn$;', start) + 'end $fn$;'.length));
  }

  await pool.query(`
    insert into public.t2_hujjat_yangila_navbat(kompaniya_id,tur,manba_id,holat,boshlandi)
    select 1000 + i%100, 'f2', i+1000000, case when i > 100000 then 'ishlanmoqda' else 'tayyor' end,
           case when i > 100000 then now() - interval '20 minutes' end
      from generate_series(1, 100030) i;
    analyze public.t2_hujjat_yangila_navbat;
  `);
  const explain = async () => {
    const q = await pool.query("explain (analyze, buffers, format json) select id from public.t2_hujjat_yangila_navbat where holat='ishlanmoqda' and boshlandi < now() - interval '15 minutes'");
    const a = q.rows[0]['QUERY PLAN'][0];
    return { plan: a.Plan['Node Type'], rows: a.Plan['Actual Rows'], buffers: a.Plan['Shared Hit Blocks'] + a.Plan['Shared Read Blocks'], ms: a['Execution Time'] };
  };
  const oldPlan = await explain();
  await pool.query(readFileSync(migration + '.sql', 'utf8'));

  await pool.query('analyze public.t2_hujjat_yangila_navbat');
  const newPlan = await explain();
  assert.equal(oldPlan.rows,30);
  assert.equal(newPlan.rows,30);
  assert.ok(newPlan.buffers < oldPlan.buffers);
  console.log('PASS: EXPLAIN ANALYZE backlog 100030 synthetic rows',JSON.stringify({ oldPlan, newPlan }));
  await pool.query('truncate public.t2_hujjat_yangila_navbat');

  await pool.query(readFileSync(migration + '.acceptance.sql', 'utf8'));
  assert.equal(await one('select count(*)::int as v from public.t2_hujjat_yangila_navbat'), 0);
  await pool.query(`
    insert into public.t2_obyekt values (90,17,'Synthetic');
    insert into public.t2_akt values (4000,17,90,'f2','qoralama',null,current_date,'2',null);
    insert into public.qurai_ready_fixture values (4000,4,7,'tayyor');
  `);
  const readySql = 'select public.t2_hujjat_tayyor_ol_v2($1,$2,$3,4000) as v';
  const ready = await one(readySql, [9,17,90]);
  assert.equal(ready.topildi, true);
  assert.equal(ready.versiya, 7);
  assert.equal(ready.kalit, 'isolated/version7');
  await assert.rejects(one(readySql, [10,17,90]), { code: '42501' });
  assert.equal((await one(readySql, [9,18,90])).topildi, false);
  assert.equal((await one(readySql, [9,17,91])).topildi, false);
  await pool.query("update public.qurai_ready_fixture set holat='xato'");
  assert.equal((await one(readySql, [9,17,90])).topildi, false);
  assert.equal(await one("select has_function_privilege('authenticated','public.t2_hujjat_tayyor_ol_v2(bigint,bigint,bigint,bigint)','execute') as v"), false);
  assert.equal(await one("select has_function_privilege('service_role','public.t2_hujjat_tayyor_ol_v2(bigint,bigint,bigint,bigint)','execute') as v"), true);
  console.log('PASS: actual PostgreSQL acceptance, exact cached F-2 version, cross-tenant/permission rejection');

  await pool.query(`
    insert into public.t2_akt
    select i, 17, 90, 'f2', 'qoralama', null, current_date, 'test', null from generate_series(100,151) i;
    insert into public.t2_hujjat_yangila_navbat(kompaniya_id,tur,manba_id) values(17,'f2',4000);
  `);
  const bf = 'select public.t2_hujjat_yangila_backfill_v2(3,24) as v';
  assert.deepEqual(await one(bf), { ok:true, davomi_bor:true, qoshildi:24 });
  assert.deepEqual(await one(bf), { ok:true, davomi_bor:true, qoshildi:24 });
  assert.deepEqual(await one(bf), { ok:true, davomi_bor:false, qoshildi:4 });
  assert.deepEqual(await one(bf), { ok:true, allaqachon:true, davomi_bor:false, qoshildi:0 });
  console.log('PASS: historical F-2 backfill in 24/24/4, no existing job overwritten');
  await pool.query('truncate public.t2_hujjat_yangila_navbat');

  const tezlat = prefix + '20270124000400_t2_hujjat_yangila_tezlat_idempotent';
  await pool.query(readFileSync(tezlat + '.sql', 'utf8'));
  await pool.query(`
    insert into public.t2_hujjat_yangila_navbat(kompaniya_id,tur,manba_id,holat,urinish,keyingi_vaqt)
    values (17,'f2',100,'ishlanmoqda',1,now()), (17,'f2',101,'kutmoqda',2,now()+interval '1 hour'),
           (17,'f2',102,'tayyor',1,now()), (17,'f2',103,'xato',6,now());
  `);
  const tezlatSql = 'select public.t2_hujjat_yangila_tezlat_v1(17,$1,$2::bigint[]) as v';
  const oldJobs = "select to_jsonb(n) as v from public.t2_hujjat_yangila_navbat n where manba_id between 100 and 103 order by manba_id";
  const oldJobsBefore = (await pool.query(oldJobs)).rows;
  await Promise.all(Array.from({length:20}, () => one(tezlatSql, ['f2', [100,101,102,103,104]])));
  assert.deepEqual((await pool.query(oldJobs)).rows, oldJobsBefore);
  assert.equal(await one("select count(*)::int as v from public.t2_hujjat_yangila_navbat where manba_id=104 and keyingi_vaqt <= now()"),1);
  assert.equal(await one("select public.t2_hujjat_yangila_tezlat_v1(18,'f2',array[105]::bigint[])->>'ok' as v"), 'true');
  assert.equal(await one('select count(*)::int as v from public.t2_hujjat_yangila_navbat where manba_id=105'),0);
  await pool.query(readFileSync(tezlat + '.rollback.sql', 'utf8'));
  assert.ok((await one("select pg_get_functiondef('public.t2_hujjat_yangila_tezlat_v1(bigint,text,bigint[])'::regprocedure) as v")).includes('_t2_hujjat_yangila_f2_toplam_v1'));
  console.log('PASS: 20 parallel prepares, active/ready/failed rows and backoff unchanged, one new job');
  await pool.query('truncate public.t2_hujjat_yangila_navbat');

  const rows = 1000;
  await pool.query(`
    insert into public.t2_hujjat_yangila_navbat(kompaniya_id,tur,manba_id,keyingi_vaqt)
    select case when i<301 then 1000 else 1001 + i%99 end,'f2',i,now()-interval '1 hour' + (i || ' milliseconds')::interval
    from generate_series(1,${rows}) i;
    analyze public.t2_hujjat_yangila_navbat;
  `);

  const claim = (company = null) => one('select public.t2_hujjat_yangila_ol_v3($1) as v',[company]);
  const finish = (job) => one("select public.t2_hujjat_yangila_tugat_v2($1,$2,'ok',null,7) as v",[job.id, job.boshlandi]);
  const first = (await claim()).qator;
  const second = (await claim()).qator;
  assert.equal(first.kompaniya_id,1000);
  assert.equal(second.kompaniya_id,1000);
  assert.equal((await claim(1000)).band,true);
  const filled = [first,second];
  for (let i=0;i<6;i++) filled.push((await claim()).qator);
  assert.ok(filled.slice(2).every(x=>x.kompaniya_id!==1000));
  assert.equal((await claim()).band,true);
  for (const job of filled) assert.deepEqual(await finish(job),{ok:true});
  console.log('PASS: noisy-tenant and global admission caps; oldest work from other companies proceeds');
  const observed = new Set(filled.map(x=>x.id));
  const tenantActive = new Map();
  let active = 0;
  let peak = 0;
  let tenantPeak = 0;
  let finished = filled.length;
  let busy = 0;
  const latencies = [];
  const began = performance.now();
  await Promise.all(Array.from({length:64}, (_, worker) => (async () => {
    while (finished < rows && performance.now()-began < 40_000) {
      const before = performance.now();
      const data = await claim();
      latencies.push(performance.now()-before);
      if (!data.qator) {
        if (data.band) busy++;
        await delay(8+(worker%13));
        continue;
      }
      const job = data.qator;
      assert.equal(observed.has(job.id),false,'duplicate claim');
      observed.add(job.id);
      active++;
      const tenant = job.kompaniya_id;
      tenantActive.set(tenant,(tenantActive.get(tenant) ?? 0)+1);
      peak = Math.max(active,peak);
      tenantPeak = Math.max(tenantPeak,tenantActive.get(tenant));
      await delay(4+(job.id%9));
      active--;
      tenantActive.set(tenant,tenantActive.get(tenant)-1);
      assert.deepEqual(await finish(job),{ok:true});
      finished++;
    }
  })()));
  assert.equal(finished,rows);
  assert.equal(peak,8);
  assert.equal(tenantPeak,2);
  assert.equal(await one("select count(*)::int as v from t2_hujjat_yangila_navbat where holat='tayyor' and fayl_versiya=7"),rows);
  assert.equal(await one("select count(*)::int as v from t2_hujjat_yangila_navbat where holat<>'tayyor'"),0);
  latencies.sort((a,b)=>a-b);
  const stats={workers:64,companies:100,jobs:finished,peak,tenantPeak,busy,elapsedMs:Math.round(performance.now()-began),claimP95Ms:+latencies[Math.floor(latencies.length*.95)].toFixed(2)};
  console.log('PASS: load test',JSON.stringify(stats));

  await pool.query(readFileSync(migration+'.rollback.sql','utf8'));
  assert.equal(await one("select to_regprocedure('public.t2_hujjat_tayyor_ol_v2(bigint,bigint,bigint,bigint)') is null and to_regprocedure('public.t2_hujjat_yangila_backfill_v1(integer)') is not null as v"),true);
  assert.equal(await one("select to_regclass('public.t2_hujjat_yangila_navbat_muddati_idx') is null as v"),true);
  console.log('PASS: rollback leaves the legacy contract');

  const kochirma = prefix + '20270124000300_t2_f2_versiya_kochirma_aktlar';
  const patch = readFileSync(kochirma + '.sql', 'utf8');
  const oldGroup = patch.split('$before$')[1];
  const newGroup = patch.split('$after$')[1];
  const fixture = `
    with nishon as (
      select i qator_id, case when i % 1001 <> 0 then i % 2200 end nishon_id,
        (i % 7 - 3)::numeric hajm,
        case when i % 13 <> 0 then (i % 43 - 20)::numeric / 100 end summa,
        (i % 13 = 0)::int summa_nomalum, i % 123 moslik_id, i % 4 qadam,
        case when i % 11 <> 0 then array[i % 17, i % 17, i % 23] end aktlar,
        case when i % 31 = 0 then 'moslanmagan' end sabab
      from generate_series(1, 12000) i
  `;
  const result = `select jsonb_agg(to_jsonb(k) order by k.qator_id) from kochdi k`;
  const definition = `create function public.t2_f2_versiya_kochirma_v1(p_obyekt_id bigint, p_actor_id bigint)
    returns jsonb language sql stable as $test$${fixture}${oldGroup}${result}$test$`;
  await pool.query(definition);
  const originalDefinition = await one("select pg_get_functiondef('public.t2_f2_versiya_kochirma_v1(bigint,bigint)'::regprocedure) as v");
  const digestQuery = 'select md5(public.t2_f2_versiya_kochirma_v1(1,2)::text) as v';
  const beforeHash = await one(digestQuery);
  await pool.query(patch);
  await pool.query(patch);
  assert.equal(await one(digestQuery), beforeHash);
  const queryPlan = async (grouping) => {
    const plan = (await pool.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + fixture + grouping + result)).rows[0]['QUERY PLAN'][0];
    return { execMs: plan['Execution Time'], tempReads: plan.Plan['Temp Read Blocks'], tempWrites: plan.Plan['Temp Written Blocks'] };
  };
  const beforePlan = await queryPlan(oldGroup);
  const afterPlan = await queryPlan(newGroup);
  await pool.query(readFileSync(kochirma + '.rollback.sql', 'utf8'));
  assert.equal(await one("select pg_get_functiondef('public.t2_f2_versiya_kochirma_v1(bigint,bigint)'::regprocedure) as v"), originalDefinition);
  assert.equal(await one(digestQuery), beforeHash);
  console.log('PASS: F-2 copy version grouped act IDs', JSON.stringify({fixtureRows: 12000, beforePlan, afterPlan, equal: true, rollback: true}));
} catch (error) {
  if (!started && error.stderr) { console.error(String(error.stderr)); try { console.error(readFileSync(join(root, 'postgres.log'), 'utf8')); } catch {} }
  throw error;
} finally {
  if (pool) await pool.end();
  if (started) run('pg_ctl', ['-D',data,'-m','smart','-t','15','-w','stop']);
  rmSync(root,{recursive:true,force:true});
}
