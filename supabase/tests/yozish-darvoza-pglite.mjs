// 20270303210800_t2_yozish_darvoza_v1 — shartnoma/AOSR/ombor yozuvi, navbat tugmalari, a'zolik darajasi, F-2 tekshiruvi roli. HAMMA haqiqiy migratsiya (lib/pto-oylik),
// sintetik ma'lumot; prodga tegmaydi. Avval ESKI holat (rollback dan keyin) — topilmalar qayta chiqariladi, keyin YANGI: har rol uchun ruxsat VA rad, begona kompaniya, rollback aynan.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/yozish-darvoza-pglite.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, S, sql, one, rpc, ok, op } = await ptoDunyo();
const N = '20270303210800_t2_yozish_darvoza_v1';
const fayl = (s) => readFileSync(migratsiya(N + s), 'utf8');
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const guruh = (m) => console.log('  ok ' + m);
const YAMA = ['t2_shartnoma_oylik_paket_saqla_v1', 't2_shartnoma_hujjat_bogla_v1', 't2_shartnoma_hujjat_ajrat_v1', 't2_aosr_yoz_v3', 't2_sklad_markaziy_prixod_import_v1', 't2_sklad_markaziy_prixod_storno_v1',
  't2_sklad_markaziy_berdim_v1', 't2_ombor_kirish_v1', 't2_haqiqiy_narx_yoz_v1', 't2_narx_nom_juft_yoz_v1', '_t2_sklad_kochirish_ruxsat', 't2_sklad_kirish_nazorat_yoz_v1', 't2_sklad_kirish_nazorat_yop_v1', '_t2_kutilmoqda_asos', 't2_membership_command_v3', 't2_f2_tekshiruv_saqla_v1', 't2_f2_tekshiruv_holat_v1',
  't2_f2_tekshiruv_akt_takliflari_v1', '_t2_f2_tekshiruv_rol_v1'];
const YANGI_FN = ['_t2_yozuv_soha_v1', '_t2_yozuv_soha_talab_v1', '_t2_azo_daraja_yetadi_v1', 't2_shartnoma_saqla_v3'];
const tana = async () => Object.fromEntries((await sql(`select oid::regprocedure::text f, pg_get_functiondef(oid) || coalesce(proacl::text, '') d from pg_proc where pronamespace = 'public'::regnamespace and proname = any($1) order by 1`,
  [[...YAMA, ...YANGI_FN, 't2_kutilmoqda_v1', 't2_tomon_qaror_v1', '_t2_tomon_rol_ok', 't2_shartnoma_saqla_v2', 't2_aosr_ijro_geodez_yoz_v1']])).map((x) => [x.f, x.d]));

// ───── dunyo: har roldan bittadan a'zo ─────
const ROLLAR = ['boss', 'admin', 'rahbar', 'pto', 'prorab', 'bugalter', 'bosh_muhandis', 'smetachi', 'geodezist', 'kassir', 'yurist', 'loyihachi', 'laborant', 'mehnat_muhofaza', 'ekspert', 'sifat', 'inspektor', 'omborchi',
  'taminotchi', 'tender', 'mexanik', 'kadr', 'usta', 'brigadir', 'haydovchi', 'qorovul', 'ishchi', 'dispetcher', 'sotuvchi', 'buyurtmachi', 'pudratchi', 'kuzatuvchi'];
const azo = async (rol, k, login = `${rol}_${k}`) => {
  const id = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, [login])).id;
  await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [id, k, rol]); return id;
};
for (const r of ROLLAR) S.u[r] ??= await azo(r, S.k);
S.k2 = (await ok('t2_kompaniya_yarat_v1', { p_actor_id: S.super, p_nom: 'Sinov Boshqa', p_inn: '222222222', p_telefon: null, p_operation_id: op() })).kompaniya_id;
const U = S.u, BEGONA = await azo('boss', S.k2);
const azId = async (u, k = S.k) => (await one('select id from t2_azolik where foydalanuvchi_id = $1 and kompaniya_id = $2', [u, k])).id;
const DW = ['boss', 'admin', 'pto', 'prorab', 'bosh_muhandis', 'smetachi', 'yurist', 'loyihachi', 'laborant', 'mehnat_muhofaza', 'ekspert'];
for (const r of ROLLAR) eq((await one(`select t2_permission_allowed_v2($1, $2, 'document.write') r`, [S.k, U[r]])).r, DW.includes(r), 'document.write: ' + r);

