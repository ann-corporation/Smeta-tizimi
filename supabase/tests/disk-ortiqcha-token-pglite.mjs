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
    insert into public.t2_kompaniya values (1,'Katta'),(2,'Kichik'),(3,'Kambagal'),(4,'Narxsiz'),(5,'Mayda');
    -- 1: 1.3 GB (ortiqcha 1 GB+...), 2: 200 MB (ortiqcha yo'q), 3: 1.3 GB lekin balans 0; shaxsiy foydalanuvchi 7: 500 MB (limit 100)
    insert into public.t2_hm_fayl (kompaniya_id, egasi_foydalanuvchi_id) values (1,null),(2,null),(3,null),(null,7),(5,null);
    insert into public.t2_hm_versiya (fayl_id, bayt) values (1, ${300 * MB + GB}), (2, ${200 * MB}), (3, ${300 * MB + GB}), (4, ${500 * MB}), (5, ${300 * MB + MB});
    insert into public.t2_token_harakat (kompaniya_id, miqdor, tur, operation_id) values (1, 100, 'toldirish', gen_random_uuid()), (2, 100, 'toldirish', gen_random_uuid());`);

  const k2 = await sql('../migrations/20270210000200_t2_disk_bepul_kvota_v1.sql');
  await db.exec(slice(k2, 'create or replace function public._t2_hm_limit_v1('));
  await db.exec(slice(k2, 'create or replace function public._t2_hm_kvota_v1('));
  const mig = await sql(`../migrations/${NOM}.sql`);
  await db.exec(mig);
  const tok = (b, d = D) => r('select public._t2_disk_ortiqcha_token_v1($1::numeric, $2::date) as r', [b, d]);
  const yech = (d) => r('select public.t2_disk_ortiqcha_yech_v1($1::date) as r', [d]);
  const sarf = () => q(`select kompaniya_id, miqdor::float m from public.t2_token_harakat where amal = 'hujjat_xotira' order by id`);

  // 28 GB-kun (fevral, 1 GB butun oy): 0.015 x 2 x 12700 / 100 = 3.81 token; 2 GB-kun = 0.27
  t(Number(await tok(28 * GB)) === 3.81, 'matematika: 1 GB x 28 kun (fevral) = 3.81 token');
  t(Number(await tok(2 * GB)) === 0.27, '2 GB-kun = 0.27');
  t(Number(await tok(0)) === 0 && (await tok(null)) === null, '0 -> 0, null -> null');
  await db.exec(`update public.t2_token_narx_tolovchi set holat = 'qoralama'`);
  t((await tok(GB)) === null, 'koeff tasdiqlanmagan -> null');
  const nm = await yech(D);
  t(nm.narx_nomalum >= 1 && (await q('select 1 from public.t2_hm_xotira_oy')).length === 0, 'narx noma\'lum: hech narsa yig\'ilmaydi (0 emas)');
  await db.exec(`update public.t2_token_narx_tolovchi set holat = 'tasdiqlangan'`);

  // 2 kun yig'ish (har biri ikki marta)
  for (const d of ['2027-02-15', '2027-02-15', '2027-02-16', '2027-02-16']) await yech(d);
  const acc = await q('select kompaniya_id, bayt_kun::float b, holat from public.t2_hm_xotira_oy order by 1');
  t(acc.length === 3 && acc[0].kompaniya_id == 1 && acc[0].b === 2 * GB && acc[1].kompaniya_id == 3 && acc[2].kompaniya_id == 5, 'oyiga kompaniyaga BITTA qator; ikki kun aniq yig\'ildi; takror qo\'shilmadi');
  t(acc[2].b === 2 * MB, 'mayda ortiqcha yo\'qolmaydi (2 MB-kun saqlanadi)');
  t(!acc.some((z) => z.kompaniya_id == 2) && (await sarf()).length === 0, 'ortiqcha yo\'q kompaniya: qator yo\'q; oy tugamaguncha daftar yo\'q');

  // oy yopish
  const c = await yech('2027-03-01');
  t(c.oy_yopildi === 3 && c.olindi === 1 && c.qarz === 1 && c.bepul === 1, 'oy yopildi: 1 yechildi, 1 qarz, 1 bepul: ' + JSON.stringify(c));
  const l = await sarf();
  t(l.length === 1 && l[0].kompaniya_id == 1 && l[0].m === -0.27, 'BITTA daftar qatori (kompaniya 1), -0.27');
  await yech('2027-03-01'); await yech('2027-03-02');
  t((await sarf()).length === 1, 'idempotent: takror ishga tushirish ikkinchi qator yozmaydi');
  t(Number(await r('select public.t2_token_balans(3) as r')) === 0, 'balans manfiy bo\'lmadi');
  const x3 = (await q("select holat, token::float t from public.t2_hm_xotira_oy where kompaniya_id = 3 and oy = '2027-02-01'"))[0];
  t(x3.holat === 'qarz' && x3.t === 0.27, 'qarz saqlandi: 0.27');
  const x5 = (await q("select holat from public.t2_hm_xotira_oy where kompaniya_id = 5 and oy = '2027-02-01'"))[0];
  t(x5.holat === 'bepul', 'juda mayda oy = 0 token (bepul), daftar yo\'q');

  // qarz -> yuklash bloki -> to'ldirish -> yechish -> blok ochildi
  const kv3 = await r('select public._t2_hm_kvota_v1(3, null) as r');
  t(kv3.qarz_blok === true && Number(kv3.chegara) === 0 && Number(kv3.qarz_token) === 0.27, 'qarz > 0: yangi yuklash bloklandi (chegara 0), qarz ko\'rinadi');
  t(Number((await r('select public._t2_hm_kvota_v1(1, null) as r')).chegara) === 300 * MB, 'qarzsiz kompaniya bloklanmagan');
  await db.exec(`insert into public.t2_token_harakat (kompaniya_id, miqdor, tur, operation_id) values (3, 50, 'toldirish', gen_random_uuid())`);
  const l3 = (await sarf()).filter((z) => z.kompaniya_id == 3);
  t(l3.length === 1 && l3[0].m === -0.27, 'to\'ldirish: qarz avtomatik yechildi (bitta qator)');
  t(Number(await r('select public.t2_token_balans(3) as r')) === 49.73, 'balans 49.73');
  await db.exec(`insert into public.t2_token_harakat (kompaniya_id, miqdor, tur, operation_id) values (3, 10, 'toldirish', gen_random_uuid())`);
  t((await sarf()).filter((z) => z.kompaniya_id == 3).length === 1, 'ikkinchi to\'ldirish: qayta yechilmaydi');
  const kv3b = await r('select public._t2_hm_kvota_v1(3, null) as r');
  t(kv3b.qarz_blok === false && Number(kv3b.chegara) === 300 * MB, 'qarz yopildi: blok ochildi');

  // qisman: to'ldirish qarzdan kam bo'lsa yechilmaydi
  await db.exec(`insert into public.t2_hm_xotira_oy values (3, '2027-01-01', 1, '2027-01-31', 'qarz', 99)`);
  await db.exec(`insert into public.t2_token_harakat (kompaniya_id, miqdor, tur, operation_id) values (3, 5, 'toldirish', gen_random_uuid())`);
  t((await q("select holat from public.t2_hm_xotira_oy where kompaniya_id = 3 and oy = '2027-01-01'"))[0].holat === 'qarz', 'yetmaydigan to\'ldirish: qarz qoladi, balans manfiy emas');
  await db.exec("delete from public.t2_hm_xotira_oy where oy = '2027-01-01'");

  const kv1 = await r('select public._t2_hm_kvota_v1(1, null) as r');
  t(Number(kv1.ortiqcha_bayt) === GB && Number(kv1.limit) === 300 * MB && kv1.kunlik_token !== null && 'oy_token' in kv1, 'kvota javobi: ortiqcha_bayt, kunlik_token, oy_token (joriy oy qatori bolmasa null)');
  const kv2 = await r('select public._t2_hm_kvota_v1(2, null) as r');
  t(Number(kv2.ortiqcha_bayt) === 0 && Number(kv2.kunlik_token) === 0, 'ortiqcha yo\'q: 0 bayt, 0 token');
  const kvS = await r('select public._t2_hm_kvota_v1(null, 7) as r');
  t(Number(kvS.limit) === 100 * MB && Number(kvS.ortiqcha_bayt) === 400 * MB && kvS.kunlik_token === null && kvS.qarz_blok === false, 'shaxsiy: 100 MB, token null (hamyon yo\'q), qarz yo\'q');
  t(!(await q('select 1 from public.t2_hm_xotira_oy where kompaniya_id = 7')).length, 'shaxsiy foydalanuvchiga yig\'ilmaydi');

  // eski kunlik funksiya yadroga topshiradi
  const e1 = await r('select public.t2_hm_hisobla_v1($1::date) as r', ['2027-03-04']);
  t(e1.ok === true, 't2_hm_hisobla_v1 yadroga topshiradi: ' + JSON.stringify(e1));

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
