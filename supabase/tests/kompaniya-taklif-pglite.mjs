// KOMPANIYA-ONBOARDING-20261203 — 20270203000700_t2_kompaniya_taklif_onboard_v1 pglite qabul testi (prodga TEGMAYDI).
// Haqiqiy migratsiya matnlari yuklanadi (tomon_aloqa/hodisa jadvallari, royxat migratsiyasi, outbox, yordamchilar); faqat tashqi chegara (foydalanuvchi/kompaniya/azolik/audit) stub.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/kompaniya-taklif-pglite.mjs
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = (f) => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8');
const MIG = '20270203000700_t2_kompaniya_taklif_onboard_v1';
const extract = (src, start, ends = ['\nend $$;', '\nend $function$;', '\n$$;']) => {
  const i = src.indexOf(start); assert.ok(i >= 0, 'topilmadi: ' + start);
  let best = -1, bl = 0;
  for (const e of ends) { const j = src.indexOf(e, i); if (j >= 0 && (best < 0 || j < best)) { best = j; bl = e.length; } }
  assert.ok(best > 0, 'oxiri yo\'q: ' + start);
  return src.slice(i, best + bl);
};
const hash = (kod) => createHash('sha256').update('tomon-taklif:' + kod).digest('hex');
const q = async (text, params = []) => (await db.query(text, params)).rows;
const one = async (text, params = []) => (await q(text, params))[0];
const call = async (fn, ...args) => (await one(`select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as r`, args)).r;
const cnt = async (text, p = []) => Number((await one(`select count(*) c from (${text}) z`, p)).c);
const throws42501 = async (fn, ...args) => {
  try { await call(fn, ...args); } catch (e) { assert.equal(e.code, '42501', fn + ' 42501 kutilgan: ' + e.message); return; }
  assert.fail(fn + ' rad etilishi kerak edi');
};

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text unique, ism text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text, faol boolean not null default true, inn text, telefon text, turi text not null default 'tashkilot');
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint references public.t2_foydalanuvchi(id), kompaniya_id bigint references public.t2_kompaniya(id), rol text not null, holat text not null default 'faol');
  create table public.t2_obuna(id bigint generated always as identity primary key, kompaniya_id bigint, tarif_kod text, boshlandi date, tugaydi date, kim text);
  create table public.t2_audit_log(id bigint generated always as identity primary key, kompaniya_id bigint not null, amal text, modul text, obyekt_id bigint, matn text, kim text, ip text, vaqt timestamptz default now());
  create function public.t2_audit_yoz(p_k bigint, p_amal text, p_modul text, p_ob bigint, p_matn text, p_kim text, p_ip text) returns void language sql as
    $$ insert into public.t2_audit_log(kompaniya_id, amal, modul, obyekt_id, matn, kim, ip) values (p_k, p_amal, p_modul, p_ob, p_matn, p_kim, p_ip) $$;
  create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, nom text);
  create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint not null, nom text, tomon_kompaniya_id bigint references public.t2_kompaniya(id), versiya integer not null default 1);
  create table public.t2_tomon_taqdim(id bigint generated always as identity primary key);
