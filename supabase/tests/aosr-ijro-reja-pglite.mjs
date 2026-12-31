// 20270303164000_t2_aosr_ijro_reja_v1 uchun lokal sintetik test: PPR reestri, sifat rejasi, ruxsatnoma arizasi (real ma'lumot yo'q, prodga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/aosr-ijro-reja-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { songiTarif } from './lib/migratsiya-yuklash.mjs';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
let checks = 0;
const J = (x) => JSON.stringify(x);
const rpc = async (fn, ...a) => (await db.query(`select public.${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const rad = async (p, re, m) => { await assert.rejects(p, re, m); checks++; };
const op = () => crypto.randomUUID();
const mig = (n, suf = '') => readFile(new URL(`../migrations/${n}${suf}.sql`, import.meta.url), 'utf8');
const NOM = '20270303164000_t2_aosr_ijro_reja_v1';
const kun = (d) => new Date(Date.now() + 5 * 3600_000 + d * 86400_000).toISOString().slice(0, 10); // Toshkent

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key); create table t2_loyiha(id bigint primary key);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, loyiha_id bigint, nom text);
  create table t2_qator(id bigint primary key, obyekt_id bigint, ota_id bigint, tur text, kod text, nom text, versiya_holat text default 'faol');
  create table t2_foydalanuvchi(id bigint primary key, ism text, login text);
  create table t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text default 'faol');
  create table t2_sklad_harakat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, operatsiya text, sana date, nomi text, birligi text, obyomi numeric, kontragent text, manba text, holat text default 'faol');
  create table t2_sklad_qoldiq(obyekt_id bigint, nomi text, qoldiq numeric);
  create table t2_lab_protokol(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, raqam text, natija text, holat text default 'faol');
  create table t2_lab_protokol_bog(protokol_id bigint, aosr_id bigint, qator_id bigint);
  create table t2_document_registry(id bigint primary key, kompaniya_id bigint, canonical_storage_status text, original_filename text);
  create table t2_aosr(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, tur text default 'aosr', raqam text, holat text, izoh text, qoralama_belgi boolean, ish_nomi text, ish_tavsifi text default 'matn', materiallar text);
  create table t2_aosr_bog(aosr_id bigint, qator_id bigint); create table t2_aosr_fayl(aosr_id bigint, tur text);
  create table t2_aosr_foto(aosr_id bigint, document_id bigint, kompaniya_id bigint);
  create table t2_tomon_taqdim(manba_jadval text, manba_id bigint, holat text);
  create table t2_akt_qator(id bigint primary key, qator_id bigint);
  create table t2_foto_dalil(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, document_id bigint, manba_turi text, manba_id bigint, holat text default 'faol');
  create table t2_obyekt_imzochi(id bigint primary key, daraja text, obyekt_id bigint, loyiha_id bigint, rol text, fio text, lavozim text, tashkilot text);
  create table t2_hm_fayl(id bigint primary key, kompaniya_id bigint, nom text, savatda timestamptz);
  create table t2_kompaniya_command_log(operation_id uuid primary key, actor_id bigint not null, command text not null, natija jsonb not null);
  create table audit(kompaniya_id bigint, amal text, matn text);
  create function t2_audit_yoz(k bigint, a text, j text, i bigint, m text, kim text, x text) returns void language sql as $$ insert into audit values (k, a, m) $$;
  create function t2_outbox_yoz(bigint, text, text, bigint, jsonb, bigint, uuid, bigint, bigint, bigint[], bigint[]) returns bigint language sql as $$ select 1::bigint $$;
  create function t2_platforma_superadmin(bigint) returns boolean language sql stable as $$ select false $$;
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $$ begin
    if not exists (select 1 from t2_azolik where foydalanuvchi_id = a and kompaniya_id = k and holat = 'faol') then raise exception 'AZO_EMAS' using errcode = '42501'; end if; return 'x'; end $$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$ begin
    if not exists (select 1 from t2_azolik where foydalanuvchi_id = a and kompaniya_id = k and (rol = 'pto' or p like '%.read')) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create function _t2_obyekt_doira_ok(a bigint, k bigint, o bigint) returns boolean language sql stable as $$ select not (a = 13 and o = 10) $$; -- 13: boshqa obyektga biriktirilgan PTO
  insert into t2_kompaniya values (1), (2);
  insert into t2_obyekt values (10, 1, null, 'A'), (11, 1, null, 'B'), (20, 2, null, 'Begona');
  insert into t2_foydalanuvchi values (11, 'PTO (sintetik)', 'p'), (12, 'Kuzatuvchi', 'k'), (13, 'Boshqa PTO', 'b'), (21, 'Begona PTO', 'x');
  insert into t2_azolik values (1, 11, 'pto'), (1, 12, 'kuzatuvchi'), (1, 13, 'pto'), (2, 21, 'pto');
  -- 90 eski versiya ishi; 100..108 joriy ishlar; 1001 - 101-ishning materiali; 110 boshqa obyekt; 200 begona kompaniya
  insert into t2_qator values (1, 10, null, 'rz', '1', 'Razdel', 'faol'), (90, 10, 1, 'bl', 'E1', 'Eski ish', 'faol'),
    (100, 10, 1, 'bl', 'E1', 'Ish 100', 'faol'), (101, 10, 1, 'bl', 'E2', 'Ish 101', 'faol'), (102, 10, 1, 'bl', 'E3', 'Ish 102', 'faol'), (103, 10, 1, 'bl', 'E4', 'Ish 103', 'faol'),
    (1001, 10, 101, 'mat', 'M1', 'Material', 'faol'), (110, 11, null, 'bl', 'E1', 'Boshqa obyekt', 'faol'), (200, 20, null, 'bl', 'E1', 'Begona', 'faol');
  insert into t2_document_registry values (500, 1, 'stored', 'ppr.pdf'), (501, 1, 'pending', 'x.pdf'), (900, 2, 'stored', 'begona.pdf'), (510, 1, 'stored', 'foto.jpg');
`);
await db.exec(await mig('20270212014200_t2_sifat_geodeziya_v1'));
await db.exec((await mig('20270212004980_t2_obyekt_ruxsat_v1')).replace(/^set local[^\n]*\n/m, ''));
await db.exec(songiTarif('_t2_aosr_qoralama_sabab_v1').sql ?? songiTarif('_t2_aosr_qoralama_sabab_v1'));
await db.exec(await mig(NOM));
await db.exec(await mig(NOM)); // qayta qo'llash xatosiz
eq((await db.query(await mig(NOM, '.acceptance'))).rows.filter((x) => x.ok !== true), [], 'acceptance');

const ppr = (a, amal, id, m, { ids = null, doc = null, k = 1, o = 10, opid = op() } = {}) => rpc('t2_aosr_ijro_ppr_yoz_v1', a, k, o, amal, id, doc, ids, J(m), opid);
const nuqta = (a, amal, id, q, m = {}, { k = 1, o = 10, opid = op() } = {}) => rpc('t2_aosr_ijro_nuqta_yoz_v1', a, k, o, amal, id, q == null ? null : J(q), J(m), opid);
const royxat = (a = 11, k = 1, o = 10) => rpc('t2_aosr_ijro_reja_royxat_v1', a, k, o);
const birPpr = async (id) => (await royxat()).pprlar.find((x) => x.id === id);

/* ───── 1. PPR: ruxsat, tenant, idempotentlik ───── */
const P = { tur: 'ppr', nom: 'Sintetik PPR', raqam: 'PPR-1', reviziya: '0' };
await rad(ppr(12, 'saqla', null, P), /PERMISSION_DENIED/, 'o‘quvchi yozmaydi');
await rad(ppr(21, 'saqla', null, P), /AZO_EMAS/, 'begona kompaniya odami');
eq((await ppr(13, 'saqla', null, P)).code, 'OBYEKT_BEGONA', 'obyekt doirasidan tashqari');
eq((await ppr(11, 'saqla', null, P, { o: 20 })).code, 'OBYEKT_BEGONA', 'begona obyekt');
eq((await ppr(11, 'saqla', null, P, { opid: null })).code, 'OPERATION_ID_REQUIRED');
eq((await ppr(11, 'saqla', null, P, { ids: [100, 200] })).code, 'QATOR_BEGONA', 'begona ish');
eq((await ppr(11, 'saqla', null, P, { ids: [110] })).code, 'QATOR_BEGONA', 'boshqa obyekt ishi');
eq((await ppr(11, 'saqla', null, P, { ids: [1001] })).code, 'QATOR_BEGONA', 'material qatori ish emas');
eq((await ppr(11, 'saqla', null, P, { doc: 900 })).code, 'FAYL_BEGONA');
eq((await ppr(11, 'saqla', null, P, { doc: 501 })).code, 'FAYL_BEGONA', 'saqlanmagan fayl');
eq((await ppr(11, 'saqla', null, { ...P, raqam: ' ' })).code, 'RAQAM_KERAK');
eq((await db.query('select count(*)::int n from t2_aosr_ijro_ppr')).rows[0].n, 0, 'rad etilganda hech narsa yozilmaydi');
const o1 = op();
const r1 = await ppr(11, 'saqla', null, P, { ids: [90, 100, 101], doc: 500, opid: o1 });
eq([r1.ok, r1.versiya, r1.qoshildi], [true, 1, 3]);
eq(await ppr(11, 'saqla', null, P, { ids: [101, 100, 90], doc: 500, opid: o1 }), { ...r1, takror: true }, 'bir xil operation_id — o‘sha javob (tartib muhim emas)');
eq((await ppr(11, 'saqla', null, { ...P, nom: 'Boshqa' }, { ids: [90, 100, 101], doc: 500, opid: o1 })).code, 'OPERATION_ID_CONFLICT');
eq((await ppr(11, 'saqla', null, { ...P, raqam: ' ppr-1 ' })).code, 'RAQAM_BAND', 'raqam + reviziya yagona');
eq((await db.query(`select count(*)::int n from audit where amal = 'ijro_ppr_saqla'`)).rows[0].n, 1, 'audit bir marta');

/* ───── 2. PPR: tasdiq va reviziyalar ───── */
eq((await ppr(11, 'tasdiqla', r1.id, { versiya: 1, tasdiq_sana: kun(-10) })).code, 'TASDIQLADI_KERAK');
eq((await ppr(11, 'tasdiqla', r1.id, { versiya: 1, tasdiqladi_fio: 'Bosh muhandis', tasdiq_sana: kun(1) })).code, 'SANA_NOTOGRI', 'kelajak');
eq((await ppr(11, 'tasdiqla', r1.id, { versiya: 1, tasdiqladi_fio: 'Bosh muhandis', tasdiq_sana: kun(-10), amal_boshi: kun(-11) })).code, 'SANA_NOTOGRI', 'tasdiqdan oldin amal qilmaydi');
eq((await ppr(11, 'tasdiqla', r1.id, { versiya: 7, tasdiqladi_fio: 'Bosh muhandis', tasdiq_sana: kun(-10) })).code, 'VERSIYA_ESKI');
eq((await ppr(11, 'reviziya', r1.id, { versiya: 1, nom: 'Sintetik PPR', reviziya: '1' })).code, 'HOLAT', 'qoralamadan reviziya ochilmaydi');
eq((await ppr(11, 'tasdiqla', r1.id, { versiya: 1, tasdiqladi_fio: 'Bosh muhandis', tasdiq_sana: kun(-10) })).ok, true);
eq((await ppr(11, 'saqla', r1.id, { ...P, versiya: 2, nom: 'O‘zgardi' })).code, 'HOLAT', 'tasdiqlangan rekvizit o‘zgarmaydi');
eq((await ppr(11, 'bogla', r1.id, { versiya: 2 }, { ids: [90, 100, 102] })), { ok: true, id: r1.id, versiya: 3, qoshildi: 1, ayirildi: 1 }, 'faqat farq yoziladi');
let p = await birPpr(r1.id);
eq([p.holat, p.amal_boshi, p.fayl, p.ishlar.map((x) => x.qator_id)], ['tasdiqlangan', kun(-10), 'ppr.pdf', [90, 100, 102]]);
// Yangi smeta versiyasi: 90 eski qator bo'ldi — bog' tarixda, joriy emas.
await db.exec(`update t2_qator set versiya_holat = 'almashtirilgan' where id = 90`);
p = await birPpr(r1.id);
eq(p.ishlar, [{ qator_id: 90, ish_faol: false }, { qator_id: 100, ish_faol: true }, { qator_id: 102, ish_faol: true }]);
eq((await ppr(11, 'bogla', r1.id, { versiya: 3 }, { ids: [90, 100] })).code, 'QATOR_BEGONA', 'eski versiya qatoriga yangi bog‘ yo‘q');
const r2 = await ppr(11, 'reviziya', r1.id, { versiya: 3, nom: 'Sintetik PPR', reviziya: '1' });
eq([r2.ok, r2.qoshildi], [true, 2], 'reviziya ishlarni oladi (eski versiyadagisiz)');
eq((await ppr(11, 'reviziya', r1.id, { versiya: 3, nom: 'x2', reviziya: '2' })).code, 'REVIZIYA_BOR');
p = await birPpr(r1.id); eq([p.holat, p.amal_tugash], ['tasdiqlangan', null], 'qoralama reviziya eskisini almashtirmaydi');
eq((await ppr(11, 'tasdiqla', r2.id, { versiya: 1, tasdiqladi_fio: 'Bosh muhandis', tasdiq_sana: kun(-1), amal_boshi: kun(5) })).ok, true);
p = await birPpr(r1.id);
eq([p.holat, p.almashtirgan_ppr_id, p.amal_tugash], ['almashtirilgan', r2.id, kun(5)], 'eskisi yangisi kuchga kirguncha');
eq((await ppr(11, 'bekor', r2.id, { versiya: 2, sabab: 'x' })).code, 'SABAB_KERAK');
eq((await ppr(11, 'bekor', r1.id, { versiya: p.versiya, sabab: 'Xato' })).code, 'HOLAT', 'almashtirilgan tarix o‘chmaydi');
eq((await ppr(11, 'bekor', r2.id, { versiya: 2, sabab: 'Xato hujjat' })).tiklandi_id, r1.id, 'xato reviziya bekor — oldingisi yana amalda');
p = await birPpr(r1.id); eq([p.holat, p.amal_tugash, p.almashtirgan_ppr_id], ['tasdiqlangan', null, null]);
eq(await birPpr(r2.id), undefined, 'bekor yozuv ro‘yxatda yo‘q');

/* ───── 2b. Zanjirda bittadan ortiq amaldagi reviziya bo'lmaydi; amal davri teskari bo'lmaydi ───── */
{
  const Q = { tur: 'ppr', nom: 'Zanjir', raqam: 'PPR-Z', reviziya: '0' }, tasdiq = (id, v, boshi) => ppr(11, 'tasdiqla', id, { versiya: v, tasdiqladi_fio: 'Bosh muhandis', tasdiq_sana: kun(-20), amal_boshi: boshi });
  const zanjir = async () => (await db.query(`select reviziya r, holat h, amal_tugash::text t from t2_aosr_ijro_ppr where raqam = 'PPR-Z' order by id`)).rows.map((x) => [x.r, x.h, x.t]);
  const z0 = (await ppr(11, 'saqla', null, Q)).id; eq((await tasdiq(z0, 1, kun(-20))).ok, true);
  const z1 = (await ppr(11, 'reviziya', z0, { versiya: 2, nom: 'Zanjir', reviziya: '1' })).id; eq((await tasdiq(z1, 1, kun(-10))).ok, true);
  const z2 = (await ppr(11, 'reviziya', z1, { versiya: 2, nom: 'Zanjir', reviziya: '2' })).id;   // 1-reviziyadan qoralama
  eq((await ppr(11, 'bekor', z1, { versiya: 2, sabab: 'Xato hujjat' })).tiklandi_id, z0);
  eq((await birPpr(z2)).oldingi_id, z0, 'qoralama tiklangan reviziyaga bog‘lanadi');
  eq((await ppr(11, 'reviziya', z0, { versiya: (await birPpr(z0)).versiya, nom: 'Zanjir', reviziya: '1b' })).code, 'REVIZIYA_BOR', 'ikkinchi shox ochilmaydi');
  // amaldagisi kuchga kirgan kundan erta — rad, hech narsa o'zgarmaydi
  eq(await tasdiq(z2, 1, kun(-20)), { ok: true, id: z2, versiya: 2, qoshildi: 0, ayirildi: 0 }, 'aynan o‘sha kun — mumkin');
  eq(await zanjir(), [['0', 'almashtirilgan', kun(-20)], ['1', 'bekor', null], ['2', 'tasdiqlangan', null]], 'ikki amaldagi reviziya yo‘q');
  eq((await birPpr(z2)).oldingi_id, z0);
  const z3 = (await ppr(11, 'reviziya', z2, { versiya: 2, nom: 'Zanjir', reviziya: '3' })).id; eq((await tasdiq(z3, 1, kun(5))).ok, true);
  const z4 = (await ppr(11, 'reviziya', z3, { versiya: 2, nom: 'Zanjir', reviziya: '4' })).id, eski = await zanjir();
  eq(await tasdiq(z4, 1, kun(-2)), { ok: false, code: 'AMAL_OLDINGIDAN_ERTA', amal_boshi: kun(5), raqam: 'PPR-Z', reviziya: '3' }, 'tugashi boshidan oldin bo‘lib qolmaydi');
  eq(await zanjir(), eski, 'rad etilganda hech narsa yozilmaydi');
  eq((await ppr(11, 'bekor', z3, { versiya: 2, sabab: 'Kuchga kirmadi' })).tiklandi_id, z2); eq((await tasdiq(z4, 1, kun(-2))).ok, true, 'oldingisi bekor qilinsa — mumkin');
  eq((await zanjir()).filter((x) => x[1] === 'tasdiqlangan'), [['4', 'tasdiqlangan', null]]);
  // Qoidani bazaning o'zi ham ushlaydi
  await rad(db.query(`update t2_aosr_ijro_ppr set holat = 'tasdiqlangan', almashtirgan_ppr_id = null, amal_tugash = null where id = ${z2}`), /ppr_amalda_uq/);
  await rad(db.query(`update t2_aosr_ijro_ppr set amal_tugash = amal_boshi - 1 where id = ${z2}`), /ppr_amal_chk/);
}

/* ───── 3. Sifat rejasi: yozish ───── */
const N = (qator_id, tur, nima, dalil = null, z = {}) => ({ qator_id, tur, nima, dalil, ...z });
await rad(nuqta(12, 'qosh', null, [N(100, 'qabul', 'Akt', 'aosr')]), /PERMISSION_DENIED/);
await rad(nuqta(21, 'qosh', null, [N(100, 'qabul', 'Akt', 'aosr')]), /AZO_EMAS/);
eq((await nuqta(13, 'qosh', null, [N(100, 'qabul', 'Akt', 'aosr')])).code, 'OBYEKT_BEGONA');
eq((await nuqta(11, 'qosh', null, [N(100, 'qabul', 'Akt', 'aosr'), N(200, 'qabul', 'Akt', 'aosr')])).code, 'QATOR_BEGONA');
eq((await nuqta(11, 'qosh', null, [N(90, 'qabul', 'Akt', 'aosr')])).code, 'QATOR_BEGONA', 'eski smeta versiyasi ishi');
eq(await nuqta(11, 'qosh', null, [N(100, 'qabul', 'Akt', 'aosr'), N(100, 'boshqa', 'x y')]), { ok: false, code: 'TUR', qator: 2 });
eq((await db.query('select count(*)::int n from t2_aosr_ijro_nuqta')).rows[0].n, 0, 'bittasi xato — hech biri yozilmaydi');
const o2 = op();
const HAMMA = [100, 101, 102, 103].flatMap((q) => ['aosr', 'oraliq', 'lab', 'sxema', 'geodez', 'sertifikat', 'foto'].map((d) => N(q, 'qabul', `Dalil ${d}`, d, { manba: 'shablon' })));
const q1 = await nuqta(11, 'qosh', null, HAMMA, {}, { opid: o2 });
eq(q1, { ok: true, qoshildi: 28, otkazildi: 0 });
eq(await nuqta(11, 'qosh', null, HAMMA, {}, { opid: o2 }), { ...q1, takror: true });
eq(await nuqta(11, 'qosh', null, [...HAMMA.slice(0, 2), N(103, 'operatsion', 'Qolip o‘lchami', null, { masul: 'Master', talab: 'Loyiha varag‘i', davriylik: 'har quyishdan oldin' })]),
  { ok: true, qoshildi: 1, otkazildi: 2 }, 'bor nuqta takrorlanmaydi');

/* ───── 4. Bajarilish faqat yozuvlardan hisoblanadi ───── */
const holatlar = async () => { const o = {}; for (const n of (await royxat(12)).nuqtalar) if (n.dalil) (o[n.qator_id] ??= {})[n.dalil] = n.bajarilish; return o; };
const OCHIQ = { aosr: 'ochiq', oraliq: 'ochiq', lab: 'ochiq', sxema: 'ochiq', geodez: 'ochiq', sertifikat: 'ochiq', foto: 'ochiq' };
eq(await holatlar(), { 100: OCHIQ, 101: OCHIQ, 102: OCHIQ, 103: OCHIQ }, 'yozuv yo‘q — ochiq');
await db.exec(`
  -- 100: imzolangan AOSR (qog'ozda), protokol «mos» AOSR orqali, sxema AOSR orqali, foto AOSR ga
  insert into t2_aosr(id, kompaniya_id, obyekt_id, tur, raqam, holat) values (70, 1, 10, 'aosr', 'AK-70', 'qogoz'), (71, 1, 10, 'aosr', 'AK-71', 'yangi'), (72, 1, 10, 'aosr', 'A-0001', 'yangi'),
    (73, 1, 10, 'oraliq_qabul', 'OQ/1', 'tasdiqlangan'), (74, 1, 10, 'aosr', 'AK-74', 'bekor'), (75, 1, 10, 'sinov', 'SN/1', 'tasdiqlangan');
  insert into t2_aosr_bog values (70, 100), (71, 101), (72, 102), (73, 101), (74, 103), (75, 103);
  insert into t2_lab_protokol values (50, 1, 10, 'LP-50', 'mos', 'faol'), (51, 1, 10, 'LP-51', 'mos_emas', 'faol'), (52, 1, 10, 'LP-52', 'mos', 'faol'), (53, 1, 10, 'LP-53', 'kutilmoqda', 'faol'), (54, 1, 10, 'LP-54', 'mos', 'bekor');
  insert into t2_lab_protokol_bog values (50, 70, null), (51, null, 101), (52, null, 101), (53, null, 102), (54, null, 103);
  insert into t2_aosr_ijro_sxema(kompaniya_id, obyekt_id, aosr_id, qator_id, nom, raqam, sana, chizdi_fio, chetda_soni, holat, actor_id, operation_id) values
    (1, 10, 70, null, 'Sxema', 'IS-1', '2026-12-01', 'Geodezist', 0, 'faol', 11, gen_random_uuid()), (1, 10, null, 101, 'Sxema', 'IS-2', '2026-12-01', 'Geodezist', 1, 'faol', 11, gen_random_uuid()),
    (1, 10, null, 102, 'Sxema', 'IS-3', '2026-12-01', 'Geodezist', 0, 'bekor', 11, gen_random_uuid());
  insert into t2_sklad_harakat(id, kompaniya_id, obyekt_id) values (1, 1, 10), (2, 1, 10), (3, 1, 10);
  -- 101: sertifikat MATERIAL qatoriga (1001) bog'langan; 102: raqamsiz qabul; 103: rad, lekin yetkazuvchiga qaytarilgan
  insert into t2_sklad_kirish_nazorat(kompaniya_id, obyekt_id, sklad_harakat_id, qator_id, sertifikat_raqam, natija, izoh, rad_miqdor, holat, tekshirdi_actor_id, tekshiruv_sana, operation_id) values
    (1, 10, 1, 1001, 'S-1', 'qabul', null, null, 'faol', 11, '2026-12-01', gen_random_uuid()), (1, 10, 2, 102, null, 'qabul', null, null, 'faol', 11, '2026-12-01', gen_random_uuid()),
    (1, 10, 3, 103, 'S-3', 'rad', 'sabab', 1, 'qaytarildi', 11, '2026-12-01', gen_random_uuid());
  insert into t2_akt_qator values (900, 102);
  insert into t2_foto_dalil values (1, 1, 10, 510, 'aosr', 70, 'faol'), (2, 1, 10, 511, 'fakt', 900, 'faol'), (3, 1, 10, 512, 'qator', 103, 'ochirildi'), (4, 1, 10, 513, 'umumiy', null, 'faol');
`);
eq(await holatlar(), {
  100: { ...OCHIQ, aosr: 'bajarildi', lab: 'bajarildi', sxema: 'bajarildi', foto: 'bajarildi' },
  101: { ...OCHIQ, aosr: 'kutilmoqda', oraliq: 'bajarildi', lab: 'muammo', sxema: 'muammo', sertifikat: 'bajarildi' },   // bitta «mos» protokol «mos emas»ni yopmaydi
  102: { ...OCHIQ, lab: 'kutilmoqda', sertifikat: 'kutilmoqda', foto: 'bajarildi' },                                      // A-0001 avtomatik qoralama — akt emas
  103: OCHIQ,                                                                                                            // bekor akt, sinov akti, bekor protokol, qaytarilgan partiya, o'chirilgan foto
}, 'dalil holatlari');
const royx = (await royxat()).nuqtalar;
eq(royx.filter((x) => x.qator_id === 101 && x.dalil === 'lab').map((x) => [x.dalil_soni, x.dalil_raqamlar]), [[2, 'LP-51, LP-52']]);
eq(royx.filter((x) => x.qator_id === 103 && x.dalil === 'aosr').map((x) => [x.dalil_soni, x.dalil_raqamlar]), [[0, null]]);
await db.exec(`update t2_aosr set holat = 'bekor' where id = 70`);
eq((await holatlar())[100], OCHIQ, 'akt bekor bo‘lsa undan kelgan hamma dalil ham yo‘qoladi (saqlangan belgi yo‘q)');
await db.exec(`update t2_aosr set holat = 'qogoz' where id = 70`);

/* ───── 5. Qo'lda belgi faqat dalilsiz nuqtada ───── */
const qol = royx.find((x) => x.dalil == null); const akt = royx.find((x) => x.qator_id === 103 && x.dalil === 'aosr');
eq([qol.bajarilish, qol.masul, qol.talab, qol.davriylik, qol.dalil_soni], ['ochiq', 'Master', 'Loyiha varag‘i', 'har quyishdan oldin', null]);
eq((await nuqta(11, 'belgila', akt.id, null, { versiya: 1, belgi_fio: 'Prorab', belgi_sana: kun(0) })).code, 'DALIL_KUTILADI', 'aktsiz ishni qo‘lda yopib bo‘lmaydi');
eq((await nuqta(11, 'belgila', qol.id, null, { versiya: 1, belgi_sana: kun(0) })).code, 'FIO_KERAK');
eq((await nuqta(11, 'belgila', qol.id, null, { versiya: 1, belgi_fio: 'Prorab' })).code, 'SANA_NOTOGRI', 'sanasiz belgi yo‘q');
eq((await nuqta(11, 'belgila', qol.id, null, { versiya: 1, belgi_fio: 'Prorab', belgi_sana: kun(1) })).code, 'SANA_NOTOGRI');
eq(await nuqta(11, 'belgila', qol.id, null, { versiya: 1, belgi_fio: 'Prorab', belgi_sana: kun(0) }), { ok: true, id: qol.id, versiya: 2 });
const olq = async () => (await royxat()).nuqtalar.find((x) => x.id === qol.id);
eq([(await olq()).bajarilish, (await olq()).belgi_fio, (await olq()).belgi_sana], ['bajarildi', 'Prorab', kun(0)]);
eq((await nuqta(11, 'tahrir', qol.id, null, { versiya: 2, tur: 'operatsion', nima: 'Boshqa narsa' })).code, 'BELGI_BOR', 'qabul qilingan nuqta jim o‘zgarmaydi');
eq((await nuqta(11, 'belgi_yech', qol.id, null, { versiya: 2 })).code, 'SABAB_KERAK');
eq((await nuqta(11, 'belgi_yech', qol.id, null, { versiya: 2, sabab: 'Qayta tekshiriladi' })).versiya, 3);
eq((await db.query(`select matn from audit where amal = 'ijro_nuqta_belgi_yech'`)).rows[0].matn.includes('Prorab'), true, 'yechilgan belgi auditda qoladi');
eq((await nuqta(11, 'tahrir', qol.id, null, { versiya: 1, tur: 'operatsion', nima: 'Boshqa narsa' })).code, 'VERSIYA_ESKI');
eq((await nuqta(11, 'tahrir', akt.id, null, { versiya: 1, tur: 'qabul', nima: 'dalil LAB', dalil: 'lab' })).code, 'NUQTA_BOR', 'bir ishda bir xil nuqta ikkita bo‘lmaydi');
eq((await nuqta(11, 'bekor', akt.id, null, { versiya: 1, sabab: 'Ortiqcha' })).ok, true);
eq((await royxat()).nuqtalar.length, 28);
await db.exec(`update t2_qator set versiya_holat = 'almashtirilgan' where id = 102`);
eq([...new Set((await royxat()).nuqtalar.filter((x) => !x.ish_faol).map((x) => x.qator_id))], [102], 'eski versiyada qolgan nuqta belgilanadi, yo‘qolmaydi');

/* ───── 6. O'qish va to'g'ridan yozish yopiq ───── */
await rad(royxat(21, 1, 10), /AZO_EMAS/);
eq((await royxat(21, 2, 10)).code, 'OBYEKT_BEGONA'); eq((await royxat(13)).code, 'OBYEKT_BEGONA');
eq((await rpc('t2_aosr_ijro_reja_royxat_v1', 21, 2, 20)), { ok: true, obyekt_id: 20, pprlar: [], nuqtalar: [] });
await db.exec('set role service_role');
await rad(db.query(`update t2_aosr_ijro_nuqta set holat = 'bekor'`), /permission denied/);
await db.exec('reset role');

/* ───── 7. Ruxsatnomalar: ariza bosqichi ───── */
const rux = (v, a, id, f, opid = op(), ...yana) => rpc(`t2_obyekt_ruxsat_saqla_v${v}`, a, 1, 11, id, f.tur, f.beruvchi ?? null, f.raqam ?? null, f.sana ?? null, f.muddat ?? null, f.holat, null, null, null, opid, ...yana);
const ruxRoyxat = async () => rpc('t2_obyekt_ruxsat_royxat_v1', 11, 1, 11);
const T = { tur: 'foydalanish_topshirish', holat: 'tayyorlanmoqda' };
const x1 = await rux(2, 11, null, T, op(), null);
eq(x1.ok, true, 'yangi tur va holat');
eq((await rux(1, 11, null, { tur: 'yadro', holat: 'ariza' })).code, 'TUR_NOTOGRI');
await rad(rux(2, 12, null, T, op(), null), /PERMISSION_DENIED/);
eq((await rux(2, 11, x1.id, { ...T, holat: 'ariza' }, op(), kun(1))).code, 'ARIZA_SANA_NOTOGRI', 'ariza kelajakda emas');
eq((await rux(2, 11, x1.id, { ...T, holat: 'amalda', sana: kun(-9) }, op(), kun(-3))).code, 'ARIZA_SANA_NOTOGRI', 'ariza berilgan sanadan keyin emas');
eq((await rux(2, 11, x1.id, { ...T, holat: 'ariza' }, op(), kun(-3))).ozgarmadi, false);
eq((await rux(2, 11, x1.id, { ...T, holat: 'ariza' }, op(), kun(-3))).ozgarmadi, true, 'o‘zgarmagan yozuvga tegilmaydi');
let rr = await ruxRoyxat();
eq([rr.kengaytma, rr.qatorlar.map((x) => [x.tur, x.guruh, x.holat, x.holat_hosila, x.ariza_sana, x.sana])], [1, [['foydalanish_topshirish', 'ruxsat', 'ariza', 'ariza', kun(-3), null]]]);
eq((await rux(1, 11, x1.id, { ...T, holat: 'amalda', sana: kun(-1), raqam: 'F-1' })).ok, true, 'eski klient (v1) ishlaydi');
rr = await ruxRoyxat(); eq([rr.qatorlar[0].holat, rr.qatorlar[0].ariza_sana], ['amalda', kun(-3)], 'v1 ariza sanasini o‘chirmaydi');

/* ───── 8. Rollback ───── */
await db.exec(await mig(NOM, '.rollback'));
const qoldi = async () => (await db.query(`select to_regclass('public.t2_aosr_ijro_ppr') is not null a, to_regclass('public.t2_aosr_ijro_nuqta') is not null b, to_regprocedure('public.t2_aosr_ijro_reja_royxat_v1(bigint,bigint,bigint)') is null c,
  exists (select 1 from information_schema.columns where table_name = 't2_obyekt_ruxsat' and column_name = 'ariza_sana') d`)).rows[0];
eq(await qoldi(), { a: true, b: true, c: true, d: true }, 'yozuv bor — jadval va ustun qoladi');
eq('kengaytma' in (await ruxRoyxat()), false, 'ruxsat funksiyasi oldingi ta’rifda');
await db.exec(await mig(NOM));
eq((await royxat()).nuqtalar.length, 28, 'qayta qo‘llanganda yozuvlar joyida');
await db.exec(`delete from t2_aosr_ijro_nuqta; delete from t2_aosr_ijro_ppr_ish; delete from t2_aosr_ijro_ppr; delete from t2_obyekt_ruxsat;`);
await db.exec(await mig(NOM, '.rollback'));
eq(await qoldi(), { a: false, b: false, c: true, d: false }, 'bo‘sh bo‘lsa toza olib tashlanadi');
await rad(db.query(`insert into t2_obyekt_ruxsat(kompaniya_id, obyekt_id, tur, holat, yaratdi_id) values (1, 11, 'ekspertiza', 'tayyorlanmoqda', 11)`), /holat_check/, 'eski cheklov qaytdi');
await db.close();
console.log(`aosr-ijro-reja-pglite: OK (${checks})`);
