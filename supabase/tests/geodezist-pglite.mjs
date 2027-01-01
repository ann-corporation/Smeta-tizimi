// GEODEZIST (20270303202000): tor rol ijro sxemasi va geodezik aktni O'Z obyektida o'zi yozadi. Hamma migratsiya yuklangan toza bazada,
// HAQIQIY rollar va HAQIQIY yozuv funksiyalari bilan. Rol HAQIQIY migratsiyadan (20270303210000, idora rollari) olinadi:
// 202000 dan KEYIN (rol hali yo'q holat ham tekshiriladi) va alohida bazada undan OLDIN - ikkala tartibda ham bir xil natija.
// PGLITE_DIR - paket papkasi; GEO_SNAP - (ixtiyoriy) tayyor baza nusxasi. Sintetik qatorlar, hech qaysi bazaga ulanmaydi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const NOM = '20270303202000_t2_geodezist_v1';
const mig = (t = '') => readFileSync(new URL(`../migrations/${NOM}${t}.sql`, import.meta.url), 'utf8');
const ROL_SQL = readFileSync(new URL('../migrations/20270303210000_t2_idora_rollar_v1.sql', import.meta.url), 'utf8');
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

let nusxa;
if (process.env.GEO_SNAP) nusxa = new Blob([readFileSync(process.env.GEO_SNAP)]);
else {
  const b = new PGlite(); await b.exec(BOSHLANG_SQL); await asosJadvallar(b, []); await migratsiyalarniYurgiz(b, { gacha: '20270303201999' });
  nusxa = await b.dumpDataDir('none'); await b.close();
}
const och = async () => { const d = new PGlite({ loadDataDir: nusxa }); await d.waitReady; return d; };

const db = await och();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const J = (x) => (x && typeof x === 'object' ? JSON.stringify(x) : x);
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args).map(J))).r; };
const def = async (f) => (await one(`select pg_get_functiondef('${f}'::regprocedure) d`)).d;
const FNS = ['public.t2_aosr_ijro_sxema_yoz_v1(bigint,bigint,bigint,bigint,bigint,bigint,jsonb,uuid)', 'public.t2_aosr_ijro_geodez_yoz_v1(bigint,bigint,bigint,bigint,bigint,bigint,jsonb,uuid)',
  'public.t2_aosr_ijro_bekor_v1(bigint,bigint,text,bigint,text,uuid)', 'public.t2_aosr_ijro_royxat_v1(bigint,bigint,bigint)'];
const RAD = /PERMISSION_DENIED|42501/;

// t2_aosr_coverage prodda bor, repoda ta'rifi yo'q (baseline faqat ustunlarini biladi): shu ustunlar bilan sinov ko'rinishi.
await db.exec(`do $$ begin if to_regclass('public.t2_aosr_coverage') is null then
  create table public.sinov_qamrov(qator_id bigint, obyekt_id bigint, nom text, kod text, birlik text, kat text, fakt_hajm numeric, yashirin boolean, akt_bor boolean);
  create view public.t2_aosr_coverage as select * from public.sinov_qamrov; end if; end $$`);

