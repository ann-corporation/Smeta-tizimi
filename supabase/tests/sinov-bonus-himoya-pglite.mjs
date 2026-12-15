// SINOV-BONUS-HIMOYA-20261215 - pglite: sinov bonusi darvozasi (tasdiqlangan noyob telefon), bir telefon - bir bonus, takroriy IP belgisi,
// Telegram Gateway limitlari (IP/telefon/akkaunt/kunlik byudjet), superadmin bekor/ber, grantlar, acceptance, rollback. Sintetik, prodga ulanmaydi.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/sinov-bonus-himoya-pglite.mjs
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
const NOM = '20270212004950_t2_sinov_bonus_himoya_v1';
let ok = 0; const t = (c, n) => { assert.ok(c, n); ok++; console.log('OK  ', n); };
const slice = (src, head, tail) => { const a = src.indexOf(head); assert.ok(a >= 0, head); const b = src.indexOf(tail, a + head.length); assert.ok(b >= 0, tail); return src.slice(a, b + tail.length); };
const op = () => r('select gen_random_uuid()::text as r');
const mk = (u) => r(`insert into public.t2_kompaniya (nom, turi, shaxsiy_egasi_id) values ('K' || $1::text, 'shaxsiy', $1::bigint) returning id as r`, [u]);
const bonus = (k, u) => db.query('select public._t2_sinov_bonus($1, $2)', [k, u]);
const led = async (u) => Number(await r("select count(*) as r from public.t2_token_harakat where foydalanuvchi_id = $1 and tur = 'bonus'", [u]));
const kut = async (u) => (await q('select * from public.t2_token_sinov_kutish where foydalanuvchi_id = $1', [u]))[0];
const tel = (n) => '+99890' + String(1000000 + n);
const verify = (u, p, manba = 'telegram') => db.query('update public.t2_foydalanuvchi set telefon_e164 = $2, telefon = $2, telefon_manba = $3, telefon_tasdiqlangan = true where id = $1', [u, p, manba]);
const boshla = async (u, p, ip, o) => r('select public.t2_telefon_gateway_boshla_v1($1, $2, $3, $4::uuid) as r', [u, p, ip, o ?? await op()]);
const ADMIN = 900;
const md5hex = (s) => (s + '0'.repeat(64)).slice(0, 64).replace(/[^0-9a-f]/g, 'c');
const sozlama = async (k, v) => r('select public.t2_token_sinov_sozlama_saqla_v1($1, $2, $3, $4::uuid) as r', [ADMIN, k, v, await op()]);

