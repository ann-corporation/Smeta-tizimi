// MAYDON YOZUVLARI (20270303205000): prorab faqat o'z obyektiga yozadi; naryad begona odamga berilmaydi; ikki imzoni ikki odam qo'yadi; smetada yo'q ish fakt bilan yoziladi.
// Hamma migratsiya yuklangan toza bazada, HAQIQIY rollar va HAQIQIY funksiyalar bilan. Ikki tomonlama: qila oladi va RAD. Avval AMALDAGI xulq isbotlanadi.
// PGLITE_DIR - paket papkasi; MYD_SNAP - (ixtiyoriy) 20270303204999 gacha tayyor baza nusxasi (serverdagi ko'rinish bilan ham sinaladi). Sintetik ma'lumot, hech qaysi bazaga ulanmaydi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID as uid } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const mig = (t = '') => readFileSync(new URL(`../migrations/20270303205000_t2_maydon_yozuv_doira_v1${t}.sql`, import.meta.url), 'utf8');
let db;
if (process.env.MYD_SNAP) db = new PGlite({ loadDataDir: new Blob([readFileSync(process.env.MYD_SNAP)]), extensions: { pg_trgm: (await import(pathToFileURL(resolve(runtime, 'dist/contrib/pg_trgm.js')).href)).pg_trgm } });
else { db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270303204999' }); }
await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const J = (x) => (x && typeof x === 'object' ? JSON.stringify(x) : x);
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args).map(J))).r; };
const defs = async () => Object.fromEntries((await q(`select p.oid::regprocedure::text f, pg_get_functiondef(p.oid) d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any($1)`,
  [['t2_fakt_yoz_v2', 't2_zayavka_sorov_v1', 't2_naryad_yoz_v1', 't2_m29_bajar_v2', 't2_maydon_naryad_imzo_v1', 't2_addrepl_execute_v1', 't2_fakt_smetadan_tashqari_v1']])).map((x) => [x.f, x.d]));
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

