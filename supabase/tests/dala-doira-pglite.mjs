// DALA DOIRASI (20270303200000): usta va brigadirning kunlik yo'li HAQIQIY rollar, HAQIQIY yozuv funksiyalari va hamma migratsiya bilan (stub yo'q).
// Ikki tomonlama: qila oladi (surat -> hajm -> prorab tasdig'i, naryad, material so'rovi, tabel) va RAD (boshqa obyekt, boshqa kompaniya,
// o'z faktini tasdiqlash, odam biriktirish, begona surat, birovning puli). Avval AMALDAGI xulq isbotlanadi, keyin migratsiya va rollback.
// PGLITE_DIR - paket papkasi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const NOM = '20270303200000_t2_dala_doira_v1';
const mig = (t = '') => readFileSync(new URL(`../migrations/${NOM}${t}.sql`, import.meta.url), 'utf8');
const db = new PGlite();
await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270303199999' }); await db.waitReady;

const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args))).r; };
const def = async (f) => (await one(`select pg_get_functiondef('${f}'::regprocedure) d`)).d;
const FN = ['public.t2_usta_fakt_qoralama_v1(bigint,bigint,bigint,date,jsonb,text,bigint,uuid)', 'public.t2_usta_zayavka_v1(bigint,bigint,bigint,text,numeric,text,date,text,uuid)',
  'public.t2_hr_oy_v1(bigint,bigint,text)', 'public.t2_hr_tabel_saqla_v1(bigint,bigint,text,jsonb,uuid)',
  'public.t2_hr_xodimlar_v1(bigint,bigint)', 'public.t2_hr_tuzatma_saqla_v1(bigint,bigint,jsonb,integer,uuid)'];
const RAD = /PERMISSION_DENIED|42501|AUTHORIZATION|a'zo|AZO|MEMBER/i;

const kompaniya = async (kod) => (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $1, true) returning id`, [kod])).id;
const K = await kompaniya('DD1'), K2 = await kompaniya('DD2');
const odam = async (rol, k = K, n = 1) => {
  const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, [`dd_${rol}_${k}_${n}`])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u;
};
const U = {}; for (const r of ['usta', 'brigadir', 'prorab', 'boss', 'taminotchi', 'kadr', 'bugalter', 'rahbar', 'pto']) U[r] = await odam(r);
const boshUsta = await odam('usta', K, 2), begonaUsta = await odam('usta', K2);
// Obyektga biriktirilgan prorab, PTO va kadr (ofis roli biriktirilsa doirasi torayadi; kadrlar - yo'q).
const prorabA = await odam('prorab', K, 2), ptoA = await odam('pto', K, 2), kadrA = await odam('kadr', K, 2);
const obyekt = async (nom, k = K) => { const l = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, $2) returning id`, [k, nom])).id;
  return (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [k, l, nom])).id; };
