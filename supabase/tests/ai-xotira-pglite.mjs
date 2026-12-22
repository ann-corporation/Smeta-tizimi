// 20270212013600_t2_ai_xotira_v1 uchun lokal sintetik test (real ma'lumot yo'q, prodga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/ai-xotira-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270212013600_t2_ai_xotira_v1';
const m = (n) => readFile(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
let checks = 0;
const q1 = async (sql, p = []) => (await db.query(sql, p)).rows[0].r;
const ROY = (a, k, o, rejim = 'kontekst') => q1('select public.t2_ai_xotira_royxat_v1($1,$2,$3,$4) r', [a, k, o, rejim]);
const YOZ = (a, k, op, o) => q1('select public.t2_ai_xotira_yoz_v1($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10) r',
  [a, k, op, o.id ?? null, o.doira ?? null, o.obyekt_id ?? null, o.tur ?? null, o.mazmun, o.havola ? JSON.stringify(o.havola) : null, o.manba ?? 'qolda']);
const OCH = (a, k, id, op) => q1('select public.t2_ai_xotira_ochir_v1($1,$2,$3,$4) r', [a, k, id, op]);

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key, nom text);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint references t2_kompaniya(id), nom text);
  create table t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text default 'faol');
  create table t2_audit(id bigint generated always as identity primary key, kompaniya_id bigint, amal text, tafsilot text);
  create table t2_agent_profile(kod text primary key);
  create function t2_audit_yoz(k bigint, amal text, modul text, o bigint, t text, kim text, ip text) returns void language sql as $$insert into t2_audit(kompaniya_id, amal, tafsilot) values (k, amal, t)$$;
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $$declare r text; begin
    select rol into r from t2_azolik z where z.kompaniya_id = k and z.foydalanuvchi_id = a and z.holat = 'faol';
    if r is null then raise exception 'COMPANY_ACCESS_DENIED' using errcode = '42501'; end if; return r; end$$;
  create function t2_agent_scope_guard_v1(a bigint, k bigint) returns jsonb language plpgsql as $$declare r text; begin
    select rol into r from t2_azolik z where z.kompaniya_id = k and z.foydalanuvchi_id = a and z.holat = 'faol';
    if r is null then return jsonb_build_object('ok', false, 'code', 'COMPANY_ACCESS_DENIED'); end if; return jsonb_build_object('ok', true, 'rol', r); end$$;
  create function t2_platforma_superadmin(a bigint) returns boolean language sql as $$select false$$;
  create table t2_agent_xotira (
    id bigint generated always as identity primary key,
    kompaniya_id bigint references t2_kompaniya(id) on delete cascade,
    foydalanuvchi_id bigint,
    profil_kod text references t2_agent_profile(kod),
    kalit text not null check (kalit ~ '^[a-z0-9_.-]{2,80}$'),
    mazmun text not null check (length(mazmun) between 1 and 4000),
    manba text not null default 'agent', versiya integer not null default 1,
    yaratildi timestamptz not null default now(), yangilandi timestamptz not null default now());
  create unique index t2_agent_xotira_uq on t2_agent_xotira (coalesce(kompaniya_id, 0::bigint), coalesce(foydalanuvchi_id, 0::bigint), coalesce(profil_kod, ''::text), kalit);
  alter table t2_agent_xotira enable row level security;
  insert into t2_kompaniya values (1,'A'),(2,'B');
  insert into t2_obyekt values (100,1,'Obyekt-1'),(101,1,'Obyekt-2'),(200,2,'Obyekt-B');
  -- 10: A da pto; 11: A da kuzatuvchi; 12: B da boss; 13: A dan chiqqan (holat=chiqdi), B da a'zo
  insert into t2_azolik values (10,1,'pto','faol'),(11,1,'kuzatuvchi','faol'),(12,2,'boss','faol'),(13,1,'pto','chiqdi'),(13,2,'pto','faol');
  insert into t2_agent_xotira (kompaniya_id, foydalanuvchi_id, kalit, mazmun, manba) values
    (null, null, 'smeta.tizim1', 'tizim qoidasi: QQS alohida', 'actor:1'),
    (1, null, 'smeta.eski1', 'eski kompaniya xotirasi', 'actor:10'),
    (1, 13, 'smeta.eski2', 'chiqqan odamning shaxsiy xotirasi', 'actor:13');
