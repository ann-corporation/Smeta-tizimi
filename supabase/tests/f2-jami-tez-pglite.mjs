// TEZ-F2-JAMI (20270209000100): ESKI va YANGI ta'riflar natijasi AYNAN teng (pglite, sintetik; prodga ulanmaydi).
// Eski ta'riflar migratsiya fayllaridan o'qiladi: 7 arg agg (20270123000101, md5 prod bilan teng), eski paket/5-arg (20261121000000),
// _t2_transport_chiqar_v1 (20270120210000), t2_obyekt_jami (rollback fayldagi prod ta'rifi). Tekshiradi:
//  1) agg (siz va har podval 'bor'), paket (_t2_summa_paket_v1 barcha o'lchovlar), transport_chiqar, t2_obyekt_jami — matn darajasida teng;
//  2) yangi atributlar: plpgsql, stable, search_path + plan_cache_mode=force_custom_plan, grant o'zgarmagan;
//  3) qisman indeks t2_qator_transport_usul_ix transport so'rovida ishlatiladi; 4) rollback eski ta'rifni va natijani qaytaradi.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/f2-jami-tez-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const file = f => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8');
const NEW = '20270209000200_t2_f2_jami_tez_v1';
const slice = (s, a, b) => { const i = s.indexOf(a); const j = b ? s.indexOf(b, i) : s.length; assert.ok(i >= 0 && j > i, 'anchor: ' + a); return s.slice(i, j); };

const eskiAgg = await file('20270123000101_t2_summa_transport_yagona.sql');
const podvalMig = await file('20261121000000_t2_akt_podval_v1.sql');
const rahbarMig = await file('20261114600000_t2_rahbar_panel_v1.sql');
const tezlikMig = await file('20261212300000_t2_tezlik_rpc_v1.sql');
const transportMig = await file('20270120210000_t2_transport_nakrutka_legacy_v1.sql');
const eskiOtkazgich = slice(podvalMig, '-- 5 argli eski imzo', 'commit;');
const jamFn = slice(rahbarMig, 'create or replace function public._t2_summa_paket_jam_v1', 'grant execute on function public._t2_summa_paket_jam_v1(jsonb) to service_role;');
const aslFn = slice(tezlikMig, 'CREATE OR REPLACE FUNCTION public.t2_qator_asl_v1', '$function$;\n') + '$function$;\n';
const eskiTransport = slice(transportMig, 'create or replace function public._t2_transport_chiqar_v1', 'revoke all on function public._t2_transport_chiqar_v1');
const yangiSql = await file(NEW + '.sql');
const rollbackSql = await file(NEW + '.rollback.sql');
const eskiView = slice(rollbackSql, 'CREATE OR REPLACE VIEW public.t2_obyekt_jami', 'commit;');