const O1 = await obyekt('A blok'), O2 = await obyekt('B blok'), O3 = await obyekt('Begona', K2);
const ish = async (o, k = K) => (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm) values ($1, $2, 'bl', 'E1', 'Beton', 'm3', 10) returning id`, [o, k])).id;
const B1 = await ish(O1), B2 = await ish(O2), B3 = await ish(O3, K2);
const kadr = async (ism, o) => { const k = (await one(`insert into t2_kadr_mustaqil(kompaniya_id, ism_sharif, lavozim, holat) values ($1, $2, 'ishchi', 'faol') returning id`, [K, ism])).id;
  if (o) await q(`insert into t2_kadr_bog(kadr_id, obyekt_id, holat) values ($1, $2, 'faol')`, [k, o]); return k; };
const X1 = await kadr('A odami', O1), X2 = await kadr('B odami', O2), X0 = await kadr('Obyektsiz', null);
const bugun = new Date().toISOString().slice(0, 10), oy = bugun.slice(0, 7);

const hajm = (u, o, qid, foto = null, op = randomUUID(), k = K) => rpc('t2_usta_fakt_qoralama_v1', { p_actor_id: u, p_kompaniya_id: k, p_obyekt_id: o, p_sana: bugun, p_qatorlar: JSON.stringify([{ qator_id: qid, hajm: 2 }]), p_izoh: null, p_foto_hujjat_id: foto, p_operation_id: op });
const material = (u, o, op = randomUUID(), k = K) => rpc('t2_usta_zayavka_v1', { p_actor_id: u, p_kompaniya_id: k, p_obyekt_id: o, p_item_text: 'Sement', p_requested_qty: 5, p_unit: 't', p_required_date: null, p_note: null, p_operation_id: op });
const biriktir = (kim, u, o, ruxsat = 'write') => rpc('t2_mindmap_masul_v1', { p_actor_id: kim, p_kompaniya_id: K, p_obyekt_id: o, p_loyiha_id: null, p_foydalanuvchi_id: u, p_ruxsat: ruxsat, p_operation_id: randomUUID() });
const tabel = (u, kadrId, kunlar, op = randomUUID()) => rpc('t2_hr_tabel_saqla_v1', { p_actor_id: u, p_kompaniya_id: K, p_oy: oy, p_qatorlar: JSON.stringify([{ kadr_id: kadrId, kunlar, holat: 'qoralama' }]), p_operation_id: op });
/** Telefon navbati: bitta yozuvda ko'p odam, har birida belgilayotganda ko'ringan qiymatlar (kun_asos). */
const navbat = (u, qatorlar, op = randomUUID(), k = K) => rpc('t2_hr_tabel_saqla_v1', { p_actor_id: u, p_kompaniya_id: k, p_oy: oy, p_qatorlar: JSON.stringify(qatorlar.map(([kadr_id, kunlar, kun_asos]) => ({ kadr_id, kunlar, kun_asos, holat: 'qoralama' }))), p_operation_id: op });
const kunlari = async (k) => (await one(`select kunlar from t2_hr_tabel where kadr_id = $1 and oy = $2`, [k, `${oy}-01`]))?.kunlar ?? null;
const xodimlar = async (u) => (await rpc('t2_hr_xodimlar_v1', { p_kompaniya_id: K, p_actor_id: u })).xodimlar.map((x) => x.ism).sort();
const jarima = (u, kadr_id) => rpc('t2_hr_tuzatma_saqla_v1', { p_actor_id: u, p_kompaniya_id: K, p_tuzatma: JSON.stringify({ kadr_id, oy, tur: 'jarima', izoh: 'sinov', summa: 1000 }), p_kutilgan_versiya: null, p_operation_id: randomUUID() });
const oyOl = (u) => rpc('t2_hr_oy_v1', { p_kompaniya_id: K, p_actor_id: u, p_oy: oy });
/** Kanonik surat: reserve -> finalize (R2 bosqichi shlyuzda). */
const surat = async (u, o, turi = 'hujjat') => {
  const op = randomUUID(), sha = randomUUID().replaceAll('-', '').repeat(2);
  const r = await rpc('t2_document_canonical_reserve_v1', { p_kompaniya_id: K, p_actor_id: u, p_loyiha_id: null, p_obyekt_id: o, p_document_type: turi, p_original_filename: 'usta.jpg', p_mime_type: 'image/jpeg', p_expected_size: 10, p_client_sha256: sha, p_operation_id: op, p_revision: null });
  assert.equal(r.ok, true, JSON.stringify(r));
  const f = await rpc('t2_document_canonical_finalize_v1', { p_kompaniya_id: K, p_actor_id: u, p_document_id: r.document_id, p_operation_id: op, p_r2_key: r.r2_key, p_sha256: sha, p_size_bytes: 10, p_sha256_verified: true, p_hash_source: 'server' });
  assert.equal(f.ok, true, JSON.stringify(f));
  const yana = await rpc('t2_document_canonical_reserve_v1', { p_kompaniya_id: K, p_actor_id: u, p_loyiha_id: null, p_obyekt_id: o, p_document_type: turi, p_original_filename: 'usta.jpg', p_mime_type: 'image/jpeg', p_expected_size: 10, p_client_sha256: sha, p_operation_id: op, p_revision: null });
  assert.deepEqual([yana.document_id, yana.canonical_storage_status], [r.document_id, 'stored'], 'oflayn takror: surat raqami o\'sha');
  return Number(r.document_id);
};
const sana = async (j, shart = 'true') => Number((await one(`select count(*) n from ${j} where ${shart}`)).n);

// ── Biriktirish: faqat rahbar/direktor yo'li; prorab, brigadir, usta - rad ──
for (const u of [U.usta, U.brigadir, prorabA, ptoA, kadrA]) assert.equal((await biriktir(U.boss, u, O1)).ok, true);
for (const r of ['prorab', 'brigadir', 'usta']) assert.equal((await biriktir(U[r], boshUsta, O1)).code, 'AUTHORIZATION_DENIED', r);
await q(`insert into t2_hr_tuzatma(kompaniya_id, kadr_id, oy, tur, sabab, izoh, summa, holat, yaratgan) values ($1, $2, $3, 'jarima', 'boshqa', 'sinov', 777000, 'qoralama', $4), ($1, $2, $3, 'bonus', 'boshqa', 'sinov', 55000, 'qoralama', $5)`, [K, X1, `${oy}-01`, U.boss, U.brigadir]);
await q(`insert into t2_hr_tuzatma(kompaniya_id, kadr_id, oy, tur, sabab, izoh, summa, holat, yaratgan) values ($1, $2, $4, 'jarima', 'boshqa', 'sinov', 888000, 'qoralama', $5), ($1, $3, $4, 'bonus', 'boshqa', 'sinov', 999000, 'qoralama', $5)`, [K, X2, X0, `${oy}-01`, U.boss]);
await q(`insert into t2_hr_tatil(kompaniya_id, kadr_id, tur, dan, gacha, holat, kim) values ($1, $2, 'kasal', $4, $4, 'reja', 'sinov'), ($1, $3, 'kasal', $4, $4, 'reja', 'sinov')`, [K, X1, X2, `${oy}-01`]);
assert.equal((await tabel(U.boss, X2, { 1: 'K' })).ok, true);

// ── OLDIN (amaldagi xulq): boshqa obyekt ochiq, begona pul ko'rinadi ──
assert.equal((await hajm(boshUsta, O2, B2)).ok, true, 'oldin: biriktirilmagan usta istalgan obyektga yozardi');
assert.equal((await material(boshUsta, O2)).ok, true);
assert.ok(JSON.stringify(await oyOl(U.brigadir)).includes('777000'), 'oldin: brigadir birovning jarima summasini ko\'rardi');
for (const u of [prorabA, ptoA]) {
  const o = await oyOl(u); assert.ok(o.tabel.some((x) => Number(x.kadr_id) === X2) && JSON.stringify(o.tuzatmalar).includes('888000'), 'oldin: biriktirilgan prorab boshqa obyekt tabeli va summasini ko\'rardi');
  assert.ok((await xodimlar(u)).includes('B odami'));
}
assert.equal((await tabel(prorabA, X2, { 1: 'K' })).ok, true, 'oldin: boshqa obyekt odamiga yozardi'); assert.equal((await tabel(U.boss, X2, { 1: 'K' })).ok, true);
await assert.rejects(tabel(U.boss, 999999, { 1: 'K' }), /KADR_NOT_FOUND/);
const hammasiKoradi = [U.boss, U.kadr, kadrA, U.bugalter, U.rahbar, U.prorab, U.pto]; const oldinOy = await Promise.all(hammasiKoradi.map(async (u) => [await oyOl(u), await rpc('t2_hr_xodimlar_v1', { p_kompaniya_id: K, p_actor_id: u })]));
const eski = await Promise.all(FN.map(def));

await db.exec(mig()); await db.exec(mig('.acceptance'));
const yangi = await Promise.all(FN.map(def));
await db.exec(mig()); assert.deepEqual(await Promise.all(FN.map(def)), yangi, 'takror qo\'llash o\'zgartirmaydi');
// Kadrlar (biriktirilgan bo'lsa ham), ish haqi, rahbariyat va BIRIKTIRILMAGAN prorab/PTO: javob belgima-belgi avvalgisi.
for (const [i, u] of hammasiKoradi.entries()) assert.deepEqual([await oyOl(u), await rpc('t2_hr_xodimlar_v1', { p_kompaniya_id: K, p_actor_id: u })], oldinOy[i], `o'zgarmagan: ${i}`);

