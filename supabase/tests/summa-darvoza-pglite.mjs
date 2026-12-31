// 20270303210700: summa darvozasi (bitim, kafolat, shartnoma liniyasi, Forma 3, to'lov xabari, qarz svodi). HAMMA haqiqiy migratsiya ustida; sintetik, prodga ulanmaydi.
// Avval ESKI holat (rollback) o'lchanadi - teshiklar haqiqatan bor edi; keyin yangi holat rolma-rol. JADVAL=1 - oldin/keyin jadvalini chiqaradi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/summa-darvoza-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { migratsiya, ptoDunyo } from './lib/pto-oylik.mjs';

const nom = '20270303210700_t2_summa_darvoza_v1';
const { db, S, one, ok, op, rpc, sql, pulSurat, f3 } = await ptoDunyo();
const yurgiz = async (q = '') => db.exec(await readFile(migratsiya(`${nom}${q}.sql`), 'utf8'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const FN = ['t2_bitim_ol_v1', 't2_bitim_kafolat_royxat_v1', 't2_shartnoma_liniya_v1', 't2_forma3_royxat_v1', 't2_tomon_tolov_royxat_v1', 't2_qarz_svod_v1', 't2_shartnoma_hujjat_royxat_v1', 't2_grafik_reja_v1', 't2_grafik_kalendar_ol_v1', 't2_hujjat_paket_nomzod_v1'];
const tana = async () => Object.fromEntries(await Promise.all(FN.map(async (f) => [f, (await one(`select pg_get_functiondef(oid) d from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [f])).d])));
const YANGI = await tana();
await yurgiz('.rollback'); const ESKI = await tana();
for (const f of FN) assert.notEqual(ESKI[f], YANGI[f], 'migratsiya zanjirda bor edi: ' + f);

// ───── ma'lumot ─────
const ROLLAR = ['boss', 'admin', 'rahbar', 'bugalter', 'pto', 'prorab', 'bosh_muhandis', 'smetachi', 'kuzatuvchi', 'buyurtmachi', 'pudratchi', 'tender', 'ekspert', 'yurist', 'usta', 'brigadir', 'omborchi', 'taminotchi',
  'mexanik', 'dispetcher', 'kadr', 'inspektor', 'loyihachi', 'laborant', 'sifat', 'mehnat_muhofaza', 'geodezist', 'haydovchi', 'qorovul', 'ishchi', 'sotuvchi', 'kassir'];
const azo = async (k, rol, login) => {
  const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, [login])).id;
  const a = (await one(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol') returning id`, [u, k, rol])).id; return { u, a };
};
const A = {};
for (const r of ROLLAR) if (S.u[r]) A[r] = { u: S.u[r], a: (await one('select id from t2_azolik where foydalanuvchi_id = $1 and kompaniya_id = $2', [S.u[r], S.k])).id }; else { A[r] = await azo(S.k, r, `sinov_s_${r}`); }
const k2 = (await ok('t2_kompaniya_yarat_v1', { p_actor_id: S.super, p_nom: 'Sinov Buyurtmachi MChJ', p_inn: '987654321', p_telefon: null, p_operation_id: op() })).kompaniya_id;
const begona = (await azo(k2, 'bugalter', 'sinov_begona')).u, qarshi = (await azo(k2, 'laborant', 'sinov_qarshi')).u;
await sql(`update t2_shartnoma set nds = 120000, jami_nds_bilan = 1120000 where id = $1`, [S.sh]);
assert.equal((await f3('bugalter')).ok, true, 'Forma 3 tuzildi'); await sql('update t2_forma3 set bajarilgan_f2_summa = 12000');
await sql(`insert into t2_tolov(kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, holat) values ($1, $2, $3, '2026-11-20', 700000, 'tolov', 'faol')`, [S.k, S.sh, S.o]);
const al = (await one(`insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id) values ($1, $2, 'pudratchi', 'zakazchik', 'faol', $3) returning id`, [S.k, k2, S.u.boss])).id;
await sql(`insert into t2_tomon_tolov(aloqa_id, tolovchi_kompaniya_id, oluvchi_kompaniya_id, obyekt_id, shartnoma_id, summa, sana, holat, actor_id) values ($1, $2, $3, $4, $5, 300000, '2026-12-01', 'xabar', $6)`, [al, k2, S.k, S.o, S.sh, begona]);
const b = (await one(`insert into t2_bitim(turi, egasi_kompaniya_id, manba_jadval, manba_id) values ('pudrat', $1, 't2_shartnoma', $2) returning id`, [S.k, S.sh])).id;
await sql(`insert into t2_bitim_tomon(bitim_id, rol, kompaniya_id) values ($1, 'ijrochi', $2), ($1, 'buyurtmachi', $3)`, [b, S.k, k2]);
await sql(`insert into t2_bitim_kafolat(kompaniya_id, turi, emitent_nom, raqam, summa, shartnoma_id, muddat_tugash, operation_id, yaratdi_actor_id) values ($1, 'avans', 'Sinov bank', 'K-1', 50000, $2, '2027-06-01', gen_random_uuid(), $3)`, [S.k, S.sh, S.u.boss]);
// Dala rollari faqat o'z obyektini ko'radi: hammasi shu obyektga biriktiriladi (doira emas, summa tekshiriladi)
for (const r of ROLLAR) await sql(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'read', 'faol')`, [S.o, A[r].u]);
const surat = await pulSurat();

// ───── o'qish: har funksiya uchun shu odam KO'RADIGAN summa | null (yashirin) | 'rad' ─────
const rad = (v) => (v?.rad ? (assert.match(v.rad, /PERMISSION_DENIED|TOMON_ROL_YETARLI_EMAS|faol a.zosi emas/), 'rad') : null);
const oqi = {
  bitim: async (u, k = S.k) => { const v = await rpc('t2_bitim_ol_v1', { p_actor_id: u, p_kompaniya_id: k, p_bitim_id: b }); return rad(v) ?? v; },
  kafolat: async (u, k = S.k) => { const v = await rpc('t2_bitim_kafolat_royxat_v1', { p_actor_id: u, p_kompaniya_id: k }); return rad(v) ?? v; },
  liniya: async (u, k = S.k) => { const v = await rpc('t2_shartnoma_liniya_v1', { p_kompaniya_id: k, p_actor_id: u }); return rad(v) ?? v; },
  forma3: async (u, k) => { const v = await rpc('t2_forma3_royxat_v1', { p_loyiha_id: S.loyiha, p_obyekt_id: null, p_actor_id: u }); return rad(v) ?? v; },
  tolov: async (u, k = S.k) => { const v = await rpc('t2_tomon_tolov_royxat_v1', { p_actor_id: u, p_kompaniya_id: k, p_yonalish: null, p_holat: null, p_limit: 10 }); return rad(v) ?? v; },
  qarz: async (u, k = S.k) => { const v = await rpc('t2_qarz_svod_v1', { p_kompaniya_id: k, p_actor_id: u }); return rad(v) ?? v; },
};
const N = (x) => (x == null ? null : Number(x));
const summa = {
  bitim: (v) => N(v.bitim.summa_qqs_siz), kafolat: (v) => N(v.kafolatlar[0].summa), liniya: (v) => N(v.shartnomalar[0].summa_bez_nds), forma3: (v) => N(v.forma3lar[0].bajarilgan_f2_summa),
  tolov: (v) => N(v[0].summa), qarz: (v) => N(v.qatorlar[0].tolangan),
};
const BOR = { bitim: 1000000, kafolat: 50000, liniya: 1000000, forma3: 12000, tolov: 300000, qarz: 700000 };
const kor = async (f, u) => { const v = await oqi[f](u); return v === 'rad' ? 'rad' : summa[f](v) === BOR[f] ? 'summa' : summa[f](v) === null ? 'yashirin' : assert.fail(`${f}: ${JSON.stringify(v)}`); };
// Shartnoma fayllari va obyekt grafigi: alohida jadval (grafikda uch xil pul bor)
const fayllar = async (r) => { const v = await rpc('t2_shartnoma_hujjat_royxat_v1', { p_kompaniya_id: S.k, p_actor_id: A[r].u, p_shartnoma_id: S.sh }); return rad(v) ?? N(v.shartnoma.jami_nds_bilan); };
const grafikOl = (u, o = S.o, k = S.k) => rpc('t2_grafik_reja_v1', { p_actor_id: u, p_kompaniya_id: k, p_obyekt_id: o });
const grafik = async (r) => { const v = await grafikOl(A[r].u); if (v.rad) return v.rad; return { smeta: v.paket_smeta !== null && v.paket_fakt !== null, f2: v.f2_oylik.length > 0, tolov: v.tolov_oylik.length > 0, nomlar: v.razdellar.length, belgi: v.pul_yashirin, tb: v.tolov_yashirin }; };
const jadval = async () => { const j = {}; for (const r of ROLLAR) { j[r] = {}; for (const f of Object.keys(oqi)) j[r][f] = await kor(f, A[r].u); } return j; };

// 1. ESKI holat: topilmalar takrorlanadi
const OLDIN = await jadval();
for (const r of ['laborant', 'usta', 'omborchi', 'geodezist', 'kadr', 'ishchi', 'qorovul', 'kassir']) { eq(OLDIN[r].bitim, 'summa', `eski: ${r} bitim summasini ko'rardi`); eq(OLDIN[r].liniya, 'summa', `eski: ${r} liniya`); eq(OLDIN[r].forma3, 'summa', `eski: ${r} forma3`); }
for (const r of ['laborant', 'geodezist', 'omborchi']) eq(OLDIN[r].tolov, 'summa', `eski: ${r} to'lov xabari`);
for (const r of ['bosh_muhandis', 'smetachi', 'pto', 'prorab', 'kuzatuvchi']) eq(OLDIN[r].qarz, 'summa', `eski: ${r} qarz svodi (f2.read)`);

for (const r of ['laborant', 'usta', 'mexanik', 'omborchi', 'yurist']) eq(await fayllar(r), 1120000, `eski: ${r} shartnoma jami summasini ko'rardi`);
const GOLDIN = Object.fromEntries(await Promise.all(ROLLAR.map(async (r) => [r, await grafik(r)])));
const RZ = GOLDIN.boss.nomlar; assert.ok(RZ > 0, 'grafikda bo\'lim bor');
for (const r of ROLLAR) eq(GOLDIN[r], { smeta: true, f2: true, tolov: true, nomlar: RZ, belgi: undefined, tb: undefined }, `eski: ${r} grafikda smeta, F-2 va to'lovlarni ko'rardi`);

// 2. YANGI holat
await yurgiz(); eq(await tana(), YANGI, 'rollback -> qayta qo\'llash aynan bir xil tana');
await yurgiz(); eq(await tana(), YANGI, 'ikkinchi qo\'llash zararsiz'); await yurgiz('.acceptance');
const KEYIN = await jadval();
if (process.env.JADVAL) for (const r of ROLLAR) console.log(r.padEnd(16), Object.keys(oqi).map((f) => `${f}: ${OLDIN[r][f]}${OLDIN[r][f] === KEYIN[r][f] ? '' : ' -> ' + KEYIN[r][f]}`).join(' | '));
const ruxsat = async (r) => (await one('select public.t2_role_permissions_v2($1) p', [r])).p;
for (const r of ROLLAR) {
  const p = r === 'boss' || r === 'admin' ? ['narx.read', 'financial.read', 'accounting.read', 'f2.read'] : await ruxsat(r); const bor = (...x) => x.some((y) => p.includes(y));
  const pul = bor('narx.read', 'financial.read');
  for (const f of ['bitim', 'kafolat', 'liniya']) eq(KEYIN[r][f], pul ? 'summa' : 'yashirin', `${r} ${f}`);
  // Egasi 2026-12-31: to'lov summasi faqat moliya huquqiga; narx.read (pto, prorab) endi yetmaydi
  eq(KEYIN[r].tolov, OLDIN[r].tolov === 'rad' ? 'rad' : bor('financial.read') ? 'summa' : 'yashirin', `${r} tolov`);
  eq(KEYIN[r].forma3, bor('f2.read', 'financial.read', 'accounting.read') ? 'summa' : 'rad', `${r} forma3`);
  eq(KEYIN[r].qarz, bor('financial.read', 'accounting.read') ? 'summa' : 'rad', `${r} qarz`);
}
// Kundalik pul bilan ishlaydigan rollar hech narsa yo'qotmaydi (PTO/prorabda faqat qarz svodi yopiladi)
for (const r of ['boss', 'admin', 'rahbar', 'bugalter', 'buyurtmachi']) eq(KEYIN[r], OLDIN[r], `${r} o'zgarmadi`);
for (const r of ['pto', 'prorab', 'bosh_muhandis', 'smetachi']) eq(KEYIN[r], { ...OLDIN[r], qarz: 'rad', tolov: 'yashirin' }, `${r}: faqat qarz svodi va to'lov summasi yopildi`);

// Grafik: kim nimani ko'radi (qo'lda yozilgan jadval)
const HAMMASI = ['boss', 'admin', 'rahbar', 'bugalter', 'buyurtmachi'], SMETALI = ['pto', 'prorab', 'bosh_muhandis', 'smetachi', 'kuzatuvchi', 'pudratchi', 'tender', 'ekspert'];
for (const r of ROLLAR) {
  const h = HAMMASI.includes(r), sm = h || SMETALI.includes(r), f2 = h || ['pto', 'prorab', 'bosh_muhandis', 'smetachi', 'kuzatuvchi', 'pudratchi'].includes(r);
  eq(await grafik(r), { smeta: sm, f2, tolov: h, nomlar: RZ, belgi: !(sm && f2), tb: !h }, `grafik: ${r}`);
  eq(await fayllar(r), KEYIN[r].liniya === 'summa' ? 1120000 : (await ruxsat(r)).includes('document.read') || ['boss', 'admin'].includes(r) ? null : 'rad', `shartnoma fayllari: ${r}`);
}
{ const a = await grafikOl(A.pto.u), b2 = await grafikOl(A.usta.u), qoldi = (v) => v.razdellar.map(({ summa: _s, fakt_summa: _f, fakt_foiz: _z, ...q }) => q);
  eq([qoldi(b2), b2.sozlama, b2.shartnoma_sana, b2.obyekt], [qoldi(a), a.sozlama, a.shartnoma_sana, a.obyekt], 'usta: ish nomi, mehnat soati, sanalar va kalendar sozlamasi qoladi');
  eq([b2.razdellar.every((x) => x.summa === null && x.fakt_summa === null), b2.paket_smeta, b2.paket_fakt], [true, null, null], 'usta: summa null (0 emas)'); }
{ const xom = { razdellar: [{ id: 2, nom: 'B', summa: 5, fakt_summa: 2 }, { id: 1, nom: 'A', summa: 7, fakt_summa: null }] }; const p = async (r) => (await one('select _t2_grafik_pulsiz_v1($1, $2, $3, $4::jsonb) v', [A[r].u, S.k, S.o, JSON.stringify(xom)])).v.razdellar;
  eq([await p('pto'), await p('usta')], [xom.razdellar, [{ id: 2, nom: 'B', summa: null, fakt_summa: null, fakt_foiz: 0.4 }, { id: 1, nom: 'A', summa: null, fakt_summa: null, fakt_foiz: null }]], 'bo\'lim summasi: tartib va nom qoladi'); }
await sql(`update t2_obyekt_foydalanuvchi_ruxsat set holat = 'bekor' where foydalanuvchi_id = $1`, [A.usta.u]);
for (const fn of ['t2_grafik_reja_v1', 't2_grafik_kalendar_ol_v1']) { eq(/OBYEKT_YOPIQ/.test((await rpc(fn, { p_actor_id: A.usta.u, p_kompaniya_id: S.k, p_obyekt_id: S.o })).rad), true, fn + ': begona obyekt'); eq((await rpc(fn, { p_actor_id: A.pto.u, p_kompaniya_id: S.k, p_obyekt_id: S.o })).ok, true, fn + ' pto'); assert.ok((await rpc(fn, { p_actor_id: begona, p_kompaniya_id: S.k, p_obyekt_id: S.o })).rad); n++; }
await sql(`update t2_obyekt_foydalanuvchi_ruxsat set holat = 'faol' where foydalanuvchi_id = $1`, [A.usta.u]);

// Hujjat paketi nomzodlari (F-2, F-3 raqami, obyekt nomi): f2.read
for (const r of ROLLAR) { const v = await rpc('t2_hujjat_paket_royxat_v1', { p_actor: A[r].u, p_kompaniya: S.k, p_filtr: { j: {} } }); const ochiq = ['boss', 'admin'].includes(r) || (await ruxsat(r)).includes('f2.read'); eq(v.rad ?? (v.ok ? 'ok' : v.code), ochiq ? 'ok' : 'RUXSAT_YOQ', `hujjat paketi: ${r}`); }

// 3. Yashirin - null + belgi; qator va qolgan maydonlar aynan avvalgidek (hujjat tomonlari, obyektlar)
const bir = async (r) => ({ b: (await oqi.bitim(A[r].u)).bitim, k: (await oqi.kafolat(A[r].u)).kafolatlar[0], l: await oqi.liniya(A[r].u), t: (await oqi.tolov(A[r].u))[0] });
const L = await bir('laborant'), P = await bir('pto');
eq([L.b.summa_yashirin, L.b.summa_qqs_siz, 'summa_yashirin' in P.b], [true, null, false], 'bitim belgisi');
eq([L.k.summa_yashirin, P.k.summa_yashirin], [true, false], 'kafolat belgisi'); eq([L.t.summa_yashirin, P.t.summa_yashirin, (await bir('bugalter')).t.summa_yashirin], [true, true, false], 'to\'lov belgisi');
eq([L.l.summa_yashirin, 'summa_yashirin' in P.l], [true, false], 'liniya belgisi');
const sh = (x) => { const { summa_bez_nds, nds, jami_nds_bilan, ...q } = x.shartnomalar[0]; return [q, [summa_bez_nds, nds, jami_nds_bilan].map(N)]; };
eq(sh(L.l), [sh(P.l)[0], [null, null, null]], 'liniya: raqam, nom, tomonlar, obyektlar qoladi, uch summa yashirin'); eq(sh(P.l)[1], [1000000, 120000, 1120000], 'PTO uchun summalar');
eq([L.l.obyektlar, L.l.loyihalar], [P.l.obyektlar, P.l.loyihalar], 'obyekt va loyiha tanlovi o\'zgarmadi');
const tozala = ({ summa_qqs_siz, summa_yashirin, ...q }) => q; eq(tozala(L.b), tozala(P.b), 'bitimning qolgan maydonlari bir xil');
eq(/1000000|1120000|120000|50000|300000/.test(JSON.stringify(L)), false, 'yashirin javobda summa hech qayerda yo\'q');

// 4. Shaxsiy ruxsat/taqiq ikki tomonga ham ishlaydi
const shaxsiy = async (r, x, v, fn) => { await sql(`insert into t2_azolik_ruxsat_qoshimcha(azolik_id, ruxsat, berilgan) values ($1, $2, $3)`, [A[r].a, x, v]); try { await fn(); } finally { await sql('delete from t2_azolik_ruxsat_qoshimcha where azolik_id = $1', [A[r].a]); } };
await shaxsiy('laborant', 'narx.read', true, async () => { eq([await kor('bitim', A.laborant.u), await kor('liniya', A.laborant.u), await kor('qarz', A.laborant.u)], ['summa', 'summa', 'rad'], 'laborantga narx.read berildi'); });
await shaxsiy('pto', 'financial.read', true, async () => { eq([await kor('qarz', A.pto.u), await kor('tolov', A.pto.u)], ['summa', 'summa'], 'PTO ga financial.read berildi'); });
await shaxsiy('smetachi', 'narx.read', false, async () => { eq([await kor('bitim', A.smetachi.u), await kor('kafolat', A.smetachi.u)], ['yashirin', 'yashirin'], 'smetachidan narx.read olindi'); });
await shaxsiy('bugalter', 'financial.read', false, async () => { eq(await kor('qarz', A.bugalter.u), 'summa', 'accounting.read yetadi'); });
eq(await kor('bitim', A.laborant.u), 'yashirin', 'shaxsiy ruxsat olingach yana yashirin');

// 5. Boshqa kompaniya, superadmin, bitimning qarshi tomoni
for (const f of ['bitim', 'kafolat', 'liniya', 'forma3', 'tolov', 'qarz']) { eq(await oqi[f](begona), 'rad', `begona kompaniya buxgalteri: ${f}`); eq(await kor(f, S.super), 'summa', `superadmin: ${f}`); }
eq((await oqi.bitim(begona, k2)).bitim.summa_qqs_siz, undefined, 'qarshi tomonga grant yo\'q: summa kaliti umuman yo\'q (avvalgidek)');
eq((await oqi.bitim(qarshi, k2)).bitim.summa_yashirin, undefined, 'qarshi tomon: belgi ham yo\'q');
eq((await oqi.tolov(begona, k2))[0].summa, 300000, 'to\'lovchi kompaniya buxgalteri o\'z xabarini ko\'radi'); eq((await oqi.tolov(qarshi, k2))[0].summa, null, 'to\'lovchi kompaniya laboranti - yashirin');

// 6. Qarz svodiga tayanadigan o'qishlar (to'lov zanjiri, ushlab qolish) moliya rollarida ishlaydi, PTO avvalgidek rad
for (const fn of ['t2_tolov_zanjir_v1', 't2_retention_holat_v1', 't2_avans_zachet_v1']) {
  for (const r of ['boss', 'bugalter', 'rahbar']) eq((await rpc(fn, { p_kompaniya_id: S.k, p_actor_id: A[r].u })).ok, true, `${r} ${fn}`);
  assert.ok((await rpc(fn, { p_kompaniya_id: S.k, p_actor_id: A.pto.u })).rad, 'pto ' + fn); n++;
}
for (const r of ['boss', 'bugalter']) { const v = await rpc('t2_pul_qotgan_v1', { p_kompaniya_id: S.k, p_actor_id: A[r].u }); eq(v.rad, undefined, `${r} qotgan pul: ${v.rad}`); }
eq(await pulSurat(), surat, 'akt summasi va qatorlari o\'zgarmadi');

// 7. Rollback - aynan eski tana va eski ko'rinish
await yurgiz('.rollback'); eq(await tana(), ESKI, 'rollback'); eq(await jadval(), OLDIN, 'rollback ko\'rinishi'); eq((await one(`select to_regprocedure('public._t2_grafik_pulsiz_v1(bigint,bigint,bigint,jsonb)') f`)).f, null, 'yordamchi olib tashlandi'); await yurgiz('.rollback'); eq(await tana(), ESKI, 'rollback ikki marta');
console.log(`OK: ${n} tekshiruv`);
