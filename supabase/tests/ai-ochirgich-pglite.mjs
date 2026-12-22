// AI-OCHIRGICH (20270212010800) — pglite: platforma va kompaniya o'chirgichi, sarf tekshiruvi qopqog'i, audit, ruxsat, idempotentlik, rollback.
// Isbotlar: (1) migratsiyadan OLDIN AI avvalgidek (yoqiq); (2) platforma o'chiq => sarf_tekshir PLATFORMA_AI_OCHIQ, token yechilmaydi (sarf qatori yo'q);
// (3) kompaniya o'chiq => KOMPANIYA_AI_OCHIQ faqat shu kompaniyada; (4) faqat superadmin platformani, faqat admin kompaniyani o'zgartiradi;
// (5) sabab majburiy; (6) har o'zgarishga bitta audit qatori, o'zgarmas; (7) operation_id idempotent; (8) eski saqlash sababsiz AI bayrog'ini o'zgartirmaydi;
// (9) platforma qatori yo'q => AI yoqiq (fail-safe); (10) foydalanuvchi holatida sabab/USD yo'q; (11) acceptance va rollback.
// REAL migratsiya matnlari; faqat tashqi chegara (a'zolik, obuna helperi, balans, audit) — fixture.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = async (f) => (await readFile(new URL(f, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const M = '../migrations/';
const NEW = '20270212010800_t2_ai_ochirgich_v1';
const extract = (src, start, end) => {
  const a = src.indexOf(start); assert.ok(a >= 0, 'topilmadi: ' + start);
  const b = src.indexOf(end, a); assert.ok(b > a, 'oxiri topilmadi: ' + end);
  return src.slice(a, b + end.length);
};
const q = async (s, p = []) => (await db.query(s, p)).rows;
const u = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let checks = 0; const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const rpc = async (nom, ...args) => (await q(`select public.${nom}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as r`, args))[0].r;
const tekshir = (a, k) => rpc('t2_agent_sarf_tekshir_v1', a, k);

