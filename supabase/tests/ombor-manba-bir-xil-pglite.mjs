// T2-OMBOR-MANBA-BIR-XIL v1 — SQL shartnoma testi (PGlite, FAQAT sintetik ma'lumot; prod'ga tegmaydi).
// Haqiqiy migratsiyalar ketma-ket qo'llanadi: c11 kirim → c11 berdim → omborchi berdim → ombor tayyor → kirim narx → shu migratsiya.
// Ruxsat/aktor va t2_skladga_yozish — mock (prod ruxsat paritetiga da'vo yo'q). Bitta ulanish: parallellik isbotlanmaydi.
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
  CREATE TABLE public.t2_erp_taminot (id bigint PRIMARY KEY, kompaniya_id bigint NOT NULL);
  CREATE TABLE public.t2_obyekt (id bigint PRIMARY KEY, kompaniya_id bigint NOT NULL, nom text);
  CREATE TABLE public.t2_material_alias (id bigserial PRIMARY KEY, kompaniya_id bigint, alias_nom text NOT NULL, kanonik_nom_key text NOT NULL, holat text NOT NULL DEFAULT 'faol');
  CREATE UNIQUE INDEX t2_material_alias_uniq ON public.t2_material_alias (COALESCE(kompaniya_id, 0), upper(btrim(alias_nom))) WHERE holat = 'faol';
  CREATE TABLE public.t2_sklad_harakat (id bigserial PRIMARY KEY, kompaniya_id bigint NOT NULL, obyekt_id bigint NOT NULL, operatsiya text NOT NULL,
    turi text, sana date, nomi text, birligi text, obyomi numeric, postavshik text, qabul_qiluvchi text, qabul_turi text, izoh text, holat text,
    operation_id uuid, manba text, kim text, yaratildi timestamptz NOT NULL DEFAULT now(), narx numeric);
  CREATE FUNCTION public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) RETURNS text LANGUAGE plpgsql AS $f$ BEGIN
    IF NOT ((a = 1 AND k = 1) OR (a = 2 AND k = 2)) THEN RAISE EXCEPTION 'PERMISSION_DENIED' USING errcode = '42501'; END IF; RETURN 'admin'; END $f$;
  CREATE FUNCTION public.t2_permission_allowed_v2(k bigint, a bigint, p text) RETURNS boolean LANGUAGE sql AS $f$ SELECT true $f$;
  CREATE FUNCTION public.t2_require_permission_v2(k bigint, a bigint, p text) RETURNS void LANGUAGE sql AS $f$ SELECT NULL::void $f$;
  CREATE FUNCTION public.t2_audit_yoz(bigint,text,text,bigint,text,text,text) RETURNS void LANGUAGE sql AS $f$ SELECT NULL::void $f$;
  CREATE FUNCTION public.t2_skladga_yozish(k bigint, o text, ob bigint, t text, s date, n text, b text, m numeric, a text, c text, d text, e text, op uuid, manba text, kim text)
    RETURNS jsonb LANGUAGE plpgsql AS $f$ DECLARE v bigint; BEGIN
      INSERT INTO public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, holat, operation_id, manba, kim)
      VALUES (k, ob, o, t, s, n, b, m, 'faol', op, manba, kim) RETURNING id INTO v;
      RETURN jsonb_build_object('ok', true, 'harakat_id', v); END $f$;
  INSERT INTO public.t2_foydalanuvchi VALUES (1), (2);
  INSERT INTO public.t2_sklad_mustaqil VALUES (9, 1, 'Sintetik ombor', 'faol'), (10, 2, 'Boshqa ombor', 'faol');
  INSERT INTO public.t2_obyekt VALUES (100, 1, 'Sintetik obyekt'), (200, 2, 'Boshqa obyekt');
  INSERT INTO public.t2_document_registry VALUES (50, 1, 'cloudflare_r2', 'active', 'stored', 'canonical', 'k', repeat('a', 64), true, 'server');