try {
  await db.exec(`create role service_role; create role anon; create role authenticated;
    create table public.t2_foydalanuvchi (id bigint primary key, login text, ism text, holat text not null default 'faol', telefon text, telefon_e164 text, telefon_manba text,
      telefon_tasdiqlangan boolean not null default false,
      constraint t2_foydalanuvchi_telefon_manba_chk check (telefon_manba is null or telefon_manba in ('admin', 'telegram')),
      constraint t2_foydalanuvchi_telefon_e164_chk check (telefon_e164 is null or telefon_e164 ~ '^\\+998[2-9][0-9]{8}$'));
    create unique index t2_foydalanuvchi_telefon_e164_uq on public.t2_foydalanuvchi (telefon_e164) where telefon_e164 is not null;
    insert into public.t2_foydalanuvchi (id, login, ism) select g, 'u' || g, 'U' || g from generate_series(1, 60) g;
    insert into public.t2_foydalanuvchi (id, login, ism) values (${ADMIN}, 'admin', 'Admin'), (901, 'oddiy', 'Oddiy');
    create table public.t2_kompaniya (id bigint generated always as identity primary key, nom text not null, turi text not null default 'tashkilot', shaxsiy_egasi_id bigint);
    create table public.t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint not null, kompaniya_id bigint not null, rol text not null default 'boss', holat text not null default 'faol');
    create table public.t2_ozi_royxat_log (id bigint generated always as identity primary key, ip_belgi text, foydalanuvchi_id bigint, kompaniya_id bigint, operation_id uuid unique, yaratildi timestamptz not null default now());
    create table public.t2_token_sozlama (id int primary key, royxat_bonus_token numeric default 0);
    insert into public.t2_token_sozlama values (1, 1000);
    create table public.t2_token_harakat (id bigint generated always as identity primary key, kompaniya_id bigint not null, foydalanuvchi_id bigint,
      miqdor numeric(14,2) not null check (miqdor <> 0), tur text not null, amal text, birlik_soni numeric(14,2), izoh text, meta jsonb default '{}', operation_id uuid not null unique, bogliq_operation_id uuid,
      yaratildi timestamptz not null default now());
    create function public.t2_token_balans(p bigint) returns numeric language sql as 'select coalesce(sum(miqdor), 0) from public.t2_token_harakat where kompaniya_id = p';
    create function public.t2_audit_yoz(a bigint, b text, c text, d bigint, e text, f text, g text) returns void language sql as 'select 1';
    create function public.t2_platforma_superadmin(p bigint) returns boolean language sql as 'select p = ${ADMIN}';
    insert into public.t2_foydalanuvchi (id, login, ism) select g, 'u' || g, 'U' || g from generate_series(70, 76) g;
    create table public.t2_onboarding_command_log (operation_id uuid primary key, actor_id bigint not null, command text not null, natija jsonb not null, created_at timestamptz not null default now());
    create table public.t2_kirish_nonce (id bigint generated always as identity primary key, nonce_xesh text unique, brauzer_xesh text, belgi text, ip_belgi text, tugaydi timestamptz,
      maqsad text, actor_id bigint, holat text not null default 'kutmoqda', telefon_e164 text, telegram_user_id bigint, xato_urinish int not null default 0, sorov_soni int not null default 0, ishlatildi_at timestamptz);
    create function public._t2_kompaniya_yarat_asosiy(a bigint, nom text, inn text, tel text) returns jsonb language plpgsql as $q$
    declare k bigint; begin
      insert into public.t2_kompaniya (nom, turi, shaxsiy_egasi_id) values (nom, 'tashkilot', a) returning id into k;
      insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id) values (a, k);
      return jsonb_build_object('ok', true, 'kompaniya_id', k, 'kod', 'K' || k, 'azolik_id', 1);
    end $q$;`);

  const kv = await sql('../migrations/20270204001100_t2_token_kvitansiya_v1.sql');
  await db.exec(slice(kv, 'create table if not exists public.t2_token_sinov_bonus_hisob', 'execute function public._t2_token_sinov_bonus_bir_marta_trg();'));
  const nv = await sql('../migrations/20261105310000_t2_token_narx_v2_tolov.sql');
  await db.exec(slice(nv, 'create or replace function public._t2_sinov_bonus(', 'end $$;'));
  const pt = await sql('../migrations/20261105270000_t2_pto_tijorat_v1.sql');
  await db.exec(slice(pt, 'create or replace function public.t2_token_toldir_v1(', 'end $$;'));

  // Mavjud (eski) bonus: migratsiyadan OLDIN berilgan - o'zgarmaydi
  const kEski = await mk(50);
  await bonus(kEski, 50);
  t(await led(50) === 1, 'migratsiyadan oldin: eski akkaunt bonusi bor (avtomatik)');

  const mig = await sql(`../migrations/${NOM}.sql`);
  await db.exec(mig);
  await db.exec(await sql(`../migrations/${NOM}.acceptance.sql`)); t(true, 'acceptance (sukut sozlamalar, RLS, grantlar, triggerlar)');
  t(await led(50) === 1 && Number(await r('select count(*) as r from public.t2_token_sinov_bonus_hisob where foydalanuvchi_id = 50')) === 1, 'mavjud akkaunt bonusi saqlandi (clawback yoq)');

  // 1) telefonsiz akkaunt: bonus ushlanadi
  const k1 = await mk(1);
  await bonus(k1, 1);
  const h1 = await kut(1);
  t(await led(1) === 0 && h1.holat === 'kutmoqda' && h1.sabab === 'telefon_kerak' && Number(h1.kompaniya_id) === k1 && Number(h1.miqdor) === 1000, 'telefonsiz: bonus yozilmadi, kutish yozuvi (telefon_kerak)');
  t(Number(await r("select count(*) as r from public.t2_token_sinov_audit where amal = 'ushlandi' and foydalanuvchi_id = 1")) === 1, 'ushlash auditga yozildi');
  t(Number(await r('select count(*) as r from public.t2_token_sinov_bonus_hisob where foydalanuvchi_id = 1')) === 0, 'bir-marta jadvali band qilinmadi (keyin berilishi mumkin)');
  const k3 = await mk(3);
  const ins = await db.query(`insert into public.t2_token_harakat (kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, izoh, operation_id) values ($1, 3, 1000, 'bonus', 'sinov_boshlangich', 'sinov_boshlangich', md5('sinov_boshlangich:3')::uuid) on conflict (operation_id) do nothing`, [k3]);
  t(ins.affectedRows === 0 && await led(3) === 0, 'sinov_boshlash yo\'li (amal=sinov_boshlangich) ham darvozadan o\'tadi: ON CONFLICT DO NOTHING bilan jim rad');
  const holat1 = await r('select public.t2_token_sinov_holat_v1(1) as r');
  t(holat1.bonus === 'kutmoqda' && holat1.telefon_tasdiqlangan === false && Number(holat1.miqdor) === 1000, 'holat: kutmoqda (telefon kerak)');

  // 2) tasdiqlangan (telegram) telefon: bonus o'tadi, telefon ro'yxatga olinadi
  await verify(2, tel(2)); const k2 = await mk(2);
  await bonus(k2, 2);
  t(await led(2) === 1 && Number(await r('select count(*) as r from public.t2_token_sinov_telefon where foydalanuvchi_id = 2')) === 1, 'tasdiqlangan telefon: bonus berildi, telefon umrida-bir-marta jadvalida');
  await bonus(k2, 2);
  t(await led(2) === 1, 'takror chaqiruv ikkinchi bonus bermaydi');
  await db.exec(`update public.t2_foydalanuvchi set telefon_e164 = '${tel(77)}', telefon_manba = 'admin', telefon_tasdiqlangan = false where id = 4`);
  const k4a = await mk(4); await bonus(k4a, 4);
  t(await led(4) === 0, 'admin kiritgan (tasdiqlanmagan) telefon hisoblanmaydi');

  // 3) bir telefon - umrida bir bonus: telefon boshqa akkauntga o'tsa ham bonus yo'q
  await db.exec(`update public.t2_foydalanuvchi set telefon_e164 = null, telefon = null, telefon_manba = null, telefon_tasdiqlangan = false where id = 2`);
  await verify(5, tel(2), 'telegram'); const k5 = await mk(5);
  await bonus(k5, 5);
  const h5 = await kut(5);
  t(await led(5) === 0 && h5.holat === 'rad' && h5.sabab === 'telefon_band', 'telefon allaqachon bonus olgan: ikkinchi akkauntga bonus yo\'q (rad/telefon_band)');
  t((await r('select public.t2_token_sinov_holat_v1(5) as r')).bonus === 'rad', 'holat: rad (akkaunt bonussiz ishlaydi)');
  const rr = await r('select public._t2_token_sinov_chiqar_v1(5) as r');
  t(rr.bonus === 'rad' && await led(5) === 0, 'qayta chiqarish urinishi ham bermaydi');

  // 4) Telegram Gateway oqimi: boshla -> yozuv -> kod -> tasdiqla -> bonus chiqadi
  const P1 = tel(100);
  const b1 = await boshla(1, P1, 'ip1');
  t(b1.ok && b1.kod_uzunlik === 6 && b1.ttl === 300, 'boshla: log_id, kod_uzunlik=6, ttl=300 (sozlamadan)');
  const same = await op(); const b1b = await boshla(1, tel(101), 'ip1', same); const b1c = await boshla(1, tel(101), 'ip1', same);
  t(b1c.takror === true && b1c.log_id === b1b.log_id, 'bir xil operation_id: takror, yangi rezerv yo\'q');
  t((await r('select public.t2_telefon_gateway_kod_v1(1) as r')).code === 'TOPILMADI', 'yuborilmagan so\'rovga kod kiritib bo\'lmaydi');
  await r('select public.t2_telefon_gateway_yozuv_v1($1, $2, $3, null) as r', [b1.log_id, 'bekor', null]);
  const b1d = await boshla(1, P1, 'ip1');
  t((await r("select public.t2_telefon_gateway_yozuv_v1($1, 'yuborildi', 'req-1', null) as r", [b1d.log_id])).ok === true, 'yozuv: yuborildi');
  t((await r('select public.t2_telefon_gateway_yozuv_v1($1, \'xato\', null, null) as r', [b1d.log_id])).code === 'TOPILMADI', 'yozuv faqat yuborilmoqda holatidan o\'tadi');
  const kod = await r('select public.t2_telefon_gateway_kod_v1(1) as r');
  t(kod.ok && kod.request_id === 'req-1' && kod.telefon === P1, 'kod: request_id va telefon qaytdi, urinish sanaldi');
  t((await r('select public.t2_telefon_gateway_tasdiqla_v1(2, $1) as r', [kod.log_id])).code === 'TOPILMADI', 'boshqa akkaunt log ni tasdiqlay olmaydi');
  const tq = await r('select public.t2_telefon_gateway_tasdiqla_v1(1, $1) as r', [kod.log_id]);
  t(tq.ok && tq.telefon === P1 && tq.bonus === 'berildi', 'tasdiqla: telefon yozildi, ushlab turilgan bonus chiqarildi');
  const u1 = (await q('select * from public.t2_foydalanuvchi where id = 1'))[0];
  t(u1.telefon_manba === 'gateway' && u1.telefon_tasdiqlangan === true && u1.telefon_e164 === P1, 'foydalanuvchi: manba=gateway, tasdiqlangan, telefon_e164');
  t(await led(1) === 1 && Number(await r('select public.t2_token_balans($1) as r', [k1])) === 1000 && (await kut(1)).holat === 'berildi', 'bonus 1000 bir marta berildi (mavjud _t2_sinov_bonus orqali)');
  const tq2 = await r('select public.t2_telefon_gateway_tasdiqla_v1(1, $1) as r', [kod.log_id]);
  t(tq2.takror === true && await led(1) === 1, 'tasdiqla takror: ikkinchi bonus yo\'q');
  await bonus(await mk(6), 6);
  t(await led(6) === 0, 'chiqarishdan keyin darvoza bayrog\'i tiklangan: telefonsiz akkaunt hamon ushlanadi');
  t((await boshla(1, P1, 'ip9')).code === 'ALLAQACHON_TASDIQLANGAN', 'tasdiqlangan telefonga qayta kod yuborilmaydi');
  t((await boshla(7, P1, 'ip9')).code === 'TELEFON_BAND', 'boshqa akkaunt egallagan telefonga kod yuborilmaydi (xarajat yo\'q)');
  t((await boshla(7, '12345', 'ip9')).code === 'TELEFON_NOTOGRI' && (await boshla(0, tel(1), 'ip9')).code === 'AUTH_REQUIRED' && (await boshla(999, tel(1), 'ip9')).code === 'AUTH_REQUIRED', 'noto\'g\'ri telefon / noma\'lum akkaunt rad etiladi');

  // 5) limitlar: IP / telefon / akkaunt
  for (let i = 0; i < 5; i++) t((await boshla(10 + i, tel(200 + i), 'ipL')).ok === true, `IP limiti: ${i + 1}-so'rov ruxsat`);
  t((await boshla(15, tel(205), 'ipL')).code === 'LIMIT_IP', 'IP limiti: 6-so\'rov (soatiga 5) rad');
  t((await boshla(16, tel(205), 'ipM')).ok === true, 'boshqa IP dan ruxsat');
  const PX = tel(300);
  for (let i = 0; i < 3; i++) t((await boshla(20 + i, PX, 'ipT' + i)).ok === true, `telefon limiti: ${i + 1}-so'rov`);
  t((await boshla(24, PX, 'ipT9')).code === 'LIMIT_TELEFON', 'telefon limiti: bir telefonga sutkasiga 3 tadan oshmaydi');
  for (let i = 0; i < 5; i++) t((await boshla(30, tel(400 + i), 'ipA' + i)).ok === true, `akkaunt limiti: ${i + 1}-so'rov`);
  t((await boshla(30, tel(405), 'ipA9')).code === 'LIMIT_HISOB', 'akkaunt limiti: bir akkauntdan sutkasiga 5 tadan oshmaydi');

  // 6) kunlik byudjet (kunlik_limit): xato qatorlar byudjetni bo'shatadi
  const n0 = Number(await r("select count(*) as r from public.t2_telefon_gateway_log where holat <> 'xato' and yaratildi > now() - interval '24 hours'"));
  t((await sozlama('kunlik_limit', n0 + 2)).ok === true && (await r("select placeholder as r from public.t2_token_sinov_sozlama where kalit = 'kunlik_limit'")) === false, 'superadmin kunlik_limit ni belgiladi (placeholder=false, audit)');
  const c1 = await boshla(40, tel(500), 'ipB1'); const c2 = await boshla(41, tel(501), 'ipB2');
  t(c1.ok && c2.ok, 'byudjet ichida 2 ta so\'rov');
  t((await boshla(42, tel(502), 'ipB3')).code === 'LIMIT_KUNLIK', 'kunlik byudjet tugadi: LIMIT_KUNLIK (xarajat o\'smaydi)');
  await r("select public.t2_telefon_gateway_yozuv_v1($1, 'xato', null, 'TELEGRAM_YOQ') as r", [c2.log_id]);
  t((await boshla(42, tel(502), 'ipB3')).ok === true, 'gateway xato bergan so\'rov byudjetni bo\'shatdi');
  t((await sozlama('kunlik_limit', 0)).code === 'QIYMAT_NOTOGRI' && (await sozlama('nomalum', 5)).code === 'TOPILMADI', 'sozlama qiymati va kaliti tekshiriladi');
  const sz = await r('select public.t2_token_sinov_sozlama_saqla_v1($1, $2, 10, $3::uuid) as r', [901, 'kunlik_limit', await op()]);
  t(sz.code === 'SUPERADMIN_KERAK', 'sozlamani faqat superadmin o\'zgartiradi');
  await sozlama('kunlik_limit', 200);

  // 7) kod kiritish urinishlari
  const w = await boshla(43, tel(600), 'ipW');
  await r("select public.t2_telefon_gateway_yozuv_v1($1, 'yuborildi', 'req-w', null) as r", [w.log_id]);
  for (let i = 0; i < 5; i++) t((await r('select public.t2_telefon_gateway_kod_v1(43) as r')).ok === true, `kod urinishi ${i + 1}`);
  t((await r('select public.t2_telefon_gateway_kod_v1(43) as r')).code === 'LIMIT_URINISH', '6-urinish: LIMIT_URINISH, so\'rov bekor');
  t((await r('select public.t2_telefon_gateway_kod_v1(43) as r')).code === 'TOPILMADI', 'bekor qilingan so\'rovga kod yo\'q');

  // 8) takroriy IP: telefon_talab=0 bo'lganda ham 2-chi ro'yxatdan boshlab avto-bonus yo'q
  await sozlama('telefon_talab', 0);
  const log = (ip, u, k) => db.query('insert into public.t2_ozi_royxat_log (ip_belgi, foydalanuvchi_id, kompaniya_id, operation_id) values ($1, $2, $3, gen_random_uuid())', [ip, u, k]);
  const k51 = await mk(51); await log('ipS', 51, k51); await bonus(k51, 51);
  t(await led(51) === 1 && !(await kut(51)), '1-ro\'yxat shu IP dan: telefon_talab=0 bo\'lsa avto-bonus beriladi, belgilanmaydi');
  const k52 = await mk(52); await log('ipS', 52, k52);
  const f52 = await kut(52);
  t(f52 && f52.holat === 'kutmoqda' && f52.shubha.includes('ip_takror'), '2-ro\'yxat shu IP dan 24 soat ichida: superadmin ko\'rigi uchun belgilandi');
  await bonus(k52, 52);
  t(await led(52) === 0 && (await kut(52)).sabab === 'ip_takror', '2-ro\'yxat: avto-bonus yo\'q (ip_takror), telefon tasdiqlanguncha');
  await verify(52, tel(700), 'gateway');
  const rl = await r('select public._t2_token_sinov_chiqar_v1(52) as r');
  t(rl.bonus === 'berildi' && await led(52) === 1 && (await kut(52)).shubha.includes('ip_takror'), 'telefon tasdiqlangach bonus beriladi, belgi ko\'rik uchun qoladi');
  const k53 = await mk(53); await bonus(k53, 53); await log('ipS', 53, k53);   // bonus avval, jurnal keyin (eski yo'llardagi tartib)
  const f53 = await kut(53);
  t(await led(53) === 1 && f53.holat === 'berildi' && f53.shubha.includes('ip_takror'), 'bonus jurnaldan oldin berilgan bo\'lsa ham takroriy IP belgilanadi (holat=berildi)');
  const k54 = await mk(54); await log('ipBoshqa', 54, k54); await bonus(k54, 54);
  t(await led(54) === 1 && !(await kut(54)), 'boshqa IP: belgilanmaydi');
  await db.exec(`insert into public.t2_ozi_royxat_log (ip_belgi, foydalanuvchi_id, kompaniya_id, operation_id, yaratildi) values ('ipEski', 55, null, gen_random_uuid(), now() - interval '30 hours')`);
  const k56 = await mk(56); await log('ipEski', 56, k56);
  t(!(await kut(56)), '24 soatdan eski royxat takroriy hisoblanmaydi');
  await sozlama('telefon_talab', 1);

  // 9) superadmin: ro'yxat, bekor, ber
  const lst = await r('select public.t2_token_sinov_shubhali_royxat_v1($1, 100) as r', [ADMIN]);
  const ids = lst.qatorlar.map((x) => Number(x.foydalanuvchi_id));
  t(lst.ok && ids.includes(52) && ids.includes(53) && ids.includes(5) && !ids.includes(6) && lst.sozlama.length === 10, 'royxat: takroriy IP va telefon_band akkauntlar bor, oddiy "telefon kerak" yo\'q, sozlamalar ko\'rinadi');
  const row53 = lst.qatorlar.find((x) => Number(x.foydalanuvchi_id) === 53);
  t(row53.bonus_berilgan === true && Number(row53.ip_hisoblar) >= 3 && Number(row53.balans) === 1000, 'royxat qatori: bonus holati, IP dagi hisoblar soni, balans');
  let rad = null; try { await q('select public.t2_token_sinov_shubhali_royxat_v1($1, 10) as r', [901]); } catch (e) { rad = e.message; }
  t(/SUPERADMIN_KERAK/.test(rad ?? ''), 'royxatni faqat superadmin ko\'radi');
  const amal = async (a, u, s = 'sabab bor', actor = ADMIN) => r('select public.t2_token_sinov_amal_v1($1, $2, $3, $4, $5::uuid) as r', [actor, u, a, s, await op()]);
  t((await amal('bekor', 53, 'sabab bor', 901)).code === 'SUPERADMIN_KERAK' && (await amal('bekor', 53, 'x')).code === 'SABAB_KERAK' && (await amal('x', 53)).code === 'AMAL_NOTOGRI' && (await amal('bekor', 9999)).code === 'TOPILMADI', 'amal: superadmin, sabab, amal turi, topilmadi tekshiriladi');
  const bk = await amal('bekor', 53, 'fermer akkaunt');
  t(bk.ok && bk.bonus === 'bekor' && Number(await r('select public.t2_token_balans($1) as r', [k53])) === 0, 'bekor: mavjud t2_token_toldir_v1 (tuzatish) orqali -1000, balans 0');
  t(Number(await r("select count(*) as r from public.t2_token_harakat where kompaniya_id = $1 and tur = 'tuzatish' and miqdor = -1000", [k53])) === 1 && (await kut(53)).holat === 'bekor', 'daftarda yangi tuzatish qatori (asl bonus qatori o\'zgarmadi), holat=bekor');
  t(Number(await r("select count(*) as r from public.t2_token_sinov_audit where amal = 'admin_bekor' and foydalanuvchi_id = 53 and actor_id = $1", [ADMIN])) === 1, 'bekor auditga yozildi (actor bilan)');
  t((await amal('bekor', 53)).code === 'ALLAQACHON_BEKOR', 'ikkinchi bekor rad etiladi');
  await bonus(k53, 53);
  t(await led(53) === 1, 'bekor qilingan akkauntga bonus qayta berilmaydi');
  await db.exec(`insert into public.t2_token_harakat (kompaniya_id, foydalanuvchi_id, miqdor, tur, operation_id) values (${k52}, 52, -400, 'sarf', gen_random_uuid())`);
  const sp = await amal('bekor', 52);
  t(sp.ok === false && sp.code === 'BALANS_MINUS' && sp.korik === true && (await kut(52)).holat === 'berildi', 'sarflangan bonus: bekor qilinmaydi, faqat ko\'rik uchun qoladi (hisobot)');
  const bernom = await amal('ber', 59);
  t(bernom.code === 'TOPILMADI', 'ber: ushlangan yozuvi yo\'q akkauntga berilmaydi');
  const berOk = await amal('ber', 5);   // 5: telefon_band (rad) - superadmin qarori bilan beriladi
  t(berOk.ok && berOk.bonus === 'berildi' && await led(5) === 1 && (await kut(5)).holat === 'berildi', 'ber: superadmin qarori bilan mavjud _t2_sinov_bonus orqali beriladi');
  t(Number(await r("select count(*) as r from public.t2_token_sinov_audit where amal = 'admin_berdi' and foydalanuvchi_id = 5") ) === 1 && (await amal('ber', 5)).code === 'HOLAT_NOTOGRI', 'ber auditga yozildi, takror rad');

  // 9b) t2_sinov_boshlash_v1: javob HAQIQIY holatni aytadi (berilgan / kutmoqda / rad), hech qachon ushlangan bonusni «berildi» demaydi
  const sb = async (u, o) => r('select public.t2_sinov_boshlash_v1($1, $2::uuid) as r', [u, o ?? await op()]);
  const s70 = await sb(70);
  t(s70.ok && s70.bonus_holat === 'kutmoqda' && Number(s70.bonus_token) === 0 && Number(s70.bonus_kutmoqda) === 1000 && Number(s70.balans) === 0 && s70.bonus_sabab === 'telefon_kerak', 'sinov_boshlash: telefonsiz — bonus_token=0, bonus_kutmoqda=1000, balans=0, sabab=telefon_kerak');
  t(await led(70) === 0 && (await kut(70)).holat === 'kutmoqda', 'sinov_boshlash: daftarga bonus yozilmadi, kutish yozuvi bor');
  const s70b = await sb(70);
  t(s70b.takror === true && s70b.bonus_holat === 'kutmoqda' && Number(s70b.bonus_token) === 0, 'sinov_boshlash takror (boshqa operation_id): oldingi natija, bonus qayta berilmaydi');
  await verify(71, tel(710), 'telegram');
  const s71 = await sb(71);
  t(s71.bonus_holat === 'berilgan' && Number(s71.bonus_token) === 1000 && Number(s71.bonus_kutmoqda) === 0 && Number(s71.balans) === 1000 && s71.bonus_sabab === null, 'sinov_boshlash: tasdiqlangan telefon — bonus_token=1000, balans=1000 (haqiqatan berilgan)');
  await verify(72, tel(720), 'telegram');
  await db.exec(`insert into public.t2_token_sinov_telefon (telefon_e164, foydalanuvchi_id, kompaniya_id) values ('${tel(720)}', 2, ${k2})`);
  const s72 = await sb(72);
  t(s72.bonus_holat === 'rad' && Number(s72.bonus_token) === 0 && Number(s72.bonus_kutmoqda) === 0 && Number(s72.balans) === 0, 'sinov_boshlash: telefon allaqachon bonus olgan — rad, 1000 va\'da QILINMAYDI, balans 0');

  // 9c) Telegram bot orqali telefon tasdiqlash (Gateway yoqilmagan bo'lsa ham): joriy akkauntga yoziladi, ushlangan bonus chiqadi
  const H1 = 'a'.repeat(64), H2 = 'b'.repeat(64);
  const nonce = async (u, h, o = {}) => db.query(`insert into public.t2_kirish_nonce (nonce_xesh, brauzer_xesh, belgi, tugaydi, maqsad, actor_id, holat, telefon_e164) values ($1, $2, '1234', now() + $6::interval, 'dokaz', $3, $4, $5)`,
    [h.n, h.b, u, o.holat ?? 'kutmoqda', o.tel ?? null, o.muddat ?? '5 minutes']);
  const tg = (u, h) => r('select public.t2_telefon_telegram_tasdiqla_v1($1, $2, $3) as r', [u, h.n, h.b]);
  const s73 = await sb(73);
  t(s73.bonus_holat === 'kutmoqda' && await led(73) === 0, 'telegram-bind: 73 avval ushlangan');
  const N1 = { n: md5hex('n1'), b: H1 };
  await nonce(73, N1);
  t((await tg(73, N1)).holat === 'kutmoqda', 'telegram-bind: bot kontakt yubormaguncha kutmoqda (telefon yozilmaydi)');
  t((await tg(73, { n: N1.n, b: H2 })).code === 'TOPILMADI' && (await tg(74, N1)).code === 'TOPILMADI', 'telegram-bind: noto\'g\'ri brauzer siri yoki boshqa akkaunt — TOPILMADI');
  await db.exec(`update public.t2_kirish_nonce set holat = 'tasdiqlandi', telefon_e164 = '${tel(730)}' where nonce_xesh = '${N1.n}'`);
  const b73 = await tg(73, N1);
  t(b73.ok && b73.holat === 'tayyor' && b73.telefon === tel(730) && b73.bonus === 'berildi', 'telegram-bind: kontakt tasdiqlangach telefon yoziladi va ushlangan bonus chiqadi');
  const u73 = (await q('select * from public.t2_foydalanuvchi where id = 73'))[0];
  t(u73.telefon_manba === 'telegram' && u73.telefon_tasdiqlangan === true && u73.telefon_e164 === tel(730) && await led(73) === 1, 'telegram-bind: manba=telegram, tasdiqlangan; bonus daftarda 1 ta');
  t((await tg(73, N1)).code === 'TOPILMADI', 'telegram-bind: nonce bir martalik');
  await sb(74);
  const N2 = { n: md5hex('n2'), b: H1 };
  await nonce(74, N2, { holat: 'tasdiqlandi', tel: tel(730) });
  t((await tg(74, N2)).code === 'TELEFON_BAND' && await led(74) === 0, 'telegram-bind: telefon boshqa akkauntda — TELEFON_BAND, bonus yo\'q');
  const N3 = { n: md5hex('n3'), b: H1 };
  await nonce(74, N3, { holat: 'tasdiqlandi', tel: '+79991234567' });
  t((await tg(74, N3)).code === 'TELEFON_NOTOGRI', 'telegram-bind: +998 bo\'lmagan telefon rad (bonus uchun noyob O\'zbekiston raqami)');
  const N4 = { n: md5hex('n4'), b: H1 };
  await nonce(74, N4, { muddat: '-1 minutes' });
  t((await tg(74, N4)).code === 'MUDDATI_OTGAN', 'telegram-bind: muddati o\'tgan nonce');
  await verify(75, tel(750), 'telegram');
  const N5 = { n: md5hex('n5'), b: H1 };
  await nonce(75, N5, { holat: 'tasdiqlandi', tel: tel(751) });
  t((await tg(75, N5)).code === 'TELEFON_BOSHQA', 'telegram-bind: akkauntda boshqa tasdiqlangan telefon bor — almashtirilmaydi');
  t((await r('select public.t2_telefon_telegram_tasdiqla_v1(null, $1, $2) as r', [N1.n, N1.b])).code === 'TOPILMADI', 'telegram-bind: actor yo\'q — TOPILMADI');

  // 10) ixtiyoriy aralashuvdan himoya: har yozuvga audit; grantlar
  t(Number(await r('select count(*) as r from public.t2_token_sinov_audit')) > 20, 'audit jurnali yozuvlar bilan to\'ldi');
  const gr = (await q(`select has_function_privilege('authenticated','public.t2_telefon_gateway_boshla_v1(bigint,text,text,uuid)','execute') a, has_function_privilege('anon','public.t2_token_sinov_amal_v1(bigint,bigint,text,text,uuid)','execute') b,
    has_function_privilege('service_role','public.t2_telefon_gateway_boshla_v1(bigint,text,text,uuid)','execute') c, has_function_privilege('authenticated','public._t2_token_sinov_chiqar_v1(bigint,boolean,bigint)','execute') d,
    has_table_privilege('authenticated','public.t2_telefon_gateway_log','select') e`))[0];
  t(!gr.a && !gr.b && gr.c && !gr.d && !gr.e, 'grantlar: faqat service_role; jadvallar anon/authenticated ga yopiq');

  // 11) rollback -> avvalgi xatti-harakat; qayta qo'llash
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  t((await q("select to_regclass('public.t2_token_sinov_kutish') r"))[0].r === null && (await q("select count(*)::int c from pg_trigger where tgname = 't2_sinov_bonus_a_darvoza'"))[0].c === 0, 'rollback: jadvallar va darvoza o\'chdi');
  const k57 = await mk(57); await bonus(k57, 57);
  t(await led(57) === 1 && await led(1) === 1, 'rollbackdan keyin: bonus avvalgidek avtomatik; berilgan bonuslar tegilmagan');
  await db.exec(mig);
  const k58 = await mk(58); await bonus(k58, 58);
  t(await led(58) === 0 && Number(await r('select count(*) as r from public.t2_token_sinov_kutish')) === 1, 'qayta qo\'llash: darvoza yana ishlaydi');
  console.log(`\n${ok} OK, 0 FAIL`);
} catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await db.close(); }