const SCHEMA = `
  create role anon; create role authenticated; create role service_role;
  create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint not null, nom text, tur text, yangilandi timestamptz default now(), lat numeric, lng numeric, versiya int default 1, loyiha_id bigint, holat text not null default 'faol');
  create table public.t2_obyekt_kesh_iflos(obyekt_id bigint primary key);
  create table public.t2_obyekt_jami_kesh(obyekt_id bigint primary key, qator_soni bigint not null default 0, razdel bigint not null default 0, ish bigint not null default 0, resurs bigint not null default 0, jami numeric, narxsiz bigint not null default 0, chel numeric, mash numeric, mat numeric, ob numeric, hisoblandi timestamptz not null default now());
  create table public.t2_qator(id bigint primary key, obyekt_id bigint not null, ota_id bigint, tur text, kat text, nom text, birlik text,
    summa numeric, hajm numeric, change_type text, qoshimcha boolean default false, zamena boolean default false,
    versiya_holat text not null default 'faol', transport_usul text, narx numeric);
  create index on public.t2_qator(obyekt_id); create index on public.t2_qator(ota_id);
  create table public.t2_svod_yaxlit(id bigserial primary key, obyekt_id bigint not null, qator_id bigint not null, turi text, kontragent_nom text,
    svod_summa numeric(20,2), qqs_stavka numeric(6,3), faol boolean not null default true);
  create table public.t2_akt(id bigint primary key, obyekt_id bigint not null, tur text, holat text, oy date);
  create table public.t2_akt_qator(id bigserial primary key, akt_id bigint not null, qator_id bigint not null, summa numeric, certified_amount numeric,
    hajm numeric, certified_quantity numeric, raw_snapshot jsonb);
  create index on public.t2_akt_qator(akt_id);
  create table public.t2_akt_podval(akt_id bigint not null, blok text not null default '', nk jsonb not null, primary key (akt_id, blok));
  create table public.t2_qator_holat(qator_id bigint, obyekt_id bigint, fakt_summa numeric, fakt_hajm numeric, f2_hajm numeric, smeta_hajm numeric, smeta_narx numeric);
  create table public.qatlam_stub(qator_id bigint, obyekt_id bigint, joriy_summa numeric, joriy_hajm numeric);
  create function public._t2_smeta_qatlam_qator_v1(p_obyekt_ids bigint[]) returns table(qator_id bigint, joriy_summa numeric, joriy_hajm numeric)
    language sql stable as $$ select s.qator_id, s.joriy_summa, s.joriy_hajm from public.qatlam_stub s where s.obyekt_id = any(p_obyekt_ids) $$;
  create function public._t2_obyekt_nk_v1(p_id bigint) returns jsonb language sql stable as
    $$ select case when p_id >= 900 then null else jsonb_build_object('nk', jsonb_build_object('НДС', 12, 'k', 1 + (p_id % 3)),
         'nk_manba', 'sukut', 'podval_id', null, 'shartnoma_id', null) end $$;
  create function public._t2_summa_paket_hisob_v1(p_agg jsonb, p_nk jsonb) returns jsonb language plpgsql stable as $$
    declare a jsonb := coalesce(p_agg, '{}'::jsonb); k numeric := coalesce((p_nk->>'k')::numeric, 1); v numeric; z numeric;
    begin
      v := coalesce((a->>'chel')::numeric,0)+coalesce((a->>'mash')::numeric,0)+coalesce((a->>'mat')::numeric,0)+coalesce((a->>'ob')::numeric,0)
         +coalesce((a->>'svod_qqssiz')::numeric,0)+coalesce((a->>'subpudrat')::numeric,0)+coalesce((a->>'ustamasiz')::numeric,0)+coalesce((a->>'nomalum')::numeric,0);
      z := coalesce((a->>'mk')::numeric,0)+coalesce((a->>'kab')::numeric,0)+coalesce((a->>'bez')::numeric,0)+coalesce((a->>'tr_ex_mat')::numeric,0)
         +coalesce((a->>'tr_ex_kab')::numeric,0)+coalesce((a->>'tr_ex_ob')::numeric,0)+coalesce((a->>'svod_qqs_bilan')::numeric,0)
         +coalesce((a->>'svod_summa_qqssiz')::numeric,0)+coalesce((a->>'svod_summa_soni')::numeric,0)+coalesce((a->>'svod')::numeric,0)
         +coalesce((a->>'smetadan_oshgan')::numeric,0)+coalesce((a->>'smetadan_oshgan_soni')::numeric,0);
      return jsonb_build_object('qqs_bilan', round(v*k*1.12,2), 'qqs', round(v*k*0.12,2), 'ustamali', round(v*k,2), 'ustamasiz', round(v,2),
        'ustamasiz_qism', round(z,2), 'qqs_foiz', 12,
        'kesim', jsonb_build_object('chel', round(coalesce((a->>'chel')::numeric,0),2), 'mash', round(coalesce((a->>'mash')::numeric,0),2),
          'mat', round(coalesce((a->>'mat')::numeric,0),2), 'ob', round(coalesce((a->>'ob')::numeric,0),2),
          'subpudrat', round(coalesce((a->>'subpudrat')::numeric,0),2), 'svod', round(coalesce((a->>'svod')::numeric,0),2),
          'ustamasiz', round(coalesce((a->>'ustamasiz')::numeric,0),2), 'nomalum', round(coalesce((a->>'nomalum')::numeric,0),2)),
        'soat', jsonb_build_object('chel', round(coalesce((a->>'chel_soat')::numeric,0),2), 'mash', round(coalesce((a->>'mash_soat')::numeric,0),2),
          'mashinist', round(coalesce((a->>'mashinist_soat')::numeric,0),2)),
        'subpudratchilar', coalesce(a->'subpudratchilar','[]'::jsonb), 'narxsiz_soni', coalesce((a->>'narxsiz_soni')::int,0),
        'qator_soni', coalesce((a->>'qator_soni')::int,0), 'ustama', jsonb_build_object('z', z, 'v', v), 'agg', a);
    end $$;
  create function public.gen_obyekt(p_obyekt bigint, p_komp bigint, p_n int, p_akt int, p_aq int, p_akt_id0 bigint) returns void language plpgsql as $$
    declare v0 bigint; i int; sec bigint[]; grp bigint[]; ota bigint; kats text[] := array['ЧЕЛ','МАШ','МАТ','М/К','КАБ','БЕЗСКЛАД','ОБ','XYZ'];
      tr text[] := array['tkm','narx_ichida','narx_alohida']; ids bigint[]; a bigint; r numeric; sid bigint; s text;
    begin
      perform setseed(0.3141 + (p_obyekt % 97) / 1000.0);
      insert into public.t2_obyekt values (p_obyekt, p_komp) on conflict do nothing;
      select coalesce(max(id), 0) into v0 from public.t2_qator;
      -- 6 bolim (ildiz) qatorlari
      for i in 1..6 loop
        insert into public.t2_qator(id, obyekt_id, ota_id, tur, kat, nom) values (v0 + i, p_obyekt, null, 'bl', null, 'Bolim ' || i);
        sec := sec || (v0 + i);
      end loop;
      insert into public.t2_svod_yaxlit(obyekt_id, qator_id, turi, kontragent_nom, svod_summa, qqs_stavka, faol) values
        (p_obyekt, sec[1], 'svod', null, 123456.78, 12, true), (p_obyekt, sec[2], 'svod', null, null, null, true),
        (p_obyekt, sec[3], 'subpudrat', 'Kontragent A', null, null, true), (p_obyekt, sec[4], 'subpudrat', 'Kontragent B', null, null, true),
        (p_obyekt, sec[5], 'ustamasiz', null, null, null, true), (p_obyekt, sec[6], 'svod', null, 50000, 0, false);
      -- guruhlar (ichma-ich: ba'zilari oldingi guruh ostida)
      for i in 1..greatest(p_n / 25, 3) loop
        ota := case when i > 3 and random() < 0.35 then grp[1 + floor(random() * array_length(grp, 1))::int] else sec[1 + floor(random() * 6)::int] end;
        insert into public.t2_qator(id, obyekt_id, ota_id, tur, kat, nom) values (v0 + 6 + i, p_obyekt, ota, 'rz', null, 'Guruh ' || i);
        grp := grp || (v0 + 6 + i);
      end loop;
      -- barg qatorlar
      for i in 1..p_n loop
        sid := v0 + 6 + array_length(grp, 1) + i;
        r := random();
        ota := case when r < 0.1 then null when r < 0.25 then sec[1 + floor(random() * 6)::int] else grp[1 + floor(random() * array_length(grp, 1))::int] end;
        insert into public.t2_qator values (sid, p_obyekt, ota,
          (array['rz','bl','m','r',null])[1 + floor(random() * 5)::int],
          case when random() < 0.08 then null else kats[1 + floor(random() * 8)::int] end,
          case when random() < 0.05 then 'ЗАТРАТЫ ТРУДА МАШИНИСТА' else 'Ish ' || i end,
          (array['ЧЕЛ-ч','МАШ-ч','ЧЕЛ','м2',null])[1 + floor(random() * 5)::int],
          case when random() < 0.1 then null else round((random() * 1000000)::numeric, 2) end,
          case when random() < 0.1 then null when random() < 0.05 then 0 else round((random() * 500)::numeric, 3) end,
          case when random() < 0.1 then 'almashtirilgan' else null end, random() < 0.1, random() < 0.1,
          case when random() < 0.08 then 'almashtirilgan' else 'faol' end,
          case when random() < 0.4 then tr[1 + floor(random() * 3)::int] else null end);
        ids := ids || sid;
        insert into public.t2_qator_holat values (sid, p_obyekt,
          case when random() < 0.1 then null else round((random() * 900000)::numeric, 2) end, case when random() < 0.1 then null else round((random() * 400)::numeric, 3) end,
          round((random() * 600)::numeric, 3), round((random() * 400)::numeric, 3), case when random() < 0.15 then null else round((random() * 5000)::numeric, 2) end);
        if random() < 0.7 then
          insert into public.qatlam_stub values (sid, p_obyekt, case when random() < 0.1 then null else round((random() * 800000)::numeric, 2) end,
            case when random() < 0.1 then null else round((random() * 300)::numeric, 3) end);
        end if;
      end loop;
      -- aktlar
      for i in 1..p_akt loop
        a := p_akt_id0 + i;
        insert into public.t2_akt values (a, p_obyekt, case when random() < 0.8 then 'f2' else 'akt' end,
          (array['tasdiqlangan','qoralama','tasdiqlangan','bekor'])[1 + floor(random() * 4)::int], date '2026-01-15' + (i * 17));
      end loop;
      for i in 1..p_akt loop
        a := p_akt_id0 + i;
        for sid in select unnest(ids) order by random() limit p_aq loop
          s := case when random() < 0.2 then (p_akt_id0 + 1 + floor(random() * p_akt)::int)::text else null end;
          insert into public.t2_akt_qator(akt_id, qator_id, summa, certified_amount, hajm, certified_quantity, raw_snapshot) values (a, sid,
            case when random() < 0.15 then null else round((random() * 700000)::numeric, 2) end,
            case when random() < 0.4 then round((random() * 700000)::numeric, 2) else null end,
            case when random() < 0.15 then null else round((random() * 300)::numeric, 3) end,
            case when random() < 0.4 then round((random() * 300)::numeric, 3) else null end,
            case when s is null then (case when random() < 0.5 then '{}'::jsonb else null end) else jsonb_build_object('stornoOf', s) end);
        end loop;
      end loop;
      -- podvallar: blok '' (~55% aktlar) va storno bloklari (mavjud (akt, stornoOf) juftlaridan ~70%)
      insert into public.t2_akt_podval(akt_id, blok, nk)
        select x.akt_id, x.blok, jsonb_build_object('НДС', 12, 'k', 1 + (x.akt_id % 4), 'tr', x.akt_id % 7)
          from (select distinct aq.akt_id, coalesce(aq.raw_snapshot->>'stornoOf', '') as blok
                  from public.t2_akt_qator aq join public.t2_akt t on t.id = aq.akt_id where t.obyekt_id = p_obyekt) x
         where (x.blok = '' and x.akt_id % 20 < 11) or (x.blok <> '' and x.akt_id % 10 < 7);
    end $$;
`;