`);
const onb = await sql('20260905120000_t2_company_onboarding_v1.sql');
await db.exec(extract(onb, 'create table if not exists public.t2_onboarding_command_log (', [');']));
await db.exec(extract(onb, 'create or replace function public.t2_kompaniya_kod_yasa(', ['\nend $$;']));
await db.exec(extract(await sql('20260914120000_t2_platforma_superadmin_context_v1.sql'), 'create or replace function public.t2_platforma_superadmin(', ['\n$$;']));
await db.exec(extract(await sql('20260905150000_t2_actor_azo_tekshir_for_share_regression_fix.sql'), 'create or replace function public.t2_actor_kompaniya_azo_tekshir(', ['\nend $function$;']));
const sh = await sql('20261105260000_t2_shartnoma_liniya_v1.sql');
await db.exec(extract(sh, 'create table if not exists public.t2_shartnoma_tomon (', [');']));
const tom = await sql('20261106200000_t2_tomon_aloqa_v1.sql');
await db.exec(extract(tom, 'create table if not exists public.t2_tomon_aloqa (', ['\n);']));
await db.exec('alter table public.t2_tomon_aloqa add column kutilgan_grantlar jsonb;');
await db.exec(extract(tom, 'create table if not exists public.t2_tomon_hodisa (', ['\n);']));
await db.exec('alter table public.t2_tomon_hodisa add column murojaat_id bigint;'); // keyingi migratsiya ustuni (outbox triggeri o'qiydi)
await db.exec(extract(tom, 'create or replace function public._t2_tomon_hodisa_ozgarmas()', ['\nend $$;']));
await db.exec('create trigger t2_tomon_hodisa_ozgarmas before update or delete on public.t2_tomon_hodisa for each row execute function public._t2_tomon_hodisa_ozgarmas();');
for (const f of ['public._t2_tomon_rol_ok(', 'public._t2_tomon_azo(', 'public._t2_tomon_hodisa_yoz(']) await db.exec(extract(tom, 'create or replace function ' + f));
// Mavjud outbox shinasi (haqiqiy f1 migratsiyasidan): taklif hodisalari shu orqali chiqadi.
const f1 = await sql('20261108000000_t2_ekotizim_f1_yadro_v1.sql');
await db.exec(extract(f1, 'create table if not exists public.t2_outbox (', ['\n);']));
await db.exec(extract(f1, 'create or replace function public.t2_outbox_yoz(', ['\nend $$;']));
await db.exec(extract(f1, 'create or replace function public._t2_tomon_hodisa_outbox()', ['\nend $$;']));
await db.exec('create trigger t2_tomon_hodisa_outbox_trg after insert on public.t2_tomon_hodisa for each row execute function public._t2_tomon_hodisa_outbox();');
// Mavjud royxat migratsiyasi (asl funksiyalar) → keyin yamoqli yangi migratsiya.
await db.exec(await sql('20261020090000_t2_kompaniya_royxat_v1.sql'));
// Eski kod_qabul asl matni (yamoqdan oldin; yamoq uni almashtiradi).
await db.exec(extract(await sql('20261106770000_t2_obyekt_ulash_v1.sql'), 'create or replace function public.t2_tomon_kod_qabul_v1(', ['\nend $$;']));
await db.exec(await sql(MIG + '.sql'));

// ───── fixture ─────
const user = async (login) => (await one('insert into public.t2_foydalanuvchi(login, ism) values ($1,$1) returning id', [login])).id;
const komp = async (nom, inn) => (await one(`insert into public.t2_kompaniya(nom, kod, inn) values ($1,'K-'||$1,$2) returning id`, [nom, inn])).id;
const azo = (u, k, rol, holat = 'faol') => q('insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1,$2,$3,$4)', [u, k, rol, holat]);
const uAdmin = await user('a-admin'), uUsta = await user('a-usta'), uB = await user('b-boss'), uNew = await user('yangi-1'), uNew2 = await user('yangi-2'),
  uNew3 = await user('yangi-3'), uSuper = await user('super'), uC = await user('c-boss'), uBusta = await user('b-usta'), uAmb = await user('amb');
const A = await komp('A Pudrat', '100000001'), B = await komp('B Mavjud', '200000002'), C = await komp('C Boshqa', '300000003'), S = await komp('Platforma', '999999999');
const D1 = await komp('Dublikat 1', '400000004'), D2 = await komp('Dublikat 2', '400000004');
await azo(uAdmin, A, 'boss'); await azo(uUsta, A, 'usta'); await azo(uB, B, 'boss'); await azo(uBusta, B, 'usta'); await azo(uC, C, 'boss'); await azo(uSuper, S, 'superadmin');
const shA = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom) values ($1,'SH-1','Bosh') returning id`, [A])).id;
const shA2 = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom) values ($1,'SH-2','Ikkinchi') returning id`, [A])).id;
const shC = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom) values ($1,'SH-C','C') returning id`, [C])).id;
const party = async (k, s, rol, nom, inn) => (await one(`insert into public.t2_shartnoma_tomon(kompaniya_id, shartnoma_id, rol, nom, inn) values ($1,$2,$3,$4,$5) returning id`, [k, s, rol, nom, inn])).id;
const P1 = await party(A, shA, 'Subpudratchi', 'Sub MChJ', '500000005'), P1b = await party(A, shA2, 'Subpudratchi', 'Sub MChJ (2)', '500000005');
const P2 = await party(A, shA, 'Yetkazuvchi', 'B Mavjud MChJ', '200000002'), P3 = await party(A, shA, 'Loyihachi', 'Dublikat', '400000004');
const P4 = await party(A, shA, 'Laboratoriya', 'Inn siz lab', null), PC = await party(C, shC, 'Subpudratchi', 'C ning tomoni', '600000006');
const P5 = await party(A, shA, 'Nazorat', 'Nazorat X', '700000007'), P6 = await party(A, shA, 'Nazorat', 'Nazorat Y', '710000007'), P7 = await party(A, shA, 'Nazorat', 'Z', '720000007');

