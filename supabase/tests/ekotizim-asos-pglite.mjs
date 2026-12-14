// EKOTIZIM-ASOS-20261214 вЂ” 20270212004400..004700 (tomon qidiruvi + hamkor so'rovi, shaxsiy stol, obyekt umumiy maydon, primitiv reestri) pglite qabul testi.
// Prodga TEGMAYDI. HAQIQIY matnlar yuklanadi: #943 qidiruv/maxfiylik (t2_suhbat_*), tomon handshake (javob/aloqalar), F7 bitim yordamchilari (_t2_bitim_*), tomon katalog view;
// faqat tashqi chegara (login qidiruvi, limit, obyekt doirasi, capability, superadmin, shaxsiy ta'minlash) stub.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/ekotizim-asos-pglite.mjs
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
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec(`
  set check_function_bodies = off;
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text unique, ism text, username text, telefon_e164 text, avatar_rang text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text, faol boolean not null default true, inn text, telefon text,
    turi text not null default 'tashkilot', ochiq_profil boolean, stir_holat text not null default 'tasdiqlanmagan', shaxsiy_egasi_id bigint, versiya integer not null default 1);
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint references public.t2_foydalanuvchi(id), kompaniya_id bigint references public.t2_kompaniya(id), rol text not null default 'boss', holat text not null default 'faol');
  create table public.t2_yonalish(kalit text primary key, nom text not null, nom_ru text not null, guruh text not null, qollanish text[] not null default '{shaxs,tashkilot,munosabat}', tartib integer not null default 0, faol boolean not null default true);
  create table public.t2_kompaniya_faoliyat(kompaniya_id bigint not null, yonalish text not null, hudud text, izoh text, holat text not null default 'faol');
  create table public.t2_shaxs_yonalish(foydalanuvchi_id bigint not null, yonalish text not null, hudud text, tajriba_yil smallint, ochiq boolean not null default false, holat text not null default 'faol');
  create table public.t2_mutaxassis_profil(foydalanuvchi_id bigint primary key, ochiq boolean not null default false, kasb text, hudud text, tajriba_yil integer, haqida text);
  create table public.t2_baho(id bigint generated always as identity primary key, baholangan_kompaniya_id bigint, ball integer);
  create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, tur text, hudud text, manzil text, holat text default 'faol', kompaniya_id bigint, loyiha_id bigint, yakuniy_qabul_sana date);
  create table public.t2_obyekt_foydalanuvchi_ruxsat(obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_audit_log(id bigint generated always as identity primary key, kompaniya_id bigint, amal text);
  create function public.t2_audit_yoz(p_k bigint, p_amal text, p_modul text, p_ob bigint, p_matn text, p_kim text, p_ip text) returns void language sql as $$ insert into public.t2_audit_log(kompaniya_id, amal) values (p_k, p_amal) $$;
  create function public._t2_actor_faol_v1(p_a bigint) returns boolean language sql stable as $$ select exists (select 1 from public.t2_foydalanuvchi where id = p_a and holat = 'faol') $$;
  create function public._t2_azo_kompaniyadosh_v1(p_a bigint, p_b bigint) returns boolean language sql stable as
    $$ select exists (select 1 from public.t2_azolik x join public.t2_azolik y on y.kompaniya_id = x.kompaniya_id and y.holat = 'faol' where x.foydalanuvchi_id = p_a and y.foydalanuvchi_id = p_b and x.holat = 'faol') $$;
  create function public._t2_kirish_limit_v1(p_k text, p_s text, p_i interval, p_m integer) returns boolean language sql as $$ select true $$;
  -- login qidiruvi (tashqi chegara): '@username' yoki telefon aniq mos kelsa
  create function public._t2_foydalanuvchi_qidir_ichki_v1(p_actor_id bigint, p_qiymat text, out o_tur text, out o_id bigint) language plpgsql stable as $$
    begin
      select 'username', id into o_tur, o_id from public.t2_foydalanuvchi where username = lower(regexp_replace(p_qiymat, '^@', '')) and p_qiymat like '@%' limit 1;
      if o_id is null then select 'telefon', id into o_tur, o_id from public.t2_foydalanuvchi where telefon_e164 = p_qiymat limit 1; end if;
    end $$;
  create function public._t2_obyekt_doira_ok(p_a bigint, p_k bigint, p_o bigint) returns boolean language sql as $$ select true $$;
  create function public.t2_platforma_superadmin(p_a bigint) returns boolean language sql as $$ select p_a = 1 $$;
  create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language plpgsql as
    $$ begin if not exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and holat = 'faol') then raise exception 'RUXSAT' using errcode = '42501'; end if; end $$;
  create table public.t2_tomon_grant(id bigint generated always as identity primary key, aloqa_id bigint, holat text, beruvchi_kompaniya_id bigint, oluvchi_kompaniya_id bigint, obyekt_id bigint, loyiha_id bigint, shartnoma_id bigint, resurs text);
  create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, aloqa_id bigint, holat text, qabul_qiluvchi_kompaniya_id bigint, taqdim_etuvchi_kompaniya_id bigint, resurs text);
  create table public.t2_tomon_murojaat(id bigint generated always as identity primary key, aloqa_id bigint, beruvchi_kompaniya_id bigint, sarlavha text, holat text);
  create table public.t2_tomon_vakolat(id bigint generated always as identity primary key, aloqa_id bigint, beruvchi_kompaniya_id bigint, vakil_kompaniya_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_tomon_hodisa(id bigint generated always as identity primary key, aloqa_id bigint, taqdim_id bigint, kompaniya_id bigint, actor_id bigint, tur text, matn text, meta jsonb);
  create function public._t2_tomon_hodisa_yoz(p_aloqa_id bigint, p_taqdim_id bigint, p_kompaniya_id bigint, p_actor_id bigint, p_tur text, p_matn text, p_meta jsonb default '{}'::jsonb) returns void language sql as
    $$ insert into public.t2_tomon_hodisa(aloqa_id, taqdim_id, kompaniya_id, actor_id, tur, matn, meta) values (p_aloqa_id, p_taqdim_id, p_kompaniya_id, p_actor_id, p_tur, p_matn, p_meta) $$;
  create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, nom text, holat text default 'faol');
  create table public.t2_shartnoma_bog(id bigint generated always as identity primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_buyurtma(id bigint generated always as identity primary key, obyekt_id bigint);
  create table public.t2_lab_sinov_sorov(id bigint generated always as identity primary key, murojaat_id bigint, obyekt_id bigint);
  create table public.t2_document_registry(id bigint generated always as identity primary key, kompaniya_id bigint, original_filename text, status text);
  create table public.t2_topshiriq(id bigint generated always as identity primary key, kompaniya_id bigint, sarlavha text, holat text);
  -- shaxsiy stol chegarasi (modul/taklif/capability) stub
  create table public.t2_capability(kod text primary key, turi text);
  insert into public.t2_capability values ('module.narx', 'module'), ('module.erp', 'module'), ('x.boshqa', 'capability');
  create function public.t2_kompaniya_taklif_royxat_v1(p_a bigint) returns jsonb language sql as $$ select jsonb_build_object('ok', true, 'royxat', '[{"id":1,"kompaniya_nom":"Taklif MChJ"}]'::jsonb) $$;
  create function public.t2_modul_holat_v1(p_k bigint, p_a bigint) returns jsonb language sql as $$ select jsonb_build_object('ok', true, 'modullar', '[{"kod":"module.narx","holat":"on"}]'::jsonb) $$;
  create function public.t2_capability_effective_v1(p_kod text, p_k bigint, p_p bigint) returns jsonb language sql as $$ select jsonb_build_object('holat', 'on', 'versiya', 3) $$;
  create table public.t2_override_log(kod text, kompaniya_id bigint, holat text, versiya integer);
  create function public.t2_capability_override_set_v1(p_a bigint, p_kod text, p_scope text, p_sid bigint, p_h text, p_s text, p_ev integer, p_op uuid) returns jsonb language plpgsql as
    $$ begin insert into public.t2_override_log values (p_kod, p_sid, p_h, p_ev); return jsonb_build_object('ok', true); end $$;
  -- shaxsiy ta'minlash chegarasi: haqiqiy funksiya kompaniya/azolik yaratadi; shu yerda shu ikki jadvalga yozadigan stub
  create function public.t2_kompaniya_shaxsiy_ta_minla_v1(p_actor_id bigint, p_op uuid default null, p_bonus boolean default true) returns jsonb language plpgsql as
    $$ declare v bigint; begin
         select id into v from public.t2_kompaniya where shaxsiy_egasi_id = p_actor_id; if v is not null then return jsonb_build_object('ok', true, 'kompaniya_id', v, 'yangi', false); end if;
         insert into public.t2_kompaniya(nom, turi, shaxsiy_egasi_id) values ('Shaxsiy ' || p_actor_id, 'shaxsiy', p_actor_id) returning id into v;
         insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id) values (p_actor_id, v);
         return jsonb_build_object('ok', true, 'kompaniya_id', v, 'yangi', true); end $$;
`);
// HAQIQIY: #943 maxfiylik + qidiruv, tomon handshake, F7 bitim
const suhbat = await sql('20270212000100_t2_suhbat_hamroh_hamma_v1.sql');
await db.exec(`create table public.t2_suhbat_sozlama(foydalanuvchi_id bigint primary key, s jsonb not null default '{}'::jsonb, yangilandi timestamptz default now());
  create table public.t2_suhbat_blok(egasi_id bigint not null, blok_id bigint not null, primary key (egasi_id, blok_id));
  create table public.t2_suhbat_kontakt(egasi_id bigint not null, kontakt_id bigint not null, primary key (egasi_id, kontakt_id));`);
