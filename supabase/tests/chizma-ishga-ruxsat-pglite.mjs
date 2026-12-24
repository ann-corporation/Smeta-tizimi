// 20270221100000 — chizma: buyurtmachi tasdig'i bilan ishga ruxsat. Sintetik pglite (real ma'lumot yo'q, hech qaysi bazaga ulanmaydi).
// Haqiqiy funksiyalar migratsiyalardan yuklanadi; asosiy jadvallar stub. Tekshiriladi: pudratchi tasdiqdan oldin HECH QAYSI o'qish yo'lidan
// ko'rmaydi; tasdiqdan keyin aynan tasdiqlangan fayl; rad etilgani yetib bormaydi; buyurtmachisiz yo'l o'zgarmagan.
// Ishga tushirish: PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/chizma-ishga-ruxsat-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif, jadvalDDL, iboralar, oqi } from './lib/migratsiya-yuklash.mjs';
import { auditFkSql } from './lib/audit-fk.mjs';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const NOM = '20270221100000_t2_chizma_ishga_ruxsat_v1';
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
for (const s of iboralar('20261218300000_t2_nazorat_uch_tur_v1.sql')) if (!/^(begin|commit)/i.test(s)) { try { await db.exec(s); } catch (e) { throw new Error('nazorat: ' + e.message + '\n' + s.slice(0, 200)); } }
await db.exec(`
  create trigger t2_tomon_hodisa_ozgarmas before update or delete on public.t2_tomon_hodisa for each row execute function public._t2_tomon_hodisa_ozgarmas();
  create trigger t2_tomon_hodisa_outbox_trg after insert on public.t2_tomon_hodisa for each row execute function public._t2_tomon_hodisa_outbox();`);
await db.exec(oqi('20261214200000_t2_loyihachi_chizma_v1.sql'));
await db.exec(oqi('20270212010900_t2_chizma_olchov_v1.sql'));

const tarif = async () => q(`select p.oid::regprocedure::text as imzo, md5(replace(pg_get_functiondef(p.oid), chr(13), '')) as xesh from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.prokind='f' order by 1`);
const oldin = await tarif();
const qosh = (tur) => readFileSync(new URL(`../migrations/${NOM}.${tur}.sql`, import.meta.url), 'utf8');
const mig = oqi(NOM + '.sql');
await db.exec(mig); await db.exec(mig);
ok(true, "migratsiya qo'llandi va takror qo'llash xavfsiz");
await db.exec(qosh('rollback'));
assert.deepEqual(await tarif(), oldin);
ok(true, "rollback funksiyalarni aynan avvalgi ta'rifga qaytaradi");
await db.exec(mig);
ok((await q(qosh('acceptance'))).every((x) => x.ok === true), 'acceptance');

// ───── Fixture: L loyihachi(1), B buyurtmachi(2), P pudratchi(3), Y boshqa buyurtmachi(4), X begona(9) ─────
await db.exec(`
  insert into t2_foydalanuvchi(id, login, ism) values (11,'l','Loyihachi Sinov'),(21,'b','Buyurtmachi Sinov'),(31,'p','Pudratchi Sinov'),(91,'x','Begona');
  insert into t2_kompaniya(id, nom) values (1,'Sinov Loyiha'),(2,'Sinov Buyurtmachi'),(3,'Sinov Qurilish'),(4,'Boshqa Buyurtmachi'),(9,'Begona MChJ');
  insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values (11,1,'loyihachi'),(21,2,'buyurtmachi'),(31,3,'pto'),(91,9,'boss');
  insert into t2_obyekt(id, nom, kompaniya_id) values (500,'Sinov obyekti',3), (501,'Buyurtmachisiz obyekt',3);
`);
const aloqa = async (kim, rol, qabulRol) => Number(await V(`insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id)
  values (1, $1, $2, $3, 'faol', 11) returning id`, [kim, rol, qabulRol]));
const AP = await aloqa(3, 'loyihachi', 'pudratchi');
const AB = await aloqa(2, 'loyihachi', 'buyurtmachi');
const AY = await aloqa(4, 'loyihachi', 'zakazchik');
// pudratchi obyektni loyihachiga ochgan va buyurtmachiga ko'rinish bergan
await db.exec(`
  insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id) values (${AP},3,1,'obyekt_holat','{korish}',500,31), (${AP},3,1,'obyekt_holat','{korish}',501,31);
  insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id) values (3,2,'pudratchi','buyurtmachi','faol',31);
  insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id)
    select id,3,2,'obyekt_holat','{korish}',500,31 from t2_tomon_aloqa where taklif_kompaniya_id = 3 and qabul_kompaniya_id = 2;
`);
let doc = 900;
const hujjat = async () => { doc++; await db.query(`insert into t2_document_registry(id, kompaniya_id, original_filename, mime_type, size_bytes, sha256, canonical_storage_status, r2_key)
  values ($1, 1, $2, 'application/pdf', 100, $3, 'stored', $4)`, [doc, `sinov-${doc}.pdf`, `sha-${doc}`, `r2/${doc}`]); return doc; };