const K = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Sinov GD', 'Sinov GD', 'GD1', true) returning id`)).id;
const K2 = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Begona GD', 'Begona GD', 'GD2', true) returning id`)).id;
const odam = async (rol, k = K, nom = rol) => {
  const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $2, 'faol') returning id`, [`gd_${nom}_${k}`, `Sinov ${nom}`])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u;
};
const U = {}; for (const r of ['geodezist', 'pto', 'prorab', 'usta', 'kuzatuvchi', 'boss']) U[r] = await odam(r);
U.geo2 = await odam('geodezist', K, 'geo2'); U.bosh = await odam('geodezist', K, 'biriktirilmagan'); const begonaPto = await odam('pto', K2);
const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov loyiha') returning id`, [K])).id;
const obyekt = async (nom, k = K, l = L) => (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [k, l, nom])).id;
const O1 = await obyekt('A blok'), O2 = await obyekt('B blok'), OB = await obyekt('Begona blok', K2, null);
for (const u of [U.geodezist, U.geo2]) await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [O1, u]);
const qator = async (o, k, nom, tur = 'bl') => (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm, narx) values ($1, $2, $3, 'E1', $4, 'm3', 10, 777123) returning id`, [o, k, tur, nom])).id;
const Q1 = await qator(O1, K, 'Poydevor betoni'), QM = await qator(O1, K, 'Beton B25', 'mat'), Q2 = await qator(O2, K, 'Ustun betoni'), QB = await qator(OB, K2, 'Begona ish');
await q(`insert into sinov_qamrov values ($1, $2, 'Poydevor betoni', 'E1', 'm3', null, 5, true, false), ($3, $2, 'Beton B25', 'C1', 'm3', null, 5, true, false), ($4, $5, 'Ustun betoni', 'E1', 'm3', null, 3, true, false)`, [Q1, O1, QM, Q2, O2]);
const aosr = async (o, raqam) => (await one(`insert into t2_aosr(kompaniya_id, obyekt_id, raqam, ish_nomi, holat, versiya, sana) values ($1, $2, $3, 'Poydevor', 'yangi', 1, current_date - 3) returning id`, [K, o, raqam])).id;
const A1 = await aosr(O1, 'Я-1'), A2 = await aosr(O2, 'Я-2');
await q(`insert into t2_aosr_bog(aosr_id, qator_id, kompaniya_id) values ($1, $2, $3)`, [A1, Q1, K]);
const hujjat = async (u, o, turi) => (await one(`insert into t2_document_registry(kompaniya_id, obyekt_id, actor_id, provider, document_type, original_filename, canonical_storage_status, status, r2_bucket, r2_key, versiya, operation_id)
  values ($1, $2, $3, 'cloudflare_r2', $4, 'sinov.pdf', 'stored', 'active', 'canonical', gen_random_uuid()::text, 1, gen_random_uuid()) returning id`, [K, o, u, turi])).id;
const D_OZ = await hujjat(U.geodezist, O1, 'ijro_sxema'), D_SHART = await hujjat(U.pto, O1, 'shartnoma'), D_PTO = await hujjat(U.pto, O1, 'ijro_sxema'), D_B = await hujjat(U.geodezist, O2, 'ijro_sxema');

const bugun = (await one(`select ((now() at time zone 'Asia/Tashkent')::date)::text d`)).d;
const sxema = (u, p = {}) => rpc('t2_aosr_ijro_sxema_yoz_v1', { p_actor_id: u, p_kompaniya_id: p.k ?? K, p_obyekt_id: p.o ?? O1, p_aosr_id: p.a ?? null, p_qator_id: p.q ?? (p.a ? null : Q1), p_document_id: p.d ?? null,
  p_malumot: { nom: 'Ijro sxemasi: poydevor', chizdi_fio: 'Sinov Geodezist', chetlanishlar: [{ nom: 'A o‘qi', loyiha: '100', haqiqiy: '106', birlik: 'mm', dopusk_minus: '5', dopusk_plus: '5' }, { nom: 'B o‘qi', loyiha: '100', haqiqiy: '103', birlik: 'mm' }] }, p_operation_id: p.op ?? randomUUID() });
const geodez = (u, p = {}) => rpc('t2_aosr_ijro_geodez_yoz_v1', { p_actor_id: u, p_kompaniya_id: K, p_obyekt_id: p.o ?? O1, p_aosr_id: p.a ?? null, p_qator_id: p.q ?? null, p_document_id: p.d ?? null,
  p_malumot: { tur: 'syomka', raqam: p.raqam ?? 'IS-1', asbob_nom: 'Taxeometr', asbob_raqam: '77', asbob_tekshiruv_sana: '2026-01-10', asbob_amal_gacha: '2099-01-10', dopusk_plan_mm: '10', bajardi_fio: 'Sinov Geodezist',
    nuqtalar: [{ nom: 'A1', x_l: '1', y_l: '1', x_h: '1.003', y_h: '1.004' }], imzochi_rollar: ['texnadzor'] }, p_operation_id: randomUUID() });
const bekor = (u, tur, id, k = K) => rpc('t2_aosr_ijro_bekor_v1', { p_actor_id: u, p_kompaniya_id: k, p_tur: tur, p_yozuv_id: id, p_sabab: 'Xato o‘lchov', p_operation_id: randomUUID() });
const ekran = (u, o = null, k = K) => rpc('t2_aosr_ijro_geodezist_v1', { p_actor_id: u, p_kompaniya_id: k, p_obyekt_id: o });
const royxat = (u, o = O1) => rpc('t2_aosr_ijro_royxat_v1', { p_actor_id: u, p_kompaniya_id: K, p_obyekt_id: o });
const qabul = async (d = db) => { for (const x of (await d.exec(mig('.acceptance')))[0].rows) assert.equal(x.ok, true, x.tekshiruv); };

// ── OLDIN ──
await assert.rejects(sxema(U.geodezist), RAD);
const eski = Object.fromEntries(await Promise.all(FNS.map(async (f) => [f, await def(f)])));

// ── MIGRATSIYA, rol hali YO'Q ──
await db.exec(mig()); await qabul();
const yangi = Object.fromEntries(await Promise.all(FNS.map(async (f) => [f, await def(f)])));
await db.exec(mig()); for (const f of FNS) assert.equal(await def(f), yangi[f], 'takror qo\'llash o\'zgartirmaydi');
await assert.rejects(sxema(U.geodezist), RAD); await assert.rejects(ekran(U.geodezist), RAD); await assert.rejects(royxat(U.geodezist), RAD);
await assert.rejects(sxema(U.usta), RAD); await assert.rejects(ekran(U.usta), RAD);
const p1 = await sxema(U.pto, { q: Q2, o: O2, d: null }); assert.equal(p1.ok, true); assert.equal((await royxat(U.usta, O2)).ok, true);
ok('rol hali yo\'q: migratsiya ishlaydi, geodezist rad, PTO va o\'quvchilar avvalgidek');

// ── ROL (haqiqiy 20270303210000) ──
const ROLLAR = ['boss', 'rahbar', 'bugalter', 'pto', 'prorab', 'kuzatuvchi', 'omborchi', 'usta', 'brigadir', 'inspektor', 'laborant', 'qorovul', 'ishchi'];
const huquq = async (r) => [...(await one('select public.t2_role_permissions_v2($1) p', [r])).p].sort();
const oldin = Object.fromEntries(await Promise.all(ROLLAR.map(async (r) => [r, await huquq(r)])));
await db.exec(ROL_SQL); await db.exec(ROL_SQL); await qabul();
assert.deepEqual(await huquq('geodezist'), ['company.read', 'self.work.read', 'survey.write']);
for (const r of ROLLAR) assert.deepEqual((await huquq(r)).filter((x) => x !== 'survey.write' && !x.startsWith('cash.')), oldin[r], r); // kassa huquqi - o'sha migratsiyaning boshqa qismi
assert.equal((await one(`select public._t2_kirish_taklif_rol_yaroqli_v1('geodezist', 'boshqaruv') a, public._t2_kirish_taklif_rol_yaroqli_v1('geodezist', 'dala') b, public._t2_rol_daraja_v1('geodezist') c`)).c, 30);
ok('rol SQL ikki marta: geodezistda faqat 3 huquq, boshqa rollar o\'zgarmadi');

// ── MUMKIN: o'z obyekti ──
const e0 = await ekran(U.geodezist);
assert.deepEqual([e0.ok, e0.obyekt_id, e0.obyektlar.map((o) => o.nom), e0.men], [true, O1, ['A blok'], 'Sinov geodezist']);
assert.deepEqual(e0.ishlar.map((x) => [x.qator_id, x.tur, x.yashirin]).sort(), [[Q1, 'bl', true], [QM, 'mat', true]].sort());
assert.deepEqual(e0.aosrlar.map((a) => a.id), [A1]); assert.deepEqual(e0.bog, [{ aosr_id: A1, qator_id: Q1 }]); assert.equal(e0.imzochilar.length, 4);
const op = randomUUID();
const s1 = await sxema(U.geodezist, { d: D_OZ, op });
assert.deepEqual([s1.ok, s1.olchov_soni, s1.chetda_soni, s1.chetlanishlar.map((x) => x.ichida)], [true, 2, 1, [false, null]], 'chegara serverda; dopusksiz - noma\'lum');
assert.deepEqual([(await sxema(U.geodezist, { d: D_OZ, op })).id, (await sxema(U.geodezist, { d: D_OZ, op })).qayta], [s1.id, true], 'qayta yuborish ikkinchi yozuv qilmaydi');
const g1 = await geodez(U.geodezist, { a: A1 }); assert.deepEqual([g1.ok, g1.chetda_soni, g1.nuqtalar[0].plan_mm], [true, 0, 5]);
const e1 = await ekran(U.geodezist, O1);
assert.deepEqual(e1.ijro.sxemalar.map((x) => [x.id, x.meniki, x.fayl]), [[s1.id, true, 'sinov.pdf']]);
assert.deepEqual(e1.asboblar, [{ nom: 'Taxeometr', raqam: '77', tekshiruv_sana: '2026-01-10', amal_gacha: '2099-01-10' }]);
ok('o\'z obyekti: ekran, sxema (fayli bilan), geodezik akt, takror yuborish');

// ── MUMKIN EMAS: boshqa obyekt, kompaniya, begona fayl, begona yozuv ──
const kod = async (x) => { const r = await x; return [r.ok, r.code]; };
assert.deepEqual(await kod(sxema(U.geodezist, { o: O2, q: Q2 })), [false, 'OBYEKT_DOIRA']);
assert.deepEqual(await kod(geodez(U.geodezist, { o: O2, a: A2 })), [false, 'OBYEKT_DOIRA']);
assert.deepEqual(await kod(ekran(U.geodezist, O2)), [false, 'OBYEKT_DOIRA']); assert.deepEqual(await kod(royxat(U.geodezist, O2)), [false, 'OBYEKT_DOIRA']);
assert.deepEqual(await kod(rpc('t2_aosr_ijro_geodezist_reja_v1', { p_actor_id: U.geodezist, p_kompaniya_id: K, p_obyekt_id: O2 })), [false, 'OBYEKT_DOIRA']);
assert.deepEqual(await kod(sxema(U.geodezist, { q: Q2 })), [false, 'QATOR_BEGONA']); assert.deepEqual(await kod(sxema(U.geodezist, { a: A2 })), [false, 'AOSR_BEGONA']);
assert.deepEqual(await kod(sxema(U.geodezist, { o: OB, q: QB })), [false, 'OBYEKT_DOIRA']);
await assert.rejects(sxema(U.geodezist, { k: K2, o: OB, q: QB }), /azosi|42501|a'zo/); await assert.rejects(ekran(U.geodezist, OB, K2), /azosi|42501|a'zo/);
for (const d of [D_SHART, D_PTO, D_B]) assert.deepEqual(await kod(sxema(U.geodezist, { d })), [false, 'FAYL_BEGONA'], 'faqat o\'zi shu obyektga yuklagan fayl');
const bosh = await ekran(U.bosh); assert.deepEqual([bosh.ok, bosh.obyektlar, bosh.obyekt_id], [true, [], null]); assert.deepEqual(await kod(sxema(U.bosh)), [false, 'OBYEKT_DOIRA']);
ok('boshqa obyekt, boshqa kompaniya, begona fayl, biriktirilmagan geodezist - rad');

const s2 = await sxema(U.geo2), sP = await sxema(U.pto);
for (const x of [s2, sP, p1]) assert.equal((await bekor(U.geodezist, 'sxema', x.id)).ok, false);
assert.equal((await bekor(U.geodezist, 'sxema', s2.id)).code, 'BEGONA_YOZUV'); assert.equal((await bekor(U.geodezist, 'sxema', sP.id)).code, 'BEGONA_YOZUV'); assert.equal((await bekor(U.geodezist, 'sxema', p1.id)).code, 'OBYEKT_DOIRA');
assert.equal((await bekor(U.geodezist, 'geodez', g1.id)).ok, true); assert.equal((await bekor(U.geodezist, 'geodez', g1.id)).code, 'TOPILMADI');
assert.equal((await bekor(U.pto, 'sxema', s1.id)).ok, true, 'PTO avvalgidek hammasini bekor qiladi');
const e2 = await ekran(U.geodezist);
assert.deepEqual(e2.bekorlar.map((x) => [x.tur, x.id, x.sabab]).sort(), [['sxema', s1.id, 'Xato o‘lchov'], ['syomka', g1.id, 'Xato o‘lchov']].sort(), 'PTO bekor qilgani sababi bilan ko\'rinadi');
assert.deepEqual(e2.ijro.sxemalar.map((x) => x.meniki), [false, false]);
await q(`update t2_obyekt_foydalanuvchi_ruxsat set holat = 'bekor' where foydalanuvchi_id = $1`, [U.geo2]);
assert.equal((await bekor(U.geo2, 'sxema', s2.id)).code, 'OBYEKT_DOIRA', 'biriktirish olinsa - o\'zinikini ham bekor qila olmaydi');
ok('bekor: faqat o\'ziniki; PTO huquqi o\'zgarmagan');

// ── MUMKIN EMAS: boshqa domenlar. Bazaning o'zi tekshiradiganlari shu yerda; ruxsati shlyuzda tekshiriladigan buyruqlar (F-2, fakt, akt matni) -
//    frontend/functions/api/geodezist-ruxsat.test.ts da.
for (const c of ['document.write', 'document.read', 'object.read', 'smeta.read', 'fakt.read', 'fakt.write', 'f2.read', 'f2.approve', 'narx.read', 'financial.read', 'warehouse.read', 'quality.decide', 'procurement.read', 'hr.read'])
  assert.equal((await one('select public.t2_permission_allowed_v2($1, $2, $3) r', [K, U.geodezist, c])).r, false, c);
const chaqir = async (nom, almashtir = {}) => { // haqiqiy imzo bo'yicha: aktor va kompaniya to'g'ri, qolgani null
  const a = await q(`select unnest(proargnames[1:pronargs]) nom, unnest(string_to_array(oidvectortypes(proargtypes), ', ')) tur from pg_proc where oid = (select oid from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace limit 1)`, [nom]);
  assert.ok(a.length, nom); const v = { p_actor_id: U.geodezist, p_kompaniya_id: K, p_obyekt_id: O1, p_operation_id: randomUUID(), ...almashtir };
  return one(`select public.${nom}(${a.map((x, i) => `${x.nom} => $${i + 1}::${x.tur}`).join(', ')}) r`, a.map((x) => J(v[x.nom] ?? null)));
};
for (const [nom, p] of [['t2_sklad_kirish_nazorat_yoz_v1', { p_harakat_id: 1, p_malumot: { natija: 'qabul' } }], ['t2_sklad_kirish_nazorat_yop_v1', { p_nazorat_id: 1, p_amal: 'bekor', p_sabab: 'Sinov' }], ['t2_sklad_kirish_nazorat_royxat_v1', {}],
  ['t2_aosr_tasdiqla_v1', { p_aosr_ids: `{${A1}}`, p_dry_run: false }]]) {
  const r = await chaqir(nom, p).then((x) => x.r, (e) => ({ ok: false, code: e.message }));
  assert.equal(r?.ok, false, nom); assert.match(JSON.stringify(r), /PERMISSION_DENIED|TOMON_ROL_YETARLI_EMAS/, `${nom}: ${JSON.stringify(r)}`);
}
assert.equal((await one('select holat from t2_aosr where id = $1', [A1])).holat, 'yangi');
ok('yashirin ish aktini tasdiqlash, kirish nazorati, boshqa hamma capability - rad');

// ── ROLga document.write ham berilgan bo'lsa (idora migratsiyasining dastlabki ro'yxati yoki shaxsiy qo'shimcha): doira va «faqat o'ziniki» qoladi.
await db.exec(`create table if not exists sinov_eski_tana(d text); insert into sinov_eski_tana select pg_get_functiondef('public.t2_role_permissions_v2(text)'::regprocedure)`);
await db.exec(`do $$ begin execute replace(pg_get_functiondef('public.t2_role_permissions_v2(text)'::regprocedure), $s$'self.work.read','survey.write']$s$, $s$'self.work.read','survey.write','document.read','document.write']$s$); end $$`);
assert.equal((await one('select public.t2_permission_allowed_v2($1, $2, $3) r', [K, U.geodezist, 'document.write'])).r, true);
assert.equal((await sxema(U.geodezist)).ok, true); assert.deepEqual(await kod(sxema(U.geodezist, { o: O2, q: Q2 })), [false, 'OBYEKT_DOIRA']); assert.equal((await bekor(U.geodezist, 'sxema', sP.id)).code, 'BEGONA_YOZUV');
await db.exec(`do $$ begin execute (select d from sinov_eski_tana); end $$`);
ok('document.write berilgan geodezist ham o\'z doirasida');

// ── PUL: javoblarda narx/summa yo'q, reja faqat sanalar ──
const reja = await rpc('t2_aosr_ijro_geodezist_reja_v1', { p_actor_id: U.geodezist, p_kompaniya_id: K, p_obyekt_id: O1 });
assert.deepEqual(Object.keys(reja).sort(), ['bugun', 'obyekt', 'ok', 'razdellar', 'shartnoma_sana', 'sozlama']);
for (const x of [JSON.stringify(reja), JSON.stringify(e1)]) { assert.ok(!x.includes('777123')); assert.ok(!/"(summa|narx|fakt_summa|paket[a-z_]*|qqs[a-z_]*|tolov[a-z_]*)"/.test(x)); }
ok('pul yo\'q');

// ── ROLLBACK: ta'riflar belgima-belgi avvalgisi ──
await db.exec(mig('.rollback')); for (const f of FNS) assert.equal(await def(f), eski[f], f);
await assert.rejects(sxema(U.geodezist), RAD); assert.equal((await sxema(U.pto)).ok, true);
await db.close();

// ── TESKARI TARTIB: rol migratsiyasi OLDIN, bizniki KEYIN ──
const db2 = await och(); await db2.exec(ROL_SQL); await db2.exec(mig()); await qabul(db2);
for (const f of FNS) assert.equal((await db2.query(`select pg_get_functiondef('${f}'::regprocedure) d`)).rows[0].d, yangi[f]);
await db2.close(); ok('rollback aynan; rol oldin yoki keyin - natija bir xil');
console.log(`geodezist-pglite: ${n} blok OK (${bugun})`);
