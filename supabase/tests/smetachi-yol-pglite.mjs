// 20270303210300_t2_smetachi_yol_v1 — smetachining kunlik yo'li (sintetik pglite; prodga TEGMAYDI).
// Baza: supabase/baseline/inventory + HAMMA migratsiya (lib/quruvchi-bootstrap.mjs) — RPC lar haqiqiy, stub emas. Ma'lumot o'ylab topilgan.
// Tekshiradi: (1) oldin qaysi eshik smetachini qaytarardi; (2) migratsiyadan keyin qila oladigan va rad etiladigan amallar; (3) boshqa HAR rol javobi AYNAN avvalgidek;
// (4) boshqa kompaniya a'zosi; (5) t2_smeta_navbat_v1; (6) rollback aynan.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/smetachi-yol-pglite.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MIG_DIR, songiTarif } from './lib/migratsiya-yuklash.mjs';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const M = '20270303210300_t2_smetachi_yol_v1';
const fayl = (s) => readFileSync(MIG_DIR + M + s, 'utf8');
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

const db = new PGlite();
await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []);
await migratsiyalarniYurgiz(db, { gacha: '20270303210000_t2_idora_rollar_v1.sql' });
// HARNESS STUB (prodda bor, repoda ta'rifi yo'q): yozuv manbasi belgisi va signal yozuvi, natijaga ta'sir qilmaydi.
await db.exec('create or replace function public.t2_manba_belgila(text) returns void language sql as $$ select $$;'
  + 'create or replace function public.t2_signal_producer_apply(bigint,text,text,text,text,text,text,text,boolean,jsonb,timestamptz) returns void language sql as $$ select $$;');
const q = async (t, p = []) => (await db.query(t, p)).rows;
const v = async (t, p = []) => Object.values((await q(t, p))[0])[0];
const lit = (x) => x == null ? 'null' : typeof x === 'number' || typeof x === 'boolean' ? String(x) : typeof x === 'string' ? `'${x.replace(/'/g, "''")}'`
  : Array.isArray(x) && x.every((y) => typeof y === 'number') && x.length ? `array[${x.join(',')}]::bigint[]` : `'${JSON.stringify(x).replace(/'/g, "''")}'::jsonb`;