const toplam = (await call('t2_chizma_toplam_saqla_v1', 11, 1, AP, 500, 'RD', 'KJ', '1', 'Sinov varagi', randomUUID())).id;
const revizya = async (izoh, tid = toplam) => { const d = await hujjat(); const r = await call('t2_chizma_revizya_yarat_v1', 11, 1, tid, d, izoh, null, randomUUID()); return { id: Number(r.id), doc: d }; };
const royxat = async (actor, komp) => (await call('t2_chizma_royxat_v1', actor, komp, null)).toplamlar;
const fayl = async (actor, d) => (await call('t2_chizma_fayl_ol_v1', actor, d));
const taqdimId = async (rev, al) => Number(await V(`select id from t2_tomon_taqdim where manba_jadval='t2_chizma_revizya' and manba_id=$1 and aloqa_id=$2 order by id desc limit 1`, [rev, al]));

const bk = await call('t2_chizma_buyurtmachi_v1', 11, 1, toplam);
ok(bk.buyurtmachilar.length === 2 && bk.buyurtmachilar.find((x) => x.aloqa_id === AB).bogliq === true && bk.buyurtmachilar.find((x) => x.aloqa_id === AY).bogliq === false,
  "buyurtmachi ro'yxati: obyektga aloqasi bori belgilangan");
ok((await call('t2_chizma_buyurtmachi_v1', 91, 9, toplam)).code === 'TOPILMADI', "begona kompaniya ro'yxatni ololmaydi");

// ───── 1. Buyurtmachi orqali: pudratchi tasdiqdan oldin hech narsa ko'rmaydi ─────
const r0 = await revizya(null);
ok((await call('t2_chizma_buyurtmachiga_chiqar_v1', 11, 1, r0.id, [AB], null, AB)).code === 'PUDRATCHI_KERAK', 'pudratchisiz ruxsat so‘rovi rad');
ok((await call('t2_chizma_buyurtmachiga_chiqar_v1', 11, 1, r0.id, [AP], null, AP)).code === 'BUYURTMACHI', 'pudratchi aloqasi buyurtmachi o‘rnida o‘tmaydi');
const c0 = await call('t2_chizma_buyurtmachiga_chiqar_v1', 11, 1, r0.id, [AP], 'ko‘rib chiqing', AB);
ok(c0.ok === true && c0.ruxsat_kutilmoqda === true, 'revizya avval buyurtmachiga ketdi');
let bRev = (await royxat(21, 2))[0].revizyalar[0];
ok(bRev.ruxsat_kerak === true && bRev.taqdim_holat === 'yuborilgan', 'buyurtmachi ruxsat so‘rovini ko‘radi');
ok((await fayl(21, r0.doc)).ok === true, 'buyurtmachi faylni oladi');

const pudratchiKormaydi = async (rev, m) => {
  const rx = (await royxat(31, 3)).flatMap((t) => t.revizyalar);
  const fx = await fayl(31, rev.doc);
  const tk = await call('t2_chizma_taklif_royxat_v1', 31, 3, rev.id);
  const tf = await call('t2_tomon_taqdim_tafsilot_v1', 31, 3, await taqdimId(rev.id, AB));
  const bg = await call('t2_chizma_boglash_v1', 31, 3, toplam, Number(await V('select revizya from t2_chizma_revizya where id=$1', [rev.id])), 500, 1, null, 'qosh');
  const ol = await call('t2_chizma_olchov_ol_v1', 31, 3, rev.id);
  const nq = await V(`select count(*) from t2_tomon_taqdim where manba_jadval='t2_chizma_revizya' and manba_id=$1 and qabul_qiluvchi_kompaniya_id=3`, [rev.id]);
  ok(!rx.some((x) => x.id === rev.id) && Number(nq) === 0 && fx.ok === false && fx.code === 'DOCUMENT_FORBIDDEN'
    && tk.ok === false && tf.ok === false && bg.ok === false && ol.ok === false, m);
};
await db.query(`insert into t2_chizma_taklif(revizya_id, tur, nom, yozdi_actor_id) values ($1, 'qoshimcha', 'Sinov ishi', 11)`, [r0.id]);
await pudratchiKormaydi(r0, "tasdiqdan oldin: ro'yxat, fayl, takliflar, tafsilot, bog'lash, o'lchov - yopiq");
ok((await call('t2_loyihachi_bugun_v1', 31, 3)).kelgan_yangi === 0 && (await call('t2_loyihachi_bugun_v1', 31, 3)).taklif_yangi_menga === 0, '«Bugun» sanog‘i ham bo‘sh');

