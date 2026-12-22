// AVTO-KOMPANIYA (20270212009900) pglite qabul testi (prodga TEGMAYDI). Migratsiyaning HAQIQIY matni to'liq bajariladi.
// Fikstura (chegaradagi tashqi tizim): t2_foydalanuvchi/kompaniya/azolik/shartnoma jadvallari (faqat ishlatiladigan ustunlar), t2_audit_yoz,
// t2_effective_authorization_v1 (a'zolik+rol), _t2_tomon_azo, t2_kompaniya_kod_yasa, ochiq profil ko'rinishi, t2_kompaniya_command_log.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/avto-kompaniya-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const q = async (text, params = []) => (await db.query(text, params)).rows;
const call = async (fn, ...args) => (await q(`select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as r`, args))[0].r;
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
let opn = 0; const op = () => `00000000-0000-4000-8000-${String(++opn).padStart(12, '0')}`;

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, toliq_nom text, kod text, faol boolean not null default true, inn text,
    telefon text, manzil text, rahbar text, bank text, hisob_raqam text, mfo text, mavqe text, oked text, versiya integer not null default 1,
    turi text not null default 'tashkilot', ochiq_profil boolean, stir_holat text not null default 'tasdiqlanmagan');
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text not null, holat text not null default 'faol');
  create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint not null, raqam text, holat text not null default 'qoralama', sana date);
  create table public.t2_kompaniya_command_log(operation_id uuid primary key, actor_id bigint not null, command text not null, natija jsonb not null, created_at timestamptz not null default now());
  create table public.audit(k bigint, amal text, t text);
  create function public.t2_audit_yoz(p_k bigint, p_amal text, p_modul text, p_ob bigint, p_t text, p_kim text, p_ip text) returns void language sql as $f$ insert into public.audit values (p_k, p_amal, p_t) $f$;
  create function public.t2_kompaniya_kod_yasa(p_nom text, p_id bigint) returns text language sql as $f$ select 'K' || p_id $f$;
  create function public.t2_effective_authorization_v1(a bigint, k bigint, l bigint, o bigint, perm text, c text) returns jsonb language sql stable as $f$
    select jsonb_build_object('allowed', exists (select 1 from public.t2_azolik where foydalanuvchi_id = a and kompaniya_id = k and rol = 'boss' and holat = 'faol'), 'reason', 'x') $f$;
  create function public._t2_tomon_azo(a bigint, k bigint, amal text) returns void language plpgsql as $f$
    begin if not exists (select 1 from public.t2_azolik where foydalanuvchi_id = a and kompaniya_id = k and holat = 'faol') then raise exception 'AZO_EMAS' using errcode = '42501'; end if; end $f$;
  create view public.t2_tomon_ochiq_profil_v as select k.id as kompaniya_id, 'tashkilot'::text as tur, k.nom, k.stir_holat, 'Toshkent'::text as hudud
    from public.t2_kompaniya k where k.faol and coalesce(k.ochiq_profil, false);
  create function public.t2_kompaniya_yangila_v1(bigint, bigint, integer, text, text, text, text, text, text, text, text, text, uuid) returns jsonb language sql as $f$ select '{}'::jsonb $f$;
  create function public._t2_kompaniya_yarat_asosiy(bigint, text, text, text) returns jsonb language sql as $f$ select '{}'::jsonb $f$;
  insert into public.t2_foydalanuvchi(login) values ('boss1'), ('usta2'), ('chet3');
  insert into public.t2_kompaniya(nom, inn, ochiq_profil, stir_holat, bank, hisob_raqam, mfo, manzil, telefon, rahbar) values
    ('Mening MChJ', '111111111', false, 'tasdiqlangan', 'B', '1', '2', 'M', 'T', 'R'),
    ('Ochiq MChJ', '222222222', true, 'tasdiqlangan', 'MAXFIY BANK', '20208000', '00014', 'MAXFIY MANZIL', '+998000', 'MAXFIY RAHBAR'),
    ('Yopiq MChJ', '333333333', false, 'tasdiqlangan', 'x', 'x', 'x', 'x', 'x', 'x');
  insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values (1, 1, 'boss'), (2, 1, 'prorab');
