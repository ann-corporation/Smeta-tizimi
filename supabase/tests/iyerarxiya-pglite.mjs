// 20270219100000 — kompaniya daraxti (loyiha › shartnoma › obyekt › razdel): sintetik pglite, haqiqiy bazaga tegilmaydi.
// Haqiqiy matn: funksiyaning o'zi, kesh (_t2_kesh_ol/_t2_kesh_yoz), obyekt jurnali va uning t2_qator triggeri, obyekt doirasi. Stub: a'zolik va ruxsat.
// Ishga tushirish: PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/iyerarxiya-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditFkSql } from './lib/audit-fk.mjs';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL('../migrations/' + f + '.sql', import.meta.url), 'utf8');
const NOM = '20270219100000_t2_iyerarxiya_v1';
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const daraxt = async (k = 1, a = 7) => (await q('select public.t2_kesh_iyerarxiya_v1($1,$2) r', [k, a]))[0].r;
const jadval = (src, nom) => { const i = src.indexOf(`create table if not exists public.${nom} (`); assert.ok(i >= 0, nom); return src.slice(i, src.indexOf('\n);', i) + 3); };
const funksiya = (src, nom) => {
  const m = new RegExp(`create or replace function public\\.${nom}\\(`).exec(src); assert.ok(m, nom);
  const rest = src.slice(m.index); const d = /\$[a-z]*\$/.exec(rest);
  const oxir = rest.indexOf(d[0], d.index + d[0].length); return rest.slice(0, rest.indexOf(';', oxir) + 1);
};

await db.exec(`
  create role anon; create role authenticated; create role service_role; set check_function_bodies = off;
  create table public.t2_kompaniya(id bigint primary key, nom text);
  create table public.t2_loyiha(id bigint primary key, kompaniya_id bigint, nom text, holat text default 'faol');
  create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, holat text default 'faol', loyiha_id bigint);
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, raqam text, nom text, holat text default 'faol', loyiha_id bigint, asosiy boolean default true, turi text, jami_nds_bilan numeric);
  create table public.t2_shartnoma_bog(shartnoma_id bigint, obyekt_id bigint unique, holat text default 'faol');
  create table public.t2_shartnoma_qoshimcha_bog(kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_qator(id bigint primary key, obyekt_id bigint, ota_id bigint, tur text, nom text, tartib int, versiya_holat text default 'faol');
  create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text default 'faol');
  create table public.t2_obyekt_foydalanuvchi_ruxsat(obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public._yoq(foydalanuvchi_id bigint, ruxsat text);
  create function public.t2_platforma_superadmin(a bigint) returns boolean language sql stable as 'select false';
  create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql stable as $$ declare r text; begin
    select rol into r from public.t2_azolik where kompaniya_id = k and foydalanuvchi_id = a and holat = 'faol';
    if r is null then raise exception 'AZO_EMAS' using errcode = '42501'; end if; return r; end $$;
  create function public.t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql stable as
    'select not exists (select 1 from public._yoq y where y.foydalanuvchi_id = a and y.ruxsat = p)';
  create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql stable as
    'begin if not public.t2_permission_allowed_v2(k, a, p) then raise exception ''PERMISSION_DENIED'' using errcode = ''42501''; end if; end';
`);
await db.exec(auditFkSql());
const kesh = await sql('20270212002400_t2_hisob_kesh_v1');
await db.exec(jadval(kesh, 't2_hisob_kesh') + funksiya(kesh, '_t2_kesh_ol') + funksiya(kesh, '_t2_kesh_yoz'));
const jurnal = await sql('20270204000200_t2_obyekt_paket_delta_v1');
await db.exec(jadval(jurnal, 't2_obyekt_jurnal') + jadval(jurnal, 't2_obyekt_jurnal_chegara') + funksiya(jurnal, 't2_obyekt_jurnal_qator_tr'));
await db.exec(`
  insert into public.t2_obyekt_jurnal_chegara values (1, pg_current_xact_id());
  create trigger j_i after insert on public.t2_qator referencing new table as new_t for each statement execute function public.t2_obyekt_jurnal_qator_tr();
  create trigger j_u after update on public.t2_qator referencing old table as old_t new table as new_t for each statement execute function public.t2_obyekt_jurnal_qator_tr();
  create trigger j_d after delete on public.t2_qator referencing old table as old_t for each statement execute function public.t2_obyekt_jurnal_qator_tr();
`);
await db.exec(funksiya(await sql('20261108000000_t2_ekotizim_f1_yadro_v1'), '_t2_obyekt_doira_ok'));
const yangi = await sql(NOM);
await db.exec(yangi);
await db.exec(yangi); // qayta qo'llash xavfsiz
await db.exec(await sql(NOM + '.acceptance'));

