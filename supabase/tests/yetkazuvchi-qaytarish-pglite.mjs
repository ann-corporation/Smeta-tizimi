// QAYTARISH: rad etilgan partiyani yetkazuvchiga qaytarish, omborchi kirimining so'rovga tushishi, yetkazish kechikishi (pglite, FAQAT sintetik ma'lumot).
// HAQIQIY: 20270212009300, 20270303131000, 20270303132000 to'liq; markaziy ombor tuzatishi, so'rovni qaytarish, kirish nazorati yozish/yopish/ro'yxat va rad
// qo'riqchisi migratsiyalardan. FIKSTURA: zayavka-xarid-fikstura.mjs; yuk jadvallari — kechikish o'qiydigan ustunlar.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif, jadvalDDL } from './lib/migratsiya-yuklash.mjs';
import { xaridFikstura, tanasi } from './zayavka-xarid-fikstura.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const STORNO = '../migrations/20270303131000_t2_zayavka_xarid_storno_v1';
const MIG = '../migrations/20270303132000_t2_yetkazuvchi_qaytarish_v1';
const q1 = async (s, p = []) => (await db.query(s, p)).rows[0];
const r = async (s, p = []) => (await q1(`select ${s} r`, p)).r;
let opn = 0;
const op = () => `00000000-0000-4000-8000-${String(++opn).padStart(12, '0')}`;
const xato = async (s, p, re) => { await db.exec('savepoint x'); await assert.rejects(db.query(s, p), re); await db.exec('rollback to savepoint x'); };
const num = v => (v == null ? v : Number(v));

// 10 prorab (hujjat yozadi), 11 ta'minotchi, 12 omborchi, 13 buxgalter, 14 usta, 21 — begona kompaniya 2.
const RUX = {
  10: [1, ['procurement.write', 'procurement.read', 'warehouse.receive', 'warehouse.read', 'document.write', 'document.read', 'fakt.write']],
  11: [1, ['procurement.approve', 'procurement.write', 'procurement.read']],
  12: [1, ['warehouse.receive', 'warehouse.read', 'warehouse.write']],
  13: [1, ['accounting.write', 'accounting.read']],
  14: [1, ['self.work.write']],
  15: [1, ['document.write', 'document.read']], // yurist, ekspert, loyihachi
  16: [1, ['document.write', 'quality.inspect']], // laborant
  17: [1, ['document.read', 'quality.read', 'quality.inspect', 'quality.decide']], // inspektor, sifat: document.write yo'q
  21: [2, ['warehouse.receive', 'warehouse.write', 'document.write', 'document.read', 'fakt.write']],
};