`);
const mig = await readFile(new URL('../migrations/20270212009900_t2_avto_kompaniya_v1.sql', import.meta.url), 'utf8');
await db.exec(mig);
ok('migratsiya to\'liq bajarildi');
await db.exec(await readFile(new URL('../migrations/20270212009900_t2_avto_kompaniya_v1.acceptance.sql', import.meta.url), 'utf8').then((s) => s.replace(/rollback;\s*$/i, 'rollback;')));
ok('acceptance sxema/grant tekshiruvi o\'tdi');

// 1) profil: yangi maydonlar saqlanadi, bo'sh yuborilgan eski maydon o'zgarmaydi, versiya ko'tariladi
let r = await call('t2_kompaniya_yangila_v1', 1, 1, 1, null, null, null, null, null, null, null, null, null, op(), 'Direktor', 'B. Hisobchiyeva', '47.11');
assert.equal(r.ok, true); assert.equal(r.versiya, 2);
let k = (await q('select * from public.t2_kompaniya where id = 1'))[0];
assert.equal(k.bosh_hisobchi, 'B. Hisobchiyeva'); assert.equal(k.rahbar_lavozimi, 'Direktor'); assert.equal(k.oked, '47.11'); assert.equal(k.bank, 'B');
ok('profil: rahbar_lavozimi/bosh_hisobchi/oked saqlandi, boshqa maydon o\'zgarmadi');
r = await call('t2_kompaniya_yangila_v1', 2, 1, 2, null, null, null, null, null, null, null, null, null, op(), 'X', null, null);
assert.equal(r.code, 'AUTHORIZATION_DENIED'); ok('boss bo\'lmagan odam profilni o\'zgartira olmaydi');

// 2) sozlamalar
r = await call('t2_sozlama_yoz_v1', 1, 1, 'oxirgi_obyekt', { objectId: 77, periodId: '2026-12' }, op());
assert.deepEqual([r.ok, r.ozgardi], [true, true]);
r = await call('t2_sozlama_yoz_v1', 1, 1, 'oxirgi_obyekt', { objectId: 77, periodId: '2026-12' }, op());
assert.deepEqual([r.ok, r.ozgardi], [true, false]); ok('bir xil qiymat qatorga tegmaydi (ozgardi=false)');
r = await call('t2_sozlama_yoz_v1', 1, 1, 'oxirgi_obyekt', { objectId: 78, periodId: null }, op());
assert.equal(r.ozgardi, true);
r = await call('t2_sozlama_yoz_v1', 1, null, 'royxat_korinish', { shartnomalar: { tartib: 'raqam' } }, null);
assert.equal(r.ok, true);
r = await call('t2_sozlama_ol_v1', 1);
assert.equal(r.sozlamalar.length, 2); assert.equal(r.sozlamalar.find((x) => x.kalit === 'oxirgi_obyekt').qiymat.objectId, 78);
ok('o\'qish: bitta qatorda ikki sozlama, oxirgi qiymat yutadi');
assert.equal((await call('t2_sozlama_yoz_v1', 1, 1, 'boshqa_kalit', { a: 1 }, null)).code, 'KALIT_NOTOGRI'); ok('yopiq kalit ro\'yxati');
assert.equal((await call('t2_sozlama_yoz_v1', 1, 3, 'oxirgi_obyekt', { objectId: 5 }, null)).code, 'AZO_EMAS'); ok('begona kompaniya uchun sozlama yozib bo\'lmaydi');
assert.equal((await call('t2_sozlama_yoz_v1', 1, 1, 'oxirgi_obyekt', { objectId: 'x' }, null)).code, 'QIYMAT_NOTOGRI'); ok('oxirgi_obyekt qiymati tekshiriladi');
assert.equal((await call('t2_sozlama_yoz_v1', 1, null, 'narx_hudud', { hudud: 'x'.repeat(5000) }, null)).code, 'QIYMAT_KATTA'); ok('qiymat hajmi cheklangan');
assert.equal((await call('t2_sozlama_ol_v1', 2)).sozlamalar.length, 0); ok('boshqa odam sozlamani ko\'rmaydi');
r = await call('t2_sozlama_yoz_v1', 1, 1, 'oxirgi_obyekt', null, null);
assert.deepEqual([r.ok, r.ochirildi, r.ozgardi], [true, true, true]);
assert.equal((await call('t2_sozlama_ol_v1', 1)).sozlamalar.filter((x) => x.kalit === 'oxirgi_obyekt').length, 0); ok('NULL qiymat — sozlama o\'chiriladi');

// 3) STIR taklifi: faqat ochiq profil, faqat ommaviy maydonlar
r = await call('t2_kontragent_stir_taklif_v1', 1, 1, '222222222');
assert.equal(r.topildi, true); assert.deepEqual(Object.keys(r.kompaniya).sort(), ['hudud', 'id', 'nom', 'stir_holat']);
const matn = JSON.stringify(r);
for (const m of ['MAXFIY', '20208000', '00014', '+998000']) assert.ok(!matn.includes(m), m + ' sizib chiqdi');
ok('ochiq tashkilot: faqat nom/STIR holati/hudud; bank, hisob, MFO, manzil, telefon, rahbar qaytmaydi');
assert.equal((await call('t2_kontragent_stir_taklif_v1', 1, 1, '333333333')).topildi, false); ok('yopiq profil — topilmadi');
assert.equal((await call('t2_kontragent_stir_taklif_v1', 1, 1, '111111111')).topildi, false); ok('o\'z kompaniyasi — topilmadi');
assert.equal((await call('t2_kontragent_stir_taklif_v1', 1, 1, '12')).code, 'INN_NOTOGRI'); ok('9 raqam bo\'lmasa rad');
await assert.rejects(call('t2_kontragent_stir_taklif_v1', 3, 1, '222222222'), /AZO_EMAS/); ok('a\'zo bo\'lmagan odam so\'ray olmaydi');

// 4) shartnoma sanasi: faqat bo'sh sana, faqat qoralama
await db.exec(`insert into public.t2_shartnoma(kompaniya_id, raqam, holat, sana) values (1,'1','qoralama',null), (1,'2','imzolangan',null), (1,'3','qoralama','2026-01-01')`);
assert.equal((await call('t2_shartnoma_sana_v1', 1, 1, '2026-12-20')).ozgardi, true);
assert.equal((await call('t2_shartnoma_sana_v1', 1, 2, '2026-12-20')).ozgardi, false);
assert.equal((await call('t2_shartnoma_sana_v1', 1, 3, '2026-12-20')).ozgardi, false);
assert.equal((await call('t2_shartnoma_sana_v1', 2, 1, '2026-12-20')).ozgardi, false);
const sanalar = (await q('select raqam, sana::text s from public.t2_shartnoma order by id')).map((x) => x.s);
assert.deepEqual(sanalar, ['2026-12-20', null, '2026-01-01']); ok('sana: faqat bo\'sh qoralamaga yoziladi; imzolangan/mavjud sana o\'zgarmaydi; begona kompaniya tegmaydi');

// 5) rollback faylining sintaksisi (fixtura ustida): hammasi bajariladi
await db.exec(await readFile(new URL('../migrations/20270212009900_t2_avto_kompaniya_v1.rollback.sql', import.meta.url), 'utf8'));
assert.equal((await q("select to_regclass('public.t2_foydalanuvchi_sozlama') r"))[0].r, null); ok('rollback bajarildi');
console.log(`\n${n} tekshiruv o'tdi`);
