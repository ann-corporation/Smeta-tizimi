// Synthetic-only pglite test of the object-packet DELTA (migration 20270204000200). No real DB.
// PGLITE_DIR points to an installed @electric-sql/pglite package (CI: @electric-sql/pglite@0.3.14).
// The packet function and the ETag seal are the REAL migrations; only the t2_qator_holat view is a test stand-in
// (its roll-up + F2 rules are emulated). The equivalence test merges delta onto the previous full packet and compares
// with a fresh full packet after every kind of change.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const M = (n) => new URL('../migrations/' + n, import.meta.url);
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema snapshot;
  create table snapshot.qaytarish_jurnal(id bigserial primary key, kompaniya_id bigint, obyekt_id bigint);
  create table t2_kompaniya(id bigint primary key); insert into t2_kompaniya values (8),(9);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text);
  create table t2_qator(id bigint primary key, obyekt_id bigint not null, ota_id bigint, daraja int default 0, tartib int default 0,
    tur text default 'bl', kat text, kod text, nom text, birlik text, hajm numeric, narx numeric, summa numeric, norma numeric,
    narx_usul text, versiya int not null default 1, versiya_holat text not null default 'faol', qoshimcha boolean default false,
    zamena boolean default false, xom_qator jsonb, raqam text, change_type text, replaces_line_id bigint);
  create index on t2_qator(obyekt_id); create index on t2_qator(replaces_line_id) where replaces_line_id is not null;
  create table t2_akt(id bigint primary key, obyekt_id bigint, versiya int not null default 1, holat text, tur text default 'f2',
    raqam text, oy date, lifecycle_status text, hujjat_jami numeric, manba text);
  create table t2_akt_qator(id bigint primary key, akt_id bigint, versiya int not null default 1, qator_id bigint, hajm numeric, certified_amount numeric);
  create table t2_nakrutka_podval(id bigint, obyekt_id bigint, kompaniya_id bigint, nom text, versiya int, qatorlar jsonb, faol boolean);
  create table t2_svod_yaxlit(id bigint, obyekt_id bigint, qator_id bigint, svod_summa numeric, qqs_stavka numeric, turi text, versiya int, faol boolean, dalil text, kontragent_nom text);
  create table t2_smeta_versiya(id bigint, obyekt_id bigint, nom text, tur text, holat text, manba_sana date, yaratildi timestamptz);
  create table t2_nakrutka_koef(id bigint, kompaniya_id bigint, shartnoma_id bigint, koef_kod text, qiymat numeric, versiya int);
  create table t2_shartnoma_bog(id bigint, obyekt_id bigint, shartnoma_id bigint, holat text);
  create view t2_zamena_qoplash as select id from t2_qator;
  -- Test stand-in for the real view: roll-up to ancestors, F2 only from approved akt, NULL when there is no evidence.
  create view t2_qator_holat as
    with recursive anc(id, a) as (select id, id from t2_qator union all select anc.id, p.ota_id from anc join t2_qator p on p.id = anc.a where p.ota_id is not null),
    own as (select aq.qator_id, a.tur, a.holat, sum(aq.hajm) h from t2_akt_qator aq join t2_akt a on a.id = aq.akt_id where aq.qator_id is not null group by 1,2,3)
    select q.id, q.obyekt_id, q.versiya_holat,
      case when q.versiya_holat = 'almashtirilgan' then 0::numeric else q.hajm end smeta_hajm,
      (select sum(o.h) from anc join own o on o.qator_id = anc.id where anc.a = q.id and o.tur = 'fakt') fakt_hajm,
      (select sum(o.h) from anc join own o on o.qator_id = anc.id where anc.a = q.id and o.tur = 'fakt') * q.narx fakt_summa,
      (select sum(o.h) from anc join own o on o.qator_id = anc.id where anc.a = q.id and o.tur = 'f2' and o.holat = 'tasdiqlangan') f2_hajm,
      (select sum(o.h) from anc join own o on o.qator_id = anc.id where anc.a = q.id and o.tur = 'f2' and o.holat = 'tasdiqlangan') * q.narx f2_summa,
      0::numeric f2_summa_nomalum, 0 f2_summa_yoq,
      (select sum(o.h) from own o where o.qator_id = q.id and o.tur = 'fakt') direct_fakt_hajm,
      null::text fakt_manbasi,
      coalesce((select sum(c.hajm) from t2_qator c where c.replaces_line_id = q.id and c.versiya_holat = 'almashtirilgan'), 0) almashtirilgan_hajm,
      0::numeric almashtirilgan_summa, null::numeric f2_narx
    from t2_qator q;
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $$begin
    if not ((k = 8 and a = 7) or (k = 9 and a = 70)) then raise exception 'DENIED' using errcode = '42501'; end if; return 'pto'; end$$;
  create function t2_obyekt_nakrutka_v1(o bigint, a bigint, s bigint) returns jsonb language sql stable as $$select '{"nk_manba":"test","cats":{"a":1}}'::jsonb$$;
  create function t2_nakrutka_default_v1() returns jsonb language sql immutable as $$select '{}'::jsonb$$;
  create function t2_nakrutka_koef_ol_v1(k bigint, a bigint, s bigint) returns jsonb language sql stable as $$select '{}'::jsonb$$;
  create function t2_nakrutka_podval_smeta_nk_v1(q jsonb) returns jsonb language sql immutable as $$select q$$;
  create function t2_svod_yaxlit_obyekt_v1(o bigint) returns jsonb language sql stable as $$select '{}'::jsonb$$;
  create function t2_almashtirilgan_hajm(q bigint) returns numeric language sql stable as $$select 0::numeric$$;
  create function t2_almashtirilgan_oz_hajm(q bigint) returns numeric language sql stable as $$select 0::numeric$$;
  create function _t2_f2_narxda_v1(p_fakt numeric, p_f2_hajm numeric, p_f2_summa numeric) returns numeric language sql immutable as $$select null::numeric$$;
  insert into t2_obyekt values (4, 8, 'OBYEKT4'), (5, 9, 'OBYEKT5');
