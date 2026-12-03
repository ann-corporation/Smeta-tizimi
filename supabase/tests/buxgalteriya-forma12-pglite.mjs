// S10 (BUXGALTERIYA_YOL_XARITASI): Forma № 1 / № 2 (t2_bux_hisobot_v1 + t2_bux_hisobot_saqla_v1) pglite tekshiruvi; REAL t2_bux migratsiyalari + 20270204001700.
// OLD-vs-NEW: P2 dagi eski funksiya yonma-yon yuklanadi, summalar bir xil. Prod DB ga tegilmaydi. Qurilish F-2/F-3 bilan aloqasi yo'q.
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


// ---------------------------------------------------------------- 2. Migratsiyalar: haqiqiy 6 ta + eski hisobot funksiyasi nusxasi (OLD) + yangi 20270204001700 (NEW)
for (const f of FILES) await db.exec(await sql(M + f + '.sql'));
const p2 = await sql(M + '20261216210000_t2_buxgalteriya_p2.sql');
const oldFn = extract(p2, 'create or replace function public.t2_bux_hisobot_v1', 'end $$;').replace('public.t2_bux_hisobot_v1', 'public.t2_bux_hisobot_v1_old');
await db.exec(oldFn);
const NEWF = '20270204001700_t2_bux_hisobot_forma12_v1';
await db.exec(await sql(M + NEWF + '.sql')); await db.exec(await sql(M + NEWF + '.sql'));
ok('6 haqiqiy t2_bux migratsiyasi + 20270204001700 yuklandi (takror yurgizish zararsiz)');

// ---------------------------------------------------------------- 3. Fixture ma'lumot
const A = (await one(`insert into public.t2_kompaniya(nom, kod) values ('A','A') returning id::int`)).id;
const B = (await one(`insert into public.t2_kompaniya(nom, kod) values ('B','B') returning id::int`)).id;
const act = async (k, rol) => { const a = 1000 + k * 10 + (rol === 'bugalter' ? 1 : 2); await db.query('insert into public.fx_azolik values ($1,$2,$3)', [k, a, rol]); return a; };
const bugA = await act(A, 'bugalter'); const ptoA = await act(A, 'pto'); const bugB = await act(B, 'bugalter');
await call('t2_bux_boshlash_v1', bugA, A, op()); await call('t2_bux_boshlash_v1', bugB, B, op());
const q = (a, k, d, dt, kt, s) => call('t2_bux_qolda_provodka_v1', a, k, d, dt, kt, s, null, null, null, 'x', op());
for (const [d, dt, kt, s] of [['2026-01-10', '5010', '8310', 10000], ['2026-02-01', '1010', '6010', 3000.5], ['2026-02-15', '4010', '9010', 5000.25], ['2026-03-01', '9110', '2010', 0.01 + 1200], ['2026-03-02', '9420', '5010', 300]]) {
  assert.equal((await q(bugA, A, d, dt, kt, s)).ok, true, `${dt}/${kt}`);
}
assert.equal((await q(bugB, B, '2026-01-10', '5010', '8310', 777)).ok, true);

// ---------------------------------------------------------------- 4. OLD-vs-NEW ekvivalentlik (standart va o'z shakl)
const hamma = async (fn, k, a) => {
  const out = {};
  for (const [forma, dan] of [['balans', null], ['foyda_zarar', '2026-01-01'], ['foyda_zarar', '2026-03-01']]) out[`${forma}/${dan}`] = await call(fn, k, a, dan, '2026-12-31', forma);
  return out;
};
const strip = h => ({ ...h, qatorlar: h.qatorlar.map(({ tartib, jami_kodlar, ishora, ...x }) => x) });
const cmp = async label => {
  const o = await hamma('t2_bux_hisobot_v1_old', A, bugA); const n = await hamma('t2_bux_hisobot_v1', A, bugA);
  for (const key of Object.keys(o)) assert.deepEqual(strip(n[key]), o[key], `${label}: ${key} eski == yangi (qo'shimcha maydonlardan tashqari)`);
};
await cmp('standart');
const bal = await call('t2_bux_hisobot_v1', A, bugA, null, '2026-12-31', 'balans');
assert.equal(bal.forma, 'balans'); assert.equal(bal.oz_xarita, false);
const sum = kod => cents(bal.qatorlar.find(x => x.kod === kod).summa);
assert.equal(sum('A6'), cents(10000 - 300)); assert.equal(sum('A3'), cents(3000.5)); assert.equal(sum('A5'), cents(5000.25));
assert.equal(bal.xaritalanmagan.length, 0);
for (const x of bal.qatorlar) { assert.ok(Number.isInteger(x.tartib)); assert.ok(Array.isArray(x.jami_kodlar)); assert.ok([1, -1].includes(x.ishora)); }
assert.deepEqual(bal.qatorlar.find(x => x.kod === 'A_JAMI').jami_kodlar, ['A1', 'A2', 'A3', 'A4', 'A5', 'A6']);
assert.equal(cents(bal.tekshiruv), 0, 'Forma 1: aktiv = passiv');
ok('Forma № 1 standart: summalar, yangi maydonlar, aktiv=passiv; eski funksiya bilan bir xil');
const fz = await call('t2_bux_hisobot_v1', A, bugA, '2026-01-01', '2026-12-31', 'foyda_zarar');
assert.equal(fz.qatorlar.length, 8); assert.equal(cents(fz.qatorlar.find(x => x.kod === 'R1').summa), cents(5000.25));
ok('Forma № 2 standart: daromad 9010');

