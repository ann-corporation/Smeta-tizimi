// 20270303210980_t2_oyna_fayl_v1 — subpudratchi prorabi oyna obyektning narxli faylini hech qaysi yo'ldan ochmaydi (sintetik pglite, HAMMA haqiqiy migratsiya; prodga TEGMAYDI).
//   PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/oyna-fayl-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, S, sql, one } = await ptoDunyo();
const M = '20270303210980_t2_oyna_fayl_v1', M9 = '20270303210900_t2_fayl_yollari_v1';
const fayl = (m, s) => readFileSync(migratsiya(m + s), 'utf8');
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const sha = (x) => String(x).padStart(64, '0');
const ins = async (t, o) => { const k = Object.keys(o); return Number((await one(`insert into public.${t}(${k.join(',')}) values (${k.map((_, i) => '$' + (i + 1)).join(',')}) returning id`, Object.values(o))).id); };
const A = Number(S.k), O = Number(S.o); // A - subpudratchi, O - o'z obyekti
await db.exec('set session_replication_role = replica'); // faqat sinov qatorlari
const komp = async (nom, kod) => Number((await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $2, true) returning id`, [nom, kod])).id);
const B = await komp('Bosh pudratchi', 'BPKO'), C = await komp('Oynasiz', 'OYSZ');
const odam = async (k, rol, x) => { const u = await ins('t2_foydalanuvchi', { login: `o_${x}_${rol}`, ism: `${x} ${rol}`, holat: 'faol' }); const az = await ins('t2_azolik', { foydalanuvchi_id: u, kompaniya_id: k, rol, holat: 'faol' }); return { u, az }; };
const U = {}; for (const r of ['boss', 'rahbar', 'pto', 'prorab', 'bosh_muhandis', 'smetachi', 'bugalter', 'usta']) U[r] = (await odam(A, r, 'a')).u;
const ochiqPr = await odam(A, 'prorab', 'ruxsatli'); await db.query(`insert into t2_azolik_ruxsat_qoshimcha(azolik_id, ruxsat, berilgan) values ($1, 'financial.read', true)`, [ochiqPr.az]);
const C_PR = (await odam(C, 'prorab', 'c')).u, EGA = U.boss, BPEGA = (await odam(B, 'boss', 'b')).u, BP_PR = (await odam(B, 'prorab', 'b')).u, BP_PTO = (await odam(B, 'pto', 'b')).u;
const OY = await ins('t2_obyekt', { nom: 'Oyna obyekt', kompaniya_id: A, loyiha_id: Number(S.loyiha), holat: 'faol' }), BO = await ins('t2_obyekt', { nom: 'Bosh obyekt', kompaniya_id: B, holat: 'faol' });
const aloqa = await ins('t2_tomon_aloqa', { taklif_kompaniya_id: B, qabul_kompaniya_id: A, taklif_rol: 'pudratchi', qabul_rol: 'subpudratchi', holat: 'faol', taklif_actor_id: BPEGA, operation_id: randomUUID() });
{ // imzolangan kelishuv: oyna obyekt shundan tug'iladi. Majburiy ustunlar bazadan olinadi, sinov sxema o'zgarishiga bog'lanmaydi.
  const bor = { kompaniya_id: B, sub_kompaniya_id: A, aloqa_id: aloqa, obyekt_id: BO, usul: 'birlik', holat: 'imzolangan', oyna_obyekt_id: OY, kim_actor: BPEGA, operation_id: randomUUID(), qqs_foiz: 12, sozlama: '{}' };
  await ins('t2_sub_qamrov', bor);
}
let sn = 0;
const hujjat = (tur, obyekt, k = A, kim = EGA, nom = `Sinov_${tur}.xlsx`) => { sn++; return ins('t2_document_registry', { kompaniya_id: k, obyekt_id: obyekt, document_type: tur, original_filename: nom, mime_type: 'application/x', size_bytes: 10, sha256: sha(sn), r2_key: `sinov/${sn}`, canonical_storage_status: 'stored', status: 'active', actor_id: kim, operation_id: randomUUID() }); };
const diskka = async (p) => { sn++; const f = await ins('t2_hm_fayl', { kompaniya_id: p.k ?? A, nom: p.nom, yaratdi_id: p.kim ?? EGA, manba_turi: p.tur ?? null, hujjat_kalit: p.kalit ?? null, papka_id: p.papka ?? null });
  const v = await ins('t2_hm_versiya', { fayl_id: f, raqam: 1, r2_kalit: `hm/oyna/${sn}`, bayt: 10, sha256: sha(sn), mime: 'application/x', holat: 'tayyor', yukladi_id: p.kim ?? EGA, registry_id: p.registry ?? null });
  await db.query('update t2_hm_fayl set joriy_versiya_id = $1 where id = $2', [v, f]); return f; };
const papka = async (kalit, ota = null) => ins('t2_fayl_papka', { kompaniya_id: A, nom: kalit.split('/').at(-1), ota_id: ota, tizim_kalit: kalit });

const NARXLI = ['f2', 'm29', 'ijro_paket', 'nakopitelniy', 'smeta', 'asl_smeta', 'f3', 'faktura', 'narx_dalil', 'sub_akt', 'shartnoma', 'subpudrat_shartnoma'], ISH = ['aosr', 'chizma', 'foto_dalil', 'ish_jurnali', 'kunlik_hisobot'];
const R = { oz: {}, oyna: {}, yoq: {} };
for (const t of [...NARXLI, ...ISH]) { R.oz[t] = await hujjat(t, O); R.oyna[t] = await hujjat(t, OY); R.yoq[t] = await hujjat(t, null); }
const prF2 = await hujjat('f2', OY, A, U.prorab), prOdd = await hujjat('hujjat', OY, A, U.prorab, 'eslatma.docx');
const pap = {}; for (const [k, o] of [['oz', O], ['oyna', OY]]) { const p = await papka(`loyiha:1/obyekt:${o}`); pap[k] = await papka(`loyiha:1/obyekt:${o}/tur:f2`, p); }
const DK = { oz: await diskka({ nom: 'F2_oz.xlsx', tur: 'f2', kalit: `f2:${O}:2026-10` }), oyna: await diskka({ nom: 'F2_oyna.xlsx', tur: 'f2', kalit: `f2:${OY}:2026-10` }),
  ozP: await diskka({ nom: 'P_oz.xlsx', tur: 'f2', papka: pap.oz }), oynaP: await diskka({ nom: 'P_oyna.xlsx', tur: 'f2', papka: pap.oyna }),
  oynaR: await diskka({ nom: 'R_oyna.xlsx', registry: R.oyna.f2 }), ozR: await diskka({ nom: 'R_oz.xlsx', registry: R.oz.f2 }),
  aosr: await diskka({ nom: 'AOSR_oyna.xlsx', tur: 'aosr', kalit: `aosr:${OY}:2026-10` }), qolda: await diskka({ nom: 'qolda_oyna.jpg' }) };
// Bosh pudratchi yuborgan hujjatlar (ulashilgan F-2 va chizma)
const kelgan = {}; for (const t of ['f2', 'chizma']) { kelgan[t] = await hujjat(t, BO, B, BPEGA); await ins('t2_tomon_taqdim', { aloqa_id: aloqa, taqdim_etuvchi_kompaniya_id: B, qabul_qiluvchi_kompaniya_id: A, resurs: 'hujjat', manba_jadval: 't2_document_registry', manba_id: kelgan[t], obyekt_id: BO, nom: 'Kelgan ' + t, holat: 'yuborilgan', taqdim_actor_id: BPEGA, operation_id: randomUUID(), snapshot: {}, snapshot_xesh: sha(1) }); }
await db.query(`insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, holat, berdi_actor_id) values ($1,$2,$3,'hujjat',array['korish'],$4,'faol',$5)`, [aloqa, B, A, BO, BPEGA]);
const oC = await ins('t2_obyekt', { nom: 'C obyekt', kompaniya_id: C, holat: 'faol' }); const cF2 = await hujjat('f2', oC, C, C_PR);
const BPH = {}; for (const t of [...NARXLI, ...ISH]) BPH[t] = [await hujjat(t, BO, B, BPEGA), await hujjat(t, null, B, BPEGA)];
const BPD = { f2: await diskka({ k: B, kim: BPEGA, nom: 'BP_f2.xlsx', tur: 'f2', kalit: `f2:${BO}:2026-10` }), aosr: await diskka({ k: B, kim: BPEGA, nom: 'BP_aosr.xlsx', tur: 'aosr', kalit: `aosr:${BO}:2026-10` }) };
await db.exec('set session_replication_role = origin');

const chaqir = async (nom, ...a) => { try { return (await one(`select public.${nom}(${a.map((_, i) => '$' + (i + 1)).join(',')}) r`, a)).r; } catch (e) { if (!/42501|PERMISSION_DENIED|faol a.zosi emas/.test(e.message + e.code)) throw e; return { ok: false }; } };
const kalit = (r) => !!(r?.ok === true && (r.r2_key || r.kalit));
const OL = ['t2_document_canonical_get_v1', 't2_tomon_hujjat_ol_v1', 't2_hujjat_aylanish_hujjat_ol_v1', 't2_chizma_fayl_ol_v1', 't2_nashr_hujjat_ol_v1', 't2_foto_dalil_hujjat_ol_v1'];
const ol = async (kim, id) => { for (const f of OL) if (kalit(await chaqir(f, kim, id))) return true; return false; };
const disk = async (kim, id) => kalit(await chaqir('t2_hm_yuklab_v1', kim, id, null));
/** Bir odamning hamma ko'rinishi: qaysi hujjat va fayl ochiladi, qaysi nom ro'yxat, qidiruv va hujjat markazida chiqadi. */
const kor = async (kim, k = A) => {
  const x = { hujjat: {}, disk: {} };
  for (const [j, m] of Object.entries(R)) x.hujjat[j] = (await Promise.all(Object.entries(m).map(async ([t, id]) => [t, await ol(kim, id)]))).filter(([, b]) => b).map(([t]) => t);
  for (const [nom, id] of Object.entries(DK)) x.disk[nom] = await disk(kim, id);
  x.kelgan = [await ol(kim, kelgan.f2), await ol(kim, kelgan.chizma)];
  const nomlar = async (r) => [...JSON.stringify(r).matchAll(/"((?:F2|P|R|AOSR|qolda)_\w+\.\w+)"/g)].map((m) => m[1]);
  x.royxat = [...new Set([...await nomlar(await chaqir('t2_hm_royxat_v1', kim, k, null, false)), ...await nomlar(await chaqir('t2_hm_royxat_v1', kim, k, pap.oyna, false)), ...await nomlar(await chaqir('t2_hm_royxat_v1', kim, k, pap.oz, false))])].sort();
  x.qidiruv = [...new Set(await nomlar(await chaqir('t2_hm_qidir_v1', kim, k, 'oyna', null)))].sort();
  return x;
};

const hammasi = [...NARXLI, ...ISH];
// Bosh pudratchining O'Z prorabi va PTO si: kompaniyasida oyna yo'q, hamma turdagi hujjati, ulashgani va Diskdagi fayli bor.
const bosh = async () => { const x = {}; for (const [r, u] of [['prorab', BP_PR], ['pto', BP_PTO]]) { x[r] = { ulashilgan: [await ol(u, kelgan.f2), await ol(u, kelgan.chizma)], obyektda: [], obyektsiz: [], disk: await disk(u, BPD.f2), aosr: await disk(u, BPD.aosr) };
  for (const t of hammasi) { if (await ol(u, BPH[t][0])) x[r].obyektda.push(t); if (await ol(u, BPH[t][1])) x[r].obyektsiz.push(t); } } return x; };
const oldin = {}; for (const [r, u] of Object.entries(U)) oldin[r] = await kor(u);
const ruxsatli0 = await kor(ochiqPr.u);
await db.exec(fayl(M, '.rollback.sql')); const eskiBosh = await bosh();
const teshik = await kor(U.prorab);
assert.deepEqual(teshik.hujjat.oyna, hammasi, 'migratsiyasiz prorab oyna obyektning HAMMA narxli hujjatini ochardi'); assert.equal(teshik.disk.oyna && teshik.disk.oynaP && teshik.disk.oynaR && teshik.kelgan[0], true);
const eskiR = {}; for (const [r, u] of Object.entries(U)) eskiR[r] = r === 'prorab' ? teshik : await kor(u);
const eskiRux = await kor(ochiqPr.u), eskiC = await ol(C_PR, cF2);
ok('teshik takrorlandi: migratsiyasiz subpudratchi prorabi oyna obyektning F-2, smeta, M-29 va shartnoma faylini hujjat eshigidan ham, Diskdan ham oladi');
await db.exec(fayl(M, '.sql')); await db.exec(fayl(M, '.sql')); for (const q of await sql(fayl(M, '.acceptance.sql'))) assert.equal(q.ok, true, q.nom);

const pr = await kor(U.prorab);
assert.deepEqual(pr, oldin.prorab, 'takror qo\'llash bir xil natija');
assert.deepEqual(pr.hujjat.oyna, ISH); assert.deepEqual(pr.hujjat.oz, hammasi, 'o\'z obyektida hech narsa yopilmagan'); assert.deepEqual(pr.hujjat.yoq, ISH, 'obyekti noma\'lum narxli hujjat yopiq');
assert.deepEqual(pr.disk, { oz: true, oyna: false, ozP: true, oynaP: false, oynaR: false, ozR: true, aosr: true, qolda: true });
assert.deepEqual(pr.kelgan, [false, true], 'bosh pudratchidan kelgan F-2 yopiq, chizma ochiq');
assert.deepEqual(pr.royxat.filter((x) => /^(F2|P|R)_oyna/.test(x)), [], 'ro\'yxatda nomi ham yo\'q'); assert.ok(pr.royxat.includes('F2_oz.xlsx') && pr.royxat.includes('qolda_oyna.jpg') && pr.royxat.includes('AOSR_oyna.xlsx'));
assert.deepEqual(pr.qidiruv.filter((x) => /^(F2|P|R)_/.test(x)), []);
assert.equal(await ol(U.prorab, prF2), false, 'o\'zi yuklagan bo\'lsa ham F-2 narxli'); assert.equal(await ol(U.prorab, prOdd), true, 'o\'zi yuklagan oddiy hujjat ochiq');
ok(`prorab: oyna obyektda ${NARXLI.length} narxli tur yopiq (hujjat eshigi, Disk, papka, ro'yxat, qidiruv, kelgan taqdim), ${ISH.length} ish hujjati va qo'lda qo'yilgan fayl ochiq, o'z obyekti o'zgarmagan`);

for (const r of Object.keys(U)) if (r !== 'prorab') assert.deepEqual(await kor(U[r]), eskiR[r], r + ' uchun hech narsa o\'zgarmagan');
assert.deepEqual(await kor(ochiqPr.u), eskiRux, 'rahbar financial.read bergan prorab'); assert.deepEqual(ruxsatli0, eskiRux); assert.deepEqual(eskiRux.hujjat.oyna, hammasi);
assert.equal(eskiC, true); assert.equal(await ol(C_PR, cF2), true, 'oyna obyekti yo\'q kompaniya prorabi'); assert.equal(await ol(BP_PR, kelgan.f2), true, 'bosh pudratchi prorabi o\'z obyektida');
const yangiBosh = await bosh(); assert.deepEqual(yangiBosh, eskiBosh, 'bosh pudratchining prorabi va PTO si hech narsa yo\'qotmadi');
for (const r of ['prorab', 'pto']) { assert.deepEqual(yangiBosh[r].ulashilgan, [true, true]); assert.deepEqual([yangiBosh[r].disk, yangiBosh[r].aosr], [true, true], r); for (const t of ['f2', 'm29', 'smeta', 'shartnoma', 'aosr', 'chizma']) assert.ok(yangiBosh[r].obyektda.includes(t) && yangiBosh[r].obyektsiz.includes(t), `${r} ${t}`); }
ok(`bosh pudratchining o'z prorabi (${yangiBosh.prorab.obyektda.length} tur) va PTO si (${yangiBosh.pto.obyektda.length} tur): F-2, smeta, M-29, shartnoma va Diskdagi fayl avvalgidek ochiq`);
ok('boss, rahbar, PTO, bosh muhandis, smetachi, buxgalter, usta, ruxsat berilgan prorab, oynasiz kompaniya va bosh pudratchi prorabi: aynan avvalgidek');

// Orqaga: 210900 ning o'z rollback i ham shu qo'shimchadan keyin buzilmaydi; tartib teskari.
const tarif = async () => JSON.stringify(await sql(`select proname, md5(replace(prosrc, E'\\r', '')) m from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '^_t2_(hm|hujjat)_' order by 1, 2`));
const keyin = await tarif(); await db.exec(fayl(M, '.rollback.sql')); const asl = await tarif(); assert.notEqual(asl, keyin); assert.deepEqual(await kor(U.prorab), teshik);
await db.exec(fayl(M9, '.sql')); assert.equal(await tarif(), asl, 'rollback asl ta\'riflarni aynan qaytaradi'); await db.exec(fayl(M, '.sql')); assert.equal(await tarif(), keyin);
ok('rollback ta\'riflarni aynan qaytaradi, qayta qo\'llanadi');
console.log(`OK oyna-fayl: ${n} guruh`);