const KOD = (n) => 'KODX-' + n + '-TEST';
const yarat = (actor, k, p, inn, nom, kod, op = randomUUID(), tr = 'Pudratchi', qr = '', kun = 7) =>
  call('t2_kompaniya_taklif_yarat_v1', actor, k, p, inn, nom, tr, qr, kun, kod ? hash(kod) : null, op);
const qabul = (actor, kod, rejim = 'yangi', mavjud = null, nom = null, inn = null, tel = null, op = randomUUID()) =>
  call('t2_kompaniya_taklif_qabul_v1', actor, kod ? hash(kod) : null, rejim, mavjud, nom, inn, tel, op);

let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

// 1. Grantlar
for (const f of ['t2_kompaniya_taklif_yarat_v1(bigint,bigint,bigint,text,text,text,text,integer,text,uuid)', 't2_kompaniya_taklif_qabul_v1(bigint,text,text,bigint,text,text,text,uuid)',
  't2_kompaniya_taklif_korish_v1(bigint,text)', 't2_kompaniya_taklif_tekshiruv_qaror_v1(bigint,bigint,text,bigint,text,uuid)', 't2_kompaniya_taklif_royxat_v1(bigint,bigint)']) {
  const g = await one(`select has_function_privilege('anon','public.${f}','execute') a, has_function_privilege('authenticated','public.${f}','execute') u, has_function_privilege('service_role','public.${f}','execute') s`);
  assert.deepEqual(g, { a: false, u: false, s: true }, f);
}
ok('anon/authenticated RPC ni chaqira olmaydi, service_role chaqiradi');

// 2. Yaratish: ruxsat, tenant, validatsiya
await throws42501('t2_kompaniya_taklif_yarat_v1', uUsta, A, P1, null, null, 'Pudratchi', '', 7, hash(KOD(0)), randomUUID());
ok('oddiy a\'zo (usta) taklif yarata olmaydi (boshqarish roli kerak)');
await throws42501('t2_kompaniya_taklif_yarat_v1', uB, A, P1, null, null, 'Pudratchi', '', 7, hash(KOD(0)), randomUUID());
ok('begona kompaniya boshqaruvchisi A nomidan taklif yarata olmaydi');
let r = await yarat(uC, C, P1, null, null, KOD(0));
assert.equal(r.code, 'TOMON_YOQ'); ok('C boshqaruvchisi A ning tomon qatoridan taklif yarata olmaydi (cross-tenant, TOMON_YOQ)');
r = await yarat(uAdmin, A, P1, null, null, null); assert.equal(r.code, 'KOD_KERAK');
r = await call('t2_kompaniya_taklif_yarat_v1', uAdmin, A, P1, null, null, 'Pudratchi', '', 7, 'ochiq-kod-emas', randomUUID()); assert.equal(r.code, 'KOD_KERAK');
ok('validatsiya: xesh formati majburiy');

// 3. Happy path: tomon qatori → taklif → yangi kompaniya
const op1 = randomUUID(); const K1 = 'HAPPY-ONE';
// P4 yuqorida (INN siz, nom bor) yaratilgan bo'lishi mumkin — tozalaymiz
await q(`update public.t2_tomon_aloqa set holat='bekor', havola_holat='bekor', kod_xesh=null where shartnoma_tomon_id=$1`, [P4]);
r = await yarat(uAdmin, A, P1, null, null, K1, op1);
assert.equal(r.ok, true); assert.equal(r.kod_kerak, true);
const aloqa1 = await one('select * from public.t2_tomon_aloqa where id=$1', [r.id]);
assert.equal(aloqa1.kod_xesh, hash(K1)); assert.notEqual(aloqa1.kod_xesh, K1); assert.match(aloqa1.kod_xesh, /^[0-9a-f]{64}$/);
assert.equal(aloqa1.qabul_kompaniya_id, null); assert.equal(aloqa1.qabul_inn, '500000005'); assert.equal(aloqa1.qabul_rol, 'Subpudratchi');
assert.equal(aloqa1.shartnoma_tomon_id, P1); assert.equal(aloqa1.havola_holat, 'ochiq');
assert.ok(new Date(aloqa1.kod_muddati) - Date.now() <= 7 * 86400e3 + 60e3);
assert.equal(await cnt(`select 1 from public.t2_tomon_aloqa where kod_xesh = $1`, [K1]), 0);
ok('taklif: tomon qatoridan nom/INN/rol olinadi, bazada faqat SHA-256 xesh, muddat <= 7 kun');
const takror = await yarat(uAdmin, A, P1, null, null, K1, op1);
assert.equal(takror.takror, true); assert.equal(takror.kod_kerak, false); assert.equal(takror.id, r.id);
assert.equal(await cnt('select 1 from public.t2_tomon_aloqa where shartnoma_tomon_id=$1', [P1]), 1);
ok('idempotentlik: bir xil operation_id → bitta qator, kod qayta berilmaydi');
r = await yarat(uAdmin, A, P1, null, null, 'BOSHQA-KOD'); assert.equal(r.code, 'ALLAQACHON'); ok('bitta tomon qatoriga bitta ochiq taklif (ALLAQACHON)');
assert.ok(await cnt(`select 1 from public.t2_audit_log where amal='kompaniya_taklif_yarat' and kompaniya_id=$1`, [A]) >= 1); ok('audit: kompaniya_taklif_yarat');
assert.equal(await cnt(`select 1 from public.t2_outbox where mavzu='tomon.taklif' and kompaniya_id=$1 and aloqa_id=$2`, [A, aloqa1.id]), 1); ok('mavjud outbox: tomon.taklif hodisasi yozildi (yangi tur kerak emas)');

