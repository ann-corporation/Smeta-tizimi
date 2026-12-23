// NARX-DINAMIKA-F1: t2_narx_joriy_v1 ustuvorligi, NULL != 0, sana oynalari, tenant izolyatsiyasi (sintetik PGlite).
// Haqiqiy migratsiya fayli + haqiqiy siblinglar (kalit funksiyalari, a'zolik tekshiruvi, price_basis jadvallari/resolver)
// ishlatiladi; faqat tashqi chegara (t2_kompaniya/t2_qator/t2_azolik/t2_audit_yoz) fixture.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditFkSql, AUDIT_FK_MIGRATSIYA } from './lib/audit-fk.mjs';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = file => readFile(new URL(file, import.meta.url), 'utf8');
const migration = '../migrations/20270201000100_t2_narx_kuzatuv_v1';
const extract = (source, start, end) => {
  const from = source.indexOf(start); const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `extract: ${start}`); return source.slice(from, to + end.length);
};
const q = async (text, params = []) => (await db.query(text, params)).rows;
const fails = async (text, params, code) => {
  try { await db.query(text, params); } catch (e) { if (code) assert.equal(e.code, code); return e; }
  assert.fail('expected failure: ' + text);
};
const D = '2026-03-15';
const v = (o, k, d) => (k in o ? o[k] : d);
let seq = 0;
// yoz(): [komp, actor] + maydonlar
const yoz = async (o, komp = 1, actor = 10, op = randomUUID()) => (await q(
  'select public.t2_narx_kuzatuv_yoz_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17) as r',
  [komp, actor, op, v(o, 'kod', 'MAT-1'), v(o, 'nom', 'Sement'), v(o, 'birlik', 'tn'), v(o, 'kat', 'MAT'), v(o, 'hudud', null), v(o, 'sana', '2026-01-10'),
    o.narx === undefined ? 100 : o.narx, v(o, 'nds', 'nds_siz'), o.xom ?? null, o.tur ?? 'kp', o.manba_id === undefined ? 5 : o.manba_id,
    o.snapshot ? JSON.stringify(o.snapshot) : null, v(o, 'ishonch', 'kuzatilgan'), o.tugash ?? null]))[0].r;
const joriy = async (o = {}, komp = 1) => (await q(
  'select public.t2_narx_joriy_v1($1,$2,$3,$4,$5,$6::date,$7,$8,$9,$10::date,$11) as r',
  [komp, v(o, 'kod', 'MAT-1'), v(o, 'nom', 'Sement'), v(o, 'birlik', 'tn'), v(o, 'hudud', null), v(o, 'sana', D), o.qator ?? null, v(o, 'kat', null),
    o.baza ?? null, o.bazaSana ?? null, o.xaridKun ?? null]))[0].r;
