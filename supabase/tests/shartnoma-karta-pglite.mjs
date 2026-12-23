// WP-17: shartnoma kartasi (M-07 uch raqam + daraja, M-13 sana manbasi, N-21 tender koeffitsienti - faqat ko'rsatish).
// Haqiqiy migratsiya fayli; faqat tashqi chegara (kompaniya/a'zolik/ruxsat/audit/command_log/shartnoma) fixture.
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
const q = async (text, params = []) => (await db.query(text, params)).rows;
const fails = async (text, params, code) => {
  try { await db.query(text, params); } catch (e) { if (code) assert.equal(e.code, code); return e; }
  assert.fail('expected failure: ' + text);
};
const saqla = async (sh, m, ver, komp = 1, actor = 10, op = randomUUID()) =>
  (await q('select public.t2_shartnoma_karta_saqla_v1($1,$2,$3,$4::jsonb,$5,$6) as r', [actor, komp, sh, JSON.stringify(m), ver, op]))[0].r;
const ol = async (sh, komp = 1, actor = 10) => (await q('select public.t2_shartnoma_karta_royxat_v1($1,$2,$3) as r', [komp, actor, sh]))[0].r;

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key); insert into public.t2_kompaniya values (1),(2);
    create table public.t2_foydalanuvchi(id bigint primary key); insert into public.t2_foydalanuvchi values (10),(20),(30);
    create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text);
    insert into public.t2_azolik values (1,10,'owner','faol'),(2,20,'owner','faol'),(1,30,'kuzatuvchi','faol');
    create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, raqam text, holat text default 'faol');
    insert into public.t2_shartnoma values (1,1,'SH-1','faol'),(2,2,'SH-2','faol'),(3,1,'SH-3','bekor');
    create table public.t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
    create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as
      $$ begin if a = 30 then raise exception 'permission' using errcode = '42501'; end if; end $$;
    create table public.audit_fix(hodisa text);
    create function public.t2_audit_yoz(bigint,text,text,bigint,text,text,text) returns void language sql as $$ insert into public.audit_fix values ($2) $$;`);
  const azo = await sql('../migrations/20260903050000_t2_actor_azo_tekshir_remove_for_share_p0.sql');
  const from = azo.indexOf('create or replace function public.t2_actor_kompaniya_azo_tekshir');
  const endTag = 'end $function$;';
  await db.exec(azo.slice(from, azo.indexOf(endTag, from) + endTag.length));
  await db.exec(auditFkSql({ nusxa: 'insert into public.audit_fix values (p_amal_turi);' })); // audit FK proddagidek
  await db.exec(await sql('../migrations/20270212012100_t2_shartnoma_karta_v1.sql'));
  await db.exec((await sql('../migrations/20270212012100_t2_shartnoma_karta_v1.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, ''));
  await db.exec(await sql(AUDIT_FK_MIGRATSIYA + '.sql'));

  // Bo'sh holat: hamma NULL (0 emas), versiya 0
  let r = await ol(1);
  assert.equal(r.ok, true); assert.equal(r.karta.saqlangan, false); assert.equal(r.karta.tolik_qiymat, null); assert.equal(r.karta.versiya, 0);
  // Izolyatsiya va ruxsat
  await fails('select public.t2_shartnoma_karta_royxat_v1(1,30,1)', [], '42501');
  await fails('select public.t2_shartnoma_karta_saqla_v1(30,1,1,$1::jsonb,0,$2)', [JSON.stringify({}), randomUUID()], '42501');
  assert.equal((await ol(2, 1, 10)).code, 'SHARTNOMA_NOT_FOUND', 'boshqa kompaniya shartnomasi');
  assert.equal((await saqla(2, {}, 0)).code, 'SHARTNOMA_NOT_FOUND');
  assert.equal((await saqla(3, {}, 0)).code, 'SHARTNOMA_NOT_FOUND', 'bekor qilingan');
  assert.equal((await saqla(1, {}, 0, 1, 10, null)).code, 'OPERATION_ID_REQUIRED');

  // Validatsiya: darajasiz raqam saqlanmaydi; ortiqcha daraja ham yo'q
  assert.equal((await saqla(1, { tolik_qiymat: '100' }, 0)).code, 'DARAJA_REQUIRED');
  assert.equal((await saqla(1, { tolik_daraja: 'qqs_bilan' }, 0)).code, 'DARAJA_REQUIRED');
  assert.equal((await saqla(1, { tolik_qiymat: '100', tolik_daraja: 'x' }, 0)).code, 'DARAJA_NOTOGRI');
  assert.equal((await saqla(1, { tolik_qiymat: '-1', tolik_daraja: 'ustamasiz' }, 0)).code, 'QIYMAT_NOTOGRI');
  assert.equal((await saqla(1, { tolik_qiymat: 'abc', tolik_daraja: 'ustamasiz' }, 0)).code, 'QIYMAT_NOTOGRI');
  assert.equal((await saqla(1, { tender_koef: '0' }, 0)).code, 'TENDER_KOEF_NOTOGRI');
  assert.equal((await saqla(1, { sana_manba: 'ab' }, 0)).code, 'MATN_UZUN');
  assert.equal((await q('select count(*)::int c from public.t2_shartnoma_karta'))[0].c, 0);

  // Yozish: uch raqam ALOHIDA, har biri o'z darajasi bilan; boshqasidan hisoblanmaydi
  const op = randomUUID();
  const m = { tolik_qiymat: '1000', tolik_daraja: 'qqs_bilan', yillik_limit: '400', yillik_limit_daraja: 'ustamasiz', ekspertiza_qiymat: '900', ekspertiza_daraja: 'ustamali',
    sana_manba: 'Shartnoma 1-bet', tender_koef: '0.975' };
  const w = await saqla(1, m, 0, 1, 10, op);
  assert.equal(w.ok, true); assert.equal(w.versiya, 1);
  assert.deepEqual(await saqla(1, { tolik_qiymat: '5', tolik_daraja: 'ustamasiz' }, 0, 1, 10, op), w, 'operation_id idempotent');
  r = (await ol(1)).karta;
  assert.deepEqual([Number(r.tolik_qiymat), r.tolik_daraja, Number(r.yillik_limit), r.yillik_limit_daraja, Number(r.ekspertiza_qiymat), r.ekspertiza_daraja],
    [1000, 'qqs_bilan', 400, 'ustamasiz', 900, 'ustamali']);
  assert.equal(r.sana_manba, 'Shartnoma 1-bet'); assert.equal(r.sana_tasdiqlagan_actor_id, 10, 'tasdiqlovchi serverdan'); assert.ok(r.sana_tasdiq_vaqt);
  assert.equal(Number(r.tender_koef), 0.975);

  // Optimistik versiya
  const c = await saqla(1, m, 0); assert.equal(c.code, 'VERSION_CONFLICT'); assert.equal(c.bordagi_versiya, 1);
  const u = await saqla(1, { ...m, yillik_limit: null, yillik_limit_daraja: null }, 1);
  assert.equal(u.versiya, 2);
  r = (await ol(1)).karta; assert.equal(r.yillik_limit, null); assert.equal(Number(r.tolik_qiymat), 1000);
  assert.equal(r.sana_tasdiqlagan_actor_id, 10, "manba o'zgarmasa tasdiqlovchi saqlanadi");
  // Manba o'chirilsa tasdiq ham o'chadi
  await saqla(1, { ...m, yillik_limit: null, yillik_limit_daraja: null, sana_manba: null }, 2);
  r = (await ol(1)).karta; assert.equal(r.sana_manba, null); assert.equal(r.sana_tasdiqlagan_actor_id, null);
  assert.ok((await q("select count(*)::int c from public.audit_fix where hodisa = 'shartnoma_karta_saqla'"))[0].c >= 3);

  // Grant
  const g = (await q(`select has_table_privilege('anon','public.t2_shartnoma_karta','select') a, has_table_privilege('service_role','public.t2_shartnoma_karta','select') s, has_table_privilege('service_role','public.t2_shartnoma_karta','insert') w`))[0];
  assert.deepEqual(g, { a: false, s: true, w: false });

  // Rollback fayli ishlaydi
  await db.exec(await sql('../migrations/20270212012100_t2_shartnoma_karta_v1.rollback.sql'));
  assert.equal((await q("select to_regclass('public.t2_shartnoma_karta') t"))[0].t, null);
  console.log('shartnoma-karta-pglite: OK');
} finally { await db.close(); }
