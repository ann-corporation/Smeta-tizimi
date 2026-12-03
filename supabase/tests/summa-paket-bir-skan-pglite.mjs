// _t2_summa_paket_v1: ESKI (har podval qatori uchun _t2_summa_agg_v1) va YANGI (bir skan, _t2_summa_agg_guruh_v1) — jsonb AYNAN teng.
// Sintetik PostgreSQL (PGlite) — prodga tegmaydi. ESKI ta'riflar migratsiya fayllaridan o'qiladi (nusxa emas):
//   20270123000101 (7 arg agg), 20261121000000 (5 arg o'tkazgich + eski paket), 20261114600000 (jam), 20261212300000 (asl).
// Stublar (ikki tomonda bir xil, yangi migratsiya tegmaydi): _t2_obyekt_nk_v1, _t2_summa_paket_hisob_v1 (agg ning har kalitiga sezgir),
// t2_qator_holat (jadval), _t2_smeta_qatlam_qator_v1. Haqiqiy hisob/nakrutka funksiyalari bu testda YO'Q (ular agg ning sof funksiyasi).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const file = f => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8');
const NEW = '20270202000100_t2_summa_paket_bir_skan_v1';
const slice = (s, a, b) => { const i = s.indexOf(a); const j = b ? s.indexOf(b, i) : s.length; assert.ok(i >= 0 && j > i, 'anchor: ' + a); return s.slice(i, j); };

const eskiAgg = await file('20270123000101_t2_summa_transport_yagona.sql');
const podvalMig = await file('20261121000000_t2_akt_podval_v1.sql');
const rahbarMig = await file('20261114600000_t2_rahbar_panel_v1.sql');
const tezlikMig = await file('20261212300000_t2_tezlik_rpc_v1.sql');
const eskiOtkazgich = slice(podvalMig, '-- 5 argli eski imzo', 'commit;');
const jamFn = slice(rahbarMig, 'create or replace function public._t2_summa_paket_jam_v1', 'grant execute on function public._t2_summa_paket_jam_v1(jsonb) to service_role;');
const aslFn = slice(tezlikMig, 'CREATE OR REPLACE FUNCTION public.t2_qator_asl_v1', '$function$;\n') + '$function$;\n';
const yangiSql = (await file(NEW + '.sql'));
const rollbackSql = (await file(NEW + '.rollback.sql'));

