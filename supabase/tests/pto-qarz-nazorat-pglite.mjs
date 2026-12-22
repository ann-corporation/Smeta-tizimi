// Sintetik pglite testi (prodga ulanmaydi, real ma'lumot yo'q): 20270212015600_t2_pto_qarz_nazorat_v1.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/pto-qarz-nazorat-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const xato = async (p, re) => { await assert.rejects(p, re); checks++; };
const rpc = async (fn, ...a) => (await db.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const mig = (n, suf = '') => readFile(new URL(`../migrations/${n}${suf}.sql`, import.meta.url), 'utf8');
const M = '20270212015600_t2_pto_qarz_nazorat_v1';

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, holat text default 'faol');
  create table t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, rol text);
  create table t2_qator_holat(qator_id bigint primary key, obyekt_id bigint, ota_id bigint, tur text, kod text, nom text, birlik text, versiya_holat text default 'faol', fakt_hajm numeric);
  create table t2_aosr(id bigint primary key, obyekt_id bigint, tur text default 'aosr', raqam text, sana date, holat text default 'yangi', ish_nomi text, izoh text);
  create table t2_aosr_bog(aosr_id bigint, qator_id bigint, hajm numeric);
  create table t2_aosr_fayl(id bigint generated always as identity, aosr_id bigint, tur text, imzolangan boolean default false);
  create table t2_aosr_ijro_bog(id bigint generated always as identity, aosr_id bigint);
  create table t2_lab_protokol(id bigint primary key, obyekt_id bigint, sana date, fayl_document_id text, holat text default 'faol', versiya int default 1);
  create table t2_hisob_kesh(kompaniya_id bigint, obyekt_id bigint, tur text, kalit text, versiya text, natija jsonb, primary key (tur, obyekt_id, kalit));
  create table audit_log(amal text, t text);
  create function t2_audit_yoz(k bigint, amal text, modul text, o bigint, t text, kim text, ip text) returns jsonb language sql as $$insert into audit_log values (amal, t) returning '{}'::jsonb$$;
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns void language plpgsql as $$begin
    if not exists (select 1 from t2_azolik where foydalanuvchi_id = a and kompaniya_id = k) then raise exception 'COMPANY_ACCESS_DENIED'; end if; end$$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$begin
    if p like '%.write' and exists (select 1 from t2_azolik where foydalanuvchi_id = a and kompaniya_id = k and rol = 'inspektor') then raise exception 'PERMISSION_DENIED'; end if; end$$;
  create function t2_yashirin_mi(n text) returns boolean language sql immutable as $$ select coalesce(n, '') not ilike '%tozalash%' $$;
  create function _t2_hisob_kod_v1() returns text language sql stable as $$ select 'kod' $$;
  create function _t2_hisob_versiya_v1(k bigint, o bigint, kod text, z text default null, q text default null) returns text language sql stable as $$ select md5(concat_ws('|', k, o, kod, q)) $$;
  create function _t2_kesh_ol(t text, o bigint, k text, v text) returns jsonb language sql stable as $$ select natija from t2_hisob_kesh where tur = t and obyekt_id = o and kalit = k and versiya = v $$;
  create table kesh_yozuv(n int);
  create function _t2_kesh_yoz(t text, k bigint, o bigint, kal text, v text, n jsonb, ms integer default null) returns boolean language sql as $$
    insert into kesh_yozuv values (1);
    insert into t2_hisob_kesh values (k, o, t, kal, v, n) on conflict (tur, obyekt_id, kalit) do update set versiya = excluded.versiya, natija = excluded.natija; select true $$;
