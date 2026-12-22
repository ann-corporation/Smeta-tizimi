// Sintetik pglite testi (prodga ulanmaydi): 20270212012600_t2_akt_rekvizit_v1 - imzolangan akt rekvizitlari.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/akt-rekvizit-pglite.mjs
// Asosiy isbot: rekvizit yozish aktning HECH BIR summasi, qatori va holatini o'zgartirmaydi (jadval dumplari oldin/keyin bir xil).
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270212012600_t2_akt_rekvizit_v1';
const m = (n) => readFile(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
let checks = 0;
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const YOZ = async (a, k, akt, v, mf, sabab, op) => (await db.query('select public.t2_akt_rekvizit_yoz_v1($1,$2,$3,$4,$5::jsonb,$6,$7) r', [a, k, akt, v, JSON.stringify(mf), sabab, op])).rows[0].r;
const OL = async (k, a, akt) => (await db.query('select public.t2_akt_rekvizit_ol_v1($1,$2,$3) r', [k, a, akt])).rows[0].r;
const dump = async () => JSON.stringify([
  (await db.query('select * from t2_akt order by id')).rows,
  (await db.query('select * from t2_akt_qator order by id')).rows,
  (await db.query('select * from t2_akt_podval order by akt_id, blok')).rows,
  (await db.query('select * from t2_f2_reestr_jami order by id')).rows,
]);
const bugun = (await db.query(`select (now() at time zone 'Asia/Tashkent')::date::text d`)).rows[0].d;
const kecha = (await db.query(`select ((now() at time zone 'Asia/Tashkent')::date - 1)::text d`)).rows[0].d;
const ertaga = (await db.query(`select ((now() at time zone 'Asia/Tashkent')::date + 1)::text d`)).rows[0].d;

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text);
  create table t2_akt(id bigint primary key, obyekt_id bigint, kompaniya_id bigint references t2_kompaniya(id), tur text, holat text, raqam text, oy date, sana date,
    hujjat_jami numeric(20,2));
  create table t2_akt_qator(id bigint primary key, akt_id bigint, summa numeric(20,2), hajm numeric(20,3));
  create table t2_akt_podval(akt_id bigint, blok text default '', manba text, masshtab smallint default 1, itogo4 numeric(20,2), hujjat_itogo4 numeric(20,2), hujjat_vsego numeric(20,2),
    primary key (akt_id, blok));
  create table t2_f2_reestr_jami(id bigint primary key, akt_id bigint, qqssiz numeric(20,2), qqs_bilan numeric(20,2), holat text);
  create table t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint not null, command text not null, natija jsonb not null, created_at timestamptz default now());
  create table t2_audit_log(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, kim text, amal_turi text, modul text, tafsilot text, oldin jsonb, keyin jsonb);
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $$begin
    if not ((k = 1 and a in (10, 11)) or (k = 2 and a = 12)) then raise exception 'COMPANY_ACCESS_DENIED' using errcode = '42501'; end if; return 'admin'; end$$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$begin
    if a = 11 and p = 'financial.write' then raise exception 'PERMISSION_DENIED %', p using errcode = '42501'; end if; end$$;
  -- mavjud hisob funksiyasi o'rniga sintetik paket (haqiqiysi qayta yozilmaydi): akt 2 - ma'lum jamilar; akt 4 - paket yo'q
  create function _t2_summa_paket_v1(o bigint[], d text, a bigint[]) returns table(paket jsonb) language sql as $$
    select case when a[1] = 2 then '{"ustamasiz":1000.00,"ustamali":1200.00,"qqs":144.00,"qqs_bilan":1344.00}'::jsonb else null end where a[1] = 2 $$;
  insert into t2_kompaniya values (1), (2);
  insert into t2_obyekt values (1, 1, 'Obyekt-1'), (2, 2, 'Obyekt-2');
  insert into t2_akt values
    (1, 1, 1, 'f2', 'qoralama',     null, '2026-01-01', null, 10.00),
    (2, 1, 1, 'f2', 'tasdiqlangan', null, '2026-02-01', null, 1000.00),
    (3, 1, 1, 'f2', 'bekor',        '7',  '2026-03-01', null, 30.00),
    (4, 1, 1, 'f2', 'tasdiqlangan', '31 - korrektirovka 1', '2026-04-01', null, 40.00),
    (5, 2, 2, 'f2', 'tasdiqlangan', null, '2026-02-01', null, 50.00);
  insert into t2_akt_qator values (1, 2, 400.00, 2.500), (2, 2, 600.00, 3.000), (3, 4, 40.00, 1.000);
  insert into t2_akt_podval(akt_id, manba, itogo4, hujjat_itogo4, hujjat_vsego) values (2, 'import', 1200.00, 1190.00, 1334.00);
  insert into t2_f2_reestr_jami values (1, 2, 1000.00, 1344.00, 'faol');