// ko'rish
let kr = await call('t2_kompaniya_taklif_korish_v1', uNew, hash(K1));
assert.equal(kr.ok, true); assert.equal(kr.taklif.qabul_inn, '500000005'); assert.equal(kr.taklif.taklif_qiluvchi, 'A Pudrat'); assert.equal(kr.taklif.ozi_azo, false);
kr = await call('t2_kompaniya_taklif_korish_v1', uAdmin, hash(K1)); assert.equal(kr.taklif.ozi_azo, true);
ok('oldindan ko\'rish: token egasiga taklif ma\'lumoti');

// old kod_qabul yo'li havola qatorini qabul qila olmaydi
const eskiHash = hash(K1);
r = await call('t2_tomon_kod_qabul_v1', uC, C, eskiHash); assert.equal(r.code, 'KOD_NOTOGRI');
assert.equal((await one('select holat from public.t2_tomon_aloqa where id=$1', [aloqa1.id])).holat, 'taklif'); ok('eski t2_tomon_kod_qabul_v1 havola qatorini ISTE\'MOL QILMAYDI (INN/shartnoma ulanishini aylanib o\'tib bo\'lmaydi)');

// qabul: noto'g'ri holatlar
r = await qabul(uAdmin, K1, 'yangi', null, 'X', '500000005'); assert.equal(r.code, 'OZI_KOMPANIYA'); ok('taklif qiluvchi kompaniya a\'zosi o\'z taklifini qabul qila olmaydi');
r = await qabul(uNew, K1, 'yangi', null, 'Sub MChJ', '999000111'); assert.equal(r.code, 'INN_MOS_EMAS'); ok('taklifdagi INN dan boshqa INN rad etiladi');
r = await qabul(uNew, 'NOTOGRI-KOD', 'yangi', null, 'Sub', '500000005'); assert.equal(r.code, 'TAKLIF_RAD'); ok('noto\'g\'ri token → TAKLIF_RAD (umumiy)');
r = await qabul(uNew, K1, 'yangi', null, 'Sub MChJ', '500000005', '+998901112233');
assert.equal(r.ok, true); assert.equal(r.holat, 'faol'); assert.equal(r.yangi, true); assert.equal(r.rol, 'boss'); assert.equal(r.ulangan_tomon, 2);
const newK = r.kompaniya_id;
ok('happy path: yangi kompaniya yaratildi, qabul qiluvchi boss');
const az = await q('select rol, holat from public.t2_azolik where foydalanuvchi_id=$1', [uNew]);
assert.deepEqual(az, [{ rol: 'boss', holat: 'faol' }]); assert.equal(az.length, 1);
assert.equal(await cnt('select 1 from public.t2_azolik where foydalanuvchi_id=$1 and kompaniya_id=$2', [uNew, A]), 0);
ok('ESCALATION: qabul qiluvchi taklif qilgan kompaniya (A) da hech qanday a\'zolik olmaydi');
assert.equal(await cnt('select 1 from public.t2_shartnoma_tomon where id in ($1,$2) and tomon_kompaniya_id=$3', [P1, P1b, newK]), 2);
assert.equal(await cnt('select 1 from public.t2_shartnoma_tomon where tomon_kompaniya_id=$1 and kompaniya_id<>$2', [newK, A]), 0);
ok('t2_shartnoma_tomon avtomatik ulandi: tanlangan qator + A ning shu INN li boshqa qatori; boshqa tenant qatorlariga tegilmadi');
const al = await one('select * from public.t2_tomon_aloqa where id=$1', [aloqa1.id]);
assert.equal(al.holat, 'faol'); assert.equal(al.qabul_kompaniya_id, newK); assert.equal(al.kod_xesh, null); assert.equal(al.havola_holat, 'qabul');
ok('aloqa faol, token o\'chirildi (bir martalik)');
assert.ok(await cnt(`select 1 from public.t2_audit_log where kompaniya_id=$1 and amal='kompaniya_taklif_qabul'`, [A]) >= 1);
assert.ok(await cnt(`select 1 from public.t2_audit_log where kompaniya_id=$1 and amal='kompaniya_taklif_qabul'`, [newK]) >= 1);
assert.equal(await cnt(`select 1 from public.t2_obuna where kompaniya_id=$1`, [newK]), 1);
ok('audit: ikkala kompaniyada qator, bepul obuna');
assert.equal(await cnt(`select 1 from public.t2_outbox where mavzu='tomon.qabul' and aloqa_id=$1 and $2 = any(qabul_kompaniya_idlar)`, [aloqa1.id, A]), 1);
ok('outbox: tomon.qabul hodisasi taklif qiluvchiga (qabul_kompaniya_idlar) yo\'naltirildi');