`);
// Haqiqiy tokenizator (mavjud migratsiyadan kesib olinadi).
const tok = await mig('20270212000800_t2_aosr_smeta_bog_v1');
const boshi = tok.indexOf('create or replace function public._t2_aosr_tok_v1');
await db.exec(tok.slice(boshi, tok.indexOf('$$;', boshi) + 3));

await db.exec(`
  insert into t2_kompaniya values (10), (20);
  insert into t2_obyekt(id, kompaniya_id, nom, holat) values (1, 10, 'Sinov inshooti', 'faol'), (2, 10, 'Ikkinchi inshoot', 'faol'), (3, 20, 'Begona', 'faol'), (4, 10, 'O''chirilgan', 'bekor');
  insert into t2_azolik values (7, 10, 'pto'), (8, 10, 'inspektor'), (9, 20, 'pto');
  insert into t2_qator_holat(qator_id, obyekt_id, ota_id, tur, kod, nom, birlik, fakt_hajm) values
    (101, 1, null, 'bl', 'E1', 'Granit plita yotqizish tribuna zinasi', '100 м2', 8.4848),
    (102, 1, null, 'bl', 'E1', 'Granit plita yotqizish tribuna yo''li', '100м2', 8.4848),
    (103, 1, null, 'bl', 'E2', 'Beton quyish poydevor', '100м2', 8.4848),
    (104, 1, null, 'bl', 'E1', 'Granit plita yotqizish tribuna zinasi', 'м3', 8.4848),
    (105, 1, 101, 'mat', 'M1', 'Granit plita yotqizish tribuna zinasi', '100м2', 8.4848),
    (106, 1, null, 'bl', 'E3', 'Maydonni tozalash ishlari', 'м2', 50),
    (107, 1, null, 'bl', 'E4', 'Gidroizolyatsiya qatlami', 'м2', null),
    (108, 1, null, 'bl', 'E5', 'Armatura karkas montaji', 't', 3),
    (201, 2, null, 'bl', 'E9', 'Devor terish', 'м3', null);
  insert into t2_aosr(id, obyekt_id, raqam, sana, holat, ish_nomi, izoh) values
    (1, 1, '1', '2026-01-10', 'tasdiqlangan', 'Granit', null),
    (2, 1, '2', null, 'yangi', 'Gidroizolyatsiya', 'avto: asos'),
    (3, 1, '3', '2026-01-11', 'bekor', 'Bekor', null),
    (4, 1, '4', '2026-01-12', 'qogoz', 'Bog''lanmagan', null),
    (5, 2, '5', '2026-01-13', 'yangi', 'Devor', null),
    (6, 2, '6', '2026-01-13', 'yangi', 'Boshqa devor', null);
  insert into t2_aosr_bog values (1, 101, 8.4848), (1, 108, 1), (2, 107, 5), (3, 102, 8.4848), (5, 201, 1);
  insert into t2_aosr_fayl(aosr_id, tur, imzolangan) values (1, 'skan', true), (4, 'pdf', false);
  insert into t2_aosr_ijro_bog(aosr_id) values (1);
  insert into t2_lab_protokol(id, obyekt_id, sana, fayl_document_id) values (1, 1, null, null), (2, 1, '2026-01-01', 'doc-1');