const SCHEMA = `
  create role anon; create role authenticated; create role service_role;
  create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint not null);
  create table public.t2_qator_b(id bigint primary key, obyekt_id bigint not null, ota_id bigint, tur text, kat text, nom text, birlik text,
    summa numeric, hajm numeric, change_type text, qoshimcha boolean default false, zamena boolean default false,
    versiya_holat text not null default 'faol', transport_usul text);
  create index on public.t2_qator_b(obyekt_id); create index on public.t2_qator_b(ota_id);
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
  -- t2_qator o'qish hisoblagichi (har skan tuguni = 1 chaqiruv). Perf bazada bu view YO'Q (haqiqiy indeksli jadval).
  create sequence public.qator_skan_sanagich;
  create function public.qator_skan() returns setof public.t2_qator_b language plpgsql stable as
    $$ begin perform nextval('public.qator_skan_sanagich'); return query select * from public.t2_qator_b; end $$;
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
      select coalesce(max(id), 0) into v0 from public.t2_qator_b;
      -- 6 bolim (ildiz) qatorlari
      for i in 1..6 loop
        insert into public.t2_qator_b(id, obyekt_id, ota_id, tur, kat, nom) values (v0 + i, p_obyekt, null, 'bl', null, 'Bolim ' || i);
        sec := sec || (v0 + i);
      end loop;
      insert into public.t2_svod_yaxlit(obyekt_id, qator_id, turi, kontragent_nom, svod_summa, qqs_stavka, faol) values
        (p_obyekt, sec[1], 'svod', null, 123456.78, 12, true), (p_obyekt, sec[2], 'svod', null, null, null, true),
        (p_obyekt, sec[3], 'subpudrat', 'Kontragent A', null, null, true), (p_obyekt, sec[4], 'subpudrat', 'Kontragent B', null, null, true),
        (p_obyekt, sec[5], 'ustamasiz', null, null, null, true), (p_obyekt, sec[6], 'svod', null, 50000, 0, false);
      -- guruhlar (ichma-ich: ba'zilari oldingi guruh ostida)
      for i in 1..greatest(p_n / 25, 3) loop
        ota := case when i > 3 and random() < 0.35 then grp[1 + floor(random() * array_length(grp, 1))::int] else sec[1 + floor(random() * 6)::int] end;
        insert into public.t2_qator_b(id, obyekt_id, ota_id, tur, kat, nom) values (v0 + 6 + i, p_obyekt, ota, 'rz', null, 'Guruh ' || i);
        grp := grp || (v0 + 6 + i);
      end loop;
      -- barg qatorlar
      for i in 1..p_n loop
        sid := v0 + 6 + array_length(grp, 1) + i;
        r := random();
        ota := case when r < 0.1 then null when r < 0.25 then sec[1 + floor(random() * 6)::int] else grp[1 + floor(random() * array_length(grp, 1))::int] end;
        insert into public.t2_qator_b values (sid, p_obyekt, ota,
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

const mk = async (withView) => {
  const db = new PGlite();
  await db.exec(SCHEMA);
  await db.exec(aslFn);
  if (withView) await db.exec('create view public.t2_qator as select * from public.qator_skan();');
  else await db.exec('create view public.t2_qator as select * from public.t2_qator_b;');
  await db.exec(jamFn); await db.exec(eskiAgg); await db.exec(eskiOtkazgich);
  return db;
};
const skan = async (db, fn) => { await db.exec("select setval('public.qator_skan_sanagich', 1, false)"); const out = await fn(); const c = (await db.query("select last_value, is_called from public.qator_skan_sanagich")).rows[0]; return { out, skan: c.is_called ? Number(c.last_value) : 0 }; };

// ---- sintetik ma'lumot: 3 kompaniya, 6 obyekt (bittasi bo'sh, 900 — nk yo'q), turli aktlar/podvallar ----
const fill = async (db) => {
  await db.exec(`select public.gen_obyekt(101, 1, 140, 7, 45, 1000); select public.gen_obyekt(102, 1, 90, 5, 30, 2000);
    select public.gen_obyekt(201, 2, 160, 9, 50, 3000); select public.gen_obyekt(301, 3, 60, 4, 25, 4000);
    select public.gen_obyekt(153, 2, 220, 16, 60, 5000);
    insert into public.t2_obyekt values (777, 3), (900, 3);
    select public.gen_obyekt(900, 3, 30, 3, 12, 6000);`);
};

const cases = [];
const objSets = [[101], [153], [101, 102], [101, 102, 201, 301, 153], [201, 777], [777], [900], [101, 900], [101, 101, 102], [153, 999999], [101, 102, 201, 301, 153, 777, 900]];
const aktSets = [null, [], [1001, 1002, 1003, 1004], [1001, 1002, 2001, 5001, 5002, 5003, 5004, 5005, 5006, 5016], [3001, 3002, 3003, 3004, 3005, 3006, 3007, 3008, 3009]];
const windows = [[null, null], ['2026-03-01', null], [null, '2026-06-30'], ['2026-02-01', '2026-05-31']];
for (const o of objSets) for (const m of ['smeta', 'smeta_joriy', 'fakt']) cases.push({ o, m, a: null, w: [null, null] });
for (const o of objSets) for (const m of ['f2', 'f2_qoralama']) for (const w of windows) cases.push({ o, m, a: null, w });
for (const o of objSets) for (const a of aktSets) for (const w of [windows[0], windows[3]]) cases.push({ o, m: 'aktlar', a, w });
cases.push({ o: [], m: 'f2', a: null, w: [null, null] }, { o: [101], m: 'nomalum_olchov', a: null, w: [null, null] }, { o: null, m: 'f2', a: null, w: [null, null] });

const q = (c) => ['select obyekt_id, paket::text as p from public._t2_summa_paket_v1($1::bigint[], $2, $3::bigint[], $4::date, $5::date) order by obyekt_id, p', [c.o, c.m, c.a, c.w[0], c.w[1]]];
const runAll = async (db) => { const res = []; for (const c of cases) { const r = await db.query(...q(c)); res.push(r.rows.map(x => `${x.obyekt_id}|${x.p}`)); } return res; };

try {
  // ============ 1) ESKI natijalar + skan soni ============
  const eski = await mk(true); await fill(eski);
  const nPodval = Number((await eski.query('select count(*) c from public.t2_akt_podval')).rows[0].c);
  assert.ok(nPodval >= 20, 'podval qatorlari yetarli: ' + nPodval);
  const eskiNat = await runAll(eski);
  const probe = { o: [153], m: 'f2', a: null, w: [null, null] };
  const podval153 = Number((await eski.query(`select count(*) c from public.t2_akt_podval p join public.t2_akt a on a.id = p.akt_id where a.obyekt_id = 153 and a.tur = 'f2' and a.holat = 'tasdiqlangan'`)).rows[0].c);
  const probeAktlar = { o: [153], m: 'aktlar', a: [5001, 5002, 5003, 5004, 5005, 5006, 5007, 5008, 5009, 5010, 5011, 5012, 5013, 5014, 5015, 5016], w: [null, null] };
  const podvalAktlar = Number((await eski.query(`select count(*) c from public.t2_akt_podval p where p.akt_id between 5001 and 5016`)).rows[0].c);
  const eskiSkan = await skan(eski, () => eski.query(...q(probeAktlar)));
  const eskiSkanSiz = await skan(eski, () => eski.query(...q({ o: [153], m: 'smeta', a: null, w: [null, null] })));

  // ============ 2) YANGI migratsiya ============
  await eski.exec(yangiSql);
  const yangiNat = await runAll(eski);
  const yangiSkan = await skan(eski, () => eski.query(...q(probeAktlar)));
  const yangiSkanSiz = await skan(eski, () => eski.query(...q({ o: [153], m: 'smeta', a: null, w: [null, null] })));

  // ============ 3) tenglik ============
  let tekshirildi = 0, bosh = 0, podvalli = 0, podvalliSoni = 0;
  for (let i = 0; i < cases.length; i++) {
    assert.deepEqual(yangiNat[i], eskiNat[i], 'paket farqi: ' + JSON.stringify(cases[i]));
    tekshirildi++; if (!eskiNat[i].length) bosh++;
    for (const row of eskiNat[i]) { const p = JSON.parse(row.split('|').slice(1).join('|')); if (p.akt_podvalli > 0) { podvalli++; podvalliSoni += p.akt_podvalli; } }
  }
  assert.ok(podvalli >= 20, 'podvalli paketlar yetarli: ' + podvalli);
  assert.ok(eskiNat.some(r => r.length > 0));

  // agg darajasida: guruh funksiyasi == eski agg (siz va har bor juftligi) — HAR agg kaliti bo'yicha
  let aggJuft = 0;
  for (const c of cases) {
    if (!c.o || !c.o.length) continue;
    const g = (await eski.query('select gid, akt_id, blok, obyekt_id, agg::text as agg from public._t2_summa_agg_guruh_v1($1::bigint[], $2, $3::bigint[], $4::date, $5::date) order by gid, obyekt_id, agg::text', [c.o, c.m, c.a, c.w[0], c.w[1]])).rows;
    const sizOld = (await eski.query(`select obyekt_id, agg::text as agg from public._t2_summa_agg_v1($1::bigint[], $2, $3::bigint[], $4::date, $5::date, 'siz', null) order by obyekt_id, agg::text`, [c.o, c.m, c.a, c.w[0], c.w[1]])).rows;
    assert.deepEqual(g.filter(r => r.gid === '0' || r.gid === 0).map(r => `${r.obyekt_id}|${r.agg}`), sizOld.map(r => `${r.obyekt_id}|${r.agg}`), 'siz agg: ' + JSON.stringify(c));
    for (const r of g.filter(r => Number(r.gid) > 0)) {
      const old = (await eski.query(`select agg::text as agg from public._t2_summa_agg_v1(array[$1::bigint], 'aktlar', array[$2::bigint], null, null, 'bor', $3)`, [r.obyekt_id, r.akt_id, r.blok])).rows;
      assert.equal(old.length, 1); assert.equal(r.agg, old[0].agg, `bor agg akt=${r.akt_id} blok=${r.blok}`); aggJuft++;
    }
  }
  assert.ok(aggJuft >= 50, 'bor agg juftlari: ' + aggJuft);

  // grant / imzo / atributlar
  const attrs = (await eski.query(`select p.oid::regprocedure::text as sig, p.prosecdef, p.provolatile, p.proconfig, pg_get_function_result(p.oid) as res,
      has_function_privilege('anon', p.oid, 'execute') a, has_function_privilege('authenticated', p.oid, 'execute') u, has_function_privilege('service_role', p.oid, 'execute') s
      from pg_proc p where p.proname in ('_t2_summa_paket_v1', '_t2_summa_agg_guruh_v1') order by 1`)).rows;
  for (const r of attrs) { assert.deepEqual([r.a, r.u, r.s], [false, false, true], r.sig); assert.equal(r.prosecdef, false); assert.equal(r.provolatile, 's'); assert.deepEqual(r.proconfig, ['search_path=public, pg_temp']); }
  assert.ok(attrs.some(r => r.sig === '_t2_summa_paket_v1(bigint[],text,bigint[],date,date)' && r.res === 'TABLE(obyekt_id bigint, paket jsonb)'));

  // skan soni podval soniga BOG'LIQ EMAS: 1 ta podvalli akt ham, ko'p podvalli aktlar ham bir xil
  const bitta = await skan(eski, () => eski.query(...q({ o: [153], m: 'aktlar', a: [5001], w: [null, null] })));
  const kop = yangiSkan;
  assert.equal(kop.skan, bitta.skan, 'yangi: 1 podval ham, ' + podvalAktlar + ' podval ham bir xil skan soni');

  // ============ 4) rollback eski natijani qaytaradi ============
  await eski.exec(rollbackSql);
  assert.equal((await eski.query("select count(*) c from pg_proc where proname = '_t2_summa_agg_guruh_v1'")).rows[0].c, 0);
  const qaytgan = await runAll(eski);
  assert.deepEqual(qaytgan, eskiNat, 'rollbackdan keyin natija eski bilan teng');

  // ============ 5) SKAN SONI ============
  console.log(JSON.stringify({ skan_soni: { sharoit: `obyekt 153, aktlar, ${podvalAktlar} podval qatori (akt 5001..5016)`, eski: eskiSkan.skan, yangi: yangiSkan.skan,
    smeta_olchov_eski: eskiSkanSiz.skan, smeta_yangi: yangiSkanSiz.skan } }));
  assert.ok(podvalAktlar >= 8, 'bir nechta podval qatori: ' + podvalAktlar);
  assert.ok(yangiSkan.skan < eskiSkan.skan, 'yangi skan kamroq');
  console.log(JSON.stringify({ tenglik: { holatlar: tekshirildi, bosh_natija: bosh, podvalli_paketlar: podvalli, podvalli_akt_jami: podvalliSoni, agg_bor_juftlari: aggJuft, podval_qatorlari_bazada: nPodval }, skan: { eski_N: eskiSkan.skan, yangi_N: kop.skan, yangi_1podval: bitta.skan } }));
  await eski.close();

  // ============ 6) PERF (SINTETIK, PGlite — prod EMAS): ~25k qator, 16 podval ============
  if (!process.env.SKIP_PERF) {
    const perf = await mk(false);
    await perf.exec(`select public.gen_obyekt(153, 1, 25000, 16, 1500, 9000);
      update public.t2_akt set tur = 'f2', holat = 'tasdiqlangan' where obyekt_id = 153;
      delete from public.t2_akt_podval where blok <> '' or akt_id not in (select id from public.t2_akt where obyekt_id = 153);
      insert into public.t2_akt_podval(akt_id, blok, nk) select id, '', jsonb_build_object('НДС', 12, 'k', 2) from public.t2_akt where obyekt_id = 153 on conflict do nothing;
      analyze;`);
    const pc = (await perf.query(`select (select count(*) from public.t2_qator_b where obyekt_id = 153) as q, (select count(*) from public.t2_akt_podval p join public.t2_akt a on a.id = p.akt_id where a.obyekt_id = 153) as p`)).rows[0];
    const med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
    const vaqt = async (m) => { const t = []; let natija; for (let i = 0; i < 3; i++) { const t0 = performance.now(); natija = (await perf.query(...q({ o: [153], m, a: null, w: [null, null] }))).rows.map(r => r.p); t.push(performance.now() - t0); } return { ms: Math.round(med(t)), natija }; };
    const eskiT = {}; for (const m of ['f2', 'f2_qoralama', 'smeta', 'fakt']) eskiT[m] = await vaqt(m);
    await perf.exec(yangiSql);
    const yangiT = {}; for (const m of ['f2', 'f2_qoralama', 'smeta', 'fakt']) yangiT[m] = await vaqt(m);
    for (const m of Object.keys(eskiT)) assert.deepEqual(yangiT[m].natija, eskiT[m].natija, 'perf natija teng: ' + m);
    console.log(JSON.stringify({ perf_SINTETIK_pglite: { qator: Number(pc.q), podval: Number(pc.p),
      ms_eski: Object.fromEntries(Object.entries(eskiT).map(([k, v]) => [k, v.ms])), ms_yangi: Object.fromEntries(Object.entries(yangiT).map(([k, v]) => [k, v.ms])) } }));
    await perf.close();
  }
  console.log('summa-paket-bir-skan-pglite: OK');
} catch (e) { console.error(e); process.exitCode = 1; }