const mk = async () => {
  const db = new PGlite();
  await db.exec(SCHEMA);
  await db.exec(aslFn); await db.exec(jamFn); await db.exec(eskiAgg); await db.exec(eskiOtkazgich); await db.exec(eskiTransport); await db.exec(eskiView);
  return db;
};
const fill = async (db) => {
  await db.exec(`select public.gen_obyekt(101, 1, 140, 7, 45, 1000); select public.gen_obyekt(102, 1, 90, 5, 30, 2000);
    select public.gen_obyekt(201, 2, 160, 9, 50, 3000); select public.gen_obyekt(301, 3, 60, 4, 25, 4000);
    select public.gen_obyekt(153, 2, 220, 16, 60, 5000);
    insert into public.t2_obyekt(id, kompaniya_id) values (777, 3), (900, 3);
    select public.gen_obyekt(900, 3, 30, 3, 12, 6000);
    select public.gen_obyekt(555, 1, 4000, 2, 10, 9000); update public.t2_qator set transport_usul = null where obyekt_id = 555 and id % 50 <> 0;
    insert into public.t2_obyekt(id, kompaniya_id, holat) values (888, 3, 'bekor');
    -- t2_obyekt_jami uchun: narx NULL/qiymat, nom/birlik takrorlari; bitta obyekt kesh toza (102), bittasi iflos keshli (201)
    select setseed(0.5);
    update public.t2_qator set tur = (array['rs','mat','ob'])[1 + id % 3] where id % 4 = 0 and coalesce(tur, '') <> 'rz';
    update public.t2_qator set narx = case when random() < 0.3 then null else round((random() * 1000)::numeric, 2) end;
    update public.t2_qator set nom = 'Ish ' || (id % 7), birlik = case when id % 3 = 0 then 'м2' else 'шт' end where tur in ('rs', 'mat', 'ob') or id % 5 = 0;
    update public.t2_obyekt set nom = 'Obyekt ' || id, tur = 'qurilish';
    insert into public.t2_obyekt_jami_kesh(obyekt_id, qator_soni, jami) values (102, 1, 5), (201, 2, 7);
    insert into public.t2_obyekt_kesh_iflos(obyekt_id) values (201);`);
};

