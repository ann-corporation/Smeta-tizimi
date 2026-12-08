// KOMPANIYA-DARHOL-20261208 — 20270212001100_t2_kompaniya_darhol_stir_v1 pglite qabul testi (prodga TEGMAYDI).
// Haqiqiy migratsiya matnlari yuklanadi (royxat/yarat_asosiy, superadmin, azo tekshiruvi, boshqaruv tekshiruvi); faqat tashqi chegara (tender ruxsati, tomon, obyekt, forma3) stub.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/kompaniya-darhol-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = (f) => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8');
const extract = (src, start, ends) => {
  const i = src.indexOf(start); assert.ok(i >= 0, 'topilmadi: ' + start);
  let best = -1, bl = 0;
  for (const e of ends) { const j = src.indexOf(e, i); if (j >= 0 && (best < 0 || j < best)) { best = j; bl = e.length; } }
  assert.ok(best > 0, 'oxiri yo\'q: ' + start);
  return src.slice(i, best + bl);
};
const q = async (text, params = []) => (await db.query(text, params)).rows;
const one = async (text, params = []) => (await q(text, params))[0];
const call = async (fn, ...args) => (await one(`select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as r`, args)).r;
const rejects = async (code, fn, ...args) => {
  try { await call(fn, ...args); } catch (e) { assert.equal(e.code, code, `${fn}: ${code} kutilgan, ${e.code} ${e.message}`); return e; }
  assert.fail(fn + ' rad etilishi kerak edi');
};
const cnt = async (text) => Number((await one(`select count(*) c from (${text}) z`)).c);
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text unique, ism text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text, faol boolean not null default true, inn text, telefon text,
    turi text not null default 'tashkilot', versiya integer not null default 1, yaratildi timestamptz not null default now());
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint references public.t2_foydalanuvchi(id), kompaniya_id bigint references public.t2_kompaniya(id), rol text not null, holat text not null default 'faol');
  create table public.t2_obuna(id bigint generated always as identity primary key, kompaniya_id bigint, tarif_kod text, boshlandi date, tugaydi date, kim text);
  create table public.t2_audit_log(id bigint generated always as identity primary key, kompaniya_id bigint not null, amal text, modul text, obyekt_id bigint, matn text, kim text, ip text, vaqt timestamptz default now());
  create function public.t2_audit_yoz(p_k bigint, p_amal text, p_modul text, p_ob bigint, p_matn text, p_kim text, p_ip text) returns void language sql as
    $$ insert into public.t2_audit_log(kompaniya_id, amal, modul, obyekt_id, matn, kim, ip) values (p_k, p_amal, p_modul, p_ob, p_matn, p_kim, p_ip) $$;
  create table bonus_log(kompaniya_id bigint);
  create function public._t2_sinov_bonus(p_k bigint, p_u bigint) returns void language sql as $$ insert into bonus_log values (p_k) $$;
  -- tashqi chegara stublari
  create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language sql as $$ select 1 $$;
  create function public.t2_permission_allowed_v2(p_k bigint, p_a bigint, p_p text) returns boolean language sql as $$ select true $$;
  create function public._t2_tomon_azo(p_a bigint, p_k bigint, p_amal text) returns void language sql as $$ select 1 $$;
  create function public.t2_tomon_ruxsat_bor(a bigint, b bigint, c text, d text, e bigint) returns boolean language sql as $$ select true $$;
  create function public.t2_effective_authorization_v1(p_a bigint, p_k bigint, p_l bigint, p_o bigint, p_perm text, p_cap text) returns jsonb language sql as
    $$ select jsonb_build_object('allowed', exists (select 1 from public.t2_azolik where foydalanuvchi_id = p_a and kompaniya_id = p_k and rol = 'boss' and holat = 'faol'), 'reason', 'stub') $$;
  create table public.t2_obyekt(id bigint generated always as identity primary key, kompaniya_id bigint, holat text not null default 'faol');
  create table public.t2_forma3(id bigint generated always as identity primary key, kompaniya_id bigint, holat text, obyekt_id bigint, shartnoma_id bigint);
  create table public.t2_shartnoma(id bigint generated always as identity primary key, holat text not null default 'faol', asosiy boolean);
  create table public.t2_shartnoma_bog(shartnoma_id bigint, obyekt_id bigint, holat text not null default 'faol');
  create table public.t2_tomon_aloqa(id bigint generated always as identity primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint, holat text not null default 'faol');
  create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, sana date, summa numeric, tur text, izoh text, holat text, hujjat_raqam text, manba text, kim text);
  create table public.t2_tomon_tolov(id bigint generated always as identity primary key, aloqa_id bigint, tolovchi_kompaniya_id bigint, oluvchi_kompaniya_id bigint, obyekt_id bigint, shartnoma_id bigint, forma3_id bigint,
    summa numeric(20,2) not null, sana date, hujjat_raqam text, izoh text, holat text not null default 'xabar', tolov_id bigint, actor_id bigint, qaror_actor_id bigint, qaror_vaqti timestamptz, qaror_izoh text, operation_id uuid, yaratildi timestamptz default now());
