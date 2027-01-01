// Local synthetic-only test: xodimga hisobot sharti bilan berilgan naqd pul (20270304110500_t2_bux_hisobdor_v1).
// Real ma'lumot yo'q, prodga ulanmaydi. HAMMA haqiqiy migratsiya (lib/pto-oylik.mjs).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/hisobdor-pglite.mjs
// Asosiy da'vo: kassadan chiqqan pul, xarajat va ombor har biri BIR marta sanaladi; xodimdagi qoldiq = jurnaldagi 4230 saldosi.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, S, sql, one, rpc, ok: chaqir, op } = await ptoDunyo();
let soni = 0; const ok = (m) => { soni++; console.log('ok', m); };
const NOM = '20270304110500_t2_bux_hisobdor_v1';
const fayl = (q) => readFile(migratsiya(`${NOM}${q}.sql`), 'utf8');
await db.exec(await fayl('.rollback')); assert.equal((await one(`select to_regclass('public.t2_bux_hisobdor_hisobot') t`)).t, null);
await db.exec(await fayl('')); await db.exec(await fayl('')); await db.exec(await fayl('.acceptance')); ok('rollback, qayta va takror qo‘llash, acceptance');
await db.exec('create unique index if not exists t2_xarajat_operation_id_uniq on public.t2_xarajat (operation_id) where operation_id is not null');