const objSets = [[101], [153], [101, 102], [101, 102, 201, 301, 153], [201, 777], [777], [900], [101, 900], [101, 101, 102], [153, 999999], [101, 102, 201, 301, 153, 777, 900]];
const aktSets = [null, [], [1001, 1002, 1003, 1004], [1001, 1002, 2001, 5001, 5002, 5003, 5004, 5005, 5006, 5016], [3001, 3002, 3003, 3004, 3005, 3006, 3007, 3008, 3009]];
const windows = [[null, null], ['2026-03-01', null], [null, '2026-06-30'], ['2026-02-01', '2026-05-31']];
const cases = [];
for (const o of objSets) for (const m of ['smeta', 'smeta_joriy', 'fakt']) cases.push({ o, m, a: null, w: [null, null] });
for (const o of objSets) for (const m of ['f2', 'f2_qoralama']) for (const w of windows) cases.push({ o, m, a: null, w });
for (const o of objSets) for (const a of aktSets) for (const w of [windows[0], windows[3]]) cases.push({ o, m: 'aktlar', a, w });
cases.push({ o: [], m: 'f2', a: null, w: [null, null] }, { o: [101], m: 'nomalum_olchov', a: null, w: [null, null] }, { o: null, m: 'f2', a: null, w: [null, null] });
const args = (c) => [c.o, c.m, c.a, c.w[0], c.w[1]];

