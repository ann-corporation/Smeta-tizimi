// 20270212013300_t2_yuk_taksi_navbat_v1 uchun lokal sintetik test (real ma'lumot yo'q, hech qaysi bazaga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/yuk-taksi-navbat-pglite.mjs
// Yuk birjasi / P1 / P2 fayllari HAQIQIY holida yuklanadi (faylIboralari), s0 dagi so'nggi ta'riflar songiTarif bilan; faqat yadro jadvallari soxta.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { faylIboralari, songiTarif } from './lib/migratsiya-yuklash.mjs';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270212013300_t2_yuk_taksi_navbat_v1';
const rd = (s) => readFile(new URL(`../migrations/${nom}${s}.sql`, import.meta.url), 'utf8');
const [sql, rollback, acceptance] = [await rd(''), await rd('.rollback'), await rd('.acceptance')];
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const q = async (s, a = []) => (await db.query(s, a)).rows;
const rpc = async (fn, ...a) => (await db.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
let opN = 0;
const op = () => `00000000-0000-4000-8000-${String(++opN).padStart(12, '0')}`;

ok(!/\b(begin|commit)\s*;/i.test(sql + rollback), 'BEGIN/COMMIT yo‘q');
ok(!/komissiya_foiz'\s*,\s*'[1-9]|stavka_tkm'\s*,\s*'[0-9]/.test(sql), 'tarif/komissiya qiymati belgilanmagan');

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema if not exists cron;
  create table cron.job(jobid bigserial primary key, jobname text unique, schedule text, command text);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$insert into cron.job(jobname, schedule, command) values (n, s, c) returning jobid$$;
  create table t2_foydalanuvchi(id bigint primary key, holat text default 'faol', login text, ism text);
  create table t2_kompaniya(id bigint primary key);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, manzil text);
  create table t2_tr_mashina(id bigint primary key);
  create table t2_tr_reys(id bigint primary key);
  create table t2_document_registry(id bigint primary key);
  create table t2_buyurtma(id bigint primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, obyekt_id bigint, shart jsonb not null default '{}');
  create table t2_erp_taminot(id bigint primary key, kompaniya_id bigint, obyekt_id bigint);
  create table t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table ob(id serial, mavzu text, foyd bigint[]);
  create function t2_outbox_yoz(k bigint, m text, j text, e bigint, p jsonb, a bigint, o uuid, x bigint, y bigint, z bigint[], f bigint[]) returns void
    language sql as $$insert into ob(mavzu, foyd) values (m, f)$$;
  create function t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql as $$select exists(select 1 from t2_azolik where kompaniya_id = k and foydalanuvchi_id = a)$$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$ begin
    if not t2_permission_allowed_v2(k, a, p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns void language plpgsql as $$ begin
    if not t2_permission_allowed_v2(k, a, '') then raise exception 'AZO_EMAS' using errcode = '42501'; end if; end $$;
  create function _t2_boshqaruv_tekshir(a bigint) returns bigint language plpgsql as $$ begin if a <> 1 then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; return a; end $$;
  insert into t2_kompaniya values (1), (2), (3);
  insert into t2_foydalanuvchi(id, ism) select g, 'U' || g from generate_series(1, 30) g;
  insert into t2_azolik(kompaniya_id, foydalanuvchi_id) values (1, 1), (1, 16), (2, 21), (3, 31);
  insert into t2_obyekt values (100, 1, 'Obyekt A', 'Sintetik ko‘cha 1'), (300, 3, 'Boshqa', null);
  insert into t2_erp_taminot values (700, 1, 100), (701, 3, 300), (702, 1, 300);
  insert into t2_buyurtma values (500, 1, 2, 100, '{}'), (501, 1, 2, 100, '{"lat":40.5,"lng":65.5,"manzil":"Ombor darvozasi"}');
`);
for (const f of ['20261201000000_t2_yuk_birjasi_v1.sql', '20261216400000_t2_logistika_yuk_p1_v1.sql', '20261216410000_t2_logistika_yuk_p2_v1.sql']) {
  for (const s of faylIboralari(f)) await db.exec(s);
}
await db.exec(songiTarif('_t2_yb_joy_param_v1', 2, { gacha: nom + '.sql' }).sql);
await db.exec(songiTarif('t2_yb_p2_sozlama_saqla_v1', 3, { gacha: nom + '.sql' }).sql);
await db.exec(sql);

// Haydovchilar: A nuqta (40.0, 65.0) atrofida; 11 eng yaqin, 12, 13 uzoqroq; 14 joyi eskirgan; 15 sig'im kichik; 16 — yuk egasi kompaniyasi a'zosi; 17 hajm kichik
const drv = [[11, 40.01, 20, 60], [12, 40.05, 20, 60], [13, 40.09, 20, 60], [14, 40.0, 20, 60], [15, 40.0, 2, 60], [16, 40.0, 20, 60], [17, 40.02, 20, 5]];
for (const [u, lat, t, m3] of drv) {
  await rpc('t2_yb_tashuvchi_saqla_v1', u, op(), JSON.stringify({ ism: 'H' + u, davlat_raqami: '01A' + u + 'AA', yuk_t: t, yuk_m3: m3 }));
  await rpc('t2_yb_p1_holat_v1', u, op(), JSON.stringify({ onlayn: true, lat, lng: 65.0 }));
}
await db.exec(`update t2_yb_tashuvchi set joy_vaqt = now() - interval '30 minutes' where foydalanuvchi_id = 14`);
const tid = async (u) => Number((await q('select id from t2_yb_tashuvchi where foydalanuvchi_id = $1', [u]))[0].id);

const yukYarat = async (extra = {}) => {
  const s = await rpc('t2_yb_yuk_saqla_v1', 1, 1, op(), JSON.stringify({ nom: 'Qum', a_nom: 'A', a_lat: 40.0, a_lng: 65.0, b_nom: 'B', b_lat: 40.3, b_lng: 65.3, tonna: 8, hajm_m3: 10,
    sana_dan: '2099-01-01', narx_taklif_qqs_siz: 100000, ...extra }));
  await rpc('t2_yb_p1_yuk_qosh_v1', 1, 1, op(), JSON.stringify({ yuk_id: s.id, narx_rejim: 'qat_iy' }));
  const e = await rpc('t2_yb_yuk_elon_v1', 1, 1, op(), JSON.stringify({ id: s.id, versiya: (await q('select versiya from t2_yb_yuk where id = $1', [s.id]))[0].versiya }));
  assert.ok(e.ok, 'elon: ' + JSON.stringify(e));
  return Number(s.id);
};
const oxirgiOb = async (mavzu) => (await q('select foyd from ob where mavzu = $1 order by id desc limit 1', [mavzu]))[0]?.foyd?.map(Number) ?? null;

// (c) Sukut «hammaga»: joyi eskirgan, sig'im/hajm yetmaydigan, o'z kompaniyasi haydovchisiga bildirishnoma YO'Q
const y1 = await yukYarat();
ok(JSON.stringify(await oxirgiOb('yuk.yaqin_yangi')) === JSON.stringify([11, 12, 13]), 'hammaga: faqat yangi joyli, sig‘im va hajm mos, begona haydovchilar (masofa bo‘yicha)');
ok((await q('select count(*)::int n from t2_yb_navbat'))[0].n === 0, 'hammaga rejimida navbat qurilmaydi');
// navbat_taklif_soniya NULL bo'lsa navbat rejimi tanlansa ham hammaga
await db.exec(`update t2_yb_sozlama set qiymat = '"navbat"' where kalit = 'moslash_usuli'`);
await yukYarat();
ok((await q('select count(*)::int n from t2_yb_navbat'))[0].n === 0, 'muddat NULL (egasi qarori yo‘q) — navbat ishlamaydi, hammaga');
await db.exec(`update t2_yb_sozlama set qiymat = '30' where kalit = 'navbat_taklif_soniya'`);

// (b) Navbat: birinchi taklif eng yaqin mos haydovchiga
const y2 = await yukYarat();
let nv = await q('select tashuvchi_id, tartib, holat from t2_yb_navbat_taklif where yuk_id = $1 order by tartib', [y2]);
ok(nv.length === 3 && Number(nv[0].tashuvchi_id) === await tid(11) && nv[0].holat === 'yuborildi' && nv[1].holat === 'kutilmoqda', 'navbat: 3 nomzod, 1-chi yuborildi');
ok(JSON.stringify(await oxirgiOb('yuk.navbat_taklif')) === '[11]', 'taklif bildirishnomasi faqat bitta haydovchiga');
let r = await rpc('t2_yb_p2_qabul_v1', 12, op(), JSON.stringify({ yuk_id: y2, harakat: 'bron' }));
ok(r.ok === false && r.code === 'NAVBAT_BOSHQADA', 'navbatdagi yukni boshqa haydovchi oddiy qabul bilan ola olmaydi');
r = await rpc('t2_yb_p1_yaqin_v1', 12, JSON.stringify({ lat: 40.05, lng: 65.0 }));
ok(!r.yuklar.some((x) => Number(x.id) === y2) && r.yuklar.some((x) => Number(x.id) === y1), 'faol navbatdagi yuk yaqin ro‘yxatida yo‘q, oddiy yuk bor');
r = await rpc('t2_yb_p1_yaqin_v1', 17, JSON.stringify({ lat: 40.02, lng: 65.0 }));
ok(!r.yuklar.some((x) => Number(x.id) === y1), 'hajm (m³) yetmasa yaqin ro‘yxatida yo‘q');
r = await rpc('t2_yb_p3_navbat_javob_v1', 12, op(), JSON.stringify({ yuk_id: y2, javob: 'qabul' }));
ok(r.ok === false && r.code === 'TAKLIF_SIZGA_EMAS', 'navbati kelmagan haydovchi javob bera olmaydi');
r = await rpc('t2_yb_p3_menga_taklif_v1', 11);
ok(r.takliflar.length === 1 && Number(r.takliflar[0].yuk_id) === y2 && r.takliflar[0].soniya_qoldi > 0 && r.takliflar[0].soniya_qoldi <= 30, 'menga_taklif: muddat bilan');
ok(!('telefon' in r.takliflar[0]) && Number(r.takliflar[0].a_lat) === 40, 'egasi kontakti yo‘q, A nuqta yaxlitlangan');
// rad -> keyingisi
const radOp = op();
r = await rpc('t2_yb_p3_navbat_javob_v1', 11, radOp, JSON.stringify({ yuk_id: y2, javob: 'rad' }));
ok(r.ok === true && r.javob === 'rad', 'rad');
ok((await rpc('t2_yb_p3_navbat_javob_v1', 11, radOp, JSON.stringify({ yuk_id: y2, javob: 'rad' }))).takror === true, 'rad takrori — bir xil natija');
nv = await q('select tartib, holat from t2_yb_navbat_taklif where yuk_id = $1 order by tartib', [y2]);
ok(nv.map((x) => x.holat).join() === 'rad,yuborildi,kutilmoqda', 'rad etilgach 2-chiga o‘tdi');
// muddat o'tdi -> keyingisi
await db.exec(`update t2_yb_navbat_taklif set muddat = now() - interval '1 second' where yuk_id = ${y2} and holat = 'yuborildi'`);
r = await rpc('t2_yb_p3_navbat_muddat_v1');
ok(r.surildi === 1, 'muddat xizmati bitta navbatni surdi');
nv = await q('select holat from t2_yb_navbat_taklif where yuk_id = $1 order by tartib', [y2]);
ok(nv.map((x) => x.holat).join() === 'rad,muddati_otdi,yuborildi', 'muddat o‘tgach 3-chiga');
r = await rpc('t2_yb_p3_navbat_javob_v1', 12, op(), JSON.stringify({ yuk_id: y2, javob: 'qabul' }));
ok(r.ok === false && r.code === 'MUDDAT_OTDI', 'muddati o‘tgan haydovchi qabul qila olmaydi');
const ega = await rpc('t2_yb_p3_navbat_ol_v1', 1, 1, y2);
ok(ega.navbat.holat === 'faol' && ega.navbat.joriy_tartib === 3 && ega.navbat.jami === 3 && ega.navbat.qolgan === 0 && !JSON.stringify(ega).includes('H13'), 'egasi: nechanchi va vaqt, haydovchi nomi yo‘q');
// qabul — idempotent
const qOp = op();
r = await rpc('t2_yb_p3_navbat_javob_v1', 13, qOp, JSON.stringify({ yuk_id: y2, javob: 'qabul' }));
ok(r.ok === true && r.bron_id != null, 'qabul: bron yaratildi');
const bron = Number(r.bron_id);
ok((await rpc('t2_yb_p3_navbat_javob_v1', 13, qOp, JSON.stringify({ yuk_id: y2, javob: 'qabul' }))).bron_id == bron, 'xuddi shu operation_id — o‘sha bron');
r = await rpc('t2_yb_p3_navbat_javob_v1', 13, op(), JSON.stringify({ yuk_id: y2, javob: 'qabul' }));
ok(r.ok === true && r.takror === true && Number(r.bron_id) === bron, 'yangi operation_id bilan qayta bosish — ikkinchi bron YO‘Q');
ok((await q('select count(*)::int n from t2_yb_bron where yuk_id = $1', [y2]))[0].n === 1, 'bitta bron');
ok((await q('select holat from t2_yb_yuk where id = $1', [y2]))[0].holat === 'bron' && (await q('select holat from t2_yb_navbat where yuk_id = $1', [y2]))[0].holat === 'qabul', 'yuk bron, navbat qabul');
ok(Number((await q('select narx_qqs_siz from t2_yb_bron where id = $1', [bron]))[0].narx_qqs_siz) === 100000, 'bron narxi — e‘londagi qat‘iy narx (o‘zgarmagan)');

// Navbatdagi haydovchi joyi eskirsa — o'tkazib yuboriladi; hamma tugasa — rad etmaganlarga birdan
const y3 = await yukYarat();
await db.exec(`update t2_yb_tashuvchi set joy_vaqt = now() - interval '1 hour' where foydalanuvchi_id = 12`);
await rpc('t2_yb_p3_navbat_javob_v1', 11, op(), JSON.stringify({ yuk_id: y3, javob: 'rad' }));
nv = await q('select holat from t2_yb_navbat_taklif where yuk_id = $1 order by tartib', [y3]);
ok(nv.map((x) => x.holat).join() === 'rad,otkazildi,yuborildi', 'joyi eskirgan navbatdagi haydovchi o‘tkazib yuborildi');
await rpc('t2_yb_p3_navbat_javob_v1', 13, op(), JSON.stringify({ yuk_id: y3, javob: 'rad' }));
ok((await q('select holat, sabab from t2_yb_navbat where yuk_id = $1', [y3]))[0].sabab === 'navbat_tugadi', 'navbat tugadi');
await db.exec(`update t2_yb_tashuvchi set joy_vaqt = now() where foydalanuvchi_id = 12`);
r = await rpc('t2_yb_p2_qabul_v1', 12, op(), JSON.stringify({ yuk_id: y3, harakat: 'bron' }));
ok(r.ok === true, 'navbat tugagach oddiy qabul ochiq (birinchi qabul qilgan yutadi)');
// Yuk egasi bekor qilsa navbat to'xtaydi
const y4 = await yukYarat();
await rpc('t2_yb_yuk_bekor_v1', 1, 1, op(), JSON.stringify({ yuk_id: y4 }));
r = await rpc('t2_yb_p3_navbat_javob_v1', 11, op(), JSON.stringify({ yuk_id: y4, javob: 'qabul' }));
ok(r.ok === false, 'bekor qilingan yukka qabul yo‘q');
ok((await q('select holat from t2_yb_navbat where yuk_id = $1', [y4]))[0].holat === 'tugadi', 'bekor yukda navbat tugadi');

// (a) Manzil nuqtalari
r = await rpc('t2_yb_p3_manzil_ol_v1', 1, 1, JSON.stringify({ zayavka_id: 700 }));
ok(r.ok === true && r.a === null && r.b === null && Number(r.obyekt_id) === 100, 'nuqta yo‘q — null (taxmin yo‘q); obyekt so‘rovdan aniqlandi');
r = await rpc('t2_yb_p3_manzil_ol_v1', 1, 1, JSON.stringify({ obyekt_id: 300 }));
ok(r.ok === true && r.obyekt_id === null, 'mijoz bergan obyekt_id e‘tiborga olinmaydi');
const ms = (k, a, d) => rpc('t2_yb_p3_manzil_saqla_v1', k, a, op(), JSON.stringify(d));
r = await ms(1, 1, { nuqta: 'obyekt', zayavka_id: 700, lat: 40.3, lng: 65.3, nom: 'Obyekt darvozasi' });
ok(r.ok === true && r.versiya === 1, 'obyekt nuqtasi (so‘rov orqali) saqlandi');
r = await ms(1, 1, { nuqta: 'obyekt', buyurtma_id: 500, lat: 41, lng: 66 });
ok(r.ok === false && r.code === 'BOR', 'versiyasiz qayta yozish (buyurtma orqali o‘sha obyekt) — ustiga yozilmaydi');
r = await ms(1, 1, { nuqta: 'obyekt', zayavka_id: 700, lat: 40.31, lng: 65.31, versiya: 2 });
ok(r.code === 'VERSION_CONFLICT', 'eskirgan versiya rad');
r = await ms(1, 1, { nuqta: 'obyekt', zayavka_id: 700, lat: 40.31, lng: 65.31, versiya: 1 });
ok(r.ok === true && r.versiya === 2, 'O‘zgartirish (CAS) — versiya 2');
ok((await ms(1, 1, { nuqta: 'obyekt', zayavka_id: 701, lat: 40, lng: 65 })).code === 'ZAYAVKA_SCOPE_MISMATCH', 'boshqa kompaniya so‘roviga yozib bo‘lmaydi');
ok((await ms(1, 1, { nuqta: 'obyekt', zayavka_id: 702, lat: 40, lng: 65 })).code === 'OBYEKT_SCOPE_MISMATCH', 'so‘rov obyekti boshqa kompaniyaniki — rad');
ok((await ms(1, 1, { nuqta: 'obyekt', lat: 40, lng: 65 })).code === 'OBYEKT_KERAK', 'havolasiz obyekt nuqtasi yo‘q');
ok((await ms(1, 1, { lat: 40, lng: 65 })).code === 'NUQTA_NOTOGRI', 'nuqta turi aniq aytilishi shart');
ok((await ms(1, 1, { nuqta: 'obyekt', zayavka_id: 700, lat: 95, lng: 65, versiya: 2 })).code === 'KOORDINATA_NOTOGRI', 'noto‘g‘ri koordinata');
r = await ms(2, 21, { nuqta: 'kompaniya', lat: 40.0, lng: 65.0, nom: 'Zavod ombori' });
ok(r.ok === true, 'yetkazuvchi o‘z yuklash nuqtasini saqladi');
r = await rpc('t2_yb_p3_manzil_ol_v1', 1, 1, JSON.stringify({ buyurtma_id: 500 }));
ok(r.a?.manba === 'yetkazuvchi' && Number(r.a.lat) === 40 && r.b?.manba === 'obyekt' && Number(r.b.lat) === 40.31 && r.b.nom === 'Obyekt darvozasi', 'buyurtmadan: A yetkazuvchidan, B obyektdan');
r = await rpc('t2_yb_p3_manzil_ol_v1', 1, 1, JSON.stringify({ buyurtma_id: 501 }));
ok(r.b?.manba === 'buyurtma' && Number(r.b.lat) === 40.5 && r.b.nom === 'Ombor darvozasi', 'buyurtma shartidagi nuqta obyektdan ustun');
r = await rpc('t2_yb_p3_manzil_ol_v1', 3, 31, JSON.stringify({ buyurtma_id: 500 }));
ok(r.code === 'BUYURTMA_SCOPE_MISMATCH', 'begona kompaniya buyurtma orqali yetkazuvchi nuqtasini ko‘rmaydi');
r = await rpc('t2_yb_p3_manzil_ol_v1', 3, 31, JSON.stringify({ zayavka_id: 700 }));
ok(r.code === 'ZAYAVKA_SCOPE_MISMATCH', 'begona so‘rov orqali obyekt nuqtasi berilmaydi');
await assert.rejects(rpc('t2_yb_p3_manzil_ol_v1', 3, 1, JSON.stringify({})), /AZO_EMAS/); checks++;

// Sozlama: yangi kalitlar tekshiriladi; pul kalitlari avvalgidek
const sv = (k, v) => rpc('t2_yb_p2_sozlama_saqla_v1', 1, op(), JSON.stringify({ kalit: k, qiymat: v }));
ok((await sv('navbat_taklif_soniya', 5)).code === 'QIYMAT_NOTOGRI', 'taklif muddati 15..600');
ok((await sv('navbat_taklif_soniya', null)).ok === true, 'navbatni o‘chirish (NULL)');
ok((await sv('moslash_usuli', 'boshqa')).code === 'QIYMAT_NOTOGRI', 'moslash usuli faqat hammaga|navbat');
ok((await sv('bekor_tolov_qoida', 5)).code === 'QIYMAT_NOTOGRI', 'bekor qoidasi faqat null|object');
ok((await sv('joy_siyrak', true)).ok === true && (await sv('stavka_tkm', null)).ok === true, 'oldingi kalitlar ishlaydi');
const sz = Object.fromEntries((await q(`select kalit, qiymat from t2_yb_sozlama where kalit in ('bekor_tolov_qoida','komissiya_foiz','min_tarif')`)).map((x) => [x.kalit, x.qiymat]));
ok(sz.bekor_tolov_qoida === null && sz.min_tarif === null && Number(sz.komissiya_foiz) === 0, 'bekor to‘lovi NULL, min_tarif NULL, komissiya 0 — o‘zgarmagan');

// Huquqlar + acceptance
const p = (await q(`select has_function_privilege('authenticated','public.t2_yb_p3_navbat_javob_v1(bigint,uuid,jsonb)','execute') a,
  has_function_privilege('service_role','public.t2_yb_p3_manzil_ol_v1(bigint,bigint,jsonb)','execute') s`))[0];
ok(p.a === false && p.s === true, 'faqat service_role');
const acc = await q(acceptance);
ok(acc.length >= 8 && acc.every((x) => x.ok === true), 'acceptance: hammasi true ' + JSON.stringify(acc.filter((x) => !x.ok)));

// Rollback: eski xatti-harakat qaytadi (joyi eskirgan haydovchi ham bildirishnoma oladi — P2 dagidek)
await db.exec(rollback);
ok((await q(`select to_regclass('public.t2_yb_navbat') t`))[0].t === null && (await q(`select count(*)::int n from t2_yb_sozlama where kalit = 'moslash_usuli'`))[0].n === 0, 'rollback jadval va sozlamani olib tashladi');
await yukYarat();
const eski = await oxirgiOb('yuk.yaqin_yangi');
ok(eski.includes(14) && eski.includes(16), 'rollback: P2 trigger qaytdi');
ok((await sv('moslash_usuli', 'navbat')).code === 'KALIT_NOTOGRI', 'rollback: s0 dagi sozlama funksiyasi qaytdi');
await db.exec(sql); await db.exec(sql); ok(true, 'qayta qo‘llash (idempotent)');
console.log(`yuk-taksi-navbat-pglite: ${checks} tekshiruv OK`);
