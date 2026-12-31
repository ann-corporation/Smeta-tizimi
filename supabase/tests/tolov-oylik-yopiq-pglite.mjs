// 20270303210970_t2_tolov_oylik_yopiq_v1 — prorab va PTO ga to'lov, qarz va oylik yopiq, smeta va F-2 ochiq (sintetik pglite, HAMMA haqiqiy migratsiya; prodga TEGMAYDI).
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/tolov-oylik-yopiq-pglite.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, S, sql, one } = await ptoDunyo();
const M = '20270303210970_t2_tolov_oylik_yopiq_v1', fayl = (s = '') => db.exec(readFileSync(migratsiya(M + s + '.sql'), 'utf8'));
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const eq = (a, b, m) => assert.deepEqual(a, b, m), N = (x) => (x == null ? null : Number(x));
const K = Number(S.k), SH = Number(S.sh), O = Number(S.o), OY = '2026-11';
const ROLLAR = ['boss', 'admin', 'rahbar', 'bugalter', 'pto', 'prorab', 'bosh_muhandis', 'smetachi', 'kuzatuvchi', 'buyurtmachi', 'pudratchi', 'tender', 'usta', 'brigadir', 'omborchi', 'taminotchi', 'mexanik', 'kadr', 'laborant', 'sotuvchi', 'kassir'];
const azo = async (k, rol) => { const u = Number((await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1,$1,'faol') returning id`, [`sinov_ty_${k}_${rol}`])).id); await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1,$2,$3,'faol')`, [u, k, rol]); return u; };
const kompaniya = async (nom, inn) => Number((await one(`insert into t2_kompaniya(nom, inn, kod) values ($1,$2,'S'||$2) returning id`, [nom, inn])).id);
const MIJOZ = await kompaniya('Sinov Buyurtmachi MChJ', '987654321'), SUB = await kompaniya('Sinov Subpudrat MChJ', '987654322');
const A = {}, C = {}, D = {};
for (const r of ROLLAR) { A[r] = S.u[r] ? Number(S.u[r]) : await azo(K, r); C[r] = await azo(MIJOZ, r); D[r] = await azo(SUB, r); }
const bor = async (k, u, ...h) => { for (const x of h) if ((await one('select public.t2_permission_allowed_v2($1,$2,$3) r', [k, u, x])).r) return true; return false; };
const chaqir = async (nom, ...a) => { try { const v = (await one(`select public.${nom}(${a.map((_, i) => '$' + (i + 1)).join(',')}) r`, a)).r; return v?.ok === false && /YOPIQ|TOPILMADI/.test(v.code) ? 'rad' : v; } catch (e) { if (!/42501|PERMISSION_DENIED|TOMON_ROL/.test(e.message + e.code)) throw e; return 'rad'; } };

