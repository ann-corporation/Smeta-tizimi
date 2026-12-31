// Q1: TOMON VA ROL MODELI CONTRACT (docs/architecture/EKOTIZIM_ARXITEKTURA_V3.md §6.5). Faqat test; yangi jadval/xatti-harakat YO'Q.
// Model: tomon = t2_kompaniya, inson = t2_foydalanuvchi (t2_azolik orqali), tenantlararo aloqa = t2_tomon_aloqa + t2_tomon_grant.
// Ruxsat har RPC da (UI chegara emas): t2_tomon_ruxsat_bor / _t2_obyekt_doira_ok / t2_role_permissions_v2 / t2_actor_kompaniya_azo_tekshir.
// HAQIQIY funksiya matnlari migratsiyalardan o'qiladi (lib/migratsiya-yuklash.mjs: eng oxirgi ta'rif). STUB faqat asosiy jadvallar
// (migratsiyalarda CREATE TABLE yo'q) va audit/outbox chegarasi. t2_tomon_* jadvallari HAQIQIY DDL. Sintetik ma'lumot; prodga tegmaydi.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/tomon-rol-contract-pglite.mjs
// Golden (rol -> capability): supabase/tests/lib/tomon-rol-golden.json; yangilash: GOLDEN_YANGILA=1 (frontend vitest ham shuni o'qiydi).
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { funksiyalarYuklash, jadvallarYuklash } from './lib/pto-sxema.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const GOLDEN = fileURLToPath(new URL('./lib/tomon-rol-golden.json', import.meta.url));
const Q = async (sql, p) => (await db.query(sql, p)).rows;
const V = async (sql, p) => Object.values((await Q(sql, p))[0])[0];
const log = [];

let ok = 0; const skipped = [];
async function it(nom, fn) { try { await fn(); ok++; console.log('  ok   ' + nom); } catch (e) { console.error('  FAIL ' + nom + '\n       ' + (e.stack || e).toString().split('\n').slice(0, 6).join('\n       ')); process.exitCode = 1; } }
function skip(nom, sabab) { skipped.push(nom); console.log(`  SKIP ${nom}  [${sabab}]`); }
const xato = async (fn, qism) => { try { await fn(); } catch (e) { assert.match(String(e.message), new RegExp(qism), 'kutilgan xato: ' + qism + ', keldi: ' + e.message); return; } assert.fail('xato kutilgan edi: ' + qism); };

// ───────────────────────── 1. sxema: stub jadvallar + HAQIQIY t2_tomon_* DDL + HAQIQIY funksiyalar ─────────────────────────
await db.exec(`
  create table public.t2_kompaniya(id bigint primary key, nom text, faol boolean default true, turi text default 'kompaniya');
  create table public.t2_foydalanuvchi(id bigint primary key, login text, ism text, email text, holat text default 'faol');
  create table public.t2_azolik(id bigint primary key, kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text default 'faol', ruxsat_versiya bigint not null default 0);
  create table public.t2_azolik_ruxsat_qoshimcha(azolik_id bigint, ruxsat text, berilgan boolean not null default true);
  create table public.t2_loyiha(id bigint primary key, kompaniya_id bigint, nom text);
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, loyiha_id bigint, holat text default 'faol');
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, nom text);
  create table public.t2_shartnoma_bog(id bigserial primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_shartnoma_tomon(id bigserial primary key, kompaniya_id bigint not null, shartnoma_id bigint not null, rol text not null, kontragent_id bigint, tomon_kompaniya_id bigint, nom text not null, inn text, rekvizit jsonb not null default '{}'::jsonb, tartib int not null default 0, yaratildi timestamptz not null default now());
  create table public.t2_obyekt_foydalanuvchi_ruxsat(id bigserial primary key, obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_tomon_hodisa(id bigserial primary key, aloqa_id bigint, taqdim_id bigint, kompaniya_id bigint, actor_id bigint, tur text, matn text, meta jsonb default '{}', vaqt timestamptz default now()); -- jurnal: STUB
  -- audit/outbox chegarasi (yozuv oqibati bu testning mavzusi emas) — STUB:
  create function public.t2_audit_yoz(p_k bigint, a text, b text, c bigint, d text, e text, f text) returns void language sql as $$ select $$;
  create function public.t2_outbox_yoz(p_k bigint, a text, b text, c bigint, d jsonb, e bigint, f uuid, g bigint, h bigint, i bigint[], j bigint[]) returns void language sql as $$ select $$;
`);
await jadvallarYuklash(db, ['t2_tomon_resurs', 't2_tomon_aloqa', 't2_tomon_grant', 't2_tomon_vakolat']);
// jadvalDDL indeks olib kelmaydi; vakolat_ber ON CONFLICT uchun 20261218300000 dagi AYNAN shu partial unique indeks:
await db.exec(`create unique index ux_t2_tomon_vakolat_faol on public.t2_tomon_vakolat (aloqa_id, obyekt_id) where holat = 'faol'`);
await funksiyalarYuklash(db, [
  ['t2_permission_catalog_v2', 0], ['t2_role_permissions_v2', 1], ['t2_platforma_superadmin', 1], ['t2_azolik_permissions_v2', 1],
  ['t2_permission_allowed_v2', 3], ['t2_require_permission_v2', 3], ['t2_actor_kompaniya_azo_tekshir', 2], ['_t2_obyekt_doira_ok', 3],
  ['_t2_tomon_ruxsat_togri', 5], ['t2_tomon_ruxsat_bor', 5], ['_t2_tomon_rol_ok', 2], ['_t2_tomon_azo', 3], ['_t2_tomon_hodisa_yoz', 7], ['_t2_tomon_qarshi', 2],
  ['t2_tomon_grant_saqla_v1', 4], ['t2_tomon_grant_bekor_v1', 3], ['t2_tomon_vakolat_ber_v1', 7], ['t2_tomon_vakolat_bekor_v1', 3],
], log);

