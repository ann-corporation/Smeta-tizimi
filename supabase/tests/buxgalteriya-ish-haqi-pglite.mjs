// S11 (BUXGALTERIYA_YOL_XARITASI): ish haqi hujjatlari (to'lov / avans / zachet / ushlanma) pglite tekshiruvi. Prod DB ga tegilmaydi.
// Fixture yondashuvi supabase/tests/buxgalteriya-pglite.mjs (S0, #856) dan nusxalangan: REAL t2_bux migratsiyalari + sintetik tashqi jadvallar (HR, kompaniya, ruxsat).
// Invariantlar: Dt=Kt, 6710 qoldig'i = sof - to'langan, sof NULL rad, ortiqcha rad, avans yetmasa zachet rad, storno, davr bloki, tenant, bank yo'li bilan ikki marta to'lanmaydi, rollback.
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
const S11 = '20270204001800_t2_bux_ish_haqi_hujjat_v1';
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
  create table public.t2_kadr_mustaqil(id bigint generated always as identity primary key, kompaniya_id bigint, foydalanuvchi_id bigint, holat text default 'faol', ism_sharif text);
  create table public.t2_hr_sozlama(kompaniya_id bigint primary key, ndfl_foiz numeric, inps_foiz numeric);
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
      -- haqiqiy t2_role_permissions_v2 ga mos: pto financial.write orqali accounting.write ga EGA, payroll.write ga YO'Q;
      -- boss/admin/superadmin to'liq katalog (payroll.write bor); bugalter payroll.write ga ega
      if not (v_rol in ('bugalter', 'boss', 'admin', 'superadmin') or (v_rol in ('rahbar', 'director') and p_perm in ('accounting.read', 'accounting.approve'))
              or (v_rol = 'pto' and p_perm in ('accounting.read', 'accounting.write'))) then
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


// ---------------------------------------------------------------- 3. S11 migratsiyasi
const BEFORE_DEF = (await one(`select pg_get_functiondef('public.t2_bux_bank_qabul_v1(bigint,bigint,bigint,bigint,bigint,uuid)'::regprocedure) as d`)).d;
const TAKLIF = 'public.t2_bux_bank_taklif_v1(bigint,bigint,integer)'; const SEED = 'public._t2_bux_hisob_seed(bigint)';
const BEFORE_TAKLIF = (await one(`select pg_get_functiondef('${TAKLIF}'::regprocedure) as d`)).d;
const BEFORE_SEED = (await one(`select pg_get_functiondef('${SEED}'::regprocedure) as d`)).d;
// OLD nusxa (taqqoslash uchun): asl ta'rif boshqa nom bilan
await db.exec(BEFORE_TAKLIF.replace('t2_bux_bank_taklif_v1', 't2_bux_bank_taklif_old'));
const KSEED = await (async () => { await db.query("insert into public.t2_kompaniya(nom, kod) values ('S11PRE','S11PRE')"); const id = (await one("select id::int from public.t2_kompaniya where kod='S11PRE'")).id;
  await db.query("insert into public.fx_azolik values ($1, 4999, 'bugalter')", [id]); await call('t2_bux_boshlash_v1', 4999, id, op()); return id; })();
assert.equal((await one("select count(*)::int n from public.t2_bux_hisob where kompaniya_id=$1 and kod='4220'", [KSEED])).n, 0, '4220 seed da yo\'q edi');
await db.exec(await sql(M + S11 + '.sql'));
const BANK_DEF = `select pg_get_functiondef('public.t2_bux_bank_qabul_v1(bigint,bigint,bigint,bigint,bigint,uuid)'::regprocedure) as d`;
assert.match((await one(BANK_DEF)).d, /BUX_ISH_HAQI_V1/);
await db.exec(await sql(M + S11 + '.sql')); // takror qo'llash zararsiz (marker, on conflict)
assert.equal(((await one(BANK_DEF)).d.match(/BUX_ISH_HAQI_V1/g) ?? []).length, 1);
assert.equal((await one(`select count(*)::int n from public.t2_bux_shablon where kalit like 'ish_haqi.%' and kalit in ('ish_haqi.avans','ish_haqi.zachet','ish_haqi.ushlanma')`)).n, 6);
assert.equal((await one("select count(*)::int n from public.t2_bux_hisob where kompaniya_id=$1 and kod='4220' and tekshirilsin", [KSEED])).n, 1, 'mavjud kompaniyaga 4220 (T) qo\'shildi');
assert.match((await one(`select pg_get_functiondef('${TAKLIF}'::regprocedure) as d`)).d, /BUX_ISH_HAQI_TAKLIF_V1/);
assert.ok((await one("select '4220' = any(hisoblar) as b from public.t2_bux_hisobot_qator where forma='balans' and kod='A5' and kompaniya_id is null")).b, 'Balans A5 da 4220');
ok('S11 migratsiyasi yuklandi; takror qo\'llash zararsiz; qoidalar har ikki shablonga (avans/zachet/ushlanma)');