const sa = await sql(M + '20260914120000_t2_platforma_superadmin_context_v1.sql');
const azo = await sql(M + '20260830052000_t2_company_storage_foundation_v1.sql');
const cp = await sql(M + '20261103120000_t2_agent_control_plane_v1.sql');
const muhit = await sql(M + '20261106260000_t2_agent_ish_muhiti_v1.sql');
const byu = await sql(M + '20261106290000_t2_agent_sarf_byudjet_v1.sql');
const ks = await sql(M + '20261106310000_t2_agent_kompaniya_sozlama_v1.sql');
const ob = await sql(M + '20270212009500_t2_obuna_limit_v1.sql');
const yangi = await sql(M + NEW + '.sql');
const acceptance = await sql(M + NEW + '.acceptance.sql');
const rollback = await sql(M + NEW + '.rollback.sql');

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key, nom text);
    create table public.t2_foydalanuvchi(id bigint primary key, login text, holat text default 'faol');
    create table public.t2_azolik(id bigint generated always as identity primary key, kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text);
    create table public.t2_audit_jurnal(k bigint, amal text, tur text, izoh text, kim text);
    create function public.t2_audit_yoz(k bigint, amal text, tur text, o bigint, izoh text, kim text, ip text) returns void language sql as
      'insert into public.t2_audit_jurnal values ($1,$2,$3,$5,$6)';
    insert into public.t2_kompaniya values (1,'A'),(2,'B');
    insert into public.t2_foydalanuvchi(id, login) values (7,'boss7'),(8,'pto8'),(9,'boss9'),(99,'root');
    insert into public.t2_azolik(kompaniya_id, foydalanuvchi_id, rol, holat) values (1,7,'boss','faol'),(1,8,'pto','faol'),(2,9,'boss','faol'),(1,99,'superadmin','faol');
    -- tashqi chegara: obuna helperi va balans (har doim yetarli)
    create function public.t2_token_balans(k bigint) returns numeric language sql as 'select 1000::numeric';
    create function public._t2_obuna_yech_v1(a bigint, k bigint, t numeric, m boolean default false, c boolean default false) returns jsonb language sql as $$select '{"manba":"balans"}'::jsonb$$;`);
  await db.exec(extract(sa, 'create or replace function public.t2_platforma_superadmin', '$$;'));
  await db.exec(extract(azo, 'create or replace function public.t2_actor_kompaniya_azo_tekshir', 'end $$;'));
  await db.exec(extract(cp, 'create or replace function public.t2_agent_scope_guard_v1(', 'end $$;'));
  await db.exec(extract(muhit, 'create or replace function public._t2_agent_qaror_rol_ok', '$$;'));
  await db.exec(extract(byu, 'create table if not exists public.t2_agent_sarf (', 'create index if not exists t2_agent_sarf_komp_ix on public.t2_agent_sarf (kompaniya_id, vaqt desc);'));
  await db.exec(extract(byu, 'create table if not exists public.t2_agent_byudjet (', 'create unique index if not exists t2_agent_byudjet_uq on public.t2_agent_byudjet (coalesce(kompaniya_id, 0));'));
  await db.exec(extract(byu, 'create or replace function public._t2_agent_oy_sarfi_v1', '$$;'));
  await db.exec(`alter table public.t2_agent_sarf add column mijoz_token numeric, add column mijoz_usd numeric, add column ustama_foiz numeric;`);
  await db.exec(extract(ks, 'create table if not exists public.t2_agent_kompaniya_sozlama (', '\n);'));
  await db.exec(extract(ks, 'create or replace function public.t2_agent_kompaniya_sozlama_saqla_v1', 'end $$;'));
  // OBUNA migratsiyasidagi sarf_tekshir (OLD) — REAL tana
  await db.exec(extract(ob, 'create or replace function public.t2_agent_sarf_tekshir_v1', 'end $$;'));
  await db.exec(`insert into public.t2_agent_byudjet(kompaniya_id, oylik_limit_usd, faol, actor_id) values (null, 1000, true, 99);
    create table public.t2_ai_ish(id bigint primary key, ai_holat text, holat text, faktlar jsonb, kirish_token int, chiqish_token int, narx_usd numeric, model text, xato_kod text);
    create table public.t2_ai_natija(ish_id bigint, xulosa text, quruq boolean);`);

  // (1) migratsiyadan OLDIN: AI avvalgidek yoqiq
  eq((await tekshir(7, 1)).ok, true, 'OLD: yoqiq');
  eq((await tekshir(99, null)).ok, true, 'OLD: superadmin global');

  await db.exec(yangi);
  eq((await tekshir(7, 1)).ok, true, 'NEW: standart — AI yoqiq (platforma qatori false)');
  eq((await tekshir(7, 2)).code, 'COMPANY_ACCESS_DENIED', 'NEW: begona kompaniya baribir rad');

  // (4)/(5) ruxsat va sabab
  eq((await rpc('t2_ai_ochirgich_belgila_v1', 7, null, true, 'hodisa bor', u(1))).code, 'GLOBAL_SCOPE_DENIED', 'boss platformani o\'chira olmaydi');
  eq((await rpc('t2_ai_ochirgich_belgila_v1', 8, 1, true, 'sabab bor', u(2))).code, 'WRITE_ROLE_REQUIRED', 'pto kompaniyani o\'chira olmaydi');
  eq((await rpc('t2_ai_ochirgich_belgila_v1', 9, 1, true, 'sabab bor', u(3))).code, 'COMPANY_ACCESS_DENIED', 'begona kompaniya admini');
  eq((await rpc('t2_ai_ochirgich_belgila_v1', 99, null, true, '   ', u(4))).code, 'SABAB_KERAK', 'platforma: sababsiz');
  eq((await rpc('t2_ai_ochirgich_belgila_v1', 7, 1, true, 'abc', u(5))).code, 'SABAB_KERAK', 'kompaniya: qisqa sabab');
  eq((await rpc('t2_ai_ochirgich_belgila_v1', 99, null, null, 'sabab bor', u(6))).code, 'AI_OCHIRGICH_INVALID', 'holat null');
  eq((await q('select count(*)::int n from public.t2_ai_ochirgich_jurnal'))[0].n, 0, 'rad etilganlar jurnalga tushmaydi');

  // (3) kompaniya o'chirgichi
  const k1 = await rpc('t2_ai_ochirgich_belgila_v1', 7, 1, true, 'Xarajat nazorati: sinov', u(10));
  eq(k1, { ok: true, ochirilgan: true }, 'kompaniya o\'chirildi');
  const r1 = await tekshir(7, 1);
  eq([r1.ok, r1.code, r1.kim_yoqadi], [false, 'KOMPANIYA_AI_OCHIQ', 'kompaniya_admini'], 'kompaniya 1: rad, kim yoqadi aytiladi');
  eq((await tekshir(9, 2)).ok, true, 'kompaniya 2 ta\'sirlanmaydi');
  eq((await tekshir(99, null)).ok, true, 'global tekshiruv ta\'sirlanmaydi');
  eq((await q(`select ai_yoqilgan, ochirgan_actor_id::int a, ochirish_sabab from public.t2_agent_kompaniya_sozlama where kompaniya_id = 1`))[0],
    { ai_yoqilgan: false, a: 7, ochirish_sabab: 'Xarajat nazorati: sinov' }, 'kim/sabab saqlandi');
  eq((await q(`select amal from public.t2_audit_jurnal where k = 1`)).map((x) => x.amal), ['ai_ochirgich'], 'kompaniya audit qatori');

  // (7) idempotentlik
  eq(await rpc('t2_ai_ochirgich_belgila_v1', 7, 1, true, 'Xarajat nazorati: sinov', u(10)), { ok: true, ochirilgan: true, takror: true }, 'takror operation_id');
  eq((await rpc('t2_ai_ochirgich_belgila_v1', 7, 1, false, 'boshqa maqsad', u(10))).code, 'OPERATION_CONFLICT', 'operation_id boshqa maqsadda');
  eq(await rpc('t2_ai_ochirgich_belgila_v1', 7, 1, true, 'yana o\'chirish', u(11)), { ok: true, ochirilgan: true, ozgarmadi: true }, 'holat o\'zgarmasa — jurnal qatori yo\'q');
  eq((await q('select count(*)::int n from public.t2_ai_ochirgich_jurnal'))[0].n, 1, 'bitta o\'zgarish = bitta qator');

  // (8) eski saqlash AI bayrog'ini sababsiz o'zgartirmaydi, qolgan maydonlar ishlaydi
  eq((await rpc('t2_agent_kompaniya_sozlama_saqla_v1', 7, 1, true, null, true)).code, 'SABAB_KERAK', 'eski yo\'l bilan yoqib bo\'lmaydi');
  eq((await rpc('t2_agent_kompaniya_sozlama_saqla_v1', 7, 1, false, 500, true)).ok, true, 'o\'chiq holatini saqlagan holda limit o\'zgaradi');
  eq((await q(`select oylik_token_limit::int l, ai_yoqilgan from public.t2_agent_kompaniya_sozlama where kompaniya_id = 1`))[0], { l: 500, ai_yoqilgan: false }, 'limit yozildi, bayroq o\'zgarmadi');

  // kompaniyani qayta yoqish — yana sabab bilan
  eq((await rpc('t2_ai_ochirgich_belgila_v1', 7, 1, false, '', u(12))).code, 'SABAB_KERAK', 'yoqish ham sababsiz bo\'lmaydi');
  eq((await rpc('t2_ai_ochirgich_belgila_v1', 7, 1, false, 'Muammo hal bo\'ldi', u(12))).ok, true, 'yoqildi');
  eq((await tekshir(7, 1)).ok, true, 'kompaniya yana ishlaydi');

  // (2) platforma o'chirgichi
  const p1 = await rpc('t2_ai_ochirgich_belgila_v1', 99, null, true, 'Provayder nosozligi', u(20));
  eq(p1, { ok: true, ochirilgan: true }, 'platforma o\'chirildi');
  const before = (await q('select count(*)::int n from public.t2_agent_sarf'))[0].n;
  for (const [a, k] of [[7, 1], [9, 2], [99, null]]) {
    const r = await tekshir(a, k);
    eq([r.ok, r.code, r.kim_yoqadi], [false, 'PLATFORMA_AI_OCHIQ', 'platforma_admini'], `platforma o'chiq: ${a}/${k}`);
  }
  eq((await q('select count(*)::int n from public.t2_agent_sarf'))[0].n, before, 'token/sarf yozuvi yo\'q');

  // (10) foydalanuvchi holati: sabab ko'rinmaydi; admin tafsilot ko'radi; narx yo'q
  const hU = await rpc('t2_ai_ochirgich_holat_v1', 8, 1);
  eq([hU.ai_ochiq, hU.daraja, hU.tahrir_mumkin, hU.tafsilot, hU.jurnal], [false, 'platforma', false, {}, []], 'oddiy a\'zo: faqat holat');
  ok(!/usd|narx|marja|foyda|cost/i.test(JSON.stringify(hU)), 'foydalanuvchi holatida narx/USD yo\'q');
  const hS = await rpc('t2_ai_ochirgich_holat_v1', 99, null);
  eq([hS.platforma_ochirilgan, hS.tafsilot.sabab, hS.tafsilot.kim, hS.jurnal.length], [true, 'Provayder nosozligi', 'root', 1], 'superadmin tafsiloti');
  eq((await rpc('t2_ai_ochirgich_holat_v1', 7, null)).code, 'GLOBAL_SCOPE_DENIED', 'boss global holatni ko\'rmaydi');

  // platformani yoqish; (9) fail-safe: qator yo'q => yoqiq
  eq((await rpc('t2_ai_ochirgich_belgila_v1', 99, null, false, 'Provayder tiklandi', u(21))).ok, true, 'platforma yoqildi');
  eq((await tekshir(7, 1)).ok, true, 'yana ishlaydi');
  await db.exec('delete from public.t2_ai_ochirgich_platforma');
  eq((await tekshir(7, 1)).ok, true, 'qator yo\'q => AI yoqiq (fail-safe)');
  await db.exec(`insert into public.t2_ai_ochirgich_platforma(id, ochirilgan) values (1, false)`);

  // (6) audit jurnali: har o'zgarish bitta qator, o'zgarmas
  eq((await q('select daraja, ochirilgan, oldingi_ochirilgan from public.t2_ai_ochirgich_jurnal order by id')).map((x) => `${x.daraja}:${x.oldingi_ochirilgan}->${x.ochirilgan}`),
    ['kompaniya:false->true', 'kompaniya:true->false', 'platforma:false->true', 'platforma:true->false'], 'jurnal tartibi');
  await assert.rejects(db.exec('update public.t2_ai_ochirgich_jurnal set sabab = \'xxxxx\''), /AI_OCHIRGICH_JURNAL_OZGARMAS/); checks++;
  await assert.rejects(db.exec('delete from public.t2_ai_ochirgich_jurnal'), /AI_OCHIRGICH_JURNAL_OZGARMAS/); checks++;

  // (11) acceptance va rollback
  await db.exec(acceptance); checks++;
  await db.exec(rollback); checks++;
  ok((await q(`select to_regclass('public.t2_ai_ochirgich_jurnal') as t`))[0].t === null, 'rollback: jurnal yo\'q');
  eq((await tekshir(7, 1)).ok, true, 'rollback keyin: AI avvalgidek');
  ok(!/PLATFORMA_AI_OCHIQ/.test((await q(`select pg_get_functiondef('public.t2_agent_sarf_tekshir_v1(bigint,bigint)'::regprocedure) d`))[0].d), 'rollback: eski tana');
  console.log(`ai-ochirgich-pglite: OK (${checks} tekshiruv)`);
} finally { await db.close?.(); }
