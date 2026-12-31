// TASHUVCHI TO'LIQ YO'LI — boshidan oxirigacha bitta ssenariy, HAQIQIY migratsiyalar bilan (sintetik ma'lumot, hech qaysi bazaga ulanmaydi):
// firma profili va mashina -> akkauntsiz haydovchi kartochkasi -> tarif -> yuk e'loni va tizim narxi -> taklif / qat'iy narxda qabul -> kartochka va mashina biriktirish ->
// keldi -> yuklandi -> yolda -> yetkazdi (foto, qabul qiluvchi) -> yuk egasi tasdig'i -> TTN/akt ma'lumoti -> ikki tomon bahosi -> menga qarz ro'yxati.
// Faqat tashqi modullar (foydalanuvchi, kompaniya, a'zolik, ruxsat, outbox, bitim reestri) — minimal stub; t2_yb_* ning HAMMASI asl fayllardan.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/yuk-tashuvchi-toliq-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { faylIboralari, songiTarif } from './lib/migratsiya-yuklash.mjs';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270303130000_t2_yuk_kartali_haydovchi_v1';
const rd = (s) => readFile(new URL(`../migrations/${nom}${s}.sql`, import.meta.url), 'utf8');
let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (c, m) => { assert.ok(c, m); checks++; };
const bosqich = (m) => console.log('  ok ' + m);
const q = async (s, a = []) => (await db.query(s, a)).rows;
const rpc = async (fn, ...a) => (await db.query(`select public.${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : x)))).rows[0].r;
let opN = 0;
const op = () => `00000000-0000-4000-8000-${String(++opN).padStart(12, '0')}`;
const rad = async (p, m) => { await assert.rejects(p, /PERMISSION_DENIED|AZO_EMAS|FAQAT_FIRMA/, m); checks++; };

/* Odamlar: 1 — yuk egasi kompaniyasi (10); 2 — tashuvchi firma egasi-dispetcheri (20); 3 — o'sha firma dispetcheri (profili yo'q); 4 — boshqa tashuvchi firma (30);
   5 — firma 20 ning akkauntli haydovchisi; 6 — begona. */
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema if not exists cron;
  create table cron.job(jobid bigserial primary key, jobname text unique, schedule text, command text);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$insert into cron.job(jobname, schedule, command) values (n, s, c) returning jobid$$;
  create table t2_foydalanuvchi(id bigint primary key, holat text default 'faol', login text, ism text);
  create table t2_kompaniya(id bigint primary key, nom text, toliq_nom text, inn text, manzil text, rahbar text, telefon text, bank text, hisob_raqam text, mfo text, stir_holat text default 'tasdiqlanmagan');
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, manzil text);
  create table t2_tr_mashina(id bigint primary key); create table t2_tr_reys(id bigint primary key); create table t2_document_registry(id bigint primary key);
  create table t2_buyurtma(id bigint primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, obyekt_id bigint, shart jsonb not null default '{}');
  create table t2_erp_taminot(id bigint primary key, kompaniya_id bigint, obyekt_id bigint);
  create table t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, holat text default 'faol', huquq text[]);
  create table t2_qator(id bigserial primary key, kompaniya_id bigint, nom text, narx numeric, versiya_holat text default 'faol', transport_manba_qator_id bigint);
  create table t2_bitim_turi(kalit text primary key, nom text, nom_ru text, buyurtmachi_rol text, ijrochi_rol text, bosqichlar jsonb, asboblar jsonb, manba_jadvallar text[], hayot_bosqichlari text[], tartib integer);
  create table t2_bitim(id bigint generated always as identity primary key, turi text, egasi_kompaniya_id bigint, manba_jadval text, manba_id bigint, nom text, holat text default 'faol', yaratdi_actor_id bigint, operation_id uuid);
  create table t2_bitim_tomon(id bigint generated always as identity primary key, bitim_id bigint, rol text, kompaniya_id bigint, holat text);
  create table t2_bitim_karta(id bigint generated always as identity primary key, bitim_id bigint, qadam text, turi text, holat text, bajardi_rol text, bajardi_usul text, bajarildi timestamptz);
  create function t2_outbox_yoz(k bigint, m text, j text, e bigint, p jsonb, a bigint, o uuid, x bigint, y bigint, z bigint[], f bigint[]) returns void language sql as $$select$$;
  create function t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql stable as $$select exists(select 1 from t2_azolik where kompaniya_id = k and foydalanuvchi_id = a and holat = 'faol' and p = any(huquq))$$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql stable as $$ begin
    if not t2_permission_allowed_v2(k, a, p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns void language plpgsql stable as $$ begin
    if not exists(select 1 from t2_azolik where kompaniya_id = k and foydalanuvchi_id = a and holat = 'faol') then raise exception 'AZO_EMAS' using errcode = '42501'; end if; end $$;
  create function _t2_boshqaruv_tekshir(a bigint) returns bigint language plpgsql as $$ begin raise exception 'SUPERADMIN_KERAK' using errcode = '42501'; end $$;
  insert into t2_kompaniya(id, nom, inn) values (10, 'Buyurtmachi A', '300000010'), (20, 'Tashuvchi B', '300000020'), (30, 'Tashuvchi C', '300000030');
  insert into t2_foydalanuvchi(id, ism, login) values (1, 'Ega', 'ega'), (2, 'Boshliq', 'boshliq'), (3, 'Dispetcher', 'disp'), (4, 'Raqib', 'raqib'), (5, 'Akkauntli Haydovchi', 'hayd'), (6, 'Begona', 'begona');
  insert into t2_azolik(kompaniya_id, foydalanuvchi_id, huquq) values (10, 1, '{procurement.read,procurement.write,procurement.approve}'),
    (20, 2, '{logistics.dispatch,procurement.read,procurement.write,procurement.approve}'), (20, 3, '{logistics.dispatch}'), (20, 5, '{logistics.trip}'), (30, 4, '{logistics.dispatch}');
`);
const NAVBAT = '20270212013300_t2_yuk_taksi_navbat_v1.sql';
for (const f of ['20261201000000_t2_yuk_birjasi_v1.sql', '20261216400000_t2_logistika_yuk_p1_v1.sql', '20261216410000_t2_logistika_yuk_p2_v1.sql']) for (const s of faylIboralari(f)) await db.exec(s);
for (const [fn, n] of [['_t2_yb_joy_param_v1', 2], ['t2_yb_p2_sozlama_saqla_v1', 3]]) await db.exec(songiTarif(fn, n, { gacha: NAVBAT }).sql);
for (const f of [NAVBAT, '20270212013400_t2_yuk_bitim_hujjat_v1.sql', '20270220110000_t2_haydovchi_yuk_topish_v1.sql', '20270220150000_t2_yuk_tizim_narxi_v1.sql',
  '20270228110000_t2_yuk_oz_reys_v1.sql', '20270302100000_t2_yuk_park_qayd_v1.sql']) for (const s of faylIboralari(f)) await db.exec(s);
await db.exec(songiTarif('t2_lg_bekat_ol_v1', 2, { gacha: nom + '.sql' }).sql.replace(/^/, 'set check_function_bodies = off; '));
await db.exec(songiTarif('t2_yb_bosh_v1', 2, { gacha: nom + '.sql' }).sql);
/* Mavjud funksiyalar ta'rifi migratsiyadan keyin ham o'zgarmasligi shart (additiv). */
const tariflar = async () => (await q(`select p.oid::regprocedure::text f, md5(pg_get_functiondef(p.oid)) h from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like '%t2\\_yb\\_%' or p.proname = 't2_lg_bekat_ol_v1') order by 1`));
const oldingi = await tariflar();
await db.exec(await rd(''));
await db.exec(await rd('')); // qayta qo'llash xavfsiz
const keyingi = new Map((await tariflar()).map((x) => [x.f, x.h]));
ok(oldingi.length > 60); eq(oldingi.filter((x) => keyingi.get(x.f) !== x.h).map((x) => x.f).sort(), ['_t2_yb_tashuvchi_ruxsat(t2_yb_tashuvchi,bigint)', '_t2_yb_tashuvchi_tanla(bigint,jsonb)', 't2_lg_bekat_ol_v1(bigint,jsonb)', 't2_yb_bosh_v1(bigint,jsonb)',
  't2_yb_narx_belgi_v1(bigint,jsonb)', 't2_yb_p1_reys_v1(bigint)', 't2_yb_p1_yaqin_v1(bigint,jsonb)', 't2_yb_p2_qabul_v1(bigint,uuid,jsonb)', 't2_yb_p2_reys_v1(bigint)', 't2_yb_p3_menga_taklif_v1(bigint)',
  't2_yb_p5_baho_ol_v1(bigint)', 't2_yb_p5_taklif_javob_v1(bigint,uuid,jsonb)', 't2_yb_p5_takliflarim_v1(bigint)', 't2_yb_p5_yuk_egalari_v1(bigint,jsonb)', 't2_yb_tashuvchi_ol_v1(bigint,text,jsonb)',
  't2_yb_tashuvchi_saqla_v1(bigint,uuid,jsonb)'],
  'faqat migratsiya boshida e’lon qilingan funksiyalar o‘zgardi'); eq(keyingi.size - oldingi.length, 11, '5 RPC, 4 trigger funksiyasi va 2 ichki yordamchi qo‘shildi');
const acc = await q(await rd('.acceptance')); ok(acc.length === 10 && acc.every((r) => r.ok === true), JSON.stringify(acc));
bosqich('haqiqiy migratsiyalar zanjiri, qayta qo‘llash, acceptance; faqat e’lon qilingan funksiyalar o‘zgargan');

// 1. Bo'sh joydan park: firma profili + mashina, akkauntsiz haydovchi, guvohnoma, hujjat muddati
await assert.rejects(rpc('t2_yb_p2_park_ol_v1', 2, {}), /YB_TASHUVCHI_YOQ/); checks++;
let r = await rpc('t2_yb_tashuvchi_saqla_v1', 2, op(), { ism: 'Tashuvchi B', telefon: '+998900000000', davlat_raqami: '01A001AA', turi: 'samosval', yuk_t: 20, kompaniya_id: 20 });
eq([r.ok, r.tur, r.daraja], [true, 'firma', 1]); const T = r.tashuvchi_id, M = r.mashina_id;
const M2 = (await rpc('t2_yb_tashuvchi_saqla_v1', 2, op(), { ism: 'Tashuvchi B', davlat_raqami: '01A002AA', turi: 'tent', yuk_t: 3, kompaniya_id: 20 })).mashina_id;
const kartaQosh = (a, ism, telefon) => rpc('t2_yb_haydovchi_karta_qosh_v1', a, op(), { ism, telefon });
const H = (await kartaQosh(2, 'Kartali Haydovchi', '+998901112233')).haydovchi_karta_id;
eq((await rpc('t2_yb_park_haydovchi_v1', 2, op(), { haydovchi_karta_id: H, mashina_id: M, guvohnoma_raqam: 'AB1234567', guvohnoma_muddat: '2030-01-01' })).ok, true);
eq((await rpc('t2_yb_park_mashina_hujjat_v1', 2, op(), { mashina_id: M, turi: 'sugurta', muddat: '2030-01-01' })).ok, true);
r = await rpc('t2_yb_oz_park_v1', 2, {});
eq([r.haydovchilar.length, r.haydovchilar[0].boglangan, r.mashinalar.length], [1, false, 2]);
eq((await rpc('t2_yb_p2_park_ol_v1', 2, {})).haydovchilar.length, 0, 'eski park ro‘yxati kartochkani ko‘rsatmaydi — ekran ikkala manbani birlashtiradi');
r = await rpc('t2_yb_tashuvchi_saqla_v1', 4, op(), { ism: 'Tashuvchi C', davlat_raqami: '01C001CC', yuk_t: 20, kompaniya_id: 30 });
const M4 = r.mashina_id, H4 = (await kartaQosh(4, 'Raqib Haydovchi', '+998904445566')).haydovchi_karta_id;
bosqich('park noldan: firma profili, 2 mashina, akkauntsiz haydovchi, muddatlar');

// 2. Yuk: tarif yo'q -> narx yo'q (0 emas); tarif kiritilgach narx chiqadi; e'lon
const narxSorov = { nom: 'Qum', yuk_turi: 'sochma', km: 300, km_manba: 'yol', tonna: 10 };
r = await rpc('t2_yb_narx_hisobla_v1', 10, 1, narxSorov);
eq([r.hisob.narx, r.hisob.sabab], [null, 'TARIF_YOQ']);
eq((await rpc('t2_yb_tarif_ol_v1', 10, 1, {})).yozish, true);
eq((await rpc('t2_yb_tarif_saqla_v1', 10, 1, op(), { versiya: 0, qatorlar: [{ sinf: r.hisob.sinf, mashina_sinf: null, km_dan: 0, stavka_tkm: 700, manba: 'qolda', manba_soni: null }] })).ok, true);
r = await rpc('t2_yb_narx_hisobla_v1', 10, 1, narxSorov); const NARX = Number(r.hisob.narx);
ok(NARX > 0 && r.hisob.sabab == null, JSON.stringify(r));
const yuk = async (rejim, narx) => {
  const s = await rpc('t2_yb_yuk_saqla_v1', 10, 1, op(), { nom: 'Qum', yuk_turi: 'sochma', a_nom: 'Toshkent', a_lat: 41.3, a_lng: 69.24, b_nom: 'Samarqand', b_lat: 39.65, b_lng: 66.96, masofa_km: 300, narx_hisob: { masofa_km: 300, manba: 'yol' },
    tonna: 10, sana_dan: '2099-01-01', sana_gacha: '2099-01-02', tolov_shakli: 'otkazma', qqs_foiz: 12, ...(narx ? { narx_taklif_qqs_siz: narx } : {}) });
  eq((await rpc('t2_yb_p1_yuk_qosh_v1', 10, 1, op(), { yuk_id: s.id, narx_rejim: rejim })).ok, true);
  const v = (await q('select versiya from t2_yb_yuk where id=$1', [s.id]))[0].versiya;
  const e = await rpc('t2_yb_yuk_elon_v1', 10, 1, op(), { id: s.id, versiya: v }); eq(e.ok, true, JSON.stringify(e)); return s.id;
};
const Y = await yuk('taklif');
eq((await rpc('t2_yb_tashuvchi_ol_v1', 2, 'lenta', {})).yuklar.some((x) => Number(x.id) === Number(Y)), true, 'yangi yuk tashuvchi lentasida');
bosqich('tarif yo‘q — narx null; bir qatorli tarifdan keyin narx; e’lon lentada');

// 3. Taklif -> yuk egasi qabul qiladi -> bron. O'z yukini qabul qilish taqiqlangan.
r = await rpc('t2_yb_p2_qabul_v1', 2, op(), { yuk_id: Y, harakat: 'taklif', narx_qqs_siz: NARX, tashuvchi_id: T, mashina_id: M }); eq(r.ok, true, JSON.stringify(r));
r = await rpc('t2_yb_yuk_javob_v1', 10, 1, op(), { yuk_id: Y, taklif_id: r.taklif_id, harakat: 'qabul' }); eq(r.ok, true, JSON.stringify(r));
const B = r.bron_id;
eq((await rpc('t2_yb_p2_reys_v1', 2)).bronlar.map((x) => [Number(x.id), x.haydovchi_id]), [[Number(B), null]]);
eq(await rpc('t2_yb_karta_reys_ol_v1', 2, {}), { ok: true, reyslar: [] });
bosqich('taklif va qabul: bitta reys, haydovchi hali yo‘q');

// 4. Kartochka va mashinani biriktirish: idempotent, begona firma/kartochka/mashina, sig'im
const tay = (a, d, o = op()) => rpc('t2_yb_karta_tayinla_v1', a, o, { bron_id: B, ...d });
eq((await rpc('t2_yb_karta_qadam_v1', 2, op(), { bron_id: B, qadam: 'keldi' })).code, 'KARTA_BIRIKTIRILMAGAN');
eq((await tay(2, { haydovchi_karta_id: H4 })).code, 'HAYDOVCHI_FIRMANIKI_EMAS');
eq((await tay(2, { haydovchi_karta_id: H, mashina_id: M4 })).code, 'MASHINA_FIRMANIKI_EMAS');
eq((await tay(2, { haydovchi_karta_id: H, mashina_id: M2 })).code, 'SIGIM_YETMAYDI');
eq((await tay(4, { haydovchi_karta_id: H4 })).code, 'BRON_TOPILMADI', 'boshqa firma reysi borligi ham bildirilmaydi');
await rad(tay(4, { haydovchi_karta_id: H, tashuvchi_id: T }), 'boshqa firma nomidan');
await rad(tay(6, { haydovchi_karta_id: H, tashuvchi_id: T }), 'begona');
await rad(tay(5, { haydovchi_karta_id: H, tashuvchi_id: T }), 'firma haydovchisi dispetcher emas');
eq((await tay(2, { haydovchi_karta_id: H }, null)).code, 'OPERATION_ID_REQUIRED');
const o1 = op();
eq((await tay(2, { haydovchi_karta_id: H, mashina_id: M }, o1)).ok, true); eq((await tay(2, { haydovchi_karta_id: H, mashina_id: M }, o1)).takror, true);
eq((await q(`select count(*)::int n from t2_yb_hodisa where bron_id=$1 and tur='tayinlandi'`, [B]))[0].n, 1, 'takror bosish ikkinchi yozuv bermaydi');
eq((await rpc('t2_yb_karta_reys_ol_v1', 2, {})).reyslar.map((x) => [Number(x.bron_id), Number(x.haydovchi_karta_id), x.ism]), [[Number(B), Number(H), 'Kartali Haydovchi']]);
/* Akkauntli haydovchi — mavjud yo'l bilan; kartochka bog'i o'zi olinadi, keyin yana kartochkaga qaytariladi. */
eq((await rpc('t2_yb_p2_haydovchi_qosh_v1', 2, op(), { login: 'hayd' })).ok, true);
const H5 = Number((await q('select id from t2_yb_haydovchi where foydalanuvchi_id=5'))[0].id);
eq((await tay(2, { haydovchi_karta_id: H5 })).code, 'HAYDOVCHI_AKKAUNTLI');
eq((await rpc('t2_yb_p2_tayinla_v1', 2, op(), { bron_id: B, haydovchi_id: 5 })).ok, true);
eq((await q('select haydovchi_id::int h, haydovchi_karta_id k from t2_yb_bron where id=$1', [B]))[0], { h: 5, k: null });
eq((await rpc('t2_yb_karta_qadam_v1', 2, op(), { bron_id: B, qadam: 'keldi' })).code, 'KARTA_BIRIKTIRILMAGAN');
eq((await tay(3, { haydovchi_karta_id: H, mashina_id: M, tashuvchi_id: T })).ok, true, 'firmaning ikkinchi dispetcheri');
eq((await rpc('t2_yb_p2_qadam_v1', 5, op(), { bron_id: B, qadam: 'keldi' })).code, 'BRON_TOPILMADI', 'reysdan olingan haydovchi qadam bajara olmaydi');
/* Ikkinchi dispetcher (profili yo'q) tashuvchi_id YUBORMAYDI — ekran ham shunday: firma profili o'zi topiladi, takror firma ochilmaydi. */
eq((await rpc('t2_yb_p2_park_ol_v1', 3, {})).tashuvchi_id, T); eq((await rpc('t2_yb_oz_park_v1', 3, {})).haydovchilar.length, 2);
eq((await tay(3, { haydovchi_karta_id: H, mashina_id: M })).ok, true, 'tashuvchi_id siz tayinlash');
/* Takror firma ochilmaydi: mashina mavjud profilga tushadi, profil nomi, telefoni va egasi o'zgarmaydi. */
const profOldin = (await q('select foydalanuvchi_id::int f, ism, telefon, versiya v from t2_yb_tashuvchi where id=$1', [T]))[0];
r = await rpc('t2_yb_tashuvchi_saqla_v1', 3, op(), { ism: 'Takror', telefon: '+998900000000', davlat_raqami: '01A009AA', yuk_t: 5, kompaniya_id: 20 }); eq([r.ok, r.tashuvchi_id, r.tur], [true, T, 'firma']);
eq((await q('select foydalanuvchi_id::int f, ism, telefon, versiya v from t2_yb_tashuvchi where id=$1', [T]))[0], profOldin);
await q('delete from t2_yb_mashina where id=$1', [r.mashina_id]);
eq((await q(`select count(*)::int n from t2_yb_tashuvchi where kompaniya_id=20`))[0].n, 1);
await rad(rpc('t2_yb_tashuvchi_saqla_v1', 6, op(), { ism: 'Begona', davlat_raqami: '01A008AA', yuk_t: 5, kompaniya_id: 20 }), 'begona mashina qo‘sha olmaydi');
eq((await rpc('t2_yb_tashuvchi_ol_v1', 3, 'profil', {})).tashuvchi.id, T, 'ikkinchi dispetcher firma profilini ko‘radi'); eq((await rpc('t2_yb_p1_yaqin_v1', 3, { lat: 41.3, lng: 69.2 })).ok, true);
await assert.rejects(rpc('t2_yb_p2_park_ol_v1', 6, {}), /YB_TASHUVCHI_YOQ/, 'begonaga firma tanlanmaydi'); checks++;
await assert.rejects(rpc('t2_yb_p2_park_ol_v1', 5, {}), /YB_TASHUVCHI_YOQ/, 'haydovchi — dispetcher emas'); checks++;
/* Ikki firmada dispetcher: taxmin qilinmaydi. */
await q(`insert into t2_azolik(kompaniya_id, foydalanuvchi_id, huquq) values (30, 3, '{logistics.dispatch}')`);
await assert.rejects(rpc('t2_yb_p2_park_ol_v1', 3, {}), /YB_TASHUVCHI_YOQ/); checks++; eq((await rpc('t2_yb_p2_park_ol_v1', 3, { tashuvchi_id: T })).tashuvchi_id, T);
await q('delete from t2_azolik where kompaniya_id=30 and foydalanuvchi_id=3');
/* Yakka profil: reysi yo'q — firmaga aylanadi; reysi bor — aylanmaydi. */
eq((await rpc('t2_yb_tashuvchi_saqla_v1', 2, op(), { ism: 'Tashuvchi B', kompaniya_id: 20 })).tur, 'firma', 'firma profilini tahrirlash to‘silmaydi');
await assert.rejects(rpc('t2_yb_tashuvchi_saqla_v1', 2, op(), { ism: 'Yakka' }), /YB_PROFIL_REYSLI/, 'reysi bor firma profili yakkaga aylanmaydi'); checks++;
/* Reysdagi kartali haydovchi va mashina bo'sh emas. */
r = await rpc('t2_yb_bosh_v1', 2, {}); eq([r.jami_haydovchi, r.bosh_haydovchi, r.jami_mashina, r.bosh_mashina], [2, 1, 2, 1]);
bosqich('kartochka + mashina biriktirildi: takror, tenant, sig‘im, akkauntli haydovchi bilan almashish');

// 5. Qadamlar haydovchi nomidan: tartib, foto, qabul qiluvchi; kim belgilagani yozuvda
const qadam = (a, d, o = op()) => rpc('t2_yb_karta_qadam_v1', a, o, { bron_id: B, tashuvchi_id: T, ...d });
const foto = (a, tur) => rpc('t2_yb_p2_dalil_v1', a, op(), { bron_id: B, tur, r2_kalit: `yb/u${a}/sinov-${tur}.jpg`, sha256: 'a'.repeat(64) });
eq((await qadam(3, { qadam: 'yuklandi' })).code, 'QADAM_TARTIB');
await rad(qadam(4, { qadam: 'keldi' }), 'raqib firma'); await rad(qadam(1, { qadam: 'keldi' }), 'yuk egasi haydovchi o‘rniga belgilay olmaydi');
const o2 = op();
eq((await qadam(3, { qadam: 'keldi' }, o2)).qadam, 'keldi'); eq((await qadam(3, { qadam: 'keldi' }, o2)).takror, true);
eq((await qadam(3, { qadam: 'yuklandi' })).code, 'DALIL_KERAK');
eq((await foto(3, 'yuklash')).ok, true);
eq((await qadam(3, { qadam: 'yuklandi' })).ok, true);
eq((await rpc('t2_yb_reys_qayd_v1', 3, op(), { bron_id: B, yuklangan_t: 9.8 })).ok, true);
eq((await tay(2, { haydovchi_karta_id: H })).code, 'HOLAT', 'yuk ortilgach haydovchi almashmaydi');
eq((await qadam(3, { qadam: 'yolda' })).ok, true);
eq((await qadam(2, { qadam: 'yetkazdi' })).code, 'QABUL_NOM_KERAK'); eq((await qadam(2, { qadam: 'yetkazdi', qabul_nom: 'Omborchi' })).code, 'DALIL_KERAK');
eq((await rpc('t2_yb_yuk_tasdiq_v1', 10, 1, op(), { yuk_id: Y })).code, 'HOLAT', 'yetkazilmaguncha yopilmaydi');
eq((await foto(2, 'yetkazish')).ok, true);
eq((await qadam(2, { qadam: 'yetkazdi', qabul_nom: 'Omborchi' })).ok, true);
eq((await q(`select meta->>'qadam' q, actor_id::int a from t2_yb_hodisa where bron_id=$1 and tur='karta_qadam' order by id`, [B])),
  [{ q: 'keldi', a: 3 }, { q: 'yuklandi', a: 3 }, { q: 'yolda', a: 3 }, { q: 'yetkazdi', a: 2 }]);
bosqich('keldi, yuklandi, yolda, yetkazdi: foto va qabul qiluvchi bilan, kim belgilagani yozilgan');

// 6. Yuk egasi tasdiqlaydi; hujjat ma'lumoti ikkala tomonga
eq((await rpc('t2_yb_yuk_tasdiq_v1', 10, 1, op(), { yuk_id: Y })).holat, 'yopildi');
for (const [a, rol] of [[2, 'tashuvchi'], [1, 'buyurtmachi']]) {
  const h = await rpc('t2_yb_hujjat_ol_v1', a, B), k = await rpc('t2_yb_karta_haydovchi_ol_v1', a, B);
  eq([h.mening_rolim, h.bron.holat, h.bron.qabul_nom, h.bron.yuklash_dalil, h.bron.yetkazish_dalil, Number(h.bron.narx_qqs_siz), Number(h.bron.qqs_foiz)], [rol, 'yopildi', 'Omborchi', true, true, NARX, 12]);
  ok(h.bron.tayinlandi_vaqt && h.bron.keldi_vaqt && h.bron.yuklandi_vaqt && h.bron.yetkazildi_vaqt && h.yuk.yopildi_vaqt, 'TTN, yo‘l varag‘i va akt vaqtlari to‘liq');
  eq([h.buyurtmachi.nom, h.tashuvchi.kompaniya.nom, h.mashina.davlat_raqami, h.haydovchi], ['Buyurtmachi A', 'Tashuvchi B', '01A001AA', null]);
  eq([k.haydovchi.ism, k.haydovchi.guvohnoma_raqam, k.haydovchi.telefon], ['Kartali Haydovchi', 'AB1234567', rol === 'tashuvchi' ? '+998901112233' : null]);
  eq(k.qadamlar.map((x) => [x.qadam, x.kim]), [['keldi', 'Dispetcher'], ['yuklandi', 'Dispetcher'], ['yolda', 'Dispetcher'], ['yetkazdi', 'Boshliq']]);
}
eq((await rpc('t2_yb_karta_haydovchi_ol_v1', 6, B)).code, 'BRON_TOPILMADI'); eq((await rpc('t2_yb_karta_haydovchi_ol_v1', 4, B)).code, 'BRON_TOPILMADI');
eq(Number((await rpc('t2_yb_reys_qayd_ol_v1', 1, B)).yuklangan_t), 9.8);
bosqich('yuk egasi tasdiqladi; TTN va akt ma’lumoti ikkala tomonda, haydovchi kartochkadan');

// 7. Ikki tomon bahosi
eq((await rpc('t2_yb_p5_baho_ber_v1', 1, op(), { bron_id: B, ball: 5, sabablar: '' })).ok, true);
eq((await rpc('t2_yb_p5_baho_ber_v1', 2, op(), { bron_id: B, ball: 4, sabablar: '' })).code ?? 'ok', 'ok');
eq((await q('select kimdan_turi t, ball::int b from t2_yb_baho where bron_id=$1 order by 1', [B])), [{ t: 'ega', b: 5 }, { t: 'tashuvchi', b: 4 }]);
bosqich('ikki tomon bir-birini baholadi');

// 8. Menga qarz: kelishilgan summa, to'lov holati faqat ko'zgusi bor reysda; ikkinchi reys — qat'iy narx, yetkazilgan, hali tasdiqlanmagan
r = await rpc('t2_yb_haqim_v1', 2, {});
eq([r.toliq, r.reyslar.length], [true, 1]); const h0 = r.reyslar[0];
eq([Number(h0.bron_id), Number(h0.kompaniya_id), h0.mijoz, h0.holat, Number(h0.narx_qqs_siz), Number(h0.qqs_foiz), h0.tolov_shakli, h0.tolov_holat], [Number(B), 10, 'Buyurtmachi A', 'yopildi', NARX, 12, 'otkazma', null]);
const Y2 = await yuk('qat_iy', NARX);
r = await rpc('t2_yb_p2_qabul_v1', 2, op(), { yuk_id: Y2, harakat: 'bron', tashuvchi_id: T, mashina_id: M }); eq(r.ok, true, JSON.stringify(r)); const B2 = r.bron_id;
eq((await rpc('t2_yb_haqim_v1', 2, {})).reyslar.length, 1, 'yetkazilmagan reys qarz emas');
await q(`insert into t2_yb_tolov(bron_id, yuk_id, holat, summa_qqs_siz, qqs_foiz, summa_jami) select id, yuk_id, 'chiqarildi', narx_qqs_siz, qqs_foiz, narx_qqs_siz from t2_yb_bron where id=$1`, [B2]);
await db.exec(`update t2_yb_bron set holat='yetkazildi', yetkazildi_vaqt=now() where id=${Number(B2)}`);
eq((await rpc('t2_yb_haqim_v1', 2, {})).reyslar.map((x) => [Number(x.bron_id), x.tolov_holat]), [[Number(B), null], [Number(B2), 'chiqarildi']]);
eq((await rpc('t2_yb_haqim_v1', 4, {})).reyslar, [], 'boshqa firma faqat o‘zinikini ko‘radi'); await rad(rpc('t2_yb_haqim_v1', 6, { tashuvchi_id: T }), 'begona');
/* Kartochka nomi keyin o'zgarsa yopilgan reys hujjati o'zgarmaydi. */
await q(`update t2_yb_haydovchi set ism='Yangi Ism', guvohnoma_raqam='ZZ0000000' where id=$1`, [H]);
r = await rpc('t2_yb_karta_haydovchi_ol_v1', 2, B); eq([r.haydovchi.ism, r.haydovchi.guvohnoma_raqam, r.haydovchi.telefon], ['Kartali Haydovchi', 'AB1234567', '+998901112233']);
/* Ochiq reysda tuzatish hujjatga tushadi; kartochka akkauntga bog'lansa reys haydovchining o'ziga o'tadi. */
const Y3 = await yuk('qat_iy', NARX); r = await rpc('t2_yb_p2_qabul_v1', 2, op(), { yuk_id: Y3, harakat: 'bron', tashuvchi_id: T, mashina_id: M }); const B3 = r.bron_id;
const H7 = (await kartaQosh(2, 'Xato Yozilgan', '+998907778899')).haydovchi_karta_id;
eq((await rpc('t2_yb_karta_tayinla_v1', 2, op(), { bron_id: B3, haydovchi_karta_id: H7, mashina_id: M })).ok, true);
await q(`update t2_yb_haydovchi set ism='Tuzatilgan' where id=$1`, [H7]); eq((await rpc('t2_yb_karta_haydovchi_ol_v1', 2, B3)).haydovchi.ism, 'Tuzatilgan');
await q(`insert into t2_foydalanuvchi(id, ism, login) values (7, 'Yangi Akkaunt', 'yangi')`); await q(`insert into t2_azolik(kompaniya_id, foydalanuvchi_id, huquq) values (20, 7, '{logistics.trip}')`);
eq((await rpc('t2_yb_haydovchi_bogla_v1', 2, op(), { haydovchi_karta_id: H7, login: 'yangi' })).ok, true);
eq((await q('select haydovchi_id::int h, haydovchi_karta_id k, karta_ism i from t2_yb_bron where id=$1', [B3]))[0], { h: 7, k: null, i: null });
eq((await rpc('t2_yb_p2_reys_v1', 7)).bronlar.map((x) => [Number(x.id), x.mening]), [[Number(B3), true]]);
/* Firma tayinlagan haydovchi o'z reysida narxni ko'rmaydi (0 emas, null); dispetcher ko'radi. */
eq((await rpc('t2_yb_p2_reys_v1', 7)).bronlar.map((x) => [x.narx_qqs_siz, x.pul_korinadi]), [[null, false]]);
{ const x = (await rpc('t2_yb_p2_reys_v1', 2)).bronlar.find((z) => Number(z.id) === Number(B3)); eq([Number(x.narx_qqs_siz) > 0, x.pul_korinadi], [true, true]); }
eq((await q(`select meta->>'sabab' s from t2_yb_hodisa where bron_id=$1 and tur='tayinlandi' order by id desc limit 1`, [B3]))[0].s, 'akkaunt_boglandi');
/* A'zolik to'xtagan zahoti profil qolgan dispetcherga o'tadi, u ham bo'lmasa egasiz qoladi: yuk xabarlari ketgan odamga bormaydi. */
const ega = async (id = T) => (await q('select foydalanuvchi_id::int f, onlayn from t2_yb_tashuvchi where id=$1', [id]))[0];
await db.exec('begin'); await q('update t2_yb_tashuvchi set onlayn=true, joy_lat=41, joy_lng=69, joy_vaqt=now() where id=$1', [T]);
await q(`update t2_azolik set huquq='{logistics.dispatch,company.read}' where kompaniya_id=20 and foydalanuvchi_id=2`); eq(await ega(), { f: 2, onlayn: true }, 'huquqi qolgan odamdan olinmaydi');
await q(`update t2_azolik set holat='nofaol' where kompaniya_id=20 and foydalanuvchi_id=2`); eq(await ega(), { f: 3, onlayn: false });
await q('delete from t2_azolik where kompaniya_id=20 and foydalanuvchi_id=3'); eq(await ega(), { f: null, onlayn: false }, 'dispetcher qolmadi: egasiz');
eq((await q('select count(*)::int n from t2_yb_mashina where tashuvchi_id=$1', [T]))[0].n, 2, 'park firmada qoladi');
/* Yangi dispetcher birinchi mashinani saqlaganda egasiz profil unga o'tadi, takror firma ochilmaydi. */
await q(`insert into t2_foydalanuvchi(id, ism, login) values (9, 'Yangi Dispetcher', 'yd')`); await q(`insert into t2_azolik(kompaniya_id, foydalanuvchi_id, huquq) values (20, 9, '{logistics.dispatch}')`);
eq((await rpc('t2_yb_haqim_v1', 9, {})).tashuvchi_id, T, 'egasiz profilni ham ko‘radi');
eq((await rpc('t2_yb_tashuvchi_saqla_v1', 9, op(), { ism: 'X', davlat_raqami: '01A009AA', yuk_t: 12, kompaniya_id: 20 })).tashuvchi_id, T); eq((await ega()).f, 9);
/* Ketgan odam boshqa firmaga o'tib o'sha firma profilini ocha oladi; eski firma parki eskisida. */
await q(`insert into t2_kompaniya(id, nom) values (60, 'Yangi firma')`); await q(`insert into t2_azolik(kompaniya_id, foydalanuvchi_id, huquq) values (60, 2, '{logistics.dispatch}')`);
r = await rpc('t2_yb_tashuvchi_saqla_v1', 2, op(), { ism: 'Y', davlat_raqami: '01Y001YY', yuk_t: 10, kompaniya_id: 60 }); eq([r.ok, r.tur, r.tashuvchi_id !== T], [true, 'firma', true]);
await assert.rejects(q('update t2_yb_tashuvchi set foydalanuvchi_id=null, tur=$2 where id=$1', [r.tashuvchi_id, 'yakka']), /yakka_egasi_ck|REYSLI/); checks++;
await db.exec('rollback');
/* Trigger qo'yilmasdan oldin ketgan odam (eski ma'lumot): o'qish yo'llari baribir yopiq. */
await db.exec('alter table t2_azolik disable trigger t2_yb_azolik_upd');
/* Profilni ochgan odam firmadan chiqdi: park, haq, reyslar, telefon ko'rinmaydi; ikkinchi dispetcher ishlayveradi. */
await q(`update t2_azolik set holat='nofaol' where kompaniya_id=20 and foydalanuvchi_id=2`);
/* U boshqa firmada ishlay boshladi: eski firma profili qolgan dispetcherga o'tadi, YB_PROFIL_REYSLI chiqmaydi. */
await db.exec('begin'); await q(`insert into t2_kompaniya(id, nom) values (60, 'Yangi firma')`); await q(`insert into t2_azolik(kompaniya_id, foydalanuvchi_id, huquq) values (60, 2, '{logistics.dispatch}')`);
r = await rpc('t2_yb_tashuvchi_saqla_v1', 2, op(), { ism: 'Y', davlat_raqami: '01Y001YY', yuk_t: 10, kompaniya_id: 60 }); eq([r.ok, r.tashuvchi_id !== T, (await ega()).f], [true, true, 3]); await db.exec('rollback');
for (const f of ['t2_yb_haqim_v1', 't2_yb_p2_park_ol_v1', 't2_yb_karta_reys_ol_v1']) await rad(rpc(f, 2, {}), f + ' ishdan ketganga');
eq((await rpc('t2_yb_p2_reys_v1', 2)).bronlar, []); eq((await rpc('t2_yb_karta_haydovchi_ol_v1', 2, B)).code, 'BRON_TOPILMADI');
eq((await rpc('t2_yb_haqim_v1', 3, {})).reyslar.length, 2); eq((await rpc('t2_yb_p2_reys_v1', 3)).bronlar.length, 3);
/* Summalar eski o'qish yo'llaridan ham ko'rinmaydi; qolgan dispetcher esa o'shalarni ko'radi. */
const oqi = async (a) => { const [p, m, tk, r1, ng, b] = [await rpc('t2_yb_tashuvchi_ol_v1', a, 'profil', {}), await rpc('t2_yb_tashuvchi_ol_v1', a, 'meniki', {}), await rpc('t2_yb_p5_takliflarim_v1', a), await rpc('t2_yb_p1_reys_v1', a), await rpc('t2_yb_p3_menga_taklif_v1', a), await rpc('t2_yb_p5_baho_ol_v1', a)];
  return { profil: p.tashuvchi?.id ?? null, mashina: p.mashinalar?.length ?? 0, meniki: m.bronlar.length, takliflar: tk.takliflar.length, reys: r1.bronlar.length, navbat: ng.ok, baho: b.ok, json: JSON.stringify([p, m, tk, r1]) }; };
const ket = await oqi(2), qol = await oqi(3);
eq([ket.profil, ket.mashina, ket.meniki, ket.takliflar, ket.reys], [null, 0, 0, 0, 0]); eq(ket.json.includes('narx'), false, 'ketgan odamga birorta narx bormaydi');
eq(qol.profil, T); ok(qol.mashina === 2 && qol.meniki === 3 && qol.takliflar > 0 && qol.reys === 3, JSON.stringify(qol)); ok(ket.navbat && ket.baho && qol.navbat && qol.baho);
for (const f of ['t2_yb_p1_yaqin_v1', 't2_yb_p5_yuk_egalari_v1', 't2_yb_narx_belgi_v1']) { const d = { lat: 41.3, lng: 69.2, yuk_ids: [Y] }; eq((await rpc(f, 2, d)).code, 'YB_TASHUVCHI_YOQ', f); eq((await rpc(f, 3, d)).ok, true, f); }
eq((await rpc('t2_yb_p5_taklif_javob_v1', 2, op(), { taklif_id: 1, harakat: 'qabul' })).code, 'YB_TASHUVCHI_YOQ');
/* Ketgan odam firma profilini «yakka» qilib ola olmaydi: profil qolgan dispetcherga o'tadi, o'zi yangi bo'sh yakka profil oladi. */
await db.exec('begin');
r = await rpc('t2_yb_tashuvchi_saqla_v1', 2, op(), { ism: 'Mustaqil', davlat_raqami: '01M001MM', yuk_t: 20 }); eq([r.ok, r.tur, r.tashuvchi_id !== T], [true, 'yakka', true]);
eq((await q('select foydalanuvchi_id::int f, tur, ism, (select count(*)::int from t2_yb_mashina m where m.tashuvchi_id=t.id) m from t2_yb_tashuvchi t where id=$1', [T]))[0], { f: 3, tur: 'firma', ism: profOldin.ism, m: 2 });
eq((await oqi(2)).meniki, 0);
await db.exec('rollback');
/* Qolgan dispetcher mashina qo'shganda ham profil unga o'tadi: yuk bildirishnomalari ketgan odamga bormaydi. */
await db.exec('begin');
eq((await rpc('t2_yb_tashuvchi_saqla_v1', 3, op(), { ism: 'X', davlat_raqami: '01A007AA', yuk_t: 12, kompaniya_id: 20 })).tashuvchi_id, T); eq((await q('select foydalanuvchi_id::int f from t2_yb_tashuvchi where id=$1', [T]))[0].f, 3);
await db.exec('rollback');
/* Reysi yo'q firma: parki (mashina yoki haydovchi) bor bo'lsa hozirgi egasi ham uni yakkaga yoki boshqa kompaniyaga o'tkaza olmaydi; bo'shi — mumkin. */
await db.exec('begin'); await q(`insert into t2_foydalanuvchi(id, ism, login) values (8, 'E', 'e')`); await q(`insert into t2_kompaniya(id, nom) values (50, 'E1'), (51, 'E2')`);
await q(`insert into t2_azolik(kompaniya_id, foydalanuvchi_id, huquq) values (50, 8, '{logistics.dispatch}'), (51, 8, '{logistics.dispatch}')`);
r = await rpc('t2_yb_tashuvchi_saqla_v1', 8, op(), { ism: 'E', davlat_raqami: '01E001EE', yuk_t: 5, kompaniya_id: 50 }); const T8 = r.tashuvchi_id;
const yot = async (d) => { await db.exec('savepoint s'); await assert.rejects(rpc('t2_yb_tashuvchi_saqla_v1', 8, op(), d), /YB_PROFIL_REYSLI/); checks++; await db.exec('rollback to savepoint s'); };
await yot({ ism: 'E' }); await yot({ ism: 'E', kompaniya_id: 51 });
await q('delete from t2_yb_mashina where tashuvchi_id=$1', [T8]); await rpc('t2_yb_haydovchi_karta_qosh_v1', 8, op(), { ism: 'Kartali Ikki', telefon: '+998901110000' }); await yot({ ism: 'E' });
await q('delete from t2_yb_haydovchi where tashuvchi_id=$1', [T8]); eq((await rpc('t2_yb_tashuvchi_saqla_v1', 8, op(), { ism: 'E' })).tur, 'yakka', 'bo‘sh profil — mumkin');
await db.exec('rollback');
await q(`update t2_azolik set holat='faol' where kompaniya_id=20 and foydalanuvchi_id=2`); await db.exec('alter table t2_azolik enable trigger t2_yb_azolik_upd');
/* Yakka haydovchi: o'z profili o'zgarmagan qoida bilan. */
r = await rpc('t2_yb_tashuvchi_saqla_v1', 6, op(), { ism: 'Yakka', davlat_raqami: '01B001BB', yuk_t: 20 }); eq(r.tur, 'yakka'); eq((await rpc('t2_yb_p2_park_ol_v1', 6, {})).tur, 'yakka');
const Y4 = await yuk('qat_iy', NARX); eq((await rpc('t2_yb_p2_qabul_v1', 6, op(), { yuk_id: Y4, harakat: 'bron', mashina_id: r.mashina_id })).ok, true); eq((await rpc('t2_yb_p2_reys_v1', 6)).bronlar.length, 1);
await q(`insert into t2_kompaniya(id, nom) values (40, 'D')`); await q(`insert into t2_azolik(kompaniya_id, foydalanuvchi_id, huquq) values (40, 6, '{logistics.dispatch}')`);
await assert.rejects(rpc('t2_yb_tashuvchi_saqla_v1', 6, op(), { ism: 'D', kompaniya_id: 40 }), /YB_PROFIL_REYSLI/, 'ochiq reysi bor yakka profil jim firmaga aylanmaydi'); checks++;
bosqich('ikkinchi dispetcher, ishdan ketgan odam, nusxa, akkauntga bog‘lash, yakka profil');
bosqich('menga qarz: mijoz, narx, QQS foizi, to‘lov shakli; to‘lov tushgani noma’lum bo‘lsa null');

// 9. Qaytarish: eski yo'l butun qoladi
await db.exec(await rd('.rollback'));
eq((await q(`select count(*)::int n from information_schema.columns where table_name='t2_yb_bron' and column_name='haydovchi_karta_id'`))[0].n, 0);
eq(await tariflar(), oldingi, 'rollbackdan keyin funksiyalar avvalgidek');
bosqich('rollback');
console.log(`YUK_TASHUVCHI_TOLIQ_PGLITE_PASS checks=${checks}`);