const yoz = (a, k, tur, kadr, oy, sana, summa, hisob = null, izoh = null) => call('t2_bux_ish_haqi_hujjat_yoz_v1', a, k, tur, kadr, oy, sana, summa, hisob, izoh, op());
const bekor = (a, k, id) => call('t2_bux_ish_haqi_hujjat_bekor_v1', a, k, id, op());
const holat = (k, a, oy) => call('t2_bux_ish_haqi_holat_v1', k, a, oy);
const mkKadr = async (k, ism) => (await one(`insert into public.t2_kadr_mustaqil(kompaniya_id, ism_sharif) values ($1,$2) returning id::int`, [k, ism])).id;
const mkOylik = async (k, kadr, oy, h, nd, ip, sof, holat_ = 'tasdiqlangan') =>
  (await one(`insert into public.t2_hr_oylik(kompaniya_id, kadr_id, oy, holat, hisoblangan, ndfl, inps, sof) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id::int`, [k, kadr, oy, holat_, h, nd, ip, sof])).id;
const n6710 = (k, where = '') => net(k, '6710', where);
const mart = `and sana between '2026-03-01' and '2026-03-31'`;

const S = await mkKompaniya('S11A'); const bug = await mkAktor(S, 'bugalter'); await boshlash(bug, S);
assert.equal((await one("select count(*)::int n from public.t2_bux_hisob where kompaniya_id=$1 and kod='4220' and tekshirilsin and standart", [S])).n, 1, 'yangi kompaniya seed\'ida 4220 (T)');
const T2 = await mkKompaniya('S11B'); const bugT = await mkAktor(T2, 'bugalter'); await boshlash(bugT, T2);
const ptoS = await mkAktor(S, 'pto');
const k1 = await mkKadr(S, 'Xodim Bir'), k2 = await mkKadr(S, 'Xodim Ikki'), k3 = await mkKadr(S, 'Xodim Uch'), kT = await mkKadr(T2, 'Begona');
const o1 = await mkOylik(S, k1, '2026-03-01', 1000.01, 120, 10, 870.01);
const o2 = await mkOylik(S, k2, '2026-03-01', 600, null, null, null);      // stavka kiritilmagan -> sof NULL
const o3 = await mkOylik(S, k3, '2026-03-01', 500, 50, 0, 450);
await mkOylik(S, k1, '2026-04-01', 700, 0, 0, 700, 'qoralama');
await sync(bug, S);
assert.equal(await n6710(S, `${mart} and manba_tur='ish_haqi'`), -(87001 + 45000 + 60000), 'oylik hisoblanishi: 6710 Kt (k1 870.01 + k3 450; k2 hisoblangan 600, sof NULL)');