const kom = async (kod) => (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $1, true) returning id`, [kod])).id;
const K = await kom('MYD1'), K2 = await kom('MYD2');
const odam = async (nom, rol, k = K) => { const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, ['myd_' + nom])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u; };
const PA = await odam('prorab_a', 'prorab'), PX = await odam('prorab_erkin', 'prorab'), PTO = await odam('pto', 'pto'), PTOA = await odam('pto_a', 'pto'), USTA = await odam('usta', 'usta'), BRIG = await odam('brigadir', 'brigadir'),
  KUZ = await odam('kuzatuvchi', 'kuzatuvchi'), BEGONA = await odam('begona_usta', 'usta', K2), BEGONAP = await odam('begona_prorab', 'prorab', K2), KETGAN = await odam('ketgan', 'usta');
await q(`update t2_azolik set holat = 'chiqarilgan' where foydalanuvchi_id = $1`, [KETGAN]).catch(() => q(`delete from t2_azolik where foydalanuvchi_id = $1`, [KETGAN]));
const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov') returning id`, [K])).id;
const obyekt = async (nom) => (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [K, L, nom])).id;
const A = await obyekt('A blok'), B = await obyekt('B blok');
for (const [u, o] of [[PA, A], [PTOA, A], [USTA, A], [BRIG, A], [USTA, B]]) await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [o, u]);
const ish = async (o) => (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm, tartib) values ($1, $2, 'bl', 'E1', 'Beton', 'm3', 10, 1) returning id`, [o, K])).id;
const QA = await ish(A), QB = await ish(B);
const bugun = (await one(`select (now() at time zone 'Asia/Tashkent')::date::text d`)).d;

const kod = (p) => p.then((r) => (r.ok ? 'ok' : r.code ?? r.kod ?? JSON.stringify(r)), (e) => (/PERMISSION_DENIED|42501|AUTHORIZATION|a'zo|AZO/i.test(String(e.message) + e.code) ? 'RUXSAT' : /WRITE_ROLE/.test(e.message) ? 'WRITE_ROLE_REQUIRED' : 'XATO ' + e.message));
const fakt = (u, o, qid, op = uid()) => rpc('t2_fakt_yoz_v2', { p_obyekt_id: o, p_sana: bugun, p_qatorlar: [{ qator_id: qid, hajm: 1 }], p_actor_id: u, p_operation_id: op });
const zayavka = (u, o, op = uid()) => rpc('t2_zayavka_sorov_v1', { p_actor_id: u, p_kompaniya_id: K, p_obyekt_id: o, p_nomi: 'Sement', p_miqdor: 1, p_birligi: 't', p_kerak_sana: null, p_izoh: null, p_operation_id: op });
const naryad = (u, o, qid, usta = USTA) => rpc('t2_naryad_yoz_v1', { p_kompaniya_id: K, p_actor_id: u, p_operation_id: uid(), p_amal: 'yarat', p_naryad_id: null, p_kutilgan_versiya: null,
  p_yuk: { obyekt_id: o, usta_nom: 'Usta', usta_foydalanuvchi_id: usta, davr_dan: bugun, davr_gacha: bugun, qatorlar: [{ qator_id: qid, hajm: 1, usta_narx: 10 }] } });
const m29 = (u, o) => rpc('t2_m29_bajar_v2', { p_actor_id: u, p_kompaniya_id: K, p_obyekt_id: o, p_davr: bugun.slice(0, 7), p_qatorlar: [], p_operation_id: uid(), p_manfiyga_ruxsat: false, p_trigger_bekor: false });
const tashqari = (u, o, x = {}, op = uid()) => rpc('t2_fakt_smetadan_tashqari_v1', { p_actor_id: u, p_kompaniya_id: K, p_obyekt_id: o, p_command: 'additional', p_ota_qator_id: null, p_almashtirilayotgan_qator_id: null,
  p_nom: 'Qo\'shimcha tekislash', p_birlik: 'm2', p_kod: null, p_hajm: 2, p_sana: bugun, p_sabab: 'joyida', p_resurslar: null, p_ish_turi_id: null, p_katalogga_saqla: false, p_operation_id: op, p_kutilgan_versiya: 1, ...x });
const imzo = (u, nid, rol) => rpc('t2_maydon_naryad_imzo_v1', { p_actor_id: u, p_kompaniya_id: K, p_operation_id: uid(), p_naryad_id: nid, p_rol: rol, p_izoh: null });
const YOZUV = { fakt: (u, o) => fakt(u, o, o === A ? QA : QB), zayavka, naryad: (u, o) => naryad(u, o, o === A ? QA : QB) };

// ── OLDIN: teshiklar isbotlanadi ──
for (const [nom, f] of Object.entries(YOZUV)) assert.equal(await kod(f(PA, B)), 'ok', 'oldin ' + nom);
assert.notEqual(await kod(m29(PA, B)), 'OBYEKT_DOIRA'); assert.match(await kod(tashqari(PA, A)), /WRITE_ROLE_REQUIRED|RUXSAT/);
const begonaNaryad = await naryad(PA, A, QA, BEGONA); assert.equal(begonaNaryad.ok, true);
ok('oldin: A ga biriktirilgan prorab B ga fakt, zayavka, naryad yozardi; naryad begona kompaniya odamiga berilardi; smetada yo\'q ish yozib bo\'lmasdi');

const ESKI = await defs();
for (let i = 0; i < 2; i++) await db.exec(mig()); await db.exec(mig('.acceptance'));
ok('migratsiya ikki marta + acceptance');

// ── Doira ──
for (const [nom, f] of Object.entries({ ...YOZUV, m29: m29 })) {
  assert.equal(await kod(f(PA, B)), 'OBYEKT_DOIRA', nom); assert.equal(await kod(f(PTOA, B)), 'OBYEKT_DOIRA', nom + ' PTO');
  for (const [u, o] of [[PA, A], [PX, B], [PTO, B]]) assert.notEqual(await kod(f(u, o)), 'OBYEKT_DOIRA', nom);
  assert.ok(['RUXSAT', 'OBYEKT_BEGONA', 'OBYEKT_SCOPE_MISMATCH'].includes(await kod(f(BEGONAP, A))), nom + ' begona: ' + await kod(f(BEGONAP, A))); assert.equal(await kod(f(KUZ, A)), 'RUXSAT', nom + ' kuzatuvchi');
}
for (const [nom, f] of Object.entries(YOZUV)) { assert.equal(await kod(f(PA, A)), 'ok', nom); assert.equal(await kod(f(PX, B)), 'ok', nom); assert.equal(await kod(f(PTO, B)), 'ok', nom); }
const soni = (await one('select count(*)::int n from t2_akt where obyekt_id = $1', [B])).n; await fakt(PA, B, QB); assert.equal((await one('select count(*)::int n from t2_akt where obyekt_id = $1', [B])).n, soni);
const op = uid(); assert.equal((await zayavka(PA, A, op)).ok, true); const t1 = await zayavka(PA, A, op); assert.equal(t1.ok, true);
ok('doira: biriktirilgan prorab va PTO faqat o\'z obyektiga; biriktirilmagan prorab va PTO avvalgidek hammasiga; begona kompaniya va kuzatuvchi rad; rad bazaga iz qoldirmaydi');

// ── Naryad odami va imzolar ──
assert.equal(await kod(naryad(PA, A, QA, BEGONA)), 'USTA_BEGONA'); assert.equal(await kod(naryad(PA, A, QA, KETGAN)), 'USTA_BEGONA'); assert.equal(await kod(naryad(PA, A, QA, 999999)), 'USTA_BEGONA'); assert.equal(await kod(naryad(PA, A, QA, null)), 'ok');
ok('naryad faqat shu kompaniyaning ishlayotgan odamiga; tizimda yo\'q usta (faqat ismi) avvalgidek');
const bajarilgan = async () => { const r = await naryad(PA, A, QA); await q(`update t2_naryad set holat = 'bajarildi' where id = $1`, [r.id]); return r.id; };
const N1 = await bajarilgan(), N2 = await bajarilgan(), N3 = await bajarilgan();
assert.equal(await kod(imzo(USTA, N1, 'brigadir')), 'IMZO_ORNI_BOSHQA'); assert.equal(await kod(imzo(USTA, N1, 'master')), 'ok'); assert.equal(await kod(imzo(USTA, N1, 'brigadir')), 'IKKI_IMZO_BIR_ODAM');
assert.equal((await imzo(USTA, N1, 'master')).allaqachon, true); assert.equal(await kod(imzo(BRIG, N1, 'master')), 'ok', 'qo\'yilgan imzo o\'zgarmaydi'); assert.equal((await one(`select imzoladi_actor_id a from t2_maydon_naryad_imzo where naryad_id = $1 and rol = 'master'`, [N1])).a, USTA);
assert.equal(await kod(imzo(BRIG, N1, 'brigadir')), 'ok'); assert.equal(await kod(imzo(BRIG, N2, 'brigadir')), 'ok'); assert.equal(await kod(imzo(BRIG, N2, 'master')), 'IKKI_IMZO_BIR_ODAM');
assert.equal(await kod(imzo(PA, N3, 'master')), 'ok'); assert.equal(await kod(imzo(PA, N3, 'brigadir')), 'IKKI_IMZO_BIR_ODAM'); assert.equal(await kod(imzo(PX, N3, 'brigadir')), 'ok');
ok('ikki imzo - ikki odam: usta usta o\'rnida, brigadir brigadir o\'rnida; ikkalasini bitta odam qo\'ya olmaydi (prorab ham)');

// ── Smetada yo'q ish ──
const opT = uid(); const r = await tashqari(PA, A, {}, opT); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal((await tashqari(PA, A, {}, opT)).takror, true);
const y = await one('select obyekt_id, tur, qoshimcha, change_type, narx, summa, hajm::float8 h, (select nom from t2_qator b where b.id = q.ota_id) bolim from t2_qator q where id = $1', [r.qator_id]);
assert.deepEqual(y, { obyekt_id: A, tur: 'bl', qoshimcha: true, change_type: 'ADDITIONAL', narx: null, summa: null, h: 2, bolim: 'СМЕТАДАН ТАШҚАРИ ИШЛАР' });
assert.equal((await one(`select count(*)::int n from t2_akt_qator where qator_id = $1`, [r.qator_id])).n, 1); // fakt bir marta
for (const x of [{ p_command: 'replacement', p_almashtirilayotgan_qator_id: QA }, { p_katalogga_saqla: true }, { p_resurslar: [{ tur: 'mat', nom: 'Qum', birlik: 'm3', hajm: 1 }] }]) assert.equal(await kod(tashqari(PA, A, x)), 'WRITE_ROLE_REQUIRED', JSON.stringify(x));
assert.equal(await kod(tashqari(PA, B)), 'OBYEKT_DOIRA'); for (const u of [USTA, KUZ]) assert.match(await kod(tashqari(u, A)), /WRITE_ROLE_REQUIRED|RUXSAT/); assert.equal(await kod(tashqari(BEGONAP, A)), 'RUXSAT');
assert.equal(await kod(tashqari(PTO, B)), 'ok'); assert.equal(await kod(tashqari(PTO, B, { p_katalogga_saqla: true, p_nom: 'Boshqa' })), 'ok');
const bolim = (await one(`select id, versiya from t2_qator where obyekt_id = $1 and tur = 'rz'`, [A]));
const togridan = (command) => kod(rpc('t2_addrepl_execute_v1', { p_request: { command, kompaniya_id: K, actor_id: PA, obyekt_id: A, ota_qator_id: bolim.id, nom: 'Yashirin', birlik: 'm2', hajm: 1, sabab: 'sinov', operation_id: uid(), kutilgan_versiya: bolim.versiya } }));
for (const c of ['additional', 'replacement', 'resource']) assert.equal(await togridan(c), 'RUXSAT', 'to\'g\'ridan ' + c);
ok('prorab smetada yo\'q ishni fakt bilan yozadi: qo\'shimcha bo\'limga, narxsiz, bir marta; zamena, resurs, katalog, boshqa obyekt va smetaga to\'g\'ridan yozish - rad; PTO avvalgidek');

// ── Rollback ──
await db.exec(mig('.rollback')); assert.deepEqual(await defs(), ESKI); await db.exec(mig()); await db.exec(mig('.acceptance'));
ok('rollback: 7 funksiya harfma-harf avvalgi holiga qaytadi; qayta qo\'llanadi');
await db.close();
console.log(`maydon-yozuv-doira: ${n} guruh OK`);
