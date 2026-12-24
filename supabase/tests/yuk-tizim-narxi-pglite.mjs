// 20270220150000_t2_yuk_tizim_narxi_v1 uchun lokal sintetik test (raqamlar O'YLAB TOPILGAN; hech qaysi bazaga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/yuk-tizim-narxi-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { faylIboralari, songiTarif } from './lib/migratsiya-yuklash.mjs';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270220150000_t2_yuk_tizim_narxi_v1';
const rd = (s) => readFile(new URL(`../migrations/${nom}${s}.sql`, import.meta.url), 'utf8');
const [sql, rollback, acceptance] = [await rd(''), await rd('.rollback'), await rd('.acceptance')];
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const q = async (s, a = []) => (await db.query(s, a)).rows;
const rpc = async (fn, ...a) => (await db.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
let opN = 0;
const op = () => `00000000-0000-4000-8000-${String(++opN).padStart(12, '0')}`;
const J = JSON.stringify;
const rad = async (p, m) => { await assert.rejects(p, /PERMISSION_DENIED|AZO_EMAS|SUPERADMIN_KERAK/, m); checks++; };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema if not exists cron;
  create table cron.job(jobid bigserial primary key, jobname text unique, schedule text, command text);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$insert into cron.job(jobname, schedule, command) values (n, s, c) returning jobid$$;
  create table t2_foydalanuvchi(id bigint primary key, holat text default 'faol', login text, ism text);
  create table t2_kompaniya(id bigint primary key, nom text);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, manzil text);
  create table t2_tr_mashina(id bigint primary key);
  create table t2_tr_reys(id bigint primary key);
  create table t2_document_registry(id bigint primary key);
  create table t2_buyurtma(id bigint primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, obyekt_id bigint, shart jsonb not null default '{}');
  create table t2_erp_taminot(id bigint primary key, kompaniya_id bigint, obyekt_id bigint);
  create table t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, holat text default 'faol', huquq text[] default '{procurement.read,procurement.write,procurement.approve}');
  create table t2_qator(id bigserial primary key, kompaniya_id bigint, nom text, narx numeric, versiya_holat text default 'faol', transport_manba_qator_id bigint);
  create function t2_outbox_yoz(k bigint, m text, j text, e bigint, p jsonb, a bigint, o uuid, x bigint, y bigint, z bigint[], f bigint[]) returns void language sql as $$select$$;
  create function t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql as $$select exists(select 1 from t2_azolik where kompaniya_id = k and foydalanuvchi_id = a and p = any(huquq))$$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$ begin
    if not t2_permission_allowed_v2(k, a, p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns void language plpgsql as $$ begin
    if not exists(select 1 from t2_azolik where kompaniya_id = k and foydalanuvchi_id = a) then raise exception 'AZO_EMAS' using errcode = '42501'; end if; end $$;
  create function _t2_boshqaruv_tekshir(a bigint) returns bigint language plpgsql as $$ begin if a <> 99 then raise exception 'SUPERADMIN_KERAK' using errcode = '42501'; end if; return 1; end $$;
  insert into t2_kompaniya select g, 'K' || g from generate_series(1, 4) g;
  insert into t2_foydalanuvchi(id, ism) select g, 'U' || g from generate_series(1, 99) g;
  insert into t2_azolik(kompaniya_id, foydalanuvchi_id) values (1, 1), (2, 2), (3, 3);
  insert into t2_azolik(kompaniya_id, foydalanuvchi_id, huquq) values (1, 5, '{procurement.read,procurement.write}'), (1, 6, '{procurement.read}');
`);
for (const f of ['20261201000000_t2_yuk_birjasi_v1.sql', '20261216400000_t2_logistika_yuk_p1_v1.sql', '20261216410000_t2_logistika_yuk_p2_v1.sql']) for (const s of faylIboralari(f)) await db.exec(s);
const NAVBAT = '20270212013300_t2_yuk_taksi_navbat_v1.sql';
for (const [fn, n] of [['_t2_yb_joy_param_v1', 2], ['t2_yb_p2_sozlama_saqla_v1', 3]]) await db.exec(songiTarif(fn, n, { gacha: NAVBAT }).sql);
for (const s of faylIboralari(NAVBAT)) await db.exec(s);
const ustunlar = async () => (await q(`select column_name c from information_schema.columns where table_name = 't2_yb_yuk' order by 1`)).map((x) => x.c);
const oldin = await ustunlar();
for (const s of faylIboralari(nom + '.sql')) await db.exec(s);
await db.exec(sql); // qayta qo'llash xavfsiz

for (const r of await q(acceptance)) ok(r.ok === true, 'acceptance: ' + r.tekshiruv);

// ── 1. Yuk turi nomdan ──
for (const [n, s] of [['Qum', 'sochma'], ['ПЕСОК речной', 'sochma'], ['Щебень фр. 5-20 для бетона', 'sochma'], ['Шағал', 'sochma'], ['ПГС', 'sochma'], ['Асфальтобетон', 'sochma'],
  ['Бетон М300', 'beton'], ['Цементный раствор', 'beton'], ['Sement M400', 'qoplangan'], ['ЦЕМЕНТ', 'qoplangan'], ['Арматура А500', 'metall'], ['Temir quvur', 'metall'],
  ['G‘isht', 'gisht'], ['Пеноблок', 'gisht'], ['Плитка тротуарная', 'gisht'], ['Плита перекрытия', 'uzun'], ['Temirbeton ustun', 'uzun'], ['Yog‘och taxta', 'uzun'],
  ['Насос центробежный', 'uskuna'], ['Nimadir', null], ['', null], [null, null]]) eq((await q('select _t2_yb_yuk_sinfi($1) s', [n]))[0].s, s, 'sinf: ' + n);

const H = async (d, k = 1, u = 1) => { const r = await rpc('t2_yb_narx_hisobla_v1', k, u, J({ km_manba: 'yol', ...d })); assert.ok(r.ok, J(r)); return r.hisob; };

// ── 2. Tarif yo'q — narx yo'q (0 emas) ──
let h = await H({ nom: 'Qum', tonna: 10, km: 100 });
eq([h.narx, h.sabab, h.sinf], [null, 'TARIF_YOQ', 'sochma'], 'tarif kiritilmagan');
eq((await rpc('t2_yb_tarif_ol_v1', 1, 1, '{}')).tarif, null, 'sukut stavka o‘ylab topilmagan');
eq((await rpc('t2_yb_tarif_ol_v1', 1, 1, '{}')).platforma, null);

// ── 3. Tarif saqlash qoidalari ──
const saq = (d, u = 1, k = 1, o = op()) => rpc('t2_yb_tarif_saqla_v1', k, u, o, J(d));
const sochma = [{ sinf: 'sochma', km_dan: 0, stavka_tkm: 10 }, { sinf: 'sochma', km_dan: 100, stavka_tkm: 7 }];
await rad(saq({ versiya: 0, qatorlar: sochma }, 5), 'approve huquqisiz tarif yozilmaydi');
await rad(saq({ versiya: 0, qatorlar: sochma }, 2), 'begona kompaniya');
await rad(saq({ versiya: 0, qatorlar: sochma }, 1, null), 'kompaniyasiz yo‘l bilan platforma tarifiga yozib bo‘lmaydi');
await rad(rpc('t2_yb_platforma_tarif_saqla_v1', 1, op(), J({ versiya: 0, qatorlar: sochma })), 'platforma tarifi — faqat superadmin');
await rad(rpc('t2_yb_platforma_tarif_ol_v1', 1), 'platforma tarifi o‘qish — faqat superadmin');
eq((await saq({ versiya: 0, qatorlar: [{ sinf: 'sochma', km_dan: 50, stavka_tkm: 5 }] })).code, 'TARIF_0_KM_KERAK', '0 km dan boshlanmasa bo‘shliq qoladi');
eq((await saq({ versiya: 0, qatorlar: [sochma[0], sochma[0]] })).code, 'TARIF_TAKROR');
eq((await saq({ versiya: 0, qatorlar: [{ sinf: 'sochma', km_dan: 0, stavka_tkm: 0 }] })).code, 'TARIF_SON_NOTOGRI', '0 stavka — noma‘lum emas, xato');
eq((await saq({ versiya: 0, qatorlar: [{ sinf: 'xato', km_dan: 0, stavka_tkm: 1 }] })).code, 'YUK_SINFI_NOTOGRI');
eq((await saq({ versiya: 0, qatorlar: sochma, min_reys: 0 })).code, 'TARIF_SON_NOTOGRI');
eq((await saq({ versiya: 0, qatorlar: sochma, min_yuklanish_foiz: 120 })).code, 'TARIF_SON_NOTOGRI');
eq((await saq({ versiya: 0 })).code, 'ROYXAT_NOTOGRI');
const o1 = op();
eq((await saq({ versiya: 0, qatorlar: sochma }, 1, 1, o1)).versiya, 1);
eq((await saq({ versiya: 0, qatorlar: sochma }, 1, 1, o1)).takror, true, 'qayta yuborish ikkinchi versiya yaratmaydi');
eq((await saq({ versiya: 0, qatorlar: sochma })).code, 'VERSION_CONFLICT', 'ikki kishi bir vaqtda');
await assert.rejects(db.exec(`update t2_yb_tarif set versiya = 5`), /YB_TARIF_OZGARMAS/); checks++;

// ── 4. Asosiy formula, pog'ona, taxminiy ──
h = await H({ nom: 'Qum', tonna: 10, km: 50 });
eq([h.narx, h.tolanadigan_t, h.stavka_tkm, h.qoida, h.taxminiy, h.tarif.manba, h.tarif.versiya], [5000, 10, 10, 'hisob', false, 'kompaniya', 1], '10 t × 50 km × 10');
eq((await H({ nom: 'Qum', tonna: 10, km: 50, km_manba: 'taxminiy' })).taxminiy, true, 'to‘g‘ri chiziqdan masofa — taxminiy');
eq((await H({ nom: 'Qum', tonna: 10, km: 50, km_manba: undefined })).taxminiy, true, 'manbasi noma‘lum masofa ham taxminiy');
h = await H({ nom: 'Qum', tonna: 10, km: 200 }); eq([h.narx, h.stavka_tkm, h.pogona_km], [14000, 7, 100], 'uzoq pog‘ona stavkasi');
h = await H({ nom: 'Qum', tonna: 10, km: 110 }); eq([h.narx, h.hisob, h.qoida], [10000, 7700, 'pogona'], '110 km 100 km dan arzon chiqmaydi');
let oxirgi = 0; for (let km = 5; km <= 300; km += 5) { const x = (await H({ nom: 'Qum', tonna: 10, km })).narx; assert.ok(x >= oxirgi, `monoton ${km}`); oxirgi = x; } checks++;
eq((await H({ nom: 'Qum', tonna: 10 })).sabab, 'MASOFA_YOQ');
eq((await H({ nom: 'Qum', km: 10 })).sabab, 'OGIRLIK_YOQ');
eq((await H({ nom: 'Qum', km: 10, hajm_m3: 5 })).sabab, 'OGIRLIK_YOQ', '1 m³ og‘irligi kiritilmagan — taxmin qilinmaydi');
eq((await H({ nom: 'Qum', tonna: 1, km: 10, yuk_turi: 'xavfli' })).sabab, 'MAXSUS_YUK', 'xavfli yuk oddiy stavkada narxlanmaydi');
eq((await H({ nom: 'Sement', tonna: 1, km: 10 })).sabab, 'TARIF_YOQ', 'boshqa turning stavkasi ishlatilmaydi');
h = await H({ nom: 'Nimadir', tonna: 1, km: 10 }); eq([h.sinf, h.sinf_manba, h.narx], ['boshqa', 'aniqlanmadi', null]);
h = await H({ nom: 'Nimadir', tonna: 1, km: 10, sinf: 'sochma' }); eq([h.sinf_manba, h.narx], ['qolda', 100], 'odam turini o‘zi tanlasa');
eq((await H({ nom: 'Qum', tonna: 1, km: 10, yuk_turi: 'negabarit' })).sinf, 'uzun');
eq((await rpc('t2_yb_narx_hisobla_v1', 1, 1, J({ sinf: 'x' }))).code, 'YUK_SINFI_NOTOGRI');
eq((await rpc('t2_yb_narx_hisobla_v1', 1, 1, J({ kutish_soat: -1 }))).code, 'KUTISH_NOTOGRI');
await rad(rpc('t2_yb_narx_hisobla_v1', 1, 2, '{}'), 'begona kompaniya tarifi bilan hisoblab bo‘lmaydi');

// ── 5. Eng kam narx, yengil yuk, qo'shimchalar, yaxlitlash ──
const toliq = { versiya: 1, min_reys: 3000, yaxlit_qadam: 500, min_yuklanish_foiz: 60, m3_boshqa: 0.25, m3_sochma: 1.5, qaytish_km_narx: 20, yuklash_narx: 700,
  qatorlar: [...sochma, { sinf: 'boshqa', km_dan: 0, stavka_tkm: 10 }, { sinf: 'boshqa', mashina_sinf: 'ref', km_dan: 0, stavka_tkm: 30, manba: 'smeta', manba_soni: 4 }] };
eq((await saq(toliq)).versiya, 2);
h = await H({ nom: 'Qum', tonna: 2, km: 10 }); eq([h.narx, h.hisob, h.qoida], [3000, 200, 'minimum'], 'eng kam reys narxi');
h = await H({ nom: 'Penoplast', tonna: 1, hajm_m3: 40, km: 100 }); eq([h.tolanadigan_t, h.tonna_sabab, h.narx], [10, 'hajm', 10000], 'yengil, katta hajmli yuk joy uchun to‘laydi');
h = await H({ nom: 'Penoplast', tonna: 1, km: 100, mashina_sinf: 'katta' }); eq([h.tolanadigan_t, h.tonna_sabab, h.narx], [12, 'mashina', 12000], '20 t mashinaning 60 % i');
h = await H({ nom: 'Penoplast', tonna: 15, km: 100, mashina_sinf: 'katta' }); eq([h.tolanadigan_t, h.tonna_sabab], [15, 'ogirlik'], 'to‘la yuk — o‘z og‘irligi');
eq((await H({ nom: 'Penoplast', tonna: 5, km: 100, mashina_sinf: 'samosval' })).tolanadigan_t, 5, 'sig‘imi noma‘lum mashinada qoida yo‘q');
eq((await H({ nom: 'Penoplast', tonna: 5, km: 100, mashina_sinf: 'ref' })).narx, 15000, 'mashina uchun alohida stavka');
eq((await H({ nom: 'Qum', hajm_m3: 10, km: 100 })).tolanadigan_t, 15, 'faqat m³ — kiritilgan zichlik bilan');
h = await H({ nom: 'Qum', tonna: 10, km: 50, qaytish: true, yuklash: true, kutish_soat: 2 });
eq([h.narx, h.yol_narxi, h.qoshimcha.map((x) => [x.tur, x.summa]), h.kiritilmagan, h.mumkin], [6500, 5000, [['qaytish', 1000], ['yuklash', 700]], ['kutish'], ['qaytish', 'yuklash']], '6700 → 6500; kutish narxi yo‘q — aytiladi, qo‘shilmaydi');
eq((await H({ nom: 'Qum', tonna: 10, km: 50 })).qoshimcha, [], 'so‘ralmagan qo‘shimcha yashirincha qo‘shilmaydi');

// ── 6. Platforma sukuti ──
eq((await H({ nom: 'Qum', tonna: 10, km: 50 }, 2, 2)).sabab, 'TARIF_YOQ', 'boshqa kompaniya tarifi ko‘rinmaydi');
eq((await rpc('t2_yb_platforma_tarif_saqla_v1', 99, op(), J({ versiya: 0, qatorlar: [{ sinf: 'sochma', km_dan: 0, stavka_tkm: 20 }, { sinf: 'metall', km_dan: 0, stavka_tkm: 15 }] }))).versiya, 1);
h = await H({ nom: 'Qum', tonna: 10, km: 50 }, 2, 2); eq([h.narx, h.tarif.manba], [10000, 'platforma']);
h = await H({ nom: 'Qum', tonna: 10, km: 50 }); eq([h.narx, h.tarif.manba], [5000, 'kompaniya'], 'kompaniyaniki ustun');
h = await H({ nom: 'Armatura', tonna: 1, km: 10 }); eq([h.narx, h.tarif.manba, h.qoida], [150, 'platforma', 'hisob'], 'kompaniyada yo‘q tur — platformaniki, uning o‘z qoidalari bilan');

// ── 7. Yukka yozish: bir marta ──
const yukYarat = async (k, u, extra = {}) => {
  const s = await rpc('t2_yb_yuk_saqla_v1', k, u, op(), J({ nom: 'Qum', a_nom: 'A', a_lat: 40, a_lng: 65, b_nom: 'B', b_lat: 40.3, b_lng: 65.3, masofa_km: 50, tonna: 10, sana_dan: '2099-01-01', narx_taklif_qqs_siz: 4000, ...extra }));
  assert.ok(s.ok, J(s)); return Number(s.id);
};
const yoz = (y, d = {}, u = 1, k = 1, o = op()) => rpc('t2_yb_narx_yoz_v1', k, u, o, J({ yuk_id: y, km_manba: 'yol', ...d }));
const qator = async (y) => (await q('select tizim_narx_qqs_siz::float t, platforma_narx_qqs_siz::float p, tizim_narx_hisob h, narx_taklif_qqs_siz::float n, versiya v from t2_yb_yuk where id=$1', [y]))[0];
const elon = async (k, u, y) => { const r = await rpc('t2_yb_yuk_elon_v1', k, u, op(), J({ id: y, versiya: (await qator(y)).v })); assert.ok(r.ok, J(r)); };
const y1 = await yukYarat(1, 1);
const v0 = (await qator(y1)).v;
const o2 = op(); let w = await yoz(y1, {}, 1, 1, o2);
eq([w.ok, w.hisob.narx], [true, 5000]);
eq((await yoz(y1, {}, 1, 1, o2)).takror, true);
let r1 = await qator(y1);
eq([r1.t, r1.p, r1.n, r1.v, r1.h.tarif.versiya, r1.h.kirish.km], [5000, 10000, 4000, v0, 2, 50], 'narx, kirish va tarif versiyasi saqlandi; e‘lon narxi va versiya o‘zgarmadi');
await rad(yoz(y1, {}, 6), 'faqat o‘qish huquqi bilan yozilmaydi');
eq((await yoz(y1, {}, 2, 2)).code, 'YUK_TOPILMADI', 'begona yuk');
eq((await yoz(y1, { sinf: 'zz' })).code, 'YUK_SINFI_NOTOGRI');
const qisqa = await yukYarat(1, 1, { masofa_km: 5 });
eq((await yoz(qisqa)).code, 'MASOFA_NOTOGRI', 'yo‘l to‘g‘ri chiziqdan qisqa emas');
// Yuk o'zgarsa eski narx qolmaydi
await rpc('t2_yb_yuk_saqla_v1', 1, 1, op(), J({ id: y1, versiya: v0, nom: 'Qum', a_nom: 'A', a_lat: 40, a_lng: 65, b_nom: 'B', b_lat: 40.3, b_lng: 65.3, masofa_km: 50, tonna: 20, sana_dan: '2099-01-01', narx_taklif_qqs_siz: 4000 }));
eq([(await qator(y1)).t, (await qator(y1)).h], [null, null], 'tonna o‘zgardi — narx bekor');
eq((await yoz(y1)).hisob.narx, 10000);
await elon(1, 1, y1);
// E'londan keyin tarif o'zgarsa ham o'sha yuk narxi o'sha
eq((await saq({ versiya: 2, qatorlar: [{ sinf: 'sochma', km_dan: 0, stavka_tkm: 99 }] })).versiya, 3);
w = await yoz(y1, { qaytish: true }); eq([w.saqlangan, w.hisob.narx, w.hisob.tarif.versiya], [true, 10000, 2], 'bir xil yuk — doim bir xil raqam');
eq((await qator(y1)).t, 10000);
const y2 = await yukYarat(1, 1); await elon(1, 1, y2);
eq((await yoz(y2)).code, 'HOLAT', 'e‘londan keyin birinchi marta hisoblanmaydi');
// Tarif yo'q bo'lsa — sababi saqlanadi, narx null
const y3 = await yukYarat(1, 1, { nom: 'Sement' }); eq((await yoz(y3)).hisob.sabab, 'TARIF_YOQ'); eq([(await qator(y3)).t, (await qator(y3)).p], [null, null]);

// ── 8. Haydovchi belgisi: qat'iy narxda yuk bilan saqlangan narx, kelishiladigan narxda faqat platforma ──
eq((await rpc('t2_yb_narx_belgi_v1', 11, J({ yuk_ids: [y1] }))).code, 'YB_TASHUVCHI_YOQ');
await rpc('t2_yb_tashuvchi_saqla_v1', 11, op(), J({ ism: 'H', davlat_raqami: '01A11AA', turi: 'samosval', yuk_t: 25 }));
const y4 = await yukYarat(2, 2); await yoz(y4, { km_manba: 'taxminiy' }, 2, 2); // e'lon qilinmagan
w = await rpc('t2_yb_narx_belgi_v1', 11, J({ yuk_ids: [y1, y2, y3, y4, 'x', 999] }));
eq(w.narxlar.map((x) => [Number(x.yuk_id), Number(x.tizim_narx), x.manba, x.taxminiy]), [[y1, 10000, 'kompaniya', false]], 'qat‘iy narx: yuk bilan saqlangan narx va manbasi; qoralama va narxsiz yuk yo‘q');
eq(Object.keys(w.narxlar[0]).sort(), ['manba', 'taxminiy', 'tizim_narx', 'yuk_id'], 'stavka, qoida va hisob haydovchiga chiqmaydi');
const belgi1 = async (y) => (await rpc('t2_yb_narx_belgi_v1', 11, J({ yuk_ids: [y] }))).narxlar.map((x) => [Number(x.tizim_narx), x.manba]);
await db.query(`update t2_yb_yuk set narx_rejim = 'taklif' where id = $1`, [y1]);
eq(await belgi1(y1), [[20000, 'platforma']], 'narx kelishiladi — egasining o‘z narxi (10000) oshkor bo‘lmaydi');
await db.query(`update t2_yb_yuk set platforma_narx_qqs_siz = null where id = $1`, [y1]);
eq(await belgi1(y1), [], 'kelishiladi va platforma tarifi yo‘q — belgi yo‘q');
await db.query(`update t2_yb_yuk set narx_rejim = 'qat_iy' where id = $1`, [y1]);
eq(await belgi1(y1), [[10000, 'kompaniya']], 'platforma tarifi bo‘sh bo‘lsa ham qat‘iy narxli yukda belgi bor');
await elon(2, 2, y4);
eq((await rpc('t2_yb_narx_belgi_v1', 11, J({ yuk_ids: [y4] }))).narxlar[0].taxminiy, true);
await db.query(`insert into t2_yb_navbat(yuk_id, holat) values ($1, 'faol')`, [y4]);
eq((await rpc('t2_yb_narx_belgi_v1', 11, J({ yuk_ids: [y4] }))).narxlar, [], 'navbat boshqada — ko‘rinmaydi');
eq((await rpc('t2_yb_narx_belgi_v1', 11, '{}')).code, 'ROYXAT_NOTOGRI');
await rad(rpc('t2_yb_narx_belgi_v1', 1000, J({ yuk_ids: [y1] })), 'noma‘lum aktor');

// ── 9. Asos takliflari: soni bilan, chegaradan past bo'lsa ko'rsatilmaydi ──
await db.exec(`insert into t2_qator(kompaniya_id, nom, narx, versiya_holat, transport_manba_qator_id) values
  (1, '↳ ТРАНСПОРТ: Щебень', 4, 'faol', 1), (1, '↳ ТРАНСПОРТ: Песок', 6, 'faol', 2), (1, '↳ ТРАНСПОРТ: Песок', 8, 'faol', 3), (1, '↳ ТРАНСПОРТ: Песок', 900, 'arxiv', 4), (1, '↳ ТРАНСПОРТ: Песок', null, 'faol', 5),
  (1, 'Щебень', 700, 'faol', null), (2, '↳ ТРАНСПОРТ: Щебень', 50, 'faol', 6)`);
let a = (await rpc('t2_yb_tarif_ol_v1', 1, 1, '{}')).asos;
eq(a, [{ manba: 'smeta', sinf: 'sochma', soni: 3, stavka_tkm: 6, doira: 'kompaniya' }], 'faqat o‘z kompaniyasi, faol, narxi bor t·km qatorlari');
eq((await rpc('t2_yb_platforma_tarif_ol_v1', 99)).asos, [], '2 kompaniya — platforma bo‘yicha oshkor qilinmaydi');
await db.exec(`insert into t2_qator(kompaniya_id, nom, narx, transport_manba_qator_id) values (3, '↳ ТРАНСПОРТ: Щебень', 7, 7)`);
eq((await rpc('t2_yb_platforma_tarif_ol_v1', 99)).asos.map((x) => [x.manba, x.soni, x.stavka_tkm]), [['smeta', 5, 7]]);
const reyslar = async (n, k, u) => { for (let i = 0; i < n; i++) {
  const y = await yukYarat(k, u);
  const t = (await q(`insert into t2_yb_taklif(yuk_id, tashuvchi_id, kimdan, narx_qqs_siz) select $1, id, 'tashuvchi', 6000 from t2_yb_tashuvchi where foydalanuvchi_id = 11 returning id`, [y]))[0].id;
  await db.query(`insert into t2_yb_bron(yuk_id, taklif_id, tashuvchi_id, mashina_id, narx_qqs_siz, qqs_foiz, tolov_shakli, qabul_kod, holat)
    select $1, $2, s.id, (select min(id) from t2_yb_mashina where tashuvchi_id = s.id), 6000, 12, 'otkazma', '1234', 'yopildi' from t2_yb_tashuvchi s where s.foydalanuvchi_id = 11`, [y, t]);
} };
await reyslar(4, 1, 1);
const reysAsos = async () => (await rpc('t2_yb_tarif_ol_v1', 1, 1, '{}')).asos.filter((x) => x.manba === 'reyslar').map((x) => [x.doira, x.soni, x.stavka_tkm]);
eq(await reysAsos(), [], '4 reys — kam');
await reyslar(6, 1, 1); eq(await reysAsos(), [['kompaniya', 10, 12]], '6000 / (50 km × 10 t) = 12');
await reyslar(9, 2, 2); eq(await reysAsos(), [['kompaniya', 10, 12]], '19 reys, 2 kompaniya — bozor medianasi yo‘q');
await reyslar(1, 3, 3); eq(await reysAsos(), [['kompaniya', 10, 12], ['platforma', 20, 12]], '20 reys va 3 kompaniya');
eq((await rpc('t2_yb_tarif_ol_v1', 1, 6, '{}')).yozish, false, 'huquqi yo‘q odamga tugma ochilmaydi');

// ── 10. Rollback ──
await db.exec(rollback);
eq(await ustunlar(), oldin, 'ustunlar avvalgidek');
eq((await q(`select count(*)::int n from pg_proc where proname ~ '^_?t2_yb_(narx|tarif|platforma|tizim|yuk_sinfi|mashina_sigimi)'`))[0].n, 0, 'funksiyalar olindi');
eq((await q('select narx_taklif_qqs_siz::float n from t2_yb_yuk where id=$1', [y1]))[0].n, 4000, 'e‘lon narxi joyida');
ok((await rpc('t2_yb_yuk_saqla_v1', 1, 1, op(), J({ nom: 'Qum', tonna: 1 }))).ok, 'eski oqim ishlaydi');
await db.exec(sql);
console.log(`OK: ${checks} tekshiruv`);
