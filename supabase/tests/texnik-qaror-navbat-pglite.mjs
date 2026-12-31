// 20270303210200_t2_texnik_qaror_navbat_v1 — bosh muhandis navbati. HAMMA haqiqiy migratsiya (lib/pto-oylik), sintetik ma'lumot; prodga tegmaydi.
// Ko'rgani VA rad etilgani: o'z kompaniyasi ishlari, begona kompaniya, kassir/geodezist/smetachi, buxgalteriya; F-2 ni haqiqiy yo'l bilan tasdiqlaydi; rollback aynan.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/texnik-qaror-navbat-pglite.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, S, sql, one, rpc, ok, op } = await ptoDunyo();
const N = '20270303210200_t2_texnik_qaror_navbat_v1';
const fayl = (s) => readFileSync(migratsiya(N + s), 'utf8');
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const tana = async () => Object.fromEntries((await sql(`select oid::regprocedure::text f, pg_get_functiondef(oid) || coalesce(proacl::text, '') d from pg_proc where pronamespace = 'public'::regnamespace
  and proname in ('_t2_suhbat_hujjat_karta_v1','t2_nashr_holat_v1','t2_kutilmoqda_v1','_t2_kutilmoqda_asos','t2_texnik_qaror_navbat_v1','t2_akt_lifecycle_transition_v1','t2_akt_tasdiqlash_v1','_t2_f2_doira_v1') order by 1`)).map((x) => [x.f, x.d]));