// qayta ishlatish / idempotent qaytarish
r = await qabul(uNew2, K1, 'yangi', null, 'Sub MChJ', '500000005'); assert.equal(r.code, 'TAKLIF_RAD'); ok('ishlatilgan token qayta qabul qilinmaydi');
const opQ = randomUUID(); const K2 = 'IDEMP-TWO';
r = await yarat(uAdmin, A, P5, null, null, K2); assert.equal(r.ok, true);
const q1 = await qabul(uNew2, K2, 'yangi', null, 'Nazorat X', '700000007', null, opQ);
const q2 = await qabul(uNew2, K2, 'yangi', null, 'Nazorat X', '700000007', null, opQ);
assert.equal(q1.ok, true); assert.equal(q2.takror, true); assert.equal(q2.kompaniya_id, q1.kompaniya_id);
assert.equal(await cnt(`select 1 from public.t2_kompaniya where inn='700000007'`), 1); ok('idempotentlik: bir xil operation_id → bitta kompaniya');
r = await qabul(uNew3, K2, 'yangi', null, 'X', '700000007', null, opQ); assert.equal(r.code, 'OPERATION_CONFLICT'); ok('boshqa actor shu operation_id ni ishlata olmaydi (OPERATION_CONFLICT)');

// muddati o'tgan
const K3 = 'EXPIRED-3'; r = await yarat(uAdmin, A, P6, null, null, K3); assert.equal(r.ok, true);
await q(`update public.t2_tomon_aloqa set kod_muddati = now() - interval '1 minute' where id=$1`, [r.id]);
r = await qabul(uNew3, K3, 'yangi', null, 'Nazorat Y', '710000007'); assert.equal(r.code, 'TAKLIF_RAD'); ok('muddati o\'tgan token rad etiladi');
assert.equal((await call('t2_kompaniya_taklif_korish_v1', uNew3, hash(K3))).code, 'TAKLIF_RAD');
const royxat = await call('t2_kompaniya_taklif_royxat_v1', uAdmin, A);
assert.ok(royxat.takliflar.some((t) => t.muddati_otgan === true)); ok('royxat: muddati_otgan belgilanadi');
await throws42501('t2_kompaniya_taklif_royxat_v1', uB, A); ok('royxat: begona kompaniya ko\'ra olmaydi');
await throws42501('t2_kompaniya_taklif_royxat_v1', uUsta, A); ok('royxat: usta (boshqaruvchi emas) ko\'ra olmaydi');

