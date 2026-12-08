// DISK-ORTIQCHA-TOKEN-20261208 - pglite: kvota matematikasi, idempotentlik, shaxsiy/kompaniya, ortiqcha yo'q, balans yetmaydi. Sintetik, prodga ulanmaydi.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/disk-ortiqcha-token-pglite.mjs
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
const NOM = '20270212000100_t2_disk_ortiqcha_token_v1';
const MB = 1048576; const GB = 1024 * MB;
let ok = 0; const t = (c, n) => { assert.ok(c, n); ok++; console.log('OK  ', n); };
const slice = (src, head) => { const a = src.indexOf(head); assert.ok(a >= 0, head); return src.slice(a, src.indexOf('$function$;', a + 40) + 11); };
const D = '2027-02-15'; // fevral: 28 kun

try {
  await db.exec(`create role service_role; create role anon; create role authenticated;
    create table public.t2_kompaniya (id bigint primary key, nom text);
    create table public.t2_hm_fayl (id bigint generated always as identity primary key, kompaniya_id bigint, egasi_foydalanuvchi_id bigint, savatda timestamptz);
    create table public.t2_hm_versiya (id bigint generated always as identity primary key, fayl_id bigint, bayt bigint not null);
    create table public.t2_hm_sozlama (kompaniya_id bigint primary key, ortiqcha boolean);
    create table public.t2_hm_reja (kompaniya_id bigint, tarif_kod text, holat text, tugaydi date);
    create table public.t2_tarif (kod text, disk_bayt bigint);
    create table public.t2_token_sozlama (id int primary key, disk_bepul_shaxsiy_bayt bigint, disk_bepul_kompaniya_bayt bigint, disk_ortiqcha_max_bayt bigint,
      usd_kurs numeric, token_som numeric, trafik_bepul_oylik_bayt bigint default 0);
    insert into public.t2_token_sozlama values (1, ${100 * MB}, ${300 * MB}, ${50 * GB}, 12700, 100, 0);
    create table public.t2_token_narx_tolovchi (amal_kodi text, tolovchi text, holat text, token numeric);
    insert into public.t2_token_narx_tolovchi values ('disk_ortiqcha', 'kompaniya', 'tasdiqlangan', 2);
    create table public.t2_token_harakat (id bigint generated always as identity primary key, kompaniya_id bigint not null, foydalanuvchi_id bigint,
      miqdor numeric(14,2) not null check (miqdor <> 0), tur text not null, amal text, birlik_soni numeric(14,2), meta jsonb default '{}', operation_id uuid not null unique);
    create function public.t2_token_balans(p bigint) returns numeric language sql as 'select coalesce(sum(miqdor), 0) from public.t2_token_harakat where kompaniya_id = p';
    create table public.t2_hm_hisob (kompaniya_id bigint not null, sana date not null, tur text not null, bayt bigint not null default 0, token numeric not null default 0, holat text not null,
      primary key (kompaniya_id, sana, tur));
    create table public.t2_hm_trafik (kalit text primary key, chiqish bigint default 0, haq_olingan_mb bigint default 0);
    create table public.t2_outbox (kompaniya_id bigint, mavzu text, entity_jadval text, entity_id bigint, qabul_kompaniya_idlar bigint[], payload jsonb, operation_id uuid unique);
    insert into public.t2_kompaniya values (1,'Katta'),(2,'Kichik'),(3,'Kambagal'),(4,'Narxsiz');
    -- 1: 1.3 GB (ortiqcha 1 GB+...), 2: 200 MB (ortiqcha yo'q), 3: 1.3 GB lekin balans 0; shaxsiy foydalanuvchi 7: 500 MB (limit 100)
    insert into public.t2_hm_fayl (kompaniya_id, egasi_foydalanuvchi_id) values (1,null),(2,null),(3,null),(null,7);
    insert into public.t2_hm_versiya (fayl_id, bayt) values (1, ${300 * MB + GB}), (2, ${200 * MB}), (3, ${300 * MB + GB}), (4, ${500 * MB});
    insert into public.t2_token_harakat (kompaniya_id, miqdor, tur, operation_id) values (1, 100, 'toldirish', gen_random_uuid()), (2, 100, 'toldirish', gen_random_uuid());`);

  const k2 = await sql('../migrations/20270210000200_t2_disk_bepul_kvota_v1.sql');
  await db.exec(slice(k2, 'create or replace function public._t2_hm_limit_v1('));
  await db.exec(slice(k2, 'create or replace function public._t2_hm_kvota_v1('));
  const mig = await sql(`../migrations/${NOM}.sql`);
  await db.exec(mig);
  const tok = (b, d = D) => r('select public._t2_disk_ortiqcha_token_v1($1::bigint, $2::date) as r', [b, d]);

  // 1 GB, fevral 28 kun: 1 x 0.015 / 28 x 2 x 12700 / 100 = 0.1361 -> 0.14 token
  t(Number(await tok(GB)) === 0.14, 'kvota matematikasi: 1 GB ortiqcha, fevral = 0.14 token/kun');
  t(Number(await tok(GB, '2027-03-15')) === 0.12, 'mart (31 kun) = 0.12 token/kun');
  t(Number(await tok(0)) === 0, 'ortiqcha 0 -> 0');
  t((await tok(null)) === null, 'null bayt -> null (0 emas)');
  await db.exec(`update public.t2_token_narx_tolovchi set holat = 'qoralama'`);
  t((await tok(GB)) === null, 'koeff tasdiqlanmagan -> null');
  await db.exec(`update public.t2_token_narx_tolovchi set holat = 'tasdiqlangan'`);

  const a = await r('select public.t2_disk_ortiqcha_yech_v1($1::date) as r', [D]);
  t(a.olindi === 1 && a.yetmadi === 1 && a.bepul === 0, `kunlik: 1 olindi (kompaniya 1), 1 yetmadi (kompaniya 3): ${JSON.stringify(a)}`);
  const rows = await q(`select * from public.t2_token_harakat where amal = 'hujjat_xotira'`);
  t(rows.length === 1 && rows[0].kompaniya_id == 1 && Number(rows[0].miqdor) === -0.14, 'bitta daftar qatori, -0.14');
  t(Number(await r('select public.t2_token_balans(1) as r')) === 99.86, 'balans 99.86');
  const b = await r('select public.t2_disk_ortiqcha_yech_v1($1::date) as r', [D]);
  t(b.olindi === 0 && b.yetmadi === 0, 'ikkinchi marta: takror yo\'q');
  t((await q(`select count(*)::int c from public.t2_token_harakat where amal = 'hujjat_xotira'`))[0].c === 1, 'idempotent: baribir 1 qator');
  const h = await q(`select kompaniya_id, holat, token::float t from public.t2_hm_hisob where tur = 'xotira' order by 1`);
  t(h.length === 2 && h[0].holat === 'olindi' && h[1].kompaniya_id == 3 && h[1].holat === 'yetmadi' && h[1].t === 0.14, 'yetmadi: qarz t2_hm_hisob da, daftar yozilmadi');
  t(Number(await r('select public.t2_token_balans(3) as r')) === 0, 'balans manfiy bo\'lmadi (kompaniya 3 = 0)');
  t(!(await q(`select 1 from public.t2_hm_hisob where kompaniya_id in (2) `)).length, 'ortiqcha yo\'q kompaniya -> qator yo\'q');
  t(!(await q(`select 1 from public.t2_token_harakat where kompaniya_id = 4`)).length, 'faylsiz/narxsiz kompaniya -> daftar yo\'q');
  const c = await r('select public.t2_disk_ortiqcha_yech_v1($1::date) as r', ['2027-02-16']);
  t(c.olindi === 1 && c.yetmadi === 1, 'ertasi kun: yangi kun yangi yozuv');

  const kv1 = await r('select public._t2_hm_kvota_v1(1, null) as r');
  t(Number(kv1.ortiqcha_bayt) === GB && Number(kv1.limit) === 300 * MB && kv1.kunlik_token !== null, 'kvota javobi: kompaniya ortiqcha_bayt + kunlik_token');
  const kv3 = await r('select public._t2_hm_kvota_v1(3, null) as r');
  t(Number(kv3.qarz_token) === 0.28, 'qarz_token = 2 kun yetmadi (0.28)');
  const kv2 = await r('select public._t2_hm_kvota_v1(2, null) as r');
  t(Number(kv2.ortiqcha_bayt) === 0 && Number(kv2.kunlik_token) === 0, 'ortiqcha yo\'q: 0 bayt, 0 token');
  const kvS = await r('select public._t2_hm_kvota_v1(null, 7) as r');
  t(Number(kvS.limit) === 100 * MB && Number(kvS.ortiqcha_bayt) === 400 * MB && kvS.kunlik_token === null, 'shaxsiy: 100 MB bepul, ortiqcha ko\'rinadi, token null (hamyon yo\'q)');
  t(!(await q(`select 1 from public.t2_hm_hisob where kompaniya_id = 7`)).length && !(await q(`select 1 from public.t2_token_harakat where kompaniya_id = 7`)).length, 'shaxsiy foydalanuvchiga yechilmaydi');

  // kichik ortiqcha (< 0.005 token) -> 'bepul', daftar yo'q
  await db.exec(`insert into public.t2_hm_fayl (kompaniya_id) values (5); insert into public.t2_kompaniya values (5,'Mayda');
    insert into public.t2_hm_versiya (fayl_id, bayt) select max(id), ${300 * MB + MB} from public.t2_hm_fayl;`);
  const d = await r('select public.t2_disk_ortiqcha_yech_v1($1::date) as r', ['2027-02-17']);
  t(d.bepul === 1, 'mayda ortiqcha (1 MB) -> bepul');

  // eski kunlik funksiya yadroga topshiradi; ikki marta ishga tushirsa ham ikki marta yechilmaydi
  await db.exec(`insert into public.t2_token_harakat (kompaniya_id, miqdor, tur, operation_id) values (3, 50, 'toldirish', gen_random_uuid())`);
  const hisoblaSql = (await sql(`../migrations/${NOM}.sql`)); const hx = hisoblaSql.slice(hisoblaSql.indexOf('create or replace function public.t2_hm_hisobla_v1'), hisoblaSql.indexOf('revoke all on function public._t2_disk'));
  await db.exec(hx);
  const e1 = await r('select public.t2_hm_hisobla_v1($1::date) as r', ['2027-02-18']);
  const e2 = await r('select public.t2_hm_hisobla_v1($1::date) as r', ['2027-02-18']);
  t(e1.ok && e1.hisoblandi === 2 && e2.hisoblandi === 0, `t2_hm_hisobla_v1 yadroga topshiradi, takror 0: ${JSON.stringify([e1, e2])}`);
  t((await q(`select count(*)::int c from public.t2_token_harakat where amal = 'hujjat_xotira' and meta->>'sana' = '2027-02-18'`))[0].c === 2, '2027-02-18: 2 kompaniya, har biri 1 qator');

  const g = (await q(`select has_function_privilege('authenticated','public.t2_disk_ortiqcha_yech_v1(date)','execute') a, has_function_privilege('anon','public.t2_disk_ortiqcha_yech_v1(date)','execute') b,
    has_function_privilege('service_role','public.t2_disk_ortiqcha_yech_v1(date)','execute') c`))[0];
  t(!g.a && !g.b && g.c, 'grantlar: faqat service_role');
  await db.exec(await sql(`../migrations/${NOM}.acceptance.sql`)); t(true, 'acceptance');
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  t((await q(`select to_regprocedure('public.t2_disk_ortiqcha_yech_v1(date)') r`))[0].r === null, 'rollback: funksiya o\'chdi');
  t(!(await r(`select public._t2_hm_kvota_v1(1, null) ? 'kunlik_token' as r`)), 'rollback: kvota eski shaklda');
  await db.exec(mig);
  t(Number((await r('select public._t2_hm_kvota_v1(1, null) as r')).ortiqcha_bayt) === GB, 'qayta qo\'llash ishlaydi');
  console.log(`\n${ok} OK, 0 FAIL`);
} catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await db.close(); }