// Ruxsat eshigi: har chaqiruv tranzaksiyada va qaytariladi; 'RAD' = ruxsat radi, 'OTDI' = eshikdan o'tdi (keyingi biznes javobi muhim emas).
const yurit = async (nom, a) => { await db.exec('begin'); try { return await rpc(nom, a); } finally { await db.exec('rollback'); } };
const radmi = (v) => (/PERMISSION_DENIED|ROL_YETARLI_EMAS|NAZORAT_RUXSAT_YOQ|a.zosi emas/.test(v?.rad ?? '') || ['WRITE_ROLE_REQUIRED', 'RUXSAT_YOQ', 'CHANGE_APPROVAL_DENIED'].includes(v?.code) ? 'RAD' : 'OTDI');
const AMAL = {
  shartnoma: {
    t2_shartnoma_hujjat_bogla_v1: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_shartnoma_id: S.sh, p_ds_id: null, p_document_id: 1, p_tur: 'asosiy', p_izoh: null, p_operation_id: op() }),
    t2_shartnoma_hujjat_ajrat_v1: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_id: 1, p_operation_id: op() }),
    t2_shartnoma_oylik_paket_saqla_v1: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_shartnoma_id: S.sh, p_oy: '2026-11', p_manifest: { j: { fayllar: [] } }, p_hujjat_id: null, p_zip_sha256: null, p_zip_olcham: null, p_operation_id: op() }),
  },
  aosr: { t2_aosr_yoz_v3: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_obyekt_id: S.o, p_malumot: { j: { raqam: 'A-1', ish_nomi: 'Qolip' } }, p_operation_id: op() }) },
  ombor: {
    t2_sklad_markaziy_prixod_import_v1: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_sklad_id: 1, p_document_id: 1, p_source_sheet: 'Приход', p_qatorlar: { j: [{ a: 1 }] }, p_operation_id: op() }),
    t2_sklad_markaziy_prixod_storno_v1: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_harakat_id: 1, p_sabab: 'xato', p_operation_id: op() }),
    t2_sklad_markaziy_berdim_v1: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_sklad_id: 1, p_obyekt_id: S.o, p_nomi: 'Sement', p_birligi: 't', p_miqdor: 1, p_sana: null, p_qabul_qiluvchi: null, p_izoh: null, p_operation_id: op() }),
    t2_ombor_kirish_v1: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_sklad_id: 1, p_yozish: true }),
    t2_haqiqiy_narx_yoz_v1: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_operation_id: op(), p_manba: { j: { kelib: 'keyin', hujjat_raqam: '1', hujjat_sana: '2026-11-01' } }, p_qatorlar: { j: [{ harakat_id: 1, narx: 5, nds_holati: 'nds_siz', moslik: 'aniq' }] } }),
    t2_narx_nom_juft_yoz_v1: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_operation_id: op(), p_juftlar: { j: [] } }),
    t2_sklad_kochirish_bekor_v1: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_kochirish_id: 1, p_sabab: 'xato' }),
  },
  kirish_nazorati: {
    t2_sklad_kirish_nazorat_yoz_v1: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_obyekt_id: S.o, p_harakat_id: 1, p_qator_id: null, p_document_id: null, p_protokol_id: null, p_malumot: { j: {} }, p_operation_id: op() }),
    t2_sklad_kirish_nazorat_yop_v1: (a, k) => ({ p_actor_id: a, p_kompaniya_id: k, p_nazorat_id: 1, p_amal: 'bekor', p_sabab: 'xato', p_operation_id: op() }),
  },
};
// Haqiqiy argument nomlari (imzo o'zgarsa test yiqiladi, jim o'tmaydi).
for (const g of Object.values(AMAL)) for (const [nom, arg] of Object.entries(g)) {
  const p = await one(`select proargnames a, pronargs k, pronargdefaults d from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [nom]);
  const bor = Object.keys(arg(1, 1)), yoq = bor.filter((x) => !p.a.includes(x)), kam = p.a.slice(0, p.k - p.d).filter((x) => !bor.includes(x));
  assert.deepEqual([yoq, kam], [[], []], `${nom}: argumentlar ${JSON.stringify(p.a)}`);
}
/** Omborchi o'zi (warehouse.write) ham bajaradigan ombor amallari. */
const OMBORCHILI = ['t2_sklad_markaziy_berdim_v1', 't2_ombor_kirish_v1', 't2_haqiqiy_narx_yoz_v1', 't2_narx_nom_juft_yoz_v1', 't2_sklad_kochirish_bekor_v1'];
const matritsa = async (soha) => {
  const m = {};
  for (const [nom, arg] of Object.entries(AMAL[soha])) { m[nom] = []; for (const r of ROLLAR) if (radmi(await yurit(nom, arg(U[r], S.k))) === 'OTDI') m[nom].push(r); }
  return m;
};
const shSaqla = (a, k = S.k, q = {}) => rpc('t2_shartnoma_saqla_v3', { p_actor_id: a, p_raqam: 'SINOV-1', p_nom: 'O\'zgartirildi', p_summa_bez_nds: 5, p_kompaniya_id: k, ...q });

// Prodda bor (baseline/inventory/indexes.json: t2_shartnoma_raqam_uniq), inventarda ta'rifi yo'q: on conflict shuni talab qiladi.
await db.exec('create unique index if not exists t2_shartnoma_raqam_uniq on public.t2_shartnoma(kompaniya_id, raqam)');
const YANGI = await tana();
await db.exec(fayl('.rollback.sql'));
const ESKI = await tana();
eq(Object.keys(YANGI).length - Object.keys(ESKI).length, YANGI_FN.length, 'rollback yangi funksiyalarni olib tashlaydi');

// ───── OLDIN: topilmalar haqiqatan bor ─────
// Kirish nazoratini inspektor va sifat ham yozadi (quality.decide, 20270303132000).
for (const s of ['shartnoma', 'aosr', 'kirish_nazorati']) for (const [f, kim] of Object.entries(await matritsa(s))) eq([...kim].sort(), [...DW, ...(s === 'kirish_nazorati' ? ['inspektor', 'sifat'] : [])].sort(), `OLDIN ${f}: document.write bor HAMMA`);
{ const m = await matritsa('ombor'); for (const f of ['t2_sklad_markaziy_prixod_import_v1', 't2_sklad_markaziy_prixod_storno_v1']) eq([...m[f]].sort(), [...DW].sort(), 'OLDIN ' + f);
  for (const f of OMBORCHILI) eq([...m[f]].sort(), [...DW, 'omborchi'].sort(), 'OLDIN ' + f + ': laborant, yurist, smetachi ham ombor narxini yozardi'); }
await db.exec('begin');
{ const v = await rpc('t2_shartnoma_saqla', { p_raqam: 'SINOV-1', p_nom: 'x', p_summa_bez_nds: 1, p_kompaniya_id: S.k, p_zakazchik_kompaniya_id: null }); eq(v.ok, true, JSON.stringify(v) + 'OLDIN: t2_shartnoma_saqla kim chaqirganini so\'ramaydi — shlyuz document.write bilan geodezistni o\'tkazardi'); }
await db.exec('rollback');
const rolOzg = (kim, a, rol, o = op()) => rpc('t2_azolik_rol_ozgartir_v1', { p_actor_id: kim, p_azolik_id: a, p_yangi_rol: rol, p_operation_id: o });
const AZ = Object.fromEntries(await Promise.all(ROLLAR.map(async (r) => [r, await azId(U[r])])));
eq((await yurit('t2_azolik_rol_ozgartir_v1', { p_actor_id: U.boss, p_azolik_id: AZ.usta, p_yangi_rol: 'omborchi', p_operation_id: op() })).code, 'ROLE_INVALID', 'OLDIN: yangi rolga o\'tkazib bo\'lmasdi');
eq((await yurit('t2_azolik_rol_ozgartir_v1', { p_actor_id: U.admin, p_azolik_id: AZ.boss, p_yangi_rol: 'kuzatuvchi', p_operation_id: op() })).ok, true, 'OLDIN: admin egani tushira olardi');
// F-2 tekshiruv bog'i
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUv';
await sql(`insert into t2_nashr(token, kompaniya_id, turi, mazmun_xesh, chiqargan_id) values ($1, $2, 'f2', repeat('a', 64), $3)`, [TOKEN, S.k, U.pto]);
await ok('t2_f2_tekshiruv_bog_v1', { p_actor_id: U.bugalter, p_token: TOKEN, p_akt_id: S.f2 });
const BOG = (await one('select id from t2_f2_tekshiruv_bog')).id;
const f2Rol = async (a) => (await one('select _t2_f2_tekshiruv_rol_v1($1, $2) r', [a, BOG])).r;
for (const r of ['qorovul', 'usta', 'bugalter', 'kuzatuvchi']) eq(await f2Rol(U[r]), 'pto', 'OLDIN: har a\'zo «pto» — ' + r);
guruh('OLDIN: 7, 11, 12-topilmalar yangi ta\'riflarda qayta chiqdi');

// ───── Navbat uchun haqiqiy taqdim, topshiriq, murojaat, zanjir ─────
const al = (await one(`insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, holat, taklif_actor_id) values ($1, $2, 'zakazchik', 'pudratchi', 'loyiha', 'faol', $3) returning id`, [S.k, S.k2, U.boss])).id;
const tq = (await one(`insert into t2_tomon_taqdim(aloqa_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, manba_jadval, manba_id, obyekt_id, nom, taqdim_actor_id, holat)
  values ($1, $2, $3, 'hujjat', 't2_document_registry', 1, $4, 'Sinov taqdim', $5, 'yuborilgan') returning id`, [al, S.k2, S.k, S.o, BEGONA])).id;
const tp = (await one(`insert into t2_topshiriq(kompaniya_id, ijrochi_kompaniya_id, sarlavha, operation_id, yaratdi_actor_id, holat) values ($1, $1, 'Bajarilgan ish', gen_random_uuid(), $2, 'bajarildi') returning id, versiya`, [S.k, U.pto]));
const savol = (await one(`select kalit from t2_tomon_murojaat_turi where kalit <> 'predpisaniya' order by tartib limit 1`)).kalit;
const mr = (await one(`insert into t2_tomon_murojaat(aloqa_id, turi, beruvchi_kompaniya_id, ijrochi_kompaniya_id, obyekt_id, sarlavha, holat, beruvchi_actor_id) values ($1, $2, $3, $4, $5, 'Savol', 'ochiq', $6) returning id`, [al, savol, S.k2, S.k, S.o, BEGONA])).id;
const zn = (await one(`with z as (insert into t2_hujjat_zanjir(kompaniya_id, obyekt_id, hujjat_turi, sarlavha, holat, actor_id) values ($1, $2, 'ppr', 'PPR', 'jarayonda', $3) returning id)
  insert into t2_hujjat_zanjir_qadam(zanjir_id, tartib, rol, kompaniya_id, holat) select id, 1, 'pudratchi', $1, 'navbat' from z returning zanjir_id as id`, [S.k, S.o, U.pto])).id;
/** Har rol: navbatdagi tugma ⇔ qaror funksiyasi uni ruxsat bo'yicha rad etmaydi. Mos kelmaganlar ro'yxati qaytadi. */
const QAROR = {
  t2_tomon_taqdim: ['tasdiqlash', (a) => ['t2_tomon_qaror_v1', { p_actor_id: a, p_kompaniya_id: S.k, p_taqdim_id: tq, p_qaror: 'qabul', p_izoh: null }]],
  t2_topshiriq: ['tasdiqlash', (a) => ['t2_topshiriq_otish_v1', { p_actor_id: a, p_kompaniya_id: S.k, p_operation_id: op(), p_topshiriq_id: tp.id, p_kutilgan_versiya: tp.versiya, p_holat: 'tasdiqlandi', p_izoh: null, p_dalil_hujjat_idlar: null }]],
  t2_hujjat_zanjir: ['tasdiqlash', (a) => ['t2_hujjat_zanjir_qaror_v1', { p_actor_id: a, p_kompaniya_id: S.k, p_zanjir_id: zn, p_qaror: 'tasdiqlash', p_izoh: null }]],
  t2_tomon_murojaat: ['javob', (a) => ['t2_tomon_murojaat_javob_v1', { p_actor_id: a, p_kompaniya_id: S.k, p_id: mr, p_matn: 'Tuzatildi', p_document_ids: null }]],
};
const soxtaTugma = async () => {
  const y = {}; const korgan = {};
  for (const r of ROLLAR) {
    const d = await rpc('t2_kutilmoqda_v1', { p_kompaniya_id: S.k, p_actor_id: U[r], p_limit: 100 });
    for (const [mj, [tugma, qaror]] of Object.entries(QAROR)) {
      const id = { t2_tomon_taqdim: tq, t2_topshiriq: tp.id, t2_hujjat_zanjir: zn, t2_tomon_murojaat: mr }[mj];
      const k = d.qatorlar.find((x) => x.manba_jadval === mj && x.manba_id === id && (mj !== 't2_topshiriq' || x.tur === 'tasdiq'));
      if (!k?.amallar.includes(tugma)) continue;
      (korgan[mj] ??= []).push(r);
      if (radmi(await yurit(...qaror(U[r]))) === 'RAD') (y[mj] ??= []).push(r);
    }
  }
  return { y, korgan };
};
const eskiTugma = await soxtaTugma();
eq(eskiTugma.y.t2_tomon_taqdim, undefined, 'taqdim: haqiqiy _t2_tomon_navbat_v1 bilan soxta tugma YO\'Q (topilma stub bilan chiqqan)');
eq(eskiTugma.korgan.t2_tomon_taqdim.includes('bosh_muhandis'), false, 'taqdim: bosh muhandisga yakuniy tasdiq tugmasi chiqmaydi');
eq(eskiTugma.y.t2_topshiriq.sort(), ['bosh_muhandis', 'rahbar'], 'OLDIN: topshiriqda soxta «Tasdiqlash»');
eq(eskiTugma.y.t2_tomon_murojaat.length > 0, true, 'OLDIN: murojaatda soxta «Javob»: ' + eskiTugma.y.t2_tomon_murojaat);
eq(eskiTugma.y.t2_hujjat_zanjir, undefined, 'zanjir tugmasi avval ham to\'g\'ri');

// ───── YANGI ─────
await db.exec(fayl('.sql')); eq(await tana(), YANGI, 'qayta qo\'llash');
await db.exec(fayl('.sql')); eq(await tana(), YANGI, 'ikkinchi marta o\'zgartirmaydi');
await db.exec(fayl('.acceptance.sql')); n++;
for (const f of ['t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)', 't2_aosr_ijro_geodez_yoz_v1(bigint,bigint,bigint,bigint,bigint,jsonb,uuid)', '_t2_tomon_rol_ok(text,text)']) eq(YANGI[f], ESKI[f], 'tegilmagan: ' + f);

const KUTILGAN = {
  shartnoma: ['boss', 'admin', 'pto', 'prorab', 'yurist'], aosr: ['boss', 'admin', 'pto', 'prorab', 'bosh_muhandis'], ombor: ['boss', 'admin', 'pto', 'prorab'],
  kirish_nazorati: ['boss', 'admin', 'pto', 'prorab', 'bosh_muhandis', 'laborant', 'mehnat_muhofaza', 'inspektor', 'sifat'],
};
for (const [s, kim] of Object.entries(KUTILGAN)) for (const [f, o] of Object.entries(await matritsa(s)))
  eq([...o].sort(), [...kim, ...(OMBORCHILI.includes(f) ? ['omborchi'] : [])].sort(), `${f}: faqat shular`);
for (const g of Object.values(AMAL)) for (const [nom, arg] of Object.entries(g)) eq(radmi(await yurit(nom, arg(BEGONA, S.k))), 'RAD', 'begona kompaniya: ' + nom);
// Shartnomani saqlash (aktorli yo'l): yozadi, audit qoldiradi; rad etilganda hech narsa o'zgarmaydi.
const shSurat = async () => JSON.stringify(await one('select nom, summa_bez_nds::text s, versiya from t2_shartnoma where id = $1', [S.sh]));
const sh0 = await shSurat();
for (const r of ROLLAR.filter((x) => !KUTILGAN.shartnoma.includes(x))) eq(/PERMISSION_DENIED/.test((await shSaqla(U[r])).rad), true, 'shartnoma ustidan yozolmaydi: ' + r);
eq(radmi(await shSaqla(BEGONA)), 'RAD', 'begona kompaniya'); eq(await shSurat(), sh0, 'radlar hech narsa yozmadi');
for (const r of KUTILGAN.shartnoma) { await db.exec('begin'); eq((await shSaqla(U[r])).ok, true, 'shartnoma: ' + r); await db.exec('rollback'); }
eq((await shSaqla(U.pto, S.k, { p_kutilgan_versiya: 999 })).sabab, 'versiya', 'versiya ziddiyati avvalgidek');
{ // operation_id: takror ikkinchi marta yozmaydi; boshqa odam yoki kompaniya o'sha id bilan yozolmaydi; ruxsatsiz odam takrorni ham ko'rmaydi
  await db.exec('begin');
  const op = { p_operation_id: '22222222-2222-4222-8222-222222222222' };
  const bir = await shSaqla(U.pto, S.k, op), oraliq = await shSurat(), ikki = await shSaqla(U.pto, S.k, { ...op, p_summa_bez_nds: 777 });
  eq([bir.ok, ikki.ok, ikki.takror, ikki.versiya], [true, true, true, bir.versiya], 'takror: birinchi javob qaytadi');
  eq(await shSurat(), oraliq, 'takror hech narsa yozmadi');
  eq((await shSaqla(U.boss, S.k, op)).code, 'OPERATION_ID_BAND', 'boshqa odamning operation_id si');
  eq(await shSurat(), oraliq, 'band id hech narsa yozmadi');
  await db.exec('rollback');
}
// Shaxsiy ruxsat ikki tomonga ishlaydi.
const shaxsiy = async (r, p, b, ish) => { await sql('insert into t2_azolik_ruxsat_qoshimcha(azolik_id, ruxsat, berilgan) values ($1, $2, $3)', [AZ[r], p, b]); const v = await ish(); await sql('delete from t2_azolik_ruxsat_qoshimcha where azolik_id = $1', [AZ[r]]); return v; };
const soha = async (r, s) => (await one('select _t2_yozuv_soha_v1($1, $2, $3) r', [S.k, U[r], s])).r;
eq(await shaxsiy('geodezist', 'fakt.write', true, () => soha('geodezist', 'aosr')), true, 'shaxsan berilgan'); eq(await shaxsiy('yurist', 'document.write', false, () => soha('yurist', 'shartnoma')), false, 'shaxsan yopilgan');
eq(await soha('geodezist', 'aosr'), false); eq((await rpc('_t2_yozuv_soha_v1', { p_kompaniya_id: S.k, p_actor_id: U.boss, p_soha: 'yoq' })).rad, 'SOHA_NOTOGRI: yoq');
eq((await one('select _t2_yozuv_soha_v1($1, $2, $3) r', [S.k2, S.super, 'shartnoma'])).r, true, 'platforma superadmini');
// Smetachi ijro sxemasini yozaveradi. Geodezist: survey.write yo'li 20270303202000 (maydon ishlari) bilan ochiladi, document.write berilmaydi.
const geo = (await one(`select proargnames a from pg_proc where proname = 't2_aosr_ijro_sxema_yoz_v1'`)).a;
for (const r of ['smetachi']) eq(radmi(await yurit('t2_aosr_ijro_sxema_yoz_v1', Object.fromEntries(geo.slice(0, 20).filter((x) => /^p_/.test(x)).map((x) => [x, x === 'p_actor_id' ? U[r] : x === 'p_kompaniya_id' ? S.k : x === 'p_obyekt_id' ? S.o : x === 'p_operation_id' ? op() : x === 'p_malumot' ? { j: {} } : null])))), 'OTDI', 'ijro sxemasi ochiq: ' + r);
guruh('7: shartnoma, AOSR, ombor, kirish nazorati — har rol ruxsat/rad, begona kompaniya, shaxsiy ruxsat, ijro sxemasi ochiq');

const yt = await soxtaTugma();
eq(yt.y, {}, 'hech bir rolga rad etiladigan tugma chiqmaydi');
eq(yt.korgan.t2_topshiriq.sort(), ['admin', 'boss', 'pto'], 'topshiriqni tasdiqlash'); eq(yt.korgan.t2_tomon_taqdim, eskiTugma.korgan.t2_tomon_taqdim, 'taqdim tugmasi o\'zgarmadi');
eq(yt.korgan.t2_hujjat_zanjir, eskiTugma.korgan.t2_hujjat_zanjir); eq(yt.korgan.t2_tomon_murojaat.sort(), eskiTugma.korgan.t2_tomon_murojaat.filter((r) => !eskiTugma.y.t2_tomon_murojaat.includes(r)).sort(), 'faqat soxta tugma ketdi');
const sup = await rpc('t2_kutilmoqda_v1', { p_kompaniya_id: S.k, p_actor_id: S.super, p_limit: 100 });
for (const [mj, [tugma]] of Object.entries(QAROR)) eq(sup.qatorlar.some((x) => x.manba_jadval === mj && x.amallar.includes(tugma)), true, 'superadmin tugmasi saqlangan: ' + mj);
// Bosh muhandis navbati: meniki=true ⇔ baza qabul qiladi (yakuniy taqdim va smeta o'zgarishi unga tegishli emas).
const oz = {}; for (const tur of ['olib_tashlash', 'hajm_ozgarish']) oz[tur] = (await ok('t2_smeta_ozgarish_yarat_v1', { p_obyekt_id: S.o, p_actor_id: U.pto, p_tur: tur, p_sabab: 'Sinov', p_qatorlar: { j: [{ qator_id: S.ish, amal: 'hajm', yangi_hajm: 19 }] }, p_raqam: null, p_operation_id: op() })).ozgarish_id;
for (const r of ['boss', 'admin', 'pto', 'prorab', 'bosh_muhandis', 'sifat', 'inspektor']) {
  const d = await rpc('t2_texnik_qaror_navbat_v1', { p_kompaniya_id: S.k, p_actor_id: U[r], p_limit: 100 });
  const mk = (mj, id) => d.qatorlar.find((x) => x.manba_jadval === mj && x.manba_id === id)?.meniki;
  if (mk('t2_tomon_taqdim', tq) !== undefined) eq(mk('t2_tomon_taqdim', tq), radmi(await yurit(...QAROR.t2_tomon_taqdim[1](U[r]))) === 'OTDI', 'texnik navbat, taqdim: ' + r);
  for (const id of Object.values(oz)) if (mk('t2_smeta_ozgarish', id) !== undefined)
    eq(mk('t2_smeta_ozgarish', id), radmi(await yurit('t2_smeta_ozgarish_tasdiqlash_v2', { p_ozgarish_id: id, p_actor_id: U[r], p_kutilgan_versiya: 1, p_operation_id: op() })) === 'OTDI', `texnik navbat, smeta o'zgarishi ${id}: ${r}`);
}
guruh('10: navbat tugmasi ⇔ baza qarori, har rol; texnik navbat «meniki» ham');