// ── QILA OLADI: surat -> hajm -> prorab ──
for (const u of [U.usta, U.brigadir]) {
  const foto = await surat(u, O1), op = randomUUID();
  assert.equal((await hajm(u, O1, B1, foto, op)).ok, true);
  assert.equal((await hajm(u, O1, B1, foto, op)).takror, true, 'oflayn takror - bitta yozuv');
  const y = await one(`select id, foto_hujjat_id, holat from t2_usta_fakt_qoralama where operation_id = $1`, [op]);
  assert.deepEqual([Number(y.foto_hujjat_id), y.holat], [foto, 'qoralama']);
  for (const kim of [u, U.prorab]) assert.equal((await rpc('t2_document_canonical_get_v1', { p_actor_id: kim, p_document_id: foto })).ok, true, 'surat ochiladi');
  await assert.rejects(rpc('t2_usta_fakt_qaror_v1', { p_actor_id: u, p_kompaniya_id: K, p_qoralama_ids: [y.id], p_qaror: 'tasdiqlangan', p_izoh: null, p_operation_id: randomUUID() }), RAD, 'o\'z faktini o\'zi tasdiqlay olmaydi');
  assert.equal((await rpc('t2_usta_fakt_qaror_v1', { p_actor_id: U.prorab, p_kompaniya_id: K, p_qoralama_ids: [y.id], p_qaror: u === U.usta ? 'rad' : 'tasdiqlangan', p_izoh: 'Qayta o\'lchang', p_operation_id: randomUUID() })).ok, true);
  assert.equal((await one(`select holat from t2_usta_fakt_qoralama where id = $1`, [y.id])).holat, u === U.usta ? 'rad' : 'tasdiqlangan');
}
// Material so'rovi va taqdiri (o'z ro'yxati, pulsiz).
const z = await material(U.usta, O1); assert.equal(z.ok, true);
const nav = (u) => rpc('t2_zayavka_navbatim_v1', { p_actor_id: u, p_kompaniya_id: K });
assert.deepEqual((await nav(U.usta)).meniki.map((x) => [Number(x.id), x.holat]), [[Number(z.id), 'submitted']]);
assert.equal((await rpc('t2_zayavka_tasdiq_v1', { p_actor_id: U.taminotchi, p_kompaniya_id: K, p_zayavka_id: z.id, p_qaror: 'rad', p_izoh: 'Omborda bor', p_operation_id: randomUUID() })).ok, true);
const m = (await nav(U.usta)).meniki[0]; assert.equal(m.holat, 'cancelled'); assert.match(m.izoh, /Omborda bor/);
assert.deepEqual([(await nav(U.brigadir)).meniki, (await nav(U.usta)).tolash, (await nav(U.usta)).kelishi], [[], [], []]);