for (const [s, e] of [['create or replace function public._t2_suhbat_blok_v1(', '$f$;'], ['create or replace function public._t2_suhbat_kontakt_v1(', '$f$;'],
  ['create or replace function public._t2_suhbat_qoida_v1(', 'end $f$;'], ['create or replace function public.t2_suhbat_odam_qidir_v1(', 'end $f$;']]) {
  await db.exec(extract(suhbat, s, [e]));
}
const tomon = await sql('20261106200000_t2_tomon_aloqa_v1.sql');
await db.exec(extract(await sql('20260905150000_t2_actor_azo_tekshir_for_share_regression_fix.sql'), 'create or replace function public.t2_actor_kompaniya_azo_tekshir(', ['\nend $function$;']));
await db.exec(extract(tomon, 'create table if not exists public.t2_tomon_aloqa (', ['\n);']));
await db.exec(extract(tomon, 'create unique index if not exists t2_tomon_aloqa_juft_uq', [';']));
await db.exec(extract(tomon, 'create or replace function public._t2_tomon_rol_ok(', ['\n$$;']));
await db.exec(extract(tomon, 'create or replace function public._t2_tomon_azo(', ['\n$$;', 'end $$;']));
await db.exec(extract(tomon, 'create or replace function public._t2_tomon_qarshi(', ['\n$$;']));
await db.exec(extract(tomon, 'create or replace function public.t2_tomon_javob_v1(', ['\nend $$;']));
await db.exec(extract(tomon, 'create or replace function public.t2_tomon_aloqalar_v1(', ['\nend $$;', '\n$$;']));
const bitim = await sql('20270212001900_t2_bitim_reestr_v1.sql');
const b0 = bitim.indexOf('create table if not exists public.t2_bitim_turi ('); const b1 = bitim.indexOf('-- в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ 3.');
await db.exec(bitim.slice(b0, b1));
for (const [s, e] of [['create or replace function public._t2_bitim_sinovmi_v1(', '$$;'], ['create or replace function public._t2_bitim_obyektlar_v1(', '$$;'], ['create or replace function public._t2_bitim_nom_v1(', '$$;'],
  ['create or replace function public._t2_bitim_vakillar_v1(', '$$;'], ['create or replace function public._t2_bitim_korish_v1(', 'end $$;'], ['create or replace function public._t2_bitim_nomzod_idlar_v1(', '$$;']]) {
  await db.exec(extract(bitim, s, [e]));
}
await db.exec(`create table public.t2_obyekt_pasport_dummy(x int);`);
// katalog migratsiyasidan faqat ochiq profil view + yozish_id (haqiqiy)
const kat = await sql('20270212001200_t2_tomon_katalog_v1.sql');
await db.exec(extract(kat, 'create or replace view public.t2_tomon_ochiq_profil_v', [';']));
await db.exec(extract(kat, 'create or replace function public._t2_tomon_yozish_id_v1(', ['$$;']));

