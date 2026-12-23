// 20270219160000_t2_logistika_markaz_v1 — pglite qabul testi (prodga TEGMAYDI; sintetik qatorlar faqat shu bir martalik bazada).
// t2_yb_* yordamchi funksiyalari ASL migratsiyalardan kesib olinadi; jadvallar — minimal stub. Audit chegarasi: lib/audit-fk.mjs.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/logistika-markaz-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditFkSql } from './lib/audit-fk.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = (f) => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8');
const kes = (src, nom) => { const i = src.indexOf('create or replace function public.' + nom + '('); assert.ok(i >= 0, 'topilmadi: ' + nom); const j = src.indexOf('$$;', src.indexOf('$$', i) + 2); return src.slice(i, j + 3); };
const q = async (t, p = []) => (await db.query(t, p)).rows;
const call = async (fn, ...a) => (await q(`select public.${fn}(${a.map((_, i) => '$' + (i + 1)).join(',')}) as r`, a.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : x))))[0].r;
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const U = () => randomUUID();

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint primary key, ism text, login text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint primary key, nom text);
  create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, holat text, manzil text, lat numeric, lng numeric);
  create table public.t2_kontragent(id bigint primary key, kompaniya_id bigint, nom text, manzil text, holat text default 'faol');
  create table public.t2_sklad_mustaqil(id bigint primary key, kompaniya_id bigint, nomi text, manzil text, holat text default 'faol');
  create table public.t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text default 'faol');
  create function public.t2_permission_allowed_v2(p_k bigint, p_a bigint, p_p text) returns boolean language sql stable as $$
    select exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and (rol = 'boss' or (rol = 'kuzatuvchi' and p_p = 'procurement.read'))) $$;
  create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns void language plpgsql as $$
    begin if not exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language plpgsql as $$
    begin if not public.t2_permission_allowed_v2(p_k, p_a, p_p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create table public.t2_buyurtma(id bigint primary key, kompaniya_id bigint, obyekt_id bigint);
  create table public.t2_erp_taminot(id bigint primary key, kompaniya_id bigint, obyekt_id bigint);
  create table public.t2_tr_mashina(id bigint primary key, kompaniya_id bigint, nomi text, davlat_raqami text, turi text, yuk_t numeric, yuk_m3 numeric, holat text default 'faol');
  create table public.t2_tr_reys(id bigint primary key, mashina_id bigint, holat text);
  create table public.t2_yb_operation(actor_id bigint, operation_id uuid, amal text, natija jsonb, primary key (actor_id, operation_id));
  create table public.t2_yb_tashuvchi(id bigint primary key, foydalanuvchi_id bigint, kompaniya_id bigint, tur text, ism text, telefon text);
  create table public.t2_yb_haydovchi(tashuvchi_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_yb_mashina(id bigint primary key, davlat_raqami text);
  create table public.t2_yb_manzil(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, lat numeric, lng numeric);
  create table public.t2_yb_yuk(id bigint primary key, kompaniya_id bigint, nom text, holat text, tonna numeric, hajm_m3 numeric, a_nom text, a_lat numeric, a_lng numeric, b_nom text, b_lat numeric, b_lng numeric,
    b_obyekt_id bigint, buyurtma_id bigint, zayavka_id bigint, sana_dan date, sana_gacha date, yangilandi timestamptz default now());
  create table public.t2_yb_taklif(id bigint primary key, yuk_id bigint, holat text, kimdan text);
  create table public.t2_yb_bron(id bigint primary key, yuk_id bigint, tashuvchi_id bigint, mashina_id bigint, haydovchi_id bigint, holat text, qadam text, keldi_vaqt timestamptz, yuklandi_vaqt timestamptz, yetkazildi_vaqt timestamptz);
  create table public.t2_yb_joy(bron_id bigint primary key, lat numeric, lng numeric, vaqt timestamptz);
  create table public.t2_yb_hodisa(id bigserial primary key, yuk_id bigint, bron_id bigint, tur text check (tur ~ '^[a-z_]{2,40}$'), actor_id bigint, meta jsonb);
`);
await db.exec(auditFkSql());
const p0 = await sql('20261201000000_t2_yuk_birjasi_v1.sql'), p2 = await sql('20261216410000_t2_logistika_yuk_p2_v1.sql'), h = await sql('20270212013400_t2_yuk_bitim_hujjat_v1.sql');
for (const f of ['_t2_yb_son', '_t2_yb_matn', '_t2_yb_takror', '_t2_yb_saqla_op', '_t2_yb_hodisa']) await db.exec(kes(p0, f));
await db.exec(`create function public._t2_yb_tashuvchi_ruxsat(t public.t2_yb_tashuvchi, p_a bigint) returns boolean language sql stable as $$ select t.foydalanuvchi_id = p_a $$;`);
const p1 = await sql('20261216400000_t2_logistika_yuk_p1_v1.sql');
await db.exec(kes([p0, p1, p2].find((s) => s.includes('create or replace function public._t2_yb_masofa_km(')), '_t2_yb_masofa_km'));
await db.exec(kes(p2, '_t2_yb_p2_bron_ruxsat'));
await db.exec(kes(h, '_t2_yb_reys_rol_v1'));
const M = '20270219160000_t2_logistika_markaz_v1';
await db.exec(await sql(M + '.sql')); await db.exec(await sql(M + '.sql')); await db.exec(await sql(M + '.acceptance.sql'));
ok('migratsiya (ikki marta) va acceptance');

// 1 kompaniya: boss 1, kuzatuvchi 2; 2 kompaniya: boss 9. Tashuvchi 3, tayinlangan haydovchi 4, begona tashuvchi 5, oddiy odam 6.
await db.exec(`
  insert into public.t2_foydalanuvchi(id, ism) select g, 'u' || g from generate_series(1, 9) g;
  insert into public.t2_kompaniya values (1, 'A'), (2, 'B');
  insert into public.t2_azolik values (1, 1, 'boss'), (2, 1, 'kuzatuvchi'), (9, 2, 'boss');
  insert into public.t2_obyekt values (10, 1, 'Maktab', 'faol', 'Karmana', 40.1, 65.3), (11, 1, 'Bog', 'faol', null, null, null), (12, 1, 'Eski', 'arxiv', null, 40, 65), (20, 2, 'Begona', 'faol', null, 41, 69);
  insert into public.t2_yb_manzil values (1, 1, 10, 40.11, 65.31);
  insert into public.t2_kontragent values (30, 1, 'Sement zavodi', 'Navoiy'), (31, 2, 'Begona zavod', null);
  insert into public.t2_sklad_mustaqil values (40, 1, 'Markaziy ombor', null);
  insert into public.t2_yb_tashuvchi values (1, 3, null, 'firma', 'Tashuvchi', '+998'), (2, 5, null, 'yakka', 'Begona', null);
  insert into public.t2_yb_mashina values (1, '85A001AA');
  insert into public.t2_tr_mashina values (1, 1, 'Kamaz', '85B1', 'samosval', 20, null, 'faol'), (2, 1, 'Howo', '85B2', 'samosval', 25, null, 'faol'), (3, 1, 'Zil', null, 'yuk', null, null, 'remontda'), (4, 2, 'Begona', null, 'yuk', null, null, 'faol');
  insert into public.t2_tr_reys values (1, 2, 'yolda'), (2, 1, 'yopildi');
  insert into public.t2_yb_yuk(id, kompaniya_id, nom, holat, tonna, a_nom, a_lat, a_lng, b_nom, b_lat, b_lng, b_obyekt_id) values
    (1, 1, 'Sement', 'qoralama', 20, 'Zavod', 40.2, 65.4, 'Bog', 40.3, 65.5, 11), (2, 1, 'Qum', 'yolda', 10, 'Karyer', 40.2, 65.4, 'Maktab', 40.1, 65.3, 10), (3, 2, 'Begona yuk', 'elon', 5, null, null, null, null, null, null, null);
`);

let r = await call('t2_lg_joylar_ol_v1', 1, 1, {});
const top = (nom) => r.joylar.find((x) => x.nom === nom);
assert.equal(Number(top('Maktab').lat), 40.11, 'aniqlangan nuqta t2_obyekt dan ustun'); assert.equal(top('Bog').lat, null); assert.equal(top('Eski'), undefined);
assert.ok(top('Sement zavodi') && top('Markaziy ombor')); assert.ok(!r.joylar.some((x) => /Begona/.test(x.nom))); assert.equal(r.yoza_oladi, true);
assert.equal((await call('t2_lg_joylar_ol_v1', 1, 2, {})).yoza_oladi, false);
await assert.rejects(call('t2_lg_joylar_ol_v1', 1, 9, {}), /PERMISSION_DENIED/);
ok('joylar: obyekt nuqtasi o\'zi keladi, noma\'lum — null, begona kompaniya ko\'rinmaydi');

const joy = (d, a = 1, k = 1, op = U()) => call('t2_lg_joy_saqla_v1', k, a, op, d);
await assert.rejects(joy({ nom: 'X joy', lat: 40, lng: 65 }, 2), /PERMISSION_DENIED/);
assert.equal((await joy({ nom: 'Karyer', tur: 'karyer' })).code, 'KOORDINATA_NOTOGRI');
assert.equal((await joy({ nom: 'Darvoza', tur: 'darvoza', lat: 40, lng: 65 })).code, 'OBYEKT_KERAK');
assert.equal((await joy({ nom: 'Darvoza', tur: 'darvoza', obyekt_id: 20, lat: 40, lng: 65 })).code, 'OBYEKT_SCOPE_MISMATCH');
const op = U(); const j1 = await joy({ nom: 'Bog', tur: 'obyekt', obyekt_id: 11, lat: 40.3, lng: 65.5, manba: 'qurilma' }, 1, 1, op);
assert.equal(j1.ok, true); assert.equal((await joy({ nom: 'Bog', tur: 'obyekt', obyekt_id: 11, lat: 40.3, lng: 65.5 }, 1, 1, op)).takror, true);
assert.equal((await joy({ nom: 'Bog 2', tur: 'obyekt', obyekt_id: 11, lat: 40, lng: 65 })).code, 'BOR');
assert.equal((await joy({ nom: 'Bog darvoza', tur: 'darvoza', obyekt_id: 11, lat: 40.31, lng: 65.51 })).ok, true);
assert.equal((await joy({ id: j1.id, versiya: 9, nom: 'Bog', lat: 40, lng: 65 })).code, 'VERSION_CONFLICT');
assert.equal((await joy({ id: j1.id, versiya: 1, nom: 'Bog', lat: 40.3, lng: 65.5 }, 9, 2)).code, 'JOY_TOPILMADI');
r = await call('t2_lg_joylar_ol_v1', 1, 1, {}); assert.equal(r.joylar.filter((x) => x.obyekt_id === 11 && x.tur === 'obyekt').length, 1);
assert.equal((await joy({ id: j1.id, versiya: 1, arxiv: true })).arxiv, true);
ok('joy saqlash: ruxsat, takror, versiya, bir obyektga bitta asosiy joy + darvozalar, arxiv');

const B3 = [{ nom: 'Maktab', lat: 40.1, lng: 65.3, obyekt_id: 10, tonna: 8 }, { nom: 'Bog', lat: 40.3, lng: 65.5, obyekt_id: 11, tonna: 7 }, { nom: 'Uchinchi', lat: 40.4, lng: 65.6 }];
const bekat = (d, a = 1, k = 1) => call('t2_lg_bekat_saqla_v1', k, a, U(), d);
assert.equal((await bekat({ yuk_id: 1, bekatlar: B3.slice(0, 1) })).code, 'BEKAT_SONI');
assert.equal((await bekat({ yuk_id: 1, bekatlar: [B3[0], { nom: 'X' }] })).code, 'KOORDINATA_NOTOGRI');
assert.equal((await q('select count(*)::int c from t2_lg_bekat'))[0].c, 0, 'xatoda chala yozuv yo\'q');
assert.equal((await bekat({ yuk_id: 1, bekatlar: [B3[0], { ...B3[1], obyekt_id: 20 }] })).code, 'OBYEKT_SCOPE_MISMATCH');
assert.equal((await bekat({ yuk_id: 2, bekatlar: B3 })).code, 'HOLAT');
assert.equal((await bekat({ yuk_id: 1, bekatlar: B3 }, 9, 2)).code, 'NOT_FOUND');
assert.equal((await bekat({ yuk_id: 1, bekatlar: B3 })).soni, 3);
ok('bekatlar faqat qoralamada, to\'liq tekshirilib yoziladi');

const ol = (a, ids = [1]) => call('t2_lg_bekat_ol_v1', a, { yuk_ids: ids }).then((x) => x.bekatlar);
assert.equal((await ol(5)).length, 0, 'qoralama tashuvchiga ko\'rinmaydi');
await db.exec(`update public.t2_yb_yuk set holat = 'elon' where id = 1`);
let s = await ol(5); assert.equal(s.length, 3); assert.equal(s[0].lat, null); assert.equal(s[0].nom, 'Maktab');
assert.equal((await ol(6)).length, 0, 'tashuvchi bo\'lmagan odam'); assert.equal((await ol(9)).length, 0);
assert.equal(Number((await ol(1))[0].lat), 40.1);
ok('e\'londa tashuvchi bekat nomini ko\'radi, koordinatani emas');

const ids = (await ol(1)).map((x) => x.id);
const tart = (a, i) => call('t2_lg_bekat_tartib_v1', a, U(), { yuk_id: 1, ids: i });
assert.equal((await tart(5, [...ids].reverse())).code, 'NOT_FOUND'); assert.equal((await tart(2, [...ids].reverse())).code, 'NOT_FOUND');
assert.equal((await tart(1, ids.slice(0, 2))).code, 'BEKAT_TOPLAMI'); assert.equal((await tart(1, [ids[0], ids[0], ids[1]])).code, 'BEKAT_TOPLAMI');
assert.equal((await tart(1, [ids[1], ids[0], ids[2]])).ok, true);
assert.deepEqual((await ol(1)).map((x) => x.id), [ids[1], ids[0], ids[2]]);
ok('tartib: faqat o\'sha to\'plam, ruxsatli odam');

await db.exec(`insert into public.t2_yb_bron values (5, 1, 1, 1, 4, 'bron', 'bron'), (6, 2, 1, 1, 4, 'yolda', 'yolda'); update public.t2_yb_yuk set holat = 'bron' where id = 1;
  insert into public.t2_yb_joy values (6, 40.15, 65.35, now())`);
const belgi = (a, id, b, x = {}) => call('t2_lg_bekat_belgi_v1', a, U(), { bekat_id: id, belgi: b, ...x });
assert.equal((await belgi(4, ids[1], 'keldi')).code, 'REYS_FAOL_EMAS');
await db.exec(`update public.t2_yb_bron set holat = 'yolda', qadam = 'yolda' where id = 5; update public.t2_yb_yuk set holat = 'yolda' where id = 1`);
assert.equal((await belgi(3, ids[1], 'keldi')).code, 'BEKAT_TOPILMADI', 'tayinlangan haydovchi bor — boshqasi bosa olmaydi');
assert.equal((await belgi(4, ids[0], 'keldi')).code, 'BEKAT_TARTIB'); assert.equal((await belgi(4, ids[1], 'tushirildi')).code, 'BEKAT_TARTIB');
r = await belgi(4, ids[1], 'keldi', { lat: 40.3, lng: 65.501 }); assert.equal(r.ok, true); assert.ok(r.masofa_m > 50 && r.masofa_m < 120, String(r.masofa_m));
assert.equal((await tart(4, [ids[0], ids[1], ids[2]])).code, 'BEKAT_KELINGAN'); assert.equal((await tart(4, [ids[1], ids[2], ids[0]])).ok, true);
assert.equal((await belgi(4, ids[1], 'tushirildi', { fakt_tonna: 6.5 })).ok, true);
r = await belgi(4, ids[2], 'keldi'); assert.equal(r.ok, true); assert.equal(r.masofa_m, null, 'joylashuvsiz — noma\'lum, 0 emas');
ok('bekat: tartib bilan keldi → tushirildi, masofa serverda, kelingan bekat surilmaydi');

const qj = (a, d) => call('t2_lg_qadam_joy_v1', a, U(), d);
assert.equal((await qj(4, { bron_id: 5, qadam: 'keldi', lat: 40.2, lng: 65.4 })).code, 'QADAM_TARTIB');
await db.exec(`update public.t2_yb_bron set qadam = 'keldi' where id = 5`);
assert.equal((await qj(5, { bron_id: 5, qadam: 'keldi', lat: 40.2, lng: 65.4 })).code, 'BRON_TOPILMADI');
r = await qj(4, { bron_id: 5, qadam: 'keldi', lat: 40.2, lng: 65.4, aniqlik_m: 12.4 }); assert.equal(r.masofa_m, 0);
await qj(4, { bron_id: 5, qadam: 'keldi', lat: 41, lng: 66 });
assert.equal(Number((await q('select lat from t2_lg_qadam_joy where bron_id = 5'))[0].lat), 40.2, 'dalil qayta yozilmaydi');
ok('qadam joylashuvi: bir marta, faqat haydovchi');

const kerak = (d, a = 1) => call('t2_lg_kerak_saqla_v1', 1, a, U(), d);
assert.equal((await kerak({ yuk_id: 2, kerak_vaqt: 'xato' })).code, 'VAQT_NOTOGRI'); assert.equal((await kerak({ yuk_id: 3, kerak_vaqt: null })).code, 'NOT_FOUND');
assert.equal((await kerak({ yuk_id: 2, kerak_vaqt: '2026-12-23T09:00:00+05:00' })).ok, true);
r = await call('t2_lg_doska_v1', 1, 2, {});
assert.deepEqual(r.yuklar.map((x) => x.id), [2, 1]); assert.equal(new Date(r.yuklar[0].kerak_vaqt).toISOString(), '2026-12-23T04:00:00.000Z');
assert.equal(r.yuklar[0].bron.haydovchi, 'u4'); assert.ok(r.yuklar[0].joy); assert.equal(r.yuklar[1].bekat_jami, 3); assert.equal(r.yuklar[1].bekat_tushirildi, 1); assert.equal(r.yuklar[1].obyekt_id, 11);
assert.deepEqual(r.mashinalar.map((x) => [x.nom, x.holat]), [['Howo', 'band'], ['Kamaz', 'bosh'], ['Zil', 'remontda']]);
assert.ok(!/narx|summa/.test(JSON.stringify(r)));
await assert.rejects(call('t2_lg_doska_v1', 1, 9, {}), /PERMISSION_DENIED/);
ok('doska: holat, joy, bekat, park; pul yo\'q; begona rad');
assert.deepEqual([...new Set((await q('select tur from t2_yb_hodisa')).map((x) => x.tur))].sort(), ['bekat_keldi', 'bekat_tartib', 'bekat_tushirildi', 'bekatlar', 'kerak_vaqt']);
ok('hodisa izi');

await db.exec(await sql(M + '.rollback.sql'));
assert.equal((await q(`select count(*)::int c from pg_proc where proname like '%t2_lg_%'`))[0].c, 0); assert.equal((await q(`select to_regclass('public.t2_lg_joy') r`))[0].r, null);
await db.exec(await sql(M + '.sql')); ok('rollback va qayta qo\'llash');
console.log(n + ' tekshiruv o\'tdi');
