// Local synthetic-only contract test: 20270304110000_t2_tr_mashina_tannarx_v1 (real ma'lumot yo'q, prodga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/mashina-tannarx-pglite.mjs
// HAMMA haqiqiy migratsiya (lib/pto-oylik.mjs). Tekshiriladi: akt/reys -> xarajat -> tannarx zanjiri, ikki marta sanalmaslik, noma'lum narx, yopiq oy, ruxsat, rollback.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, S, sql, one, rpc, op } = await ptoDunyo();
let soni = 0; const ok = (m) => { soni++; console.log('ok', m); };
const NOM = '20270304110000_t2_tr_mashina_tannarx_v1';
const fayl = (q) => readFile(migratsiya(`${NOM}${q}.sql`), 'utf8');
await db.exec(await fayl('')); await db.exec(await fayl('.acceptance')); ok('migratsiya qayta qo‘llanadi, acceptance o‘tadi');

const bux = S.u.bugalter;
const oqi = (kim = bux, o = S.o) => rpc('t2_tr_mashina_tannarx_v1', { p_kompaniya_id: S.k, p_actor_id: kim, p_obyekt_id: o });
const yoz = (tur, id, tasdiq = null, kim = bux, k = S.k, o = op()) => rpc('t2_tr_mashina_xarajat_v1', { p_kompaniya_id: k, p_actor_id: kim, p_operation_id: o, p_data: { j: { tur, id, ...(tasdiq ? { tasdiq } : {}) } } });
const tannarx = async () => { const v = await rpc('t2_pul_tannarx_v1', { p_kompaniya_id: S.k, p_actor_id: bux }); const o = v.obyektlar.find((x) => Number(x.obyekt_id) === Number(S.o)); return Number(o?.xarajat_kesim?.['МАШ'] ?? 0); };
const xarajatSoni = async () => Number((await one(`select count(*) n from t2_xarajat where kompaniya_id = $1 and holat = 'faol' and kat = 'МАШ'`, [S.k])).n);
const top = (v, tur, id) => v.hujjatlar.find((x) => x.tur === tur && Number(x.id) === Number(id));

// ── Dunyo: tashqi texnika egasi, o'z mashinasi, aktlar va reyslar ──
const egasi = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Texnika Egasi', 'Texnika Egasi', 'TEXN', true) returning id`)).id;
const aloqa = (await one(`insert into t2_tomon_aloqa(taklif_kompaniya_id, taklif_rol, qabul_kompaniya_id, qabul_rol, holat, taklif_actor_id) values ($1, 'bosh_pudratchi', $2, 'texnika_ijarachi', 'faol', $3) returning id`, [S.k, egasi, S.u.boss])).id;
const mashina = async (nom, raqam) => (await one(`insert into t2_tr_mashina(kompaniya_id, nomi, davlat_raqami, turi) values ($1, $2, $3, 'samosval') returning id`, [S.k, nom, raqam])).id;
const oz1 = await mashina('KamAZ sinov', '85A111AA'), oz2 = await mashina('Kran sinov', '85B222BB');
const ijara = async ({ eg = egasi, m = null, nom = 'Ekskavator sinov', raqam = '85E333EE', narx = 250000 }) => (await one(
  `insert into t2_texnika_ijara(kompaniya_id, egasi_kompaniya_id, aloqa_id, obyekt_id, mashina_id, mashina_nom, davlat_raqami, tarif_birlik, narx, boshlanish, kim_actor)
   values ($1, $2, $3, $4, $5, $6, $7, 'soat', $8, '2026-09-01', $9) returning id`, [S.k, eg, eg === S.k ? null : aloqa, S.o, m, nom, raqam, narx, S.u.pto])).id;