// 3.1 to'lov: qisman / ortiqcha / to'liq
let r = await yoz(bug, S, 'tolov', k1, '2026-03-01', '2026-03-31', 500);
assert.equal(r.ok, true); assert.equal(cents(r.qoldiq), 37001);
assert.equal((await yoz(bug, S, 'tolov', k1, '2026-03-01', '2026-03-31', 370.02)).code, 'ORTIQCHA_SUMMA');
const h1 = r.id;
assert.equal(await net(S, '5110', `and manba_tur='ish_haqi_hujjat'`), -50000);
r = await yoz(bug, S, 'tolov', k1, '2026-03-01', '2026-03-31', 370.01, '5010', 'kassadan');
assert.equal(r.ok, true); assert.equal(cents(r.qoldiq), 0);
assert.equal(await net(S, '5010', `and manba_tur='ish_haqi_hujjat'`), -37001);
assert.equal((await yoz(bug, S, 'tolov', k1, '2026-03-01', '2026-03-31', 0.01)).code, 'ORTIQCHA_SUMMA');
await idempotent(S, bug, 'tolov'); await invariantlar(S, bug, 'tolov');
ok('to\'lov: qisman 500 (qoldiq 370.01), kassadan 370.01 (qoldiq 0), ortiqcha rad, sinxron tegmaydi, Dt=Kt');

// 3.2 sof NULL: 0 emas, rad; operation_id takrori bir xil javob
assert.equal((await yoz(bug, S, 'tolov', k2, '2026-03-01', '2026-03-31', 1)).code, 'SOF_NOMALUM');
const opX = op(); const a1 = await call('t2_bux_ish_haqi_hujjat_yoz_v1', bug, S, 'tolov', k3, '2026-03-01', '2026-03-31', 50, null, null, opX);
assert.deepEqual(await call('t2_bux_ish_haqi_hujjat_yoz_v1', bug, S, 'tolov', k3, '2026-03-01', '2026-03-31', 50, null, null, opX), a1);
assert.equal((await one(`select count(*)::int n from public.t2_bux_ish_haqi_hujjat where kompaniya_id=$1 and kadr_id=$2`, [S, k3])).n, 1);
assert.equal((await call('t2_bux_ish_haqi_hujjat_yoz_v1', bug, S, 'tolov', k3, '2026-03-01', '2026-03-31', 1, null, null, null)).code, 'OPERATION_ID_REQUIRED');
ok('sof NULL: to\'lov/ushlanma rad (0 emas); operation_id takrori bitta hujjat');

// 3.3 maydon tekshiruvlari
for (const [args, code] of [
  [['tolov', k1, '2026-03-15', '2026-03-31', 1], 'HUJJAT_MAYDON'], [['tolov', k1, '2026-03-01', '2026-03-31', -5], 'HUJJAT_MAYDON'], [['tolov', k1, '2026-03-01', '2026-03-31', 0], 'HUJJAT_MAYDON'], [['tolov', k1, '2026-03-01', '2026-03-31', 0.004], 'SUMMA_XONA'], [['tolov', k1, '2026-03-01', '2026-03-31', 100.005], 'SUMMA_XONA'],
  [['qarz', k1, '2026-03-01', '2026-03-31', 5], 'HUJJAT_MAYDON'], [['tolov', kT, '2026-03-01', '2026-03-31', 5], 'KADR_YOQ'], [['tolov', k1, '2026-03-01', '2026-03-31', 5, '6010'], 'HISOBNOTOGRI'],
]) {
  const x = await yoz(bug, S, ...args); assert.equal(x.ok, false); assert.ok([code, 'HISOB_NOTOGRI'].includes(x.code), `${code}: ${JSON.stringify(x)}`);
}
assert.equal((await yoz(bug, S, 'tolov', k1, '2026-05-01', '2026-05-31', 5)).code, 'OYLIK_TASDIQLANMAGAN');
assert.equal((await yoz(bug, S, 'tolov', k1, '2026-04-01', '2026-04-30', 5)).code, 'OYLIK_TASDIQLANMAGAN', 'qoralama oylikka to\'lov yo\'q');
ok('maydon/kadr/hisob/oylik holati tekshiruvlari');