// Xabar: faqat 'buyurtmachi' rolidagi a'zo ham qo'ng'iroq oladi (roli f2.read beradi, tomon.taqdim mavzusi shuni so'raydi; mavzu jadvali prod migratsiyasidan).
for (const s of iboralar('20261217700000_t2_tomon_uzilish_tuzatish_v1.sql')) if (/^insert into public\.t2_outbox_mavzu_ruxsat/i.test(s)) await db.exec(s);
const xabarlar = async (uid) => {
  await db.exec(`update t2_outbox set yaratildi = now() - interval '2 minutes'`);
  await call('t2_outbox_ishlov_v1', 'bildirishnoma', 500);
  return q('select mavzu, parametrlar from t2_bildirishnoma where foydalanuvchi_id = $1 order by id', [uid]);
};
const x21 = await xabarlar(21);
ok(x21.length === 1 && x21[0].mavzu === 'tomon.taqdim' && Number(x21[0].parametrlar.taqdim_id) === await taqdimId(r0.id, AB),
  'buyurtmachi rolidagi a’zoga ruxsat so‘rovi haqida bitta xabar');
ok((await xabarlar(31)).length === 0, 'tasdiqdan oldin pudratchiga xabar yo‘q');

// ───── 2. Tuzatishga qaytarish: pudratchiga yetmaydi ─────
const tb0 = await taqdimId(r0.id, AB);
ok((await call('t2_tomon_qaror_v1', 21, 2, tb0, 'tuzatish', '')).code === 'IZOH_KERAK', 'izohsiz qaytarib bo‘lmaydi');
ok((await call('t2_tomon_qaror_v1', 21, 2, tb0, 'tuzatish', 'o‘qlar mos emas')).ok === true, 'buyurtmachi tuzatishga qaytardi');
await pudratchiKormaydi(r0, 'qaytarilgan revizya pudratchiga yetmaydi');
let egasi = (await royxat(11, 1))[0].revizyalar[0];
ok(egasi.zanjir.holat === 'tuzatish' && egasi.zanjir.izoh === 'o‘qlar mos emas' && egasi.zanjir.pudratchilar[0].holat === null, 'loyihachi: buyurtmachi qaytardi, pudratchiga bormagan');

// ───── 3. Ishga ruxsat ─────
const r1 = await revizya('o‘qlar tuzatildi');
await call('t2_chizma_buyurtmachiga_chiqar_v1', 11, 1, r1.id, [AP], null, AB);
await pudratchiKormaydi(r1, 'yangi revizya ham tasdiqqacha yopiq');
const tb1 = await taqdimId(r1.id, AB);
ok((await call('t2_tomon_qaror_v1', 21, 2, tb1, 'qabul', null)).ok === true, 'buyurtmachi (o‘z roli bilan) ishga ruxsat berdi');
const tp1 = await taqdimId(r1.id, AP);
const juft = await q('select snapshot, snapshot_xesh, holat from t2_tomon_taqdim where id in ($1,$2) order by id', [tb1, tp1]);
ok(juft[1].holat === 'yuborilgan' && juft[1].snapshot_xesh === juft[0].snapshot_xesh && juft[1].snapshot.sha256 === `sha-${r1.doc}` && juft[1].snapshot.document_id === r1.doc,
  'pudratchiga aynan tasdiqlangan fayl (sha256) yetdi');
let pRev = (await royxat(31, 3))[0].revizyalar;
ok(pRev.length === 1 && pRev[0].id === r1.id && pRev[0].ishga_ruxsat.kompaniya_nom === 'Sinov Buyurtmachi' && !!pRev[0].ishga_ruxsat.vaqt && pRev[0].ruxsat_kerak === false,
  'pudratchi faqat tasdiqlanganni ko‘radi, «Ishga ruxsat: kim, qachon» bilan');
