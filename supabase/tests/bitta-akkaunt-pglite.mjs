// BITTA AKKAUNT (20270220120000) - pglite: bir odam = bir akkaunt. Haqiqiy migratsiya bo'laklari ustida: band telefon rad, raqam egasi begonaga oshkor emas, umumiy qurilma ruxsat,
// bir odam ko'p kompaniya ruxsat, birlashtirish hammasini ko'chiradi va jurnallaydi, sinov rejimi iz qoldirmaydi, qaytarish, superadmin bo'lmagan - rad. Sintetik, prodga ulanmaydi.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/bitta-akkaunt-pglite.mjs
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const papka = new URL('../migrations/', import.meta.url);
const sql = async (f) => (await readFile(new URL(f, papka), 'utf8')).replace(/\r\n/g, '\n');
const q = async (s, p) => (await db.query(s, p)).rows;
const r = async (s, p) => (await q(s, p))[0]?.r;
const NOM = '20270220120000_t2_bitta_akkaunt_v1';
let ok = 0; const t = (c, n) => { assert.ok(c, n); ok++; console.log('OK  ', n); };
const slice = (src, head, tail) => { const a = src.indexOf(head); assert.ok(a >= 0, head); const b = src.indexOf(tail, a + head.length); assert.ok(b >= 0, tail); return src.slice(a, b + tail.length); };
const op = () => r('select gen_random_uuid()::text as r');
const fayllar = (await readdir(papka)).filter((f) => f.endsWith('.sql') && !/rollback|acceptance/.test(f)).sort();
const jadval = async (nom) => { for (const f of fayllar) { const m = (await sql(f)).match(new RegExp(`create table (?:if not exists )?public\\.${nom}\\s*\\([\\s\\S]*?\\)\\s*;`, 'i')); if (m) return m[0]; } throw new Error(nom); };
const ADMIN = 900, tel = (n) => '+99890' + String(1000000 + n), xesh = (c) => c.repeat(64);