// resurs katalogi (20261106200000 urug'idan): faol resurslar + bitta faol bo'lmagan (aosr) — ochiq emas
await db.exec(`insert into public.t2_tomon_resurs (kalit, nom, guruh, amallar, faol) values
  ('obyekt_holat', 'Obyekt holati', 'moliya', array['korish'], true),
  ('f2', 'Forma-2', 'hujjat', array['korish','tafsilot'], true),
  ('hujjat', 'Hujjat', 'hujjat', array['korish'], true),
  ('aosr', 'AOSR', 'nazorat', array['korish','izoh','qaror'], false)`);

// ───────────────────────── 2. fixture ─────────────────────────
// Kompaniyalar: 1=Pudratchi A (obyekt egasi), 2=Buyurtmachi B, 3=Begona C, 4=Texnadzor T. Shaxs = turi='shaxsiy' kompaniya (5).
await db.exec(`
  insert into public.t2_kompaniya(id, nom, turi) values (1,'A pudratchi','kompaniya'),(2,'B buyurtmachi','kompaniya'),(3,'C begona','kompaniya'),(4,'T texnadzor','kompaniya'),(5,'Shaxs','shaxsiy');
  insert into public.t2_foydalanuvchi(id, login) values (101,'a_boss'),(102,'a_kuzatuvchi'),(103,'a_pto'),(104,'a_usta'),(105,'b_boss'),(106,'begona'),(107,'a_eski'),(108,'sa'),(109,'a_prorab'),(110,'c_boss'),(111,'t_boss');
  insert into public.t2_azolik(id, kompaniya_id, foydalanuvchi_id, rol, holat) values
    (1,1,101,'boss','faol'),(2,1,102,'kuzatuvchi','faol'),(3,1,103,'pto','faol'),(4,1,104,'usta','faol'),(5,2,105,'boss','faol'),
    (7,1,107,'pto','nofaol'),(8,1,108,'superadmin','faol'),(9,1,109,'prorab','faol'),(10,3,110,'boss','faol'),(11,4,111,'boss','faol');
  insert into public.t2_loyiha(id, kompaniya_id, nom) values (1,1,'L1'),(2,1,'L2'),(21,2,'LB');
  insert into public.t2_obyekt(id, nom, kompaniya_id, loyiha_id, holat) values
    (11,'A-11',1,1,'faol'),(12,'A-12',1,1,'faol'),(13,'A-13',1,2,'faol'),(14,'A-14 (shartnoma)',1,null,'faol'),(15,'A-15 yopiq',1,2,'yopilgan'),(21,'B-21',2,21,'faol');
  insert into public.t2_shartnoma(id, kompaniya_id, nom) values (1,1,'Sh-1');
  insert into public.t2_shartnoma_bog(shartnoma_id, obyekt_id, holat) values (1,14,'faol');
  insert into public.t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, holat) values (11,104,'faol'),(11,109,'faol');
  -- aloqa: A <-> B (faol); A <-> C (faqat taklif — handshake tugamagan); B <-> T (texnadzor, faol)
  insert into public.t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id) values
    (1,2,'pudratchi','buyurtmachi','faol',101),(1,3,'pudratchi','buyurtmachi','taklif',101),(2,4,'buyurtmachi','texnadzor','faol',105);
`);
const ALOQA_AB = 1, ALOQA_AC = 2, ALOQA_BT = 3;
const bor = (ol, ber, res, amal, ob) => V('select public.t2_tomon_ruxsat_bor($1,$2,$3,$4,$5)', [ol, ber, res, amal, ob]);
const saqla = (actor, komp, aloqa, grantlar) => V('select public.t2_tomon_grant_saqla_v1($1,$2,$3,$4::jsonb)', [actor, komp, aloqa, JSON.stringify(grantlar)]);
const holat = (id, h) => db.query('update public.t2_tomon_aloqa set holat=$2 where id=$1', [id, h]);
const doira = (actor, komp, ob) => V('select public._t2_obyekt_doira_ok($1,$2,$3)', [actor, komp, ob]);

console.log('Q1 tomon va rol modeli contract (pglite)');