// ---------- fixture ----------
const user = async (login, o = {}) => (await one('insert into public.t2_foydalanuvchi(login, ism, username, telefon_e164) values ($1,$2,$3,$4) returning id', [login, o.ism ?? 'Ism ' + login, o.username ?? null, o.tel ?? null])).id;
const komp = async (nom, turi = 'tashkilot', o = {}) => (await one(
  `insert into public.t2_kompaniya(nom, kod, turi, ochiq_profil, stir_holat, shaxsiy_egasi_id, inn) values ($1,'K-'||$1,$2,$3,'tasdiqlanmagan',$4,$5) returning id`, [nom, turi, o.ochiq ?? null, o.egasi ?? null, o.inn ?? null])).id;
const azo = (u, k, rol = 'boss') => q('insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values ($1,$2,$3)', [u, k, rol]);
const sozlama = (u, s) => q('insert into public.t2_suhbat_sozlama(foydalanuvchi_id, s) values ($1,$2)', [u, JSON.stringify(s)]);

const SUPER = await user('super'); // id=1
const uA = await user('a', { ism: 'Anvar Aktor' });
const uB = await user('b', { ism: 'Bobur Ochiq', username: 'bobur', tel: '+998901111111' });
const uC = await user('c', { ism: 'Cara Yopiq', username: 'cara', tel: '+998902222222' });
const uD = await user('d', { ism: 'Dilnoza Kontakt', username: 'dilnoza' });
const uE = await user('e', { ism: 'Eva Begona', username: 'eva' });
const uF = await user('f', { ism: 'Farhod Kompaniyasiz' });
const PA = await komp('A shaxsiy', 'shaxsiy', { egasi: uA }); await azo(uA, PA);
const PB = await komp('B shaxsiy', 'shaxsiy', { egasi: uB }); await azo(uB, PB);
const PC = await komp('C shaxsiy', 'shaxsiy', { egasi: uC }); await azo(uC, PC);
const PD = await komp('D shaxsiy', 'shaxsiy', { egasi: uD }); await azo(uD, PD);
const PE = await komp('E shaxsiy', 'shaxsiy', { egasi: uE }); await azo(uE, PE);
const K1 = await komp('Navoiy Qurilish', 'tashkilot', { ochiq: true, inn: '111111111' }); await azo(uA, K1);
const K2 = await komp('Sub Pudrat MChJ', 'tashkilot', { ochiq: true, inn: '222222222' }); await azo(uB, K2);
const K3 = await komp('Yopiq Firma', 'tashkilot', { ochiq: false, inn: '333333333' }); await azo(uE, K3);
await sozlama(uC, { yozish: { m: 'hech' } });                         // C: hech kim yoza olmaydi
await q('insert into public.t2_suhbat_kontakt(egasi_id, kontakt_id) values ($1,$2)', [uA, uD]);   // D вЂ” A ning saqlangan kontakti
const MP = await komp('Mutaxassis', 'shaxsiy', {}); // shaxsiy_egasi_id yo'q вЂ” tushmasin