// 3.4 avans -> zachet
const av = await yoz(bug, S, 'avans', k3, '2026-03-01', '2026-03-05', 100);
assert.equal(av.ok, true); assert.equal(cents(av.avans_qoldiq), 10000); assert.equal(await net(S, '4220', `and manba_tur='ish_haqi_hujjat'`), 10000);
assert.equal((await yoz(bug, S, 'zachet', k3, '2026-03-01', '2026-03-31', 100.01)).code, 'AVANS_YETMAYDI');
const zc = await yoz(bug, S, 'zachet', k3, '2026-03-01', '2026-03-31', 60);
assert.equal(zc.ok, true); assert.equal(cents(zc.avans_qoldiq), 4000); assert.equal(cents(zc.qoldiq), 450 * 100 - 5000 - 6000);
assert.equal(await net(S, '4220', `and manba_tur='ish_haqi_hujjat'`), 4000, 'avans 100 - zachet 60 = 40 qolgan (4220)');
assert.equal((await bekor(bug, S, av.id)).code, 'AVANS_ZACHETDA');
await invariantlar(S, bug, 'avans'); ok('avans 100 -> zachet 60 (4220 qoldiq 40), avans yetmasa rad, zachetdagi avans bekor qilinmaydi');
// avans oylikdan oldin (oylik hali yo'q)
const av2 = await yoz(bug, S, 'avans', k3, '2026-06-01', '2026-06-03', 10);
assert.equal(av2.ok, true); assert.equal(av2.oylik_id, null);

// 3.5 ushlanma: Kt kiritilmaguncha o'chirilgan; sozlangach ishlaydi
assert.equal((await yoz(bug, S, 'ushlanma', k3, '2026-03-01', '2026-03-31', 20)).code, 'QOIDA_OCHIRILGAN');
assert.equal((await one(`select kt_kod from public.t2_bux_moslik where kompaniya_id=$1 and kalit='ish_haqi.ushlanma'`, [S])).kt_kod, null);
r = await call('t2_bux_moslik_saqla_v1', bug, S, 'ish_haqi.ushlanma', '6710', '6410', null, op()); assert.equal(r.ok, true, JSON.stringify(r));
assert.equal((await yoz(bug, S, 'ushlanma', k2, '2026-03-01', '2026-03-31', 1)).code, 'SOF_NOMALUM');
const us = await yoz(bug, S, 'ushlanma', k3, '2026-03-01', '2026-03-31', 20);
assert.equal(us.ok, true); assert.equal(cents(us.qoldiq), 45000 - 5000 - 6000 - 2000);
assert.equal(await net(S, '6410', `and manba_tur='ish_haqi_hujjat'`), -2000);
await invariantlar(S, bug, 'ushlanma'); ok('ushlanma: standart Kt yo\'q (QOIDA_OCHIRILGAN), buxgalter hisob kiritgach Dt 6710 / Kt tanlangan');

// 3.6 6710: hisoblash (Kt) va hujjatlar (Dt) tiyinigacha
assert.equal(await n6710(S, "and manba_tur='ish_haqi_hujjat'"), 50000 + 37001 + 5000 + 6000 + 2000, 'hujjatlar 6710 Dt yig\'indisi');
assert.equal(await n6710(S, "and manba_tur='ish_haqi'"), -(87001 + 45000 + 60000 - 0), 'hisoblash 6710 Kt (k2 hisoblangan 600 sof noma\'lum bo\'lsa ham)');
const k1net = (await holat(S, bug, '2026-03-01')).xodimlar.find(x => x.kadr_id === k1);
assert.equal(cents(k1net.qoldiq), 0); assert.equal(cents(k1net.tolov), 87001);
ok('6710: hujjatlar Dt yig\'indisi va hisoblash Kt tiyinigacha; k1 to\'liq to\'langan');

// 3.7 bekor = storno; takror bekor rad; yozuv qaytadi
const before = await n6710(S, "and manba_tur='ish_haqi_hujjat'");
const hb = await bekor(bug, S, h1); assert.equal(hb.ok, true); assert.equal(hb.storno, 1);
assert.equal(await n6710(S, "and manba_tur='ish_haqi_hujjat'"), before - 50000);
assert.equal((await bekor(bug, S, h1)).code, 'ALLAQACHON_BEKOR'); assert.equal((await bekor(bug, S, 999999)).code, 'HUJJAT_YOQ');
assert.equal((await one(`select holat from public.t2_bux_ish_haqi_hujjat where id=$1`, [h1])).holat, 'bekor');
assert.equal(cents((await holat(S, bug, '2026-03-01')).xodimlar.find(x => x.kadr_id === k1).qoldiq), 50000, 'bekordan keyin qoldiq 500 ga qaytadi');
await fails(db.query("update public.t2_bux_provodka set summa = 1 where manba_tur='ish_haqi_hujjat'"), '42501', /BUX_PROVODKA_OZGARMAS/);
await idempotent(S, bug, 'bekor'); await invariantlar(S, bug, 'bekor');
ok('bekor = storno (jurnal o\'zgarmas), takror/yo\'q hujjat rad, qoldiq qaytadi');