// ───── ma'lumot: to'lov, F-3, hamkorlar, subpudrat, bonus. Qatorlar to'g'ridan-to'g'ri yoziladi (yozish yo'llari emas, O'QISH sinaladi), triggerlar vaqtincha o'chiq ─────
await sql(`set session_replication_role = replica`);
await sql(`update t2_shartnoma set nds = 120000, jami_nds_bilan = 1120000 where id = $1`, [SH]);
await sql(`insert into t2_tolov(kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, holat) values ($1,$2,$3,'2026-11-20',7003331,'tolov','faol')`, [K, SH, O]);
await sql(`insert into t2_forma3(kompaniya_id, shartnoma_id, obyekt_id, loyiha_id, manba, raqam, sotuv_sana, sotuv_summa, nds_foiz, davr_boshi, davr_oxiri, holat) values ($1,$2,$3,$4,'sotuv','1','2026-11-25',900000,12,'2026-11-01','2026-11-30','imzolangan')`, [K, SH, O, S.loyiha]);
const aloqa = async (k2, rol) => Number((await one(`insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id) values ($1,$2,'pudratchi',$3,'faol',$4) returning id`, [K, k2, rol, A.boss])).id);
const alM = await aloqa(MIJOZ, 'zakazchik'), alS = await aloqa(SUB, 'subpudratchi');
for (const [al, k2] of [[alM, MIJOZ], [alS, SUB]]) for (const r of ['obyekt_holat', 'tolov_holati', 'f2', 'shartnoma_xulosa', 'grafik']) await sql(`insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id) values ($1,$2,$3,$4,array['korish'],$5,$6)`, [al, K, k2, r, O, A.boss]);
await sql(`insert into t2_tomon_tolov(aloqa_id, tolovchi_kompaniya_id, oluvchi_kompaniya_id, obyekt_id, shartnoma_id, summa, sana, holat, actor_id) values ($1,$2,$3,$4,$5,3000553,'2026-12-01','xabar',$6)`, [alM, MIJOZ, K, O, SH, C.boss]);
const SSH = Number((await one(`insert into t2_shartnoma(kompaniya_id, loyiha_id, raqam, nom, turi, jami_nds_bilan, holat, asosiy) values ($1,$2,'SUB-1','Sub','subpudrat',500000,'faol',false) returning id`, [K, S.loyiha])).id);
await sql(`insert into t2_tolov(kompaniya_id, shartnoma_id, sana, summa, tur, holat) values ($1,$2,'2026-11-21',1500917,'tolov','faol')`, [K, SSH]);
const Q = Number((await one(`insert into t2_sub_qamrov(kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, usul, kim_actor, shartnoma_id, holat) values ($1,$2,$3,$4,'birlik',$5,$6,'imzolangan') returning id`, [K, SUB, alS, O, A.boss, SSH])).id);
await sql(`insert into t2_sub_qamrov_versiya(qamrov_id, raqam, holat, kim_tomon, kim_actor) values ($1,1,'qabul','bp',$2)`, [Q, A.boss]);
const TP = Number((await one(`insert into t2_sub_topshiriq(kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, qator_id, hajm, narx, kim_actor, shartnoma_id, qamrov_id) values ($1,$2,$3,$4,$5,10,20000,$6,$7,$8) returning id`, [K, SUB, alS, O, S.ish, A.boss, SSH, Q])).id);
const SA = Number((await one(`insert into t2_sub_akt(kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, oy, kim_actor, holat, summa_qqs_siz, summa_qqs_bilan) values ($1,$2,$3,$4,'2026-11-01',$5,'qabul',200000,224000) returning id`, [K, SUB, alS, O, D.boss])).id);
await sql(`insert into t2_sub_akt_qator(sub_akt_id, topshiriq_id, hajm, narx) values ($1,$2,10,20000)`, [SA, TP]);
const kadrId = async (nom, u = null) => Number((await one(`insert into t2_kadr_mustaqil(kompaniya_id, ism_sharif, lavozim, foydalanuvchi_id, oylik_maosh) values ($1,$2,'ishchi',$3,8100447) returning id`, [K, nom, u])).id);
const X = { a: await kadrId('Ishchi A'), b: await kadrId('Ishchi B') };
await sql(`insert into t2_hr_tuzatma(kompaniya_id, kadr_id, oy, tur, sabab, summa, foiz, holat, yaratgan) values ($1,$2,'2026-11-01','bonus','boshqa',5100669,null,'qoralama',$4), ($1,$3,'2026-11-01','jarima','boshqa',null,7,'qoralama',$5)`, [K, X.a, X.b, A.prorab, A.boss]);
await sql(`set session_replication_role = origin`);

