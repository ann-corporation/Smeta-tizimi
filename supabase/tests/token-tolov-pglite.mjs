// T2-TOKEN-TOLOV-001 — pglite: Payme/Click onlayn to'lov: holat mashinasi, daftar idempotentligi (bir tranzaksiya = bitta kredit),
// summa/buyurtma tekshiruvi, bajarilgandan keyin bekor rad, qo'lda tasdiq bilan to'qnashuv yo'q, audit, huquqlar, acceptance, rollback.
// REAL migratsiya matnlari ishlatiladi (daftar, buyurtma, yarat, hal_qil, audit trigger, yangi migratsiya); faqat tashqi chegara (a'zolik, kompaniya) — fixture.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const M = '../migrations/';
const NEW = '20270212004930_t2_token_tolov_v1';
const extract = (src, start, end) => {
  const a = src.indexOf(start); assert.ok(a >= 0, 'topilmadi: ' + start);
  const b = src.indexOf(end, a); assert.ok(b > a, 'oxiri topilmadi: ' + end);
  return src.slice(a, b + end.length);
};
let checks = 0; const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const u = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const pto = await sql(M + '20261105270000_t2_pto_tijorat_v1.sql');
const tolov = await sql(M + '20261105310000_t2_token_narx_v2_tolov.sql');
const bosh = await sql(M + '20261105300000_t2_boshqaruv_panel_v1.sql');
const sa = await sql(M + '20260914120000_t2_platforma_superadmin_context_v1.sql');
const azo = await sql(M + '20260830052000_t2_company_storage_foundation_v1.sql');
const audit = await sql(M + '20270212004900_t2_audit_toliq_v1.sql');
const yangi = await sql(M + NEW + '.sql');
const acceptance = await sql(M + NEW + '.acceptance.sql');
const rollback = await sql(M + NEW + '.rollback.sql');

