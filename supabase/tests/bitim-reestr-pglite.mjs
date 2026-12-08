// T2-BITIM-REESTR — 20270212001900_t2_bitim_reestr_v1 pglite qabul testi (prodga TEGMAYDI). Haqiqiy migratsiya yuklanadi.
// Asosiy isbot (egasi 08.12 #1): obyekt ichida har kim FAQAT o'zi tomon bo'lgan bitimni ko'radi; yetkazuvchi pudrat bitimi summasini ko'rmaydi.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/bitim-reestr-pglite.mjs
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
  assert.ok(best > 0, "oxiri yo'q: " + start);
  return src.slice(i, best + bl);
};
const q = async (t, p = []) => (await db.query(t, p)).rows;
const one = async (t, p = []) => (await q(t, p))[0];
const call = async (fn, ...a) => (await one(`select public.${fn}(${a.map((_, i) => '$' + (i + 1)).join(',')}) as r`, a)).r;
const rejects = async (fn, ...a) => { await assert.rejects(() => call(fn, ...a), (e) => /faol a'zosi emas|42501/.test(String(e.message) + (e.code || ''))); };
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text unique, ism text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, faol boolean not null default true, turi text not null default 'tashkilot');
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint references public.t2_foydalanuvchi(id),
    kompaniya_id bigint references public.t2_kompaniya(id), rol text not null, holat text not null default 'faol');
  create table public.t2_obyekt(id bigint generated always as identity primary key, kompaniya_id bigint, nom text, tur text, hudud text, manzil text,
    holat text default 'faol', loyiha_id bigint, yakuniy_qabul_sana date);
  create table public.t2_obyekt_foydalanuvchi_ruxsat(id bigint generated always as identity primary key, obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, nom text, holat text default 'faol',
    summa_bez_nds numeric, zakazchik_kompaniya_id bigint, zakazchik_toliq_nom text);
  create table public.t2_shartnoma_bog(id bigint generated always as identity primary key, obyekt_id bigint, shartnoma_id bigint, holat text default 'faol');
  create table public.t2_shartnoma_tomon(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, rol text,
    tomon_kompaniya_id bigint, nom text, tartib integer);
  create table public.t2_tomon_aloqa(id bigint generated always as identity primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint,
    taklif_rol text, qabul_rol text, turi text default 'shartnoma', nom text, qabul_nom text, holat text default 'faol');
  create table public.t2_tomon_resurs(kalit text primary key, amallar text[], faol boolean default true);
  insert into public.t2_tomon_resurs values ('shartnoma_xulosa','{korish}',true),('f2','{korish,tafsilot}',true),('tolov_holati','{korish}',true);
  create table public.t2_tomon_grant(id bigint generated always as identity primary key, aloqa_id bigint, beruvchi_kompaniya_id bigint, oluvchi_kompaniya_id bigint,
    resurs text, amallar text[] default '{korish}', loyiha_id bigint, obyekt_id bigint, shartnoma_id bigint, holat text default 'faol');
  create table public.t2_tomon_vakolat(id bigint generated always as identity primary key, aloqa_id bigint, vakil_kompaniya_id bigint, beruvchi_kompaniya_id bigint,
    obyekt_id bigint, resurslar text[], amallar text[], holat text default 'faol');
  create table public.t2_akt(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, shartnoma_id bigint, tur text, holat text);
  create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, summa numeric, holat text default 'faol');
  create table public.t2_tomon_tolov(id bigint generated always as identity primary key, aloqa_id bigint, obyekt_id bigint, summa numeric, holat text);
  create table public.t2_sub_topshiriq(id bigint generated always as identity primary key, kompaniya_id bigint, sub_kompaniya_id bigint, aloqa_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_sub_akt(id bigint generated always as identity primary key, kompaniya_id bigint, sub_kompaniya_id bigint, aloqa_id bigint, obyekt_id bigint, holat text);
  create table public.t2_buyurtma(id bigint generated always as identity primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, aloqa_id bigint, obyekt_id bigint, holat text);
  create table public.t2_lab_sinov_sorov(murojaat_id bigint primary key, kompaniya_id bigint, lab_kompaniya_id bigint, obyekt_id bigint, natija text, protokol_raqam text);
`);
await db.exec(extract(await sql('20260914120000_t2_platforma_superadmin_context_v1.sql'), 'create or replace function public.t2_platforma_superadmin(', ['\n$$;']));
await db.exec(extract(await sql('20260905150000_t2_actor_azo_tekshir_for_share_regression_fix.sql'), 'create or replace function public.t2_actor_kompaniya_azo_tekshir(', ['\nend $function$;']));
// Ruxsat stub: company.read = faol a'zo (haqiqiy t2_require_permission_v2 kabi, a'zo bo'lmasa 42501).
await db.exec(`create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language plpgsql as $$
  begin perform public.t2_actor_kompaniya_azo_tekshir(p_k, p_a); end $$;`);
await db.exec(extract(await sql('20261108000000_t2_ekotizim_f1_yadro_v1.sql'), 'create or replace function public._t2_obyekt_doira_ok(', ['\nend $$;']));
const nazorat = await sql('20261218300000_t2_nazorat_uch_tur_v1.sql');
await db.exec(extract(nazorat, 'create or replace function public._t2_tomon_ruxsat_togri(', ['\n$f$;']));
await db.exec(extract(nazorat, 'create or replace function public.t2_tomon_ruxsat_bor(', ['\n$f$;']));

const user = async (l) => (await one('insert into public.t2_foydalanuvchi(login, ism) values ($1,$1) returning id', [l])).id;
const komp = async (nom) => (await one('insert into public.t2_kompaniya(nom) values ($1) returning id', [nom])).id;
const azo = async (u, k, rol) => { await q('insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values ($1,$2,$3)', [u, k, rol]); };

// NEW TIMES zanjiri (sintetik): Direksiya ↔ NT (pudrat), NT ↔ Sub, NT ↔ Yetkazuvchi, NT ↔ Laboratoriya, NT ↔ Loyihachi (mualliflik nazorati);
// Texnadzor — Direksiya tayinlagan vakil (t2_tomon_vakolat); Begona — NT bilan to'g'ridan texnadzor aloqasi bor, lekin bitim tomoni emas; SINOV — chiqariladi.
const PLAT = await komp('Platforma'), NT = await komp('NEW TIMES'), DIR = await komp('Direksiya'), SUB = await komp('Sub MChJ'),
  YET = await komp('Beton yetkazuvchi'), LAB = await komp('Laboratoriya'), BEG = await komp('Begona'), LOY = await komp('Loyiha instituti'),
  TEX = await komp('Texnadzor MChJ'), SNV = await komp('SINOV — Yetkazuvchi (test)');
const uSuper = await user('super'), uNT = await user('nt_boss'), uUsta = await user('nt_usta'), uDir = await user('dir'), uSub = await user('sub'),
  uYet = await user('yet'), uLab = await user('lab'), uBeg = await user('beg'), uLoy = await user('loy'), uTex = await user('tex');
await azo(uSuper, PLAT, 'superadmin'); await azo(uNT, NT, 'boss'); await azo(uUsta, NT, 'usta'); await azo(uDir, DIR, 'boss');
await azo(uSub, SUB, 'boss'); await azo(uYet, YET, 'boss'); await azo(uLab, LAB, 'boss'); await azo(uBeg, BEG, 'boss');
await azo(uLoy, LOY, 'boss'); await azo(uTex, TEX, 'boss');
const OB = (await one(`insert into public.t2_obyekt(kompaniya_id, nom, tur) values ($1,'Amfiteatr','bino') returning id`, [NT])).id;
const OB2 = (await one(`insert into public.t2_obyekt(kompaniya_id, nom) values ($1,'Ko''l') returning id`, [NT])).id;
const OBS = (await one(`insert into public.t2_obyekt(kompaniya_id, nom) values ($1,'SINOV obyekt — test') returning id`, [NT])).id;
const SH = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom, summa_bez_nds) values ($1,'№3','Amfiteatr majmuasi', 1234567.89) returning id`, [NT])).id;
const SH2 = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom, summa_bez_nds, zakazchik_toliq_nom) values ($1,'№5','1-lot', 500, 'DKS Direksiya (tashqi)') returning id`, [NT])).id;
const SHS = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom, summa_bez_nds) values ($1,'SINOV-1','SINOV test shartnoma', 1) returning id`, [NT])).id;
await q('insert into public.t2_shartnoma_bog(obyekt_id, shartnoma_id) values ($1,$2),($3,$4),($5,$4),($6,$7)', [OB, SH, OB, SH2, OB2, OBS, SHS]);
const alo = async (t, qb, tr, qr) => (await one('insert into public.t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol) values ($1,$2,$3,$4) returning id', [t, qb, tr, qr])).id;
const aDir = await alo(NT, DIR, 'pudratchi', 'zakazchik'), aSub = await alo(NT, SUB, 'pudratchi', 'subpudratchi'),
  aYet = await alo(NT, YET, 'pudratchi', 'taminotchi'), aLab = await alo(NT, LAB, 'pudratchi', 'laboratoriya'), aTex = await alo(NT, BEG, 'pudratchi', 'texnadzor'),
  aLoy = await alo(NT, LOY, 'pudratchi', 'loyihachi'), aSnv = await alo(NT, SNV, 'pudratchi', 'taminotchi');
