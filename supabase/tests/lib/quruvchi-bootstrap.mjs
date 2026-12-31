// Quruvchi yo'li sinovi uchun bootstrap: (1) asos jadvallar — supabase/baseline/inventory (2026-09-04, prod'dan o'qilgan
// STRUKTURA, ma'lumotsiz) dan; (2) HAMMA migratsiya fayllari fayl nomi tartibida, iborama-ibora, xatoga chidamli:
// yiqilgan iboralar jurnalga yoziladi (jimgina tashlanmaydi). Hech qanday prod ulanishi yo'q.
// Nega: supabase/migrations/ yolg'iz bo'sh bazani ko'tara olmaydi (asos jadvallar yo'q — supabase/baseline/README.md).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fayllar, oqi, boL } from './migratsiya-yuklash.mjs';

const INV = fileURLToPath(new URL('../../baseline/inventory/', import.meta.url));
const json = (n) => JSON.parse(readFileSync(INV + n, 'utf8'));

const TIP = { ARRAY: 'text[]' };
const qid = (s) => '"' + s.replace(/"/g, '""') + '"';

export const BOSHLANG_SQL = `
  set check_function_bodies = off;
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create role authenticator noinherit login;
  create schema if not exists auth; create schema if not exists extensions; create schema if not exists storage; create schema if not exists cron;
  create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create or replace function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
  create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb, created_at timestamptz default now());
  create or replace function extensions.uuid_generate_v4() returns uuid language sql as $$ select gen_random_uuid() $$;
  create or replace function public.uuid_generate_v4() returns uuid language sql as $$ select gen_random_uuid() $$;
  -- HARNESS STUB (prod'da bor, repoda ta'rifi YO'Q — baseline/inventory/functions.json): audit yozuvi (yon ta'sir, pulga ta'sir qilmaydi).
  create or replace function public.t2_audit_yoz(p_kompaniya_id bigint, p_amal_turi text, p_modul text, p_obyekt_id bigint, p_tafsilot text, p_kim text, p_ip text) returns jsonb language sql as $$ select '{}'::jsonb $$;
  -- HARNESS STUB: t2_kat_birlik ham prod'da bor, repoda ta'rifi yo'q (resurs kategoriyasini birlik/nomdan taxmin qiladi). null qaytaradi —
  -- t2_ish_abc_saqla_v1 kategoriyani keyin p_resurslar[].kat dan o'zi yozadi, shuning uchun pul hisobiga ta'sir qilmaydi.
  create or replace function public.t2_kat_birlik(p_birlik text, p_nom text) returns text language sql as $$ select null::text $$;
  -- HARNESS STUB: pg_cron PGlite da yo'q. Jadval va imzolar bor, hech narsa rejalashtirilmaydi.
  create table cron.job(jobid bigserial primary key, schedule text, command text, nodename text, nodeport int, database text, username text, active boolean default true, jobname text unique);
  create table cron.job_run_details(jobid bigint, runid bigserial, job_pid int, database text, username text, command text, status text, return_message text, start_time timestamptz, end_time timestamptz);
  create function cron.schedule(p_nom text, p_reja text, p_buyruq text) returns bigint language sql as $$ insert into cron.job(jobname, schedule, command) values (p_nom, p_reja, p_buyruq) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
  create function cron.unschedule(p_nom text) returns boolean language sql as $$ with d as (delete from cron.job where jobname = p_nom returning 1) select exists(select 1 from d) $$;
  create function cron.unschedule(p_id bigint) returns boolean language sql as $$ with d as (delete from cron.job where jobid = p_id returning 1) select exists(select 1 from d) $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
`;

/** Asos jadvallar (inventory/columns.json) + PK/UNIQUE/CHECK/FK (constraints.json), xatoga chidamli. */
export async function asosJadvallar(db, jurnal) {
  const ustun = json('columns.json'); const cons = json('constraints.json'); const obj = json('objects.json');
  const seq = obj.filter((o) => o.kind === 'sequence').map((o) => o.name);
  for (const s of seq) { try { await db.exec(`create sequence if not exists public.${qid(s)}`); } catch (e) { jurnal.push(`seq ${s}: ${e.message}`); } }
  const jad = new Map();
  for (const c of ustun) { if (!jad.has(c.table_name)) jad.set(c.table_name, []); jad.get(c.table_name).push(c); }
  const views = new Set(obj.filter((o) => o.kind === 'view').map((o) => o.name));
  let n = 0;
  for (const [t, cols] of jad) {
    if (views.has(t)) continue;
    cols.sort((a, b) => a.ordinal_position - b.ordinal_position);
    // inventory identity ustunlarini ko'rsatmaydi: default'siz not null bigint/integer `id` — identity deb olinadi (stub; jurnalga yoziladi).
    const ddl = cols.map((c) => {
      const ident = c.column_name === 'id' && c.is_nullable === 'NO' && !c.column_default && /^(bigint|integer)$/.test(c.data_type);
      if (ident) jurnal.push(`identity-taxmin: ${t}.id`);
      return `${qid(c.column_name)} ${TIP[c.data_type] ?? c.data_type}${ident ? ' generated by default as identity' : ''}${c.is_nullable === 'NO' ? ' not null' : ''}${c.column_default ? ' default ' + c.column_default : ''}`;
    }).join(', ');
    try { await db.exec(`create table if not exists public.${qid(t)} (${ddl})`); n++; } catch (e) { jurnal.push(`jadval ${t}: ${e.message}`); }
  }
  // inventory generated ustunlarni ko'rsatmaydi; prodda t2_akt_qator.summa/variance_summa GENERATED (migratsiya `set expression` qiladi).
  for (const c of ['summa', 'variance_summa']) {
    try { await db.exec(`alter table public.t2_akt_qator drop column ${c}; alter table public.t2_akt_qator add column ${c} numeric generated always as (${c === 'summa' ? 'hajm * narx' : '0::numeric'}) stored`); jurnal.push(`generated-taxmin: t2_akt_qator.${c}`); } catch (e) { jurnal.push(`generated ${c}: ${e.message}`); }
  }
  // tartib: PK/UNIQUE avval, keyin CHECK, oxirida FK
  for (const tur of ['p', 'u', 'c', 'f']) for (const c of cons.filter((x) => x.typ === tur)) {
    try { await db.exec(`alter table public.${qid(c.tbl)} add constraint ${qid(c.name)} ${c.def}`); } catch (e) { jurnal.push(`cons ${c.tbl}.${c.name}: ${e.message}`); }
  }
  return n;
}

const tozalaBosh = (s) => s.replace(/^(\s*--[^\n]*\n)+/g, '').trim();
const SKIP = /^(begin|commit|rollback|start transaction)\s*;?$/i;

/** HAMMA migratsiya (rollback/acceptance/reconciliation dan tashqari) iborama-ibora. Natija: statistika + xato ro'yxati. */
export async function migratsiyalarniYurgiz(db, { gacha, tanla = () => true } = {}) {
  const st = { fayl: 0, ibora: 0, yiqildi: 0, xatolar: [], faylXato: new Map() };
  for (const f of fayllar) {
    if (gacha && f > gacha) break;
    if (!tanla(f)) continue;
    st.fayl++;
    for (const raw of boL(oqi(f))) {
      const s = tozalaBosh(raw);
      if (!s || SKIP.test(s)) continue;
      st.ibora++;
      try { await db.exec(s); } catch (e) {
        st.yiqildi++;
        st.faylXato.set(f, (st.faylXato.get(f) ?? 0) + 1);
        st.xatolar.push({ fayl: f, xato: String(e.message).split('\n')[0].slice(0, 200), ibora: s.slice(0, 120).replace(/\s+/g, ' '), toliq: s });
      }
    }
  }
  // 2-o'tish: yiqilgan iboralarni qayta urinish. Endi o'tsa — migratsiya TARTIBI nuqsoni (bo'sh bazada 1-o'tishda yiqiladi).
  st.tartib = []; const qolgan = [];
  for (const x of st.xatolar) {
    try { await db.exec(x.toliq); st.tartib.push({ fayl: x.fayl, ibora: x.ibora }); } catch { qolgan.push(x); }
  }
  st.xatolar = qolgan; st.yiqildi = qolgan.length;
  return st;
}

/* ───────────── PROD TUZILMASI (2026-12-30) ─────────────
 * Migratsiyalar o'zi prodni to'liq tiklamaydi: 103 funksiya, 27 trigger, 29 view va 82 indeksning ta'rifi repoda yo'q, yana 86 funksiya
 * proddan farqli chiqardi. baseline/inventory/prod_tuzilma_2026-12-30.json shu farqni yopadi (SELECT-only olingan, ma'lumotsiz). */
export const PROD_TUZILMA = json('prod_tuzilma_2026-12-30.json');
/** Suratga olingan paytda prodga QO'LLANMAGAN migratsiyalar (funksiyalari prodda yo'q): prod surati ustidan yurgiziladi. */
const KUTAYOTGAN = ['20270212014400', '20270212014500', '20270218110000'];
export const kutayotganmi = (f) => { const v = f.split('_')[0]; return v > PROD_TUZILMA.oxirgi_migratsiya || KUTAYOTGAN.includes(v); };

/** Prodda GENERATED bo'lgan kalit ustunlar: migratsiyalardan OLDIN qo'yiladi (keyin ularga view va indekslar tayanadi). */
export async function generatedUstunlar(db, jurnal) {
  const urin = async (nom, s) => { try { await db.exec(s); } catch (e) { jurnal.push(`${nom}: ${e.message}`); } };
  for (const [nom, tarif] of PROD_TUZILMA.funksiyalar) if (nom === 't2_nom_key' || nom === 't2_birlik_key') await urin(nom, tarif);
  // Prodda aniqligi cheklangan ustunlar (inventory faqat «numeric» deydi): yaxlitlash miqdor va pulga ta'sir qiladi.
  for (const [t, c, tip] of [['t2_birja_rfq', 'hajm', '15,4'], ['t2_birja_taklif', 'narx', '15,2'], ['t2_faktura', 'summa', '15,2'], ['t2_ish_turi', 'norma', '15,6'],
    ['t2_ish_turi', 'narx', '15,2'], ['t2_loyiha', 'byudjet', '20,2'], ['t2_sklad_harakat', 'obyomi', '15,4'], ['t2_sklad_qoldiq', 'qoldiq', '15,4']]) {
    await urin(`aniqlik ${t}.${c}`, `alter table public.${t} alter column ${c} type numeric(${tip})`);
  }
  // Prodda GENERATED bo'lgan ustunlar (inventory buni ko'rsatmaydi): kalitlar bo'sh qolsa narx va qoldiq bog'lanmaydi.
  for (const [t, c, tip, ifoda] of [['t2_qator', 'nom_key', 'text', 't2_nom_key(nom)'], ['t2_qator', 'birlik_key', 'text', 't2_birlik_key(birlik)'],
    ['t2_narx_sana', 'nom_key', 'text', 't2_nom_key(nom)'], ['t2_narx_sana', 'birlik_key', 'text', 't2_birlik_key(birlik)'],
    ['t2_viborka', 'nom_key', 'text', 't2_nom_key(nom)'], ['t2_viborka', 'birlik_key', 'text', 't2_birlik_key(birlik)'],
    ['t2_viborka', 'summa', 'numeric', 'case when narx is null then null::numeric else qabul_hajm * narx end']]) {
    await urin(`generated ${t}.${c}`, `alter table public.${t} drop column ${c}; alter table public.${t} add column ${c} ${tip} generated always as (${ifoda}) stored`);
  }
}

export async function prodTuzilmaQoy(db, jurnal) {
  const T = PROD_TUZILMA;
  const urin = async (nom, s) => { try { await db.exec(s); return true; } catch (e) { jurnal.push(`${nom}: ${e.message}`); return false; } };
  // Qaytish turi yoki argument nomi o'zgargan bo'lsa CREATE OR REPLACE rad etiladi: xuddi shu imzoli eskisi olib tashlanadi (bog'liqlari bilan emas).
  for (const [nom, tarif] of T.funksiyalar) {
    try { await db.exec(tarif); } catch (e) {
      const m = /cannot change (?:return type|name of input parameter)/.test(e.message);
      if (!m) { jurnal.push(`prod funksiya ${nom}: ${e.message}`); continue; }
      const imzo = (await db.query(`select oid::regprocedure::text i from pg_proc where pronamespace = 'public'::regnamespace and proname = $1`, [nom])).rows;
      for (const { i } of imzo) await urin(`eski ${i}`, `drop function ${i}`);
      await urin(`prod funksiya ${nom}`, tarif);
    }
  }
  // View lar bir-biriga tayanadi: yangi o'tmaguncha aylanadi.
  let qoldi = [...T.viewlar]; let oldingi = -1;
  while (qoldi.length && qoldi.length !== oldingi) {
    oldingi = qoldi.length; const keyin = [];
    for (const v of qoldi) { try { await db.exec(`create or replace view public.${qid(v[0])} as ${v[1]}`); } catch (e) { v[2] = e.message; keyin.push(v); } }
    qoldi = keyin;
  }
  for (const v of qoldi) jurnal.push(`prod view ${v[0]}: ${v[2]}`);
  await db.exec('set search_path = public, extensions');
  for (const [nom, s] of T.indekslar) await urin(`prod indeks ${nom}`, s.replace(/^CREATE (UNIQUE )?INDEX /, (x) => x + 'IF NOT EXISTS '));
  for (const [t, nom, s] of T.triggerlar) await urin(`prod trigger ${nom}`, `drop trigger if exists ${qid(nom)} on public.${qid(t)}; ${s}`);
  await db.exec('set search_path = public');
  for (const x of T.ortiqcha) {
    const [nom, n] = x.split('/');
    const r = (await db.query(`select oid::regprocedure::text i from pg_proc where pronamespace = 'public'::regnamespace and proname = $1 and ($2::int is null or pronargs = $2::int)`, [nom, n ?? null])).rows;
    for (const { i } of r) await urin(`ortiqcha ${i}`, `drop function ${i} cascade`);
  }
}

/** Prodga hali qo'llanmagan migratsiyalar: fayl BUTUNLIGICHA (o'z begin/commit i bilan), prodda qanday qo'llansa shunday. Xato — haqiqiy xato. */
export async function kutayotganlarniQoy(db) {
  const st = { fayl: 0, ibora: 0, yiqildi: 0, xatolar: [], fayllar: [] };
  for (const f of fayllar.filter(kutayotganmi)) {
    st.fayl++; st.fayllar.push(f);
    try { await db.exec(oqi(f)); } catch (e) {
      try { await db.exec('rollback'); } catch { /* tranzaksiya ochiq emas */ }
      st.yiqildi++; st.xatolar.push({ fayl: f, xato: String(e.message).split('\n')[0].slice(0, 300), ibora: '(butun fayl)' });
    }
    await db.exec('reset role; set search_path = public');
  }
  return st;
}

/**
 * To'liq sinov bazasi. rejim: 'prod' — bugungi prod tuzilmasi; 'main' (sukut) — prod + hali qo'llanmagan migratsiyalar (shu PR niki ham).
 * snap: bootstrap natijasi keshi (fayl yo'li) — migratsiya yoki tuzilma o'zgarsa faylni o'chiring.
 */
export async function bazaQur(PGlite, { rejim = 'main', ext = {} } = {}) {
  const boot = { jurnal: [], st: null, kutayotgan: null };
  const db = new PGlite({ extensions: ext });
  await db.exec(BOSHLANG_SQL);
  for (const e of Object.keys(ext)) await db.exec(`create extension if not exists ${e} with schema extensions`);
  await asosJadvallar(db, boot.jurnal);
  await generatedUstunlar(db, boot.jurnal);
  boot.st = await migratsiyalarniYurgiz(db, { tanla: (f) => !kutayotganmi(f) });
  await prodTuzilmaQoy(db, boot.jurnal);
  if (rejim === 'main') boot.kutayotgan = await kutayotganlarniQoy(db);
  return { db, boot };
}
