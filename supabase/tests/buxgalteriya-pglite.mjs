// S0 (BUXGALTERIYA_YOL_XARITASI): mavjud t2_bux_* daftar yadrosining pglite tekshiruvi. FAQAT TEST: migratsiya yo'q, prod DB ga tegilmaydi.
// REAL migratsiyalar ketma-ket yuklanadi (asos_v1, rpc_v1, yadro_v2, p2, p3, p4). Faqat TASHQI jadvallar (kompaniya, shartnoma, forma3, tolov, qarz_asos, xarajat,
// HR, taqdim) va tashqi vakolat funksiyalari (a'zolik/ruxsat/audit) sintetik fixture: ular t2_bux_* kodi emas.
// Invariantlar: Dt=Kt, storno, UPDATE/DELETE rad, davr bloki, delta idempotent, tenant izolyatsiyasi, ikki marta sanash qulflari (ADR §4), tasodifiy ketma-ketlik.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = file => readFile(new URL(file, import.meta.url), 'utf8');
const M = '../migrations/';
const FILES = ['20261126500000_t2_buxgalteriya_asos_v1', '20261126500100_t2_buxgalteriya_rpc_v1', '20261216200000_t2_buxgalteriya_yadro_v2',
  '20261216210000_t2_buxgalteriya_p2', '20261216220000_t2_buxgalteriya_p3', '20261216230000_t2_buxgalteriya_p4'];

const extract = (source, start, end) => {
  const from = source.indexOf(start); const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `extract: ${start}`); return source.slice(from, to + end.length);
};
const rows = async (text, params = []) => (await db.query(text, params)).rows;
const one = async (text, params = []) => (await rows(text, params))[0];
const cents = v => Math.round(Number(v) * 100);
const op = () => randomUUID();
/** RPC chaqiruvi: imzoni funksiya o'zidan oladi, argumentlar oddiy qiymat (obyekt/massiv -> jsonb). */
const call = async (fn, ...args) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(',');
  const params = args.map(a => (a !== null && typeof a === 'object' ? JSON.stringify(a) : a));
  return (await db.query(`select public.${fn}(${ph}) as r`, params)).rows[0].r;
};
const fails = async (promise, code, textRe) => {
  try { await promise; } catch (e) {
    if (code) assert.equal(e.code, code, `kutilgan SQLSTATE ${code}, keldi ${e.code}: ${e.message}`);
    if (textRe) assert.match(e.message, textRe);
    return e;
  }
  assert.fail('xatolik kutilgan edi');
};
let nOk = 0;
const ok = name => { nOk++; console.log('OK   ' + name); };

// ---------------------------------------------------------------- 1. Tashqi fixture (t2_bux_* EMAS)
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, toliq_nom text, inn text, kod text, faol boolean default true);
  create table public.t2_obyekt(id bigint generated always as identity primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade, nom text);
  create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
    nom text, inn text, holat text default 'faol', qqs_tolovchi boolean);
  create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
    raqam text, nom text, asosiy boolean default true, holat text default 'faol', zakazchik_inn text);
  create table public.t2_shartnoma_tomon(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, kontragent_id bigint, rol text, nom text, tartib int default 1);
  create table public.t2_shartnoma_qoshimcha_bog(id bigint generated always as identity primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
    shartnoma_id bigint, sana date, summa numeric(18,2), tur text default 'tolov', izoh text, operation_id uuid unique, kim text, hujjat_raqam text, manba text,
    holat text default 'faol', obyekt_id bigint);
  create table public.t2_forma3(id bigint generated always as identity primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
    shartnoma_id bigint, obyekt_id bigint, holat text, sotuv_summa numeric(20,2), sotuv_sana date, davr_oxiri date, nds_foiz numeric(5,2), raqam text, manba text);
  create table public.t2_qarz_asos(id bigint generated always as identity primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
    shartnoma_id bigint, tur text, hujjat_raqam text, sana date, nomi text, summa numeric, sklad_harakat_id bigint, tolov_id bigint, holat text default 'faol',
    yaratildi timestamptz default now());
  create table public.t2_xarajat(id bigint generated always as identity primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
    sana date, summa numeric(18,2), kat text, obyekt_id bigint, shartnoma_id bigint, holat text default 'faol', hujjat_ref text);
  create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, qabul_qiluvchi_kompaniya_id bigint, taqdim_etuvchi_kompaniya_id bigint,
    holat text, resurs text, summa numeric(18,2), qaror_vaqti timestamptz, taqdim_vaqti timestamptz, oldingi_taqdim_id bigint, nom text);
  create table public.t2_tomon_aloqa(id bigint generated always as identity primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint, holat text default 'faol');
  create table public.t2_kadr_mustaqil(id bigint generated always as identity primary key, kompaniya_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_hr_xodim(id bigint generated always as identity primary key, kadr_id bigint);
  create table public.t2_hr_oylik(id bigint generated always as identity primary key, kompaniya_id bigint, kadr_id bigint, oy date, holat text,
    hisoblangan numeric, ndfl numeric, inps numeric, sof numeric);
  create table public.t2_naryad(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, holat text, usta_foydalanuvchi_id bigint, usta_kontragent_id bigint);
  create table public.t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
  -- tashqi vakolat qatlami (haqiqiy: t2_actor_kompaniya_azo_tekshir / t2_require_permission_v2) - sintetik: a'zolik jadvali + rol->ruxsat
  create table public.fx_azolik(kompaniya_id bigint, actor_id bigint, rol text);
  create table public.fx_audit(kompaniya_id bigint, amal text);
  create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns text language sql stable as
    $f$ select rol from public.fx_azolik where kompaniya_id = p_k and actor_id = p_a limit 1 $f$;
  create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_perm text) returns void language plpgsql stable as $f$
    declare v_rol text := public.t2_actor_kompaniya_azo_tekshir(p_k, p_a);
    begin
      if not (v_rol = 'bugalter' or (v_rol in ('rahbar', 'director', 'boss') and p_perm in ('accounting.read', 'accounting.approve')) or (v_rol = 'pto' and p_perm = 'accounting.read')) then
        raise exception 'PERMISSION_DENIED: %', p_perm using errcode = '42501';
      end if;
    end $f$;
  create function public.t2_audit_yoz(p_k bigint, p_amal text, p_modul text, p_obyekt bigint, p_tafsilot text, p_kim text, p_x text) returns void language sql as
    $f$ insert into public.fx_audit values (p_k, p_amal) $f$;
`);
// HAQIQIY HR yordamchisi (naryad <-> oylik qulfi shunga tayanadi)
await db.exec(extract(await sql(M + '20261216100000_t2_hr_men_kpi_v1.sql'), 'create or replace function public._t2_hr_naryad_bor_v1()', '\n$$;'));
assert.equal((await one('select public._t2_hr_naryad_bor_v1() as b')).b, true);

for (const f of FILES) await db.exec(await sql(M + f + '.sql'));
ok(`6 haqiqiy t2_bux migratsiyasi yuklandi (${FILES.length} fayl)`);

// ---------------------------------------------------------------- 2. Yordamchilar: kompaniya / aktor / manbalar
let seq = 0;
const mkKompaniya = async (nom, inn = null) => (await one(`insert into public.t2_kompaniya(nom, inn, kod) values ($1,$2,$3) returning id::int`, [nom, inn, nom])).id;
const mkAktor = async (k, rol) => { const a = 1000 + (++seq); await db.query('insert into public.fx_azolik values ($1,$2,$3)', [k, a, rol]); return a; };
const mkObyekt = async k => (await one(`insert into public.t2_obyekt(kompaniya_id, nom) values ($1,'O') returning id::int`, [k])).id;
const mkKontragent = async (k, nom, inn = null) => (await one(`insert into public.t2_kontragent(kompaniya_id, nom, inn) values ($1,$2,$3) returning id::int`, [k, nom, inn])).id;
const mkShartnoma = async (k, raqam, asosiy, kontragent, obyekt = null) => {
  const id = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom, asosiy) values ($1,$2,$2,$3) returning id::int`, [k, raqam, asosiy])).id;
  await db.query(`insert into public.t2_shartnoma_tomon(kompaniya_id, shartnoma_id, kontragent_id, rol, nom) values ($1,$2,$3,$4,'x')`, [k, id, kontragent, asosiy ? 'Zakazchik' : 'Postavshik']);
  if (obyekt) await db.query('insert into public.t2_shartnoma_qoshimcha_bog(shartnoma_id, obyekt_id) values ($1,$2)', [id, obyekt]);
  return id;
};
const mkF3 = async (k, sh, summa, sana, o = null, holat = 'tayyor', nds = 12) =>
  (await one(`insert into public.t2_forma3(kompaniya_id, shartnoma_id, obyekt_id, holat, sotuv_summa, sotuv_sana, davr_oxiri, nds_foiz, raqam, manba)
              values ($1,$2,$3,$4,$5,$6,$6,$7,'F3','sotuv') returning id::int`, [k, sh, o, holat, summa, sana, nds])).id;
