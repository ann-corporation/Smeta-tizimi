// T2-FOTO-DALIL-ULASH v1 — SQL shartnoma testi (PGlite, FAQAT sintetik ma'lumot). Ruxsat funksiyalari migratsiyalardan AYNAN olinadi.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = process.env.PGLITE_DIR;
if (!dir) throw new Error('PGLITE_DIR kerak');
const { PGlite } = await import(pathToFileURL(resolve(dir, 'dist/index.js')).href);
const sql = async (f) => (await readFile(new URL('../migrations/' + f, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const funk = async (f, nom) => { const s = await sql(f); const a = s.indexOf('create or replace function public.' + nom + '('); const b = s.indexOf('$f$;', s.indexOf('as $f$', a) + 6); assert.ok(a >= 0 && b > a, nom); return s.slice(a, b + 4); };
const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const jq = async (s, p) => (await q(s, p))[0].r;

// kompaniya 1 = egasi, 2 = ruxsat olgan, 3 = begona. aktor N = kompaniya N a'zosi.
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE TABLE public.t2_kompaniya (id bigint PRIMARY KEY);
  CREATE TABLE public.t2_obyekt (id bigint PRIMARY KEY, kompaniya_id bigint, loyiha_id bigint, holat text DEFAULT 'faol');
  CREATE TABLE public.t2_document_registry (id bigint PRIMARY KEY, kompaniya_id bigint, obyekt_id bigint, document_type text, canonical_storage_status text, r2_key text, blob_key text, mime_type text, original_filename text, size_bytes bigint, sha256 text);
  CREATE TABLE public.t2_qator (id bigint PRIMARY KEY, obyekt_id bigint, ota_id bigint, tur text, nom text, kod text);
  CREATE TABLE public.t2_akt_qator (id bigint PRIMARY KEY, qator_id bigint, obyekt_id bigint, kompaniya_id bigint);
  CREATE TABLE public.t2_aosr (id bigint PRIMARY KEY, obyekt_id bigint, kompaniya_id bigint, raqam text, ish_nomi text);
  CREATE TABLE public.t2_tomon_murojaat (id bigint PRIMARY KEY, sarlavha text, beruvchi_kompaniya_id bigint, ijrochi_kompaniya_id bigint, obyekt_id bigint);
  CREATE TABLE public.t2_azolik (foydalanuvchi_id bigint, kompaniya_id bigint, holat text);
  CREATE TABLE public.t2_tomon_aloqa (id bigint PRIMARY KEY, holat text, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint, taklif_rol text, qabul_rol text);
  CREATE TABLE public.t2_tomon_resurs (kalit text PRIMARY KEY, faol boolean, amallar text[], izoh text);
  CREATE TABLE public.t2_tomon_grant (id bigserial PRIMARY KEY, aloqa_id bigint, beruvchi_kompaniya_id bigint, oluvchi_kompaniya_id bigint, resurs text, amallar text[], obyekt_id bigint, loyiha_id bigint, shartnoma_id bigint, holat text DEFAULT 'faol');
  CREATE TABLE public.t2_shartnoma_bog (obyekt_id bigint, shartnoma_id bigint, holat text);
  CREATE TABLE public.t2_tomon_vakolat (aloqa_id bigint, holat text, vakil_kompaniya_id bigint, beruvchi_kompaniya_id bigint, obyekt_id bigint, resurslar text[], amallar text[]);
  CREATE FUNCTION public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) RETURNS text LANGUAGE plpgsql AS $f$ BEGIN
    IF k <> a THEN RAISE EXCEPTION 'PERMISSION_DENIED' USING errcode = '42501'; END IF; RETURN 'admin'; END $f$;
  CREATE FUNCTION public.t2_audit_yoz(bigint,text,text,bigint,text,text,text) RETURNS void LANGUAGE sql AS $f$ SELECT NULL::void $f$;
  INSERT INTO public.t2_kompaniya VALUES (1), (2), (3);
  INSERT INTO public.t2_obyekt VALUES (100, 1, NULL, 'faol'), (101, 1, NULL, 'faol');
  INSERT INTO public.t2_azolik VALUES (1,1,'faol'), (2,2,'faol'), (3,3,'faol');
  INSERT INTO public.t2_tomon_resurs VALUES ('foto', false, array['korish'], 'Keyingi bosqich');
  INSERT INTO public.t2_tomon_aloqa VALUES (7, 'faol', 1, 2, 'pudratchi', 'texnadzor');
  INSERT INTO public.t2_document_registry VALUES (50,1,100,'foto_dalil','stored','k50',NULL,'image/jpeg','a.jpg',10,repeat('a',64)), (51,1,101,'foto_dalil','stored','k51',NULL,'image/jpeg','b.jpg',10,repeat('b',64)), (52,1,100,'hujjat','stored','k52',NULL,'application/pdf','c.pdf',10,repeat('c',64));
  INSERT INTO public.t2_qator VALUES (900, 100, NULL, 'bl', 'Maxfiy ish nomi', 'E1');
`);
await db.exec(await funk('20270227100000_t2_tomon_maxfiylik_v1.sql', '_t2_tomon_ruxsat_togri'));
await db.exec(await funk('20261218300000_t2_nazorat_uch_tur_v1.sql', 't2_tomon_ruxsat_bor'));
await db.exec(await sql('20261215100000_t2_foto_dalil_v1.sql'));
await db.exec(`INSERT INTO public.t2_foto_dalil (kompaniya_id,obyekt_id,document_id,manba_turi,manba_id,actor_id,lat,lng) VALUES (1,100,50,'qator',900,1,41.3,69.2), (1,101,51,'umumiy',NULL,1,NULL,NULL)`);

const royxat = (a, ob = 100) => jq(`SELECT public.t2_foto_dalil_royxat_v1($1,$1,$2,NULL,NULL,NULL,NULL,NULL,50,NULL) r`, [a, ob]);
const rasm = (a, d) => jq(`SELECT public.t2_foto_dalil_hujjat_ol_v1($1,$2) r`, [a, d]);
const grant = () => db.exec(`INSERT INTO public.t2_tomon_grant (aloqa_id,beruvchi_kompaniya_id,oluvchi_kompaniya_id,resurs,amallar,obyekt_id) VALUES (7,1,2,'foto',array['korish'],100)`);

assert.equal((await royxat(2)).code, 'OBYEKT_BEGONA');
await db.exec(await sql('20270301200000_t2_foto_dalil_ulash_v1.sql'));
const acc = await q(await sql('20270301200000_t2_foto_dalil_ulash_v1.acceptance.sql'));
assert.equal(acc.length, 4); assert.ok(acc.every((r) => r.ok === true), JSON.stringify(acc));

// ruxsatsiz
assert.equal((await royxat(2)).code, 'OBYEKT_BEGONA');
assert.equal((await rasm(2, 50)).code, 'DOCUMENT_FORBIDDEN');
await grant();
const r = await royxat(2);
assert.deepEqual([r.ok, r.faqat_oqish, r.jami, r.fotolar[0].document_id], [true, true, 1, 50]);
for (const k of ['manba_nom', 'manba_id', 'actor_id', 'lat', 'lng', 'ai_taklif']) assert.equal(r.fotolar[0][k], null, k);
assert.ok(!JSON.stringify(r).includes('Maxfiy ish'));
assert.equal((await rasm(2, 50)).r2_key, 'k50');
// boshqa obyekt, foto-dalil bo'lmagan hujjat, uchinchi kompaniya
assert.equal((await royxat(2, 101)).code, 'OBYEKT_BEGONA');
assert.equal((await rasm(2, 51)).code, 'DOCUMENT_FORBIDDEN');
assert.equal((await rasm(2, 52)).code, 'DOCUMENT_FORBIDDEN');
assert.equal((await royxat(3)).code, 'OBYEKT_BEGONA');
assert.equal((await rasm(3, 50)).code, 'DOCUMENT_FORBIDDEN');
await assert.rejects(() => jq(`SELECT public.t2_foto_dalil_royxat_v1(3,2,100,NULL,NULL,NULL,NULL,NULL,50,NULL) r`), /PERMISSION_DENIED/);
// egasi: to'liq ko'rinish
const e = await royxat(1);
assert.equal(e.faqat_oqish, false); assert.equal(e.fotolar[0].manba_nom, 'E1 Maxfiy ish nomi'); assert.equal(Number(e.fotolar[0].lat), 41.3);
// yozish faqat egasida
assert.equal((await jq(`SELECT public.t2_foto_dalil_bogla_v1(2,2,100,50,'umumiy',NULL,NULL,NULL,NULL,NULL,'00000000-0000-4000-8000-000000000001') r`)).code, 'OBYEKT_BEGONA');
assert.equal((await jq(`SELECT public.t2_foto_dalil_ochir_v1(2,2,1) r`)).code, 'TOPILMADI');
// bekor qilingan ruxsat / to'xtagan aloqa
await db.exec(`UPDATE public.t2_tomon_grant SET holat='bekor'`);
assert.equal((await royxat(2)).code, 'OBYEKT_BEGONA');
assert.equal((await rasm(2, 50)).code, 'DOCUMENT_FORBIDDEN');
await grant(); await db.exec(`UPDATE public.t2_tomon_aloqa SET holat='toxtatilgan'`);
assert.equal((await royxat(2)).code, 'OBYEKT_BEGONA');
await db.exec(`UPDATE public.t2_tomon_aloqa SET holat='faol'`);
assert.equal((await royxat(2)).ok, true);
// rollback: yana faqat egasi; qayta qo'llash
await db.exec(await sql('20270301200000_t2_foto_dalil_ulash_v1.rollback.sql'));
assert.equal((await royxat(2)).code, 'OBYEKT_BEGONA'); assert.equal((await royxat(1)).jami, 1);
await db.exec(await sql('20270301200000_t2_foto_dalil_ulash_v1.sql'));
assert.equal((await royxat(2)).ok, true);
console.log('PASS foto-dalil-ulash');
await db.close();