// ───────────────────────── 3. A: tenant chegarasi (a'zolik) ─────────────────────────
console.log('A. tenant: kompaniya A a\'zosi B obyektini ko\'rmaydi');
await it('A a\'zosi o\'z kompaniyasining obyektini ko\'radi (doira)', async () => {
  for (const ob of [11, 12, 13, 14]) assert.equal(await doira(101, 1, ob), true, 'boss A obyekt ' + ob);
});
await it('A a\'zosi B obyektini ko\'rmaydi: A kontekstida ham, B kontekstida ham', async () => {
  assert.equal(await doira(101, 1, 21), false, 'A konteksti, B obyekti');
  assert.equal(await doira(101, 2, 21), false, 'A a\'zosi B kontekstida (a\'zo emas)');
  assert.equal(await doira(105, 2, 21), true, 'B boss o\'z obyektini ko\'radi');
  assert.equal(await doira(105, 2, 11), false, 'B boss A obyektini a\'zolik orqali ko\'rmaydi');
});
await it('A a\'zosining B kompaniyasidagi capability si yo\'q: t2_require_permission_v2 PERMISSION_DENIED', async () => {
  for (const p of ['company.read', 'object.read', 'document.read']) assert.equal(await V('select public.t2_permission_allowed_v2(2,101,$1)', [p]), false, p);
  await xato(() => db.query('select public.t2_require_permission_v2(2,101,$1)', ['object.read']), 'PERMISSION_DENIED');
  assert.equal(await V('select public.t2_permission_allowed_v2(1,101,$1)', ['object.read']), true, 'o\'z kompaniyasida boss');
});
await it('a\'zo bo\'lmagan (azolik yo\'q) hech narsa olmaydi: doira=false, a\'zolik tekshiruvi 42501, capability yo\'q', async () => {
  for (const ob of [11, 21, null]) assert.equal(await doira(106, 1, ob), false, 'begona obyekt=' + ob);
  await xato(() => db.query('select public.t2_actor_kompaniya_azo_tekshir(1,106)'), 'faol a.zosi emas');
  assert.equal(await V('select public.t2_permission_allowed_v2(1,106,$1)', ['company.read']), false);
  assert.equal(await doira(null, 1, 11), false, 'actor yo\'q');
  assert.equal(await doira(101, null, 11), false, 'kompaniya yo\'q');
});
await it('nofaol a\'zolik a\'zolik hisoblanmaydi (a\'zolik holati = faol sharti)', async () => {
  assert.equal(await doira(107, 1, 11), false);
  await xato(() => db.query('select public.t2_actor_kompaniya_azo_tekshir(1,107)'), 'faol a.zosi emas');
});
await it('a\'zolik tekshiruvi: majburiy argument va faol bo\'lmagan kompaniya', async () => {
  await xato(() => db.query('select public.t2_actor_kompaniya_azo_tekshir(null,101)'), 'majburiy');
  await db.exec('update public.t2_kompaniya set faol=false where id=3');
  await xato(() => db.query('select public.t2_actor_kompaniya_azo_tekshir(3,110)'), 'faol emas');
  await db.exec('update public.t2_kompaniya set faol=true where id=3');
});
await it('superadmin: faqat shu kompaniyadagi MAVJUD obyekt (begona kompaniya obyekti emas)', async () => {
  assert.equal(await doira(108, 1, 11), true);
  assert.equal(await doira(108, 1, 21), false, 'B obyekti A kontekstida');
  assert.equal(await V('select public.t2_actor_kompaniya_azo_tekshir(2,108)'), 'superadmin');
});
await it('dala roli (usta) faqat biriktirilgan obyektni ko\'radi; ofis roli biriktirilgan bo\'lsa shu bilan cheklanadi', async () => {
  assert.equal(await doira(104, 1, 11), true); assert.equal(await doira(104, 1, 12), false, 'usta: biriktirilmagan');
  assert.equal(await doira(104, 1, null), false, 'usta: obyektsiz so\'rov yopiq');
  assert.equal(await doira(109, 1, 11), true); assert.equal(await doira(109, 1, 12), false, 'prorab: bitta biriktirish -> faqat o\'sha');
  assert.equal(await doira(103, 1, 12), true, 'pto: biriktirish yo\'q -> kompaniyaning hamma obyekti');
  await db.exec(`update public.t2_obyekt_foydalanuvchi_ruxsat set holat='bekor' where foydalanuvchi_id=104`);
  assert.equal(await doira(104, 1, 11), false, 'biriktirish bekor -> yo\'q');
  await db.exec(`update public.t2_obyekt_foydalanuvchi_ruxsat set holat='faol' where foydalanuvchi_id=104`);
});