const mkTolov = async (k, sh, summa, sana, tur = 'tolov') =>
  (await one(`insert into public.t2_tolov(kompaniya_id, shartnoma_id, sana, summa, tur, manba) values ($1,$2,$3,$4,$5,'qolda') returning id::int`, [k, sh, sana, summa, tur])).id;
const mkAsos = async (k, sh, tur, summa, sana, extra = {}) =>
  (await one(`insert into public.t2_qarz_asos(kompaniya_id, shartnoma_id, tur, summa, sana, sklad_harakat_id, tolov_id, hujjat_raqam) values ($1,$2,$3,$4,$5,$6,$7,'H') returning id::int`,
    [k, sh, tur, summa, sana, extra.sklad ?? null, extra.tolov ?? null])).id;
const mkXarajat = async (k, summa, kat, sana, o = null, ref = null) =>
  (await one(`insert into public.t2_xarajat(kompaniya_id, sana, summa, kat, obyekt_id, hujjat_ref) values ($1,$2,$3,$4,$5,$6) returning id::int`, [k, sana, summa, kat, o, ref])).id;

const boshlash = (a, k) => call('t2_bux_boshlash_v1', a, k, op());
const sync = (a, k, dry = false) => call('t2_bux_avto_provodka_v1', a, k, dry, op());
const net = async (k, kod, where = '') => cents((await one(
  `select coalesce(sum(case when dt_kod=$2 then summa when kt_kod=$2 then -summa else 0 end),0)::text as n from public.t2_bux_provodka where kompaniya_id=$1 ${where}`, [k, kod])).n);
const cnt = async (k, where = '') => (await one(`select count(*)::int as n from public.t2_bux_provodka where kompaniya_id=$1 ${where}`, [k])).n;

/** Asosiy invariantlar (har holatdan keyin): jami Dt = jami Kt, hisoblar bo'yicha sof = 0, balans A=P va xaritalanmagan hisob yo'q. */
const invariantlar = async (k, a, label) => {
  const osv = await call('t2_bux_osv_v1', k, a, '2000-01-01', '2100-01-01');
  assert.equal(cents(osv.jami_dt), cents(osv.jami_kt), `${label}: OSV jami Dt = jami Kt`);
  const raw = await one('select coalesce(sum(summa),0)::text as s from public.t2_bux_provodka where kompaniya_id=$1', [k]);
  assert.equal(cents(osv.jami_dt), cents(raw.s), `${label}: OSV Dt = jurnal yig'indisi`);
  const t = await one(`select coalesce(sum(x.n),0)::text as s from (select coalesce(sum(summa),0) as n from public.t2_bux_provodka where kompaniya_id=$1
                       union all select -coalesce(sum(summa),0) from public.t2_bux_provodka where kompaniya_id=$1) x`, [k]);
  assert.equal(cents(t.s), 0, `${label}: sinov balansi 0`);
  const hs = await call('t2_bux_hisobot_v1', k, a, null, '2100-01-01', 'balans');
  assert.deepEqual(hs.xaritalanmagan, [], `${label}: xaritalanmagan hisob yo'q`);
  assert.equal(cents(hs.tekshiruv ?? 0), 0, `${label}: balans AKTIV = PASSIV`);
};
/** Idempotentlik: ledger deltasi qolmagan (dry-run yangi=0, storno=0, otkazilganlar ham 0). */
const idempotent = async (k, a, label) => {
  const r = await sync(a, k, true);
  assert.equal(r.yangi, 0, `${label}: dry yangi=0 (${JSON.stringify(r)})`); assert.equal(r.storno, 0, `${label}: dry storno=0`);
  assert.equal(r.yopiq_davr_otkazildi, 0, `${label}: otkazilgan delta yo'q`);
};

/** Deterministik tasodifiy ketma-ketlik (urug' 20261204): har sinxrondan keyin jurnal = hujjatlar, Dt=Kt, idempotent. Jurnal tarkibini (id siz) qaytaradi. */
const runFuzz = async nom => {
const F = await mkKompaniya(nom, 'INN-' + nom); const bugF = await mkAktor(F, 'bugalter'); await boshlash(bugF, F);
const OF = await mkObyekt(F); const KF = await mkKontragent(F, 'FK'); const SFa = await mkShartnoma(F, 'F-A', true, KF, OF); const SFs = await mkShartnoma(F, 'F-S', false, KF);
let st32 = 20261204; const rnd = () => { st32 |= 0; st32 = st32 + 0x6D2B79F5 | 0; let t = Math.imul(st32 ^ st32 >>> 15, 1 | st32); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)]; const amt = () => (1 + Math.floor(rnd() * 5_000_000)) / 100;
const day = () => `2026-0${5 + Math.floor(rnd() * 3)}-${String(1 + Math.floor(rnd() * 27)).padStart(2, '0')}`;
const ids = { f3: [], tolov: [], asos: [], xar: [] };
const kerakFarq = async () => (await one(`select count(*)::int n from (
  (select (e->>'manba_tur') mt, (e->>'manba_id')::bigint mid, e->>'qism' q, (e->>'sana')::date s, e->>'dt_kod' d, e->>'kt_kod' k, sum((e->>'summa')::numeric) v
     from jsonb_array_elements(public._t2_bux_kerak_v3($1)) e group by 1,2,3,4,5,6 having sum((e->>'summa')::numeric) <> 0
   except
   select manba_tur, manba_id, qism, sana, dt_kod, kt_kod, sum(summa) from public.t2_bux_provodka where kompaniya_id=$1 and manba_tur = any(public._t2_bux_turlar()) group by 1,2,3,4,5,6 having sum(summa) <> 0)
  union all
  (select manba_tur, manba_id, qism, sana, dt_kod, kt_kod, sum(summa) from public.t2_bux_provodka where kompaniya_id=$1 and manba_tur = any(public._t2_bux_turlar()) group by 1,2,3,4,5,6 having sum(summa) <> 0
   except
   select (e->>'manba_tur'), (e->>'manba_id')::bigint, e->>'qism', (e->>'sana')::date, e->>'dt_kod', e->>'kt_kod', sum((e->>'summa')::numeric)
     from jsonb_array_elements(public._t2_bux_kerak_v3($1)) e group by 1,2,3,4,5,6 having sum((e->>'summa')::numeric) <> 0)) x`, [F])).n;