const grant = (a, ol, res, ob, sh) => q('insert into public.t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, obyekt_id, shartnoma_id) values ($1,$2,$3,$4,$5,$6)', [a, NT, ol, res, ob, sh]);
await grant(aDir, DIR, 'shartnoma_xulosa', null, SH); await grant(aSub, SUB, 'f2', OB, null); await grant(aSub, SUB, 'f2', OB2, null);
await grant(aYet, YET, 'tolov_holati', OB, null); await grant(aLab, LAB, 'f2', OB, null); await grant(aTex, BEG, 'f2', OB, null);
await grant(aLoy, LOY, 'f2', OB, null); await grant(aSnv, SNV, 'f2', OB, null);
// Ijro dalillari (holat chizig'i hosilasi uchun)
await q(`insert into public.t2_akt(kompaniya_id, obyekt_id, shartnoma_id, tur, holat) values ($1,$2,$3,'f2','tasdiqlangan')`, [NT, OB, SH]);
await q(`insert into public.t2_sub_topshiriq(kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id) values ($1,$2,$3,$4)`, [NT, SUB, aSub, OB]);
await q(`insert into public.t2_buyurtma(kompaniya_id, ijrochi_kompaniya_id, aloqa_id, obyekt_id, holat) values ($1,$2,$3,$4,'topshirildi')`, [NT, YET, aYet, OB]);
await q(`insert into public.t2_tomon_tolov(aloqa_id, obyekt_id, summa, holat) values ($1,$2,100,'tasdiqlangan')`, [aYet, OB]);