// 4. INN mos: mavjud kompaniya
const K4 = 'INN-MATCH-4'; r = await yarat(uAdmin, A, P2, null, null, K4); assert.equal(r.ok, true);
// 4a. INN mavjud, lekin odam boshqaruvchi emas → ko'rik (avto-qo'shilmaydi), nom bo'yicha emas
r = await qabul(uNew3, K4, 'yangi', null, 'B Mavjud', '200000002');
assert.equal(r.holat, 'tekshiruvda'); assert.equal(r.sabab_turi, 'inn_mavjud');
assert.equal(await cnt('select 1 from public.t2_azolik where foydalanuvchi_id=$1', [uNew3]), 0);
ok('INN mavjud kompaniyaga to\'g\'ri keladi, lekin odam o\'sha kompaniya boshqaruvchisi emas → a\'zolik BERILMAYDI, superadmin ko\'rigi');
const rv = (await q(`select * from public.t2_kompaniya_royxat where manba='taklif' and actor_id=$1`, [uNew3]))[0];
assert.equal(rv.holat, 'kutilmoqda'); assert.equal(rv.nishon_kompaniya_id, B); assert.equal(rv.sabab_turi, 'inn_mavjud');
assert.equal((await one('select havola_holat from public.t2_tomon_aloqa where id=$1', [rv.aloqa_id])).havola_holat, 'tekshiruvda');
assert.equal((await qabul(uNew, K4, 'yangi', null, 'B', '200000002')).code, 'TAKLIF_RAD'); ok('ko\'rikdagi taklif boshqa odam tomonidan olinmaydi');
// eski tasdiqla/rad_et bu qatorga tegmaydi, superadmin ro'yxatida eski navbatda ko'rinmaydi
let t = await call('t2_kompaniya_royxat_tasdiqla_v1', uSuper, rv.id, randomUUID()); assert.equal(t.code, 'TAKLIF_TEKSHIRUVI');
t = await call('t2_kompaniya_royxat_rad_et_v1', uSuper, rv.id, 'x', randomUUID()); assert.equal(t.code, 'TAKLIF_TEKSHIRUVI');
assert.equal((await call('t2_kompaniya_royxat_royxat_v1', uSuper)).royxatlar.filter((x) => x.id === rv.id).length, 0);
assert.equal((await call('t2_kompaniya_royxat_royxat_v1', uNew3)).royxatlar.filter((x) => x.id === rv.id).length, 1);
ok('eski tasdiqla/rad_et taklif qatoriga TEGMAYDI; superadmin eski navbatida yo\'q, so\'rovchi o\'z holatini ko\'radi');
// ruxsatsiz qaror
t = await call('t2_kompaniya_taklif_tekshiruv_qaror_v1', uAdmin, rv.id, 'ulash', B, null, randomUUID()); assert.equal(t.code, 'SUPERADMIN_REQUIRED');
t = await call('t2_kompaniya_taklif_tekshiruv_qaror_v1', uNew3, rv.id, 'ulash', B, null, randomUUID()); assert.equal(t.code, 'SUPERADMIN_REQUIRED');
t = await call('t2_kompaniya_taklif_tekshiruv_royxat_v1', uAdmin); assert.equal(t.code, 'SUPERADMIN_REQUIRED');
ok('ESCALATION: superadmin bo\'lmagan (taklif qiluvchi ham, so\'rovchi ham) qaror qila olmaydi');
t = await call('t2_kompaniya_taklif_tekshiruv_royxat_v1', uSuper); assert.equal(t.royxatlar.length, 1); assert.equal(t.royxatlar[0].taklif_qiluvchi, 'A Pudrat');
t = await call('t2_kompaniya_taklif_tekshiruv_qaror_v1', uSuper, rv.id, 'ulash', C, null, randomUUID()); assert.equal(t.code, 'INN_MOS_EMAS');
ok('superadmin ham INN ga mos kelmaydigan kompaniyaga ulay olmaydi');
const opS = randomUUID();
t = await call('t2_kompaniya_taklif_tekshiruv_qaror_v1', uSuper, rv.id, 'ulash', B, 'tekshirildi', opS);
assert.equal(t.ok, true); assert.equal(t.kompaniya_id, B); assert.equal(t.ulangan_tomon, 1);
assert.deepEqual(await q(`select rol, holat from public.t2_azolik where foydalanuvchi_id=$1 and kompaniya_id=$2`, [uNew3, B]), [{ rol: 'boss', holat: 'faol' }]);
assert.equal((await one('select tomon_kompaniya_id t from public.t2_shartnoma_tomon where id=$1', [P2])).t, B);
assert.equal((await call('t2_kompaniya_taklif_tekshiruv_qaror_v1', uSuper, rv.id, 'ulash', B, 'tekshirildi', opS)).takror, true);
assert.equal((await one('select holat from public.t2_kompaniya_royxat where id=$1', [rv.id])).holat, 'tasdiqlandi');
ok('superadmin tasdiqi: so\'rovchi B da boss, P2 B ga ulandi, idempotent');
assert.equal(await cnt(`select 1 from public.t2_azolik where foydalanuvchi_id=$1 and kompaniya_id=$2`, [uNew3, A]), 0);
ok('ESCALATION: ko\'rikdan keyin ham A da a\'zolik yo\'q');