// 3.8 bank yo'li bilan ikki marta to'lanmaydi (P4 bank_qabul + marker)
await call('t2_bux_bank_yuklash_v1', bug, S, [{ sana: '2026-03-31', summa: 450, yonalish: 'chiqim', kalit: 'B3' }, { sana: '2026-03-31', summa: 870.01, yonalish: 'chiqim', kalit: 'B1' }], op());
const [bq1, bq3] = (await rows(`select id::int from public.t2_bux_bank_qator where kompaniya_id=$1 and kalit in ('B1','B3') order by kalit`, [S])).map(x => x.id);
{ const T = await call('t2_bux_bank_taklif_v1', S, bug, 200); const tk = T.qatorlar.find(q => q.id === bq3);
  assert.ok(tk && !tk.oylik.some(x => x.oylik_id === o3), 'hujjatli oylik (k3) nomzod emas'); assert.ok(!(T.qatorlar.find(q => q.id === bq1).oylik.some(x => x.oylik_id === o1)), 'k1 ham'); }
assert.equal((await call('t2_bux_bank_qabul_v1', bug, S, bq3, null, o3, op())).code, 'OYLIK_HUJJATDA_TOLANGAN', 'k3 da hujjat bilan to\'lov bor');
assert.equal((await call('t2_bux_bank_qabul_v1', bug, S, bq1, null, o1, op())).code, 'OYLIK_HUJJATDA_TOLANGAN', 'k1 da (bekor qilinmagan) 370.01 to\'lov bor');
// hujjat yo'q oylik: eski xatti-harakat o'zgarmaydi (OLD-vs-NEW: bank yo'li to'liq summani bir marta yozadi)
const k4 = await mkKadr(S, 'Xodim To\'rt'); const o4 = await mkOylik(S, k4, '2026-03-01', 300, 30, 0, 270);
await call('t2_bux_bank_yuklash_v1', bug, S, [{ sana: '2026-03-31', summa: 270, yonalish: 'chiqim', kalit: 'B4' }, { sana: '2026-03-31', summa: 270, yonalish: 'chiqim', kalit: 'B4b' }], op());
const [bq4, bq4b] = (await rows(`select id::int from public.t2_bux_bank_qator where kompaniya_id=$1 and kalit in ('B4','B4b') order by kalit`, [S])).map(x => x.id);
assert.equal((await call('t2_bux_bank_qabul_v1', bug, S, bq4, null, o4, op())).ok, true);
assert.equal((await call('t2_bux_bank_qabul_v1', bug, S, bq4b, null, o4, op())).code, 'OYLIK_TOLANGAN');
assert.equal(await cnt(S, "and manba_tur='bank_ish_haqi'"), 1);
{ // OLD-vs-NEW: hujjatsiz va bank to'lamagan oylik nomzod bo'lib qoladi
  const k5 = await mkKadr(S, 'Xodim Besh'); const o5 = await mkOylik(S, k5, '2026-03-01', 330, 19, 0, 311);
  await call('t2_bux_bank_yuklash_v1', bug, S, [{ sana: '2026-03-31', summa: 311, yonalish: 'chiqim', kalit: 'B5' }], op());
  const N5 = await call('t2_bux_bank_taklif_v1', S, bug, 200); assert.ok(N5.qatorlar.some(q => q.oylik.some(x => x.oylik_id === o5)), 'hujjatsiz oylik hali nomzod'); }