await db.exec(await sql('20270212001900_t2_bitim_reestr_v1.sql'));
await db.exec(await sql('20270212001900_t2_bitim_reestr_v1.acceptance.sql'));
await db.exec(await sql('20270212001900_t2_bitim_reestr_v1.sql')); // qayta qo'llash xavfsiz (if not exists / on conflict)

// 1. Grantlar, katalog
for (const f of ['t2_bitim_royxat_v1(bigint,bigint,bigint)', 't2_bitim_ol_v1(bigint,bigint,bigint)', 't2_obyekt_pasport_v1(bigint,bigint,bigint)', 't2_bitim_backfill_v1(bigint,bigint,boolean,uuid)', '_t2_bitim_holat_v1(bigint)', '_t2_bitim_vakillar_v1(bigint)']) {
  const r = await one(`select has_function_privilege('anon','public.${f}','execute') a, has_function_privilege('authenticated','public.${f}','execute') u, has_function_privilege('service_role','public.${f}','execute') s`);
  assert.deepEqual([r.a, r.u, r.s], [false, false, true], f);
}
assert.deepEqual((await q('select kalit from public.t2_bitim_turi where faol order by tartib')).map((r) => r.kalit), ['pudrat', 'subpudrat', 'yetkazib_berish', 'laboratoriya']);
assert.deepEqual((await q('select kalit from public.t2_bitim_kirish_usul where faol order by tartib')).map((r) => r.kalit), ['havola', 'telegram']);
assert.equal((await one(`select public._t2_bitim_sinovmi_v1('SINOV — Yetkazuvchi (test)') a, public._t2_bitim_sinovmi_v1('Testo-beton') b`)).b, false);
ok('grantlar faqat service_role; katalog 4 tur; kirish: havola + telegram (sms o\'rni yopiq); sinov so\'z qoidasi');