// ───────────────────────── 4. B: grant = aniq berilgan doira, ortiq emas ─────────────────────────
console.log('B. grant: t2_tomon_aloqa + t2_tomon_grant aynan berilgan doirani beradi');
await it('grantsiz: faol aloqa bor-u grant yo\'q -> hech narsa', async () => {
  assert.equal(await bor(2, 1, 'obyekt_holat', 'korish', 11), false);
});
await it('boss A obyekt 11 ga obyekt_holat(korish) beradi; B faqat shuni oladi — boshqa obyekt/resurs/amal emas', async () => {
  const r = await saqla(101, 1, ALOQA_AB, [{ resurs: 'obyekt_holat', amallar: ['korish'], obyekt_id: 11 }]);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(await bor(2, 1, 'obyekt_holat', 'korish', 11), true, 'berilgan');
  assert.equal(await bor(2, 1, 'obyekt_holat', 'korish', 12), false, 'boshqa obyekt');
  assert.equal(await bor(2, 1, 'obyekt_holat', 'korish', 13), false, 'boshqa loyiha obyekti');
  assert.equal(await bor(2, 1, 'f2', 'korish', 11), false, 'boshqa resurs');
  assert.equal(await bor(2, 1, 'obyekt_holat', 'tafsilot', 11), false, 'boshqa amal');
  assert.equal(await bor(2, 1, 'obyekt_holat', 'qaror', 11), false, 'resurs ruxsat bermagan amal');
});
await it('grant yo\'nalishli: A (beruvchi) B ning obyektini shu grant bilan ko\'rmaydi; begona C ham, shaxs ham yo\'q', async () => {
  assert.equal(await bor(1, 2, 'obyekt_holat', 'korish', 21), false, 'teskari yo\'nalish');
  assert.equal(await bor(1, 2, 'obyekt_holat', 'korish', 11), false, 'A o\'z obyektiga B nomidan emas');
  assert.equal(await bor(3, 1, 'obyekt_holat', 'korish', 11), false, 'C: aloqa/grant yo\'q');
  assert.equal(await bor(5, 1, 'obyekt_holat', 'korish', 11), false, 'shaxsiy tomon: grant yo\'q');
  assert.equal(await bor(2, 3, 'obyekt_holat', 'korish', 11), false, 'beruvchi noto\'g\'ri (C) — A obyekti');
});
await it('begona obyekt: grant beruvchining o\'z obyektidan tashqariga chiqmaydi (obyekt egasi = beruvchi)', async () => {
  assert.equal(await bor(2, 1, 'obyekt_holat', 'korish', 21), false, 'B o\'z obyekti A grantidan');
  assert.equal(await bor(2, 2, 'obyekt_holat', 'korish', 21), false, 'beruvchi=oluvchi — grant yo\'q');
});
await it('grant RPC: faqat boshqarish roli (boss/admin/rahbar/director); pto, kuzatuvchi, usta -> TOMON_ROL_YETARLI_EMAS', async () => {
  for (const actor of [102, 103, 104, 109]) {
    await xato(() => saqla(actor, 1, ALOQA_AB, [{ resurs: 'f2', amallar: ['korish'], obyekt_id: 12 }]), 'TOMON_ROL_YETARLI_EMAS');
  }
  assert.equal(await bor(2, 1, 'f2', 'korish', 12), false, 'rad etilgan grant izsiz');
});
await it('grant RPC: a\'zo bo\'lmagan actor yoki begona kompaniya nomidan -> 42501; B boss A nomidan grant bera olmaydi', async () => {
  await xato(() => saqla(106, 1, ALOQA_AB, [{ resurs: 'f2', amallar: ['korish'], obyekt_id: 12 }]), 'faol a.zosi emas');
  await xato(() => saqla(105, 1, ALOQA_AB, [{ resurs: 'f2', amallar: ['korish'], obyekt_id: 12 }]), 'faol a.zosi emas');
});
await it('grant RPC validatsiya: begona obyekt/aloqa, aniq bitta doira, amal resursga mos, ochiq bo\'lmagan resurs', async () => {
  assert.equal((await saqla(101, 1, ALOQA_AB, [{ resurs: 'f2', amallar: ['korish'], obyekt_id: 21 }])).code, 'DOIRA_BEGONA', 'B obyektiga A grant bera olmaydi');
  assert.equal((await saqla(101, 1, ALOQA_AB, [{ resurs: 'f2', amallar: ['korish'], obyekt_id: 12, loyiha_id: 1 }])).code, 'DOIRA_KERAK', 'ikki doira');
  assert.equal((await saqla(101, 1, ALOQA_AB, [{ resurs: 'f2', amallar: ['korish'] }])).code, 'DOIRA_KERAK', 'doirasiz');
  assert.equal((await saqla(101, 1, ALOQA_AB, [{ resurs: 'obyekt_holat', amallar: ['tafsilot'], obyekt_id: 12 }])).code, 'AMAL_NOTOGRI');
  assert.equal((await saqla(101, 1, ALOQA_AB, [{ resurs: 'aosr', amallar: ['korish'], obyekt_id: 12 }])).code, 'RESURS_YOQ', 'faol emas resurs');
  assert.equal((await saqla(101, 1, ALOQA_AB, [{ resurs: 'f2', amallar: ['korish'], obyekt_id: 15 }])).code, 'DOIRA_BEGONA', 'yopiq obyekt (holat != faol)');
  assert.equal((await saqla(101, 1, ALOQA_AC, [{ resurs: 'f2', amallar: ['korish'], obyekt_id: 12 }])).code, 'HOLAT', 'handshake tugamagan aloqa');
  assert.equal((await saqla(101, 1, 999, [{ resurs: 'f2', amallar: ['korish'], obyekt_id: 12 }])).code, 'TOPILMADI');
  assert.equal((await saqla(105, 2, ALOQA_AB, [{ resurs: 'f2', amallar: ['korish'], obyekt_id: 21 }])).ok, true, 'B o\'z obyektiga qarshi tomonga grant beradi (qarama-qarshi yo\'nalish)');
  assert.equal(await bor(1, 2, 'f2', 'korish', 21), true, 'A endi B ning 21 ini F2 bo\'yicha ko\'radi');
  assert.equal(await bor(2, 1, 'f2', 'korish', 11), false, 'ammo B ning grantiga A ning obyekti kirmaydi');
  await db.exec(`update public.t2_tomon_grant set holat='bekor' where beruvchi_kompaniya_id=2`);
});
await it('loyiha doirasi: loyihadagi hamma obyekt, loyiha tashqarisi emas; shartnoma doirasi: faqat FAOL bog\'langan obyekt', async () => {
  assert.equal((await saqla(101, 1, ALOQA_AB, [{ resurs: 'hujjat', amallar: ['korish'], loyiha_id: 2 }, { resurs: 'f2', amallar: ['korish', 'tafsilot'], shartnoma_id: 1 }])).ok, true);
  assert.equal(await bor(2, 1, 'hujjat', 'korish', 13), true, 'loyiha 2 obyekti');
  assert.equal(await bor(2, 1, 'hujjat', 'korish', 11), false, 'loyiha 1 — berilmagan');
  assert.equal(await bor(2, 1, 'hujjat', 'korish', 14), false, 'loyihasiz obyekt');
  assert.equal(await bor(2, 1, 'hujjat', 'korish', 15), false, 'loyiha ichida lekin holat != faol');
  assert.equal(await bor(2, 1, 'f2', 'korish', 14), true, 'shartnoma bog\'i faol');
  assert.equal(await bor(2, 1, 'f2', 'tafsilot', 14), true);
  assert.equal(await bor(2, 1, 'f2', 'korish', 12), false, 'shartnomaga bog\'lanmagan');
  await db.exec(`update public.t2_shartnoma_bog set holat='bekor' where obyekt_id=14`);
  assert.equal(await bor(2, 1, 'f2', 'korish', 14), false, 'shartnoma bog\'i bekor -> doira yopiladi');
  await db.exec(`update public.t2_shartnoma_bog set holat='faol' where obyekt_id=14`);
});
await it('grant amallari = resurs amallari ∩ berilgan: grant korish bo\'lsa tafsilot yo\'q (resurs ruxsat bersa ham)', async () => {
  assert.equal((await saqla(101, 1, ALOQA_AB, [{ resurs: 'f2', amallar: ['korish'], obyekt_id: 12 }])).ok, true);
  assert.equal(await bor(2, 1, 'f2', 'korish', 12), true);
  assert.equal(await bor(2, 1, 'f2', 'tafsilot', 12), false);
});
await it('faol bo\'lmagan resurs (katalogda o\'chirilgan) mavjud grantga qaramay ruxsat bermaydi', async () => {
  await db.exec(`insert into public.t2_tomon_grant(aloqa_id,beruvchi_kompaniya_id,oluvchi_kompaniya_id,resurs,amallar,obyekt_id,berdi_actor_id) values (1,1,2,'aosr',array['korish'],11,101)`);
  assert.equal(await bor(2, 1, 'aosr', 'korish', 11), false);
  await db.exec(`delete from public.t2_tomon_grant where resurs='aosr'`);
  await db.exec(`update public.t2_tomon_resurs set faol=false where kalit='obyekt_holat'`);
  assert.equal(await bor(2, 1, 'obyekt_holat', 'korish', 11), false, 'resurs o\'chirildi -> grant ishlamaydi');
  await db.exec(`update public.t2_tomon_resurs set faol=true where kalit='obyekt_holat'`);
  assert.equal(await bor(2, 1, 'obyekt_holat', 'korish', 11), true);
});