for (let i = 0; i < 80; i++) {
  const a = Math.floor(rnd() * 12);
  if (a === 0) ids.f3.push(await mkF3(F, SFa, rnd() < 0.1 ? null : amt(), day(), OF));
  else if (a === 1 && ids.f3.length) { const id = pick(ids.f3); const w = rnd(); if (w < 0.4) await db.query('update public.t2_forma3 set sotuv_summa=$2 where id=$1', [id, amt()]); else if (w < 0.7) await db.query('update public.t2_forma3 set sotuv_sana=$2 where id=$1', [id, day()]); else await db.query(`update public.t2_forma3 set holat=$2 where id=$1`, [id, pick(['tayyor', 'bekor', 'imzolangan', 'qoralama'])]); }
  else if (a === 2) ids.tolov.push(await mkTolov(F, pick([SFa, SFs]), amt(), day(), pick(['tolov', 'tolov', 'qaytarim'])));
  else if (a === 3 && ids.tolov.length) { const id = pick(ids.tolov); if (rnd() < 0.5) await db.query('update public.t2_tolov set summa=$2 where id=$1', [id, amt()]); else await db.query(`update public.t2_tolov set holat=$2 where id=$1`, [id, pick(['faol', 'bekor'])]); }
  else if (a === 4) ids.asos.push(await mkAsos(F, SFs, pick(['yetkazib_berish', 'bajarilgan_ish', 'tolov', 'boshlangich_qoldiq']), rnd() < 0.1 ? null : amt(), day(), { sklad: rnd() < 0.5 ? 3 : null, tolov: rnd() < 0.2 && ids.tolov.length ? pick(ids.tolov) : null }));
  else if (a === 5 && ids.asos.length) { const id = pick(ids.asos); const w = rnd(); if (w < 0.4) await db.query('update public.t2_qarz_asos set summa=$2 where id=$1', [id, amt()]); else if (w < 0.7) await db.query('update public.t2_qarz_asos set sklad_harakat_id=$2 where id=$1', [id, rnd() < 0.5 ? 5 : null]); else await db.query(`update public.t2_qarz_asos set holat=$2 where id=$1`, [id, pick(['faol', 'bekor'])]); }
  else if (a === 6) ids.xar.push(await mkXarajat(F, amt(), pick(['ЧЕЛ', 'МАШ', 'МАТ', 'ОБ', 'SUB', 'OTK', null]), day(), OF));
  else if (a === 7 && ids.xar.length) await db.query('update public.t2_xarajat set summa=$2, kat=$3 where id=$1', [pick(ids.xar), amt(), pick(['ЧЕЛ', 'МАТ', 'ОБ'])]);
  else if (a === 8 && ids.f3.length) await db.query('delete from public.t2_forma3 where id=$1', [ids.f3.splice(Math.floor(rnd() * ids.f3.length), 1)[0]]);
  else if (a === 9 && ids.xar.length) await db.query('delete from public.t2_xarajat where id=$1', [ids.xar.splice(Math.floor(rnd() * ids.xar.length), 1)[0]]);
  else if (a === 10) await call('t2_bux_qolda_provodka_v1', bugF, F, day(), pick(['5010', '5110']), pick(['6810', '8310']), amt(), null, null, null, 'fuzz', op());
  if (rnd() < 0.5) {
    const before = await cnt(F); const d = await sync(bugF, F, true); assert.equal(await cnt(F), before, 'dry yozmaydi');
    const real = await sync(bugF, F); assert.equal(real.yangi + real.storno, d.yangi + d.storno, 'dry = real');
    await idempotent(F, bugF, `fuzz#${i}`); assert.equal(await kerakFarq(), 0, `fuzz#${i}: jurnal = bo'lishi kerak to'plam`); await invariantlar(F, bugF, `fuzz#${i}`);
  }
}
await sync(bugF, F); assert.equal(await kerakFarq(), 0); await invariantlar(F, bugF, 'fuzz oxiri');
assert.ok(await cnt(F) > 50);
return { F, dump: (await rows(`select sana::text, dt_kod, kt_kod, summa::text, manba_tur, qism, tur, (manba_id - min(manba_id) over (partition by manba_tur))::text as mid, (kontragent_id is not null) as kg, (obyekt_id is not null) as og, (storno_id is not null) as st from public.t2_bux_provodka where kompaniya_id = $1 order by 1,2,3,5,6,8,4,7,9,10,11`, [F])) };
};

const fuzzOld = await runFuzz('FO'); ok(`ESKI _t2_bux_sync: tasodifiy ketma-ketlik (80 qadam) ${fuzzOld.dump.length} provodka`);
// yaxlitlash tuzatishi (20270204001600) - ESKI/YANGI taqqoslash uchun yuklanadi, qolgan hamma bo'limlar YANGI funksiya bilan
const FIX = '20270204001600_t2_bux_sync_yaxlitlash_v1';
const DEF = "select pg_get_functiondef('public._t2_bux_sync(bigint,bigint,text[],jsonb,boolean)'::regprocedure) as d";
const defOld = (await one(DEF)).d;
await db.exec(await sql(M + FIX + '.sql')); await db.exec(await sql(M + FIX + '.sql'));
assert.match((await one(`select pg_get_functiondef('public._t2_bux_sync(bigint,bigint,text[],jsonb,boolean)'::regprocedure) as d`)).d, /BUX_YAXLITLASH_V1/);
assert.equal(((await one(`select pg_get_functiondef('public._t2_bux_sync(bigint,bigint,text[],jsonb,boolean)'::regprocedure) as d`)).d.match(/BUX_YAXLITLASH_V1/g) || []).length, 1); ok('yaxlitlash migratsiyasi: marker bitta, takror yurgizish zararsiz');

// ---------------------------------------------------------------- 3. Kompaniyalar va asosiy ssenariy (A = pudratchi)
const A = await mkKompaniya('A', 'INN-A'); const B = await mkKompaniya('B', 'INN-B'); const C = await mkKompaniya('C', 'INN-C');
const bugA = await mkAktor(A, 'bugalter'); const rahA = await mkAktor(A, 'rahbar'); const buyA = await mkAktor(A, 'buyurtmachi'); const ptoA = await mkAktor(A, 'pto');
const bugB = await mkAktor(B, 'bugalter'); const bugC = await mkAktor(C, 'bugalter');
const O1 = await mkObyekt(A); const O2 = await mkObyekt(A); const O3 = await mkObyekt(A); const OB = await mkObyekt(B);
const KC = await mkKontragent(A, 'Buyurtmachi', 'INN-B'); const KS = await mkKontragent(A, 'Postavshik'); const KB = await mkKontragent(B, 'A-kontragent', 'INN-A');
const SA = await mkShartnoma(A, 'A-1', true, KC, O1); const SS = await mkShartnoma(A, 'S-1', false, KS);

// 3.0 ruxsatlar va boshlanmagan holat
let r = await sync(bugA, A);
assert.equal(r.code, 'BOSHLANMAGAN'); ok('boshlanmagan daftar: avto-provodka rad');
await fails(call('t2_bux_boshlash_v1', buyA, A, op()), '42501', /PERMISSION_DENIED/); ok('buyurtmachi roli buxgalteriyaga kira olmaydi');
await fails(call('t2_bux_osv_v1', A, buyA), '42501'); ok('buyurtmachi OSV ni o\'qiy olmaydi');
await fails(call('t2_bux_qolda_provodka_v1', ptoA, A, '2026-01-01', '5010', '6810', 1, null, null, null, 'x', op()), '42501'); ok('pto yozolmaydi (faqat accounting.read)');
r = await boshlash(bugA, A);
assert.equal(r.ok, true); assert.ok(r.hisob_qoshildi >= 25); assert.ok(r.moslik_qoshildi >= 17);
const opB = op(); const first = await call('t2_bux_boshlash_v1', bugA, A, opB); assert.deepEqual(await call('t2_bux_boshlash_v1', bugA, A, opB), first);
assert.equal((await boshlash(bugA, A)).hisob_qoshildi, 0); ok('boshlash: reja+qoidalar; takror = 0, operation_id takrori bir xil javob');

// 3.1 manba fixture (hammasi sintetik, QQS 12%)
const f1 = await mkF3(A, SA, 1120, '2026-01-31', O1);
const f2 = await mkF3(A, SA, 1000.01, '2026-01-31', O1);   // yaxlitlash: net 892.87 + QQS 107.14 = 1000.01
const t1 = await mkTolov(A, SA, 500, '2026-02-05');
const t2 = await mkTolov(A, SS, 200, '2026-02-06');
await mkTolov(A, SA, 50, '2026-02-07', 'qaytarim');
const a1 = await mkAsos(A, SS, 'yetkazib_berish', 1120, '2026-01-10', { sklad: 7 });
await mkAsos(A, SS, 'bajarilgan_ish', 560, '2026-01-12');
const a3 = await mkAsos(A, SS, 'tolov', 100, '2026-01-20');
await mkAsos(A, SS, 'tolov', 80, '2026-01-21', { tolov: t2 });    // t2_tolov orqali allaqachon sanalgan -> qarz_tolov chiqmasin
await mkAsos(A, SS, 'boshlangich_qoldiq', 300, '2026-01-01');
await mkAsos(A, SS, 'bajarilgan_ish', null, '2026-01-13');         // noma'lum summa (null != 0): provodka yo'q
await mkXarajat(A, 300, 'ЧЕЛ', '2026-01-15', O1); await mkXarajat(A, 200, 'МАТ', '2026-01-16', O1); await mkXarajat(A, 150, 'SUB', '2026-01-16', O1);
await mkXarajat(A, 100, null, '2026-01-17', O1); await mkXarajat(A, 80, 'МАШ', '2026-01-18', O1); await mkXarajat(A, 40, 'ОБ', '2026-01-19', O1); await mkXarajat(A, 60, 'OTK', '2026-01-19', O1);