// ---------------------------------------------------------------- 5. Shakl tahriri (saqla) -> o'z shakl; yangi maydonlar qaytadan saqlanadi (round-trip); OLD-vs-NEW yana teng
const qrows = bal.qatorlar.map(x => ({ kod: x.kod, tartib: x.tartib, nom_uz: x.nom_uz, nom_ru: x.nom_ru, tur: x.tur, hisoblar: x.hisoblar, jami_kodlar: x.jami_kodlar, ishora: x.ishora }));
qrows.push({ kod: 'XX', tartib: 75, nom_uz: 'Qo\'shimcha', nom_ru: 'Доп', tur: 'hisob', hisoblar: ['9420'], jami_kodlar: [], ishora: 1 });
let s = await call('t2_bux_hisobot_saqla_v1', bugA, A, 'balans', qrows, op()); assert.equal(s.ok, true);
const bal2 = await call('t2_bux_hisobot_v1', A, bugA, null, '2026-12-31', 'balans');
assert.equal(bal2.oz_xarita, true); assert.equal(bal2.qatorlar.length, bal.qatorlar.length + 1);
for (const x of bal.qatorlar) { const y = bal2.qatorlar.find(z => z.kod === x.kod); assert.equal(cents(y.summa), cents(x.summa)); assert.deepEqual(y.jami_kodlar, x.jami_kodlar); assert.equal(y.ishora, x.ishora); }
await cmp('o\'z shakl');
ok('Shakl tahriri round-trip: o\'z shakl qo\'llanadi, eski/yangi funksiya teng');
// idempotent operation_id, ruxsat, tenant, validatsiya
const o1 = op(); const r1 = await call('t2_bux_hisobot_saqla_v1', bugA, A, 'foyda_zarar', [], o1); const r2 = await call('t2_bux_hisobot_saqla_v1', bugA, A, 'foyda_zarar', [], o1);
assert.deepEqual(r1, r2);
await fails(call('t2_bux_hisobot_saqla_v1', ptoA, A, 'balans', [], op()), '42501'); // pto: faqat o'qiydi
await fails(call('t2_bux_hisobot_saqla_v1', bugB, A, 'balans', [], op()), '42501'); // begona kompaniya
assert.equal((await call('t2_bux_hisobot_saqla_v1', bugA, A, 'balans', [{ kod: 'a b', tur: 'hisob' }], op())).code, 'QATOR_NOTOGRI');
assert.equal((await call('t2_bux_hisobot_saqla_v1', bugA, A, 'xx', [], op())).code, 'FORMA_NOTOGRI');
const bB = await call('t2_bux_hisobot_v1', B, bugB, null, '2026-12-31', 'balans'); assert.equal(bB.oz_xarita, false, 'B ning shakli A ning o\'zgarishidan ta\'sirlanmaydi');
assert.equal(cents(bB.qatorlar.find(x => x.kod === 'A6').summa), cents(777));
// standartga qaytish
await call('t2_bux_hisobot_saqla_v1', bugA, A, 'balans', [], op());
assert.equal((await call('t2_bux_hisobot_v1', A, bugA, null, '2026-12-31', 'balans')).oz_xarita, false);
ok('saqla: idempotent, pto rad, begona kompaniya rad, validatsiya, tenant izolyatsiyasi, standartga qaytish');

console.log(`\nbuxgalteriya-forma12-pglite: ${nOk} blok OK`);
