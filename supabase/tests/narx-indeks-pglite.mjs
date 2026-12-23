// NARX-DINAMIKA-F3: indeks koeffitsienti (NULL holatlari, hudud fallback belgisi, izolyatsiya), yozish/bekor, shartnoma sharti, F1 joriy_v1 bilan ulanish.
// Haqiqiy F1 + F3 migratsiya fayllari; faqat tashqi chegara (kompaniya/a'zolik/ruxsat/audit/command_log/shartnoma/qator) fixture.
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
const extract = (source, start, end) => {
  const from = source.indexOf(start); const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `extract: ${start}`); return source.slice(from, to + end.length);
};
const q = async (text, params = []) => (await db.query(text, params)).rows;
const fails = async (text, params, code) => {
  try { await db.query(text, params); } catch (e) { if (code) assert.equal(e.code, code); return e; }
  assert.fail('expected failure: ' + text);
};
const num = v => (v === null ? null : Number(v));
const row = (o = {}) => ({ kat: 'MAT', hudud: '', davr: '2026-03-01', baza_davr: '2025-01-01', koef: 1.2, manba_tur: 'ichki', manba_matn: 'Kompaniya hisobi', ...o });
const yoz = async (qatorlar, komp = 1, actor = 10, op = randomUUID()) =>
  (await q('select public.t2_narx_indeks_yoz_v1($1,$2,$3,$4::jsonb) as r', [actor, komp, op, JSON.stringify(qatorlar)]))[0].r;
const info = async (o = {}, komp = 1) => (await q('select public.t2_narx_indeks_koef_info_v1($1,$2,$3,$4::date,$5::date) as r',
  [komp, 'kat' in o ? o.kat : 'MAT', o.hudud ?? null, 'sana' in o ? o.sana : '2026-03-15', 'baza' in o ? o.baza : '2025-01-20']))[0].r;
const koef = async (o = {}, komp = 1) => (await q('select public._t2_narx_indeks_koef_v1($1,$2,$3,$4::date,$5::date) as r',
  [komp, 'kat' in o ? o.kat : 'MAT', o.hudud ?? null, 'sana' in o ? o.sana : '2026-03-15', 'baza' in o ? o.baza : '2025-01-20']))[0].r;