await call('t2_bux_bank_yuklash_v1', bugT, T2, [{ sana: '2026-03-31', summa: 123, yonalish: 'chiqim', kalit: 'Z1' }], op());
await mkOylik(T2, kT, '2026-03-01', 150, 27, 0, 123);
assert.deepEqual(await call('t2_bux_bank_taklif_v1', T2, bugT, 200), await call('t2_bux_bank_taklif_old', T2, bugT, 200), 'OLD = NEW (hujjat yo\'q)');
assert.equal((await call('t2_bux_bank_taklif_v1', T2, bugT, 200)).qatorlar[0].oylik.length, 1);
// teskari tomon: bank to'laganidan keyin hujjat orqali ortiqcha to'lov bo'lmaydi
await sync(bug, S);
assert.equal((await yoz(bug, S, 'tolov', k4, '2026-03-01', '2026-03-31', 0.01)).code, 'ORTIQCHA_SUMMA');
assert.equal(cents((await holat(S, bug, '2026-03-01')).xodimlar.find(x => x.kadr_id === k4).qoldiq), 0);
await idempotent(S, bug, 'bank'); await invariantlar(S, bug, 'bank');
ok('bank + hujjat: hujjatli oylik bank yo\'li bilan qayta to\'lanmaydi; hujjatsiz oylikda eski xatti-harakat (bir marta, OYLIK_TOLANGAN); bank to\'lagan oylikka hujjat ortiqcha rad');

// 3.9 holat RPC: sozlama (T), qoidalar, taqsimlash, jami
let hs = await holat(S, bug, '2026-03-01');
assert.deepEqual(hs.sozlama.yetishmaydi, ['ndfl_foiz', 'inps_foiz', 'ish_beruvchi_foiz']); assert.equal(hs.sozlama.ndfl_foiz, null); assert.equal(hs.sozlama.belgi, 'T');
assert.equal(hs.qoidalar['ish_haqi.tolash'], true); assert.equal(hs.qoidalar['ish_haqi.ushlanma'], true);
assert.equal(hs.jami.sof_nomalum, 1, 'k2 sof noma\'lum'); assert.equal(hs.jami.xodim, 5);
assert.equal(cents(hs.jami.sof), 87001 + 45000 + 27000 + 31100, 'jami sof faqat ma\'lumlardan (k2 yig\'indiga 0 bo\'lib kirmaydi)');
assert.equal(hs.xodimlar.find(x => x.kadr_id === k2).sof, null); assert.equal(hs.xodimlar.find(x => x.kadr_id === k2).qoldiq, null);
await db.query("insert into public.t2_hr_sozlama(kompaniya_id, ndfl_foiz, inps_foiz) values ($1, 12, null)", [S]);
await call('t2_bux_moslik_saqla_v1', bug, S, 'param.ish_beruvchi_foiz', null, null, 12, op());
hs = await holat(S, bug, '2026-03-01'); assert.deepEqual(hs.sozlama.yetishmaydi, ['inps_foiz']); assert.equal(Number(hs.sozlama.ndfl_foiz), 12); assert.equal(Number(hs.sozlama.ish_beruvchi_foiz), 12);
const O1 = await mkObyekt(S);
assert.equal((await call('t2_bux_taqsim_saqla_v1', bug, S, k1, [{ obyekt_id: O1, ulush: 40 }], op())).ok, true);
hs = await holat(S, bug, '2026-03-01'); const x1 = hs.xodimlar.find(x => x.kadr_id === k1);
assert.equal(Number(x1.taqsimlanmagan), 60); assert.equal(x1.taqsim.length, 1); assert.equal(x1.ism, 'Xodim Bir');
assert.equal(hs.hujjatlar.length, (await one(`select count(*)::int n from public.t2_bux_ish_haqi_hujjat where kompaniya_id=$1 and oy='2026-03-01'`, [S])).n);
assert.equal((await holat(S, ptoS, '2026-03-01')).ok, true, 'pto o\'qiy oladi');
assert.equal((await holat(S, bug, '2026-07-01')).xodimlar.length, 0);
ok('holat: stavka sozlamasi null = kiritilmagan (T), jami faqat ma\'lumdan, taqsimlash ulushi, hujjatlar, bo\'sh oy');