const bux = S.u.bugalter, B = { p_actor_id: bux, p_kompaniya_id: S.k };
await chaqir('t2_bux_boshlash_v1', { ...B, p_operation_id: op() });
assert.equal((await one(`select count(*)::int n from t2_bux_hisob where kompaniya_id = $1 and kod = '4230' and faol`, [S.k])).n, 1); ok('yangi kompaniyada 4230 hisobi bor');
const kadr = async (ism, k = S.k) => (await one(`insert into t2_kadr_mustaqil(kompaniya_id, ism_sharif, lavozim) values ($1, $2, 'xodim') returning id`, [k, ism])).id;
const k1 = await kadr('Sinov Birinchi'), k2 = await kadr('Sinov Ikkinchi');
const yoz = (j, o = op(), actor = bux, k = S.k) => rpc('t2_bux_hisobdor_yoz_v1', { p_kompaniya_id: k, p_actor_id: actor, p_operation_id: o, p_data: { j } });
const yaxshi = async (j, o) => { const v = await yoz(j, o); assert.equal(v.ok, true, JSON.stringify(v)); return v; };
const rad = async (j, kod, q) => { const v = await yoz(j); assert.equal(v.ok, false); assert.equal(v.code, kod, JSON.stringify(v)); if (q) assert.equal(v.qator, q); return v; };
const yopiq = async (p, kim = '') => { const v = await p; assert.equal(v.ok, false, `${kim}: ${JSON.stringify(v)}`); assert.match(String(v.rad), /BUX_RUXSAT|NOT_MEMBER|FORBIDDEN|a'zosi emas|permission/i, kim); };
const korish = (k = null, actor = bux) => rpc('t2_bux_hisobdor_v1', { p_kompaniya_id: S.k, p_actor_id: actor, p_kadr_id: k });
const qoldiq = async (k) => tiyinli((await korish()).xodimlar.find((x) => Number(x.kadr_id) === Number(k)).qoldiq);
const tiyinli = (x) => Math.round(Number(x) * 100) / 100;
const saldo = async (kod) => tiyinli((await one(`select coalesce(sum(case when dt_kod = $2 then summa else 0 end) - sum(case when kt_kod = $2 then summa else 0 end), 0) s from t2_bux_provodka where kompaniya_id = $1 and (dt_kod = $2 or kt_kod = $2)`, [S.k, kod])).s);
const teng = async () => { const v = await korish(); assert.equal(Number(v.jami) + Number(v.xodimsiz_jami), Number(v.jurnal), JSON.stringify(v)); assert.equal(Number(v.boshqa_yozuv), 0); };
const sync = () => chaqir('t2_bux_avto_provodka_v1', { ...B, p_dry: false, p_operation_id: op() });
const xarajatJami = async () => Number((await one(`select coalesce(sum(summa), 0) s from t2_xarajat where kompaniya_id = $1 and holat = 'faol'`, [S.k])).s);

// ── 1. Kassadan berish va qaytarish ──
await chaqir('t2_bux_kassa_yoz_v1', { ...B, p_tur: 'kirim', p_sana: '2026-11-01', p_summa: 20000000, p_qarshi: '6310', p_kontragent_id: null, p_shartnoma_id: null, p_obyekt_id: null, p_asos: 'sinov kirimi', p_operation_id: op(), p_tasdiq: false });
const o1 = op(); let v = await yaxshi({ amal: 'order', tur: 'chiqim', sana: '2026-11-02', summa: '3000000', kadr_id: k1, asos: 'mayda xarid' }, o1);
assert.equal(Number(v.xodimda), 3000000);
const qayta = await yaxshi({ amal: 'order', tur: 'chiqim', sana: '2026-11-02', summa: '3000000', kadr_id: k1, asos: 'mayda xarid' }, o1); assert.equal(Number(qayta.id), Number(v.id)); assert.equal(await qoldiq(k1), 3000000);
assert.equal((await yoz({ amal: 'order', tur: 'chiqim', sana: '2026-11-02', summa: '3000000', kadr_id: k2 }, o1)).code, 'OPERATION_ID_BAND');
await yaxshi({ amal: 'order', tur: 'chiqim', sana: '2026-11-10', summa: '2000000', kadr_id: k1, asos: 'ikkinchi' });
assert.equal(await saldo('5010'), 15000000); assert.equal(await saldo('4230'), 5000000); assert.equal(await xarajatJami(), 0);
ok('pul berildi: kassa kamaydi, xodimda ko‘rinadi, xarajat emas; takror yuborish bir marta');
await rad({ amal: 'order', tur: 'kirim', sana: '2026-11-11', summa: '6000000', kadr_id: k1, tasdiq: true }, 'QAYTIM_KOP');
await rad({ amal: 'order', tur: 'kirim', sana: '2026-11-11', summa: '1.005', kadr_id: k1 }, 'KASSA_MAYDON');
await rad({ amal: 'order', tur: 'chiqim', sana: '2026-11-11', summa: '100', kadr_id: 999999 }, 'KADR_YOQ');
await yaxshi({ amal: 'order', tur: 'kirim', sana: '2026-11-12', summa: '500000', kadr_id: k1, asos: 'qaytim' });
assert.equal(await qoldiq(k1), 4500000); await teng(); ok('qaytim qoldiqni kamaytiradi; ortiqcha qaytim tasdiq so‘raydi');

// ── 2. Xodimi ko'rsatilmagan eski order ──
const es = await chaqir('t2_bux_kassa_yoz_v1', { ...B, p_tur: 'chiqim', p_sana: '2026-11-03', p_summa: 700000, p_qarshi: '4230', p_kontragent_id: null, p_shartnoma_id: null, p_obyekt_id: null, p_asos: 'xodimsiz', p_operation_id: op(), p_tasdiq: false });
v = await korish(); assert.equal(v.xodimsiz.length, 1); assert.equal(Number(v.xodimsiz_jami), 700000); await teng();
const boshqa = await one(`select id from t2_bux_kassa_order where qarshi_hisob = '6310'`);
await rad({ amal: 'bogla', order_id: boshqa.id, kadr_id: k2 }, 'ORDER_HISOBDOR_EMAS');
await yaxshi({ amal: 'bogla', order_id: es.id, kadr_id: k2 }); v = await korish(); assert.equal(v.xodimsiz.length, 0); assert.equal(await qoldiq(k2), 700000); await teng();
ok('xodimsiz order ko‘rinib turadi va keyin xodimga bog‘lanadi');

// ── 3. Chek bilan hisobot: yangi xarajat, oldin yozilgan xarajat, ofis xarajati ──
const eskiX = (await chaqir('t2_xarajat_kirit_v1', { ...B, p_obyekt_id: S.o, p_shartnoma_id: null, p_sana: '2026-11-05', p_kat: 'МАШ', p_summa: 400000, p_hujjat_ref: 'sinov', p_izoh: null, p_operation_id: op() })).xarajat_id;
await sync(); const x2010 = await saldo('2010'), oldinX = await xarajatJami();
const chek = (o) => ({ chek_raqam: '1', chek_sana: '2026-11-06', summa: '100000', ...o });
// «Boshqa» xarajat hisobini buxgalter hali belgilamagan: taxmin qilinmaydi, rad etiladi; belgilagach yoziladi.
await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-15', cheklar: [chek({ tur: 'yangi', kat: 'OTK', obyekt_id: S.o })] }, 'QOIDA_OCHIRILGAN', 1);
await sql(`insert into t2_bux_moslik(kompaniya_id, kalit, dt_kod, kt_kod) values ($1, 'xarajat.otk', '2010', '6010') on conflict (kompaniya_id, kalit) do update set dt_kod = '2010', kt_kod = '6010'`, [S.k]);
await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-15', cheklar: [chek({ tur: 'yangi', kat: 'OTK', obyekt_id: S.o }), chek({ tur: 'yangi', kat: 'ЧЕЛ', obyekt_id: S.o })] }, 'MEHNAT_OYLIKDA', 2);
await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-15', cheklar: [chek({ tur: 'yangi', kat: 'МАТ', obyekt_id: S.o })] }, 'MATERIAL_OMBORDA', 1);
await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-15', cheklar: [chek({ tur: 'yangi', kat: 'SUB', obyekt_id: S.o })] }, 'SUB_SHARTNOMADA', 1);
for (const d of ['5010', '2010', '1010', '6010', '6710', '4220', '4230', '4010']) await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-15', cheklar: [chek({ tur: 'hisob', dt_kod: d, izoh: 'sinov' })] }, 'HISOB_NOTOGRI', 1);
await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-15', cheklar: [chek({ tur: 'xarajat', xarajat_id: eskiX, summa: '400001' })] }, 'HUJJATDAN_KOP', 1);
await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-15', cheklar: [chek({ tur: 'xarajat', xarajat_id: eskiX, summa: '300000' }), chek({ tur: 'xarajat', xarajat_id: eskiX, summa: '200000', chek_raqam: '2' })] }, 'HUJJATDAN_KOP', 2);
await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-15', cheklar: [chek({ tur: 'yangi', kat: 'OTK', obyekt_id: S.o, chek_sana: '2026-11-16' })] }, 'CHEK_SANA', 1);
await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-15', cheklar: [chek({ tur: 'yangi', kat: 'OTK', obyekt_id: 999999 })] }, 'OBYEKT_YOQ', 1);
assert.equal(await xarajatJami(), oldinX); ok('mehnat, material, subpudrat, pul va qarz hisoblari avans hisobotidan kirmaydi; rad etilganda hech narsa yozilmaydi');

const ofis = (await one(`select kod from t2_bux_hisob where kompaniya_id = $1 and kod like '94%' and faol order by kod limit 1`, [S.k])).kod;
const hop = op(), hj = { amal: 'hisobot', kadr_id: k1, sana: '2026-11-15', izoh: 'noyabr', cheklar: [chek({ tur: 'yangi', kat: 'OTK', obyekt_id: S.o, summa: '250000.50', izoh: 'mayda asbob' }), chek({ tur: 'xarajat', xarajat_id: eskiX, summa: '400000', chek_raqam: '2' }), chek({ tur: 'hisob', dt_kod: ofis, summa: '90000', chek_raqam: '3', izoh: 'ofis uchun' })] };
const h1 = await yaxshi(hj, hop); assert.equal(Number(h1.summa), 740000.5); assert.equal(h1.raqam, 1);
const h1t = await yaxshi(hj, hop); assert.equal(h1t.takror, true); assert.equal(Number(h1t.id), Number(h1.id));
await sync(); await sync();
assert.equal(await xarajatJami(), tiyinli(oldinX + 250000.5)); assert.equal(await saldo('2010'), tiyinli(x2010 + 250000.5)); assert.equal(await saldo(ofis), 90000);
assert.equal(await qoldiq(k1), tiyinli(4500000 - 740000.5)); await teng();
assert.equal(await saldo('6010'), 0); // ikkala xarajatning qarz tomoni avans bilan yopildi
ok('yangi xarajat bir marta ochiladi, oldin yozilgani qayta ochilmaydi, obyekt tannarxi va jurnal bir xil');

// ── 4. Shubhali holatlar tasdiqsiz o'tmaydi ──
v = await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-16', cheklar: [chek({ tur: 'hisob', dt_kod: ofis, summa: '90000', chek_raqam: '3', izoh: 'ofis uchun' })] }, 'SHUBHA'); assert.deepEqual(v.shubha.map((x) => x.kod), ['TAKROR_CHEK']);
v = await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-16', cheklar: [chek({ tur: 'yangi', kat: 'OTK', obyekt_id: S.o, summa: '250000.5', chek_raqam: '9', chek_sana: '2026-11-08' })] }, 'SHUBHA'); assert.deepEqual(v.shubha.map((x) => x.kod), ['OXSHASH_XARAJAT']);
v = await rad({ amal: 'hisobot', kadr_id: k2, sana: '2026-11-16', tasdiq: ['TAKROR_CHEK'], cheklar: [chek({ tur: 'hisob', dt_kod: ofis, summa: '800000', chek_raqam: '77', izoh: 'ofis uchun' })] }, 'SHUBHA'); assert.deepEqual(v.shubha.map((x) => x.kod), ['QOLDIQDAN_KOP']);
const h2 = await yaxshi({ amal: 'hisobot', kadr_id: k2, sana: '2026-11-16', tasdiq: ['QOLDIQDAN_KOP'], cheklar: [chek({ tur: 'hisob', dt_kod: ofis, summa: '800000', chek_raqam: '77', izoh: 'ofis uchun' })] });
assert.equal(await qoldiq(k2), tiyinli(-100000)); await teng(); ok('takror chek, o‘xshash xarajat va qoldiqdan ko‘p sarf tasdiq so‘raydi; xodim o‘z pulidan sarflasa minus ko‘rinadi');

// ── 5. Ombor kirimi: qarzga yozilgani qarzni yopadi, yozilmagani omborga kiradi ──
const sh = (await chaqir('t2_shartnoma_saqla_v2', { p_actor_id: S.u.boss, p_kompaniya_id: S.k, p_id: null, p_kutilgan_versiya: null, p_malumot: { j: { raqam: 'YET-9', nom: 'Yetkazuvchi', loyiha_id: S.loyiha, asosiy: false, turi: 'yetkazib berish' } },
  p_tomonlar: { j: [{ rol: 'pudratchi', nom: 'Sinov Yetkazuvchi', inn: '222222222' }] }, p_obyektlar: { j: [S.o] }, p_operation_id: op() })).id;
await sql(`insert into t2_kontragent(kompaniya_id, nom, inn) values ($1, 'Sinov Yetkazuvchi', '222222222')`, [S.k]);
const kirim = async (nomi, m, narx, qarz) => {
  const h = (await one(`insert into t2_sklad_harakat(kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, narx, holat, manba) values ($1, $2, 'prixod', 'mat', '2026-11-07', $3, 'm3', $4, $5, 'faol', 'sinov') returning id`, [S.k, S.o, nomi, m, narx])).id;
  if (qarz) await sql(`insert into t2_qarz_asos(kompaniya_id, shartnoma_id, tur, sana, nomi, summa, sklad_harakat_id, operation_id) values ($1, $2, 'yetkazib_berish', '2026-11-07', $3, $4::numeric * $5::numeric, $6, $7)`, [S.k, sh, nomi, m, narx, h, op()]);
  return h;
};
const q1 = await kirim('Taxta', 10, 50000, true), n1 = await kirim('Mix', 5, 20000, false), n0 = await kirim('Sim', 5, null, false);
await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-17', cheklar: [chek({ tur: 'ombor', harakat_id: q1, summa: '500000', chek_raqam: '20' })] }, 'KIRIM_JURNALDA_YOQ', 1);
await sync(); const qarz = await saldo('6010'), ombor = await saldo('1010'); assert.equal(qarz, -500000);
await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-17', cheklar: [chek({ tur: 'ombor', harakat_id: q1, summa: '500001', chek_raqam: '20' })] }, 'HUJJATDAN_KOP', 1);
v = await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-17', cheklar: [chek({ tur: 'ombor', harakat_id: n1, summa: '90000', chek_raqam: '21' }), chek({ tur: 'ombor', harakat_id: n0, summa: '30000', chek_raqam: '22' })] }, 'SHUBHA'); assert.deepEqual(v.shubha.map((x) => x.kod), ['SUMMA_FARQ', 'NARXSIZ_KIRIM']);
const h3 = await yaxshi({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-17', cheklar: [chek({ tur: 'ombor', harakat_id: q1, summa: '500000', chek_raqam: '20' }), chek({ tur: 'ombor', harakat_id: n1, summa: '100000', chek_raqam: '21' })] });
await sync(); assert.equal(await saldo('6010'), 0); assert.equal(await saldo('1010'), tiyinli(ombor + 100000)); await teng();
const qp = await one(`select kontragent_id, shartnoma_id from t2_bux_provodka where kompaniya_id = $1 and manba_tur = 'hisobdor' and dt_kod = '6010' and shartnoma_id is not null`, [S.k]); assert.equal(Number(qp.shartnoma_id), Number(sh)); assert.ok(qp.kontragent_id);
await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-18', cheklar: [chek({ tur: 'ombor', harakat_id: q1, summa: '1', chek_raqam: '23' })] }, 'HUJJATDAN_KOP', 1);
ok('qarzga yozilgan kirim qarzni yopadi (ombor ikki marta kirim bo‘lmaydi), qarzsiz kirim omborga bir marta kiradi');
await sql(`insert into t2_qarz_asos(kompaniya_id, shartnoma_id, tur, sana, nomi, summa, sklad_harakat_id, operation_id) values ($1, $2, 'yetkazib_berish', '2026-11-07', 'Mix', 100000, $3, $4)`, [S.k, sh, n1, op()]);
v = await korish(k1); assert.deepEqual(v.hisobotlar.flatMap((h) => h.cheklar).filter((c) => c.keyin_qarzga).map((c) => Number(c.harakat_id)), [Number(n1)]);
await sql(`delete from t2_qarz_asos where sklad_harakat_id = $1`, [n1]); ok('hisobotdan keyin qarzga yozilgan kirim belgilanadi');

// ── 6. Ekran va eng eski pul ──
v = await korish(k1); assert.equal(v.orderlar.length, 3); assert.equal(v.hisobotlar.length, 2); assert.ok(v.kirimlar.every((x) => ![q1, n1].map(Number).includes(Number(x.id))));
const x1 = v.xodimlar.find((x) => Number(x.kadr_id) === Number(k1)); assert.equal(Number(x1.qoldiq), 4500000 - 740000.5 - 600000); assert.equal(x1.eng_eski, '2026-11-02');
await yaxshi({ amal: 'order', tur: 'kirim', sana: '2026-11-19', summa: '2000000', kadr_id: k1 }); assert.equal((await korish()).xodimlar.find((x) => Number(x.kadr_id) === Number(k1)).eng_eski, '2026-11-10');
assert.equal((await korish()).xodimlar.find((x) => Number(x.kadr_id) === Number(k2)).eng_eski, null); ok('eng eski yopilmagan berish sanasi');

// ── 7. Bekor qilish ──
const oldin = { x: await xarajatJami(), q: await qoldiq(k1), c: await saldo('2010') };
await yaxshi({ amal: 'hisobot_bekor', id: h1.id }); await sync();
assert.equal(await xarajatJami(), tiyinli(oldin.x - 250000.5)); assert.equal(await saldo('2010'), tiyinli(oldin.c - 250000.5)); assert.equal(await qoldiq(k1), tiyinli(oldin.q + 740000.5)); assert.equal(await saldo(ofis), 800000); await teng();
await rad({ amal: 'hisobot_bekor', id: h1.id }, 'ALLAQACHON_BEKOR');
assert.equal((await one('select holat from t2_xarajat where id = $1', [eskiX])).holat, 'faol'); ok('bekor: o‘zi ochgan xarajat qaytadi, oldin yozilgani qoladi, jurnal storno');
const h1y = await yaxshi({ ...hj, sana: '2026-11-20' }); assert.equal(h1y.raqam, 4); ok('bekor qilingandan keyin qayta yozsa bo‘ladi, raqam takrorlanmaydi');

// ── 8. Yopiq oy ──
await sql(`insert into t2_bux_davr(kompaniya_id, oy, holat) values ($1, '2026-10-01', 'yopiq')`, [S.k]);
await rad({ amal: 'hisobot', kadr_id: k1, sana: '2026-10-20', cheklar: [chek({ tur: 'hisob', dt_kod: ofis, izoh: 'ofis', chek_sana: '2026-10-19', chek_raqam: '40' })] }, 'DAVR_YOPIQ');
await yaxshi({ amal: 'hisobot', kadr_id: k1, sana: '2026-11-21', cheklar: [chek({ tur: 'yangi', kat: 'МАШ', obyekt_id: S.o, summa: '11000', chek_sana: '2026-10-30', chek_raqam: '41' })] });
assert.equal((await one(`select sana::text s from t2_xarajat where kompaniya_id = $1 and summa = 11000`, [S.k])).s, '2026-11-21');
await sql(`insert into t2_bux_davr(kompaniya_id, oy, holat) values ($1, '2026-11-01', 'yopiq')`, [S.k]);
await rad({ amal: 'hisobot_bekor', id: h3.id }, 'DAVR_YOPIQ'); await sql(`delete from t2_bux_davr where kompaniya_id = $1`, [S.k]);
ok('yopiq oyga yozilmaydi; kech kelgan chek xarajati hisobot oyiga tushadi');

// ── 9. Ruxsat va begona kompaniya ──
for (const u of ['pto', 'prorab', 'kuzatuvchi']) {
  await yopiq(korish(null, S.u[u]), u);
  for (const j of [{ amal: 'order', tur: 'chiqim', sana: '2026-11-02', summa: '1', kadr_id: k1 }, { amal: 'bogla', order_id: es.id, kadr_id: k1 }, hj, { amal: 'hisobot_bekor', id: h3.id }])
    await yopiq(yoz(j, op(), S.u[u]), u);
}
const bk = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Begona', 'Begona', 'BEGN', true) returning id`)).id, bkadr = await kadr('Begona xodim', bk);
await rad({ amal: 'order', tur: 'chiqim', sana: '2026-11-02', summa: '100', kadr_id: bkadr }, 'KADR_YOQ');
await rad({ ...hj, kadr_id: bkadr }, 'KADR_YOQ'); await rad({ amal: 'bogla', order_id: es.id, kadr_id: bkadr }, 'KADR_YOQ');
await yopiq(yoz(hj, op(), bux, bk)); ok('prorab, PTO va kuzatuvchiga yopiq; begona kompaniya xodimi ishlatilmaydi');

// ── 10. Hujjat nomi va rollback to'sig'i ──
const nom = await one(`select public._t2_bux_hujjat_nomi($1, 'hisobdor', (select max(c.id) from t2_bux_hisobdor_chek c)) n`, [S.k]); assert.match(nom.n, /^Avans hisoboti №\d+\/2026: Sinov Birinchi$/);
await assert.rejects(db.exec(await fayl('.rollback')), /HISOBDOR_MALUMOT_BOR/); await db.exec('rollback'); await teng(); ok('jurnalda hujjat nomi; rollback hisobotlarni jimgina o‘chirmaydi');
console.log(`hisobdor-pglite: ${soni} ok`);