const shart = async (sh, m, ver, komp = 1, actor = 10, op = randomUUID()) =>
  (await q('select public.t2_shartnoma_narx_shart_saqla_v1($1,$2,$3,$4::jsonb,$5,$6) as r', [actor, komp, sh, JSON.stringify(m), ver, op]))[0].r;

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key); insert into public.t2_kompaniya values (1),(2);
    create table public.t2_foydalanuvchi(id bigint primary key); insert into public.t2_foydalanuvchi values (10),(20),(30);
    create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text);
    insert into public.t2_azolik values (1,10,'owner','faol'),(2,20,'owner','faol'),(1,30,'kuzatuvchi','faol');
    create table public.t2_qator(id bigint primary key, kompaniya_id bigint, narx numeric, kat text);
    insert into public.t2_qator values (501,1,100,'MAT');
    create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, raqam text, holat text default 'faol');
    insert into public.t2_shartnoma values (1,1,'SH-1','faol'),(2,2,'SH-2','faol'),(3,1,'SH-3','bekor');
    create table public.t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
    create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as
      $$ begin if a = 30 then raise exception 'permission' using errcode = '42501'; end if; end $$;
    create table public.audit_fix(hodisa text);
    create function public.t2_audit_yoz(bigint,text,text,bigint,text,text,text) returns void language sql as $$ insert into public.audit_fix values ($2) $$;`);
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
  await db.exec(await sql('../migrations/20270201000100_t2_narx_kuzatuv_v1.sql'));

  // ── F1 holati: tutashuv NULL ──
  assert.equal(await koef(), null);
  await db.exec(await sql('../migrations/20270201000300_t2_narx_indeks_shart_v1.sql'));
  await db.exec((await sql('../migrations/20270201000300_t2_narx_indeks_shart_v1.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, ''));
  await db.exec(await sql(AUDIT_FK_MIGRATSIYA + '.sql'));

  // ── Grantlar ──
  const g = (await q(`select has_table_privilege('anon','public.t2_narx_indeks','select') a, has_table_privilege('authenticated','public.t2_shartnoma_narx_shart','select') u,
    has_table_privilege('service_role','public.t2_narx_indeks','select') s, has_table_privilege('service_role','public.t2_narx_indeks','insert') w`))[0];
  assert.deepEqual(g, { a: false, u: false, s: true, w: false });

  // ── Bo'sh holat: NULL (1.0 emas), sabab bilan ──
  let r = await info();
  assert.equal(r.koef, null); assert.equal(r.sabab, 'INDEKS_YOQ'); assert.equal(await koef(), null);

  // ── Yozish validatsiyasi (atomar: hech narsa yozilmaydi) ──
  assert.equal((await yoz([])).code, 'QATORLAR_REQUIRED');
  assert.equal((await yoz([row()], 1, 10, null)).code, 'OPERATION_ID_REQUIRED');
  await fails('select public.t2_narx_indeks_yoz_v1(20,1,$1,$2::jsonb)', [randomUUID(), JSON.stringify([row()])], '42501');
  await fails('select public.t2_narx_indeks_yoz_v1(30,1,$1,$2::jsonb)', [randomUUID(), JSON.stringify([row()])], '42501');
  const bad = async (o, code) => {
    const x = await yoz([row(), row(o)]);
    assert.equal(x.code, 'IMPORT_XATO', JSON.stringify(o)); assert.equal(x.xatolar[0].qator, 2); assert.equal(x.xatolar[0].code, code, JSON.stringify(o));
  };
  await bad({ koef: 0 }, 'KOEF_NOTOGRI'); await bad({ koef: -1 }, 'KOEF_NOTOGRI'); await bad({ koef: 101 }, 'KOEF_NOTOGRI');
  await bad({ koef: null }, 'MAYDON_YOQ'); await bad({ davr: 'xato' }, 'QIYMAT_NOTOGRI'); await bad({ koef: 'abc' }, 'QIYMAT_NOTOGRI');
  await bad({ kat: '' }, 'KAT_NOTOGRI'); await bad({ manba_tur: 'x' }, 'MANBA_TUR_NOTOGRI'); await bad({ manba_matn: '' }, 'MANBA_MATN_REQUIRED');
  await bad({ manba_tur: 'rasmiy' }, 'RASMIY_HUJJAT_REQUIRED'); await bad({ davr_tur: 'chorak', davr: '2026-02-01' }, 'CHORAK_NOTOGRI');
  await bad({ davr_tur: 'yil' }, 'DAVR_TUR_NOTOGRI');
  assert.equal((await q('select count(*)::int c from public.t2_narx_indeks'))[0].c, 0, 'xatoli paket hech narsa yozmadi');
  assert.equal((await yoz(Array.from({ length: 501 }, () => row()))).code, 'QATORLAR_KO_P');

  // ── Davr 2025-01 (baza) va 2026-03 ──
  const op = randomUUID();
  const w = await yoz([row({ davr: '2025-01-15', koef: 1 }), row({ davr: '2026-03-01', koef: 1.2 })], 1, 10, op);
  assert.equal(w.ok, true); assert.equal(w.soni, 2);
  assert.deepEqual(await yoz([row({ koef: 5 })], 1, 10, op), w, 'operation_id idempotent: boshqa tana bilan ham eski natija');
  assert.equal((await q('select count(*)::int c from public.t2_narx_indeks'))[0].c, 2);
  assert.equal((await yoz([row()])).code, 'INDEKS_TAKROR');
  assert.equal((await q('select count(*)::int c from public.t2_narx_indeks'))[0].c, 2, 'takror paket butunlay qaytdi');
  assert.equal((await yoz([row({ davr: '2026-04-01' }), row()])).code, 'INDEKS_TAKROR');
  assert.equal((await q('select count(*)::int c from public.t2_narx_indeks where davr = \'2026-04-01\''))[0].c, 0, 'atomar');

  // ── Koeffitsient matematikasi ──
  assert.equal(num(await koef()), 1.2);
  assert.equal(num(await koef({ sana: '2026-03-31', baza: '2025-01-31' })), 1.2, 'oy ichidagi istalgan kun');
  r = await info(); assert.equal(r.hudud_mos, 'sorovsiz'); assert.equal(r.hudud_fallback, false); assert.equal(r.manba_sana, 'ichki');
  // NULL holatlari: ikkala davr kerak; yashirin 1.0 YO'Q
  assert.equal(await koef({ sana: '2026-04-10' }), null); assert.equal((await info({ sana: '2026-04-10' })).sabab, 'SANA_INDEKSI_YOQ');
  assert.equal(await koef({ baza: '2024-12-31' }), null); assert.equal((await info({ baza: '2024-12-31' })).sabab, 'BAZA_INDEKSI_YOQ');
  assert.equal(await koef({ sana: '2030-01-01', baza: '2024-01-01' }), null); assert.equal((await info({ sana: '2030-01-01', baza: '2024-01-01' })).sabab, 'INDEKS_YOQ');
  assert.equal(await koef({ kat: 'MASH' }), null);
  assert.equal(await koef({ kat: null }), null); assert.equal((await info({ kat: null })).sabab, 'KAT_YOQ');
  assert.equal(await koef({ sana: null }), null); assert.equal(await koef({ baza: null }), null);
  assert.equal(num(await koef({ kat: ' mat ' })), 1.2, 'kat normallashtiriladi');
  // baza davrining o'zi uchun qator yo'q bo'lsa 1.0 EMAS: faqat 2026-03 qatori bo'lgan seriya
  await yoz([row({ kat: 'ONLY', davr: '2026-03-01', koef: 1.1 })]);
  assert.equal(await koef({ kat: 'ONLY', sana: '2026-03-10', baza: '2025-01-10' }), null);
  assert.equal(num(await koef({ kat: 'ONLY', sana: '2026-03-10', baza: '2026-03-20' })), 1, 'bir davr, qator bor: nisbat 1');
  // bir davr, qator YO'Q -> NULL
  assert.equal(await koef({ kat: 'ONLY', sana: '2026-05-10', baza: '2026-05-20' }), null);
  // koef = I(sana)/I(baza), baza qatori 1 emas: ketma-ket qayta baza
  await yoz([row({ kat: 'RB', davr: '2025-01-01', baza_davr: '2024-01-01', koef: 1.25 }), row({ kat: 'RB', davr: '2026-03-01', baza_davr: '2024-01-01', koef: 1.5 })]);
  assert.equal(num(await koef({ kat: 'RB' })), 1.2, '1.5/1.25');
  // ikki davr turli seriyada -> NULL
  await yoz([row({ kat: 'SER', davr: '2025-01-01', baza_davr: '2024-01-01', koef: 1.1 }), row({ kat: 'SER', davr: '2026-03-01', baza_davr: '2025-01-01', koef: 1.2 })]);
  assert.equal(await koef({ kat: 'SER' }), null); assert.equal((await info({ kat: 'SER' })).sabab, 'BIR_SERIYADA_EMAS');
  // chorak (davr_tugash 3 oy) va aniqroq (oy) ustuvorligi
  await yoz([row({ kat: 'CH', davr: '2025-01-01', koef: 1, davr_tur: 'chorak' }), row({ kat: 'CH', davr: '2026-01-01', koef: 1.3, davr_tur: 'chorak' })]);
  assert.equal(num(await koef({ kat: 'CH', sana: '2026-03-31' })), 1.3); assert.equal(await koef({ kat: 'CH', sana: '2026-04-01' }), null);
  await yoz([row({ kat: 'CH', davr: '2026-03-01', koef: 1.4 })]);
  assert.equal(num(await koef({ kat: 'CH', sana: '2026-03-31' })), 1.4, 'oy chorakdan aniqroq');
  assert.equal(num(await koef({ kat: 'CH', sana: '2026-02-10' })), 1.3);
  // Aniq tengliklar: tiyinga yaxlitlanmaydi
  await yoz([row({ kat: 'PR', davr: '2025-01-01', koef: 3 }), row({ kat: 'PR', davr: '2026-03-01', koef: 1 })]);
  assert.match(String(await koef({ kat: 'PR' })), /^0\.3333333333/);

  // ── Hudud: aniq > hududsiz (BELGILANGAN fallback); boshqa hudud HECH QACHON ──
  await yoz([row({ kat: 'H', hudud: 'Navoiy', davr: '2025-01-01', koef: 1 }), row({ kat: 'H', hudud: 'Navoiy', davr: '2026-03-01', koef: 1.5 }),
             row({ kat: 'H', hudud: 'Toshkent', davr: '2025-01-01', koef: 1 }), row({ kat: 'H', hudud: 'Toshkent', davr: '2026-03-01', koef: 1.9 })]);
  r = await info({ kat: 'H', hudud: 'Navoiy' });
  assert.equal(num(r.koef), 1.5); assert.equal(r.hudud_mos, 'aniq'); assert.equal(r.hudud_fallback, false); assert.equal(r.hudud, 'Navoiy');
  assert.equal(num(await koef({ kat: 'H', hudud: ' Toshkent ' })), 1.9);
  r = await info({ kat: 'H', hudud: 'Samarqand' });
  assert.equal(r.koef, null, 'boshqa hudud ishlatilmaydi'); assert.equal((await info({ kat: 'H' })).koef, null, 'hudud berilmasa faqat hududsiz seriya');
  // hududsiz seriya fallback
  r = await info({ hudud: 'Samarqand' });
  assert.equal(num(r.koef), 1.2); assert.equal(r.hudud_mos, 'nomalum'); assert.equal(r.hudud_fallback, true); assert.equal(r.hudud, null);
  await yoz([row({ hudud: 'Samarqand', davr: '2025-01-01', koef: 1 }), row({ hudud: 'Samarqand', davr: '2026-03-01', koef: 1.7 })]);
  r = await info({ hudud: 'Samarqand' });
  assert.equal(num(r.koef), 1.7); assert.equal(r.hudud_fallback, false, 'aniq hudud fallbackdan ustun');

  // ── Izolyatsiya ──
  assert.equal(await koef({}, 2), null, 'boshqa kompaniya indeksini ko\'rmaydi');
  await yoz([row({ davr: '2025-01-01', koef: 1 }), row({ davr: '2026-03-01', koef: 2 })], 2, 20);
  assert.equal(num(await koef({}, 2)), 2); assert.equal(num(await koef({}, 1)), 1.2);
  await fails('select public.t2_narx_indeks_royxat_v1(2,10)', [], '42501');
  const list = (await q('select public.t2_narx_indeks_royxat_v1(1,10) as r'))[0].r;
  assert.ok(list.qatorlar.length > 5); assert.ok(list.qatorlar.every(x => x.manba_matn && x.manba_tur));
  assert.equal((await q('select public.t2_narx_indeks_royxat_v1(1,30) as r').catch(e => e.code)), '42501');

  // ── Bekor: optimistik versiya, koef yo'qoladi, qayta kiritish mumkin ──
  const t = (await q(`select id, versiya from public.t2_narx_indeks where kompaniya_id=1 and kat='MAT' and hudud='' and davr='2026-03-01' and baza_davr='2025-01-01'`))[0];
  const bekor = async (komp, actor, id, ver, op = randomUUID()) => (await q('select public.t2_narx_indeks_bekor_v1($1,$2,$3,$4,$5) as r', [actor, komp, id, ver, op]))[0].r;
  assert.equal((await bekor(2, 20, t.id, t.versiya)).code, 'NOT_FOUND', 'boshqa kompaniya qatorini bekor qilib bolmaydi');
  assert.equal((await bekor(1, 10, t.id, 9)).code, 'VERSION_CONFLICT');
  assert.equal((await bekor(1, 10, t.id, t.versiya)).ok, true);
  assert.equal((await bekor(1, 10, t.id, t.versiya)).takror, true);
  assert.equal(await koef(), null); assert.equal((await info()).sabab, 'SANA_INDEKSI_YOQ');
  assert.equal((await yoz([row({ koef: 1.25 })])).ok, true); assert.equal(num(await koef()), 1.25);

  // ── Shartnoma sharti ──
  let s = (await q('select public.t2_shartnoma_narx_shart_royxat_v1(1,10,1) as r'))[0].r;
  assert.equal(s.shart.rejim, 'nomalum'); assert.equal(s.shart.saqlangan, false); assert.equal(s.shart.versiya, 0);
  assert.equal((await q('select count(*)::int c from public.t2_shartnoma_narx_shart'))[0].c, 0, 'o\'qish qator yaratmaydi');
  assert.equal((await q('select public.t2_shartnoma_narx_shart_royxat_v1(1,10,2) as r'))[0].r.code, 'SHARTNOMA_NOT_FOUND');
  assert.equal((await shart(2, { rejim: 'qatiy' }, 0, 1)).code, 'SHARTNOMA_NOT_FOUND', 'begona shartnoma');
  assert.equal((await shart(3, { rejim: 'qatiy' }, 0)).code, 'SHARTNOMA_NOT_FOUND', 'bekor shartnoma');
  assert.equal((await shart(1, { rejim: 'xato' }, 0)).code, 'REJIM_NOTOGRI');
  assert.equal((await shart(1, { rejim: 'indeksli' }, 0)).code, 'BAZA_SANA_REQUIRED');
  assert.equal((await shart(1, { rejim: 'qatiy', chegara_foiz: -1 }, 0)).code, 'CHEGARA_NOTOGRI');
  assert.equal((await shart(1, { rejim: 'qatiy', chegara_foiz: 'x' }, 0)).code, 'QIYMAT_NOTOGRI');
  assert.equal((await shart(1, { rejim: 'qatiy', baza_sana: '2026-13-45' }, 0)).code, 'QIYMAT_NOTOGRI');
  await fails('select public.t2_shartnoma_narx_shart_saqla_v1(30,1,1,$1::jsonb,0,$2)', [JSON.stringify({ rejim: 'qatiy' }), randomUUID()], '42501');
  await fails('select public.t2_shartnoma_narx_shart_saqla_v1(20,1,1,$1::jsonb,0,$2)', [JSON.stringify({ rejim: 'qatiy' }), randomUUID()], '42501');
  const so = randomUUID();
  const s1 = await shart(1, { rejim: 'indeksli', baza_sana: '2026-01-01', chegara_foiz: '5', izoh: 'band 7.2', hujjat_ref: 'DS-3' }, 0, 1, 10, so);
  assert.equal(s1.ok, true); assert.equal(s1.versiya, 1);
  assert.deepEqual(await shart(1, { rejim: 'qatiy' }, 0, 1, 10, so), s1, 'idempotent');
  assert.equal((await shart(1, { rejim: 'qatiy' }, 0)).code, 'VERSION_CONFLICT', 'qator bor, versiya 0');
  const s2 = await shart(1, { rejim: 'haqiqiy_xarajat' }, 1);
  assert.equal(s2.ok, true); assert.equal(s2.versiya, 2);
  s = (await q('select public.t2_shartnoma_narx_shart_royxat_v1(1,10,1) as r'))[0].r;
  assert.equal(s.shart.rejim, 'haqiqiy_xarajat'); assert.equal(s.shart.baza_sana, null); assert.equal(s.shart.chegara_foiz, null); assert.equal(s.shart.saqlangan, true);
  assert.equal((await shart(1, { rejim: 'nomalum' }, 1)).code, 'VERSION_CONFLICT', 'eskirgan versiya');
  assert.equal((await q('select count(*)::int c from public.t2_shartnoma_narx_shart where shartnoma_id = 1'))[0].c, 1);
  await fails(`insert into public.t2_shartnoma_narx_shart(kompaniya_id,shartnoma_id,rejim,actor_id) values (1,1,'qatiy',10)`, [], '23505');
  await fails(`insert into public.t2_shartnoma_narx_shart(kompaniya_id,shartnoma_id,rejim,actor_id) values (1,3,'indeksli',10)`, [], '23514');
  assert.equal((await shart(1, {}, 2)).ok, true, 'rejim berilmasa = nomalum');
  assert.equal((await q('select rejim from public.t2_shartnoma_narx_shart where shartnoma_id=1'))[0].rejim, 'nomalum');

  // ── F1 t2_narx_joriy_v1 endi haqiqiy indeks bilan taxminiy narx beradi ──
  const joriy = async (o = {}) => (await q('select public.t2_narx_joriy_v1($1,$2,$3,$4,$5,$6::date,$7,$8,$9,$10::date,$11) as r',
    [1, 'ZZ-1', 'Armatura', 'tn', null, o.sana ?? '2026-03-15', null, 'MAT', o.baza ?? 1000, o.bazaSana ?? '2025-01-20', null]))[0].r;
  r = await joriy();
  assert.equal(num(r.narx), 1250); assert.equal(r.manba, 'indeks'); assert.equal(r.taxminiy, true);
  assert.equal((await joriy({ sana: '2026-09-01' })).narx, null, 'indeks yo\'q davr: NULL, 1.0 emas');
  assert.equal((await joriy({ bazaSana: '2024-05-01' })).narx, null);
  assert.ok((await q('select count(*)::int c from public.audit_fix'))[0].c > 0);
  console.log('narx-indeks-pglite: OK');
} finally {
  await db.close();
}
