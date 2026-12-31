// XARID-STORNO: xarid kirimini qaytarish, so'rovni smeta qatoriga bog'lash va zanjir kontrakti (pglite, FAQAT sintetik ma'lumot).
// HAQIQIY: 20270212009300 (xarid) va 20270303131000 to'liq; quyi bo'g'in jadvallari (qarz, provodka, davr, АОСР, laboratoriya, MJSh, M-29, tender,
// buyurtma, narx kuzatuvi) DDL i migratsiyalardan; so'rov o'tish funksiyasi va _t2_narx kuzatuv bekor funksiyasi ham migratsiyadan.
// FIKSTURA: zayavka-xarid-fikstura.mjs (yetkazuvchi-qaytarish-pglite.mjs bilan umumiy).
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { xaridFikstura, tanasi } from './zayavka-xarid-fikstura.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const MIG = '../migrations/20270303131000_t2_zayavka_xarid_storno_v1';
const q1 = async (s, p = []) => (await db.query(s, p)).rows[0];
const r = async (s, p = []) => (await q1(`select ${s} r`, p)).r;
let opn = 0;
const op = () => `00000000-0000-4000-8000-${String(++opn).padStart(12, '0')}`;
const xato = async (s, p, re) => { await db.exec('savepoint x'); await assert.rejects(db.query(s, p), re); await db.exec('rollback to savepoint x'); };
const num = v => (v == null ? v : Number(v));

// 10 prorab, 11 ta'minotchi, 12 omborchi, 13 buxgalter, 14 usta (faqat o'z ishi). Kompaniya 1; 21 — begona kompaniya 2 omborchisi.
const RUX = {
  10: [1, ['procurement.write', 'procurement.read', 'warehouse.receive', 'warehouse.read']],
  11: [1, ['procurement.approve', 'procurement.write', 'procurement.read']],
  12: [1, ['warehouse.receive', 'warehouse.read']],
  13: [1, ['accounting.write', 'accounting.read']],
  14: [1, ['self.work.write']],
  21: [2, ['warehouse.receive', 'procurement.write', 'procurement.read']],
};