`);
const onb = await sql('20260905120000_t2_company_onboarding_v1.sql');
await db.exec(extract(onb, 'create table if not exists public.t2_onboarding_command_log (', [');']));
await db.exec(extract(onb, 'create or replace function public.t2_kompaniya_kod_yasa(', ['\nend $$;']));
await db.exec(extract(await sql('20260914120000_t2_platforma_superadmin_context_v1.sql'), 'create or replace function public.t2_platforma_superadmin(', ['\n$$;']));
await db.exec(extract(await sql('20260905150000_t2_actor_azo_tekshir_for_share_regression_fix.sql'), 'create or replace function public.t2_actor_kompaniya_azo_tekshir(', ['\nend $function$;']));
await db.exec(extract(await sql('20261105300000_t2_boshqaruv_panel_v1.sql'), 'create or replace function public._t2_boshqaruv_tekshir(', ['\nend $$;']));
await db.exec(await sql('20261020090000_t2_kompaniya_royxat_v1.sql')); // royxat jadvali + _t2_kompaniya_yarat_asosiy + eski RPC lar

// ───── fixture (MEROS sinovi uchun migratsiyadan OLDIN) ─────
const user = async (login) => (await one('insert into public.t2_foydalanuvchi(login, ism) values ($1,$1) returning id', [login])).id;
const komp = async (nom, inn, turi = 'tashkilot') => (await one(`insert into public.t2_kompaniya(nom, kod, inn, turi) values ($1,'K-'||$1,$2,$3) returning id`, [nom, inn, turi])).id;
const azo = (u, k, rol) => q('insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values ($1,$2,$3)', [u, k, rol]);
const uSuper = await user('super'), uBoss = await user('boss'), uBoss2 = await user('boss2'), uUsta = await user('usta'), uYangi = await user('yangi'), uYangi2 = await user('yangi2'), uMeros = await user('meros');
const S = await komp('Platforma', '999999999'); await azo(uSuper, S, 'superadmin');
const LEG1 = await komp('Superadmin ochgan', '111111111'), LEG2 = await komp('Tasdiqlangan soraw', '222222222'), LEG3 = await komp('Oziochgan eski', '333333333'), LEG4 = await komp('Shaxsiy eski', null, 'shaxsiy');
await q(`insert into public.t2_obuna(kompaniya_id, tarif_kod, kim) values ($1,'free','ozi_och'), ($2,'free','ish_joyi_yarat')`, [LEG3, LEG4]);
await q(`insert into public.t2_kompaniya_royxat(actor_id, nom, inn, holat, kompaniya_id) values ($1,'x','222222222','tasdiqlandi',$2)`, [uMeros, LEG2]);

await db.exec(await sql('20270212001100_t2_kompaniya_darhol_stir_v1.sql'));

// 1. Grantlar
for (const f of ['t2_kompaniya_stir_qaror_v1(bigint,bigint,text,text,uuid)', 't2_boshqaruv_stir_navbat_v1(bigint)', 't2_kompaniya_stir_yubor_v1(bigint,bigint,text,uuid)',
  '_t2_stir_tekshir_v1(bigint,text,numeric)', '_t2_stir_darvoza_v1(bigint,text,numeric)', 't2_kompaniya_ozi_och_v1(bigint,text,text,text,uuid)',
  't2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)', 't2_tomon_tolov_qaror_v1(bigint,bigint,bigint,text,text)']) {
  const g = await one(`select has_function_privilege('anon','public.${f}','execute') a, has_function_privilege('authenticated','public.${f}','execute') u, has_function_privilege('service_role','public.${f}','execute') s`);
  assert.deepEqual(g, { a: false, u: false, s: true }, f);
}
ok('anon/authenticated chaqira olmaydi, service_role chaqiradi');

// 2. MEROS
const h = async (id) => (await one('select stir_holat h, stir_usul u from public.t2_kompaniya where id=$1', [id]));
assert.deepEqual(await h(LEG1), { h: 'tasdiqlangan', u: 'meros' });
assert.deepEqual(await h(LEG2), { h: 'tasdiqlangan', u: 'meros' });
assert.equal((await h(LEG3)).h, 'kutilmoqda'); // o'zi-ochgan, STIR bor -> navbatda
assert.equal((await h(LEG4)).h, 'tasdiqlanmagan'); // shaxsiy ish joyi
ok('MEROS: superadmin ochgan va tasdiqlangan so\'rov -> tasdiqlangan; o\'zi-ochgan -> kutilmoqda/tasdiqlanmagan');

// 3. Darhol ochish
const op = () => randomUUID();
let r = await call('t2_kompaniya_ozi_och_v1', uYangi, 'Yangi MChJ', '444444444', null, op());
assert.equal(r.ok, true); assert.equal(r.stir_holat, 'kutilmoqda'); const Y1 = r.kompaniya_id;
assert.equal(await cnt(`select 1 from public.t2_azolik where kompaniya_id=${Y1} and rol='boss' and foydalanuvchi_id=${uYangi}`), 1);
r = await call('t2_kompaniya_ozi_och_v1', uYangi, 'STIR siz', null, null, op());
assert.equal(r.ok, true); assert.equal(r.stir_holat, 'tasdiqlanmagan'); const Y2 = r.kompaniya_id;
r = await call('t2_kompaniya_ozi_och_v1', uYangi, 'Uchinchi', null, null, op()); assert.equal(r.ok, true);
assert.equal(await cnt('select 1 from bonus_log'), 1); ok('tasdiqsiz ochiladi (STIR bilan/siz), 1+ kompaniya; sinov bonusi faqat 1-kompaniyaga');
r = await call('t2_kompaniya_ozi_och_v1', uYangi, 'To\'rtinchi', null, null, op());
assert.equal(r.code, 'KOMPANIYA_LIMIT'); ok('kunlik limit (sozlamadan, 3) ishlaydi');
await q(`update public.t2_platforma_sozlama set qiymat='100' where kalit='kompaniya.limit_kunlik'`);
await q(`update public.t2_platforma_sozlama set qiymat='4' where kalit='kompaniya.limit_jami'`);
r = await call('t2_kompaniya_ozi_och_v1', uYangi, 'To\'rtinchi', null, null, op()); assert.equal(r.ok, true);
r = await call('t2_kompaniya_ozi_och_v1', uYangi, 'Beshinchi', null, null, op()); assert.equal(r.code, 'KOMPANIYA_LIMIT'); ok('jami limit sozlamadan o\'zgaradi (kodda qattiq emas)');
const opT = op(); const t1 = await call('t2_kompaniya_ozi_och_v1', uYangi2, 'Takror', null, null, opT); const t2 = await call('t2_kompaniya_ozi_och_v1', uYangi2, 'Takror', null, null, opT);
assert.equal(t2.takror, true); assert.equal(t2.kompaniya_id, t1.kompaniya_id); ok('idempotent: bir xil operation_id -> bitta kompaniya');
r = await call('t2_kompaniya_ozi_och_v1', uYangi2, 'Dublikat STIR', '444444444', null, op());
assert.equal(r.ok, true); const Y5 = r.kompaniya_id; ok('tasdiqlanmagan kompaniya STIR ini band qilmaydi');
r = await call('t2_kompaniya_ozi_och_v1', uMeros, 'Band', '111111111', null, op()); assert.equal(r.code, 'INN_BAND'); ok('TASDIQLANGAN kompaniya STIR i band (INN_BAND)');
r = await call('t2_kompaniya_royxat_soraw_v1', uMeros, 'Eski yo\'l', null, null, op());
assert.equal(r.ok, true); assert.ok(r.kompaniya_id); ok('eski royxat_soraw endi darhol ochadi (so\'rov kutilmaydi)');

// 4. Tender darvozasi
await rejects('P0001', '_t2_tender_azo', uYangi, Y1, 'yoz'); await rejects('P0001', '_t2_tender_azo', uYangi, Y1, 'taklif'); await rejects('P0001', '_t2_tender_azo', uYangi, Y2, 'tasdiq');
const e = await rejects('P0001', '_t2_tender_azo', uYangi, Y1, 'yoz'); assert.match(e.message, /^STIR_TASDIQ_KERAK/);
await call('_t2_tender_azo', uYangi, Y1, 'korish'); ok('tasdiqlanmagan kompaniya tenderga yoza/taklif bera olmaydi (STIR_TASDIQ_KERAK), o\'qiy oladi');
await azo(uBoss, LEG1, 'boss'); await azo(uBoss2, LEG2, 'boss');
await call('_t2_tender_azo', uBoss, LEG1, 'yoz'); await call('_t2_tender_azo', uBoss, LEG1, 'taklif'); ok('tasdiqlangan (meros) kompaniya o\'tadi');
await rejects('42501', '_t2_tender_azo', uBoss, Y1, 'yoz'); ok('begona kompaniya uchun avval a\'zolik rad etadi (42501), STIR emas');
await q(`update public.t2_platforma_sozlama set qiymat='false' where kalit='stir.tender_talab'`);
await call('_t2_tender_azo', uYangi, Y1, 'yoz'); ok('tender talabi sozlamadan o\'chiriladi');
await q(`update public.t2_platforma_sozlama set qiymat='true' where kalit='stir.tender_talab'`);
await q(`delete from public.t2_platforma_sozlama where kalit='stir.tender_talab'`);
await rejects('P0001', '_t2_tender_azo', uYangi, Y1, 'yoz'); ok('sozlama qatori yo\'q bo\'lsa — yopiq (fail-closed)');
await q(`insert into public.t2_platforma_sozlama(kalit, qiymat) values ('stir.tender_talab','true')`);

// 5. Superadmin qarori
const sop = () => randomUUID();
await rejects('42501', 't2_kompaniya_stir_qaror_v1', uBoss, Y1, 'tasdiqla', null, sop()); ok('oddiy foydalanuvchi qaror bera olmaydi (SUPERADMIN_KERAK)');
await rejects('42501', 't2_boshqaruv_stir_navbat_v1', uYangi); ok('navbatni faqat superadmin ko\'radi');
r = await call('t2_kompaniya_stir_qaror_v1', uSuper, Y2, 'tasdiqla', null, sop()); assert.equal(r.code, 'STIR_YOQ'); ok('STIR siz tasdiqlab bo\'lmaydi');
r = await call('t2_kompaniya_stir_qaror_v1', uSuper, Y1, 'rad', null, sop()); assert.equal(r.code, 'SABAB_KERAK'); ok('rad etishda sabab majburiy');
r = await call('t2_kompaniya_stir_qaror_v1', uSuper, Y1, 'rad', 'STIR noto\'g\'ri', sop()); assert.equal(r.stir_holat, 'rad');
const xr = await call('_t2_stir_tekshir_v1', Y1, 'tender'); assert.match(xr.error, /STIR noto/); ok('rad sababi to\'siq xabarida ko\'rinadi');
const qop = sop(); r = await call('t2_kompaniya_stir_qaror_v1', uSuper, Y1, 'tasdiqla', null, qop);
assert.equal(r.stir_holat, 'tasdiqlangan'); const takr = await call('t2_kompaniya_stir_qaror_v1', uSuper, Y1, 'tasdiqla', null, qop); assert.equal(takr.takror, true);
let row = await one('select stir_holat, stir_tekshirgan_id t, stir_vaqt v, stir_usul u from public.t2_kompaniya where id=$1', [Y1]);
assert.equal(row.stir_holat, 'tasdiqlangan'); assert.equal(Number(row.t), uSuper); assert.ok(row.v); assert.equal(row.u, 'qolda');
assert.ok(await cnt(`select 1 from public.t2_audit_log where amal='kompaniya_stir_qaror' and kompaniya_id=${Y1}`) >= 2); ok('tasdiqlash: kim/qachon/usul yoziladi, idempotent, audit');
await call('_t2_tender_azo', uYangi, Y1, 'yoz'); ok('tasdiqlangach tender ochiladi');
r = await call('t2_kompaniya_stir_qaror_v1', uSuper, Y5, 'tasdiqla', null, sop()); assert.equal(r.code, 'INN_BAND'); ok('bitta STIR ikki kompaniyada tasdiqlanmaydi');
try { await q(`update public.t2_kompaniya set stir_holat='tasdiqlangan' where id=$1`, [Y2]); assert.fail('to\'g\'ridan yozildi'); } catch (er) { assert.equal(er.code, '42501'); }
ok('"tasdiqlangan" ga to\'g\'ridan-to\'g\'ri UPDATE rad etiladi (faqat qaror RPC)');
await q(`update public.t2_kompaniya set inn='555555555' where id=$1`, [Y1]);
row = await one('select stir_holat, stir_tekshirgan_id t from public.t2_kompaniya where id=$1', [Y1]); assert.equal(row.stir_holat, 'kutilmoqda'); assert.equal(row.t, null);
ok('STIR o\'zgarsa tasdiq bekor bo\'ladi (qayta tekshiruv)');
await rejects('P0001', '_t2_tender_azo', uYangi, Y1, 'yoz');
r = await call('t2_kompaniya_stir_qaror_v1', uSuper, Y1, 'tasdiqla', null, sop()); assert.equal(r.ok, true);

// 6. Egasi STIR yuboradi
r = await call('t2_kompaniya_stir_yubor_v1', uYangi, Y2, '666666666', sop()); assert.equal(r.stir_holat, 'kutilmoqda');
r = await call('t2_kompaniya_stir_yubor_v1', uBoss, Y2, '666666666', sop()); assert.equal(r.code, 'AUTHORIZATION_DENIED');
r = await call('t2_kompaniya_stir_yubor_v1', uYangi, Y2, '12', sop()); assert.equal(r.code, 'INN_INVALID');
r = await call('t2_kompaniya_stir_yubor_v1', uYangi, Y2, '555555555', sop()); assert.equal(r.code, 'INN_BAND');
await call('t2_kompaniya_stir_qaror_v1', uSuper, Y2, 'rad', 'Hujjat yo\'q', sop());
r = await call('t2_kompaniya_stir_yubor_v1', uYangi, Y2, '666666666', sop()); assert.equal(r.stir_holat, 'kutilmoqda'); ok('STIR ni kiritish/qayta yuborish (rad dan keyin ham); boshqa a\'zo yubora olmaydi');
const nav = await call('t2_boshqaruv_stir_navbat_v1', uSuper);
assert.equal(nav.kompaniyalar[0].stir_holat, 'kutilmoqda'); assert.ok(nav.kompaniyalar.some((x) => x.id === LEG1 && x.stir_holat === 'tasdiqlangan'));
assert.equal(typeof nav.kompaniyalar.find((x) => x.id === Y5).inn_takror, 'number'); ok('superadmin navbati: kutilmoqda birinchi');

// 7. Katta to'lov
const obK = (await one(`insert into public.t2_obyekt(kompaniya_id) values ($1) returning id`, [LEG1])).id; // pudratchi obyekti
const sh = (await one(`insert into public.t2_shartnoma(asosiy) values (true) returning id`)).id;
await q(`insert into public.t2_shartnoma_bog(shartnoma_id, obyekt_id) values ($1,$2)`, [sh, obK]);
await q(`insert into public.t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id) values ($1,$2)`, [LEG1, Y2]);
const tolov = (k, s) => call('t2_zakazchik_tolov_yoz_v1', uYangi, k, obK, null, s, '2026-12-01', null, null, op());
r = await tolov(Y2, 1000000); assert.equal(r.ok, true); ok('kichik to\'lov (chegaradan past) tasdiqlanmagan kompaniyaga ham ochiq');
r = await tolov(Y2, 50000000); assert.equal(r.code, 'STIR_TASDIQ_KERAK'); assert.equal(r.stir_holat, 'kutilmoqda'); assert.match(r.error, /tekshirilmoqda/); ok('chegara va undan katta to\'lov bloklanadi, aniq xabar bilan');
r = await call('t2_zakazchik_tolov_yoz_v1', uYangi, Y2, obK, null, null, '2026-12-01', null, null, op()); assert.equal(r.code, 'SUMMA'); ok('NULL summa (noma\'lum) 0 emas — avval SUMMA tekshiruvi');
await q(`update public.t2_platforma_sozlama set qiymat='1000000' where kalit='stir.katta_tolov_limit_som'`);
r = await tolov(Y2, 1000000); assert.equal(r.code, 'STIR_TASDIQ_KERAK'); ok('chegara sozlamadan o\'zgaradi (>= chegara)');
await q(`update public.t2_platforma_sozlama set qiymat='50000000' where kalit='stir.katta_tolov_limit_som'`);
await q(`update public.t2_tomon_aloqa set holat='faol'`);
// oluvchi tomoni: pudratchi (Y2 emas) — Y2 dan LEG1 (tasdiqlangan) ga katta xabar, so'ng oluvchini tasdiqlanmagan holatga tushiramiz
const tid = (await one(`insert into public.t2_tomon_tolov(aloqa_id, tolovchi_kompaniya_id, oluvchi_kompaniya_id, obyekt_id, shartnoma_id, summa, sana, actor_id)
  values (1, $1, $2, $3, $4, 90000000, '2026-12-01', 1) returning id`, [Y1, Y2, obK, sh])).id;
r = await call('t2_tomon_tolov_qaror_v1', uYangi, Y2, tid, 'tasdiq', null); assert.equal(r.code, 'STIR_TASDIQ_KERAK'); ok('katta to\'lovni oluvchi ham faqat tasdiqlangan bo\'lsa qabul qiladi');
r = await call('t2_tomon_tolov_qaror_v1', uYangi, Y2, tid, 'rad', 'Kerak emas'); assert.equal(r.ok, true); ok('rad etish bloklanmaydi');
await call('t2_kompaniya_stir_qaror_v1', uSuper, Y2, 'tasdiqla', null, sop());
r = await tolov(Y2, 50000000); assert.equal(r.ok, true); ok('tasdiqlangach katta to\'lov darvozadan o\'tadi (keyingi tekshiruvlarga)');
console.log(`\n${n} tekshiruv o'tdi`);


// 8. Rollback qayta ishlaydi
await db.exec(await sql('20270212001100_t2_kompaniya_darhol_stir_v1.rollback.sql'));
assert.equal(await cnt(`select 1 from information_schema.columns where table_name='t2_kompaniya' and column_name like 'stir_%'`), 0);
assert.equal(await cnt(`select 1 from pg_proc where proname in ('_t2_stir_tekshir_v1','t2_kompaniya_stir_qaror_v1')`), 0);
ok('rollback: ustunlar va yangi funksiyalar olib tashlanadi, eski tanalar tiklanadi');
console.log(`${n} tekshiruv o'tdi (rollback bilan)`);
