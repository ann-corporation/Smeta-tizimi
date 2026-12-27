// T2-OMBOR-OBYEKTGA v1 — SQL shartnoma testi (PGlite, FAQAT sintetik ma'lumot). Ruxsat/aktor va t2_skladga_yozish — mock.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = process.env.PGLITE_DIR;
if (!dir) throw new Error('PGLITE_DIR kerak');
const { PGlite } = await import(pathToFileURL(resolve(dir, 'dist/index.js')).href);
const { pg_trgm } = await import(pathToFileURL(resolve(dir, 'dist/contrib/pg_trgm.js')).href);
const sql = (f) => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8');
const db = new PGlite({ extensions: { pg_trgm } });
const q = async (s, p) => (await db.query(s, p)).rows;
const jq = async (s, p) => (await q(s, p))[0].r;

// aktor 1 = omborchi+admin (kompaniya 1), aktor 2 = kompaniya 2 xodimi
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA extensions; CREATE EXTENSION pg_trgm SCHEMA extensions;
  CREATE TABLE public.t2_foydalanuvchi (id bigint PRIMARY KEY);
  CREATE TABLE public.t2_sklad_mustaqil (id bigint PRIMARY KEY, kompaniya_id bigint NOT NULL, nomi text NOT NULL, holat text NOT NULL DEFAULT 'faol');
  CREATE TABLE public.t2_document_registry (id bigint PRIMARY KEY, kompaniya_id bigint NOT NULL, provider text, status text, canonical_storage_status text,
    r2_bucket text, r2_key text, sha256 text, sha256_verified boolean, hash_source text);
  CREATE TABLE public.t2_kontragent (id bigint PRIMARY KEY, kompaniya_id bigint NOT NULL, nom text NOT NULL);
  CREATE TABLE public.t2_erp_taminot (id bigint PRIMARY KEY, kompaniya_id bigint NOT NULL, obyekt_id bigint, status text, requested_qty numeric, delivered_qty numeric NOT NULL DEFAULT 0, version int NOT NULL DEFAULT 1);
  CREATE TABLE public.t2_procurement_request_operation (kompaniya_id bigint, operation_id uuid, request_id bigint, action text, result_version int);
  CREATE TABLE public.t2_sklad_kirish_nazorat (id bigserial PRIMARY KEY, kompaniya_id bigint, sklad_harakat_id bigint, holat text NOT NULL DEFAULT 'faol', yopish_sabab text, yopdi_actor_id bigint, yopildi timestamptz);
  CREATE TABLE public.t2_obyekt (id bigint PRIMARY KEY, kompaniya_id bigint NOT NULL, nom text);
  CREATE TABLE public.t2_material_alias (id bigserial PRIMARY KEY, kompaniya_id bigint, alias_nom text NOT NULL, kanonik_nom_key text NOT NULL, holat text NOT NULL DEFAULT 'faol');
  CREATE UNIQUE INDEX t2_material_alias_uniq ON public.t2_material_alias (COALESCE(kompaniya_id, 0), upper(btrim(alias_nom))) WHERE holat = 'faol';
  CREATE TABLE public.t2_sklad_harakat (id bigserial PRIMARY KEY, kompaniya_id bigint NOT NULL, obyekt_id bigint NOT NULL, operatsiya text NOT NULL,
    turi text, sana date, nomi text, birligi text, obyomi numeric, postavshik text, qabul_qiluvchi text, qabul_turi text, izoh text, holat text,
    operation_id uuid, manba text, kim text, yaratildi timestamptz NOT NULL DEFAULT now(), narx numeric);
  CREATE TABLE public.t2_sklad_qoldiq (kompaniya_id bigint, obyekt_id bigint, nomi text, birligi text, qoldiq numeric, oxirgi_harakat timestamptz, UNIQUE (obyekt_id, nomi));
  CREATE FUNCTION public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) RETURNS text LANGUAGE plpgsql AS $f$ BEGIN
    IF NOT ((a = 1 AND k = 1) OR (a = 2 AND k = 2)) THEN RAISE EXCEPTION 'PERMISSION_DENIED' USING errcode = '42501'; END IF; RETURN 'admin'; END $f$;
  CREATE FUNCTION public.t2_permission_allowed_v2(k bigint, a bigint, p text) RETURNS boolean LANGUAGE sql AS $f$ SELECT true $f$;
  CREATE FUNCTION public.t2_require_permission_v2(k bigint, a bigint, p text) RETURNS void LANGUAGE sql AS $f$ SELECT NULL::void $f$;
  CREATE FUNCTION public.t2_audit_yoz(bigint,text,text,bigint,text,text,text) RETURNS void LANGUAGE sql AS $f$ SELECT NULL::void $f$;
  CREATE FUNCTION public.t2_skladga_yozish(k bigint, o text, ob bigint, t text, s date, n text, b text, m numeric, a text, c text, d text, e text, op uuid, manba text, kim text)
    RETURNS jsonb LANGUAGE plpgsql AS $f$ DECLARE v bigint; BEGIN
      INSERT INTO public.t2_sklad_qoldiq (kompaniya_id, obyekt_id, nomi, birligi, qoldiq) VALUES (k, ob, n, b, m)
        ON CONFLICT (obyekt_id, nomi) DO UPDATE SET qoldiq = public.t2_sklad_qoldiq.qoldiq + m;
      INSERT INTO public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, holat, operation_id, manba, kim)
      VALUES (k, ob, o, t, s, n, b, m, 'faol', op, manba, kim) RETURNING id INTO v;
      RETURN jsonb_build_object('ok', true, 'harakat_id', v); END $f$;
  INSERT INTO public.t2_foydalanuvchi VALUES (1), (2);
  INSERT INTO public.t2_sklad_mustaqil VALUES (9, 1, 'Sintetik ombor', 'faol'), (10, 2, 'Boshqa ombor', 'faol');
  INSERT INTO public.t2_obyekt VALUES (100, 1, 'Sintetik obyekt'), (200, 2, 'Boshqa obyekt');
  INSERT INTO public.t2_document_registry VALUES (50, 1, 'cloudflare_r2', 'active', 'stored', 'canonical', 'k', repeat('a', 64), true, 'server');
