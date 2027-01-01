// PRETENZIYA-R9: t2_shartnoma_pretenziya_* kontrakti (pglite, sintetik ma'lumot).
// HAQIQIY: 20270303164200 (migratsiya, acceptance, rollback); ruxsat zanjiri (t2_role_permissions_v2, _catalog_v2, _azolik_permissions_v2, _allowed_v2, _require_v2);
//   outbox yozish/ishlov; dalil jadvallari DDL (t2_maydon_prostoy, t2_sub_akt*, t2_tomon_murojaat*, t2_foto_dalil, t2_shartnoma_hujjat, t2_shartnoma_tomon, _qoshimcha_bog).
// FIKSTURA (chegara): kompaniya/foydalanuvchi/obyekt/shartnoma/akt/hujjat reyestri jadvallari (kerakli ustunlar), a'zolik tekshiruvi, audit.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { jadvalDDL, songiTarif, iboralar, fayllar } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const MIG = '../migrations/20270303164200_t2_shartnoma_pretenziya_v1';
const sql = f => readFile(new URL(f, import.meta.url), 'utf8');
const q1 = async (s, p = []) => (await db.query(s, p)).rows[0];
let opN = 0; const OP = () => `00000000-0000-4000-8000-${String(++opN).padStart(12, '0')}`;
const soni = async (j, w = 'true') => Number((await q1(`select count(*) n from public.${j} where ${w}`)).n);
const rad = async (f, re) => { await db.exec('savepoint x'); await assert.rejects(f(), re); await db.exec('rollback to savepoint x'); };
const BOSS = 1, PTO = 2, YUR = 3, BUX = 4, KUZ = 5, OMB = 6, BEGONA = 9;
const saqla = async (a, m, { id = null, sh = 10, d = null, sabab = null, v = null, op = OP(), k = 1 } = {}) =>
  (await q1('select public.t2_shartnoma_pretenziya_saqla_v1($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9::uuid) r', [a, k, id, sh, m == null ? null : JSON.stringify(m), d && JSON.stringify(d), sabab, v, op])).r;
const holat = async (a, id, amal, v, m = {}, sabab = null, { op = OP(), k = 1 } = {}) =>
  (await q1('select public.t2_shartnoma_pretenziya_holat_v1($1,$2,$3,$4,$5::jsonb,$6,$7,$8::uuid) r', [a, k, id, amal, JSON.stringify(m), sabab, v, op])).r;
const summa = async (a, id, tur, s, v, { qqs = 'siz', asos = 'п. 7.2 договора', sabab = null, op = OP(), k = 1 } = {}) =>
  (await q1('select public.t2_shartnoma_pretenziya_summa_v1($1,$2,$3,$4,$5::numeric,$6,$7,$8,$9,$10::uuid) r', [a, k, id, tur, s, qqs, asos, sabab, v, op])).r;
const dalil = async (a, id, qosh, olish = [], { sabab = null, op = OP() } = {}) =>
  (await q1('select public.t2_shartnoma_pretenziya_dalil_v1($1,1,$2,$3::jsonb,$4::bigint[],$5,$6::uuid) r', [a, id, qosh && JSON.stringify(qosh), olish, sabab, op])).r;
const ol = async (id, a = BOSS, k = 1) => (await q1('select public.t2_shartnoma_pretenziya_ol_v1($1,$2,$3) r', [k, a, id])).r;
const royxat = async (sh = 10, a = BOSS, k = 1) => (await q1('select public.t2_shartnoma_pretenziya_royxat_v1($1,$2,$3) r', [k, a, sh])).r;
const manba = async (sh, ob, a = BOSS, k = 1) => (await q1('select public.t2_shartnoma_pretenziya_manba_v1($1,$2,$3,$4) r', [k, a, sh, ob])).r;
const PUL = ['talab_summa', 'talab_qqs', 'talab_asos', 'qabul_summa', 'qabul_qqs', 'qabul_asos'];