`);
const podval = await readFile(M('20261121000000_t2_akt_podval_v1.sql'), 'utf8');
await db.exec(podval.slice(podval.indexOf('create table if not exists'), podval.indexOf('create index if not exists')));
await db.exec(await readFile(M('20261122000000_t2_obyekt_paket_muhr_v1.sql'), 'utf8'));
await db.exec(await readFile(M('20261211200000_t2_obyekt_paket_f2_narx_v1.sql'), 'utf8'));
// Fixture data BEFORE the delta migration (the triggers must not need to see it).
await db.exec(`
  insert into t2_qator(id,obyekt_id,ota_id,tartib,tur,nom,hajm,narx,summa,kod,birlik) values
    (1,4,null,1,'rz','RZ',null,null,null,'R1',null),
    (2,4,1,1,'bl','BL2',10,5,50,'B2','m2'),
    (3,4,1,2,'bl','BL3',20,2,40,'B3','m3'),
    (4,4,2,1,'rs','RS4',1,1,1,'S4','kg'),
    (201,5,null,1,'rz','RZ5',null,null,null,null,null),
    (202,5,201,1,'bl','BL5',3,3,9,null,null);
  insert into t2_akt(id,obyekt_id,holat,tur,raqam,oy) values (20,4,'qoralama','f2','F-1','2026-12-01'),(21,4,'tasdiqlangan','fakt','FK','2026-12-01');
  insert into t2_akt_qator(id,akt_id,qator_id,hajm) values (30,20,2,4),(31,21,3,2);
