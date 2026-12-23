// OBYEKT TOMONI (20270220130000): davomat ro'yxati brigadirga ochilishi va obyekt navbatlari «Sizdan kutilmoqda» da.
// Hamma migratsiya yuklangan toza bazada, HAQIQIY rollar va HAQIQIY yozuv funksiyalari bilan (stub yo'q). Avval AMALDAGI xulq (yamoqsiz)
// isbotlanadi, keyin migratsiya, acceptance, xulq va rollback. PGLITE_DIR - paket papkasi; OBT_SNAP - (ixtiyoriy) tayyor baza nusxasi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const NOM = '20270220130000_t2_obyekt_tomoni_v1';
const mig = (t = '') => readFileSync(new URL(`../migrations/${NOM}${t}.sql`, import.meta.url), 'utf8');

let db;
if (process.env.OBT_SNAP) db = new PGlite({ loadDataDir: new Blob([readFileSync(process.env.OBT_SNAP)]) });
else { db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270220129999' }); }
await db.waitReady;

const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args))).r; };
const def = async (f) => (await one(`select pg_get_functiondef('${f}'::regprocedure) d`)).d;
const HR = 'public.t2_hr_xodimlar_v1(bigint,bigint)', KUT = 'public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)';

const K = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Sinov OT', 'Sinov OT', 'OBT1', true) returning id`)).id;
const K2 = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Begona OT', 'Begona OT', 'OBT2', true) returning id`)).id;
const odam = async (rol, k = K) => {
  const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, [`obt_${rol}_${k}`])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u;
};
const U = {}; for (const r of ['usta', 'brigadir', 'prorab', 'omborchi', 'taminotchi', 'haydovchi', 'boss']) U[r] = await odam(r);
const begona = await odam('prorab', K2);
const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov loyiha') returning id`, [K])).id;
const obyekt = async (nom) => (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [K, L, nom])).id;
const O1 = await obyekt('A blok'), O2 = await obyekt('B blok');
for (const u of [U.usta, U.brigadir]) await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [O1, u]);
const kadr = async (ism, o) => {
  const k = (await one(`insert into t2_kadr_mustaqil(kompaniya_id, ism_sharif, lavozim, holat) values ($1, $2, 'ishchi', 'faol') returning id`, [K, ism])).id;
  await q(`insert into t2_hr_xodim(kadr_id, kompaniya_id, baza_turi, baza_summa) values ($1, $2, 'oylik', 5000000)`, [k, K]);
  if (o) await q(`insert into t2_kadr_bog(kadr_id, obyekt_id, holat) values ($1, $2, 'faol')`, [k, o]); return k;
};
await kadr('Aliyev', O1); await kadr('Boshqa blokdagi', O2); await kadr('Biriktirilmagan', null);
await q(`insert into t2_hr_sxema(kompaniya_id, nom, f2_foiz) values ($1, 'Bonus', 3)`, [K]);

const xodimlar = (u) => rpc('t2_hr_xodimlar_v1', { p_kompaniya_id: K, p_actor_id: u });
const kut = async (rol, o = null, u = U[rol], k = K) => (await rpc('t2_kutilmoqda_v1', { p_kompaniya_id: k, p_actor_id: u, p_limit: 50, p_offset: 0, p_obyekt_id: o }));
const kalit = (r) => r.qatorlar.map((x) => `${x.manba_jadval}:${x.navbat?.ish ?? ''}`).sort();

// Haqiqiy yozuv yo'llari: usta hajmi, usta zayavkasi, prorab so'rovi -> tasdiq -> xarid.
const BL = (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm) values ($1, $2, 'bl', 'E1', 'Beton', 'm3', 10) returning id`, [O1, K])).id;
const yubor = (hajm) => rpc('t2_usta_fakt_qoralama_v1', { p_actor_id: U.usta, p_kompaniya_id: K, p_obyekt_id: O1, p_sana: new Date().toISOString().slice(0, 10), p_qatorlar: JSON.stringify([{ qator_id: BL, hajm }]), p_izoh: null, p_foto_hujjat_id: null, p_operation_id: randomUUID() });
for (const h of [1, 2]) assert.equal((await yubor(h)).ok, true);
const sorov = async (nomi, o) => (await rpc('t2_zayavka_sorov_v1', { p_actor_id: U.prorab, p_kompaniya_id: K, p_obyekt_id: o, p_nomi: nomi, p_miqdor: 5, p_birligi: 'm3', p_kerak_sana: null, p_izoh: null, p_operation_id: randomUUID() })).id;
const z1 = await sorov('Sement', O1), z2 = await sorov('Armatura', O2);
assert.equal((await rpc('t2_zayavka_tasdiq_v1', { p_actor_id: U.taminotchi, p_kompaniya_id: K, p_zayavka_id: z2, p_qaror: 'tasdiq', p_izoh: null, p_operation_id: randomUUID() })).ok, true);
await q(`insert into t2_naryad(kompaniya_id, obyekt_id, raqam, usta_nom, holat) values ($1, $2, 'N-001', 'Usta', 'bajarildi'), ($1, $2, 'N-002', 'Usta', 'berildi')`, [K, O1]);

// ── OLDIN (amaldagi xulq) ──
await assert.rejects(xodimlar(U.brigadir), /PERMISSION_DENIED|42501/, 'oldin: brigadirga davomat ro\'yxati yopiq');
for (const r of ['prorab', 'taminotchi', 'omborchi']) assert.deepEqual(kalit(await kut(r)), [], `oldin: ${r} navbati bo'sh`);
const eski = { hr: await def(HR), kut: await def(KUT) };

