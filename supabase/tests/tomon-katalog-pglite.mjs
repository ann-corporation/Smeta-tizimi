// TOMON-KATALOG-20261208 — 20270212001200_t2_tomon_katalog_v1 pglite qabul testi (prodga TEGMAYDI).
// Haqiqiy matnlar yuklanadi: t2_tomon_aloqa jadvali, _t2_tomon_rol_ok/_azo/_qarshi, javob, aloqalar, faoliyat_saqla; faqat tashqi chegara (grant/taqdim/hodisa/blok jadvallari, ruxsat) stub.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/tomon-katalog-pglite.mjs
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
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text unique, ism text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text, faol boolean not null default true, inn text, telefon text,
    turi text not null default 'tashkilot', ochiq_profil boolean, stir_holat text not null default 'tasdiqlanmagan', shaxsiy_egasi_id bigint, versiya integer not null default 1);
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint references public.t2_foydalanuvchi(id), kompaniya_id bigint references public.t2_kompaniya(id), rol text not null, holat text not null default 'faol');
  create table public.t2_yonalish(kalit text primary key, nom text not null, nom_ru text not null, guruh text not null, qollanish text[] not null default '{shaxs,tashkilot,munosabat}', eski_taxalluslar text[] not null default '{}', faol boolean not null default true, tartib int not null default 0);
  create table public.t2_kompaniya_faoliyat(kompaniya_id bigint not null, yonalish text not null, hudud text, izoh text, holat text not null default 'faol', yaratildi timestamptz default now(), yangilandi timestamptz default now(), primary key (kompaniya_id, yonalish));
  create table public.t2_shaxs_yonalish(foydalanuvchi_id bigint not null, yonalish text not null, hudud text, tajriba_yil smallint, ochiq boolean not null default false, tasdiqlangan boolean default false, holat text not null default 'faol', yaratildi timestamptz default now(), yangilandi timestamptz default now(), primary key (foydalanuvchi_id, yonalish));
  create table public.t2_mutaxassis_profil(foydalanuvchi_id bigint primary key, ochiq boolean not null default false, kasb text, hudud text, tajriba_yil integer, xizmatlar text[], haqida text, statistika_korsat boolean default true, telefon_maxfiy text);
  create function public.t2_platforma_superadmin(p_a bigint) returns boolean language sql as $$ select false $$;
  create table public.t2_baho(id bigint generated always as identity primary key, baholangan_kompaniya_id bigint, ball integer);
  create table public.t2_suhbat_blok(egasi_id bigint, blok_id bigint);
  create function public._t2_suhbat_blok_v1(p_a bigint, p_b bigint) returns boolean language sql stable as
    $$ select exists (select 1 from public.t2_suhbat_blok where (egasi_id = p_a and blok_id = p_b) or (egasi_id = p_b and blok_id = p_a)) $$;
  create table public.t2_audit_log(id bigint generated always as identity primary key, kompaniya_id bigint, amal text);
  create function public.t2_audit_yoz(p_k bigint, p_amal text, p_modul text, p_ob bigint, p_matn text, p_kim text, p_ip text) returns void language sql as $$ insert into public.t2_audit_log(kompaniya_id, amal) values (p_k, p_amal) $$;
  create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language plpgsql as
    $$ begin if not exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and holat = 'faol' and rol in ('boss','rahbar')) then raise exception 'RUXSAT' using errcode = '42501'; end if; end $$;
  create table public.t2_tomon_grant(id bigint generated always as identity primary key, aloqa_id bigint, holat text, beruvchi_kompaniya_id bigint, oluvchi_kompaniya_id bigint);
  create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, aloqa_id bigint, holat text, qabul_qiluvchi_kompaniya_id bigint, taqdim_etuvchi_kompaniya_id bigint);
  create table public.t2_tomon_hodisa(id bigint generated always as identity primary key, aloqa_id bigint, taqdim_id bigint, kompaniya_id bigint, actor_id bigint, tur text, matn text, meta jsonb);
  create function public._t2_tomon_hodisa_yoz(p_aloqa_id bigint, p_taqdim_id bigint, p_kompaniya_id bigint, p_actor_id bigint, p_tur text, p_matn text, p_meta jsonb default '{}'::jsonb) returns void language sql as
    $$ insert into public.t2_tomon_hodisa(aloqa_id, taqdim_id, kompaniya_id, actor_id, tur, matn, meta) values (p_aloqa_id, p_taqdim_id, p_kompaniya_id, p_actor_id, p_tur, p_matn, p_meta) $$;