await db.exec(`
  insert into public.t2_kompaniya values (1,'K1'),(2,'K2');
  insert into public.t2_loyiha values (1,1,'Loyiha A','faol'),(2,1,'Loyiha B','faol'),(3,1,'Bekor loyiha','bekor'),(9,2,'Begona loyiha','faol');
  insert into public.t2_obyekt values (10,1,'Bino','faol',1),(11,1,'Yo‘l','faol',null),(12,1,'Yangi obyekt','faol',null),(13,1,'Bekor','bekor',1),(14,1,'Maydon','faol',2),(90,2,'Begona obyekt','faol',9);
  insert into public.t2_shartnoma(id,kompaniya_id,raqam,nom,loyiha_id,asosiy,turi,holat,jami_nds_bilan) values
    (100,1,'S-1','Bosh pudrat',1,true,'asosiy','faol',5),(101,1,'S-2','Yo‘l ishlari',2,true,'asosiy','faol',5),(102,1,'S-3','Subpudrat',1,false,'subpudrat','faol',5),(103,1,'S-4','Yopilgan',2,true,'asosiy','bekor',5),(900,2,'B-1','Begona',9,true,'asosiy','faol',5);
  insert into public.t2_shartnoma_bog values (100,10),(101,11),(103,14),(900,90);
  insert into public.t2_shartnoma_qoshimcha_bog values (1,102,10,'faol'),(1,102,11,'faol'),(1,102,12,'bekor');
  insert into public.t2_azolik values (1,7,'pto'),(1,8,'usta'),(1,6,'pto'),(1,5,'pto'),(2,20,'boss');
  insert into public.t2_obyekt_foydalanuvchi_ruxsat values (11,8);
  insert into public._yoq values (6,'object.read'),(5,'document.read'),(5,'smeta.read');
  insert into public.t2_qator values (1,10,null,'rz','Poydevor',2),(2,10,null,'rz','Yer ishlari',1),(3,10,2,'rz','Qazish',3),(4,10,1,'bl','Beton',4),(6,11,null,'rz','Asfalt',1),(7,90,null,'rz','Begona razdel',1);
  insert into public.t2_qator values (5,10,null,'rz','Eski razdel',1,'arxiv');
`);

let ok = 0; const tek = async (nom, f) => { await f(); ok++; console.log('ok', nom); };
const ob = (d, id) => d.obyektlar.find((x) => x.id === id);
const keshVer = async () => Object.fromEntries((await q(`select obyekt_id, versiya || '@' || hisoblandi::text v from public.t2_hisob_kesh where tur = 'ier_razdel'`)).map((x) => [x.obyekt_id, x.v]));

