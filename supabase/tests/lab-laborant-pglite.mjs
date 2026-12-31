// 20270303203000 - LABORANT: o'z laboratoriyasi va tashqi laboratoriya, protokolning АОСР ga o'zi ilova bo'lishi, tashqi laboratoriyaning doirasi.
// Hamma migratsiya yuklangan toza bazada, HAQIQIY rollar, HAQIQIY taklif va yozuv funksiyalari bilan (stub yo'q; real ma'lumot yo'q, prodga ulanmaydi).
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/lab-laborant-pglite.mjs       LAB_SNAP - (ixtiyoriy) tayyor baza nusxasi.
import assert from 'node:assert/strict';
import { createHash, randomUUID as U } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const NOM = '20270303203000_t2_lab_laborant_v1';
const mig = (t = '') => readFileSync(new URL(`../migrations/${NOM}${t}.sql`, import.meta.url), 'utf8');
let db;
if (process.env.LAB_SNAP) db = new PGlite({ loadDataDir: new Blob([readFileSync(process.env.LAB_SNAP)]) });
else { db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270303202999' }); }
await db.waitReady;

let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args).map((x) => (x && typeof x === 'object' && !Array.isArray(x) ? JSON.stringify(x) : x)))).r; };
const rad = async (p, re) => { await assert.rejects(p, (e) => re.test(`${e.code} ${e.message}`)); };
const kun = (d) => new Date(Date.now() + 5 * 3600e3 + d * 86400e3).toISOString().slice(0, 10);

