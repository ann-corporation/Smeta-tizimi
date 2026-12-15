// T2-BITIM-KAFOLAT-TOPSHIRISH-V1 — 20270212004985_t2_bitim_kafolat_topshirish_v1 pglite qabul testi (prodga TEGMAYDI). Haqiqiy migratsiyalar yuklanadi.
// Isbot: (1) bank kafolati / sug'urta polisi: yozish, versiya CAS, idempotentlik, ruxsat, begona shartnoma;
// (2) muddat eslatmasi MAVJUD outbox orqali, takror yurishda ko'paymaydi; (3) UK ga topshirish: taklif havolasi bilan hisobsiz UK kiradi, chek-list, qabul;
// (4) nuqson: faqat qabul + kafolat davrida, har tomon yozadi, mas'ul/bildirgan holat qoidasi; (5) har tomon FAQAT o'z yozuvini ko'radi.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/bitim-kafolat-topshirish-pglite.mjs
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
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
const denied = async (fn, ...a) => { await assert.rejects(() => call(fn, ...a), (e) => /faol a'zosi emas|ruxsat|42501/.test(String(e.message) + (e.code || ''))); };
const xesh = (s) => createHash('sha256').update(s).digest('hex');
const kun = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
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
  create table public.t2_outbox_mavzu_ruxsat(mavzu_naqsh text primary key, ruxsatlar text[] not null, izoh text);
  create table public.t2_outbox (
    id bigint generated always as identity primary key, kompaniya_id bigint not null references public.t2_kompaniya(id),
    mavzu text not null check (mavzu ~ '^[a-z_]+\\.[a-z_]+(\\.[a-z_]+)?$'), entity_jadval text not null check (entity_jadval ~ '^t2_[a-z0-9_]+$'), entity_id bigint not null,
    obyekt_id bigint, aloqa_id bigint, qabul_kompaniya_idlar bigint[] not null default '{}', foydalanuvchi_idlar bigint[] not null default '{}',
    payload jsonb not null default '{}'::jsonb check (octet_length(payload::text) <= 4096), actor_id bigint, operation_id uuid, yaratildi timestamptz not null default now(),
    unique (kompaniya_id, mavzu, operation_id));
  create function public.t2_audit_yoz(a bigint, b text, c text, d bigint, e text, f text, g bigint) returns void language sql as $$ select $$;
  create table public.lim_log(tur text, kalit text, maks integer);
  create function public._t2_kirish_limit_v1(p_tur text, p_kalit text, p_oyna interval, p_max integer) returns boolean language sql as $$ insert into public.lim_log values (p_tur, p_kalit, p_max); select true $$;
`);
await db.exec(extract(await sql('20261108000000_t2_ekotizim_f1_yadro_v1.sql'), 'create or replace function public.t2_outbox_yoz(', ['\nend $$;']));
await db.exec(extract(await sql('20260914120000_t2_platforma_superadmin_context_v1.sql'), 'create or replace function public.t2_platforma_superadmin(', ['\n$$;']));
await db.exec(extract(await sql('20260905150000_t2_actor_azo_tekshir_for_share_regression_fix.sql'), 'create or replace function public.t2_actor_kompaniya_azo_tekshir(', ['\nend $function$;']));
// Ruxsat stub: company.read / document.write = faol a'zo; company.member.manage va financial.write = boss/admin/rahbar (haqiqiy funksiya kabi 42501).
await db.exec(`create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language plpgsql as $$
  begin
    perform public.t2_actor_kompaniya_azo_tekshir(p_k, p_a);
    if p_p in ('company.member.manage', 'financial.write') and not exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and holat = 'faol' and rol in ('boss','admin','rahbar')) then
      raise exception 'ruxsat yo''q' using errcode = '42501';
    end if;
  end $$;`);
await db.exec(extract(await sql('20261108000000_t2_ekotizim_f1_yadro_v1.sql'), 'create or replace function public._t2_obyekt_doira_ok(', ['\nend $$;']));
const nazorat = await sql('20261218300000_t2_nazorat_uch_tur_v1.sql');
await db.exec(extract(nazorat, 'create or replace function public._t2_tomon_ruxsat_togri(', ['\n$f$;']));
await db.exec(extract(nazorat, 'create or replace function public.t2_tomon_ruxsat_bor(', ['\n$f$;']));

const user = async (l) => (await one('insert into public.t2_foydalanuvchi(login, ism) values ($1,$1) returning id', [l])).id;
const komp = async (nom) => (await one('insert into public.t2_kompaniya(nom) values ($1) returning id', [nom])).id;
const azo = async (u, k, rol) => { await q('insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values ($1,$2,$3)', [u, k, rol]); };

const NT = await komp('NEW TIMES'), UK = await komp('UK Servis'), BEG = await komp('Begona');
const uNT = await user('nt_boss'), uUsta = await user('nt_usta'), uUK = await user('uk_boss'), uBeg = await user('beg_boss');
await azo(uNT, NT, 'boss'); await azo(uUsta, NT, 'usta'); await azo(uUK, UK, 'boss'); await azo(uBeg, BEG, 'boss');
const OB = (await one(`insert into public.t2_obyekt(kompaniya_id, nom, tur) values ($1,'Turar-joy 1','bino') returning id`, [NT])).id;
const OBX = (await one(`insert into public.t2_obyekt(kompaniya_id, nom) values ($1,'Begona obyekt') returning id`, [BEG])).id;
const SH = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom, summa_bez_nds) values ($1,'№7','Turar-joy pudrat', 1000000.55) returning id`, [NT])).id;
const SHX = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom) values ($1,'B-1','Begona shartnoma') returning id`, [BEG])).id;

await db.exec(await sql('20270212001900_t2_bitim_reestr_v1.sql'));
await db.exec(await sql('20270212003900_t2_bitim_eshik_v1.sql'));
await db.exec(await sql('20270212004985_t2_bitim_kafolat_topshirish_v1.sql'));
await db.exec(await sql('20270212004985_t2_bitim_kafolat_topshirish_v1.sql')); // qayta qo'llash xavfsiz
await db.exec(await sql('20270212004985_t2_bitim_kafolat_topshirish_v1.acceptance.sql'));
ok("migratsiya + qayta qo'llash + acceptance");

// 1. Grantlar
for (const f of ['t2_bitim_kafolat_yoz_v1(bigint,bigint,uuid,bigint,text,text,text,numeric,bigint,bigint,text,date,date,text,integer,text)', 't2_bitim_eslatma_v1(integer)', 't2_bitim_eshik_nuqson_yoz_v1(text,text,text,text,date,text,text,uuid)']) {
  const r = await one(`select has_function_privilege('anon','public.${f}','execute') a, has_function_privilege('authenticated','public.${f}','execute') u, has_function_privilege('service_role','public.${f}','execute') s`);
  assert.deepEqual([r.a, r.u, r.s], [false, false, true], f);
}
ok('RPC lar faqat service_role');

// 2. Kafolat va sug'urta
const yoz = (actor, k, op, id, turi, em, raqam, summa, sh, ob, predmet, mb, mt, izoh, ver = null, holat = null) =>
  call('t2_bitim_kafolat_yoz_v1', actor, k, op, id, turi, em, raqam, summa, sh, ob, predmet, mb, mt, izoh, ver, holat);
await denied('t2_bitim_kafolat_yoz_v1', uUsta, NT, randomUUID(), null, 'avans', 'Bank', 'A1', 100, SH, null, null, null, kun(60), null, null, null);
await denied('t2_bitim_kafolat_yoz_v1', uBeg, NT, randomUUID(), null, 'avans', 'Bank', 'A1', 100, SH, null, null, null, kun(60), null, null, null);
assert.equal((await yoz(uNT, NT, randomUUID(), null, 'kredit', 'Bank', 'A1', 100, SH, null, null, null, kun(60), null)).code, 'TUR_NOTOGRI');
assert.equal((await yoz(uNT, NT, randomUUID(), null, 'avans', 'Bank', 'A1', 100, SHX, null, null, null, kun(60), null)).code, 'SHARTNOMA_BEGONA');
assert.equal((await yoz(uNT, NT, randomUUID(), null, 'avans', 'Bank', 'A1', 100, null, OBX, null, null, kun(60), null)).code, 'OBYEKT_BEGONA');
assert.equal((await yoz(uNT, NT, randomUUID(), null, 'avans', 'Bank', 'A1', -5, SH, null, null, null, kun(60), null)).code, 'SUMMA_NOTOGRI');
assert.equal((await yoz(uNT, NT, randomUUID(), null, 'avans', 'Bank', 'A1', 100, null, null, null, null, kun(60), null)).code, 'SHARTNOMA_YOKI_OBYEKT_KERAK');
assert.equal((await yoz(uNT, NT, randomUUID(), null, 'cmr', 'Sugurta', 'P1', 100, SH, null, null, null, kun(60), null)).code, 'OBYEKT_KERAK');
assert.equal((await yoz(uNT, NT, randomUUID(), null, 'avans', 'Bank', 'A1', 100, SH, null, null, kun(10), kun(5), null)).code, 'MUDDAT_NOTOGRI');
const op1 = randomUUID();
let r = await yoz(uNT, NT, op1, null, 'avans', 'Milliy bank', 'KF-1', '1234567.89', SH, null, null, kun(-30), kun(60), 'Avans kafolati');
assert.equal(r.ok, true); const K1 = r.id;
assert.equal((await yoz(uNT, NT, op1, null, 'avans', 'Milliy bank', 'KF-1', '1234567.89', SH, null, null, kun(-30), kun(60), 'Avans kafolati')).takror, true);
assert.equal((await one('select count(*)::int c from public.t2_bitim_kafolat')).c, 1);
assert.equal((await one('select summa::text s from public.t2_bitim_kafolat where id = $1', [K1])).s, '1234567.89', 'summa o\'zgarishsiz saqlanadi');
r = await yoz(uNT, NT, randomUUID(), null, 'qurilish_xavfi', 'Sugurta kompaniya', 'POL-9', '5000000', null, OB, 'Turar-joy 1 (CAR)', kun(-10), kun(300), null);
assert.equal(r.ok, true); const P1 = r.id;
// yangilash: versiya CAS, o'zgarmasa o'zgarmadi, yopish
assert.equal((await yoz(uNT, NT, randomUUID(), K1, null, null, null, null, null, null, null, null, kun(120), null, 7)).code, 'VERSIYA_ESKIRGAN');
r = await yoz(uNT, NT, randomUUID(), K1, null, null, null, null, null, null, null, null, kun(120), null, 1);
assert.equal(r.ok, true); assert.equal(r.versiya, 2);
r = await yoz(uNT, NT, randomUUID(), K1, null, null, null, null, null, null, null, null, kun(120), null, 2);
assert.equal(r.o_zgarmadi, true);
// royxat: egasi ko'radi; sinf filtri; begona kompaniya a'zosi ko'rmaydi
let l = await call('t2_bitim_kafolat_royxat_v1', uNT, NT, null, null, null, 100);
assert.equal(l.kafolatlar.length, 2);
assert.equal((await call('t2_bitim_kafolat_royxat_v1', uNT, NT, null, null, 'sugurta', 100)).kafolatlar.length, 1);
assert.equal((await call('t2_bitim_kafolat_royxat_v1', uNT, NT, OB, null, null, 100)).kafolatlar.length, 1);
assert.equal((await call('t2_bitim_kafolat_royxat_v1', uNT, NT, null, SH, null, 100)).kafolatlar[0].shartnoma_raqam, '№7');
await denied('t2_bitim_kafolat_royxat_v1', uBeg, NT, null, null, null, 100);
assert.equal((await call('t2_bitim_kafolat_royxat_v1', uBeg, BEG, null, null, null, 100)).kafolatlar.length, 0);
ok('kafolat/sug\'urta: validatsiya, idempotentlik, versiya CAS, summa o\'zgarishsiz, begona ko\'rmaydi');

// 3. Muddat eslatmasi (mavjud outbox)
await yoz(uNT, NT, randomUUID(), null, 'bajarish', 'Bank-2', 'KF-2', 10, SH, null, null, null, kun(5), null);   // 5 kunda tugaydi
await yoz(uNT, NT, randomUUID(), null, 'javobgarlik', 'Sugurta-2', 'POL-2', 10, null, OB, null, kun(-100), kun(-3), null); // 3 kun oldin tugagan
await yoz(uNT, NT, randomUUID(), null, 'kafolat_muddati', 'Bank-3', 'KF-3', 10, SH, null, null, null, kun(400), null);   // uzoq — eslatma yo'q
r = await call('t2_bitim_eslatma_v1', 30);
assert.equal(r.ok, true);
let ob = await q(`select mavzu, entity_id, qabul_kompaniya_idlar from public.t2_outbox where mavzu like 'kafolat.%' order by id`);
assert.deepEqual(ob.map((x) => x.mavzu).sort(), ['kafolat.muddat_otdi', 'kafolat.muddat_yaqin']);
assert.ok(ob.every((x) => x.qabul_kompaniya_idlar.length === 1 && Number(x.qabul_kompaniya_idlar[0]) === NT));
await call('t2_bitim_eslatma_v1', 30); await call('t2_bitim_eslatma_v1', 30);
assert.equal((await one(`select count(*)::int c from public.t2_outbox where mavzu like 'kafolat.%'`)).c, 2, 'takror yurish eslatmani ko\'paytirmaydi');
// yopilgan kafolat eslatilmaydi
const yopil = (await one(`select id from public.t2_bitim_kafolat where raqam = 'KF-2'`)).id;
assert.equal((await yoz(uNT, NT, randomUUID(), yopil, null, null, null, null, null, null, null, null, null, null, null, 'yopilgan')).ok, true);
ok('eslatma: outbox ga kafolat.muddat_yaqin/otdi, idempotent, uzoq/yopilganlar kirmaydi');

// 4. UK ga topshirish: yaratish, taklif, chek-list
const opB = randomUUID();
r = await call('t2_bitim_yangi_v1', uNT, NT, 'uk_topshirish', 'Turar-joy 1 — UK ga topshirish', 'UK Servis', [OB], null, 'havola', opB);
assert.equal(r.ok, true); const BT = r.bitim_id; assert.equal(r.qarshi_rol, 'ijrochi');
r = await call('t2_bitim_yangi_v1', uNT, NT, 'uk_topshirish', 'Boshqa obyekt topshirish', 'Boshqa UK', [OB], null, 'havola', randomUUID());
const BT2 = r.bitim_id;
const opA = randomUUID();
assert.equal((await call('t2_bitim_topshirish_yarat_v1', uBeg, BEG, BT, OB, kun(0), 24, null, randomUUID())).code, 'TOPILMADI');
assert.equal((await call('t2_bitim_topshirish_yarat_v1', uNT, NT, BT, OBX, kun(0), 24, null, randomUUID())).code, 'OBYEKT_BEGONA');
assert.equal((await call('t2_bitim_topshirish_yarat_v1', uNT, NT, BT, OB, kun(0), 999, null, randomUUID())).code, 'KAFOLAT_OY_NOTOGRI');
r = await call('t2_bitim_topshirish_yarat_v1', uNT, NT, BT, OB, kun(0), 24, 'Birinchi uy', opA);
assert.equal(r.ok, true); const A = r.topshirish_id;
assert.equal((await call('t2_bitim_topshirish_yarat_v1', uNT, NT, BT, OB, kun(0), 24, 'Birinchi uy', opA)).takror, true);
assert.equal((await call('t2_bitim_topshirish_yarat_v1', uNT, NT, BT, OB, kun(0), 24, null, randomUUID())).code, 'ALLAQACHON');
assert.equal((await call('t2_bitim_topshirish_yarat_v1', uNT, NT, BT2, OB, kun(0), 12, null, randomUUID())).ok, true);
let t = await call('t2_bitim_topshirish_ol_v1', uNT, NT, BT);
assert.equal(t.topshirish.holat, 'qoralama'); assert.equal(t.mening_tomonim, 'buyurtmachi');
const guruhlar = new Set(t.topshirish.bandlar.map((b) => b.guruh));
assert.deepEqual([...guruhlar].sort(), ['hisoblagich', 'hujjat', 'kalit'], 'chek-list: kalit, hujjat, hisoblagich');
await denied('t2_bitim_topshirish_ol_v1', uBeg, NT, BT);
assert.equal((await call('t2_bitim_topshirish_ol_v1', uBeg, BEG, BT)).code, 'TOPILMADI', 'begona kompaniya dalolatnomani ko\'rmaydi');
// band: qo'shish + yangilash (topshiruvchi), idempotent
const opBand = randomUUID();
r = await call('t2_bitim_topshirish_band_v1', uNT, NT, BT, null, 'hisoblagich', 'Elektr hisoblagichi (podval)', 'topshirildi', '1204 kVt', null, opBand);
assert.equal(r.ok, true);
assert.equal((await call('t2_bitim_topshirish_band_v1', uNT, NT, BT, null, 'hisoblagich', 'Elektr hisoblagichi (podval)', 'topshirildi', '1204 kVt', null, opBand)).takror, true);
const bandId = t.topshirish.bandlar[0].id;
assert.equal((await call('t2_bitim_topshirish_band_v1', uNT, NT, BT, bandId, null, null, 'topshirildi', '12 ta', null, null)).ok, true);
assert.equal((await call('t2_bitim_topshirish_band_v1', uNT, NT, BT, 999999, null, null, 'topshirildi', null, null, null)).code, 'TOPILMADI');
assert.equal((await call('t2_bitim_topshirish_band_v1', uNT, NT, BT, bandId, null, null, 'buzuq', null, null, null)).code, 'HOLAT_NOTOGRI');
// nuqson qabulgacha yozilmaydi
assert.equal((await call('t2_bitim_nuqson_yoz_v1', uNT, NT, BT, 'Eshik yopilmaydi', null, '2-xona', kun(14), null, null, null, randomUUID())).code, 'HALI_QABUL_EMAS');
// yuborish: faqat topshiruvchi; UK yubora olmaydi
assert.equal((await call('t2_bitim_topshirish_otish_v1', uNT, NT, BT, 'qabul', null, null, randomUUID())).code, 'RUXSAT_YOQ', 'topshiruvchi o\'zi qabul qila olmaydi');
r = await call('t2_bitim_topshirish_otish_v1', uNT, NT, BT, 'yuborildi', 'Tayyor', null, randomUUID());
assert.equal(r.ok, true); assert.equal(r.holat, 'yuborildi');
assert.equal((await call('t2_bitim_topshirish_band_v1', uNT, NT, BT, null, 'kalit', 'Qo\'shimcha kalit', null, null, null, randomUUID())).ok, true, 'yuborilgach ham band qo\'shish mumkin (qabulgacha)');
ok('topshirish: yaratish (idempotent), chek-list, band, yuborish; begona ko\'rmaydi, o\'zi qabul qila olmaydi');

// 5. UK taklif havolasi orqali (hisobsiz) kiradi: faqat shu bitimni ko'radi
const tok = 'tok-' + randomUUID(), tokX = xesh(tok);
assert.equal((await call('t2_bitim_taklif_yarat_v1', uNT, NT, BT, tokX, 'havola', 168, randomUUID())).tomon_rol, 'ijrochi');
const sess = 'sess-' + randomUUID(), sessX = xesh(sess);
assert.equal((await call('t2_bitim_eshik_kir_v1', tokX, sessX, 'Sardor UK', null, null, null)).ok, true);
let g = await call('t2_bitim_eshik_topshirish_ol_v1', sessX);
assert.equal(g.ok, true); assert.equal(g.mening_tomonim, 'ijrochi'); assert.equal(g.topshirish.bitim_id, BT); assert.equal(g.topshirish.holat, 'yuborildi');
assert.doesNotMatch(JSON.stringify(g), /1000000|summa|Boshqa obyekt topshirish|Boshqa UK/, 'UK summani va boshqa bitimni ko\'rmaydi');
assert.equal((await call('t2_bitim_eshik_topshirish_ol_v1', xesh('begona'))).code, 'SESSIYA_YOQ');
// UK: band belgilaydi, lekin yangi band qo'sha olmaydi; qabulni rad izohsiz bo'lmaydi
assert.equal((await call('t2_bitim_eshik_topshirish_band_v1', sessX, g.topshirish.bandlar[1].id, 'topshirildi', '3 ta', null)).ok, true);
assert.equal((await call('t2_bitim_eshik_topshirish_otish_v1', sessX, 'rad', null, null, randomUUID())).code, 'IZOH_KERAK');
r = await call('t2_bitim_eshik_topshirish_otish_v1', sessX, 'rad', 'Hisoblagich ko\'rsatkichi yo\'q', null, randomUUID());
assert.equal(r.ok, true);
assert.equal((await call('t2_bitim_topshirish_ol_v1', uNT, NT, BT)).topshirish.holat, 'rad');
assert.equal((await call('t2_bitim_topshirish_ol_v1', uNT, NT, BT)).topshirish.qaror_usul, 'havola');
// topshiruvchi qayta yuboradi, UK qabul qiladi (versiya CAS)
r = await call('t2_bitim_topshirish_otish_v1', uNT, NT, BT, 'yuborildi', 'Tuzatildi', null, randomUUID());
assert.equal(r.ok, true);
const ver = (await call('t2_bitim_eshik_topshirish_ol_v1', sessX)).topshirish.versiya;
assert.equal((await call('t2_bitim_eshik_topshirish_otish_v1', sessX, 'qabul', null, ver - 1, randomUUID())).code, 'VERSIYA_ESKIRGAN');
const opQ = randomUUID();
r = await call('t2_bitim_eshik_topshirish_otish_v1', sessX, 'qabul', 'Qabul qilindi', ver, opQ);
assert.equal(r.ok, true); assert.equal(r.holat, 'qabul');
assert.equal((await call('t2_bitim_eshik_topshirish_otish_v1', sessX, 'qabul', 'Qabul qilindi', null, randomUUID())).takror, true);
t = (await call('t2_bitim_topshirish_ol_v1', uNT, NT, BT)).topshirish;
assert.equal(t.holat, 'qabul'); assert.equal(t.kafolat_davomida, true);
assert.equal(t.kafolat_tugash, (await one(`select (current_date + interval '24 months')::date::text d`)).d, 'kafolat muddati qabuldan 24 oy');
assert.equal((await q(`select 1 from public.t2_outbox where mavzu = 'topshirish.holat'`)).length >= 3, true, 'holat o\'zgarishi outbox ga');
assert.equal((await call('t2_bitim_topshirish_band_v1', uNT, NT, BT, null, 'kalit', 'Kech', null, null, null, randomUUID())).code, 'YOPIQ');
ok('UK havola bilan: faqat o\'z bitimi, rad (izoh majburiy) -> qayta yuborish -> qabul, versiya CAS, kafolat muddati hisoblandi');

// 6. Nuqson: UK yozadi, topshiruvchi bartaraf etadi, UK tasdiqlaydi; rollar qoidasi
const opN = randomUUID();
assert.equal((await call('t2_bitim_eshik_nuqson_yoz_v1', sessX, 'Qisqa', null, null, null, null, null, randomUUID())).code, 'MUDDAT_KERAK');
assert.equal((await call('t2_bitim_eshik_nuqson_yoz_v1', sessX, 'x', null, null, kun(14), null, null, randomUUID())).code, 'SARLAVHA_KERAK');
r = await call('t2_bitim_eshik_nuqson_yoz_v1', sessX, 'Eshik yopilmaydi', 'Kirish eshigi qiyshaygan', '2-podyezd', kun(14), null, null, opN);
assert.equal(r.ok, true); const N1 = r.nuqson_id;
assert.equal((await call('t2_bitim_eshik_nuqson_yoz_v1', sessX, 'Eshik yopilmaydi', 'Kirish eshigi qiyshaygan', '2-podyezd', kun(14), null, null, opN)).takror, true);
assert.equal((await one('select count(*)::int c from public.t2_bitim_nuqson where bitim_id = $1', [BT])).c, 1);
let nu = (await call('t2_bitim_topshirish_ol_v1', uNT, NT, BT)).topshirish.nuqsonlar;
assert.equal(nu.length, 1); assert.equal(nu[0].bildirgan_tomon, 'ijrochi'); assert.equal(nu[0].masul_tomon, 'buyurtmachi'); assert.equal(nu[0].holat, 'ochiq');
assert.match(nu[0].bildirgan_nom, /Sardor UK \(havola\)/);
assert.equal((await one(`select count(*)::int c from public.t2_outbox where mavzu = 'nuqson.yangi'`)).c, 1);
// holat qoidalari
assert.equal((await call('t2_bitim_eshik_nuqson_otish_v1', sessX, N1, 'jarayonda', null, null, randomUUID())).code, 'RUXSAT_YOQ', 'UK mas\'ul emas');
assert.equal((await call('t2_bitim_nuqson_otish_v1', uNT, NT, BT, N1, 'tasdiqlandi', null, null, randomUUID())).code, 'OTISH_NOTOGRI');
assert.equal((await call('t2_bitim_nuqson_otish_v1', uNT, NT, BT, N1, 'jarayonda', 'Brigada yuborildi', null, randomUUID())).ok, true);
assert.equal((await call('t2_bitim_nuqson_otish_v1', uNT, NT, BT, N1, 'bartaraf', 'Eshik almashtirildi', 99, randomUUID())).code, 'VERSIYA_ESKIRGAN');
const opB2 = randomUUID();
r = await call('t2_bitim_nuqson_otish_v1', uNT, NT, BT, N1, 'bartaraf', 'Eshik almashtirildi', null, opB2);
assert.equal(r.ok, true); assert.equal(r.holat, 'bartaraf');
assert.equal((await call('t2_bitim_nuqson_otish_v1', uNT, NT, BT, N1, 'bartaraf', 'Eshik almashtirildi', null, opB2)).takror, true);
assert.equal((await call('t2_bitim_nuqson_otish_v1', uNT, NT, BT, N1, 'tasdiqlandi', null, null, randomUUID())).code, 'RUXSAT_YOQ', 'topshiruvchi o\'z tuzatishini tasdiqlay olmaydi');
assert.equal((await call('t2_bitim_eshik_nuqson_otish_v1', sessX, N1, 'ochiq', 'Hali qiyshiq', null, randomUUID())).ok, true, 'UK qayta ochadi');
await call('t2_bitim_nuqson_otish_v1', uNT, NT, BT, N1, 'bartaraf', 'Qayta sozlandi', null, randomUUID());
assert.equal((await call('t2_bitim_eshik_nuqson_otish_v1', sessX, N1, 'tasdiqlandi', 'Yaxshi', null, randomUUID())).ok, true);
assert.equal((await one('select holat from public.t2_bitim_nuqson where id = $1', [N1])).holat, 'tasdiqlandi');
ok('nuqson: UK yozadi, mas\'ul (topshiruvchi) bartaraf, bildirgan (UK) tasdiqlaydi; teskari amallar rad, idempotent');

// 7. Buyurtmachi nomidan (vakil tizimda yo'q): topshiruvchi yozadi va yopadi; UK buyurtmachi nomidan yoza olmaydi
r = await call('t2_bitim_nuqson_yoz_v1', uNT, NT, BT, 'Fasad yorilgan', null, 'Fasad', kun(30), 'buyurtmachi', 'Fasad pudratchisi', 'nazoratchi', randomUUID());
assert.equal(r.ok, true); const N2 = r.nuqson_id;
nu = (await call('t2_bitim_topshirish_ol_v1', uNT, NT, BT)).topshirish.nuqsonlar.find((x) => x.id === N2);
assert.equal(nu.bildirgan_tomon, 'nazoratchi'); assert.equal(nu.masul_nom, 'Fasad pudratchisi');
assert.equal((await call('t2_bitim_nuqson_otish_v1', uNT, NT, BT, N2, 'bekor', null, null, randomUUID())).ok, true, 'buyurtmachi vakili yo\'q — topshiruvchi uning nomidan harakat qiladi');
// mas'ul tomon UK bo'lsa (UK o'zi tuzatadi) — UK tomon bajaradi, topshiruvchi emas
r = await call('t2_bitim_nuqson_yoz_v1', uNT, NT, BT, 'Lift sozlanmagan', null, null, kun(20), 'ijrochi', null, null, randomUUID());
const N3 = r.nuqson_id;
assert.equal((await call('t2_bitim_nuqson_otish_v1', uNT, NT, BT, N3, 'jarayonda', null, null, randomUUID())).code, 'RUXSAT_YOQ');
assert.equal((await call('t2_bitim_eshik_nuqson_otish_v1', sessX, N3, 'jarayonda', null, null, randomUUID())).ok, true);
assert.equal((await call('t2_bitim_nuqson_yoz_v1', uNT, NT, BT, 'Ruxsatsiz', null, null, kun(5), null, null, 'ijrochi', randomUUID())).code, 'RUXSAT_YOQ', 'topshiruvchi UK nomidan yoza olmaydi');
await denied('t2_bitim_nuqson_yoz_v1', uBeg, NT, BT, 'Begona', null, null, kun(5), null, null, null, randomUUID());
assert.equal((await call('t2_bitim_nuqson_yoz_v1', uBeg, BEG, BT, 'Begona', null, null, kun(5), null, null, null, randomUUID())).code, 'TOPILMADI');
ok('buyurtmachi nomidan yozish faqat vakil yo\'q bo\'lganda; UK mas\'ul bo\'lsa UK bajaradi; begona yoza olmaydi');

// 8. Muddat eslatmasi nuqson uchun; kafolat davri tugagach yangi nuqson yo'q
await q('update public.t2_bitim_nuqson set muddat = current_date - 2 where id = $1', [N3]);
await call('t2_bitim_eslatma_v1', 30);
ob = await q(`select mavzu, entity_id from public.t2_outbox where mavzu like 'nuqson.muddat%' order by id`);
assert.deepEqual(ob.map((x) => [x.mavzu, Number(x.entity_id)]), [['nuqson.muddat_otdi', Number(N3)]]);
await call('t2_bitim_eslatma_v1', 30);
assert.equal((await one(`select count(*)::int c from public.t2_outbox where mavzu like 'nuqson.muddat%'`)).c, 1, 'bir haftada bitta eslatma');
await q('update public.t2_bitim_topshirish set kafolat_tugash = current_date - 1 where id = $1', [A]);
assert.equal((await call('t2_bitim_nuqson_yoz_v1', uNT, NT, BT, 'Kech topildi', null, null, kun(5), null, null, null, randomUUID())).code, 'KAFOLAT_TUGAGAN');
ok('nuqson muddati eslatmasi (haftada bir marta), kafolat davri tugagach yangi nuqson yo\'q');

// 9. Ko'rinish: har tomon FAQAT o'z yozuvlarini ko'radi
const sess2 = 'sess2-' + randomUUID();
assert.equal((await call('t2_bitim_taklif_yarat_v1', uNT, NT, BT2, xesh('tok-2'), 'havola', 168, randomUUID())).ok, true);
assert.equal((await call('t2_bitim_eshik_kir_v1', xesh('tok-2'), xesh(sess2), 'Boshqa UK vakili', null, null, null)).ok, true);
g = await call('t2_bitim_eshik_topshirish_ol_v1', xesh(sess2));
assert.equal(g.topshirish.bitim_id, BT2); assert.equal(g.topshirish.nuqsonlar.length, 0, 'boshqa UK birinchi bitimning nuqsonlarini ko\'rmaydi');
assert.doesNotMatch(JSON.stringify(g), /Eshik yopilmaydi|Lift sozlanmagan|Sardor/);
assert.equal((await call('t2_bitim_eshik_nuqson_otish_v1', xesh(sess2), N3, 'jarayonda', null, null, randomUUID())).code, 'TOPILMADI', 'boshqa bitimdagi nuqsonga tegib bo\'lmaydi');
// UK hisobga kirib da'vo qiladi -> kompaniya sifatida o'z bitimini ko'radi
assert.equal((await call('t2_bitim_mehmon_talab_v1', uUK, UK, sessX)).ok, true);
let mv = await call('t2_bitim_nuqsonlar_v1', uUK, UK, null, 100);
assert.deepEqual(mv.nuqsonlar.map((x) => x.id).sort(), [Number(N3)].sort(), 'UK kompaniyasi: faqat ochiq (tasdiqlangan/bekor emas) o\'z nuqsonlari');
assert.equal((await call('t2_bitim_nuqsonlar_v1', uUK, UK, 'tasdiqlandi', 100)).nuqsonlar[0].id, Number(N1));
assert.equal((await call('t2_bitim_nuqsonlar_v1', uBeg, BEG, null, 100)).nuqsonlar.length, 0);
await denied('t2_bitim_nuqsonlar_v1', uBeg, NT, null, 100);
mv = await call('t2_bitim_nuqsonlar_v1', uNT, NT, 'tasdiqlandi', 100);
assert.equal(mv.nuqsonlar.length, 1);
// UK kompaniya sifatida band/qabul/yozish amallari ham tomon bo'yicha
assert.equal((await call('t2_bitim_topshirish_otish_v1', uUK, UK, BT, 'rad', 'x', null, randomUUID())).code, 'OTISH_NOTOGRI', 'qabul qilingandan keyin rad etib bo\'lmaydi');
assert.equal((await call('t2_bitim_topshirish_yarat_v1', uUK, UK, BT2, OB, kun(0), 24, null, randomUUID())).code, 'TOPILMADI');
ok('ko\'rinish: har tomon faqat o\'z bitimi/nuqsoni; da\'vodan keyin UK kompaniya sifatida o\'zinikini ko\'radi');

console.log(`BITIM-KAFOLAT-TOPSHIRISH pglite: ${n} blok o'tdi`);
await db.close();
