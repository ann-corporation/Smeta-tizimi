// Local synthetic-only test: bitta oy boshidan oxirigacha yopiladi va obyekt tannarxi buxgalteriya jurnali bilan tiyinigacha solishtiriladi
// (20270304110300_t2_bux_oy_solishtir_v1). Real ma'lumot yo'q, prodga ulanmaydi. HAMMA haqiqiy migratsiya (lib/pto-oylik.mjs).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/oy-yopilishi-pglite.mjs
// Zanjir: tabel va naryad -> oylik -> ushlanma -> obyektga taqsimot -> material (kirim, M-29) -> ijara akti -> subpudrat akti -> F-3 daromadi -> jurnal -> tekshiruv -> yopish.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, S, sql, one, rpc, ok: chaqir, op } = await ptoDunyo();
let soni = 0; const ok = (m) => { soni++; console.log('ok', m); };
const NOM = '20270304110300_t2_bux_oy_solishtir_v1';
const fayl = (q) => readFile(migratsiya(`${NOM}${q}.sql`), 'utf8');
await db.exec(await fayl('')); await db.exec(await fayl('.acceptance')); ok('migratsiya qayta qo‘llanadi, acceptance o‘tadi');
// Prodda bor, repoda yo'q indeks (quruvchi-yoli-pglite.mjs dagi bilan bir xil)
await db.exec('create unique index if not exists t2_xarajat_operation_id_uniq on public.t2_xarajat (operation_id) where operation_id is not null');

const bux = S.u.bugalter, B = { p_actor_id: bux, p_kompaniya_id: S.k }, D = { p_actor_id: S.u.boss, p_kompaniya_id: S.k };
const OY = '2026-11-01', tiyin = (x) => Math.round(Number(x) * 100);
/** Har chaqiruvda: har obyektda sabablar yig'indisi = jurnal - tannarx, tiyinigacha. */
const solishtir = async (oy = OY) => {
  const v = await rpc('t2_bux_oy_solishtir_v1', { p_kompaniya_id: S.k, p_actor_id: bux, p_oy: oy });
  assert.equal(v.ok, true, JSON.stringify(v));
  for (const o of v.obyektlar) {
    assert.equal(tiyin(o.jurnal) - tiyin(o.tannarx), tiyin(o.farq), o.nom);
    assert.equal(o.sabablar.reduce((s, x) => s + tiyin(x.summa), 0), tiyin(o.farq), `${o.nom}: ${JSON.stringify(o.sabablar)}`);
  }
  return { ...v, ob: (id) => v.obyektlar.find((o) => (id == null ? o.obyekt_id == null : Number(o.obyekt_id) === Number(id))), band: (k) => v.bandlar.find((b) => b.kod === k), sabab: (id, k) => { const o = v.obyektlar.find((x) => (id == null ? x.obyekt_id == null : Number(x.obyekt_id) === Number(id))); const s = o?.sabablar.find((x) => x.kod === k); return s ? Number(s.summa) : null; } };
};
const jurnal = (o) => one(`select coalesce(sum(case when dt_kod = '2010' then summa else -summa end), 0)::numeric as s from t2_bux_provodka where kompaniya_id = $1 and obyekt_id is not distinct from $2 and (dt_kod = '2010' or kt_kod = '2010') and manba_tur <> 'tannarx' and sana between '2026-11-01' and '2026-11-30'`, [S.k, o]).then((r) => Number(r.s));
const tannarx = async (o) => { const v = await rpc('t2_pul_tannarx_v1', { p_kompaniya_id: S.k, p_actor_id: bux }); const x = v.obyektlar.find((y) => Number(y.obyekt_id) === Number(o))?.oylar.find((y) => y.oy === '2026-11'); return Number(x?.material ?? 0) + Number(x?.boshqa ?? 0); };
const sync = () => chaqir('t2_bux_avto_provodka_v1', { ...B, p_dry: false, p_operation_id: op() });