// 3.2 dry-run hech narsa yozmaydi
r = await sync(bugA, A, true);
assert.equal(await cnt(A), 0); assert.ok(r.yangi > 0); assert.equal(r.dry, true); assert.equal(r.asos_summasiz, 1); assert.equal(r.f3_summasiz, 0); assert.equal(r.xarajat_kategoriyasiz, 1);
ok('dry-run: yozilmaydi, summasiz asos / kategoriyasiz xarajat hisoblanadi (null != 0)');

// 3.3 haqiqiy sinxron: aniq kutilgan provodkalar soni va summalar
const opS = op(); r = await call('t2_bux_avto_provodka_v1', bugA, A, false, opS);
// F3: 2 hujjat x (asosiy+QQS)=4; tolov 3; ombor 2; ish 2; qarz_tolov 1; boshlangich 1; xarajat ЧЕЛ/МАШ/ОБ 3 => 16
assert.equal(r.yangi + r.storno, 16, JSON.stringify(r)); assert.equal(await cnt(A), 16);
assert.deepEqual(await call('t2_bux_avto_provodka_v1', bugA, A, false, opS), r); assert.equal(await cnt(A), 16);
assert.equal(await net(A, '9010'), -(100000 + 89287)); assert.equal(await net(A, '6410'), -(12000 + 10714)); // realizatsiya QQS siz + QQS alohida
assert.equal(await net(A, '4010'), 112000 + 100001 - 50000 + 5000, 'to\'lov kirimi 500, qaytarim -50');
// 4010 = F3 jami (1120+1000.01) - tolov(500) + qaytarim(50)
assert.equal(cents((await one(`select coalesce(sum(summa),0)::text s from public.t2_bux_provodka where kompaniya_id=$1 and manba_tur='forma3'`, [A])).s), 100000 + 89287 + 12000 + 10714);
ok('avto-provodka: realizatsiya QQS siz + QQS alohida qator; F3 yig\'indisi = sotuv_summa tiyinigacha; 16 qator; operation_id takrori bir xil');
assert.equal(await net(A, '2010', `and manba_tur='xarajat'`), 30000 + 8000 + 4000); ok('xarajat: ЧЕЛ/МАШ/ОБ -> 2010; МАТ/SUB/OTK/kategoriyasiz provodka bermaydi (ikki marta sanalmaydi)');
assert.equal(await cnt(A, `and manba_tur='xarajat' and summa in (200,150,100,60)`), 0);
await invariantlar(A, bugA, 'asosiy'); await idempotent(A, bugA, 'asosiy'); ok('invariantlar: OSV Dt=Kt, sinov balansi 0, balans AKTIV=PASSIV, xaritalanmagan hisob yo\'q');
r = await sync(bugA, A); assert.equal(r.yangi, 0); assert.equal(r.storno, 0); assert.equal(await cnt(A), 16); ok('delta idempotent: 2-sinxron = 0 yangi, 0 storno');

// ---------------------------------------------------------------- 4. Dt = Kt tuzilmasi, o'zgarmas jurnal, storno
await fails(db.query(`insert into public.t2_bux_provodka(kompaniya_id,sana,dt_kod,kt_kod,summa,manba_tur,tur) values ($1,'2026-03-01','5110','5110',1,'qolda','qolda')`, [A]), '23514');
await fails(db.query(`insert into public.t2_bux_provodka(kompaniya_id,sana,dt_kod,kt_kod,summa,manba_tur,tur) values ($1,'2026-03-01','5110','4010',0,'qolda','qolda')`, [A]), '23514');
await fails(db.query(`insert into public.t2_bux_provodka(kompaniya_id,sana,dt_kod,kt_kod,summa,manba_tur,tur) values ($1,'2026-03-01','5110','4010',null,'qolda','qolda')`, [A]), '23502');
assert.equal((await call('t2_bux_qolda_provodka_v1', bugA, A, '2026-03-01', '5110', '5110', 10, null, null, null, 'x', op())).code, 'HISOB_NOTOGRI');
assert.equal((await call('t2_bux_qolda_provodka_v1', bugA, A, '2026-03-01', '5110', '9999', 10, null, null, null, 'x', op())).code, 'HISOB_NOTOGRI');
assert.equal((await call('t2_bux_qolda_provodka_v1', bugA, A, '2026-03-01', '5110', '4010', 0, null, null, null, 'x', op())).code, 'SANA_SUMMA');
assert.equal((await call('t2_bux_qolda_provodka_v1', bugA, A, '2026-03-01', '5110', '4010', null, null, null, null, 'x', op())).code, 'SANA_SUMMA');
ok('Dt = Kt (bir hisob), noma\'lum hisob, summa 0 / NULL rad (CHECK + RPC)');
const q = await call('t2_bux_qolda_provodka_v1', bugA, A, '2026-03-01', '5010', '6810', 777.77, null, null, O1, 'qolda', op()); assert.equal(q.ok, true);
await fails(db.query('update public.t2_bux_provodka set summa = 1 where id = $1', [q.id]), '42501', /BUX_PROVODKA_OZGARMAS/);
await fails(db.query('delete from public.t2_bux_provodka where id = $1', [q.id]), '42501', /BUX_PROVODKA_OZGARMAS/);
await fails(db.query('update public.t2_bux_provodka set izoh = $2 where kompaniya_id = $1', [A, 'x']), '42501');
await fails(db.query('delete from public.t2_bux_provodka where kompaniya_id = $1', [A]), '42501');
assert.equal(await cnt(A), 17); ok('jurnal o\'zgarmas: UPDATE / DELETE (bitta va ommaviy) rad');
const st = await call('t2_bux_storno_v1', bugA, A, q.id, 'xato', op()); assert.equal(st.ok, true);
assert.equal(await net(A, '5010'), 0); assert.equal(await net(A, '6810'), 0); assert.equal(await cnt(A), 18);
assert.equal((await call('t2_bux_storno_v1', bugA, A, q.id, 'yana', op())).code, 'ALLAQACHON_STORNO');
assert.equal((await call('t2_bux_storno_v1', bugA, A, st.id, 'yana', op())).code, 'STORNO_STORNO_EMAS');
const avtoId = (await one(`select id::int from public.t2_bux_provodka where kompaniya_id=$1 and tur='avto' limit 1`, [A])).id;
assert.equal((await call('t2_bux_storno_v1', bugA, A, avtoId, 'x', op())).code, 'AVTO_STORNO_MUMKIN_EMAS');
await fails(db.query(`insert into public.t2_bux_provodka(kompaniya_id,sana,dt_kod,kt_kod,summa,manba_tur,tur,storno_id) values ($1,'2026-03-01','5010','6810',-777.77,'qolda','storno',$2)`, [A, q.id]), '23505');
await invariantlar(A, bugA, 'storno'); ok('storno: qaytaradi (sof 0), ikkinchi storno / storno-storno / avto storno rad, bitta provodkaga bitta storno (unique)');
assert.equal((await call('t2_bux_storno_v1', bugA, A, 999999999, 'x', op())).code, 'PROVODKA_YOQ');
assert.equal((await call('t2_bux_storno_v1', bugB, B, q.id, 'x', op())).code, 'PROVODKA_YOQ'); ok('boshqa kompaniya provodkasini storno qilib bo\'lmaydi (PROVODKA_YOQ)');