// ───────────────────────── 5. C: bekor / to'xtatilgan / yopilgan / muddat ─────────────────────────
console.log('C. bekor qilingan va muddati o\'tgan grant ruxsatni olib tashlaydi');
await it('grant bekor (t2_tomon_grant_bekor_v1) -> ruxsat darhol yo\'qoladi; qolgan grantlar saqlanadi', async () => {
  const gid = await V(`select id from public.t2_tomon_grant where beruvchi_kompaniya_id=1 and resurs='obyekt_holat' and obyekt_id=11 and holat='faol'`);
  assert.equal(await bor(2, 1, 'obyekt_holat', 'korish', 11), true);
  assert.equal((await V('select public.t2_tomon_grant_bekor_v1(101,1,$1)', [gid])).ok, true);
  assert.equal(await bor(2, 1, 'obyekt_holat', 'korish', 11), false, 'bekor');
  assert.equal(await bor(2, 1, 'f2', 'korish', 12), true, 'boshqa grant tegmaydi');
  assert.equal((await V('select public.t2_tomon_grant_bekor_v1(101,1,$1)', [gid])).code, 'TOPILMADI', 'ikkinchi bekor — yo\'q');
});
await it('grantni faqat beruvchi boshqarish roli bekor qiladi: pto -> TOMON_ROL_YETARLI_EMAS; qarshi tomon (B boss) -> TOPILMADI; begona -> 42501', async () => {
  const gid = await V(`select id from public.t2_tomon_grant where beruvchi_kompaniya_id=1 and resurs='f2' and obyekt_id=12 and holat='faol'`);
  await xato(() => db.query('select public.t2_tomon_grant_bekor_v1(103,1,$1)', [gid]), 'TOMON_ROL_YETARLI_EMAS');
  assert.equal((await V('select public.t2_tomon_grant_bekor_v1(105,2,$1)', [gid])).code, 'TOPILMADI', 'oluvchi beruvchining grantini bekor qila olmaydi');
  await xato(() => db.query('select public.t2_tomon_grant_bekor_v1(105,1,$1)', [gid]), 'faol a.zosi emas');
  assert.equal(await bor(2, 1, 'f2', 'korish', 12), true, 'hech biri grantni o\'chirmadi');
});
await it('aloqa to\'xtatilgan/yopilgan/bekor -> ruxsat yo\'q; qayta faol (davom) -> grant qaytadan ishlaydi', async () => {
  for (const h of ['toxtatilgan', 'yopilgan', 'bekor', 'taklif']) {
    await holat(ALOQA_AB, h);
    assert.equal(await bor(2, 1, 'f2', 'korish', 12), false, 'aloqa ' + h);
  }
  await holat(ALOQA_AB, 'faol');
  assert.equal(await bor(2, 1, 'f2', 'korish', 12), true, 'davom');
});
await it('obyekt holati faol emas (yopilgan) -> grant ko\'rinishni bermaydi', async () => {
  await db.exec(`update public.t2_obyekt set holat='yopilgan' where id=12`);
  assert.equal(await bor(2, 1, 'f2', 'korish', 12), false);
  await db.exec(`update public.t2_obyekt set holat='faol' where id=12`);
  assert.equal(await bor(2, 1, 'f2', 'korish', 12), true);
});
await it('grant jadvalida muddat ustuni YO\'Q (holat faol|bekor): muddat qo\'shilsa bu test yangilanishi shart', async () => {
  const ustunlar = (await Q(`select column_name from information_schema.columns where table_schema='public' and table_name in ('t2_tomon_grant') order by ordinal_position`)).map(r => r.column_name);
  assert.deepEqual(ustunlar, ['id', 'aloqa_id', 'beruvchi_kompaniya_id', 'oluvchi_kompaniya_id', 'resurs', 'amallar', 'loyiha_id', 'obyekt_id', 'shartnoma_id', 'holat', 'berdi_actor_id', 'yaratildi', 'bekor_actor_id', 'bekor_vaqti']);
  assert.deepEqual((await Q(`select pg_get_constraintdef(oid) d from pg_constraint where conrelid='public.t2_tomon_grant'::regclass and contype='c' and pg_get_constraintdef(oid) like '%holat%'`)).map(r => r.d.replace(/\s+/g, ' ')),
    ["CHECK ((holat = ANY (ARRAY['faol'::text, 'bekor'::text])))"]);
});
skip('muddati o\'tgan grant ruxsatni yo\'qotadi', 'grantda muddat (expires/muddat) mexanizmi hali yo\'q — faqat qo\'lda bekor; muddat qo\'shilganda shu testni yoqing (BUG emas, bo\'shliq)');

