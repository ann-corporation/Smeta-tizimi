// 20270304180000 — ekspertiza raundi: topshirildi → izohlar → javob → tuzatilgan varaq → qayta topshirish → xulosa; muddat va SIZISH testlari.
// HAQIQIY funksiyalar bilan (hujjat zanjiri, murojaat, chizma revizyasi, obyekt ruxsati); sintetik baza, prodga tegmaydi. Audit FK bilan.
// Ishga tushirish: PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/ekspertiza-raundi-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif, jadvalDDL, iboralar, oqi } from './lib/migratsiya-yuklash.mjs';
import { auditFkSql } from './lib/audit-fk.mjs';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const NOM = '20270304180000_t2_ekspertiza_raundi_v1';
const G = { gacha: NOM };
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const V = async (s, p = []) => Object.values((await q(s, p))[0])[0];
const call = (fn, ...a) => V(`select public.${fn}(${a.map((_, i) => '$' + (i + 1)).join(',')})`, a);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ok ' + m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint primary key, login text, ism text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint primary key, nom text, kod text, faol boolean not null default true, inn text, telefon text, turi text not null default 'tashkilot');
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text not null, holat text not null default 'faol', ruxsat_versiya bigint not null default 0);
  create table public.t2_azolik_ruxsat_qoshimcha(azolik_id bigint, ruxsat text, berilgan boolean not null default true);
  create table public.t2_obuna(id bigint generated always as identity primary key, kompaniya_id bigint, tarif_kod text, boshlandi date, tugaydi date, kim text);
  create table public.t2_loyiha(id bigint primary key, kompaniya_id bigint, nom text, holat text default 'faol');
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, loyiha_id bigint, holat text default 'faol');
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, raqam text, nom text, holat text default 'faol', loyiha_id bigint);
  create table public.t2_shartnoma_bog(id bigserial primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_obyekt_foydalanuvchi_ruxsat(id bigserial primary key, obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint not null, nom text, tomon_kompaniya_id bigint, versiya integer not null default 1);
  create table public.t2_document_registry(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, document_type text, original_filename text, mime_type text, size_bytes bigint,
    sha256 text, revision_seq int, canonical_storage_status text, status text, finalized_at timestamptz, r2_key text, blob_key text);
  create table public.t2_aosr(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, holat text, ish_nomi text, raqam text, tur text, sana date, boshlanish_sana date, tugash_sana date, loyiha_hujjati text);
  create table public.t2_qator(id bigint primary key, obyekt_id bigint, tartib int, kod text, nom text, birlik text, tur text, kat text, versiya_holat text default 'faol');
  create table public.t2_tekshiruv(id bigint primary key);
  create table public.t2_forma3(id bigint primary key, kompaniya_id bigint);
  create table public.t2_forma3_akt(forma3_id bigint, akt_id bigint);
  create table public.t2_akt(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, tur text, raqam text, oy date, sana date, hujjat_jami numeric, holat text, lifecycle_status text, shartnoma_id bigint, forma3_id bigint, versiya int default 1);
  create table public.t2_akt_qator(id bigserial primary key, akt_id bigint, qator_id bigint, hajm numeric, narx numeric, summa numeric, certified_quantity numeric, certified_unit_price numeric, certified_amount numeric, narx_manba text);
  ${auditFkSql()}
  create function public._t2_stir_tekshir_v1(a bigint, b text, c numeric) returns jsonb language sql as $$ select null::jsonb $$;
  create function public._t2_tomon_aosr_xesh(a bigint) returns text language sql stable as $$ select 'aosr-' || a $$;
  create table public.t2_aosr_bog(aosr_id bigint); create table public.t2_lab_protokol(id bigint primary key, holat text, raqam text, sana date, sinov_turi text, natija text); create table public.t2_lab_protokol_bog(aosr_id bigint, protokol_id bigint);
`);
const jadval = async (...nomlar) => { for (const j of nomlar) for (const d of jadvalDDL(j, G)) { try { await db.exec(d.sql); } catch (e) { if (!/already exists/.test(e.message)) throw new Error(`${j} (${d.fayl}): ${e.message}`); } } };
const f = async (nom, k) => { const t = songiTarif(nom, k, G); try { await db.exec(t.sql); } catch (e) { throw new Error(`${nom} (${t.fayl}): ${e.message}`); } };
await jadval('t2_onboarding_command_log', 't2_shartnoma_tomon', 't2_outbox', 't2_outbox_kursor', 't2_bildirishnoma', 't2_outbox_mavzu_ruxsat', 't2_yonalish', 't2_tomon_resurs', 't2_tomon_aloqa', 't2_tomon_grant', 't2_tomon_taqdim', 't2_tomon_murojaat_turi', 't2_tomon_murojaat', 't2_tomon_hodisa');
const T1 = '20261106200000_t2_tomon_aloqa_v1.sql';
for (const s of iboralar(T1)) if (/^create (unique )?index/i.test(s) || /^insert into public\.t2_tomon_resurs/i.test(s)) await db.exec(s);
for (const [nom, k] of [['t2_permission_catalog_v2', 0], ['t2_role_permissions_v2', 1], ['t2_platforma_superadmin', 1], ['t2_azolik_permissions_v2', 1], ['t2_permission_allowed_v2', 3], ['t2_require_permission_v2', 3],
  ['t2_actor_kompaniya_azo_tekshir', 2], ['_t2_obyekt_doira_ok', 3], ['_t2_tomon_rol_ok', 2], ['_t2_tomon_azo', 3], ['_t2_tomon_hodisa_yoz', 7], ['_t2_tomon_qarshi', 2], ['t2_outbox_yoz', 11], ['_t2_tomon_hodisa_outbox', 0],
  ['_t2_tomon_hodisa_ozgarmas', 0], ['_t2_tomon_f2_xesh', 1], ['t2_tomon_taqdim_yarat_v1', 7], ['t2_tomon_taqdimlar_v1', 6], ['t2_tomon_taqdim_tafsilot_v1', 3],
  ['t2_outbox_ishlov_v1', 2]]) await f(nom, k);
await db.exec(`
  create trigger t2_tomon_hodisa_ozgarmas before update or delete on public.t2_tomon_hodisa for each row execute function public._t2_tomon_hodisa_ozgarmas();
  create trigger t2_tomon_hodisa_outbox_trg after insert on public.t2_tomon_hodisa for each row execute function public._t2_tomon_hodisa_outbox();`);
await db.exec(oqi('20261214200000_t2_loyihachi_chizma_v1.sql'));


await jadval('t2_tomon_vakolat');
for (const [nom, k] of [['_t2_tomon_ruxsat_togri', 5], ['t2_tomon_ruxsat_bor', 5], ['t2_tomon_murojaat_yarat_v1', 11]]) await f(nom, k);
await db.exec(`create table if not exists public.t2_hm_fayl(id bigint primary key, kompaniya_id bigint, nom text, savatda timestamptz)`);
for (const s of iboralar('20261106240000_t2_tomon_murojaat_v1.sql')) if (/^(insert into public\.t2_tomon_murojaat_turi|alter table public\.t2_tomon_hodisa )/i.test(s)) await db.exec(s);
await db.exec(oqi('20261127000000_t2_hujjat_aylanish_v1.sql'));
await db.exec(oqi('20270212004980_t2_obyekt_ruxsat_v1.sql'));

const tarif = async () => q(`select p.oid::regprocedure::text as imzo, md5(replace(pg_get_functiondef(p.oid), chr(13), '')) as xesh from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.prokind='f' order by 1`);
const oldin = await tarif();
const qosh = (tur) => readFileSync(new URL(`../migrations/${NOM}.${tur}.sql`, import.meta.url), 'utf8');
const mig = oqi(NOM + '.sql');
await db.exec(mig); await db.exec(mig);
ok(true, "migratsiya qo'llandi va takror qo'llash xavfsiz");
const keyin = new Map((await tarif()).map((x) => [x.imzo, x.xesh]));
ok(oldin.every((x) => keyin.get(x.imzo) === x.xesh), "mavjud birorta funksiya qayta ta'riflanmagan");
await db.exec(qosh('rollback'));
assert.deepEqual(await tarif(), oldin); ok(true, 'qaytarish: funksiyalar aynan avvalgi holatda');
await db.exec(qosh('rollback')); ok(true, 'takror qaytarish xavfsiz');
await db.exec(mig);
ok((await q(qosh('acceptance'))).every((x) => Object.values(x).every((v) => v === true)), 'qabul tekshiruvi (acceptance)');

// ───── Fixture: L loyihachi(1), B buyurtmachi(2, obyekt egasi), E ekspertiza(5), X begona(9) ─────
await db.exec(`
  insert into t2_foydalanuvchi(id, login, ism) values (11,'l','Loyihachi Sinov'),(12,'lk','Kuzatuvchi Sinov'),(21,'b','Direktor Sinov'),(22,'bs','Smetachi Sinov'),(51,'e','Ekspert Sinov'),(91,'x','Begona');
  insert into t2_kompaniya(id, nom) values (1,'Sinov Loyiha'),(2,'Sinov Buyurtmachi'),(5,'Sinov Ekspertiza'),(9,'Begona MChJ');
  insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values (11,1,'loyihachi'),(12,1,'kuzatuvchi'),(21,2,'boss'),(22,2,'loyihachi'),(51,5,'boss'),(91,9,'boss');
  insert into t2_obyekt(id, nom, kompaniya_id) values (700,'Sinov obyekti',2),(701,'Ikkinchi obyekt',2),(900,'Begona obyekt',9);
  insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id) values (701,22);
