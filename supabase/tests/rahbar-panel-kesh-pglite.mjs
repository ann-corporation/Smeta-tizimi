// RAHBAR-PANEL-KESH-20261208 (20270212000600) - pglite: kesh yaroqliligi, byudjet+eskirgan belgisi, panel `kesh` bloki,
// snapshot.qaytar iflos belgisi, eskirgan yangilash, kesh-jonli farqi. Haqiqiy migratsiya fayli ishlaydi; tashqi funksiyalar stub.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/rahbar-panel-kesh-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];

try {
  await db.exec(`
    create role service_role; create role anon; create role authenticated;
    create schema snapshot;
    create table public.t2_obyekt (id bigint primary key, kompaniya_id bigint not null, nom text);
    create table public.t2_akt (id bigint primary key, obyekt_id bigint, tur text, holat text, oy date);
    create table public.t2_shartnoma_bog (shartnoma_id bigint, obyekt_id bigint);
    create table public.t2_obyekt_kesh (obyekt_id bigint primary key, kompaniya_id bigint, smeta jsonb, smeta_joriy jsonb, fakt jsonb, f2 jsonb,
      f2_qoralama jsonb, f2_oy jsonb not null default '{}', hisoblandi timestamptz not null default now(), hisob_ms integer);
    create table public.t2_obyekt_kesh_iflos (obyekt_id bigint primary key, kompaniya_id bigint not null, versiya bigint not null default 1, sabab text, vaqt timestamptz not null default clock_timestamp());
    -- "jonli hisob" stubi: jadvaldagi qiymat (sekin obyektlar uchun pg_sleep)
    create table public._canli (obyekt_id bigint, olchov text, paket jsonb, uyqu numeric default 0, primary key (obyekt_id, olchov));
    create table public._chaqiruv (obyekt_id bigint, olchov text);
    create function public._t2_summa_paket_v1(p_ids bigint[], p_olchov text, p_akt bigint[] default null, p_dan date default null, p_gacha date default null)
      returns table(obyekt_id bigint, paket jsonb) language plpgsql volatile as $$
      declare r record; begin
        for r in select c.* from public._canli c where c.obyekt_id = any(p_ids) and c.olchov = p_olchov order by 1 loop
          if r.uyqu > 0 then perform pg_sleep(r.uyqu); end if;
          insert into public._chaqiruv values (r.obyekt_id, p_olchov);
          obyekt_id := r.obyekt_id; paket := r.paket; return next;
        end loop; end $$;
    create function public._t2_kesh_yengil_hisobla_v1(p_id bigint) returns void language plpgsql as $$
      begin
        insert into public.t2_obyekt_kesh as k (obyekt_id, kompaniya_id, smeta, fakt, f2, f2_qoralama, hisoblandi, hisob_ms)
        select p_id, o.kompaniya_id, (select paket from public._canli where obyekt_id = p_id and olchov = 'smeta'),
               (select paket from public._canli where obyekt_id = p_id and olchov = 'fakt'), (select paket from public._canli where obyekt_id = p_id and olchov = 'f2'), null, now(), 5
          from public.t2_obyekt o where o.id = p_id
        on conflict (obyekt_id) do update set smeta = excluded.smeta, fakt = excluded.fakt, f2 = excluded.f2, hisoblandi = excluded.hisoblandi;
      end $$;
    -- _t2_kesh_belgila_v1: 20261214400000 dagi aynan shu matn
    create function public._t2_kesh_belgila_v1(p_ids bigint[], p_sabab text)
      returns void language sql volatile security definer set search_path = public, pg_temp as $$
      insert into public.t2_obyekt_kesh_iflos (obyekt_id, kompaniya_id, sabab)
      select o.id, o.kompaniya_id, p_sabab from public.t2_obyekt o where o.id = any(coalesce(p_ids, '{}'::bigint[])) order by o.id
      on conflict (obyekt_id) do update set versiya = public.t2_obyekt_kesh_iflos.versiya + 1, vaqt = clock_timestamp(), sabab = excluded.sabab; $$;
    create function public.t2_actor_kompaniya_azo_tekshir(a bigint, b bigint) returns void language sql as $$ select 1 $$;
    create function public.t2_require_permission_v2(a bigint, b bigint, c text) returns void language sql as $$ select 1 $$;
    -- panel stubi: haqiqiy panelning javob qismi bilan bir xil anchor
    create function public.t2_rahbar_panel_v1(p_kompaniya_id bigint, p_actor_id bigint, p_davr_dan date default null, p_davr_gacha date default null, p_obyekt_id bigint default null)
      returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $f$
      declare v_ob bigint[]; v_sm jsonb;
      begin
        select coalesce(array_agg(id order by id), '{}') into v_ob from public.t2_obyekt where kompaniya_id = p_kompaniya_id;
        select jsonb_object_agg(p.obyekt_id::text, p.paket) into v_sm from public._t2_summa_paket_kesh_v1(v_ob, 'smeta') p;
        return jsonb_build_object(
          'ok', true, 'generated_at', now(), 'versiya', 1,
          'smeta', v_sm);
      end $f$;
    -- snapshot.qaytar stubi: haqiqiy matndagi anchor (bitta), replica rejimi bilan
    create function snapshot.qaytar(p_snapshot_id bigint, p_tasdiq text, p_muallif text default null)
      returns jsonb language plpgsql security definer set search_path to '' as $f$
      declare v_s record; v_sh bigint[]; v_srr text;
      begin
        select 1 as dummy, p_snapshot_id as obyekt_id into v_s;
        v_sh := array(select b.shartnoma_id from public.t2_shartnoma_bog b where b.obyekt_id = p_snapshot_id);
        v_srr := current_setting('session_replication_role');
        set local session_replication_role = replica;
        execute format('set local session_replication_role = %s', v_srr);
        return jsonb_build_object('ok', true);
      end $f$;
  `);
  await db.exec(await readFile(new URL('../migrations/20270212000600_t2_rahbar_panel_kesh_v2.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../migrations/20270212000600_t2_rahbar_panel_kesh_v2.acceptance.sql', import.meta.url), 'utf8'));
  // idempotent: ikkinchi marta qo'llash patchlarni takrorlamaydi
  await db.exec(await readFile(new URL('../migrations/20270212000600_t2_rahbar_panel_kesh_v2.sql', import.meta.url), 'utf8'));

  const P = (n) => JSON.stringify({ ustamasiz: n, ustamali: n * 2, qqs_bilan: n * 3 });
  // fixture: 4 obyekt (komp 123), 1 obyekt boshqa kompaniya
  await db.exec(`insert into public.t2_obyekt values (1,123,'A'),(2,123,'B'),(3,123,'C'),(4,123,'D'),(9,555,'X')`);
  for (const id of [1, 2, 3, 4]) {
    await db.exec(`insert into public._canli (obyekt_id, olchov, paket) values (${id}, 'smeta', '${P(id * 10)}'), (${id}, 'fakt', '${P(id)}'), (${id}, 'f2', '${P(id)}')`);
    await db.exec(`insert into public.t2_obyekt_kesh (obyekt_id, kompaniya_id, smeta, fakt, f2, hisoblandi, hisob_ms)
      values (${id}, 123, '${P(id * 10)}', '${P(id)}', '${P(id)}', now() - interval '${id === 1 ? 10 : 1} days', 100)`);
  }
  const panel = async () => (await one(`select public.t2_rahbar_panel_v1(123, 1) as r`)).r;
  const sm = (r, id) => Number(r.smeta[String(id)].ustamasiz);

  // 1) TTL: 10 kunlik qator ham toza (14 kun) -> jonli chaqirilmaydi; panel `kesh` bloki bor
  await db.exec(`delete from public._chaqiruv`);
  let r = await panel();
  assert.equal(r.ok, true);
  assert.equal((await q(`select * from public._chaqiruv`)).length, 0, 'toza keshda jonli hisob chaqirilmasligi kerak');
  assert.equal(r.kesh.obyekt_soni, 4); assert.equal(r.kesh.toza_soni, 4); assert.equal(r.kesh.holat, 'toza');
  assert.deepEqual(r.kesh.eskirgan_obyektlar, []);

  // 2) TTL tugasa (15 kun) -> jonli
  await db.exec(`update public.t2_obyekt_kesh set hisoblandi = now() - interval '15 days' where obyekt_id = 1; update public._canli set paket = '${P(777)}' where obyekt_id = 1 and olchov = 'smeta'`);
  r = await panel();
  assert.equal(sm(r, 1), 777, 'TTL tugagan obyekt jonli (yagona manba)');
  assert.equal(r.kesh.toza_soni, 3);

  // 3) iflos obyekt -> jonli qiymat (kesh eski)
  await db.exec(`update public.t2_obyekt_kesh set hisoblandi = now() where obyekt_id = 1`);
  await db.exec(`select public._t2_kesh_belgila_v1(array[2::bigint], 'sinov'); update public._canli set paket = '${P(555)}' where obyekt_id = 2 and olchov = 'smeta'`);
  r = await panel();
  assert.equal(sm(r, 2), 555, 'iflos obyekt jonli hisoblanadi');
  assert.equal(r.kesh.iflos_soni, 1);
  assert.equal(r.kesh.holat, 'toza', 'byudjet yetarli: eskirgan berilmadi');

  // 4) byudjet tugasa: iflos obyekt eski qator bilan beriladi va BELGILANADI; arzoni jonli
  await db.exec(`select public._t2_kesh_belgila_v1(array[3::bigint, 4::bigint], 'sinov')`);
  await db.exec(`update public.t2_obyekt_kesh set hisob_ms = 100 where obyekt_id = 3; update public.t2_obyekt_kesh set hisob_ms = 20000 where obyekt_id = 4`);
  await db.exec(`update public._canli set paket = '${P(333)}' where obyekt_id = 3 and olchov = 'smeta'; update public._canli set paket = '${P(444)}' where obyekt_id = 4 and olchov = 'smeta'`);
  r = await (async () => { // yagona tranzaksiya (byudjet GUC lari tranzaksiya bo'yicha)
    await db.exec('begin'); await db.exec(`select set_config('t2.kesh_byudjet_s', '2', true)`);
    const x = (await one(`select public.t2_rahbar_panel_v1(123, 1) as r`)).r; await db.exec('commit'); return x; })();
  assert.equal(sm(r, 3), 333, 'arzon iflos obyekt jonli');
  assert.equal(sm(r, 4), 40, 'qimmat iflos obyekt byudjetga sig\'madi -> eski kesh qatori');
  assert.deepEqual(r.kesh.eskirgan_obyektlar, [4]);
  assert.equal(r.kesh.holat, 'eskirgan_bor');

  // 5) keshsiz obyektda eski qator yo'q -> byudjetdan qat'i nazar jonli
  await db.exec(`insert into public.t2_obyekt values (5,123,'E'); insert into public._canli (obyekt_id, olchov, paket) values (5, 'smeta', '${P(50)}')`);
  r = await (async () => { await db.exec('begin'); await db.exec(`select set_config('t2.kesh_byudjet_s', '0', true)`);
    const x = (await one(`select public.t2_rahbar_panel_v1(123, 1) as r`)).r; await db.exec('commit'); return x; })();
  assert.equal(sm(r, 5), 50); assert.equal(r.kesh.keshsiz_soni, 1);

  // 6) boshqa kompaniya obyekti panelga aralashmaydi
  assert.equal(r.smeta['9'], undefined);

  // 7) snapshot.qaytar: replica rejimida ham obyekt va shartnomadagi qo'shni obyektlar iflos
  await db.exec(`delete from public.t2_obyekt_kesh_iflos; insert into public.t2_shartnoma_bog values (7, 1), (7, 2), (8, 3)`);
  await db.exec(`select snapshot.qaytar(1, 'HA')`);
  const ifl = (await q(`select obyekt_id, sabab from public.t2_obyekt_kesh_iflos order by 1`));
  assert.deepEqual(ifl.map((x) => Number(x.obyekt_id)), [1, 2], "qaytar obyekt va shartnomadagi qo'shni obyekt (7: 1,2) iflos; 3 (shartnoma 8) emas");
  assert.ok(ifl.every((x) => x.sabab === 'snapshot_qaytar'));

  // 8) eskirgan yangilash: 4 kundan eski, iflos EMAS qatorlar yangilanadi; iflos tegilmaydi
  await db.exec(`delete from public.t2_obyekt_kesh_iflos; select public._t2_kesh_belgila_v1(array[4::bigint], 'sinov')`);
  await db.exec(`update public.t2_obyekt_kesh set hisoblandi = now() - interval '6 days'; update public._canli set paket = '${P(1234)}' where obyekt_id in (1,3) and olchov = 'smeta'`);
  const y = (await one(`select public.t2_kesh_eskirgan_yangila_v1(10, 30, 4) as r`)).r;
  assert.equal(y.hisoblandi, 3, '1,2,3 yangilandi; 4 iflos - yengil job ishi');
  assert.equal(Number((await one(`select (smeta->>'ustamasiz')::numeric as v from public.t2_obyekt_kesh where obyekt_id = 1`)).v), 1234);
  assert.ok((await one(`select hisoblandi < now() - interval '5 days' as eski from public.t2_obyekt_kesh where obyekt_id = 4`)).eski, 'iflos qator tegilmagan');
  assert.equal((await q(`select 1 from public.t2_obyekt_kesh_iflos where obyekt_id = 4`)).length, 1);

  // 9) kesh-jonli farqi: bir obyektda farq bor
  await db.exec(`update public._canli set paket = '${P(999)}' where obyekt_id = 2 and olchov = 'f2'`);
  const f = (await one(`select public.t2_kesh_farq_v1(123, 1) as r`)).r;
  assert.equal(f.ok, true);
  const farqli = f.farqlar.filter((x) => Number(x.obyekt_id) === 2);
  assert.equal(farqli.length, 1); assert.ok(farqli[0].olchovlar.f2); assert.equal(farqli[0].olchovlar.smeta, undefined);
  // 10) rollback: patchlar olib tashlanadi, eski o'qish (3 kun) tiklanadi, yangi funksiyalar yo'q
  await db.exec(await readFile(new URL('../migrations/20270212000600_t2_rahbar_panel_kesh_v2.rollback.sql', import.meta.url), 'utf8'));
  const pd = await one(`select pg_get_functiondef('public.t2_rahbar_panel_v1(bigint,bigint,date,date,bigint)'::regprocedure) as d, pg_get_functiondef('snapshot.qaytar(bigint,text,text)'::regprocedure) as q, pg_get_functiondef('public._t2_summa_paket_kesh_v1(bigint[],text,date,date)'::regprocedure) as k`);
  assert.ok(!pd.d.includes('_t2_kesh_panel_holat_v1'), 'panel patchi olib tashlandi');
  assert.ok(!pd.q.includes('_t2_kesh_belgila_v1') && pd.q.includes('session_replication_role = %s'), 'qaytar patchi olib tashlandi');
  assert.ok(pd.k.includes('3 days'));
  assert.equal((await q(`select 1 from pg_proc where proname in ('t2_kesh_farq_v1','t2_kesh_eskirgan_yangila_v1','_t2_kesh_panel_holat_v1')`)).length, 0);
  console.log('rahbar-panel-kesh-pglite: OK');
} catch (e) {
  console.error(e); process.exitCode = 1;
}