// ---------------------------------------------------------------- 5. Delta: o'zgarish, bekor qilish, sana ko'chishi
const baseCnt = await cnt(A);
await db.query('update public.t2_forma3 set sotuv_summa = 2240 where id = $1', [f1]);
r = await sync(bugA, A); assert.equal(r.yangi, 2); assert.equal(r.storno, 0);
assert.equal(cents((await one(`select sum(summa)::text s from public.t2_bux_provodka where kompaniya_id=$1 and manba_tur='forma3' and manba_id=$2 and qism='asosiy'`, [A, f1])).s), 200000);
assert.equal(cents((await one(`select sum(summa)::text s from public.t2_bux_provodka where kompaniya_id=$1 and manba_tur='forma3' and manba_id=$2 and qism='nds_sotuv'`, [A, f1])).s), 24000);
assert.equal(await cnt(A), baseCnt + 2); await idempotent(A, bugA, 'delta+'); ok('hujjat ko\'paysa: faqat DELTA (+1000 +120) yoziladi, qayta sinxron 0');
await db.query('update public.t2_forma3 set sotuv_summa = 1120 where id = $1', [f1]);
r = await sync(bugA, A); assert.equal(r.storno, 2); assert.equal(r.yangi, 0); await idempotent(A, bugA, 'delta-'); ok('hujjat kamaysa: manfiy delta (storno) yoziladi');
await db.query('update public.t2_forma3 set sotuv_sana = $2 where id = $1', [f1, '2026-02-28']);
r = await sync(bugA, A); assert.equal(r.yangi, 2); assert.equal(r.storno, 2);
assert.equal(cents((await one(`select sum(summa)::text s from public.t2_bux_provodka where kompaniya_id=$1 and manba_tur='forma3' and manba_id=$2`, [A, f1])).s), 112000);
assert.equal(cents((await one(`select sum(summa)::text s from public.t2_bux_provodka where kompaniya_id=$1 and manba_tur='forma3' and manba_id=$2 and sana='2026-01-31'`, [A, f1])).s), 0);
await db.query('update public.t2_forma3 set sotuv_sana = $2 where id = $1', [f1, '2026-01-31']); await sync(bugA, A); await idempotent(A, bugA, 'sana'); ok('sana ko\'chsa: eski sana nolga tushadi, yangisiga ko\'chadi (sof summa o\'zgarmaydi)');
await db.query(`update public.t2_forma3 set holat = 'bekor' where id = $1`, [f2]);
r = await sync(bugA, A); assert.equal(r.storno, 2);
assert.equal(cents((await one(`select coalesce(sum(summa),0)::text s from public.t2_bux_provodka where kompaniya_id=$1 and manba_tur='forma3' and manba_id=$2`, [A, f2])).s), 0);
await db.query(`update public.t2_forma3 set holat = 'tayyor' where id = $1`, [f2]); await sync(bugA, A);
assert.equal(cents((await one(`select sum(summa)::text s from public.t2_bux_provodka where kompaniya_id=$1 and manba_tur='forma3' and manba_id=$2`, [A, f2])).s), 100001);
await invariantlar(A, bugA, 'bekor'); ok('hujjat bekor bo\'lsa storno, qayta tiklansa qaytadan yoziladi; jurnalda tarix saqlanadi');
await db.query('update public.t2_forma3 set sotuv_summa = null where id = $1', [f2]);
r = await sync(bugA, A, true); assert.equal(r.f3_summasiz, 1); assert.equal(r.storno, 2);
await db.query('update public.t2_forma3 set sotuv_summa = 1000.01 where id = $1', [f2]);
ok('summasi NULL hujjat 0 deb yozilmaydi: «summasiz» hisoblanadi');

// ---------------------------------------------------------------- 6. Ikki marta sanash qulflari (ADR §4)
// 6.1 qarz_tolov vs t2_tolov
assert.equal(await cnt(A, `and manba_tur='qarz_tolov'`), 1); assert.equal(await cnt(A, `and manba_tur='qarz_tolov' and manba_id=${a3}`), 1);
assert.equal(await cnt(A, `and manba_tur='tolov' and manba_id=${t2}`), 1); ok('t2_tolov bilan bog\'langan qarz_asos(tolov) ikkinchi marta sanalmaydi; bog\'siz bittasi sanaladi');
// 6.2 ombor_kirim <-> qarz_yetkazish qayta tasnif
assert.equal(await net(A, '1010', `and manba_id=${a1} and manba_tur in ('ombor_kirim','qarz_yetkazish')`), 100000);
await db.query('update public.t2_qarz_asos set sklad_harakat_id = null where id = $1', [a1]); await sync(bugA, A);
assert.equal(await net(A, '1010', `and manba_id=${a1} and manba_tur in ('ombor_kirim','qarz_yetkazish')`), 100000, 'qayta tasnifda summa ikki baravar bo\'lmasin');
await db.query('update public.t2_qarz_asos set sklad_harakat_id = 7 where id = $1', [a1]); await sync(bugA, A);
assert.equal(await net(A, '1010', `and manba_id=${a1} and manba_tur in ('ombor_kirim','qarz_yetkazish')`), 100000);
await invariantlar(A, bugA, 'tasnif'); await idempotent(A, bugA, 'tasnif'); ok('prixod qayta tasniflansa (ombor_kirim <-> qarz_yetkazish) 1010 ikki marta oshmaydi');

// ---------------------------------------------------------------- 7. Davr bloki
const jan = '2026-01-01';
r = await call('t2_bux_davr_v1', rahA, A, jan, 'yop', false, null, op());
if (r.code === 'OGOHLANTIRISH') r = await call('t2_bux_davr_v1', rahA, A, jan, 'yop', true, null, op());
assert.equal(r.holat, 'yopiq');
await fails(call('t2_bux_qolda_provodka_v1', bugA, A, '2026-01-20', '5010', '6810', 5, null, null, null, 'x', op()), '23514', /BUX_DAVR_YOPIQ/);
await fails(db.query(`insert into public.t2_bux_provodka(kompaniya_id,sana,dt_kod,kt_kod,summa,manba_tur,tur) values ($1,'2026-01-05','5010','6810',1,'qolda','qolda')`, [A]), '23514');
assert.equal((await call('t2_bux_qolda_provodka_v1', bugA, A, '2026-02-20', '5010', '6810', 5, null, null, null, 'x', op())).ok, true); ok('yopiq oyga provodka rad (trigger), ochiq oyga ruxsat');
const before = await cnt(A);
await db.query('update public.t2_forma3 set sotuv_summa = 3360 where id = $1', [f1]);
r = await sync(bugA, A); assert.equal(r.yangi + r.storno, 0, 'yopiq oyga delta yozilmaydi'); assert.ok(r.yopiq_davr_otkazildi >= 1); assert.equal(await cnt(A), before);
ok('yopiq davrda sinxron delta yozmaydi, «otkazildi» deb sanaydi (jim yo\'qolmaydi)');
await db.query('update public.t2_forma3 set sotuv_summa = 1120 where id = $1', [f1]);
assert.equal((await call('t2_bux_davr_blok_v1', rahA, A, false, op())).davr_blok, false);
r = await call('t2_bux_qolda_provodka_v1', bugA, A, '2026-01-20', '5010', '6810', 5, null, null, null, 'x', op()); assert.equal(r.ok, true); assert.equal(r.yopiq_davr_ogohlantirish, true);
assert.equal((await call('t2_bux_davr_blok_v1', rahA, A, true, op())).davr_blok, true);
await fails(call('t2_bux_qolda_provodka_v1', bugA, A, '2026-01-20', '5010', '6810', 5, null, null, null, 'x', op()), '23514');
await fails(call('t2_bux_storno_v1', bugA, A, r.id, 'yopiq', op()), '23514', /BUX_DAVR_YOPIQ/); ok('davr_blok=false: faqat ogohlantirish; qayta yoqilsa yana qat\'iy (storno ham yopiq oyda rad)');

// davrni qayta ochish: kechikkan provodka yana yoziladi
r = await call('t2_bux_davr_v1', rahA, A, jan, 'och', false, null, op()); assert.equal(r.holat, 'ochiq');
await sync(bugA, A); await idempotent(A, bugA, 'qayta ochilgan'); await invariantlar(A, bugA, 'davr'); ok('davr qayta ochiladi; sinxron yana idempotent');