`);
const tomon = await sql('20261106200000_t2_tomon_aloqa_v1.sql');
await db.exec(extract(await sql('20260905150000_t2_actor_azo_tekshir_for_share_regression_fix.sql'), 'create or replace function public.t2_actor_kompaniya_azo_tekshir(', ['\nend $function$;']));
await db.exec(extract(tomon, 'create table if not exists public.t2_tomon_aloqa (', ['\n);']));
await db.exec(extract(tomon, 'create unique index if not exists t2_tomon_aloqa_juft_uq', [';']));
await db.exec(extract(tomon, 'create or replace function public._t2_tomon_rol_ok(', ['\n$$;']));
await db.exec(extract(tomon, 'create or replace function public._t2_tomon_azo(', ['\n$$;', 'end $$;']));
await db.exec(extract(tomon, 'create or replace function public._t2_tomon_qarshi(', ['\n$$;']));
await db.exec(extract(tomon, 'create or replace function public.t2_tomon_javob_v1(', ['\nend $$;']));
await db.exec(extract(tomon, 'create or replace function public.t2_tomon_aloqalar_v1(', ['\nend $$;', '\n$$;']));
await db.exec(extract(await sql('20261108000000_t2_ekotizim_f1_yadro_v1.sql'), 'create or replace function public.t2_kompaniya_faoliyat_saqla_v1(', ['\nend $$;']));
await db.exec(`
  insert into public.t2_yonalish(kalit, nom, nom_ru, guruh, qollanish, tartib) values
    ('bosh_pudratchi','Bosh pudratchi','Генподрядчик','pudrat','{tashkilot,munosabat}',1),
    ('yetkazuvchi','Yetkazuvchi','Поставщик','taminot','{shaxs,tashkilot,munosabat}',2),
    ('laboratoriya','Laboratoriya','Лаборатория','nazorat','{tashkilot,munosabat}',3),
    ('pto','PTO','ПТО','boshqa','{shaxs}',4),
    ('smetachi','Smetachi','Сметчик','boshqa','{shaxs}',5),
    ('buxgalter','Buxgalter','Бухгалтер','boshqa','{shaxs}',6),
    ('haydovchi','Haydovchi','Водитель','logistika','{shaxs,munosabat}',7);
