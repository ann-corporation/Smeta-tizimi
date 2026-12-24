// 20270220220000: tasdiqlanmagan F-2 dan Forma 3 QORALAMASI. Yakuniy yo'llar (holat, ESF, topshiriq) bazada yopiq. Sintetik, prodga ulanmaydi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/forma3-tasdiqlanmagan-f2-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { migratsiya, ptoDunyo } from './lib/pto-oylik.mjs';

const nom = '20270220220000_t2_forma3_tasdiqlanmagan_f2_v1';
const { db, S, sql, one, rpc, ok, op, f3 } = await ptoDunyo();
const yurgiz = async (q = '') => db.exec(await readFile(migratsiya(`${nom}${q}.sql`), 'utf8'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const rad = async (s, p, m) => { await assert.rejects(db.query(s, p), /FORMA3_F2_TASDIQLANMAGAN/, m); n++; };

await yurgiz('.acceptance'); await yurgiz(); await yurgiz('.acceptance'); n++;

// Dekabr F-2 si: PTO tuzgan, hali hech kim tasdiqlamagan (5 m2 x 1 000)
await ok('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-12-05', p_qatorlar: { j: [{ qator_id: S.ish, hajm: 5 }] }, p_actor_id: S.u.prorab, p_operation_id: op(), p_izoh: null, p_raqam: null, p_actor_label: null });
const yangi = (await ok('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-12-01', p_qatorlar: { j: [{ qator_id: S.ish, certified_quantity: 5, certified_unit_price: 1000, certified_amount: 5000 }] }, p_actor_id: S.u.pto, p_raqam: 'F2-12', p_operation_id: op(), p_manba: 'sinov' })).akt_id;
const tasdiqSurat = async () => JSON.stringify([await sql('select id, holat, hujjat_jami::text from t2_akt where id = $1', [S.f2]), await sql('select id, certified_amount::text, summa::text from t2_akt_qator where akt_id = $1 order by id', [S.f2])]);
const oldin = await tasdiqSurat();
const otkaz = async (to, kim) => ok('t2_akt_lifecycle_transition_v1', { p_kompaniya_id: S.k, p_akt_id: yangi, p_to_status: to, p_actor_id: S.u[kim], p_expected_version: (await one('select versiya from t2_akt where id = $1', [yangi])).versiya, p_operation_id: op(), p_reason: null });

// 1) PTO qoralama yaratadi: ikkala F-2 dan (biri tasdiqlangan, biri yo'q)
const x = await f3('pto', { p_davr_oxiri: '2026-12-31', p_akt_ids: [S.f2, yangi] });
eq([x.ok, JSON.stringify(x.ogohlantirishlar ?? []).includes('F2_TASDIQLANMAGAN')], [true, true], 'yaratildi, ogohlantirdi');
eq(Number(x.bajarilgan_f2_summa), 12000, 'saqlanadigan jami faqat tasdiqlangandan');
const id = x.forma3_id;
eq((await one('select holat from t2_forma3 where id = $1', [id])).holat, 'qoralama', 'faqat qoralama');
const royxat = async (rol) => rpc('t2_forma3_shartnoma_royxat_v2', { p_shartnoma_id: S.sh, p_actor_id: S.u[rol] });
const qator = async () => (await royxat('pto')).forma3lar.find((q) => Number(q.id) === Number(id));
eq((await qator()).tasdiqlanmagan.map((a) => [Number(a.akt_id), a.raqam, a.obyekt_nom]), [[Number(yangi), 'F2-12', 'Sinov obyekt']], 'PTO ro\'yxatda qaysi F-2 tasdiqlanmaganini ko\'radi');
eq((await royxat('prorab')).code, 'ESF_DENIED', 'ro\'yxat boshqa rollarga avvalgidek yopiq');

// 2) Yakuniy yo'llar bazada yopiq: RPC ham, to'g'ridan-to'g'ri yozuv ham
const esf = (rol, h, t = null) => rpc('t2_forma3_esf_holat_v1', { p_actor_id: S.u[rol], p_forma3_id: id, p_holat: h, p_tashqi_id: t });
for (const h of ['tayyor', 'yuborildi', 'qabul']) eq((await esf('bugalter', h, 'X-1')).code, 'FORMA3_F2_TASDIQLANMAGAN', `ESF ${h} yopiq`);
eq((await esf('pto', 'tayyor')).code, 'ESF_DENIED', 'PTO ga ESF baribir yopiq');
for (const h of ['tayyor', 'imzolangan']) await rad('update t2_forma3 set holat = $2 where id = $1', [id, h], `holat ${h} yopiq`);
await rad(`update t2_forma3 set esf_holat = 'yuborildi' where id = $1`, [id], 'ESF holati yopiq');
await rad(`update t2_forma3 set esf_tashqi_id = 'X-1' where id = $1`, [id], 'ESF raqami yopiq');
await rad(`update t2_forma3 set manba = 'sotuv' where id = $1`, [id], 'manbani almashtirib aylanib o\'tib bo\'lmaydi');
const topshir = (matn) => rpc('t2_topshiriq_ber_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_operation_id: op(), p_tur: 'tekshiruv', p_ijrochi_kompaniya_id: S.k, p_ijrochi_foydalanuvchi_id: S.u.bugalter,
  p_aloqa_id: null, p_obyekt_id: S.o, p_sarlavha: 'Forma 3 ni tekshiring', p_matn: matn, p_muddat: null, p_manba: null, p_meta: null });