let ops = 0; const op = () => `00000000-0000-4000-8000-${String(++ops).padStart(12, '0')}`;
const rpc = (nom, a) => v(`select public.${nom}(${Object.entries(a).map(([k, x]) => `${k} => ${lit(x)}`).join(', ')}) as v`);
/** Javob toifasi: 'ha' | 'RUXSAT' | <kod>. Ruxsat radlari turli matnda (42501, WRITE_ROLE_REQUIRED, *_DENIED). */
const toifa = async (fn) => {
  try { const r = await fn(); if (r?.ok !== false) return 'ha'; return /DENIED|RUXSAT|ROLE/.test(r.code ?? '') ? 'RUXSAT' : (r.code ?? r.sabab ?? 'xato'); }
  catch (e) { return e.code === '42501' || /PERMISSION_DENIED|ROLE_REQUIRED|a'zosi emas|DENIED/.test(e.message) ? 'RUXSAT' : 'xato: ' + String(e.message).slice(0, 80); }
};
/** Izsiz sinov. */
const sinov = async (fn) => { await db.exec('begin'); try { return await toifa(fn); } finally { await db.exec('rollback'); } };

// Bu uch funksiyani 20261017100629 capability ga bog'lagan, keyingi sanali fayllar eski ro'yxatni qaytargan: jonli holat qo'llash tartibiga bog'liq. Sinov YOPIQ holatdan boshlanadi,
// ochiq holat oxirida alohida tekshiriladi (BOG'LANGAN).
const boglangan = await v(`select pg_get_functiondef(oid) from pg_proc where pronamespace = 'public'::regnamespace and proname = 't2_smeta_import_ruxsat'`);
assert.match(boglangan, /t2_permission_allowed_v2/); await db.exec(songiTarif('t2_smeta_import_ruxsat', 2, { gacha: M }).sql);

// HARNESS: 20261114700000 ning 2.5-yamog'i bo'sh bazada yiqiladi (shu DO blokdagi boshqa funksiya faqat prodda) — faollashtirish uchun aynan shu almashtirish qo'lda.
const yk = await v(`select pg_get_functiondef('public.t2_smeta_import_yakunla_unlocked_v1(bigint,bigint,bigint)'::regprocedure)`), LANGAR = 'where obyekt_id = v_sessiya.obyekt_id) then';
if (!yk.includes("versiya_holat = 'faol') then")) { assert.equal(yk.split(LANGAR).length, 2); await db.exec(yk.replace(LANGAR, "where obyekt_id = v_sessiya.obyekt_id and versiya_holat = 'faol') then")); }

// ───── kompaniya, a'zolar, obyektlar ─────
const ROLLAR = ['boss', 'admin', 'rahbar', 'bugalter', 'pto', 'prorab', 'kuzatuvchi', 'buyurtmachi', 'ekspert', 'tender', 'loyihachi', 'bosh_muhandis', 'kassir', 'geodezist', 'smetachi'];
const K = Object.fromEntries(ROLLAR.map((r, i) => [r, 101 + i])); const BEGONA = 201, YOPIQ = 202, KA = 901, KB = 902;
await db.exec(`insert into public.t2_kompaniya(id, nom, kod, faol) values (${KA}, 'Sinov A', 'SA', true), (${KB}, 'Sinov B', 'SB', true);
  insert into public.t2_foydalanuvchi(id, login, ism, holat) values ${[...Object.entries(K), ['begona', BEGONA], ['yopiq', YOPIQ]].map(([r, i]) => `(${i}, 'sinov_${r}', 'Sinov ${r}', 'faol')`).join(',')};
  insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ${Object.entries(K).map(([r, i]) => `(${i}, ${KA}, '${r}', 'faol')`).join(',')}, (${BEGONA}, ${KB}, 'smetachi', 'faol'), (${YOPIQ}, ${KA}, 'smetachi', 'faol');
  insert into public.t2_azolik_ruxsat_qoshimcha(azolik_id, ruxsat, berilgan) select id, x, false from public.t2_azolik, unnest(array['smeta.write','narx.write']) x where foydalanuvchi_id = ${YOPIQ};
  insert into public.t2_obyekt(id, nom, kompaniya_id, holat) values (11, 'Obyekt bir', ${KA}, 'faol'), (12, 'Obyekt ikki', ${KA}, 'faol'), (13, 'Obyekt uch', ${KA}, 'faol'), (21, 'Begona obyekt', ${KB}, 'faol');`);
const qatorlar = (narx) => [{ local_id: 'r', parent_local_id: null, tur: 'rz', nom: 'Poydevor' }, { local_id: 'b', parent_local_id: 'r', tur: 'bl', kod: 'S-1', nom: 'Beton quyish', birlik: 'm3', hajm: 10 },
  { local_id: 'm', parent_local_id: 'b', tur: 'mat', kod: 'S-2', nom: 'Beton M300', birlik: 'm3', hajm: 10.2, narx }, { local_id: 'k', parent_local_id: 'b', tur: 'mat', kod: 'S-3', nom: 'Qoplama', birlik: 'm2', hajm: 20 }];
const yukla = async (a, o, narx = 500000) => {
  const s = await rpc('t2_smeta_import_boshla_v1', { p_kompaniya_id: KA, p_actor_id: a, p_obyekt_id: o, p_operation_id: op(), p_source_document_id: null }); if (s?.ok === false) return s;
  const b = await rpc('t2_smeta_import_bolak_v1', { p_kompaniya_id: KA, p_actor_id: a, p_sessiya_id: Number(s.sessiya_id), p_bolak: 0, p_qatorlar: qatorlar(narx) }); if (b?.ok === false) return b;
  return rpc('t2_smeta_import_yakunla_v1', { p_kompaniya_id: KA, p_actor_id: a, p_sessiya_id: Number(s.sessiya_id) });
};
const y0 = await yukla(K.pto, 11); assert.equal(y0.ok, true, JSON.stringify(y0));
const id = async (nom, o = 11) => Number(await v(`select id from public.t2_qator where obyekt_id = ${o} and nom = $1 and versiya_holat = 'faol' order by id limit 1`, [nom]));
const ver = (x) => v('select versiya from public.t2_qator where id = $1', [x]).then(Number);
const RZ = await id('Poydevor'), BL = await id('Beton quyish');

// ───── amallar ─────
const ish = async (a, x = {}) => rpc('t2_qoshimcha_ish_yarat_v1', { p_kompaniya_id: KA, p_actor_id: a, p_obyekt_id: 11, p_ota_qator_id: RZ, p_nom: 'Qo\'shimcha qolip', p_birlik: 'm2', p_hajm: 5, p_kod: null, p_keyin_qator_id: null,
  p_sabab: 'loyiha o\'zgardi', p_dalil_hujjat_id: null, p_operation_id: op(), p_kutilgan_versiya: await ver(RZ), ...x });
const zamena = async (a) => rpc('t2_zamena_ish_yarat_v1', { p_kompaniya_id: KA, p_actor_id: a, p_obyekt_id: 11, p_almashtirilayotgan_qator_id: BL, p_ota_qator_id: RZ, p_nom: 'Beton quyish M350', p_birlik: 'm3', p_hajm: 10,
  p_kod: null, p_keyin_qator_id: null, p_sabab: 'marka o\'zgardi', p_dalil_hujjat_id: null, p_operation_id: op(), p_kutilgan_versiya: await ver(RZ) });
const kat = (a) => rpc('t2_resurs_kategoriya_belgila_v1', { p_kompaniya_id: KA, p_actor_id: a, p_nom: 'Qoplama', p_birlik: 'm2', p_kategoriya: 'МАТ', p_operation_id: op() });
const narxla = (a) => rpc('t2_smeta_narxla_res_v3', { p_kompaniya_id: KA, p_actor_id: a, p_obyekt_id: 11, p_operation_id: op(), p_narxlar: [{ nom: 'Qoplama', birlik: 'm2', narx: 7000 }], p_nol_ham: false });
const faollashtir = (a) => rpc('t2_smeta_versiya_faollashtir_v1', { p_kompaniya_id: KA, p_actor_id: a, p_obyekt_id: 11, p_qatorlar: qatorlar(600000), p_manba: { nom: 'yangi' }, p_operation_id: op() });
await rpc('t2_smeta_ozgarish_yarat_v1', { p_obyekt_id: 11, p_actor_id: K.pto, p_tur: 'hajm_ozgarish', p_sabab: 'sinov', p_qatorlar: [{ amal: 'hajm', qator_id: BL, yangi_hajm: 12 }], p_raqam: 'OZ-1', p_operation_id: op() }).catch(() => null);
const OZ = Number(await v(`select coalesce((select id from public.t2_smeta_ozgarish where obyekt_id = 11 order by id limit 1), 0)`)); assert.ok(OZ > 0, 'o\'zgarish yozuvi tayyor');

const KOEF = await v('select k from jsonb_object_keys(public.t2_nakrutka_default_v1()) k order by 1 limit 1');
const YANGI_ESHIK = {   // oldin rad edi, endi ochiq
  'smeta yuklash': (a) => yukla(a, 12), 'versiyani faollashtirish': faollashtir, 'qo\'shimcha ish': ish, 'zamena': zamena,
  'zamena hajmi': async (a) => { const z = await zamena(K.pto); return rpc('t2_zamena_almashtirish_belgila_v1', { p_actor_id: a, p_kompaniya_id: KA, p_qator_id: Number(z.qator_id), p_hajm: 4 }); },
  'resurs qo\'shish': async (a) => rpc('t2_resurs_bola_qosh_v1', { p_kompaniya_id: KA, p_actor_id: a, p_obyekt_id: 11, p_ota_qator_id: BL, p_tur: 'mat', p_nom: 'Plyonka', p_birlik: 'm2', p_hajm: 3, p_kod: null, p_keyin_qator_id: null,
    p_sabab: 'unutilgan', p_dalil_hujjat_id: null, p_operation_id: op(), p_kutilgan_versiya: await ver(BL) }),
  'kategoriya': kat, 'RES narxi': narxla,
  'smeta yuklash (bir so\'rov)': (a) => rpc('t2_smeta_import_bulk_v1', { p_kompaniya_id: KA, p_actor_id: a, p_obyekt_id: 12, p_operation_id: op(), p_source_document_id: null, p_qatorlar: qatorlar(500000) }),
  'ustama koeffitsienti': (a) => rpc('t2_nakrutka_koef_saqla_v1', { p_kompaniya_id: KA, p_actor_id: a, p_shartnoma_id: null, p_koef_kod: KOEF, p_qiymat: 1, p_operation_id: op() }),
};
const OCHIQ = {   // oldin ham ochiq edi
  'narx indeksi': (a) => rpc('t2_narx_indeks_yoz_v1', { p_actor_id: a, p_kompaniya_id: KA, p_operation_id: op(), p_qatorlar: [] }).then((r) => (r?.ok === false && !/DENIED|RUXSAT|ROLE/.test(r.code ?? '') ? { ok: true } : r)),
  'versiya qo\'shish': (a) => rpc('t2_smeta_versiya_yarat_v1', { p_kompaniya_id: KA, p_actor_id: a, p_obyekt_id: 11, p_nom: 'Ekspertiza', p_tur: 'ekspertiza', p_manba_sana: null, p_manba_fayllar: [], p_izoh: null, p_operation_id: op() }),
  'ostatka o\'qish': (a) => rpc('t2_object_ostatka_paket_v1', { p_kompaniya_id: KA, p_actor_id: a, p_object_ids: [11] }),
};
const YOPIQ_AMAL = {   // tasdiq, F-2, fakt, pul, kadr — smetachiga yopiq
  'o\'zgarishni tasdiqlash': (a) => rpc('t2_smeta_ozgarish_tasdiqlash_v2', { p_ozgarish_id: OZ, p_actor_id: a, p_kutilgan_versiya: null, p_operation_id: op() }),
  'ierarxiya tiklash': (a) => rpc('t2_smeta_ierarxiya_tikla_v1', { p_obyekt_id: 11, p_actor_id: a, p_reja: {}, p_source_document_id: null, p_operation_id: op(), p_sinov: true }),
  'F-2 tayyorlash': (a) => rpc('t2_akt_yarat_v2', { p_obyekt_id: 11, p_oy: '2026-11-01', p_qatorlar: [{ qator_id: BL, certified_quantity: 1, certified_unit_price: 100, certified_amount: 100 }], p_actor_id: a, p_raqam: 'F2-1', p_operation_id: op() }),
  'F-2 tasdiqlash': (a) => rpc('t2_akt_lifecycle_transition_v1', { p_kompaniya_id: KA, p_akt_id: AKT, p_to_status: 'approved', p_actor_id: a, p_expected_version: 1, p_operation_id: op(), p_reason: null }),
  'fakt yozish': (a) => rpc('t2_fakt_yoz_v2', { p_obyekt_id: 11, p_sana: '2026-11-10', p_qatorlar: [{ qator_id: BL, hajm: 1 }], p_actor_id: a, p_operation_id: op() }),
  'kassa': (a) => rpc('t2_bux_kassa_yoz_v1', { p_actor_id: a, p_kompaniya_id: KA, p_tur: 'chiqim', p_sana: '2026-11-10', p_summa: 1000, p_qarshi: '9430', p_kontragent_id: null, p_shartnoma_id: null, p_obyekt_id: null, p_asos: 'sinov', p_operation_id: op() }),
  'buxgalteriya': (a) => v('select public._t2_bux_ruxsat(901, $1, $2)', [a, 'accounting.read']).then(() => ({ ok: true })),
  'ish haqi': (a) => rpc('t2_hr_oylik_hisobla_v1', { p_actor_id: a, p_kompaniya_id: KA, p_oy: '2026-11', p_amal: 'hisobla', p_kadr_ids: [], p_operation_id: op() }),
  'kadrlar': (a) => rpc('t2_hr_xodimlar_v1', { p_kompaniya_id: KA, p_actor_id: a }),
};
const f2 = await rpc('t2_akt_yarat_v2', { p_obyekt_id: 11, p_oy: '2026-10-01', p_qatorlar: [{ qator_id: BL, certified_quantity: 1, certified_unit_price: 100, certified_amount: 100 }], p_actor_id: K.pto, p_raqam: 'F2-0', p_operation_id: op() });
const AKT = Number(f2?.akt_id ?? f2?.id ?? 0); assert.ok(AKT > 0, JSON.stringify(f2));

const BARCHASI = { ...YANGI_ESHIK, ...OCHIQ, ...YOPIQ_AMAL };
const surat = async () => { const s = {}; for (const r of ROLLAR.filter((x) => x !== 'smetachi')) { s[r] = {}; for (const [k, fn] of Object.entries(BARCHASI)) s[r][k] = await sinov(() => fn(K[r])); } return s; };
const tana = async () => q(`select proname, md5(pg_get_functiondef(oid)) h, proacl::text acl from pg_proc where pronamespace = 'public'::regnamespace order by 1, pg_get_function_identity_arguments(oid)`);

for (const [k, fn] of Object.entries(YANGI_ESHIK)) assert.equal(await sinov(() => fn(K.smetachi)), 'RUXSAT', 'oldin rad edi: ' + k);
ok(`oldin: smetachi ${Object.keys(YANGI_ESHIK).length} kunlik amalda rad etilardi (${Object.keys(YANGI_ESHIK).join(', ')})`);
const ESKI = await surat(), ESKI_T = await tana();
for (const k of [...Object.keys(YANGI_ESHIK), ...Object.keys(OCHIQ), 'F-2 tayyorlash', 'fakt yozish']) assert.equal(ESKI.pto[k], 'ha', `pto ${k}: sinov amali haqiqatan ishlaydi`);
for (const k of Object.keys(YOPIQ_AMAL)) assert.notEqual(ESKI.boss[k], 'RUXSAT', `boss ${k}: rad ruxsatdan, noto'g'ri parametrdan emas`);

await db.exec(fayl('.sql')); const T1 = await tana();
await db.exec(fayl('.sql')); assert.deepEqual(await tana(), T1, 'ikkinchi qo\'llash o\'zgarishsiz');
await db.exec(fayl('.acceptance.sql'));
const farq = T1.filter((x) => !ESKI_T.some((e) => e.proname === x.proname && e.h === x.h && e.acl === x.acl)).map((x) => x.proname);
assert.deepEqual(farq, ['t2_addrepl_execute_v1', 't2_nakrutka_koef_saqla_v1', 't2_resurs_kategoriya_belgila_v1', 't2_smeta_import_bulk_unlocked_v1', 't2_smeta_import_ruxsat', 't2_smeta_narxla_res_v3', 't2_smeta_navbat_v1', 't2_zamena_almashtirish_belgila_v1']);
ok('ikki marta + acceptance; faqat 7 funksiya o\'zgardi, 1 tasi yangi, huquqlar (ACL) o\'zgarmadi');

for (const [k, fn] of Object.entries({ ...YANGI_ESHIK, ...OCHIQ })) assert.equal(await sinov(() => fn(K.smetachi)), 'ha', 'smetachi qila olishi kerak: ' + k);
ok(`endi: smetachi ${Object.keys(YANGI_ESHIK).length + Object.keys(OCHIQ).length} amalni bajaradi`);
for (const [k, fn] of Object.entries(YOPIQ_AMAL)) assert.equal(await sinov(() => fn(K.smetachi)), 'RUXSAT', 'smetachiga yopiq: ' + k);
ok(`rad: ${Object.keys(YOPIQ_AMAL).join(', ')}`);
assert.deepEqual(await surat(), ESKI); ok(`${ROLLAR.length - 1} boshqa rol × ${Object.keys(BARCHASI).length} amal: javob aynan avvalgidek (prorab ham)`);
for (const [k, fn] of Object.entries(BARCHASI)) {
  assert.equal(await sinov(() => fn(BEGONA)), 'RUXSAT', 'boshqa kompaniya smetachisi: ' + k);
  if (k in YANGI_ESHIK) assert.equal(await sinov(() => fn(YOPIQ)), 'RUXSAT', 'shaxsan yopilgan ruxsat: ' + k);
}
ok('boshqa kompaniya smetachisi va ruxsati shaxsan yopilgan a\'zo: hammasi rad');

// ───── navbat ─────
const navbat = (a, k = KA) => rpc('t2_smeta_navbat_v1', { p_kompaniya_id: k, p_actor_id: a });
const bosh = await navbat(K.smetachi);
assert.deepEqual([bosh.ozgarish.narxsiz, bosh.ozgarish.asossiz, bosh.versiya.soni, bosh.yuklash.soni, bosh.topshiriq.soni], [0, 0, 0, 0, 0], 'asl smetadagi narxsiz qator bu ro\'yxatga kirmaydi');
const q1 = await ish(K.smetachi); assert.equal(q1.ok, true);
await rpc('t2_resurs_bola_qosh_v1', { p_kompaniya_id: KA, p_actor_id: K.smetachi, p_obyekt_id: 11, p_ota_qator_id: Number(q1.qator_id), p_tur: 'mat', p_nom: 'Taxta', p_birlik: 'm3', p_hajm: 1, p_kod: null, p_keyin_qator_id: null,
  p_sabab: 'tarkib', p_dalil_hujjat_id: null, p_operation_id: op(), p_kutilgan_versiya: await ver(Number(q1.qator_id)) });
let nv = await navbat(K.smetachi);
assert.deepEqual(nv.ozgarish.obyektlar.map((x) => [x.obyekt_id, x.obyekt_nom, x.narxsiz, x.asossiz]), [[11, 'Obyekt bir', 1, 0]], 'ish va uning resursi — bitta ish sifatida sanaladi');
await db.exec('begin');
const bol = await rpc('t2_smeta_bolim_yarat_v1', { p_actor_id: K.smetachi, p_kompaniya_id: KA, p_obyekt_id: 11, p_nom: 'Yangi bo\'lim', p_ota_qator_id: null, p_keyin_qator_id: null, p_sabab: 'sinov', p_operation_id: op() });
for (const nom of ['Ish bir', 'Ish ikki']) assert.equal((await ish(K.smetachi, { p_ota_qator_id: Number(bol.qator_id), p_nom: nom, p_kutilgan_versiya: await ver(Number(bol.qator_id)) })).ok, true);
assert.equal((await navbat(K.smetachi)).ozgarish.narxsiz, 3, 'yangi bo\'lim ichidagi har ish alohida, bo\'limning o\'zi emas'); await db.exec('rollback');
const taxta = await id('Taxta');
await db.exec(`update public.t2_qator set narx = 0, summa = 0 where id = ${taxta}`); assert.equal((await navbat(K.smetachi)).ozgarish.narxsiz, 0, 'narx 0 — ongli nol, narxsiz emas');
await db.exec(`update public.t2_smeta_ozgarish set sabab = null where id = (select change_id from public.t2_qator where id = ${Number(q1.qator_id)})`);
nv = await navbat(K.smetachi); assert.deepEqual([nv.ozgarish.narxsiz, nv.ozgarish.asossiz], [0, 1], 'sababsiz va hujjatsiz — asossiz');
await db.exec('begin'); assert.equal((await faollashtir(K.smetachi)).ok, true); assert.equal((await navbat(K.smetachi)).ozgarish.obyekt_soni, 0, 'almashtirilgan versiya qatori kirmaydi'); await db.exec('rollback');
ok('navbat: narxsiz va asossiz qo\'shimcha ish; 0 narx, asl qator va eski versiya kirmaydi');

const s2 = await rpc('t2_smeta_import_boshla_v1', { p_kompaniya_id: KA, p_actor_id: K.smetachi, p_obyekt_id: 13, p_operation_id: op(), p_source_document_id: null });
const vr = await rpc('t2_smeta_versiya_yarat_v1', { p_kompaniya_id: KA, p_actor_id: K.smetachi, p_obyekt_id: 11, p_nom: 'Ekspertiza', p_tur: 'ekspertiza', p_manba_sana: null, p_manba_fayllar: [], p_izoh: null, p_operation_id: op() });
const ber = (kimga, sarlavha, muddat) => rpc('t2_topshiriq_ber_v1', { p_actor_id: K.pto, p_kompaniya_id: KA, p_operation_id: op(), p_tur: 'ish', p_ijrochi_kompaniya_id: KA, p_ijrochi_foydalanuvchi_id: kimga, p_aloqa_id: null, p_obyekt_id: 11,
  p_sarlavha: sarlavha, p_matn: null, p_muddat: muddat, p_manba: null, p_meta: null });
const t1 = await ber(K.smetachi, 'Fasad narxini yangilang', '2020-01-01'); await ber(K.prorab, 'Boshqa odamniki', null); await ber(null, 'Hech kimga', null);
nv = await navbat(K.smetachi);
assert.deepEqual([nv.yuklash.soni, nv.yuklash.royxat[0].obyekt_id, nv.yuklash.royxat[0].tur], [1, 13, 'oddiy']);
assert.deepEqual([nv.versiya.soni, nv.versiya.royxat[0].nom, nv.versiya.royxat[0].holat], [1, 'Ekspertiza', 'yuklanmoqda']);
assert.deepEqual(nv.topshiriq.royxat.map((x) => [x.sarlavha, x.kechikdi]), [['Fasad narxini yangilang', true]], 'faqat o\'ziga nomma-nom');
assert.ok(!/summa|"narx"/.test(JSON.stringify(nv)), 'pul qaytmaydi');
assert.equal((await rpc('t2_smeta_import_bekor_v1', { p_kompaniya_id: KA, p_actor_id: K.smetachi, p_sessiya_id: Number(s2.sessiya_id) })).ok, true);
assert.equal((await rpc('t2_smeta_versiya_bekor_v1', { p_kompaniya_id: KA, p_actor_id: K.smetachi, p_versiya_id: Number(vr.versiya_id ?? vr.id), p_sabab: 'sinov', p_operation_id: op() })).ok, true);
const otish = (holat, vv) => rpc('t2_topshiriq_otish_v1', { p_actor_id: K.smetachi, p_kompaniya_id: KA, p_operation_id: op(), p_topshiriq_id: Number(t1.id), p_kutilgan_versiya: vv, p_holat: holat, p_izoh: null, p_dalil_hujjat_idlar: null });
for (const [h, vv] of [['qabul_qilindi', 1], ['bajarilmoqda', 2], ['bajarildi', 3]]) assert.equal((await otish(h, vv)).ok, true, h);
assert.equal(await sinov(() => otish('tasdiqlandi', 4)), 'RUXSAT', 'o\'z ishini o\'zi tasdiqlay olmaydi');
nv = await navbat(K.smetachi); assert.deepEqual([nv.yuklash.soni, nv.versiya.soni, nv.topshiriq.soni], [0, 0, 0], 'bajarilgan ish navbatdan chiqadi');
ok('navbat: chala yuklash, chala versiya, o\'z topshirig\'i; bajarilgach chiqadi; topshiriqni o\'zi tasdiqlamaydi');

for (const r of ['kassir', 'geodezist', 'loyihachi']) assert.equal(await toifa(() => navbat(K[r])), 'RUXSAT', 'smeta.read yo\'q: ' + r);
assert.equal(await toifa(() => navbat(BEGONA)), 'RUXSAT', 'boshqa kompaniya'); assert.equal(await toifa(() => navbat(K.smetachi, KB)), 'RUXSAT');
assert.equal((await navbat(BEGONA, KB)).ozgarish.obyekt_soni, 0, 'boshqa kompaniya o\'z bo\'sh navbatini ko\'radi');
ok('navbat ruxsati: smeta.read; begona kompaniya ko\'rmaydi');

const pl = (await q(`explain select q.id from public.t2_qator q where q.kompaniya_id = 901 and q.versiya_holat = 'faol' and (q.change_type is not null or q.qoshimcha or q.zamena)`)).map((x) => Object.values(x)[0]).join('\n');
await db.exec('set enable_seqscan = off'); const pl2 = (await q(`explain select q.id from public.t2_qator q where q.kompaniya_id = 901 and q.versiya_holat = 'faol' and (q.change_type is not null or q.qoshimcha or q.zamena)`)).map((x) => Object.values(x)[0]).join('\n');
assert.match(pl + pl2, /t2_qator_ozgarish_komp_ix/, 'qisman indeks shartga mos'); await db.exec('set enable_seqscan = on');
ok('navbat butun t2_qator ni emas, qisman indeksni o\'qiydi');

await db.exec(fayl('.rollback.sql')); assert.deepEqual(await tana(), ESKI_T, 'rollback aynan');
await db.exec(fayl('.rollback.sql')); assert.equal(await sinov(() => narxla(K.smetachi)), 'RUXSAT');
ok('rollback: hamma funksiya aynan avvalgi holatda');
await db.exec(boglangan); await db.exec(fayl('.sql')); await db.exec(fayl('.acceptance.sql'));
assert.equal(await v(`select pg_get_functiondef(oid) from pg_proc where pronamespace = 'public'::regnamespace and proname = 't2_smeta_import_ruxsat'`), boglangan);
assert.equal(await sinov(() => yukla(K.smetachi, 12)), 'ha'); ok('BOG\'LANGAN holat: capability bilan allaqachon ochiq funksiyaga tegilmaydi');
console.log(`\nSMETACHI YO'LI: ${n}/${n} OK`);
