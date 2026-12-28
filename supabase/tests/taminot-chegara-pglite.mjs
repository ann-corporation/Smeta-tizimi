// R6 P1: 'taminot.narx_chegara' kaliti — SQL shartnoma testi (PGlite, sintetik ma'lumot; prod'ga tegmaydi).
// Haqiqiy 20261111400000 + 20270302160000 (+rollback) qo'llanadi; ruxsat/audit — mock (prod ruxsat paritetiga da'vo yo'q).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = process.env.PGLITE_DIR;
if (!dir) throw new Error('PGLITE_DIR kerak');
const { PGlite } = await import(pathToFileURL(resolve(dir, 'dist/index.js')).href);
const sql = (f) => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8');
const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;

await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE TABLE public.t2_kompaniya (id bigint PRIMARY KEY, mavqe text, f2_tasdiq_rejimi text);
  CREATE TABLE public.t2_kompaniya_command_log (operation_id uuid PRIMARY KEY, actor_id bigint, command text, natija jsonb);
  CREATE FUNCTION public.t2_audit_yoz(bigint, text, text, bigint, text, text, text) RETURNS void LANGUAGE sql AS $$ $$;
  CREATE FUNCTION public.t2_effective_authorization_v1(a bigint, k bigint, l bigint, o bigint, p text, x text) RETURNS jsonb LANGUAGE sql AS
    $$ SELECT jsonb_build_object('allowed', a = 1 AND k = 1) $$;
  INSERT INTO public.t2_kompaniya VALUES (1, 'pudratchi', 'shaxsiy');
`);
await db.exec(await sql('20261111400000_t2_kompaniya_sozlama_v1.sql'));
let n = 0;
const saqla = async (kalit, qiymat, aktor = 1) => (await q('select public.t2_kompaniya_sozlama_saqla_v1($1,1,$2,$3::jsonb,$4) r',
  [aktor, kalit, qiymat == null ? null : JSON.stringify(qiymat), `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`]))[0].r;
const ol = async () => (await q('select public.t2_kompaniya_sozlama_ol_v1(1,1) r'))[0].r.sozlamalar;

assert.equal((await saqla('taminot.narx_chegara', { narx_foiz: 10 })).code, 'KALIT_INVALID');
assert.equal((await saqla('hujjat.dizayn', { a: 1 })).ok, true);

await db.exec(await sql('20270302160000_t2_taminot_chegara_v1.sql'));
await db.exec(await sql('20270302160000_t2_taminot_chegara_v1.sql')); // qayta qo'llash xavfsiz
const acc = await q(await sql('20270302160000_t2_taminot_chegara_v1.acceptance.sql'));
assert.equal(acc.length, 1);
assert.deepEqual(acc[0], { funksiya_kalitni_qabul_qiladi: true, check_kalitni_qabul_qiladi: true });
assert.equal((await saqla('taminot.narx_chegara', { narx_foiz: 10, miqdor_foiz: 5 })).ok, true);
assert.equal((await saqla('taminot.narx_chegara', { narx_foiz: 10 }, 2)).code, 'AUTHORIZATION_DENIED');
assert.equal((await saqla('boshqa.kalit', { a: 1 })).code, 'KALIT_INVALID');
assert.deepEqual((await ol())['taminot.narx_chegara'].qiymat, { narx_foiz: 10, miqdor_foiz: 5 });
assert.equal((await q('select count(*)::int c from public.t2_kompaniya_sozlama'))[0].c, 2);

await db.exec(await sql('20270302160000_t2_taminot_chegara_v1.rollback.sql'));
assert.equal((await saqla('taminot.narx_chegara', { narx_foiz: 10 })).code, 'KALIT_INVALID');
assert.deepEqual(Object.keys(await ol()), ['hujjat.dizayn']);

// Anchor boshqacha bo'lsa migratsiya hech narsani o'zgartirmaydi.
await db.exec(`create or replace function public.t2_kompaniya_sozlama_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_kalit text, p_qiymat jsonb, p_operation_id uuid)
  returns jsonb language sql as $$ select '{}'::jsonb $$`);
await assert.rejects(async () => db.exec(await sql('20270302160000_t2_taminot_chegara_v1.sql')), /R6_P1_ANCHOR/);
console.log('taminot-chegara: OK');