`);
// Saqlash siyosati reyestri (prodda bor: 20261224300000) — asl migratsiyadagi CREATE TABLE.
const arxPlat = await readFile(M('20261224300000_t2_arxiv_platforma_v1.sql'), 'utf8');
await db.exec(arxPlat.slice(arxPlat.indexOf('create table if not exists public.t2_arxiv_siyosat'), arxPlat.indexOf(');', arxPlat.indexOf('check (rejim <> ')) + 2));
await db.exec(await readFile(M('20270204000200_t2_obyekt_paket_delta_v1.sql'), 'utf8'));
for (const f of ['t2_obyekt_paket_delta_v1(bigint,bigint,text,text)', 't2_obyekt_paket_toliq_v1(bigint,bigint)', 't2_obyekt_jurnal_tozala_v1(integer,integer)'])
  ok((await db.query(`select to_regprocedure('${f}') p`)).rows[0].p, f);
const nTrig = (await db.query("select count(*)::int n from pg_trigger where tgname like 't2_obyekt_jurnal_%' and not tgisinternal")).rows[0].n;
eq(nTrig, 28);
const jn = async () => (await db.query('select count(*)::int n from t2_obyekt_jurnal')).rows[0].n;
eq(await jn(), 0); // the fixture data was written before the triggers

const hdr = async () => JSON.parse((await db.query("select current_setting('response.headers') h")).rows[0].h);
const hv = (h, k) => h.find((x) => k in x)?.[k];
async function full(o = 4, a = 7) {
  await db.exec('begin');
  try {
    const j = (await db.query('select t2_obyekt_paket_toliq_v1($1,$2) j', [o, a])).rows[0].j;
    const h = await hdr();
    return { j, etag: hv(h, 'ETag'), xmin: hv(h, 'X-Paket-Xmin'), kod: hv(h, 'X-Paket-Kod') };
  } finally { await db.exec('commit'); }
}
async function delta(xmin, kod, o = 4, a = 7) {
  await db.exec('begin');
  try {
    const j = (await db.query('select t2_obyekt_paket_delta_v1($1,$2,$3,$4) j', [o, a, xmin, kod])).rows[0].j;
    const h = await hdr();
    return { j, etag: hv(h, 'ETag'), xmin: hv(h, 'X-Paket-Xmin'), kod: hv(h, 'X-Paket-Kod') };
  } finally { await db.exec('commit'); }
}

// ----- normalisation (packet columns / delta rows -> the same shape) -----
const COLS = ['ota_id','daraja','tartib','kat','kod','nom','birlik','hajm','narx','summa','norma','narx_usul','versiya','qoshimcha','zamena','xom_qator','raqam',
  'fakt_hajm','fakt_summa','f2_hajm','f2_summa','f2_summa_nomalum','f2_summa_yoq','direct_fakt_hajm','fakt_manbasi','f2_narx'];
function decodePacket(p) {
  const m = new Map(); const L = p.lugat;
  const d = (k, i) => (i == null ? null : L[k][i]);
  p.q.id.forEach((id, i) => {
    const r = { id, tur: d('tur', p.q.tur[i]) };
    for (const c of COLS) {
      if (['kat','kod','nom','birlik'].includes(c)) r[c] = d(c, p.q[c][i]);
      else if (c in p.q && Array.isArray(p.q[c])) r[c] = p.q[c][i];
      else if (Array.isArray(p.h[c])) r[c] = p.h[c][i];
    }
    r.xom_qator = p.q.xom_qator[id] ?? null; r.raqam = p.q.raqam[id] ?? null;
    r.almashtirilgan_hajm = Number(p.h.almashtirilgan_hajm[id] ?? 0);
    r.almashtirilgan_summa = id in p.h.almashtirilgan_summa ? p.h.almashtirilgan_summa[id] : 0;
    r.smeta_hajm = p.h.smeta_hajm[id] ?? r.hajm;
    m.set(id, r);
  });
  return m;
}
function normDelta(r) {
  const o = { id: r.id, tur: r.tur };
  for (const c of COLS) o[c] = r[c] ?? null;
  o.almashtirilgan_hajm = Number(r.almashtirilgan_hajm ?? 0);
  o.almashtirilgan_summa = r.almashtirilgan_summa;
  o.smeta_hajm = r.smeta_hajm ?? r.hajm;
  return o;
}
// DFS order exactly like the clients: children by (tartib, id), roots = parent 0.
function dfs(children) {
  const out = []; const seen = new Set(); const st = [...(children.get(0) ?? [])].reverse();
  while (st.length) { const i = st.pop(); if (seen.has(i)) continue; seen.add(i); out.push(i); st.push(...[...(children.get(i) ?? [])].reverse()); }
  return out;
}
function childrenOf(rows) {
  const m = new Map();
  [...rows.values()].sort((a, b) => a.tartib - b.tartib || a.id - b.id).forEach((r) => { const p = r.ota_id ?? 0; if (!m.has(p)) m.set(p, []); m.get(p).push(r.id); });
  return m;
}
/** The client algorithm (mirrored in Kotlin PaketDelta.kt): rows replace, deletions go, parents in `bolalar` get the server order. */
function applyDelta(state, d) {
  const rows = new Map(state.rows); const ch = new Map([...state.children].map(([k, v]) => [k, [...v]]));
  const gone = new Set(d.ochirilgan.map(Number));
  for (const id of gone) rows.delete(id);
  for (const [p, l] of ch) ch.set(p, l.filter((x) => !gone.has(x)));
  for (const r of d.qatorlar) {
    const old = rows.get(r.id);
    if (old) { const op = old.ota_id ?? 0; ch.set(op, (ch.get(op) ?? []).filter((x) => x !== r.id)); }
    rows.set(r.id, normDelta(r));
  }
  for (const [p, l] of Object.entries(d.bolalar)) ch.set(Number(p), l);
  return { rows, children: ch, f2: d.f2, meta: d.meta_bor ? d.meta : state.meta };
}
const stateFromFull = (f) => { const rows = decodePacket(f.j); return { rows, children: childrenOf(rows), f2: f.j.f2, meta: f.j.meta }; };

// ----- baseline full packet + horizon -----
let base = await full();
ok(/^W\/"t2-paket-1-[0-9a-f]{32}"$/.test(base.etag), 'etag');
ok(/^[0-9]+$/.test(base.xmin) && /^[0-9a-f]{32}$/.test(base.kod), 'horizon headers');
const plain = (await db.query('select t2_obyekt_paket_v1(4,7) j')).rows[0].j;
eq(base.j, plain, 'wrapper does not change the body');
let st = stateFromFull(base); let hz = { xmin: base.xmin, kod: base.kod };

// no change -> empty delta, fresh horizon
let d0 = await delta(hz.xmin, hz.kod);
ok(d0.j.toliq_kerak === false && d0.j.qatorlar.length === 0 && d0.j.ochirilgan.length === 0 && d0.j.meta_bor === false, 'empty delta');
eq(d0.j.soni, 4); eq(Number(d0.j.id_jami), 10);

const oldHorizons = [{ ...hz }];
async function step(name, sql, expectMeta) {
  await db.exec(sql);
  const d = await delta(hz.xmin, hz.kod);
  ok(d.j.toliq_kerak === false, name + ': delta not full (' + d.j.sabab + ')');
  if (expectMeta != null) eq(d.j.meta_bor, expectMeta, name + ': meta flag');
  st = applyDelta(st, d.j);
  const fresh = await full();
  const want = stateFromFull(fresh);
  eq([...st.rows.entries()].sort((a, b) => a[0] - b[0]), [...want.rows.entries()].sort((a, b) => a[0] - b[0]), name + ': rows == full');
  eq(dfs(st.children), dfs(want.children), name + ': tree order == full');
  eq(st.f2, want.f2, name + ': f2 list');
  eq(st.meta, want.meta, name + ': meta == full meta');
  eq(Number(d.j.soni), want.rows.size, name + ': soni'); eq(Number(d.j.id_jami), [...want.rows.keys()].reduce((a, b) => a + b, 0), name + ': id_jami');
  eq(d.etag, fresh.etag, name + ': delta ETag == full ETag');
  hz = { xmin: d.xmin, kod: d.kod }; oldHorizons.push({ ...hz });
  return d;
}

let d;
d = await step('leaf update', 'update t2_qator set hajm = 12, summa = 60, versiya = versiya + 1 where id = 2');
ok(d.j.qatorlar.map((r) => r.id).sort().join() === '1,2', 'changed row + ancestor only: ' + d.j.qatorlar.map((r) => r.id));
d = await step('fakt line (ancestors roll up)', "insert into t2_akt_qator(id,akt_id,qator_id,hajm) values (32,21,4,7)");
ok(d.j.qatorlar.map((r) => r.id).sort().join() === '1,2,4', 'rs + its ancestors');
d = await step('F2 approval flips contribution', "update t2_akt set holat='tasdiqlangan', versiya=versiya+1 where id=20", true);
ok(d.j.qatorlar.some((r) => r.id === 2 && r.f2_hajm !== null), 'f2 total reached the row');
d = await step('delete a row', 'delete from t2_akt_qator where qator_id = 4; delete from t2_qator where id = 4');
ok(d.j.ochirilgan.includes(4), 'deleted id reported');
d = await step('insert + reorder', "insert into t2_qator(id,obyekt_id,ota_id,tartib,tur,nom,hajm,narx,summa) values (5,4,1,0,'bl','NEW5',null,null,null)");
eq(d.j.qatorlar.find((r) => r.id === 5).hajm, null, 'unknown stays null'); eq(d.j.bolalar['1'], [5, 2, 3], 'child order from server');
d = await step('move to another parent', 'update t2_qator set ota_id = 2, tartib = 1, versiya = versiya + 1 where id = 3');
d = await step('replacement row leaves the active set', "update t2_qator set versiya_holat='almashtirilgan', replaces_line_id=2, versiya=versiya+1, hajm=3 where id = 5");
ok(d.j.ochirilgan.includes(5), 'replaced row reported as gone');
ok(d.j.qatorlar.find((r) => r.id === 2).almashtirilgan_hajm !== undefined, 'replaced-from row refreshed');
d = await step('meta source: svod', "insert into t2_svod_yaxlit values (50,4,2,10,12,'x',1,true,null,null)", true);
ok(d.j.meta.svod_yaxlit.length === 1, 'meta delivered');
d = await step('company coefficient -> meta', "insert into t2_nakrutka_koef values (70,8,null,'k',1,1)", true);
d = await step('no-op statement', 'update t2_qator set nom = nom where id = 1', false);
d = await step('rolled back change leaves no trace', 'begin; update t2_qator set hajm=999 where id=2; rollback;');
eq(d.j.qatorlar.length, 0, 'rollback invisible'); eq(d.j.ochirilgan.length, 0);

// ----- late commit / duplicates are idempotent: replay from EVERY older horizon -----
for (const h of oldHorizons) {
  const r = await delta(h.xmin, h.kod);
  ok(r.j.toliq_kerak === false, 'replay not full');
  const merged = applyDelta(st, r.j); // replay onto the CURRENT state
  eq([...merged.rows.entries()].sort((a, b) => a[0] - b[0]), [...st.rows.entries()].sort((a, b) => a[0] - b[0]), 'replay from older horizon is idempotent');
  eq(dfs(merged.children), dfs(st.children), 'replay keeps tree order');
}
checks++;

// ----- full reload conditions -----
const cur = await delta(hz.xmin, hz.kod);
const reasons = async (x, k, o = 4, a = 7) => (await delta(x, k, o, a)).j.sabab;
eq(await reasons(null, hz.kod), 'gorizont_yoq'); eq(await reasons('abc', hz.kod), 'gorizont_yoq');
eq(await reasons('99999999999999999999', hz.kod), 'gorizont_yoq');
eq(await reasons('1', hz.kod), 'gorizont_eski');
eq(await reasons(String(BigInt(cur.xmin) + 1000n), hz.kod), 'gorizont_kelajak');
eq(await reasons(hz.xmin, 'deadbeef'), 'kod_ozgargan');
// changing the packet code (function body) invalidates every horizon
const pdef = (await db.query("select pg_get_functiondef('t2_obyekt_paket_v1(bigint,bigint)'::regprocedure) d")).rows[0].d;
await db.exec(pdef.replace('t2-paket/1', 't2-paket/1 '));
eq(await reasons(hz.xmin, hz.kod), 'kod_ozgargan');
await db.exec(pdef);
eq((await delta(hz.xmin, hz.kod)).j.toliq_kerak, false);
// a bulk statement collapses to ONE journal row
const jb = await jn();
await db.exec("insert into t2_qator(id,obyekt_id,ota_id,tartib,tur,nom) select 1000+g,4,1,g,'bl','BULK' from generate_series(1,5001) g");
eq(await jn() - jb, 1, 'bulk -> single journal row');
eq(await reasons(hz.xmin, hz.kod), 'toliq_yozuv');
await db.exec('delete from t2_qator where id > 1000');
// many distinct ids in several statements
await db.exec("insert into t2_obyekt_jurnal(obyekt_id,qator_id,tur) select 4, g, 'q' from generate_series(1,5100) g");
eq(await reasons(String(BigInt(cur.xmin)), hz.kod), 'toliq_yozuv'); // earlier bulk 'toliq' still inside this horizon
// a horizon taken after the 5100 rows sees no changes; a horizon before 5100 NEW distinct ids (after the bulk) hits the limit:
const fresh2 = await full();
eq((await delta(fresh2.xmin, fresh2.kod)).j.sabab, undefined);
const mid = await full();
await db.exec("insert into t2_obyekt_jurnal(obyekt_id,qator_id,tur) select 4, 20000+g, 'q' from generate_series(1,5100) g");
eq(await reasons(mid.xmin, mid.kod), 'ozgarish_kop');
await db.exec("delete from t2_obyekt_jurnal where qator_id >= 20000 or (qator_id between 1 and 5100 and tur = 'q' and ota_id is null)");

// snapshot restore bypasses version triggers -> full
const pre = await full();
await db.exec('insert into snapshot.qaytarish_jurnal(kompaniya_id,obyekt_id) values (8, null)');
eq(await reasons(pre.xmin, pre.kod), 'toliq_yozuv');
const pre9 = await full(5, 70);
await db.exec('insert into snapshot.qaytarish_jurnal(kompaniya_id,obyekt_id) values (8, 4)');
eq((await delta(pre9.xmin, pre9.kod, 5, 70)).j.toliq_kerak, false, 'other company unaffected by company-8 restore');

// ----- tenant isolation -----
await assert.rejects(db.query('select t2_obyekt_paket_delta_v1(5,7,$1,$2)', [hz.xmin, hz.kod]), /DENIED/); checks++;
await assert.rejects(db.query('select t2_obyekt_paket_delta_v1(4,70,$1,$2)', [hz.xmin, hz.kod]), /DENIED/); checks++;
const t4 = await full(); const t5 = await full(5, 70);
await db.exec('update t2_qator set hajm = 77, versiya = versiya + 1 where id = 202');
const dd4 = await delta(t4.xmin, t4.kod); const dd5 = await delta(t5.xmin, t5.kod, 5, 70);
eq(dd4.j.qatorlar.length, 0, 'object 4 sees nothing of object 5'); eq(dd5.j.qatorlar.map((r) => r.id).sort(), [201, 202]);
await db.exec("insert into t2_nakrutka_koef values (71,9,null,'k',1,1)");
eq((await delta(t4.xmin, t4.kod)).j.meta_bor, false, 'company-9 coefficient does not touch company 8');
eq((await delta(t5.xmin, t5.kod, 5, 70)).j.meta_bor, true);
await assert.rejects(db.query('select t2_obyekt_paket_delta_v1(999,7,null,null)'), /obyekt topilmadi/); checks++;

// ----- retention: cleanup moves the floor; older horizons become full -----
const keep = await full();
await db.exec("update t2_obyekt_jurnal set vaqt = now() - interval '40 days' where id <= (select min(id) + 5 from t2_obyekt_jurnal)");
const removed = (await db.query('select t2_obyekt_jurnal_tozala_v1(30, 50000) n')).rows[0].n;
ok(Number(removed) > 0, 'rows removed');
eq(await reasons(oldHorizons[1].xmin, oldHorizons[1].kod), 'gorizont_eski');
eq((await delta(keep.xmin, keep.kod)).j.toliq_kerak, false, 'a fresh horizon survives cleanup');
await assert.rejects(db.query('select t2_obyekt_jurnal_tozala_v1(3, 10)'), /7 kun/); checks++;

// ----- grants / RLS -----
const g = (await db.query(`select has_function_privilege('anon','t2_obyekt_paket_delta_v1(bigint,bigint,text,text)','execute') a,
  has_function_privilege('authenticated','t2_obyekt_paket_toliq_v1(bigint,bigint)','execute') b,
  has_function_privilege('service_role','t2_obyekt_paket_delta_v1(bigint,bigint,text,text)','execute') s,
  has_table_privilege('authenticated','t2_obyekt_jurnal','select') t, (select relrowsecurity from pg_class where oid='t2_obyekt_jurnal'::regclass) r`)).rows[0];
eq(g, { a: false, b: false, s: true, t: false, r: true });

// ----- rollback removes everything, apply again works -----
await db.exec(await readFile(M('20270204000200_t2_obyekt_paket_delta_v1.rollback.sql'), 'utf8'));
eq((await db.query("select count(*)::int n from pg_trigger where tgname like 't2_obyekt_jurnal_%'")).rows[0].n, 0);
eq((await db.query("select to_regclass('t2_obyekt_jurnal') a, to_regprocedure('t2_obyekt_paket_delta_v1(bigint,bigint,text,text)') b")).rows[0], { a: null, b: null });
await db.exec(await readFile(M('20270204000200_t2_obyekt_paket_delta_v1.sql'), 'utf8'));
eq((await db.query("select count(*)::int n from pg_trigger where tgname like 't2_obyekt_jurnal_%' and not tgisinternal")).rows[0].n, 28);
console.log('obyekt-paket-delta-pglite OK, checks=' + checks);