try {
  await xaridFikstura(db, RUX);
  // Markaziy ombor (c11) va nazorat funksiyalari — migratsiyalardan.
  await db.exec(`create table public.t2_sklad_mustaqil (id bigint primary key, kompaniya_id bigint not null, nomi text, holat text not null default 'faol');
    create table public.t2_sklad_bog (sklad_id bigint, obyekt_id bigint, holat text default 'faol');
    create table public.t2_material_alias (id bigserial primary key, kompaniya_id bigint, alias_nom text not null, kanonik_nom_key text not null, holat text not null default 'faol');
    create table public.t2_document_registry (id bigint primary key, kompaniya_id bigint, original_filename text, canonical_storage_status text);
    create table public.t2_kompaniya_command_log (operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
    alter table public.t2_foydalanuvchi add column ism text;
    alter table public.t2_sklad_harakat add column kategoriya text, add column zayavka_oldingi_holat text, add column c11_operation_id uuid, add column c11_request_hash text,
      add column c11_manba_turi text, add column c11_sf_tasdiq text, add column c11_hedef_obyekt_id bigint;`);
  for (const [n, a] of [['t2_ombor_birlik_v1', 1], ['t2_ombor_kalit_v1', 1], ['t2_ombor_guruh_kaliti_v1', 2], ['t2_ombor_kirim_manba_v1', 0], ['t2_ombor_qoldiq_manba_v1', 0], ['t2_ombor_guruh_qoldiq_v1', 4], ['t2_ombor_kirish_v1', 4],
    ['t2_ombor_tuzat_v1', 7], ['t2_ombor_zayavka_qaytar_v1', 5], ['t2_sklad_kirish_nazorat_yoz_v1', 9], ['t2_sklad_kirish_nazorat_yop_v1', 6], ['t2_sklad_kirish_nazorat_royxat_v1', 3],
    ['_t2_sklad_kirish_rad_qorovul', 0], ['t2_outbox_yoz', 11], ['_t2_bildirishnoma_guruhlar_v1', 0]]) await db.exec(songiTarif(n, a, { gacha: '20270303131000' }).sql);
  await db.exec(`create constraint trigger t2_sklad_kirish_rad_qorovul after insert on public.t2_sklad_harakat deferrable initially deferred for each row execute function public._t2_sklad_kirish_rad_qorovul();`);
  // Outbox — haqiqiy DDL; yuk jadvallari — kerakli ustunlar.
  for (const n of ['t2_outbox', 't2_outbox_mavzu_ruxsat']) for (const d of jadvalDDL(n)) await db.exec(d.sql);
  await db.exec(`create table public.t2_yb_yuk (id bigint primary key, kompaniya_id bigint, nom text, holat text, b_obyekt_id bigint, sana_gacha date, kerak_vaqt timestamptz);
    create table public.t2_yb_tashuvchi (id bigint primary key, foydalanuvchi_id bigint, kompaniya_id bigint, tur text);
    create table public.t2_yb_bron (id bigint primary key, yuk_id bigint, tashuvchi_id bigint, holat text);`);
  // O'quvchilar (9-bo'lim yamasi): ta'riflari migratsiyalardan; bu yerda bajariladiganlari — partiya izi va MJSH ro'yxati, qolganining matni tekshiriladi.
  for (const d of jadvalDDL('t2_ombor_narx_keyin')) await db.exec(d.sql);
  await db.exec('set local check_function_bodies = off');
  await db.exec(`create table public.t2_sklad_kochirish (id bigint, kompaniya_id bigint, holat text); create table public.t2_sklad_kochirish_harakat (kochirish_id bigint, obyekt_id bigint, nomi text, birligi text, miqdor numeric, tomon text);
    create function public._t2_pul_nazorat_obyekt_v1(bigint) returns bigint[] language sql stable as $f$ select array_agg(id) from public.t2_obyekt where kompaniya_id = $1 $f$`);
  for (const [n, a] of [['t2_sklad_navbatim_v1', 2], ['t2_sklad_mjsh_holat_v1', 3], ['_t2_pul_material_v1', 1], ['t2_sklad_partiya_izi_v1', 4], ['t2_pul_narx_tarixi_v1', 2], ['_t2_narx_nazorat_kirim_v1', 2], ['_t2_nashr_manba_holat_v2', 2], ['_t2_pul_yaxlit_v1', 1],
    ['_t2_pul_farq_v1', 2], ['_t2_sklad_summa_v1', 2], ['t2_resurs_nom_kalit', 1], ['t2_resurs_birlik_kalit', 1], ['_t2_bux_mat_kalit', 1], ['_t2_sklad_obyekt_zaxira_v1', 1], ['t2_pul_qotgan_v1', 2], ['_t2_bux_m29_hisobla', 4]])
    await db.exec(songiTarif(n, a, { gacha: '20270303131000' }).sql);
  await db.exec(await tanasi(STORNO + '.sql'));
  const oldinFn = (await db.query(`select p.oid::regprocedure::text n, md5(p.prosrc) h from pg_proc p where pronamespace='public'::regnamespace order by 1`)).rows;
  const kdef = async () => (await q1(`select pg_get_viewdef('public.t2_korzinka'::regclass) d`)).d; const kOldin = await kdef();
  await db.exec(await tanasi(MIG + '.sql'));
  await db.exec(await tanasi(MIG + '.acceptance.sql'));
  const keyinFn = new Map((await db.query(`select p.oid::regprocedure::text n, md5(p.prosrc) h from pg_proc p where pronamespace='public'::regnamespace`)).rows.map(x => [x.n, x.h]));
  const RAD = /^(_t2_bildirishnoma_guruhlar_v1|t2_sklad_kirish_nazorat_yo[zp]_v1|t2_sklad_navbatim_v1|t2_sklad_mjsh_holat_v1|_t2_pul_material_v1|t2_sklad_partiya_izi_v1|t2_pul_narx_tarixi_v1|_t2_narx_nazorat_kirim_v1|_t2_nashr_manba_holat_v2|t2_ombor_zayavka_qaytar_v1|t2_zayavka_xarid_storno_v1|_t2_sklad_obyekt_zaxira_v1|t2_pul_qotgan_v1|_t2_bux_m29_hisobla)\(/;
  for (const f of oldinFn) if (!RAD.test(f.n)) assert.equal(keyinFn.get(f.n), f.h, `mavjud funksiya o'zgarmagan: ${f.n}`);
  await db.exec(await tanasi(MIG + '.sql'));   // qayta qo'llash xavfsiz

  await db.exec(`insert into public.t2_kompaniya values (1,'Quruvchi'),(2,'Begona'),(3,'Yetkazuvchi MChJ');
    insert into public.t2_obyekt (id, kompaniya_id, nom) values (100,1,'Maktab'),(200,2,'Begona obyekt'); insert into public.t2_sklad_mustaqil values (9,1,'Markaziy ombor','faol'),(10,2,'Begona ombor','faol');
    insert into public.t2_sklad_mjsh values (1); insert into public.t2_shartnoma (id) values (1); insert into public.t2_tomon_aloqa values (1);`);

  const sorov = async (nomi, miqdor, birlik = 't') => {
    const s = await r(`public.t2_zayavka_sorov_v1(10,1,100,$1,$2,$3,null,null,$4)`, [nomi, miqdor, birlik, op()]);
    assert.equal((await r(`public.t2_zayavka_tasdiq_v1(11,1,$1,'tasdiq',null,$2)`, [s.id, op()])).ok, true); return Number(s.id); };
  const oldim = async (zid, miqdor, narx = 1000) => Number((await r(`public.t2_zayavka_xarid_oldim_v1(11,1,$1,$2,$3,null,'Bozor',null,null,null,$4)`, [zid, miqdor, narx, op()])).xarid_id);
  const keldi = async (xid, miqdor) => { const k = await r(`public.t2_zayavka_xarid_keldi_v1(12,1,$1,$2,null,$3)`, [xid, miqdor, op()]); assert.equal(k.ok, true); return Number(k.harakat_id); };
  const nazorat = async (hid, rad, natija = 'rad') => { const n = await r(`public.t2_sklad_kirish_nazorat_yoz_v1(10,1,100,$1,null,null,null,$2,$3)`,
    [hid, JSON.stringify({ natija, izoh: 'Namlangan', rad_miqdor: rad == null ? undefined : String(rad), yetkazuvchi_hujjat: 'ТТН 15', sertifikat_raqam: 'S-1' }), op()]); assert.equal(n.ok, true, JSON.stringify(n)); return Number(n.id); };
  const qaytar = (nid, m = {}, o = op(), a = 10, k = 1) => r(`public.t2_yetkazuvchiga_qaytar_v1($1,$2,$3,$4,$5)`, [a, k, nid, JSON.stringify(m), o]);
  const qoldiq = async nomi => num((await q1(`select qoldiq from public.t2_sklad_qoldiq where obyekt_id=100 and nomi=$1`, [nomi]))?.qoldiq);
  const xarid = async id => { const x = await q1(`select * from public.t2_zayavka_xarid where id=$1`, [id]); return [x.holat, num(x.miqdor), num(x.keldi_miqdor), num(x.qaytarilgan), x.tolov_holat]; };
  const zay = async id => { const z = await q1(`select status, delivered_qty d from public.t2_erp_taminot where id=$1`, [id]); return [z.status, num(z.d)]; };
  const storno = xid => r(`public.t2_zayavka_xarid_storno_v1(12,1,$1,'Boshqa mol kelgan',$2)`, [xid, op()]);
  const izi = async nomi => num((await q1(`select coalesce(sum(case operatsiya when 'prixod' then obyomi else -obyomi end),0) s from public.t2_sklad_harakat where obyekt_id=100 and holat='faol' and nomi=$1`, [nomi])).s);

  // ── 1. Qisman: 10 keldi, 3 rad. Qoldiq, jurnal, xarid, so'rov va hujjat bir xil gapiradi.
  const z1 = await sorov('Sement', 10); const x1 = await oldim(z1, 10); const h1 = await keldi(x1, 10); const n1 = await nazorat(h1, 3);
  assert.deepEqual(await zay(z1), ['delivered', 10]);
  const o1 = op(); let j = await qaytar(n1, { talab: 'almashtirish', topshirdi_fio: 'Omborchi O.' }, o1);
  assert.equal(j.ok, true, JSON.stringify(j)); assert.deepEqual([num(j.miqdor), num(j.qolgan), j.raqam, j.zayavka_holat, j.tolangan], [3, 7, 1, 'partially_delivered', false]);
  assert.equal(await qoldiq('Sement'), 7); assert.equal(await izi('Sement'), 7, 'qoldiq = harakatlar yig\'indisi');
  assert.equal((await q1(`select count(*)::int n from public.t2_sklad_harakat where operatsiya='rasxod'`)).n, 0, 'sarf yozilmaydi');
  assert.deepEqual(await xarid(x1), ['keldi', 7, 7, 3, 'tolanmagan']); assert.deepEqual(await zay(z1), ['partially_delivered', 7]);
  const h1b = Number((await q1(`select sklad_harakat_id h from public.t2_zayavka_xarid where id=$1`, [x1])).h); assert.notEqual(h1b, h1);
  const yangi = await q1(`select * from public.t2_sklad_harakat where id=$1`, [h1b]); assert.deepEqual([num(yangi.obyomi), num(yangi.narx), yangi.manba, Number(yangi.c11_taminot_id), yangi.holat], [7, 1000, 'zayavka_xarid', z1, 'faol']);
  j = await qaytar(n1, { talab: 'almashtirish', topshirdi_fio: 'Omborchi O.' }, o1); assert.deepEqual([j.ok, j.takror, j.raqam], [true, true, 1]);
  assert.equal((await qaytar(n1, { talab: 'pul' }, o1)).code, 'OPERATION_ID_CONFLICT'); assert.equal((await qaytar(n1)).code, 'DALOLATNOMA_BOR'); assert.equal(await qoldiq('Sement'), 7);
  // Nazorat jurnali: asl yozuv «qaytarildi», qolgani «izohli»; karantin bo'sh.
  j = await r(`public.t2_sklad_kirish_nazorat_royxat_v1(10,1,100)`); assert.deepEqual(j.yozuvlar.map(t => [num(t.miqdor), t.natija, t.holat]), [[10, 'rad', 'qaytarildi'], [7, 'izohli', 'faol']]); assert.deepEqual(j.karantin, []);
  assert.equal(j.yozuvlar[1].sertifikat_raqam, 'S-1');
  j = await r(`public.t2_yetkazuvchi_qaytarish_royxat_v1(10,1,100)`); assert.equal(j.qaytarishlar.length, 1); const d1 = j.qaytarishlar[0];
  assert.deepEqual([d1.raqam, d1.nomi, num(d1.kirim_miqdor), num(d1.miqdor), d1.yetkazuvchi, d1.yuk_xati, d1.sabab, d1.talab, Number(d1.nazorat_id), 'narx' in d1], [1, 'Sement', 10, 3, 'Bozor', 'ТТН 15', 'Namlangan', 'almashtirish', n1, false]);
  // O'rniga 3 t yana olish mumkin va so'rov yopiladi.
  const x1b = await oldim(z1, 3); await keldi(x1b, 3); assert.deepEqual(await zay(z1), ['delivered', 10]); assert.equal(await qoldiq('Sement'), 10);
  // Storno: qaytarish dalolatnomasi tayangan xarid kirimi qaytarilmaydi, qo'shnisi qaytadi va so'rov omborda qolganini sanaydi.
  assert.equal((await storno(x1)).code, 'QAYTARISH_BOR'); assert.equal((await storno(x1b)).ok, true); assert.deepEqual(await zay(z1), ['partially_delivered', 7]); assert.equal(await qoldiq('Sement'), 7);
  // Zanjir: qaytarilgan kirim sababi bilan ko'rinadi.
  j = (await r(`public.t2_zayavka_zanjir_v1(10,1,$1,null)`, [z1])).zanjirlar[0].xaridlar.find(t => Number(t.id) === x1); assert.deepEqual(j.kirimlar.map(t => [num(t.miqdor), t.bekor, t.sabab]), [[10, true, 'Yetkazuvchiga qaytarildi: ВП-1'], [7, false, null]]);

  // ── 2. To'liq, to'langan xarid: xarid «bekor», to'lov belgisi va to'langan miqdor o'zgarmaydi, dalolatnomada «to'langan».
  const z2 = await sorov('Bo\'yoq', 4, 'kg'); const x2 = await oldim(z2, 4); const h2 = await keldi(x2, 4); assert.equal((await r(`public.t2_zayavka_xarid_tolandi_v1(13,1,$1,null,$2)`, [x2, op()])).ok, true);
  const n2 = await nazorat(h2, 4); j = await qaytar(n2, { talab: 'pul' }); assert.deepEqual([j.ok, num(j.qolgan), j.tolangan, j.raqam, j.zayavka_holat], [true, 0, true, 2, 'ordered']);
  assert.deepEqual(await xarid(x2), ['bekor', 4, 4, 4, 'tolandi']); assert.equal(await qoldiq('Bo\'yoq'), 0); assert.deepEqual(await zay(z2), ['ordered', 0]);
  assert.equal(num((await r(`public.t2_zayavka_tolangan_v1(13,1)`)).xaridlar.find(t => Number(t.id) === x2).miqdor), 4);
  assert.equal((await r(`public.t2_zayavka_xarid_oldim_v1(11,1,$1,4,null,null,'Boshqa',null,null,null,$2)`, [z2, op()])).ok, true, 'bekor xarid so\'rovni band qilmaydi');
  // Qisman, to'langan: to'langan miqdor turadi; belgi qaytarilsa — omborda qolgani to'lovga chiqadi.
  const z3 = await sorov('Kley', 5, 'kg'); const x3 = await oldim(z3, 5); const h3 = await keldi(x3, 5); await r(`public.t2_zayavka_xarid_tolandi_v1(13,1,$1,null,$2)`, [x3, op()]);
  assert.equal((await qaytar(await nazorat(h3, 2))).ok, true); assert.deepEqual(await xarid(x3), ['keldi', 3, 5, 2, 'tolandi']);
  assert.equal((await r(`public.t2_zayavka_xarid_tolov_bekor_v1(13,1,$1,'Pul qaytdi',$2)`, [x3, op()])).ok, true); assert.deepEqual(await xarid(x3), ['keldi', 3, 3, 2, 'tolanmagan']);

  // ── 3. Ortiq va kam kelgan xaridlar: miqdor cheklovlari buzilmaydi
  const z4 = await sorov('Mix', 8, 'kg'); const x4 = await oldim(z4, 8); const h4 = await keldi(x4, 10); assert.equal((await qaytar(await nazorat(h4, 9))).ok, true); assert.deepEqual(await xarid(x4), ['keldi', 1, 1, 9, 'tolanmagan']); assert.deepEqual(await zay(z4), ['partially_delivered', 1]);
  const z5 = await sorov('Sim', 10, 'kg'); const x5 = await oldim(z5, 10); const h5 = await keldi(x5, 8); assert.equal((await qaytar(await nazorat(h5, 1))).ok, true); assert.deepEqual(await xarid(x5), ['keldi', 9, 7, 1, 'tolanmagan']); assert.deepEqual(await zay(z5), ['partially_delivered', 7]);

  // ── 4. Xaridsiz obyekt kirimi va korzinka qo'riqchisi; avval faqat belgi qo'yilgan eski yozuv
  const toqri = async (nomi, m, post = 'Karyer') => Number((await r(`public.t2_skladga_yozish(1,'prixod',100,'mat',current_date,$1,'m3',$2,$3,null,'qabul',null,$4,'web','actor:12')`, [nomi, m, post, op()])).harakat_id);
  const h6 = await toqri('Qum', 6); const n6 = await nazorat(h6, 6); assert.equal((await r(`public.t2_sklad_kirish_nazorat_yop_v1(10,1,$1,'qaytarildi','Eski belgi',$2)`, [n6, op()])).ok, true);
  assert.equal(await qoldiq('Qum'), 6, 'eski belgi qoldiqni kamaytirmaydi (topilgan xato)'); j = await qaytar(n6); assert.equal(j.ok, true); assert.equal(await qoldiq('Qum'), 0); assert.equal(j.tolangan, null, 'xaridsiz — noma\'lum');
  assert.match((await q1(`select yopish_sabab s from public.t2_sklad_kirish_nazorat where id=$1`, [n6])).s, /^Eski belgi \| Yetkazuvchiga qaytarildi: ВП-\d+$/);
  for (const h of [h1, h6]) { assert.equal((await q1(`select count(*)::int n from public.t2_korzinka where jadval='t2_sklad_harakat' and id=$1`, [h])).n, 0);
    await xato(`select public.t2_korzinkadan_tiklash('t2_sklad_harakat',$1)`, [h], /KIRIM_QAYTARILGAN/); await xato(`select public.t2_butunlay_ochirish('t2_sklad_harakat',$1)`, [h], /KIRIM_QAYTARILGAN|foreign key/); }
  const hk = await toqri('Shag\'al', 2); await r(`public.t2_korzinkaga_tashlash('t2_sklad_harakat',$1)`, [hk]); assert.equal((await r(`public.t2_korzinkadan_tiklash('t2_sklad_harakat',$1)`, [hk])).ok, true, 'oddiy kirim korzinkasi o\'zgarmagan');

  // ── 5. Rad etishlar: hech narsa o'zgarmaydi
  const h7 = await toqri('G\'isht', 100); const n7 = await nazorat(h7, 10);
  const muhr = async () => JSON.stringify((await db.query(`select (select jsonb_agg(to_jsonb(h) order by id) from public.t2_sklad_harakat h) a, (select jsonb_agg(to_jsonb(q) order by id) from public.t2_sklad_qoldiq q) b,
    (select jsonb_agg(to_jsonb(n) order by id) from public.t2_sklad_kirish_nazorat n) c, (select count(*) from public.t2_yetkazuvchi_qaytarish) d`)).rows);
  const rad = async (kod, sql, tikla, m = {}) => { await db.exec('savepoint r'); if (sql) await db.exec(sql); const a = await muhr(); assert.equal((await qaytar(n7, m)).code, kod); assert.equal(await muhr(), a, kod); await db.exec('rollback to savepoint r'); };
  await rad('DAVR_YOPIQ', `insert into public.t2_bux_davr (kompaniya_id, oy, holat) values (1, date_trunc('month', current_date)::date, 'yopiq')`);
  await rad('QOLDIQ_YETMAYDI', `update public.t2_sklad_qoldiq set qoldiq = 9 where nomi = 'G''isht'`);
  await rad('OMBORDAN_BERILGAN', `update public.t2_sklad_harakat set c11_juft_id = ${h6} where id = ${h7}`);
  await rad('KIRIM_BEKOR', `update public.t2_sklad_harakat set holat = 'bekor' where id = ${h7}`);
  await rad('HOLAT', `update public.t2_sklad_kirish_nazorat set holat = 'bekor' where id = ${n7}`);
  await rad('YETKAZUVCHI_KERAK', `update public.t2_sklad_harakat set postavshik = null where id = ${h7}`);
  await rad('SANA_NOTOGRI', null, null, { sana: '2030-01-01' }); await rad('FORMAT', null, null, { sana: 'ertaga' }); await rad('TALAB', null, null, { talab: 'x' });
  assert.equal((await qaytar(await nazorat(hk, null, 'qabul'))).code, 'RAD_EMAS'); assert.equal((await qaytar(999999)).code, 'TOPILMADI');
  await xato(`select public.t2_yetkazuvchiga_qaytar_v1(12,1,$1,'{}',$2)`, [n7, op()], /PERMISSION_DENIED/); await xato(`select public.t2_yetkazuvchiga_qaytar_v1(15,1,$1,'{}',$2)`, [n7, op()], /PERMISSION_DENIED: kirish_nazorati/);
  assert.equal((await qaytar(999999, {}, op(), 16)).code, 'TOPILMADI', 'sifat tekshiruvchi o\'tadi'); await xato(`select public.t2_yetkazuvchiga_qaytar_v1(21,1,$1,'{}',$2)`, [n7, op()], /AZO_EMAS/);
  assert.equal((await qaytar(n7, {}, op(), 21, 2)).code, 'TOPILMADI'); assert.equal((await r(`public.t2_yetkazuvchi_qaytarish_royxat_v1(21,2,100)`)).code, 'OBYEKT_BEGONA'); await xato(`select public.t2_yetkazuvchi_qaytarish_royxat_v1(14,1,100)`, [], /PERMISSION_DENIED/);
  assert.equal((await qaytar(n7, { yetkazuvchi: 'Zavod', yuk_xati: 'ТТН 77', yuk_xati_sana: '2026-01-05', sabab: 'Singan', sana: String((await q1(`select (now() at time zone 'Asia/Tashkent')::date::text d`)).d) })).ok, true); assert.equal(await qoldiq('G\'isht'), 90);
  assert.deepEqual((await q1(`select yetkazuvchi, yuk_xati, sabab, talab from public.t2_yetkazuvchi_qaytarish where nazorat_id=$1`, [n7])), { yetkazuvchi: 'Zavod', yuk_xati: 'ТТН 77', sabab: 'Singan', talab: 'kelishiladi' });

  // Sifat qarori egasi (document.write siz) rad etadi, qaytaradi va belgini yopadi; omborchi, yurist va begona rol qila olmaydi.
  const radYoz = (a, h, m = 2) => [`select public.t2_sklad_kirish_nazorat_yoz_v1($1,1,100,$2,null,null,null,$3,$4) j`, [a, h, JSON.stringify({ natija: 'rad', izoh: 'Yoriq', rad_miqdor: String(m) }), op()]];
  const h17 = await toqri('Panel', 20); for (const a of [12, 14, 13]) await xato(...radYoz(a, h17), /PERMISSION_DENIED/);
  const n17 = Number((await q1(...radYoz(17, h17))).j.id); assert.equal((await qaytar(n17, { sabab: 'Yoriq' }, op(), 17)).ok, true); assert.equal(await qoldiq('Panel'), 18);
  const h18 = await toqri('Oyna', 5); const n18 = Number((await q1(...radYoz(17, h18, 1))).j.id); await xato(`select public.t2_sklad_kirish_nazorat_yop_v1(12,1,$1,'bekor','Xato yozildi',$2)`, [n18, op()], /PERMISSION_DENIED/);
  assert.equal((await r(`public.t2_sklad_kirish_nazorat_yop_v1(17,1,$1,'bekor','Xato yozildi',$2)`, [n18, op()])).ok, true);
  // 20270303210800 (soha tekshiruvi) bu yamadan oldin ham, keyin ham kelishi mumkin: natija bir xil, orqaga qaytarish ham ishlaydi.
  await db.exec('savepoint soha'); await db.exec(`create function public._t2_yozuv_soha_talab_v1(p_kompaniya_id bigint, p_actor_id bigint, p_soha text) returns void language plpgsql as $f$ begin
    if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.inspect')) then raise exception 'PERMISSION_DENIED: %', p_soha using errcode = '42501'; end if; end $f$;`);
  const LANGAR = `perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');`, SOHA = LANGAR + ` perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'kirish_nazorati');`;
  const FN = ['public.t2_sklad_kirish_nazorat_yoz_v1(bigint,bigint,bigint,bigint,bigint,bigint,bigint,jsonb,uuid)', 'public.t2_sklad_kirish_nazorat_yop_v1(bigint,bigint,bigint,text,text,uuid)'];
  const defs = async () => Promise.all(FN.map(async f => (await q1(`select pg_get_functiondef($1::regprocedure) d`, [f])).d));
  const almash = async (a, b) => { for (const d of await defs()) { assert.equal(d.split(a).length, 2, 'langar aynan bir marta'); await db.exec(d.replace(a, () => b)); } };
  const yama = (await tanasi(MIG + '.sql')).match(/do \$yama\$[\s\S]*?end \$yama\$;/)[0], qayta = (await tanasi(MIG + '.rollback.sql')).match(/do \$yama\$[\s\S]*?end \$yama\$;/)[0];
  const sinov = async () => { await db.exec('savepoint s2'); const h = await toqri('Sinov', 9); assert.equal((await q1(...radYoz(17, h))).j.ok, true); await db.exec('rollback to savepoint s2'); const h2 = await toqri('Sinov', 9); await xato(...radYoz(15, h2), /PERMISSION_DENIED: kirish_nazorati/); await db.exec('rollback to savepoint s2'); };
  await almash(LANGAR, SOHA); const keyin = await defs(); await sinov();                                   // avval bu yama, keyin soha
  await db.exec(qayta); const faqatSoha = await defs(); assert.ok(faqatSoha.every(d => d.includes(SOHA) && !d.includes('quality.decide')));
  await db.exec(yama); await db.exec(yama); assert.deepEqual(await defs(), keyin, 'tartib ahamiyatsiz'); await sinov();
  await almash(SOHA, LANGAR); await db.exec(yama); await db.exec(qayta); assert.ok((await defs()).every(d => !d.includes('quality.decide') && !d.includes('soha_talab')));
  await db.exec('rollback to savepoint soha');

  // ── 6. Omborchi «Keldi»: kirim so'rovga tushadi (faqat omborchi ruxsati bilan)
  const kirim = async (nomi, m, birlik, izoh, manba = 'ombor_prixod_v1') => Number((await q1(`insert into public.t2_sklad_harakat (kompaniya_id, operatsiya, turi, sana, nomi, birligi, obyomi, postavshik, izoh, manba, holat, c11_sklad_id)
    values (1,'prixod','mat',current_date,$1,$2,$3,'Zavod',$4,$5,'faol',9) returning id`, [nomi, birlik, m, izoh, manba])).id);
  const omKeldi = (h, z, a = 12, k = 1, s = 9) => r(`public.t2_ombor_zayavka_keldi_v1($1,$2,$3,$4,$5)`, [a, k, s, h, z]);
  const z8 = await sorov('Armatura', 10, 'тонна'); const m1 = await kirim('Armatura', 4, 'tn', `Накладная № 7; заявка №${z8}`);
  j = await omKeldi(m1, z8); assert.deepEqual([j.ok, j.status, num(j.delivered_qty)], [true, 'partially_delivered', 4]); j = await omKeldi(m1, z8); assert.deepEqual([j.takror, num(j.delivered_qty)], [true, 4], 'bir kirim bir marta');
  const m2 = await kirim('Armatura', 9, 'т', `заявка №${z8}`); j = await omKeldi(m2, z8); assert.deepEqual([j.status, num(j.delivered_qty)], ['delivered', 10], 'so\'ralgandan oshmaydi');
  const z9 = await sorov('Sement', 5, 't'); assert.equal((await omKeldi(await kirim('Sement', 5, 'qop', `заявка №${z9}`), z9)).code, 'BIRLIK_FARQ'); assert.deepEqual(await zay(z9), ['approved', 0]);
  assert.equal((await omKeldi(await kirim('Sement', 5, 't', `заявка №${z9}1`), z9)).code, 'ZAYAVKA_BOGLANMAGAN'); assert.equal((await omKeldi(h7, z9)).code, 'KIRIM_TOPILMADI'); assert.equal((await omKeldi(m1, 999999)).code, 'ZAYAVKA_TOPILMADI');
  assert.equal((await omKeldi(m1, z8, 21, 2, 10)).code, 'ZAYAVKA_TOPILMADI'); await xato(`select public.t2_ombor_zayavka_keldi_v1(14,1,9,$1,$2)`, [m1, z8], /PERMISSION_DENIED/); assert.equal((await omKeldi(m1, z8, 12, 1, 10)).code, 'WAREHOUSE_SCOPE_MISMATCH');

  // ── 7. Markaziy ombordan qaytarish: teskari yozuv + qolgani, so'rov qayta ochiladi
  const mq = async () => num(await r(`public.t2_ombor_guruh_qoldiq_v1(1,9,'Armatura','т')`)); assert.equal(await mq(), 13);
  const nm = await nazorat(m2, 9); j = await qaytar(nm, {}); assert.equal(j.ok, true, JSON.stringify(j)); assert.deepEqual([num(j.qolgan), j.zayavka_holat, Number(j.zayavka_id)], [0, 'partially_delivered', z8]); assert.equal(await mq(), 4); assert.deepEqual(await zay(z8), ['partially_delivered', 4]);
  const nm1 = await nazorat(m1, 1); j = await qaytar(nm1); assert.deepEqual([j.ok, num(j.qolgan)], [true, 3]); assert.equal(await mq(), 3); assert.deepEqual(await zay(z8), ['partially_delivered', 3]);
  assert.equal((await r(`public.t2_sklad_kirish_nazorat_royxat_v1(10,1,100)`)).karantin.length, 0);

  // Takror raqam: oldin shu operation_id bilan boshqa kirim tuzatilgan bo'lsa ombor o'zgarmaydi, demak dalolatnoma ham yozilmaydi.
  const z10 = await sorov('Truba', 10, 't'); const t1 = await kirim('Truba', 10, 't', `заявка №${z10}`); await db.query(`update public.t2_sklad_harakat set narx = 1500 where id=$1`, [t1]);
  assert.equal(num((await omKeldi(t1, z10)).delivered_qty), 10); const eskiOp = op(); const t0 = await kirim('Boshqa mol', 5, 't', 'Накладная');
  assert.equal((await r(`public.t2_ombor_tuzat_v1(12,1,9,$1,'{"miqdor":4}','Xato yozilgan',$2)`, [t0, eskiOp])).ok, true);
  const nt = await nazorat(t1, 3); const mt = await muhr(); assert.equal((await qaytar(nt, {}, eskiOp)).code, 'OPERATION_ID_CONFLICT'); assert.equal(await muhr(), mt, 'hech narsa yozilmadi');
  // Qisman qaytarish: qolgan qator o'sha narxda va so'rovga ikkinchi marta qo'shilmaydi (omborda 7, so'rovda ham 7, 14 emas).
  j = await qaytar(nt); assert.deepEqual([j.ok, num(j.qolgan)], [true, 7]); assert.deepEqual(await zay(z10), ['partially_delivered', 7]);
  const t2 = await q1(`select id, narx, obyomi from public.t2_sklad_harakat where kompaniya_id=1 and operatsiya='prixod' and c11_juft_id=$1`, [t1]); assert.deepEqual([num(t2.narx), num(t2.obyomi)], [1500, 7]);
  for (let i = 0; i < 2; i++) { j = await omKeldi(Number(t2.id), z10); assert.deepEqual([j.ok, j.takror, num(j.delivered_qty)], [true, true, 7]); }
  const t3 = await kirim('Truba', 2, 't', `заявка №${z10}`); assert.equal(num((await omKeldi(t3, z10)).delivered_qty), 9, 'yangi kirim qo\'shiladi');
  // Asli hali so'rovga tushmagan kirim tuzatilsa, yangi qatori to'liq sanaladi.
  const z11 = await sorov('Kran', 10, 't'); const t4 = await kirim('Kran', 10, 't', `заявка №${z11}`); const tz = await r(`public.t2_ombor_tuzat_v1(12,1,9,$1,'{"miqdor":6}','Sanab chiqildi',$2)`, [t4, op()]);
  assert.equal(num((await omKeldi(Number(tz.yangi_id), z11)).delivered_qty), 6);

  // ── 7b. Buyurtma bo'yicha kelgan mol: qabul qilingan miqdor qaytarilganiga kamayadi (yetkazuvchi qarzi shundan), narx o'zgarmaydi
  const majburiy = async (jadval) => (await db.query(`select column_name c from information_schema.columns where table_name=$1 and is_nullable='NO' and column_default is null and is_identity='NO'`, [jadval])).rows.map(t => t.c);
  const qosh = async (jadval, q) => { for (const c of await majburiy(jadval)) assert.ok(c in q, `${jadval}.${c}`); const k = Object.keys(q);
    return Number((await q1(`insert into public.${jadval} (${k.join(',')}) values (${k.map((_, i) => '$' + (i + 1)).join(',')}) returning id`, Object.values(q))).id); };
  const by = await qosh('t2_buyurtma', { kompaniya_id: 1, ijrochi_kompaniya_id: 3, aloqa_id: 1, obyekt_id: 100, tur: 'material', yaratdi_actor_id: 10, operation_id: op(), holat: 'qabul_qilindi_yakuniy' });
  const bq = await qosh('t2_buyurtma_qator', { buyurtma_id: by, kompaniya_id: 1, qator_no: 1, nom: 'Plita', birlik: 'dona', miqdor: 10, narx: 2000, qabul_miqdor: 10, qabul_holat: 'butun' });
  const hb = await toqri('Plita', 10, 'Zavod'); await db.query(`update public.t2_sklad_harakat set buyurtma_id=$2, buyurtma_qator_id=$3, narx=2000 where id=$1`, [hb, by, bq]);
  const bQator = async () => { const x = await q1(`select * from public.t2_buyurtma_qator where id=$1`, [bq]); return [num(x.qabul_miqdor), x.qabul_holat, num(x.miqdor), num(x.narx)]; };
  j = await qaytar(await nazorat(hb, 4)); assert.equal(j.ok, true, JSON.stringify(j)); assert.deepEqual(await bQator(), [6, 'kam', 10, 2000]); assert.equal(await qoldiq('Plita'), 6);
  const hb2 = await q1(`select id, obyomi, narx from public.t2_sklad_harakat where buyurtma_qator_id=$1 and holat='faol'`, [bq]); assert.deepEqual([num(hb2.obyomi), num(hb2.narx)], [6, 2000]);
  const nb = await q1(`select id from public.t2_sklad_kirish_nazorat where sklad_harakat_id=$1 and holat='faol'`, [hb2.id]); assert.equal((await r(`public.t2_sklad_kirish_nazorat_yop_v1(10,1,$1,'bekor','Qayta tekshirildi',$2)`, [nb.id, op()])).ok, true);
  j = await qaytar(await nazorat(Number(hb2.id), 6)); assert.equal(j.ok, true); assert.deepEqual(await bQator(), [0, 'kam', 10, 2000]);
  await db.query('delete from public.t2_buyurtma_qator'); await db.query(`update public.t2_sklad_harakat set buyurtma_id=null, buyurtma_qator_id=null`); await db.query('delete from public.t2_buyurtma');

  // ── 7c. Kirim oyi buxgalteriyada yopilgan: qaytarish joriy oyga yoziladi, yopiq oy va asl kirim o'zgarmaydi (egasi qarori)
  await db.exec('savepoint yopiq');
  const oyOldin = String((await q1(`select (date_trunc('month', now() at time zone 'Asia/Tashkent') - interval '10 days')::date::text d`)).d), bugun = String((await q1(`select (now() at time zone 'Asia/Tashkent')::date::text d`)).d);
  await db.query(`insert into public.t2_bux_davr (kompaniya_id, oy, holat) values (1, date_trunc('month', $1::date)::date, 'yopiq')`, [oyOldin]);
  const eskiSana = (h) => db.query(`update public.t2_sklad_harakat set sana=$2 where id=$1`, [h, oyOldin]);
  const yopiqMuhr = async () => JSON.stringify((await db.query(`select id, operatsiya, sana, nomi, obyomi, narx, holat, izoh, buyurtma_qator_id from public.t2_sklad_harakat where date_trunc('month', sana) = date_trunc('month', $1::date) order by id`, [oyOldin])).rows)
    + JSON.stringify((await db.query(`select * from public.t2_qarz_asos where date_trunc('month', sana) = date_trunc('month', $1::date) order by id`, [oyOldin])).rows);
  const oyYig = async nomi => num((await q1(`select coalesce(sum(case operatsiya when 'prixod' then obyomi * narx end),0) s from public.t2_sklad_harakat where obyekt_id=100 and holat='faol' and nomi=$1 and sana=$2`, [nomi, bugun])).s);
  // Xarid orqali: 10 keldi (yopiq oy), 3 rad.
  const zy = await sorov('Yopiq mol', 10); const xy = await oldim(zy, 10); const hy = await keldi(xy, 10); await eskiSana(hy); const ny = await nazorat(hy, 3); let ym = await yopiqMuhr();
  assert.equal((await qaytar(ny, { sana: oyOldin })).code, 'DAVR_YOPIQ', 'yopiq oy sanasi bilan yozilmaydi');
  await db.exec('savepoint ikkala'); await db.query(`insert into public.t2_bux_davr (kompaniya_id, oy, holat) values (1, date_trunc('month', $1::date)::date, 'yopiq')`, [bugun]); j = await qaytar(ny); assert.deepEqual([j.code, j.oy], ['DAVR_YOPIQ', bugun.slice(0, 7)], 'joriy oy ham yopiq'); await db.exec('rollback to savepoint ikkala');
  const oy1 = op(); j = await qaytar(ny, { talab: 'pul' }, oy1); assert.equal(j.ok, true, JSON.stringify(j)); assert.deepEqual([num(j.miqdor), num(j.qolgan), j.zayavka_holat, j.asl_oy], [3, 7, 'partially_delivered', oyOldin.slice(0, 7)]);
  assert.equal(await yopiqMuhr(), ym, 'yopiq oyning hech bir yozuvi o\'zgarmadi'); assert.equal((await qaytar(ny, { talab: 'pul' }, oy1)).takror, true);
  assert.equal(await qoldiq('Yopiq mol'), 7); assert.equal(await izi('Yopiq mol'), 7); assert.equal(await oyYig('Yopiq mol'), -3000, 'joriy oy xarajati qaytarilganiga kamayadi');
  const my = await q1(`select * from public.t2_sklad_harakat where c11_juft_id=$1`, [hy]); assert.deepEqual([num(my.obyomi), my.operatsiya, my.holat, my.buyurtma_qator_id, Number(my.c11_taminot_id)], [-3, 'prixod', 'faol', null, zy]); assert.match(my.izoh, /Yetkazuvchiga qaytarildi: ВП-\d+\. Kirim #\d+, \d\d\.\d\d\.\d{4}/);
  assert.equal((await q1(`select count(*)::int n from public.t2_sklad_harakat where operatsiya='rasxod' and obyekt_id=100`)).n, 0, 'sarf emas');
  assert.deepEqual(await xarid(xy), ['keldi', 7, 7, 3, 'tolanmagan']); assert.deepEqual(await zay(zy), ['partially_delivered', 7]);
  assert.equal(Number((await q1(`select sklad_harakat_id h from public.t2_zayavka_xarid where id=$1`, [xy])).h), hy, 'xarid asl kirimda qoladi');
  j = (await r(`public.t2_zayavka_zanjir_v1(10,1,$1,null)`, [zy])).zanjirlar[0]; assert.deepEqual(j.xaridlar.find(t => Number(t.id) === xy).kirimlar.map(t => [num(t.miqdor), t.bekor]), [[10, false], [3, true]]); assert.equal(j.ombor_kirimlari, null);
  j = (await r(`public.t2_yetkazuvchi_qaytarish_royxat_v1(10,1,100)`)).qaytarishlar[0]; assert.deepEqual([j.joriy_yozuv, num(j.kirim_miqdor), num(j.miqdor), j.sana], [true, 10, 3, bugun]);
  // Himoya: asl kirim ham, minus yozuv ham bekor qilinmaydi, o'chirilmaydi, tuzatilmaydi; minus miqdor boshqa hech qayerga yozilmaydi.
  for (const h of [hy, Number(my.id)]) for (const u of [`update public.t2_sklad_harakat set holat='bekor' where id=$1`, `update public.t2_sklad_harakat set obyomi=1 where id=$1`, `delete from public.t2_sklad_harakat where id=$1`]) await xato(u, [h], /KIRIM_QAYTARILGAN|KIRIM_XARIDDAN/);
  await xato(`insert into public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, nomi, obyomi) values (1,100,'prixod',$1,-1)`, ['x'], /obyomi_check/); await xato(`insert into public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, nomi, obyomi, c11_juft_id) values (1,100,'rasxod',$1,-1,$2)`, ['x', hy], /obyomi_check/);
  // Nazorat: 7 tasi «izohli»; ikkinchi nuqson ham rad etilib qaytadi, qolganidan ortig'i — yo'q.
  const nq = Number((await q1(`select id from public.t2_sklad_kirish_nazorat where sklad_harakat_id=$1 and natija='izohli' and holat='faol'`, [hy])).id); assert.equal((await r(`public.t2_sklad_kirish_nazorat_yop_v1(10,1,$1,'bekor','Yana nuqson',$2)`, [nq, op()])).ok, true);
  assert.equal((await r(`public.t2_sklad_kirish_nazorat_yoz_v1(10,1,100,$1,null,null,null,'{"natija":"rad","izoh":"Yoriq","rad_miqdor":"8"}',$2)`, [hy, op()])).code, 'RAD_MIQDOR', '10 dan 3 qaytgan: 8 rad etib bo\'lmaydi');
  await db.exec(`update public.t2_bux_davr set holat='ochiq'`); // oy qayta ochilsa ham davomi joriy oyga yoziladi, aks holda miqdor ikki marta ayrilardi
  j = await qaytar(await nazorat(hy)); assert.deepEqual([j.ok, num(j.miqdor), num(j.qolgan), j.zayavka_holat], [true, 7, 0, 'ordered']); assert.equal(await qoldiq('Yopiq mol'), 0); assert.equal(await izi('Yopiq mol'), 0); assert.deepEqual(await zay(zy), ['ordered', 0]); assert.equal((await xarid(xy))[0], 'bekor');
  await db.exec(`update public.t2_bux_davr set holat='yopiq'`); assert.equal(await yopiqMuhr(), ym);
  // Buyurtma va yetkazuvchi qarzi: 9 dona, bittasi 333.33 (QQS bilan summa 2999.97). Minus qatorlar joriy oyda; hammasi qaytsa qarz aynan 0, tiyin qolmaydi.
  const by2 = await qosh('t2_buyurtma', { kompaniya_id: 1, ijrochi_kompaniya_id: 3, aloqa_id: 1, obyekt_id: 100, tur: 'material', yaratdi_actor_id: 10, operation_id: op(), holat: 'qabul_qilindi_yakuniy' });
  const bq2 = await qosh('t2_buyurtma_qator', { buyurtma_id: by2, kompaniya_id: 1, qator_no: 1, nom: 'Eshik', birlik: 'dona', miqdor: 9, narx: 300, qabul_miqdor: 9, qabul_holat: 'butun' });
  const he = await toqri('Eshik', 9, 'Zavod'); await db.query(`update public.t2_sklad_harakat set buyurtma_id=$2, buyurtma_qator_id=$3, narx=300, sana=$4 where id=$1`, [he, by2, bq2, oyOldin]);
  await db.query(`insert into public.t2_qarz_asos (kompaniya_id, shartnoma_id, tur, hujjat_raqam, sana, nomi, birlik, hajm, narx, summa, sklad_harakat_id, buyurtma_qator_id) values (1,1,'yetkazib_berish','buyurtma',$1,'Eshik','dona',9,333.33,2999.98,$2,$3)`, [oyOldin, he, bq2]);
  await db.query(`insert into public.t2_bux_provodka (kompaniya_id, tur, sana, dt_kod, kt_kod, summa, manba_tur, manba_id) select 1, 'avto', $1, '1000', '6010', 2999.98, 'ombor_kirim', id from public.t2_qarz_asos where sklad_harakat_id=$2`, [oyOldin, he]);
  ym = await yopiqMuhr(); const qarz = async () => (await db.query(`select hajm, narx, summa, sana::text s, hujjat_raqam r from public.t2_qarz_asos where buyurtma_qator_id=$1 and holat='faol' order by id`, [bq2])).rows.map(t => [num(t.hajm), num(t.narx), num(t.summa), t.s === bugun]);
  j = await qaytar(await nazorat(he, 2)); assert.equal(j.ok, true, JSON.stringify(j)); assert.deepEqual((await qarz())[1], [-2, 333.33, -666.66, true]); assert.equal(await yopiqMuhr(), ym, 'yopiq oy qarzi va provodkasi joyida');
  assert.deepEqual([num((await q1(`select qabul_miqdor q from public.t2_buyurtma_qator where id=$1`, [bq2])).q), await qoldiq('Eshik')], [7, 7]);
  const ne = Number((await q1(`select id from public.t2_sklad_kirish_nazorat where sklad_harakat_id=$1 and holat='faol'`, [he])).id); await r(`public.t2_sklad_kirish_nazorat_yop_v1(10,1,$1,'bekor','Hammasi yaroqsiz',$2)`, [ne, op()]);
  assert.equal((await qaytar(await nazorat(he))).ok, true); assert.equal(num((await q1(`select sum(summa) s from public.t2_qarz_asos where buyurtma_qator_id=$1`, [bq2])).s), 0, 'qarz to\'liq yopildi'); assert.equal(num((await q1(`select sum(hajm) s from public.t2_qarz_asos where buyurtma_qator_id=$1`, [bq2])).s), 0);
  // Qisman qaytgach qolgan qarz = qolgan miqdor x kelishilgan narx (hisob varag'i shunday chiqadi): 10,2 x 649,44 = 6624,29; ulushdan olinsa 6624,28 bo'lardi.
  const hs = await toqri('Sepma', 10.6, 'Zavod'); await eskiSana(hs);
  await db.query(`insert into public.t2_qarz_asos (kompaniya_id, shartnoma_id, tur, sana, nomi, birlik, hajm, narx, summa, sklad_harakat_id) values (1,1,'yetkazib_berish',$1,'Sepma','m3',10.6,649.44,6884.06,$2)`, [oyOldin, hs]);
  assert.equal((await qaytar(await nazorat(hs, 0.4))).ok, true); assert.equal(num((await q1(`select sum(summa) s from public.t2_qarz_asos where nomi='Sepma'`)).s), 6624.29, 'qolgan qarz hisob bilan teng');
  // Narxi yozilmagan qarz: summa noma'lumligicha (0 emas).
  const hn = await toqri('Narxsiz', 4); await eskiSana(hn); await db.query(`insert into public.t2_qarz_asos (kompaniya_id, shartnoma_id, tur, sana, nomi, birlik, hajm, sklad_harakat_id) values (1,1,'yetkazib_berish',$1,'Narxsiz','m3',4,$2)`, [oyOldin, hn]);
  assert.equal((await qaytar(await nazorat(hn, 1))).ok, true); assert.equal((await q1(`select summa from public.t2_qarz_asos where nomi='Narxsiz' and hajm<0`)).summa, null); await db.exec(`savepoint toldir; update public.t2_qarz_asos set summa=-100 where nomi='Narxsiz' and hajm<0; rollback to savepoint toldir`);
  // Asl kirim narxi keyin qo'yilsa qaytarish yozuvi ham shu narxni oladi; oldin qo'yilgan bo'lsa — darrov shu narxda yoziladi.
  const mn = async h => num((await q1(`select narx from public.t2_sklad_harakat where c11_juft_id=$1`, [h])).narx); assert.equal(await mn(hn), null); await db.query(`insert into public.t2_ombor_narx_keyin (kompaniya_id, harakat_id, narx, kim) values (1,$1,250,'actor:13')`, [hn]); assert.equal(await mn(hn), 250);
  const hk2 = await toqri('Keyin narx', 5); await eskiSana(hk2); await db.query(`insert into public.t2_ombor_narx_keyin (kompaniya_id, harakat_id, narx, kim) values (1,$1,40,'actor:13')`, [hk2]); assert.equal((await qaytar(await nazorat(hk2, 2))).ok, true); assert.equal(await mn(hk2), 40);
  // MJSH navbati: minus yozuv «yangi kirim» bo'lib chiqmaydi. Partiya izi: partiyada qolgani ko'rinadi.
  for (const f of ['t2_sklad_navbatim_v1', 't2_sklad_mjsh_holat_v1', '_t2_pul_material_v1', 't2_pul_narx_tarixi_v1', '_t2_narx_nazorat_kirim_v1', '_t2_nashr_manba_holat_v2']) assert.match((await q1(`select prosrc p from pg_proc where proname=$1`, [f])).p, /h\.obyomi > 0/);
  await db.exec(`create table if not exists public.t2_m29_tasdiq (id bigint, holat text, tuzdi bigint, pto_kim bigint, mjsh_kim bigint, bugalter_kim bigint, m29_hujjat_id bigint)`);
  j = await r(`public.t2_sklad_partiya_izi_v1(12,1,100,'Narxsiz')`); assert.deepEqual(j.kirimlar.map(t => [num(t.miqdor), num(t.qolgan)]), [[3, 3]]);
  // Markaziy ombor: asl kirim turadi, joriy oyda yetkazuvchiga chiqim; so'rov kamayadi; ikkisi ham teskari qilinmaydi.
  const zm = await sorov('Yopiq truba', 20, 't'); const tm = await kirim('Yopiq truba', 10, 't', `заявка №${zm}`), tm2 = await kirim('Yopiq truba', 10, 't', `заявка №${zm}`); await omKeldi(tm, zm); await omKeldi(tm2, zm); await eskiSana(tm); assert.deepEqual(await zay(zm), ['delivered', 20]);
  const omQ = async () => num(await r(`public.t2_ombor_guruh_qoldiq_v1(1,9,'Yopiq truba','t')`)); ym = await yopiqMuhr();
  await xato(`select public.t2_yetkazuvchiga_qaytar_v1(17,1,$1,'{}',$2)`, [await nazorat(tm, 3), op()], /PERMISSION_DENIED/); // sifat xodimi markaziy omborga yoza olmaydi (avvalgidek)
  const ntm = Number((await q1(`select id from public.t2_sklad_kirish_nazorat where sklad_harakat_id=$1`, [tm])).id); j = await qaytar(ntm); assert.deepEqual([j.ok, num(j.qolgan), j.zayavka_holat], [true, 7, 'partially_delivered'], JSON.stringify(j)); assert.equal(await omQ(), 17); assert.deepEqual(await zay(zm), ['partially_delivered', 17]); assert.equal(await yopiqMuhr(), ym);
  const cm = await q1(`select h.* from public.t2_sklad_harakat h join public.t2_yetkazuvchi_qaytarish q on q.qaytarish_harakat_id=h.id where q.kirim_harakat_id=$1`, [tm]); assert.deepEqual([cm.operatsiya, num(cm.obyomi), cm.manba, cm.qabul_qiluvchi, cm.c11_hedef_obyekt_id], ['rasxod', 3, 'ombor_chiqim_v1', 'Zavod', null]);
  for (const h of [tm, Number(cm.id)]) await xato(`select public.t2_ombor_tuzat_v1(12,1,9,$1,'{}','Adashdim',$2)`, [h, op()], /KIRIM_QAYTARILGAN/);
  assert.equal((await r(`public.t2_ombor_tuzat_v1(12,1,9,$1,'{}','Boshqa mol',$2)`, [tm2, op()])).ok, true); j = await r(`public.t2_ombor_zayavka_qaytar_v1(12,1,9,$1,$2)`, [tm2, zm]); assert.equal(num(j.delivered_qty), 7, 'qo\'shni kirim qaytsa: 10 emas, omborda qolgan 7');
  await db.exec('savepoint chiq'); await db.query(`insert into public.t2_sklad_harakat (kompaniya_id, operatsiya, sana, nomi, birligi, obyomi, manba, holat, c11_sklad_id) values (1,'rasxod',$1,'Yopiq truba','t',6,'ombor_chiqim_v1','faol',9)`, [bugun]);
  const nk = Number((await q1(`select id from public.t2_sklad_kirish_nazorat where sklad_harakat_id=$1 and holat='faol'`, [tm])).id); await r(`public.t2_sklad_kirish_nazorat_yop_v1(10,1,$1,'bekor','Yana nuqson',$2)`, [nk, op()]); j = await qaytar(await nazorat(tm, 2)); assert.deepEqual([j.code, num(j.qoldiq)], ['QOLDIQ_YETMAYDI', 1]); await db.exec('rollback to savepoint chiq');
  // Har xil narxli partiyalar: qimmat partiyadan 4 qaytdi. Ombordagi pul va M-29 o'rtacha narxi qolgani bo'yicha: 10 x 100 000 + 6 x 200 000.
  const a1 = await toqri('Armatura', 10, 'Zavod'), a2 = await toqri('Armatura', 10, 'Zavod'); await db.query(`update public.t2_sklad_harakat set narx=100000 where id=$1`, [a1]); await db.query(`update public.t2_sklad_harakat set narx=200000 where id=$1`, [a2]); await eskiSana(a1); await eskiSana(a2);
  assert.equal((await qaytar(await nazorat(a2, 4))).ok, true); const zax = async nom => (await q1(`select top from public._t2_sklad_obyekt_zaxira_v1(1) where obyekt_id=100`)).top.find(t => t.nomi === nom);
  const za = await zax('Armatura'); assert.deepEqual([num(za.qoldiq), num(za.summa)], [16, 2200000], 'qoldiq o\'z partiyasi narxida');
  await db.exec(`insert into public.t2_m29_hujjat (id, kompaniya_id, obyekt_id, davr, holat, operation_id, bajardi) overriding system value values (900,1,100,'2026-01','bajarildi','${op()}',10)`);
  await db.query(`insert into public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, holat, m29_hujjat_id) values (1,100,'rasxod',$1,'Armatura','t',8,'faol',900)`, [bugun]);
  assert.equal(num((await q1(`select summa from public._t2_bux_m29_hisobla(1)`)).summa), 1100000, '8 x (2 200 000 / 16)');
  // Orqaga qaytarish shu yozuvlar bilan ham ishlaydi.
  await db.exec('set constraints all immediate; set constraints all deferred'); await db.exec(await tanasi(MIG + '.rollback.sql')); assert.equal(num((await q1(`select sum(summa) s from public.t2_qarz_asos where nomi='Eshik'`)).s), 0);
  await db.exec('rollback to savepoint yopiq');

  // ── 7d. Oy OCHIQ, lekin qabul yakunlanib qarz yozilgan (eng ko'p uchraydigan hol): qaytarish o'tadi, asl qarz qatori turadi, minus qo'shiladi
  await db.exec('savepoint qarzli'); {
  const asos = (h, hajm, narx, summa) => db.query(`insert into public.t2_qarz_asos (kompaniya_id, shartnoma_id, tur, hujjat_raqam, sana, nomi, birlik, hajm, narx, summa, sklad_harakat_id) values (1,1,'yetkazib_berish','buyurtma',$1,(select nomi from public.t2_sklad_harakat where id=$2),'t',$3,$4,$5,$2) returning id`, [bugun, h, hajm, narx, summa]).then(t => Number(t.rows[0].id));
  const qol = async nom => { const t = await q1(`select sum(hajm) h, sum(summa) s from public.t2_qarz_asos where nomi=$1 and holat='faol'`, [nom]); return [num(t.h), num(t.s)]; };
  const yana = async (h, m) => { const n = (await q1(`select id from public.t2_sklad_kirish_nazorat where sklad_harakat_id=$1 and holat='faol'`, [h]))?.id; if (n) await r(`public.t2_sklad_kirish_nazorat_yop_v1(10,1,$1,'bekor','Yana nuqson',$2)`, [Number(n), op()]); return qaytar(await nazorat(h, m)); };
  const ho = await toqri('Ochiq mol', 10, 'Zavod'); const ao = await asos(ho, 10, 112000, 1120000);
  j = await yana(ho, 3); assert.deepEqual([j.ok, num(j.qolgan), j.asl_oy], [true, 7, null], JSON.stringify(j)); assert.deepEqual(await qol('Ochiq mol'), [7, 784000]); assert.equal(await qoldiq('Ochiq mol'), 7);
  assert.equal((await q1(`select holat from public.t2_sklad_harakat where id=$1`, [ho])).holat, 'faol', 'asl kirim turadi'); assert.equal((await yana(ho, 2)).ok, true); assert.deepEqual(await qol('Ochiq mol'), [5, 560000]);
  // Minus qatorni yakka bekor qilib yoki o'zgartirib bo'lmaydi; izohini tahrirlash mumkin. Asl qator bekor bo'lsa minuslari ham.
  const mqat = Number((await q1(`select id from public.t2_qarz_asos where asl_asos_id=$1 order by id limit 1`, [ao])).id);
  for (const u of [`holat='bekor'`, 'summa=0', 'hajm=-1', 'asl_asos_id=null', 'sklad_harakat_id=null']) await xato(`update public.t2_qarz_asos set ${u} where id=$1`, [mqat], /QAYTARISH_QATORI/);
  await db.query(`update public.t2_qarz_asos set izoh='x', hajm=round(hajm, 9) where id=$1`, [mqat]); await db.exec('savepoint aslb'); await db.query(`update public.t2_qarz_asos set holat='bekor' where id=$1`, [ao]);
  assert.deepEqual(await qol('Ochiq mol'), [null, null]); await asos(ho, 5, 112000, 560000); assert.equal((await yana(ho, 1)).ok, true); assert.deepEqual(await qol('Ochiq mol'), [4, 448000], 'qayta yozilgan qarz ham to\'g\'ri kamayadi'); await db.exec('rollback to savepoint aslb');
  assert.equal((await yana(ho)).ok, true); assert.deepEqual(await qol('Ochiq mol'), [0, 0]); assert.equal(await qoldiq('Ochiq mol'), 0);
  // Qarz birinchi qaytarishdan KEYIN yozilgan: qatorda 7 turibdi, keyingi 2 shundan ayriladi (10 dan ulush olinsa 392 000 bo'lardi).
  const hk = await toqri('Keyin qarz', 10, 'Zavod'); await eskiSana(hk); await db.query(`insert into public.t2_bux_davr (kompaniya_id, oy, holat) values (1, date_trunc('month', $1::date)::date, 'yopiq')`, [oyOldin]); assert.equal((await yana(hk, 3)).ok, true);
  await asos(hk, 7, 112000, 784000); assert.equal((await yana(hk, 2)).ok, true); assert.deepEqual(await qol('Keyin qarz'), [5, 560000]); assert.equal((await yana(hk)).ok, true); assert.deepEqual(await qol('Keyin qarz'), [0, 0]);
  // Bitta kirimga ikki qarz qatori: har biri o'ziniki bo'yicha kamayadi.
  const h2 = await toqri('Ikki qator', 10, 'Zavod'); await asos(h2, 6, 100, 600); await asos(h2, 4, 200, 800); assert.equal((await yana(h2, 5)).ok, true); assert.deepEqual(await qol('Ikki qator'), [5, 700]);
  // Yetkazib berishdan boshqa asos (masalan to'lov) bog'langan bo'lsa — avvalgidek rad.
  const ht = await toqri('Tolovli', 4, 'Zavod'); await db.query(`insert into public.t2_qarz_asos (kompaniya_id, shartnoma_id, tur, sana, nomi, summa, sklad_harakat_id) values (1,1,'tolov',$1,'Tolovli',100,$2)`, [bugun, ht]); assert.equal((await yana(ht, 1)).code, 'QARZ_ASOSI_BOR');
  }
  await db.exec('rollback to savepoint qarzli');

  // ── 8. Kechikish: har muddat uchun bir marta, faqat oxirgi 7 kun
  await db.exec('delete from public.t2_outbox');
  const b = '2026-06-20'; const kech = () => r(`public.t2_yetkazish_kechikish_v1($1::date)`, [b]);
  const zk = await sorov('Kabel', 5); const muddat = (id, d) => db.query(`update public.t2_erp_taminot set required_date=$2 where id=$1`, [id, d]);
  await muddat(zk, '2026-06-19'); await muddat(z9, '2026-06-01'); await muddat(z2, b); await muddat(z1, '2026-06-15'); await db.query(`update public.t2_erp_taminot set status='closed' where id=$1`, [z1]);
  await db.exec(`insert into public.t2_yb_yuk values (1,1,'Shag''al','yolda',100,'2026-06-18',null),(2,1,'Qum','yolda',100,'2026-06-10','2026-06-25 10:00+05'),(3,1,'Beton','yetkazildi',100,'2026-06-18',null),(4,1,'Metall','bron',100,null,'2026-06-19 23:30+05'),(5,1,'Sovg''a','elon',100,'2026-06-18',null);
    insert into public.t2_yb_tashuvchi values (1,77,3,'firma'),(2,78,null,'yakka'); insert into public.t2_yb_bron values (1,1,1,'yolda'),(2,2,1,'yolda'),(3,3,1,'yetkazildi'),(4,4,2,'bron'),(5,4,1,'bekor');`);
  const bcols = (await db.query(`select column_name c from information_schema.columns where table_name='t2_buyurtma' and is_nullable='NO' and column_default is null and is_identity='NO'`)).rows.map(t => t.c);
  const qiymat = { kompaniya_id: '1', ijrochi_kompaniya_id: '3', aloqa_id: '1', obyekt_id: '100', tur: `'material'`, yaratdi_actor_id: '10' };
  for (const [h, g] of [['bajarilmoqda', '2026-06-18'], ['topshirildi', '2026-06-18'], ['tayyor', '2026-13-45'], ['tayyor', '2026-06-18T18:00'], ['yuborildi', 'ertaga']]) {
    const us = [...new Set([...bcols, 'obyekt_id'])]; await db.exec(`insert into public.t2_buyurtma (${us.join(',')},holat,shart) values (${us.map(u => (u === 'operation_id' ? `'${op()}'` : qiymat[u])).join(',')},'${h}','${JSON.stringify({ oyna_gacha: g })}')`); }
  j = await kech(); const chiq = async () => (await db.query(`select mavzu, entity_id e, payload p, qabul_kompaniya_idlar k, foydalanuvchi_idlar f from public.t2_outbox order by mavzu, entity_id`)).rows;
  let ch = await chiq(); assert.deepEqual(ch.map(t => t.mavzu), ['buyurtma.kechikdi', 'buyurtma.kechikdi', 'buyurtma.topshirish_kechikdi', 'buyurtma.topshirish_kechikdi', 'taminot.kechikdi', 'yuk.kechikdi', 'yuk.kechikdi']); assert.equal(j.hodisa, 7);
  assert.deepEqual([ch[0].k.map(Number), ch[2].k.map(Number)], [[1], [3]]); assert.equal(Number(ch[4].e), zk); assert.deepEqual([ch[4].p.muddat, ch[4].p.nomi], ['2026-06-19', 'Kabel']);
  assert.deepEqual(ch.slice(5).map(t => [Number(t.e), t.k.map(Number), t.f.map(Number)]), [[1, [1, 3], []], [4, [1], [78]]], 'firma xabari kompaniyaga, profilni ochgan odamga alohida emas'); assert.ok(!JSON.stringify(ch).includes('narx'));
  await kech(); assert.equal((await chiq()).length, 7, 'ikkinchi yurish takrorlamaydi'); await muddat(zk, '2026-06-18'); await kech(); assert.equal((await chiq()).length, 8, 'yangi muddat — yangi xabar');

  // Aloqasi yopilgan yetkazuvchiga xabar bormaydi, xaridorga boradi.
  await db.exec(`delete from public.t2_outbox; update public.t2_tomon_aloqa set holat='yopilgan'`); await kech();
  assert.deepEqual([...new Set((await chiq()).map(t => t.mavzu))], ['buyurtma.kechikdi', 'taminot.kechikdi', 'yuk.kechikdi']);

  // ── 9. Rollback
  const holat = await qoldiq('Sement'); await db.exec('set constraints all immediate; set constraints all deferred'); await db.exec(await tanasi(MIG + '.rollback.sql'));
  assert.deepEqual((await db.query(`select p.oid::regprocedure::text n, md5(p.prosrc) h from pg_proc p where pronamespace='public'::regnamespace order by 1`)).rows, oldinFn); assert.equal(await kdef(), kOldin);
  assert.equal((await q1(`select to_regclass('public.t2_yetkazuvchi_qaytarish') t`)).t, null); assert.equal(await qoldiq('Sement'), holat);
  assert.equal((await q1(`select count(*)::int n from pg_trigger where tgname like 't2_qaytarish%'`)).n, 0);
  await db.exec(await tanasi(STORNO + '.rollback.sql'));
  await db.exec('rollback');
  console.log('yetkazuvchi-qaytarish-pglite: OK');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await db.close();
}