// Dunyo: a'zolar. Yangi rollar to'g'ridan yoziladi (ular taklif orqali kiradi).
const azo = async (rol, k = S.k) => {
  const id = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, [`${rol}_${k}`])).id;
  await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [id, k, rol]); return id;
};
for (const r of ['bosh_muhandis', 'smetachi', 'kassir', 'geodezist', 'sifat']) S.u[r] = await azo(r);
S.k2 = (await ok('t2_kompaniya_yarat_v1', { p_actor_id: S.super, p_nom: 'Sinov Loyiha', p_inn: '222222222', p_telefon: null, p_operation_id: op() })).kompaniya_id;
S.begona = await azo('bosh_muhandis', S.k2);
const U = S.u, BM = U.bosh_muhandis;
await ok('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-11-20', p_qatorlar: { j: [{ qator_id: S.ish, hajm: 8 }] }, p_actor_id: U.prorab, p_operation_id: op(), p_izoh: null, p_raqam: null, p_actor_label: null });
const f2Yarat = async (raqam, hajm, oy = '2026-12-01') => (await ok('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: oy, p_qatorlar: { j: [{ qator_id: S.ish, certified_quantity: hajm, certified_unit_price: 1000, certified_amount: hajm * 1000 }] }, p_actor_id: U.pto, p_raqam: raqam, p_operation_id: op(), p_manba: 'sinov' })).akt_id;
const otkaz = async (akt, to, kim, sabab = null) => rpc('t2_akt_lifecycle_transition_v1', { p_kompaniya_id: S.k, p_akt_id: akt, p_to_status: to, p_actor_id: kim, p_expected_version: (await one('select versiya from t2_akt where id = $1', [akt])).versiya, p_operation_id: op(), p_reason: sabab });
const holat = async (akt) => (await one('select lifecycle_status l from t2_akt where id = $1', [akt])).l;
const navbat = (kim, q = {}, k = S.k) => rpc('t2_texnik_qaror_navbat_v1', { p_kompaniya_id: k, p_actor_id: kim, ...q });
const bor = (d, tur, mj) => d.qatorlar.filter((x) => x.tur === tur && (!mj || x.manba_jadval === mj));

// ───── 1. Rollback / qayta qo'llash (bo'sh xatolar yo'q: fayllar to'liq yuriladi) va OLDINGI to'siq ─────
const YANGI = await tana();
await db.exec(fayl('.rollback.sql'));
const ESKI = await tana();
eq(Object.keys(ESKI).length, 6, 'rollback yangi funksiyalarni olib tashlaydi');
const f1 = await f2Yarat('F2-12', 2);
eq((await otkaz(f1, 'submitted', BM)).rad, 'PERMISSION_DENIED', 'qoralamani tekshiruvga yuborish f2.prepare so\'raydi: bosh muhandis yuborilganini hal qiladi');
await db.exec(fayl('.sql')); eq(await tana(), YANGI, 'qayta qo\'llash');
await db.exec(fayl('.sql')); eq(await tana(), YANGI, 'ikkinchi marta o\'zgartirmaydi');
await db.exec(fayl('.acceptance.sql')); n++;

// ───── 2. F-2: haqiqiy tasdiq yo'li ─────
let d = await navbat(BM);
eq([d.ok, d.jami, bor(d, 'f2').map((x) => [x.manba_id, x.holat, x.meniki, x.meta.oy])], [true, 0, [[f1, 'f2_yuborilmagan', false, '2026-12-01']]], 'qoralama: yuborish PTO da, bosh muhandis kuzatadi');
eq(bor(await navbat(U.boss), 'f2').map((x) => [x.holat, x.meniki]), [['f2_yakunlash', true]], 'yuborish huquqi bor direktor yakunlaydi');
eq((await otkaz(f1, 'submitted', U.pto)).ok, true); eq(bor(await navbat(BM), 'f2').map((x) => [x.manba_id, x.meniki]), [[f1, true]], 'yuborilgani bosh muhandis navbatida');
for (const r of ['smetachi', 'kassir', 'geodezist', 'sifat', 'kuzatuvchi', 'bugalter']) for (const to of ['submitted', 'approved']) eq((await otkaz(f1, to, U[r])).rad, 'PERMISSION_DENIED', `${r} F-2 ni ${to} qila olmaydi`);
eq((await otkaz(f1, 'cancelled', BM, 'sabab')).rad, 'PERMISSION_DENIED', 'bosh muhandis bekor qilmaydi (f2.cancel yo\'q)');
eq((await rpc('t2_akt_lifecycle_transition_v1', { p_kompaniya_id: S.k, p_akt_id: f1, p_to_status: 'submitted', p_actor_id: S.begona, p_expected_version: 1, p_operation_id: op() })).ok, false, 'begona kompaniya bosh muhandisi');
for (const r of ['smetachi', 'kassir', 'geodezist', 'kuzatuvchi']) eq((await rpc('t2_akt_tasdiqlash_v1', { p_akt_id: f1, p_actor_id: U[r], p_kutilgan_versiya: null, p_operation_id: op() })).ok, false, r + ' to\'g\'ridan tasdiqlay olmaydi');
eq((await rpc('t2_akt_tasdiqlash_v1', { p_akt_id: f1, p_actor_id: BM, p_kutilgan_versiya: null, p_operation_id: op() })).ok, true, 'bosh muhandis tasdiqlaydi');
eq([await holat(f1), (await navbat(BM)).jami], ['approved', 0], 'tasdiqlandi va navbatdan chiqdi');
const f0 = await f2Yarat('F2-13', 1, '2026-10-01');
eq((await rpc('t2_akt_tasdiqlash_v1', { p_akt_id: f0, p_actor_id: BM, p_kutilgan_versiya: null, p_operation_id: op() })).ok, true, 'to\'g\'ridan tasdiq (yordamchi yo\'li)');
eq((await otkaz(await f2Yarat('F2-14', 1, '2026-09-01'), 'draft', BM)).rad, 'PERMISSION_DENIED', 'qoralamaga qaytarish PTO da qoladi');

// Korporativ rejim: yuborish PTO da, tekshirgan odam tasdiqlamaydi.
await sql(`update t2_kompaniya set f2_tasdiq_rejimi = 'korporativ' where id = $1`, [S.k]);
const f3 = (await one(`select id from t2_akt where raqam = 'F2-14'`)).id;
const f2Kartasi = async (kim = BM) => { const x = bor(await navbat(kim), 'f2')[0]; return [x.manba_id, x.holat, x.meniki, x.kim]; };
eq(await f2Kartasi(), [f3, 'f2_yuborilmagan', false, 'pto'], 'PTO yubormagan: bosh muhandis qarori emas');
eq((await otkaz(f3, 'submitted', BM)).rad, 'PERMISSION_DENIED', 'korporativ: yuborish PTO da');
eq((await otkaz(f3, 'submitted', U.pto)).ok, true);
eq(await f2Kartasi(), [f3, 'f2_tekshirish', true, null]);
eq(await f2Kartasi(U.pto), [f3, 'f2_tekshirish', false, 'tasdiqlovchi'], 'yuborgan odamning o\'zi tekshirmaydi');
eq((await otkaz(f3, 'checked', BM)).ok, true);
eq(await f2Kartasi(), [f3, 'f2_tasdiqlash', false, 'tasdiqlovchi'], 'tekshirgan odam tasdiqlamaydi (baza ham rad etadi)');
eq((await otkaz(f3, 'approved', BM)).code, 'SOD_TASDIQLOVCHI_TAKRORLANDI');
eq(await f2Kartasi(U.boss), [f3, 'f2_tasdiqlash', true, null]);
eq((await otkaz(f3, 'rejected', U.boss, 'xato hajm')).ok, true);
eq(await f2Kartasi(), [f3, 'f2_qaytgan', false, 'pto']);
await sql(`update t2_kompaniya set f2_tasdiq_rejimi = 'shaxsiy' where id = $1`, [S.k]);

// ───── 3. Qolgan manbalar ─────
const al = (await one(`insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, holat, taklif_actor_id) values ($1, $2, 'pudratchi', 'loyihachi', 'loyiha', 'faol', $3) returning id`, [S.k, S.k2, U.boss])).id;
const aosr = async (raqam, belgi, k = S.k, o = S.o) => (await one(`insert into t2_aosr(kompaniya_id, obyekt_id, raqam, ish_nomi, qoralama_belgi) values ($1, $2, $3, 'Qolip ishi', $4) returning id`, [k, o, raqam, belgi])).id;
const a1 = await aosr('5', false); await aosr('6', true); await aosr('A-0007', null); await aosr('8', null);
eq((await rpc('t2_nazorat_ichki_sorov_v1', { p_actor_id: U.pto, p_kompaniya_id: S.k, p_resurs: 'aosr', p_manba_id: a1, p_izoh: 'ko\'rib bering', p_operation_id: op() })).ok, true);
await sql(`with z as (insert into t2_hujjat_zanjir(kompaniya_id, obyekt_id, hujjat_turi, sarlavha, holat, actor_id) values ($1, $2, 'ppr', 'PPR tasdig''i', 'jarayonda', $3) returning id)
  insert into t2_hujjat_zanjir_qadam(zanjir_id, tartib, rol, kompaniya_id, holat, muddat) select id, 1, 'pudratchi', $1, 'navbat', current_date - 3 from z`, [S.k, S.o, U.pto]);
const mur = async (tur, dan, ga, holat, muddat, nom) => (await one(`insert into t2_tomon_murojaat(aloqa_id, turi, beruvchi_kompaniya_id, ijrochi_kompaniya_id, obyekt_id, sarlavha, muddat, holat, beruvchi_actor_id) values ($1, $2, $3, $4, $5, $6, current_date + $7::int, $8, $9) returning id`, [al, tur, dan, ga, S.o, nom, muddat, holat, U.boss])).id;
const savolTuri = (await one(`select kalit from t2_tomon_murojaat_turi where kalit <> 'predpisaniya' order by tartib limit 1`)).kalit;
const m1 = await mur('predpisaniya', S.k2, S.k, 'ochiq', -5, 'Himoya qatlami yetarli emas'); const m2 = await mur(savolTuri, S.k2, S.k, 'ochiq', 4, 'Poydevor belgisi');
const m3 = await mur('predpisaniya', S.k, S.k2, 'bajarildi', 2, 'Chizma tuzatildi'); await mur('predpisaniya', S.k, S.k2, 'ochiq', 2, 'Hali ularda'); await mur('predpisaniya', S.k2, S.k, 'yopildi', -9, 'Yopilgan');
const top = (await one(`insert into t2_chizma_toplam(kompaniya_id, aloqa_id, obyekt_id, bosqich, marka, varaq, nom, yaratdi_actor_id) values ($1, $2, $3, 'RD', 'КЖ', '12', 'Plita', $4) returning id`, [S.k2, al, S.o, S.begona])).id;
const rev = (await one(`insert into t2_chizma_revizya(toplam_id, revizya, holat, yaratdi_actor_id, ruxsat_vaqti) values ($1, 1, 'ruxsat', $2, now()) returning id`, [top, S.begona])).id;
const tq = (await one(`insert into t2_tomon_taqdim(aloqa_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, manba_jadval, manba_id, obyekt_id, nom, taqdim_actor_id, holat) values ($1, $2, $3, 'chizma', 't2_chizma_revizya', $4, $5, 'КЖ-12 rev. 1', $6, 'yuborilgan') returning id`, [al, S.k2, S.k, rev, S.o, S.begona])).id;
const tk = (await one(`insert into t2_chizma_taklif(revizya_id, tur, nom, birlik, hajm, yozdi_actor_id) values ($1, 'zamena', 'Armatura A500', 't', 2, $2) returning id`, [rev, S.begona])).id;
await sql(`insert into t2_topshiriq(kompaniya_id, ijrochi_kompaniya_id, ijrochi_foydalanuvchi_id, sarlavha, operation_id, yaratdi_actor_id, savol) values
  ($1, $1, $2, 'Beton markasi qaysi?', gen_random_uuid(), $3, true), ($1, $1, $3, 'PTO ga savol', gen_random_uuid(), $3, true), ($1, $1, $2, 'Oddiy topshiriq', gen_random_uuid(), $3, false)`, [S.k, BM, U.pto]);
const oz = (await ok('t2_smeta_ozgarish_yarat_v1', { p_obyekt_id: S.o, p_actor_id: U.pto, p_tur: 'olib_tashlash', p_sabab: 'Buyurtmachi chiqardi', p_qatorlar: { j: [{ qator_id: S.ish, amal: 'hajm', yangi_hajm: 19 }] }, p_raqam: null, p_operation_id: op() })).ozgarish_id;
await sql(`insert into t2_ozgarish_reestr(kompaniya_id, obyekt_id, qator_id, asos_tur, asos_matn, holat, actor_id) values ($1, $2, $3, 'qaror', 'Dalolatnoma', 'kelishilgan', $4)`, [S.k, S.o, S.ish, U.pto]);

d = await navbat(BM);
const qisqa = (x) => [x.tur, x.manba_jadval, x.holat, x.meniki, x.kechikkan];
eq(d.qatorlar.map(qisqa), [
  ['predpisaniya', 't2_tomon_murojaat', 'javob', true, true], ['hujjat', 't2_hujjat_zanjir', 'zanjir', true, true],
  ['predpisaniya', 't2_tomon_murojaat', 'tekshir_yop', true, false], ['savol', 't2_tomon_murojaat', 'javob', true, false],
  ...d.qatorlar.slice(4).map(qisqa),
], 'kechikkan birinchi, keyin muddati yaqini');
eq(d.qatorlar.slice(4).map((x) => qisqa(x).slice(0, 4).join('|')).sort(), ['aosr|t2_aosr|aosr_qoralama|true', 'aosr|t2_nazorat_ichki_sorov|ichki_nazorat|true', 'chizma|t2_chizma_taklif|chizma_taklif|true', 'chizma|t2_tomon_taqdim|chizma_korish|true',
  'f2|t2_akt|f2_qaytgan|false', 'savol|t2_topshiriq|savol|true', 'zamena|t2_ozgarish_reestr|zamena_asos|false', 'zamena|t2_smeta_ozgarish|ozgarish_tasdiq|false']);
eq([d.jami, d.kechikkan, d.kuzatuv, d.boshqa, d.toliq], [9, 2, 3, 2, true], 'sanoq: oddiy topshiriq va PTO ga savol «boshqa»');
eq(d.turlar.map((x) => [x.tur, x.soni, x.kechikkan, x.kuzatuv]), [['aosr', 2, 0, 0], ['chizma', 2, 0, 0], ['f2', 0, 0, 1], ['hujjat', 1, 1, 0], ['predpisaniya', 2, 1, 0], ['savol', 2, 0, 0], ['zamena', 0, 0, 2]]);
eq([bor(d, 'aosr', 't2_aosr')[0].soni, bor(d, 'aosr', 't2_nazorat_ichki_sorov')[0].sarlavha, bor(d, 'aosr', 't2_nazorat_ichki_sorov')[0].meta], [2, 'АОСР 5: Qolip ishi', { izoh: 'ko\'rib bering', resurs: 'aosr', hujjat_id: a1 }]);
eq([bor(d, 'chizma', 't2_chizma_taklif')[0].meta.varaq, bor(d, 'chizma', 't2_tomon_taqdim')[0].manba_id, bor(d, 'predpisaniya')[0].manba_id, bor(d, 'predpisaniya')[1].meta.mendan, bor(d, 'savol', 't2_tomon_murojaat')[0].manba_id], ['КЖ-12', tq, m1, true, m2]);
eq(d.qatorlar.at(-1).meniki, false, 'birov hal qiladiganlar oxirida'); eq(JSON.stringify(d).includes('summa'), false, 'summa berilmaydi');
eq((await navbat(BM, { p_tur: 'chizma' })).qatorlar.map((x) => x.tur), ['chizma', 'chizma']); eq((await navbat(BM, { p_tur: 'chizma' })).jami, 9, 'filtr sanoqni o\'zgartirmaydi');
const s1 = await navbat(BM, { p_limit: 5 }), s2 = await navbat(BM, { p_limit: 5, p_offset: 5 }), s3 = await navbat(BM, { p_limit: 5, p_offset: 10 });
eq([...s1.qatorlar, ...s2.qatorlar, ...s3.qatorlar], d.qatorlar, 'sahifalar yig\'indisi'); eq(d.tanlangan, 12);
eq((await navbat(BM, { p_tur: 'pul' })).rad, 'TUR_NOTOGRI');

// ───── 4. Har karta haqiqatan shu odam qo'lida yopiladi (mavjud RPC lar) ─────
eq((await rpc('t2_nazorat_ichki_qaror_v1', { p_actor_id: BM, p_kompaniya_id: S.k, p_resurs: 'aosr', p_manba_id: a1, p_qaror: 'qabul', p_izoh: null, p_operation_id: op() })).ok, true, 'ichki nazorat');
eq((await rpc('t2_aosr_tasdiqla_v1', { p_actor_id: BM, p_kompaniya_id: S.k, p_aosr_ids: (await sql(`select id from t2_aosr where raqam in ('6', 'A-0007')`)).map((x) => x.id), p_dry_run: false, p_operation_id: op() })).soni, 2, 'AOSR qoralamalari');
eq((await rpc('t2_tomon_murojaat_qaror_v1', { p_actor_id: BM, p_kompaniya_id: S.k, p_id: m3, p_qaror: 'yopish', p_izoh: null })).ok, true, 'predpisaniyani yopish');
eq((await rpc('t2_chizma_qaror_v1', { p_actor_id: BM, p_kompaniya_id: S.k, p_taqdim_id: tq, p_qaror: 'qabul', p_izoh: null })).ok, true, 'chizma revizyasi');
eq((await rpc('t2_chizma_taklif_pto_v1', { p_actor_id: BM, p_kompaniya_id: S.k, p_taklif_id: tk, p_qaror: 'rad', p_obyekt_id: S.o, p_qator_id: null, p_izoh: 'smeta normasi bor', p_operation_id: op() })).ok, true, 'chizma taklifi');
const zan = (await one(`select id from t2_hujjat_zanjir where hujjat_turi = 'ppr'`)).id;
const zq = await one(`select p.oid::regprocedure::text f, p.proargnames a from pg_proc p where p.proname = 't2_hujjat_zanjir_qaror_v1'`);
const zArg = { p_actor_id: BM, p_kompaniya_id: S.k, p_zanjir_id: zan, p_qaror: 'tasdiqlash', p_izoh: null, p_operation_id: op(), p_operatsiya_id: op(), p_kutilgan_versiya: 1 };
const zr = await rpc('t2_hujjat_zanjir_qaror_v1', Object.fromEntries(Object.entries(zArg).filter(([k]) => zq.a.includes(k))));
eq(zr.ok, true, 'hujjat zanjiri: ' + JSON.stringify([zr, zq.a]));
eq((await rpc('t2_smeta_ozgarish_tasdiqlash_v2', { p_ozgarish_id: oz, p_actor_id: BM, p_kutilgan_versiya: 1, p_operation_id: op() })).code, 'CHANGE_APPROVAL_DENIED', 'smeta o\'zgarishini u tasdiqlamaydi: navbat ham shunday deydi');
d = await navbat(BM);
eq(d.qatorlar.filter((x) => x.meniki).map((x) => [x.tur, x.manba_id]).filter(([t]) => t !== 'savol'), [['predpisaniya', m1]], 'hal qilingani navbatdan chiqdi');

// ───── 5. Kim ko'rmaydi ─────
for (const r of ['kassir', 'geodezist', 'smetachi', 'bugalter', 'kuzatuvchi']) eq((await navbat(U[r])).rad, 'PERMISSION_DENIED: texnik qarorlar', r + ' navbatni ko\'rmaydi');
eq((await navbat(S.begona)).rad, 'PERMISSION_DENIED: texnik qarorlar', 'boshqa kompaniya a\'zosi');
const beg = await navbat(S.begona, {}, S.k2);
eq([beg.ok, beg.qatorlar.some((x) => ['t2_akt', 't2_aosr', 't2_smeta_ozgarish', 't2_nazorat_ichki_sorov', 't2_hujjat_zanjir'].includes(x.manba_jadval))], [true, false], 'begona kompaniya faqat o\'ziga yozilganini ko\'radi');
const sf = await navbat(U.sifat); eq([sf.ok, bor(sf, 'f2').length, bor(sf, 'zamena').length], [true, 0, 0], 'sifat: F-2 (f2.approve) va smeta (smeta.read) kartalari yo\'q');
for (const p of ['accounting.read', 'accounting.write', 'financial.read', 'payroll.read', 'payroll.write', 'hr.read', 'hr.pii.read', 'cash.read', 'smeta.write', 'narx.write', 'f2.prepare', 'f2.cancel']) eq(await one('select t2_permission_allowed_v2($1, $2, $3) r', [S.k, BM, p]), { r: false }, 'bosh muhandisda yo\'q: ' + p);
for (const p of ['accounting.read', 'payroll.read', 'cash.read']) eq(/PERMISSION_DENIED/.test((await rpc('_t2_bux_ruxsat', { p_kompaniya_id: S.k, p_actor_id: BM, p_perm: p })).rad), true, 'buxgalteriya eshigi yopiq: ' + p);

// Obyekt doirasi: biriktirilgan obyekti bor bosh muhandis boshqasini ko'rmaydi.
const o2 = (await ok('t2_obyekt_yarat_v1', { p_actor_id: U.pto, p_kompaniya_id: S.k, p_loyiha_id: S.loyiha, p_nom: 'Ikkinchi obyekt', p_operation_id: op() })).obyekt_id;
await aosr('70', true, S.k, o2);
eq(bor(await navbat(BM), 'aosr').map((x) => x.obyekt_id), [o2]);
await sql(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [S.o, BM]);
eq(bor(await navbat(BM), 'aosr'), [], 'yopiq obyekt kartasi yo\'q');
// F-2 ham shu doirada: obyekt yopiq bo'lsa ikki yo'l ham «topilmadi», boshqa rollar uchun avvalgidek.
const f9 = await f2Yarat('F2-19', 1, '2026-08-01'); eq((await otkaz(f9, 'submitted', U.pto)).ok, true);
await sql(`update t2_obyekt_foydalanuvchi_ruxsat set obyekt_id = $1 where foydalanuvchi_id = $2`, [o2, BM]);
for (const to of ['checked', 'approved', 'rejected']) eq((await otkaz(f9, to, BM, 'sabab')).code, 'AKT_NOT_FOUND', 'yopiq obyekt F-2: ' + to);
eq((await rpc('t2_akt_tasdiqlash_v1', { p_akt_id: f9, p_actor_id: BM, p_kutilgan_versiya: null, p_operation_id: op() })).ok, false); eq(await holat(f9), 'submitted', 'hech narsa o\'zgarmadi');
await sql(`update t2_obyekt_foydalanuvchi_ruxsat set obyekt_id = $1 where foydalanuvchi_id = $2`, [S.o, BM]);
eq((await rpc('t2_akt_tasdiqlash_v1', { p_akt_id: f9, p_actor_id: BM, p_kutilgan_versiya: null, p_operation_id: op() })).ok, true, 'o\'z obyektida tasdiqlaydi');
eq((await navbat(BM)).qatorlar.every((x) => x.obyekt_id == null || x.obyekt_id === S.o), true);

// Ko'p yozuv: 100 dan oshsa «kamida» belgisi; mavjud navbat sahifalari to'liq yig'iladi.
await sql(`insert into t2_topshiriq(kompaniya_id, ijrochi_kompaniya_id, sarlavha, muddat, operation_id, yaratdi_actor_id) select $1, $1, 'Umumiy ' || x, '2026-01-01', gen_random_uuid(), $2 from generate_series(1, 120) x`, [S.k, U.pto]);
d = await navbat(BM); eq([d.toliq, bor(d, 'predpisaniya').length], [false, 1], 'topshiriqlar ko\'payganda ham texnik qaror yo\'qolmaydi');

// ───── 6. Rollback aynan ─────
await db.exec(fayl('.rollback.sql')); eq(await tana(), ESKI, 'rollback: uch yamalgan tana aynan oldingisi, navbat funksiyalari tegilmagan');
eq([ESKI['t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)'] === YANGI['t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)']], [true]);
console.log(`texnik-qaror-navbat-pglite: ${n} tekshiruv OK`);