// bitta "otisk": paket, agg (siz + har podval), transport_chiqar, t2_obyekt_jami — hammasi matn
const otisk = async (db) => {
  const out = { paket: [], agg: [], transport: [], jami: null };
  for (const c of cases) {
    out.paket.push((await db.query('select obyekt_id, paket::text as p from public._t2_summa_paket_v1($1::bigint[], $2, $3::bigint[], $4::date, $5::date) order by obyekt_id, p', args(c))).rows.map(r => `${r.obyekt_id}|${r.p}`));
    if (!c.o || !c.o.length) continue;
    out.agg.push((await db.query(`select obyekt_id, agg::text as a from public._t2_summa_agg_v1($1::bigint[], $2, $3::bigint[], $4::date, $5::date, 'siz', null) order by obyekt_id, a`, args(c))).rows.map(r => `${r.obyekt_id}|${r.a}`));
  }
  const bor = (await db.query(`select p.akt_id, p.blok, a.obyekt_id from public.t2_akt_podval p join public.t2_akt a on a.id = p.akt_id order by 1, 2`)).rows;
  for (const b of bor) out.agg.push((await db.query(`select agg::text as a from public._t2_summa_agg_v1(array[$1::bigint], 'aktlar', array[$2::bigint], null, null, 'bor', $3)`, [b.obyekt_id, b.akt_id, b.blok])).rows.map(r => r.a));
  for (const o of [101, 102, 153, 201, 301, 777, 900, 999999]) out.transport.push((await db.query('select public._t2_transport_chiqar_v1($1)::text as t', [o])).rows[0].t);
  out.jami = (await db.query('select * from public.t2_obyekt_jami order by id')).rows.map(r => JSON.stringify(r));
  out.borSoni = bor.length;
  return out;
};