// 2. Backfill: superadmin, dry-run sukut, hech narsa yozmaydi; SINOV chiqariladi
assert.equal((await call('t2_bitim_backfill_v1', uNT, NT, true, null)).code, 'SUPERADMIN_REQUIRED');
let r = await call('t2_bitim_backfill_v1', uSuper, NT, true, null);
assert.equal(r.ok, true); assert.equal(r.dry_run, true);
assert.deepEqual(r.turlar, { pudrat: 2, subpudrat: 1, yetkazib_berish: 1, laboratoriya: 1 });
assert.equal(r.yangi, 5); assert.equal(r.tomon_qatorlari, 12, '5×2 + 2 nazoratchi (loyihachi)');
const sabab = Object.fromEntries(r.otkazildi.map((x) => [x.manba_jadval + ':' + x.manba_id, x.sabab]));
assert.equal(sabab['t2_shartnoma:' + SHS], 'sinov'); assert.equal(sabab['t2_tomon_aloqa:' + aSnv], 'sinov');
assert.match(sabab['t2_tomon_aloqa:' + aTex], /vakili/); assert.match(sabab['t2_tomon_aloqa:' + aDir], /kirish kanali/);
assert.equal(sabab['t2_tomon_aloqa:' + aLoy], undefined, 'loyihachi nazoratchi o\'rni sifatida ishlatildi');
assert.equal(Number((await one('select count(*) c from public.t2_bitim')).c), 0);
const p1 = r.royxat.find((x) => x.manba_id === SH && x.manba_jadval === 't2_shartnoma');
assert.equal(p1.buyurtmachi_kompaniya_id, DIR, 'buyurtmachi shartnoma_xulosa grantli aloqadan');
assert.deepEqual(p1.qoshimcha_tomonlar, [{ rol: 'nazoratchi', kompaniya_id: LOY }]);
const p2 = r.royxat.find((x) => x.manba_id === SH2 && x.manba_jadval === 't2_shartnoma');
assert.equal(p2.buyurtmachi_kutilmoqda, true); assert.deepEqual(p2.obyektlar, [OB, OB2], 'ko\'p obyektli shartnoma — bitta nomzod');
assert.equal((await call('t2_bitim_backfill_v1', uSuper, NT, false, null)).code, 'OPERATION_ID_REQUIRED');
ok('backfill: dry-run sukut (0 qator), 5 nomzod, SINOV/texnadzor/zakazchik sabab bilan o\'tkazildi, loyihachi — nazoratchi');