try {
  await db.exec(`create role service_role; create role anon; create role authenticated;
    create table public.t2_foydalanuvchi (id bigint primary key, login text unique, email text, ism text, holat text not null default 'faol' check (holat in ('faol', 'bekor', 'birlashtirildi')), yaratildi timestamptz not null default now(),
      parol_hash text, google_sub text unique, email_tasdiqlandi_at timestamptz, telefon text, telefon_e164 text, telefon_manba text, telefon_tasdiqlangan boolean not null default false, birlashgan_id bigint, sessiya_bekor_dan timestamptz,
      constraint t2_foydalanuvchi_telefon_manba_chk check (telefon_manba is null or telefon_manba in ('admin', 'telegram')),
      constraint t2_foydalanuvchi_telefon_e164_chk check (telefon_e164 is null or telefon_e164 ~ '^\\+998[2-9][0-9]{8}$'));
    create unique index t2_foydalanuvchi_telefon_e164_uq on public.t2_foydalanuvchi (telefon_e164) where telefon_e164 is not null;
    create table public.t2_kompaniya (id bigint primary key, nom text not null, turi text not null default 'tashkilot', shaxsiy_egasi_id bigint unique);
    create table public.t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint not null references public.t2_foydalanuvchi(id), kompaniya_id bigint not null references public.t2_kompaniya(id),
      rol text not null default 'boss', holat text not null default 'faol' check (holat in ('faol', 'bekor')), ruxsat_versiya integer default 0, unique (foydalanuvchi_id, kompaniya_id));
    create table public.t2_token_sozlama (id int primary key, royxat_bonus_token numeric default 0); insert into public.t2_token_sozlama values (1, 1000);
    create table public.t2_token_harakat (id bigint generated always as identity primary key, kompaniya_id bigint not null, foydalanuvchi_id bigint, miqdor numeric(14,2) not null check (miqdor <> 0), tur text not null, amal text,
      birlik_soni numeric(14,2), izoh text, meta jsonb default '{}', operation_id uuid not null unique, bogliq_operation_id uuid, yaratildi timestamptz not null default now());
    create function public.t2_token_balans(p bigint) returns numeric language sql as 'select coalesce(sum(miqdor), 0) from public.t2_token_harakat where kompaniya_id = p';
    create function public.t2_audit_yoz(a bigint, b text, c text, d bigint, e text, f text, g text) returns void language sql as 'select 1';
    create table public.sinov_audit (actor bigint, amal text, izoh text);
    create function public._t2_profil_audit(a bigint, b text, c text) returns void language sql as 'insert into public.sinov_audit values (a, b, c)';
    create function public.t2_platforma_superadmin(p bigint) returns boolean language sql stable as 'select p = ${ADMIN}';
    create table public.t2_onboarding_command_log (operation_id uuid primary key, actor_id bigint not null, command text not null, natija jsonb not null, created_at timestamptz not null default now());
    create table public.t2_kirish_nonce (id bigint generated always as identity primary key, nonce_xesh text unique, brauzer_xesh text, belgi text, ip_belgi text, tugaydi timestamptz, maqsad text, actor_id bigint,
      holat text not null default 'kutmoqda', telefon_e164 text, telegram_user_id bigint, xato_urinish int not null default 0, sorov_soni int not null default 0, ishlatildi_at timestamptz);
    create function public._t2_kompaniya_yarat_asosiy(a bigint, nom text, inn text, tel text) returns jsonb language sql as $q$ select '{}'::jsonb $q$;
    create table public.t2_kadr_mustaqil (id bigint primary key, kompaniya_id bigint not null, foydalanuvchi_id bigint, ism_sharif text, holat text not null default 'faol');
    create table public.t2_loyiha (id bigint primary key); create table public.t2_obyekt (id bigint primary key); insert into public.t2_loyiha values (1), (2); insert into public.t2_obyekt values (1);
    create table public.t2_tomon_aloqa (id bigint primary key); create table public.t2_kontragent (id bigint primary key); create table public.t2_buyurtma (id bigint primary key); create table public.t2_f2_tekshiruv_bog (id bigint primary key); create table public.t2_sotuv_birlik (id bigint primary key); create table public.t2_token_paket (kod text primary key);
    create table public.sinov_imzo (id bigint primary key, foydalanuvchi_id bigint not null, matn text not null); create table public.t2_tr_mashina (id bigint primary key); create table public.t2_tr_reys (id bigint primary key);
    create table public.t2_yonalish (kalit text primary key); insert into public.t2_yonalish values ('beton'), ('gisht');
    create table public.t2_obuna_reja (kod text primary key); insert into public.t2_obuna_reja values ('r1');`);
  // Haqiqiy jadvallar (migratsiya matnidan) - cheklov va noyobliklar prod bilan bir xil
  for (const n of ['t2_ozi_royxat_log', 't2_telegram_ulanish', 't2_bildirishnoma_qurilma', 't2_yb_yuk', 't2_yb_navbat', 't2_yb_tashuvchi', 't2_yb_mashina', 't2_yb_haydovchi', 't2_yb_taklif', 't2_yb_bron', 't2_yb_navbat_taklif', 't2_yb_hodisa', 't2_yb_baho', 't2_yb_haydovchi_hujjat',
    't2_reyting_baho', 't2_baho', 't2_bz_profil', 't2_bz_elon', 't2_bz_sorov', 't2_bz_taklif', 't2_tr_haydovchi', 't2_shaxs_yonalish', 't2_mutaxassis_profil', 't2_obuna_faol', 't2_obuna_oyna', 't2_obuna_sorov', 't2_tolov_sorov', 't2_token_saga', 't2_token_referal', 't2_token_referal_kod',
    't2_topshiriq', 't2_xizmat_taklif', 't2_naryad', 't2_loyiha_foydalanuvchi_ruxsat', 't2_obyekt_foydalanuvchi_ruxsat', 't2_nazorat_tayinlash', 't2_f2_tekshiruv_ruxsat', 't2_sklad_mjsh', 't2_fayl_papka', 't2_hm_fayl', 't2_hm_ulashish', 't2_obyekt_ruxsat',
    't2_sotuv_mijoz', 't2_sotuv_bitim', 't2_kompaniya_taklif', 't2_suhbat_blok', 't2_suhbat_kontakt']) await db.exec(await jadval(n));
  // Keyingi migratsiyalar qo'shgan ustun va noyob indekslar
  await db.exec(`alter table public.t2_yb_bron add column haydovchi_id bigint references public.t2_foydalanuvchi(id); alter table public.t2_yb_tashuvchi add column onlayn boolean not null default false;
    alter table public.t2_topshiriq add column if not exists kutayotgan_foydalanuvchi_id bigint references public.t2_foydalanuvchi(id); alter table public.t2_naryad add column if not exists usta_foydalanuvchi_id bigint references public.t2_foydalanuvchi(id);
    alter table public.t2_fayl_papka add column egasi_foydalanuvchi_id bigint references public.t2_foydalanuvchi(id), alter column kompaniya_id drop not null;
    create unique index on public.t2_hm_fayl (coalesce(kompaniya_id, 0), coalesce(egasi_foydalanuvchi_id, 0), coalesce(papka_id, 0), lower(nom)) where savatda is null; create unique index on public.t2_yb_taklif (yuk_id, tashuvchi_id) where holat = 'faol';
    create unique index on public.t2_xizmat_taklif (mutaxassis_id, kompaniya_id) where holat = 'yuborildi'; create unique index on public.t2_nazorat_tayinlash (kompaniya_id, obyekt_id, foydalanuvchi_id) where holat = 'faol'; create unique index on public.t2_kompaniya_taklif (kompaniya_id, taklif_qilingan_id) where holat = 'kutmoqda';
    create unique index on public.t2_telegram_ulanish (telegram_user_id) where holat = 'faol'; create unique index on public.t2_telegram_ulanish (foydalanuvchi_id) where holat = 'faol';`);
  // Haqiqiy funksiyalar
  const baho = await sql('20270220110000_t2_haydovchi_yuk_topish_v1.sql');
  await db.exec(slice(baho, 'alter table public.t2_yb_baho\n', 'add column if not exists bekor_sabab text;'));
  for (const f of ['_t2_yb_baho_ochiqmi(', '_t2_yb_reyting_hisobla(']) await db.exec(slice(baho, 'create or replace function public.' + f, '\n$$;'));
  await db.exec(slice(await sql('20261110200000_t2_profil_xavfsizlik_v1.sql'), 'create or replace function public._t2_hisob_oxirgi(', 'end $$;'));
  const em = await sql('20261217200000_t2_kirish_emailsiz_v1.sql');
  for (const f of ['public.t2_telefon_norm_v1(', 'public._t2_kirish_niqob_v1(']) { const a = em.indexOf('create or replace function ' + f); const d = em.slice(a).match(/as (\$\w*\$)/)[1]; const b = em.indexOf(d, a); await db.exec(em.slice(a, em.indexOf(d, b + d.length) + d.length) + ';'); }
  const yag = await sql('20261218600000_t2_yagona_akkaunt_v1.sql');
  await db.exec(slice(yag, 'create table if not exists public.t2_kirish_usul', 'for each row execute function public._t2_usul_trg_tg_v1();'));
  const kv = await sql('20270204001100_t2_token_kvitansiya_v1.sql');
  await db.exec(slice(kv, 'create table if not exists public.t2_token_sinov_bonus_hisob', 'execute function public._t2_token_sinov_bonus_bir_marta_trg();'));
  await db.exec(slice(await sql('20261105310000_t2_token_narx_v2_tolov.sql'), 'create or replace function public._t2_sinov_bonus(', 'end $$;'));
  await db.exec(slice(await sql('20261105270000_t2_pto_tijorat_v1.sql'), 'create or replace function public.t2_token_toldir_v1(', 'end $$;'));
  await db.exec(await sql('20270212004950_t2_sinov_bonus_himoya_v1.sql'));
  // Odamning o'zi birlashtirishi: HOZIR prod'dagi (eski) ta'riflar - dalil uchun shu holicha
  await db.exec(await jadval('t2_azolik_ruxsat_qoshimcha')); await db.exec('alter table public.t2_azolik_ruxsat_qoshimcha add column if not exists berilgan boolean not null default true');
  await db.exec(slice(await sql('20270220100000_t2_darvoza_v1.sql'), 'create or replace function public._t2_rol_daraja_v1(', '\n$f$;'));
  await db.exec("create schema extensions; create function extensions.crypt(p text, h text) returns text language sql as $c$ select case when p = 'togri-parol' then h else 'xato' end $c$;");
  const eskiV1 = slice(await sql('20261110200000_t2_profil_xavfsizlik_v1.sql'), 'create or replace function public.t2_hisob_birlashtir_v1(', '\nend $$;'), eskiV2 = slice(yag, 'create or replace function public.t2_hisob_birlashtir_v2(', '\nend $f$;');
  await db.exec(eskiV1); await db.exec(eskiV2);
  const eskiTana = async () => r("select md5(string_agg(prosrc, '|' order by proname)) as r from pg_proc where proname in ('t2_hisob_birlashtir_v1', 't2_hisob_birlashtir_v2')"), eskiXesh = await eskiTana();

  const ODAM = [[1, 'ali', 'Ali Valiyev'], [2, 'ali2', 'ВАЛИЕВ АЛИ'], [3, 'vali', 'Vali Karimov'], [4, 'gani', 'Gani Sodiqov'], [5, 'soli', 'Soli Toshev'], [6, 'begona', 'Begona Odam'], [7, 'yangi', 'Yangi Mehmon'], [8, 'blok', 'Blok Odam'], [ADMIN, 'admin', 'Platforma']];
  for (const [id, login, ism] of ODAM) await db.query("insert into public.t2_foydalanuvchi (id, login, ism, parol_hash, yaratildi) values ($1, $2, $3, 'x', now() - interval '10 days')", [id, login, ism]);
  await db.query("update public.t2_foydalanuvchi set holat = 'bekor' where id = 8");
  await db.exec(`insert into public.t2_kompaniya (id, nom) values (101, 'A'), (102, 'B'), (103, 'C');`);
  // Migratsiyadan OLDIN bor tasdiqlangan telefon ham izga tushadi
  await db.query("update public.t2_foydalanuvchi set telefon_e164 = $1, telefon = $1, telefon_manba = 'telegram', telefon_tasdiqlangan = true where id = 3", [tel(3)]);

  // Hujjatdagi egasi uchun faqat-o'qish SQL: migratsiyadan OLDIN ishlaydi va hech narsa yozmaydi
  const hujjat = (await readFile(new URL('../../docs/BITTA_AKKAUNT.md', import.meta.url), 'utf8')).replace(/\r\n/g, '\n').match(/```sql\n([\s\S]*?)```/)[1];
  await db.query("update public.t2_foydalanuvchi set telefon = $1 where id = 4", [tel(3).replace('+998', '+998 ')]);
  const dub = (await db.exec(hujjat)).flatMap((x) => x.rows ?? []);
  t(dub.length === 1 && dub[0].belgi === 'telefon' && dub[0].akkauntlar.map(Number).join() === '3,4' && !JSON.stringify(dub).includes('99890'), 'hujjatdagi SQL mavjud dublikatni topadi, raqamni chiqarmaydi');
  await db.exec('update public.t2_foydalanuvchi set telefon = null where id = 4');

  await db.exec(await sql(`${NOM}.sql`)); await db.exec(await sql(`${NOM}.sql`));
  t(true, 'migratsiya ikki marta qo\'llanadi (idempotent)');
  await db.exec(await sql(`${NOM}.acceptance.sql`)); t(true, 'acceptance (faqat o\'qish)');
  t(Number(await r('select count(*) as r from public.t2_akkaunt_telefon_izi')) === 1 && !JSON.stringify(await q('select * from public.t2_akkaunt_telefon_izi')).includes('99890'), 'mavjud tasdiqlangan telefon izga tushdi, raqamning o\'zi saqlanmaydi (xesh)');

  // ── 1. Band telefon ──
  const boshla = async (u, p, ip = 'ip-' + u) => r('select public.t2_telefon_gateway_boshla_v1($1, $2, $3, $4::uuid) as r', [u, p, ip, await op()]);
  const band = await boshla(6, tel(3)), bosh = await boshla(7, tel(500));
  const shakl = (x) => JSON.stringify({ ...x, log_id: 0 });
  t(band.ok && shakl(band) === shakl(bosh), 'begona raqam yozganda javob bo\'sh raqamniki bilan AYNAN bir xil - raqam ro\'yxatda borligi bilinmaydi');
  await r("select public.t2_telefon_gateway_yozuv_v1($1, 'yuborildi', 'rq', null) as r", [band.log_id]);
  const td = await r('select public.t2_telefon_gateway_tasdiqla_v1(6, $1) as r', [band.log_id]);
  t(td.ok === false && td.code === 'TELEFON_BAND' && Object.keys(td).length === 2, 'egalik isbotlangach: TELEFON_BAND, lekin kimniki ekani aytilmaydi');
  t((await r('select telefon_e164 as r from public.t2_foydalanuvchi where id = 6')) === null, 'ikkinchi akkauntga band telefon yozilmadi');
  t(Number(await r("select count(*) as r from public.t2_akkaunt_signal where tur = 'telefon_toqnash' and a_id = 3 and b_id = 6")) === 1, 'to\'qnashuv superadmin ko\'rigiga belgi bo\'ldi');
  await db.query("insert into public.t2_kirish_nonce (nonce_xesh, brauzer_xesh, tugaydi, maqsad, actor_id, holat, telefon_e164, telegram_user_id) values ($1, $2, now() + interval '5 min', 'dokaz', 7, 'tasdiqlandi', $3, 77)", [xesh('a'), xesh('b'), tel(3)]);
  t((await r('select public.t2_telefon_telegram_tasdiqla_v1(7, $1, $2) as r', [xesh('a'), xesh('b')])).code === 'TELEFON_BAND', 'Telegram kontakt yo\'li ham band telefonni rad etadi');
  await db.query("update public.t2_foydalanuvchi set login = $1 where id = 5", [tel(55)]);
  const b5 = await boshla(7, tel(55)); await r("select public.t2_telefon_gateway_yozuv_v1($1, 'yuborildi', 'rq2', null) as r", [b5.log_id]);
  t((await r('select public.t2_telefon_gateway_tasdiqla_v1(7, $1) as r', [b5.log_id])).code === 'TELEFON_BAND', 'usul uzilgan bo\'lsa ham login sifatida turgan raqam ikkinchi akkauntga berilmaydi');
  await assert.rejects(db.query("update public.t2_foydalanuvchi set telefon_e164 = $1 where id = 4", [tel(3)]), /telefon_e164_uq/); ok++;
  const toza = await boshla(7, tel(501)); await r("select public.t2_telefon_gateway_yozuv_v1($1, 'yuborildi', 'rq3', null) as r", [toza.log_id]);
  t((await r('select public.t2_telefon_gateway_tasdiqla_v1(7, $1) as r', [toza.log_id])).ok === true, 'bo\'sh raqam odatdagidek tasdiqlanadi');

  // ── 2. Umumiy qurilma va ko'p kompaniya - qonuniy ──
  const royxat = async (a = ADMIN) => r('select public.t2_akkaunt_shubha_royxat_v1($1, 100) as r', [a]);
  const juft = (x, a, b) => x.qatorlar.find((k) => k.a.id === a && k.b.id === b);
  await db.exec('delete from public.t2_akkaunt_signal');
  const TOK = 'umumiy-telefon-tokeni-0001';
  for (const u of [3, 4, 5]) await db.query(`insert into public.t2_bildirishnoma_qurilma (foydalanuvchi_id, platforma, token) values ($1, 'android', $2) on conflict (token) do update set foydalanuvchi_id = excluded.foydalanuvchi_id`, [u, TOK]);
  t(Number(await r('select count(*) as r from public.t2_akkaunt_qurilma_izi')) === 3 && !JSON.stringify(await q('select * from public.t2_akkaunt_qurilma_izi')).includes('umumiy'), 'uch ishchi bitta telefonda: hammasi ro\'yxatdan o\'tdi (to\'siq yo\'q), iz - faqat xesh');
  t((await royxat()).jami === 0, 'umumiy qurilmaning o\'zi shubha emas');
  await db.exec(`insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (4, 101, 'usta'), (4, 102, 'usta'), (4, 103, 'boss')`);
  t((await r('select public.t2_asosiy_akkaunt_v1(4) as r')).asosiy === true && (await royxat()).jami === 0, 'bir odam uch kompaniyada: bitta akkaunt, asosiy, shubha yo\'q');
  t((await r('select public.t2_asosiy_akkaunt_v1(4) as r')).telefon_tasdiqlangan === false, 'telefon tasdiqlanmagan eski akkaunt ham ASOSIY bo\'lib qoladi (majburiylik sukutda o\'chiq)');

  // ── 3. Shubhali juftlik belgilari ──
  await db.query(`insert into public.t2_bildirishnoma_qurilma (foydalanuvchi_id, platforma, token) values (1, 'android', 'ali-telefoni-tokeni-000001')`);
  await db.query(`update public.t2_bildirishnoma_qurilma set foydalanuvchi_id = 2 where token = 'ali-telefoni-tokeni-000001'`);
  let R = await royxat();
  t(R.jami === 1 && juft(R, 1, 2).belgilar.join() === 'qurilma_ism' && juft(R, 1, 2).kuch === 'orta', 'bir qurilma + o\'xshash ism (lotin/kirill, tartib farqli) - ko\'rikka tushadi');
  await db.exec(`insert into public.t2_telegram_ulanish (foydalanuvchi_id, telegram_user_id, chat_id, holat, uzildi_at) values (1, 555, 555, 'uzildi', now()), (2, 555, 555, 'faol', null);
    insert into public.t2_yb_haydovchi_hujjat (foydalanuvchi_id, guvohnoma_raqam) values (1, 'AF 0099887'), (2, 'af0099887');`);
  R = await royxat();
  t(juft(R, 1, 2).belgilar.join() === 'guvohnoma,qurilma_ism,telegram' && juft(R, 1, 2).kuch === 'kuchli', 'bir Telegram (uzilgani ham) va bir guvohnoma - kuchli belgi');
  t(!/0099887|ali-telefoni|"555"|:555/i.test(JSON.stringify(R)), 'hisobotda guvohnoma raqami, qurilma va Telegram id yo\'q');
  await assert.rejects(royxat(6), /SUPERADMIN_KERAK/); ok++;
  t(true, 'superadmin bo\'lmagan odam ro\'yxatni ko\'ra olmaydi');
  const boshqa = async (a, x, y, s = 'aka-uka, ko\'rib chiqildi') => r('select public.t2_akkaunt_boshqa_odam_v1($1, $2, $3, $4, $5::uuid) as r', [a, x, y, s, await op()]);
  t((await boshqa(6, 1, 2)).code === 'SUPERADMIN_KERAK' && (await boshqa(ADMIN, 1, 2, ' ')).code === 'SABAB_KERAK', '«boshqa odam»: faqat superadmin, sabab majburiy');
  t((await boshqa(ADMIN, 2, 1)).ok && (await royxat()).jami === 0, '«boshqa odam» belgilangach juftlik ro\'yxatdan chiqadi');
  await db.exec(`insert into public.t2_akkaunt_signal (tur, a_id, b_id) values ('telefon_toqnash', 1, 2)`);
  t((await royxat()).jami === 1, 'YANGI belgi chiqsa juftlik qayta ko\'rinadi');

  // ── 4. Birlashtirish ──
  await db.exec(`insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (1, 101, 'usta'), (2, 102, 'pto');
    insert into public.t2_yb_yuk (id, kompaniya_id, yaratuvchi_id, nom) values (1, 103, 3, 'Q'), (2, 103, 3, 'Sh'), (3, 101, 1, 'G'), (4, 103, 2, 'B');
    insert into public.t2_yb_navbat (yuk_id) values (1), (2);
    insert into public.t2_yb_tashuvchi (foydalanuvchi_id, tur, ism, bekor_soni) values (1, 'yakka', 'Ali', 1), (2, 'yakka', 'Ali', 4), (5, 'yakka', 'Soli', 0);
    insert into public.t2_yb_mashina (tashuvchi_id, davlat_raqami) values (1, '01A111AA'), (2, '01A111AA'), (2, '01B222BB');
    insert into public.t2_yb_taklif (yuk_id, tashuvchi_id, mashina_id, kimdan, narx_qqs_siz, holat) values (1, 1, 1, 'tashuvchi', 100, 'qabul'), (2, 2, 3, 'tashuvchi', 100, 'qabul'), (3, 2, 2, 'tashuvchi', 100, 'qabul');
    insert into public.t2_yb_navbat_taklif (yuk_id, tashuvchi_id, tartib, holat) values (1, 1, 1, 'qabul'), (1, 2, 2, 'bekor'), (2, 2, 1, 'qabul');
    insert into public.t2_yb_bron (yuk_id, taklif_id, tashuvchi_id, mashina_id, narx_qqs_siz, qqs_foiz, tolov_shakli, qabul_kod, holat, haydovchi_id) values (1, 1, 1, 1, 100, 12, 'naqd', '1111', 'yopildi', null), (2, 2, 2, 3, 100, 12, 'naqd', '2222', 'yopildi', 2), (3, 3, 2, 2, 100, 12, 'naqd', '3333', 'yopildi', null);
    insert into public.t2_yb_haydovchi (tashuvchi_id, foydalanuvchi_id) values (3, 2), (2, 5), (2, 2);
    insert into public.t2_yb_baho (bron_id, kimdan_turi, kimdan_id, kimga_id, ball) values (1, 'ega', 3, 1, 5), (2, 'ega', 3, 2, 1), (3, 'ega', 1, 2, 5), (2, 'tashuvchi', 2, 3, 4);
    select public._t2_yb_reyting_hisobla(id) from public.t2_yb_tashuvchi;
    insert into public.t2_yb_hodisa (yuk_id, bron_id, tur, actor_id) values (2, 2, 'yuklandi', 2);
    insert into public.t2_reyting_baho (tur, bitim_id, kimdan_id, kimga_id, ball) values ('bozor', 1, 3, 2, 2), ('bozor', 2, 1, 2, 5), ('bozor', 3, 2, 3, 4);
    insert into public.t2_bz_profil (foydalanuvchi_id, nom) values (2, 'Ali do''kon'); insert into public.t2_bz_elon (sotuvchi_id, tur, sarlavha, birlik) values (2, 'tovar', 'Sement M400', 'kg');
    insert into public.t2_mutaxassis_profil (foydalanuvchi_id, kasb) values (2, 'pto');
    insert into public.t2_shaxs_yonalish (foydalanuvchi_id, yonalish) values (1, 'beton'), (2, 'beton'), (2, 'gisht');
    insert into public.t2_topshiriq (kompaniya_id, ijrochi_kompaniya_id, ijrochi_foydalanuvchi_id, kutayotgan_foydalanuvchi_id, yaratdi_actor_id, sarlavha, operation_id) values (102, 102, 2, 2, 2, 'Vazifa', gen_random_uuid());
    insert into public.t2_xizmat_taklif (mutaxassis_id, kompaniya_id, rol) values (1, 103, 'pto'), (2, 103, 'pto'), (2, 101, 'prorab');
    insert into public.t2_kadr_mustaqil (id, kompaniya_id, foydalanuvchi_id, ism_sharif) values (1, 102, 2, 'Ali');
    insert into public.t2_naryad (kompaniya_id, obyekt_id, raqam, usta_nom, usta_foydalanuvchi_id, yaratuvchi_id, qabul_kim) values (102, 1, 'N-001', 'Ali', 2, 2, 2);
    insert into public.t2_loyiha_foydalanuvchi_ruxsat (loyiha_id, foydalanuvchi_id, ruxsat, holat) values (1, 1, 'read', 'bekor'), (1, 2, 'manage', 'faol'), (2, 2, 'read', 'faol');
    insert into public.t2_obyekt_foydalanuvchi_ruxsat (obyekt_id, foydalanuvchi_id, ruxsat, berilgan_by) values (1, 2, 'write', 2);
    insert into public.t2_obyekt_ruxsat (kompaniya_id, obyekt_id, tur, masul_id, yaratdi_id) values (102, 1, 'ekspertiza', 2, 2);
    insert into public.t2_nazorat_tayinlash (kompaniya_id, obyekt_id, foydalanuvchi_id, berdi_actor_id) values (102, 1, 2, 2);
    insert into public.t2_sklad_mjsh (kompaniya_id, obyekt_id, foydalanuvchi_id, holat, tayinladi, operation_id) values (102, 1, 2, 'topshirildi', 3, gen_random_uuid());
    insert into public.t2_fayl_papka (kompaniya_id, egasi_foydalanuvchi_id, nom, yaratdi) values (null, 2, 'Shaxsiy', 2);
    insert into public.t2_hm_fayl (egasi_foydalanuvchi_id, papka_id, nom, yaratdi_id) values (2, 1, 'pasport.pdf', 2);
    insert into public.t2_hm_ulashish (nishon_turi, nishon_id, subyekt_turi, subyekt_id, daraja, bergan_id) values ('fayl', 9, 'foydalanuvchi', 2, 'korish', 3), ('fayl', 1, 'kompaniya', 2, 'korish', 2);
    insert into public.t2_sotuv_mijoz (kompaniya_id, fio, telefon, telefon_norm, masul_actor_id) values (102, 'Mijoz', '1', '998900000000', 2);
    insert into public.t2_sotuv_bitim (kompaniya_id, mijoz_id, masul_actor_id) values (102, 1, 2);
    insert into public.t2_suhbat_blok values (3, 2), (2, 4), (1, 2); insert into public.t2_suhbat_kontakt values (5, 2), (2, 3), (1, 3);
    insert into public.t2_kompaniya_taklif (kompaniya_id, taklif_qilingan_id, taklif_qiluvchi_id, rol) values (103, 2, 3, 'usta'), (101, 2, 3, 'usta');
    insert into public.t2_kompaniya (id, nom, turi, shaxsiy_egasi_id) values (201, 'Ali 1', 'shaxsiy', 1), (202, 'Ali 2', 'shaxsiy', 2);
    insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (1, 201, 'boss'), (2, 202, 'boss');
    insert into public.sinov_imzo values (1, 2, 'QR: Ali Valiyev imzoladi');
    insert into public.t2_token_harakat (kompaniya_id, foydalanuvchi_id, miqdor, tur, operation_id) values (102, 2, 700, 'toldirish', gen_random_uuid());`);
  await db.query("update public.t2_foydalanuvchi set telefon_e164 = $1, telefon = $1, telefon_manba = 'telegram', telefon_tasdiqlangan = true, email = 'ali2@sinov.test' where id = 2", [tel(2)]);
  const JADVALLAR = ['t2_foydalanuvchi', 't2_kompaniya', 't2_azolik', 't2_kompaniya_taklif', 't2_suhbat_blok', 't2_suhbat_kontakt', 't2_telegram_ulanish', 't2_kirish_usul', 't2_yb_yuk', 't2_yb_tashuvchi', 't2_yb_mashina', 't2_yb_haydovchi', 't2_yb_taklif', 't2_yb_navbat_taklif', 't2_yb_bron', 't2_yb_baho', 't2_yb_hodisa',
    't2_yb_haydovchi_hujjat', 't2_reyting_baho', 't2_bz_profil', 't2_bz_elon', 't2_mutaxassis_profil', 't2_shaxs_yonalish', 't2_topshiriq', 't2_xizmat_taklif', 't2_kadr_mustaqil', 't2_naryad', 't2_loyiha_foydalanuvchi_ruxsat', 't2_obyekt_foydalanuvchi_ruxsat', 't2_obyekt_ruxsat', 't2_nazorat_tayinlash',
    't2_sklad_mjsh', 't2_fayl_papka', 't2_hm_fayl', 't2_hm_ulashish', 't2_sotuv_mijoz', 't2_sotuv_bitim', 't2_token_harakat', 't2_token_sinov_bonus_hisob', 't2_obuna_oyna', 'sinov_imzo', 't2_akkaunt_birlashtirish', 't2_akkaunt_birlashtirish_jurnal'];
  const tartib = (d) => Object.fromEntries(Object.keys(d).sort().map((k) => [k, d[k]]));
  const surat = async () => { const o = {}; for (const j of JADVALLAR) o[j] = (await q(`select to_jsonb(x) as d from public.${j} x`)).map((x) => tartib(x.d)); return o; };
  const solishtir = (o, tashla = []) => Object.fromEntries(Object.entries(o).map(([j, l]) => [j, l.map((d) => JSON.stringify(Object.fromEntries(Object.entries(d).filter(([k]) => !tashla.includes(k))))).sort()]));
  const birl = async (a, x, y, dry, s = 'bir odam: Telegram va guvohnoma bir xil', o) => r('select public.t2_akkaunt_birlashtir_v1($1, $2, $3, $4, $5, $6::uuid) as r', [a, x, y, s, dry, o ?? await op()]);
  const son = async (s) => Number(await r(s));
  const ozi2 = async (x, y, dokaz = 'email', o) => r('select public.t2_hisob_birlashtir_v2($1, $2, $3, $4::uuid) as r', [x, y, dokaz, o ?? await op()]);
  const ozi1 = async (x, login, parol = 'togri-parol') => r('select public.t2_hisob_birlashtir_v1($1, $2, $3) as r', [x, login, parol]);

  // 4.0 DALIL: eski yo'l (v1 parol, v2 email/Google/Telegram) nima qilardi. Bitta kompaniya, ochiq reyslar, har xil guvohnoma, ishlatilgan limit va bonus - baribir birlashtirgan
  for (const [nom, chaqir] of [['v1', () => ozi1(1, 'ali2')], ['v2', () => ozi2(1, 2)]]) {
    await db.exec('begin'); await db.exec(eskiV1); await db.exec(eskiV2);
    await db.exec(`insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (2, 101, 'boss'); update public.t2_yb_bron set holat = 'yolda' where id in (1, 2); update public.t2_yb_haydovchi_hujjat set guvohnoma_raqam = 'AB1234567' where foydalanuvchi_id = 2;
      insert into public.t2_obuna_faol (reja_kod, daraja, kompaniya_id, davr, tugaydi) values ('r1', 'kompaniya', 102, 'oylik', now() + interval '9 days'); insert into public.t2_obuna_oyna (obuna_id, foydalanuvchi_id, oyna5_sarf) select id, 2, 50 from public.t2_obuna_faol;
      insert into public.t2_token_sinov_bonus_hisob (foydalanuvchi_id, kompaniya_id) values (2, 202); insert into public.t2_token_harakat (kompaniya_id, miqdor, tur, operation_id) values (202, 100, 'bonus', gen_random_uuid());`);
    const yomon = Number(await r('select reyting_ortacha as r from public.t2_yb_tashuvchi where id = 2')), men = await r('select reyting_ortacha as r from public.t2_yb_tashuvchi where id = 1');
    t((await chaqir()).ok === true, `eski ${nom}: hech bir to'siqni ko'rmay birlashtirardi`);
    t(await son('select count(*) as r from public.t2_obuna_oyna where foydalanuvchi_id = 2 and oyna5_sarf = 50') === 1 && await son('select count(*) as r from public.t2_obuna_oyna where foydalanuvchi_id = 1') === 0 && await son("select count(*) as r from public.t2_azolik where foydalanuvchi_id = 1 and kompaniya_id = 102 and holat = 'faol'") === 1,
      `eski ${nom}, limit: sarf yopilgan akkauntda qolardi, odam o'sha kompaniyaga toza limit bilan kirardi`);
    t(await son('select count(*) as r from public.t2_token_sinov_bonus_hisob where foydalanuvchi_id = 1') === 0 && await son("select count(*) as r from public.t2_azolik where foydalanuvchi_id = 1 and kompaniya_id = 202 and holat = 'faol'") === 1, `eski ${nom}, bonus: bonus tokenli ikkinchi ish joyi asosiyga o'tardi, «bonus olgan» belgisi o'tmasdi`);
    t(yomon === 3 && Number(men) === 5 && await son('select count(*) as r from public.t2_yb_baho where 2 in (kimdan_id, kimga_id)') === 3 && await son('select count(*) as r from public.t2_yb_baho where kimga_id = 2 and ball = 1') === 1 && String(await r('select reyting_ortacha as r from public.t2_yb_tashuvchi where id = 1')) === String(men), `eski ${nom}, baho: yomon baholar yopilgan akkauntda qolib, asosiy toza ko'rinardi`);
    t((await r('select rol as r from public.t2_azolik where foydalanuvchi_id = 1 and kompaniya_id = 101')) === (nom === 'v2' ? 'boss' : 'usta') && await son('select count(*) as r from public.t2_akkaunt_birlashtirish') === 0, `eski ${nom}, a'zolik: ${nom === 'v2' ? 'usta jimgina boss bo\'lardi' : 'ikkinchi rol jimgina yopilardi'}, jurnalsiz (qaytarib bo'lmasdi)`);
    await db.exec('rollback');
  }
  t((await birl(6, 1, 2, false)).code === 'SUPERADMIN_KERAK' && (await birl(null, 1, 2, false)).code === 'SUPERADMIN_KERAK' && (await birl(1, 1, 2, true)).code === 'SUPERADMIN_KERAK', 'superadmin bo\'lmagan (akkaunt egasining o\'zi ham) birlashtira olmaydi');
  t((await birl(ADMIN, 1, 2, false, '')).code === 'SABAB_KERAK' && (await birl(ADMIN, 1, 1, false)).code === 'JUFTLIK_NOTOGRI' && (await birl(ADMIN, 1, 8, false)).code === 'HISOB_FAOL_EMAS' && (await birl(ADMIN, 1, ADMIN, false)).code === 'SUPERADMIN_HISOB', 'sabab, juftlik, bloklangan va superadmin akkaunt himoyasi');

  // 4.1 RAD: odam hal qiladigan holat. Sinovda ro'yxat, haqiqiy bajarishda hech narsa o'zgarmaydi. Har holat o'z tranzaksiyasida.
  const rad = async (nom, domen, kod, tayyor, jami = 1) => {
    await db.exec('begin'); await db.exec(tayyor);
    const oldin = solishtir(await surat()), d = await birl(ADMIN, 1, 2, true), h = await birl(ADMIN, 1, 2, false);
    t(d.ok && d.rad.length === jami && d.rad.some((x) => x.kod === kod && x.domen === domen && x.soni > 0) && d.qaytarish_muddati === null && d.domenlar[domen].rad.some((x) => x.kod === kod) && Object.keys(d.domenlar[domen].kochdi).length === 0
      && h.ok === false && h.code === 'RAD_ETILDI' && h.rad.length === jami, `RAD ${kod}: ${nom}`);
    // Odamning o'zi ham shu qoidalarni chetlab o'ta olmaydi: to'rt isbotning hammasi (email, Google, Telegram, parol) xuddi shu ro'yxat bilan rad etiladi
    for (const x of [await ozi2(1, 2, 'email'), await ozi2(1, 2, 'google'), await ozi2(1, 2, 'telegram'), await ozi1(1, 'ali2')]) assert.deepEqual(x, h, 'odamning o\'zi: ' + kod);
    t(await son('select count(*) as r from public.t2_onboarding_command_log') === 0 && await son("select count(*) as r from public.sinov_audit") === 0, `RAD ${kod}: odam o'zi birlashtirganda ham (email, Google, Telegram, parol)`);
    assert.deepEqual(solishtir(await surat()), oldin); ok++;
    await db.exec('rollback'); return d;
  };
  const rol = await rad('ikkalasi bir kompaniyada', 'platforma', 'AZOLIK_IKKALASIDA', "insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (2, 101, 'boss')");
  t(rol.rad[0].kompaniya_id === 101 && rol.rad[0].asosiy_rol === 'usta' && rol.rad[0].ikkinchi_rol === 'boss', 'to\'qnashgan rollar ko\'rsatiladi, tizim o\'zi tanlamaydi');
  await rad('asosiy u yerdan bo\'shatilgan bo\'lsa ham tizim qayta ochmaydi', 'platforma', 'AZOLIK_IKKALASIDA', "insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (1, 102, 'usta', 'bekor')");
  await rad('ikkalasida ochiq reys', 'logistika', 'OCHIQ_REYS_IKKALASIDA', "update public.t2_yb_bron set holat = 'yolda' where id in (1, 2)");
  await rad('ikkalasi bir yukka taklif bergan', 'logistika', 'YUK_TAKLIF_IKKALASIDA', "insert into public.t2_yb_taklif (yuk_id, tashuvchi_id, kimdan, narx_qqs_siz) values (4, 1, 'tashuvchi', 5), (4, 2, 'tashuvchi', 6)");
  await rad('biri firma, biri yakka', 'logistika', 'TASHUVCHI_PROFIL_FARQLI', "update public.t2_yb_tashuvchi set tur = 'firma', kompaniya_id = 102 where id = 2");
  await rad('guvohnoma raqamlari boshqa-boshqa', 'logistika', 'GUVOHNOMA_FARQLI', "update public.t2_yb_haydovchi_hujjat set guvohnoma_raqam = 'AB1234567' where foydalanuvchi_id = 2");
  await rad('ikki xil firma do\'koni', 'bozor', 'BOZOR_PROFIL_FARQLI', "insert into public.t2_bz_profil (foydalanuvchi_id, nom, kompaniya_id) values (1, 'Firma', 101)");
  await rad('bitta so\'rovga ikki taklif', 'bozor', 'BOZOR_TAKLIF_IKKALASIDA', "insert into public.t2_bz_profil (foydalanuvchi_id, nom) values (1, 'Ali 1'); insert into public.t2_bz_sorov (kompaniya_id, actor_id, nom, birlik, hajm, operation_id) values (103, 3, 'Sement', 'kg', 5, gen_random_uuid()); insert into public.t2_bz_taklif (sorov_id, sotuvchi_id, narx_qqs_siz) values (1, 1, 5), (1, 2, 6)");
  await rad('bir kompaniyada ikkita xodim kartasi', 'kadr', 'KADR_KARTA_IKKALASIDA', "insert into public.t2_kadr_mustaqil (id, kompaniya_id, foydalanuvchi_id, ism_sharif) values (2, 102, 1, 'Ali')");
  await rad('ochiq moddiy javobgarlik', 'resurs', 'MODDIY_JAVOBGAR', "update public.t2_sklad_mjsh set holat = 'faol'");
  await rad('ildizda bir xil nomli fayl', 'hujjat', 'FAYL_NOMI_BIR_XIL', "update public.t2_hm_fayl set papka_id = null; insert into public.t2_hm_fayl (egasi_foydalanuvchi_id, nom, yaratdi_id) values (1, 'PASPORT.pdf', 1)");
  // Pul: qo'shilmaydi, ko'chirilmaydi, izi bo'lsa birlashtirish to'xtaydi (egasi qarorigacha)
  await rad('shaxsiy obuna', 'pul', 'OBUNA_SHAXSIY', "insert into public.t2_obuna_faol (reja_kod, daraja, foydalanuvchi_id, davr, tugaydi) values ('r1', 'shaxsiy', 2, 'oylik', now() + interval '9 days')");
  await rad('obuna limiti sarfi', 'pul', 'OBUNA_LIMIT', "insert into public.t2_obuna_faol (reja_kod, daraja, kompaniya_id, davr, tugaydi) values ('r1', 'kompaniya', 102, 'oylik', now() + interval '9 days'); insert into public.t2_obuna_oyna (obuna_id, foydalanuvchi_id, oyna5_sarf) select id, 2, 50 from public.t2_obuna_faol");
  await rad('sinov bonusi olingan', 'pul', 'SINOV_BONUS', 'insert into public.t2_token_sinov_bonus_hisob (foydalanuvchi_id, kompaniya_id) values (2, 102)');
  await rad('referal', 'pul', 'REFERAL', "insert into public.t2_token_referal_kod (foydalanuvchi_id, kod) values (2, 'ALI2')");
  await rad('kutilayotgan to\'lov', 'pul', 'TOLOV_OCHIQ', "insert into public.t2_tolov_sorov (kompaniya_id, foydalanuvchi_id, token, summa_som, usul, operation_id) values (102, 2, 10, 1000, 'otkazma', gen_random_uuid())");
  await rad('shaxsiy ish joyida token', 'pul', 'SHAXSIY_TOKEN', "insert into public.t2_token_harakat (kompaniya_id, miqdor, tur, operation_id) values (202, 100, 'bonus', gen_random_uuid())");
  t(!/100|\b50\b|1000/.test(JSON.stringify((await birl(ADMIN, 1, 2, true)).rad)), 'rad ro\'yxatida pul summasi ko\'rsatilmaydi');

  // 4.2 Har domen funksiyasi alohida: sinov iz qoldirmaydi, haqiqiysi o'sha natijani beradi, qaytarish shu domenni joyiga qo'yadi, boshqa domen jadvaliga tegmaydi
  const oldin = await surat();
  const DOMEN = { yb: /^t2_(yb|tr)_/, bz: /^t2_(bz|reyting|baho|mutaxassis)/, tomon: /^t2_(topshiriq|shaxs|xizmat)/, kadr: /^t2_(kadr|naryad)/, loyiha: /^t2_(loyiha|obyekt)/, nazorat: /^t2_(nazorat|f2)/, hm: /^t2_(hm|fayl)/, sotuv: /^t2_sotuv/ };
  for (const [d, jad] of Object.entries(DOMEN)) {
    const quruq = await r(`select public._t2_${d}_akkaunt_kochir_v1(2, 1, null) as r`);
    assert.deepEqual(solishtir(await surat()), solishtir(oldin)); ok++;
    await db.exec('begin');
    const haq = await r(`select public._t2_${d}_akkaunt_kochir_v1(2, 1, false) as r`), keyin = await surat();
    assert.deepEqual(haq, quruq); ok++;
    const ozgargan = JADVALLAR.filter((j) => JSON.stringify(solishtir({ x: keyin[j] })) !== JSON.stringify(solishtir({ x: oldin[j] })));
    t(ozgargan.length > 0 && ozgargan.every((j) => jad.test(j)) && Object.keys(haq.iz).length > 0, `${d}: faqat o'z jadvallari (${ozgargan.join(', ')})`);
    const qay = await r(`select public._t2_${d}_akkaunt_qaytar_v1(2, 1, $1::jsonb) as r`, [JSON.stringify(haq.iz)]);
    assert.deepEqual(qay.qoldi, {}); assert.deepEqual(solishtir(await surat(), ['bekor_sabab']), solishtir(oldin, ['bekor_sabab'])); ok++;
    await db.exec('rollback');
  }

  // 4.2b Odamning o'zi: isbot tekshiruvlari joyida, natija superadmin yo'li bilan aynan bir xil, superadmin qaytara oladi
  t((await ozi2(1, 2, null)).code === 'DOKAZ_NOTOGRI' && (await ozi2(1, 2, 'parol')).code === 'DOKAZ_NOTOGRI' && (await ozi2(1, 1)).code === 'OZI' && (await ozi2(1, 8)).code === 'HISOB_YOQ' && (await ozi2(8, 1)).code === 'ACTOR_NOT_FOUND', 'v2: isbotsiz, o\'zini o\'ziga va bloklangan akkaunt - rad');
  t((await ozi1(1, 'ali2', 'xato')).code === 'LOGIN_PAROL_XATO' && (await ozi1(1, 'admin', 'xato')).code === 'LOGIN_PAROL_XATO' && (await ozi1(1, 'ali')).code === 'OZI' && (await ozi1(1, 'yoq')).code === 'LOGIN_PAROL_XATO', 'v1: parol xato bo\'lsa to\'siqlar ham, superadmin ekani ham aytilmaydi');
  t((await ozi2(1, ADMIN)).code === 'SUPERADMIN_FARQI' && (await ozi1(1, 'admin')).code === 'SUPERADMIN_FARQI' && (await ozi2(ADMIN, 1)).code === 'SUPERADMIN_FARQI', 'superadmin akkaunti odamning o\'zi orqali ham birlashtirilmaydi');
  assert.deepEqual(solishtir(await surat()), solishtir(oldin)); ok++;
  const holatsiz = async () => { const { t2_akkaunt_birlashtirish: _1, ...o } = await surat(); return solishtir(o, ['sessiya_bekor_dan', 'id', 'birlashtirish_id', 'yaratildi', 'bekor_vaqt', 'uzildi_at', 'yangilandi', 'yangilangan', 'ulangan_at']); };
  await db.exec('begin'); await birl(ADMIN, 1, 2, false); const namuna = await holatsiz(); await db.exec('rollback');
  for (const [nom, chaqir] of [['email', () => ozi2(1, 2)], ['parol', () => ozi1(1, 'ali2')]]) {
    await db.exec('begin'); const x = await chaqir();
    t(x.ok && Number(x.birlashtirilgan_id) === 2 && x.kochirilgan_kompaniyalar.length === 2 && x.kochirilgan_kompaniyalar.some((k) => k.kompaniya_id === 102 && k.rol === 'pto') && x.qolgan_rollar.length === 0, `odamning o'zi (${nom}): to'siq bo'lmasa birlashadi, javob shakli o'zgarmagan`);
    assert.deepEqual(await holatsiz(), namuna); ok++;
    const m = (await q('select * from public.t2_akkaunt_birlashtirish'))[0];
    t(Number(m.actor_id) === 1 && m.sabab.endsWith('isbot: ' + nom) && (await r('select public.t2_akkaunt_birlashtir_qaytar_v1($1, $2, $3, $4::uuid) as r', [ADMIN, m.id, 'odam yordamga yozdi', await op()])).ok === true && await son("select count(*) as r from public.t2_foydalanuvchi where id = 2 and holat = 'faol'") === 1, `odamning o'zi (${nom}): jurnalda kim va qaysi isbot bilan, superadmin qaytara oladi`);
    await db.exec('rollback');
  }
  await db.exec('begin'); const opO = await op(), o1 = await ozi2(1, 2, 'email', opO), o2 = await ozi2(1, 2, 'email', opO), o3 = await ozi2(1, 2);
  t(o1.ok && o2.takror === true && o3.allaqachon === true && (await ozi2(3, 2, 'email', opO)).code === 'OPERATION_CONFLICT' && await son('select count(*) as r from public.t2_akkaunt_birlashtirish') === 1, 'takror so\'rov ikki marta birlashtirmaydi');
  await db.exec('rollback');

  // 4.3 Birlashtirish
  const quruq = await birl(ADMIN, 1, 2, null);
  t(quruq.ok && quruq.dry_run === true && quruq.birlashtirish_id === null && quruq.rad.length === 0 && Object.keys(quruq.domenlar).length === 11, 'dry_run ko\'rsatilmasa - sinov; 11 domenning har biri natijada');
  assert.deepEqual(solishtir(await surat()), solishtir(oldin)); ok++; t(true, 'sinov rejimi bazada HECH QANDAY iz qoldirmadi');
  const opB = await op(), n = await birl(ADMIN, 1, 2, false, undefined, opB), bid = n.birlashtirish_id;
  const toz = (x) => { const y = { ...x }; for (const k of ['dry_run', 'birlashtirish_id', 'qaytarish_muddati']) delete y[k]; return y; };
  assert.deepEqual(toz(n), toz(quruq)); ok++;
  t(n.ok && n.dry_run === false && bid > 0, 'haqiqiy natija sinovda ko\'rsatilgani bilan bir xil');
  t((await birl(ADMIN, 1, 2, false, undefined, opB)).takror === true && (await birl(ADMIN, 1, 3, false, undefined, opB)).code === 'OPERATION_CONFLICT', 'bir operatsiya ikki marta bajarilmaydi');
  t((await r("select rol as r from public.t2_azolik where foydalanuvchi_id = 1 and kompaniya_id = 102 and holat = 'faol'")) === 'pto' && n.azoliklar.length === 2, 'ikkinchi kompaniya a\'zoligi o\'z roli bilan ko\'chdi');
  t(await son('select shaxsiy_egasi_id as r from public.t2_kompaniya where id = 202') === 2 && await son('select count(*) as r from public.t2_azolik where foydalanuvchi_id = 1 and kompaniya_id = 202') === 1 && n.domenlar.platforma.qoldi['t2_kompaniya.shaxsiy_egasi_id'] === 1, 'ikki shaxsiy ish joyi qo\'shilmaydi: ikkinchisiga asosiy a\'zolik orqali kiradi');
  const T1 = (await q('select * from public.t2_yb_tashuvchi where id = 1'))[0], T2 = (await q('select * from public.t2_yb_tashuvchi where id = 2'))[0];
  t(Number(T1.reyting_soni) === 2 && Number(T1.reyting_ortacha) === 3 && T1.bekor_soni === 5 && T2.holat === 'bloklangan', 'yomon baho va bekor tarixi yo\'qolmadi: 5 va 1 → 3.00, o\'ziga qo\'ygan baho hisobdan chiqdi');
  t(n.ozini_baholagan === 2 && await son('select count(*) as r from public.t2_yb_baho') === 4 && await son('select count(*) as r from public.t2_yb_baho where bekor_vaqt is not null') === 1 && await son('select count(*) as r from public.t2_yb_baho where 2 in (kimdan_id, kimga_id)') === 0, 'reys bahosi o\'chirilmaydi: o\'zini baholagani «bekor», qolgani asosiyda');
  t(await son('select count(*) as r from public.t2_reyting_baho where kimga_id = 1') === 1 && await son('select count(*) as r from public.t2_reyting_baho where kimdan_id = 1') === 1, 'bozor baholari ko\'chdi');
  t(await son('select count(*) as r from public.t2_yb_bron where tashuvchi_id = 1') === 3 && await son('select haydovchi_id as r from public.t2_yb_bron where id = 2') === 1 && await son('select sotuvchi_id as r from public.t2_bz_elon') === 1 && await son('select foydalanuvchi_id as r from public.t2_kadr_mustaqil') === 1 && await son('select egasi_foydalanuvchi_id as r from public.t2_hm_fayl') === 1, 'reys tarixi, e\'lon, kadr bog\'i va shaxsiy fayl ko\'chdi');
  t((await r("select holat || ':' || ruxsat as r from public.t2_loyiha_foydalanuvchi_ruxsat where loyiha_id = 1 and foydalanuvchi_id = 1")) === 'bekor:read' && await son('select foydalanuvchi_id as r from public.t2_loyiha_foydalanuvchi_ruxsat where loyiha_id = 2') === 1, 'asosiyda yopilgan loyiha ruxsati birlashtirish bilan qayta ochilmaydi');
  t(await son('select count(*) as r from public.t2_suhbat_blok where egasi_id = 3 and blok_id = 1') === 1 && await son('select count(*) as r from public.t2_suhbat_blok where egasi_id = 1 and blok_id = 4') === 1, 'bloklangan odam birlashtirish bilan blokdan qutulmaydi');
  // MUALLIF: kim qilgani o'zgarmaydi, kimligi bog' orqali topiladi
  const keyin = await surat();
  for (const j of ['sinov_imzo', 't2_yb_hodisa', 't2_yb_yuk', 't2_sklad_mjsh', 't2_token_harakat', 't2_token_sinov_bonus_hisob']) assert.deepEqual(solishtir({ x: keyin[j] }), solishtir({ x: oldin[j] }), j);
  t(true, 'imzo/QR «kim», reys jurnali, yuk e\'loni muallifi, tugagan javobgarlik va token yozuvi AYNAN o\'zgarmadi');
  const M = (await q(`select nr.yaratuvchi_id, nr.qabul_kim, tp.yaratdi_actor_id, fl.yaratdi_id, ul.bergan_id, ul.subyekt_id, nz.berdi_actor_id, ob.berilgan_by, ox.yaratdi_id as ox
    from public.t2_naryad nr, public.t2_topshiriq tp, public.t2_hm_fayl fl, public.t2_hm_ulashish ul, public.t2_nazorat_tayinlash nz, public.t2_obyekt_foydalanuvchi_ruxsat ob, public.t2_obyekt_ruxsat ox where ul.subyekt_turi = 'kompaniya'`))[0];
  t(Object.values(M).every((x) => Number(x) === 2), 'ko\'chgan qatorlarda ham muallif ustunlari (yaratdi, qabul qildi, berdi) eski akkauntda; kompaniya id si odam id si bilan adashtirilmaydi');
  t(await son('select sum(miqdor) as r from public.t2_token_harakat where kompaniya_id = 102') === 700 && await son('select sum(miqdor) as r from public.t2_token_harakat') === 700, 'token puli kompaniyada qoldi, jami o\'zgarmadi');
  const U = (await q('select * from public.t2_foydalanuvchi where id in (1, 2) order by id'));
  t(U[0].telefon_e164 === tel(2) && U[0].telefon_tasdiqlangan && U[1].telefon_e164 === null && U[1].holat === 'birlashtirildi' && Number(U[1].birlashgan_id) === 1 && U[1].sessiya_bekor_dan, 'telefon asosiyga o\'tdi, ikkinchi akkaunt yopildi, sessiyalari bekor');
  t(Number(await r("select count(*) as r from public.t2_kirish_usul where foydalanuvchi_id = 1 and tashqi_id in ('ali', 'ali2', 'ali2@sinov.test', '555', $1)", [tel(2)])) === 5, 'ikkala akkauntning kirish usullari asosiyda');
  const jur = await q('select * from public.t2_akkaunt_birlashtirish_jurnal where birlashtirish_id = $1', [bid]);
  t(jur.length === Number(n.jurnal_soni) && jur.every((x) => n.domenlar[x.domen].kochdi[x.bog] === x.soni) && jur.find((x) => x.bog === 't2_reyting_baho.olindi').iz[0].ball === 5 && !JSON.stringify(jur).includes(tel(2)) && await son("select count(*) as r from public.sinov_audit where amal = 'akkaunt_birlashtir'") === 1, `har domenning soni jurnalda (${jur.length} bog'), telefon raqami yozilmagan, audit bor`);
  const A2 = await r('select public.t2_asosiy_akkaunt_v1(2) as r');
  t(A2.asosiy === false && A2.sabab === 'birlashtirilgan' && Number(A2.asosiy_id) === 1 && (await r('select public._t2_asosiy_akkauntmi_v1(1) as r')) === true && (await r('select public._t2_asosiy_akkauntmi_v1(12345) as r')) === false, 't2_asosiy_akkaunt_v1: eski muallif id sidan hozirgi odam topiladi');
  R = await royxat(); t(R.jami === 0 && R.birlashtirilgan[0].qaytarish_mumkin === true, 'juftlik ro\'yxatdan chiqdi, qaytarish mumkinligi ko\'rinadi');

  // ── 5. Qaytarish ──
  const qayt = async (a, id, s = 'xato birlashtirilgan', o) => r('select public.t2_akkaunt_birlashtir_qaytar_v1($1, $2, $3, $4::uuid) as r', [a, id, s, o ?? await op()]);
  t((await qayt(1, bid)).code === 'SUPERADMIN_KERAK' && (await qayt(ADMIN, 9999)).code === 'TOPILMADI', 'qaytarish ham faqat superadminga');
  await db.query("update public.t2_akkaunt_birlashtirish set qaytarish_muddati = now() - interval '1 day' where id = $1", [bid]);
  t((await qayt(ADMIN, bid)).code === 'MUDDATI_OTGAN', 'muddat o\'tgach qaytarilmaydi');
  await db.query("update public.t2_akkaunt_birlashtirish set qaytarish_muddati = now() + interval '1 day' where id = $1", [bid]);
  const opQ = await op(), qr = await qayt(ADMIN, bid, undefined, opQ);
  t(qr.ok && Number(qr.qaytarildi) === jur.reduce((s, x) => s + x.soni, 0) && Object.keys(qr.otkazildi).length === 0, `darhol qaytarilsa hamma yozuv qaytadi ${JSON.stringify(qr)}`);
  t((await qayt(ADMIN, bid, undefined, opQ)).takror === true && (await qayt(ADMIN, bid)).code === 'HOLAT_NOTOGRI', 'qaytarish takrori xavfsiz');
  // sessiya_bekor_dan - ataylab qaytmaydi; ulangan_at/id - telefon usuli trigger bilan qayta ulanadi; oraliq jurnal o'zi qoladi
  const usulsiz = ({ t2_akkaunt_birlashtirish: _1, t2_akkaunt_birlashtirish_jurnal: _2, ...o }) => ({ ...solishtir(o, ['sessiya_bekor_dan']), t2_kirish_usul: o.t2_kirish_usul.map((x) => [x.foydalanuvchi_id, x.tur, x.tashqi_id, x.manba, x.tasdiqlangan].join('|')).sort() });
  assert.deepEqual(usulsiz(await surat()), usulsiz(oldin)); ok++; t(true, `darhol qaytarilsa ${JADVALLAR.length - 2} jadval birlashtirishdan OLDINGI holatda (yopilgan sessiyalardan tashqari)`);
  // Orada ish bo'lsa qaytarish TO'LIQ EMAS: keyingi o'zgarish ustiga yozilmaydi, yangi ish asosiyda qoladi
  const n2 = await birl(ADMIN, 1, 2, false);
  await db.exec(`update public.t2_kadr_mustaqil set foydalanuvchi_id = 4; update public.t2_yb_tashuvchi set bekor_soni = bekor_soni + 1 where id = 1; insert into public.t2_bz_elon (sotuvchi_id, tur, sarlavha, birlik) values (1, 'tovar', 'Yangi e''lon', 'kg');
    insert into public.t2_yb_taklif (yuk_id, tashuvchi_id, kimdan, narx_qqs_siz, holat) values (4, 1, 'tashuvchi', 9, 'faol')`);
  const q2 = await qayt(ADMIN, n2.birlashtirish_id);
  t(q2.ok && q2.otkazildi['t2_kadr_mustaqil.foydalanuvchi_id'] === 1 && await son('select foydalanuvchi_id as r from public.t2_kadr_mustaqil') === 4, 'birlashtirishdan keyin o\'zgargan qatorga tegilmaydi, soni aytiladi');
  t(await son("select sotuvchi_id as r from public.t2_bz_elon where sarlavha = 'Yangi e''lon'") === 1 && await son('select tashuvchi_id as r from public.t2_yb_taklif where yuk_id = 4') === 1 && await son('select bekor_soni as r from public.t2_yb_tashuvchi where id = 1') === 2 && await son('select bekor_soni as r from public.t2_yb_tashuvchi where id = 2') === 4,
    'orada qilingan yangi e\'lon, taklif va bekor qilish asosiyda qoladi: qaytarish vaqtni orqaga qaytarmaydi');

  // ── 6. Raqamni bo'shatib boshqa akkauntga o'tkazish (yomon bahodan qochish) ko'rinadi ──
  await db.exec("update public.t2_foydalanuvchi set telefon_e164 = null, telefon = null, telefon_manba = null, telefon_tasdiqlangan = false where id = 3");
  await db.query("update public.t2_foydalanuvchi set telefon_e164 = $1, telefon = $1, telefon_manba = 'telegram', telefon_tasdiqlangan = true where id = 4", [tel(3)]);
  t(juft(await royxat(), 3, 4)?.belgilar.includes('telefon_izi') && (await r('select public.t2_asosiy_akkaunt_v1(4) as r')).shubhali === true, 'uzilgan raqam boshqa akkauntda paydo bo\'lsa - kuchli belgi');
  // ── 7. Majburiylik yoqilsa: faqat KEYIN ochilgan akkaunt ──
  await db.exec("update public.t2_akkaunt_sozlama set telefon_majburiy_dan = now() - interval '1 day'; insert into public.t2_foydalanuvchi (id, login, ism) values (20, 'telefonsiz', 'Yangi')");
  t((await r('select public.t2_asosiy_akkaunt_v1(20) as r')).sabab === 'telefon_kerak' && (await r('select public.t2_asosiy_akkaunt_v1(5) as r')).asosiy === true, 'majburiylik yoqilsa: yangi telefonsiz akkaunt asosiy emas, eskilarga tegmaydi');

  await assert.rejects(db.exec('set role authenticated; select public.t2_akkaunt_shubha_royxat_v1(900, 1)'), /permission denied/); await db.exec('reset role'); ok++;

  // ── 8. Rollback ──
  await db.exec("update public.t2_akkaunt_birlashtirish set holat = 'bajarildi', qaytarish_muddati = now() + interval '1 day' where id = " + bid);
  const rb = await sql(`${NOM}.rollback.sql`);
  await assert.rejects(db.exec(rb), /ROLLBACK TOXTADI/); ok++; await db.exec('rollback').catch(() => undefined);
  await db.exec("update public.t2_akkaunt_birlashtirish set holat = 'qaytarildi'"); await db.exec(rb);
  t((await r("select count(*)::int as r from pg_class where relname like 't2_akkaunt_%'")) === 0 && (await r("select count(*)::int as r from pg_proc where proname like '%t2_akkaunt_%' or proname like '%asosiy_akkaunt%'")) === 0, 'rollback: jadval va funksiyalar toza');
  t((await boshla(7, tel(3), 'ipx')).code === 'TELEFON_BAND', 'rollback: oldingi telefon funksiyasi tiklandi');
  t(await eskiTana() === eskiXesh, 'rollback: odamning o\'zi birlashtirishi (v1, v2) oldingi ta\'rifiga AYNAN qaytdi');
  await db.exec(await sql(`${NOM}.sql`)); t(true, 'rollbackdan keyin qayta qo\'llanadi');
  console.log(`\n${ok} tekshiruv o'tdi`);
} finally { await db.close(); }