// ───────────────────────── 6. D: vakil (texnadzor) — buyurtmachi ∩ pudratchi grant ─────────────────────────
console.log('D. vakolat: texnadzor faqat buyurtmachiga berilgan grant doirasi ichida');
const vakolat = (actor, komp, aloqa, ob, res, amal) => V('select public.t2_tomon_vakolat_ber_v1($1,$2,$3,$4,$5::text[],$6::text[],$7::uuid)', [actor, komp, aloqa, ob, res, amal, '00000000-0000-0000-0000-0000000000a1']);
await it('vakolatsiz texnadzor A obyektini ko\'rmaydi; B grantidan tashqari doira -> DOIRA_KENG', async () => {
  assert.equal(await bor(4, 1, 'f2', 'korish', 12), false);
  assert.equal((await vakolat(105, 2, ALOQA_BT, 12, ['f2', 'hujjat'], ['korish'])).code, 'DOIRA_KENG', 'hujjat 12 da B ga berilmagan');
  assert.equal((await vakolat(105, 2, ALOQA_BT, 11, ['obyekt_holat'], ['korish'])).code, 'DOIRA_KENG', 'obyekt_holat 11 grant bekor qilingan');
  assert.equal((await vakolat(105, 2, ALOQA_BT, 21, ['f2'], ['korish'])).code, 'OBYEKT_NOTOGRI', 'o\'z obyekti (egasi = beruvchi) emas');
  assert.equal((await vakolat(105, 2, ALOQA_BT, 12, ['f2'], ['yozish'])).code, 'DOIRA_NOTOGRI');
  await xato(() => vakolat(103, 1, ALOQA_BT, 12, ['f2'], ['korish']), 'faol a.zosi emas|TOMON_ROL_YETARLI_EMAS');
  assert.equal(await bor(4, 1, 'f2', 'korish', 12), false);
});
await it('B boss vakolat beradi -> T faqat shu obyekt/resurs/amalni oladi; qaror amali korish-vakolatda yo\'q', async () => {
  const r = await vakolat(105, 2, ALOQA_BT, 12, ['f2'], ['korish']);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(await bor(4, 1, 'f2', 'korish', 12), true, 'vakolat doirasi');
  assert.equal(await bor(4, 1, 'f2', 'tafsilot', 12), false, 'grantda korish, tafsilot yo\'q (kesishma)');
  assert.equal(await bor(4, 1, 'f2', 'qaror', 12), false, 'faqat korish vakolati');
  assert.equal(await bor(4, 1, 'f2', 'korish', 11), false, 'boshqa obyekt');
  assert.equal(await bor(4, 1, 'hujjat', 'korish', 12), false, 'boshqa resurs');
  assert.equal(await bor(3, 1, 'f2', 'korish', 12), false, 'begona C');
});
await it('buyurtmachining grantini A bekor qilsa T vakolati ham jonli ravishda yopiladi (kesishma)', async () => {
  const gid = await V(`select id from public.t2_tomon_grant where beruvchi_kompaniya_id=1 and resurs='f2' and obyekt_id=12 and holat='faol'`);
  await V('select public.t2_tomon_grant_bekor_v1(101,1,$1)', [gid]);
  assert.equal(await bor(2, 1, 'f2', 'korish', 12), false);
  assert.equal(await bor(4, 1, 'f2', 'korish', 12), false, 'vakolat B ning grantisiz ishlamaydi');
  await saqla(101, 1, ALOQA_AB, [{ resurs: 'f2', amallar: ['korish'], obyekt_id: 12 }]);
  assert.equal(await bor(4, 1, 'f2', 'korish', 12), true, 'grant tiklandi — vakolat qaytdi (vakolat yozuvi bekor bo\'lmagan)');
});
await it('vakolat bekor (faqat beruvchi boshqarish roli) -> T ruxsati yo\'q; boshqa kompaniya bekor qila olmaydi', async () => {
  const vid = await V(`select id from public.t2_tomon_vakolat where holat='faol' limit 1`);
  assert.equal((await V('select public.t2_tomon_vakolat_bekor_v1(101,1,$1)', [vid])).code, 'TOPILMADI', 'A (pudratchi) buyurtmachi vakolatini bekor qilolmaydi');
  await xato(() => db.query('select public.t2_tomon_vakolat_bekor_v1(111,2,$1)', [vid]), 'faol a.zosi emas');
  assert.equal(await bor(4, 1, 'f2', 'korish', 12), true);
  assert.equal((await V('select public.t2_tomon_vakolat_bekor_v1(105,2,$1)', [vid])).ok, true);
  assert.equal(await bor(4, 1, 'f2', 'korish', 12), false);
});