const op = randomUUID();
r = await call('t2_bitim_backfill_v1', uSuper, NT, false, op);
assert.equal(r.yangi, 5); assert.equal(Number((await one('select count(*) c from public.t2_bitim_tomon')).c), 12);
r = await call('t2_bitim_backfill_v1', uSuper, NT, false, randomUUID());
assert.equal(r.yangi, 0, 'idempotent'); assert.equal(Number((await one('select count(*) c from public.t2_bitim_tomon')).c), 12);
const bid = async (jadval, manba) => (await one('select id from public.t2_bitim where manba_jadval=$1 and manba_id=$2', [jadval, manba])).id;
const BP = await bid('t2_shartnoma', SH), BP2 = await bid('t2_shartnoma', SH2), BS = await bid('t2_tomon_aloqa', aSub), BY = await bid('t2_tomon_aloqa', aYet), BL = await bid('t2_tomon_aloqa', aLab);
assert.equal((await one('select ota_bitim_id o from public.t2_bitim where id=$1', [BS])).o, null, 'obyektda 2 pudrat — ota noaniq, bog\'lanmaydi');
const kut = await one(`select holat, kirish_usuli, kompaniya_id from public.t2_bitim_tomon where bitim_id=$1 and rol='buyurtmachi'`, [BP2]);
assert.deepEqual([kut.holat, kut.kirish_usuli, kut.kompaniya_id], ['kutilmoqda', 'havola', null], 'Direksiya havola bilan chaqiriladi, kompaniya yaratilmaydi');
assert.equal(Number((await one(`select count(*) c from public.t2_kompaniya`)).c), 10, 'backfill kompaniya yaratmaydi');
ok('backfill haqiqiy yurish: 5 bitim, 12 tomon; qayta yurish 0; kirmagan buyurtmachi — havola o\'rni');

// 3. KO'RINISH QOIDASI
const ids = (x) => x.bitimlar.map((b) => b.id).sort((a, b) => a - b);
const srt = (a) => [...a].sort((x, y) => x - y);
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uNT, NT, null)), srt([BP, BP2, BS, BY, BL]));
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uDir, DIR, null)), [BP]);
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uSub, SUB, null)), [BS]);
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uYet, YET, null)), [BY]);
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uLab, LAB, null)), [BL]);
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uLoy, LOY, null)), srt([BP, BP2]), 'loyihachi — pudratlarda nazoratchi');
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uBeg, BEG, null)), [], 'NT bilan texnadzor aloqasi bor, lekin bitim tomoni emas');
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uTex, TEX, null)), [], 'vakolat yo\'q');
ok('ro\'yxat: har kim faqat o\'zi tomon bo\'lgan bitimni ko\'radi (NT 5, Direksiya 1, Sub 1, Yetkazuvchi 1, Lab 1, Loyihachi 2, Begona 0)');

// Yetkazuvchi pudrat bitimini va uning SUMMASINI ko'rmaydi
const yetR = await call('t2_bitim_royxat_v1', uYet, YET, null);
assert.ok(!JSON.stringify(yetR).includes('1234567'), 'yetkazuvchi ro\'yxatida pudrat summasi yo\'q');
assert.ok(!JSON.stringify(yetR).includes('summa'), 'ro\'yxatda summa maydoni umuman yo\'q');
assert.deepEqual(await call('t2_bitim_ol_v1', uYet, YET, BP), { ok: false, code: 'TOPILMADI' });
assert.deepEqual(await call('t2_bitim_ol_v1', uSub, SUB, BP), { ok: false, code: 'TOPILMADI' });
assert.deepEqual(await call('t2_bitim_ol_v1', uDir, DIR, BY), { ok: false, code: 'TOPILMADI' }, 'buyurtmachi pudratchining yetkazish bitimini ko\'rmaydi');
await rejects('t2_bitim_ol_v1', uYet, NT, BP);   // boshqa kompaniya nomidan so'rash — a'zo emas
await rejects('t2_bitim_royxat_v1', uYet, NT, null);
ok('yetkazuvchi pudrat bitimini ham, summasini ham ko\'rmaydi; begona kompaniya nomidan so\'rov 42501');