await db.exec(await sql('20270212004400_t2_tomon_qidir_hamkor_v1.sql'));
await db.exec(await sql('20270212004500_t2_ish_joyi_shaxsiy_stol_v1.sql'));
await db.exec(await sql('20270212004600_t2_bitim_obyektlarim_v1.sql'));
await db.exec(await sql('20270212004700_t2_primitiv_reestr_v1.sql'));

// 1. Grantlar
for (const f of ['t2_tomon_qidir_v1(bigint,bigint,text,integer,bigint[])', 't2_tomon_hamkor_surash_v1(bigint,bigint,bigint,text,uuid,boolean)', 't2_ish_joyi_shaxsiy_stol_v1(bigint)',
  't2_ish_joyi_shaxsiy_modul_v1(bigint,text,text,uuid)', 't2_bitim_obyektlarim_v1(bigint,boolean)', 't2_primitiv_hisob_v1(bigint)', 't2_primitiv_backfill_v1(bigint,boolean,uuid)']) {
  const r = await one(`select has_function_privilege('anon','public.${f}','execute') a, has_function_privilege('authenticated','public.${f}','execute') u, has_function_privilege('service_role','public.${f}','execute') s`);
  assert.deepEqual([r.a, r.u, r.s], [false, false, true], f);
}
const vg = await one(`select has_table_privilege('anon','public.t2_primitiv_v','select') a, has_table_privilege('authenticated','public.t2_primitiv_v','select') u, has_table_privilege('service_role','public.t2_primitiv_v','select') s`);
assert.deepEqual([vg.a, vg.u, vg.s], [false, false, true]);
ok('grantlar: faqat service_role');