// ── 1. Tabel, naryad, oylik, ushlanma ──
const o2 = (await chaqir('t2_obyekt_yarat_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_loyiha_id: S.loyiha, p_nom: 'Ikkinchi obyekt', p_operation_id: op() })).obyekt_id;
await chaqir('t2_bux_boshlash_v1', { ...B, p_operation_id: op() });
await sql(`insert into t2_hr_sozlama(kompaniya_id, ndfl_foiz, inps_foiz) values ($1, 12, 1) on conflict (kompaniya_id) do update set ndfl_foiz = 12, inps_foiz = 1`, [S.k]); // sinov foizlari
const kadr = async (ism, baza, uid = null) => (await chaqir('t2_hr_xodim_saqla_v1', { ...D, p_kadr_id: null, p_profil: { j: { ism, lavozim: 'xodim', baza_turi: 'oylik', baza_summa: baza, qabul_sana: '2026-01-01', foydalanuvchi_id: uid } }, p_pii: null, p_obyektlar: null, p_kutilgan_versiya: null, p_operation_id: op() })).kadr_id;
const k1 = await kadr('Sinov muhandis', 5000000), k2 = await kadr('Sinov usta', 4000000, S.u.prorab), k3 = await kadr('Sinov omborchi', 3000000);
const ish = (await sql(`select extract(day from sana)::int as d from _t2_hr_kunlar_v1($1, $2) where tur5 = 'ish'`, [S.k, OY])).map((x) => x.d);
await chaqir('t2_hr_tabel_saqla_v1', { ...D, p_oy: '2026-11', p_qatorlar: { j: [k1, k2, k3].map((k) => ({ kadr_id: k, kunlar: Object.fromEntries(ish.map((d) => [String(d), 'K'])), holat: 'tasdiqlangan' })) }, p_operation_id: op() });
let v = await solishtir();
assert.equal(v.band('OYLIK_HISOBLANMAGAN').soni, 3); assert.equal(v.jurnal_bor, false);
const eski = await rpc('t2_bux_davr_tekshir_v1', { p_kompaniya_id: S.k, p_actor_id: bux, p_oy: OY });
assert.equal(eski.bandlar.find((b) => b.kod === 'OYLIK_TASDIQSIZ').soni, 0); // eski tekshiruv buni «toza» derdi
ok('tabeli bor, oyligi hisoblanmagan xodim ko‘rinadi (eski tekshiruv ko‘rmasdi)');

const N = (amal, id, ver, yuk) => chaqir('t2_naryad_yoz_v1', { ...D, p_operation_id: op(), p_amal: amal, p_naryad_id: id, p_kutilgan_versiya: ver, p_yuk: { j: yuk } });
let n = await N('yarat', null, null, { obyekt_id: S.o, usta_nom: 'Sinov usta', usta_foydalanuvchi_id: S.u.prorab, davr_dan: '2026-11-10', davr_gacha: '2026-11-13', qatorlar: [{ qator_id: S.ish, hajm: 12, usta_narx: 100000, fakt_boshida: 0 }] });
const nid = n.id, nq = (await one('select id from t2_naryad_qator where naryad_id = $1', [nid])).id;
n = await N('bajarildi', nid, n.versiya, { qatorlar: [{ id: nq, bajarilgan_hajm: 12 }] }); n = await N('qabul', nid, n.versiya, { qatorlar: [{ id: nq, qabul_hajm: 12, fakt_hozir: 12 }] });
v = await solishtir(); assert.equal(v.band('NARYAD_HISOBSIZ').soni, 1); assert.equal(v.band('NARYAD_BOSHQA_OY').soni, 0);
n = await N('hisobla', nid, n.versiya, {}); assert.equal(Number(n.xarajat_summa), 1200000);
// Naryad xarajati bugungi sana bilan yoziladi: ish noyabrda, puli hisoblangan oyda. Boshqa oy uchun sinov sanasini aniq qo'yamiz.
await sql(`update t2_xarajat set sana = '2026-12-05' where id = $1`, [n.xarajat_id]);
v = await solishtir(); assert.equal(v.band('NARYAD_HISOBSIZ').soni, 0); assert.equal(v.band('NARYAD_BOSHQA_OY').soni, 1); assert.equal(Number(v.band('NARYAD_BOSHQA_OY').summa), 1200000);
await sql(`update t2_xarajat set sana = '2026-11-28' where id = $1`, [n.xarajat_id]);
v = await solishtir(); assert.equal(v.band('NARYAD_BOSHQA_OY').soni, 0);
ok('hisoblanmagan va boshqa oyga yozilgan naryad alohida ko‘rinadi');

await chaqir('t2_hr_oylik_hisobla_v1', { ...D, p_oy: '2026-11', p_amal: 'hisobla', p_kadr_ids: null, p_operation_id: op() });
await chaqir('t2_hr_oylik_hisobla_v1', { ...D, p_oy: '2026-11', p_amal: 'tasdiqla', p_kadr_ids: { j: [k1, k2, k3] }, p_operation_id: op() });
const oylik = Object.fromEntries((await sql('select kadr_id, hisoblangan, ndfl, inps, sof from t2_hr_oylik where kompaniya_id = $1', [S.k])).map((x) => [x.kadr_id, x]));
for (const k of [k1, k2, k3]) assert.equal(tiyin(oylik[k].hisoblangan) - tiyin(oylik[k].ndfl) - tiyin(oylik[k].inps), tiyin(oylik[k].sof));
const ustaOylik = Number(oylik[k2].hisoblangan); // naryadning 4 kuni bazadan chiqarilgan
assert.equal(tiyin(ustaOylik), Math.round(400000000 * (ish.length - 4) / ish.length));
await chaqir('t2_bux_taqsim_saqla_v1', { ...B, p_kadr_id: k1, p_qatorlar: { j: [{ obyekt_id: S.o, ulush: 60 }, { obyekt_id: o2, ulush: 40 }] }, p_operation_id: op() });
await chaqir('t2_bux_taqsim_saqla_v1', { ...B, p_kadr_id: k2, p_qatorlar: { j: [{ obyekt_id: S.o, ulush: 100 }] }, p_operation_id: op() });
ok('tabel, naryad, oylik va ushlanma: qo‘lga tegadigan summa tiyinigacha yopiladi');

// ── 2. Material: narxli va narxi keyin kiritilgan kirim, M-29 ──
const shYet = (await chaqir('t2_shartnoma_saqla_v2', { ...D, p_id: null, p_kutilgan_versiya: null, p_malumot: { j: { raqam: 'YET-1', nom: 'Yetkazuvchi', loyiha_id: S.loyiha, asosiy: false, turi: 'yetkazib berish' } },
  p_tomonlar: { j: [{ rol: 'pudratchi', nom: 'Sinov Yetkazuvchi', inn: '222222222' }] }, p_obyektlar: { j: [S.o] }, p_operation_id: op() })).id;
const kirim = async (nomi, m, narx, sana) => {
  const h = (await one(`insert into t2_sklad_harakat(kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, narx, holat, manba) values ($1, $2, 'prixod', 'mat', $3, $4, 'm3', $5, $6, 'faol', 'sinov') returning id`, [S.k, S.o, sana, nomi, m, narx])).id;
  await sql(`insert into t2_sklad_qoldiq(kompaniya_id, obyekt_id, turi, nomi, birligi, qoldiq, versiya, oxirgi_harakat) values ($1, $2, 'mat', $3, 'm3', $4, 1, now())`, [S.k, S.o, nomi, m]);
  if (narx) await sql(`insert into t2_qarz_asos(kompaniya_id, shartnoma_id, tur, sana, nomi, summa, sklad_harakat_id, operation_id) values ($1, $2, 'yetkazib_berish', $3, $4, round($5::numeric * $6::numeric * 1.12, 2), $7, $8)`, [S.k, shYet, sana, nomi, m, narx, h, op()]);
  return h;
};
await kirim('Taxta', 10, 200333.33, '2026-11-05'); const kech = await kirim('Mix', 10, null, '2026-11-06');
v = await solishtir(); assert.equal(v.ob(S.o).narxsiz_soni, 1);
await chaqir('t2_haqiqiy_narx_yoz_v1', { ...D, p_operation_id: op(), p_manba: { j: { kelib: 'keyin' } }, p_qatorlar: { j: [{ harakat_id: kech, narx: '15000', nds_holati: 'nds_siz', moslik: 'aniq' }] } });
const tq = (await one(`select id from t2_qator where ota_id = $1 and nom = 'Taxta'`, [S.ish])).id;
await chaqir('t2_m29_bajar_v2', { ...D, p_actor_id: S.u.prorab, p_obyekt_id: S.o, p_davr: '2026-11', p_qatorlar: { j: [['Taxta', 6], ['Mix', 3]].map(([nomi, miqdor]) => ({ nomi, birligi: 'm3', miqdor, qatorlar: [{ qator_id: tq, miqdor }] })) }, p_operation_id: op() });
v = await solishtir(); assert.equal(v.ob(S.o).narxsiz_soni, 0); assert.deepEqual(v.band('M29_NARX_KECH').misol, ['Mix']);
ok('narxi keyin kiritilgan material: tannarxda bor, M-29 jurnalida yo‘q, bu aytiladi');

// ── 3. Mashina ijarasi va subpudrat ──
const egasi = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Texnika Egasi', 'Texnika Egasi', 'TEXN', true) returning id`)).id;
const al = (await one(`insert into t2_tomon_aloqa(taklif_kompaniya_id, taklif_rol, qabul_kompaniya_id, qabul_rol, holat, taklif_actor_id) values ($1, 'bosh_pudratchi', $2, 'texnika_ijarachi', 'faol', $3) returning id`, [S.k, egasi, S.u.boss])).id;
const ij = (await one(`insert into t2_texnika_ijara(kompaniya_id, egasi_kompaniya_id, aloqa_id, obyekt_id, mashina_nom, davlat_raqami, tarif_birlik, narx, boshlanish, kim_actor) values ($1, $2, $3, $4, 'Ekskavator sinov', '85E333EE', 'soat', 250000, $5, $6) returning id`, [S.k, egasi, al, S.o, OY, S.u.pto])).id;
const akt = (await one(`insert into t2_texnika_ijara_akt(ijara_id, oy, soat_jami, kunlar, miqdor, tarif_birlik, narx, summa, qqs_foiz, holat, kim_actor) values ($1, $2, 8, 1, 8, 'soat', 250000, 2000000, 12, 'qabul', $3) returning id`, [ij, OY, S.u.pto])).id;
v = await solishtir(); assert.equal(v.band('MASHINA_YOZILMAGAN').soni, 1); assert.equal(Number(v.band('MASHINA_YOZILMAGAN').summa), 2000000);
await chaqir('t2_tr_mashina_xarajat_v1', { p_kompaniya_id: S.k, p_actor_id: bux, p_operation_id: op(), p_data: { j: { tur: 'ijara', id: akt } } });
v = await solishtir(); assert.equal(v.band('MASHINA_YOZILMAGAN').soni, 0);
ok('yozilmagan ijara akti ko‘rinadi, yozilgach yo‘qoladi');

const subK = (await chaqir('t2_kompaniya_yarat_v1', { p_actor_id: S.super, p_nom: 'Sinov Sub', p_inn: '300000002', p_telefon: null, p_operation_id: op() })).kompaniya_id;
const subB = (await chaqir('t2_azolik_qosh_v1', { p_actor_id: S.super, p_kompaniya_id: subK, p_login: 'sinov_sub', p_rol: 'boss', p_email: null, p_ism: 'Sub', p_operation_id: op() })).foydalanuvchi_id;
const aloqa = (await chaqir('t2_tomon_taklif_v1', { ...D, p_qabul_kompaniya_id: subK, p_qabul_inn: '300000002', p_qabul_nom: null, p_taklif_rol: 'pudratchi', p_qabul_rol: 'subpudratchi', p_turi: 'shartnoma', p_nom: 'sub', p_izoh: null, p_kod_xesh: null, p_operation_id: op() })).id;
await chaqir('t2_tomon_javob_v1', { p_actor_id: subB, p_kompaniya_id: subK, p_aloqa_id: aloqa, p_qaror: 'qabul', p_izoh: null });
const bolim = (await one('select ota_id from t2_qator where id = $1', [S.ish])).ota_id;
const subAkt = async (nom, narx, shartnoma) => {
  const q = (await chaqir('t2_ish_abc_saqla_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_command: 'additional', p_ota_qator_id: bolim, p_almashtirilayotgan_qator_id: null, p_ish: { j: { nom, birlik: 'm2', hajm: 20, kod: nom } },
    p_resurslar: { j: [{ nom: 'Qorishma', birlik: 'm3', norma: 0.1, kat: 'МАТ', narx: 100 }] }, p_fakt_hajm: null, p_sana: null, p_sabab: 'sinov', p_operation_id: op(), p_kutilgan_versiya: (await one('select versiya from t2_qator where id = $1', [bolim])).versiya })).qator_id;
  await chaqir('t2_sub_topshir_v1', { ...D, p_aloqa_id: aloqa, p_obyekt_id: S.o, p_qatorlar: { j: [{ qator_id: q, hajm: 5, narx }] }, p_bolim_id: null, p_shartnoma_id: shartnoma });
  const t = (await one('select max(id) id from t2_sub_topshiriq')).id;
  const a = await chaqir('t2_sub_akt_yoz_v1', { p_actor_id: subB, p_kompaniya_id: subK, p_aloqa_id: aloqa, p_obyekt_id: S.o, p_oy: OY, p_qatorlar: { j: [{ topshiriq_id: t, hajm: 5 }] }, p_akt_id: null, p_raqam: nom, p_izoh: null, p_operation_id: op() });
  const y = await chaqir('t2_sub_akt_yubor_v1', { p_actor_id: subB, p_kompaniya_id: subK, p_sub_akt_id: a.akt_id ?? a.id, p_izoh: null, p_operation_id: op() });
  assert.equal((await solishtir()).band('SUB_AKT_KUTMOQDA').soni, 1);
  await chaqir('t2_sub_akt_qaror_v1', { ...D, p_taqdim_id: y.taqdim_id ?? y.id, p_qaror: 'qabul', p_izoh: null });
};
await subAkt('SUB-1', 90000.01, shYet);        // shartnomali: jurnalga qarz orqali
await subAkt('SUB-2', 50000, null);            // shartnomasiz: jurnalga ham, qarzga ham tushmaydi
assert.equal((await solishtir()).band('SUB_AKT_KUTMOQDA').soni, 0);
await chaqir('t2_sverka_yozuv_v1', { ...B, p_shartnoma_id: S.sh, p_tur: 'f3_sotuv', p_malumot: { j: { sotuv_sana: '2026-11-30', sotuv_summa: 13440, holat: 'tayyor', raqam: 'F3-S', obyekt_id: S.o } }, p_yozuv_id: null, p_kutilgan_versiya: null, p_operation_id: op() });
ok('subpudrat akti: qaror kutayotgani ko‘rinadi, qabul qilinadi; F-3 daromadi yoziladi');

// ── 4. Jurnalga yozishdan oldin va keyin: farqning har tiyini nomlangan ──
v = await solishtir(); assert.equal(v.sabab(S.o, 'YOZILMAGAN'), -2000000); assert.equal(v.ob(S.o).jurnal, 0);
await sync(); v = await solishtir();
assert.equal(tiyin(v.ob(S.o).jurnal), tiyin(await jurnal(S.o))); assert.equal(tiyin(v.ob(S.o).tannarx), tiyin(await tannarx(S.o)));
assert.equal(tiyin(v.ob(o2).jurnal), tiyin(await jurnal(o2))); assert.equal(v.ob(o2).tannarx, 0); assert.equal(tiyin(v.ob(null).jurnal), tiyin(await jurnal(null)));
const kut = { OYLIK: 3000000 + ustaOylik, NARYAD_OYLIKDA: -1200000, MATERIAL: 1201999.98 - 2003333.3 - 150000, QOIDASIZ: -250000 };
for (const [k, s] of Object.entries(kut)) assert.equal(tiyin(v.sabab(S.o, k)), tiyin(s), k);
assert.deepEqual(v.ob(S.o).sabablar.map((x) => x.kod).sort(), Object.keys(kut).sort()); // shartnomali subpudrat akti va mashina ikki tomonda bir xil: sabab yo'q
assert.equal(v.sabab(o2, 'OYLIK'), 2000000); assert.equal(v.sabab(null, 'OYLIK'), 3000000);
assert.deepEqual(v.ob(S.o).sabablar.find((x) => x.kod === 'QOIDASIZ').misol, ['sub_akt:2']);
ok('tannarx va jurnal farqi to‘rt sababga tiyinigacha bo‘linadi, nomsiz qoldiq yo‘q');

// ── 5. Uzilishlar bandlari, eski tekshiruv ularni ko'rsatmaydi ──
assert.deepEqual([v.band('OYLIK_OBYEKTSIZ').soni, Number(v.band('OYLIK_OBYEKTSIZ').summa), v.band('OYLIK_OBYEKTSIZ').misol], [1, 3000000, ['Sinov omborchi']]);
assert.deepEqual([v.band('NARYAD_OYLIKDA').soni, Number(v.band('NARYAD_OYLIKDA').summa)], [1, 1200000]);
assert.deepEqual([v.band('XARAJAT_QOIDASIZ').soni, Number(v.band('XARAJAT_QOIDASIZ').summa), v.band('XARAJAT_QOIDASIZ').misol], [1, 250000, ['sub_akt:2']]);
const e2 = await rpc('t2_bux_davr_tekshir_v1', { p_kompaniya_id: S.k, p_actor_id: bux, p_oy: OY });
for (const k of ['PROVODKASIZ', 'XARAJAT_KATSIZ', 'OYLIK_TASDIQSIZ', 'KIRIM_NARXSIZ']) assert.equal(e2.bandlar.find((b) => b.kod === k).soni, 0, k);
// Naryad puli hech qayerda yo'qligi: jurnalda ustaga faqat oylik; HR da qo'shimcha (bonus) sifatida yozilsa band yopiladi
assert.equal(Number((await one(`select count(*) n from t2_bux_provodka where kompaniya_id = $1 and manba_tur = 'xarajat' and manba_id = $2`, [S.k, n.xarajat_id])).n), 0);
await sql('update t2_hr_oylik set bonus = 1200000 where kadr_id = $1', [k2]); assert.equal((await solishtir()).band('NARYAD_OYLIKDA').soni, 0);
await sql('update t2_hr_oylik set bonus = 0 where kadr_id = $1', [k2]);
ok('oylikka ham, jurnalga ham tushmagan naryad, obyektsiz oylik va qoidasiz xarajat bandda');

// ── 6. Qo'lda yozilgan provodka nomsiz qolmaydi, bekor xarajat hisobga kirmaydi ──
await chaqir('t2_bux_qolda_provodka_v1', { ...B, p_sana: '2026-11-29', p_dt_kod: '2010', p_kt_kod: '6010', p_summa: 77.77, p_kontragent_id: null, p_shartnoma_id: null, p_obyekt_id: S.o, p_izoh: 'sinov', p_operation_id: op() });
v = await solishtir(); assert.equal(v.sabab(S.o, 'BOSHQA'), 77.77); ok('qo‘lda yozilgan provodka «boshqa» bo‘lib ko‘rinadi');

// ── 7. O'qish hech narsa yozmaydi; ruxsat; sana ──
const iz = async () => JSON.stringify([await sql('select count(*) n, sum(summa) s from t2_bux_provodka'), await sql('select count(*) n, sum(summa) s from t2_xarajat'), await sql('select count(*) n from t2_onboarding_command_log')]);
const i0 = await iz(); await solishtir(); assert.equal(await iz(), i0);
for (const kim of [S.u.prorab, S.u.pto, S.u.kuzatuvchi, subB]) { const r = await rpc('t2_bux_oy_solishtir_v1', { p_kompaniya_id: S.k, p_actor_id: kim, p_oy: OY }); assert.notEqual(r.ok, true, `actor ${kim}`); }
assert.equal((await rpc('t2_bux_oy_solishtir_v1', { p_kompaniya_id: S.k, p_actor_id: bux, p_oy: null })).code, 'DAVR_NOTOGRI');
assert.equal((await rpc('t2_bux_oy_solishtir_v1', { p_kompaniya_id: S.k, p_actor_id: bux, p_oy: '2099-01-01' })).code, 'DATE_IN_FUTURE');
ok('faqat o‘qiydi; prorab, PTO, kuzatuvchi va begona kompaniya ko‘rmaydi');

// ── 8. Oy yopiladi, yopilgandan keyin raqam o'zgarmaydi ──
const oldin = await solishtir(); await chaqir('t2_bux_davr_v1', { ...B, p_oy: OY, p_amal: 'yop', p_tasdiq: true, p_izoh: null, p_operation_id: op() });
await chaqir('t2_bux_taqsim_saqla_v1', { ...B, p_kadr_id: k1, p_qatorlar: { j: [{ obyekt_id: o2, ulush: 100 }] }, p_operation_id: op() }); await sync();
const keyin = await solishtir(); assert.equal(keyin.ob(S.o).jurnal, oldin.ob(S.o).jurnal); assert.equal(keyin.ob(o2).jurnal, oldin.ob(o2).jurnal);
ok('yopilgan oyning jurnali keyingi taqsimotdan o‘zgarmaydi');

await db.exec(await fayl('.rollback')); assert.equal((await one(`select to_regprocedure('public.t2_bux_oy_solishtir_v1(bigint,bigint,date)') f`)).f, null); await db.exec(await fayl('')); ok('rollback va qayta qo‘llash');
console.log(`oy-yopilishi: ${soni} OK`); process.exit(0);