// ───── o'qish yo'llari: [ko'rinadigan to'lov, yopiq belgisi, ochiq qoladigan son] ─────
const YOL = {
  svod: async (u) => { const v = await chaqir('t2_shartnoma_svod_v1', K, u); if (v === 'rad') return v; const s = v.shartnomalar.find((x) => Number(x.id) === SH); return { tolov: s.tolovlar.length ? N(s.tolovlar[0].summa) : null, yopiq: s.tolov_yopiq, ochiq: [N(s.jami_nds_bilan), s.f2.length, N(s.f3.find((x) => x.manba === 'sotuv').sotuv_summa)] }; },
  moslash: async (u) => { const v = await chaqir('t2_sverka_moslash_v1', K, u); if (v === 'rad') return v; const s = v.shartnomalar.find((x) => Number(x.id) === SH); return { tolov: s.tolovlar.length ? N(s.tolovlar[0].summa) : null, yopiq: s.tolov_yopiq, ochiq: [s.f2.length, N(s.f3[0].sotuv_summa)] }; },
  grafik: async (u) => { const v = await chaqir('t2_grafik_reja_v1', u, K, O); if (v === 'rad' || v.pul_yashirin) return 'rad'; return { tolov: N(v.tolov_oylik[0]?.summa), yopiq: v.tolov_yashirin === true, ochiq: [v.f2_oylik.length, v.paket_smeta !== null, v.razdellar.length] }; },
  xabar: async (u) => { const v = await chaqir('t2_tomon_tolov_royxat_v1', u, K, null, null, 10); return v === 'rad' ? v : { tolov: N(v[0].summa), yopiq: v[0].summa_yashirin, ochiq: [v[0].holat] }; },
  subBosh: async (u) => { const v = await chaqir('t2_sub_qamrov_hisob_kitob_v1', u, K, Q); return v === 'rad' ? v : { tolov: N(v.tolangan), yopiq: v.tolov_sabab === 'LAVOZIM_YOPIQ', ochiq: [v.aktlar.length, N(v.aktlar[0].jami_qqs_bilan)] }; },
};
const TOLOV = { svod: 7003331, grafik: 7003331, moslash: 7003331, xabar: 3000553, subBosh: 1500917 };
const MIJOZDA = {
  bugun: async (u) => { const v = await chaqir('t2_zakazchik_bugun_v1', u, MIJOZ); if (v === 'rad') return v; const o = v.obyektlar[0]; return { tolov: N(o.tolangan?.summa), yopiq: o.tolangan === null && o.qarz === null && o.xabar_kutilmoqda === null, ochiq: [N(o.shartnoma_summa), N(o.f3.summa)] }; },
  grafikM: async (u) => { const v = await chaqir('t2_tomon_grafik_v1', u, MIJOZ, K, O); return v === 'rad' ? v : { tolov: N(v.tolov_oylik[0]?.summa), yopiq: v.tolov_yashirin === true, ochiq: [v.razdellar.length] }; },
  sverka: async (u) => { const v = await chaqir('t2_zakazchik_sverka_v1', u, MIJOZ, alM, O); return v === 'rad' ? v : { tolov: N(v.tolovlar?.[0]?.summa), yopiq: v.tolovlar === null, ochiq: [v.shartnoma.raqam] }; },
};
const SUBDA = {
  subTolov: async (u) => { const v = await chaqir('t2_sub_tolov_holati_v1', u, SUB); return v === 'rad' ? v : { tolov: N(v.aktlar[0].tolangan), yopiq: v.aktlar[0].ruxsat === false && v.aktlar[0].shartnoma_id === null, ochiq: [v.aktlar.length, N(v.aktlar[0].jami_qqs_siz)] }; },
  subHisob: async (u) => { const v = await chaqir('t2_sub_qamrov_hisob_kitob_v1', u, SUB, Q); return v === 'rad' ? v : { tolov: N(v.tolangan), yopiq: v.tolov_sabab === 'LAVOZIM_YOPIQ', ochiq: [v.aktlar.length] }; },
};
const jadval = async () => { const j = {}; for (const [k, odam, yollar] of [[K, A, YOL], [MIJOZ, C, MIJOZDA], [SUB, D, SUBDA]]) for (const f of Object.keys(yollar)) for (const r of ROLLAR) j[`${f}|${r}`] = await yollar[f](odam[r]); return j; };