// 2. Qidiruv вЂ” #943 qoidasi
const qidir = (actor, kid, soz, chat = []) => call('t2_tomon_qidir_v1', actor, kid, soz, 20, chat);
const odamIdlar = (r) => r.odamlar.map((x) => Number(x.id));
let r = await qidir(uA, PA, '@bobur');
assert.equal(r.ok, true); assert.deepEqual(odamIdlar(r), [uB]); assert.equal(Number(r.odamlar[0].kompaniya_id), PB);
assert.equal(r.odamlar[0].aloqa_holat, null);
r = await qidir(uA, PA, '+998901111111'); assert.deepEqual(odamIdlar(r), [uB], 'telefon bilan global topiladi');
r = await qidir(uA, PA, 'Bobur'); assert.deepEqual(odamIdlar(r), [], 'ism bilan GLOBAL qidiruv yo\'q (yopiq: begona odam)');
r = await qidir(uA, PA, 'Dilnoza'); assert.deepEqual(odamIdlar(r), [uD], 'ism bilan вЂ” faqat mening kontaktim');
r = await qidir(uA, PA, 'Eva'); assert.deepEqual(odamIdlar(r), [], 'begona ism');
r = await qidir(uA, PA, 'Eva', [uE]); assert.deepEqual(odamIdlar(r), [uE], 'chatimdagi odam ism bilan topiladi');
r = await qidir(uA, PA, '@eva'); assert.deepEqual(odamIdlar(r), [uE]);
await q(`insert into public.t2_suhbat_blok(egasi_id, blok_id) values ($1,$2)`, [uE, uA]);
r = await qidir(uA, PA, '@eva'); assert.deepEqual(odamIdlar(r), [], 'blok qilgan odam topilmaydi');
ok('odam qidiruvi: global faqat @username/telefon; ism faqat kontakt/chat; blok');
const matn = JSON.stringify(await qidir(uA, PA, '@bobur'));
assert.ok(!/998901111111|email|inn|stir_raqam/i.test(matn), 'telefon/email/INN natijada yo\'q');
r = await qidir(uA, PA, 'Navoiy');
assert.deepEqual(r.tashkilotlar.map((x) => Number(x.kompaniya_id)), [], 'oz tashkilotim ro\'yxatda chiqmaydi');
r = await qidir(uB, PB, 'Navoiy'); assert.deepEqual(r.tashkilotlar.map((x) => Number(x.kompaniya_id)), [K1], 'ochiq tashkilot nomi bilan');
r = await qidir(uB, PB, '111111111'); assert.deepEqual(r.tashkilotlar.map((x) => Number(x.kompaniya_id)), [K1], 'STIR aniq');
r = await qidir(uB, PB, 'Yopiq Firma'); assert.deepEqual(r.tashkilotlar, [], 'yopiq profil topilmaydi');
r = await qidir(uB, PB, '@navoiy'); assert.deepEqual(r.tashkilotlar, [], '@ bilan tashkilot qidirilmaydi');
assert.equal((await qidir(uA, PA, 'ab')).code, 'SOZ_QISQA');
await rejects('42501', 't2_tomon_qidir_v1', uA, PB, 'test', 20, []);
ok('tashkilot qidiruvi: nom/STIR faqat ochiq profil; telefon/INN qaytmaydi; azo emas rad');