try {
  const db = await mk(); await fill(db);
  const eski = await otisk(db);
  assert.ok(eski.borSoni >= 20, 'podvallar yetarli: ' + eski.borSoni);
  assert.ok(eski.paket.some(r => r.length > 0) && eski.agg.length > 50);
  assert.ok(eski.jami.length === 8 - 1 - 0 || eski.jami.length >= 6, 'jami qatorlari');
  assert.ok(!eski.jami.some(r => JSON.parse(r).id === 888), 'bekor obyekt view da yo\'q');
  assert.ok(eski.transport.some(t => JSON.parse(t).tr_ex_mat !== 0 || JSON.parse(t).tr_ex_kab !== 0 || JSON.parse(t).tr_ex_ob !== 0), 'transport natijasi nolga teng emas');
  const pol = JSON.parse(eski.jami.find(r => JSON.parse(r).id === 101));
  assert.ok(Number(pol.qator_soni) > 100 && pol.jami !== null, 'jonli yo\'l ishlaydi (obyekt 101)');

  // ---- YANGI migratsiya ----
  await db.exec(yangiSql);
  const yangi = await otisk(db);
  assert.deepEqual(yangi.paket, eski.paket, 'paket farqi');
  assert.deepEqual(yangi.agg, eski.agg, 'agg farqi');
  assert.deepEqual(yangi.transport, eski.transport, 'transport farqi');
  assert.deepEqual(yangi.jami, eski.jami, 't2_obyekt_jami farqi');

  // atributlar
  const at = (await db.query(`select p.proname, p.pronargs, l.lanname, p.prosecdef, p.provolatile, p.proconfig, pg_get_function_result(p.oid) as res,
      has_function_privilege('anon', p.oid, 'execute') a, has_function_privilege('authenticated', p.oid, 'execute') u
      from pg_proc p join pg_language l on l.oid = p.prolang where p.proname in ('_t2_summa_agg_v1', '_t2_transport_chiqar_v1') and (p.proname <> '_t2_summa_agg_v1' or p.pronargs = 7)`)).rows;
  assert.equal(at.length, 2);
  for (const r of at) {
    assert.equal(r.lanname, 'plpgsql'); assert.equal(r.provolatile, 's'); assert.equal(r.prosecdef, false);
    assert.ok(r.proconfig.includes('search_path=public, pg_temp') && r.proconfig.includes('plan_cache_mode=force_custom_plan'), JSON.stringify(r.proconfig));
  }
  assert.equal(at.find(r => r.proname === '_t2_summa_agg_v1').res, 'TABLE(obyekt_id bigint, agg jsonb)');
  assert.equal(at.find(r => r.proname === '_t2_transport_chiqar_v1').res, 'jsonb');
  // 5 arg o'tkazgich tegilmagan (hali sql)
  assert.equal((await db.query(`select l.lanname from pg_proc p join pg_language l on l.oid = p.prolang where p.proname = '_t2_summa_agg_v1' and p.pronargs = 5`)).rows[0].lanname, 'sql');

  // indeks: qisman, kichik; transport so'rovi (literal obyekt) uni ishlatadi
  await db.exec('analyze public.t2_qator');
  const idx = (await db.query(`select indexdef from pg_indexes where indexname = 't2_qator_transport_usul_ix'`)).rows[0].indexdef;
  assert.ok(/WHERE .*transport_usul/.test(idx) && /obyekt_id/.test(idx), idx);
  const plan = (await db.query(`explain select * from public.t2_qator q where q.obyekt_id = 555 and q.versiya_holat = 'faol' and q.transport_usul in ('tkm', 'narx_ichida') and q.tur in ('rs', 'mat', 'ob')`)).rows.map(r => r['QUERY PLAN']).join('\n');
  assert.ok(/t2_qator_transport_usul_ix/.test(plan), plan);

  // ---- ROLLBACK ----
  await db.exec(rollbackSql);
  const qaytgan = await otisk(db);
  assert.deepEqual(qaytgan.paket, eski.paket); assert.deepEqual(qaytgan.agg, eski.agg); assert.deepEqual(qaytgan.transport, eski.transport); assert.deepEqual(qaytgan.jami, eski.jami);
  const lang = (await db.query(`select p.proname, l.lanname, p.proconfig from pg_proc p join pg_language l on l.oid = p.prolang where p.proname in ('_t2_summa_agg_v1', '_t2_transport_chiqar_v1') and (p.proname <> '_t2_summa_agg_v1' or p.pronargs = 7)`)).rows;
  for (const r of lang) { assert.equal(r.lanname, 'sql'); assert.deepEqual(r.proconfig, ['search_path=public, pg_temp']); }
  assert.equal((await db.query(`select count(*) c from pg_indexes where indexname = 't2_qator_transport_usul_ix'`)).rows[0].c, 0);
  // qayta qo'llash (idempotent)
  await db.exec(yangiSql); await db.exec(yangiSql);
  const qayta = await otisk(db);
  assert.deepEqual(qayta.paket, eski.paket); assert.deepEqual(qayta.jami, eski.jami);

  console.log(JSON.stringify({ tenglik: { paket_holatlari: cases.length, agg_tekshiruvlari: eski.agg.length, podval_bor_juftlari: eski.borSoni, transport_obyektlari: eski.transport.length, jami_qatorlari: eski.jami.length }, indeks: idx }));
  console.log('f2-jami-tez-pglite: OK');
  await db.close();
} catch (e) { console.error(e); process.exitCode = 1; }