`);
await db.exec(await m(`${nom}.sql`));
await db.exec(await m(`${nom}.acceptance.sql`)); checks++;

// yozish: shaxsiy, kompaniya, obyekt
let r = await YOZ(10, 1, 'op-0000001', { doira: 'foydalanuvchi', tur: 'afzallik', mazmun: 'javoblarni qisqa yoz' });
assert.equal(r.ok, true); const shaxsiyId = r.id; checks++;
r = await YOZ(10, 1, 'op-0000002', { doira: 'kompaniya', tur: 'atama', mazmun: 'bizda «zamena» deganda resurs almashtirish tushuniladi', manba: 'suhbat' });
assert.equal(r.ok, true); checks++;
r = await YOZ(10, 1, 'op-0000003', { doira: 'obyekt', obyekt_id: 100, tur: 'ochiq_masala', mazmun: 'loyihachidan tom chizmasi kutilmoqda' });
assert.equal(r.ok, true); const obyektId = r.id; checks++;
r = await YOZ(10, 1, 'op-0000004', { doira: 'kompaniya', tur: 'havola', mazmun: 'Kompaniya rekvizitlari tizimda saqlanadi', havola: { yol: '/admin/kompaniya', nom: 'Kompaniya rekvizitlari' } });
assert.equal(r.ok, true); checks++;

// idempotent: bir xil operation_id — yangi yozuv yo'q
const oldin = await q1('select count(*)::int r from t2_agent_xotira');
r = await YOZ(10, 1, 'op-0000001', { doira: 'foydalanuvchi', mazmun: 'javoblarni qisqa yoz' });
assert.equal(r.takror, true); assert.equal(await q1('select count(*)::int r from t2_agent_xotira'), oldin); checks += 2;

// maxfiy filtr (server qulfi)
for (const [i, s] of ['parolim: Qwerty123', 'SMS kod 482913', 'karta 8600 1234 5678 9012', 'token sk-abcdefghijklmnopqrstuv'].entries())
  assert.equal((await YOZ(10, 1, `op-maxfiy-${i}`, { doira: 'foydalanuvchi', mazmun: s })).code, 'XOTIRA_MAXFIY');
checks++;

// ruxsat: kuzatuvchi kompaniya/obyektga yozolmaydi, o'ziga yoza oladi; boshqa kompaniya obyekti rad
assert.equal((await YOZ(11, 1, 'op-0000010', { doira: 'kompaniya', mazmun: 'kuzatuvchi qarori' })).code, 'WRITE_ROLE_REQUIRED'); checks++;
assert.equal((await YOZ(11, 1, 'op-0000011', { doira: 'foydalanuvchi', mazmun: 'menga ruscha javob ber' })).ok, true); checks++;
assert.equal((await YOZ(10, 1, 'op-0000012', { doira: 'obyekt', obyekt_id: 200, mazmun: 'begona obyekt' })).code, 'OBYEKT_DENIED'); checks++;
await assert.rejects(YOZ(12, 1, 'op-0000013', { doira: 'foydalanuvchi', mazmun: 'begona kompaniya' }), /ACCESS|42501/); checks++;

// kontekst: A/10/obyekt 100 — tizim + kompaniya + o'z shaxsiy + shu obyekt; boshqa odamning shaxsiysi yo'q
r = await ROY(10, 1, 100);
const mazmunlar = r.yozuvlar.map((x) => x.mazmun);
assert.ok(mazmunlar.includes('tizim qoidasi: QQS alohida') && mazmunlar.includes('javoblarni qisqa yoz') && mazmunlar.includes('loyihachidan tom chizmasi kutilmoqda')); checks++;
assert.ok(!mazmunlar.includes('menga ruscha javob ber') && !mazmunlar.includes('chiqqan odamning shaxsiy xotirasi')); checks++;
assert.ok(r.yozuvlar.every((x) => x.kompaniya_id == null || Number(x.kompaniya_id) === 1)); checks++;
const ob = r.yozuvlar.find((x) => Number(x.id) === obyektId);
assert.equal(ob.doira, 'obyekt'); assert.equal(ob.obyekt_nom, 'Obyekt-1'); assert.equal(Number(ob.muallif_id), 10); assert.equal(ob.tahrir_mumkin, true); assert.equal(ob.muallif_ozi, true); checks++;
assert.equal((await ROY(11, 1, 100)).yozuvlar.find((x) => Number(x.id) === obyektId).muallif_ozi, false); checks++;
assert.equal((await ROY(11, 1, 100)).yozuvlar.find((x) => Number(x.id) === obyektId).tahrir_mumkin, false); checks++; // kuzatuvchi
assert.equal(r.yozuvlar.find((x) => x.doira === 'tizim').tahrir_mumkin, false); checks++;
assert.equal(Number(r.yozuvlar.find((x) => x.mazmun === 'eski kompaniya xotirasi').muallif_id), 10); checks++; // eski 'actor:N' manbasidan

// kontekst: boshqa obyektda obyekt-100 yozuvi yo'q; ekran rejimida bor
assert.ok(!(await ROY(10, 1, 101)).yozuvlar.some((x) => x.doira === 'obyekt')); checks++;
assert.ok((await ROY(10, 1, null, 'ekran')).yozuvlar.some((x) => Number(x.id) === obyektId)); checks++;
assert.equal((await ROY(10, 1, 200)).code, 'OBYEKT_DENIED'); checks++;

// B kompaniya: A ning hech bir yozuvi yo'q (faqat tizim)
r = await ROY(12, 2, 200);
assert.ok(r.yozuvlar.every((x) => x.doira === 'tizim')); checks++;
// A dan chiqqan foydalanuvchi A xotirasini (o'z shaxsiysini ham) ko'rmaydi
await assert.rejects(ROY(13, 1, null), /ACCESS|42501/); checks++;
assert.ok((await ROY(13, 2, null)).yozuvlar.every((x) => x.doira === 'tizim')); checks++;

// tuzatish: faqat egasi (shaxsiy); kuzatuvchi kompaniya yozuvini tuzatolmaydi
assert.equal((await YOZ(11, 1, 'op-0000020', { id: shaxsiyId, mazmun: 'boshqasini tuzatish' })).code, 'WRITE_ROLE_REQUIRED'); checks++;
r = await YOZ(10, 1, 'op-0000021', { id: shaxsiyId, mazmun: 'javoblarni juda qisqa yoz' });
assert.equal(r.tuzatildi, true);
assert.equal(await q1('select mazmun r from t2_agent_xotira where id = $1', [shaxsiyId]), 'javoblarni juda qisqa yoz'); checks++;

// o'chirish: modelga boshqa bormaydi
assert.equal((await OCH(11, 1, obyektId, 'op-0000030')).code, 'WRITE_ROLE_REQUIRED'); checks++;
r = await OCH(10, 1, obyektId, 'op-0000031');
assert.equal(r.ochirildi, true);
assert.ok(!(await ROY(10, 1, 100)).yozuvlar.some((x) => Number(x.id) === obyektId)); checks++;
assert.equal((await OCH(10, 1, obyektId, 'op-0000031')).takror, true); checks++;
assert.equal((await OCH(12, 2, shaxsiyId, 'op-0000032')).code, 'TOPILMADI'); checks++; // boshqa kompaniyadan o'chirib bo'lmaydi

// eski o'qish: obyekt yozuvlari kompaniya xotirasiga aralashmaydi
await YOZ(10, 1, 'op-0000040', { doira: 'obyekt', obyekt_id: 101, mazmun: 'ikkinchi obyekt masalasi ochiq' });
r = await q1('select public.t2_smeta_xotira_v1(10, 1) r');
assert.ok(!r.kompaniya.some((x) => x.mazmun === 'ikkinchi obyekt masalasi ochiq')); checks++;

// audit
assert.ok(await q1("select count(*)::int r from t2_audit where amal in ('ai_xotira_yoz','ai_xotira_ochir')") >= 6); checks++;

// rollback toza ishlaydi va eski ta'rif qaytadi
await db.exec(await m(`${nom}.rollback.sql`));
assert.equal(await q1("select count(*)::int r from information_schema.columns where table_name = 't2_agent_xotira' and column_name in ('obyekt_id','tur','havola','muallif_id','operation_id')"), 0); checks++;
assert.equal((await q1('select public.t2_smeta_xotira_v1(10, 1) r')).ok, true); checks++;
assert.equal(await q1("select to_regprocedure('public.t2_ai_xotira_royxat_v1(bigint,bigint,bigint,text)')::text r"), null); checks++;

console.log(`ai-xotira-pglite: ${checks} tekshiruv OK`);