// ───── 11. A'zolik ─────
const TAKLIF = ROLLAR.filter((r) => !['boss', 'admin'].includes(r));
for (const r of TAKLIF) for (const kim of ['boss', 'admin']) {
  await db.exec('begin'); const v = await rolOzg(U[kim], AZ.kuzatuvchi, r); const y = await one('select rol from t2_azolik where id = $1', [AZ.kuzatuvchi]); await db.exec('rollback');
  eq([v.ok, v.rol, y.rol], [true, r, r], `${kim} → ${r}`);
}
{ const o = op(); await db.exec('begin'); const a = await rolOzg(U.boss, AZ.usta, 'geodezist', o); eq(await rolOzg(U.boss, AZ.usta, 'geodezist', o), a, 'takror so\'rov'); eq((await rolOzg(U.boss, AZ.usta, 'kassir', o)).code, 'OPERATION_CONFLICT');
  eq((await one(`select natija->>'rol' r from t2_onboarding_command_log where operation_id = $1`, [o])).r, 'geodezist', 'buyruq jurnali'); await db.exec('rollback'); }
await db.exec('begin'); for (const [r, k] of [['kassir', 'ROLE_INVALID'], ['omborchi', 'ROLE_INVALID'], ['bugalter', undefined]]) eq((await rpc('t2_azolik_qosh_v1', { p_actor_id: U.admin, p_kompaniya_id: S.k, p_login: `yangi_${r}`, p_rol: r, p_email: null, p_ism: null, p_operation_id: op() })).code, k, `to'g'ridan qo'shish avvalgidek: ${r}`); await db.exec('rollback');
const kod = async (kim, a, rol) => { const v = await yurit('t2_azolik_rol_ozgartir_v1', { p_actor_id: kim, p_azolik_id: a, p_yangi_rol: rol, p_operation_id: op() }); return v.ok ? 'OK' : v.code ?? v.rad; };
const och = async (kim, a) => { const v = await yurit('t2_azolik_ochir_v1', { p_actor_id: kim, p_azolik_id: a, p_operation_id: op() }); return v.ok ? 'OK' : v.code ?? v.rad; };
const boss2 = await azId(await azo('boss', S.k, 'ikkinchi_boss')), admin2 = await azId(await azo('admin', S.k, 'ikkinchi_admin'));
for (const [kim, a, rol, kut] of [
  [U.boss, AZ.pto, 'admin', 'OK'], [U.boss, admin2, 'pto', 'OK'], [U.boss, AZ.pto, 'boss', 'ROLE_RANK_LIMIT'], [U.boss, boss2, 'pto', 'PROTECTED_AUTHORITY'], [U.boss, AZ.boss, 'pto', 'PROTECTED_AUTHORITY'],
  [U.admin, AZ.pto, 'admin', 'ROLE_RANK_LIMIT'], [U.admin, AZ.pto, 'boss', 'ROLE_RANK_LIMIT'], [U.admin, AZ.boss, 'kuzatuvchi', 'PROTECTED_AUTHORITY'], [U.admin, admin2, 'pto', 'PROTECTED_AUTHORITY'], [U.admin, AZ.admin, 'pto', 'PROTECTED_AUTHORITY'],
  [U.boss, AZ.pto, 'superadmin', 'ROLE_INVALID'], [U.boss, AZ.pto, 'nomalum', 'ROLE_INVALID'], [U.boss, AZ.pto, null, 'ROLE_INVALID'], [S.super, AZ.pto, 'boss', 'OK'], [S.super, boss2, 'pto', 'OK'],
]) eq(await kod(kim, a, rol), kut, `rol: ${a} → ${rol}`);
for (const [kim, a, kut] of [[U.admin, boss2, 'PROTECTED_AUTHORITY'], [U.boss, boss2, 'PROTECTED_AUTHORITY'], [U.boss, admin2, 'OK'], [U.admin, AZ.usta, 'OK'], [U.admin, AZ.admin, 'OK'], [S.super, boss2, 'OK']]) eq(await och(kim, a), kut, 'chiqarish: ' + a);
for (const r of ['rahbar', 'bosh_muhandis', 'pto', 'kadr', 'kassir']) eq(await kod(U[r], AZ.usta, 'ishchi'), 'MANAGE_ROLE_REQUIRED', 'boshqaruvchi emas: ' + r);
eq(/a.zosi emas/.test(await kod(BEGONA, AZ.usta, 'ishchi')), true, 'begona kompaniya boshlig\'i');
// Kompaniyani ochgan superadmin ham direktor bo'lib yoziladi: bitta direktor qolsin.
{ await sql(`update t2_azolik set holat = 'bekor' where kompaniya_id = $1 and foydalanuvchi_id = $2`, [S.k2, S.super]); const yolgiz = (await one(`select id from t2_azolik where foydalanuvchi_id = $1`, [BEGONA])).id; eq(await kod(BEGONA, yolgiz, 'pto'), 'LAST_DIRECTOR', 'oxirgi direktor himoyasi avvalgidek'); eq(await och(BEGONA, yolgiz), 'LAST_DIRECTOR'); }
guruh('11: taklif qilinadigan har rol beriladi; daraja, ega, o\'zi, oxirgi direktor, begona kompaniya himoyalangan');