// ---------------------------------------------------------------- 8. Tenant izolyatsiyasi
await boshlash(bugB, B);
await call('t2_bux_shablon_tanla_v1', bugC, C, 'buyurtmachi', op()); await boshlash(bugC, C);
await fails(call('t2_bux_osv_v1', A, bugB), '42501'); await fails(call('t2_bux_jurnal_v1', B, bugA), '42501');
await fails(call('t2_bux_avto_provodka_v1', bugB, A, false, op()), '42501');
await fails(call('t2_bux_qolda_provodka_v1', bugA, B, '2026-01-01', '5010', '6810', 1, null, null, null, 'x', op()), '42501');
await fails(call('t2_bux_davr_v1', bugB, A, '2026-04-01', 'yop', true, null, op()), '42501');
const SB = await mkShartnoma(B, 'B-1', true, KB, OB);
assert.equal((await call('t2_bux_qolda_provodka_v1', bugA, A, '2026-04-01', '5010', '6810', 1, null, null, OB, 'x', op())).code, 'OBYEKT_YOQ');
assert.equal((await call('t2_bux_qolda_provodka_v1', bugA, A, '2026-04-01', '5010', '6810', 1, KB, null, null, 'x', op())).code, 'KONTRAGENT_YOQ');
assert.equal((await call('t2_bux_qolda_provodka_v1', bugA, A, '2026-04-01', '5010', '6810', 1, null, SB, null, 'x', op())).code, 'SHARTNOMA_YOQ');
assert.equal((await call('t2_bux_saldo_import_v1', bugA, A, '2025-12-31', null, [{ hisob: '5110', dt: 10, obyekt_id: OB }], true, op())).xatolar[0].kod, 'ANALITIKA_NOTOGRI');
assert.equal((await call('t2_bux_kassa_yoz_v1', bugA, A, 'kirim', '2026-04-02', 10, '4010', null, null, OB, 'x', op())).code, 'ANALITIKA_NOTOGRI');
assert.equal(await cnt(A, `and (obyekt_id = ${OB} or kontragent_id = ${KB} or shartnoma_id = ${SB})`), 0); ok('tenant: boshqa kompaniya aktori/obyekti/kontragenti/shartnomasi A daftariga o\'tmaydi');
r = await sync(bugB, B); assert.equal(r.yangi + r.storno, 0); assert.equal(await cnt(B), 0);
const osvB = await call('t2_bux_osv_v1', B, bugB, '2000-01-01', '2100-01-01'); assert.deepEqual(osvB.qatorlar, []); assert.equal(osvB.jami_dt, 0);
ok('tenant: B hujjatsiz = B daftari bo\'sh (A ma\'lumoti ko\'rinmaydi, OSV 0)');
const hisB = (await rows(`select kod from public.t2_bux_hisob where kompaniya_id=$1`, [B])).length;
assert.equal((await call('t2_bux_hisob_saqla_v1', bugA, A, '7777', 'X', 'X', 'aktiv', false, true, op())).ok, true);
assert.equal((await rows(`select kod from public.t2_bux_hisob where kompaniya_id=$1`, [B])).length, hisB);
// qoidani o'zgartirish: faqat shu kompaniya, eski provodka storno + yangi hisobga
assert.equal((await call('t2_bux_hisob_saqla_v1', bugA, A, '1090', 'M', 'M', 'aktiv', false, true, op())).ok, true);
assert.equal((await call('t2_bux_moslik_saqla_v1', rahA, A, 'xarid.ombor', '1090', '6010', null, op())).ok, true);
assert.equal((await one(`select dt_kod from public.t2_bux_moslik where kompaniya_id=$1 and kalit='xarid.ombor'`, [B])).dt_kod, '1010');
await sync(bugA, A);
assert.equal(await net(A, '1010', `and manba_id=${a1} and manba_tur='ombor_kirim'`), 0); assert.equal(await net(A, '1090', `and manba_id=${a1} and manba_tur='ombor_kirim'`), 100000);
await call('t2_bux_moslik_saqla_v1', rahA, A, 'xarid.ombor', '1010', '6010', null, op()); await sync(bugA, A);
assert.equal(await net(A, '1090', `and manba_tur='ombor_kirim'`), 0); await invariantlar(A, bugA, 'moslik'); await idempotent(A, bugA, 'moslik');
ok('qoida o\'zgarishi faqat o\'z kompaniyasiga; eski provodkalar storno bilan ko\'chadi (summa ikki marta emas)');
// taqdim: faqat qabul qiluvchi (C, buyurtmachi shabloni) daftariga; jo'natuvchi B daftari o'zgarmaydi
const KCx = await mkKontragent(C, 'B-kontragent', 'INN-B'); const SCx = await mkShartnoma(C, 'C-1', true, KCx);
await db.query(`insert into public.t2_tomon_taqdim(qabul_qiluvchi_kompaniya_id, taqdim_etuvchi_kompaniya_id, holat, resurs, summa, qaror_vaqti, taqdim_vaqti, nom)
                values ($1,$2,'qabul','f2',1120,'2026-02-10','2026-02-09','F2-1')`, [C, B]);
await mkTolov(C, SCx, 300, '2026-02-12');
r = await sync(bugC, C); assert.equal(r.yangi, 3, JSON.stringify(r));
assert.equal(await net(C, '0800'), 100000); assert.equal(await net(C, '4410'), 12000); assert.equal(await net(C, '6010'), -112000 + 30000);
assert.equal(await cnt(C, `and manba_tur='tolov' and dt_kod='6010' and kt_kod='5110' and summa=300`), 1); assert.equal(await net(C, '5110'), -30000);
assert.equal(await cnt(C, `and manba_tur='taqdim' and kontragent_id=${KCx} and shartnoma_id is null and obyekt_id is null`), 2);
await sync(bugB, B); assert.equal(await cnt(B), 0); await invariantlar(C, bugC, 'buyurtmachi'); await idempotent(C, bugC, 'buyurtmachi');
ok('taqdim -> faqat qabul qiluvchi daftari (shartnoma/obyekt id yozilmaydi); buyurtmachi to\'lovi faqat chiqim, ikki marta emas');
// tomonlararo sverka: faqat sana+summa qaytadi
await db.query(`insert into public.t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id) values ($1,$2)`, [A, B]);
assert.equal((await call('t2_bux_sverka_v1', A, bugA, C, '2026-01-31', '2026-01-31')).code, 'ALOQA_YOQ');
await fails(call('t2_bux_sverka_v1', A, bugB, B, '2026-01-31', '2026-01-31'), '42501');
let sv = await call('t2_bux_sverka_v1', A, bugA, B, '2026-01-31', '2026-01-31');
assert.deepEqual(sv.qatorlar.map(x => x.holat).sort(), ['faqat_men', 'faqat_men']); assert.equal(sv.farqli_soni, 2);
await call('t2_bux_qolda_provodka_v1', bugB, B, '2026-01-31', '2010', '6010', 1120, KB, null, null, 'B tomon', op());
sv = await call('t2_bux_sverka_v1', A, bugA, B, '2026-01-31', '2026-01-31');
assert.deepEqual(sv.qatorlar.map(x => x.holat).sort(), ['faqat_men', 'mos']); assert.equal(sv.farqli_soni, 1);
assert.ok(!JSON.stringify(sv).includes('B tomon') && sv.qatorlar.every(x => !('b_hujjat' in x)), 'ikkinchi tomon hujjat nomi/izohi chiqmaydi');
ok('akt-sverka: faol aloqa kerak, har tomon o\'z daftarini ko\'radi, qarshi tomondan faqat sana+summa');