// 3. Hamkor so'rovi -> qabul -> ikkala tomonda
const surash = (actor, men, qabul, op = randomUUID(), belgi = true) => call('t2_tomon_hamkor_surash_v1', actor, men, qabul, 'Salom', op, belgi);
const op = randomUUID();
const s1 = await surash(uA, PA, PB, op);
assert.equal(s1.ok, true); assert.equal(s1.holat, 'taklif');
assert.equal((await surash(uA, PA, PB, op)).qayta, true, 'idempotent');
assert.equal((await surash(uA, PA, PB)).code, 'ALLAQACHON');
assert.equal((await surash(uB, PB, PA)).code, 'QARSHI_TAKLIF_BOR');
assert.equal((await surash(uA, PA, PC)).code, 'TOPILMADI', 'yozish sozlamasi hech вЂ” sababi bildirilmaydi');
assert.equal((await surash(uA, PA, PA)).code, 'OZI');
assert.equal((await surash(uA, PA, PE)).code, 'TOPILMADI', 'blok');
assert.equal((await surash(uA, PA, K3)).code, 'TOPILMADI', 'yopiq tashkilot == mavjud emas');
assert.equal((await surash(uA, PA, 987654)).code, 'TOPILMADI', 'yo\'q id — yopiq profil bilan bir xil javob');
assert.deepEqual(await surash(uA, PA, 987654), await surash(uA, PA, K3).then((x) => ({ ...x })), 'yo\'q id va yopiq profil javobi aynan bir xil');
assert.equal((await surash(uA, PA, MP)).code, 'TOPILMADI', 'egasiz shaxsiy joy');
assert.equal((await call('t2_tomon_hamkor_surash_v1', uA, PA, PB, null, null)).code, 'OPERATION_ID_REQUIRED');
await rejects('42501', 't2_tomon_hamkor_surash_v1', uB, PA, PB, null, randomUUID());
r = await qidir(uA, PA, '@bobur'); assert.equal(r.odamlar[0].aloqa_holat, 'men_taklif');
r = await qidir(uB, PB, '@bobur'); assert.deepEqual(odamIdlar(r), []);
await q(`update public.t2_foydalanuvchi set username = 'anvar' where id = $1`, [uA]);
r = await qidir(uB, PB, '@anvar'); assert.equal(r.odamlar[0].aloqa_holat, 'qarshi_taklif');
ok('so\'rov: idempotent, ALLAQACHON, QARSHI_TAKLIF_BOR, yozish sozlamasi/blok/yopiq profil hurmat');
let ha = await call('t2_tomon_aloqalar_v1', uB, PB);
assert.ok(ha.find((x) => Number(x.id) === Number(s1.id) && x.holat === 'taklif' && x.men_taklif_qildim === false), 'B ga kelgan taklif');
const jv = await call('t2_tomon_javob_v1', uB, PB, s1.id, 'qabul', null); assert.equal(jv.holat, 'faol');
ha = await call('t2_tomon_aloqalar_v1', uB, PB); assert.equal(Number(ha.find((x) => Number(x.id) === Number(s1.id)).qarshi_kompaniya_id), PA);
const ha2 = await call('t2_tomon_aloqalar_v1', uA, PA); assert.equal(Number(ha2.find((x) => Number(x.id) === Number(s1.id)).qarshi_kompaniya_id), PB);
assert.equal(ha2.find((x) => Number(x.id) === Number(s1.id)).holat, 'faol');
r = await qidir(uA, PA, '@bobur'); assert.equal(r.odamlar[0].aloqa_holat, 'faol');
ok('qabul: ikkala tomon bir-birini ko\'radi (faol), qidiruvda ham aloqa_holat=faol');
// tashkilotga, rad, 30 kun, kuniga 50
const so = await surash(uB, PB, K1); assert.equal(so.ok, true, 'ochiq tashkilotga');
await call('t2_tomon_javob_v1', uA, K1, so.id, 'rad', 'yoq');
assert.equal((await surash(uB, PB, K1)).code, 'RAD_30_KUN');
await q(`insert into public.t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, holat, taklif_actor_id) select $1, $2, 'r'||g, 'q'||g, 'kontakt', 'bekor', $3 from generate_series(1,50) g`, [PD, PA, uD]);
assert.equal((await surash(uD, PD, K2)).code, 'LIMIT_KUN');
ok('tashkilotga so\'rov, rad 30 kun, kuniga 50');

// 3b. Xavfsizlik tuzatishlari: qidiruv belgisi, actor bo'yicha limit/sovish, rad javob_vaqti
assert.ok((await one('select javob_vaqti from public.t2_tomon_aloqa where id = $1', [so.id])).javob_vaqti, 'rad: javob_vaqti belgilangan');
assert.equal((await surash(uE, PE, PB, randomUUID(), false)).code, 'TOPILMADI', 'qidiruv belgisisiz odamga so\'rov yo\'q (ketma-ket id bilan taxmin)');
assert.equal((await surash(uE, PE, PB)).ok, true, 'belgi bilan o\'tadi');
assert.equal((await surash(uE, PE, K2, randomUUID(), false)).ok, true, 'ochiq tashkilot belgisiz ham mumkin');
// ish joyini almashtirib sovish muddatini aylanib o'tib bo'lmaydi: uB K1 ga rad olgan edi (PB dan) — K2 dan ham RAD_30_KUN
assert.equal((await surash(uB, K2, K1)).code, 'RAD_30_KUN', 'sovish muddati actor bo\'yicha');
// kunlik 50 — actor bo'yicha: uD ning boshqa ish joyidan ham LIMIT_KUN
const K4 = await komp('D firmasi', 'tashkilot', { ochiq: true, inn: '444444444' }); await azo(uD, K4);
assert.equal((await surash(uD, K4, K1)).code, 'LIMIT_KUN', 'kunlik limit actor bo\'yicha');
ok('xavfsizlik: qidiruv belgisi, bir xil TOPILMADI, actor bo\'yicha 50/kun va 30 kun, rad javob_vaqti');

