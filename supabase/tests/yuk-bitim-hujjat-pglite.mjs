// T2-YUK-BITIM-HUJJAT — 20270212013400_t2_yuk_bitim_hujjat_v1 pglite qabul testi (prodga TEGMAYDI). Haqiqiy migratsiya fayli to'liq yuklanadi;
// t2_yb_* yordamchilari asl migratsiyalardan (20261201000000) kesib olinadi, jadvallar — minimal stub (faqat ishlatiladigan ustunlar).
// Isbot: rol bo'yicha ko'rinish (yuk egasi, firma dispetcheri, firma haydovchisi, begona), pul faqat yuk egasi va tashuvchiga, bir marta kiritish
// (reys/mashina/haydovchi), yopilgan reys o'zgarmaydi, idempotentlik, bitim reestriga yozish (firma) va yakka rad, sverka davri va ruxsati.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/yuk-bitim-hujjat-pglite.mjs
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
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text unique, ism text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, toliq_nom text, inn text, manzil text, rahbar text,
    bank text, hisob_raqam text, mfo text, telefon text);
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text not null default 'faol');
  -- Ruxsat stub: faol a'zo -> procurement.* va logistics.dispatch (haqiqiy konstruktor emas, faqat a'zolik).
  create function public.t2_permission_allowed_v2(p_k bigint, p_a bigint, p_p text) returns boolean language sql stable as $$
    select exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and holat = 'faol'
      and (p_p like 'procurement.%' and rol in ('boss','taminotchi') or p_p = 'logistics.dispatch' and rol in ('boss','dispetcher'))) $$;
  create table public.t2_buyurtma(id bigint generated always as identity primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, holat text);
  create table public.t2_yb_operation(actor_id bigint not null, operation_id uuid not null, amal text not null, natija jsonb not null, yaratildi timestamptz default now(), primary key (actor_id, operation_id));
  create table public.t2_yb_tashuvchi(id bigint generated always as identity primary key, foydalanuvchi_id bigint unique, kompaniya_id bigint, tur text, ism text, telefon text, holat text not null default 'faol');
  create table public.t2_yb_mashina(id bigint generated always as identity primary key, tashuvchi_id bigint, davlat_raqami text, turi text default 'yuk', yuk_t numeric, yuk_m3 numeric, holat text default 'faol');
  create table public.t2_yb_haydovchi(id bigint generated always as identity primary key, tashuvchi_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_yb_yuk(id bigint generated always as identity primary key, kompaniya_id bigint, nom text, yuk_turi text default 'sochma', tonna numeric, hajm_m3 numeric,
    a_nom text, b_nom text, masofa_km numeric, sana_dan date, sana_gacha date, elon_vaqt timestamptz, yopildi_vaqt timestamptz, holat text, buyurtma_id bigint, izoh text);
  create table public.t2_yb_bron(id bigint generated always as identity primary key, yuk_id bigint, tashuvchi_id bigint, mashina_id bigint, narx_qqs_siz numeric, qqs_foiz numeric,
    tolov_shakli text default 'otkazma', qabul_kod text default '1234', holat text default 'bron', qadam text default 'bron', haydovchi_id bigint, tayinlandi_vaqt timestamptz,
    keldi_vaqt timestamptz, yuklandi_vaqt timestamptz, yetkazildi_vaqt timestamptz, qabul_nom text, imzo_r2_kalit text, yaratildi timestamptz default now());
  create table public.t2_yb_dalil(id bigint generated always as identity primary key, bron_id bigint, tur text);
  create table public.t2_yb_hodisa(id bigint generated always as identity primary key, yuk_id bigint, bron_id bigint, tur text, actor_id bigint, meta jsonb);
  create table public.t2_yb_sozlama(kalit text primary key, qiymat jsonb);
  create table public.t2_bitim_turi(kalit text primary key, nom text, nom_ru text, buyurtmachi_rol text, ijrochi_rol text, bosqichlar jsonb, asboblar jsonb,
    manba_jadvallar text[], hayot_bosqichlari text[], tartib integer, faol boolean default true);
  create table public.t2_bitim(id bigint generated always as identity primary key, turi text references public.t2_bitim_turi(kalit), egasi_kompaniya_id bigint, manba_jadval text not null,
    manba_id bigint not null, nom text, holat text not null default 'faol', yaratdi_actor_id bigint, operation_id uuid, yaratildi timestamptz default now(),
    constraint t2_bitim_manba_jadval_check check (manba_jadval in ('t2_shartnoma','t2_tomon_aloqa','t2_buyurtma','t2_lab_sinov_sorov','t2_sotuv_bitim','mustaqil')));
  create unique index t2_bitim_manba_uidx on public.t2_bitim (manba_jadval, manba_id);
  create table public.t2_bitim_tomon(id bigint generated always as identity primary key, bitim_id bigint, rol text, kompaniya_id bigint, holat text default 'faol');
  create unique index t2_bitim_tomon_uidx on public.t2_bitim_tomon (bitim_id, rol, coalesce(kompaniya_id, 0));
  create table public.t2_bitim_karta(id bigint generated always as identity primary key, bitim_id bigint, qadam text, turi text, holat text, bajardi_rol text, bajardi_usul text, bajarildi timestamptz);
`);
const yb = await sql('20261201000000_t2_yuk_birjasi_v1.sql');
for (const f of ['_t2_yb_son(', '_t2_yb_matn(', '_t2_yb_sana(', '_t2_yb_takror(', '_t2_yb_saqla_op(', '_t2_yb_hodisa(', '_t2_yb_tashuvchi_ruxsat(']) {
  await db.exec(extract(yb, 'create or replace function public.' + f, ['\nend $$;', '\n$$;']));
}
// Haqiqiy migratsiya — to'liq fayl.
await db.exec(await sql('20270212013400_t2_yuk_bitim_hujjat_v1.sql'));
ok('migratsiya yuklandi');

const user = async (l) => (await one('insert into public.t2_foydalanuvchi(login, ism) values ($1,$1) returning id', [l])).id;
const komp = async (nom, ekstra = {}) => (await one('insert into public.t2_kompaniya(nom, toliq_nom, inn, manzil, rahbar, bank, hisob_raqam, mfo) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id',
  [nom, ekstra.toliq ?? null, ekstra.inn ?? null, ekstra.manzil ?? null, ekstra.rahbar ?? null, ekstra.bank ?? null, ekstra.hr ?? null, ekstra.mfo ?? null])).id;
const azo = async (u, k, rol) => q('insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values ($1,$2,$3)', [u, k, rol]);

// Sintetik zanjir: Qurilish MChJ (yuk egasi) — Logist MChJ (firma, dispetcher + o'z haydovchisi) — Yakka haydovchi; Sement zavodi (yetkazuvchi); Begona.
const QUR = await komp('Qurilish MChJ', { toliq: 'ООО «Курилиш»', inn: '300000001', manzil: 'г. Город', rahbar: 'Иванов И.И.', bank: 'Банк А', hr: '20208000000000000001', mfo: '00001' });
const LOG = await komp('Logist MChJ', { toliq: 'ООО «Логист»', inn: '300000002' });
const ZAV = await komp('Sement zavodi', { toliq: 'АО «Цемент»', inn: '300000003' });
const BEG = await komp('Begona');
const uEga = await user('ega'), uDisp = await user('disp'), uHayd = await user('hayd'), uYakka = await user('yakka'), uBeg = await user('beg');
await azo(uEga, QUR, 'boss'); await azo(uDisp, LOG, 'boss'); await azo(uHayd, LOG, 'haydovchi'); await azo(uBeg, BEG, 'boss');
const TF = (await one(`insert into public.t2_yb_tashuvchi(foydalanuvchi_id, kompaniya_id, tur, ism) values ($1,$2,'firma','Logist') returning id`, [uDisp, LOG])).id;
const TY = (await one(`insert into public.t2_yb_tashuvchi(foydalanuvchi_id, tur, ism, telefon) values ($1,'yakka','Yakka Ali','+998900000000') returning id`, [uYakka])).id;
await q('insert into public.t2_yb_haydovchi(tashuvchi_id, foydalanuvchi_id) values ($1,$2)', [TF, uHayd]);
const MF = (await one(`insert into public.t2_yb_mashina(tashuvchi_id, davlat_raqami, turi, yuk_t) values ($1,'01A001AA','samosval',20) returning id`, [TF])).id;
const MY = (await one(`insert into public.t2_yb_mashina(tashuvchi_id, davlat_raqami, yuk_t) values ($1,'01B002BB',5) returning id`, [TY])).id;
const BUY = (await one('insert into public.t2_buyurtma(kompaniya_id, ijrochi_kompaniya_id, holat) values ($1,$2,$3) returning id', [QUR, ZAV, 'tayyor'])).id;
const Y1 = (await one(`insert into public.t2_yb_yuk(kompaniya_id, nom, tonna, a_nom, b_nom, holat, elon_vaqt, buyurtma_id) values ($1,'Sement M400',12,'Zavod','Obyekt','bron',now(),$2) returning id`, [QUR, BUY])).id;
const Y2 = (await one(`insert into public.t2_yb_yuk(kompaniya_id, nom, tonna, a_nom, b_nom, holat, elon_vaqt) values ($1,'Qum',4,'Karyer','Obyekt','yopildi',now()) returning id`, [QUR])).id;
const B1 = (await one(`insert into public.t2_yb_bron(yuk_id, tashuvchi_id, mashina_id, narx_qqs_siz, qqs_foiz, haydovchi_id, tayinlandi_vaqt) values ($1,$2,$3,1500000,12,$4,now()) returning id`, [Y1, TF, MF, uHayd])).id;
const B2 = (await one(`insert into public.t2_yb_bron(yuk_id, tashuvchi_id, mashina_id, narx_qqs_siz, qqs_foiz, holat, qadam, yetkazildi_vaqt) values ($1,$2,$3,400000,0,'yopildi','yetkazdi','2026-12-10 10:00+05') returning id`, [Y2, TY, MY])).id;

// 1. Rol va pul ko'rinishi
let r = await call('t2_yb_hujjat_ol_v1', uEga, B1);
assert.equal(r.ok, true); assert.equal(r.mening_rolim, 'buyurtmachi'); assert.equal(r.pul_korinadi, true);
assert.equal(Number(r.bron.narx_qqs_siz), 1500000); assert.equal(r.buyurtmachi.inn, '300000001'); assert.equal(r.buyurtmachi.bank, 'Банк А');
assert.equal(r.yetkazuvchi.inn, '300000003', 'yetkazuvchi buyurtmadan'); assert.equal(r.yetkazuvchi.bank, undefined, 'yetkazuvchi banki berilmaydi');
assert.equal(r.haydovchi.foydalanuvchi_id, uHayd); assert.equal(r.tashuvchi.kompaniya.inn, '300000002');
ok('yuk egasi: rol, narx, rekvizit, yetkazuvchi buyurtmadan');
r = await call('t2_yb_hujjat_ol_v1', uDisp, B1);
assert.equal(r.mening_rolim, 'tashuvchi'); assert.equal(Number(r.bron.narx_qqs_siz), 1500000);
ok('firma dispetcheri: tashuvchi, narxni ko\'radi');
r = await call('t2_yb_hujjat_ol_v1', uHayd, B1);
assert.equal(r.mening_rolim, 'haydovchi'); assert.equal(r.pul_korinadi, false); assert.equal(r.bron.narx_qqs_siz, null); assert.equal(r.bron.qqs_foiz, null);
assert.equal(r.buyurtmachi.bank, undefined, 'haydovchiga bank rekviziti yo\'q');
ok('firma haydovchisi: pul va bank rekviziti yo\'q');
r = await call('t2_yb_hujjat_ol_v1', uBeg, B1);
assert.deepEqual(r, { ok: false, code: 'BRON_TOPILMADI' });
r = await call('t2_yb_hujjat_ol_v1', uYakka, B1);
assert.equal(r.code, 'BRON_TOPILMADI');
ok('begona va boshqa tashuvchi: reys borligi ham bildirilmaydi');
r = await call('t2_yb_hujjat_ol_v1', uYakka, B2);
assert.equal(r.mening_rolim, 'tashuvchi'); assert.equal(r.haydovchi.foydalanuvchi_id, uYakka, 'yakka: haydovchi = o\'zi');
ok('yakka haydovchi o\'z reysida: haydovchi o\'zi');

// 2. Bir marta kiritish: reys / mashina / haydovchi
const op1 = randomUUID();
r = await call('t2_yb_hujjat_saqla_v1', uEga, op1, { tur: 'reys', bron_id: B1, sxema: 'uch_yetkazuvchi', yuk_oluvchi_nom: 'Obyekt omborchisi', ishonchnoma_kerak: true });
assert.equal(r.ok, true);
r = await call('t2_yb_hujjat_saqla_v1', uEga, op1, { tur: 'reys', bron_id: B1, sxema: 'ikki_firma' });
assert.equal(r.takror, true, 'idempotent: o\'sha operation_id');
r = await call('t2_yb_hujjat_saqla_v1', uDisp, randomUUID(), { tur: 'reys', bron_id: B1, yuk_jonatuvchi_nom: 'АО «Цемент», склад №2' });
assert.equal(r.ok, true);
r = await call('t2_yb_hujjat_ol_v1', uEga, B1);
assert.equal(r.reys_hujjat.sxema, 'uch_yetkazuvchi', 'berilmagan maydon o\'zgarmaydi');
assert.equal(r.reys_hujjat.yuk_oluvchi_nom, 'Obyekt omborchisi'); assert.equal(r.reys_hujjat.yuk_jonatuvchi_nom, 'АО «Цемент», склад №2'); assert.equal(r.reys_hujjat.ishonchnoma_kerak, true);
ok('reys maydonlari: ikki tomon bir marta yozadi, qisman yangilash, idempotent');
r = await call('t2_yb_hujjat_saqla_v1', uHayd, randomUUID(), { tur: 'reys', bron_id: B1, sxema: 'ikki_firma' });
assert.equal(r.code, 'PERMISSION_DENIED');
r = await call('t2_yb_hujjat_saqla_v1', uEga, randomUUID(), { tur: 'reys', bron_id: B1, sxema: 'ikki_haydovchi' });
assert.equal(r.code, 'SXEMA_YAKKA_EMAS');
r = await call('t2_yb_hujjat_saqla_v1', uEga, randomUUID(), { tur: 'reys', bron_id: B1, sxema: 'boshqa' });
assert.equal(r.code, 'SXEMA_NOTOGRI');
r = await call('t2_yb_hujjat_saqla_v1', uYakka, randomUUID(), { tur: 'reys', bron_id: B2, sxema: 'ikki_haydovchi' });
assert.equal(r.code, 'YOPILGAN', 'yopilgan reys hujjati o\'zgarmaydi');
ok('reys maydonlari: haydovchi yozolmaydi, sxema tekshiriladi, yopilgan reys o\'zgarmaydi');
r = await call('t2_yb_hujjat_saqla_v1', uDisp, randomUUID(), { tur: 'mashina', mashina_id: MF, marka: 'Shacman SX3258', tirkama_raqami: '01 a 777 ab' });
assert.equal(r.ok, true);
r = await call('t2_yb_hujjat_saqla_v1', uYakka, randomUUID(), { tur: 'mashina', mashina_id: MF, marka: 'X' });
assert.equal(r.code, 'PERMISSION_DENIED');
r = await call('t2_yb_hujjat_ol_v1', uEga, B1);
assert.equal(r.mashina.marka, 'Shacman SX3258'); assert.equal(r.mashina.tirkama_raqami, '01 A 777 AB');
ok('mashina profili: faqat tashuvchi, keyingi reysga o\'zi to\'ladi');
r = await call('t2_yb_hujjat_saqla_v1', uDisp, randomUUID(), { tur: 'haydovchi', foydalanuvchi_id: uHayd, guvohnoma_raqam: 'af1234567', guvohnoma_toifa: 'c', guvohnoma_sana: '2020-05-01' });
assert.equal(r.ok, true);
r = await call('t2_yb_hujjat_saqla_v1', uHayd, randomUUID(), { tur: 'haydovchi', guvohnoma_toifa: 'C, CE' });
assert.equal(r.ok, true);
r = await call('t2_yb_hujjat_saqla_v1', uBeg, randomUUID(), { tur: 'haydovchi', foydalanuvchi_id: uHayd, guvohnoma_raqam: 'ZZ0000000' });
assert.equal(r.code, 'PERMISSION_DENIED');
r = await call('t2_yb_hujjat_ol_v1', uHayd, B1);
assert.equal(r.haydovchi.guvohnoma_raqam, 'AF1234567'); assert.equal(r.haydovchi.guvohnoma_toifa, 'C, CE'); assert.equal(String(r.haydovchi.guvohnoma_sana).slice(0, 10), '2020-05-01');
ok('haydovchi guvohnomasi: o\'zi yoki o\'z firmasi dispetcheri; begona yozolmaydi');
r = await call('t2_yb_hujjat_saqla_v1', uEga, randomUUID(), { tur: 'boshqa' });
assert.equal(r.code, 'TUR_NOTOGRI');

// 3. Bitim reestri
r = await call('t2_yb_bitim_bogla_v1', uYakka, randomUUID(), { bron_id: B2 });
assert.equal(r.code, 'YAKKA_KOMPANIYASIZ');
const opB = randomUUID();
r = await call('t2_yb_bitim_bogla_v1', uEga, opB, { bron_id: B1 });
assert.equal(r.ok, true); const BIT = Number(r.bitim_id);
r = await call('t2_yb_bitim_bogla_v1', uDisp, randomUUID(), { bron_id: B1 });
assert.equal(Number(r.bitim_id), BIT, 'ikkinchi chaqiruv o\'sha bitim');
assert.equal((await one(`select count(*)::int c from public.t2_bitim where manba_jadval = 't2_yb_bron'`)).c, 1);
const tomonlar = await q('select rol, kompaniya_id from public.t2_bitim_tomon where bitim_id = $1 order by rol', [BIT]);
assert.deepEqual(tomonlar.map((x) => [x.rol, Number(x.kompaniya_id)]), [['buyurtmachi', QUR], ['ijrochi', LOG]]);
r = await call('t2_yb_bitim_bogla_v1', uHayd, randomUUID(), { bron_id: B1 });
assert.equal(r.code, 'PERMISSION_DENIED');
await q(`insert into public.t2_bitim_karta(bitim_id, qadam, turi, holat, bajardi_rol, bajardi_usul, bajarildi) values ($1,'kelishuv','imzo','bajarildi','buyurtmachi','hisob',now()), ($1,'kelishuv','imzo','bajarildi','ijrochi','havola',now())`, [BIT]);
r = await call('t2_yb_hujjat_ol_v1', uEga, B1);
assert.equal(r.bitim.id, BIT); assert.deepEqual(r.bitim.imzolar.map((x) => x.rol), ['buyurtmachi'], 'faqat hisob orqali imzo sanaladi');
ok('bitim reestri: firma reysi bitta bitim (idempotent), tomonlar kompaniya; yakka rad; imzo — mavjud karta, havola sanalmaydi');

// 4. Sverka
r = await call('t2_yb_sverka_v1', uEga, { kompaniya_id: QUR, tashuvchi_id: TY, dan: '2026-12-01', gacha: '2026-12-31' });
assert.equal(r.ok, true); assert.equal(r.reyslar.length, 1); assert.equal(Number(r.reyslar[0].narx_qqs_siz), 400000); assert.equal(r.reyslar[0].sana, '2026-12-10');
r = await call('t2_yb_sverka_v1', uYakka, { tashuvchi_id: TY, qarshi_kompaniya_id: QUR, dan: '2026-12-01', gacha: '2026-12-31' });
assert.equal(r.rol, 'tashuvchi'); assert.equal(r.reyslar.length, 1);
r = await call('t2_yb_sverka_v1', uEga, { kompaniya_id: QUR, tashuvchi_id: TY, dan: '2026-11-01', gacha: '2026-11-30' });
assert.equal(r.reyslar.length, 0, 'davrdan tashqari');
r = await call('t2_yb_sverka_v1', uEga, { kompaniya_id: QUR, tashuvchi_id: TF, dan: '2026-12-01', gacha: '2026-12-31' });
assert.equal(r.reyslar.length, 0, 'yetkazilmagan reys sverkaga kirmaydi');
r = await call('t2_yb_sverka_v1', uEga, { kompaniya_id: QUR, tashuvchi_id: TY, dan: '2026-12-31', gacha: '2026-12-01' });
assert.equal(r.code, 'DAVR_NOTOGRI');
await assert.rejects(() => call('t2_yb_sverka_v1', uBeg, { kompaniya_id: QUR, tashuvchi_id: TY, dan: '2026-12-01', gacha: '2026-12-31' }), /PERMISSION_DENIED/);
await assert.rejects(() => call('t2_yb_sverka_v1', uBeg, { tashuvchi_id: TY, qarshi_kompaniya_id: QUR, dan: '2026-12-01', gacha: '2026-12-31' }), /PERMISSION_DENIED/);
ok('sverka: davr, yetkazilganlar, ikki ko\'rinish, begona rad');

// 5. Huquqlar: faqat service_role
const g = await one(`select has_function_privilege('authenticated', 'public.t2_yb_hujjat_ol_v1(bigint,bigint)', 'execute') a,
  has_function_privilege('anon', 'public.t2_yb_hujjat_saqla_v1(bigint,uuid,jsonb)', 'execute') b, has_function_privilege('service_role', 'public.t2_yb_sverka_v1(bigint,jsonb)', 'execute') c`);
assert.deepEqual([g.a, g.b, g.c], [false, false, true]);
ok('funksiyalar faqat service_role');

// 6. Rollback toza qaytadi
await db.exec(await sql('20270212013400_t2_yuk_bitim_hujjat_v1.rollback.sql'));
assert.equal((await one(`select to_regclass('public.t2_yb_reys_hujjat') is null and to_regprocedure('public.t2_yb_hujjat_ol_v1(bigint,bigint)') is null as x`)).x, true);
await assert.rejects(() => q(`insert into public.t2_bitim(turi, egasi_kompaniya_id, manba_jadval, manba_id) values (null, 1, 't2_yb_bron', 999)`));
ok('rollback: obyektlar o\'chdi, manba check eski holida');
console.log(`yuk-bitim-hujjat pglite: ${n} ta tekshiruv o'tdi`);