// Naryad: usta faqat O'ZIGA berilganini «Bajardim» qiladi, surati naryadga bog'lanadi.
const N = (await one(`insert into t2_naryad(kompaniya_id, obyekt_id, raqam, usta_nom, usta_foydalanuvchi_id, holat) values ($1, $2, 'N-1', 'Usta', $3, 'berildi') returning id, versiya`, [K, O1, U.usta]));
const NQ = (await one(`insert into t2_naryad_qator(kompaniya_id, naryad_id, nom, birlik, hajm) values ($1, $2, 'Beton', 'm3', 5) returning id`, [K, N.id])).id;
const bajar = (u) => rpc('t2_naryad_usta_bajarildi_v1', { p_kompaniya_id: K, p_actor_id: u, p_operation_id: randomUUID(), p_naryad_id: N.id, p_kutilgan_versiya: N.versiya, p_qatorlar: JSON.stringify([{ id: NQ, bajarilgan_hajm: 5 }]), p_tugadi: true, p_izoh: null });
assert.equal((await bajar(U.brigadir)).code, 'USTA_EMAS');
const nf = await rpc('t2_foto_dalil_bogla_v1', { p_actor_id: U.usta, p_kompaniya_id: K, p_obyekt_id: O1, p_document_id: await surat(U.usta, O1, 'foto_dalil'), p_manba_turi: 'naryad', p_manba_id: N.id, p_sana: null, p_lat: null, p_lng: null, p_izoh: null, p_operation_id: randomUUID() });
assert.equal(nf.ok, true, JSON.stringify(nf));
assert.equal((await bajar(U.usta)).holat, 'bajarildi');
const lenta = await rpc('t2_foto_dalil_royxat_v1', { p_actor_id: U.prorab, p_kompaniya_id: K, p_obyekt_id: O1, p_razdel_id: null, p_manba_turi: 'naryad', p_manba_id: N.id, p_dan: null, p_gacha: null, p_limit: 10, p_keyin_id: null });
assert.equal(lenta.jami, 1, 'prorab naryad suratini ko\'radi');

