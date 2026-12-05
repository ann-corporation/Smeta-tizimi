// NARX-DINAMIKA-F5: rahbar yig'indisi t2_narx_dinamika_rahbar_v1 (sintetik PGlite). Har raqam QO'LDA hisoblangan.
// Haqiqiy migratsiya: 20270201000500. Fixture (tashqi chegara): t2_obyekt, kesh/iflos jadvallari (F4 ustunlari), a'zolik funksiyasi stubi.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = file => readFile(new URL(file, import.meta.url), 'utf8');
const q = async (text, params = []) => (await db.query(text, params)).rows;
const D = '2026-12-03';
const rahbar = async (komp = 1, actor = 10, sana = D, limit = 50) => (await q('select public.t2_narx_dinamika_rahbar_v1($1,$2,$3,$4) as r', [komp, actor, sana, limit]))[0].r;
const paket = (farq, ustamali, nomalum, foiz) => JSON.stringify({ qoldiq: { malum: { farq }, nomalum: { baza: nomalum }, ustamali }, qamrov: { malum_foiz: foiz } });

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint not null, nom text);
    create table public.t2_obyekt_narx_kesh(obyekt_id bigint not null, hisob_sana date not null, kompaniya_id bigint not null, paket jsonb not null,
      iflos_versiya bigint not null default 0, hisoblandi timestamptz not null default now(), hisob_ms integer, primary key (obyekt_id, hisob_sana));
    create table public.t2_obyekt_narx_iflos(obyekt_id bigint primary key, kompaniya_id bigint not null, versiya bigint not null default 1, sabab text, vaqt timestamptz not null default now());
    create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns void language plpgsql as $$
      begin if p_a <> 10 or p_k <> 1 then raise exception 'forbidden' using errcode = '42501'; end if; end $$;`);
  await db.exec(await sql('../migrations/20270201000500_t2_narx_dinamika_rahbar_v1.sql'));

  // 1-kompaniya: 1 toza (farq 100, ustamali 125, noma'lum 10), 2 toza (farq 50, ustamali YO'Q, noma'lum 30), 3 eskirgan, 4 keshsiz, 6 boshqa sana keshi
  await db.exec(`insert into public.t2_obyekt values (1,1,'Obyekt A'),(2,1,'Obyekt B'),(3,1,'Obyekt C'),(4,1,'Obyekt D'),(6,1,'Obyekt F'),(5,2,'Begona')`);
  await db.query(`insert into public.t2_obyekt_narx_kesh(obyekt_id,hisob_sana,kompaniya_id,paket,iflos_versiya) values
    (1,$1,1,$2,2),(2,$1,1,$3,0),(3,$1,1,$4,3),(5,$1,2,$5,0),(6,'2026-12-01',1,$2,0)`,
  [D, paket(100, { malum_farq: 125 }, 10, 80), paket(50, null, 30, 50), paket(777, { malum_farq: 900 }, 1, 10), paket(999, { malum_farq: 999 }, 0, 100)]);
  await db.exec(`insert into public.t2_obyekt_narx_iflos(obyekt_id,kompaniya_id,versiya) values (1,1,2),(3,1,5)`); // 1: versiya teng -> toza; 3: 5 > 3 -> eskirgan; 2: iflos qatori yo'q -> 0 -> toza

  const r = await rahbar();
  assert.equal(r.ok, true);
  assert.equal(r.obyekt_soni, 5);               // begona kompaniya obyekti sanalmaydi
  assert.equal(r.toza_soni, 2);                 // 1 va 2
  assert.equal(r.eskirgan_soni, 1);             // 3
  assert.equal(r.yoq_soni, 2);                  // 4 va 6 (6 ning keshi boshqa sanada)
  assert.equal(Number(r.jami.qoldiq_farq_ustamasiz), 150);   // 100 + 50; eskirgan 777 KIRMAYDI, begona 999 KIRMAYDI
  assert.equal(Number(r.jami.ustamali_farq_taxminiy), 125);  // faqat ustamali bor obyekt; null 0 deb qo'shilmaydi
  assert.equal(r.jami.ustamali_obyekt_soni, 1);
  assert.equal(Number(r.jami.nomalum_baza), 40);             // 10 + 30
  assert.deepEqual(r.obyektlar.map(o => o.obyekt_id), [1, 2]); // farq kamayish tartibida
  assert.equal(r.obyektlar[1].ustamali_farq, null);
  assert.deepEqual(r.eskirgan_obyektlar.map(o => [o.obyekt_id, o.kesh]), [[3, 'eskirgan'], [4, 'yoq'], [6, 'yoq']]);
  assert.ok(!JSON.stringify(r).includes('999') && !JSON.stringify(r).includes('Begona'), 'tenant sizib chiqdi');

  // limit: obyektlar ro'yxati kesiladi, yig'indi kesilmaydi
  const l = await rahbar(1, 10, D, 1);
  assert.equal(l.obyektlar.length, 1);
  assert.equal(Number(l.jami.qoldiq_farq_ustamasiz), 150);

  // toza keshli obyekt yo'q (boshqa sana): jami NULL (0 emas), sanoq to'g'ri
  const bosh = await rahbar(1, 10, '2026-11-01');
  assert.equal(bosh.jami, null);
  assert.equal(bosh.toza_soni, 0);
  assert.equal(bosh.yoq_soni, 5);
  assert.deepEqual(bosh.obyektlar, []);

  // a'zolik/tenant: begona aktor yoki kompaniya — 42501; noto'g'ri sana — kod
  for (const [k, a] of [[1, 99], [2, 10]]) {
    await assert.rejects(rahbar(k, a), e => e.code === '42501');
  }
  assert.deepEqual(await rahbar(1, 10, '1999-01-01'), { ok: false, code: 'SANA_NOTOGRI' });

  // huquqlar: faqat service_role
  const [h] = await q(`select has_function_privilege('anon','public.t2_narx_dinamika_rahbar_v1(bigint,bigint,date,integer)','execute') a,
    has_function_privilege('authenticated','public.t2_narx_dinamika_rahbar_v1(bigint,bigint,date,integer)','execute') u,
    has_function_privilege('service_role','public.t2_narx_dinamika_rahbar_v1(bigint,bigint,date,integer)','execute') s`);
  assert.deepEqual(h, { a: false, u: false, s: true });

  // acceptance + rollback fayllari ishlaydi
  await db.exec(await sql('../migrations/20270201000500_t2_narx_dinamika_rahbar_v1.acceptance.sql'));
  await db.exec(await sql('../migrations/20270201000500_t2_narx_dinamika_rahbar_v1.rollback.sql'));
  assert.equal((await q(`select to_regprocedure('public.t2_narx_dinamika_rahbar_v1(bigint,bigint,date,integer)') as p`))[0].p, null);
  console.log('narx-dinamika-rahbar-pglite: OK');
} finally {
  await db.close();
}
