// VARIANT-KENGAYTMA: 20270212013700_t2_variant_kengaytma_v1 (pglite, sintetik ma'lumot).
// HAQIQIY: migratsiya + rollback fayllari to'liq; t2_yb_p1_yuk_qosh_v1, t2_ish_kartasi_saqla_v1, _t2_yb_matn/_t2_yb_son ta'riflari migratsiyalardan (nusxa emas).
// FIKSTURA (chegaradagi): ushbu jadvallarning ESKI cheklovlari (asl migratsiyalardagidek: t2_transport_v1, t2_yuk_birjasi_v1, t2_logistika_yuk_p1_v1,
// t2_ish_kartasi_v1, t2_bozor_p1_v1, t2_hujjat_maydoni_v1) - faqat ishlatiladigan ustunlar; a'zolik/ruxsat/takror yordamchilari - o'tkazuvchi stublar.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const MIG = '../migrations/20270212013700_t2_variant_kengaytma_v1';
// migratsiya o'z begin/commit i testning umumiy tranzaksiyasi (SAVEPOINT lar uchun) ichida ishlaydi - ular olib tashlanadi, matn o'zgarmaydi
const sql = async f => (await readFile(new URL(f, import.meta.url), 'utf8')).replace(/^begin;\s*$/gm, '').replace(/^commit;\s*$/gm, '');
const q1 = async (s, p = []) => (await db.query(s, p)).rows[0];
const xato = async (s, p, re) => { await db.exec('savepoint x'); await assert.rejects(db.query(s, p), re); await db.exec('rollback to savepoint x'); };
const op = (() => { let n = 0; return () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`; })();

const ESKI_BIRLIK = ['м', 'м²', 'м³', 'шт', 'комплект', 'т', 'кг'];
const ESKI_SINF = ['yengil', 'kichik', 'orta', 'katta', 'samosval', 'tent', 'ref'];
const ESKI_MASHINA_TURI = ['yuk', 'samosval', 'tent', 'ref', 'boshqa'];

try {
  await db.exec(`begin;
    create role anon; create role authenticated; create role service_role;
    create table public.t2_tr_mashina (id bigint generated always as identity primary key, nomi text,
      turi text not null default 'yuk' check (turi in ('yuk','samosval','beton_mikser','kran','ekskavator','yuklagich','buldozer','avtobus','yengil','boshqa')));
    create table public.t2_yb_mashina (id bigint generated always as identity primary key, davlat_raqami text,
      turi text not null default 'yuk' check (turi in ('yuk', 'samosval', 'tent', 'ref', 'boshqa')), holat text not null default 'faol' check (holat in ('faol', 'nofaol')));
    create table public.t2_yb_yuk (id bigint generated always as identity primary key, kompaniya_id bigint, holat text default 'qoralama', narx_rejim text, buyurtma_id bigint, zayavka_id bigint, yangilandi timestamptz,
      mashina_sinf text);
    alter table public.t2_yb_yuk add constraint t2_yb_yuk_mashina_sinf_chk check (mashina_sinf is null or mashina_sinf in ('yengil', 'kichik', 'orta', 'katta', 'samosval', 'tent', 'ref'));
    create table public.t2_buyurtma (id bigint primary key, kompaniya_id bigint);
    create table public.t2_ish_kartasi (id bigint generated always as identity primary key, nom text,
      birlik text not null check (birlik in ('м', 'м²', 'м³', 'шт', 'комплект', 'т', 'кг')));
    create table public.t2_bz_elon (id bigint generated always as identity primary key, holat text default 'faol', kategoriya text check (kategoriya is null or kategoriya ~ '^[a-z0-9_]{2,40}$'));
    create table public.t2_sklad_harakat (id bigint generated always as identity primary key, nomi text);
    create table public.t2_erp_taminot (id bigint generated always as identity primary key, item_text text);
    create table public.t2_hm_fayl (id bigint generated always as identity primary key, nom text not null);
    -- o'tkazuvchi stublar (a'zolik/ruxsat/takror/saqlash) - haqiqiy mantiq bu testning mavzusi emas
    create function public.t2_actor_kompaniya_azo_tekshir(bigint, bigint) returns void language sql as $$ select $$;
    create function public.t2_require_permission_v2(bigint, bigint, text) returns void language sql as $$ select $$;
    create function public._t2_yb_takror(bigint, uuid, text) returns jsonb language sql as $$ select null::jsonb $$;
    create function public._t2_yb_saqla_op(bigint, uuid, text, jsonb) returns jsonb language sql as $$ select $4 $$;
    create function public._t2_ish_kartasi_takror(bigint, uuid, text) returns jsonb language sql as $$ select null::jsonb $$;
    create function public._t2_ish_kartasi_param(jsonb) returns jsonb language sql as $$ select null::jsonb $$;  -- birlik tekshiruvidan KEYIN PARAMETR_NOTOGRI
  `);
  for (const [n, a] of [['_t2_yb_son', 2], ['_t2_yb_matn', 3], ['t2_yb_p1_yuk_qosh_v1', 4], ['t2_ish_kartasi_saqla_v1', 7]]) {
    await db.exec(songiTarif(n, a, { gacha: '20270212013700' }).sql);
  }
  const yb = (sinf) => q1(`select public.t2_yb_p1_yuk_qosh_v1(1, 1, $1::uuid, jsonb_build_object('yuk_id', 1, 'mashina_sinf', $2::text)) r`, [op(), sinf]).then(x => x.r);
  const ik = (b) => q1(`select public.t2_ish_kartasi_saqla_v1(1, 1, $1::uuid, null, null, jsonb_build_object('nom', 'Sintetik', 'birlik', $2::text), '[]'::jsonb) r`, [op(), b]).then(x => x.r);
  await db.exec(`insert into public.t2_yb_yuk (kompaniya_id) values (1)`);

  // ---- ESKI HOLAT (migratsiyadan oldin): yangi qiymat rad, eski qabul
  assert.equal((await ik('л')).code, 'BIRLIK_NOTOGRI', 'migratsiyadan oldin «л» rad');
  assert.equal((await ik('м³')).code, 'PARAMETR_NOTOGRI', 'eski «м³» birlik tekshiruvidan o\'tadi');
  assert.equal((await yb('bortli')).code, 'SINF_NOTOGRI');
  await db.exec(`insert into public.t2_yb_mashina (davlat_raqami, turi) values ('01A001AA', 'tent')`);
  await xato(`insert into public.t2_yb_mashina (davlat_raqami, turi) values ('01A002AA', 'fura')`, [], /check/i);
  await db.exec(`insert into public.t2_ish_kartasi (nom, birlik) values ('eski karta', 'м²')`);

  // ---- MIGRATSIYA
  await db.exec(await sql(`${MIG}.sql`));

  // yangi ustunlar bor, eski qatorlar o'zgarmagan
  const kol = await db.query(`select table_name t, column_name c from information_schema.columns where table_schema='public' and (table_name,column_name) in
    (('t2_tr_mashina','tur_kod'),('t2_bz_elon','material_kategoriya'),('t2_sklad_harakat','kategoriya'),('t2_erp_taminot','kategoriya'),('t2_hm_fayl','turi')) order by 1`);
  assert.equal(kol.rows.length, 5);
  assert.equal((await q1(`select birlik from public.t2_ish_kartasi limit 1`)).birlik, 'м²', 'eski karta birligi o\'zgarmadi');

  // eski qiymatlarning HAMMASI hamon ruxsat etilgan
  for (const b of ESKI_BIRLIK) await db.exec(`insert into public.t2_ish_kartasi (nom, birlik) values ('e', '${b}')`);
  for (const s of ESKI_SINF) { await db.exec(`update public.t2_yb_yuk set mashina_sinf = '${s}'`); assert.notEqual((await yb(s)).code, 'SINF_NOTOGRI', s); }
  for (const t of ESKI_MASHINA_TURI) await db.exec(`insert into public.t2_yb_mashina (davlat_raqami, turi) values ('X', '${t}')`);
  for (const t of ['yuk', 'samosval', 'beton_mikser', 'kran', 'ekskavator', 'yuklagich', 'buldozer', 'avtobus', 'yengil', 'boshqa']) await db.exec(`insert into public.t2_tr_mashina (nomi, turi) values ('m', '${t}')`);
  for (const b of ESKI_BIRLIK) assert.notEqual((await ik(b)).code, 'BIRLIK_NOTOGRI', `eski birlik ${b} RPC dan o'tadi`);

  // yangi qiymatlar endi qabul
  for (const b of ['л', 'п.м.', 'кВт', 'чел-ч', 'т·км', 'биг-бэг']) {
    await db.exec(`insert into public.t2_ish_kartasi (nom, birlik) values ('y', '${b}')`);
    assert.notEqual((await ik(b)).code, 'BIRLIK_NOTOGRI', `yangi birlik ${b} RPC dan o'tadi`);
  }
  await xato(`insert into public.t2_ish_kartasi (nom, birlik) values ('b', 'xyz')`, [], /check/i);
  assert.equal((await ik('xyz')).code, 'BIRLIK_NOTOGRI', 'begona birlik hamon rad');
  for (const s of ['bortli', 'fura', 'treyler', 'tsisterna', 'konteyner', 'platforma', 'manipulyator', 'beton_mikser', 'boshqa']) {
    assert.notEqual((await yb(s)).code, 'SINF_NOTOGRI', s);
    await db.exec(`update public.t2_yb_yuk set mashina_sinf = '${s}'`);
  }
  assert.equal((await yb('uchar_gilam')).code, 'SINF_NOTOGRI', 'begona sinf hamon rad');
  await xato(`update public.t2_yb_yuk set mashina_sinf = 'uchar_gilam'`, [], /check/i);
  for (const t of ['bortli', 'fura', 'treyler', 'tsisterna']) await db.exec(`insert into public.t2_yb_mashina (davlat_raqami, turi) values ('Y', '${t}')`);
  await xato(`insert into public.t2_yb_mashina (davlat_raqami, turi) values ('Z', 'uchar_gilam')`, [], /check/i);

  // xarita: eski qiymat -> reestr kodi (immutable)
  const xr = Object.fromEntries((await db.query(`select b, public.t2_amaliy_birlik_kod_v1(b) k from unnest(array['м','м²','м³','шт','комплект','т','кг','л','кВт','yo''q']) b`)).rows.map(r => [r.b, r.k]));
  assert.deepEqual(xr, { 'м': 'm', 'м²': 'm2', 'м³': 'm3', 'шт': 'dona', 'комплект': 'komplekt', 'т': 'tonna', 'кг': 'kg', 'л': 'litr', 'кВт': 'kvt', "yo'q": null });

  // yangi ustunlar: shakl tekshiruvi
  await db.exec(`update public.t2_tr_mashina set tur_kod = 'samosval_25t' where id = 1`);
  await xato(`update public.t2_tr_mashina set tur_kod = 'Samosval 25' where id = 1`, [], /check/i);
  await db.exec(`insert into public.t2_bz_elon (kategoriya) values ('beton')`);
  await db.exec(`update public.t2_bz_elon set material_kategoriya = 'agregat.qum'`);
  await db.exec(`update public.t2_bz_elon set material_kategoriya = 'agregat'`);
  await xato(`update public.t2_bz_elon set material_kategoriya = 'A.B.C'`, [], /check/i);
  assert.equal((await q1(`select kategoriya from public.t2_bz_elon limit 1`)).kategoriya, 'beton', 'eski bozor kategoriyasi tegilmadi');
  await db.exec(`insert into public.t2_sklad_harakat (nomi) values ('qum'); update public.t2_sklad_harakat set kategoriya = 'agregat.qum'`);
  await xato(`update public.t2_sklad_harakat set kategoriya = 'Qum'`, [], /check/i);
  await db.exec(`insert into public.t2_erp_taminot (item_text) values ('qum'); update public.t2_erp_taminot set kategoriya = 'boglovchi.sement'`);
  await db.exec(`insert into public.t2_hm_fayl (nom) values ('a.pdf'); update public.t2_hm_fayl set turi = 'jurnal_payvand'`);
  await xato(`update public.t2_hm_fayl set turi = 'F3 akt'`, [], /check/i);

  // qayta ishga tushirish xavfsiz (idempotent)
  await db.exec(await sql(`${MIG}.sql`));

  // ---- ROLLBACK: ma'lumot bor -> to'xtaydi
  await db.exec('savepoint rb');
  await assert.rejects(db.exec(await sql(`${MIG}.rollback.sql`)), /ROLLBACK_TO_XTATILDI/);
  await db.exec('rollback to savepoint rb');
  // ma'lumotni tozalab rollback
  await db.exec(`update public.t2_tr_mashina set tur_kod = null; update public.t2_bz_elon set material_kategoriya = null; update public.t2_sklad_harakat set kategoriya = null;
    update public.t2_erp_taminot set kategoriya = null; update public.t2_hm_fayl set turi = null;
    delete from public.t2_ish_kartasi where birlik not in ('м','м²','м³','шт','комплект','т','кг'); update public.t2_yb_yuk set mashina_sinf = null; delete from public.t2_yb_mashina where turi not in ('yuk','samosval','tent','ref','boshqa');`);
  await db.exec(await sql(`${MIG}.rollback.sql`));
  assert.equal((await ik('л')).code, 'BIRLIK_NOTOGRI', 'rollbackdan keyin «л» yana rad');
  assert.notEqual((await ik('м³')).code, 'BIRLIK_NOTOGRI');
  assert.equal((await yb('bortli')).code, 'SINF_NOTOGRI');
  await xato(`insert into public.t2_yb_mashina (davlat_raqami, turi) values ('Q', 'fura')`, [], /check/i);
  assert.equal((await q1(`select count(*)::int n from information_schema.columns where table_schema='public' and (table_name, column_name) in (('t2_tr_mashina','tur_kod'),('t2_bz_elon','material_kategoriya'),('t2_sklad_harakat','kategoriya'),('t2_erp_taminot','kategoriya'),('t2_hm_fayl','turi'))`)).n, 0, 'yangi ustunlar olib tashlandi');
  assert.equal((await q1(`select count(*)::int n from information_schema.columns where table_schema='public' and table_name='t2_bz_elon' and column_name='kategoriya'`)).n, 1, 'eski bozor kategoriyasi qoldi');
  console.log('variant-kengaytma-pglite: OK');
} finally { await db.close(); }
