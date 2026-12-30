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
  'public.t2_hr_oy_v1(bigint,bigint,text)', 'public.t2_hr_tabel_saqla_v1(bigint,bigint,text,jsonb,uuid)'];
const RAD = /PERMISSION_DENIED|42501|AUTHORIZATION|a'zo|AZO|MEMBER/i;

const kompaniya = async (kod) => (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $1, true) returning id`, [kod])).id;
const K = await kompaniya('DD1'), K2 = await kompaniya('DD2');
const odam = async (rol, k = K, n = 1) => {
  const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, [`dd_${rol}_${k}_${n}`])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u;
};
const U = {}; for (const r of ['usta', 'brigadir', 'prorab', 'boss', 'taminotchi']) U[r] = await odam(r);
const boshUsta = await odam('usta', K, 2), begonaUsta = await odam('usta', K2);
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
for (const u of [U.usta, U.brigadir]) assert.equal((await biriktir(U.boss, u, O1)).ok, true);
for (const r of ['prorab', 'brigadir', 'usta']) assert.equal((await biriktir(U[r], boshUsta, O1)).code, 'AUTHORIZATION_DENIED', r);
await q(`insert into t2_hr_tuzatma(kompaniya_id, kadr_id, oy, tur, sabab, izoh, summa, holat, yaratgan) values ($1, $2, $3, 'jarima', 'boshqa', 'sinov', 777000, 'qoralama', $4), ($1, $2, $3, 'bonus', 'boshqa', 'sinov', 55000, 'qoralama', $5)`, [K, X1, `${oy}-01`, U.boss, U.brigadir]);
assert.equal((await tabel(U.boss, X2, { 1: 'K' })).ok, true);

// ── OLDIN (amaldagi xulq): boshqa obyekt ochiq, begona pul ko'rinadi ──
assert.equal((await hajm(boshUsta, O2, B2)).ok, true, 'oldin: biriktirilmagan usta istalgan obyektga yozardi');
assert.equal((await material(boshUsta, O2)).ok, true);
assert.ok(JSON.stringify(await oyOl(U.brigadir)).includes('777000'), 'oldin: brigadir birovning jarima summasini ko\'rardi');
const eski = await Promise.all(FN.map(def));

await db.exec(mig()); await db.exec(mig('.acceptance'));
const yangi = await Promise.all(FN.map(def));
await db.exec(mig()); assert.deepEqual(await Promise.all(FN.map(def)), yangi, 'takror qo\'llash o\'zgartirmaydi');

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
const p = await oyOl(U.prorab); assert.deepEqual([p.tabel.length, p.tuzatmalar.length], [3, 2], 'hr.read egasiga javob o\'zgarmagan');
assert.equal((await tabel(U.prorab, X2, { 1: 'K', 2: 'K' })).ok, true, 'prorab avvalgidek');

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