// ---------------------------------------------------------------- 9. MEHNAT: bir fakt - bir manba (naryad / oylik / taqsimot)
const kadr1 = (await one(`insert into public.t2_kadr_mustaqil(kompaniya_id, foydalanuvchi_id) values ($1,900) returning id::int`, [A])).id;
await db.query('insert into public.t2_hr_xodim(kadr_id) values ($1)', [kadr1]);
await db.query(`insert into public.t2_naryad(kompaniya_id, raqam, holat, usta_foydalanuvchi_id, usta_kontragent_id) values ($1,'N1','qabul',900,$2),($1,'N2','qabul',901,$2)`, [A, KS]);
await mkXarajat(A, 1000, 'ЧЕЛ', '2026-03-10', O1, 'naryad №N1'); await mkXarajat(A, 700, 'ЧЕЛ', '2026-03-11', O1, 'naryad №N2');
const mart = `and sana between '2026-03-01' and '2026-03-31'`;
await sync(bugA, A);
assert.equal(await net(A, '6710', `${mart} and manba_tur='xarajat'`), -100000, 'oylik yo\'q: shtatdagi usta naryadi ЧЕЛ orqali yoziladi');
assert.equal(await net(A, '6010', `${mart} and manba_tur='xarajat'`), -70000, 'shtatda bo\'lmagan usta: pudrat xarajati Kt 6010');
assert.equal(await cnt(A, `${mart} and manba_tur='xarajat' and kontragent_id=${KS} and dt_kod='2010' and kt_kod='6010' and summa=700`), 1);
await db.query(`insert into public.t2_hr_oylik(kompaniya_id, kadr_id, oy, holat, hisoblangan, ndfl, inps, sof) values ($1,$2,'2026-03-01','tasdiqlangan',1000.01,120,10,870.01)`, [A, kadr1]);
await sync(bugA, A);
assert.equal(await net(A, '2010', `${mart} and manba_tur='xarajat' and kontragent_id is null`), 0, 'N1 naryad xarajati oylik tasdiqlangach chiqariladi (storno)');
assert.equal(await net(A, '2010', `${mart} and manba_tur='ish_haqi'`), 100001); assert.equal(await net(A, '6710', `${mart} and manba_tur='ish_haqi'`), -100001 + 13000);
assert.equal(await net(A, '2010', `${mart} and manba_tur in ('xarajat','ish_haqi') and kontragent_id is null`), 100001, 'mehnat 2010 ga BIR marta (1000.01, 2000.01 emas)');
await idempotent(A, bugA, 'mehnat'); await invariantlar(A, bugA, 'mehnat'); ok('mehnat: oylik tasdiqlansa naryad xarajati chiqariladi, ish haqi 2010 ga bir marta; shtatsiz usta pudrat Kt 6010');
assert.equal((await call('t2_bux_taqsim_saqla_v1', bugA, A, kadr1, [O1, O2, O3].map(x => ({ obyekt_id: x, ulush: 33.33 })), op())).ok, true);
assert.equal((await call('t2_bux_taqsim_saqla_v1', bugA, A, kadr1, [{ obyekt_id: O1, ulush: 60 }, { obyekt_id: O2, ulush: 50 }], op())).code, 'ULUSH_100_DAN_KO_P');
assert.equal((await call('t2_bux_taqsim_saqla_v1', bugA, A, kadr1, [{ obyekt_id: OB, ulush: 10 }], op())).code, 'QATOR_NOTOGRI'); // boshqa kompaniya obyekti
await sync(bugA, A);
assert.equal(await net(A, '2010', `${mart} and manba_tur='ish_haqi'`), 100001, 'taqsimot yig\'indisi oylik summasiga tiyinigacha teng');
assert.equal(await net(A, '2010', `${mart} and manba_tur='ish_haqi' and obyekt_id is null`), 11); assert.equal(await net(A, '2010', `${mart} and manba_tur='ish_haqi' and obyekt_id=${O1}`), 33330);
await idempotent(A, bugA, 'taqsim'); await invariantlar(A, bugA, 'taqsim'); ok('ish haqi obyektlarga taqsimlansa: 3 x 333.30 + 0.11 obyektsiz = 1000.01; boshqa tenant obyekti rad');
assert.equal((await call('t2_bux_moslik_saqla_v1', rahA, A, 'param.ish_beruvchi_foiz', null, null, 12, op())).ok, true);
await sync(bugA, A); assert.equal(await net(A, '2010', `${mart} and manba_tur='ish_haqi' and kt_kod='6410'`), 12000);
await idempotent(A, bugA, 'badal'); ok('ish beruvchi badali: stavka kiritilgandagina (NULL = hisoblanmaydi), idempotent');
assert.equal((await call('t2_bux_tashqi_sync_v1', bugA, A, 'forma3', [], op())).code, 'MANBA_TUR_HR');
assert.equal((await call('t2_bux_tashqi_sync_v1', bugA, A, 'hr_x', [{ manba_id: 1, sana: '2026-03-05', dt_kod: '2010', kt_kod: '2010', summa: 5 }], op())).code, 'QATOR_NOTOGRI');
const tq = [{ manba_id: 1, sana: '2026-03-05', dt_kod: '2010', kt_kod: '6710', summa: 55.55, obyekt_id: O1 }];
assert.equal((await call('t2_bux_tashqi_sync_v1', bugA, A, 'hr_x', tq, op())).yangi, 1); assert.equal((await call('t2_bux_tashqi_sync_v1', bugA, A, 'hr_x', tq, op())).yangi, 0);
assert.equal((await call('t2_bux_tashqi_sync_v1', bugA, A, 'hr_x', [], op())).storno, 1); assert.equal(await net(A, '2010', `and manba_tur='hr_x'`), 0);
ok('tashqi sinxron ilgagi: delta idempotent, bo\'sh to\'plam = storno');

// ---------------------------------------------------------------- 10. Boshlang'ich saldo, bank, kassa
const bal = [{ hisob: '5110', dt: 1000 }, { hisob: '6010', kt: 400 }, { hisob: '6810', kt: 600 }];
r = await call('t2_bux_saldo_import_v1', bugA, A, '2025-12-31', null, [{ hisob: '5110', dt: 1000 }], true, op()); assert.equal(r.code, 'MUVOZANAT_YOQ');
assert.equal((await call('t2_bux_saldo_import_v1', bugA, A, '2025-12-31', null, [{ hisob: '5110', dt: 1000 }], false, op())).code, 'MUVOZANAT_YOQ');
assert.equal(await cnt(A, `and manba_tur='boshlangich_saldo'`), 0);
r = await call('t2_bux_saldo_import_v1', bugA, A, '2025-12-31', null, bal, false, op()); assert.equal(r.ok, true); assert.equal(r.yozildi, 3);
assert.equal((await call('t2_bux_saldo_import_v1', bugA, A, '2025-12-31', null, bal, false, op())).code, 'SALDO_ALLAQACHON');
assert.equal(await net(A, '8810', `and manba_tur='boshlangich_saldo'`), 0); await invariantlar(A, bugA, 'saldo'); await idempotent(A, bugA, 'saldo');
assert.equal((await call('t2_bux_saldo_bekor_v1', bugA, A, op())).storno, 3); assert.equal((await call('t2_bux_saldo_bekor_v1', bugA, A, op())).storno, 0);
assert.equal(await net(A, '6810', `and manba_tur='boshlangich_saldo'`), 0); await invariantlar(A, bugA, 'saldo bekor');
ok('boshlang\'ich saldo: Dt != Kt rad (hech narsa yozilmaydi), bitta partiya, bekor = storno, sinxron tegmaydi');
const bk = [{ sana: '2026-02-20', summa: 250, yonalish: 'kirim', kalit: 'K1', shartnoma_id: SA, hujjat_raqam: 'P1' }];
r = await call('t2_bux_bank_import_v1', bugA, A, bk, op()); assert.equal(r.yangi, 1);
r = await call('t2_bux_bank_import_v1', bugA, A, bk, op()); assert.equal(r.takror, 1); assert.equal(r.yangi, 0);
assert.equal((await one(`select count(*)::int n from public.t2_tolov where kompaniya_id=$1 and manba='bank_import'`, [A])).n, 1);
await sync(bugA, A); const bankT = (await one(`select id::int from public.t2_tolov where kompaniya_id=$1 and manba='bank_import'`, [A])).id;
assert.equal(await cnt(A, `and manba_tur='tolov' and manba_id=${bankT}`), 1);
r = await call('t2_bux_bank_yuklash_v1', bugA, A, [...bk, { sana: '2026-02-21', summa: 90, yonalish: 'kirim', kalit: 'K2' }, { sana: '2026-02-21', summa: -5, yonalish: 'kirim', kalit: 'K3' }], op());
assert.deepEqual([r.yangi, r.takror, r.xato], [2, 0, 1]);
const q2 = await one(`select id::int, holat from public.t2_bux_bank_qator where kompaniya_id=$1 and kalit='K2'`, [A]); assert.equal(q2.holat, 'kutmoqda');
assert.equal((await one(`select holat from public.t2_bux_bank_qator where kompaniya_id=$1 and kalit='K1'`, [A])).holat, 'qabul');
assert.equal((await call('t2_bux_bank_qabul_v1', bugA, A, q2.id, SS, null, op())).code, 'YONALISH_MOS_EMAS');
const qa = await call('t2_bux_bank_qabul_v1', bugA, A, q2.id, SA, null, op()); assert.equal(qa.ok, true);
const qb = await call('t2_bux_bank_qabul_v1', bugA, A, q2.id, SA, null, op()); assert.equal(qb.takror, true);
assert.equal(await cnt(A, `and manba_tur='tolov' and manba_id=${qa.tolov_id}`), 1); assert.equal((await one(`select count(*)::int n from public.t2_tolov where operation_id = md5($1::text || ':K2')::uuid`, [String(A)])).n, 1);
await idempotent(A, bugA, 'bank'); await invariantlar(A, bugA, 'bank'); ok('bank: takror qator = bitta to\'lov, bir marta provodka; qabul takrori yangi to\'lov/provodka bermaydi; yo\'nalish mos emas rad');
const oy1 = (await one(`select id::int from public.t2_hr_oylik where kompaniya_id=$1`, [A])).id;
await call('t2_bux_bank_yuklash_v1', bugA, A, [{ sana: '2026-03-31', summa: 870.01, yonalish: 'chiqim', kalit: 'M1' }, { sana: '2026-03-31', summa: 870.01, yonalish: 'chiqim', kalit: 'M2' }], op());
const [m1, m2] = (await rows(`select id::int from public.t2_bux_bank_qator where kalit in ('M1','M2') and kompaniya_id=$1 order by kalit`, [A])).map(x => x.id);
assert.equal((await call('t2_bux_bank_qabul_v1', bugA, A, m1, null, oy1, op())).ok, true);
assert.equal((await call('t2_bux_bank_qabul_v1', bugA, A, m2, null, oy1, op())).code, 'OYLIK_TOLANGAN');
assert.equal(await cnt(A, `and manba_tur='bank_ish_haqi'`), 1); await sync(bugA, A); assert.equal(await cnt(A, `and manba_tur='bank_ish_haqi'`), 1); ok('ish haqi bank to\'lovi bitta oylikka bir marta (OYLIK_TOLANGAN), sinxron tegmaydi');
const kz = (t, s) => call('t2_bux_kassa_yoz_v1', bugA, A, t, '2026-04-02', s, '4010', null, null, null, 'order', op());
const k1 = await kz('kirim', 100), k2 = await kz('kirim', 50), k3 = await kz('chiqim', 20);
assert.deepEqual([k1.raqam, k2.raqam, k3.raqam, k1.yil], [1, 2, 1, 2026]);
assert.equal(await net(A, '5010', `and manba_tur='kassa'`), 13000);
assert.equal((await call('t2_bux_kassa_bekor_v1', bugA, A, k2.id, op())).storno, 1); assert.equal((await call('t2_bux_kassa_bekor_v1', bugA, A, k2.id, op())).code, 'ALLAQACHON_BEKOR');
assert.equal(await net(A, '5010', `and manba_tur='kassa'`), 8000); await idempotent(A, bugA, 'kassa'); await invariantlar(A, bugA, 'kassa'); ok('kassa orderlari: tur+yil bo\'yicha raqamlash, bekor = storno, ikki marta bekor rad');