`);
for (const f of ['20261113810000_c11_warehouse_receipt_v1.sql', '20261211110000_c11_markaziy_berdim_v1.sql', '20261224110000_t2_omborchi_berdim_v1.sql',
  '20270101000000_t2_ombor_tayyor_v1.sql', '20270107000000_t2_ombor_kirim_narx_v1.sql']) await db.exec(await sql(f));
await db.exec('ALTER FUNCTION public.t2_sklad_kirim_royxat_v1(bigint,bigint,bigint,jsonb,integer,integer) STABLE');

let op = 0;
const uid = () => `00000000-0000-4000-8000-${String(++op).padStart(12, '0')}`;
const tez = (nomi, m, opid = uid(), a = 1, k = 1, s = 9) =>
  jq(`SELECT public.t2_ombor_prixod_v1($1,$2,$3,$4,'dona',$5,'2026-11-01','P',NULL,NULL,NULL,$6::uuid) r`, [a, k, s, nomi, m, opid]);
const c11Kirim = (nomi, m, row) => jq(`SELECT public.t2_sklad_markaziy_prixod_import_v1(1,1,9,50,'Приход',$1::jsonb,$2::uuid) r`,
  [JSON.stringify([{ source_row: row, sana: '2026-11-01', nomi, birligi: 'dona', obyomi: String(m) }]), uid()]);
const berdim = (nomi, m, opid = uid(), a = 1, k = 1, s = 9, ob = 100) =>
  jq(`SELECT public.t2_sklad_markaziy_berdim_v1($1,$2,$3,$4,$5,'dona',$6,'2026-11-02',NULL,NULL,$7::uuid) r`, [a, k, s, ob, nomi, m, opid]);
const royxat = (a = 1, k = 1, s = 9) => jq(`SELECT public.t2_sklad_kirim_royxat_v1($1,$2,$3,'{}'::jsonb,500,0) r`, [a, k, s]);
const jamiNom = async (nomi) => (await royxat()).jami_materiallar.find((x) => x.nomi === nomi);
const balans = async (nomi) => {
  const r = await jq(`SELECT public.t2_ombor_qoldiq_v2(1,1,9,'{"musbat":"0"}'::jsonb,500,0) r`);
  return Number(r.qatorlar.find((x) => x.nomi === nomi)?.qoldiq ?? 0);
};

// ── Eski holat: xato takrorlanadi (tezkor kirim qoldiqda bor, berilmaydi, ro'yxatda yo'q) ──
await tez('Eski material', 5);
assert.equal(await balans('Eski material'), 5);
assert.equal((await berdim('Eski material', 1)).code, 'QOLDIQ_YETMAYDI');
assert.equal((await royxat()).jami, 0);
await c11Kirim('C11 material', 7, 1);
const c11Oldin = await royxat();
assert.equal(c11Oldin.jami, 1);

const up = await sql('20270225110000_t2_ombor_manba_bir_xil_v1.sql');
const rows = async () => jq(`SELECT coalesce(jsonb_agg(to_jsonb(h) ORDER BY id), '[]') r FROM public.t2_sklad_harakat h`);
const oldin = await rows();
await db.exec(up);
assert.deepEqual(await rows(), oldin, 'migratsiya satrlarni o\'zgartirmaydi');
await db.exec(await sql('20270225110000_t2_ombor_manba_bir_xil_v1.acceptance.sql'));

// c11 kirim qatori o'zgarmagan (faqat yangi `manba` kaliti)
const c11Keyin = (await royxat()).qatorlar.find((x) => x.nomi === 'C11 material');
assert.deepEqual(c11Keyin, { ...c11Oldin.qatorlar[0], manba: 'c11_warehouse_receipt_v1' });

// 1) tezkor kirim → ro'yxatda → qoldiqda → qoldiqqacha beriladi, ortig'i yo'q; operation_id idempotent
const opK = uid();
assert.equal((await tez('Tez material', 10, opK)).ok, true);
assert.equal((await tez('Tez material', 10, opK)).takror, true);
assert.equal((await royxat()).qatorlar.filter((x) => x.nomi === 'Tez material').length, 1);
assert.equal(Number((await jamiNom('Tez material')).sof_kirim), 10);
assert.equal(await balans('Tez material'), 10);
const opB = uid();
assert.equal((await berdim('Tez material', 4, opB)).qoldiq_keyin, 6);
assert.equal((await berdim('Tez material', 4, opB)).takror, true);
assert.equal((await berdim('Tez material', 7)).code, 'QOLDIQ_YETMAYDI');
assert.equal((await berdim('Tez material', 6)).qoldiq_keyin, 0);
assert.equal((await berdim('Tez material', 0.0001)).code, 'QOLDIQ_YETMAYDI');
assert.equal(await balans('Tez material'), 0);
assert.equal(Number((await jamiNom('Tez material')).kirim), 10, 'berish kirim ro\'yxatiga kirmaydi');

// 2) ikkala tur bir materialda: har satr bir marta
await c11Kirim('Aralash', 3, 2);
await tez('Aralash', 2);
assert.equal(await balans('Aralash'), 5);
assert.equal(Number((await jamiNom('Aralash')).sof_kirim), 5);
assert.equal((await berdim('Aralash', 5.0001)).code, 'QOLDIQ_YETMAYDI');
assert.equal((await berdim('Aralash', 5)).qoldiq_keyin, 0);

// 3) tuzatilgan kirim (tez va c11): asl qator storno, ikki marta sanalmaydi
for (const [nomi, yoz] of [['Tuzat tez', () => tez('Tuzat tez', 8)], ['Tuzat c11', () => c11Kirim('Tuzat c11', 8, 3)]]) {
  const r = await yoz();
  const hid = r.harakat_id ?? r.qatorlar[0].harakat_id;
  assert.equal((await jq(`SELECT public.t2_ombor_tuzat_v1(1,1,9,$1,'{"miqdor":"3"}'::jsonb,'xato',$2::uuid) r`, [hid, uid()])).ok, true);
  const j = await jamiNom(nomi);
  assert.deepEqual([Number(j.kirim), Number(j.storno), Number(j.sof_kirim)], [11, 8, 3], nomi);
  assert.equal(await balans(nomi), 3);
  assert.equal((await berdim(nomi, 4)).code, 'QOLDIQ_YETMAYDI');
  assert.equal((await berdim(nomi, 3)).ok, true);
}

// 4) variant nom bilan chiqim qilingan material aniq nom bo'yicha qayta berilmaydi
await tez('Sement', 10);
assert.equal((await jq(`SELECT public.t2_ombor_chiqim_v1(1,1,9,'Цемент','dona',6,'2026-11-02','b',NULL,100,NULL,$1::uuid) r`, [uid()])).ok, true);
const s = await berdim('Sement', 10);
assert.deepEqual([s.code, Number(s.qoldiq)], ['QOLDIQ_YETMAYDI', 4]);
assert.equal((await berdim('Sement', 4)).ok, true);

// 5) boshqa kompaniya ko'rmaydi va bera olmaydi
await tez('Maxfiy', 5);
assert.equal((await royxat(2, 2, 9)).code, 'WAREHOUSE_SCOPE_MISMATCH');
assert.equal((await royxat(2, 2, 10)).jami, 0);
assert.equal((await berdim('Maxfiy', 1, uid(), 2, 2, 9, 200)).code, 'WAREHOUSE_SCOPE_MISMATCH');
assert.equal((await berdim('Maxfiy', 1, uid(), 2, 2, 10, 200)).code, 'QOLDIQ_YETMAYDI');
assert.equal((await berdim('Maxfiy', 1, uid(), 1, 1, 9, 200)).code, 'OBJECT_SCOPE_MISMATCH');
await assert.rejects(() => royxat(2, 1, 9), /PERMISSION_DENIED/);
await assert.rejects(() => berdim('Maxfiy', 1, uid(), 2, 1), /PERMISSION_DENIED/);

// 6) bitta ta'rif = ko'rinish (markaziy qoldiq shundan o'qiydi) bilan bir xil
const view = (await q(`SELECT pg_get_viewdef('public.t2_sklad_ombor_qoldiq_v1') d`))[0].d;
const viewManba = [...view.matchAll(/'((?:c11|ombor)_[a-z0-9_]+)'/g)].map((m) => m[1]).sort();
assert.deepEqual(viewManba, (await jq(`SELECT to_jsonb(public.t2_ombor_qoldiq_manba_v1()) r`)).sort());

// 7) katta omborda tezkor kirim: maqsad kaliti endi bir marta hisoblanadi (o'lchov, chegarasiz)
await db.exec(`INSERT INTO public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, holat, manba, c11_sklad_id)
  SELECT 1, NULL, 'prixod', 'mat', '2026-01-01', 'Sintetik material ' || g, 'dona', 1, 'faol', 'ombor_prixod_v1', 9 FROM generate_series(1, 2000) g;
  ANALYZE public.t2_sklad_harakat;`);
const olch = async () => {
  await jq(`SELECT public.t2_ombor_guruh_qoldiq_v1(1,9,'Tez material','dona') r`);
  const p = await q(`EXPLAIN (ANALYZE, FORMAT JSON) SELECT public.t2_ombor_guruh_qoldiq_v1(1,9,'Sintetik material 7','dona')`);
  return p[0]['QUERY PLAN'][0]['Execution Time'];
};
const yangiMs = await olch();
const yangiQ = Number(await jq(`SELECT public.t2_ombor_guruh_qoldiq_v1(1,9,'Sintetik material 7','dona') r`));

// 8) rollback eski xulqni qaytaradi, qayta qo'llash ishlaydi
await db.exec(await sql('20270225110000_t2_ombor_manba_bir_xil_v1.rollback.sql'));
const eskiMs = await olch();
assert.equal(Number(await jq(`SELECT public.t2_ombor_guruh_qoldiq_v1(1,9,'Sintetik material 7','dona') r`)), yangiQ, 'optimallashtirish natijani o\'zgartirmaydi');
assert.equal((await berdim('Maxfiy', 1)).code, 'QOLDIQ_YETMAYDI');
assert.equal((await q(`SELECT provolatile v FROM pg_proc WHERE proname = 't2_sklad_kirim_royxat_v1'`))[0].v, 's');
await db.exec(up);
assert.equal((await berdim('Maxfiy', 1)).ok, true);
console.log(`PASS ombor-manba-bir-xil; guruh_qoldiq ~2000 nomda: eski ${eskiMs.toFixed(0)} ms, yangi ${yangiMs.toFixed(0)} ms`);
await db.close();