// Tabel: faqat brigadir; o'z obyekti va obyektsiz odam; birovning puli yo'q, o'zi yozgani bor.
for (const x of [X1, X0]) assert.equal((await tabel(U.brigadir, x, { 1: 'K' })).ok, true);
await assert.rejects(tabel(U.usta, X1, { 1: 'K' }), RAD);
await assert.rejects(tabel(U.brigadir, X2, { 1: 'N' }), RAD, 'boshqa obyekt odami');
const b = await oyOl(U.brigadir);
assert.deepEqual(b.tabel.map((x) => Number(x.kadr_id)).sort(), [X1, X0].map(Number).sort());
assert.deepEqual(b.tuzatmalar.map((x) => Number(x.summa)), [55000]);
const p = await oyOl(U.prorab); assert.deepEqual([p.tabel.length, p.tuzatmalar.length], [3, 4], 'hr.read egasiga javob o\'zgarmagan');
assert.equal((await tabel(U.prorab, X2, { 1: 'K', 2: 'K' })).ok, true, 'prorab avvalgidek');

// Obyektga biriktirilgan prorab: o'z obyekti va obyekti belgilanmagan odam; summa - faqat o'z obyektiga yozilganlarniki.
for (const u of [prorabA, ptoA]) {
  const o = await oyOl(u);
  assert.deepEqual(o.tabel.map((x) => Number(x.kadr_id)).sort(), [X1, X0].map(Number).sort()); assert.deepEqual(o.tatillar.map((x) => Number(x.kadr_id)), [X1]);
  assert.deepEqual(o.tuzatmalar.map((x) => Number(x.summa)).sort(), [55000, 777000], 'boshqa obyekt (888000) va obyektsiz odam (999000) summasi yo\'q');
  const x = await rpc('t2_hr_xodimlar_v1', { p_kompaniya_id: K, p_actor_id: u });
  assert.deepEqual([x.xodimlar.map((e) => e.ism).sort(), x.obyektlar.map((e) => e.nom), x.sxemalar], [['A odami', 'Obyektsiz'], ['A blok'], []]);
}
for (const x of [X1, X0]) assert.equal((await tabel(prorabA, x, { 1: 'K' })).ok, true);
await assert.rejects(tabel(prorabA, X2, { 1: 'N' }), RAD, 'prorab boshqa obyekt odamiga yozmaydi'); assert.deepEqual(await kunlari(X2), { 1: 'K', 2: 'K' });
await assert.rejects(tabel(ptoA, X1, { 1: 'N' }), RAD, 'PTO tabel yozmaydi');
for (const u of [prorabA, U.brigadir]) {
  assert.equal((await jarima(u, X2)).code, 'KADR_DOIRADA_EMAS'); const j = await jarima(u, X1); assert.equal(j.ok, true);
  assert.ok((await oyOl(u)).tuzatmalar.some((x) => Number(x.id) === Number(j.id)), 'o\'zi yozganini ko\'radi');
}
assert.equal((await jarima(U.prorab, X2)).ok, true); assert.equal((await jarima(kadrA, X2)).ok, true); assert.equal((await tabel(kadrA, X2, { 1: 'K', 2: 'K' })).ok, true, 'kadrlar biriktirilgan bo\'lsa ham hammasiga yozadi');
// Prorab hamma obyektga biriktirilsa - toraymagan; bittasi olinsa - yana torayadi.
assert.equal((await biriktir(U.boss, prorabA, O2)).ok, true); assert.equal((await oyOl(prorabA)).tabel.length, 3);
assert.equal((await biriktir(U.boss, prorabA, O2, null)).ok, true); assert.equal((await oyOl(prorabA)).tabel.length, 2);