ok((await fayl(31, r1.doc)).sha256 === `sha-${r1.doc}` && (await fayl(31, r0.doc)).ok === false, 'fayl: tasdiqlangani ochiq, qaytarilgani yopiq');
ok(Number(await V(`select count(*) from t2_tomon_hodisa where taqdim_id=$1 and tur='taqdim' and meta->>'ishga_ruxsat'='true'`, [tp1])) === 1
  && Number(await V(`select count(*) from t2_outbox o join t2_tomon_hodisa h on o.entity_jadval='t2_tomon_hodisa' and o.entity_id=h.id where h.taqdim_id=$1 and 3 = any(o.qabul_kompaniya_idlar)`, [tp1])) === 1,
  'hodisa yozildi va pudratchiga xabar ketdi');
await assert.rejects(db.query(`delete from t2_tomon_hodisa where taqdim_id=$1`, [tp1]), /42501|o'zgartirilmaydi/); ok(true, 'hodisa o‘zgarmas');
ok((await call('t2_tomon_qaror_v1', 21, 2, tb1, 'rad', 'fikr o‘zgardi')).code === 'HOLAT', 'berilgan ruxsat qaytadan o‘zgartirilmaydi');
egasi = (await royxat(11, 1))[0].revizyalar.find((x) => x.id === r1.id);
ok(egasi.zanjir.holat === 'qabul' && egasi.zanjir.kim === 'Buyurtmachi Sinov' && egasi.zanjir.pudratchilar[0].holat === 'yuborilgan', 'loyihachi zanjiri: ruxsat berildi → pudratchiga yetdi');

// ───── 4. Kutilayotgan eski so'rov yangisi bilan qaytarib olinadi; chizma qaror yo'li ham yetkazadi ─────
const r2 = await revizya('2-tahrir');
await call('t2_chizma_buyurtmachiga_chiqar_v1', 11, 1, r2.id, [AP], null, AB);
await db.query(`insert into t2_chizma_taklif(revizya_id, tur, nom, yozdi_actor_id) values ($1, 'qoshimcha', 'Sinov ishi 2', 11)`, [r2.id]);
ok((await call('t2_chizma_taklif_royxat_v1', 31, 3, r2.id)).ok === false && (await royxat(31, 3))[0].revizyalar.length === 1, 'eski revizyani olgan pudratchi kutilayotganini ko‘rmaydi');
const tb2 = await taqdimId(r2.id, AB);
const r3 = await revizya('3-tahrir');
await call('t2_chizma_buyurtmachiga_chiqar_v1', 11, 1, r3.id, [AP], null, AB);
ok((await V('select holat from t2_tomon_taqdim where id=$1', [tb2])) === 'qaytarilgan', 'eski kutilayotgan so‘rov qaytarib olindi');
ok((await call('t2_tomon_qaror_v1', 21, 2, tb2, 'qabul', null)).code === 'HOLAT', 'qaytarilganga ruxsat berib bo‘lmaydi');
ok((await call('t2_chizma_qaror_v1', 21, 2, await taqdimId(r3.id, AB), 'qabul', null)).ok === true, 'chizma qaror yo‘li buyurtmachi roliga ham ishlaydi');
pRev = (await royxat(31, 3))[0].revizyalar;
ok(pRev.map((x) => x.id).join() === [r1.id, r3.id].join() && pRev[1].ishga_ruxsat != null, 'pudratchida ikki tasdiqlangan revizya; yuqorisi joriy');

// bekor qilingan so'rov
const r4 = await revizya('4-tahrir');
await call('t2_chizma_buyurtmachiga_chiqar_v1', 11, 1, r4.id, [AP], null, AB);
const tb4 = await taqdimId(r4.id, AB);
await call('t2_chizma_bekor_v1', 11, 1, r4.id, 'xato fayl');
ok((await call('t2_tomon_qaror_v1', 21, 2, tb4, 'qabul', null)).code === 'HOLAT' && (await fayl(31, r4.doc)).ok === false, 'bekor qilingan revizya yetib bormaydi');

// ───── 5. Buyurtmachisiz yo'l o'zgarmagan ─────
const t2 = (await call('t2_chizma_toplam_saqla_v1', 11, 1, AP, 501, 'RD', 'AR', '2', null, randomUUID())).id;
const d0 = await revizya(null, t2);
const cd = await call('t2_chizma_buyurtmachiga_chiqar_v1', 11, 1, d0.id, [AP], null, null);
ok(cd.ok === true && cd.ruxsat_kutilmoqda === undefined && (await fayl(31, d0.doc)).ok === true, 'tasdiqsiz yo‘l: pudratchi darhol oladi');
const dp = (await royxat(31, 3)).find((t) => t.id === Number(t2)).revizyalar[0];
ok(dp.ishga_ruxsat === null && dp.ruxsat_kerak === false && (await royxat(11, 1)).find((t) => t.id === Number(t2)).revizyalar[0].zanjir === null, 'ruxsat belgisi va zanjir yo‘q');
ok((await call('t2_chizma_qaror_v1', 31, 3, dp.taqdim_id, 'qabul', null)).ok === true, 'pudratchi qabuli avvalgidek');

const d1 = await revizya('2-tahrir', t2);
const cd1 = await call('t2_chizma_chiqar_v1', 11, 1, d1.id, [AP], null);
ok(cd1.ok === true && cd1.buyurtmachida === undefined && (await fayl(31, d1.doc)).ok === true, 'server sukuti: buyurtmachisiz obyektda pudratchi darhol oladi');

// ───── 6. Server sukuti: qaysi mijoz chaqirmasin, buyurtmachi bo'lsa avval unga ─────
const r5 = await revizya('5-tahrir');
const c5 = await call('t2_chizma_chiqar_v1', 11, 1, r5.id, [], null);
ok(c5.ok === true && c5.buyurtmachida === true && c5.ruxsat_kutilmoqda === true && c5.buyurtmachi_nom === 'Sinov Buyurtmachi',
  'to‘g‘ridan RPC (eski mijoz): javobda buyurtmachida va uning nomi');
await pudratchiKormaydi(r5, 'to‘g‘ridan RPC: tasdiqqacha pudratchi o‘qiy olmaydi');
ok((await call('t2_tomon_qaror_v1', 21, 2, await taqdimId(r5.id, AB), 'qabul', null)).ok === true && (await fayl(31, r5.doc)).ok === true,
  'ruxsatdan keyin pudratchiga yetdi');
ok((await call('t2_chizma_chiqar_v1', 11, 1, r5.id, [AP], null)).code === 'HOLAT', 'chiqarilgan revizya qayta chiqmaydi');

const r6 = await revizya('6-tahrir');
const c6 = await call('t2_chizma_togridan_chiqar_v1', 11, 1, r6.id, [AP], null);
ok(c6.ok === true && c6.buyurtmachida === undefined && (await fayl(31, r6.doc)).ok === true, 'ongli to‘g‘ridan tanlov: avvalgidek pudratchiga');
const au = await q(`select kim, tafsilot from t2_audit_log where amal_turi = 'chizma_togridan_chiqdi'`);
ok(au.length === 1 && au[0].kim === 'actor:11' && au[0].tafsilot.includes(`revizya=${r6.id} `), 'to‘g‘ridan tanlov auditda (kim)');
const r7 = await revizya('7-tahrir');
await assert.rejects(call('t2_chizma_togridan_chiqar_v1', 31, 1, r7.id, [AP], null), (e) => e.code === '42501');
await assert.rejects(call('t2_chizma_chiqar_v1', 91, 1, r7.id, [AP], null), (e) => e.code === '42501');
ok(true, 'begona na sukut, na to‘g‘ridan yo‘ldan chiqara oladi');
const c7 = await call('t2_chizma_chiqar_v1', 11, 1, r7.id, [AB], null);
ok(c7.ok === true && c7.buyurtmachida === undefined && (await fayl(21, r7.doc)).ok === true && (await fayl(31, r7.doc)).ok === false,
  'faqat buyurtmachining o‘ziga: oddiy taqdim, pudratchiga bormaydi');

// Tanlangan buyurtmachi server sukutiga almashtirilmaydi (ichki chaqiruv qayta burilmaydi).
const r8 = await revizya('8-tahrir');
const c8 = await call('t2_chizma_buyurtmachiga_chiqar_v1', 11, 1, r8.id, [AP], null, AY);
ok(c8.ok === true && Number(await V(`select count(*) from t2_tomon_taqdim where manba_jadval='t2_chizma_revizya' and manba_id=$1 and aloqa_id=$2`, [r8.id, AY])) === 1
  && Number(await V(`select count(*) from t2_tomon_taqdim where manba_jadval='t2_chizma_revizya' and manba_id=$1`, [r8.id])) === 1, 'tanlangan boshqa buyurtmachiga aynan o‘sha ketdi');
console.log(`chizma-ishga-ruxsat-pglite: ${n} tekshiruv OK`);