`);
const aloqa = async (kim, rol, oluvchi, qabulRol, kimActor) => Number(await V(`insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id)
  values ($1, $2, $3, $4, 'faol', $5) returning id`, [kim, oluvchi, rol, qabulRol, kimActor]));
const BL = await aloqa(2, 'buyurtmachi', 1, 'loyihachi', 21);
await aloqa(2, 'buyurtmachi', 5, 'ekspertiza', 21).catch(async () => aloqa(2, 'buyurtmachi', 5, 'boshqa', 21));
const LE = await aloqa(1, 'loyihachi', 5, 'ekspertiza', 11);
const op = () => randomUUID();
const bugun = await V(`select (now() at time zone 'Asia/Tashkent')::date::text`);
const kun = async (k) => V(`select ((now() at time zone 'Asia/Tashkent')::date + ${k})::text`);
const saqla = (actor, komp, id, yuk, o = op()) => call('t2_hujjat_ekspertiza_saqla_v1', actor, komp, id, yuk, o);
const taf = (actor, komp, id) => call('t2_hujjat_ekspertiza_tafsilot_v1', actor, komp, id);
const amal = async (actor, komp, id, a, yuk = {}) => call('t2_hujjat_ekspertiza_amal_v1', actor, komp, id, a, { versiya: (await taf(actor, komp, id)).ekspertiza.versiya, ...yuk });
const izohAmal = async (actor, komp, id, a, yuk, o = op()) => {
  const v = yuk.izoh_id ? (await taf(actor, komp, id)).izohlar.find((x) => x.id === yuk.izoh_id)?.versiya : undefined;
  return call('t2_hujjat_ekspertiza_izoh_v1', actor, komp, id, a, { versiya: v, ...yuk }, o);
};
const rad = async (pr, re) => { try { await pr; } catch (e) { assert.match(`${e.stderr ?? ''} ${e.message}`, re); return true; } return false; };
const YOZ = { obyekt_id: 700, nom: 'Maktab loyihasi', bosqich: 'PD', tashkilot: 'Davlat ekspertizasi (sinov)' };

// ───── 1. Ruxsat va yaratish ─────
ok(await rad(saqla(91, 2, null, YOZ), /a'zosi emas/), 'begona kompaniya yoza olmaydi');
ok(await rad(saqla(12, 1, null, YOZ), /HUJJAT_ROL_YETARLI_EMAS/), 'kuzatuvchi yoza olmaydi');
ok(await rad(saqla(11, 1, null, YOZ), /ochilmagan/), 'loyihachi: obyekt egasi ochmagan obyektga yozilmaydi');
ok(await rad(saqla(22, 2, null, YOZ), /biriktirilmagan/), "o'z kompaniyasida ham biriktirilmagan obyektga yozilmaydi");
ok((await saqla(21, 2, null, { ...YOZ, obyekt_id: 12345 })).code === 'OBYEKT', "yo'q obyekt");
ok((await saqla(21, 2, null, { ...YOZ, tashkilot: '' })).code === 'TASHKILOT', 'tashkilot majburiy');
ok((await saqla(21, 2, null, { ...YOZ, tashkilot_kompaniya_id: 9 })).code === 'ALOQA_YOQ', "aloqasiz kompaniya ekspertiza bo'lmaydi");
ok((await saqla(21, 2, null, { ...YOZ, tashkilot_kompaniya_id: 2 })).code === 'OZIGA', "o'zini ekspertiza qilib bo'lmaydi");
ok((await saqla(21, 2, null, { ...YOZ, masul_id: 91 })).code === 'MASUL_BEGONA', "mas'ul begona bo'lmaydi");
const o1 = op();
const E1 = (await saqla(21, 2, null, { ...YOZ, reja_sana: await kun(1) }, o1)).id;
ok((await saqla(21, 2, null, YOZ, o1)).id === E1 && (await saqla(21, 2, null, YOZ, o1)).takror === true, 'takror bosish ikkinchi yozuv ochmaydi');
let t = await taf(21, 2, E1);
ok(t.ekspertiza.holat === 'tayyorlanmoqda' && t.ekspertiza.raund === 0 && t.ekspertiza.muddat === await kun(1) && !t.ekspertiza.kechikkan, 'boshida: tayyorlanmoqda, muddat — reja sanasi');
ok((await taf(91, 9, E1)).code === 'TOPILMADI' && await rad(taf(22, 2, E1), /biriktirilmagan/), "begona kompaniya ko'rmaydi, biriktirilmagan xodim ochmaydi");
ok((await call('t2_hujjat_ekspertiza_royxat_v1', 22, 2, null)).qatorlar.length === 0 && (await call('t2_hujjat_ekspertiza_royxat_v1', 21, 2, null)).qatorlar.length === 1, "ro'yxat ham obyekt doirasida");

// ───── 2. Tashkilot QURAI da yo'q: qog'ozdan yoziladi ─────
ok((await amal(21, 2, E1, 'izoh_keldi', { izohlar: [{ raqam: '1', matn: 'Izoh' }] })).code === 'HOLAT', "topshirilmasdan izoh yozilmaydi");
ok((await amal(21, 2, E1, 'topshirildi', { sana: await kun(1) })).code === 'SANA', "kelajak sana bilan topshirilmaydi");
ok((await amal(21, 2, E1, 'topshirildi', { sana: await kun(-5), muddat: await kun(-6) })).code === 'MUDDAT', 'muddat sanadan oldin emas');
let r = await amal(21, 2, E1, 'topshirildi', { sana: await kun(-5), muddat: await kun(-1) });
ok(r.ok && r.holat === 'topshirildi' && r.raund === 1, '1-raund topshirildi');
t = await taf(21, 2, E1);
ok(t.ekspertiza.kechikkan === true && t.ekspertiza.zanjir_id === null, "ekspertiza kechikayotgani ko'rinadi, zanjir ochilmagan");
ok(Number(await V(`select count(*) from t2_outbox where mavzu = 'hujjat.tasdiq_kutmoqda'`)) === 0, "o'z kompaniyasiga «tasdiqlang» xabari ketmaydi");
ok((await call('t2_hujjat_ekspertiza_amal_v1', 21, 2, E1, 'bekor', { versiya: 1 })).code === 'ESKIRGAN', 'eski sahifadan bosilgan amal rad etiladi');
ok((await saqla(21, 2, E1, { ...YOZ, versiya: t.ekspertiza.versiya, tashkilot: 'Boshqa tashkilot' })).code === 'TASHKILOT_QULF', 'topshirilgach tashkilot almashmaydi');
ok((await saqla(21, 2, E1, { ...YOZ, versiya: t.ekspertiza.versiya, joriy_muddat: await kun(-9) })).code === 'MUDDAT', "uzaytirilgan muddat topshirilgan sanadan oldin bo'lmaydi");
ok((await saqla(21, 2, E1, { ...YOZ, versiya: t.ekspertiza.versiya, ariza_raqam: 'A-1', joriy_muddat: await kun(4) })).ok && (await taf(21, 2, E1)).ekspertiza.muddat === await kun(4), 'ariza raqami va uzaytirilgan muddat keyin ham yoziladi');
await saqla(21, 2, E1, { ...YOZ, versiya: (await taf(21, 2, E1)).ekspertiza.versiya, ariza_raqam: 'A-1' });
ok((await taf(21, 2, E1)).ekspertiza.muddat === await kun(4), "muddat yuborilmasa tegilmaydi");
ok(await rad(amal(21, 2, E1, 'izoh_keldi', { izohlar: [{ raqam: '1', matn: 'Yaxshi izoh' }, { raqam: '', matn: 'raqamsiz' }] }), /EKSPERTIZA_IZOH_NOTOGRI/)
  && (await taf(21, 2, E1)).izohlar.length === 0, "bitta qator noto'g'ri bo'lsa hech biri yozilmaydi");
r = await amal(21, 2, E1, 'izoh_keldi', { sana: await kun(-2), muddat: await kun(3), izohlar: [
  { raqam: '1', bolim: 'KJ', matn: 'Armatura sarfi ko‘rsatilmagan', varaq: 'KJ-1' }, { raqam: '2', bolim: 'KJ', matn: 'Beton sinfi yozilmagan' }, { raqam: '1', bolim: 'AR', matn: 'Evakuatsiya yo‘li tor' }] });
ok(r.ok && r.holat === 'izoh' && r.qoshildi === 3 && r.takror === 0, "izohlar keldi: bo'lim ichida raqam takrorlanishi mumkin");
r = await amal(21, 2, E1, 'izoh_keldi', { sana: await kun(-2), izohlar: [{ raqam: '1', bolim: 'KJ', matn: 'takror' }, { raqam: '3', bolim: 'KJ', matn: 'Yana bir izoh' }] });
ok(r.qoshildi === 1 && r.takror === 1, "qo'shimcha izoh qo'shiladi, takrori sanab aytiladi");
t = await taf(21, 2, E1);
ok(t.ekspertiza.muddat === await kun(3) && t.raundlar[0].javob_muddat === await kun(3) && t.ekspertiza.ochiq_soni === 4, "javob muddati saqlanib qoldi, 4 ta ochiq izoh");
const iz = (raqam, bolim, d = t) => d.izohlar.find((x) => x.raqam === raqam && x.bolim === bolim);

// ───── 3. Javob va tuzatilgan varaq (mavjud chizma revizyasi) ─────
await db.exec(`insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id) values (${BL},2,1,'obyekt_holat','{korish}',700,21)`);
await db.exec(`insert into t2_document_registry(id, kompaniya_id, original_filename, canonical_storage_status, r2_key) values (801,1,'kj-1.pdf','stored','r2/801'),(802,2,'xulosa.pdf','stored','r2/802'),(803,9,'begona.pdf','stored','r2/803')`);
const TP = (await call('t2_chizma_toplam_saqla_v1', 11, 1, BL, 700, 'PD', 'KJ', '1', 'Sinov varagi', op())).id;
const RV = Number((await call('t2_chizma_revizya_yarat_v1', 11, 1, TP, 801, 'Armatura sarfi qo‘shildi', null, op())).id);
ok((await izohAmal(21, 2, E1, 'javob', { izoh_id: iz('1', 'KJ').id, javob: 'Sarf jadvali qo‘shildi', revizya_id: RV })).code === 'VARAQ_BEGONA', "loyihachi hali topshirmagan varaq buyurtmachiga bog'lanmaydi");
assert.equal((await call('t2_chizma_chiqar_v1', 11, 1, RV, [BL], null)).ok, true); // haqiqiy chiqarish: buyurtmachiga taqdim ochiladi
ok((await izohAmal(21, 2, E1, 'javob', { izoh_id: iz('1', 'KJ').id, javob: '' })).code === 'JAVOB_KERAK', "bo'sh javob yozilmaydi");
ok((await izohAmal(21, 2, E1, 'javob', { izoh_id: iz('1', 'KJ').id, javob: 'Sarf jadvali qo‘shildi', revizya_id: RV })).ok, 'javob tuzatilgan varaq bilan yozildi');
t = await taf(21, 2, E1);
ok(iz('1', 'KJ').holat === 'javob' && iz('1', 'KJ').revizya.varaq === 'KJ-1' && iz('1', 'KJ').revizya.revizya === 0, "izohda tuzatilgan varaq ko'rinadi");
ok((await call('t2_hujjat_ekspertiza_izoh_v1', 21, 2, E1, 'javob', { izoh_id: iz('1', 'KJ').id, versiya: 1, javob: 'ustidan' }, op())).code === 'ESKIRGAN', 'boshqa odam yozgan javob ustidan yozilmaydi');

// ───── 4. Izohlarni loyihachiga berish (mavjud murojaat) ─────
const oB = op(); const idlar = [iz('2', 'KJ').id, iz('1', 'AR').id];
ok((await izohAmal(21, 2, E1, 'berish', { izoh_idlar: [iz('1', 'KJ').id], aloqa_id: BL })).code === 'IZOH_BAND', 'javob yozilgan izoh berilmaydi');
ok((await izohAmal(21, 2, E1, 'berish', { izoh_idlar: idlar, aloqa_id: LE })).code === 'ALOQA_YOQ', "begona aloqa orqali berib bo'lmaydi");
r = await izohAmal(21, 2, E1, 'berish', { izoh_idlar: idlar, aloqa_id: BL, muddat: await kun(2) }, oB);
ok(r.ok && r.soni === 2 && (await izohAmal(21, 2, E1, 'berish', { izoh_idlar: idlar, aloqa_id: BL }, oB)).takror === true, 'ikki izoh bitta murojaat bilan berildi, takror bosish xavfsiz');
const m = (await q(`select turi, ijrochi_kompaniya_id, obyekt_id, matn from t2_tomon_murojaat where id = ${r.murojaat_id}`))[0];
ok(m.turi === 'ekspertiza_izoh' && Number(m.ijrochi_kompaniya_id) === 1 && Number(m.obyekt_id) === 700 && /Beton sinfi/.test(m.matn) && /Evakuatsiya/.test(m.matn), "murojaat loyihachida, ichida ikkala izoh matni");
await db.exec(`update t2_tomon_murojaat set holat = 'bajarildi', javob_matn = 'B25 yozildi, yo‘lak 1,2 m' where id = ${r.murojaat_id}`);
t = await taf(21, 2, E1);
ok(iz('2', 'KJ').holat === 'ochiq' && iz('2', 'KJ').murojaat.javob_matn.startsWith('B25') && iz('2', 'KJ').murojaat.kompaniya_nom === 'Sinov Loyiha', "loyihachi javobi izohda ko'rinadi, lekin o'zi javob bo'lib qolmaydi");

// ───── 5. Qayta topshirish, izoh qaytishi, xulosa ─────
r = await amal(21, 2, E1, 'topshirildi', { muddat: await kun(10) });
ok(r.code === 'OCHIQ_IZOH' && r.soni === 3, "javobsiz izoh bilan jim topshirilmaydi");
for (const [a, b] of [['2', 'KJ'], ['1', 'AR'], ['3', 'KJ']]) await izohAmal(21, 2, E1, 'javob', { izoh_id: iz(a, b).id, javob: 'Tuzatildi' });
r = await amal(21, 2, E1, 'topshirildi', { muddat: await kun(10) });
ok(r.ok && r.raund === 2, '2-raund topshirildi');
ok((await amal(21, 2, E1, 'izoh_keldi', { izohlar: [] })).code === 'IZOH_KERAK', "bo'sh izoh ro'yxati qabul qilinmaydi");
r = await amal(21, 2, E1, 'izoh_keldi', { muddat: await kun(2), qaytgan_idlar: [iz('1', 'AR').id] });
ok(r.ok && r.holat === 'izoh' && r.raund === 2 && r.qaytgan === 1 && r.qoshildi === 0, 'ekspertiza bitta javobni qabul qilmadi: izoh qaytdi');
t = await taf(21, 2, E1);
ok((await amal(21, 2, E1, 'izoh_keldi', { qaytgan_idlar: [iz('1', 'AR').id] })).code === 'IZOH_BAND', 'ochiq izoh ikkinchi marta qaytarilmaydi');
ok(iz('1', 'AR').holat === 'ochiq' && iz('1', 'AR').qaytgan === 1 && iz('1', 'AR').eski_javoblar[0].javob === 'Tuzatildi' && iz('1', 'AR').murojaat === null, 'eski javob tarixda, izoh yana ochiq');
ok((await amal(21, 2, E1, 'xulosa', { natija: 'ijobiy' })).code === 'RAQAM', 'xulosa raqamsiz yozilmaydi');
ok((await amal(21, 2, E1, 'xulosa', { natija: 'ijobiy', raqam: 'X-1', document_id: 803 })).code === 'HUJJAT_BEGONA', "begona fayl xulosa bo'lmaydi");
r = await amal(21, 2, E1, 'xulosa', { natija: 'ijobiy', raqam: 'X-1', document_id: 802, reestrga: true });
ok(r.ok && r.holat === 'ijobiy' && r.reestr === 'yozildi', "ijobiy xulosa yozildi va obyekt ruxsatlariga tushdi");
ok(Number(await V(`select count(*) from t2_obyekt_ruxsat where obyekt_id = 700 and tur = 'ekspertiza' and raqam = 'X-1' and holat = 'amalda'`)) === 1, 'ruxsat reestrida bitta yozuv');
t = await taf(21, 2, E1);
ok(iz('1', 'KJ').holat === 'yopildi' && iz('1', 'AR').holat === 'ochiq' && t.ekspertiza.ochiq_soni === 1, "javobli izohlar yopildi, javobsizi yashirilmaydi");
r = await amal(21, 2, E1, 'xulosa', { natija: 'ijobiy', raqam: 'X-1a', muddat: await kun(700), reestrga: true });
ok(r.reestr === 'yozildi' && (await q(`select raqam from t2_obyekt_ruxsat where obyekt_id = 700 and tur = 'ekspertiza'`)).map((x) => x.raqam).join() === 'X-1a', "xato raqam tuzatilsa reestrda ikkinchi yozuv ochilmaydi");
ok((await amal(21, 2, E1, 'xulosa', { natija: 'salbiy', raqam: 'X-1a' })).reestr === 'TUZATING' && (await taf(21, 2, E1)).ekspertiza.holat === 'salbiy', "natija xato yozilgan bo'lsa tuzatiladi, reestr haqida aytiladi");
ok((await amal(21, 2, E1, 'xulosa', { natija: 'ijobiy', raqam: 'X-1a' })).holat === 'ijobiy', 'natija qaytarib tuzatildi');
ok((await amal(21, 2, E1, 'bekor')).code === 'HOLAT' && (await amal(21, 2, E1, 'topshirildi')).code === 'HOLAT', 'yakunlangani bekor qilinmaydi va qayta topshirilmaydi');

// ───── 6. Tashkilot QURAI da: holat ekspertizaning o'z qaroridan ─────
ok((await saqla(11, 1, null, { ...YOZ, tashkilot: '', tashkilot_kompaniya_id: 5 })).ok, "loyihachi: ochilgan obyektga yozadi");
const E2 = Number(await V(`select max(id) from t2_hujjat_ekspertiza where kompaniya_id = 1`));
ok((await taf(21, 2, E2)).code === 'TOPILMADI', "loyihachining yozuvi buyurtmachiga o'zi ochilib qolmaydi");
r = await amal(11, 1, E2, 'topshirildi', { muddat: await kun(5) });
t = await taf(11, 1, E2); const Z = t.ekspertiza.zanjir_id;
await saqla(11, 1, E2, { ...YOZ, tashkilot_kompaniya_id: 5, versiya: t.ekspertiza.versiya, joriy_muddat: await kun(6) });
ok((await V(`select muddat::text from t2_hujjat_zanjir_qadam where zanjir_id = ${Z}`)) === await kun(6), "uzaytirilgan muddat ekspertiza tashkilotida ham ko'rinadi");
ok(r.ok && Z && t.ekspertiza.holat === 'topshirildi' && t.ekspertiza.obyekt_ozimniki === false, "zanjir ochildi: boshqa kompaniya obyekti bilan ham");
ok(Number(await V(`select count(*) from t2_outbox where mavzu = 'hujjat.tasdiq_kutmoqda' and 5 = any(qabul_kompaniya_idlar)`)) === 1, 'ekspertizaga xabar bordi');
ok((await amal(11, 1, E2, 'izoh_keldi', { izohlar: [{ raqam: '1', matn: 'Soxta' }] })).code === 'EKSPERT_QARORI' && (await amal(11, 1, E2, 'xulosa', { natija: 'ijobiy', raqam: 'S' })).code === 'EKSPERT_QARORI',
  "ekspertiza o'rniga natija yozib bo'lmaydi");
await call('t2_hujjat_zanjir_qaror_v1', 51, 5, Z, 'qaytarish', '1. Yuk hisobi yo‘q');
t = await taf(11, 1, E2);
ok(t.ekspertiza.holat === 'izoh' && t.ekspert_matni === '1. Yuk hisobi yo‘q', "ekspertiza qaytardi: holat o'zi yangilandi, matni ko'rinadi");
ok((await amal(11, 1, E2, 'izoh_keldi', { muddat: await kun(4), izohlar: [{ raqam: '1', matn: 'Yuk hisobi yo‘q' }] })).ok, 'izohlar ajratib yozildi');
t = await taf(11, 1, E2);
await izohAmal(11, 1, E2, 'javob', { izoh_id: t.izohlar[0].id, javob: 'Hisob qo‘shildi', revizya_id: RV });
r = await amal(11, 1, E2, 'topshirildi', { muddat: await kun(9) });
ok(r.ok && r.raund === 2 && (await V(`select muddat::text from t2_hujjat_zanjir_qadam where zanjir_id = ${Z}`)) === await kun(9), "qayta topshirildi: o'sha zanjirning 2-raundi, muddati yangi");
await call('t2_hujjat_zanjir_qaror_v1', 51, 5, Z, 'rad', 'Salbiy');
ok((await taf(11, 1, E2)).ekspertiza.holat === 'salbiy', 'salbiy xulosa zanjirdan keldi');
r = await amal(11, 1, E2, 'topshirildi', { muddat: await kun(9) });
t = await taf(11, 1, E2);
ok(r.ok && r.raund === 3 && t.ekspertiza.raund === 3 && t.ekspertiza.zanjir_id !== Z && t.ekspertiza.holat === 'topshirildi', "salbiydan keyin yangi zanjir, raund 3 dan davom etadi");
await call('t2_hujjat_zanjir_qaror_v1', 51, 5, t.ekspertiza.zanjir_id, 'qaytarish', 'Yana bir izoh');
await call('t2_hujjat_zanjir_qayta_v1', 11, 1, t.ekspertiza.zanjir_id, null, null);
t = await taf(11, 1, E2);
ok(t.ekspertiza.raund === 4 && t.ekspertiza.holat === 'topshirildi', "hujjat zanjiri oynasidan qayta yuborilsa ham raund to'g'ri");
await call('t2_hujjat_zanjir_qaror_v1', 51, 5, t.ekspertiza.zanjir_id, 'tasdiqlash', null);
ok((await amal(11, 1, E2, 'xulosa', { natija: 'salbiy', raqam: 'S-2' })).code === 'EKSPERT_QARORI', "ekspertiza qaroriga zid xulosa yozilmaydi");
r = await amal(11, 1, E2, 'xulosa', { natija: 'ijobiy', raqam: 'E-7', reestrga: true });
ok(r.ok && r.reestr !== 'yozildi', "xulosa raqami yozildi; begona obyekt reestriga yozilmadi");

// ───── 7. Muddat eslatmasi ─────
const E3 = (await saqla(21, 2, null, { ...YOZ, nom: 'Eslatma sinovi', reja_sana: await kun(3) })).id;
await db.exec(`delete from t2_outbox`);
r = await call('t2_hujjat_ekspertiza_eslatma_v1'); await call('t2_hujjat_ekspertiza_eslatma_v1');
const esl = await q(`select mavzu, payload, foydalanuvchi_idlar, qabul_kompaniya_idlar from t2_outbox`);
ok(esl.length === 1 && esl[0].mavzu === 'hujjat.muddat_yaqin' && esl[0].payload.ekspertiza_id === E3 && String(esl[0].foydalanuvchi_idlar) === '21' && esl[0].qabul_kompaniya_idlar.length === 0,
  "eslatma bir marta va faqat mas'ulga boradi");
ok((await amal(21, 2, E3, 'bekor')).ok && (await call('t2_hujjat_ekspertiza_eslatma_v1')).hodisa === 0, 'bekor qilingani eslatilmaydi');
ok(Number(await V(`select count(*) from t2_audit_log where modul = 'hujjat_ekspertiza'`)) > 10, 'har amal auditda');
await db.close?.();
console.log(`\nekspertiza-raundi: ${n} tekshiruv o'tdi, bugun ${bugun}`);