// ───── 12. F-2 tekshiruvi ─────
const F2R = { pto: ['boss', 'admin', 'rahbar', 'pto', 'prorab', 'bosh_muhandis'], azo: ['bugalter', 'smetachi', 'buyurtmachi', 'pudratchi', 'kuzatuvchi'] };
const topil = {}; for (const r of ROLLAR) (topil[(await f2Rol(U[r])) ?? 'yoq'] ??= []).push(r);
eq([topil.pto.sort(), topil.azo.sort(), topil.tekshiruvchi], [F2R.pto.sort(), F2R.azo.sort(), undefined]);
const TX = await azo('inspektor', S.k2, 'texnazorat'); eq(await f2Rol(TX), null, 'begona kompaniya, granti yo\'q');
const xesh = 'b'.repeat(64);
const kodBer = (a) => yurit('t2_f2_tekshiruv_kod_ber_v1', { p_actor_id: a, p_token: TOKEN, p_kod_xesh: 'c'.repeat(64), p_ism: 'Texnadzor', p_soat: 24 });
for (const r of ROLLAR) eq((await kodBer(U[r])).ok, F2R.pto.includes(r), 'tekshiruvchiga kod berish: ' + r);
await ok('t2_f2_tekshiruv_kod_ber_v1', { p_actor_id: U.pto, p_token: TOKEN, p_kod_xesh: xesh, p_ism: 'Texnadzor', p_soat: 24 });
await ok('t2_f2_tekshiruv_kod_ol_v1', { p_actor_id: TX, p_token: TOKEN, p_kod_xesh: xesh }); eq(await f2Rol(TX), 'tekshiruvchi', 'kod bilan tashqi tekshiruvchi');
await sql(`update t2_f2_tekshiruv_ruxsat set foydalanuvchi_id = $1`, [U.qorovul]); eq(await f2Rol(U.qorovul), null, 'o\'z qorovuli kod bilan «texnadzor» bo\'lib qolmaydi'); await sql(`update t2_f2_tekshiruv_ruxsat set foydalanuvchi_id = $1`, [TX]);
const saqla = (a) => rpc('t2_f2_tekshiruv_saqla_v1', { p_actor_id: a, p_token: TOKEN, p_qator_id: S.ish, p_bayroq: 'hajm_notogri', p_izoh: 'kam', p_taklif_hajm: 11, p_rang: null, p_hujjat_turi: null });
await ok('t2_f2_tekshiruv_saqla_v1', { p_actor_id: TX, p_token: TOKEN, p_qator_id: S.ish, p_bayroq: 'hajm_notogri', p_izoh: 'kam', p_taklif_hajm: 11, p_rang: null, p_hujjat_turi: null });
const tak = (await one('select id from t2_f2_tekshiruv_taklif')).id;
const q12 = {}; for (const rejim of ['shaxsiy', 'korporativ']) {
  await sql('update t2_kompaniya set f2_tasdiq_rejimi = $2 where id = $1', [S.k, rejim]); q12[rejim] = [];
  for (const r of ROLLAR) { const v = await yurit('t2_f2_tekshiruv_qaror_v1', { p_actor_id: U[r], p_taklif_id: tak, p_qaror: 'qabul', p_sabab: null }); if (v.ok) q12[rejim].push(r); else eq(v.code, 'RUXSAT_YOQ', r); }
  eq([...q12[rejim]].sort(), F2R.pto, 'taklifga qaror, ' + rejim);
}
eq((await rpc('t2_f2_tekshiruv_qaror_v1', { p_actor_id: TX, p_taklif_id: tak, p_qaror: 'qabul', p_sabab: null })).code, 'RUXSAT_YOQ', 'tekshiruvchi o\'z taklifini qabul qilmaydi');
for (const r of ['bugalter', 'kuzatuvchi']) {
  const d = await rpc('t2_f2_tekshiruv_ochish_v1', { p_actor_id: U[r], p_token: TOKEN }); eq([d.ok, d.rol, d.qatorlar.length > 0], [true, 'azo', true], 'faqat ko\'radi: ' + r);
  eq([(await saqla(U[r])).code, (await rpc('t2_f2_tekshiruv_holat_v1', { p_actor_id: U[r], p_token: TOKEN, p_holat: 'qabul', p_izoh: null })).code], ['RUXSAT_YOQ', 'RUXSAT_YOQ']);
}
const roy = (a, k = S.k) => rpc('t2_f2_tekshiruv_akt_takliflari_v1', { p_actor_id: a, p_kompaniya_id: k, p_akt_id: S.f2 });
for (const r of ROLLAR) eq((await roy(U[r])).ok, [...F2R.pto, ...F2R.azo].includes(r), 'takliflar ro\'yxati: ' + r);
eq((await roy(BEGONA)).code, 'RUXSAT_YOQ');
// F-2 hayot yo'li: ikki rejimda, faqat boshlig'i bor kompaniyada ham.
await sql(`update t2_kompaniya set f2_tasdiq_rejimi = 'shaxsiy' where id = $1`, [S.k]);
await ok('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-11-20', p_qatorlar: { j: [{ qator_id: S.ish, hajm: 8 }] }, p_actor_id: U.prorab, p_operation_id: op(), p_izoh: null, p_raqam: null, p_actor_label: null });
const f2Yarat = async (raqam, oy, kim) => (await ok('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: oy, p_qatorlar: { j: [{ qator_id: S.ish, certified_quantity: 1, certified_unit_price: 1000, certified_amount: 1000 }] }, p_actor_id: kim, p_raqam: raqam, p_operation_id: op(), p_manba: 'sinov' })).akt_id;
const otkaz = async (akt, to, kim) => { const v = await rpc('t2_akt_lifecycle_transition_v1', { p_kompaniya_id: S.k, p_akt_id: akt, p_to_status: to, p_actor_id: kim, p_expected_version: (await one('select versiya from t2_akt where id = $1', [akt])).versiya, p_operation_id: op(), p_reason: null }); return v.ok ? 'OK' : v.code ?? v.rad; };
for (const [i, r] of ['boss', 'pto', 'prorab'].entries()) { const a = await f2Yarat('SH-' + i, `2026-0${i + 1}-01`, U[r]); for (const to of ['submitted', 'checked', 'approved']) eq(await otkaz(a, to, U[r]), 'OK', `shaxsiy rejim, bir odam: ${r} ${to}`); }
{ const a = await f2Yarat('SH-9', '2026-04-01', U.pto); eq(await otkaz(a, 'submitted', U.rahbar), 'PERMISSION_DENIED', 'rahbar F-2 yozmaydi (avvalgidek)'); eq(await otkaz(a, 'submitted', U.bosh_muhandis), 'PERMISSION_DENIED', 'yuborish f2.prepare so\'raydi'); eq((await rpc('t2_akt_tasdiqlash_v1', { p_akt_id: a, p_actor_id: U.bosh_muhandis, p_kutilgan_versiya: null, p_operation_id: op() })).ok, true, 'bosh muhandis qoralamani to\'g\'ridan tasdiqlaydi'); }
await sql(`update t2_kompaniya set f2_tasdiq_rejimi = 'korporativ' where id = $1`, [S.k]);
{ const a = await f2Yarat('KR-1', '2026-05-01', U.pto); eq([await otkaz(a, 'submitted', U.bosh_muhandis), await otkaz(a, 'submitted', U.pto), await otkaz(a, 'checked', U.bosh_muhandis), await otkaz(a, 'approved', U.bosh_muhandis), await otkaz(a, 'approved', U.boss)],
  ['PERMISSION_DENIED', 'OK', 'OK', 'SOD_TASDIQLOVCHI_TAKRORLANDI', 'OK'], 'korporativ: vazifalar ajratilgan'); }
guruh('12: F-2 tekshiruvi capability bo\'yicha; ikki rejimda hayot yo\'li buzilmagan');

// ───── Rollback ─────
await db.exec(fayl('.rollback.sql')); eq(await tana(), ESKI, 'rollback: hamma tana aynan oldingisi');
await db.exec(fayl('.sql')); eq(await tana(), YANGI, 'rollbackdan keyin qayta qo\'llanadi');
guruh('rollback aynan, qayta qo\'llash');
console.log(`yozish-darvoza-pglite: ${n} tekshiruv OK`);
