// SHAXSIY-ISH-JOYI-20261208 - pglite: har foydalanuvchiga shaxsiy ish joyi (idempotent), bir martalik bonus, backfill (quruq/haqiqiy),
// 100 MB bepul disk + oddiy kompaniya yo'li bilan ortiqcha disk tokenda, Men kimman RPC. Sintetik, prodga ulanmaydi.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/shaxsiy-ish-joyi-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s, p) => (await db.query(s, p)).rows;
const r = async (s, p) => (await q(s, p))[0].r;
const NOM = '20270212001000_t2_shaxsiy_ish_joyi_v1';
const MB = 1048576; const GB = 1024 * MB;
let ok = 0; const t = (c, n) => { assert.ok(c, n); ok++; console.log('OK  ', n); };
const slice = (src, head, tail = '$function$;') => { const a = src.indexOf(head); assert.ok(a >= 0, head); return src.slice(a, src.indexOf(tail, a + 40) + tail.length); };
const ensure = (u, op = null, bonus = true) => r('select public.t2_kompaniya_shaxsiy_ta_minla_v1($1::bigint, $2::uuid, $3::boolean) as r', [u, op, bonus]);
const uuid = () => r('select gen_random_uuid()::text as r');
const balans = (k) => r('select public.t2_token_balans($1) as r', [k]).then(Number);

