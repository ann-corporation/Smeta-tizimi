// 20270212004975_t2_royxat_rozilik_v1 - pglite: huquqiy rozilik daftari (clickwrap). Sintetik, prodga ulanmaydi.
// Tekshiradi: yozish (3 hujjat joriy versiyada), eskirgan versiya rad, xesh bazadan (mijozdan emas), operation_id idempotentligi, takror qabul yozilmaydi,
// INSERT-ONLY (UPDATE/DELETE/TRUNCATE taqiqlangan), qaytarib olish (yangi qator), versiya oshganda rozilik "kerak", hisob o'chsa isbot saqlanadi,
// superadmin statistikasi (faqat superadmin), grantlar/RLS, acceptance (DO bloklari), rollback, qayta qo'llash.
// Repo bilan moslik: seed xeshlari frontend/src/lib/huquqiy/versiyalar.generated.json bilan bir xil.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/royxat-rozilik-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s, p) => (await db.query(s, p)).rows;
const r = async (s, p) => (await q(s, p))[0].r;
const NOM = '20270212004975_t2_royxat_rozilik_v1';
let ok = 0; const t = (c, n) => { assert.ok(c, n); ok++; console.log('OK  ', n); };
const slice = (src, head) => { const a = src.indexOf(head); assert.ok(a >= 0, head); return src.slice(a, src.indexOf('end $$;', a) + 7); };
const UUID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