// ───── eski holat (rollback): topilma ─────
await fayl('.rollback'); const ESKI = await jadval();
for (const r of ['pto', 'prorab']) {
  for (const f of ['svod', 'moslash']) eq(ESKI[`${f}|${r}`].tolov, TOLOV[f], `topilma: ${r} ${f} da to'lovni ko'rardi`);
  // #1351 bilan birga subpudratchi prorabida kelishuv puli bu migratsiyasiz ham yopiq: prorabda ko'rinmagani ham to'g'ri holat.
  ['subBosh', 'bugun', 'sverka', 'subTolov'].forEach((f, i) => { const v = ESKI[`${f}|${r}`]; if (r === 'prorab' && (v === 'rad' || v.tolov == null)) return; eq(v.tolov, [1500917, 7003331, 7003331, 1500917][i], `topilma: ${r} ${f} hamkor ekranida ham`); });
  const t = (await chaqir('t2_hr_oy_v1', K, A[r], OY)).tuzatmalar; eq(t.map((x) => [N(x.summa), N(x.foiz)]), [[5100669, null], [null, 7]], `topilma: ${r} hamma bonus summasini ko'rardi`);
}
await fayl(); await fayl(); await fayl('.acceptance'); const YANGI = await jadval();
ok('topilma tasdiqlandi; migratsiya ikki marta qo\'llandi, qabul tekshiruvi o\'tdi');

// ───── to'lov va qarz: har rol, har yo'l ─────
for (const [k, odam, yollar] of [[K, A, YOL], [MIJOZ, C, MIJOZDA], [SUB, D, SUBDA]]) for (const f of Object.keys(yollar)) for (const r of ROLLAR) {
  const e = ESKI[`${f}|${r}`], y = YANGI[`${f}|${r}`], pul = await bor(k, odam[r], 'financial.read', 'accounting.read');
  if (e === 'rad') { eq(y, 'rad', `${f} ${r}: yopiq edi, yopiq qoldi`); continue; }
  eq(y.ochiq, e.ochiq, `${f} ${r}: shartnoma, F-2, F-3 va holat avvalgidek`);
  if (pul) { eq(y.tolov, f === 'xabar' ? TOLOV.xabar : e.tolov, `${f} ${r}: moliya huquqi bor`); assert.ok(y.tolov > 0, `${f} ${r}`); assert.ok(!y.yopiq, `${f} ${r}`); }
  else eq([y.tolov, y.yopiq], [null, true], `${f} ${r}: to'lov yopiq va belgisi bor`);
}
for (const r of ['pto', 'prorab']) for (const f of [...Object.keys(YOL), ...Object.keys(MIJOZDA), ...Object.keys(SUBDA)]) { const y = YANGI[`${f}|${r}`]; if (r === 'prorab' && f in SUBDA && y === 'rad') continue; /* #1351 */ eq([y.tolov, y.yopiq], [null, true], `${r} ${f}`); }
for (const r of ['boss', 'admin', 'rahbar', 'bugalter', 'buyurtmachi']) for (const f of ['svod', 'moslash', 'bugun', 'sverka']) eq(YANGI[`${f}|${r}`].tolov, ESKI[`${f}|${r}`].tolov, `${r} hech narsa yo'qotmadi: ${f}`);
ok(`to'lov va qarz: ${Object.keys(YANGI).length} ta rol va yo'l juftligi; prorab va PTO ga hammasi yopiq, shartnoma, F-2, F-3 ochiq`);