// Summa: egasi ko'radi; Direksiya — shartnoma_xulosa granti bilan; nazoratchi (loyihachi) — granti yo'q, summasiz.
let b = (await call('t2_bitim_ol_v1', uNT, NT, BP)).bitim;
assert.equal(Number(b.summa_qqs_siz), 1234567.89); assert.equal(b.mening_rolim, 'ijrochi'); assert.equal(b.egasimi, true);
assert.deepEqual(b.asboblar, ['smeta', 'fakt', 'aosr', 'f2', 'nakopitelniy', 'pul']);
assert.deepEqual(b.holat_chizigi.qadamlar.map((x) => x.bajarildi), [true, true, true, false]); assert.equal(b.holat_chizigi.joriy, 'tolov');
b = (await call('t2_bitim_ol_v1', uDir, DIR, BP)).bitim;
assert.equal(Number(b.summa_qqs_siz), 1234567.89, 'grant orqali'); assert.equal(b.mening_rolim, 'buyurtmachi'); assert.deepEqual(b.asboblar, ['zakazchik']);
assert.deepEqual(b.tomonlar.map((t) => t.nom), ['Direksiya', 'NEW TIMES', 'Loyiha instituti']);
await q(`update public.t2_tomon_grant set holat='bekor' where aloqa_id=$1`, [aDir]);
b = (await call('t2_bitim_ol_v1', uDir, DIR, BP)).bitim;
assert.equal('summa_qqs_siz' in b, false, 'grant bekor -> summa yo\'q (bitim sarlavhasi qoladi)');
await q(`update public.t2_tomon_grant set holat='faol' where aloqa_id=$1`, [aDir]);
b = (await call('t2_bitim_ol_v1', uLoy, LOY, BP)).bitim;
assert.equal(b.mening_rolim, 'nazoratchi'); assert.equal('summa_qqs_siz' in b, false); assert.deepEqual(b.asboblar, ['loyihachi']);
b = (await call('t2_bitim_ol_v1', uYet, YET, BY)).bitim;
assert.equal('summa_qqs_siz' in b, false); assert.deepEqual(b.asboblar, ['yetkazuvchi']);
assert.deepEqual(b.holat_chizigi.qadamlar.map((x) => x.bajarildi), [true, true, true, true]); assert.equal(b.holat_chizigi.joriy, null);
b = (await call('t2_bitim_ol_v1', uNT, NT, BP2)).bitim;
assert.equal(b.tomonlar.find((t) => t.rol === 'buyurtmachi').nom, 'DKS Direksiya (tashqi)');
assert.equal(b.tomonlar.find((t) => t.rol === 'buyurtmachi').holat, 'kutilmoqda');
ok('bitta bitim: summa faqat egasi yoki shartnoma_xulosa granti; nazoratchi summasiz; holat chizig\'i manbadan; tashqi tomon nomi shartnomadan');