// 4b. INN mavjud va qabul qiluvchi o'sha kompaniya boshqaruvchisi → to'g'ridan ulash
const P8 = await party(A, shA, 'Yetkazuvchi', 'C mavjud tomon', '300000003'); const K5 = 'DIRECT-LINK-5';
r = await yarat(uAdmin, A, P8, null, null, K5); assert.equal(r.ok, true);
r = await qabul(uBusta, K5, 'mavjud', B, null, '300000003'); assert.equal(r.code, 'INN_MOS_EMAS'); ok('mavjud rejim: kompaniya INN si mos kelmasa rad');
r = await qabul(uB, K5, 'mavjud', C, null, '300000003'); assert.equal(r.code, 'RUXSAT_YOQ'); ok('mavjud rejim: o\'sha kompaniya boshqaruvchisi bo\'lmagan odam rad (RUXSAT_YOQ)');
r = await qabul(uNew, K5, 'mavjud', A, null, '300000003'); assert.equal(r.code, 'INN_MOS_EMAS'); ok('ESCALATION: mavjud rejimda taklif qiluvchi kompaniya (A) ni nishon qilib bo\'lmaydi');
r = await qabul(uC, K5, 'yangi', null, 'C Boshqa', '300000003');
assert.equal(r.ok, true); assert.equal(r.holat, 'faol'); assert.equal(r.yangi, false); assert.equal(r.kompaniya_id, C);
assert.equal(await cnt('select 1 from public.t2_kompaniya where inn=$1', ['300000003']), 1);
assert.equal((await one('select tomon_kompaniya_id t from public.t2_shartnoma_tomon where id=$1', [P8])).t, C);
ok('INN mos + odam o\'sha kompaniya boshqaruvchisi → yangi kompaniya YARATILMAYDI, mavjudiga ulandi');

// 4c. Noaniq (dublikat INN)
const K6 = 'AMBIG-SIX'; r = await yarat(uAdmin, A, P3, null, null, K6); assert.equal(r.ok, true);
r = await qabul(uAmb, K6, 'yangi', null, 'Dublikat', '400000004'); assert.equal(r.holat, 'tekshiruvda'); assert.equal(r.sabab_turi, 'noaniq');
assert.equal(await cnt('select 1 from public.t2_azolik where foydalanuvchi_id=$1', [uAmb]), 0);
const rvA = (await q(`select * from public.t2_kompaniya_royxat where actor_id=$1 and manba='taklif'`, [uAmb]))[0];
assert.equal(rvA.nishon_kompaniya_id, null); assert.equal(rvA.kandidatlar.length, 2);
ok('noaniq INN (2 ta kompaniya) → a\'zolik yo\'q, superadmin ko\'rigi, 2 nomzod');
t = await call('t2_kompaniya_taklif_tekshiruv_qaror_v1', uSuper, rvA.id, 'ulash', null, null, randomUUID()); assert.equal(t.code, 'INN_MOS_EMAS'); ok('noaniq: superadmin nomzodni ko\'rsatmasa ulanmaydi');
t = await call('t2_kompaniya_taklif_tekshiruv_qaror_v1', uSuper, rvA.id, 'rad', null, 'shubhali', randomUUID());
assert.equal(t.holat, 'rad_etildi'); assert.equal((await one('select holat, havola_holat from public.t2_tomon_aloqa where id=$1', [rvA.aloqa_id])).holat, 'rad');
assert.equal(await cnt('select 1 from public.t2_azolik where foydalanuvchi_id=$1', [uAmb]), 0); ok('rad: a\'zolik yo\'q, aloqa rad');

// 5. Nom bo'yicha hech qachon birlashmaydi
const P9 = await party(A, shA, 'Pudratchi', 'B Mavjud', null); const K7 = 'NAME-ONLY-7';
r = await yarat(uAdmin, A, P9, '810000008', null, K7); assert.equal(r.ok, true);
const uN = await user('nom-bir-xil');
r = await qabul(uN, K7, 'yangi', null, 'B Mavjud', '810000008'); assert.equal(r.ok, true); assert.equal(r.yangi, true); assert.notEqual(r.kompaniya_id, B);
assert.equal(await cnt('select 1 from public.t2_azolik where foydalanuvchi_id=$1 and kompaniya_id=$2', [uN, B]), 0);
ok('NOM bo\'yicha birlashtirish YO\'Q: bir xil nom, boshqa INN → alohida yangi kompaniya, B ga a\'zolik yo\'q');
const P10 = await party(A, shA, 'Pudratchi', 'Nomi bor INN yo\'q', null); r = await yarat(uAdmin, A, P10, null, null, 'NO-INN-10'); assert.equal(r.ok, true);
r = await qabul(await user('inn-siz'), 'NO-INN-10', 'yangi', null, 'Nomi', null); assert.equal(r.code, 'INN_KERAK'); ok('INN siz qabul rad (INN_KERAK) — nomga tayanib moslash yo\'q');

