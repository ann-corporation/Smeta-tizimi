// 20270303100000_t2_audit_tuzatish_v1 — qaytarim ishorasi (3 funksiya), versiya qo'riqchisi ruxsati, brauzer roli, kamchilik triage qaytarish. Sintetik; bazaga ulanmaydi.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/audit-tuzatish-pglite.mjs
// HAQIQIY: migratsiya .sql/.rollback/.acceptance. STUB: t2_tolov, uchta o'qish funksiyasining qaytarim qismi, qo'riqchi jadvali va audit funksiyasi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const V = async (s, p = []) => Object.values((await db.query(s, p)).rows[0])[0];
const NOM = '20270303100000_t2_audit_tuzatish_v1';
const fayl = (tur) => readFileSync(new URL(`../migrations/${NOM}${tur ? '.' + tur : ''}.sql`, import.meta.url), 'utf8');
let n = 0; const ok = (shart, m) => { assert.ok(shart, m); n++; console.log('  ok ' + m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_tolov(id bigint generated always as identity primary key, shartnoma_id bigint, summa numeric, tur text, holat text default 'faol');
  create table public.t2_kamchilik(id bigint primary key, triage_holat text, triage_urinish int default 0, yangilandi timestamptz);
  insert into public.t2_kamchilik(id, triage_holat, triage_urinish) values (1, 'jarayonda', 1), (2, 'jarayonda', 3), (3, 'xato', 3), (4, 'navbat', 0);
  create table public.t2_versiya_xabardorlik_ruxsat(nom text primary key, toifa text not null, sabab text not null, qoshildi timestamptz default now());
  -- Uchta funksiyaning yamoqdan OLDINGI (xato) ko'rinishi: har biri o'z taxallusi bilan.
  create function public.t2_zakazchik_bugun_v1(p bigint) returns numeric language sql stable as
    $$ select sum(case when t3.tur = 'qaytarim' then -t3.summa else t3.summa end) from public.t2_tolov t3 where t3.shartnoma_id = p and t3.holat <> 'bekor' $$;
  create function public.t2_sub_qamrov_hisob_kitob_v1(p bigint) returns numeric language sql stable as
    $$ select coalesce(sum(case when tl.tur = 'qaytarim' then -tl.summa else tl.summa end), 0) from public.t2_tolov tl where tl.shartnoma_id = p $$;
  create function public.t2_zakazchik_sverka_v1(p bigint) returns numeric language sql stable as
    $$ select sum(case when t.tur = 'qaytarim' then -t.summa else t.summa end) from public.t2_tolov t where t.shartnoma_id = p $$;
  create function public.t2_f2_resurs_tushgan_royxat_v1(a bigint, k bigint) returns int language sql stable as 'select 1';
  revoke all on function public.t2_f2_resurs_tushgan_royxat_v1(bigint, bigint) from public, anon; -- 20270109000000 dagi kabi
  grant execute on function public.t2_f2_resurs_tushgan_royxat_v1(bigint, bigint) to authenticated, service_role;
  -- Kesh triggeri: 't2_qator' faqat yorliq.
  create function public._t2_kesh_t2_qator_ins() returns trigger language plpgsql as $$ begin perform 't2_qator'::text; return null; end $$;
  create function public.t2_versiya_xabardorlik_audit_v1() returns table(obyekt_turi text, nom text, argumentlar text, sabab text) language sql stable as
    $$ select 'funksiya'::text, p.proname::text, ''::text, 'x'::text from pg_proc p
        where p.pronamespace = 'public'::regnamespace and p.prosrc ~ '\\mt2_qator\\M' and p.proname <> 't2_versiya_xabardorlik_audit_v1'
          and not exists (select 1 from public.t2_versiya_xabardorlik_ruxsat r where r.nom = p.proname) $$;
  -- 1-shartnoma: forma (manfiy) qaytarim; 2-shartnoma: 1C (musbat) qaytarim. Ikkalasida 100 to'landi, 30 qaytarildi.
  insert into public.t2_tolov(shartnoma_id, summa, tur) values (1, 100, 'tolov'), (1, -30, 'qaytarim'), (2, 100, 'tolov'), (2, 30, 'qaytarim');
`);
const FN = ['t2_zakazchik_bugun_v1', 't2_sub_qamrov_hisob_kitob_v1', 't2_zakazchik_sverka_v1'];

for (const f of FN) ok(Number(await V(`select public.${f}(1)`)) === 130, `oldin: ${f} forma qaytarimini qo'shib yuboradi (130)`);
await assert.rejects(db.exec(fayl('acceptance')), /qaytarim/); n++; console.log('  ok qabul tekshiruvi yamoqsiz bazani rad etadi');

await db.exec(fayl());
for (const f of FN) {
  ok(Number(await V(`select public.${f}(1)`)) === 70, `keyin: ${f} forma qaytarimi = 70`);
  ok(Number(await V(`select public.${f}(2)`)) === 70, `keyin: ${f} 1C qaytarimi = 70`);
}
ok(Number(await V('select count(*) from public.t2_versiya_xabardorlik_audit_v1()')) === 0, "versiya qo'riqchisi bo'sh");
ok(!(await V("select has_function_privilege('authenticated', 'public.t2_f2_resurs_tushgan_royxat_v1(bigint,bigint)', 'execute')")), 'authenticated chaqira olmaydi');
ok(await V("select has_function_privilege('service_role', 'public.t2_f2_resurs_tushgan_royxat_v1(bigint,bigint)', 'execute')"), 'service_role chaqira oladi');
await db.exec(fayl('acceptance')); n++; console.log('  ok qabul tekshiruvi o\'tdi');

// Kamchilik triage: faqat `jarayonda` qatorlar urinishsiz navbatga qaytadi; takror chaqiruv hech narsa qilmaydi.
ok(Number((await V('select public.t2_kamchilik_triage_qaytar_v1($1::bigint[])', [[1, 2, 3, 4, 99]])).qaytarildi) === 2, 'triage: 2 ta jarayondagi qator qaytdi');
const kq = (await db.query('select id, triage_holat h, triage_urinish u from public.t2_kamchilik order by id')).rows.map((r) => `${r.id}:${r.h}:${r.u}`).join(' ');
ok(kq === '1:navbat:0 2:navbat:2 3:xato:3 4:navbat:0', 'triage: urinish kamaydi, «xato» va «navbat» qatorlarga tegilmadi (' + kq + ')');
ok(Number((await V('select public.t2_kamchilik_triage_qaytar_v1($1::bigint[])', [[1, 2]])).qaytarildi) === 0, 'triage: takror chaqiruv zararsiz');

await db.exec(fayl()); // qayta qo'llash zararsiz
ok(Number(await V('select public.t2_zakazchik_sverka_v1(1)')) === 70, "qayta qo'llash: natija o'zgarmaydi");

await db.exec('drop function public.t2_sub_qamrov_hisob_kitob_v1(bigint)');
await db.exec(fayl()); n++; console.log("  ok prodda hali yo'q funksiya o'tkazib yuboriladi");

await db.exec(fayl('rollback'));
ok(Number(await V('select public.t2_zakazchik_bugun_v1(1)')) === 130, 'rollback: oldingi holat');
ok(Number(await V('select count(*) from public.t2_versiya_xabardorlik_ruxsat')) === 0, "rollback: ruxsat yozuvlari o'chdi");
console.log(`audit-tuzatish-pglite: ${n} tekshiruv OK`);
await db.close();