// 4. Shaxsiy stol
let st = await call('t2_ish_joyi_shaxsiy_stol_v1', uF);
assert.equal(st.ok, true); assert.equal(st.shaxsiy_yoq, true); assert.equal(st.kompaniyasiz, true);
await call('t2_kompaniya_shaxsiy_ta_minla_v1', uF, null, true);
st = await call('t2_ish_joyi_shaxsiy_stol_v1', uF);
assert.equal(st.kompaniyasiz, true); assert.equal(Number(st.tavsiya_ish_joyi_id), Number(st.shaxsiy.kompaniya_id)); assert.equal(st.tashkilotlar.length, 0);
assert.equal(st.kelgan_takliflar.length, 1); assert.ok(st.modullar.length >= 1);
st = await call('t2_ish_joyi_shaxsiy_stol_v1', uA);
assert.equal(st.kompaniyasiz, false); assert.equal(st.tavsiya_ish_joyi_id, null); assert.deepEqual(st.tashkilotlar.map((x) => Number(x.kompaniya_id)), [K1]);
assert.ok(!st.tashkilotlar.some((x) => Number(x.kompaniya_id) === PA), 'shaxsiy joy tashkilotlar ro\'yxatida emas');
assert.equal((await call('t2_ish_joyi_shaxsiy_stol_v1', 99999)).code, 'ACTOR_NOT_FOUND');
ok('shaxsiy stol: kompaniyasiz -> shaxsiy joy; kompaniyali -> o\'z tanlovi; kelgan takliflar');
const fKid = Number((await call('t2_ish_joyi_shaxsiy_stol_v1', uF)).shaxsiy.kompaniya_id);
const mo = await call('t2_ish_joyi_shaxsiy_modul_v1', uF, 'module.narx', 'off', randomUUID());
assert.equal(mo.ok, true);
const lg = await one('select * from public.t2_override_log'); assert.equal(Number(lg.kompaniya_id), fKid); assert.equal(lg.holat, 'off'); assert.equal(lg.versiya, 3);
assert.equal((await call('t2_ish_joyi_shaxsiy_modul_v1', uF, 'x.boshqa', 'on', randomUUID())).code, 'MODUL_YOQ', 'modul emas');
assert.equal((await call('t2_ish_joyi_shaxsiy_modul_v1', uF, 'module.narx', 'xx', randomUUID())).code, 'HOLAT');
assert.equal((await call('t2_ish_joyi_shaxsiy_modul_v1', uF, 'module.narx', 'on', null)).code, 'OPERATION_ID_REQUIRED');
const yoq = await user('g'); assert.equal((await call('t2_ish_joyi_shaxsiy_modul_v1', yoq, 'module.narx', 'on', randomUUID())).code, 'SHAXSIY_YOQ');
ok('shaxsiy modul: faqat o\'z shaxsiy joyi, faqat module.*, on/off, operation_id');