await db.exec(mig()); await db.exec(mig('.acceptance'));
const yangi = await def(KUT);
await db.exec(mig()); assert.equal(await def(KUT), yangi, 'takror qo\'llash o\'zgartirmaydi');

// ── KEYIN: davomat ──
const b = await xodimlar(U.brigadir);
assert.deepEqual(b.xodimlar.map((x) => x.ism).sort(), ['Aliyev', 'Biriktirilmagan'], 'brigadir faqat o\'z obyekti va biriktirilmagan odamlarni ko\'radi');
assert.deepEqual([b.maosh_yopiq, b.sxemalar, b.sozlama, b.obyektlar.map((o) => o.nom)], [true, [], null, ['A blok']]);
assert.ok(b.xodimlar.every((x) => x.baza_summa == null && !('pii' in x) && !('sxema_id' in x) && !('baza_turi' in x)));
assert.ok(!JSON.stringify(b).includes('5000000'));
const oy = new Date().toISOString().slice(0, 7);
assert.equal((await rpc('t2_hr_oy_v1', { p_kompaniya_id: K, p_actor_id: U.brigadir, p_oy: oy })).ok, true);
await assert.rejects(xodimlar(U.usta), /PERMISSION_DENIED|42501/);
await assert.rejects(xodimlar(begona), /PERMISSION_DENIED|42501|a'zo|AZO|MEMBER/i);
const p = await xodimlar(U.prorab);
assert.equal(p.xodimlar.length, 3); assert.equal(p.sxemalar.length, 1); assert.ok('sxema_id' in p.xodimlar[0], 'hr.read egasiga javob o\'zgarmagan');

// ── KEYIN: navbat ──
const pr = await kut('prorab');
assert.deepEqual(kalit(pr), ['t2_naryad:naryad', 't2_usta_fakt_qoralama:usta_hajm']);
const h = pr.qatorlar.find((x) => x.manba_jadval === 't2_usta_fakt_qoralama');
assert.deepEqual([h.navbat.soni, h.obyekt_id, h.manba_id, h.obyekt_nom, h.kimdan, h.summa], [2, O1, O1, 'A blok', `obt_usta_${K}`, null]);
assert.deepEqual(kalit(await kut('prorab', O2)), [], 'obyekt filtri ishlaydi');
assert.deepEqual(kalit(await kut('taminotchi')), ['t2_erp_taminot:material_tasdiq', 't2_erp_taminot:material_xarid']);
assert.deepEqual(kalit(await kut('omborchi')), []);
for (const r of ['usta', 'brigadir', 'haydovchi']) assert.deepEqual(kalit(await kut(r)), [], r);
assert.deepEqual(kalit(await kut('prorab', null, begona, K2)), []);

// «Sotib oldim» -> omborchi va prorab «Keldi» navbatida; ta'minotchidan ketadi.
assert.equal((await rpc('t2_zayavka_xarid_oldim_v1', { p_actor_id: U.taminotchi, p_kompaniya_id: K, p_zayavka_id: z2, p_miqdor: 5, p_narx: null, p_qqs_foiz: null, p_yetkazuvchi: 'Bozor', p_kontragent_id: null, p_birligi: 'm3', p_izoh: null, p_operation_id: randomUUID() })).ok, true);
const om = await kut('omborchi');
assert.deepEqual(kalit(om), ['t2_zayavka_xarid:material_qabul']); assert.equal(om.qatorlar[0].kimdan, 'Bozor');
assert.ok(kalit(await kut('prorab')).includes('t2_zayavka_xarid:material_qabul'));
assert.deepEqual(kalit(await kut('taminotchi')), ['t2_erp_taminot:material_tasdiq']);

// Prorab qaror qildi -> karta yo'qoladi.
const ids = (await q(`select id from t2_usta_fakt_qoralama where kompaniya_id = $1`, [K])).map((x) => x.id);
assert.equal((await rpc('t2_usta_fakt_qaror_v1', { p_actor_id: U.prorab, p_kompaniya_id: K, p_qoralama_ids: ids, p_qaror: 'rad', p_izoh: 'Hajm noto\'g\'ri', p_operation_id: randomUUID() })).ok, true);
assert.ok(!kalit(await kut('prorab')).includes('t2_usta_fakt_qoralama:usta_hajm'));
assert.ok(z1 > 0);

// ── ROLLBACK: ta'riflar belgima-belgi avvalgisi ──
await db.exec(mig('.rollback'));
assert.equal(await def(HR), eski.hr); assert.equal(await def(KUT), eski.kut);
await db.close();
console.log('obyekt-tomoni-pglite: OK');