`);
await db.exec(await mig(M)); checks++;
await db.exec(await mig(M, '.acceptance')); checks++;

// ── ruxsat va tenant
await xato(rpc('t2_kesh_pto_qarz_v1', 10, 9), /COMPANY_ACCESS_DENIED/);
eq((await rpc('t2_kesh_pto_qarz_v1', 10, 7, 3)).code, 'OBYEKT_TOPILMADI');

// ── kompaniya
const k = await rpc('t2_kesh_pto_qarz_v1', 10, 7);
eq(k.obyektlar.map((o) => o.obyekt_id), [1, 2], 'bekor obyekt va begona kompaniya yo\'q');
const o1 = k.obyektlar[0];
const h = Object.fromEntries(o1.hujjatlar.map((x) => [x.tur, x]));
// kerak: 101, 102, 103, 104, 108 (106 yashirin emas, 107 faktsiz) = 5; akt: 101, 108 => yo'q 102,103,104 = 3; qisman: 108 (1 < 3) = 1
eq([h.aosr.kerak, h.aosr.bor, h.aosr.yoq, h.aosr.qisman], [5, 3, 3, 1]);
eq([h.aosr.sanasiz, h.aosr.imzosiz, h.aosr.skansiz, h.aosr.avto], [1, 1, 2, 1]);
eq([h.ijro_sxema.kerak, h.ijro_sxema.bor, h.ijro_sxema.yoq, h.ijro_sxema.imzosiz], [3, 1, 2, null]);
eq([h.laboratoriya.bor, h.laboratoriya.sanasiz, h.laboratoriya.skansiz, h.laboratoriya.kerak, h.laboratoriya.imzosiz], [2, 1, 1, null, null]);
eq([h.sinov.bor, h.sinov.kerak], [0, null], 'noma\'lum talab 0 emas');

// ── S-06: faqat 101-102 (birlik va hajm teng, nom o'xshash); 103 nomi boshqa, 104 birligi boshqa, 105 ishning resursi
eq(o1.juft_soni, 1);
eq(k.juftlar.map((j) => [j.a_id, j.b_id, j.obyekt_id]), [[101, 102, 1]]);

// ── S-09
eq(k.fakt_akt_yoq.filter((x) => x.obyekt_id === 1).map((x) => x.qator_id), [102, 103, 104]);
eq(k.akt_fakt_yoq.filter((x) => x.obyekt_id === 1).map((x) => [x.akt_id, x.qator_id]), [[2, 107]]);
// obyekt 2 da umuman fakt yo'q: bog'langan (201) va bog'lanmagan akt ham ro'yxatda
eq(k.akt_fakt_yoq.filter((x) => x.obyekt_id === 2).map((x) => [x.akt_id, x.qator_id]), [[5, 201], [6, null]]);
eq(o1.boglanmagan_akt_soni, 1);

// ── bir marta hisobla
const n1 = (await db.query('select count(*)::int c from kesh_yozuv')).rows[0].c;
await rpc('t2_kesh_pto_qarz_v1', 10, 7);
eq((await db.query('select count(*)::int c from kesh_yozuv')).rows[0].c, n1, 'o\'zgarmagan — qayta hisoblanmaydi');
await db.exec(`insert into t2_aosr_fayl(aosr_id, tur) values (4, 'skan')`);
await rpc('t2_kesh_pto_qarz_v1', 10, 7);
eq((await db.query('select count(*)::int c from kesh_yozuv')).rows[0].c, n1 + 1, 'faqat o\'zgargan obyekt');

// ── belgi
await xato(rpc('t2_juft_fakt_belgi_v1', 8, 10, 1, 101, 102, 'x'), /PERMISSION_DENIED/);
eq((await rpc('t2_juft_fakt_belgi_v1', 7, 10, 1, 101, 102, '  ')).code, 'IZOH_KERAK');
eq((await rpc('t2_juft_fakt_belgi_v1', 7, 10, 1, 101, 103, 'x')).ozgardi, true);
await db.exec('delete from t2_juft_fakt_belgi');
eq((await rpc('t2_juft_fakt_belgi_v1', 7, 10, 1, 101, 201, 'x')).code, 'QATOR_TOPILMADI');
eq(await rpc('t2_juft_fakt_belgi_v1', 7, 10, 1, 102, 101, 'Ikki alohida zina'), { ok: true, ozgardi: true });
eq((await rpc('t2_juft_fakt_belgi_v1', 7, 10, 1, 101, 102, 'Ikki alohida zina')).ozgardi, false, 'takror — o\'zgarmaydi');
let b = await rpc('t2_kesh_pto_qarz_v1', 10, 7, 1);
eq([b.natija.juft_soni, b.natija.juftlar.length, b.natija.belgilangan[0].izoh], [0, 0, 'Ikki alohida zina']);
eq((await db.query('select fakt_hajm::text f from t2_qator_holat where qator_id = 101')).rows[0].f, '8.4848', 'fakt tegilmaydi');
await db.exec('update t2_qator_holat set fakt_hajm = 9 where qator_id in (101, 102)');
await db.exec(`insert into t2_aosr_fayl(aosr_id, tur) values (1, 'pdf')`); // versiya stubi jurnalni ko'rmaydi
b = await rpc('t2_kesh_pto_qarz_v1', 10, 7, 1);
eq([b.natija.juft_soni, b.natija.belgilangan.length], [1, 0], 'fakt o\'zgardi — belgi eskirdi, juft qayta so\'raladi');
eq((await rpc('t2_juft_fakt_belgi_v1', 7, 10, 1, 101, 102, null, false)).ozgardi, true);

// ── sinonim
await xato(rpc('t2_obyekt_sinonim_yoz_v1', 8, 10, 1, 'Zona A'), /PERMISSION_DENIED/);
eq((await rpc('t2_obyekt_sinonim_yoz_v1', 7, 10, 3, 'Zona A')).code, 'OBYEKT_TOPILMADI');
eq((await rpc('t2_obyekt_sinonim_yoz_v1', 7, 10, 1, '  Zona   A ')).ozgardi, true);
eq((await rpc('t2_obyekt_sinonim_yoz_v1', 7, 10, 1, 'zona a')).ozgardi, false);
let s = await rpc('t2_obyekt_sinonim_royxat_v1', 7, 10);
eq([s.sinonimlar.map((x) => x.nom), s.obyektlar.map((x) => x.id)], [['Zona A'], [1, 2]]);
eq((await rpc('t2_obyekt_sinonim_yoz_v1', 7, 10, 2, null, s.sinonimlar[0].id)).ozgardi, false, 'boshqa obyekt orqali o\'chmaydi');
eq((await rpc('t2_obyekt_sinonim_yoz_v1', 7, 10, 1, null, s.sinonimlar[0].id)).ozgardi, true);
s = await rpc('t2_obyekt_sinonim_royxat_v1', 7, 10);
eq(s.sinonimlar, []);

await db.exec(await mig(M, '.rollback')); checks++;
ok((await db.query(`select to_regprocedure('public.t2_kesh_pto_qarz_v1(bigint,bigint,bigint,integer)') r`)).rows[0].r === null, 'rollback');
console.log(`pto-qarz-nazorat-pglite: ${checks} tekshiruv o'tdi`);