try {
  await db.exec(`begin;
    create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya (id bigint primary key, nom text, faol boolean not null default true);
    create table public.t2_foydalanuvchi (id bigint primary key, ism text, holat text not null default 'faol');
    create table public.t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, holat text not null default 'faol', rol text);
    create table public.t2_obyekt_foydalanuvchi_ruxsat (obyekt_id bigint, foydalanuvchi_id bigint, holat text not null default 'faol');
    create table public.t2_azolik_ruxsat_qoshimcha (azolik_id bigint, ruxsat text, berilgan boolean);
    create table public.t2_obyekt (id bigint primary key, kompaniya_id bigint references public.t2_kompaniya(id), nom text);
    create table public.t2_kontragent (id bigint primary key); create table public.t2_qator (id bigint primary key); create table public.t2_xarajat (id bigint primary key);
    create table public.t2_maydon_brigada (id bigint primary key); create table public.t2_tomon_aloqa (id bigint primary key); create table public.t2_tomon_taqdim (id bigint primary key);
    create table public.t2_lab_protokol (id bigint primary key); create table public.t2_aosr (id bigint primary key); create table public.t2_shartnoma_ds (id bigint primary key);
    create table public.t2_shartnoma (id bigint primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade, raqam text not null, nom text, turi text, asosiy boolean not null default true, holat text not null default 'faol');
    create table public.t2_shartnoma_bog (shartnoma_id bigint, obyekt_id bigint, holat text);
    create table public.t2_document_registry (id bigint primary key, kompaniya_id bigint, original_filename text, created_at timestamptz not null default now());
    create table public.t2_akt (id bigint primary key, obyekt_id bigint not null, kompaniya_id bigint, tur text not null, raqam text, oy date not null, sana date, hujjat_jami numeric, holat text not null, shartnoma_id bigint);
    create table public.t2_xat (id bigint primary key, kompaniya_id bigint, qabul_kompaniya_id bigint, obyekt_id bigint, javob_muddati date, holat text);
    create table public.t2_hujjat_zanjir (id bigint primary key, kompaniya_id bigint, obyekt_id bigint, holat text);
    create table public.t2_hujjat_zanjir_qadam (id bigint primary key, zanjir_id bigint, kompaniya_id bigint, holat text, muddat date);
    create table public.audit (k bigint, amal text, obyekt bigint references public.t2_obyekt(id), matn text, kim text);
    create function public.t2_audit_yoz(p_k bigint, p_amal text, p_tur text, p_id bigint, p_matn text, p_kim text, p_x text) returns void language sql as $f$ insert into public.audit values (p_k, p_amal, p_id, p_matn, p_kim) $f$;
    create function public.t2_platforma_superadmin(p_a bigint) returns boolean language sql stable as $f$ select false $f$;
    create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns text language plpgsql as $f$ declare r text;
    begin select rol into r from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and holat = 'faol'; if r is null then raise exception 'AZO_EMAS' using errcode = '42501'; end if; return r; end $f$;`);
  for (const n of ['t2_shartnoma_tomon', 't2_shartnoma_qoshimcha_bog', 't2_shartnoma_hujjat', 't2_maydon_prostoy', 't2_foto_dalil', 't2_tomon_murojaat_turi', 't2_tomon_murojaat', 't2_sub_topshiriq', 't2_sub_akt', 't2_sub_akt_qator',
    't2_onboarding_command_log', 't2_outbox', 't2_outbox_kursor', 't2_bildirishnoma', 't2_outbox_mavzu_ruxsat']) await db.exec(jadvalDDL(n)[0].sql);
  await db.exec(iboralar(fayllar.find(f => f.includes('t2_tomon_murojaat_v1'))).find(s => /^insert into public\.t2_tomon_murojaat_turi/i.test(s)));
  for (const [n, a] of [['t2_permission_catalog_v2', 0], ['t2_role_permissions_v2', 1], ['t2_azolik_permissions_v2', 1], ['t2_permission_allowed_v2', 3], ['t2_require_permission_v2', 3], ['t2_outbox_yoz', 11], ['t2_outbox_ishlov_v1', 2], ['_t2_obyekt_doira_ok', 3], ['_t2_topshiriq_doira', 3]])
    await db.exec(songiTarif(n, a).sql);
  await db.exec(songiTarif('t2_hujjat_eslatma_v1', 1, { gacha: '20270303164200' }).sql);
  const eskiEslatma = (await q1(`select prosrc s from pg_proc where proname = 't2_hujjat_eslatma_v1'`)).s;
  // Supabase'dagi sukut huquqlari: yangi jadvalga service_role ham ALL oladi — migratsiya o'zi olib tashlashi kerak.
  await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated, service_role');
  await db.exec(await sql(MIG + '.sql'));
  const acc = (await db.query(await sql(MIG + '.acceptance.sql'))).rows;
  assert.equal(acc.length, 8); for (const r of acc) assert.equal(r.ok, true, r.tekshiruv);

  await db.exec(`
    insert into public.t2_kompaniya values (1,'Pudrat-Test'),(2,'Boshqa-Test'),(3,'Sub-Test');
    insert into public.t2_foydalanuvchi select g, 'Kishi ' || g from generate_series(1, 9) g;
    insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (1,1,'boss'),(2,1,'pto'),(3,1,'yurist'),(4,1,'bugalter'),(5,1,'kuzatuvchi'),(6,1,'haydovchi'),(9,2,'boss');
    insert into public.t2_obyekt values (100,1,'O-100'),(101,1,'O-101'),(102,1,'O-102'),(200,2,'X-200');
    insert into public.t2_shartnoma (id,kompaniya_id,raqam,asosiy,holat) values (10,1,'A-10',true,'faol'),(11,1,'S-11',false,'faol'),(12,1,'B-12',true,'bekor'),(20,2,'X-20',true,'faol');
    insert into public.t2_shartnoma_bog values (10,100,'faol'),(10,101,'faol'),(10,102,'bekor'),(20,200,'faol');
    insert into public.t2_shartnoma_qoshimcha_bog (kompaniya_id,shartnoma_id,obyekt_id) values (1,11,100);
    insert into public.t2_shartnoma_tomon (kompaniya_id,shartnoma_id,rol,nom,inn,tartib) values (1,10,'Buyurtmachi','Buyurtmachi-Test','111',1),(1,10,'Pudratchi','Pudrat-Test',null,2),(1,11,'Subpudratchi','Sub-Test','333',1),(2,20,'Buyurtmachi','Begona-Test',null,1);
    insert into public.t2_maydon_prostoy (kompaniya_id,obyekt_id,sana,soat,sabab,javobgar,kim,holat,bekor_sabab) values
      (1,100,'2026-12-01',3.5,'front_yoq','buyurtmachi',2,'faol',null),(1,101,'2026-12-02',8,'buyurtmachi','buyurtmachi',2,'faol',null),(1,102,'2026-12-03',2,'texnika','pudratchi',2,'faol',null),
      (1,100,'2026-12-04',1,'texnika','pudratchi',2,'bekor','xato'),(2,200,'2026-12-05',4,'texnika','pudratchi',9,'faol',null);
    insert into public.t2_akt (id,obyekt_id,kompaniya_id,tur,raqam,oy,sana,hujjat_jami,holat,shartnoma_id) values
      (500,100,1,'f2','5','2026-11-01','2026-11-30',777123,'tasdiqlangan',null),(501,100,1,'f2','6','2026-12-01',null,1,'qoralama',10),(502,100,1,'f2','7','2026-12-01',null,1,'tasdiqlangan',11),(503,200,2,'f2','1','2026-12-01',null,1,'tasdiqlangan',20);
    insert into public.t2_tomon_aloqa values (1); insert into public.t2_qator values (1);
    insert into public.t2_tomon_murojaat (aloqa_id,turi,beruvchi_kompaniya_id,ijrochi_kompaniya_id,obyekt_id,sarlavha,beruvchi_actor_id,holat) values (1,'remark',2,1,100,'Yoriq bor',9,'ochiq'),(1,'remark',2,3,100,'Begona remark',9,'ochiq'),(1,'remark',2,1,102,'Boshqa obyekt',9,'ochiq');
    insert into public.t2_sub_akt (kompaniya_id,sub_kompaniya_id,aloqa_id,obyekt_id,oy,raqam,holat,kim_actor) values (1,3,1,100,'2026-11-01','SUB-1','qabul',1);
    insert into public.t2_sub_topshiriq (kompaniya_id,sub_kompaniya_id,aloqa_id,obyekt_id,qator_id,shartnoma_id,hajm,kim_actor) values (1,3,1,100,1,11,1,1);
    insert into public.t2_sub_akt_qator (sub_akt_id, topshiriq_id, hajm) values (1,1,1);
    insert into public.t2_document_registry values (900,1,'pretenziya.pdf'),(901,1,'javob.pdf'),(902,1,'oylik-maxfiy.xlsx'),(910,2,'begona.pdf');
    insert into public.t2_shartnoma_hujjat (kompaniya_id,shartnoma_id,document_id,tur) values (1,10,900,'ilova'),(1,10,901,'ilova');
    insert into public.t2_foto_dalil (kompaniya_id,obyekt_id,document_id,actor_id,sana) values (1,100,900,2,'2026-12-01');`);
  const b = await q1(`select b::text bugun, (b + 1)::text ertaga, (b + 2)::text indin, (b + 3)::text uch, (b - 1)::text kecha, (b - 10)::text on_kun, (b - 40)::text eski from (select (now() at time zone 'Asia/Tashkent')::date b) x`);
  const M = (p = {}) => ({ yonalish: 'bizdan', mavzu: 'kechikish', tomon_nom: 'Buyurtmachi-Test', tomon_rol: 'Buyurtmachi', matn: 'Не передан фронт работ', talab: 'Передать фронт', ...p });
  const kod = async (...x) => (await saqla(...x)).code;

  // 1. Rad etishlar - hech narsa yozilmaydi
  assert.equal(await kod(YUR, M({ yonalish: null })), 'YONALISH_KERAK');
  assert.equal(await kod(YUR, M({ mavzu: 'penya' })), 'MAVZU_KERAK');
  assert.equal(await kod(YUR, M({ matn: ' ' })), 'MATN_KERAK');
  assert.equal(await kod(YUR, M({ matn: 'x'.repeat(4001) })), 'MATN_UZUN');
  assert.equal(await kod(YUR, M({ tomon_nom: 'Begona-Test' })), 'TOMON_NOT_FOUND');                 // boshqa shartnoma tomoni
  assert.equal(await kod(YUR, M({ tomon_nom: 'Pudrat-Test', tomon_rol: 'Pudratchi' })), 'TOMON_OZIMIZ');  // o'zimizga pretenziya yo'q
  assert.equal(await kod(YUR, M({ obyekt_id: 102 })), 'OBYEKT_SHARTNOMADA_EMAS');                   // bog' bekor qilingan
  assert.equal(await kod(YUR, M({ obyekt_id: 200 })), 'OBYEKT_SHARTNOMADA_EMAS');                   // boshqa kompaniya
  assert.equal(await kod(YUR, M({ masul_id: 9 })), 'MASUL_AZO_EMAS');
  assert.equal(await kod(YUR, M({ xat_document_id: 902 })), 'HUJJAT_NOT_FOUND');                    // shartnomaga bog'lanmagan fayl nomi sizib chiqmaydi
  assert.equal(await kod(YUR, M({ talab_summa: 100 })), 'SUMMA_ALOHIDA');                           // pul bu yo'ldan o'tmaydi
  assert.equal(await kod(YUR, M({ yonalish: 'bizga' })), 'SANA_KERAK');
  assert.equal(await kod(YUR, M({ yonalish: 'bizga', sana: b.ertaga })), 'SANA_KELAJAKDA');
  assert.equal(await kod(YUR, M({ yonalish: 'bizga', sana: b.bugun, javob_muddati: b.kecha })), 'MUDDAT_SANADAN_OLDIN');
  assert.equal(await kod(YUR, M(), { sh: 20 }), 'SHARTNOMA_NOT_FOUND');
  assert.equal(await kod(YUR, M(), { sh: 12 }), 'SHARTNOMA_BEKOR');
  assert.equal(await kod(YUR, M(), { op: null }), 'OPERATION_ID_REQUIRED');
  await rad(() => saqla(BUX, M()), /PERMISSION_DENIED/); await rad(() => saqla(KUZ, M()), /PERMISSION_DENIED/); await rad(() => saqla(BEGONA, M()), /AZO_EMAS/);
  assert.equal(await kod(YUR, M({ masul_id: KUZ })), 'MASUL_RUXSAT_YOQ');                           // pretenziyani o'qiy olmaydigan odam mas'ul bo'lmaydi
  // Dalil: yurist to'xtalishni (fakt.read) va aktni (f2.read) o'zi biriktira olmaydi; begona/bekor/boshqa obyekt yozuvi topilmaydi
  const D = (tur, id) => [{ tur, id }];
  assert.equal(await kod(YUR, M(), { d: D('prostoy', 1) }), 'DALIL_RUXSAT_YOQ');
  assert.equal(await kod(YUR, M(), { d: D('akt', 500) }), 'DALIL_RUXSAT_YOQ');
  for (const id of [3, 4, 5]) assert.equal(await kod(PTO, M(), { d: D('prostoy', id) }), 'DALIL_TOPILMADI');       // bog'lanmagan obyekt, bekor, begona
  assert.equal(await kod(PTO, M({ obyekt_id: 100 }), { d: D('prostoy', 2) }), 'DALIL_TOPILMADI');  // obyekt tanlangan - faqat o'sha obyektniki
  for (const id of [501, 502, 503]) assert.equal(await kod(PTO, M(), { d: D('akt', id) }), 'DALIL_TOPILMADI');     // qoralama, boshqa shartnoma, begona
  for (const id of [2, 3]) assert.equal(await kod(PTO, M(), { d: D('murojaat', id) }), 'DALIL_TOPILMADI');
  assert.equal(await kod(PTO, M(), { d: D('hujjat', 902) }), 'DALIL_TOPILMADI');
  assert.equal(await kod(PTO, M(), { d: D('sub_akt', 1) }), 'DALIL_TOPILMADI');                    // subpudrat shartnomasiniki
  assert.equal(await kod(PTO, M(), { d: D('oylik', 1) }), 'DALIL_NOTOGRI');
  for (const j of ['t2_shartnoma_pretenziya', 't2_shartnoma_pretenziya_tarix', 't2_onboarding_command_log', 'audit']) assert.equal(await soni(j), 0, j);

  // 2. PTO bitta amalda to'xtalishlar bilan qoralama ochadi
  const op1 = OP();
  const r1 = await saqla(PTO, M({ obyekt_id: null, masul_id: YUR }), { d: [{ tur: 'prostoy', id: 1 }, { tur: 'prostoy', id: 2 }, { tur: 'prostoy', id: 1 }, { tur: 'akt', id: 500 }, { tur: 'murojaat', id: 1 }, { tur: 'foto', id: 1 }], op: op1 });
  assert.deepEqual([r1.ok, r1.holat, r1.versiya, r1.dalil_soni, r1.yangi], [true, 'qoralama', 1, 5, true]);
  const P = r1.id;
  assert.deepEqual(await saqla(PTO, M({ matn: 'boshqa' }), { op: op1 }), r1);                       // takror - ikkinchi yozuv yo'q
  assert.equal(await kod(BOSS, M(), { op: op1 }), 'OPERATION_ID_BAND');                             // birovning operatsiyasi
  assert.equal(await kod(PTO, M({ tomon_nom: 'Sub-Test' }), { op: op1, sh: 11 }), 'OPERATION_ID_BAND');
  assert.equal(await kod(PTO, M(), { op: op1, id: P, v: 1 }), 'OPERATION_ID_BAND');                 // yaratish va tahrir aralashmaydi
  assert.deepEqual([await soni('t2_shartnoma_pretenziya'), await soni('t2_shartnoma_pretenziya_dalil')], [1, 5]);
  let x = await ol(P);
  assert.deepEqual([x.pretenziya.holat, x.pretenziya.sana, x.pretenziya.tomon_inn, x.pretenziya.masul, x.pretenziya.talab_summa, x.summa_korinadi], ['qoralama', null, '111', 'Kishi 3', null, true]);
  const m1 = x.dalillar.find(d => d.tur === 'prostoy' && d.manba_id === 1).malumot;
  assert.deepEqual([m1.sana, Number(m1.soat), m1.sabab, m1.javobgar, m1.obyekt, m1.amalda], ['2026-12-01', 3.5, 'front_yoq', 'buyurtmachi', 'O-100', true]);
  assert.deepEqual([x.dalillar.find(d => d.tur === 'akt').malumot.raqam, x.dalillar.find(d => d.tur === 'murojaat').malumot.sarlavha], ['5', 'Yoriq bor']);
  assert.doesNotMatch(JSON.stringify(x), /777123/);                                                // akt summasi hech kimga qaytmaydi

  // 3. Yurist qoralamani sababsiz tuzatadi (dalilni o'qiydi); eskirgan versiya rad; obyekt dalil bor paytda almashmaydi
  assert.equal((await ol(P, YUR)).dalillar.length, 5);
  assert.equal(await kod(YUR, M(), { id: P, v: 7 }), 'STALE_VERSION');
  assert.equal(await kod(YUR, M({ obyekt_id: 100, masul_id: YUR }), { id: P, v: 1 }), 'DALIL_BOR');
  let r = await saqla(YUR, M({ raqam: 'П-1', sana: b.kecha, masul_id: YUR }), { id: P, v: 1 });
  assert.deepEqual([r.versiya, (await ol(P)).pretenziya.sana], [2, null]);                          // qoralamada sana yozilmaydi
  assert.equal((await saqla(YUR, M({ raqam: 'П-1', masul_id: YUR }), { id: P, v: 2 })).ozgarish_yoq, true);

  // 4. Pul: yurist na ko'radi, na yozadi; buxgalter yozadi; asossiz/manfiy/0 yo'q; audit va tarixda sizib chiqmaydi
  await rad(() => summa(YUR, P, 'talab', 500, 2), /PERMISSION_DENIED/); await rad(() => summa(PTO, P, 'talab', 500, 2), /PERMISSION_DENIED/);
  for (const s of [0, -5, 'NaN']) assert.equal((await summa(BUX, P, 'talab', s, 2)).code, 'SUMMA_NOTOGRI');
  assert.equal((await summa(BUX, P, 'talab', 500, 2, { asos: ' ' })).code, 'ASOS_KERAK');
  for (const q of [null, '', 'ha', 'QQS']) assert.equal((await summa(BUX, P, 'talab', 500, 2, { qqs: q })).code, 'QQS_KERAK');      // QQS belgisi taxmin qilinmaydi
  assert.equal((await summa(BUX, P, 'qabul', 500, 2)).code, 'QABUL_JAVOBSIZ');
  assert.equal((await summa(BUX, P, 'talab', '1234567.89', 2, { asos: 'п. 7.2: 45 дней' })).versiya, 3);
  assert.equal((await summa(BUX, P, 'talab', 987654.5, 3, { asos: 'пересчёт' })).ok, true);         // qoralamada sababsiz
  x = await ol(P); assert.deepEqual([Number(x.pretenziya.talab_summa), x.pretenziya.talab_asos, x.pretenziya.versiya], [987654.5, 'пересчёт', 4]);
  for (const a of [YUR, PTO]) {
    const y = await ol(P, a), z = await royxat(10, a);
    assert.equal(y.summa_korinadi, false); for (const k of PUL) assert.equal(k in y.pretenziya, false, k);
    assert.doesNotMatch(JSON.stringify([y, z]), /987654|1234567|пересчёт|45 дней|talab_summa":|qabul_summa":|_qqs/);
    assert.equal(y.tarix.some(h => h.amal === 'talab_summa' && !('ozgarish' in h)), true);
  }
  assert.doesNotMatch((await q1(`select string_agg(matn, ' ') m from public.audit`)).m, /987654|1234567|пересчёт/);
  assert.doesNotMatch((await q1(`select string_agg(natija::text, ' ') m from public.t2_onboarding_command_log`)).m, /987654|1234567|пересчёт/);

  // 4a. O'qish: document.write yoki financial.read. Haqiqiy rol katalogi: document.read bor, lekin ikkalasi ham yo'q rollar pretenziya matnini hech bir yo'l bilan olmaydi
  {
    const HAMMA = ['boss', 'admin', 'superadmin', 'rahbar', 'director', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'omborchi', 'mexanik', 'kadr', 'taminotchi', 'usta', 'brigadir', 'haydovchi',
      'inspektor', 'loyihachi', 'sotuvchi', 'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert', 'qorovul', 'ishchi'];
    await db.exec(`insert into public.t2_foydalanuvchi select 100 + g, 'Rol ' || g from generate_series(1, ${HAMMA.length}) g`);
    for (const [i, rol] of HAMMA.entries()) await db.query('insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values ($1, 1, $2)', [101 + i, rol]);
    const oqiydi = [], eski = [];
    for (const [i, rol] of HAMMA.entries()) {
      const a = 101 + i; await db.exec('savepoint x');
      try { const q = [await royxat(10, a), await ol(P, a), await manba(10, null, a)]; assert.deepEqual(q.map(z => z.ok), [true, true, true]); oqiydi.push(rol); await db.exec('release savepoint x'); }
      catch (e) { assert.match(String(e.message), /PERMISSION_DENIED/, rol); await db.exec('rollback to savepoint x'); for (const f of [() => royxat(10, a), () => royxat(null, a), () => ol(P, a), () => manba(10, null, a), () => manba(null, 100, a)]) await rad(f, /PERMISSION_DENIED/); }
      if ((await q1(`select 'document.read' = any (public.t2_role_permissions_v2($1)) r`, [rol])).r) eski.push(rol);
    }
    assert.deepEqual(oqiydi, ['boss', 'admin', 'superadmin', 'rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'yurist']);
    assert.deepEqual(eski.filter(q => !oqiydi.includes(q)), ['pudratchi', 'kuzatuvchi', 'omborchi', 'mexanik', 'kadr', 'taminotchi', 'usta', 'brigadir', 'inspektor', 'loyihachi', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert']);
    assert.deepEqual(oqiydi.filter(q => !eski.includes(q)), []);                                      // hech bir rol yangi huquq olmadi
    // YOZISH: document.write bor, lekin shartnoma ishi emas (laborant, ekspert, loyihachi, mehnat muhofazasi) - uch amal ham yopiq, hech narsa yozilmaydi; kerakli odamlarda ochiq
    const yozadi = [], hujjat = []; const oldin = await soni('t2_shartnoma_pretenziya_tarix');
    for (const [i, rol] of HAMMA.entries()) {
      const a = 101 + i; if ((await q1(`select 'document.write' = any (public.t2_role_permissions_v2($1)) r`, [rol])).r) hujjat.push(rol);
      const amallar = [() => saqla(a, null, { id: P, v: 9999 }), () => holat(a, P, 'topshir', 9999), () => dalil(a, P, null, [999999], { sabab: 'sinov' })];
      await db.exec('savepoint y'); let ochiq = true;
      try { await amallar[1](); await db.exec('rollback to savepoint y'); } catch (e) { await db.exec('rollback to savepoint y'); ochiq = !/PERMISSION_DENIED/.test(String(e.message)); }
      if (ochiq) yozadi.push(rol); else for (const f of amallar) await rad(f, /PERMISSION_DENIED/);
    }
    assert.deepEqual(yozadi, ['boss', 'admin', 'superadmin', 'pto', 'prorab', 'yurist']);
    assert.deepEqual(hujjat.filter(q => !yozadi.includes(q)), ['loyihachi', 'laborant', 'mehnat_muhofaza', 'ekspert']);
    assert.equal(await soni('t2_shartnoma_pretenziya_tarix'), oldin);
    // shaxsiy ruxsat: document.write ning o'zi yetmaydi, project.write bilan birga - o'qiydi; mas'ul nomzodlari ham faqat o'qiy oladiganlar
    const usta = 101 + HAMMA.indexOf('usta'); await db.query(`insert into public.t2_azolik_ruxsat_qoshimcha select id, 'document.write', true from public.t2_azolik where foydalanuvchi_id = $1`, [usta]);
    await rad(() => royxat(10, usta), /PERMISSION_DENIED/);
    await db.query(`insert into public.t2_azolik_ruxsat_qoshimcha select id, 'project.write', true from public.t2_azolik where foydalanuvchi_id = $1`, [usta]); assert.equal((await royxat(10, usta)).ok, true);
    const nomzod = (await manba(10, null, PTO)).azolar.map(q => q.id); assert.equal(nomzod.includes(usta), true); assert.equal(nomzod.includes(101 + HAMMA.indexOf('brigadir')), false);
    await db.exec('delete from public.t2_azolik_ruxsat_qoshimcha; delete from public.t2_azolik where foydalanuvchi_id > 100');
  }

  // 5. Holatlar. Qoralamaga javob/yopish yo'q; topshirish sanasi kelajakda emas
  assert.equal((await holat(YUR, P, 'javob', 4, { natija: 'rad', sana: b.bugun })).code, 'HOLAT_MOS_EMAS');
  assert.equal((await holat(YUR, P, 'topshir', 4, {})).code, 'SANA_KERAK');
  assert.equal((await holat(YUR, P, 'topshir', 4, { sana: b.ertaga })).code, 'SANA_KELAJAKDA');
  assert.equal((await holat(YUR, P, 'topshir', 4, { sana: b.kecha, javob_muddati: b.on_kun })).code, 'MUDDAT_SANADAN_OLDIN');
  assert.equal((await holat(YUR, P, 'yubor', 4)).code, 'AMAL_NOTOGRI');
  await rad(() => holat(BUX, P, 'topshir', 4, { sana: b.kecha }), /PERMISSION_DENIED/); await rad(() => holat(BEGONA, P, 'topshir', 4, { sana: b.kecha }), /AZO_EMAS/);
  const op5 = OP();
  r = await holat(YUR, P, 'topshir', 4, { sana: b.on_kun, javob_muddati: b.kecha }, null, { op: op5 });
  assert.deepEqual([r.holat, r.versiya], ['ochiq', 5]);
  assert.deepEqual(await holat(YUR, P, 'topshir', 4, { sana: b.on_kun }, null, { op: op5 }), r);
  assert.equal((await holat(YUR, P, 'bekor', 5, {}, 'xato', { op: op5 })).code, 'OPERATION_ID_BAND');
  // O'sha odam boshqa kompaniyada ham a'zo: u yerdan 1-kompaniya natijasi qaytmaydi (1-kompaniyadan ketgan bo'lsa ham o'zining eski javobini olmaydi)
  await db.exec(`savepoint ikki; insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (${YUR}, 2, 'yurist')`);
  assert.deepEqual(await holat(YUR, P, 'topshir', 4, {}, null, { op: op5, k: 2 }), { ok: false, code: 'OPERATION_ID_BAND' }); await db.exec('rollback to savepoint ikki');
  // topshirilgandan keyin tuzatish faqat sabab bilan (matn, summa, dalil olish)
  const T = p => M({ raqam: 'П-1', sana: b.on_kun, javob_muddati: b.kecha, masul_id: YUR, ...p });
  assert.equal(await kod(YUR, T({ matn: 'Boshqa matn' }), { id: P, v: 5 }), 'SABAB_KERAK');
  assert.equal((await saqla(YUR, T({ matn: 'Boshqa matn' }), { id: P, v: 5, sabab: 'Imlo xatosi' })).versiya, 6);
  assert.equal((await summa(BUX, P, 'talab', 1000, 6)).code, 'SABAB_KERAK');
  assert.equal((await summa(BUX, P, 'talab', 1000, 6, { sabab: 'Akt bo‘yicha' })).versiya, 7);
  const dId = (await ol(P)).dalillar.find(d => d.tur === 'foto').id;
  assert.equal((await dalil(YUR, P, null, [dId])).code, 'SABAB_KERAK');
  assert.deepEqual((({ qoshildi, olindi }) => [qoshildi, olindi])(await dalil(YUR, P, [{ tur: 'hujjat', id: 900 }, { tur: 'murojaat', id: 1 }], [dId], { sabab: 'Boshqa foto' })), [1, 1]);
  assert.equal((await ol(P)).pretenziya.versiya, 7);                                                // dalil versiyani oshirmaydi

  // 6. Muddat: o'tgan / yaqin (2 kun) / uzoq / muddatsiz; kompaniya bo'yicha ro'yxat faqat ochiqlar
  const kel = async (p, o) => (await saqla(YUR, M({ yonalish: 'bizga', sana: b.on_kun, ...p }), o)).id;
  const Y = await kel({ javob_muddati: b.indin, mavzu: 'sifat' }), U = await kel({ javob_muddati: b.uch }), N = await kel({});
  const S = await kel({ tomon_nom: 'Sub-Test', tomon_rol: 'Subpudratchi', mavzu: 'tolov_kechikishi' }, { sh: 11 });
  assert.equal((await dalil(PTO, S, [{ tur: 'sub_akt', id: 1 }])).qoshildi, 1);
  let l = await royxat(null, YUR);
  assert.deepEqual(l.qatorlar.map(q => [q.id, q.kechikkan, q.yaqin]), [[P, true, false], [Y, false, true], [U, false, false], [S, false, false], [N, false, false]]);
  assert.deepEqual([l.jami, l.soni, l.yozish], [null, 5, true]);
  assert.equal((await royxat(null, BEGONA, 2)).soni, 0); assert.equal((await royxat(10, BEGONA, 2)).code, 'SHARTNOMA_NOT_FOUND'); assert.equal((await ol(P, BEGONA, 2)).code, 'PRETENZIYA_NOT_FOUND');

  // 7. Eslatma: mavjud mavzu, kuniga bir marta, mas'ulga ham boradi; payload da pul/matn yo'q; muddati 30 kundan oshgan - yo'q
  const E = await kel({ sana: b.eski, javob_muddati: b.eski });
  const esl = async () => (await q1('select public.t2_hujjat_eslatma_v1(2) r')).r.hodisa;
  assert.equal(await esl(), 2); await esl();
  const o = (await db.query(`select mavzu, entity_jadval, entity_id::int id, payload, foydalanuvchi_idlar u from public.t2_outbox order by entity_id`)).rows;
  assert.deepEqual(o.map(q => [q.mavzu, q.entity_jadval, q.id, q.u.map(Number)]), [['hujjat.muddat_otdi', 't2_shartnoma_pretenziya', P, [YUR]], ['hujjat.muddat_yaqin', 't2_shartnoma_pretenziya', Y, []]]);
  assert.deepEqual(o[0].payload, { pretenziya_id: P, shartnoma_id: 10, muddat: b.kecha });
  // Mas'ulning o'qish huquqi keyin olingan bo'lsa unga eslatma bormaydi (ochib bo'lmaydigan havola); rahbariyat eslatmasi qoladi
  await db.exec(`savepoint masul; update public.t2_azolik set rol = 'usta' where foydalanuvchi_id = ${YUR}; delete from public.t2_outbox`); await esl();
  assert.deepEqual((await db.query('select foydalanuvchi_idlar u from public.t2_outbox')).rows.map(q => q.u), [[], []]); await db.exec('rollback to savepoint masul');
  await db.exec(`update public.t2_outbox set yaratildi = now() - interval '5 minutes'`); await db.query('select public.t2_outbox_ishlov_v1()');
  const kim = (await db.query(`select foydalanuvchi_id::int u, count(*)::int n from public.t2_bildirishnoma group by 1 order by 1`)).rows.map(q => [q.u, q.n]);
  assert.deepEqual(kim, [[BOSS, 2], [PTO, 2], [YUR, 1]]);                                            // yurist faqat mas'ul bo'lganini oladi

  // 8. Javob, tan olingan summa, tuzatish
  assert.equal((await holat(YUR, P, 'javob', 7, { natija: 'ha', sana: b.bugun })).code, 'NATIJA_KERAK');
  assert.equal((await holat(YUR, P, 'javob', 7, { natija: 'qisman', sana: b.eski })).code, 'JAVOB_SANADAN_OLDIN');
  assert.equal((await holat(YUR, P, 'javob', 7, { natija: 'qisman', sana: b.kecha, document_id: 902 })).code, 'HUJJAT_NOT_FOUND');
  assert.equal((await holat(YUR, P, 'javob', 7, { natija: 'qisman', sana: b.kecha, matn: 'Частично', document_id: 901 })).holat, 'javob_berildi');
  assert.equal((await summa(BUX, P, 'qabul', 1000.01, 8)).code, 'QABUL_TALABDAN_KOP');
  assert.equal((await summa(BUX, P, 'qabul', 400, 8, { asos: 'ответ № 3' })).versiya, 9);
  assert.equal((await summa(BUX, P, 'talab', 399, 9, { sabab: 'kamaytirish' })).code, 'QABUL_TALABDAN_KOP');
  // Belgilar har xil - solishtirilmaydi va o'tkazilmaydi: talab 1000 (QQS siz), tan olingan 1120 (QQS bilan) saqlanadi; belgi bir xillashsa - qoida yana ishlaydi
  await db.exec('savepoint qqs');
  assert.equal((await summa(BUX, P, 'qabul', 1120, 9, { qqs: 'bilan', sabab: 'Javobda QQS bilan' })).versiya, 10);
  x = await ol(P); assert.deepEqual([Number(x.pretenziya.talab_summa), x.pretenziya.talab_qqs, Number(x.pretenziya.qabul_summa), x.pretenziya.qabul_qqs], [1000, 'siz', 1120, 'bilan']);
  assert.deepEqual(x.tarix[0].ozgarish.qqs, { eski: 'siz', yangi: 'bilan' });
  assert.equal((await summa(BUX, P, 'talab', 1000, 10, { qqs: 'bilan', sabab: 'Belgi xato edi' })).code, 'QABUL_TALABDAN_KOP');
  assert.equal((await summa(BUX, P, 'qabul', 1120, 10, { qqs: 'siz', sabab: 'Belgi xato edi' })).code, 'QABUL_TALABDAN_KOP');
  assert.equal((await summa(BUX, P, 'talab', 2000, 10, { qqs: 'bilan' })).code, 'SABAB_KERAK');     // belgining o'zi ham sabab bilan almashadi
  let jq = (await royxat(10, BUX)).jami.find(q => q.yonalish === 'bizdan'); assert.deepEqual([Number(jq.talab_qqs_siz), jq.talab_qqs_bilan, jq.qabul_qqs_siz, Number(jq.qabul_qqs_bilan)], [1000, null, null, 1120]);
  await db.exec('rollback to savepoint qqs');
  assert.equal((await holat(YUR, P, 'javob', 9, { natija: 'rad', sana: b.kecha })).code, 'SABAB_KERAK');
  assert.equal((await holat(YUR, P, 'javob', 9, { natija: 'rad', sana: b.kecha }, 'Noto‘g‘ri kiritilgan')).code, 'QABUL_SUMMA_BOR');
  assert.equal((await summa(BUX, P, 'qabul', null, 9, { sabab: 'Javob rad ekan' })).versiya, 10);
  assert.equal((await holat(YUR, P, 'javob', 10, { natija: 'rad', sana: b.kecha }, 'Noto‘g‘ri kiritilgan')).versiya, 11);
  assert.equal((await summa(BUX, P, 'qabul', 5, 11)).code, 'QABUL_JAVOBSIZ');
  x = await ol(P); assert.deepEqual([x.pretenziya.javob_natija, x.pretenziya.qabul_summa, x.pretenziya.qabul_qqs, x.pretenziya.javob_fayl], ['rad', null, null, null]);

  // 9. Yopish / qayta ochish / bekor - sabab bilan; yopilgani o'zgarmaydi
  assert.equal((await holat(YUR, P, 'yop', 11)).code, 'SABAB_KERAK');
  assert.equal((await holat(YUR, P, 'yop', 11, {}, 'Sudga berildi')).holat, 'yopildi');
  assert.equal(await kod(YUR, T({ matn: 'yana' }), { id: P, v: 12, sabab: 'xato' }), 'HOLAT_YOPIQ');
  assert.equal((await summa(BUX, P, 'talab', 1, 12, { sabab: 'xato' })).code, 'HOLAT_YOPIQ'); assert.equal((await dalil(PTO, P, [{ tur: 'prostoy', id: 1 }])).code, 'HOLAT_YOPIQ');
  assert.equal((await holat(YUR, P, 'bekor', 12, {}, 'xato')).code, 'HOLAT_MOS_EMAS');
  assert.equal((await holat(YUR, P, 'qayta_och', 12, {}, 'Yangi javob')).holat, 'javob_berildi');
  assert.equal((await holat(YUR, E, 'bekor', 1, {}, 'Takror kiritilgan')).holat, 'bekor');
  assert.equal((await holat(YUR, E, 'qayta_och', 2, {}, 'xato')).code, 'HOLAT_MOS_EMAS');
  assert.deepEqual((await ol(P)).tarix.map(h => h.amal), ['qayta_ochildi', 'yopildi', 'javob', 'qabul_summa', 'qabul_summa', 'javob', 'dalil', 'talab_summa', 'tuzatildi', 'topshirildi', 'talab_summa', 'talab_summa', 'tuzatildi', 'yaratildi']);
  assert.deepEqual((await ol(P)).tarix.find(h => h.amal === 'tuzatildi').ozgarish.matn, { eski: 'Не передан фронт работ', yangi: 'Boshqa matn' });

  // 9a. Umumiy audit jurnalini document.read bor har kim o'qiydi (t2_audit_reestr, t2_hodisa_lenta): u yerda matn ham, sabab ham, summa ham yo'q; sabab - tarixda
  const aud = (await q1(`select string_agg(matn, ' ') m from public.audit`)).m;
  assert.doesNotMatch(aud, /Sudga|Yangi javob|Noto‘g‘ri|Takror kiritilgan|фронт|Boshqa matn|Imlo|sabab/); assert.match(aud, new RegExp(`pretenziya=${P} shartnoma=10 amal=yop javob_berildi->yopildi`));
  assert.equal((await ol(P)).tarix.find(h => h.amal === 'yopildi').sabab, 'Sudga berildi');

  // 10. Jami: faqat ma'lum summalar, noma'lumlar soni alohida; yo'nalish, holat va QQS belgisi aralashmaydi. Kelgan ochiqlar (QQS siz): 200 + 50.5 = 250.5, bittasi QQS bilan 112, bittasi noma'lum
  await summa(BUX, Y, 'talab', 200, 1); await summa(BUX, U, 'talab', 50.5, 1);
  const K = await kel({ matn: 'QQS bilan kelgan talab' }); await summa(BUX, K, 'talab', 112, 1, { qqs: 'bilan' });
  l = await royxat(10, BUX); const j = (y, h) => l.jami.find(q => q.yonalish === y && q.holat === h);
  assert.deepEqual([Number(j('bizga', 'ochiq').talab_qqs_siz), Number(j('bizga', 'ochiq').talab_qqs_bilan), j('bizga', 'ochiq').talab_malum, j('bizga', 'ochiq').talab_nomalum, j('bizga', 'ochiq').qabul_qqs_siz, j('bizga', 'ochiq').qabul_nomalum], [250.5, 112, 3, 1, null, 0]);
  assert.equal(l.jami.some(q => 'talab_summa' in q || 'qabul_summa' in q), false);                  // aralash jami umuman yo'q
  assert.deepEqual(l.qatorlar.filter(q => q.talab_summa != null && q.yonalish === 'bizga').map(q => [q.id, q.talab_qqs]), [[K, 'bilan'], [U, 'siz'], [Y, 'siz']]);
  assert.deepEqual([Number(j('bizdan', 'javob_berildi').talab_qqs_siz), j('bizdan', 'javob_berildi').qabul_nomalum, j('bizga', 'bekor').soni], [1000, 0, 1]);
  assert.deepEqual((await royxat(10, YUR)).jami.find(q => q.yonalish === 'bizga' && q.holat === 'ochiq'), { yonalish: 'bizga', holat: 'ochiq', soni: 4 });

  // 11. Manba: obyekt bo'yicha shartnomalar; ruxsat yo'q dalil turi NULL (bo'sh ro'yxat emas); pul yo'q
  x = await manba(null, 100, PTO);
  assert.deepEqual(x.shartnomalar.map(s => [s.id, s.obyektlar.map(o2 => o2.id), s.tomonlar.map(t => t.biz)]), [[10, [100, 101], [false, true]], [11, [100], [false]]]);
  x = await manba(10, null, PTO);
  assert.deepEqual([x.dalillar.prostoy.map(d => d.id), x.dalillar.akt.map(d => d.id), x.dalillar.sub_akt, x.dalillar.murojaat.map(d => d.id), x.dalillar.foto.length, x.dalillar.hujjat.map(d => d.id)], [[2, 1], [500], [], [1], 1, [901, 900]]);
  assert.doesNotMatch(JSON.stringify(x), /777123/); assert.deepEqual((await manba(11, null, PTO)).dalillar.sub_akt.map(d => d.id), [1]);
  x = await manba(10, null, YUR); assert.deepEqual([x.dalillar.prostoy, x.dalillar.akt, x.dalillar.murojaat.length, x.azolar.length], [null, null, 1, 4]);
  x = await manba(10, null, BUX); assert.deepEqual([x.yozish, x.azolar, x.dalillar.murojaat], [false, [], null]);
  assert.equal((await manba(20, null)).code, 'SHARTNOMA_NOT_FOUND'); assert.equal((await manba(null, 200)).code, 'OBYEKT_NOT_FOUND');

  // 12. Manba yozuvi keyin bekor qilinsa - dalil qoladi, «amalda emas» deb belgilanadi
  await db.exec(`update public.t2_maydon_prostoy set holat = 'bekor', bekor_sabab = 'xato' where id = 1`);
  assert.equal((await ol(P)).dalillar.find(d => d.tur === 'prostoy' && d.manba_id === 1).malumot.amalda, false);

  // 12a. Obyekt doirasi: CHEK - PTO, faqat 101-obyekt biriktirilgan. 100-obyekt pretenziyasini na ko'radi, na o'zgartiradi; dalil har doim o'z obyekti bo'yicha
  {
    const CHEK = 7, CHBUX = 8;
    await db.exec(`insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (7,1,'pto'),(8,1,'bugalter'); insert into public.t2_obyekt_foydalanuvchi_ruxsat (obyekt_id, foydalanuvchi_id) values (101,7),(101,8);
      update public.t2_maydon_prostoy set holat = 'faol', bekor_sabab = null where id = 1;
      insert into public.t2_foto_dalil (kompaniya_id,obyekt_id,document_id,actor_id,sana) values (1,101,901,2,'2026-12-02');`);
    const f101 = Number((await q1(`select max(id) n from public.t2_foto_dalil`)).n);
    const p100 = (await saqla(PTO, M({ obyekt_id: 100, matn: 'Faqat yuzinchi obyekt' }), { d: D('prostoy', 1) })).id, p101 = (await saqla(PTO, M({ obyekt_id: 101 }), { d: D('prostoy', 2) })).id;
    const umumiy = (await saqla(PTO, M(), { d: [{ tur: 'prostoy', id: 1 }, { tur: 'prostoy', id: 2 }, { tur: 'akt', id: 500 }, { tur: 'murojaat', id: 1 }, { tur: 'foto', id: 1 }, { tur: 'hujjat', id: 900 }] })).id;
    // yopiq obyekt pretenziyasi: o'qish, tuzatish, holat, dalil, summa - rad
    assert.equal((await ol(p100, CHEK)).code, 'DOIRA_YOQ'); assert.equal((await ol(p100, PTO)).ok, true);
    assert.equal(await kod(CHEK, M({ obyekt_id: 100, matn: 'yangi matn' }), { id: p100, v: 1 }), 'DOIRA_YOQ'); assert.equal((await holat(CHEK, p100, 'bekor', 1, {}, 'kerak emas')).code, 'DOIRA_YOQ');
    assert.equal((await dalil(CHEK, p100, D('hujjat', 900))).code, 'DOIRA_YOQ'); assert.equal((await summa(CHBUX, p100, 'talab', 5, 1)).code, 'DOIRA_YOQ');
    assert.equal(await kod(CHEK, M({ obyekt_id: 100 })), 'DOIRA_YOQ'); assert.equal((await manba(10, 100, CHEK)).code, 'DOIRA_YOQ'); assert.equal((await manba(null, 100, CHEK)).code, 'DOIRA_YOQ');
    // o'z obyekti va obyektsiz pretenziya - ishlaydi; ro'yxat va jami yopig'ini qo'shmaydi, sonini aytadi
    assert.equal((await ol(p101, CHEK)).ok, true); assert.equal((await saqla(CHEK, M({ obyekt_id: 101, matn: 'Aniqlangan matn' }), { id: p101, v: 1 })).versiya, 2); assert.equal((await summa(CHBUX, p101, 'talab', 700, 2)).ok, true);
    // doirasi toraygan odam: eski operation_id ham javob bermaydi
    { const op = OP(); assert.equal((await dalil(CHEK, p101, D('hujjat', 900), [], { op })).qoshildi, 1); await db.exec('savepoint tor; update public.t2_obyekt_foydalanuvchi_ruxsat set obyekt_id = 100 where foydalanuvchi_id = 7');
      assert.deepEqual(await dalil(CHEK, p101, D('hujjat', 900), [], { op }), { ok: false, code: 'OPERATION_ID_BAND' }); await db.exec('rollback to savepoint tor'); assert.equal((await dalil(CHEK, p101, D('hujjat', 900), [], { op })).qoshildi, 1); }
    const hamma = await royxat(10), y = await royxat(10, CHEK);
    assert.deepEqual([hamma.yopiq_soni, y.yopiq_soni, hamma.soni - y.soni, y.qatorlar.some(q => q.id === p100), y.qatorlar.some(q => q.id === p101), y.qatorlar.some(q => q.id === umumiy)], [0, 1, 1, false, true, true]);
    assert.equal(y.jami.reduce((n, q) => n + q.soni, 0), y.soni); assert.doesNotMatch(JSON.stringify(y), /yuzinchi/);
    // obyektsiz pretenziyada yopiq obyekt dalili: bor, lekin mazmunsiz
    const dal = async a => Object.fromEntries((await ol(umumiy, a)).dalillar.map(q => [q.tur + q.manba_id, q.malumot]));
    const c = await dal(CHEK), b2 = await dal(BOSS);
    assert.deepEqual([c.prostoy1, c.akt500, c.murojaat1, c.foto1], [{ yopiq: true }, { yopiq: true }, { yopiq: true }, { yopiq: true }]);
    assert.deepEqual([c.prostoy2.obyekt, c.hujjat900.fayl, b2.prostoy1.obyekt, b2.akt500.raqam], ['O-101', 'pretenziya.pdf', 'O-100', '5']); assert.doesNotMatch(JSON.stringify(c), /O-100|Yoriq/);
    // yopiq obyekt yozuvini biriktirib ham, olib ham bo'lmaydi; o'zinikini - mumkin
    const p2 = (await saqla(CHEK, M({ matn: 'Obyektsiz' }))).id;
    for (const q of [D('prostoy', 1), D('akt', 500), D('murojaat', 1), D('foto', 1)]) { assert.equal((await dalil(CHEK, p2, q)).code, 'DALIL_DOIRA_YOQ', q[0].tur); assert.equal(await kod(CHEK, M(), { d: q }), 'DALIL_DOIRA_YOQ'); }
    assert.equal((await dalil(CHEK, p2, [{ tur: 'prostoy', id: 2 }, { tur: 'foto', id: f101 }, { tur: 'hujjat', id: 900 }])).qoshildi, 3);
    const yopiqId = (await ol(umumiy)).dalillar.find(q => q.tur === 'akt').id; assert.equal((await dalil(CHEK, umumiy, null, [yopiqId])).code, 'DALIL_DOIRA_YOQ'); assert.equal((await dalil(PTO, umumiy, null, [yopiqId])).olindi, 1);
    const n = await manba(10, null, CHEK);
    assert.deepEqual([n.shartnomalar[0].obyektlar.map(q => q.id), n.dalillar.prostoy.map(q => q.id), n.dalillar.akt, n.dalillar.murojaat, n.dalillar.foto.map(q => q.id), n.dalillar.hujjat.length], [[101], [2], [], [], [f101], 2]);
    assert.doesNotMatch(JSON.stringify(n), /O-100|Yoriq/);
  }

  // 12b. Shartnoma bekor qilingan: yangi pretenziya yo'q, ochig'i esa to'liq ishlaydi
  {
    const a = (await saqla(PTO, M({ yonalish: 'bizga', obyekt_id: 101, sana: b.on_kun }))).id, c = (await saqla(PTO, M())).id;
    await db.exec(`update public.t2_shartnoma set holat = 'bekor' where id = 10`);
    assert.equal(await kod(PTO, M()), 'SHARTNOMA_BEKOR');
    const n = await manba(10, null, PTO); assert.deepEqual([n.shartnomalar.map(q => [q.id, q.bekor]), n.dalillar.prostoy.length > 0, n.azolar.length > 0], [[[10, true]], true, true]);
    assert.deepEqual((await manba(null, 101, PTO)).shartnomalar, []);                                // obyekt bo'yicha yangi qoralama uchun - taklif qilinmaydi
    assert.equal((await manba(11, null, PTO)).shartnomalar[0].bekor, false);
    assert.equal((await saqla(PTO, M({ obyekt_id: 101, sana: b.on_kun, matn: 'Tuzatilgan matn' }), { id: a, v: 1, sabab: 'Imlo' })).versiya, 2);
    assert.equal((await dalil(PTO, a, D('prostoy', 2))).qoshildi, 1);
    assert.equal((await holat(PTO, a, 'javob', 2, { natija: 'rad', sana: b.kecha, document_id: 901 })).holat, 'javob_berildi'); assert.equal((await holat(PTO, a, 'yop', 3, {}, 'Kelishildi')).holat, 'yopildi');
    assert.equal((await holat(PTO, c, 'bekor', 1, {}, 'Kerak emas')).holat, 'bekor');
    await db.exec(`update public.t2_shartnoma set holat = 'faol' where id = 10`);
  }

  // 13. Shlyuz o'qishni GET (read only) bilan chaqiradi
  await db.exec('commit; begin transaction read only;');
  for (const f of [royxat(), royxat(null), ol(P), manba(10, null)]) assert.equal((await f).ok, true);
  await db.exec('commit; begin;');

  // 14. Rollback: yozuv bor - to'xtaydi; bo'sh - o'chadi va eslatma eski tanasiga aynan qaytadi; qayta qo'llanadi (ikki marta ham)
  const rb = await sql(MIG + '.rollback.sql');
  await rad(() => db.exec(rb), /ROLLBACK_TOXTADI/);
  await db.exec('delete from public.t2_shartnoma_pretenziya'); await db.exec(rb);
  assert.equal((await q1(`select count(*)::int n from pg_proc where proname like '%shartnoma_pretenziya%'`)).n, 0);
  assert.equal((await q1(`select prosrc s from pg_proc where proname = 't2_hujjat_eslatma_v1'`)).s, eskiEslatma);
  await db.exec(await sql(MIG + '.sql')); await db.exec(await sql(MIG + '.sql'));
  console.log('shartnoma-pretenziya-pglite: OK');
} catch (e) { console.error(e); process.exit(1); } finally { await db.close?.(); }