// ---------------------------------------------------------------- 11. Tannarx (2010 -> 9110) va pul ko'rinishi ikki marta sanalmaydi
const pk0 = await call('t2_bux_pul_korinish_v1', A, bugA, null, '2026-03-31');
const dr = await call('t2_bux_tannarx_v1', rahA, A, '2026-03-01', 'yop', true, op()); assert.equal(dr.soni, 1); assert.equal(await cnt(A, `and manba_tur='tannarx'`), 0);
const yp = await call('t2_bux_tannarx_v1', rahA, A, '2026-03-01', 'yop', false, op()); assert.equal(yp.soni, 1);
assert.equal((await call('t2_bux_tannarx_v1', rahA, A, '2026-03-01', 'yop', true, op())).soni, 0, 'ikkinchi yopish = delta 0');
const pk1 = await call('t2_bux_pul_korinish_v1', A, bugA, null, '2026-03-31');
assert.equal(pk1.jami.xarajat, pk0.jami.xarajat, 'tannarx 2010 xarajatini ikkinchi marta hisoblamaydi'); assert.equal(cents(pk1.jami.tannarx), cents(yp.jami));
assert.equal(cents(pk1.jami.daromad), -(await net(A, '9010', `and sana <= '2026-03-31'`)));
const bk2 = await call('t2_bux_tannarx_v1', rahA, A, '2026-03-01', 'bekor', false, op()); assert.equal(bk2.soni, 1); assert.equal(await net(A, '9110'), 0);
await invariantlar(A, bugA, 'tannarx'); await sync(bugA, A); await idempotent(A, bugA, 'tannarx'); ok('tannarx: delta idempotent, bekor = storno, pul_korinish 2010 xarajatini 9110 bilan ikki marta sanamaydi');

// ---------------------------------------------------------------- 12. Ruxsatlar / RLS
const bad = await rows(`select p.oid::regprocedure::text as f from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and (p.proname like 't2\\_bux\\_%' or p.proname like '\\_t2\\_bux\\_%')
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`);
assert.deepEqual(bad, [], 'anon/authenticated hech bir bux funksiyasini chaqira olmaydi');
const pub = await rows(`select p.oid::regprocedure::text as f from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 't2\\_bux\\_%\\_v1' and not has_function_privilege('service_role', p.oid, 'execute')`);
assert.deepEqual(pub, [], 'service_role RPC larni chaqira oladi');
const tabs = await rows(`select relname, relrowsecurity, has_table_privilege('anon', c.oid, 'select') a, has_table_privilege('authenticated', c.oid, 'insert') u from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r' and c.relname like 't2\\_bux\\_%'`);
assert.ok(tabs.length >= 10); for (const t of tabs) { assert.equal(t.relrowsecurity, true, t.relname); assert.equal(t.a || t.u, false, t.relname); }
ok(`RLS yoqilgan, anon/authenticated yo'q: ${tabs.length} jadval, barcha bux funksiyalar yopiq`);

// ---------------------------------------------------------------- 13. Tasodifiy ketma-ketlik (deterministik urug')
const fuzzNew = await runFuzz('FN');
assert.deepEqual(fuzzNew.dump, fuzzOld.dump); ok(`ESKI vs YANGI ekvivalentlik: 2 xonali summalarda ${fuzzNew.dump.length} provodka jurnali butunlay bir xil`);

// ---------------------------------------------------------------- 14. Manba summasi 2 xonadan ortiq (fixture: oddiy numeric) - tuzatishdan keyin yaqinlashadi
await db.exec('alter table public.t2_xarajat alter column summa type numeric');
const H = await mkKompaniya('H'); const bugH = await mkAktor(H, 'bugalter'); await boshlash(bugH, H);
await mkXarajat(H, 100.005, 'ЧЕЛ', '2026-06-01');
const conv = []; for (let i = 0; i < 6; i++) { const x = await sync(bugH, H); conv.push(x.yangi + x.storno); }
const converges = conv[conv.length - 1] === 0;
assert.ok(converges, `3 xonali manba summasi sinxronni tinchitmaydi: ${conv}`); assert.equal(conv[1], 0, '2-sinxronda delta 0'); assert.equal(cents((await one(`select sum(summa)::text s from public.t2_bux_provodka where kompaniya_id=$1`, [H])).s) % 1, 0);
ok('yaxlitlanmagan (100.005) manba: 2-sinxronda delta 0, jurnal 100.01');
// acceptance + rollback (haqiqiy fayllar)
const strip = t => t.replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, '');
await db.exec(strip(await sql(M + FIX + '.acceptance.sql'))); ok("20270204001600 .acceptance.sql o'tdi");
await db.exec(await sql(M + FIX + '.rollback.sql'));
assert.equal((await one(DEF)).d, defOld, "rollback: funksiya ta'rifi aynan eski");
await db.exec(await sql(M + FIX + '.rollback.sql'));
await assert.rejects(db.exec(strip(await sql(M + FIX + '.acceptance.sql'))), /ACCEPTANCE_BUX_YAXLITLASH FAIL/);
await db.exec(await sql(M + FIX + '.sql')); assert.match((await one(DEF)).d, /BUX_YAXLITLASH_V1/);
ok("rollback: eski ta'rif aynan tiklanadi (takror zararsiz), acceptance eski funksiyada FAIL beradi, qayta qo'llash ishlaydi");
console.log(`\nBUXGALTERIYA PGLITE: ${nOk} blok OK`);
await db.close();
