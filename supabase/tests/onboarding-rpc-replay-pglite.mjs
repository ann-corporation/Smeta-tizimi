// BAZA TOZALASH - har bir onboarding RPC uchun jadval asosidagi replay testi (pglite).
// Har RPC: HAQIQIY (migratsiyalardagi so'nggi) ta'rif yuklanadi -> jurnal qatori (shu buyruq) 8 kunlik qilinadi -> batch/yoz/ochir bilan arxivlanadi
// -> SHU operation_id bilan haqiqiy funksiya qayta chaqiriladi -> yon ta'sir 0 (boshqa jadvallar xeshi), mijoz o'qiydigan maydonlar javobda, "xavfli" RPC lar arxivlanmaydi.
// Cheklov (halol): to'liq sxema yo'q, shuning uchun BIRINCHI bajarilish pglite'da emas - jurnal qatori shu buyruqning namunaviy natijasi bilan joylanadi;
// haqiqiy funksiya faqat REPLAY yo'lida (operation_id bo'yicha qaytarish) ishga tushadi; yo'lga yetish uchun yetishmayotgan jadval/funksiyalar avtomatik stub qilinadi.
// Yetib bo'lmasa: YUKLANMADI (ta'rif yuklanmadi) yoki REPLAY_YETILMADI - ochiq belgilanadi va 7 kunlik qoidadan chiqariladi (jimgina o'tkazilmaydi).
// Ishga tushirish: PGLITE_DIR=<.../pglite> node supabase/tests/onboarding-rpc-replay-pglite.mjs [--yangila]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { jurnalFunksiyalari } from './onboarding-rpc-inventar.mjs';

const YANGILA = process.argv.includes('--yangila');
const INV_YO = new URL('./onboarding-rpc-inventory.json', import.meta.url);
const inv = JSON.parse(fs.readFileSync(INV_YO, 'utf8'));
const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];

// ---- drift: jurnalga tegadigan har bir RPC inventarda bo'lishi shart (yangi RPC avtomatik "xavfli" - ruxsat ro'yxatida yo'q)
const real = jurnalFunksiyalari();
const realNomlar = new Set(real.map((f) => f.nom));
for (const f of real) assert.ok(inv.some((e) => e.rpc === f.nom), `inventarda yo'q RPC: ${f.nom} (onboarding-rpc-inventory-build.mjs ni qayta ishga tushiring va ko'rib chiqing)`);
for (const e of inv) assert.ok(realNomlar.has(e.rpc), `inventarda ortiqcha RPC: ${e.rpc}`);

// ---- stub kontekst
const nol = (t) => ({ bigint: '1', integer: '1', int: '1', smallint: '1', text: "'x'", boolean: 'false', jsonb: "'{}'::jsonb", json: "'{}'::json", numeric: '0', date: 'current_date', timestamptz: 'now()', uuid: 'gen_random_uuid()' }[t]);
const argQiymat = (a, op) => {
  if (a.nom === 'p_operation_id') return `'${op}'::uuid`;
  if (a.tur.endsWith('[]')) return `'{}'::${a.tur}`;
  const v = nol(a.tur); return v ? `${v}::${a.tur}` : `null::${a.tur}`;
};
const mijozQiymat = (k) => (k === 'ok' ? true : /(^|_)id$/.test(k) ? 5 : k === 'code' ? 'KOD' : k === 'holat' ? 'h' : 'v');

async function stubla(xabar) {
  let m = xabar.match(/relation "(?:public\.)?([a-z0-9_]+)" does not exist/);
  if (m) { await db.exec(`create table if not exists public.${m[1]} (id bigint)`); return `jadval ${m[1]}`; }
  m = xabar.match(/column "([a-z0-9_]+)" of relation "([a-z0-9_]+)" does not exist/) || xabar.match(/column ([a-z0-9_]+)\.([a-z0-9_]+) does not exist/);
  if (m) { const [c, t] = xabar.includes(' of relation ') ? [m[1], m[2]] : [m[2], null]; if (t) { await db.exec(`alter table public.${t} add column if not exists ${c} text`); return `ustun ${t}.${c}`; } }
  m = xabar.match(/function (?:public\.)?([a-z0-9_]+)\(([^)]*)\) does not exist/);
  if (m) { const turlar = m[2].split(',').map((x) => x.trim()).filter(Boolean).map((x) => (x === 'unknown' ? 'text' : x)); await db.exec(`create or replace function public.${m[1]}(${turlar.join(',')}) returns jsonb language sql as 'select null::jsonb'`); return `funksiya ${m[1]}`; }
  m = xabar.match(/type "?(?:public\.)?([a-z0-9_]+)"? does not exist/);
  if (m) { await db.exec(`create type public.${m[1]} as (x text)`); return `tur ${m[1]}`; }
  return null;
}