// 3.10 davr bloki
r = await call('t2_bux_davr_v1', bug, S, '2026-03-01', 'yop', true, 'test', op()); assert.equal(r.ok, true, JSON.stringify(r));
assert.equal((await yoz(bug, S, 'avans', k3, '2026-03-01', '2026-03-20', 5)).code, 'DAVR_YOPIQ');
assert.equal((await bekor(bug, S, zc.id)).code, 'DAVR_YOPIQ');
await call('t2_bux_davr_v1', bug, S, '2026-03-01', 'och', true, 'test', op());
assert.equal((await bekor(bug, S, zc.id)).ok, true);
ok('davr bloki: yopiq oyga hujjat ham bekor ham rad');

// 3.11 ruxsat va tenant
await fails(yoz(bugT, S, 'avans', k1, '2026-03-01', '2026-03-05', 1), '42501', /PERMISSION_DENIED/);
await fails(yoz(ptoS, S, 'avans', k1, '2026-03-01', '2026-03-05', 1), '42501', /PERMISSION_DENIED/);
// pto accounting.write ga ega, lekin payroll.write ga yo'q: yoz ham, bekor ham rad (faqat bugalter va boss/admin/superadmin)
await fails(bekor(ptoS, S, h1), '42501', /PERMISSION_DENIED/);
{ const bossS = await mkAktor(S, 'boss');
  const yb = await yoz(bossS, S, 'avans', k3, '2026-03-01', '2026-03-06', 1); assert.equal(yb.ok, true, 'boss payroll.write: yoz ' + JSON.stringify(yb));
  const bb = await bekor(bossS, S, yb.id); assert.equal(bb.ok, true, 'boss payroll.write: bekor ' + JSON.stringify(bb)); }
await fails(holat(S, bugT, '2026-03-01'), '42501', /PERMISSION_DENIED/);
assert.equal((await yoz(bugT, T2, 'tolov', k1, '2026-03-01', '2026-03-31', 1)).code, 'KADR_YOQ', 'begona kompaniya xodimi');
assert.equal((await yoz(bugT, T2, 'tolov', kT, '2026-02-01', '2026-02-28', 1)).code, 'OYLIK_TASDIQLANMAGAN');
assert.equal((await bekor(bugT, T2, h1)).code, 'HUJJAT_YOQ', 'begona hujjat bekor qilinmaydi');
assert.deepEqual((await holat(T2, bugT, '2026-03-01')).xodimlar.map(x => x.ism), ['Begona']);
await invariantlar(T2, bugT, 'tenant');
ok('ruxsat (pto yozolmaydi), tenant izolyatsiyasi (begona xodim/hujjat/holat)');