const num = v => (v === null ? null : Number(v));

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key);
    insert into public.t2_kompaniya values (1),(2);
    create table public.t2_foydalanuvchi(id bigint primary key);
    insert into public.t2_foydalanuvchi values (10),(20),(99);
    create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text);
    insert into public.t2_azolik values (1,10,'owner','faol'),(2,20,'owner','faol');
    create table public.t2_qator(id bigint primary key, kompaniya_id bigint, narx numeric, kat text);
    insert into public.t2_qator values (501,1,100,'MAT'),(502,2,100,'MAT');
    create table public.audit_fix(hodisa text);
    create function public.t2_audit_yoz(bigint,text,text,bigint,text,text,text) returns void language sql as
      $$ insert into public.audit_fix values ($2) $$;`);
  const reg = await sql('../migrations/20261013090000_t2_resurs_kategoriya_registry_v1.sql');
  await db.exec(extract(reg, 'create or replace function public.t2_resurs_nom_kalit', '$$;'));
  await db.exec(extract(reg, 'create or replace function public.t2_resurs_birlik_kalit', '$$;'));
  const azo = await sql('../migrations/20260903050000_t2_actor_azo_tekshir_remove_for_share_p0.sql');
  await db.exec(extract(azo, 'create or replace function public.t2_actor_kompaniya_azo_tekshir', 'end $function$;'));
  const pc = await sql('../migrations/20260921120000_t2_price_control_v1.sql');
  await db.exec(extract(pc, 'create table if not exists public.t2_price_basis (', '\n);'));
  await db.exec(extract(pc, 'create table if not exists public.t2_price_basis_line (', '\n);'));
  await db.exec(extract(pc, 'create or replace function public.t2_price_basis_resolve_v1', '$function$;'));
  await db.exec(auditFkSql({ nusxa: 'insert into public.audit_fix values (p_amal_turi);' })); // audit FK proddagidek
  await db.exec(await sql(migration + '.sql'));
  await db.exec((await sql(migration + '.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, ''));
  await db.exec(await sql(AUDIT_FK_MIGRATSIYA + '.sql'));

  // ── Grantlar / RLS ──
  const g = (await q(`select has_table_privilege('anon','public.t2_narx_kuzatuv','select') a, has_table_privilege('authenticated','public.t2_narx_davr','select') u,
    has_table_privilege('service_role','public.t2_narx_kuzatuv','select') s, has_table_privilege('service_role','public.t2_narx_kuzatuv','update') w,
    has_function_privilege('service_role','public.t2_narx_joriy_v1(bigint,text,text,text,text,date,bigint,text,numeric,date,integer)','execute') x,
    has_function_privilege('authenticated','public._t2_narx_davr_yangila_v1(bigint,text,text,text,text,date)','execute') y`))[0];
  assert.deepEqual(g, { a: false, u: false, s: true, w: false, x: true, y: false });

  // ── Yozish validatsiyasi: NULL != 0 ──
  assert.equal((await yoz({ narx: null })).code, 'NARX_NOMALUM');
  assert.equal((await yoz({ narx: 0 })).code, 'NARX_NOTOGRI');
  assert.equal((await yoz({ narx: -5 })).code, 'NARX_NOTOGRI');
  assert.equal((await yoz({ kod: '', nom: '' })).code, 'KALIT_REQUIRED');
  assert.equal((await yoz({ sana: null })).code, 'SANA_REQUIRED');
  assert.equal((await yoz({ tur: 'kp', manba_id: null })).code, 'INVALID_INPUT');
  assert.equal((await yoz({ tur: 'katalog_nashr', manba_id: null })).code, 'INVALID_INPUT');
  assert.equal((await yoz({ nds: 'nds_bilan', xom: null })).code, 'NARX_XOM_REQUIRED');
  assert.equal((await yoz({ ishonch: 'tasdiqlangan', nds: 'nomalum' })).code, 'INVALID_INPUT');
  assert.equal((await yoz({ tur: 'xato' })).code, 'INVALID_INPUT');
  assert.equal((await yoz({}, 1, 10, null)).code, 'OPERATION_ID_REQUIRED');
  await fails('select public.t2_narx_kuzatuv_yoz_v1(1,20,$1,\'M\',\'n\',\'tn\',null,null,\'2026-01-01\',5,\'nds_siz\',null,\'qol\',null,null,\'kuzatilgan\',null)', [randomUUID()], '42501');
  assert.equal((await q('select count(*)::int c from public.t2_narx_kuzatuv'))[0].c, 0, 'rad etilgan yozuvlar jadvalga tushmadi');
  await fails(`insert into public.t2_narx_kuzatuv(kompaniya_id,operation_id,actor_id,nom_key,sana,narx,manba_tur) values (1,gen_random_uuid(),10,'X','2026-01-01',0,'qol')`, [], '23514');

  // ── Bo'sh holat: NULL, smeta narxi (qator 501 narx=100) o'rniga QO'YILMAYDI ──
  let r = await joriy({ qator: 501 });
  assert.equal(r.ok, true); assert.equal(r.narx, null); assert.equal(r.yorliq, 'nomalum'); assert.equal(r.manba, null);
  r = await joriy({ qator: 501, baza: 100, bazaSana: '2025-01-01' });
  assert.equal(r.narx, null, 'F1 da indeks koeffitsienti NULL => taxminiy narx yo\'q');
  assert.equal((await joriy({ kod: '', nom: '' })).code, 'KALIT_REQUIRED');
  assert.equal((await joriy({ sana: null })).code, 'SANA_REQUIRED');

  // ── Idempotentlik ──
  const op = randomUUID();
  const a1 = await yoz({ narx: 120, sana: '2026-01-10', tur: 'kp', manba_id: 5 }, 1, 10, op);
  assert.equal(a1.ok, true); assert.equal(a1.takror, false);
  const a2 = await yoz({ narx: 999, sana: '2026-02-02', tur: 'kp', manba_id: 5 }, 1, 10, op);
  assert.equal(a2.takror, true); assert.equal(a2.id, a1.id);
  assert.equal((await q('select count(*)::int c from public.t2_narx_kuzatuv'))[0].c, 1);
  assert.equal((await yoz({}, 2, 20, op)).code, 'OPERATION_ID_CONFLICT');

  // ── Ustuvorlik 3: KP/katalog ──
  r = await joriy();
  assert.equal(num(r.narx), 120); assert.equal(r.manba, 'kp_katalog'); assert.equal(r.daraja, 3); assert.equal(r.ishonch, 'kuzatilgan');
  assert.equal(r.eskirgan_kun, 64); assert.equal(r.manba_tur, 'kp');
  // kalit: kod bo'lmasa nom bo'yicha faqat kodsiz kuzatuvlar; boshqa birlik mos kelmaydi
  assert.equal((await joriy({ kod: 'BOSHQA', nom: 'Sement' })).narx, null);
  assert.equal((await joriy({ birlik: 'kg' })).narx, null);
  assert.equal(num((await joriy({ kod: 'mat-1' })).narx), 120, 'kalit normallashtiriladi');

  // ── Ustuvorlik 2: haqiqiy xarid kp dan ustun (kp yangiroq bo'lsa ham) ──
  await yoz({ narx: 125, sana: '2026-03-01', tur: 'katalog_nashr', manba_id: null, snapshot: { yil: 2026, kvartal: 1 } });
  assert.equal(num((await joriy()).narx), 125, 'eng yangi katalog nashri');
  await yoz({ narx: 130, sana: '2026-02-01', tur: 'prixod', manba_id: 77, ishonch: 'tasdiqlangan' });
  r = await joriy();
  assert.equal(num(r.narx), 130); assert.equal(r.manba, 'xarid'); assert.equal(r.daraja, 2); assert.equal(r.ishonch, 'tasdiqlangan'); assert.equal(r.manba_id, 77);
  assert.equal(r.eskirgan_kun, 42); assert.equal(r.kuzatuv_id !== null, true);

  // ── Sana oynalari ──
  assert.equal(num((await joriy({ sana: '2026-01-31' })).narx), 120, 'kelajak sanali kuzatuvlar ishlatilmaydi (prixod 02-01, katalog 03-01)');
  assert.equal((await joriy({ sana: '2026-01-09' })).narx, null, 'birinchi kuzatuvdan oldin — noma\'lum');
  assert.equal(num((await joriy({ xaridKun: 10 })).narx), 125, 'prixod 42 kun eski, N=10 => kp/katalog');
  assert.equal(num((await joriy({ xaridKun: 42 })).narx), 130, 'N=42 chegarada kiradi');
  assert.equal(num((await joriy({ xaridKun: 0, sana: '2026-02-01' })).narx), 130);
  assert.equal((await joriy({ xaridKun: -1 })).code, 'INVALID_INPUT');
  await yoz({ narx: 140, sana: '2026-03-10', tur: 'prixod', manba_id: 78, tugash: '2026-03-12' });
  assert.equal(num((await joriy({ sana: '2026-03-12' })).narx), 140, 'amal_tugash kuni ham amal qiladi');
  assert.equal(num((await joriy({ sana: '2026-03-13' })).narx), 130, 'amal_tugash o\'tgach 140 chetlatiladi');
  assert.equal(num((await joriy({ sana: '2026-03-09' })).narx), 130);

  // ── Ustuvorlik 1: tasdiqlangan protokol + valid_from/valid_to ──
  await db.exec(`insert into public.t2_price_basis(id,kompaniya_id,basis_type,holat,operation_id) overriding system value values
      (1,1,'PRICE_AGREEMENT_PROTOCOL','tasdiqlangan',gen_random_uuid()), (2,1,'PRICE_AGREEMENT_PROTOCOL','qoralama',gen_random_uuid());
    insert into public.t2_price_basis_line(basis_id,qator_id,approved_price,valid_from,valid_to) values (1,501,150,'2026-03-01','2026-03-31'),(2,501,999,'2026-04-01',null);`);
  r = await joriy({ qator: 501 });
  assert.equal(num(r.narx), 150); assert.equal(r.manba, 'protokol'); assert.equal(r.daraja, 1); assert.equal(r.ishonch, 'tasdiqlangan');
  assert.equal(r.sana, '2026-03-01'); assert.equal(r.amal_gacha, '2026-03-31');
  assert.equal(num((await joriy()).narx), 130, 'qator_id berilmasa protokol ishlatilmaydi (u qator darajasida)');
  assert.equal(num((await joriy({ qator: 501, sana: '2026-02-28' })).narx), 130, 'valid_from dan oldin');
  assert.equal(num((await joriy({ qator: 501, sana: '2026-04-15' })).narx), 130, 'valid_to dan keyin; qoralama protokol hisobga olinmaydi');
  assert.equal(num((await joriy({ qator: 501, sana: '2026-03-31' })).narx), 150, 'valid_to kuni');

  // ── Tenant izolyatsiyasi ──
  assert.equal((await joriy({}, 2)).narx, null, 'boshqa kompaniya kuzatuvlarini ko\'rmaydi');
  assert.equal((await joriy({ qator: 501 }, 2)).code, 'QATOR_NOT_IN_COMPANY');
  assert.equal((await joriy({ qator: 502 }, 1)).code, 'QATOR_NOT_IN_COMPANY');
  assert.equal((await joriy({ qator: 999 }, 1)).code, 'QATOR_NOT_IN_COMPANY');
  const k2 = await yoz({ narx: 77, sana: '2026-03-01', tur: 'qol', manba_id: null }, 2, 20);
  assert.equal(k2.ok, true);
  assert.equal(num((await joriy({}, 2)).narx), 77); assert.equal(num((await joriy({}, 1)).narx), 130);
  assert.equal((await q('select count(*)::int c from public.t2_narx_davr where kompaniya_id = 2'))[0].c, 1);
  const bekor = async (komp, actor, id, ver) => (await q('select public.t2_narx_kuzatuv_bekor_v1($1,$2,$3,$4) as r', [komp, actor, id, ver]))[0].r;
  assert.equal((await bekor(1, 10, k2.id, 1)).code, 'NOT_FOUND', 'boshqa kompaniya qatorini bekor qilib bolmaydi');
  await fails('select public.t2_narx_kuzatuv_bekor_v1(2,10,$1,1)', [k2.id], '42501');

  // ── Davr (hosila) agregati ──
  await yoz({ kod: 'D-1', nom: 'Beton', birlik: 'm3', narx: 10, sana: '2026-05-03', tur: 'prixod', manba_id: 1, hudud: 'Navoiy' });
  const mid = await yoz({ kod: 'D-1', nom: 'Beton', birlik: 'm3', narx: 30, sana: '2026-05-20', tur: 'prixod', manba_id: 2, hudud: 'Navoiy' });
  await yoz({ kod: 'D-1', nom: 'Beton', birlik: 'm3', narx: 20, sana: '2026-05-10', tur: 'prixod', manba_id: 3, hudud: 'Navoiy' });
  await yoz({ kod: 'D-1', nom: 'Beton', birlik: 'm3', narx: 99, sana: '2026-06-01', tur: 'prixod', manba_id: 4, hudud: 'Navoiy' });
  let d = await q(`select * from public.t2_narx_davr where kompaniya_id=1 and kalit='k:D1' and oy='2026-05-01'`);
  assert.equal(d.length, 1); assert.equal(d[0].n, 3);
  assert.deepEqual([d[0].min_narx, d[0].ortacha_narx, d[0].max_narx, d[0].oxirgi_narx].map(Number), [10, 20, 30, 30]);
  assert.equal(String(d[0].oxirgi_sana.toISOString?.().slice(0, 10) ?? d[0].oxirgi_sana), '2026-05-20');
  assert.equal((await q(`select count(*)::int c from public.t2_narx_davr where kalit='k:D1'`))[0].c, 2, 'faqat kuzatuvli oylar saqlanadi');
  // bekor: optimistik versiya, davr qayta hisoblanadi, resolver bekor qatorni ko'rmaydi
  assert.equal((await bekor(1, 10, mid.id, 5)).code, 'VERSION_CONFLICT');
  assert.equal((await bekor(1, 10, mid.id, 1)).ok, true);
  assert.equal((await bekor(1, 10, mid.id, 1)).takror, true);
  d = await q(`select * from public.t2_narx_davr where kalit='k:D1' and oy='2026-05-01'`);
  assert.equal(d[0].n, 2); assert.deepEqual([d[0].min_narx, d[0].max_narx, d[0].oxirgi_narx].map(Number), [10, 20, 20]);
  assert.equal(num((await joriy({ kod: 'D-1', nom: 'Beton', birlik: 'm3', sana: '2026-05-25' })).narx), 20, 'bekor qilingan 30 chetlatildi');
  // kodsiz kuzatuv: nom kaliti, davr 'n:' prefiksi
  await yoz({ kod: null, nom: 'Qum', birlik: 'm3', narx: 7, sana: '2026-05-05', tur: 'qol', manba_id: null });
  assert.equal(num((await joriy({ kod: null, nom: 'qum', birlik: 'm3', sana: '2026-05-06' })).narx), 7);
  assert.equal(num((await joriy({ kod: 'XYZ', nom: 'Qum', birlik: 'm3', sana: '2026-05-06' })).narx ?? 0), 7, 'kod berilsa ham kodsiz kuzatuv nom orqali topiladi');
  assert.equal((await q(`select count(*)::int c from public.t2_narx_davr where kalit='n:QUM'`))[0].c, 1);
  const hammasiBekor = (await q(`select id, versiya from public.t2_narx_kuzatuv where nom_key='QUM'`))[0];
  await bekor(1, 10, hammasiBekor.id, hammasiBekor.versiya);
  assert.equal((await q(`select count(*)::int c from public.t2_narx_davr where kalit='n:QUM'`))[0].c, 0, 'oxirgi kuzatuv bekor => davr qatori o\'chadi');

  // ── Hudud ──
  const H = { kod: 'H-1', nom: 'Shebyon', birlik: 'm3', tur: 'prixod' };
  await yoz({ ...H, narx: 50, hudud: 'Navoiy', sana: '2026-04-01', manba_id: 1 });
  await yoz({ ...H, narx: 60, hudud: 'Toshkent', sana: '2026-04-02', manba_id: 2 });
  await yoz({ ...H, narx: 55, hudud: null, sana: '2026-04-03', manba_id: 3 });
  const h = async hudud => joriy({ kod: 'H-1', nom: 'Shebyon', birlik: 'm3', hudud, sana: '2026-04-10' });
  r = await h('Navoiy'); assert.equal(num(r.narx), 50); assert.equal(r.hudud_mos, 'aniq');
  r = await h('Toshkent'); assert.equal(num(r.narx), 60);
  r = await h('Samarqand'); assert.equal(num(r.narx), 55); assert.equal(r.hudud_mos, 'nomalum', 'hududi noma\'lum kuzatuv — belgilab qaytariladi, boshqa hudud chetlatiladi');
  r = await h(null); assert.equal(num(r.narx), 55); assert.equal(r.hudud_mos, 'sorovsiz'); // hudud filtri yo'q
  r = await h(null); assert.equal(r.eskirgan_kun, 7);

  // ── Indeks bahosi (F3 tutashuvi) ──
  await db.exec(`create or replace function public._t2_narx_indeks_koef_v1(p_kompaniya_id bigint, p_kat text, p_hudud text, p_sana date, p_baza_sana date) returns numeric
    language sql stable as $$ select case when p_kat = 'MAT' then 1.25 else null end $$;`);
  const I = { kod: 'I-1', nom: 'Armatura', birlik: 'tn', kat: 'MAT' };
  r = await joriy({ ...I, baza: 1000, bazaSana: '2026-01-01' });
  assert.equal(num(r.narx), 1250); assert.equal(r.manba, 'indeks'); assert.equal(r.daraja, 4); assert.equal(r.taxminiy, true); assert.equal(r.yorliq, 'taxminiy');
  assert.equal((await joriy({ ...I })).narx, null, 'baza narx yo\'q => taxmin yo\'q');
  assert.equal((await joriy({ ...I, baza: 1000 })).narx, null, 'baza sana yo\'q => taxmin yo\'q');
  assert.equal((await joriy({ ...I, baza: 0, bazaSana: '2026-01-01' })).narx, null, '0 baza narx taxminga asos emas');
  assert.equal((await joriy({ ...I, kat: 'ELSE', baza: 1000, bazaSana: '2026-01-01' })).narx, null, 'koef NULL => NULL');
  r = await joriy({ ...I, qator: 501, sana: '2026-04-15', baza: null, bazaSana: '2026-01-01' });
  assert.equal(num(r.narx), 125, 'baza narx va kat qatordan olinadi (qator 501: 100, MAT)');
  await yoz({ ...I, narx: 900, sana: '2026-02-01', tur: 'kp', manba_id: 9 });
  r = await joriy({ ...I, baza: 1000, bazaSana: '2026-01-01' });
  assert.equal(num(r.narx), 900); assert.equal(r.taxminiy, false, 'haqiqiy kuzatuv indeks bahosidan ustun');

  assert.ok((await q('select count(*)::int c from public.audit_fix'))[0].c > 0);
  console.log('narx-kuzatuv-pglite: OK');
} finally {
  await db.close();
}