// Texnadzor = Direksiya tayinlagan vakil (t2_tomon_vakolat). Bitimni ko'radi; pulni faqat Direksiya vakolatda bersa.
const vak = (await one(`insert into public.t2_tomon_vakolat(aloqa_id, vakil_kompaniya_id, beruvchi_kompaniya_id, obyekt_id, resurslar, amallar)
                         values ($1,$2,$3,$4,'{aosr,f2}','{korish,texnik_qaror}') returning id`, [aDir, TEX, DIR, OB])).id;
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uTex, TEX, null)), [BP], 'faqat tayinlagan buyurtmachining pudrat bitimi (BP2 buyurtmachisi hali kirmagan)');
b = (await call('t2_bitim_ol_v1', uTex, TEX, BP)).bitim;
assert.equal(b.mening_rolim, 'vakil'); assert.equal('summa_qqs_siz' in b, false, 'Direksiya pulni vakolatda bermagan');
assert.deepEqual(b.asboblar, ['nazorat', 'zakazchik']);
assert.deepEqual(b.tomonlar.filter((t) => t.rol === 'vakil').map((t) => [t.nom, t.vakil_qilgan]), [['Texnadzor MChJ', 'Direksiya']]);
assert.deepEqual(await call('t2_bitim_ol_v1', uTex, TEX, BY), { ok: false, code: 'TOPILMADI' });
assert.equal((await call('t2_bitim_ol_v1', uNT, NT, BP)).bitim.tomonlar.some((t) => t.rol === 'vakil'), true, 'pudratchi texnadzorni ko\'radi');
await q(`update public.t2_tomon_vakolat set resurslar='{aosr,f2,shartnoma_xulosa}' where id=$1`, [vak]);
assert.equal(Number((await call('t2_bitim_ol_v1', uTex, TEX, BP)).bitim.summa_qqs_siz), 1234567.89, 'Direksiya ko\'rsatgan joyda — ko\'radi');
await q(`update public.t2_tomon_vakolat set holat='bekor' where id=$1`, [vak]);
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uTex, TEX, null)), [], 'vakolat bekor -> ko\'rinmaydi');
ok('texnadzor: buyurtmachi vakili (vakolat) — bitimni ko\'radi, pulni faqat buyurtmachi bergan joyda; vakolat bekor -> yo\'q');

// Ko'p-ko'p obyekt: bitta bitim har obyektda ko'rinadi; egasi tomonda dala roli faqat ruxsatli obyekt
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uNT, NT, OB2)), srt([BP2, BS]));
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uNT, NT, OB)), srt([BP, BP2, BS, BY, BL]));
assert.deepEqual((await call('t2_bitim_ol_v1', uSub, SUB, BS)).bitim.obyektlar.map((o) => o.id), [OB, OB2]);
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uSub, SUB, OB2)), [BS]);
assert.deepEqual(ids(await call('t2_bitim_royxat_v1', uUsta, NT, OB)), [], 'usta: obyekt ruxsati yo\'q');
await q('insert into public.t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id) values ($1,$2)', [OB, uUsta]);
assert.equal((await call('t2_bitim_royxat_v1', uUsta, NT, OB)).bitimlar.length, 5);
ok('ko\'p-ko\'p: bitta bitim (BP2, BS) har obyektida ko\'rinadi; dala roli faqat ruxsatli obyekt');

// 4. Obyekt pasporti
let p = await call('t2_obyekt_pasport_v1', uYet, YET, OB);
assert.equal(p.ok, true); assert.equal(p.pasport.egasimi, false); assert.equal(p.pasport.mening_bitimlarim, 1); assert.equal(p.pasport.bosqich, 'qurilish');
assert.ok(!JSON.stringify(p).includes('summa'));
assert.deepEqual(await call('t2_obyekt_pasport_v1', uBeg, BEG, OB), { ok: false, code: 'TOPILMADI' });
await q(`insert into public.t2_obyekt_pasport(obyekt_id, bosqich) values ($1,'qabul')`, [OB]);
p = await call('t2_obyekt_pasport_v1', uNT, NT, OB);
assert.equal(p.pasport.bosqich, 'qabul'); assert.equal(p.pasport.bosqich_hosila, false); assert.equal(p.pasport.egasimi, true); assert.equal(p.pasport.mening_bitimlarim, 5);
ok('obyekt pasporti: tomon yoki egasi ko\'radi, begona yo\'q; bosqich pasportdan yoki hosila; pulsiz');

// 5. Rollback toza
await db.exec(await sql('20270212001900_t2_bitim_reestr_v1.rollback.sql'));
assert.equal(Number((await one(`select count(*) c from pg_proc where proname like '%t2_bitim%' or proname = 't2_obyekt_pasport_v1'`)).c), 0);
assert.equal(Number((await one(`select count(*) c from pg_class where relname like 't2_bitim%' or relname = 't2_obyekt_pasport'`)).c), 0);
ok('rollback: hamma obyekt o\'chdi');

console.log(`bitim-reestr-pglite: ${n} ta tekshiruv o'tdi`);