// ───────────────────────── 7. E: rol -> capability (t2_role_permissions_v2) ─────────────────────────
console.log('E. rol modeli: capability katalogi va rol xaritasi');
const golden = (() => { try { return JSON.parse(readFileSync(GOLDEN, 'utf8')); } catch { return null; } })();
const yigilgan = await (async () => {
  const katalog = (await V('select public.t2_permission_catalog_v2()')).slice().sort();
  const roller = ['superadmin', 'admin', 'boss', 'rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi',
    'omborchi', 'mexanik', 'kadr', 'taminotchi', 'usta', 'brigadir', 'haydovchi', 'inspektor', 'loyihachi', 'sotuvchi',
    'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert', 'qorovul', 'ishchi',
    'bosh_muhandis', 'smetachi', 'kassir', 'geodezist'];
  const out = {};
  for (const r of roller) out[r] = (await V('select public.t2_role_permissions_v2($1)', [r])).slice().sort();
  return { _izoh: 'HAQIQIY t2_role_permissions_v2/t2_permission_catalog_v2 chiqishi (pglite, migratsiyalarning eng oxirgi ta\'rifi). Qo\'lda tahrirlanmaydi: GOLDEN_YANGILA=1 node supabase/tests/tomon-rol-contract-pglite.mjs', katalog, roller: out };
})();
if (process.env.GOLDEN_YANGILA === '1') { writeFileSync(GOLDEN, JSON.stringify(yigilgan, null, 2) + '\n'); console.log('  golden yangilandi: ' + GOLDEN); }
const G = process.env.GOLDEN_YANGILA === '1' ? yigilgan : golden;
await it('golden fayl mavjud (rol -> capability), SQL chiqishiga TENG (o\'zgartirish — ataylab GOLDEN_YANGILA=1)', async () => {
  assert.ok(G, 'golden yo\'q: supabase/tests/lib/tomon-rol-golden.json');
  assert.deepEqual(yigilgan.katalog, G.katalog, 'capability katalogi o\'zgardi');
  assert.deepEqual(yigilgan.roller, G.roller, 'rol -> capability xaritasi o\'zgardi');
});
await it('rol bo\'yicha asosiy qoidalar (golden dan mustaqil, odam o\'qiydigan)', async () => {
  const R = yigilgan.roller;
  for (const r of ['boss', 'admin', 'superadmin']) assert.deepEqual(R[r], yigilgan.katalog, r + ' = butun katalog');
  for (const r of ['buyurtmachi', 'pudratchi', 'kuzatuvchi']) for (const c of ['object.write', 'project.write', 'document.write', 'f2.approve', 'f2.import', 'smeta.write', 'fakt.write', 'narx.write', 'financial.write', 'company.member.manage', 'company.profile.update', 'control.company.write'])
    assert.ok(!R[r].includes(c), r + ' da ' + c + ' bo\'lmasligi kerak');
  for (const r of ['buyurtmachi', 'pudratchi', 'kuzatuvchi']) for (const c of ['company.read', 'object.read', 'document.read', 'f2.read']) assert.ok(R[r].includes(c), r + ' o\'qiydi: ' + c);
  for (const c of ['f2.import', 'f2.prepare', 'f2.approve', 'f2.cancel', 'f2.correct']) { assert.ok(!R.bugalter.includes(c), 'buxgalter F2 yozmaydi: ' + c); assert.ok(R.pto.includes(c) && R.prorab.includes(c), 'pto/prorab F2: ' + c); }
  for (const r of Object.keys(R).filter(x => !['boss', 'admin', 'superadmin'].includes(x))) for (const c of ['company.member.manage', 'company.profile.update', 'control.company.write'])
    assert.ok(!R[r].includes(c), 'boshqaruv capability si faqat boss/admin/superadmin: ' + r + ' / ' + c);
  assert.ok(!R.usta.includes('financial.read') && !R.haydovchi.includes('object.read'), 'dala rollari moliyani ko\'rmaydi');
});
await it('noma\'lum/bo\'sh rol -> bo\'sh capability ro\'yxati (default = hech narsa)', async () => {
  for (const r of ['xakker', '', 'BOSS']) assert.deepEqual(await V('select public.t2_role_permissions_v2($1)', [r]), [], 'rol=' + JSON.stringify(r));
  assert.deepEqual(await V('select public.t2_role_permissions_v2(null)'), []);
});
await it('capability yo\'q rol rad etiladi: t2_require_permission_v2 PERMISSION_DENIED (kompaniya a\'zosi bo\'lsa ham)', async () => {
  const taqiq = [[102, 'f2.approve'], [102, 'object.write'], [102, 'fakt.write'], [103, 'company.member.manage'], [103, 'control.company.write'],
    [104, 'financial.read'], [104, 'object.write'], [109, 'company.member.manage']];
  for (const [u, c] of taqiq) {
    assert.equal(await V('select public.t2_permission_allowed_v2(1,$1,$2)', [u, c]), false, u + ' ' + c);
    await xato(() => db.query('select public.t2_require_permission_v2(1,$1,$2)', [u, c]), 'PERMISSION_DENIED');
  }
  for (const [u, c] of [[102, 'object.read'], [103, 'f2.approve'], [109, 'fakt.write'], [101, 'company.member.manage'], [104, 'fakt.read']]) assert.equal(await V('select public.t2_permission_allowed_v2(1,$1,$2)', [u, c]), true, u + ' ' + c);
  assert.equal(await V('select public.t2_permission_allowed_v2(1,101,$1)', ['nomalum.capability']), false, 'katalogda yo\'q capability hech kimga');
});
await it('individual rad (t2_azolik_ruxsat_qoshimcha berilgan=false) rol capability sini olib tashlaydi; berilgan=true ortiqcha beradi, katalogdan tashqari emas', async () => {
  await db.exec(`insert into public.t2_azolik_ruxsat_qoshimcha(azolik_id, ruxsat, berilgan) values (3,'f2.approve',false),(2,'object.write',true)`);
  assert.equal(await V('select public.t2_permission_allowed_v2(1,103,$1)', ['f2.approve']), false, 'pto: aniq rad');
  assert.equal(await V('select public.t2_permission_allowed_v2(1,102,$1)', ['object.write']), true, 'kuzatuvchi: aniq berilgan');
  assert.equal(await V('select public.t2_permission_allowed_v2(2,102,$1)', ['object.write']), false, 'lekin boshqa kompaniyada (a\'zo emas) — yo\'q');
  await db.exec(`delete from public.t2_azolik_ruxsat_qoshimcha`);
});
await it('tomon rol amallari: faqat boshqarish/taqdim/qaror/murojaat/izoh/korish; kuzatuvchi izoh yozmaydi, noma\'lum amal yopiq', async () => {
  const rok = (r, a) => V('select public._t2_tomon_rol_ok($1,$2)', [r, a]);
  for (const r of ['boss', 'admin', 'superadmin', 'rahbar', 'director']) assert.equal(await rok(r, 'boshqarish'), true, r);
  for (const r of ['pto', 'prorab', 'buyurtmachi', 'bugalter', 'kuzatuvchi', 'usta', 'texnadzor', '']) assert.equal(await rok(r, 'boshqarish'), false, r + ' boshqarmaydi');
  assert.equal(await rok('kuzatuvchi', 'izoh'), false); assert.equal(await rok('kuzatuvchi', 'korish'), true);
  assert.equal(await rok('buyurtmachi', 'qaror'), true); assert.equal(await rok('pto', 'qaror'), false);
  assert.equal(await rok('boss', 'nomalum_amal'), false);
});

// ───────────────────────── 8. xulosa ─────────────────────────
console.log(`\nOK: ${ok}, SKIP: ${skipped.length}${process.exitCode ? ', FAIL bor' : ''}`);
console.log('yuklangan haqiqiy ta\'riflar:\n  ' + log.join('\n  '));