async function baza() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key, inn text, telefon text, faol boolean default true);
    create table public.t2_foydalanuvchi(id bigint primary key, login text, email text, telefon text, holat text default 'faol');
    create table public.t2_azolik(id bigint generated always as identity primary key, kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text);
    create table public.t2_audit_log(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, kim text, amal_turi text, modul text, tafsilot text, oldin jsonb, keyin jsonb, yaratilgan_vaqt timestamptz default now());
    create function public.t2_audit_yoz(k bigint, amal text, tur text, o bigint, izoh text, kim text, ip text) returns void language sql as
      'insert into public.t2_audit_log(kompaniya_id, kim, amal_turi, modul, tafsilot) values ($1,$6,$2,$3,$5)';
    insert into public.t2_kompaniya(id) values (1),(2),(123);
    insert into public.t2_foydalanuvchi(id, login) values (7,'a'),(8,'b'),(99,'sa');
    insert into public.t2_azolik(kompaniya_id, foydalanuvchi_id, rol, holat) values (1,7,'boss','faol'),(2,8,'boss','faol'),(1,99,'superadmin','faol'),(123,99,'superadmin','faol');`);
  await db.exec(extract(azo, 'create or replace function public.t2_actor_kompaniya_azo_tekshir', 'end $$;'));
  await db.exec(extract(sa, 'create or replace function public.t2_platforma_superadmin', '$$;'));
  await db.exec(extract(bosh, 'create or replace function public._t2_boshqaruv_tekshir', 'end $$;'));
  await db.exec(extract(tolov, 'create table if not exists public.t2_token_paket (', 'revoke all on public.t2_token_paket from anon, authenticated;'));
  await db.exec(`insert into public.t2_token_paket(kod, nom, token, narx_som, tartib) values ('p500','500 token',500,50000,1),('p1100','1 100 token',1100,100000,2);`);
  await db.exec(extract(tolov, 'create table if not exists public.t2_tolov_sorov (', 'revoke all on public.t2_tolov_sorov from anon, authenticated;'));
  await db.exec(extract(pto, 'create table if not exists public.t2_token_harakat (', 'for each row execute function public.t2_token_harakat_ozgarmas_trg();'));
  await db.exec(extract(pto, 'create or replace function public.t2_token_balans', 'where kompaniya_id = p_kompaniya_id $$;'));
  await db.exec(extract(tolov, 'create or replace function public.t2_tolov_sorov_yarat_v1', 'end $$;'));
  await db.exec(extract(tolov, 'create or replace function public.t2_tolov_hal_qil_v1', 'end $$;'));
  await db.exec(extract(audit, 'create or replace function public._t2_audit_qisqa_v1', 'end $$;'));
  await db.exec(extract(audit, 'create or replace function public.t2_audit_toliq_trigger', 'end $$;'));
  await db.exec(yangi);
  return db;
}
const mk = (db) => ({
  q: async (s, p = []) => (await db.query(s, p)).rows,
  r: async (s, p = []) => (await db.query(`select ${s} r`, p)).rows[0].r,
  xato: async (f) => { try { await f(); } catch (e) { return String(e.message); } return null; },
});

// ═══ 1. Asosiy oqim ═══
{
  const db = await baza(); const { q, r, xato } = mk(db);
  const balans = async (k = 1) => Number((await q('select public.t2_token_balans($1) b', [k]))[0].b);
  const kredit = async (op) => Number((await q('select count(*)::int c from public.t2_token_harakat where operation_id = md5($1)::uuid', [op]))[0].c);

  // buyurtma: placeholder narxda onlayn buyurtma YO'Q
  eq((await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p1100', 'payme', $1)`, [u(1)])).code, 'PAKET_NARX_PLACEHOLDER', 'placeholder narx — onlayn buyurtma yo\'q');
  eq((await r(`public.t2_token_tolov_paket_holat_v1()`)).map((x) => x.placeholder), [true, true], 'paketlar placeholder');
  ok(await xato(() => q(`select public.t2_token_tolov_paket_narx_v1(7, 'p1100', 1100, 100000)`)) !== null, 'oddiy foydalanuvchi narx qo\'ya olmaydi');
  eq((await r(`public.t2_token_tolov_paket_narx_v1(99, 'p1100', 1100, 100000)`)).ok, true, 'egasi narxni tasdiqladi');
  eq((await r(`public.t2_token_tolov_paket_holat_v1()`)).map((x) => x.placeholder), [true, false], 'p1100 placeholder=false');
  ok(await xato(() => q(`select public.t2_token_tolov_onlayn_yarat_v1(8, 1, 'p1100', 'payme', $1)`, [u(2)])) !== null, 'begona kompaniya a\'zosi buyurtma yarata olmaydi');
  eq((await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p1100', 'otkazma', $1)`, [u(3)])).code, 'USUL_NOTOGRI', 'onlayn faqat payme/click');
  const b1 = await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p1100', 'payme', $1)`, [u(4)]);
  eq([b1.ok, b1.summa_tiyin, b1.token, b1.holat], [true, 10000000, 1100, 'kutilmoqda'], 'buyurtma: summa tiyinda butun son');
  const b1t = await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p1100', 'payme', $1)`, [u(4)]);
  eq([b1t.takror, b1t.sorov_id], [true, b1.sorov_id], 'buyurtma operation_id bo\'yicha idempotent');
  const O = b1.sorov_id; const T = b1.summa_tiyin;

  // Payme: CheckPerform
  eq((await r(`public.t2_token_payme_tekshir_v1($1, $2)`, [O, T])).allow, true, 'check ok');
  eq((await r(`public.t2_token_payme_tekshir_v1($1, $2)`, [O, T + 1])).code, 'SUMMA_NOTOGRI', 'check: noto\'g\'ri summa');
  eq((await r(`public.t2_token_payme_tekshir_v1(999999, $1)`, [T])).code, 'ORDER_YOQ', 'check: buyurtma yo\'q');
  // Create
  eq((await r(`public.t2_token_payme_yarat_v1('tx1', 1700000000000, $1, $2)`, [O, T + 5])).code, 'SUMMA_NOTOGRI', 'create: noto\'g\'ri summa');
  const c1 = await r(`public.t2_token_payme_yarat_v1('tx1', 1700000000000, $1, $2)`, [O, T]);
  eq([c1.ok, c1.holat], [true, 'yaratildi'], 'create ok');
  const c1b = await r(`public.t2_token_payme_yarat_v1('tx1', 1700000000000, $1, $2)`, [O, T]);
  eq([c1b.tr, c1b.yaratildi_ms], [c1.tr, c1.yaratildi_ms], 'create takror: o\'sha tranzaksiya va vaqt');
  eq((await r(`public.t2_token_payme_yarat_v1('tx2', 1700000000001, $1, $2)`, [O, T])).code, 'ORDER_BAND', 'bir buyurtmaga ikkinchi faol tranzaksiya yo\'q');
  // Perform: ikki marta — bitta kredit
  eq(await balans(), 0, 'perform oldidan balans 0');
  const p1 = await r(`public.t2_token_payme_bajar_v1('tx1')`);
  eq([p1.ok, p1.holat], [true, 'bajarildi'], 'perform ok');
  eq(await balans(), 1100, 'balans +1100');
  const p2 = await r(`public.t2_token_payme_bajar_v1('tx1')`);
  eq([p2.holat, p2.bajarildi_ms], ['bajarildi', p1.bajarildi_ms], 'perform takror: o\'sha vaqt');
  eq([await balans(), await kredit('payme:tx1')], [1100, 1], 'ikki perform — bitta kredit (operation_id = md5(payme:tx))');
  const led = (await q(`select tur, miqdor::text m, meta from public.t2_token_harakat where operation_id = md5('payme:tx1')::uuid`))[0];
  eq([led.tur, Number(led.m), led.meta.sorov_id, led.meta.provayder], ['toldirish', 1100, O, 'payme'], 'daftar: toldirish, meta.sorov_id');
  eq((await q('select holat from public.t2_tolov_sorov where id = $1', [O]))[0].holat, 'tasdiqlandi', 'buyurtma tasdiqlandi');
  eq((await r(`public.t2_token_payme_tekshir_v1($1, $2)`, [O, T])).code, 'TOLANGAN', 'to\'langan buyurtmaga yangi tranzaksiya yo\'q');
  eq((await r(`public.t2_token_payme_yarat_v1('tx3', 1, $1, $2)`, [O, T])).code, 'TOLANGAN', 'create: to\'langan buyurtma');
  // qo'lda tasdiq bilan to'qnashuv: ikki marta kredit YO'Q
  eq((await r(`public.t2_tolov_hal_qil_v1(99, $1, 'tasdiqlandi', null)`, [O])).takror, true, 'qo\'lda tasdiq to\'langan buyurtmada takror (kredit yo\'q)');
  eq((await r(`public.t2_tolov_hal_qil_v1(99, $1, 'rad', 'xato')`, [O])).code, 'ALLAQACHON_HAL_QILINGAN', 'to\'langan buyurtmani rad etib bo\'lmaydi');
  eq(await balans(), 1100, 'balans o\'zgarmadi');
  // Cancel: bajarilgandan keyin RAD (qaytaradigan mavjud funksiya yo'q), balans o'zgarmaydi, audit bor
  eq((await r(`public.t2_token_payme_bekor_v1('tx1', 5)`)).code, 'BEKOR_MUMKIN_EMAS', 'bajarilgandan keyin bekor — -31007');
  eq(await balans(), 1100, 'bekor so\'rovi balansni o\'zgartirmadi');
  ok((await q(`select 1 from public.t2_audit_log where amal_turi = 'tolov_bekor_rad'`)).length === 1, 'bekor-rad auditda');
  eq((await r(`public.t2_token_payme_holat_v1('tx1')`)).holat, 'bajarildi', 'check transaction');
  eq((await r(`public.t2_token_payme_holat_v1('yoq')`)).code, 'TR_YOQ', 'check: yo\'q tranzaksiya');
  eq((await r(`public.t2_token_payme_bajar_v1('yoq')`)).code, 'TR_YOQ', 'perform: yo\'q tranzaksiya');

  // Yangi buyurtma: yaratildi -> bekor -> qayta yaratish
  const b2 = (await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p1100', 'payme', $1)`, [u(5)])).sorov_id;
  await r(`public.t2_token_payme_yarat_v1('tx4', 1, $1, $2)`, [b2, T]);
  const k1 = await r(`public.t2_token_payme_bekor_v1('tx4', 3)`);
  eq([k1.holat, k1.sabab], ['bekor', 3], 'cancel (bajarilmagan) ok');
  const k2 = await r(`public.t2_token_payme_bekor_v1('tx4', 9)`);
  eq([k2.holat, k2.sabab, k2.bekor_ms], ['bekor', 3, k1.bekor_ms], 'cancel takror: o\'sha natija');
  eq((await r(`public.t2_token_payme_bajar_v1('tx4')`)).code, 'BAJARIB_BOLMAYDI', 'bekor qilinganni bajarib bo\'lmaydi');
  eq((await r(`public.t2_token_payme_yarat_v1('tx4', 1, $1, $2)`, [b2, T])).code, 'BAJARIB_BOLMAYDI', 'bekor tranzaksiya qayta yaratilmaydi');
  eq((await r(`public.t2_token_payme_yarat_v1('tx5', 2, $1, $2)`, [b2, T])).ok, true, 'bekordan keyin yangi tranzaksiya mumkin');
  // 12 soat muddati
  await db.exec(`alter table public.t2_token_tolov_tranzaksiya disable trigger t2_token_tolov_tr_holat;
    update public.t2_token_tolov_tranzaksiya set yaratildi_ms = yaratildi_ms - 43200001 where tashqi_id = 'tx5';
    alter table public.t2_token_tolov_tranzaksiya enable trigger t2_token_tolov_tr_holat;`);
  eq((await r(`public.t2_token_payme_bajar_v1('tx5')`)).code, 'BAJARIB_BOLMAYDI', '12 soatdan keyin perform yo\'q');
  eq([(await r(`public.t2_token_payme_holat_v1('tx5')`)).holat, (await r(`public.t2_token_payme_holat_v1('tx5')`)).sabab], ['bekor', 4], 'muddat tugagan — sabab 4');
  eq(await balans(), 1100, 'bekor/muddat balansga tegmadi');
  // GetStatement
  const st = await r(`public.t2_token_payme_royxat_v1(0, 9999999999999)`);
  eq(st.tranzaksiyalar.map((x) => x.tashqi_id), ['tx5', 'tx1', 'tx4'], 'statement: payme tranzaksiyalari yaratilgan vaqt tartibida (tx5 muddati orqaga surilgan)');
  eq((await r(`public.t2_token_payme_royxat_v1(0, 1)`)).tranzaksiyalar, [], 'statement: oraliqdan tashqari yo\'q');

  // Click
  const b3 = await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p500', 'click', $1)`, [u(6)]);
  // p500 placeholder: narx tasdiqlanmagan
  eq(b3.code, 'PAKET_NARX_PLACEHOLDER', 'p500 hali placeholder');
  await r(`public.t2_token_tolov_paket_narx_v1(99, 'p500', 500, 50000)`);
  const b4 = await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p500', 'click', $1)`, [u(7)]);
  const CT = b4.summa_tiyin; eq(CT, 5000000, 'click buyurtma tiyin');
  eq((await r(`public.t2_token_click_tayyorla_v1('c1', 'pd1', $1, $2)`, [b4.sorov_id, CT - 1])).code, 'SUMMA_NOTOGRI', 'prepare: noto\'g\'ri summa');
  eq((await r(`public.t2_token_click_tayyorla_v1('c1', 'pd1', 999999, $1)`, [CT])).code, 'ORDER_YOQ', 'prepare: buyurtma yo\'q');
  eq((await r(`public.t2_token_click_tayyorla_v1('c1', 'pd1', $1, $2)`, [O, T])).code, 'ORDER_YOQ', 'prepare: payme buyurtmasi click orqali to\'lanmaydi');
  const pr = await r(`public.t2_token_click_tayyorla_v1('c1', 'pd1', $1, $2)`, [b4.sorov_id, CT]);
  eq(pr.ok, true, 'prepare ok');
  eq((await r(`public.t2_token_click_tayyorla_v1('c1', 'pd1', $1, $2)`, [b4.sorov_id, CT])).tr, pr.tr, 'prepare takror: o\'sha prepare id');
  eq((await r(`public.t2_token_click_yakunla_v1('c1', $1, $2, $3, 0)`, [Number(pr.tr) + 1, b4.sorov_id, CT])).code, 'TR_YOQ', 'complete: prepare id mos emas');
  eq((await r(`public.t2_token_click_yakunla_v1('c1', $1, $2, $3, 0)`, [pr.tr, b4.sorov_id, CT + 1])).code, 'SUMMA_NOTOGRI', 'complete: noto\'g\'ri summa');
  eq(await balans(), 1100, 'complete oldidan balans o\'zgarmagan');
  eq((await r(`public.t2_token_click_yakunla_v1('c1', $1, $2, $3, 0)`, [pr.tr, b4.sorov_id, CT])).ok, true, 'complete ok');
  eq((await r(`public.t2_token_click_yakunla_v1('c1', $1, $2, $3, 0)`, [pr.tr, b4.sorov_id, CT])).code, 'TOLANGAN', 'complete takror: -4');
  eq([await balans(), await kredit('click:c1')], [1600, 1], 'click: bitta kredit');
  eq((await r(`public.t2_token_click_tayyorla_v1('c2', 'pd2', $1, $2)`, [b4.sorov_id, CT])).code, 'TOLANGAN', 'to\'langan buyurtmaga prepare yo\'q');
  // Click: foydalanuvchi bekor qildi (error < 0) va eski prepare yopilishi
  const b5 = await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p500', 'click', $1)`, [u(8)]);
  const pa = await r(`public.t2_token_click_tayyorla_v1('c3', 'pd3', $1, $2)`, [b5.sorov_id, CT]);
  const pb = await r(`public.t2_token_click_tayyorla_v1('c4', 'pd4', $1, $2)`, [b5.sorov_id, CT]);
  eq((await r(`public.t2_token_click_yakunla_v1('c3', $1, $2, $3, 0)`, [pa.tr, b5.sorov_id, CT])).code, 'BEKOR', 'eski prepare yopilgan');
  eq((await r(`public.t2_token_click_yakunla_v1('c4', $1, $2, $3, -5017)`, [pb.tr, b5.sorov_id, CT])).code, 'BEKOR', 'click xato bilan complete — bekor');
  eq(await balans(), 1600, 'bekor click balansga tegmadi');
  eq((await r(`public.t2_token_click_yakunla_v1('c4', $1, $2, $3, 0)`, [pb.tr, b5.sorov_id, CT])).code, 'BEKOR', 'bekor tranzaksiya qayta bajarilmaydi');

  // Qo'lda tasdiq birinchi: keyin payme to'lamaydi
  const b6 = (await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p500', 'payme', $1)`, [u(9)])).sorov_id;
  eq((await r(`public.t2_tolov_hal_qil_v1(99, $1, 'tasdiqlandi', null)`, [b6])).ok, true, 'qo\'lda tasdiq');
  eq((await r(`public.t2_token_payme_yarat_v1('tx6', 1, $1, $2)`, [b6, CT])).code, 'TOLANGAN', 'qo\'lda tasdiqlangan buyurtmaga provayder to\'lovi yo\'q');
  eq(await balans(), 2100, 'faqat bitta kredit (qo\'lda)');

  // Tashlab ketilgan onlayn buyurtma (24 soat, tranzaksiyasiz) keyingi buyurtmada yopiladi; faol tranzaksiyali yopilmaydi
  const eski = (await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p500', 'click', $1)`, [u(10)])).sorov_id;
  const faol = (await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p500', 'payme', $1)`, [u(11)])).sorov_id;
  await r(`public.t2_token_payme_yarat_v1('tx7', 1, $1, $2)`, [faol, CT]);
  await db.exec(`update public.t2_tolov_sorov set yaratildi = now() - interval '25 hours' where id in (${eski}, ${faol})`);
  await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p500', 'click', $1)`, [u(12)]);
  eq((await q('select id, holat from public.t2_tolov_sorov where id in ($1, $2) order by id', [eski, faol])).map((x) => x.holat), ['bekor', 'kutilmoqda'], 'eskirgan onlayn buyurtma yopildi, faol tranzaksiyali — yo\'q');

  // Holat mashinasi + o'zgarmas maydonlar
  ok(String(await xato(() => db.exec(`update public.t2_token_tolov_tranzaksiya set holat = 'yaratildi' where tashqi_id = 'tx1'`))).includes('TOLOV_HOLAT_NOMUMKIN'), 'bajarildi -> yaratildi mumkin emas');
  ok(String(await xato(() => db.exec(`update public.t2_token_tolov_tranzaksiya set holat = 'bekor', bekor_ms = 1 where tashqi_id = 'tx1'`))).includes('TOLOV_HOLAT_NOMUMKIN'), 'bajarildi -> bekor mumkin emas (qo\'lda ham)');
  ok(String(await xato(() => db.exec(`update public.t2_token_tolov_tranzaksiya set summa_tiyin = 1 where tashqi_id = 'tx1'`))).includes('OZGARMAS_MAYDON'), 'summa o\'zgarmaydi');
  ok(String(await xato(() => db.exec(`delete from public.t2_token_tolov_tranzaksiya`))).includes('OCHIRILMAYDI'), 'tranzaksiya o\'chirilmaydi');
  ok(await xato(() => db.exec(`update public.t2_token_harakat set miqdor = 1`)) !== null, 'daftar o\'zgarmas');

  // Audit: har yozuvga qator (aktor — provayder)
  const au = await q(`select amal_turi, kim from public.t2_audit_log where modul = 'token_tolov_tranzaksiya' order by id`);
  // (testning o'zi qo'lda surgan tx5 yozuvi 'ozgardi' — aktorsiz; qolgan HAR yozuv aktori provayder)
  ok(au.length >= 8 && au.filter((x) => x.amal_turi !== 'ozgardi').every((x) => /^provayder:(payme|click)$/.test(String(x.kim))), 'tranzaksiya auditi: har yozuv, aktor provayder: ' + JSON.stringify(au.filter((x) => !/^provayder:/.test(String(x.kim)))));
  ok(au.some((x) => x.amal_turi.startsWith('holat: yaratildi')), 'audit: holat o\'tishi');

  // Huquqlar: faqat service_role
  const fnlar = (await q(`select p.oid::regprocedure::text n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and (p.proname like 't2_token_payme_%' or p.proname like 't2_token_click_%' or p.proname like 't2_token_tolov_%' or p.proname like '\\_t2\\_token\\_tolov\\_%')`)).map((x) => x.n);
  ok(fnlar.length >= 17, 'funksiyalar soni: ' + fnlar.length);
  for (const n of fnlar) {
    ok(!(await q(`select has_function_privilege('anon', $1, 'execute') a, has_function_privilege('authenticated', $1, 'execute') b`, [n])).some((x) => x.a || x.b), 'anon/authenticated yo\'q: ' + n);
  }
  eq((await q(`select has_table_privilege('anon', 'public.t2_token_tolov_tranzaksiya', 'select') a, has_table_privilege('authenticated', 'public.t2_token_tolov_tranzaksiya', 'select') b`))[0], { a: false, b: false }, 'jadvalga anon/authenticated kirmaydi');
  ok((await q(`select relrowsecurity r from pg_class where oid = 'public.t2_token_tolov_tranzaksiya'::regclass`))[0].r, 'RLS yoqilgan');
  await db.close();
}

// ═══ 2. Acceptance (kompaniya 123, rollback) ═══
{
  const db = await baza();
  await db.exec(acceptance);
  const { q } = mk(db);
  eq((await q('select count(*)::int c from public.t2_token_tolov_tranzaksiya'))[0].c, 0, 'acceptance ROLLBACK: izi yo\'q');
  eq((await q('select count(*)::int c from public.t2_tolov_sorov'))[0].c, 0, 'acceptance ROLLBACK: buyurtma izi yo\'q');
  await db.close();
}

// ═══ 3. Rollback ═══
{
  const db = await baza(); const { q, r } = mk(db);
  await db.exec(rollback);
  eq((await q(`select count(*)::int c from pg_proc where proname like 't2_token_payme_%' or proname like 't2_token_click_%' or proname like 't2_token_tolov_%' or proname like '\\_t2\\_token\\_tolov\\_%' or proname in ('_t2_tolov_sorov_holat_yoz_v1', '_t2_tolov_sorov_eskirt_v1')`))[0].c, 0, 'rollback: funksiyalar olib tashlandi');
  eq((await q(`select to_regclass('public.t2_token_tolov_tranzaksiya') t`))[0].t, null, 'rollback: jadval yo\'q');
  eq((await q(`select count(*)::int c from information_schema.columns where table_name = 't2_token_paket' and column_name = 'placeholder'`))[0].c, 0, 'rollback: ustun yo\'q');
  await db.exec(yangi);
  await r(`public.t2_token_tolov_paket_narx_v1(99, 'p1100', 1100, 100000)`);
  await r(`public.t2_token_tolov_onlayn_yarat_v1(7, 1, 'p1100', 'payme', $1)`, [u(1)]);
  await r(`public.t2_token_payme_yarat_v1('rb1', 1, 1, 10000000)`);
  await r(`public.t2_token_payme_bajar_v1('rb1')`);
  const guard = await db.exec(rollback).then(() => null, (e) => String(e.message));
  ok(guard && guard.includes('ROLLBACK_TOXTATILDI'), 'rollback: bajarilgan to\'lov bor — to\'xtaydi');
  await db.close();
}

console.log(`token-tolov-pglite: OK (${checks} tekshiruv)`);