`);

// fixture (migratsiyadan OLDIN: view mavjud jadvallar ustida)
const user = async (login) => (await one('insert into public.t2_foydalanuvchi(login, ism) values ($1,$2) returning id', [login, 'Ism ' + login])).id;
const komp = async (nom, turi = 'tashkilot', o = {}) => (await one(
  `insert into public.t2_kompaniya(nom, kod, turi, ochiq_profil, stir_holat, shaxsiy_egasi_id, inn, telefon) values ($1,'K-'||$1,$2,$3,$4,$5,$6,'+998901112233') returning id`,
  [nom, turi, o.ochiq ?? null, o.stir ?? 'tasdiqlanmagan', o.egasi ?? null, o.inn ?? null])).id;
const azo = (u, k, rol = 'boss') => q('insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values ($1,$2,$3)', [u, k, rol]);
const faol = (k, y, h) => q('insert into public.t2_kompaniya_faoliyat(kompaniya_id, yonalish, hudud) values ($1,$2,$3)', [k, y, h]);

const uA = await user('a'), uB = await user('b'), uC = await user('c'), uD = await user('d'), uE = await user('e'), uBlok = await user('blok');
const A = await komp('Alfa Qurilish', 'tashkilot', { ochiq: true, stir: 'tasdiqlangan', inn: '111111111' }); await azo(uA, A);
const B = await komp('Beta Yopiq', 'tashkilot', { ochiq: false }); await azo(uB, B);
const C = await komp('Gamma 100% Servis', 'tashkilot', { ochiq: true }); await azo(uC, C);
const PD = await komp('D shaxsiy', 'shaxsiy', { egasi: uD }); await azo(uD, PD);
const PE = await komp('E shaxsiy', 'shaxsiy', { egasi: uE }); await azo(uE, PE);
const PB = await komp('Blok shaxsiy', 'shaxsiy', { egasi: uBlok }); await azo(uBlok, PB);
const PA = await komp('A shaxsiy', 'shaxsiy', { egasi: uA }); await azo(uA, PA);
await faol(A, 'bosh_pudratchi', 'Toshkent'); await faol(A, 'yetkazuvchi', 'Samarqand');
await faol(B, 'bosh_pudratchi', 'Toshkent');
await faol(C, 'laboratoriya', 'Navoiy');
// D: rozilik BERGAN (kasb bugalter -> buxgalter), E: rozilik BERMAGAN, Blok: rozilik bergan lekin A ni bloklagan
await q(`insert into public.t2_mutaxassis_profil(foydalanuvchi_id, ochiq, kasb, hudud, tajriba_yil, haqida, telefon_maxfiy) values ($1,true,'bugalter','Buxoro',7,'Soliq va hisob',$2)`, [uD, '+998909998877']);
await q(`insert into public.t2_mutaxassis_profil(foydalanuvchi_id, ochiq, kasb, hudud) values ($1,false,'pto','Toshkent')`, [uE]);
await q(`insert into public.t2_mutaxassis_profil(foydalanuvchi_id, ochiq, kasb, hudud) values ($1,true,'pto','Toshkent')`, [uBlok]);
await q(`insert into public.t2_shaxs_yonalish(foydalanuvchi_id, yonalish, hudud, ochiq) values ($1,'haydovchi','Buxoro',true), ($1,'smetachi','Buxoro',false)`, [uD]);
await q('insert into public.t2_suhbat_blok(egasi_id, blok_id) values ($1,$2)', [uBlok, uA]);
await q('insert into public.t2_baho(baholangan_kompaniya_id, ball) values ($1,5), ($1,4)', [A]);

await db.exec(await sql('20270212001200_t2_tomon_katalog_v1.sql'));
const FN = ['t2_katalog_qidir_v1(bigint,text,text,text,text,integer,text)', 't2_tomon_profil_ol_v1(bigint,bigint)', 't2_tomon_hamkorlar_v1(bigint,bigint)', 't2_tomon_faoliyat_ol_v1(bigint,bigint)', 't2_tomon_taklif_v1(bigint,bigint,bigint,text,text,text,text,text,text,text,text,uuid)', 't2_kompaniya_faoliyat_saqla_v1(bigint,bigint,jsonb,uuid)'];

// 1. Grantlar
for (const f of FN) {
  const r = await one(`select has_function_privilege('anon','public.${f}','execute') a, has_function_privilege('authenticated','public.${f}','execute') u, has_function_privilege('service_role','public.${f}','execute') s`);
  assert.deepEqual([r.a, r.u, r.s], [false, false, true], f);
}
const vg = await one(`select has_table_privilege('anon','public.t2_tomon_ochiq_profil_v','select') a, has_table_privilege('authenticated','public.t2_tomon_ochiq_profil_v','select') u, has_table_privilege('service_role','public.t2_tomon_ochiq_profil_v','select') s`);
assert.deepEqual([vg.a, vg.u, vg.s], [false, false, true]);
ok('grantlar: faqat service_role (funksiyalar va view)');

// 2. Yagona profil modeli
const view = await q('select * from public.t2_tomon_ochiq_profil_v order by kompaniya_id');
assert.deepEqual(view.map((r) => Number(r.kompaniya_id)), [A, C, PD, PB].sort((a, b) => a - b));
assert.ok(!view.some((r) => [B, PE].includes(Number(r.kompaniya_id))), 'yopiq/rozilik yo\'q tomon ko\'rinmasligi kerak');
const cols = (await q(`select column_name from information_schema.columns where table_name = 't2_tomon_ochiq_profil_v'`)).map((r) => r.column_name);
for (const yopiq of ['inn', 'telefon', 'email', 'hisob_raqam', 'telefon_maxfiy', 'manzil']) assert.ok(!cols.includes(yopiq), 'maxfiy ustun: ' + yopiq);
const d = view.find((r) => Number(r.kompaniya_id) === PD);
assert.deepEqual(d.yonalishlar, ['buxgalter', 'haydovchi'], 'kasb (bugalter->buxgalter) + ochiq yonalish; ochiq bolmagan smetachi yoq');
assert.equal(d.hudud, 'Buxoro'); assert.equal(d.nom, 'Ism d'); assert.equal(Number(d.foydalanuvchi_id), uD);
ok('yagona ochiq profil modeli (tashkilot + rozilikli shaxs), maxfiy ustun yoq');

// 3. Katalog qidiruvi
const kat = (...a) => call('t2_katalog_qidir_v1', ...a);
const idlar = (r) => r.qatorlar.map((x) => Number(x.kompaniya_id));
const hammasi = [A, C, PD, PB].sort((a, b) => a - b);
assert.equal((await kat(999999)).code, 'ACTOR');
let r = await kat(uE);
assert.deepEqual(idlar(r), hammasi);
const a = r.qatorlar.find((x) => Number(x.kompaniya_id) === A);
assert.equal(a.stir_holat, 'tasdiqlangan'); assert.equal(a.tur, 'tashkilot'); assert.equal(Number(a.yozish_id), uA); assert.equal(Number(a.reyting), 4.5); assert.equal(Number(a.baho_soni), 2);
assert.ok(!('inn' in a) && !('telefon' in a));
const sh = r.qatorlar.find((x) => Number(x.kompaniya_id) === PD);
assert.equal(sh.tur, 'shaxs'); assert.equal(Number(sh.yozish_id), uD); assert.equal(sh.tavsif, 'Soliq va hisob'); assert.equal(sh.stir_holat, null);
ok('katalog: ochiq profillar, STIR belgisi, reyting, yozish_id; maxfiy maydon yoq');
r = await kat(uA);
assert.ok(!idlar(r).some((x) => [A, PA, PB].includes(x)), 'oz ish joyi va blok korinmasligi kerak');
r = await kat(uE, 'bosh_pudratchi'); assert.deepEqual(idlar(r), [A]);
r = await kat(uE, null, 'navoiy'); assert.deepEqual(idlar(r), [C]);
r = await kat(uE, null, null, 'gamma'); assert.deepEqual(idlar(r), [C]);
r = await kat(uE, null, null, '100%'); assert.deepEqual(idlar(r), [C], '% belgisi matn sifatida');
r = await kat(uE, null, null, '%'); assert.deepEqual(idlar(r), [C], '% naqsh emas');
r = await kat(uE, null, null, '_lfa'); assert.equal(r.qatorlar.length, 0, '_ naqsh emas');
r = await kat(uE, null, null, null, 'shaxs'); assert.ok(r.qatorlar.every((x) => x.tur === 'shaxs'));
r = await kat(uE, 'haydovchi'); assert.deepEqual(idlar(r), [PD]);
assert.equal((await kat(uE, null, null, null, 'x')).code, 'TUR');
assert.equal((await kat(uE, 'Bad Key')).code, 'YONALISH');
const p1 = await kat(uE, null, null, null, null, 2);
assert.equal(p1.qatorlar.length, 2); assert.ok(p1.keyin);
const p2 = await kat(uE, null, null, null, null, 2, p1.keyin);
assert.equal(p2.qatorlar.length, 2); assert.equal((await kat(uE, null, null, null, null, 2, p2.keyin)).qatorlar.length, 0);
assert.deepEqual([...idlar(p1), ...idlar(p2)], hammasi);
ok('katalog: filtrlar (yonalish, hudud, matn, tur), LIKE himoyasi, oz/blok istisno, sahifalash');

// 4. Ochiq profil
const pr = await call('t2_tomon_profil_ol_v1', uE, A);
assert.equal(pr.ok, true); assert.equal(pr.profil.yonalishlar.length, 2); assert.equal(pr.profil.yonalishlar[0].kalit, 'bosh_pudratchi');
assert.equal((await call('t2_tomon_profil_ol_v1', uE, B)).code, 'TOPILMADI', 'yopiq profil');
assert.equal((await call('t2_tomon_profil_ol_v1', uE, PE)).code, 'TOPILMADI', 'rozilik yoq shaxs');
assert.equal((await call('t2_tomon_profil_ol_v1', uA, PB)).code, 'TOPILMADI', 'blok');
ok('profil: ochiq korinadi, yopiq/rozilik yoq/blok — TOPILMADI');

// 5. Handshake: turi='kontakt'
const taklif = (actor, men, qabul, o = {}) => call('t2_tomon_taklif_v1', actor, men, qabul, null, null, 'kontakt', 'kontakt', 'kontakt', null, 'Salom', null, o.op ?? randomUUID());
const op1 = randomUUID();
const t = await taklif(uE, PE, A, { op: op1 });
assert.equal(t.ok, true); assert.equal(t.holat, 'taklif'); assert.equal(t.kod_kerak, false);
assert.equal((await one('select qabul_inn from public.t2_tomon_aloqa where id = $1', [t.id])).qabul_inn, null);
const qayta = await taklif(uE, PE, A, { op: op1 }); assert.equal(qayta.qayta, true); assert.equal(Number(qayta.id), Number(t.id));
assert.equal((await taklif(uE, PE, A)).code, 'ALLAQACHON');
assert.equal((await taklif(uE, PE, B)).code, 'PROFIL_YOPIQ', 'yopiq tomonga INN siz yoq');
assert.equal((await taklif(uA, A, PB)).code, 'PROFIL_YOPIQ', 'blok qilingan shaxs');
assert.equal((await taklif(uE, PE, null)).code, 'KONTAKT_TOMON_KERAK');
await rejects('42501', 't2_tomon_taklif_v1', uA, PE, C, null, null, 'kontakt', 'kontakt', 'kontakt', null, null, null, randomUUID());
ok('kontakt taklifi: INN siz ochiq profilga; yopiq/blok/azo emas rad; idempotent');
const eski = await call('t2_tomon_taklif_v1', uE, PE, C, null, null, 'pudratchi', 'zakazchik', 'shartnoma', null, null, null, randomUUID());
assert.equal(eski.code, 'INN_MOS_EMAS');
const eski2 = await call('t2_tomon_taklif_v1', uA, A, null, '999999999', 'Yangi MChJ', 'pudratchi', 'zakazchik', 'shartnoma', null, null, 'x'.repeat(64), randomUUID());
assert.equal(eski2.ok, true); assert.equal(eski2.kod_kerak, true);
ok('eski yol (INN/kod) ozgarmagan');
const rad = await taklif(uE, PE, C); await call('t2_tomon_javob_v1', uC, C, rad.id, 'rad', 'yoq');
await q(`update public.t2_tomon_aloqa set javob_vaqti = now() - interval '5 days' where id = $1`, [rad.id]);
assert.equal((await taklif(uE, PE, C)).code, 'RAD_30_KUN');
await q(`update public.t2_tomon_aloqa set javob_vaqti = now() - interval '31 days' where id = $1`, [rad.id]);
assert.equal((await taklif(uE, PE, C)).ok, true, '30 kundan keyin qayta mumkin');
await q(`insert into public.t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, holat, taklif_actor_id) select $1, $2, 'r'||g, 'q'||g, 'kontakt', 'bekor', $3 from generate_series(1,50) g`, [PD, A, uD]);
assert.equal((await taklif(uD, PD, C)).code, 'LIMIT_KUN');
ok('spam: rad etilganga 30 kun, kuniga 50 ta');

// 6. Hamkorlarim
let h = await call('t2_tomon_hamkorlar_v1', uA, A);
assert.equal(h.ok, true);
const kelgan = h.aloqalar.find((x) => Number(x.id) === Number(t.id));
assert.ok(kelgan, 'A ga kelgan taklif royxatda'); assert.equal(kelgan.holat, 'taklif'); assert.equal(kelgan.men_taklif_qildim, false);
assert.equal(kelgan.qarshi_tur, 'shaxsiy'); assert.equal(Number(kelgan.qarshi_yozish_id), uE); assert.equal(Number(kelgan.qarshi_kompaniya_id), PE);
assert.ok(!h.aloqalar.some((x) => x.holat === 'rad' || x.holat === 'bekor'), 'rad/bekor korinmaydi');
assert.equal(Number(h.boshqa_kutayotgan), 0);
h = await call('t2_tomon_hamkorlar_v1', uE, PE);
assert.equal(h.aloqalar.find((x) => Number(x.id) === Number(t.id)).men_taklif_qildim, true);
await rejects('42501', 't2_tomon_hamkorlar_v1', uE, A);
assert.equal((await taklif(uC, C, PA)).code, 'PROFIL_YOPIQ');
await q(`insert into public.t2_mutaxassis_profil(foydalanuvchi_id, ochiq, kasb, hudud) values ($1,true,'pto','Toshkent') on conflict (foydalanuvchi_id) do update set ochiq = true`, [uA]);
const tp3 = await taklif(uC, C, PA); assert.equal(tp3.ok, true, 'rozilikdan keyin shaxsiy ish joyiga taklif');
h = await call('t2_tomon_hamkorlar_v1', uA, A);
assert.equal(Number(h.boshqa_kutayotgan), 1, 'boshqa ish joyidagi kutayotgan taklif soni');
const jq = await call('t2_tomon_javob_v1', uA, PA, tp3.id, 'qabul', null); assert.equal(jq.holat, 'faol');
h = await call('t2_tomon_hamkorlar_v1', uA, PA); assert.equal(h.aloqalar.find((x) => Number(x.id) === Number(tp3.id)).holat, 'faol');
const jq2 = await call('t2_tomon_javob_v1', uA, A, t.id, 'qabul', null); assert.equal(jq2.holat, 'faol');
ok('Hamkorlarim: kutayotgan taklif, qabul/rad, boshqa ish joyidagi takliflar soni');

// 7. Faoliyat muharriri
let f = await call('t2_tomon_faoliyat_ol_v1', uA, A);
assert.equal(f.turi, 'tashkilot'); assert.equal(f.ochiq_profil, true); assert.equal(f.stir_holat, 'tasdiqlangan');
assert.equal(f.yonalishlar.length, 7, 'barcha faol yonalish'); assert.deepEqual(f.yonalishlar.filter((x) => x.qollanish.includes('tashkilot')).map((x) => x.kalit), ['bosh_pudratchi', 'yetkazuvchi', 'laboratoriya'], 'tashkilot uchun yonalishlar');
assert.deepEqual(f.faoliyat.map((x) => x.yonalish), ['bosh_pudratchi', 'yetkazuvchi']);
await rejects('42501', 't2_tomon_faoliyat_ol_v1', uB, A);
const sv = await call('t2_kompaniya_faoliyat_saqla_v1', uA, A, [{ yonalish: 'laboratoriya', hudud: 'Navoiy', izoh: 'Sinov' }], randomUUID());
assert.equal(sv.ok, true); assert.equal(Number(sv.soni), 1);
assert.equal((await call('t2_kompaniya_faoliyat_saqla_v1', uA, A, [{ yonalish: 'pto' }], randomUUID())).code, 'YONALISH_NOTOGRI', 'shaxs yonalishi tashkilotga yozilmaydi');
f = await call('t2_tomon_faoliyat_ol_v1', uA, A); assert.deepEqual(f.faoliyat.map((x) => x.yonalish), ['laboratoriya']);
r = await kat(uE, 'laboratoriya'); assert.ok(idlar(r).includes(A), 'saqlangan faoliyat katalogda');
r = await kat(uE, 'bosh_pudratchi'); assert.ok(!idlar(r).includes(A), 'olib tashlangan faoliyat qidiruvdan chiqdi');
ok('faoliyat muharriri: oqish, saqlash, katalogda aks etishi');

console.log(`\ntomon-katalog-pglite: ${n} guruh OK`);
await db.close();