const kun = (i, sana, soat, imzo = true) => sql(`insert into t2_texnika_ijara_kun(ijara_id, sana, soat, yozgan_actor, yozgan_kompaniya_id, operation_id, imzolagan_actor, imzolandi) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
  [i, sana, soat, S.u.pto, S.k, op(), imzo ? S.u.prorab : null, imzo ? '2026-12-01T00:00:00Z' : null]);
const akt = async (i, oy, soat, narx, holat = 'qabul') => (await one(`insert into t2_texnika_ijara_akt(ijara_id, oy, soat_jami, kunlar, miqdor, tarif_birlik, narx, summa, qqs_foiz, holat, kim_actor) values ($1, $2, $3, 1, $3, 'soat', $4, $5, 12, $6, $7) returning id`,
  [i, oy, soat, narx, soat * narx, holat, S.u.pto])).id;
let rn = 0;
const reys = async (m, sana, jami, { toliq = true, yet = [] } = {}) => {
  const r = (await one(`insert into t2_tr_reys(kompaniya_id, raqam, holat, sana, mashina_id, tannarx) values ($1, $2, 'yopildi', $3, $4, $5) returning id`, [S.k, `R-${++rn}`, sana, m, JSON.stringify({ jami, toliq, yetishmaydi: yet, km: 40, soat: 3 })])).id;
  return { r, q: (await one(`insert into t2_tr_taqsim(reys_id, kompaniya_id, obyekt_id, ulush, summa_qqs_siz, asos) values ($1, $2, $3, 1, $4, 'teng') returning id`, [r, S.k, S.o, jami])).id };
};

// 1. Tashqi ijara akti: qabul qilingunча yozilmaydi, qabul qilingach bir marta yoziladi va tannarxga aynan shu summa kiradi
const i1 = await ijara({}); await kun(i1, '2026-09-10', 8);
const a1 = await akt(i1, '2026-09-01', 8, 250000, 'yuborilgan');
assert.equal(top(await oqi(), 'ijara', a1).holat, 'tasdiqlanmagan');
assert.equal((await yoz('ijara', a1)).code, 'AKT_QABUL_QILINMAGAN');
await sql(`update t2_texnika_ijara_akt set holat = 'qabul' where id = $1`, [a1]);
const t0 = await tannarx();
let v = await oqi(); assert.equal(top(v, 'ijara', a1).holat, 'yozilmagan'); assert.deepEqual(top(v, 'ijara', a1).shubha, []);
assert.equal(Number(v.obyektlar[0].yozilmagan.summa), 2000000); assert.equal(await tannarx(), t0);
const o1 = op(); const n1 = await yoz('ijara', a1, null, bux, S.k, o1);
assert.equal(n1.ok, true, JSON.stringify(n1)); assert.equal(n1.sana, '2026-09-30');
assert.equal(await tannarx(), t0 + 2000000);
assert.equal((await yoz('ijara', a1, null, bux, S.k, o1)).takror, true); assert.equal((await yoz('ijara', a1)).takror, true);
assert.equal(await tannarx(), t0 + 2000000); assert.equal(await xarajatSoni(), 1);
v = await oqi(); assert.equal(top(v, 'ijara', a1).holat, 'yozilgan'); assert.equal(v.obyektlar[0].yozilmagan.soni, 0); assert.equal(v.qolda.length, 0);
ok('ijara akti: qabuldan oldin yozilmaydi, keyin bir marta, tannarx aynan akt summasiga oshadi');

// 2. Xarajat bekor qilinsa akt yana yozilmagan bo'ladi va qayta yozish yangi qator beradi
assert.equal((await rpc('t2_xarajat_bekor_v1', { p_kompaniya_id: S.k, p_actor_id: bux, p_xarajat_id: n1.xarajat_id })).ok, true);
assert.equal(top(await oqi(), 'ijara', a1).holat, 'yozilmagan'); assert.equal(await tannarx(), t0);
const n1b = await yoz('ijara', a1); assert.equal(n1b.ok, true); assert.notEqual(n1b.xarajat_id, n1.xarajat_id); assert.equal(await tannarx(), t0 + 2000000);
ok('bekor qilingan xarajat qayta yoziladi, eski qator tirilmaydi');

// 3. Yopilgan reys: mavjud yo'l bilan bitta qator; eski RPC keyin chaqirilsa ham ikkilanmaydi
const r1 = await reys(oz1, '2026-10-05', 700000);
assert.equal((await yoz('reys', r1.q)).ok, true); assert.equal(await tannarx(), t0 + 2700000);
await rpc('t2_tr_xarajat_otkaz_v1', { p_kompaniya_id: S.k, p_actor_id: bux, p_operation_id: op(), p_data: { j: { id: r1.r } } });
assert.equal(await tannarx(), t0 + 2700000);
const x1 = (await one('select xarajat_id from t2_tr_taqsim where id = $1', [r1.q])).xarajat_id;
await rpc('t2_xarajat_bekor_v1', { p_kompaniya_id: S.k, p_actor_id: bux, p_xarajat_id: x1 }); assert.equal(await tannarx(), t0 + 2000000);
assert.equal((await yoz('reys', r1.q)).ok, true); assert.equal(await tannarx(), t0 + 2700000);
ok('yopilgan reys: bitta xarajat, eski yo‘l bilan ham ikkilanmaydi, bekordan keyin qayta yoziladi');

// 4. To'liq bo'lmagan reys: yetishmagani aytiladi, tasdiqsiz yozilmaydi
const r2 = await reys(oz1, '2026-10-06', 300000, { toliq: false, yet: ['yoqilgi'] });
v = await yoz('reys', r2.q); assert.equal(v.code, 'SHUBHA'); assert.deepEqual(v.shubha, ['TOLIQ_EMAS']);
assert.deepEqual(top(await oqi(), 'reys', r2.q).yetishmaydi, ['yoqilgi']);
assert.equal((await yoz('reys', r2.q, ['TOLIQ_EMAS'])).ok, true); assert.equal(await tannarx(), t0 + 3000000);
ok('tannarxi to‘liq bo‘lmagan reys tasdiq so‘raydi');

// 5. O'z mashinasi: ijara (ichki stavka) + reys bir oyda — ikki tomonda ham shubha; faqat ko'rilgan kodlar qabul qilinadi
const i2 = await ijara({ eg: S.k, m: oz2, nom: 'Kran sinov', raqam: '85B222BB', narx: 100000 }); await kun(i2, '2026-11-03', 10);
const a2 = await akt(i2, '2026-11-01', 10, 100000); const r3 = await reys(oz2, '2026-11-04', 400000);
await sql(`insert into t2_sklad_harakat(kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, narx, holat, manba) values ($1, $2, 'prixod', '2026-11-02', 'Дизельное топливо', 'л', 100, 9000, 'faol', 'sinov')`, [S.k, S.o]);
v = await yoz('ijara', a2); assert.equal(v.code, 'SHUBHA'); assert.deepEqual([...v.shubha].sort(), ['OZ_MASHINA', 'REYS_HAM_BOR', 'YOQILGI_KIRIM']);
assert.equal((await yoz('ijara', a2, ['OZ_MASHINA'])).code, 'SHUBHA');
v = await yoz('reys', r3.q); assert.deepEqual([...v.shubha].sort(), ['IJARA_HAM_BOR', 'YOQILGI_KIRIM']);
assert.equal(await tannarx(), t0 + 3000000);
assert.equal((await yoz('ijara', a2, ['OZ_MASHINA', 'REYS_HAM_BOR', 'YOQILGI_KIRIM'])).ok, true); assert.equal(await tannarx(), t0 + 4000000);
ok('bitta mashina ham ijarada, ham reysda bo‘lsa va yoqilg‘i kirimi bo‘lsa tasdiqsiz yozilmaydi');

// 6. Qo'lda yozilgan o'xshash xarajat (QQS bilan ham)
const i3 = await ijara({ nom: 'Avtokran sinov', raqam: '85K444KK', narx: 300000 }); await kun(i3, '2026-12-02', 5); const a3 = await akt(i3, '2026-12-01', 5, 300000);
const q1 = await rpc('t2_xarajat_kirit_v1', { p_kompaniya_id: S.k, p_actor_id: bux, p_obyekt_id: S.o, p_shartnoma_id: null, p_sana: '2026-12-20', p_kat: 'МАШ', p_summa: 1680000, p_hujjat_ref: 'faktura 12', p_izoh: 'kran', p_operation_id: op() }); assert.equal(q1.ok, true);
v = await oqi(); assert.deepEqual(top(v, 'ijara', a3).shubha, ['XARAJAT_OXSHASH']); assert.equal(v.qolda.length, 1); assert.equal(Number(v.obyektlar[0].qolda.summa), 1680000);
assert.equal((await yoz('ijara', a3)).code, 'SHUBHA');
ok('qo‘lda yozilgan o‘xshash mashina xarajati ko‘rsatiladi');

// 7. Noma'lum narx 0 emas; akt tuzilmagan imzoli soatlar; imzosizi hisoblanmaydi
const i4 = await ijara({ nom: 'Pogruzchik sinov', raqam: null, narx: 0 }); await kun(i4, '2026-12-03', 6); const a4 = await akt(i4, '2026-12-01', 6, 0);
const i5 = await ijara({ nom: 'Buldozer sinov', raqam: null, narx: 200000 }); await kun(i5, '2026-12-04', 7); await kun(i5, '2026-12-05', 3, false);
v = await oqi(); const h4 = top(v, 'ijara', a4); assert.equal(h4.holat, 'narxsiz'); assert.equal(h4.summa, null); assert.equal(h4.narx, null);
assert.equal((await yoz('ijara', a4)).code, 'NARXSIZ');
const h5 = top(v, 'ijara_kun', i5); assert.equal(h5.holat, 'aktsiz'); assert.equal(Number(h5.soat), 7); assert.equal(h5.summa, null);
assert.equal(v.obyektlar[0].narxsiz_soni, 1); assert.equal(v.obyektlar[0].aktsiz_soni, 1);
ok('stavkasi yo‘q akt va akti tuzilmagan soat noma’lum bo‘lib turadi, 0 deb qo‘shilmaydi');

// 8. Yopiq oy: xarajat bugungi sana bilan
const i6 = await ijara({ nom: 'Katok sinov', raqam: null, narx: 100000 }); await kun(i6, '2026-08-04', 4); const a6 = await akt(i6, '2026-08-01', 4, 100000);
await sql(`insert into t2_bux_davr(kompaniya_id, oy, holat) values ($1, '2026-08-01', 'yopiq')`, [S.k]);
v = await yoz('ijara', a6); assert.equal(v.ok, true, JSON.stringify(v)); assert.equal(v.yopiq_oy, true);
assert.equal((await one(`select sana = (now() at time zone 'Asia/Tashkent')::date b from t2_xarajat where id = $1`, [v.xarajat_id])).b, true);
ok('buxgalteriya yopgan oyga yozilmaydi: xarajat joriy sanaga tushadi');

// 9. Ruxsat: prorab o'qiy olmaydi, PTO o'qiydi-yu yozolmaydi, boshqa kompaniya ko'rmaydi
assert.match((await oqi(S.u.prorab)).rad ?? '', /PERMISSION_DENIED/);
const pto = await oqi(S.u.pto); if (pto.ok) assert.equal(pto.yozish, false); else assert.match(pto.rad, /PERMISSION|RUXSAT/i);
for (const kim of [S.u.pto, S.u.prorab, S.u.kuzatuvchi]) assert.match((await yoz('ijara', a3, ['XARAJAT_OXSHASH'], kim)).rad ?? '', /PERMISSION|RUXSAT/i);
const k2 = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Begona', 'Begona', 'BEG', true) returning id`)).id;
await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, 'bugalter', 'faol')`, [bux, k2]);
assert.equal((await yoz('ijara', a3, ['XARAJAT_OXSHASH'], bux, k2)).code, 'NOT_FOUND');
assert.equal((await rpc('t2_tr_mashina_tannarx_v1', { p_kompaniya_id: k2, p_actor_id: bux, p_obyekt_id: S.o })).code, 'OBYEKT_NOT_FOUND');
ok('ruxsat va kompaniya chegarasi');

// 10. Kompaniya ko'rinishi obyekt ko'rinishi bilan bir xil; hujjatlar faqat obyekt ochilganda
const kk = await oqi(bux, null), oo = await oqi(); assert.equal(kk.hujjatlar, null); assert.deepEqual(kk.obyektlar, oo.obyektlar);
assert.ok('smeta_mash' in oo && 'f2_mash' in oo);
ok('kompaniya va obyekt yig‘indisi bir xil');

// 10a. Yuk birjasi: ko'rinadi, bu yerdan yozilmaydi; o'sha tashish reysda ham bo'lsa ikkalasida ogohlantirish; yuk sahifasi yozgani «yozilgan»
await db.exec(`set session_replication_role = replica`); // begona domen zanjiri (tashuvchi, taklif) sinov uchun kerak emas
const zid = (await one(`insert into t2_erp_taminot(kompaniya_id, obyekt_id, item_text, requested_qty) values ($1, $2, 'Qum', 1) returning id`, [S.k, S.o])).id;
const yukId = (await one(`insert into t2_yb_yuk(kompaniya_id, yaratuvchi_id, nom, zayavka_id, holat) values ($1, $2, 'Qum tashish', $3, 'yetkazildi') returning id`, [S.k, S.u.boss, zid])).id;
const yr = await reys(oz2, '2026-07-14', 900000);
const bron = (await one(`insert into t2_yb_bron(yuk_id, taklif_id, tashuvchi_id, mashina_id, narx_qqs_siz, qqs_foiz, tolov_shakli, qabul_kod, holat, tr_reys_id, yetkazildi_vaqt) values ($1, 1, 1, 1, 900000, 12, 'otkazma', '1234', 'yetkazildi', $2, '2026-07-14T09:00:00Z') returning id`, [yukId, yr.r])).id;
await db.exec(`set session_replication_role = origin`);
v = await oqi(); let yk = top(v, 'yuk', bron); assert.equal(yk.holat, 'yozilmagan'); assert.equal(Number(yk.summa), 900000); assert.ok(yk.shubha.includes('REYS_HAM_BOR'), JSON.stringify(yk)); assert.ok(top(v, 'reys', yr.q).shubha.includes('YUK_HAM_BOR'));
assert.equal((await yoz('yuk', bron, yk.shubha)).ok, false); assert.equal((await yoz('reys', yr.q)).code, 'SHUBHA');
await sql(`insert into t2_xarajat(kompaniya_id, obyekt_id, kat, summa, sana, holat, operation_id) values ($1, $2, 'МАШ', 900000, '2026-07-14', 'faol', md5('yb-reys-xarajat:' || $3::text)::uuid)`, [S.k, S.o, bron]);
assert.equal(top(await oqi(), 'yuk', bron).holat, 'yozilgan');
ok('yuk birjasi: bu yerdan yozilmaydi, reys bilan ikki marta sanalishi aytiladi, yozilgani taniladi');

// 11. Rollback: yozilgan akt bor — bog'lanish saqlanadi, xarajatga tegilmaydi; qayta qo'llanadi
const old = await xarajatSoni(), oldin = (await oqi()).obyektlar; await db.exec(await fayl('.rollback')); assert.equal(await xarajatSoni(), old);
assert.equal(Number((await one('select count(*) n from t2_texnika_ijara_akt where xarajat_id is not null')).n) > 0, true);
await db.exec(await fayl('')); await db.exec(await fayl('.acceptance')); assert.deepEqual((await oqi()).obyektlar, oldin);
ok('rollback xarajatni o‘chirmaydi, qayta qo‘llanganda holat o‘sha');
console.log(`\n${soni} ta tekshiruv o'tdi`); process.exit(0);