await tek('to‘rt qavat; bog‘lanish yo‘q obyekt null bilan qoladi, yashirilmaydi', async () => {
  const d = await daraxt();
  assert.deepEqual(d.obyektlar.map((x) => x.id).sort(), [10, 11, 12, 14]);
  assert.deepEqual([ob(d, 10).loyiha_id, ob(d, 10).shartnoma_id], [1, 100]);
  assert.deepEqual([ob(d, 11).loyiha_id, ob(d, 11).shartnoma_id], [2, 101]); // loyiha shartnomadan
  assert.deepEqual([ob(d, 12).loyiha_id, ob(d, 12).shartnoma_id], [null, null]);
  assert.deepEqual([ob(d, 14).loyiha_id, ob(d, 14).shartnoma_id], [2, null]); // shartnomasi bekor
  assert.deepEqual(d.razdellar['10'].map((r) => r.nom), ['Yer ishlari', 'Poydevor', 'Qazish']); // tartib; arxiv versiya va ish qatori yo'q
  assert.equal(d.razdellar['10'][2].ota_id, 2);
  assert.equal(d.razdellar['12'], undefined);
  assert.deepEqual(d.loyihalar.map((l) => l.id), [1, 2]);
  assert.deepEqual(d.qoshimcha, [{ obyekt_id: 10, shartnoma_id: 102 }, { obyekt_id: 11, shartnoma_id: 102 }]);
});
await tek('begona kompaniya ma’lumoti va summa javobda yo‘q', async () => {
  const s = JSON.stringify(await daraxt());
  assert.ok(!/Begona|jami/.test(s));
});
await tek('a’zo emas va ruxsatsiz — kesh to‘la bo‘lsa ham rad', async () => {
  await assert.rejects(daraxt(1, 20), /AZO_EMAS/);
  await assert.rejects(daraxt(1, 6), /PERMISSION_DENIED/);
});
await tek('dala roli faqat biriktirilgan obyektini ko‘radi', async () => {
  const d = await daraxt(1, 8);
  assert.deepEqual(d.obyektlar.map((x) => x.id), [11]);
  assert.deepEqual(Object.keys(d.razdellar), ['11']);
  assert.deepEqual(d.qoshimcha.map((x) => x.obyekt_id), [11]);
});
await tek('ruxsat berilmagan qavat «yo‘q» emas, «ko‘rinmaydi» deb belgilanadi', async () => {
  const d = await daraxt(1, 5);
  assert.deepEqual(d.korinadi, { loyiha: true, shartnoma: false, razdel: false });
  assert.deepEqual([d.shartnomalar.length, Object.keys(d.razdellar).length, ob(d, 10).shartnoma_id], [0, 0, null]);
});
await tek('kesh: o‘zgarmasa qayta hisoblanmaydi; bitta smeta o‘zgarsa faqat o‘sha obyekt', async () => {
  const a = await keshVer(); assert.ok(a[10] && a[11]); await daraxt(); assert.deepEqual(await keshVer(), a);
  await db.exec(`insert into public.t2_obyekt_jurnal(obyekt_id, tur) values (10,'h'),(10,'meta')`); // fakt yozildi
  await daraxt(); assert.deepEqual(await keshVer(), a);
  await db.exec(`update public.t2_qator set nom = 'Asfalt qoplama' where id = 6`);
  const d = await daraxt(); const b = await keshVer();
  assert.equal(d.razdellar['11'][0].nom, 'Asfalt qoplama');
  assert.equal(b[10], a[10]); assert.notEqual(b[11], a[11]);
});
await tek('jurnal tozalangan bo‘lsa ham eskirgan ro‘yxat qaytmaydi', async () => {
  await daraxt();
  await db.exec(`update public.t2_qator set nom = 'Poydevor 2' where id = 1`);
  await db.exec(`delete from public.t2_obyekt_jurnal; update public.t2_obyekt_jurnal_chegara set pastki = pg_current_xact_id()`);
  assert.ok((await daraxt()).razdellar['10'].some((r) => r.nom === 'Poydevor 2'));
});
await tek('bog‘lanish o‘zgarishi darhol ko‘rinadi (kesh kutilmaydi)', async () => {
  await db.exec(`insert into public.t2_shartnoma_bog values (100,12)`);
  assert.deepEqual([ob(await daraxt(), 12).loyiha_id, ob(await daraxt(), 12).shartnoma_id], [1, 100]);
});
await tek('rollback funksiya va keshini olib tashlaydi', async () => {
  await db.exec(await sql(NOM + '.rollback'));
  assert.equal((await q(`select count(*)::int n from pg_proc where proname = 't2_kesh_iyerarxiya_v1'`))[0].n, 0);
  assert.equal((await q(`select count(*)::int n from public.t2_hisob_kesh where tur = 'ier_razdel'`))[0].n, 0);
});
console.log(`iyerarxiya-pglite: ${ok} ta tekshiruv o'tdi`);