// ───── Tomonlar ─────
const komp = async (nom, inn) => (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol, inn) values ($1, $1, $2, true, $3) returning id`, [nom, 'LBR' + inn.slice(0, 3), inn])).id;
const K = await komp('Pudratchi A', '301000001'), B = await komp('Begona pudratchi', '302000002'), LA = await komp('Laboratoriya A', '303000003'), LB = await komp('Laboratoriya B', '304000004');
const odam = async (rol, k) => {
  const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, [`lbr_${rol}_${k}`])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u;
};
const P = {}; for (const r of ['boss', 'pto', 'prorab', 'laborant', 'usta', 'inspektor']) P[r] = await odam(r, K);
const BP = { boss: await odam('boss', B), laborant: await odam('laborant', B) };
const A = { boss: await odam('boss', LA), laborant: await odam('laborant', LA), inspektor: await odam('inspektor', LA) };
const L2 = { boss: await odam('boss', LB), laborant: await odam('laborant', LB) };
const LY = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov loyiha') returning id`, [K])).id;
const obyekt = async (nom, k = K, l = LY) => (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [k, l, nom])).id;
const O1 = await obyekt('Maktab'), O2 = await obyekt('YASHIRIN-OBYEKT-B'), OB = await obyekt('Begona obyekt', B, null);
const SH = (await one(`insert into t2_shartnoma(kompaniya_id, raqam, nom, holat) values ($1, 'MAXFIY-SH-1', 'MAXFIY-SHARTNOMA', 'faol') returning id`, [K])).id;
await q(`insert into t2_shartnoma_bog(shartnoma_id, obyekt_id, holat) values ($1, $2, 'faol'), ($1, $3, 'faol')`, [SH, O1, O2]);
const qator = async (o, nom, k = K, b = 'м3') => (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm, narx, summa) values ($1, $2, 'bl', 'E1', $3, $4, 10, 98765, 987650) returning id`, [o, k, nom, b])).id;
const Q1 = await qator(O1, 'Бетонирование фундамента В25'), Q2 = await qator(O1, 'Бетонирование колонн В30'), Q3 = await qator(O1, 'MAXFIY-SMETA-ISHI', K, 'м2'), Q4 = await qator(O2, 'YASHIRIN бетон'), QB = await qator(OB, 'Begona бетон', B);
const Q5 = await qator(O1, 'Бетонирование стен'), Q6 = await qator(O1, 'Бетонирование плиты');
/** davr - ish davri [boshlanish, tugash]; sinov betoni kun(-30) da quyilgan, shuning uchun sukut bo'yicha mos keladi. */
const akt = async (o, ids, raqam, k = K, holat = 'yangi', davr = [kun(-40), kun(-1)]) => {
  const a = (await one(`insert into t2_aosr(kompaniya_id, obyekt_id, raqam, ish_nomi, holat, tur, sana, boshlanish_sana, tugash_sana) values ($1, $2, $3, $4, $5, 'aosr', $8, $6, $7) returning id`, [k, o, raqam, `Akt ishi ${raqam}`, holat, davr[0], davr[1], davr[1] ?? kun(0)])).id;
  for (const i of ids) await q(`insert into t2_aosr_bog(aosr_id, qator_id, kompaniya_id) values ($1, $2, $3)`, [a, i, k]); return a;
};
let dn = 900000;
const hujjat = async (k, st = 'stored') => { dn++; await q(`insert into t2_document_registry(id, kompaniya_id, document_type, status, canonical_storage_status, original_filename, mime_type) values ($1, $2, 'lab_protokol', 'active', $3, 'p.pdf', 'application/pdf')`, [dn, k, st]); return dn; };
const hash = (s) => createHash('sha256').update(s).digest('hex');
/** Haqiqiy yo'l: pudratchi obyektga taklif qiladi, laboratoriya rahbari qabul qiladi. */
const ulan = async (labBoss, lab, obs, inn, rol = 'laboratoriya') => {
  const kod = hash('kod' + U());
  const t = await rpc('t2_kompaniya_taklif_yarat_v2', { p_actor_id: P.boss, p_kompaniya_id: K, p_shartnoma_tomon_id: null, p_inn: null, p_nom: 'Lab', p_taklif_rol: 'pudratchi', p_qabul_rol: rol, p_muddat_kun: 7, p_kod_xesh: kod, p_obyekt_idlar: obs, p_shartnoma_id: null, p_operation_id: U() });
  assert.equal(t.ok, true, JSON.stringify(t));
  const r = await rpc('t2_kompaniya_taklif_qabul_v1', { p_actor_id: labBoss, p_kod_xesh: kod, p_rejim: 'mavjud', p_mavjud_kompaniya_id: lab, p_nom: null, p_inn: inn, p_telefon: null, p_operation_id: U() });
  assert.equal(r.ok, true, JSON.stringify(r)); return { id: t.id, doira: t.doira };
};
const grantlar = async (al) => (await q(`select resurs, amallar, obyekt_id from t2_tomon_grant where aloqa_id = $1 and holat = 'faol' order by resurs`, [al]));

const namunaYoz = (u, k, m, op = U()) => rpc('t2_lab_namuna_yoz_v1', { p_actor_id: u, p_kompaniya_id: k, p_malumot: m, p_operation_id: op });
const namunaOl = (u, k, m, op = U()) => rpc('t2_lab_namuna_ol_v1', { p_actor_id: u, p_kompaniya_id: k, p_malumot: m, p_operation_id: op });
const sorov = (u, al, o, x = {}, k = K) => rpc('t2_lab_sorov_yarat_v1', { p_actor_id: u, p_kompaniya_id: k, p_aloqa_id: al, p_sinov_turi: 'beton_kub', p_obyekt_id: o, p_aosr_id: x.aosr ?? null, p_qator_id: x.qator ?? null, p_konstruksiya: x.kons ?? 'Fm-1', p_joy: null, p_namuna_soni: 3, p_muddat: null, p_izoh: null, p_majburiy: true, p_asl_sorov_id: x.asl ?? null, p_operation_id: U() });
const beton = (mpa, talab = 25, x = {}) => ({ marka_sinf: 'B25', yosh_kun: 28, olchangan_mpa: mpa, talab_mpa: talab, quyma_sana: kun(-30), ...x });
let pr = 0; const raqam = () => `P-${++pr}`;
const natija = async (u, k, id, mpa, x = {}) => {
  const s = await one(`select versiya from t2_lab_sinov_sorov where murojaat_id = $1`, [id]);
  return rpc('t2_lab_sorov_natija_v1', { p_actor_id: u, p_kompaniya_id: k, p_murojaat_id: id, p_kutilgan_versiya: s.versiya, p_document_ids: [x.doc ?? await hujjat(k)],
    p_malumot: { natija: mpa >= 25 ? 'mos' : 'mos_emas', protokol_raqam: x.raqam ?? raqam(), protokol_sana: kun(0), xulosa: mpa >= 25 ? null : 'Mustahkamlik yetmadi', maydon: beton(mpa), ...(x.m ?? {}) } });
};
const royxat = (u, k, yonalish = 'kelgan') => rpc('t2_lab_sorov_royxat_v1', { p_actor_id: u, p_kompaniya_id: k, p_yonalish: yonalish, p_holat: null, p_obyekt_id: null, p_aosr_id: null, p_limit: 100 });
const tafsilot = (u, k, id) => rpc('t2_lab_sorov_tafsilot_v1', { p_actor_id: u, p_kompaniya_id: k, p_murojaat_id: id });
const ozProtokol = async (u, k, o, x = {}) => rpc('t2_lab_oz_protokol_v1', { p_actor_id: u, p_kompaniya_id: k, p_obyekt_id: o, p_sinov_turi: x.turi ?? 'beton_kub', p_namuna_id: x.namuna ?? null, p_kun: x.kun ?? null, p_qator_id: x.qator ?? null, p_aosr_id: x.aosr ?? null,
  p_malumot: { natija: 'mos', protokol_raqam: raqam(), protokol_sana: kun(0), xulosa: null, maydon: beton(27), konstruksiya: 'Sinov', ...(x.m ?? {}) }, p_document_ids: x.docs ?? [await hujjat(k)], p_operation_id: x.op ?? U() });
const ilova = (u, o, k = K) => rpc('t2_lab_aosr_ilova_v1', { p_actor_id: u, p_kompaniya_id: k, p_obyekt_id: o });
const ilovaYoz = (u, pid, aid, amal, op = U(), k = K) => rpc('t2_lab_aosr_ilova_yoz_v1', { p_actor_id: u, p_kompaniya_id: k, p_protokol_id: pid, p_aosr_id: aid, p_amal: amal, p_operation_id: op });
const bogAkt = async (pid) => (await q(`select aosr_id from t2_lab_protokol_bog where protokol_id = $1 and aosr_id is not null order by 1`, [pid])).map((x) => Number(x.aosr_id));
const kozgu = async (id) => Number((await one(`select mirror_protokol_id m from t2_lab_sinov_sorov where murojaat_id = $1`, [id])).m);
const aktHolat = async (id) => one(`select to_jsonb(a) - 'yangilandi' r from t2_aosr a where id = $1`, [id]);

// ───── 1. OLDIN: uzilishlar haqiqatan bor ─────
await rad(namunaYoz(P.laborant, K, { konstruksiya: 'x', quyish_sana: kun(0) }), /TOMON_ROL_YETARLI_EMAS/);
await rad(namunaYoz(A.laborant, LA, { konstruksiya: 'x', quyish_sana: kun(0) }), /TOMON_ROL_YETARLI_EMAS/);
ok('oldin: laborant (o\'z va tashqi) namuna ham yoza olmaydi');
const eskiAloqa = await ulan(A.boss, LA, [O1], '303000003');
const eskiGrant = await grantlar(eskiAloqa.id);
assert.deepEqual(eskiGrant.map((x) => x.resurs), ['obyekt_holat']);
ok('oldin: laboratoriya taklifi «obyekt holati»ni ochadi, sinov so\'rovi shablonda yo\'q');
const eskiS = await sorov(P.pto, eskiAloqa.id, O1, { qator: Q5, kons: 'Devor' }); assert.equal(eskiS.ok, true, JSON.stringify(eskiS));
const AE = await akt(O1, [Q5], 'AE');
assert.equal((await natija(A.boss, LA, eskiS.id, 30)).ok, true);
assert.deepEqual(await bogAkt(await kozgu(eskiS.id)), []);
ok('oldin: ish qatori ma\'lum bo\'lsa ham protokol aktga ulanmaydi');

const FN = ['t2_lab_sozlama_saqla_v1', '_t2_tomon_lab_fayl_biriktir_v1', 't2_nazorat_aosr_korik_v1', 't2_nazorat_qabul_v1', 't2_tomon_hujjat_ol_v1', '_t2_lab_rol_ok', 't2_lab_sorov_royxat_v1', 't2_lab_sorov_tafsilot_v1', 't2_lab_ish_v1', 't2_lab_beton_fakt_v1', 't2_lab_sorov_natija_v1'];
const tariflar = async () => [...await Promise.all(FN.map(async (f) => (await q(`select md5(pg_get_functiondef(oid)) d from pg_proc where proname = $1`, [f])).map((x) => x.d).join())), (await one(`select pg_get_viewdef('t2_lab_protokol_reestr'::regclass) d`)).d];
const T0 = await tariflar();
await db.exec(mig()); await db.exec(mig());
const acc = (await db.exec(mig('.acceptance'))).at(-1).rows; assert.deepEqual(acc.filter((x) => !x.ok), []);
await db.exec(mig('.rollback')); assert.deepEqual(await tariflar(), T0); await db.exec(mig());
ok(`migratsiya ikki marta, acceptance (${acc.length}), rollback aynan oldingi ta'rif, qayta qo'llash`);
assert.deepEqual(await grantlar(eskiAloqa.id), eskiGrant);
assert.deepEqual(await bogAkt(await kozgu(eskiS.id)), []);
ok('mavjud aloqa ruxsatlari va eski protokol bog\'lari o\'zgarmadi');

// ───── 2. O'z laboratoriyasi ─────
const fakt = await rpc('t2_fakt_yoz_v2', { p_obyekt_id: O1, p_sana: kun(0), p_qatorlar: JSON.stringify([{ qator_id: Number(Q1), hajm: 4 }]), p_actor_id: P.pto, p_operation_id: U(), p_izoh: null, p_raqam: null, p_actor_label: 'pto' });
assert.equal(fakt.ok, true, JSON.stringify(fakt));
const bf = (await rpc('t2_lab_beton_fakt_v1', { p_actor_id: P.laborant, p_kompaniya_id: K })).natija;
assert.deepEqual(bf.map((x) => [x.obyekt_id, x.aloqa_id, x.qator_id]), [[Number(O1), null, Number(Q1)]]);
assert.ok(!/hajm|narx|summa/.test(JSON.stringify(bf)));
ok('laborant o\'z obyektida quyilgan betonni ko\'radi (hajm va pulsiz)');
const ozOb = (await rpc('t2_lab_oz_obyektlar_v1', { p_actor_id: P.laborant, p_kompaniya_id: K })).natija;
assert.deepEqual(ozOb.map((x) => x.obyekt_nom).sort(), ['Maktab', 'YASHIRIN-OBYEKT-B']);
assert.deepEqual((await rpc('t2_lab_oz_obyektlar_v1', { p_actor_id: P.usta, p_kompaniya_id: K })).natija, []);
await rad(rpc('t2_lab_oz_obyektlar_v1', { p_actor_id: BP.laborant, p_kompaniya_id: K }), /42501|AZO|ACCESS/i);

const opN = U();
const n1 = await namunaOl(P.laborant, K, { obyekt_id: O1, qator_id: Q1, konstruksiya: 'Fundament', klass: 'B25', quyish_sana: kun(-30), kub_soni: 3 }, opN); assert.equal(n1.ok, true, JSON.stringify(n1));
assert.equal((await namunaOl(P.laborant, K, { obyekt_id: O1, konstruksiya: 'Fundament', quyish_sana: kun(-30) }, opN)).id, n1.id);
assert.equal((await one(`select count(*)::int c from t2_lab_namuna where kompaniya_id = $1`, [K])).c, 1);
ok('namuna oladi; aloqa uzilib qayta yuborilsa bitta yozuv');
assert.equal((await namunaOl(P.laborant, K, { obyekt_id: OB, konstruksiya: 'x', quyish_sana: kun(0) })).code, 'OBYEKT_YOPIQ');
assert.equal((await namunaOl(P.laborant, K, { obyekt_id: O1, qator_id: QB, konstruksiya: 'x', quyish_sana: kun(0) })).code, 'QATOR_BEGONA');
await rad(namunaOl(P.usta, K, { obyekt_id: O1, konstruksiya: 'x', quyish_sana: kun(0) }), /TOMON_ROL/);
await rad(namunaOl(P.prorab, K, { obyekt_id: O1, konstruksiya: 'x', quyish_sana: kun(0) }), /TOMON_ROL/);
await rad(namunaOl(BP.laborant, K, { obyekt_id: O1, konstruksiya: 'x', quyish_sana: kun(0) }), /42501|AZO|ACCESS/i);
ok('begona obyekt, begona qator, boshqa rol va boshqa kompaniya rad etiladi');

const A1 = await akt(O1, [Q1], 'A1'); const oldA1 = await aktHolat(A1);
const opP = U();
const p1 = await ozProtokol(P.laborant, K, O1, { namuna: n1.id, kun: 28, op: opP }); assert.equal(p1.ok, true, JSON.stringify(p1));
assert.equal(p1.aosr_id, Number(A1)); assert.deepEqual(await bogAkt(p1.id), [Number(A1)]);
assert.deepEqual(await aktHolat(A1), oldA1);
const p1q = await ozProtokol(P.laborant, K, O1, { namuna: n1.id, kun: 28, op: opP }); assert.deepEqual([p1q.qayta, p1q.id, p1q.aosr_id], [true, p1.id, Number(A1)]);
const ish = (await rpc('t2_lab_ish_v1', { p_actor_id: P.laborant, p_kompaniya_id: K })).namunalar[0];
assert.deepEqual([ish.protokol28_id, ish.sinov28_natija, ish.sinov7_id], [p1.id, 'mos', null]);
assert.deepEqual((await one(`select maydon->>'olchangan_mpa' m, summa from t2_lab_protokol where id = $1`, [p1.id])), { m: '27', summa: null });
ok('fakt -> namuna -> «mos» protokol -> yagona ochiq АОСР ga o\'zi ilova bo\'ldi; akt qatori o\'zgarmadi; takror yuborish bitta protokol');

assert.equal((await ozProtokol(P.laborant, K, O1, { namuna: n1.id, kun: 28 })).code, 'NAMUNA_BAND');
assert.equal((await ozProtokol(P.laborant, K, O1, { m: { maydon: beton(20) } })).code, 'LAB_NATIJA_ZID');
assert.equal((await ozProtokol(P.laborant, K, O1, { docs: [] })).code, 'FAYL_KERAK');
assert.equal((await ozProtokol(P.laborant, K, O1, { docs: [await hujjat(LA)] })).code, 'DALIL_BEGONA');
assert.equal((await ozProtokol(P.laborant, K, O1, { docs: [await hujjat(K, 'pending')] })).code, 'DALIL_BEGONA');
assert.equal((await ozProtokol(P.laborant, K, OB)).code, 'OBYEKT_YOPIQ');
assert.equal((await ozProtokol(P.laborant, K, O1, { aosr: await akt(O2, [Q4], 'A-O2') })).code, 'AOSR_BEGONA');
await rad(ozProtokol(P.usta, K, O1), /TOMON_ROL/); await rad(ozProtokol(P.pto, K, O1), /TOMON_ROL/); await rad(ozProtokol(BP.laborant, K, O1), /42501|AZO|ACCESS/i);
ok('zid «mos», faylsiz, begona fayl, begona obyekt/akt, boshqa rol rad etiladi');

const A2 = await akt(O1, [Q2], 'A2');
const fail = await ozProtokol(P.laborant, K, O1, { qator: Q2, aosr: A2, m: { natija: 'mos_emas', xulosa: 'Yetmadi', maydon: beton(18) } });
assert.equal(fail.ok, true, JSON.stringify(fail)); assert.deepEqual([fail.aosr_id, await bogAkt(fail.id)], [null, []]);
assert.deepEqual((await ilova(P.pto, O1)).takliflar.filter((x) => x.protokol_id === fail.id), []);
assert.equal((await ilovaYoz(P.pto, fail.id, A2, 'ula')).code, 'NATIJA');
ok('«mos emas» protokol aktga ulanmaydi, taklif qilinmaydi, qo\'lda bosib ham ulanmaydi');

// ───── 3. Bir nechta akt: tanlov, uzish, muzlagan akt ─────
const A2b = await akt(O1, [Q2], 'A2b');
const p2 = await ozProtokol(P.laborant, K, O1, { qator: Q2 }); assert.equal(p2.aosr_id, null);
let il = await ilova(P.pto, O1);
const eskiP = await kozgu(eskiS.id);
assert.deepEqual(il.takliflar.map((x) => [x.protokol_id, x.aktlar.map((y) => y.id)]), [[p2.id, [Number(A2), Number(A2b)]], [eskiP, [Number(AE)]]]);
assert.deepEqual(il.ilovalar.map((x) => [x.protokol_id, x.aosr_id]), [[p1.id, Number(A1)]]);
assert.equal(il.yoza_oladi, true); assert.equal((await ilova(P.laborant, O1)).yoza_oladi, false);
await rad(ilovaYoz(P.laborant, p2.id, A2b, 'ula'), /TOMON_ROL|42501/); await rad(ilovaYoz(P.prorab, p2.id, A2b, 'ula'), /TOMON_ROL|42501/); await rad(ilovaYoz(BP.boss, p2.id, A2b, 'ula'), /42501|AZO|ACCESS/i);
const opI = U();
assert.equal((await ilovaYoz(P.pto, p2.id, A2b, 'ula', opI)).ok, true); assert.equal((await ilovaYoz(P.pto, p2.id, A2b, 'ula', opI)).qayta, true);
assert.deepEqual(await bogAkt(p2.id), [Number(A2b)]); assert.deepEqual((await ilova(P.pto, O1)).takliflar.map((x) => x.protokol_id), [eskiP]);
ok('ikki akt mos kelsa o\'zi ulanmaydi: PTO bir bosishda tanlaydi (migratsiyadan oldingi protokol ham taklif bo\'ladi); laborant, prorab va begona tanlay olmaydi');
assert.equal((await ilovaYoz(P.pto, p1.id, A1, 'uz')).ok, true); assert.deepEqual(await bogAkt(p1.id), []);
await q(`delete from t2_aosr_bog where aosr_id = $1`, [A1]); await q(`insert into t2_aosr_bog(aosr_id, qator_id, kompaniya_id) values ($1, $2, $3)`, [A1, Q1, K]);
assert.deepEqual(await bogAkt(p1.id), []); assert.deepEqual((await ilova(P.pto, O1)).takliflar.map((x) => x.protokol_id), [eskiP]);
ok('PTO uzgan ilova qayta o\'zi ulanmaydi va qayta so\'ralmaydi');

const p6 = await ozProtokol(P.laborant, K, O1, { qator: Q6 }); assert.equal(p6.aosr_id, null);
const A6 = await akt(O1, [Q6], 'A6'); assert.deepEqual(await bogAkt(p6.id), [Number(A6)]);
ok('protokoldan KEYIN tuzilgan akt ham uni o\'zi topadi');
const Q7 = await qator(O1, 'Бетон лестниц'); const A7 = await akt(O1, [Q7], 'A7'); await q(`update t2_aosr set holat = 'qogoz' where id = $1`, [A7]);
const p7 = await ozProtokol(P.laborant, K, O1, { qator: Q7 }); assert.deepEqual([p7.aosr_id, await bogAkt(p7.id)], [null, []]);
assert.equal((await ilovaYoz(P.pto, p7.id, A7, 'ula')).code, 'AKT_YOPIQ');
const A7b = await akt(O1, [Q7], 'A7b'); assert.deepEqual(await bogAkt(p7.id), []);
assert.deepEqual((await ilova(P.pto, O1)).takliflar.find((x) => x.protokol_id === p7.id).aktlar.map((x) => x.id), [Number(A7b)]);
ok('imzolangan aktga tegilmaydi; shu ishning keyingi akti mashina taxmini bilan emas, PTO tanlovi bilan ulanadi');
const Q8 = await qator(O1, 'Бетон пола'); const A8 = await akt(O1, [Q8], 'A8'); await q(`update t2_aosr set qoralama_belgi = false where id = $1`, [A8]);
const p8 = await ozProtokol(P.laborant, K, O1, { qator: Q8 }); assert.equal(p8.aosr_id, null);
assert.equal((await ilova(P.pto, O1)).takliflar.some((x) => x.protokol_id === p8.id), true);
ok('PTO tasdiqlagan (hali imzolanmagan) aktga ham o\'zi ulanmaydi - faqat taklif');

// ───── 3a. Sana: namuna akt davridan bo'lmasa o'zi ulanmaydi; noma'lum sana «mos» deb olinmaydi ─────
const taklif = async (pid, o = O1) => (await ilova(P.pto, o)).takliflar.find((x) => x.protokol_id === pid);
const tahrir = (id, b, t) => q(`update t2_aosr set boshlanish_sana = $2, tugash_sana = $3 where id = $1`, [id, b, t]);
const Q12 = await qator(O1, 'Бетон опор'); const A12 = await akt(O1, [Q12], 'A12', K, 'yangi', [kun(-400), kun(-380)]); const eskiA12 = await aktHolat(A12);
const p12 = await ozProtokol(P.laborant, K, O1, { qator: Q12 });
assert.deepEqual([p12.ok, p12.aosr_id, p12.aosr_sabab, await bogAkt(p12.id)], [true, null, 'sana_tashqari', []]);
assert.deepEqual((await taklif(p12.id)).aktlar.map((x) => [x.id, x.sabab, x.boshlanish_sana, x.tugash_sana]), [[Number(A12), 'sana_tashqari', kun(-400), kun(-380)]]);
assert.equal((await taklif(p12.id)).namuna_sana, kun(-30));
const rad12 = await ilovaYoz(P.pto, p12.id, A12, 'ula'); assert.equal(rad12.code, 'SANA_TASHQARI'); assert.match(rad12.error, /boshqa davr/);
const p12b = await ozProtokol(P.laborant, K, O1, { aosr: A12 });
assert.deepEqual([p12b.ok, p12b.aosr_id, p12b.aosr_sabab, await bogAkt(p12b.id), await taklif(p12b.id)], [true, null, 'sana_tashqari', [], undefined]);
await q(`delete from t2_aosr_bog where aosr_id = $1`, [A12]); await q(`insert into t2_aosr_bog(aosr_id, qator_id, kompaniya_id) values ($1, $2, $3)`, [A12, Q12, K]);
assert.deepEqual(await bogAkt(p12.id), []); assert.deepEqual(await aktHolat(A12), eskiA12);
ok('boshqa davr akti: laborant tanlasa ham, trigger orqali ham, PTO bossa ham ulanmaydi; sababi va sanalari ko\'rinadi, protokol saqlanadi');
const A12b = await akt(O1, [Q12], 'A12b'); assert.deepEqual(await bogAkt(p12.id), [Number(A12b)]);
ok('shu ishning o\'z davridagi akti tuzilganda protokol unga o\'zi ulanadi (boshqa davr akti xalaqit bermaydi)');

const Q13 = await qator(O1, 'Бетон площадки'); const A13 = await akt(O1, [Q13], 'A13', K, 'yangi', [kun(-40), kun(-25)]);
const p13 = await ozProtokol(P.laborant, K, O1, { qator: Q13 }); assert.deepEqual([p13.aosr_id, p13.aosr_sabab], [Number(A13), null]);
ok('28 kunlik protokol akt davri va akt sanasidan keyin chiqsa ham ulanadi: quyilgan sana solishtiriladi');

const Q14 = await qator(O1, 'Бетон ростверка'); const A14 = await akt(O1, [Q14], 'A14', K, 'yangi', [null, null]);
const p14 = await ozProtokol(P.laborant, K, O1, { qator: Q14 }); assert.deepEqual([p14.aosr_id, p14.aosr_sabab], [null, 'sana_nomalum']);
assert.deepEqual((await taklif(p14.id)).aktlar.map((x) => [x.id, x.sabab]), [[Number(A14), 'sana_nomalum']]);
await tahrir(A14, kun(-35), null); assert.deepEqual(await bogAkt(p14.id), []);
await tahrir(A14, kun(-35), kun(-29)); assert.deepEqual(await bogAkt(p14.id), [Number(A14)]);
ok('akt davri yozilmagan yoki yarim: ulanmaydi, PTO ga sababi bilan taklif; davr yozilgach o\'zi ulanadi');
const Q15 = await qator(O1, 'Бетон приямка'); const A15 = await akt(O1, [Q15], 'A15');
const p15 = await ozProtokol(P.laborant, K, O1, { qator: Q15, m: { maydon: beton(27, 25, { quyma_sana: undefined }) } }); assert.deepEqual([p15.aosr_id, p15.aosr_sabab], [null, 'sana_nomalum']);
assert.equal((await taklif(p15.id)).namuna_sana, null); assert.equal((await ilovaYoz(P.pto, p15.id, A15, 'ula')).ok, true); assert.deepEqual(await bogAkt(p15.id), [Number(A15)]);
const n15 = await namunaOl(P.laborant, K, { obyekt_id: O1, qator_id: Q15, konstruksiya: 'Priyamok', klass: 'B25', quyish_sana: kun(-31) });
assert.equal((await ozProtokol(P.laborant, K, O1, { namuna: n15.id, kun: 28 })).aosr_sabab, 'sana_nomalum');
ok('quyma sanasi yozilmagan yoki namunadagidan boshqa: noma\'lum deb qoladi, PTO o\'zi qaror qiladi');
const Q16 = await qator(O1, 'Уплотнение грунта'); await akt(O1, [Q16], 'A16', K, 'yangi', [kun(-3), kun(0)]);
const grunt = { maydon: { qatlam: '1', olchangan_k: 0.97, talab_k: 0.95 } };
assert.notEqual((await ozProtokol(P.laborant, K, O1, { turi: 'grunt_zichlik', qator: Q16, m: grunt })).aosr_id, null);
assert.equal((await ozProtokol(P.laborant, K, O1, { turi: 'grunt_zichlik', qator: Q16, m: { ...grunt, protokol_sana: kun(-9) } })).aosr_sabab, 'sana_nomalum');
const p16 = await ozProtokol(P.laborant, K, O1, { qator: Q16, aosr: A15 }); assert.deepEqual([p16.aosr_id, p16.aosr_sabab], [null, 'ish_boshqa']);
assert.deepEqual((await taklif(p16.id)).aktlar.filter((x) => x.id === Number(A15)).map((x) => x.sabab), ['ish_boshqa']);
ok('namuna sanasi yo\'q sinov: faqat protokol sanasi akt davrida bo\'lsa ulanadi; boshqa ishning akti tanlansa ulanmaydi, PTO ko\'radi');

// ───── 3b. Laborant tasdiqlangan yoki imzolangan aktga tegmaydi, PTO ko'radi ─────
const p8b = await ozProtokol(P.laborant, K, O1, { aosr: A8 }); assert.deepEqual([p8b.ok, p8b.aosr_id, p8b.aosr_sabab, await bogAkt(p8b.id)], [true, null, 'tasdiqlangan', []]);
assert.deepEqual((await taklif(p8b.id)).aktlar.map((x) => [x.id, x.sabab]), [[Number(A8), 'tasdiqlangan']]);
await rad(ilovaYoz(P.laborant, p8b.id, A8, 'ula'), /TOMON_ROL|42501/); assert.deepEqual(await bogAkt(p8b.id), []);
assert.equal((await ilovaYoz(P.pto, p8b.id, A8, 'ula')).ok, true); assert.deepEqual(await bogAkt(p8b.id), [Number(A8)]);
const p7b = await ozProtokol(P.laborant, K, O1, { aosr: A7 }); assert.deepEqual([p7b.ok, p7b.aosr_id, p7b.aosr_sabab, await bogAkt(p7b.id)], [true, null, 'yopiq', []]);
assert.deepEqual((await taklif(p7b.id)).aktlar.map((x) => [x.id, x.sabab]), [[Number(A7), 'yopiq']]);
assert.equal((await ilovaYoz(P.pto, p7b.id, A7, 'ula')).code, 'AKT_YOPIQ');
ok('laborant tasdiqlangan/imzolangan aktni tanlasa: akt o\'zgarmaydi, protokol saqlanadi, PTO ga «ulash kerak» yoki «imzolangan» deb chiqadi');

// ───── 3c. Ko'p varaqli protokol ─────
const [v1, v2, v3] = [await hujjat(K), await hujjat(K), await hujjat(K)];
const Q17 = await qator(O1, 'Бетон парапета'); const A17 = await akt(O1, [Q17], 'A17'); const opV = U();
const pv = await ozProtokol(P.laborant, K, O1, { qator: Q17, docs: [v3, v1, v2, v1], op: opV }); assert.equal(pv.aosr_id, Number(A17));
const reestr = async (id) => (await one(`select fayl_document_id f, varaqlar from t2_lab_protokol_reestr where id = $1`, [id]));
assert.deepEqual(await reestr(pv.id), { f: String(v3), varaqlar: [v3, v1, v2] });
assert.equal((await ozProtokol(P.laborant, K, O1, { qator: Q17, docs: [v1], op: opV })).id, pv.id); assert.deepEqual((await reestr(pv.id)).varaqlar, [v3, v1, v2]);
const oz1 = (await rpc('t2_lab_ish_v1', { p_actor_id: P.laborant, p_kompaniya_id: K })).protokollar.find((x) => x.id === pv.id);
assert.deepEqual([oz1.varaqlar.map((x) => x.document_id), oz1.aosr_raqam], [[v3, v1, v2], 'A17']); assert.ok(!/summa|invoys/.test(JSON.stringify(oz1)));
assert.deepEqual((await ilova(P.pto, O1)).ilovalar.find((x) => x.protokol_id === pv.id).varaqlar.map((x) => x.document_id), [v3, v1, v2]);
assert.deepEqual((await rpc('t2_lab_ish_v1', { p_actor_id: P.usta, p_kompaniya_id: K })).protokollar, []);
assert.equal((await ozProtokol(P.laborant, K, O1, { docs: [v1, await hujjat(LA)] })).code, 'DALIL_BEGONA');
assert.deepEqual((await reestr(p1.id)).varaqlar.length, 1);
// eski yo'l: PTO bitta fayl bilan yozadi; keyin faylni almashtirsa eski varaqlar qolmaydi
const eskiYoz = await rpc('t2_lab_protokol_yoz_v1', { p_kompaniya_id: K, p_obyekt_id: O1, p_malumot: { raqam: raqam(), fayl_document_id: String(v2) }, p_operation_id: U() }); assert.deepEqual((await reestr(eskiYoz.id)).varaqlar, [v2]);
await rpc('t2_lab_protokol_yoz_v1', { p_kompaniya_id: K, p_obyekt_id: O1, p_malumot: { fayl_document_id: String(v2) }, p_id: pv.id, p_kutilgan_versiya: (await one(`select versiya v from t2_lab_protokol where id = $1`, [pv.id])).v });
assert.deepEqual((await reestr(pv.id)).varaqlar, [v2]); await q(`update t2_lab_protokol set fayl_document_id = $2 where id = $1`, [pv.id, String(v3)]);
ok('hamma varaq tartibi bilan saqlanadi, takror yuborish o\'zgartirmaydi, laborant va PTO ko\'radi; begona fayl rad; bitta faylli eski yo\'l avvalgidek');
// texnadzor: aktga ilova sifatida hamma varaq ro'yxatda va ochiladi
const T = await komp('Texnadzor', '305000005'), TI = await odam('inspektor', T), TB = await odam('boss', T);
const alT = (await ulan(TB, T, [O1], '305000005', 'texnadzor')).id;
const tqR = await rpc('t2_tomon_taqdim_yarat_v1', { p_actor_id: P.pto, p_kompaniya_id: K, p_aloqa_id: alT, p_resurs: 'aosr', p_manba_id: A17, p_izoh: null, p_operation_id: U() }); assert.equal(tqR.ok, true, JSON.stringify(tqR)); const tq = tqR.id;
const korik = await rpc('t2_nazorat_aosr_korik_v1', { p_actor_id: TI, p_kompaniya_id: T, p_taqdim_id: tq });
assert.deepEqual(korik.protokollar.map((x) => [x.document_id, x.varaqlar.map((y) => y.document_id)]), [[v3, [v3, v1, v2]]]);
await q(`update t2_document_registry set r2_key = 'r2/' || id where id = any ($1)`, [[v1, v2, v3]]);
const ol = (d) => rpc('t2_tomon_hujjat_ol_v1', { p_actor_id: TI, p_document_id: d });
for (const d of [v1, v2, v3]) assert.equal((await ol(d)).ok, true, `varaq ${d}`);
assert.equal((await ol(Number((await reestr(p8.id)).f))).code, 'DOCUMENT_FORBIDDEN');
assert.equal((await rpc('t2_tomon_hujjat_ol_v1', { p_actor_id: BP.boss, p_document_id: v1 })).code, 'DOCUMENT_FORBIDDEN');
ok('texnadzor yuborilgan aktda hamma varaqni ko\'radi va ochadi; yuborilmagan aktning protokoli va begona yopiq');
// «mos emas»: predpisaniya qoralamasiga hamma varaq
const [f1, f2] = [await hujjat(K), await hujjat(K)];
const nomos = await ozProtokol(P.laborant, K, O1, { docs: [f1, f2], m: { natija: 'mos_emas', xulosa: 'Yetmadi', maydon: beton(18) } });
assert.deepEqual((await q(`select h.document_id d from t2_tomon_murojaat m join t2_tomon_murojaat_hujjat h on h.murojaat_id = m.id where m.lab_protokol_id = $1 order by h.id`, [nomos.id])).map((x) => Number(x.d)), [f1, f2]);
ok('«mos emas» protokolning hamma varag\'i predpisaniya qoralamasiga biriktiriladi');

// ───── 3d. Talab (klass, MPa): laborant bo'shini kiritadi, borini o'zgartirmaydi ─────
const soz = async () => (await rpc('t2_lab_ish_v1', { p_actor_id: P.boss, p_kompaniya_id: K })).sozlama;
const sozla = async (u, j, st = null, k = K) => rpc('t2_lab_sozlama_saqla_v1', { p_actor_id: u, p_kompaniya_id: k, p_klass_talab: j, p_standart: st, p_kutilgan_versiya: (await soz()).versiya });
assert.equal((await sozla(P.laborant, { B25: 25 })).ok, true);
assert.equal((await sozla(P.pto, { B25: 26, 'B25@7': 17 }, 'GOST')).ok, true);
assert.equal((await sozla(P.laborant, { B25: 26.0, 'B25@7': 17, B30: 30 }, 'GOST')).ok, true);
for (const [j, st] of [[{ B25: 20, 'B25@7': 17, B30: 30 }, 'GOST'], [{ B25: 26, B30: 30 }, 'GOST'], [{ B25: 26, 'B25@7': 17, B30: 30 }, 'Boshqa']]) assert.equal((await sozla(P.laborant, j, st)).code, 'TALAB_OZGARMAYDI');
assert.deepEqual((await soz()).klass_talab, { B25: 26, 'B25@7': 17, B30: 30 });
assert.equal((await sozla(P.inspektor, { B25: 25, B30: 30 }, 'GOST')).ok, true); assert.equal((await sozla(P.boss, { B25: 25, 'B25@7': 17, B30: 30 }, 'GOST')).ok, true);
await rad(sozla(P.prorab, {}), /TOMON_ROL/); await rad(sozla(P.usta, {}), /TOMON_ROL/); await rad(sozla(BP.laborant, { B25: 1 }), /42501|AZO|ACCESS/i);
ok('talab jadvali: laborant yo\'q qiymatni qo\'shadi, borini o\'zgartirolmaydi va o\'chirolmaydi; rahbar, inspektor va PTO o\'zgartiradi; boshqa rol rad');
assert.deepEqual([(await ozProtokol(P.laborant, K, O1, { m: { maydon: beton(22, 20) } })).code, (await ozProtokol(P.laborant, K, O1, { m: { maydon: beton(22, 20, { marka_sinf: 'В25 W6' }) } })).maydon], ['TALAB_OZGARMAYDI', 'talab_mpa']);
assert.equal((await ozProtokol(P.boss, K, O1, { m: { maydon: beton(22, 20) } })).ok, true);
assert.equal((await ozProtokol(P.laborant, K, O1, { m: { maydon: beton(22, 20, { marka_sinf: 'B22,5' }) } })).ok, true);   // jadvalda yo'q klass: kiritadi
const nB = await namunaOl(P.boss, K, { obyekt_id: O1, konstruksiya: 'Boss namunasi', klass: 'B30', quyish_sana: kun(-30) });
assert.equal((await ozProtokol(P.laborant, K, O1, { namuna: nB.id, kun: 28 })).maydon, 'marka_sinf');
assert.equal((await ozProtokol(P.laborant, K, O1, { namuna: nB.id, kun: 28, m: { maydon: beton(31, 30, { marka_sinf: 'B30' }) } })).ok, true);
const nL = await namunaOl(P.laborant, K, { obyekt_id: O1, konstruksiya: 'Klasssiz', quyish_sana: kun(-30) });
assert.equal((await ozProtokol(P.laborant, K, O1, { namuna: nL.id, kun: 28 })).ok, true);
ok('protokolda: jadvaldagi talabni va boshqa odam yozgan klassni laborant o\'zgartirolmaydi; bo\'sh yoki jadvalda yo\'q talabni kiritadi; rahbar avvalgidek');

// ───── 4. Laborantning boshqa ishlarga ruxsati yo'q ─────
const dry = { p_kompaniya_id: K, p_aosr_ids: [A1], p_qoralama: false, p_dry_run: false, p_operation_id: U() };
await rad(rpc('t2_aosr_tasdiqla_v1', { p_actor_id: P.laborant, ...dry }), /TOMON_ROL|42501/);
await rad(rpc('t2_fakt_yoz_v2', { p_obyekt_id: O1, p_sana: kun(0), p_qatorlar: JSON.stringify([{ qator_id: Number(Q1), hajm: 1 }]), p_actor_id: P.laborant, p_operation_id: U(), p_izoh: null, p_raqam: null, p_actor_label: 'x' }), /PERMISSION|42501|ruxsat/i);
await rad(rpc('t2_akt_yarat_v2', { p_obyekt_id: O1, p_oy: kun(0).slice(0, 8) + '01', p_qatorlar: JSON.stringify([{ qator_id: Number(Q1), hajm: 1 }]), p_actor_id: P.laborant, p_raqam: 'X', p_operation_id: U(), p_manba: 'test' }), /PERMISSION|42501|ruxsat/i);
await rad(rpc('t2_tolov_yoz_v2', { p_actor_id: P.laborant, p_shartnoma_id: SH, p_summa: 1, p_tur: 'avans', p_sana: kun(0), p_obyekt_id: O1, p_izoh: null, p_operation_id: U(), p_kompaniya_id: K, p_manba: null, p_kim: null }), /PERMISSION|42501|ruxsat/i);
await rad(sorov(P.laborant, eskiAloqa.id, O1), /TOMON_ROL/);
const ruxsatlar = (await one(`select t2_role_permissions_v2('laborant') p`)).p;
assert.ok(!ruxsatlar.some((x) => /^(narx|financial|f2|fakt|smeta)\./.test(x)));
ok('laborant: АОСР tasdig\'i, fakt, F-2, to\'lov va so\'rov yuborish rad etiladi; pul/smeta ruxsati yo\'q');
await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [O2, P.laborant]);
assert.equal((await namunaOl(P.laborant, K, { obyekt_id: O1, konstruksiya: 'x', quyish_sana: kun(0) })).code, 'OBYEKT_YOPIQ');
assert.deepEqual((await rpc('t2_lab_ish_v1', { p_actor_id: P.laborant, p_kompaniya_id: K })).namunalar, []);
assert.deepEqual((await rpc('t2_lab_oz_obyektlar_v1', { p_actor_id: P.laborant, p_kompaniya_id: K })).natija.map((x) => x.obyekt_id), [Number(O2)]);
await q(`delete from t2_obyekt_foydalanuvchi_ruxsat where foydalanuvchi_id = $1`, [P.laborant]);
ok('bitta obyektga biriktirilgan laborant boshqa obyektda ishlay olmaydi va namunalarini ko\'rmaydi');

// ───── 5. Tashqi laboratoriya: yangi shablon ─────
const y = await ulan(L2.boss, LB, [O1], '304000004'); const al = y.id;
assert.deepEqual((await grantlar(al)).map((x) => [x.resurs, x.amallar, Number(x.obyekt_id)]), [['lab_sorov', ['korish'], Number(O1)]]);
assert.deepEqual(y.doira.resurslar.map((x) => x.kalit), ['lab_sorov']);
ok('yangi taklif: faqat «sinov so\'rovlari» ochiladi');
assert.deepEqual(await royxat(L2.laborant, LB), []);
const Q9 = await qator(O1, 'Бетон ригелей В25'); const A9 = await akt(O1, [Q9], 'A9');
const s1 = await sorov(P.prorab, al, O1, { qator: Q9, kons: 'Rigel R-1' }); assert.equal(s1.ok, true, JSON.stringify(s1));
const sE = await sorov(P.pto, eskiAloqa.id, O1, { kons: 'Boshqa laboratoriyaga' });
let rl = await royxat(L2.laborant, LB);
assert.deepEqual(rl.map((x) => [x.id, x.obyekt_nom, x.ish_nomi, x.konstruksiya, x.namuna_soni]), [[s1.id, 'Maktab', 'Бетон ригелей В25', 'Rigel R-1', 3]]);
assert.equal((await tafsilot(L2.laborant, LB, s1.id)).sorov.ish_nomi, 'Бетон ригелей В25');
assert.equal((await tafsilot(L2.laborant, LB, sE.id)).code, 'TOPILMADI');
assert.equal((await tafsilot(A.laborant, LA, s1.id)).code, 'TOPILMADI');
await rad(royxat(L2.laborant, LA), /42501|AZO|ACCESS/i);
ok('tashqi laborant faqat o\'ziga yuborilgan so\'rovni ko\'radi (obyekt, ish nomi, namuna); boshqa laboratoriyaniki yo\'q');

const nS = await namunaOl(L2.laborant, LB, { sorov_id: s1.id, konstruksiya: 'Rigel R-1', klass: 'B25', quyish_sana: kun(-30) }); assert.equal(nS.ok, true, JSON.stringify(nS));
assert.equal((await namunaOl(L2.laborant, LB, { sorov_id: s1.id, konstruksiya: 'x', quyish_sana: kun(-28) })).id, nS.id);
assert.equal((await namunaOl(L2.laborant, LB, { sorov_id: sE.id, konstruksiya: 'x', quyish_sana: kun(0) })).code, 'TOPILMADI');
assert.equal((await namunaOl(L2.laborant, LB, { obyekt_id: O1, aloqa_id: al, konstruksiya: 'x', quyish_sana: kun(0) })).code, 'OBYEKT_YOPIQ');
let nl = (await rpc('t2_lab_ish_v1', { p_actor_id: L2.laborant, p_kompaniya_id: LB })).namunalar[0];
assert.deepEqual([nl.sinov28_id, nl.sinov28_natija], [s1.id, 'kutilmoqda']);
const yuk = await rpc('t2_lab_protokol_yukla_v1', { p_actor_id: L2.laborant, p_kompaniya_id: LB, p_aloqa_id: al, p_obyekt_id: O1, p_sinov_turi: 'beton_kub', p_aosr_id: null, p_qator_id: null, p_namuna: 'x', p_natija: 'mos', p_malumot: { protokol_raqam: 'Z', maydon: beton(30) }, p_document_ids: [await hujjat(LB)], p_asl_sorov_id: null, p_izoh: null, p_operation_id: U() });
assert.equal(yuk.code, 'OBYEKT_TAKLIF_YOQ');
assert.equal((await ozProtokol(L2.laborant, LB, O1)).code, 'OBYEKT_YOPIQ');
assert.equal((await natija(A.laborant, LA, s1.id, 30)).code, 'TOPILMADI');
ok('so\'rovdan namuna oladi; so\'rovsiz protokol, boshqa laboratoriya so\'rovi va obyektning o\'zi yopiq');
const j1 = await natija(L2.laborant, LB, s1.id, 30, { m: { summa: 555000, invoys_raqam: 'INV-1' } }); assert.equal(j1.ok, true, JSON.stringify(j1));
assert.deepEqual(await bogAkt(await kozgu(s1.id)), [Number(A9)]);
assert.equal(Number((await one(`select aosr_id a from t2_lab_sinov_sorov where murojaat_id = $1`, [s1.id])).a), Number(A9));
assert.deepEqual(await one(`select summa, invoys_raqam from t2_lab_sinov_sorov where murojaat_id = $1`, [s1.id]), { summa: null, invoys_raqam: null });
nl = (await rpc('t2_lab_ish_v1', { p_actor_id: L2.laborant, p_kompaniya_id: LB })).namunalar[0]; assert.equal(nl.sinov28_natija, 'mos');
ok('protokol qaytdi: aktga o\'zi ilova, namuna navbatdan chiqdi; laborant yozgan summa qabul qilinmadi');
{ // tashqi laboratoriya: hamma varaq pudratchi reestrida; faylsiz tuzatish ularni o'chirmaydi; talab jadvalini laborant chetlab o'tolmaydi
  const [e1, e2] = [await hujjat(LB), await hujjat(LB)]; const v = async () => (await one(`select versiya v from t2_lab_sinov_sorov where murojaat_id = $1`, [s1.id])).v;
  const yoz = async (u, docs, maydon = beton(30)) => rpc('t2_lab_sorov_natija_v1', { p_actor_id: u, p_kompaniya_id: LB, p_murojaat_id: s1.id, p_kutilgan_versiya: await v(), p_document_ids: docs, p_malumot: { natija: 'mos', protokol_raqam: 'K-1', protokol_sana: kun(0), maydon } });
  assert.equal((await yoz(L2.laborant, [e2, e1])).ok, true); assert.deepEqual((await reestr(await kozgu(s1.id))).varaqlar, [e2, e1]);
  assert.equal((await yoz(L2.laborant, [])).ok, true); assert.deepEqual((await reestr(await kozgu(s1.id))).varaqlar, [e2, e1]);
  const s = (j, u = L2.boss) => rpc('t2_lab_sozlama_saqla_v1', { p_actor_id: u, p_kompaniya_id: LB, p_klass_talab: j, p_standart: null, p_kutilgan_versiya: 0 });
  assert.equal((await s({ B25: 25 })).ok, true); assert.equal((await yoz(L2.laborant, [], beton(22, 20))).code, 'TALAB_OZGARMAYDI'); assert.equal((await yoz(L2.boss, [], beton(22, 20))).ok, true);
  assert.equal((await yoz(L2.laborant, [], beton(22, 20, { marka_sinf: 'B20' }))).ok, true);
  ok('tashqi laboratoriya: hamma varaq saqlanadi, faylsiz tuzatishda qoladi; laborant o\'z rahbari yozgan talabni chetlab o\'tolmaydi');
}
assert.equal((await natija(L2.boss, LB, s1.id, 31, { m: { summa: 555000, invoys_raqam: 'INV-1' } })).ok, true);
assert.equal((await natija(L2.laborant, LB, s1.id, 32)).ok, true);
assert.deepEqual(await one(`select summa::int, invoys_raqam from t2_lab_sinov_sorov where murojaat_id = $1`, [s1.id]), { summa: 555000, invoys_raqam: 'INV-1' });
for (const [u, k, y2] of [[L2.laborant, LB, 'kelgan'], [P.laborant, K, 'yuborilgan'], [P.usta, K, 'yuborilgan']]) {
  const r = (await royxat(u, k, y2)).find((x) => x.id === s1.id); assert.equal(r.summa, null);
  const s = (await tafsilot(u, k, s1.id)).sorov; assert.deepEqual([s.summa, s.invoys_raqam, s.pul_korinadi], [null, null, false]);
}
assert.equal((await tafsilot(L2.boss, LB, s1.id)).sorov.summa, 555000); assert.equal((await tafsilot(P.pto, K, s1.id)).sorov.summa, 555000);
ok('laboratoriya hisobi laborant va ustaga ko\'rinmaydi, laborant tuzatishi uni o\'chirmaydi; rahbar va PTO ko\'radi');
assert.equal((await ilovaYoz(P.pto, await kozgu(s1.id), A9, 'uz')).ok, true); assert.equal((await natija(L2.laborant, LB, s1.id, 33)).ok, true);
assert.deepEqual(await bogAkt(await kozgu(s1.id)), []);
ok('PTO uzgach laboratoriya protokolni tuzatsa ham qayta ulanmaydi');
const Q18 = await qator(O1, 'Бетон лотка'); const A18 = await akt(O1, [Q18], 'A18', K, 'yangi', [kun(-400), kun(-380)]); const s18 = await sorov(P.pto, al, O1, { qator: Q18 });
assert.equal((await natija(L2.laborant, LB, s18.id, 30)).ok, true); assert.deepEqual(await bogAkt(await kozgu(s18.id)), []);
assert.deepEqual((await taklif(await kozgu(s18.id))).aktlar.map((x) => [x.id, x.sabab]), [[Number(A18), 'sana_tashqari']]);
ok('tashqi laboratoriya protokoli ham boshqa davr aktiga o\'zi ulanmaydi, sababi PTO ga ko\'rinadi');
const Q10 = await qator(O1, 'Бетон балок'); await akt(O1, [Q10], 'A10'); const s2 = await sorov(P.pto, al, O1, { qator: Q10 });
assert.equal((await natija(L2.laborant, LB, s2.id, 12)).ok, true); assert.deepEqual(await bogAkt(await kozgu(s2.id)), []);
ok('tashqi «mos emas» protokol ham aktga ulanmaydi (predpisaniya ochiladi)');

// ───── 6. SIZISH: tashqi laborant /api/tomon va /api/laboratoriya ning HAMMA o'qishini chaqiradi ─────
const manba = (f) => readFileSync(new URL(`../../frontend/functions/api/${f}.ts`, import.meta.url), 'utf8');
const oqishRpc = (f) => { const t = manba(f); const i = t.indexOf('const OQISH'); return [...t.slice(i, t.indexOf('};', i)).matchAll(/'(t2_[a-z0-9_]+)'/g)].map((x) => x[1]); };
const nomlar = [...new Set([...oqishRpc('tomon'), ...oqishRpc('laboratoriya'), 't2_bitim_royxat_v1', 't2_zakazchik_obyektlar_v2', 't2_kutilmoqda_v1'])];
const TAQIQ = /YASHIRIN|MAXFIY|98765|987650|Akt ishi|Begona|555000|Boshqa laboratoriyaga/;
const sorovlar = async (u, k) => {
  let chaqirildi = 0; const sizdi = [];
  for (const nom of nomlar) for (const f of await q(`select p.oid, coalesce(p.proargnames[1:p.pronargs], '{}') nom, (select array_agg(format_type(x, null) order by o) from unnest(p.proargtypes::oid[]) with ordinality z(x, o)) tur from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = $1`, [nom])) {
    for (const [o, a] of [[O1, A9], [O2, A1], [OB, A9]]) {
      const qiymat = f.nom.map((x, i) => /actor/.test(x) ? u : x === 'p_kompaniya_id' ? k : /obyekt_id$/.test(x) ? o : /aosr_id$/.test(x) ? a : /aloqa_id$/.test(x) ? al : /qator_id$/.test(x) ? Q3 : /shartnoma_id$/.test(x) ? SH : /murojaat_id$/.test(x) ? sE.id : /limit/.test(x) ? 100 : /qidir|matn|soz/.test(x) ? 'a' : (f.tur ?? [])[i] === 'boolean' ? false : null);
      try { const r = JSON.stringify((await one(`select public.${nom}(${f.nom.map((x, i) => `${x} => $${i + 1}`).join(', ')}) r`, qiymat)).r); chaqirildi++; if (TAQIQ.test(r ?? '')) sizdi.push(`${nom}: ${r.match(TAQIQ)[0]} ${r.slice(0, 160)}`); } catch { /* rad - sizish emas */ }
    }
  }
  return { chaqirildi, sizdi };
};
const siz = await sorovlar(L2.laborant, LB); assert.ok(siz.chaqirildi > 60, `chaqirildi ${siz.chaqirildi}`);
assert.deepEqual(siz.sizdi, []);
const sizBoss = await sorovlar(L2.boss, LB); assert.deepEqual(sizBoss.sizdi.filter((x) => !/555000/.test(x)), []);
ok(`sizish yo'q: ${nomlar.length} o'qish funksiyasi, ${siz.chaqirildi} javobda boshqa obyekt, smeta, shartnoma, narx yoki akt nomi chiqmadi`);
const eskiSiz = await sorovlar(A.laborant, LA);
if (process.env.LAB_BATAFSIL) console.log(eskiSiz.sizdi);
console.log(`     (eski «obyekt holati» ruxsatli laboratoriyada: ${[...new Set(eskiSiz.sizdi.map((x) => x.split(':')[0]))].join(', ') || 'sizish yo\'q'})`);

// ───── 7. Aloqa uzilgach ─────
const Q11 = await qator(O1, 'Бетон крыльца'); const s3 = await sorov(P.pto, al, O1, { qator: Q11 }); assert.equal((await royxat(L2.laborant, LB)).some((x) => x.id === s3.id), true);
await q(`update t2_tomon_aloqa set holat = 'yopilgan' where id = $1`, [al]).catch(async () => q(`update t2_tomon_aloqa set holat = 'toxtatilgan' where id = $1`, [al]));
assert.equal((await royxat(L2.laborant, LB)).some((x) => x.id === s3.id), false); assert.equal((await tafsilot(L2.laborant, LB, s3.id)).code, 'TOPILMADI');
assert.equal((await natija(L2.laborant, LB, s3.id, 30)).code, 'ALOQA_FAOL_EMAS'); assert.equal((await natija(L2.laborant, LB, s1.id, 34)).code, 'ALOQA_FAOL_EMAS');
assert.equal((await namunaOl(L2.laborant, LB, { sorov_id: s3.id, konstruksiya: 'x', quyish_sana: kun(0) })).code, 'TOPILMADI');
assert.equal((await tafsilot(L2.laborant, LB, s1.id)).ok, true);
ok('aloqa uzilgach: ochiq so\'rov ko\'rinmaydi, natija va namuna rad; o\'zi topshirgan protokol arxivda qoladi');

// ───── So'ralmagan natija (20270303205500): migratsiya aylanmasi. Xulqi haqiqiy darvoza orqali: rollar/laboratoriya.mjs. ─────
{
  const mig2 = (t = '') => readFileSync(new URL(`../migrations/20270303205500_t2_lab_tashabbus_qabul_v1${t}.sql`, import.meta.url), 'utf8');
  const F = ['_t2_lab_aosr_holat', 't2_lab_sorov_natija_v1', '_t2_lab_aosr_ula'];
  const tana = async () => (await q(`select oid::regprocedure::text f, pg_get_functiondef(oid) d, proacl::text a from pg_proc where proname = any($1) order by 1`, [F]));
  const sanoq = async () => [(await one('select count(*)::int c from pg_trigger where not tgisinternal')).c, (await one(`select count(*)::int c from pg_proc p join pg_namespace x on x.oid = p.pronamespace where x.nspname = 'public'`)).c];
  const T = await tana(), S = await sanoq(); assert.equal(T.length, 3);
  await db.exec(mig2()); const Y = await tana(); await db.exec(mig2()); assert.deepEqual(await tana(), Y); assert.notDeepEqual(Y, T);
  const r2 = (await db.exec(mig2('.acceptance'))).at(-1).rows; assert.deepEqual(r2.filter((x) => !x.ok), []);
  await db.exec(mig2('.rollback')); assert.deepEqual(await tana(), T); assert.deepEqual(await sanoq(), S);
  await db.exec(mig2()); assert.deepEqual(await tana(), Y);
  ok(`so'ralmagan natija: migratsiya ikki marta, acceptance (${r2.length}), rollback aynan oldingi tana, qayta qo'llash`);
}

console.log(`lab-laborant-pglite: ${n} tekshiruv o'tdi`);