// ───── bonus va jarima summasi ─────
for (const r of ROLLAR) {
  const v = await chaqir('t2_hr_oy_v1', K, A[r], OY); if (v === 'rad') { assert.ok(!(await bor(K, A[r], 'hr.read', 'hr.tabel.write')), r); continue; }
  const q = (k) => v.tuzatmalar.find((x) => Number(x.kadr_id) === k), a = q(X.a), b = q(X.b), oylik = await bor(K, A[r], 'payroll.read', 'hr.write');
  if (oylik || r === 'prorab' || r === 'pto') assert.ok(a, `${r}: bonus qatori ko'rinadi`); // dala doirasi (#1359) kelsa, brigadirga begona qator umuman kelmaydi
  if (b) eq([N(b.summa), N(b.foiz), b.summa_yashirin], oylik ? [null, 7, false] : [null, null, true], `${r}: birovning jarimasi`); else assert.ok(!oylik, r);
  if (a) eq([N(a.summa), a.summa_yashirin, a.tur, a.holat], [...(oylik || r === 'prorab' ? [5100669, false] : [null, true]), 'bonus', 'qoralama'], `${r}: prorab yozgan bonus`);
}
eq([(await chaqir('t2_hr_xodimlar_v1', K, A.pto)).maosh_yopiq, (await chaqir('t2_hr_xodimlar_v1', K, A.prorab)).maosh_yopiq, (await chaqir('t2_hr_xodimlar_v1', K, A.kadr)).maosh_yopiq], [true, true, false]);
for (const f of ['t2_audit_jurnal_v1', 't2_kompaniya_audit_v1', 't2_qarzdorlik_royxat_v1', 't2_qarz_svod_v1', 't2_tolov_zanjir_v1', 't2_retention_holat_v1']) {
  const p = (await one(`select pronargs a, proargnames nomlar from pg_proc where proname = $1 order by pronargs limit 1`, [f])), nomlar = p.nomlar.slice(0, p.a);
  for (const r of ['pto', 'prorab']) { const v = await (async () => { try { return (await one(`select public.${f}(${nomlar.map((x, i) => (x === 'p_kompaniya_id' ? `$1` : /actor/.test(x) ? '$2' : 'null')).join(',')}) r`, [K, A[r]])).r; } catch (e) { return /42501|PERMISSION|RUXSAT|ruxsat/.test(e.message + e.code) ? 'rad' : assert.fail(`${f}: ${e.message}`); } })();
    assert.ok(v === 'rad' || v?.ok === false, `${r}: ${f} -> ${JSON.stringify(v)?.slice(0, 200)}`); }
}
ok('oylik: birovning bonus va jarima summasi yopiq, o\'z qoralamasi ochiq, kadr va moliya avvalgidek; audit, qarz va to\'lov zanjiri funksiyalari rad etadi');

// ───── yetkazuvchi: savdo xodimi ko'radi, PTO va prorab yo'q ─────
await sql(`insert into t2_buyurtma(kompaniya_id, ijrochi_kompaniya_id, aloqa_id, obyekt_id, tur, holat, operation_id, yaratdi_actor_id) values ($1,$2,$3,$4,'material','qabul_qilindi_yakuniy',gen_random_uuid(),$5)`, [K, SUB, alS, O, A.boss]);
for (const r of ROLLAR) {
  const v = await chaqir('t2_yet_tolov_holati_v1', D[r], SUB); if (v === 'rad') continue;
  eq(v.qatorlar[0].ruxsat, await bor(SUB, D[r], 'financial.read', 'accounting.read', 'supply.offer', 'supply.fulfil'), `yetkazuvchi ${r}`); if (r === 'pto' || r === 'prorab') eq(v.qatorlar[0].ruxsat, false);
}
ok('yetkazuvchi to\'lov holati: moliya va savdo xodimiga ochiq, PTO va prorabga yopiq');