// 3.12 tasodifiy ketma-ketlik: har qadamdan keyin 6710 hujjat yig'indisi = faol hujjatlar, qoldiq >= 0, Dt=Kt
{
  let seed = 20270204; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const F = await mkKompaniya('S11F'); const bf = await mkAktor(F, 'bugalter'); await boshlash(bf, F);
  const kf = await mkKadr(F, 'F'); await mkOylik(F, kf, '2026-03-01', 1000, 100, 0, 900); await sync(bf, F);
  const faol = [];
  // pul kiritish yaxlitlanmaydi: 100.005 rad (SUMMA_XONA), 100.01 aynan saqlanadi
  { const r1 = await yoz(bf, F, 'tolov', kf, '2026-03-01', '2026-03-20', 100.005); assert.equal(r1.ok, false); assert.equal(r1.code, 'SUMMA_XONA', JSON.stringify(r1));
    const r2 = await yoz(bf, F, 'tolov', kf, '2026-03-01', '2026-03-20', 100.01); assert.equal(r2.ok, true, JSON.stringify(r2));
    assert.equal((await one('select summa::text s from public.t2_bux_ish_haqi_hujjat where id=$1', [r2.id])).s, '100.01'); faol.push(r2.id); }
  for (let i = 0; i < 60; i++) {
    const t = ['tolov', 'avans', 'zachet', 'tolov'][Math.floor(rnd() * 4)];
    if (rnd() < 0.25 && faol.length) { const j = Math.floor(rnd() * faol.length); const x = await bekor(bf, F, faol[j]); if (x.ok) faol.splice(j, 1); }
    else { const x = await yoz(bf, F, t, kf, '2026-03-01', '2026-03-20', Math.round(rnd() * 30000) / 100); if (x.ok) faol.push(x.id); }
    const q = (await one(`select public._t2_bux_ish_haqi_qoldiq($1, id) as q from public.t2_hr_oylik where kompaniya_id=$1 and kadr_id=$2`, [F, kf])).q;
    assert.ok(Number(q) >= 0, `qoldiq manfiy bo'lmasin (qadam ${i})`);
    const av = (await one('select public._t2_bux_ish_haqi_avans_qoldiq($1,$2) as a', [F, kf])).a; assert.ok(Number(av) >= 0, 'avans qoldiq manfiy emas');
    const j = await one(`select coalesce(sum(case when p.dt_kod='6710' then p.summa else 0 end),0)::text as d from public.t2_bux_provodka p where p.kompaniya_id=$1 and p.manba_tur='ish_haqi_hujjat'`, [F]);
    const fh = await one(`select coalesce(sum(summa) filter (where tur in ('tolov','zachet','ushlanma') and holat='faol'),0)::text as d from public.t2_bux_ish_haqi_hujjat where kompaniya_id=$1`, [F]);
    assert.equal(cents(j.d), cents(fh.d), 'jurnal = faol hujjatlar');
  }
  await idempotent(F, bf, 'fuzz'); await invariantlar(F, bf, 'fuzz'); ok('tasodifiy 60 qadam: qoldiq/avans manfiy emas, jurnal = faol hujjatlar, Dt=Kt');
}

// 3.13 rollback / qayta qo'llash
const RB = (await sql(M + S11 + '.rollback.sql'));
await assert.rejects(db.exec(RB), /ROLLBACK_RAD/); await db.exec('rollback');
for (const t of ['zachet', 'ushlanma', 'tolov', 'avans']) {
  for (const x of await rows("select id::int, kompaniya_id::int k from public.t2_bux_ish_haqi_hujjat where holat='faol' and tur=$1 order by id desc", [t])) {
    const ak = (await one('select actor_id::int a from public.fx_azolik where kompaniya_id=$1 and rol=$2 limit 1', [x.k, 'bugalter'])).a;
    const rr = await bekor(ak, x.k, x.id); assert.equal(rr.ok, true, JSON.stringify(rr));
  }
}
await db.exec(RB);
assert.doesNotMatch((await one(BANK_DEF)).d, /BUX_ISH_HAQI_V1/);
assert.equal((await one(BANK_DEF)).d, BEFORE_DEF, 'rollback: P4 bank_qabul ta\'rifi aynan tiklandi');
assert.equal((await one(`select pg_get_functiondef('${TAKLIF}'::regprocedure) as d`)).d, BEFORE_TAKLIF, 'rollback: bank_taklif ta\'rifi aynan tiklandi');
assert.equal((await one(`select pg_get_functiondef('${SEED}'::regprocedure) as d`)).d, BEFORE_SEED, 'rollback: hisob seed ta\'rifi aynan tiklandi');
assert.equal((await one("select count(*)::int n from public.t2_bux_hisob where kod='4220' and kompaniya_id=$1", [KSEED])).n, 0, 'rollback: ishlatilmagan 4220 olib tashlandi');
assert.equal((await one("select bool_or('4220' = any(hisoblar)) as b from public.t2_bux_hisobot_qator where forma='balans' and kod='A5'")).b, false);
assert.equal((await one("select to_regclass('public.t2_bux_ish_haqi_hujjat') as t")).t, null);
await db.exec(await sql(M + S11 + '.sql')); assert.match((await one(BANK_DEF)).d, /BUX_ISH_HAQI_V1/);
ok('rollback: faol hujjat bo\'lsa rad; bekordan keyin jadval/funksiyalar ketadi, P4 ta\'rifi aynan tiklanadi, qayta qo\'llash ishlaydi');

console.log(`\nBUXGALTERIYA ISH HAQI PGLITE: ${nOk} blok OK`);
await db.close();
