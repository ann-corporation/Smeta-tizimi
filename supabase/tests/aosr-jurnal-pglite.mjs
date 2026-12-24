// 20270222180000_t2_aosr_jurnal_v1 uchun lokal sintetik test (real ma'lumot yo'q, hech qaysi bazaga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/aosr-jurnal-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270222180000_t2_aosr_jurnal_v1';
const oqi = (f) => readFile(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const sql = await oqi(`${nom}.sql`);
const rollback = await oqi(`${nom}.rollback.sql`);
const acceptance = await oqi(`${nom}.acceptance.sql`);
let checks = 0;
const rpc = async (fn, ...a) => (await db.query(`select public.${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const rad = async (p, re, m) => { await assert.rejects(p, re, m); checks++; };
let n = 0;
const op = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const J = (x) => JSON.stringify(x);

// Rollar: 11 prorab (fakt.read/write), 13 usta (fakt.read, self.work.*), 14 kuzatuvchi (fakt.read), 15 omborchi (huquqsiz), 21 boshqa kompaniya.
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key);
  create table t2_foydalanuvchi(id bigint primary key);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text);
  create table t2_qator(id bigint primary key, obyekt_id bigint, ota_id bigint, tur text, kod text, nom text, birlik text, versiya_holat text default 'faol');
  create table t2_akt(id bigint primary key, obyekt_id bigint, tur text, sana date, holat text);
  create table t2_lab_protokol(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, raqam text);
  create table t2_sklad_harakat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, operatsiya text);
  create table audit(k bigint, amal text, matn text);
  create table azo(actor bigint, komp bigint, huquq text[]);
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $$ begin
    if not exists (select 1 from azo where actor = a and komp = k) then raise exception 'AZO_EMAS' using errcode = '42501'; end if; return 'x'; end $$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$ begin
    if not exists (select 1 from azo where actor = a and komp = k and p = any(huquq)) then raise exception 'PERMISSION_DENIED: %', p using errcode = '42501'; end if; end $$;
  create function _t2_topshiriq_doira(a bigint, k bigint, o bigint) returns boolean language sql as $$ select o <> 101 $$;
  create function t2_audit_yoz(k bigint, amal text, tur text, o bigint, matn text, kim text, x text) returns void language sql as $$ insert into audit values (k, amal, matn) $$;
  insert into t2_kompaniya values (1), (2);
  insert into t2_foydalanuvchi values (11), (13), (14), (15), (21);
  insert into t2_obyekt values (100, 1, 'Sintetik A'), (101, 1, 'Doiradan tashqari'), (200, 2, 'Begona');
  insert into t2_qator values
    (10, 100, null, 'rz', null, 'Karkas (sintetik)', null, 'faol'),
    (11, 100, 10, 'bl', 'E06-001', 'Beton quyish (sintetik)', 'm3', 'faol'),
    (12, 100, null, 'bl', 'E09-001', 'Razdelsiz ish', 't', 'almashtirilgan'),
    (20, 200, null, 'bl', 'X', 'Begona ish', 'm3', 'faol');
  insert into t2_akt values (501, 100, 'fakt', '2026-12-01', 'tasdiqlangan'), (502, 100, 'f2', '2026-12-01', 'tasdiqlangan'), (503, 200, 'fakt', '2026-12-01', 'tasdiqlangan');
  insert into t2_lab_protokol values (601, 1, 100, 'LP-1'), (602, 2, 200, 'LP-X');
  insert into t2_sklad_harakat values (701, 1, 100, 'prixod'), (702, 1, 100, 'rasxod'), (703, 2, 200, 'prixod');
  insert into azo values (11, 1, array['fakt.read','fakt.write']), (13, 1, array['fakt.read','self.work.read','self.work.write']),
    (14, 1, array['fakt.read']), (15, 1, array['warehouse.write']), (21, 2, array['fakt.read','fakt.write']);
`);
await db.exec(sql);
const bugun = (await db.query(`select (now() at time zone 'Asia/Tashkent')::date::text d`)).rows[0].d;
const kun = (d) => { const x = new Date(`${bugun}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
const kunYoz = (actor, komp, obj, sana, ver, m, tasdiq = false, o = op()) => rpc('t2_aosr_jurnal_kun_yoz_v1', actor, komp, o, obj, sana, ver, J(m), tasdiq);

// ── Kun ──
const birinchiOp = op();
let r = await kunYoz(11, 1, 100, bugun, null, { ob_havo: 'Ochiq', harorat: '+5', toxtash_soat: '2.5', toxtash: 'beton kechikdi' }, false, birinchiOp);
ok(r.ok === true && r.kun.versiya === 1 && r.kun.toxtash_soat === 2.5 && r.kun.tasdiq === false, 'kun yozildi');
r = await kunYoz(11, 1, 100, bugun, null, { ob_havo: 'Boshqa' }, false, birinchiOp);
ok(r.ok === true && r.takror === true && r.kun.ob_havo === 'Ochiq', 'idempotent: o‘sha operation_id - o‘sha natija');
r = await rpc('t2_aosr_jurnal_import_v1', 11, 1, birinchiOp, 100, J([{ sana: bugun }]));
ok(r.ok === false && r.code === 'OPERATION_ID_ZIDDIYAT', 'boshqa amal bilan shu operation_id - ziddiyat');
r = await kunYoz(11, 1, 100, bugun, null, { ob_havo: 'Qor' });
ok(r.ok === false && r.code === 'VERSIYA_ESKI' && r.kun.ob_havo === 'Ochiq', 'mavjud kunni versiyasiz bosib ketolmaydi');
r = await kunYoz(11, 1, 100, bugun, 1, { ob_havo: 'Ochiq', harorat: '+5', toxtash_soat: '2.5', toxtash: 'beton kechikdi' }, true);
ok(r.ok === true && r.kun.tasdiq === true && r.kun.versiya === 2, 'tasdiqlash');
r = await kunYoz(11, 1, 100, bugun, 2, { ob_havo: 'Ochiq', harorat: '+5', toxtash_soat: '2.5', toxtash: 'beton kechikdi' }, true);
ok(r.ok === true && r.ozgarmadi === true && r.kun.versiya === 2, 'o‘zgarmasa yozilmaydi');
r = await kunYoz(11, 1, 100, kun(1), null, {}); ok(r.code === 'SANA_NOTOGRI', 'kelajak sana yo‘q');
r = await kunYoz(11, 1, 100, kun(-1), null, { toxtash_soat: '30' }); ok(r.code === 'SOAT_NOTOGRI', 'soat 0..24');
r = await kunYoz(11, 1, 200, bugun, null, {}); ok(r.code === 'OBYEKT_BEGONA', 'boshqa kompaniya obyekti');
r = await kunYoz(11, 1, 101, bugun, null, {}); ok(r.code === 'DOIRA_YOQ', 'obyekt doirasi');
for (const a of [13, 14, 15]) await rad(kunYoz(a, 1, 100, kun(-2), null, {}), /PERMISSION_DENIED: fakt.write/, `actor ${a} yoza olmaydi (fakt.write yo‘q)`);
await rad(kunYoz(21, 1, 100, kun(-2), null, {}), /AZO_EMAS/, 'a’zo bo‘lmagan');

// ── Import: serverdagi kun ustiga yozilmaydi ──
r = await rpc('t2_aosr_jurnal_import_v1', 11, 1, op(), 100, J([
  { sana: bugun, ob_havo: 'Eski brauzer', tasdiq: false }, { sana: kun(-3), ob_havo: 'Yomg‘ir', toxtash_soat: 4, tasdiq: true },
  { sana: kun(5), ob_havo: 'kelajak' }, { sana: 'xato' },
]));
ok(r.ok === true && r.yozildi.length === 1 && r.yozildi[0] === kun(-3) && r.bor[0] === bugun && r.otkazildi.length === 2, 'import: 1 yozildi, 1 bor, 2 o‘tkazildi');
let q = (await db.query(`select ob_havo, manba, tasdiq from t2_aosr_jurnal_kun where sana = $1`, [bugun])).rows[0];
ok(q.ob_havo === 'Ochiq' && q.manba === 'qolda', 'server yozuvi saqlandi');
q = (await db.query(`select ob_havo, manba, tasdiq from t2_aosr_jurnal_kun where sana = $1`, [kun(-3)])).rows[0];
ok(q.manba === 'import' && q.tasdiq === true, 'import belgisi va tasdiq saqlandi');
await rad(rpc('t2_aosr_jurnal_import_v1', 14, 1, op(), 100, J([{ sana: kun(-4) }])), /PERMISSION_DENIED/, 'kuzatuvchi import qila olmaydi');

// ── Maxsus jurnal yozuvi ──
const yoz = (actor, komp, obj, id, ver, tur, sana, qiym, bog = {}, o = op()) => rpc('t2_aosr_jurnal_yozuv_yoz_v1', actor, komp, o, obj, id, ver, tur, sana, J(qiym), J(bog));
r = await yoz(11, 1, 100, null, null, 'beton', kun(-1), { konstruksiya: 'Poydevor', hajm: 12.5 }, { qator_id: 11, akt_id: 501, lab_id: 601, kirim_id: 701, manba_kalit: 'fakt:501:11' });
ok(r.ok === true && r.versiya === 1, 'beton yozuvi bog‘lanishlar bilan');
const y1 = r.id;
r = await yoz(11, 1, 100, null, null, 'beton', kun(-1), { konstruksiya: 'x' }, { manba_kalit: 'fakt:501:11' });
ok(r.code === 'MANBA_BOR', 'bitta manbadan bitta faol yozuv');
for (const [bog, kod] of [[{ qator_id: 20 }, 'ISH_BEGONA'], [{ akt_id: 502 }, 'FAKT_BEGONA'], [{ akt_id: 503 }, 'FAKT_BEGONA'], [{ lab_id: 602 }, 'LAB_BEGONA'], [{ kirim_id: 702 }, 'KIRIM_BEGONA'], [{ kirim_id: 703 }, 'KIRIM_BEGONA']]) {
  r = await yoz(11, 1, 100, null, null, 'payvand', kun(-1), { element: 'x' }, bog); ok(r.code === kod, `begona bog‘lanish: ${kod}`);
}
r = await yoz(11, 1, 100, null, null, 'kirish', kun(-1), { a: 'b' }); ok(r.code === 'TUR_NOTOGRI', 'noma’lum tur');
r = await yoz(11, 1, 100, null, null, 'beton', kun(-1), {}); ok(r.code === 'QIYMAT_NOTOGRI', 'bo‘sh yozuv yo‘q');
r = await yoz(11, 1, 100, null, null, 'beton', kun(-1), { a: { ichki: 1 } }); ok(r.code === 'QIYMAT_NOTOGRI', 'ichki obyekt yo‘q');
r = await yoz(11, 1, 100, y1, 9, 'beton', kun(-1), { konstruksiya: 'Poydevor' }); ok(r.code === 'VERSIYA_ESKI' && r.versiya === 1, 'eski versiya');
r = await yoz(11, 1, 100, y1, 1, 'beton', kun(-1), { konstruksiya: 'Poydevor Po-1', hajm: 12.5 }, { qator_id: 11 }); ok(r.ok === true && r.versiya === 2, 'tahrir');
r = await yoz(11, 1, 100, y1, 2, 'beton', kun(-1), { konstruksiya: 'Poydevor Po-1', hajm: 12.5 }, { qator_id: 11 }); ok(r.ok === true && r.ozgarmadi === true && r.versiya === 2, 'o‘zgarmasa versiya oshmaydi');
r = await yoz(11, 1, 100, null, null, 'antikor', kun(-1), { konstruksiya: 'Ustun' }, { qator_id: 12 }); ok(r.ok === true, 'eski versiya qatoriga bog‘lash mumkin (tarix)');
await rad(yoz(14, 1, 100, null, null, 'beton', kun(-1), { a: 'b' }), /PERMISSION_DENIED: fakt.write/, 'kuzatuvchi yozolmaydi');
await rad(yoz(13, 1, 100, null, null, 'beton', kun(-1), { a: 'b' }), /PERMISSION_DENIED: fakt.write/, 'usta yozolmaydi (rol kengaymagan)');

// ── O'qish ──
const ol = (actor, komp, f) => rpc('t2_aosr_jurnal_ol_v1', actor, komp, J(f));
r = await ol(14, 1, { obyekt_id: 100, dan: kun(-10), gacha: bugun, qator_ids: [12, 20] });
ok(r.ok === true && r.kunlar.length === 2 && r.yozuvlar.length === 2 && r.toliq === true, 'kuzatuvchi o‘qiydi');
ok(r.qatorlar['11'].razdel === 'Karkas (sintetik)' && r.qatorlar['11'].razdel_id === 10 && r.qatorlar['12'].razdel === null && !r.qatorlar['20'], 'razdel ota zanjiridan; begona qator qaytmaydi');
r = await ol(21, 2, { obyekt_id: 100, dan: kun(-10), gacha: bugun }); ok(r.code === 'OBYEKT_BEGONA', 'boshqa kompaniya o‘qiy olmaydi');
await rad(ol(21, 1, { obyekt_id: 100, dan: kun(-10), gacha: bugun }), /AZO_EMAS/, 'begona kompaniya nomidan o‘qib bo‘lmaydi');
await rad(ol(15, 1, { obyekt_id: 100, dan: kun(-10), gacha: bugun }), /PERMISSION_DENIED: fakt.read/, 'fakt.read yo‘q');
r = await ol(14, 1, { obyekt_id: 100, dan: kun(-500), gacha: bugun }); ok(r.code === 'DAVR_NOTOGRI', '400 kundan uzun davr yo‘q');

// ── Bekor ──
r = await rpc('t2_aosr_jurnal_yozuv_bekor_v1', 21, 2, op(), y1, 'x'); ok(r.code === 'YOZUV_TOPILMADI', 'boshqa kompaniya bekor qila olmaydi');
r = await rpc('t2_aosr_jurnal_yozuv_bekor_v1', 11, 1, op(), y1, ' '); ok(r.code === 'SABAB_KERAK', 'sabab shart');
r = await rpc('t2_aosr_jurnal_yozuv_bekor_v1', 11, 1, op(), y1, 'xato yozilgan'); ok(r.ok === true, 'bekor qilindi (o‘chirilmaydi)');
r = await ol(14, 1, { obyekt_id: 100, dan: kun(-10), gacha: bugun }); ok(r.yozuvlar.length === 1, 'bekor yozuv ko‘rinmaydi');
ok((await db.query(`select count(*)::int c from t2_aosr_jurnal_yozuv`)).rows[0].c === 2, 'qator bazada qoladi');
r = await yoz(11, 1, 100, null, null, 'beton', kun(-1), { konstruksiya: 'yangi' }, { manba_kalit: 'fakt:501:11' }); ok(r.ok === true, 'bekor qilingach manbadan qayta yozish mumkin');
ok((await db.query(`select count(*)::int c from audit`)).rows[0].c >= 6, 'audit izi');

// ── Acceptance va rollback ──
const acc = (await db.query(acceptance)).rows;
ok(acc.length === 5 && acc.every((x) => x.ok === true), 'acceptance: ' + J(acc.filter((x) => x.ok !== true)));
await db.exec(rollback);
ok((await db.query(`select to_regclass('public.t2_aosr_jurnal_kun') is null a, to_regprocedure('public.t2_aosr_jurnal_ol_v1(bigint,bigint,jsonb)') is null b`)).rows[0].a === true, 'rollback');
await db.exec(sql);
ok(true, 'qayta qo‘llash');
console.log(`OK: ${checks} tekshiruv`);