try {
  await db.exec(`create role service_role; create role anon; create role authenticated;
    create table public.t2_foydalanuvchi (id bigint primary key, login text not null, ism text, yaratildi timestamptz not null default now());
    create table public.t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text);
    create function public.t2_platforma_superadmin(bigint) returns boolean language sql as 'select $1 = 1';
    insert into public.t2_foydalanuvchi (id, login, ism) values (1, 'boss', 'Egasi'), (2, 'a@x.uz', 'Alisher'), (3, 'b@x.uz', 'Bahrom'), (4, 'c@x.uz', 'Komil');
    insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (1, 10, 'superadmin', 'faol');`);
  const panel = await sql('../migrations/20261105300000_t2_boshqaruv_panel_v1.sql');
  await db.exec(slice(panel, 'create or replace function public._t2_boshqaruv_tekshir('));
  const mig = await sql(`../migrations/${NOM}.sql`);
  await db.exec(mig);

  const JORIY = { shartlar: '2026-12-16', maxfiylik: '2026-12-16', shaxsiy_malumot: '2026-12-16' };
  const yoz = (uid, v = JORIY, kanal = 'web', op = null, ua = 'Mozilla/5.0', ip = 'abcd1234abcd1234') =>
    r('select public.t2_royxat_rozilik_yoz_v1($1,$2::jsonb,$3,$4,$5,$6,$7::uuid) as r', [uid, JSON.stringify(v), kanal, 'sinov', ip, ua, op]);
  const holat = (uid) => r('select public.t2_royxat_rozilik_holat_v1($1) as r', [uid]);
  const qaytar = (uid, kanal = 'web', op = null) => r('select public.t2_royxat_rozilik_qaytar_v1($1,$2,$3,$4,$5,$6::uuid) as r', [uid, kanal, 'sinov', 'abcd1234abcd1234', 'UA', op]);
  const statistika = (actor, lim = 50, qid = null) => r('select public.t2_boshqaruv_rozilik_v1($1,$2,$3) as r', [actor, lim, qid]);

  // ---- seed: versiyalar repo xeshi bilan bir xil ----
  const gen = JSON.parse(await readFile(new URL('../../frontend/src/lib/huquqiy/versiyalar.generated.json', import.meta.url), 'utf8'));
  const seed = await q('select hujjat, versiya, matn_hash, joriy from public.t2_royxat_hujjat_versiya order by hujjat');
  t(seed.length === 3 && seed.every((s) => s.joriy), '3 ta joriy hujjat versiyasi');
  t(seed.every((s) => gen[s.hujjat]?.versiya === s.versiya && gen[s.hujjat]?.hash === s.matn_hash), 'seed xeshlari versiyalar.generated.json bilan bir xil');

  // ---- holat: yangi foydalanuvchi ----
  const h0 = await holat(2);
  t(h0.ok === true && h0.kerak === true && h0.yetishmaydi.length === 3 && h0.joriy.length === 3, 'yangi foydalanuvchi: 3 hujjat yetishmaydi, rozilik kerak');
  t((await holat(null)).code === 'FOYDALANUVCHI_KERAK', 'foydalanuvchisiz holat -> rad');

  // ---- yozish ----
  const op1 = UUID(1);
  const y = await yoz(2, JORIY, 'web', op1, 'Mozilla/5.0 (X11)'.padEnd(400, 'x'));
  t(y.ok === true && y.yozildi === 3 && y.kerak === false && y.yetishmaydi.length === 0, 'yozish: 3 qator, rozilik to\'liq');
  const qs = await q('select * from public.t2_royxat_rozilik where foydalanuvchi_id = 2 order by hujjat');
  t(qs.length === 3 && qs.every((x) => x.harakat === 'qabul' && x.kanal === 'web' && x.rejim === 'sinov' && x.ip_belgi === 'abcd1234abcd1234'), 'qatorlar: qabul/web/sinov/ip xeshi');
  t(qs.every((x) => x.user_agent.length === 160), 'user_agent 160 belgiga qisqartirilgan');
  t(qs.every((x) => x.matn_hash === gen[x.hujjat].hash), 'matn_hash bazadagi joriy xeshdan (mijozdan emas)');
  const takror = await yoz(2, JORIY, 'web', op1);
  t(takror.ok === true && takror.yozildi === 0, 'takror (shu operation_id / allaqachon joriy) - yangi qator yozilmaydi');
  t((await q('select count(*)::int n from public.t2_royxat_rozilik where foydalanuvchi_id = 2'))[0].n === 3, 'takrordan keyin ham 3 qator');
  const eski = await yoz(3, { ...JORIY, maxfiylik: '2026-01-01' });
  t(eski.ok === false && eski.code === 'VERSIYA_ESKIRGAN' && eski.hujjat === 'maxfiylik' && eski.joriy.length === 3, 'eskirgan versiya rad etiladi (joriy ro\'yxat bilan)');
  t((await yoz(3, { shartlar: '2026-12-16' })).code === 'VERSIYA_ESKIRGAN', 'yetishmagan hujjat rad etiladi');
  t((await yoz(3, 'satr')).code === 'VERSIYA_KERAK', 'obyekt bo\'lmagan payload rad');
  t((await yoz(999)).code === 'FOYDALANUVCHI_TOPILMADI', 'noma\'lum foydalanuvchi rad');
  t((await yoz(3, JORIY, 'ios')).code === 'KANAL_NOTOGRI', 'noto\'g\'ri kanal rad');
  t((await r(`select public.t2_royxat_rozilik_yoz_v1(3, $1::jsonb, 'web', 'beta', null, null, null) as r`, [JSON.stringify(JORIY)])).code === 'REJIM_NOTOGRI', 'noto\'g\'ri rejim rad');
  t((await q('select count(*)::int n from public.t2_royxat_rozilik where foydalanuvchi_id = 3'))[0].n === 0, 'rad etilganlar hech narsa yozmadi');
  t((await yoz(3, JORIY, 'android', UUID(2))).yozildi === 3 && (await q(`select distinct kanal from public.t2_royxat_rozilik where foydalanuvchi_id = 3`))[0].kanal === 'android', 'kanal android saqlanadi');

  await db.exec(`insert into public.t2_foydalanuvchi (id, login, ism) values (5, 'new@x.uz', 'Yangi')`);
  const yl = await r(`select public.t2_royxat_rozilik_yoz_v1(null, $1::jsonb, 'web', 'sinov', null, null, $2::uuid, 'NEW@x.uz') as r`, [JSON.stringify(JORIY), UUID(3)]);
  t(yl.ok === true && yl.yozildi === 3 && (await q(`select count(*)::int n from public.t2_royxat_rozilik where foydalanuvchi_id = 5`))[0].n === 3, 'login bo\'yicha topiladi (katta-kichik harf farqsiz): royxat-ozi oqimi');

  // ---- insert-only ----
  await assert.rejects(() => db.exec(`update public.t2_royxat_rozilik set kanal = 'windows' where foydalanuvchi_id = 2`), /ROZILIK_DAFTARI_OZGARMAS/); t(true, 'UPDATE taqiqlangan');
  await assert.rejects(() => db.exec(`delete from public.t2_royxat_rozilik where foydalanuvchi_id = 2`), /ROZILIK_DAFTARI_OZGARMAS/); t(true, 'DELETE taqiqlangan');
  await assert.rejects(() => db.exec(`truncate public.t2_royxat_rozilik`), /ROZILIK_DAFTARI_OZGARMAS/); t(true, 'TRUNCATE taqiqlangan');
  await assert.rejects(() => db.exec(`insert into public.t2_royxat_rozilik (foydalanuvchi_id, hujjat, versiya, matn_hash, rejim, kanal) values (2, 'shartlar', '9999-01-01', repeat('a',64), 'sinov', 'web')`), /foreign key|violates/i); t(true, 'mavjud bo\'lmagan versiyaga rozilik yozib bo\'lmaydi (FK)');

  // ---- qaytarib olish ----
  const q1 = await qaytar(2, 'web', UUID(10));
  t(q1.ok === true && q1.yozildi === 3, 'qaytarish: 3 ta yangi qator');
  const h1 = await holat(2);
  t(h1.kerak === true && h1.yetishmaydi.length === 3, 'qaytarishdan keyin rozilik yana kerak');
  t((await q(`select count(*)::int n from public.t2_royxat_rozilik where foydalanuvchi_id = 2 and harakat = 'qabul'`))[0].n === 3, 'eski qabul qatorlari saqlanadi (daftar o\'zgarmaydi)');
  t((await qaytar(2, 'web', UUID(11))).yozildi === 0, 'qayta qaytarish (allaqachon qaytarilgan) - yangi qator yo\'q');
  t((await qaytar(4)).yozildi === 0, 'roziligi yo\'q foydalanuvchi uchun qaytarish - qator yo\'q');
  t((await yoz(2, JORIY, 'windows', UUID(12))).yozildi === 3, 'qaytargandan keyin qayta qabul qilish mumkin');
  t((await holat(2)).kerak === false, 'qayta qabul: rozilik to\'liq');

  // ---- versiya oshishi ----
  await db.exec(`update public.t2_royxat_hujjat_versiya set joriy = false where hujjat = 'maxfiylik';
    insert into public.t2_royxat_hujjat_versiya (hujjat, versiya, matn_hash) values ('maxfiylik', '2027-01-10', repeat('b', 64));`);
  const h2 = await holat(2);
  t(h2.kerak === true && h2.yetishmaydi.length === 1 && h2.yetishmaydi[0] === 'maxfiylik', 'maxfiylik versiyasi oshdi: faqat shu hujjat uchun qayta rozilik kerak');
  t((await yoz(2, JORIY)).code === 'VERSIYA_ESKIRGAN', 'eski versiyaga rozilik endi yozilmaydi');
  const yangi = await yoz(2, { ...JORIY, maxfiylik: '2027-01-10' }, 'web', UUID(13));
  t(yangi.ok === true && yangi.yozildi === 1 && yangi.kerak === false, 'yangi versiyaga rozilik: faqat yetishmagan hujjat yoziladi');
  await assert.rejects(() => db.exec(`insert into public.t2_royxat_hujjat_versiya (hujjat, versiya, matn_hash) values ('maxfiylik', '2027-02-01', repeat('c', 64))`), /unique|duplicate/i); t(true, 'bir hujjatning faqat bitta joriy versiyasi bo\'ladi');

  // ---- hisob o'chsa isbot saqlanadi ----
  await db.exec(`delete from public.t2_foydalanuvchi where id = 3`);
  t((await q('select count(*)::int n from public.t2_royxat_rozilik where foydalanuvchi_id = 3'))[0].n === 3, 'foydalanuvchi o\'chsa ham rozilik isboti saqlanadi (FK yo\'q)');

  // ---- superadmin statistikasi ----
  await assert.rejects(() => statistika(2), /SUPERADMIN_KERAK/); t(true, 'superadmin emas -> rad');
  await assert.rejects(() => statistika(null), /SUPERADMIN_KERAK/); t(true, 'actor yo\'q -> rad');
  const s = await statistika(1);
  t(s.foydalanuvchi_jami === 4 && s.rozilik_toliq === 1 && s.rozilik_yoq === 3, 'statistika: 4 foydalanuvchi, 1 ta to\'liq rozilik, 3 ta yo\'q');
  t(s.hujjatlar.length === 3 && s.hujjatlar.find((x) => x.hujjat === 'maxfiylik').versiya === '2027-01-10', 'hujjatlar: joriy versiyalar');
  const mx = s.hujjatlar.find((x) => x.hujjat === 'maxfiylik');
  t(mx.qabul === 1, 'maxfiylik joriy versiyada qabul: 1');
  const u2 = s.foydalanuvchilar.find((x) => x.id === 2);
  t(u2.hujjatlar.length === 3 && u2.hujjatlar.every((x) => x.harakat === 'qabul' && x.vaqt && x.versiya), 'foydalanuvchi bo\'yicha: har hujjat versiyasi, harakat va vaqti');
  t(u2.hujjatlar.find((x) => x.hujjat === 'maxfiylik').versiya === '2027-01-10' && u2.hujjatlar.find((x) => x.hujjat === 'shartlar').kanal === 'windows', 'foydalanuvchi: oxirgi versiya va kanal');
  t(s.foydalanuvchilar.find((x) => x.id === 4).hujjatlar.length === 0, 'roziligi yo\'q foydalanuvchi: bo\'sh ro\'yxat');
  t((await statistika(1, 1)).foydalanuvchilar.length === 1, 'limit ishlaydi');
  t((await statistika(1, 50, 'komil')).foydalanuvchilar.length === 1, 'qidiruv (ism/login) ishlaydi');
  t(s.qaytargan === 0, 'qaytargan: qayta qabul qilgandan keyin 0');
  await qaytar(4, 'web', UUID(20)); await yoz(4, { ...JORIY, maxfiylik: '2027-01-10' }, 'web', UUID(21)); await qaytar(4, 'web', UUID(22));
  t((await statistika(1)).qaytargan === 1, 'qaytargan: 1 (u4)');

  // ---- grantlar, RLS, acceptance, rollback ----
  const g = (await q(`select
    has_table_privilege('anon','public.t2_royxat_rozilik','select') a1, has_table_privilege('authenticated','public.t2_royxat_rozilik','insert') a2,
    has_function_privilege('authenticated','public.t2_royxat_rozilik_yoz_v1(bigint,jsonb,text,text,text,text,uuid,text)','execute') b1,
    has_function_privilege('anon','public.t2_boshqaruv_rozilik_v1(bigint,integer,text)','execute') b2,
    has_function_privilege('service_role','public.t2_royxat_rozilik_yoz_v1(bigint,jsonb,text,text,text,text,uuid,text)','execute') c1,
    has_function_privilege('service_role','public.t2_boshqaruv_rozilik_v1(bigint,integer,text)','execute') c2,
    (select relrowsecurity from pg_class where oid = 'public.t2_royxat_rozilik'::regclass) rls`))[0];
  t(!g.a1 && !g.a2 && !g.b1 && !g.b2 && g.c1 && g.c2 && g.rls, 'grantlar: faqat service_role; RLS yoqilgan');
  await db.exec(await sql(`../migrations/${NOM}.acceptance.sql`)); t(true, 'acceptance (DO bloklari) o\'tdi');
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  const rb = (await q(`select to_regclass('public.t2_royxat_rozilik') a, to_regclass('public.t2_royxat_hujjat_versiya') b, to_regprocedure('public.t2_boshqaruv_rozilik_v1(bigint,integer,text)') c`))[0];
  t(rb.a === null && rb.b === null && rb.c === null, 'rollback: jadvallar va funksiyalar o\'chdi');
  t((await q('select count(*)::int n from public.t2_foydalanuvchi'))[0].n === 4, 'rollback: foydalanuvchilar jadvaliga tegmadi');
  await db.exec(mig);
  t((await holat(2)).kerak === true, 'qayta qo\'llash ishlaydi (daftar bo\'sh, rozilik kerak)');
  await db.exec(mig); t(true, 'idempotent: ikkinchi qo\'llash xatosiz');
  console.log(`\n${ok} OK, 0 FAIL`);
} catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await db.close(); }