const havola = `Sinov\n/admin/nakopitelniy?f3=shartnoma&shartnoma=${S.sh}&davr=2026-12&forma3=${id}`;
eq(String((await topshir(havola)).rad).includes('FORMA3_F2_TASDIQLANMAGAN'), true, 'buxgalterga topshirib bo\'lmaydi');
eq((await topshir('Oddiy topshiriq')).ok, true, 'boshqa topshiriqlar ishlayveradi');
eq((await one('select holat, esf_holat, esf_tashqi_id from t2_forma3 where id = $1', [id])), { holat: 'qoralama', esf_holat: null, esf_tashqi_id: null }, 'rad etilgan urinishlar iz qoldirmadi');

// 3) Jami ochilganda yangidan hisoblanadi, saqlanmaydi. Yadro haqiqiy, lekin sintetik smetada 0 qaytaradi (QURUVCHI_YOLI_SINOV Q-S1): shuning uchun
//    summa emas, «mavjud yadro natijasi bilan bir xil» ekani tekshiriladi.
const dast = (rol = 'pto') => rpc('t2_forma3_dastlabki_v1', { p_forma3_id: id, p_actor_id: S.u[rol] });
const son = (a) => a.map(Number);
const d1 = await dast();
eq([d1.ok, d1.saqlanmaydi, son(d1.rasmiy.akt_ids), son(d1.dastlabki.qoralama_akt_ids)], [true, true, [Number(S.f2)], [Number(yangi)]], 'PTO rasmiy va dastlabki jamini alohida ko\'radi');
eq((await dast('kuzatuvchi')).code, 'FORMA3_DENIED', 'dastlabki jami kuzatuvchiga yopiq');
const yadro = async (idlar) => (await one(`select public._t2_summa_paket_jam_v1(jsonb_agg(s.paket)) v from public._t2_summa_paket_v1($1::bigint[], 'aktlar', $2::bigint[]) s`, [[S.o], idlar])).v;
eq(d1.dastlabki.yadro, await yadro([S.f2, yangi]), 'dastlabki jami = mavjud yadro natijasi, boshqa hisob yo\'q');

// 4) «Bitta F-2 bitta Forma 3 da» joyida
eq((await f3('pto', { p_raqam: 'F3-12', p_davr_oxiri: '2026-12-31', p_akt_ids: [yangi] })).code, 'FORMA3_AKT_BAND', 'F-2 ikkinchi Forma 3 ga kirmaydi');

// 5) F-2 tasdiqlangach hammasi ochiladi, qoralama o'zi yangilanadi
await otkaz('submitted', 'pto'); await otkaz('checked', 'boss');
eq((await esf('bugalter', 'tayyor')).code, 'FORMA3_F2_TASDIQLANMAGAN', 'tekshirilgan, lekin tasdiqlanmagan F-2 ham yopadi');
await otkaz('approved', 'boss');
const q = await qator();
eq([q.tasdiqlanmagan, q.f2_eskirgan], [[], false], 'tasdiqlangach belgi yo\'qoladi, saqlangan jami eskirib qolmaydi');
const d2 = await dast();
eq([son(d2.rasmiy.akt_ids), d2.dastlabki.qoralama_soni, d2.dastlabki.yadro], [[Number(S.f2), Number(yangi)], 0, d2.rasmiy.yadro], 'rasmiy va dastlabki endi bir xil');
eq((await topshir(havola)).ok, true, 'endi topshiriladi');
eq((await esf('bugalter', 'yuborildi', 'X-1')).ok, true, 'endi ESF yoziladi');

// 6) ESF li Forma 3 ga keyin tasdiqlanmagan F-2 ulab bo'lmaydi
const yot = (await one(`insert into t2_akt(kompaniya_id, obyekt_id, tur, holat, oy, raqam) values ($1, $2, 'f2', 'qoralama', '2027-01-01', 'F2-13') returning id`, [S.k, S.o])).id;
await rad('insert into t2_forma3_akt(forma3_id, akt_id) values ($1, $2)', [id, yot], 'ESF li Forma 3 ga tasdiqlanmagan F-2 qo\'shilmaydi');
// 7) Sverkadagi sotuv yozuvi F-2 dan yig'ilmaydi: unga tegilmaydi
const sotuv = (await one(`insert into t2_forma3(kompaniya_id, loyiha_id, shartnoma_id, raqam, davr_boshi, davr_oxiri, holat, manba, sotuv_sana, sotuv_summa, nds_foiz) values ($1, $2, $3, 'S-1', '2027-01-01', '2027-01-31', 'qoralama', 'sotuv', '2027-01-31', 1000, 12) returning id`, [S.k, S.loyiha, S.sh])).id;
await sql('insert into t2_forma3_akt(forma3_id, akt_id) values ($1, $2)', [sotuv, yot]);
await sql(`update t2_forma3 set holat = 'tayyor' where id = $1`, [sotuv]); n++;
eq(await tasdiqSurat(), oldin, 'tasdiqlangan F-2 summasi va qatorlari o\'zgarmadi');

await yurgiz('.rollback');
eq([(await dast()).code, (await royxat('pto')).code, 'tasdiqlanmagan' in (await royxat('bugalter')).forma3lar[0]], ['FORMA3_DENIED', 'ESF_DENIED', false], 'rollback ishlaydi');
eq(await sql(`select proname from pg_proc where proname in ('t2_forma3_tasdiqlanmagan_trg', 't2_forma3_akt_tasdiqlanmagan_trg', '_t2_forma3_tasdiqlanmagan_v1', 't2_topshiriq_forma3_trg')`), [], 'rollback qoldiq qoldirmaydi');
eq((await one(`select pg_get_functiondef('public.t2_forma3_esf_holat_v1(bigint,bigint,text,text)'::regprocedure) d`)).d.includes('TASDIQLANMAGAN'), false, 'ESF funksiyasi asliga qaytdi');
await yurgiz(); await yurgiz('.acceptance'); n++;
console.log(`Forma 3 tasdiqlanmagan F-2: ${n} tekshiruv o'tdi`);