`);

for (const f of ['20261113810000_c11_warehouse_receipt_v1.sql', '20261211110000_c11_markaziy_berdim_v1.sql', '20261224110000_t2_omborchi_berdim_v1.sql',
  '20270101000000_t2_ombor_tayyor_v1.sql']) await db.exec(await sql(f));

let op = 0;
const uid = () => `00000000-0000-4000-8000-${String(++op).padStart(12, '0')}`;
const kirim = (nomi, m) => jq(`SELECT public.t2_ombor_prixod_v1(1,1,9,$1,'dona',$2,'2026-11-01','P',NULL,NULL,NULL,$3::uuid) r`, [nomi, m, uid()]);
const chiqim = (nomi, m, ob, opid = uid(), a = 1, k = 1, s = 9) =>
  jq(`SELECT public.t2_ombor_chiqim_v1($1,$2,$3,$4,'dona',$5,'2026-11-02','Usta',NULL,$6,NULL,$7::uuid) r`, [a, k, s, nomi, m, ob, opid]);
const tuzat = (id, yangi, opid = uid(), a = 1, k = 1, s = 9) =>
  jq(`SELECT public.t2_ombor_tuzat_v1($1,$2,$3,$4,$5::jsonb,'xato',$6::uuid) r`, [a, k, s, id, JSON.stringify(yangi), opid]);
const markaz = async (nomi) => Number((await jq(`SELECT public.t2_ombor_guruh_qoldiq_v1(1,9,$1,'dona') r`, [nomi])));
const obyektQ = async (nomi) => Number((await q(`SELECT coalesce(sum(qoldiq),0) s FROM public.t2_sklad_qoldiq WHERE obyekt_id=100 AND nomi=$1`, [nomi]))[0].s);
const izi = async (nomi) => Number((await q(`SELECT coalesce(sum(CASE operatsiya WHEN 'prixod' THEN obyomi ELSE -obyomi END),0) s FROM public.t2_sklad_harakat WHERE obyekt_id=100 AND holat='faol' AND nomi=$1`, [nomi]))[0].s);
const rows = async () => jq(`SELECT coalesce(jsonb_agg(to_jsonb(h) ORDER BY id), '[]') r FROM public.t2_sklad_harakat h`);

await kirim('Sement', 20);
const eskiOp = uid();
assert.equal((await chiqim('Sement', 2, 100, eskiOp)).ok, true);   // migratsiyadan oldingi obyektli chiqim
const oldin = await rows();
assert.equal(await obyektQ('Sement'), 0, 'eski xulq: obyektga tushmagan');

await db.exec(await sql('20270301190000_t2_ombor_obyektga_v1.sql'));
assert.deepEqual((await rows()).map(({ zayavka_oldingi_holat, ...r }) => r), oldin, 'eski satrlar qayta yozilmaydi');
const acc = await q(await sql('20270301190000_t2_ombor_obyektga_v1.acceptance.sql'));
assert.equal(acc.length, 8); assert.ok(acc.every((r) => r.ok === true), JSON.stringify(acc));
assert.equal((await chiqim('Sement', 2, 100, eskiOp)).takror, true, 'eski operation_id qayta yuborilsa ko\'chirish yaratilmaydi');
assert.equal(await obyektQ('Sement'), 0);

// ko'chirish: ikkala tomon birga, idempotent
const op1 = uid();
const r1 = await chiqim('Sement', 8, 100, op1);
assert.deepEqual([r1.ok, r1.kochirildi], [true, true]);
assert.deepEqual([await markaz('Sement'), await obyektQ('Sement'), await izi('Sement')], [10, 8, 8]);
assert.equal((await chiqim('Sement', 8, 100, op1)).takror, true);
assert.equal((await chiqim('Sement', 9, 100, op1)).code, 'OPERATION_ID_CONFLICT');
assert.deepEqual([await markaz('Sement'), await obyektQ('Sement')], [10, 8]);
assert.equal((await chiqim('Sement', 11, 100)).code, 'QOLDIQ_YETMAYDI');
// obyektsiz chiqim - o'zgarishsiz
const oz = await chiqim('Sement', 1, null);
assert.equal(oz.ok, true); assert.equal(oz.kochirildi, undefined);
assert.deepEqual([await markaz('Sement'), await obyektQ('Sement')], [9, 8]);

// tuzatish: juft birga o'zgaradi
const t1 = await tuzat(r1.harakat_id, { miqdor: '5' });
assert.equal(t1.ok, true, JSON.stringify(t1));
assert.deepEqual([await markaz('Sement'), await obyektQ('Sement'), await izi('Sement')], [12, 5, 5]);
assert.equal((await tuzat(r1.harakat_id, {})).code, 'ALREADY_REVERSED');
// yangi qiymat rad etilsa hech narsa o'zgarmaydi
const oldin2 = await rows();
assert.equal((await tuzat(t1.yangi_id, { miqdor: '1000' })).code, 'QOLDIQ_YETMAYDI');
assert.deepEqual(await rows(), oldin2);
assert.equal(await obyektQ('Sement'), 5);
// obyektda ishlatib bo'lingan mol orqaga olinmaydi
await db.exec(`UPDATE public.t2_sklad_qoldiq SET qoldiq = 1 WHERE obyekt_id=100 AND nomi='Sement'`);
assert.equal((await tuzat(t1.yangi_id, {})).code, 'OBYEKT_QOLDIQ_YETMAYDI');
await db.exec(`UPDATE public.t2_sklad_qoldiq SET qoldiq = 5 WHERE obyekt_id=100 AND nomi='Sement'`);
assert.equal((await tuzat(t1.yangi_id, {})).ok, true);
assert.deepEqual([await markaz('Sement'), await obyektQ('Sement'), await izi('Sement')], [17, 0, 0]);

// tenant izolyatsiyasi
assert.equal((await chiqim('Sement', 1, 200)).code, 'OBJECT_SCOPE_MISMATCH');
assert.equal((await chiqim('Sement', 1, 200, uid(), 2, 2, 9)).code, 'WAREHOUSE_SCOPE_MISMATCH');
await assert.rejects(() => chiqim('Sement', 1, 100, uid(), 2, 1), /PERMISSION_DENIED/);
assert.equal((await chiqim('Sement', 1, 200, uid(), 2, 2, 10)).code, 'QOLDIQ_YETMAYDI');
const r2 = await chiqim('Sement', 1, 100);
assert.equal((await tuzat(r2.harakat_id, {}, uid(), 2, 2, 10)).code, 'MOVEMENT_NOT_FOUND');
assert.equal(await obyektQ('Sement'), 1);

// ── kirim stornosi: zayavka aniq oldingi holatiga qaytadi, nazorat yozuvi ham bekor ──
const qaytar = (h, z = null, a = 1, k = 1, s = 9) => jq(`SELECT public.t2_ombor_zayavka_qaytar_v1($1,$2,$3,$4,$5) r`, [a, k, s, h, z]);
const zayavka = async (id) => (await q(`SELECT status, delivered_qty::float d FROM public.t2_erp_taminot WHERE id=$1`, [id]))[0];
const qabul = async (zid, m, holat = 'delivered', nomi = 'Gips') => {
  const r = await jq(`SELECT public.t2_ombor_prixod_v1(1,1,9,$1,'dona',$2,'2026-11-03','P',NULL,$3,NULL,$4::uuid) r`, [nomi, m, 'Накладная № 7; заявка №' + zid, uid()]);
  assert.equal(r.ok, true, JSON.stringify(r));
  await q(`UPDATE public.t2_erp_taminot SET status=$2, delivered_qty = delivered_qty + $3 WHERE id=$1`, [zid, holat, m]);
  return Number(r.harakat_id);
};
await db.exec(`INSERT INTO public.t2_erp_taminot (id, kompaniya_id, obyekt_id, status, requested_qty) VALUES (20,1,100,'approved',5), (21,1,100,'procurement',10), (22,2,200,'approved',5)`);
const h20 = await qabul(20, 5);
assert.equal((await q(`SELECT zayavka_oldingi_holat z FROM public.t2_sklad_harakat WHERE id=$1`, [h20]))[0].z, 'approved');
assert.equal((await qaytar(h20)).code, 'KIRIM_BEKOR_EMAS');
await db.exec(`INSERT INTO public.t2_sklad_kirish_nazorat (kompaniya_id, sklad_harakat_id) VALUES (1, ${h20})`);
assert.equal((await tuzat(h20, {})).ok, true);
assert.equal((await qaytar(h20, null, 2, 2, 10)).code, 'KIRIM_TOPILMADI');
const q20 = await qaytar(h20);   // qatordan storno: zayavka raqami yozuv izohidan
assert.deepEqual([q20.ok, q20.status, q20.nazorat_bekor], [true, 'approved', true], JSON.stringify(q20));
assert.deepEqual(await zayavka(20), { status: 'approved', d: 0 });
assert.equal((await qaytar(h20, 20)).takror, true);
assert.equal((await q(`SELECT holat FROM public.t2_sklad_kirish_nazorat WHERE sklad_harakat_id=$1`, [h20]))[0].holat, 'bekor');
// ikki qisman qabul: birinchisi qolsa 'qisman', ikkalasi bekor bo'lsa 'procurement'
const h21a = await qabul(21, 4, 'partially_delivered');
const h21b = await qabul(21, 6);
await tuzat(h21b, {}); assert.equal((await qaytar(h21b, 21)).status, 'partially_delivered');
await tuzat(h21a, {}); assert.equal((await qaytar(h21a, 21)).status, 'procurement');
// boshqa kompaniya zayavkasi belgilangan bo'lsa - holati o'qilmaydi va o'zgarmaydi
const h22 = await qabul(22, 1, 'approved', 'Ohak');
assert.equal((await q(`SELECT zayavka_oldingi_holat z FROM public.t2_sklad_harakat WHERE id=$1`, [h22]))[0].z, null);
await tuzat(h22, {}); assert.equal((await qaytar(h22)).code, 'ZAYAVKA_TOPILMADI');

// rollback: eski xulq; qayta qo'llash
await db.exec(await sql('20270301190000_t2_ombor_obyektga_v1.rollback.sql'));
assert.equal((await chiqim('Sement', 1, 100)).kochirildi, undefined);
assert.equal(await obyektQ('Sement'), 1);
assert.equal((await tuzat(r2.harakat_id, {})).code, 'MOVEMENT_NOT_CORRECTABLE');
await db.exec(await sql('20270301190000_t2_ombor_obyektga_v1.sql'));
assert.equal((await chiqim('Sement', 1, 100)).kochirildi, true);
console.log('PASS ombor-obyektga');
await db.close();