// 5. Obyekt umumiy maydon
const O1 = (await one(`insert into public.t2_obyekt(nom, tur, kompaniya_id) values ('Navoiy bog''', 'bog', $1) returning id`, [K1])).id;
const O2 = (await one(`insert into public.t2_obyekt(nom, tur, kompaniya_id) values ('Sub obyekti', 'uy', $1) returning id`, [K2])).id;
const OS = (await one(`insert into public.t2_obyekt(nom, tur, kompaniya_id) values ('SINOV obyekt (test)', 'uy', $1) returning id`, [K1])).id;
const OU = (await one(`insert into public.t2_obyekt(nom, tur, kompaniya_id, yakuniy_qabul_sana) values ('Uy', 'uy', $1, '2026-01-01') returning id`, [PA])).id;
const sh1 = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom) values ($1,'12','Pudrat shartnomasi') returning id`, [K2])).id;
await q('insert into public.t2_shartnoma_bog(shartnoma_id, obyekt_id) values ($1,$2)', [sh1, O1]);
const bt = (await one(`insert into public.t2_bitim(turi, egasi_kompaniya_id, manba_jadval, manba_id) values ('pudrat', $1, 't2_shartnoma', $2) returning id`, [K2, sh1])).id;
await q(`insert into public.t2_bitim_tomon(bitim_id, rol, kompaniya_id, holat) values ($1,'ijrochi',$2,'faol'), ($1,'buyurtmachi',$3,'faol')`, [bt, K2, K1]);
const ob = async (actor, sinov = false) => (await call('t2_bitim_obyektlarim_v1', actor, sinov)).obyektlar;
let ol = await ob(uA);
assert.deepEqual(ol.map((x) => Number(x.obyekt_id)).sort(), [O1, OU].sort(), 'A: o\'z obyektlari (K1 + shaxsiy); sinov chiqarilgan');
const o1 = ol.find((x) => Number(x.obyekt_id) === O1);
assert.equal(o1.eng_kuchli, 'egasi'); assert.deepEqual(o1.munosabatlar.map((m) => m.rol), ['egasi', 'buyurtmachi']);
assert.equal(o1.munosabatlar[1].sabab, 'bitim'); assert.equal(Number(o1.munosabatlar[1].bitim_id), bt); assert.equal(o1.bosqich, 'qurilish');
assert.equal(ol.find((x) => Number(x.obyekt_id) === OU).bosqich, 'qabul');
ol = await ob(uB);
assert.deepEqual(ol.map((x) => Number(x.obyekt_id)).sort(), [O1, O2].sort(), 'B: o\'z obyekti + bitim orqali O1');
const bo1 = ol.find((x) => Number(x.obyekt_id) === O1);
assert.equal(bo1.eng_kuchli, 'ijrochi'); assert.equal(bo1.munosabatlar.length, 1); assert.equal(bo1.munosabatlar[0].rol, 'ijrochi');
assert.equal(bo1.boshqaruvchi, 'Navoiy Qurilish');
assert.equal(ol.find((x) => Number(x.obyekt_id) === O2).eng_kuchli, 'egasi');
assert.deepEqual(await ob(uD), [], 'bog\'lanmagan odamga hech narsa');
assert.deepEqual((await ob(uA, true)).map((x) => Number(x.obyekt_id)).sort(), [O1, OS, OU].sort(), 'p_sinov=true sinovni ko\'rsatadi');
assert.ok(!JSON.stringify(await ob(uB)).match(/summa|narx/i), 'pul yo\'q');
assert.equal((await call('t2_bitim_obyektlarim_v1', 99999, false)).code, 'ACTOR_NOT_FOUND');
await q(`insert into public.t2_tomon_vakolat(beruvchi_kompaniya_id, vakil_kompaniya_id, obyekt_id, aloqa_id) select $1, $2, $3, a.id from public.t2_tomon_aloqa a limit 1`, [K1, K3, O1]);
await q(`update public.t2_tomon_aloqa set holat = 'faol' where id = (select min(id) from public.t2_tomon_aloqa)`);
ol = await ob(uE);
assert.equal(ol.find((x) => Number(x.obyekt_id) === O1)?.eng_kuchli, 'vakil', 'texnadzor вЂ” buyurtmachi vakili');
ok('obyekt umumiy maydon: a\'zolik + bitim (egasi/buyurtmachi/ijrochi/vakil), sinov chiqariladi, pul yo\'q');

// 6. Primitiv reestri va backfill
const hisob = (await call('t2_primitiv_hisob_v1', SUPER)).primitivlar;
assert.equal(hisob.bitim.jami, 1); assert.equal(hisob.hujjat.jami, 0); assert.equal(hisob.suhbat.manba.startsWith('Durable'), true);
assert.equal(hisob.tashkilot.jami, 4); assert.equal(hisob.obyekt.sinov, 1, 'sinov obyekt hisobda ajratilgan');
assert.equal((await call('t2_primitiv_hisob_v1', uA)).code, 'SUPERADMIN_REQUIRED');
const sinovUser = await user('sinov_x', { ism: 'SINOV foydalanuvchi' });
const dry = await call('t2_primitiv_backfill_v1', SUPER, true, null);
assert.equal(dry.ok, true); assert.equal(dry.dry_run, true);
const yetim = Number(dry.shaxs.shaxsiy_joysiz);
assert.ok(yetim >= 2, 'joysiz: SUPER, yoq (va g)'); assert.equal(dry.shaxs.yaratildi, 0); assert.equal(dry.shaxs.sinov_otkazildi, 1);
assert.equal((await one('select count(*)::int c from public.t2_kompaniya where shaxsiy_egasi_id = $1', [yoq])).c, 0, 'dry-run yozmaydi');
assert.equal((await call('t2_primitiv_backfill_v1', SUPER, false, null)).code, 'OPERATION_ID_REQUIRED');
assert.equal((await call('t2_primitiv_backfill_v1', uA, true, null)).code, 'SUPERADMIN_REQUIRED');
const bop = randomUUID();
const real = await call('t2_primitiv_backfill_v1', SUPER, false, bop);
assert.equal(real.shaxs.yaratildi, yetim);
assert.equal((await one('select count(*)::int c from public.t2_kompaniya where shaxsiy_egasi_id = $1', [sinovUser])).c, 0, 'SINOV foydalanuvchiga ochilmaydi');
const takror = await call('t2_primitiv_backfill_v1', SUPER, false, bop);
assert.equal(takror.shaxs.shaxsiy_joysiz, 0); assert.equal(takror.shaxs.yaratildi, 0, 'idempotent');
ok('primitiv reestri: hisob, backfill dry-run -> haqiqiy -> takror 0; sinov chiqariladi');

console.log(`\nekotizim-asos-pglite: ${n} guruh OK`);
await db.close();