// 6. Tezlik cheklovi
const uRate = await user('rate-boss'); const KR = await komp('Rate Co', '910000009'); await azo(uRate, KR, 'boss');
let kop = null;
for (let i = 0; i < 12; i++) { const x = await yarat(uRate, KR, null, null, 'Tomon ' + i, 'RATE-' + i, randomUUID(), 'Pudratchi', 'Subpudratchi'); if (!x.ok) { kop = x; break; } }
assert.equal(kop?.code, 'KOP_TAKLIF'); ok('taklif yaratish: soatiga 10 tadan keyin KOP_TAKLIF');
const uBrute = await user('brute');
for (let i = 0; i < 10; i++) assert.equal((await qabul(uBrute, 'BAD-' + i, 'yangi', null, 'X', '123456789')).code, 'TAKLIF_RAD');
assert.equal((await qabul(uBrute, K7 + 'Z', 'yangi', null, 'X', '123456789')).code, 'KOP_XATO');
assert.equal((await call('t2_kompaniya_taklif_korish_v1', uBrute, hash('Q'))).code, 'KOP_XATO');
ok('noto\'g\'ri token urinishlari: 10 tadan keyin KOP_XATO (qabul va ko\'rish)');

// 7. Bekor + boshqa kompaniya bekor qila olmaydi
const P11 = await party(A, shA, 'Pudratchi', 'Bekor', '820000008'); r = await yarat(uAdmin, A, P11, null, null, 'CANCEL-11'); assert.equal(r.ok, true);
await throws42501('t2_kompaniya_taklif_bekor_v1', uB, A, r.id);
let bk = await call('t2_kompaniya_taklif_bekor_v1', uC, C, r.id); assert.equal(bk.code, 'TOPILMADI'); ok('begona tenant taklifni bekor qila olmaydi');
bk = await call('t2_kompaniya_taklif_bekor_v1', uAdmin, A, r.id); assert.equal(bk.ok, true);
assert.equal((await qabul(await user('late'), 'CANCEL-11', 'yangi', null, 'Bekor', '820000008')).code, 'TAKLIF_RAD'); ok('bekor qilingan token ishlamaydi');
const tm = await call('t2_kompaniya_taklif_tomonlar_v1', uAdmin, A); assert.ok(tm.tomonlar.every((x) => x.id !== P1)); assert.ok(tm.tomonlar.some((x) => x.id === P7 || x.id === P4));
await throws42501('t2_kompaniya_taklif_tomonlar_v1', uC, A); ok('tomonlar ro\'yxati: ulangan qatorlar chiqmaydi, begona tenant ko\'ra olmaydi');

// 8. Kompaniya ochish cheklovi (3 / 30 kun)
const uMany = await user('kop-kompaniya'); const uAdm2 = await user('a-admin-2'); await azo(uAdm2, A, 'rahbar');
for (let i = 0; i < 4; i++) {
  const p = await party(A, shA, 'Pudratchi', 'Kop ' + i, '83000000' + i); const k = 'MANY-' + i; await yarat(uAdm2, A, p, null, null, k, randomUUID(), 'Pudratchi', '', 7).then((x) => assert.equal(x.ok, true, JSON.stringify(x)));
  const x = await qabul(uMany, k, 'yangi', null, 'Kop ' + i, '83000000' + i);
  if (i < 3) assert.equal(x.ok, true); else assert.equal(x.code, 'KOP_KOMPANIYA');
}
ok('bir odam taklif orqali 30 kunda 3 tadan ko\'p kompaniya ocholmaydi (KOP_KOMPANIYA)');

// 9. Hodisalar o'zgarmas
await assert.rejects(q('update public.t2_tomon_hodisa set matn=$1', ['x'])); ok('t2_tomon_hodisa o\'zgarmas jurnal');
console.log(`PASS ${n} guruh`);
await db.close();