try {
  await db.exec(`create role service_role; create role anon; create role authenticated;
    create table public.t2_foydalanuvchi (id bigint primary key, login text, ism text, holat text not null default 'faol');
    create table public.t2_kompaniya (id bigint generated always as identity primary key, nom text not null, kod text not null default 'X', faol boolean not null default true, inn text,
      turi text not null default 'tashkilot' check (turi in ('shaxsiy','tashkilot')));
    create table public.t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint not null references public.t2_foydalanuvchi(id),
      kompaniya_id bigint not null references public.t2_kompaniya(id), rol text not null, holat text not null default 'faol', unique (foydalanuvchi_id, kompaniya_id));
    create table public.t2_onboarding_command_log (operation_id uuid primary key, actor_id bigint not null, command text not null, natija jsonb not null, created_at timestamptz not null default now());
    create function public.t2_audit_yoz(a bigint, b text, c text, d bigint, e text, f text, g text) returns void language sql as 'select 1';
    create function public._t2_kompaniya_yarat_asosiy(p_boss bigint, p_nom text, p_inn text, p_tel text) returns jsonb language plpgsql as $$
      declare k bigint; a bigint; begin
        insert into public.t2_kompaniya (nom, kod) values (p_nom, 'K') returning id into k;
        insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (p_boss, k, 'boss') returning id into a;
        return jsonb_build_object('ok', true, 'kompaniya_id', k, 'azolik_id', a); end $$;
    create table public.t2_hm_fayl (id bigint generated always as identity primary key, kompaniya_id bigint, egasi_foydalanuvchi_id bigint, savatda timestamptz);
    create table public.t2_hm_versiya (id bigint generated always as identity primary key, fayl_id bigint, bayt bigint not null);
    create table public.t2_hm_sozlama (kompaniya_id bigint primary key, ortiqcha boolean);
    create table public.t2_hm_reja (kompaniya_id bigint, tarif_kod text, holat text, tugaydi date);
    create table public.t2_tarif (kod text, disk_bayt bigint);
    create table public.t2_token_sozlama (id int primary key, disk_bepul_shaxsiy_bayt bigint, disk_bepul_kompaniya_bayt bigint, disk_ortiqcha_max_bayt bigint,
      usd_kurs numeric, token_som numeric, trafik_bepul_oylik_bayt bigint default 0, royxat_bonus_token numeric default 0);
    insert into public.t2_token_sozlama values (1, ${100 * MB}, ${300 * MB}, ${50 * GB}, 12700, 100, 0, 1000);
    create table public.t2_token_narx_tolovchi (amal_kodi text, tolovchi text, holat text, token numeric);
    insert into public.t2_token_narx_tolovchi values ('disk_ortiqcha', 'kompaniya', 'tasdiqlangan', 2);
    create table public.t2_token_harakat (id bigint generated always as identity primary key, kompaniya_id bigint not null, foydalanuvchi_id bigint,
      miqdor numeric(14,2) not null check (miqdor <> 0), tur text not null, amal text, birlik_soni numeric(14,2), izoh text, meta jsonb default '{}', operation_id uuid not null unique);
    create function public.t2_token_balans(p bigint) returns numeric language sql as 'select coalesce(sum(miqdor), 0) from public.t2_token_harakat where kompaniya_id = p';
    create table public.t2_hm_hisob (kompaniya_id bigint not null, sana date not null, tur text not null, bayt bigint not null default 0, token numeric not null default 0, holat text not null,
      primary key (kompaniya_id, sana, tur));
    create table public.t2_hm_trafik (kalit text primary key, chiqish bigint default 0, haq_olingan_mb bigint default 0);
    create table public.t2_outbox (kompaniya_id bigint, mavzu text, entity_jadval text, entity_id bigint, qabul_kompaniya_idlar bigint[], payload jsonb, operation_id uuid unique);
    create table public.t2_yonalish (kalit text primary key, nom text not null, nom_ru text not null, guruh text not null, qollanish text[] not null default '{shaxs}',
      eski_taxalluslar text[] not null default '{}', faol boolean not null default true, tartib int not null default 0);
    insert into public.t2_yonalish (kalit, nom, nom_ru, guruh, qollanish, tartib) values
      ('usta', 'Usta', 'Мастер', 'pudrat', '{shaxs}', 1), ('haydovchi', 'Haydovchi', 'Водитель', 'logistika', '{shaxs,munosabat}', 2),
      ('bank', 'Bank', 'Банк', 'moliya', '{tashkilot}', 3), ('pto', 'PTO', 'ПТО', 'ichki', '{shaxs}', 4);
    create table public.t2_shaxs_yonalish (foydalanuvchi_id bigint not null, yonalish text not null references public.t2_yonalish(kalit), hudud text, tajriba_yil smallint,
      ochiq boolean not null default false, tasdiqlangan boolean not null default false, holat text not null default 'faol', yaratildi timestamptz not null default now(),
      yangilandi timestamptz not null default now(), primary key (foydalanuvchi_id, yonalish));
    insert into public.t2_foydalanuvchi (id, login, ism, holat) values (1,'yangi@x.uz','Yangi Odam','faol'), (2,'kompaniyali','Kompaniyali','faol'), (3,'sinov','Sinov','faol'),
      (4,'ism_yoq',null,'faol'), (5,'o''chgan','Ochgan','birlashtirildi'), (6,'b1','B1','faol'), (7,'b2','B2','faol'), (8,'disk','Disk','faol');`);

  const f1 = await sql('../migrations/20261108000000_t2_ekotizim_f1_yadro_v1.sql');
  await db.exec(slice(f1, 'create or replace function public.t2_shaxs_yonalish_saqla_v1(', 'end $$;'));
  const k2 = await sql('../migrations/20270210000200_t2_disk_bepul_kvota_v1.sql');
  await db.exec(slice(k2, 'create or replace function public._t2_hm_limit_v1('));
  await db.exec(slice(k2, 'create or replace function public._t2_hm_kvota_v1('));
  await db.exec(await sql('../migrations/20270212000200_t2_disk_ortiqcha_token_v1.sql'));
  const mig = await sql(`../migrations/${NOM}.sql`);
  await db.exec(mig);

  // 1) yangi odam: shaxsiy ish joyi + o'zi boss + hamyon + bir martalik bonus
  const op1 = await uuid();
  const a = await ensure(1, op1);
  t(a.ok && a.yangi === true && a.turi === 'shaxsiy' && a.rol === 'boss' && a.bonus_berildi === true && Number(a.balans) === 1000, 'yangi foydalanuvchi: shaxsiy ish joyi yaratildi, boss, 1000 token');
  const k1 = (await q('select * from public.t2_kompaniya where id = $1', [a.kompaniya_id]))[0];
  t(k1.turi === 'shaxsiy' && Number(k1.shaxsiy_egasi_id) === 1 && k1.nom === 'Shaxsiy — Yangi Odam', 'turi=shaxsiy, shaxsiy_egasi_id=1, nomi ismdan');
  t((await q("select 1 from public.t2_azolik where foydalanuvchi_id = 1 and kompaniya_id = $1 and rol = 'boss' and holat = 'faol'", [a.kompaniya_id])).length === 1, 'egasi - boss a\'zo');
  // 2) idempotentlik
  const b = await ensure(1, await uuid());
  t(b.ok && b.yangi === false && b.kompaniya_id === a.kompaniya_id && b.bonus_berildi === false && Number(b.balans) === 1000, 'takror chaqiruv: o\'sha joy, ikkinchi bonus yo\'q');
  const c = await ensure(1, op1);
  t(c.takror === true && c.kompaniya_id === a.kompaniya_id, 'bir xil operation_id: takror natija');
  const cf = await ensure(2, op1);
  t(cf.ok === false && cf.code === 'OPERATION_CONFLICT', 'operation_id boshqa actorniki: OPERATION_CONFLICT');
  t(Number(await r("select count(*) as r from public.t2_kompaniya where shaxsiy_egasi_id = 1")) === 1, 'bitta odam - bitta shaxsiy joy');
  await ensure(1, null); await ensure(1);
  t(Number(await r("select count(*) as r from public.t2_token_harakat where foydalanuvchi_id = 1 and tur = 'bonus'")) === 1, 'bonus umrida bir marta');
  // a'zolik tiklanishi
  await db.exec(`update public.t2_azolik set holat = 'olib_tashlandi' where foydalanuvchi_id = 1`);
  await ensure(1);
  t((await q("select 1 from public.t2_azolik where foydalanuvchi_id = 1 and holat = 'faol' and rol = 'boss'")).length === 1, 'olib tashlangan egasi a\'zoligi tiklandi');

  // 3) boshqa ish joyida a'zoligi bor: shaxsiy joy ochiladi, bonus berilmaydi
  const kk = await r("insert into public.t2_kompaniya (nom, turi) values ('Pudrat MChJ', 'tashkilot') returning id as r");
  await db.exec(`insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (2, ${kk}, 'prorab')`);
  const d = await ensure(2);
  t(d.ok && d.yangi && d.bonus_berildi === false && Number(d.balans) === 0 && d.kompaniya_id !== kk, 'kompaniya a\'zosi: shaxsiy joy bor, bonus yo\'q (hamyon 0)');
  t(Number(await r(`select count(*) as r from public.t2_azolik where foydalanuvchi_id = 2 and kompaniya_id = ${kk} and rol = 'prorab'`)) === 1, 'mavjud a\'zolik tegilmadi');

  // 4) sinov orqali ochilgan shaxsiy joy bog'lanadi, ikki marta bonus yo'q
  const ks = await r("insert into public.t2_kompaniya (nom, turi) values ('Sinov — Sinov', 'shaxsiy') returning id as r");
  await db.exec(`insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (3, ${ks}, 'boss');
    insert into public.t2_token_harakat (kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, operation_id) values (${ks}, 3, 1000, 'bonus', 'sinov_boshlangich', md5('sinov_boshlangich:3')::uuid)`);
  const e = await ensure(3);
  t(e.ok && e.yangi === false && e.bogland === true && e.kompaniya_id === ks && e.bonus_berildi === false && Number(e.balans) === 1000, 'sinov joyi bog\'landi (yangi ochilmadi), bonus ikki marta berilmadi');
  t(Number(await r('select count(*) as r from public.t2_kompaniya')) === 4, 'jami kompaniya soni to\'g\'ri (yangi, tashkilot, yangi-2, sinov)');

  // 5) ism yo'q -> login; noto'g'ri actor
  const g = await ensure(4);
  t(g.ok && (await q('select nom from public.t2_kompaniya where id = $1', [g.kompaniya_id]))[0].nom === 'Shaxsiy — ism_yoq', 'ism yo\'q: login ishlatildi');
  t((await ensure(5)).code === 'ACTOR_NOT_FOUND' && (await ensure(999)).code === 'ACTOR_NOT_FOUND' && (await ensure(null)).code === 'AUTH_REQUIRED' && (await ensure(0)).code === 'AUTH_REQUIRED', 'faol bo\'lmagan/yo\'q actor rad etiladi');
  await db.exec('update public.t2_token_sozlama set royxat_bonus_token = 0');
  const h = await ensure(6);
  t(h.ok && h.bonus_berildi === false && Number(h.balans) === 0, 'bonus sozlamasi 0: bonus yo\'q, hamyon baribir bor');
  await db.exec('update public.t2_token_sozlama set royxat_bonus_token = 1000');

  // 6) backfill: quruq (hech narsa yozmaydi) -> haqiqiy (bonussiz) -> takror
  const bf0 = await r('select public.t2_kompaniya_shaxsiy_backfill_v1() as r');
  const sonOld = Number(await r('select count(*) as r from public.t2_kompaniya'));
  t(bf0.quruq === true && bf0.nomzod === 2 && sonOld === 6, 'backfill sukut bo\'yicha QURUQ: nomzod 2 (b2, disk), hech narsa yozilmadi');
  const bf = await r('select public.t2_kompaniya_shaxsiy_backfill_v1(true, 100) as r');
  t(bf.quruq === false && bf.yaratildi === 2 && bf.xato === 0 && bf.qolgan === 0, 'backfill: 2 ta shaxsiy joy yaratildi');
  t(Number(await r("select count(*) as r from public.t2_token_harakat where tur = 'bonus' and foydalanuvchi_id in (7, 8)")) === 0, 'backfill bonus BERMAYDI');
  const bf2 = await r('select public.t2_kompaniya_shaxsiy_backfill_v1(true, 100) as r');
  t(bf2.nomzod === 0 && bf2.yaratildi === 0, 'backfill takror: hech narsa');
  const kuser = await r('select public.t2_kompaniya_shaxsiy_ta_minla_v1(7, null, true) as r');
  t(kuser.yangi === false && kuser.bonus_berildi === true && Number(kuser.balans) === 1000, 'backfill qilingan foydalanuvchi keyingi kirishda bonusni oladi (qoida bo\'yicha, bir marta)');

  // 7) disk: shaxsiy ish joyi 100 MB bepul, tashkilot 300 MB; ortiqcha - oddiy kompaniya yo'li (hamyon, oylik yig'ish)
  const kd = (await ensure(8)).kompaniya_id;
  t(Number(await r('select public._t2_hm_limit_v1($1) as r', [kd])) === 100 * MB, 'shaxsiy ish joyi bepul disk limiti = 100 MB');
  t(Number(await r('select public._t2_hm_limit_v1($1) as r', [kk])) === 300 * MB, 'tashkilot limiti = 300 MB (o\'zgarmagan)');
  t(Number(await r('select public._t2_hm_limit_v1(null) as r')) === 100 * MB, 'egasiz (eski shaxsiy) limit = 100 MB (o\'zgarmagan)');
  await db.exec(`insert into public.t2_token_harakat (kompaniya_id, miqdor, tur, operation_id) values (${kd}, 100, 'toldirish', gen_random_uuid());
    insert into public.t2_hm_fayl (kompaniya_id) values (${kd}); insert into public.t2_hm_versiya (fayl_id, bayt) select max(id), ${100 * MB + GB} from public.t2_hm_fayl;`);
  const kv = await r('select public._t2_hm_kvota_v1($1, null) as r', [kd]);
  t(Number(kv.limit) === 100 * MB && Number(kv.ortiqcha_bayt) === GB && kv.kunlik_token !== null, 'kvota: limit 100 MB, ortiqcha 1 GB, kunlik token hamyondan hisoblanadi');
  for (const dd of ['2027-02-15', '2027-02-15', '2027-02-16']) await r('select public.t2_disk_ortiqcha_yech_v1($1::date) as r', [dd]);
  const oy = (await q('select kompaniya_id, bayt_kun::float b, holat from public.t2_hm_xotira_oy where kompaniya_id = $1', [kd]))[0];
  t(oy && oy.b === 2 * GB && oy.holat === 'yigilmoqda', 'ortiqcha disk shaxsiy ish joyi uchun ham oddiy yo\'l bilan yig\'iladi');
  await r("select public.t2_disk_ortiqcha_yech_v1('2027-03-01'::date) as r");
  const sarf = await q("select miqdor::float m from public.t2_token_harakat where kompaniya_id = $1 and amal = 'hujjat_xotira'", [kd]);
  t(sarf.length === 1 && sarf[0].m === -0.27, 'oy yopildi: shaxsiy hamyondan BITTA daftar qatori (-0.27)');

  // 8) Men kimman: katalog (faqat shaxs) + o'z yo'nalishlari (mavjud t2_shaxs_yonalish_saqla_v1)
  const lst0 = await r('select public.t2_shaxs_yonalish_royxat_v1(1) as r');
  t(lst0.ok && lst0.katalog.length === 3 && !lst0.katalog.some((x) => x.kalit === 'bank') && lst0.mening.length === 0 && Number(lst0.shaxsiy_kompaniya_id) === a.kompaniya_id, 'royxat: katalog faqat shaxs yo\'nalishlari, o\'ziniki bo\'sh, shaxsiy joy id');
  const sv = await r(`select public.t2_shaxs_yonalish_saqla_v1(1, '[{"yonalish":"usta"},{"yonalish":"haydovchi","hudud":"Toshkent"}]'::jsonb, gen_random_uuid()) as r`);
  t(sv.ok && sv.soni === 2, 'mavjud t2_shaxs_yonalish_saqla_v1 ishlaydi (2 yo\'nalish)');
  const lst1 = await r('select public.t2_shaxs_yonalish_royxat_v1(1) as r');
  t(lst1.mening.length === 2 && lst1.mening.find((x) => x.yonalish === 'haydovchi').hudud === 'Toshkent', 'royxat: saqlangan yo\'nalishlar qaytadi');
  t((await r('select public.t2_shaxs_yonalish_royxat_v1(999) as r')).code === 'AUTH_REQUIRED', 'royxat: noma\'lum actor rad etiladi');

  // 9) grantlar, acceptance, rollback, qayta qo'llash
  const gr = (await q(`select has_function_privilege('authenticated','public.t2_kompaniya_shaxsiy_ta_minla_v1(bigint,uuid,boolean)','execute') a, has_function_privilege('anon','public.t2_kompaniya_shaxsiy_backfill_v1(boolean,integer)','execute') b,
    has_function_privilege('service_role','public.t2_kompaniya_shaxsiy_ta_minla_v1(bigint,uuid,boolean)','execute') c, has_function_privilege('authenticated','public.t2_shaxs_yonalish_royxat_v1(bigint)','execute') d`))[0];
  t(!gr.a && !gr.b && gr.c && !gr.d, 'grantlar: faqat service_role');
  await db.exec(await sql(`../migrations/${NOM}.acceptance.sql`)); t(true, 'acceptance');
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  t((await q(`select to_regprocedure('public.t2_kompaniya_shaxsiy_ta_minla_v1(bigint,uuid,boolean)') r`))[0].r === null, 'rollback: funksiyalar o\'chdi');
  t(Number(await r('select public._t2_hm_limit_v1($1) as r', [kd])) === 300 * MB, 'rollback: disk limiti eski (300 MB)');
  await db.exec(mig);
  t(Number(await r('select public._t2_hm_limit_v1($1) as r', [kd])) === 100 * MB, 'qayta qo\'llash ishlaydi (100 MB)');
  console.log(`\n${ok} OK, 0 FAIL`);
} catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await db.close(); }