// ── Telefon navbati (kun_asos): kadrlar tuzatishi bosilmaydi, bitta odam butun kunni to'xtatmaydi ──
{
  const Y = []; for (let i = 0; i < 5; i++) Y.push(await kadr(`N${i}`, O1));
  assert.equal((await tabel(U.kadr, Y[0], { 3: 'N', 4: 'O' })).ok, true);                                  // kadrlar tuzatgan: 3-kun N
  assert.equal((await tabel(U.kadr, Y[1], { 2: 'B', 3: 'K' })).ok, true);                                  // o'zi avval yozgan K (asosda bor), 2-kun kasal
  assert.equal((await rpc('t2_hr_tabel_saqla_v1', { p_actor_id: U.kadr, p_kompaniya_id: K, p_oy: oy, p_qatorlar: JSON.stringify([{ kadr_id: Y[2], kunlar: { 1: 'K' }, holat: 'tasdiqlangan' }]), p_operation_id: randomUUID() })).ok, true);
  await q(`update t2_kadr_bog set obyekt_id = $1 where kadr_id = $2`, [O2, Y[3]]);                         // boshqa obyektga ko'chgan
  const op = randomUUID();
  const kun = [[Y[0], { 3: 'K' }, { 3: [''] }], [Y[1], { 3: 'N' }, { 3: ['', 'K'] }], [Y[2], { 3: 'K' }, { 3: [''] }], [Y[3], { 3: 'K' }, { 3: [''] }], [999999, { 3: 'K' }, { 3: [''] }], [Y[4], { 3: 'K' }, { 3: [''] }]];
  const n = await navbat(U.brigadir, kun, op);
  assert.deepEqual([n.ok, n.saqlandi, n.yopiq_kadrlar], [true, 2, []]);
  assert.deepEqual(n.otkazildi, [{ kadr_id: Y[0], sabab: 'ozgargan', hozir: { 3: 'N' } }, { kadr_id: Y[2], sabab: 'tabel_tasdiqlangan' }, { kadr_id: Y[3], sabab: 'obyekt_emas' }, { kadr_id: 999999, sabab: 'topilmadi' }]);
  const kutilgan = [{ 3: 'N', 4: 'O' }, { 2: 'B', 3: 'N' }, { 1: 'K' }, null, { 3: 'K' }];
  assert.deepEqual(await Promise.all(Y.map(kunlari)), kutilgan, 'tuzatish va boshqa kunlar joyida, qolganlar saqlandi');
  // Takror (javob yo'qolgan): o'sha natija, hatto orada baza o'zgargan bo'lsa ham; yozuv yo'q.
  assert.equal((await tabel(U.kadr, Y[4], { 3: 'N' })).ok, true); assert.deepEqual(await navbat(U.brigadir, kun, op), n);
  assert.deepEqual(await kunlari(Y[4]), { 3: 'N' }, 'takror kadrlar tuzatishini bosmaydi');
  // Yangi qiymatni ko'rib turib qayta belgilasa - yoziladi; bir xil qiymat ziddiyat emas; asossiz kun va noto'g'ri asos.
  assert.equal((await navbat(U.brigadir, [[Y[4], { 3: 'K' }, { 3: ['N'] }]])).saqlandi, 1); assert.deepEqual(await kunlari(Y[4]), { 3: 'K' });
  assert.equal((await navbat(U.brigadir, [[Y[4], { 3: 'K' }, { 3: [''] }]])).saqlandi, 1);
  assert.equal((await navbat(U.brigadir, [[Y[4], { 3: 'N' }, { 3: null }]])).otkazildi[0].sabab, 'ozgargan');
  assert.equal((await navbat(U.brigadir, [[Y[4], { 3: 'K', 9: 'N' }, { 3: ['K'] }]])).saqlandi, 1); assert.deepEqual(await kunlari(Y[4]), { 3: 'K' }, 'asosda yo\'q kun yozilmaydi');
  await assert.rejects(navbat(U.brigadir, [[Y[4], { 3: 'K' }, 'x']]), /KUNLAR_INVALID/);
  await assert.rejects(navbat(U.brigadir, [[Y[4], { 3: 'X' }, { 3: ['K'] }]]), /KUN_INVALID/); assert.deepEqual(await kunlari(Y[4]), { 3: 'K' });
  // Biriktirilgan prorab ham shu yo'lda; usta va begona - butunlay rad.
  assert.deepEqual((await navbat(prorabA, [[X2, { 3: 'N' }, { 3: [''] }], [Y[4], { 3: 'N' }, { 3: ['K'] }]])).otkazildi, [{ kadr_id: X2, sabab: 'obyekt_emas' }]);
  await assert.rejects(navbat(U.usta, [[Y[4], { 3: 'K' }, { 3: ['N'] }]]), RAD); await assert.rejects(navbat(begonaUsta, [[Y[4], { 3: 'K' }, { 3: ['N'] }]]), RAD);
  // Ish haqi tasdiqlangan odam avvalgidek yopiq_kadrlar da, qolganlari yoziladi.
  await q(`insert into t2_hr_oylik(kompaniya_id, kadr_id, oy, holat) values ($1, $2, $3, 'tasdiqlangan')`, [K, Y[1], `${oy}-01`]);
  const yo = await navbat(U.brigadir, [[Y[1], { 3: 'K' }, { 3: ['N'] }], [Y[4], { 3: 'K' }, { 3: ['N'] }]]);
  assert.deepEqual([yo.saqlandi, yo.yopiq_kadrlar, yo.otkazildi], [1, [Y[1]], []]);
  // Kadrlar ekrani ham asos bilan: ko'rilmagan davomat bosilmaydi, belgi olib tashlanadi, holat aytilmasa borligicha qoladi.
  { const H = (q) => rpc('t2_hr_tabel_saqla_v1', { p_actor_id: U.kadr, p_kompaniya_id: K, p_oy: oy, p_qatorlar: JSON.stringify(q), p_operation_id: randomUUID() }); const holat = async () => (await one(`select holat from t2_hr_tabel where kadr_id = $1 and oy = $2`, [Y[4], `${oy}-01`])).holat;
    assert.equal((await navbat(U.brigadir, [[Y[4], { 7: 'K' }, { 7: [''] }]])).saqlandi, 1);                    // kadr oyni ochib turganda brigadir 7-kunni yozdi
    assert.equal((await H([{ kadr_id: Y[4], kunlar: { 3: 'K', 8: 'O' }, kun_asos: { 8: [''] } }])).saqlandi, 1); assert.deepEqual(await kunlari(Y[4]), { 3: 'K', 7: 'K', 8: 'O' }, 'kech kelgan davomat joyida');
    assert.equal((await H([{ kadr_id: Y[4], kunlar: { 3: 'K' }, kun_asos: { 8: ['O'] } }])).saqlandi, 1); assert.deepEqual(await kunlari(Y[4]), { 3: 'K', 7: 'K' }, 'belgi olib tashlandi');
    const kor = { kadr_id: Y[4], kunlar: { 3: 'K' }, holat: 'tasdiqlangan', kun_asos: { 3: ['K'], 7: [''] } }; const z = await H([kor]); assert.deepEqual([z.saqlandi, z.otkazildi], [0, [{ kadr_id: Y[4], sabab: 'ozgargan', hozir: { 3: 'K', 7: 'K' } }]]); assert.equal(await holat(), 'qoralama', 'ko\'rilmagan belgi tasdiqlanmaydi');
    assert.equal((await H([{ ...kor, kunlar: { 3: 'K', 7: 'K' }, kun_asos: { 3: ['K'], 7: ['K'] } }])).saqlandi, 1); assert.equal(await holat(), 'tasdiqlangan'); assert.equal((await H([{ kadr_id: Y[4], kunlar: { 3: 'N', 7: 'K' }, kun_asos: { 3: ['K'] } }])).saqlandi, 1); assert.equal(await holat(), 'tasdiqlangan');
    assert.equal((await tabel(U.kadr, Y[4], { 3: 'K' })).ok, true); }
  // kun_asos siz (eski chaqiruv) - avvalgidek: bitta notanish odam hammasini rad etadi, oy to'liq almashadi.
  await assert.rejects(rpc('t2_hr_tabel_saqla_v1', { p_actor_id: U.brigadir, p_kompaniya_id: K, p_oy: oy, p_qatorlar: JSON.stringify([{ kadr_id: Y[4], kunlar: { 5: 'K' } }, { kadr_id: 999999, kunlar: {} }]), p_operation_id: randomUUID() }), /KADR_NOT_FOUND/);
  assert.deepEqual(await kunlari(Y[4]), { 3: 'K' }); assert.equal((await tabel(U.kadr, Y[4], { 5: 'D' })).ok, true); assert.deepEqual(await kunlari(Y[4]), { 5: 'D' });
}