const hashJadvallar = async () => (await one(`select coalesce(md5(string_agg(t || ':' || c, ',' order by t)), '') h from (
  select 'x' t, '' c where false) z`)).h;
async function boshqaXesh() {
  const jadvallar = (await q(`select tablename from pg_tables where schemaname='public' and tablename not in ('t2_onboarding_command_log','t2_arxiv_bolak','t2_arxiv_siyosat') order by 1`)).map((r) => r.tablename);
  let s = '';
  for (const t of jadvallar) s += t + ':' + (await one(`select count(*)::text || ':' || coalesce(md5(string_agg(x::text, '|' order by x::text)), '') h from public.${t} x`)).h + ';';
  return s;
}

const natijalar = [];
try {
  await db.exec(`
    create role service_role; create role anon; create role authenticated; create schema snapshot;
    create table public.t2_ozgarish (id bigint generated always as identity primary key, vaqt timestamptz not null, qator_id bigint, jadval text not null);
    create table public.t2_qator_muhr (id bigint generated always as identity primary key, qator_id bigint not null, asos_vaqt timestamptz not null, yopildi timestamptz);
    create table public.t2_signal (id bigint generated always as identity primary key, state text not null, updated_at timestamptz not null, resolved_at timestamptz);
    create table public.t2_onboarding_command_log (operation_id uuid primary key, actor_id bigint not null, command text not null, natija jsonb not null, created_at timestamptz not null default now());
    create table public.t2_addrepl_command (operation_id uuid primary key, created_at timestamptz not null);
    create table public.t2_audit_log (id bigint generated always as identity primary key, yaratilgan_vaqt timestamptz not null);
    create table public.t2_f2_import_draft_qator (id bigint generated always as identity primary key, yaratildi timestamptz not null, holat text);
    create table snapshot.obyekt_snapshot (id bigint primary key, obyekt_id bigint not null, olingan_vaqt timestamptz not null);
    create table snapshot.obyekt_snapshot_bolak (snapshot_id bigint not null, xesh text not null, jadval text not null);
    create table snapshot.bolak_mazmun (xesh text primary key, jadval text not null, qator_soni int not null default 1, qatorlar jsonb);
    create function snapshot.sovuq_nomzod(int, int, boolean) returns table (xesh text, jadval text, qator_soni int, bayt bigint) language sql as 'select null::text, null::text, null::int, null::bigint where false';
    create function snapshot.sovuq_oqi(text) returns table (jadval text, qator_soni int, matn text, bayt bigint) language sql as 'select null::text, null::int, null::text, null::bigint where false';
  `);
  await db.exec(await sql('../migrations/20261224300000_t2_arxiv_platforma_v1.sql'));
  await db.exec(await sql('../migrations/20270103000000_t2_arxiv_saqlash_7kun_v1.sql').then((s) => s.replace(/alter table snapshot\.bolak_mazmun set \([^;]*;/, '')));
  await db.exec(await sql('../migrations/20270202000500_r2_arxiv_v1.sql'));
  await db.exec(await sql('../migrations/20261128000000_snapshot_r2_sovuq_v1.sql'));
  const RUXSAT_RX = /(_t2_onboarding_xulosa_ruxsat_v1(p_command text)[sS]*?in ()([^)]*)())/;
  const ro = (cmds) => cmds.sort().map((c) => "'" + c + "'").join(', ');
  const MIG_YO = new URL('../migrations/20270204000400_baza_tozalash_v1.sql', import.meta.url);
  let mig = await sql('../migrations/20270204000400_baza_tozalash_v1.sql');
  // --yangila rejimida: sinov uchun qoida bo'yicha "xavfsiz" barcha buyruqlar ruxsat ro'yxatiga olinadi; yakunda ro'yxat pglite natijasiga qarab qayta yoziladi
  if (YANGILA) mig = mig.replace(RUXSAT_RX, (_m, a, _b, c) => a + ro([...new Set(inv.filter((e) => e.qoida_holat === 'xavfsiz' && e.command).map((e) => e.command))]) + c);
  await db.exec(mig);
  await db.exec(await sql('../migrations/20270204000400_baza_tozalash_v1.acceptance.sql'));

  // ---- ruxsat ro'yxati (migratsiya) == inventar: faqat YAKUNIY "xavfsiz" buyruqlar; bir buyruqni ulashgan RPC lardan bittasi xavfli bo'lsa - buyruq xavfli
  const buyruqHolat = new Map();
  for (const e of inv) if (e.command) buyruqHolat.set(e.command, (buyruqHolat.get(e.command) ?? true) && (YANGILA ? e.qoida_holat : e.holat) === (YANGILA ? 'xavfsiz' : 'xavfsiz'));
  for (const [c, safe] of buyruqHolat) assert.equal((await one(`select public._t2_onboarding_xulosa_ruxsat_v1($1) as r`, [c])).r, safe, `ruxsat ro'yxati != inventar: ${c}`);
  const migRuxsat = [...mig.match(/_t2_onboarding_xulosa_ruxsat_v1\(p_command text\)[\s\S]*?in \(([^)]*)\)/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(migRuxsat, [...buyruqHolat].filter(([, s]) => s).map(([c]) => c).sort(), 'migratsiyadagi ro\'yxat inventar bilan bir xil');
  assert.equal((await one(`select public._t2_onboarding_xulosa_ruxsat_v1(null) as r`)).r, false, 'NULL buyruq xulosalanmaydi');
  assert.equal((await one(`select public._t2_onboarding_xulosa_ruxsat_v1('yangi_notanish_buyruq') as r`)).r, false, 'noma\'lum buyruq xulosalanmaydi');

  let n = 0;
  for (const e of inv) {
    n++;
    const f = real.find((x) => x.nom === e.rpc && x.key === e.imzo);
    const op = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const rec = { rpc: e.rpc, command: e.command, qoida: e.qoida_holat, holat: null, izoh: '' };
    natijalar.push(rec);
    // 1) haqiqiy ta'rifni yuklash
    try { await db.exec(`set check_function_bodies = off; ${f.text}`); } catch (er) { rec.holat = 'YUKLANMADI'; rec.izoh = String(er.message).slice(0, 120); continue; }
    // 2) jurnal qatori: shu buyruqning namunaviy natijasi (mijoz o'qiydigan maydonlar + og'ir qismi), 8 kunlik
    const buyruq = e.command ?? `noma'lum_${e.rpc}`;
    const natija = { ok: true, qatorlar: Array.from({ length: 200 }, (_, i) => ({ id: i, nom: 'x'.repeat(120) })) };
    for (const k of e.mijoz_maydonlari) natija[k] = mijozQiymat(k);
    await q(`insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija, created_at) values ($1, 1, $2, $3, now() - interval '8 days')`, [op, buyruq, JSON.stringify(natija)]);
    const chaqir = () => db.query(`select public.${e.rpc}(${f.args.map((a) => argQiymat(a, op)).join(', ')}) as r`);
    // 3) replay yo'liga yetish (stublar bilan)
    let r0 = null; let xato = null; const stublar = [];
    for (let t = 0; t < 40; t++) {
      try { r0 = (await chaqir()).rows[0].r; xato = null; break; } catch (er) { xato = String(er.message); const s = await stubla(xato).catch(() => null); if (!s) break; stublar.push(s); }
    }
    const yetdi = r0 && typeof r0 === 'object' && r0.qatorlar && r0.qatorlar.length === 200;
    if (!yetdi) { rec.holat = 'REPLAY_YETILMADI'; rec.izoh = (xato ?? (r0 ? 'replay natijasi kutilgandek emas: ' + JSON.stringify(r0).slice(0, 80) : 'natija yoq')).slice(0, 120); }
    else rec.stublar = stublar.length;
    // 4) arxivlash (batch -> yoz -> ochir): faqat ruxsat ro'yxatidagi buyruq nomzod bo'ladi
    const oldin = await boshqaXesh();
    const batch = (await one(`select public.t2_arxiv_batch_v1('t2_onboarding_command_log', 500, null) as r`)).r;
    const nomzodmi = batch.some((x) => x.k === op);
    const ruxsat = buyruqHolat.get(e.command) === true;
    assert.equal(nomzodmi, ruxsat && !!e.command, `${e.rpc}: nomzod=${nomzodmi}, ruxsat=${ruxsat}`);
    const natijaXesh0 = (await one(`select md5(natija::text) h from public.t2_onboarding_command_log where operation_id = $1`, [op])).h;
    if (nomzodmi) {
      const key = `arxiv/t2_onboarding_command_log/2026/11/${op.slice(-8)}-${op.slice(-8)}-abcd1234.ndjson.gz`;
      assert.equal((await one(`select public.t2_arxiv_yoz_v1('t2_onboarding_command_log', $1, $2, 1, $3, 100) as r`, [`${op}..${op}`, key, 'a'.repeat(64)])).r.ok, true);
      const och = (await one(`select public.t2_arxiv_ochir_v1('t2_onboarding_command_log', $1, $2::text[]) as r`, [key, [op]])).r;
      assert.equal(Number(och.xulosalandi), 1, `${e.rpc}: xulosalanmadi`); assert.equal(Number(och.ochirildi), 0);
    } else {
      // xavfli/chiqarilgan: ochir_v1 ni majburan chaqirsak ham tegmaydi (ikkinchi himoya)
      const key = `arxiv/t2_onboarding_command_log/2026/11/${op.slice(-8)}-${op.slice(-8)}-abcd9999.ndjson.gz`;
      await one(`select public.t2_arxiv_yoz_v1('t2_onboarding_command_log', $1, $2, 1, $3, 100) as r`, [`${op}..${op}`, key, 'b'.repeat(64)]);
      const och = (await one(`select public.t2_arxiv_ochir_v1('t2_onboarding_command_log', $1, $2::text[]) as r`, [key, [op]])).r;
      assert.equal(Number(och.xulosalandi), 0, `${e.rpc}: xavfli buyruq arxivlandi!`);
      assert.equal((await one(`select md5(natija::text) h from public.t2_onboarding_command_log where operation_id = $1`, [op])).h, natijaXesh0, `${e.rpc}: xavfli qator o'zgardi`);
      assert.equal((await one(`select arxivlangan_at is null as x from public.t2_onboarding_command_log where operation_id = $1`, [op])).x, true);
    }
    // 5) arxivdan keyin replay: yon ta'sir 0, maydonlar javobda, arxivlangan belgisi
    if (yetdi) {
      const r1 = (await chaqir()).rows[0].r;
      assert.equal(await boshqaXesh(), oldin, `${e.rpc}: replay yon ta'sir qoldirdi`);
      assert.equal(Number((await one(`select count(*)::int n from public.t2_onboarding_command_log where operation_id = $1`, [op])).n), 1);
      if (nomzodmi) {
        assert.equal(r1.arxivlangan, true); assert.equal(r1.qatorlar, undefined, 'og\'ir qism xulosada yo\'q');
        assert.ok(r1.ok !== undefined, `${e.rpc}: ok maydoni yo'q`);
        for (const k of e.mijoz_maydonlari) assert.deepEqual(r1[k], natija[k], `${e.rpc}: mijoz o'qiydigan maydon xulosada yo'q: ${k}`);
        assert.ok(Number((await one(`select octet_length(natija::text) b from public.t2_onboarding_command_log where operation_id = $1`, [op])).b) <= 520);
      } else assert.equal(r1.qatorlar.length, 200, `${e.rpc}: xavfli qator to'liq qaytishi kerak`);
    }
    rec.holat = rec.holat ?? 'SINALDI_OK';
    rec.arxivlandi = nomzodmi;
  }

  // ---- yakuniy holat: qoida "xavfsiz" bo'lsa-yu pglite SINALDI_OK bo'lmasa - ruxsat ro'yxatidan CHIQARILADI
  const yakun = inv.map((e, i) => {
    const r = natijalar[i];
    // Ruxsat ro'yxati (20270204000400) ga kirmagan buyruq: pglite OK bo'lsa ham ARXIVLANMAYDI (ro'yxatni kengaytirish alohida migratsiya + egasi qarori) — xavfli.
    const ruxsatda = !!e.command && migRuxsat.includes(e.command);
    const holat = e.qoida_holat === 'xavfsiz' && r.holat === 'SINALDI_OK' && ruxsatda ? 'xavfsiz' : 'xavfli';
    const sabab = e.qoida_holat === 'xavfsiz' && r.holat !== 'SINALDI_OK' ? `pglite: ${r.holat === 'YUKLANMADI' ? "yuklab bo'lmadi" : r.holat} - ${r.izoh}` : e.qoida_holat === 'xavfsiz' && !ruxsatda ? "ruxsat ro'yxatida yo'q (20270204000400): pglite SINALDI_OK, lekin buyruq ro'yxatga kiritilmagan - arxivlanmaydi (ro'yxatni kengaytirish alohida migratsiya)" : e.sabab;
    return { ...e, pglite: r.holat, pglite_izoh: r.izoh || undefined, holat, sabab };
  });
  const sana = (a) => a.reduce((m, x) => ((m[x.pglite] = (m[x.pglite] ?? 0) + 1), m), {});
  if (YANGILA) { fs.writeFileSync(INV_YO, JSON.stringify(yakun, null, 1) + '\n'); console.log('inventar yangilandi'); }
  else {
    for (const [i, e] of inv.entries()) {
      assert.equal(e.pglite, yakun[i].pglite, `${e.rpc}: pglite holati inventardagidan farq qiladi (--yangila bilan qayta yozing)`);
      assert.equal(e.holat, yakun[i].holat, `${e.rpc}: yakuniy holat farq qiladi`);
    }
  }
  const jami = { rpc: inv.length, xavfsiz: yakun.filter((x) => x.holat === 'xavfsiz').length, xavfli: yakun.filter((x) => x.holat === 'xavfli').length, pglite: sana(yakun) };
  console.log(JSON.stringify(jami));
  console.log('onboarding-rpc-replay-pglite: OK');
} finally {
  await db.close();
}