`);
await db.exec(await m(`${nom}.sql`));
await db.exec(await m(`${nom}.acceptance.sql`)); checks++;

const oldin0 = await dump();
const Z = { raqam: '41', raqam_manba: 'imzolangan qogoz' };

// ---- rad etishlar: hech biri jadvalga yozmaydi ----
eq((await YOZ(10, 1, 2, 0, Z, null, null)).code, 'OPERATION_ID_REQUIRED');
eq((await YOZ(10, 1, 2, 0, {}, null, U(1))).code, 'PARAMS');
eq((await YOZ(10, 1, null, 0, Z, null, U(2))).code, 'PARAMS');
eq((await YOZ(10, 1, 2, 0, { summa: 5 }, null, U(3))).code, 'MAYDON_NOMALUM');
eq((await YOZ(10, 1, 2, 0, { raqam: '41' }, null, U(4))).code, 'MANBA_YOQ');                       // manbasiz raqam
eq((await YOZ(10, 1, 2, 0, { imzo_sana: kecha }, null, U(5))).code, 'MANBA_YOQ');                  // sana kiritilganda manba so'raladi
eq((await YOZ(10, 1, 2, 0, { imzo_sana: kecha, sana_manba: '   ' }, null, U(6))).code, 'MANBA_YOQ');
eq((await YOZ(10, 1, 2, 0, { imzo_sana: ertaga, sana_manba: 'qogoz' }, null, U(7))).code, 'SANA_KELAJAK');
eq((await YOZ(10, 1, 2, 0, { imzo_sana: '1999-01-01', sana_manba: 'qogoz' }, null, U(8))).code, 'SANA_NOTOGRI');
eq((await YOZ(10, 1, 2, 0, { imzo_sana: 'abc', sana_manba: 'qogoz' }, null, U(9))).code, 'QIYMAT_NOTOGRI');
eq((await YOZ(10, 1, 2, 0, { qogoz_itogo: 5, qogoz_itogo_manba: 'qogoz' }, null, U(10))).code, 'DARAJA_YOQ');
eq((await YOZ(10, 1, 2, 0, { qogoz_itogo: 5, qogoz_itogo_daraja: 'jami', qogoz_itogo_manba: 'qogoz' }, null, U(11))).code, 'DARAJA_NOTOGRI');
eq((await YOZ(10, 1, 2, 0, { qogoz_vsego: 5.123, qogoz_vsego_daraja: 'qqs_bilan', qogoz_vsego_manba: 'qogoz' }, null, U(12))).code, 'QIYMAT_NOTOGRI');   // jim yaxlitlanmaydi
eq((await YOZ(10, 1, 1, 0, Z, null, U(13))).code, 'AKT_TASDIQLANMAGAN');                          // qoralama
eq((await YOZ(10, 1, 3, 0, Z, null, U(14))).code, 'AKT_TASDIQLANMAGAN');                          // bekor
eq((await YOZ(10, 1, 404, 0, Z, null, U(15))).code, 'AKT_TOPILMADI');
eq((await YOZ(10, 1, 5, 0, Z, null, U(16))).code, 'AKT_TOPILMADI');                               // boshqa kompaniya aktu, o'z kompaniyasi nomi bilan
eq((await YOZ(10, 1, 2, 3, Z, null, U(17))).code, 'VERSIYA_ZIDDIYAT');                            // yo'q qatorga kutilgan versiya 3
await assert.rejects(YOZ(12, 1, 2, 0, Z, null, U(18)), /ACCESS|42501/); checks++;
await assert.rejects(YOZ(10, 2, 5, 0, Z, null, U(19)), /ACCESS|42501/); checks++;
await assert.rejects(YOZ(11, 1, 2, 0, Z, null, U(20)), /PERMISSION_DENIED/); checks++;
eq((await db.query('select count(*)::int c from t2_akt_rekvizit')).rows[0].c, 0);
eq((await db.query('select count(*)::int c from t2_audit_log')).rows[0].c, 0);
eq((await db.query('select count(*)::int c from t2_onboarding_command_log')).rows[0].c, 0);
eq(await dump(), oldin0, 'rad etilganda akt jadvallari o\'zgarmaydi');

// ---- muvaffaqiyat: raqam + sana + qog'oz jami (ИТОГО ustamali, ВСЕГО qqs_bilan) + skan, har biri manbasi bilan ----
let r = await YOZ(10, 1, 2, 0, { ...Z, imzo_sana: kecha, sana_manba: 'imzolangan akt qogozi', qogoz_itogo: 1190.5, qogoz_itogo_daraja: 'ustamali', qogoz_itogo_manba: 'imzolangan qogoz, ИТОГО',
  qogoz_vsego: 1334.25, qogoz_vsego_daraja: 'qqs_bilan', qogoz_vsego_manba: 'imzolangan qogoz, ВСЕГО', skan_ref: 'fayl:synthetic-001', skan_manba: 'PTO yukladi' }, null, U(30));
eq([r.ok, r.akt_id, r.versiya], [true, 2, 1]);
eq([...r.ozgardi].sort(), ['imzo_sana', 'qogoz_itogo', 'qogoz_vsego', 'raqam', 'skan_ref']);
// ASOSIY ISBOT: aktning summasi, qatorlari, holati, raqami, podvali, reestr jami - bayt-bayt o'sha
eq(await dump(), oldin0, 'rekvizit yozish aktning summasi/qatori/holatini o\'zgartirmadi');
eq((await db.query('select holat, raqam, sana, hujjat_jami::text h from t2_akt where id = 2')).rows[0], { holat: 'tasdiqlangan', raqam: null, sana: null, h: '1000.00' });
const row = (await db.query('select * from t2_akt_rekvizit where akt_id = 2')).rows[0];
eq([row.raqam, row.raqam_manba, row.qogoz_itogo, row.qogoz_itogo_daraja, row.qogoz_vsego_daraja, row.versiya, row.kompaniya_id, row.obyekt_id], ['41', 'imzolangan qogoz', '1190.50', 'ustamali', 'qqs_bilan', 1, 1, 1]);
const au = (await db.query('select * from t2_audit_log')).rows;
eq(au.length, 1); eq([au[0].kompaniya_id, au[0].obyekt_id, au[0].kim, au[0].modul, au[0].oldin], [1, 1, 'actor:10', 'akt_rekvizit', null]);
eq([au[0].keyin.raqam, au[0].keyin.versiya], ['41', 1]);

// ---- idempotent: bir xil operation_id -> o'sha natija, ikkinchi yozuv/audit yo'q ----
eq(await YOZ(10, 1, 2, 0, { raqam: 'BOSHQA', raqam_manba: 'x' }, null, U(30)), r);
eq((await db.query('select versiya, raqam from t2_akt_rekvizit where akt_id = 2')).rows[0], { versiya: 1, raqam: '41' });
eq((await db.query('select count(*)::int c from t2_audit_log')).rows[0].c, 1);

// ---- versiya: eskirgan kutilgan versiya rad; mavjud qiymatni almashtirish sababsiz rad; sababli o'tadi ----
eq((await YOZ(10, 1, 2, 0, { raqam: '42', raqam_manba: 'qogoz' }, 'tuzatish', U(31))).code, 'VERSIYA_ZIDDIYAT');
eq((await YOZ(10, 1, 2, 1, { raqam: '42', raqam_manba: 'qogoz' }, null, U(32))).code, 'SABAB_YOQ');
eq((await YOZ(10, 1, 2, 1, { imzo_sana: kecha, sana_manba: 'boshqa' }, null, U(33))).ok, true);     // o'sha sana, faqat manba matni o'zgardi: asos shart emas
eq((await db.query('select versiya from t2_akt_rekvizit where akt_id = 2')).rows[0].versiya, 2);
const oldin1 = await dump();
r = await YOZ(10, 1, 2, 2, { imzo_sana: '2026-02-20', sana_manba: 'qayta tekshirildi' }, 'Sana qogozda 20-fevral', U(34));       // orqaga qo'yish: sabab bilan
eq([r.ok, r.versiya, r.ozgardi], [true, 3, ['imzo_sana']]);
eq(await dump(), oldin1, 'sanani o\'zgartirish ham aktni o\'zgartirmadi');
const au2 = (await db.query(`select * from t2_audit_log order by id desc limit 1`)).rows[0];
eq([au2.oldin.imzo_sana, au2.keyin.imzo_sana, au2.keyin.sabab], [kecha, '2026-02-20', 'Sana qogozda 20-fevral']);
// o'zgarish yo'q -> versiya va audit oshmaydi
const auSoni = (await db.query('select count(*)::int c from t2_audit_log')).rows[0].c;
r = await YOZ(10, 1, 2, 3, { raqam: '41', raqam_manba: 'imzolangan qogoz' }, null, U(35));
eq([r.ok, r.versiya, r.ozgardi], [true, 3, []]);
eq((await db.query('select count(*)::int c from t2_audit_log')).rows[0].c, auSoni);
// tozalash (aniq null): sabab shart; manba va daraja ham tozalanadi
eq((await YOZ(10, 1, 2, 3, { skan_ref: null }, null, U(36))).code, 'SABAB_YOQ');
r = await YOZ(10, 1, 2, 3, { skan_ref: null, qogoz_vsego: null }, 'Skan noto\'g\'ri biriktirilgan edi', U(37));
eq(r.ok, true);
const t = (await db.query('select skan_ref, skan_manba, qogoz_vsego, qogoz_vsego_daraja, qogoz_vsego_manba from t2_akt_rekvizit where akt_id = 2')).rows[0];
eq(t, { skan_ref: null, skan_manba: null, qogoz_vsego: null, qogoz_vsego_daraja: null, qogoz_vsego_manba: null });
eq(await dump(), oldin0, 'tozalash ham aktni o\'zgartirmadi');

// ---- tuzatish akti raqami erkin matn (F-16): '31 - korrektirovka 1' xatosiz yoziladi, aktdagi raqam tegilmaydi ----
r = await YOZ(10, 1, 4, 0, { raqam: '31 - korrektirovka 1', raqam_manba: 'imzolangan qogoz', imzo_sana: bugun, sana_manba: 'qogoz' }, null, U(40));
eq(r.ok, true);
eq((await db.query('select raqam from t2_akt where id = 4')).rows[0].raqam, '31 - korrektirovka 1');
eq(await dump(), oldin0);

// ---- o'qish: manbalar, tizim jami, farq (qog'oz va tizim ikkalasi ham o'zgarmaydi) ----
let o = await OL(1, 10, 2);
eq([o.ok, o.akt_holat, o.versiya, o.rekvizit.raqam, o.rekvizit.raqam_manba, o.rekvizit.imzo_sana, o.rekvizit.sana_manba], [true, 'tasdiqlangan', 4, '41', 'imzolangan qogoz', '2026-02-20', 'qayta tekshirildi']);
eq([o.tizim.ustamali, o.tizim.qqs_bilan, o.tizim.ustamasiz], [1200, 1344, 1000]);
// qo'lda ИТОГО (ustamali) yo'q bo'lib qoldi? yo'q: faqat ВСЕГО va skan tozalandi. Qolgan qatorlar: qo'lda ИТОGO + import ИТОГО + import ВСЕГО
const q = (belgi, manba) => o.qogoz.find((x) => x.belgi === belgi && x.manba_tur === manba);
eq([q('itogo', 'qolda').qogoz, q('itogo', 'qolda').daraja, q('itogo', 'qolda').tizim, q('itogo', 'qolda').farq], [1190.5, 'ustamali', 1200, 9.5]);
eq([q('itogo', 'import').qogoz, q('vsego', 'import').qogoz, q('vsego', 'import').daraja, q('vsego', 'import').farq], [1190, 1334, 'qqs_bilan', 10]);
eq(q('vsego', 'qolda'), undefined);
// sintetik: bugungi sanani (qayd) ham, boshqa aktni ham ko'rsatadi; yozilmagan akt: rekvizit null, versiya 0, tizim noma'lum (0 emas)
o = await OL(1, 10, 4);
eq([o.rekvizit.raqam, o.versiya, o.tizim.ustamali, o.tizim.qqs_bilan, o.qogoz.length], ['31 - korrektirovka 1', 1, null, null, 0]);   // qog'oz jami kiritilmagan: qator yo'q
o = await OL(1, 10, 3);
eq([o.rekvizit, o.versiya, o.qogoz], [null, 0, []]);
eq((await OL(1, 10, 404)).code, 'AKT_TOPILMADI');
eq((await OL(1, 10, 5)).code, 'AKT_TOPILMADI');                                                    // boshqa kompaniya aktu
eq((await OL(1, 10, null)).code, 'PARAMS');
await assert.rejects(OL(1, 12, 2), /ACCESS|42501/); checks++;
eq(await dump(), oldin0, 'o\'qish hech narsani o\'zgartirmadi');

// ---- boshqa kompaniya (2) o'z aktiga yozadi; birinchi kompaniya qatorlariga tegmaydi ----
eq((await YOZ(12, 2, 5, 0, { raqam: '9', raqam_manba: 'qogoz' }, null, U(50))).ok, true);
eq((await db.query('select count(*)::int c from t2_akt_rekvizit where kompaniya_id = 1')).rows[0].c, 2);

console.log(`akt-rekvizit-pglite: ${checks} tekshiruv OK`);