// ── RAD: boshqa obyekt, biriktirilmagan odam, boshqa kompaniya, begona surat ──
const oldin = [await sana('t2_usta_fakt_qoralama'), await sana('t2_erp_taminot')];
for (const u of [U.usta, U.brigadir]) {
  assert.equal((await hajm(u, O2, B2)).code, 'OBYEKT_BIRIKTIRILMAGAN'); assert.equal((await material(u, O2)).code, 'OBYEKT_BIRIKTIRILMAGAN');
  assert.equal((await hajm(u, O3, B3)).code, 'OBYEKT_NOT_FOUND'); await assert.rejects(hajm(u, O3, B3, null, randomUUID(), K2), RAD);
}
assert.equal((await hajm(boshUsta, O1, B1)).code, 'OBYEKT_BIRIKTIRILMAGAN');
await assert.rejects(hajm(begonaUsta, O1, B1), RAD);
assert.equal((await hajm(U.usta, O1, B1, await surat(U.boss, O2, 'shartnoma'))).code, 'FOTO_BEGONA');
await assert.rejects(rpc('t2_hr_xodimlar_v1', { p_kompaniya_id: K, p_actor_id: U.usta }), RAD);
assert.deepEqual([await sana('t2_usta_fakt_qoralama'), await sana('t2_erp_taminot')], oldin, 'rad etilgan urinish iz qoldirmaydi');
// Biriktirish olib tashlansa - darhol yopiladi; qayta biriktirilsa - ochiladi.
assert.equal((await biriktir(U.boss, U.usta, O1, null)).ok, true); assert.equal((await hajm(U.usta, O1, B1)).code, 'OBYEKT_BIRIKTIRILMAGAN');
assert.equal((await biriktir(U.boss, U.usta, O1)).ok, true); assert.equal((await hajm(U.usta, O1, B1)).ok, true);

await db.exec(mig('.rollback'));
assert.deepEqual(await Promise.all(FN.map(def)), eski, 'rollback: ta\'riflar belgima-belgi avvalgisi');
await db.close();
console.log('dala-doira-pglite: OK');
