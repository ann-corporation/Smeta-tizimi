// 20270220110000_t2_haydovchi_yuk_topish_v1 uchun lokal sintetik test (real ma'lumot yo'q, hech qaysi bazaga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/haydovchi-yuk-topish-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { faylIboralari, songiTarif } from './lib/migratsiya-yuklash.mjs';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270220110000_t2_haydovchi_yuk_topish_v1';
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

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema if not exists cron;
  create table cron.job(jobid bigserial primary key, jobname text unique, schedule text, command text);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$insert into cron.job(jobname, schedule, command) values (n, s, c) returning jobid$$;
  create table t2_foydalanuvchi(id bigint primary key, holat text default 'faol', login text, ism text);
  create table t2_kompaniya(id bigint primary key, nom text, inn text, telefon text, hisob_raqam text, stir_holat text default 'tasdiqlanmagan');
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, manzil text);
  create table t2_tr_mashina(id bigint primary key);
  create table t2_tr_reys(id bigint primary key);
  create table t2_document_registry(id bigint primary key);
  create table t2_buyurtma(id bigint primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, obyekt_id bigint, shart jsonb not null default '{}');
  create table t2_erp_taminot(id bigint primary key, kompaniya_id bigint, obyekt_id bigint);
  create table t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create function t2_outbox_yoz(k bigint, m text, j text, e bigint, p jsonb, a bigint, o uuid, x bigint, y bigint, z bigint[], f bigint[]) returns void language sql as $$select$$;
  create function t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql as $$select exists(select 1 from t2_azolik where kompaniya_id = k and foydalanuvchi_id = a)$$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$ begin
    if not t2_permission_allowed_v2(k, a, p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns void language plpgsql as $$ begin
    if not t2_permission_allowed_v2(k, a, '') then raise exception 'AZO_EMAS' using errcode = '42501'; end if; end $$;
  create function _t2_boshqaruv_tekshir(a bigint) returns bigint language plpgsql as $$ begin return a; end $$;
  insert into t2_kompaniya values (1, 'Bog‘ Qurilish', '300000001', '+998900000001', '20208000', 'tasdiqlangan'), (3, 'Yangi Firma', null, null, null, 'tasdiqlanmagan');
  insert into t2_foydalanuvchi(id, ism) select g, 'U' || g from generate_series(1, 31) g;
  insert into t2_azolik(kompaniya_id, foydalanuvchi_id) values (1, 1), (1, 16), (3, 31);
`);
for (const f of ['20261201000000_t2_yuk_birjasi_v1.sql', '20261216400000_t2_logistika_yuk_p1_v1.sql', '20261216410000_t2_logistika_yuk_p2_v1.sql']) {
  for (const s of faylIboralari(f)) await db.exec(s);
}
const NAVBAT = '20270212013300_t2_yuk_taksi_navbat_v1.sql';
for (const [fn, n] of [['_t2_yb_joy_param_v1', 2], ['t2_yb_p2_sozlama_saqla_v1', 3]]) await db.exec(songiTarif(fn, n, { gacha: NAVBAT }).sql);
for (const f of [NAVBAT, nom + '.sql']) for (const s of faylIboralari(f)) await db.exec(s);

// 11, 12 — begona yakka haydovchilar (kompaniyasiz); 16 — yuk egasi kompaniyasining a'zosi; 20 — profili yo'q odam
for (const [u, t] of [[11, 20], [12, 20], [16, 20]]) {
  const r = await rpc('t2_yb_tashuvchi_saqla_v1', u, op(), J({ ism: 'H' + u, davlat_raqami: '01A' + u + 'AA', turi: 'samosval', yuk_t: t }));
  eq(r.daraja, 1, 'sig‘im kiritilsa daraja 1: haydovchi yuk ola oladi');
}
// Eski tuzoq: sig'imsiz mashina -> daraja 0 -> taklif berib bo'lmaydi (yangi shakl sig'imni majburiy so'raydi)
eq((await rpc('t2_yb_tashuvchi_saqla_v1', 13, op(), J({ ism: 'H13', davlat_raqami: '01A13AA' }))).daraja, 0, 'sig‘imsiz — daraja 0');
const yuk = async (k, a, extra = {}) => {
  const s = await rpc('t2_yb_yuk_saqla_v1', k, a, op(), J({ nom: 'Qum', a_nom: 'Karyer', a_lat: 40, a_lng: 65, b_nom: 'Bog', b_lat: 40.3, b_lng: 65.3, tonna: 8, sana_dan: '2099-01-01', ...extra }));
  await rpc('t2_yb_p1_yuk_qosh_v1', k, a, op(), J({ yuk_id: s.id, narx_rejim: 'taklif' }));
  const e = await rpc('t2_yb_yuk_elon_v1', k, a, op(), J({ id: s.id, versiya: (await q('select versiya from t2_yb_yuk where id=$1', [s.id]))[0].versiya }));
  assert.ok(e.ok, J(e)); return Number(s.id);
};
const taklif = async (u, y, narx) => { const r = await rpc('t2_yb_p2_qabul_v1', u, op(), J({ yuk_id: y, harakat: 'taklif', narx_qqs_siz: narx })); assert.ok(r.ok, J(r)); return Number(r.taklif_id); };
const javob = async (y, tid, harakat, narx) => rpc('t2_yb_yuk_javob_v1', 1, 1, op(), J({ yuk_id: y, taklif_id: tid, harakat, narx_qqs_siz: narx }));
const natija = async (u, y) => (await rpc('t2_yb_p5_takliflarim_v1', u)).takliflar.find((x) => Number(x.yuk_id) === y);
const rad = async (p, m) => { await assert.rejects(p, /PERMISSION_DENIED/, m); checks++; };

const y1 = await yuk(1, 1), y3 = await yuk(3, 31);
eq((await rpc('t2_yb_p2_qabul_v1', 13, op(), J({ yuk_id: y1, harakat: 'taklif', narx_qqs_siz: 5 }))).code, 'DARAJA_YETARLI_EMAS', 'sig‘imsiz haydovchi to‘xtaydi');

// 1) Yuk egasi: nom, STIR holati; rekvizit chiqmaydi
let e = await rpc('t2_yb_p5_yuk_egalari_v1', 11, J({ yuk_ids: [y1, y3, 'x', 999] }));
eq(e.egalar.map((x) => [Number(x.yuk_id), x.nom, x.stir_tasdiqlangan]), [[y1, 'Bog‘ Qurilish', true], [y3, 'Yangi Firma', false]], 'nom va tasdiq');
eq(Object.keys(e.egalar[0]).sort(), ['nom', 'reyting', 'reyting_soni', 'stir_tasdiqlangan', 'yakunlangan', 'yuk_id'], 'telefon, STIR raqami, hisob raqam YO‘Q');
eq(e.egalar[0].reyting, null, 'baho yo‘q — null, 0 emas');
eq((await rpc('t2_yb_p5_yuk_egalari_v1', 20, J({ yuk_ids: [y1] }))).code, 'YB_TASHUVCHI_YOQ', 'profilsiz odamga berilmaydi');
eq((await rpc('t2_yb_p5_yuk_egalari_v1', 11, J({}))).code, 'ROYXAT_NOTOGRI');
await rad(rpc('t2_yb_p5_yuk_egalari_v1', 999, J({ yuk_ids: [y1] })), 'noma‘lum aktor');
// Qoralama (e'lon qilinmagan) yuk egasi ko'rinmaydi
const qor = Number((await rpc('t2_yb_yuk_saqla_v1', 3, 31, op(), J({ nom: 'Yashirin', a_nom: 'A', b_nom: 'B', tonna: 1 }))).id);
eq((await rpc('t2_yb_p5_yuk_egalari_v1', 11, J({ yuk_ids: [qor] }))).egalar, [], 'qoralama yopiq');
// Navbat boshqa haydovchida — nomi ham ko'rinmaydi; navbat unga kelgan bo'lsa ko'rinadi
await db.query(`insert into t2_yb_navbat(yuk_id, holat) values ($1, 'faol')`, [y3]);
eq((await rpc('t2_yb_p5_yuk_egalari_v1', 11, J({ yuk_ids: [y3] }))).egalar, [], 'navbatdagi yuk begonaga yopiq');
await db.query(`delete from t2_yb_navbat where yuk_id = $1`, [y3]);

// 2) Taklif holati va qarshi narx
const t11 = await taklif(11, y1, 700000), t12 = await taklif(12, y1, 900000);
eq((await natija(11, y1)).natija, 'kutilmoqda');
eq((await rpc('t2_yb_p5_takliflarim_v1', 11)).takliflar.length, 1, 'faqat o‘z takliflari');
ok((await javob(y1, t11, 'qarshi', 600000)).ok, 'qarshi');
let n = await natija(11, y1);
eq([n.natija, Number(n.narx_qqs_siz), Number(n.mening_narxim)], ['qarshi', 600000, 700000], 'qarshi narx va o‘z narxi');
// begona haydovchi boshqaning taklifini qabul qila olmaydi / qaytara olmaydi
for (const h of ['qabul', 'qaytar']) eq((await rpc('t2_yb_p5_taklif_javob_v1', 12, op(), J({ taklif_id: n.id, yuk_id: y1, harakat: h }))).code, 'TAKLIF_TOPILMADI', 'begona taklif ' + h);
for (const h of ['bron', 'taklif', null]) eq((await rpc('t2_yb_p5_taklif_javob_v1', 11, op(), J({ taklif_id: n.id, harakat: h, narx_qqs_siz: 1 }))).code, 'HARAKAT_NOTOGRI', 'chetlab o‘tish yopiq');
await rad(rpc('t2_yb_p5_taklif_javob_v1', 999, op(), J({ taklif_id: n.id, harakat: 'qabul' })), 'noma‘lum aktor');
// o'z taklifini (kimdan=tashuvchi) o'zi "qabul" qila olmaydi
eq((await rpc('t2_yb_p5_taklif_javob_v1', 12, op(), J({ taklif_id: t12, harakat: 'qabul' }))).code, 'TAKLIF_TOPILMADI', 'o‘z narxini o‘zi tasdiqlay olmaydi');
// navbat boshqada bo'lsa qabul o'tmaydi
await db.query(`insert into t2_yb_navbat(yuk_id, holat) values ($1, 'faol')`, [y1]);
await db.query(`insert into t2_yb_navbat_taklif(yuk_id, tashuvchi_id, tartib, holat, muddat) select $1, id, 1, 'yuborildi', now() + interval '1 minute' from t2_yb_tashuvchi where foydalanuvchi_id = 12`, [y1]);
eq((await rpc('t2_yb_p5_taklif_javob_v1', 11, op(), J({ taklif_id: n.id, harakat: 'qabul' }))).code, 'NAVBAT_BOSHQADA');
await db.query(`delete from t2_yb_navbat_taklif where yuk_id = $1`, [y1]); await db.query(`delete from t2_yb_navbat where yuk_id = $1`, [y1]);
const o1 = op();
const b = await rpc('t2_yb_p5_taklif_javob_v1', 11, o1, J({ taklif_id: n.id, harakat: 'qabul' }));
ok(b.ok && b.bron_id, 'qarshi narx qabul: reys ochildi ' + J(b));
eq((await rpc('t2_yb_p5_taklif_javob_v1', 11, o1, J({ taklif_id: n.id, harakat: 'qabul' }))).bron_id, b.bron_id, 'takror bosish ikkinchi reys ochmaydi');
eq((await q('select narx_qqs_siz::numeric::int s from t2_yb_bron where yuk_id=$1', [y1])).map((x) => x.s), [600000], 'reys narxi — kelishilgan narx');
eq((await natija(11, y1)).natija, 'qabul'); eq((await natija(12, y1)).natija, 'boshqasi', 'yutqazgan haydovchiga sababi aytiladi');
// bekor (yuklashgacha) -> yuk qayta e'londa, holat 'reys_bekor'
ok((await rpc('t2_yb_bron_bekor_v1', 11, op(), J({ bron_id: b.bron_id, sabab: 'Mashina buzildi' }))).ok, 'bekor');
eq((await natija(11, y1)).natija, 'reys_bekor');
// rad, qaytarish, yuk bekor
const y2 = await yuk(1, 1); const t2 = await taklif(11, y2, 10);
ok((await javob(y2, t2, 'rad')).ok); eq((await natija(11, y2)).natija, 'rad');
const t3 = await taklif(11, y2, 20);
ok((await rpc('t2_yb_p5_taklif_javob_v1', 11, op(), J({ taklif_id: t3, harakat: 'qaytar' }))).ok); eq((await natija(11, y2)).natija, 'qaytarildi');
await taklif(12, y2, 30); await db.query(`update t2_yb_yuk set holat='bekor' where id=$1`, [y2]); eq((await natija(12, y2)).natija, 'yuk_bekor');
eq((await rpc('t2_yb_p5_takliflarim_v1', 20)).takliflar, [], 'profilsiz — bo‘sh');
await rad(rpc('t2_yb_p5_takliflarim_v1', 999), 'noma‘lum aktor');
// yuk egasi kompaniyasining a'zosi qarshi narxni o'zi qabul qilolmaydi (P2 qoidasi bu yo'lda ham)
const y4 = await yuk(1, 1);
const oz = (await q(`insert into t2_yb_taklif(yuk_id, tashuvchi_id, mashina_id, kimdan, narx_qqs_siz) select $1, t.id, m.id, 'ega', 5 from t2_yb_tashuvchi t join t2_yb_mashina m on m.tashuvchi_id=t.id where t.foydalanuvchi_id=16 returning id`, [y4]))[0].id;
eq((await rpc('t2_yb_p5_taklif_javob_v1', 16, op(), J({ taklif_id: Number(oz), harakat: 'qabul' }))).code, 'OZ_YUKI');

// ───────── 3) Ikki tomonlama baho ─────────
// Moderator: haqiqiy bazada faqat QURAI superadmini; bu yerda 30-foydalanuvchi.
await db.exec("create or replace function _t2_boshqaruv_tekshir(a bigint) returns bigint language plpgsql as $f$ begin if a <> 30 then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; return a; end $f$");
const reys = async (u, k = 1, a = 1) => { const y = await yuk(k, a); const t = await taklif(u, y, 100); const r = await rpc('t2_yb_yuk_javob_v1', k, a, op(), J({ yuk_id: y, taklif_id: t, harakat: 'qabul' })); assert.ok(r.ok, J(r)); return { y, b: Number(r.bron_id) }; };
const tugat = (b, kun = 0) => db.query("update t2_yb_bron set holat='yetkazildi', yetkazildi_vaqt = now() - make_interval(days => $2) where id=$1", [b, kun]);
const baho = (u, b, ball, sabablar, extra = {}) => rpc('t2_yb_p5_baho_ber_v1', u, op(), J({ bron_id: b, ball, sabablar, ...extra }));
const ort = async (u) => (await q('select reyting_ortacha::float o, reyting_soni s from t2_yb_tashuvchi where foydalanuvchi_id=$1', [u]))[0];
const egaBaho = async (y) => (await rpc('t2_yb_p5_yuk_egalari_v1', 11, J({ yuk_ids: [y] }))).egalar[0];
const bol = (u) => rpc('t2_yb_p5_baho_ol_v1', u);
const r1 = await reys(11);
eq((await baho(1, r1.b, 5)).code, 'HOLAT', 'tugamagan reys baholanmaydi');
eq((await bol(1)).kutilmoqda.length, 1, 'faqat haydovchi bekor qilgan avvalgi reys');
await tugat(r1.b);
for (const u of [12, 31, 20]) eq((await baho(u, r1.b, 5)).code, 'BRON_TOPILMADI', 'begona baholay olmaydi ' + u);
await rad(baho(999, r1.b, 5), 'noma‘lum aktor');
for (const x of [0, 6, 4.5, null]) eq((await baho(1, r1.b, x)).code, 'BALL_NOTOGRI', 'ball ' + x);
eq((await baho(1, r1.b, 3)).code, 'SABAB_KERAK', 'past bahoga sabab shart');
eq((await baho(1, r1.b, 2, 'uydirma')).code, 'SABAB_NOTOGRI');
eq((await baho(1, r1.b, 2, 'tolov_kechikdi')).code, 'SABAB_NOTOGRI', 'haydovchining sababi yuk egasiga to‘g‘ri kelmaydi');
ok((await baho(1, r1.b, 2, 'kech_keldi,muomala')).ok);
eq((await ort(11)), { o: null, s: 0 }, 'bir tomon baholadi — reytingda ko‘rinmaydi');
const k11 = (await bol(11));
eq(k11.kutilmoqda.find((z) => Number(z.bron_id) === r1.b).berilgan, null, 'haydovchi: unga ham baholash taklif qilinadi');
eq([k11.mening.ortacha, Number(k11.mening.baholar)], [null, 0], 'yopiq baho o‘z kartasida ham yo‘q');
ok(!J(k11).includes('kech_keldi'), 'yopiq sabab chiqmaydi');
eq((await q("select meta from t2_yb_hodisa where bron_id=$1 and tur='baho'", [r1.b]))[0].meta, { tomon: 'ega' }, 'jurnalda yulduz soni yo‘q');
eq((await baho(1, r1.b, 5)).code, 'BAHO_BERILGAN', 'reysga bitta baho');
eq((await bol(1)).kutilmoqda.find((z) => Number(z.bron_id) === r1.b).berilgan, { ball: 2, sabablar: ['kech_keldi', 'muomala'] }, '1 soat ichida o‘zgartirish mumkin');
ok((await baho(1, r1.b, 4, '', { tahrir: true })).ok, 'tahrir');
ok((await baho(11, r1.b, 5, 'tez_yukladi')).ok, 'haydovchi yuk egasini baholadi');
eq(await ort(11), { o: 4, s: 1 }, 'ikkalasi baholagach ochiladi');
eq((await baho(1, r1.b, 1, 'muomala', { tahrir: true })).code, 'BAHO_QOTGAN', 'ochilgach qasos bilan o‘zgartirib bo‘lmaydi');
eq((await baho(11, r1.b, 1, 'muomala', { tahrir: true })).code, 'BAHO_QOTGAN');
const ey = await yuk(1, 1);
eq(Number((await egaBaho(ey)).reyting), 5, 'yuk egasining bahosi yangi haydovchiga ko‘rinadi');
const g1 = (await q("select kimga_id::int k, kimga_kompaniya_id::int c from t2_yb_baho where bron_id=$1 order by kimdan_turi", [r1.b]));
eq(g1, [{ k: 11, c: null }, { k: 1, c: 1 }], 'baho odamning hisobiga bog‘langan');
// 1 soatdan keyin tahrir yo'q
const r2 = await reys(11); await tugat(r2.b);
ok((await baho(11, r2.b, 3, 'uzoq_kutdirdi')).ok);
await db.query("update t2_yb_baho set yaratildi = now() - interval '61 minutes' where bron_id=$1", [r2.b]);
eq((await baho(11, r2.b, 5, '', { tahrir: true })).code, 'BAHO_QOTGAN', '1 soatdan keyin o‘zgarmaydi');
eq(Number((await egaBaho(ey)).reyting), 5, 'javobsiz baho hali yopiq');
// 14 kun: muddat o'tdi — ochiladi, kech baho qabul qilinmaydi
await db.query("update t2_yb_bron set yetkazildi_vaqt = now() - interval '15 days' where id=$1", [r2.b]);
await db.query("update t2_yb_baho set ochilish_vaqt = now() - interval '1 day' where bron_id=$1", [r2.b]);
eq(Number((await egaBaho(ey)).reyting), 4, 'muddat o‘tgach ochiladi (5 va 3)');
eq((await baho(1, r2.b, 1, 'muomala')).code, 'BAHO_MUDDATI', 'kechikkan qasos bahosi yo‘q');
// muddat bilan ochilgan ega bahosi kunlik ishdan keyin haydovchi reytingiga kiradi
const r3 = await reys(11); await tugat(r3.b, 1); ok((await baho(1, r3.b, 2, 'kech_keldi')).ok);
eq((await ort(11)).s, 1); await db.query("update t2_yb_baho set ochilish_vaqt = now() - interval '1 hour' where bron_id=$1", [r3.b]);
ok((await rpc('t2_yb_muddat_v1')).ok); eq(await ort(11), { o: 3, s: 2 }, 'kunlik ish ochilgan bahoni qo‘shadi');
// sabablar 3 ta bahodan keyin, jamlangan
eq((await bol(11)).mening.sabablar, [], '2 ta bahoda sabab ko‘rsatilmaydi');
const r4 = await reys(11); await tugat(r4.b); ok((await baho(1, r4.b, 2, 'kech_keldi')).ok); ok((await baho(11, r4.b, 5)).ok);
const m11 = (await bol(11)).mening;
eq([m11.sabablar, Number(m11.baholar), Number(m11.reyslar)], [[{ kalit: 'kech_keldi', soni: 2 }], 3, 4], 'jamlangan sabab, reyslar soni'); // r1..r4
ok(!/kimdan|narx|summa|bron_id/.test(J(m11)), 'kim yozgani va summa yo‘q');
eq((await bol(1)).kompaniyalar[0].nom, 'Bog‘ Qurilish'); eq((await bol(31)).kompaniyalar, [], 'begona kompaniya bahosi ko‘rinmaydi');
eq((await bol(20)).kutilmoqda, []); eq((await bol(20)).mening, null); await rad(bol(999), 'noma‘lum aktor');
// bekor qilingan reys: faqat bekor qilmagan tomon
const r5 = await reys(12); ok((await rpc('t2_yb_bron_bekor_v1', 12, op(), J({ bron_id: r5.b, sabab: 'Mashina buzildi' }))).ok);
eq((await baho(12, r5.b, 1, 'muomala')).code, 'BAHO_AYBDOR', 'bekor qilgan tomon baholamaydi');
ok(!(await bol(12)).kutilmoqda.some((z) => Number(z.bron_id) === r5.b));
ok((await baho(1, r5.b, 1, 'shartni_buzdi')).ok, 'zarar ko‘rgan tomon baholaydi'); eq((await ort(12)).s, 0, 'tahrir oynasi tugaguncha yopiq');
const r6 = await reys(12); ok((await rpc('t2_yb_yuk_bekor_v1', 1, 1, op(), J({ yuk_id: r6.y, sabab: 'Kerak emas' }))).ok);
eq((await baho(1, r6.b, 1, 'muomala')).code, 'BAHO_AYBDOR'); ok((await baho(12, r6.b, 2, 'yuk_boshqacha')).ok);
// o'z kompaniyasi: a'zo haydovchi (16) o'z kompaniyasi yukini tashigan bo'lsa baho yo'q
const r7 = await reys(12); await tugat(r7.b);
await db.query('update t2_yb_bron set tashuvchi_id=(select id from t2_yb_tashuvchi where foydalanuvchi_id=16) where id=$1', [r7.b]);
for (const u of [1, 16]) eq((await baho(u, r7.b, 5)).code, 'OZ_BAHO', 'o‘z-o‘zini baholash ' + u);
eq((await rpc('t2_yb_yuk_baho_v1', 1, 1, op(), J({ bron_id: r7.b, ball: 5 }))).code, 'OZ_BAHO', 'eski yo‘l ham yopiq');
ok(!(await bol(1)).kutilmoqda.some((z) => Number(z.bron_id) === r7.b));
// eski RPC lar ham shu qoidalardan o'tadi
const r8 = await reys(12); await tugat(r8.b);
eq((await rpc('t2_yb_yuk_baho_v1', 1, 1, op(), J({ bron_id: r8.b, ball: 2 }))).code, 'SABAB_KERAK');
ok((await rpc('t2_yb_yuk_baho_v1', 1, 1, op(), J({ bron_id: r8.b, ball: 1, izoh: 'Kech keldi' }))).ok, 'eski ilova: izoh sabab o‘rnida');
ok((await rpc('t2_yb_tashuvchi_baho_v1', 12, op(), J({ bron_id: r8.b, ball: 5 }))).ok); eq(await ort(12), { o: 1, s: 1 });
const kart = (await rpc('t2_yb_ol_v1', 1, 1, 'yuk', J({ id: r8.y }))).baho;
eq(kart.map((z) => z.kimdan_turi), ['ega'], 'yuk kartasida haydovchining bahosi (yulduz, izoh) chiqmaydi');
// takror bosish
const r9 = await reys(12); await tugat(r9.b); const oo = op();
for (let i = 0; i < 2; i++) ok((await rpc('t2_yb_p5_baho_ber_v1', 1, oo, J({ bron_id: r9.b, ball: 5 }))).ok, 'takror bosish xavfsiz');
// moderator
const past = Number((await q("select id from t2_yb_baho where bron_id=$1 and kimdan_turi='ega'", [r8.b]))[0].id);
for (const u of [1, 11, 12]) { await rad(rpc('t2_yb_p5_baho_nazorat_v1', u), 'ro‘yxat faqat moderatorga'); await rad(rpc('t2_yb_p5_baho_bekor_v1', u, op(), J({ baho_id: past, sabab: 'yoqmadi' })), 'bekor faqat moderatorda'); }
ok((await rpc('t2_yb_p5_baho_nazorat_v1', 30)).baholar.some((z) => Number(z.id) === past));
eq((await rpc('t2_yb_p5_baho_bekor_v1', 30, op(), J({ baho_id: past }))).code, 'SABAB_KERAK');
ok((await rpc('t2_yb_p5_baho_bekor_v1', 30, op(), J({ baho_id: past, sabab: 'Soxta baho, dalil bor' }))).ok);
eq(await ort(12), { o: null, s: 0 }, 'bekor qilingan baho reytingdan chiqdi');
eq((await q('select bekor_kim::int k, bekor_sabab s, ball from t2_yb_baho where id=$1', [past]))[0], { k: 30, s: 'Soxta baho, dalil bor', ball: 1 }, 'baho o‘chirilmaydi, izi qoladi');
eq((await rpc('t2_yb_p5_baho_bekor_v1', 30, op(), J({ baho_id: past, sabab: 'Yana bir marta' }))).code, 'BAHO_TOPILMADI');

const acc = await q(acceptance);
ok(acc.length >= 4 && acc.every((x) => x.ok === true), 'acceptance ' + J(acc));
await db.exec(rollback);
eq((await q(`select count(*)::int n from pg_proc where proname like 't2\\_yb\\_p5\\_%'`))[0].n, 0, 'rollback toza');
eq((await q("select count(*)::int n from pg_proc where proname in ('_t2_yb_baho_ochiqmi','_t2_yb_reyting_hisobla','_t2_yb_baho_tomon','_t2_yb_sabab_jami')"))[0].n, 0, 'yordamchilar ham olindi');
const r10 = await reys(12); await tugat(r10.b); ok((await rpc('t2_yb_yuk_baho_v1', 1, 1, op(), J({ bron_id: r10.b, ball: 2 }))).ok, 'rollbackdan keyin eski baho ishlaydi'); ok((await rpc('t2_yb_muddat_v1')).ok);
await db.exec(sql); await db.exec(sql);
ok((await q(acceptance)).every((x) => x.ok === true), 'qayta qo‘llash');
console.log(`haydovchi-yuk-topish-pglite: ${checks} tekshiruv OK`);