try {
  await xaridFikstura(db, RUX);
  const korzinkaUst = async () => (await db.query(`select column_name c, data_type t from information_schema.columns where table_name='t2_korzinka' order by ordinal_position`)).rows;
  const korzinkaOldin = { ust: await korzinkaUst(), def: (await q1(`select pg_get_viewdef('public.t2_korzinka'::regclass) d`)).d };
  const oldinFn = (await db.query(`select p.oid::regprocedure::text n, md5(p.prosrc) h from pg_proc p where pronamespace='public'::regnamespace order by 1`)).rows;
  await db.exec(await tanasi(MIG + '.sql'));
  await db.exec(await tanasi(MIG + '.acceptance.sql'));
  const keyinFn = new Map((await db.query(`select p.oid::regprocedure::text n, md5(p.prosrc) h from pg_proc p where pronamespace='public'::regnamespace`)).rows.map(x => [x.n, x.h]));
  for (const f of oldinFn) assert.equal(keyinFn.get(f.n), f.h, `mavjud funksiya o'zgarmagan: ${f.n}`);
  await db.exec(await tanasi(MIG + '.sql'));   // qayta qo'llash xavfsiz
  assert.deepEqual(await korzinkaUst(), korzinkaOldin.ust, 't2_korzinka ustunlari o\'zgarmagan');

  await db.exec(`insert into public.t2_kompaniya values (1,'Quruvchi'),(2,'Begona'),(3,'Yetkazuvchi MChJ');
    insert into public.t2_obyekt values (100,1,'Maktab'),(101,1,'Bog''cha'),(200,2,'Begona obyekt');
    insert into public.t2_qator (id, obyekt_id, tur, kod, nom, birlik, hajm, kat, versiya_holat) values
      (1000,100,'bl','E1','Beton ishi','m3',10,null,'faol'), (1001,100,'rs','C1','Sement M400','t',30,'МАТ','faol'), (1002,100,'rs','C1','Sement M400 (eski)','t',25,'МАТ','almashtirilgan'),
      (1003,101,'rs','C1','Sement M400','t',7,'МАТ','faol'), (1004,100,'mat','C2','Qum','m3',null,'МАТ','faol'), (1005,100,'rs','C3','G''isht','dona',900,'МАТ','faol'), (2001,200,'rs','C1','Begona sement','t',1,'МАТ','faol');
    insert into public.t2_sklad_mjsh values (1); insert into public.t2_shartnoma values (1); insert into public.t2_birja_rfq values (1); insert into public.t2_tomon_aloqa values (1);`);

  // ── yordamchilar: haqiqiy RPC zanjiri bilan so'rov va xarid
  const sorov = async (nomi, miqdor, kim = 10) => {
    const s = await r(`public.t2_zayavka_sorov_v1($1,1,100,$2,$3,'t',null,null,$4)`, [kim, nomi, miqdor, op()]);
    assert.equal((await r(`public.t2_zayavka_tasdiq_v1(11,1,$1,'tasdiq',null,$2)`, [s.id, op()])).ok, true); return Number(s.id); };
  const oldim = async (zid, miqdor, narx = null) => Number((await r(`public.t2_zayavka_xarid_oldim_v1(11,1,$1,$2,$3,null,'Bozor',null,null,null,$4)`, [zid, miqdor, narx, op()])).xarid_id);
  const keldi = (xid, miqdor) => r(`public.t2_zayavka_xarid_keldi_v1(12,1,$1,$2,null,$3)`, [xid, miqdor, op()]);
  const storno = (xid, sabab = 'Boshqa mol kelgan', o = op(), a = 12, k = 1) => r(`public.t2_zayavka_xarid_storno_v1($1,$2,$3,$4,$5)`, [a, k, xid, sabab, o]);
  const qoldiq = async nomi => num((await q1(`select qoldiq from public.t2_sklad_qoldiq where obyekt_id=100 and nomi=$1`, [nomi]))?.qoldiq);
  const zay = id => q1('select status, delivered_qty::float8 d, version from public.t2_erp_taminot where id=$1', [id]);
  const xar = id => q1('select * from public.t2_zayavka_xarid where id=$1', [id]);
  // Hamma jadvallar surati: rad javobi HECH NARSA o'zgartirmasligi shu bilan tekshiriladi.
  const surat = async () => (await q1(`select md5(coalesce((select string_agg(t::text, '|' order by id) from public.t2_sklad_harakat t),'') || coalesce((select string_agg(t::text, '|' order by id) from public.t2_sklad_qoldiq t),'')
    || coalesce((select string_agg(t::text, '|' order by id) from public.t2_zayavka_xarid t),'') || coalesce((select string_agg(t::text, '|' order by id) from public.t2_erp_taminot t),'')
    || coalesce((select string_agg(t::text, '|' order by id) from public.t2_sklad_kirish_nazorat t),'') || (select count(*) from public.audit) || ':' || (select count(*) from public.t2_onboarding_command_log)
    || ':' || (select count(*) from public.t2_procurement_request_operation)) h`)).h;
  const rad = async (xid, kod, q = {}) => { const oldin = await surat(); const j = await storno(xid, 'sabab' in q ? q.sabab : 'Boshqa mol kelgan');
    assert.equal(j.ok, false, kod); assert.equal(j.code, kod); assert.equal(await surat(), oldin, `${kod}: hech narsa o'zgarmadi`); return j; };

  // ── 1. To'liq qaytarish
  const z1 = await sorov('Sement M400', 10); const x1 = await oldim(z1, 10, 900000);
  await rad(x1, 'KIRIM_YOQ');
  const k1 = await keldi(x1, 9);
  assert.equal(k1.zayavka_holat, 'partially_delivered'); assert.equal(await qoldiq('Sement M400'), 9);
  await db.query(`insert into public.t2_sklad_kirish_nazorat (kompaniya_id, obyekt_id, sklad_harakat_id, natija, izoh, rad_miqdor, tekshirdi_actor_id, tekshiruv_sana, operation_id) values (1,100,$1,'rad','Nam tortgan',2,12,current_date,$2)`, [k1.harakat_id, op()]);
  await db.query(`insert into public.t2_narx_kuzatuv (kompaniya_id, operation_id, actor_id, nom_key, birlik_key, sana, narx, nds_holati, manba_tur, manba_id, ishonch) values (1,$1,12,'sement','t',current_date,900000,'nds_siz','prixod',$2,'kuzatilgan')`, [op(), k1.harakat_id]);
  await xato(`select public.t2_zayavka_xarid_storno_v1(11,1,$1,'Boshqa mol kelgan',$2)`, [x1, op()], /PERMISSION_DENIED/);          // «Keldi» bilan bir xil ruxsat
  await xato(`select public.t2_zayavka_xarid_storno_v1(21,1,$1,'Boshqa mol kelgan',$2)`, [x1, op()], /AZO_EMAS/);
  assert.equal((await storno(x1, 'Boshqa mol kelgan', op(), 21, 2)).code, 'XARID_TOPILMADI', 'begona kompaniya xaridni ko\'rmaydi');
  await rad(x1, 'SABAB_QISQA', { sabab: ' xat ' }); await rad(x1, 'SABAB_QISQA', { sabab: null }); await rad(x1, 'IZOH_UZUN', { sabab: 'a'.repeat(501) });
  assert.equal((await r(`public.t2_zayavka_xarid_storno_v1(12,1,$1,'Boshqa mol kelgan',null)`, [x1])).code, 'OPERATION_ID_REQUIRED');
  const v1 = (await zay(z1)).version; const o1 = op();
  const s1 = await storno(x1, 'Boshqa mol kelgan', o1);
  assert.deepEqual([s1.ok, num(s1.miqdor), num(s1.qoldiq_keyin), s1.zayavka_holat, num(s1.yetkazildi), s1.nazorat_bekor, num(s1.xarid_oldin), num(s1.xarid_miqdor)], [true, 9, 0, 'ordered', 0, true, 10, 10]);
  assert.equal('iz' in s1, false);
  assert.equal(await qoldiq('Sement M400'), 0);
  const h1 = await q1('select holat, izoh, obyomi::float8 m from public.t2_sklad_harakat where id=$1', [k1.harakat_id]);
  assert.equal(h1.holat, 'bekor'); assert.equal(h1.m, 9); assert.match(h1.izoh, /Kirim bekor qilindi: Boshqa mol kelgan/);
  assert.equal((await q1(`select count(*)::int n from public.t2_sklad_harakat where operatsiya='rasxod'`)).n, 0, 'storno sarf (rasxod) bo\'lib yozilmaydi');
  const xx = await xar(x1);
  assert.deepEqual([xx.holat, xx.keldi_miqdor, xx.keldi_kim, xx.keldi_vaqt, xx.sklad_harakat_id], ['olindi', null, null, null, null]);
  assert.equal(num(xx.narx), 900000, 'xarid narxi o\'zgarmaydi'); assert.equal(xx.storno_tarix.length, 1); assert.equal(Number(xx.storno_tarix[0].harakat_id), Number(k1.harakat_id)); assert.equal(xx.storno_tarix[0].keldi_kim, 12);
  assert.deepEqual(await zay(z1), { status: 'ordered', d: 0, version: v1 + 1 });
  assert.equal((await q1('select result_version from public.t2_procurement_request_operation where request_id=$1 order by result_version desc limit 1', [z1])).result_version, v1 + 1);
  const n1 = await q1('select holat, yopish_sabab from public.t2_sklad_kirish_nazorat where sklad_harakat_id=$1', [k1.harakat_id]); assert.equal(n1.holat, 'bekor'); assert.match(n1.yopish_sabab, /Boshqa mol kelgan/);
  assert.equal((await q1('select holat from public.t2_narx_kuzatuv where manba_id=$1', [k1.harakat_id])).holat, 'bekor');
  assert.match((await q1(`select tafsilot from public.audit where amal='zayavka_xarid_storno'`)).tafsilot, /miqdor=9;.*sabab=Boshqa mol kelgan; actor_id=12/);

  // ── 2. Takror operation_id: bir xil mazmun — o'sha natija; boshqa sabab / xarid / aktor / buyruq — ziddiyat.
  const oldin = await surat();
  assert.deepEqual(await storno(x1, '  Boshqa mol kelgan ', o1), { ...s1, takror: true });
  assert.equal((await storno(x1, 'Butunlay boshqa sabab', o1)).code, 'OPERATION_ID_CONFLICT'); assert.equal((await storno(x1 + 500, 'Boshqa mol kelgan', o1)).code, 'OPERATION_ID_CONFLICT');
  assert.equal((await storno(x1, 'Boshqa mol kelgan', o1, 10)).code, 'OPERATION_ID_CONFLICT');
  assert.equal((await r(`public.t2_zayavka_qator_bogla_v1(10,1,$1,1001,$2)`, [z1, o1])).code, 'OPERATION_ID_CONFLICT');
  assert.equal(await surat(), oldin);
  await rad(x1, 'KIRIM_ALLAQACHON_BEKOR');

  // ── 3. Qaytarilgandan keyin yana qabul, yana qaytarish, so'ng mavjud «Xaridni bekor qilish»
  const k1b = await keldi(x1, 10); assert.equal(k1b.zayavka_holat, 'delivered'); assert.notEqual(Number(k1b.harakat_id), Number(k1.harakat_id)); assert.equal(await qoldiq('Sement M400'), 10);
  assert.equal((await storno(x1, 'Yana xato qabul')).ok, true); assert.equal((await xar(x1)).storno_tarix.length, 2);
  assert.equal((await r(`public.t2_zayavka_xarid_bekor_v1(11,1,$1,'Kerak emas',$2)`, [x1, op()])).ok, true);
  await rad(x1, 'HOLAT_NOTOGRI');
  assert.equal(num((await r('public.t2_zayavka_navbatim_v1(11,1)')).sotib_olish.find(t => Number(t.id) === z1).qolgan), 10, 'bekor qilingach so\'rov yana sotib olinadi');

  // ── 4. Ikki kirimdan bittasi; ortiq kelganda so'ralgandan kesilgan miqdor to'g'ri tiklanadi (100 so'ralgan: 58 + 45).
  const z2 = await sorov('Qum', 100); const xa = await oldim(z2, 60); const xb = await oldim(z2, 40);
  await keldi(xa, 58); assert.equal((await keldi(xb, 45)).zayavka_holat, 'delivered'); assert.equal(await qoldiq('Qum'), 103);
  const s2 = await storno(xb); assert.deepEqual([s2.zayavka_holat, num(s2.yetkazildi), num(s2.qoldiq_keyin)], ['partially_delivered', 58, 58], 'faqat ayirilsa 55 bo\'lib qolardi');
  assert.equal((await xar(xa)).holat, 'keldi'); assert.equal((await keldi(xb, 40)).zayavka_holat, 'partially_delivered');
  const s2b = await storno(xa); assert.deepEqual([s2b.zayavka_holat, num(s2b.yetkazildi)], ['partially_delivered', 40]);

  // ── 5. Har rad: aniq kod, hech narsa o'zgarmaydi; sabab yo'qolgach qaytariladi.
  const z3 = await sorov('G\'isht', 100); const x3 = await oldim(z3, 100); const k3 = await keldi(x3, 100); const h3 = k3.harakat_id;
  const vaqtincha = async (kod, qosh, ol) => { await db.query(...qosh); const j = await rad(x3, kod); await db.query(...ol); return j; };
  // 5a) ishlatilgan: M-29 / chiqim qoldiqni kamaytirgan
  assert.equal((await r(`public.t2_skladga_yozish(1,'rasxod',100,'mat',current_date,'G''isht','t',1,null,null,null,null,$1,'m29','actor:10')`, [op()])).ok, true);
  const jq = await rad(x3, 'QOLDIQ_YETMAYDI'); assert.deepEqual([num(jq.qoldiq), num(jq.kirim), num(jq.karantin)], [99, 100, 0]);
  await db.exec(`update public.t2_sklad_qoldiq set qoldiq = 100 where nomi = 'G''isht'`);
  // 5b) boshqa kirimning karantindagi miqdori «bor» deb sanalmaydi
  const zk = await sorov('G\'isht', 5); const xk = await oldim(zk, 5); const kk = await keldi(xk, 5);
  await db.query(`insert into public.t2_sklad_kirish_nazorat (kompaniya_id, obyekt_id, sklad_harakat_id, natija, izoh, rad_miqdor, tekshirdi_actor_id, tekshiruv_sana, operation_id) values (1,100,$1,'rad','Singan',5,12,current_date,$2)`, [kk.harakat_id, op()]);
  await db.exec(`update public.t2_sklad_qoldiq set qoldiq = 104 where nomi = 'G''isht'`);
  assert.equal(num((await rad(x3, 'QOLDIQ_YETMAYDI')).karantin), 5);
  await db.exec(`update public.t2_sklad_qoldiq set qoldiq = 105 where nomi = 'G''isht'`);
  // 5c) davr yopiq (ochiq deb qayta ochilgan yoki boshqa oy — to'smaydi)
  assert.match((await vaqtincha('DAVR_YOPIQ', [`insert into public.t2_bux_davr (kompaniya_id, oy, holat) values (1, date_trunc('month', current_date)::date, 'yopiq')`],
    [`update public.t2_bux_davr set holat = 'ochiq'`])).oy, /^\d{4}-\d{2}$/);
  await db.query(`insert into public.t2_bux_davr (kompaniya_id, oy, holat) values (1, (date_trunc('month', current_date) - interval '1 month')::date, 'yopiq')`);
  // 5d) qarz asosi va provodka (bekor qilingan qarz asosining stornosiz provodkasi ham kuchda)
  await vaqtincha('QARZ_ASOSI_BOR', [`insert into public.t2_qarz_asos (id, kompaniya_id, shartnoma_id, tur, sklad_harakat_id) values (70,1,1,'yetkazib_berish',$1)`, [h3]], [`update public.t2_qarz_asos set holat='bekor' where id=70`]);
  const prov = s => [`insert into public.t2_bux_provodka (kompaniya_id, sana, dt_kod, kt_kod, summa, manba_tur, manba_id, tur) values (1, current_date, '1010', '6010', ${s}, 'ombor_kirim', 70, 'avto')`];
  await vaqtincha('PROVODKA_BOR', prov(500), prov(-500));
  // 5e) АОСР jurnali, laboratoriya (nazorat yozuvi orqali), javobgar shaxs tasdig'i
  await vaqtincha('AOSR_BOGLANGAN', [`insert into public.t2_aosr_jurnal_yozuv (kompaniya_id, obyekt_id, tur, sana, qiymatlar, kirim_id, kim) values (1,100,'beton',current_date,'{}',$1,10)`, [h3]],
    [`update public.t2_aosr_jurnal_yozuv set holat='bekor', bekor_sabab='xato'`]);
  await db.query(`insert into public.t2_lab_protokol (kompaniya_id, obyekt_id, raqam) values (1,100,'P-1')`);
  await db.query(`insert into public.t2_sklad_kirish_nazorat (kompaniya_id, obyekt_id, sklad_harakat_id, natija, tekshirdi_actor_id, tekshiruv_sana, lab_protokol_id, operation_id) values (1,100,$1,'qabul',12,current_date,1,$2)`, [h3, op()]);
  await rad(x3, 'LAB_BOGLANGAN'); await db.exec(`update public.t2_lab_protokol set holat='bekor'`);
  await vaqtincha('MJSH_TASDIQLAGAN', [`insert into public.t2_sklad_mjsh_kirim (kompaniya_id, obyekt_id, sklad_harakat_id, mjsh_id, hujjat_miqdor, haqiqiy, kim, operation_id) values (1,100,$1,1,100,100,12,$2)`, [h3, op()]], [`delete from public.t2_sklad_mjsh_kirim`]);
  // 5f) yopilgan so'rov
  await vaqtincha('ZAYAVKA_YOPILGAN', [`update public.t2_erp_taminot set status='closed' where id=$1`, [z3]], [`update public.t2_erp_taminot set status='delivered' where id=$1`, [z3]]);
  // 5g) to'langan xarid: avval buxgalter belgini qaytaradi (sabab bilan, takror xavfsiz), keyin kirim qaytariladi va xarid bekor qilinadi — boshi berk emas.
  assert.equal((await r(`public.t2_zayavka_xarid_tolandi_v1(13,1,$1,'PP 15',$2)`, [x3, op()])).ok, true);
  await rad(x3, 'TOLANGAN');
  const tb = (xid, sabab = 'Boshqa xarid edi', o = op(), a = 13, k = 1) => r(`public.t2_zayavka_xarid_tolov_bekor_v1($1,$2,$3,$4,$5)`, [a, k, xid, sabab, o]);
  await xato(`select public.t2_zayavka_xarid_tolov_bekor_v1(12,1,$1,'Boshqa xarid edi',$2)`, [x3, op()], /PERMISSION_DENIED/); await xato(`select public.t2_zayavka_xarid_tolov_bekor_v1(21,1,$1,'Boshqa xarid edi',$2)`, [x3, op()], /AZO_EMAS/);
  assert.equal((await tb(x3, 'xat')).code, 'SABAB_QISQA'); assert.equal((await tb(x3, 'a'.repeat(501))).code, 'IZOH_UZUN'); assert.equal((await tb(999999)).code, 'XARID_TOPILMADI'); assert.equal((await tb(xk)).code, 'TOLANMAGAN');
  assert.equal((await tb(x3, 'Boshqa xarid edi', null)).code, 'OPERATION_ID_REQUIRED');
  const tl = await r('public.t2_zayavka_tolangan_v1(13,1)'); assert.deepEqual([tl.jami, tl.xaridlar.length, Number(tl.xaridlar[0].id), tl.xaridlar[0].narx, tl.xaridlar[0].summa], [1, 1, x3, null, null], 'narxi noma\'lum — null, 0 emas');
  // Ro'yxat 30 ta bilan cheklangan: eskisi qidiruv bilan topiladi (nom, yetkazuvchi, obyekt, №); foiz belgisi oddiy matn.
  const izla = async q => { const j = await r('public.t2_zayavka_tolangan_v1(13,1,$1)', [q]); return [j.jami, j.xaridlar.length]; };
  assert.deepEqual([await izla('  '), await izla('№' + x3), await izla(String(tl.xaridlar[0].nomi).slice(0, 4).toUpperCase()), await izla('%'), await izla('yo‘q narsa')], [[1, 1], [1, 1], [1, 1], [0, 0], [0, 0]]);
  // Belgi qo'yilgan oy yopiq bo'lsa ogohlantiriladi (taqiq emas) va iz xaridning o'zida qoladi.
  assert.equal(tl.xaridlar[0].oy_yopiq, false);
  await db.exec('savepoint oy'); await db.exec(`insert into public.t2_bux_davr(kompaniya_id, oy, holat) values (1, date_trunc('month', now() at time zone 'Asia/Tashkent')::date, 'yopiq') on conflict (kompaniya_id, oy) do update set holat = excluded.holat`);
  assert.equal((await r('public.t2_zayavka_tolangan_v1(13,1)')).xaridlar[0].oy_yopiq, true); const yb = await tb(x3); assert.deepEqual([yb.ok, yb.oy_yopiq], [true, true]); assert.equal((await xar(x3)).tolov_tarix[0].oy_yopiq, true);
  await db.exec('rollback to savepoint oy');
  await xato('select public.t2_zayavka_tolangan_v1(12,1)', [], /PERMISSION_DENIED/); await xato('select public.t2_zayavka_tolangan_v1(21,1)', [], /AZO_EMAS/);
  const ot = op(); assert.equal((await tb(x3, 'Boshqa xarid edi', ot)).ok, true); assert.equal((await tb(x3, 'Boshqa xarid edi', ot)).takror, true); assert.equal((await tb(x3, 'Butunlay boshqa', ot)).code, 'OPERATION_ID_CONFLICT');
  const xt = await xar(x3); assert.deepEqual([xt.tolov_holat, xt.tolagan, xt.tolandi, xt.tolov_izoh, xt.holat], ['tolanmagan', null, null, null, 'keldi']);
  assert.match((await q1(`select tafsilot from public.audit where amal='zayavka_xarid_tolov_bekor'`)).tafsilot, /belgilagan=13; .*izoh=PP 15; sabab=Boshqa xarid edi; actor_id=13/);
  assert.equal((await r('public.t2_zayavka_navbatim_v1(13,1)')).tolash.some(t => Number(t.id) === x3), true, 'xarid yana «To\'lash» ro\'yxatida');
  const s3 = await storno(x3); assert.equal(s3.ok, true); assert.equal((await r(`public.t2_zayavka_xarid_bekor_v1(11,1,$1,'Kerak emas',$2)`, [x3, op()])).ok, true);
  const iz = (await xar(x3)).tolov_tarix; assert.deepEqual([iz.length, Number(iz[0].belgilagan), iz[0].izoh, iz[0].sabab, Number(iz[0].kim), iz[0].oy_yopiq], [1, 13, 'PP 15', 'Boshqa xarid edi', 13, false], 'xarid bekor bo\'lsa ham iz o\'zida');
  assert.equal(await qoldiq('G\'isht'), 5, 'boshqa kirim joyida');

  // ── 5h. Korzinka stornoni chetlab o'tolmaydi: qaytarilgan kirim ko'rinmaydi, tirilmaydi, o'chmaydi; faol xarid kirimi korzinkaga tashlanmaydi.
  const korz = async (amal, id) => { await db.exec('savepoint kz'); try { const j = await r(`public.${amal}('t2_sklad_harakat', $1, 'sinov')`, [id]); await db.exec('release savepoint kz'); return j.ok; }
    catch (e) { await db.exec('rollback to savepoint kz'); return e.message; } };
  const korzIdlar = async () => (await db.query(`select id::int from public.t2_korzinka where jadval='t2_sklad_harakat' order by id`)).rows.map(x => x.id);
  let kzOldin = await surat();
  assert.equal(await korz('t2_korzinkadan_tiklash', h3), 'KIRIM_QAYTARILGAN'); assert.equal(await korz('t2_butunlay_ochirish', h3), 'KIRIM_QAYTARILGAN');
  assert.equal(await korz('t2_korzinkaga_tashlash', kk.harakat_id), 'KIRIM_XARIDDAN'); assert.equal(await surat(), kzOldin, 'uchala urinishda hech narsa o\'zgarmadi');
  assert.deepEqual(await korzIdlar(), [], 'qaytarilgan kirimlar korzinka ro\'yxatida yo\'q');
  // Xaridga aloqasi yo'q harakatlarda korzinka avvalgidek ishlaydi.
  const oddiy = Number((await r(`public.t2_skladga_yozish(1,'prixod',100,'mat',current_date,'Oddiy','t',5,null,null,null,null,$1,'x','x')`, [op()])).harakat_id);
  assert.equal(await korz('t2_korzinkaga_tashlash', oddiy), true); assert.deepEqual(await korzIdlar(), [oddiy]); assert.equal(await korz('t2_korzinkadan_tiklash', oddiy), true); assert.equal(await qoldiq('Oddiy'), 5);
  assert.equal(await korz('t2_korzinkaga_tashlash', oddiy), true); assert.equal(await korz('t2_butunlay_ochirish', oddiy), true);
  // Shu migratsiyadan OLDIN korzinkaga tashlangan kirim: storno yo'lni aytadi, tiklangach odatdagidek qaytariladi.
  await db.exec('savepoint eski; alter table public.t2_sklad_harakat disable trigger t2_zayavka_kirim_qoriq_upd'); assert.equal(await korz('t2_korzinkaga_tashlash', kk.harakat_id), true); await db.exec('alter table public.t2_sklad_harakat enable trigger t2_zayavka_kirim_qoriq_upd');
  await rad(xk, 'KIRIM_KORZINKADA'); assert.deepEqual(await korzIdlar(), [Number(kk.harakat_id)]); assert.equal(await korz('t2_korzinkadan_tiklash', kk.harakat_id), true); assert.equal((await storno(xk)).ok, true); assert.equal((await xar(xk)).holat, 'olindi');
  await db.exec('rollback to savepoint eski');

  // ── 5i. Ortiqcha majburiyat: 100 so'raldi, 60 keldi, yetishmagan 40 boshqa xarid bilan olindi (rol-sikl tuzatishidan keyingi holat). Birinchi kirim qaytarilsa 140 emas, 100 kutiladi.
  const z6 = await sorov('Shag\'al', 100); const x6 = await oldim(z6, 100, 50); await keldi(x6, 60);
  const x6b = Number((await q1(`insert into public.t2_zayavka_xarid (kompaniya_id, zayavka_id, obyekt_id, nomi, birligi, miqdor, narx, yetkazuvchi, oldi, operation_id) values (1,$1,100,'Shag''al','t',40,50,'Bozor',11,$2) returning id`, [z6, op()])).id);
  const s6 = await storno(x6); assert.deepEqual([s6.ok, num(s6.xarid_oldin), num(s6.xarid_miqdor), s6.zayavka_holat], [true, 100, 60, 'ordered']);
  assert.equal(num((await q1(`select sum(miqdor) s from public.t2_zayavka_xarid where zayavka_id=$1 and holat='olindi'`, [z6])).s), 100, 'kutilayotgani so\'ralganidan oshmaydi');
  assert.equal(num((await xar(x6)).storno_tarix[0].xarid_miqdor), 100, 'avvalgi miqdor tarixda'); assert.equal(num((await xar(x6)).narx), 50, 'narx o\'zgarmaydi');
  assert.equal((await keldi(x6, 60)).zayavka_holat, 'partially_delivered'); assert.equal((await keldi(x6b, 40)).zayavka_holat, 'delivered'); assert.equal(await qoldiq('Shag\'al'), 100);
  // Boshqa xaridlar so'rovni to'liq yopib bo'lgan: qaytarilsa hammasi ortiqcha bo'lardi — rad, sababi bilan.
  await db.query(`update public.t2_zayavka_xarid set miqdor=100, keldi_miqdor=100 where id=$1`, [x6b]); const jt = await rad(x6, 'SOROV_TOLGAN'); assert.deepEqual([num(jt.soralgan), num(jt.boshqa), jt.birligi], [100, 100, 't']);
  await db.query(`update public.t2_zayavka_xarid set miqdor=40, keldi_miqdor=40 where id=$1`, [x6b]);

  // ── 6. Oxirgi kelgan xaridlar: faqat kelgani, narxsiz; ruxsat — qabul qiluvchi
  const kl = await r('public.t2_zayavka_kirimlar_v1(12,1,null)');
  assert.equal(kl.ok, true); assert.equal(kl.jami, 4); assert.deepEqual(kl.kirimlar.map(t => Number(t.id)).sort((a, b) => a - b), [xb, xk, x6, x6b]); assert.equal(JSON.stringify(kl).includes('narx'), false);
  assert.equal((await r('public.t2_zayavka_kirimlar_v1(12,1,101)')).jami, 0);
  assert.equal((await r('public.t2_zayavka_kirimlar_v1(12,1,null,$1)', ['yo‘q narsa'])).jami, 0); assert.equal((await r('public.t2_zayavka_kirimlar_v1(12,1,null,$1)', ['№' + kl.kirimlar[0].id])).kirimlar.length, 1);
  await xato('select public.t2_zayavka_kirimlar_v1(13,1,null)', [], /PERMISSION_DENIED/); await xato('select public.t2_zayavka_kirimlar_v1(21,1,null)', [], /AZO_EMAS/);

  // ── 7. Smeta qatoriga bog'lash
  const bogla = (z, qid, o = op(), a = 10, k = 1) => r('public.t2_zayavka_qator_bogla_v1($1,$2,$3,$4,$5)', [a, k, z, qid, o]);
  const bogi = async z => num((await q1('select smeta_qator_id s from public.t2_erp_taminot where id=$1', [z])).s);
  const smetaOldin = (await q1(`select md5(string_agg(t::text,'|' order by id)) h from public.t2_qator t`)).h;
  for (const [qid, kod] of [[2001, 'QATOR_TOPILMADI'], [99999, 'QATOR_TOPILMADI'], [1003, 'QATOR_BOSHQA_OBYEKT'], [1002, 'QATOR_ESKI_VERSIYA'], [1000, 'QATOR_RESURS_EMAS']]) assert.equal((await bogla(z1, qid)).code, kod);
  assert.equal(await bogi(z1), null);
  await xato('select public.t2_zayavka_qator_bogla_v1(12,1,$1,1001,$2)', [z1, op()], /PERMISSION_DENIED/);
  assert.equal((await bogla(z1, 1001, op(), 21, 2)).code, 'ZAYAVKA_TOPILMADI');
  const ob = op(); assert.equal((await bogla(z1, 1001, ob)).ok, true); assert.equal(await bogi(z1), 1001);
  assert.equal((await bogla(z1, 1001, ob)).takror, true); assert.equal((await bogla(z1, 1004, ob)).code, 'OPERATION_ID_CONFLICT');
  assert.equal((await q1(`select md5(string_agg(t::text,'|' order by id)) h from public.t2_qator t`)).h, smetaOldin, 'smeta o\'zgarmaydi');

  // ── 8. Zanjir: to'g'ridan-to'g'ri so'rov
  const zanjir = (z, qid = null, a = 10, k = 1) => r('public.t2_zayavka_zanjir_v1($1,$2,$3,$4)', [a, k, z, qid]);
  await db.exec(`insert into public.t2_m29_hujjat (kompaniya_id, obyekt_id, davr, operation_id, bajardi) values (1,100,'2027-01','${op()}',10)`);
  const mh = Number((await r(`public.t2_skladga_yozish(1,'prixod',100,'mat',current_date,'Boshqa','t',5,null,null,null,null,$1,'x','x')`, [op()])).harakat_id);
  await db.query(`insert into public.t2_m29_chiqim_qator (kompaniya_id, obyekt_id, m29_hujjat_id, sklad_harakat_id, qator_id, ish_qator_id, miqdor, usul, kim) values (1,100,1,$1,1001,1000,null,'taqsimlanmagan',10)`, [mh]);
  let j = await zanjir(z1); assert.equal(j.ok, true); assert.equal(j.jami, 1); let c = j.zanjirlar[0];
  assert.deepEqual([Number(c.smeta.qator_id), c.smeta.manba, c.smeta.versiya_holat, c.smeta_noaniq], [1001, 'zayavka', 'faol', 0]);
  assert.equal(c.xaridlar.length, 1); assert.equal(c.xaridlar[0].holat, 'bekor'); assert.deepEqual(c.xaridlar[0].kirimlar.map(t => [t.bekor, num(t.miqdor), t.sabab]), [[true, 9, 'Boshqa mol kelgan'], [true, 10, 'Yana xato qabul']]);
  assert.equal(c.buyurtmalar, null); assert.equal(c.ombor_kirimlari, null); assert.equal(c.m29.length, 1); assert.equal(c.m29[0].miqdor, null, 'taqsimlanmagan miqdor — noma\'lum, 0 emas'); assert.equal(c.m29[0].davr, '2027-01');
  // Narx: prorabda accounting.write yo'q — xarid narxi berilmaydi va bu «noma'lum» bilan aralashmaydi.
  assert.deepEqual([c.xaridlar[0].narx, j.narx_ochiq.xarid], [null, false]);
  j = await zanjir(z1, null, 13); assert.deepEqual([num(j.zanjirlar[0].xaridlar[0].narx), j.narx_ochiq.xarid, j.narx_ochiq.buyurtma], [900000, true, false]);
  // Bog'lanmagan so'rov: nomi smetadagi bilan bir xil bo'lsa ham taxmin qilinmaydi.
  c = (await zanjir(z2)).zanjirlar[0]; assert.equal(c.smeta, null); assert.equal(c.m29, null); assert.equal(c.xaridlar.length, 2);
  assert.deepEqual(c.xaridlar.find(t => Number(t.id) === xb).kirimlar.map(t => t.bekor), [true, false]);
  // Almashtirilgan smeta qatori yashirilmaydi — belgisi bilan qaytadi.
  await db.exec(`update public.t2_qator set versiya_holat='almashtirilgan' where id=1001`); assert.equal((await zanjir(z1)).zanjirlar[0].smeta.versiya_holat, 'almashtirilgan'); await db.exec(`update public.t2_qator set versiya_holat='faol' where id=1001`);
  // Ruxsat: usta faqat o'z so'rovini; begona kompaniya hech narsani.
  assert.equal((await zanjir(z1, null, 14)).code, 'PERMISSION_DENIED'); assert.equal((await zanjir(null, 1001, 14)).code, 'PERMISSION_DENIED');
  await db.query(`update public.t2_erp_taminot set requested_by='actor:14' where id=$1`, [zk]); assert.equal((await zanjir(zk, null, 14)).ok, true);
  await xato('select public.t2_zayavka_zanjir_v1(21,1,$1,null)', [z1], /AZO_EMAS/); assert.equal((await zanjir(z1, null, 21, 2)).code, 'ZAYAVKA_TOPILMADI'); assert.equal((await zanjir(null, 1001, 21, 2)).code, 'QATOR_TOPILMADI');
  assert.equal((await zanjir(null, null)).code, 'ZANJIR_KIRISH'); assert.equal((await zanjir(z1, 1001)).code, 'ZANJIR_KIRISH');

  // ── 9. «Maydon» talabnomasi; markaziy ombor kirimi so'rov raqami bilan
  const zm = await sorov('Sement', 3); await db.query(`insert into public.t2_maydon_material_sorov (kompaniya_id, obyekt_id, ish_qator_id, resurs_qator_id, zayavka_id, nomi, miqdor, kim) values (1,100,1000,1005,$1,'Sement',3,10)`, [zm]);
  await db.query(`insert into public.t2_sklad_harakat (kompaniya_id, operatsiya, sana, nomi, birligi, obyomi, izoh, manba, c11_sklad_id) values (1,'prixod',current_date,'Sement','t',2,'Накладная № 7; заявка №${zm}','ombor_prixod_v1',9),
    (1,'prixod',current_date,'Sement','t',1,'заявка №${zm}9','ombor_prixod_v1',9)`);
  c = (await zanjir(zm)).zanjirlar[0]; assert.deepEqual([Number(c.smeta.qator_id), c.smeta.manba, c.xaridlar, c.m29], [1005, 'maydon', null, null]);
  assert.deepEqual(c.ombor_kirimlari.map(t => [num(t.miqdor), t.bekor]), [[2, false]], 'raqami boshqa so\'rov (…9) aralashmaydi');
  assert.equal((await bogla(zm, 1004)).ok, true); assert.equal((await zanjir(zm)).zanjirlar[0].smeta.manba, 'zayavka', 'odam tanlagani ustun');
  assert.equal((await zanjir(null, 1005)).jami, 0); assert.equal((await zanjir(null, 1004)).jami, 1);
  assert.equal((await bogla(zm, null)).ok, true); assert.equal(await bogi(zm), null); assert.equal((await zanjir(null, 1005)).jami, 1);

  // ── 10. Buyurtma (tender qatori orqali smeta): kirim id bilan; zayavkasiz buyurtma alohida; ikki xil qator — noaniq
  const zb = await sorov('Rigel', 4);
  await db.query(`insert into public.t2_birja_rfq_qator (kompaniya_id, rfq_id, qator_no, nom, birlik, miqdor, zayavka_id, smeta_qator_id) values (1,1,1,'Rigel','dona',4,$1,1005),(1,1,2,'Rigel 2','dona',1,null,1005)`, [zb]);
  const bcols = (await db.query(`select column_name c, data_type t from information_schema.columns where table_name='t2_buyurtma' and is_nullable='NO' and column_default is null and is_identity='NO'`)).rows.map(x => x.c);
  const qiymat = { kompaniya_id: '1', ijrochi_kompaniya_id: '3', aloqa_id: '1', obyekt_id: '100', tur: `'material'`, holat: `'topshirildi'`, nom: `'Rigel'`, yaratdi_actor_id: '10', operation_id: `'${op()}'`, bosqich: `'yetkazildi'` };
  const ust = [...new Set([...bcols, 'obyekt_id', 'holat'])]; for (const u of ust) assert.ok(qiymat[u], 't2_buyurtma majburiy ustuni: ' + u);
  await db.exec(`insert into public.t2_buyurtma (${ust.join(',')}) values (${ust.map(u => qiymat[u]).join(',')})`);
  await db.query(`insert into public.t2_buyurtma_qator (kompaniya_id, buyurtma_id, qator_no, nom, birlik, miqdor, narx, zayavka_id, rfq_qator_id) values (1,1,1,'Rigel','dona',4,750,$1,1),(1,1,2,'Rigel 2','dona',1,null,null,2)`, [zb]);
  await db.exec(`insert into public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, manba, buyurtma_id, buyurtma_qator_id) values (1,100,'prixod',current_date,'Rigel','dona',4,'buyurtma_qabul_v1',1,1)`);
  j = await zanjir(zb); c = j.zanjirlar[0]; assert.deepEqual([Number(c.smeta.qator_id), c.smeta.manba, c.xaridlar], [1005, 'tender', null]);
  assert.deepEqual([c.buyurtmalar.length, c.buyurtmalar[0].yetkazuvchi, num(c.buyurtmalar[0].narx), c.buyurtmalar[0].kirimlar.length, c.buyurtmalar[0].kirimlar[0].bekor], [1, 'Yetkazuvchi MChJ', 750, 1, false]);
  assert.equal((await zanjir(zb, null, 12)).zanjirlar[0].buyurtmalar[0].narx, null, 'omborchida procurement.read yo\'q — narx berilmaydi');
  j = await zanjir(null, 1005); assert.deepEqual(j.zanjirlar.map(t => Number(t.zayavka.id)), [zb, zm]); assert.equal(j.zayavkasiz_buyurtmalar.length, 1); assert.deepEqual([j.zayavkasiz_buyurtmalar[0].narx, j.zayavkasiz_buyurtmalar[0].kirimlar], [null, null]);
  await db.query(`insert into public.t2_birja_rfq_qator (kompaniya_id, rfq_id, qator_no, nom, birlik, miqdor, zayavka_id, smeta_qator_id) values (1,1,3,'Rigel','dona',4,$1,1004)`, [zb]);
  c = (await zanjir(zb)).zanjirlar[0]; assert.deepEqual([c.smeta, c.smeta_noaniq], [null, 2]);

  // ── 11. Smeta qatori o'chsa so'rov qoladi, bog' uziladi
  assert.equal((await bogla(z2, 1004)).ok, true); await db.exec('delete from public.t2_birja_rfq_qator where smeta_qator_id=1004; delete from public.t2_qator where id=1004'); assert.equal(await bogi(z2), null);

  // ── 12. Rollback: qo'shilgani ketadi, qaytarilgan kirimlar va qoldiq qoladi
  const bekorSoni = (await q1(`select count(*)::int n from public.t2_sklad_harakat where holat='bekor'`)).n; assert.equal(bekorSoni, 6);
  await db.exec(await tanasi(MIG + '.rollback.sql'));
  const oxirFn = (await db.query(`select p.oid::regprocedure::text n, md5(p.prosrc) h from pg_proc p where pronamespace='public'::regnamespace order by 1`)).rows; assert.deepEqual(oxirFn, oldinFn);
  assert.equal((await q1(`select pg_get_viewdef('public.t2_korzinka'::regclass) d`)).d, korzinkaOldin.def); assert.equal((await q1(`select count(*)::int n from pg_trigger where tgname like 't2_zayavka_kirim_qoriq%'`)).n, 0);
  assert.equal((await q1(`select count(*)::int n from information_schema.columns where column_name in ('storno_tarix','smeta_qator_id') and table_name in ('t2_zayavka_xarid','t2_erp_taminot')`)).n, 0);
  assert.equal((await q1(`select count(*)::int n from public.t2_sklad_harakat where holat='bekor'`)).n, bekorSoni);
  await db.exec('rollback');
  console.log('zayavka-xarid-storno-pglite: OK');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await db.close();
}