// ───── MCP kadr_holat so'rovi: aynan manbadagi SQL ─────
const src = readFileSync(new URL('../../mcp/smeta-mcp/src/tools/kadr-hr.ts', import.meta.url), 'utf8');
const mcp = /`(with p as \([\s\S]*?limit \$2)`/.exec(src)[1];
for (const r of ['pto', 'prorab', 'kadr', 'bugalter', 'boss']) { const q = (await sql(mcp, [K, 100, A[r]])).find((x) => Number(x.kadr_id) === X.a); eq([N(q.oylik_maosh), q.maosh_yopiq], ['pto', 'prorab'].includes(r) ? [null, true] : [8100447, false], `MCP ${r}`); }
ok('MCP kadr ro\'yxati: maosh PTO va prorabga null va belgisi bilan');
// ───── «Kanareyka»: bazadagi HAMMA funksiya PTO va prorab nomidan chaqiriladi; to'lov, qarz, xarajat va birovning oyligi javobda bo'lmasin ─────
// Yangi funksiya shu sonlardan birini chiqarsa, sinov yiqiladi. Boss - nazorat: sonlar umuman o'qilayotganini ko'rsatadi.
await sql(`set session_replication_role = replica`);
await sql(`insert into t2_xarajat(kompaniya_id, obyekt_id, sana, summa, toifa, holat) values ($1,$2,'2026-11-22',3300771,'boshqa','faol')`, [K, O]);
await sql(`insert into t2_qarz_asos(kompaniya_id, shartnoma_id, tur, summa, holat, sana) values ($1,$2,'boshlangich_qoldiq',2200917,'faol','2026-11-01')`, [K, SH]);
await sql(`insert into t2_hr_oylik(kompaniya_id, kadr_id, oy, holat, baza, hisoblangan, sof) values ($1,$2,'2026-11-01','tasdiqlangan',9100337,9100337,9100337)`, [K, X.a]);
await sql(`insert into t2_hr_xodim(kadr_id, kompaniya_id, baza_summa) values ($1,$2,6600443)`, [X.a, K]);
await sql(`set session_replication_role = origin`);
const KANAREYKA = { 7003331: 'to\'lov', 1500917: 'subpudratga to\'lov', 3000553: 'hamkor to\'lovi', 8100447: 'maosh', 5100669: 'bonus', 3300771: 'xarajat', 2200917: 'qarz', 9100337: 'oylik', 6600443: 'baza maosh' };
const izla = new RegExp(Object.keys(KANAREYKA).join('|'), 'g');
const FN = await sql(`select p.proname n, p.proargnames[1:p.pronargs] a, (select array_agg(format_type(t, null) order by o) from unnest(p.proargtypes) with ordinality z(t, o)) ty from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.proname like 't2\\_%' and p.prokind = 'f' and p.pronargs > 0 and coalesce(array_length(p.proargnames, 1), 0) >= p.pronargs and p.prorettype <> 'trigger'::regtype order by 1`);
const qiymat = (nom, t, u) => { const f = (r, ...tur) => r.test(nom) && tur.includes(t), id = ['bigint', 'integer'];
  return /actor|foydalanuvchi_id/.test(nom) ? u : f(/kompaniya/, ...id) ? K : f(/obyekt/, 'bigint[]') ? `{${O}}` : f(/obyekt/, ...id) ? O : f(/shartnoma/, ...id) ? SH : f(/loyiha/, ...id) ? S.loyiha : f(/kadr/, ...id) ? X.a : f(/akt/, 'bigint') ? S.f2
    : nom === 'p_oy' ? (t === 'date' ? '2026-11-01' : '2026-11') : f(/dan|boshi/, 'date') ? '2026-01-01' : t === 'date' ? '2026-12-31' : /limit/.test(nom) ? 100 : /offset/.test(nom) ? 0 : t === 'jsonb' ? '{}' : null; };
const topildi = { pto: [], prorab: [], boss: [] }; let javob = 0;
for (const r of Object.keys(topildi)) for (const f of FN) {
  const arg = f.a.map((x, i) => { const v = qiymat(x, f.ty[i], A[r]); return (v === null ? 'null' : `'${v}'`) + '::' + f.ty[i]; }).join(',');
  await db.exec('begin'); // yozadigan funksiya ham chaqirilishi mumkin: har chaqiruv qaytariladi
  try { const x = JSON.stringify(await sql(`select public.${f.n}(${arg}) r`)); javob++; for (const m of new Set(x.match(izla) ?? [])) topildi[r].push(`${f.n}: ${KANAREYKA[m]}`); } catch { /* bu argumentlar bilan ishlamaydi yoki rad etdi */ }
  await db.exec('rollback');
}
eq(topildi.pto, [], 'PTO ga hech qaysi funksiya to\'lov, qarz yoki oylik bermaydi'); eq(topildi.prorab, ['t2_hr_oy_v1: bonus'], 'prorab faqat o\'zi yozgan bonusni ko\'radi');
assert.ok(FN.length > 1500 && javob > FN.length * 2, `chaqiruvlar: ${FN.length}, javob ${javob}`); eq(Object.values(KANAREYKA).filter((x) => x !== 'maosh' && !topildi.boss.some((y) => y.endsWith(': ' + x))), ['qarz'], 'boss nazorati: sonlar o\'qilyapti');
ok(`kanareyka: ${FN.length} funksiya PTO va prorab nomidan chaqirildi, to'lov, qarz, xarajat va birovning oyligi chiqmadi`);
console.log(`OK tolov-oylik-yopiq: ${n} guruh`);
