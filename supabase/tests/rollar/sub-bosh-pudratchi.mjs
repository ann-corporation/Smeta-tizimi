// BOSH PUDRATCHI (K), subpudratchi bilan ishlaydigan odamlar: ish topshirish -> kunlik qaror -> akt qarori -> fakt, xarajat, qarz -> o'z F-2 si -> to'lov -> kelishuv va marja.
// C: 8 m3, smeta 1 000 000 (sub 800 000). A: 10 m3, smeta 1 760 000. B: 20 m2, smeta 1 000 000 (K o'zi 12 m2 bajargan). QQS 12 %.
import { readFileSync } from 'node:fs';
import { rolSinovi } from '../lib/rol-sinovi.mjs';

await rolSinovi('bosh pudratchi (sub tomoni)', async ({ S, kim, mumkin, taqiq, radKod, teng, rost, one, sql, rpc, uuid }) => {
  const C = S.ishC.id, A = S.ishA.id, B = S.ishB.id; const o = S.o; const aloqa_id = S.aloqa.P; const n = (x) => (x == null ? null : Number(x));
  const [boss, pto, prorab, bugalter, omborchi, usta, kuz] = ['boss', 'pto', 'prorab', 'bugalter', 'omborchi', 'usta', 'kuzatuvchi'].map((r) => kim('K', r));
  const [pPto, pProrab] = ['pto', 'prorab'].map((r) => kim('P', r)); const xBoss = kim('X', 'boss'), xPto = kim('X', 'pto');
  const T = (w, amal, b = {}) => w.yubor('/api/tomon', { amal, ...b }); const O = (w, bolim, q = {}) => w.ol('/api/tomon', { bolim, ...q });
  const son = async (q, p = []) => (await one(`select count(*)::int n from ${q}`, p)).n; const birinchi = (r) => r.j?.qatorlar?.[0]?.sabab ?? null;
  /** Ma'lum shlyuz nuqsoni (R-SUB-1, R-BPSUB-1) keyingi qadamlarni to'smasin: PERMISSION_DENIED da AYNAN shu buyruqning SQL funksiyasi. Tuzalgach yo'l shlyuzniki. */
  const yoki = async (r, nom, w, a) => { if (r.j?.code !== 'PERMISSION_DENIED') return r; try { return { status: 200, j: await rpc(nom, { p_actor_id: w.id, p_kompaniya_id: w.kid, ...a }) }; } catch (e) { return { status: e.code === '42501' ? 403 : 500, j: { ok: false, code: 'SQL_' + e.code, error: e.message } }; } };
  const aktYoz = async (w, b) => yoki(await T(w, 'sub_akt_yoz', { aloqa_id, obyekt_id: o, ...b }), 't2_sub_akt_yoz_v1', w, { p_aloqa_id: aloqa_id, p_obyekt_id: o, p_oy: b.oy ?? null, p_qatorlar: b.qatorlar, p_akt_id: b.akt_id ?? null, p_raqam: b.raqam ?? null, p_izoh: null, p_operation_id: uuid() });
  const kunQaror = async (w, b) => yoki(await T(w, 'sub_kun_qaror', b), 't2_sub_kun_qaror_v1', w, { p_qator_id: b.qator_id, p_kun_operation_id: b.kun_operation_id, p_qaror: b.qaror, p_sabab: b.sabab ?? null });
  const topshir = (w, b) => T(w, 'sub_topshir', { aloqa_id, obyekt_id: o, ...b }); const qaror = (w, taqdim_id, q, izoh) => T(w, 'sub_qaror', { taqdim_id, qaror: q, izoh });

  /** Begona obyekt: shlyuz 403 yoki SQL «obyekt topilmadi» — ikkalasi ham yopiq. */ const yopiq = (nom, r) => rost(nom, r.status === 403 || ['OBYEKT_YOQ', 'TOPILMADI'].includes(r.j?.code), r);
  /** Amal reestri (ekran tugmasi/yordamchi) shu amalni qaysi ruxsat bilan ochadi va rolda u bormi. */ const amalOchiqmi = async (kalit, rol) => { const cap = new RegExp(`kalit: '${kalit.replace('.', '\\.')}'[^\n]*?capability: '([^']+)'`).exec(readFileSync(new URL('../../../frontend/src/lib/reestr/amal.ts', import.meta.url), 'utf8'))[1]; return (await one(`select $1 = any(public.t2_role_permissions_v2($2)) v`, [cap, rol])).v; };

  // ── 1. Subpudrat shartnomasi va ish topshirish
  const sh = mumkin('PTO subpudrat shartnomasini kiritadi', await pto.yoz('shartnoma_saqla_v2', { malumot: { raqam: 'SUB-1', nom: 'Gisht subpudrat', turi: 'subpudrat', loyiha_id: S.loyiha, summa_bez_nds: 6400000, nds: 768000, jami_nds_bilan: 7168000, asosiy: false },
    tomonlar: [{ rol: 'pudratchi', nom: S.K.nom, inn: S.K.inn }, { rol: 'subpudratchi', nom: S.P.nom, inn: S.P.inn, tomon_kompaniya_id: S.P.id }], obyektlar: [o] })).id;
  for (const w of [prorab, bugalter, omborchi, usta, kuz]) taqiq(`${w.nom} ish topshira olmaydi`, await topshir(w, { qatorlar: [{ qator_id: C, narx: 800000 }] }));
  yopiq('X K ning ishini topshira olmaydi', await topshir(xPto, { qatorlar: [{ qator_id: C, narx: 1 }] })); taqiq('X K nomidan topshira olmaydi', await topshir(xPto, { kompaniya_id: S.K.id, qatorlar: [{ qator_id: C, narx: 1 }] }));
  teng('smeta 8 m3 dan ortiq topshirilmaydi', birinchi(await topshir(pto, { qatorlar: [{ qator_id: C, hajm: 8.5, narx: 800000 }] })), 'HAJM_ORTIQ'); teng('resurs qatori alohida topshirilmaydi', birinchi(await topshir(pto, { qatorlar: [{ qator_id: S.ishC.res.Gisht }] })), 'TUR');
  teng('radlardan keyin topshiriq yo\'q', await son('t2_sub_topshiriq'), 0);
  // Ulgurji: A (17 600 000) + C (8 000 000) = 25 600 000 smeta; 20 480 000 = 80 % -> A 14 080 000 (1 408 000/m3), C 6 400 000 (800 000/m3)
  mumkin('PTO ikki ishni ulgurji 20 480 000 ga topshiradi', await topshir(pto, { shartnoma_id: sh, qqs_foiz: 12, umumiy_summa: 20480000, qatorlar: [{ qator_id: A }, { qator_id: C }] }));
  const ulg = await sql(`select qator_id, hajm, narx from t2_sub_topshiriq where holat = 'faol' order by qator_id`); teng('ulgurji jami saqlangan', Math.round(ulg.reduce((s, x) => s + n(x.hajm) * n(x.narx), 0) * 100) / 100, 20480000);
  teng('ulgurji smeta puliga mutanosib: A 1 408 000, C 800 000', ulg.map((x) => Math.round(n(x.narx) * 100) / 100), [1408000, 800000], { nuqson: 'R-BPSUB-3 ish (bl) qatorida narx yo\'q -> ulush smeta puli emas, HAJM bo\'yicha: C narxi smetadan ham qimmat' });
  const ro = mumkin('boshqaruv ro\'yxati', await O(pto, 'sub_boshqaruv', { obyekt_id: o })).topshiriqlar; const tA = ro.find((x) => x.qator_id === A).id, t = ro.find((x) => x.qator_id === C).id;
  taqiq('prorab topshiriqni qaytarib ololmaydi', await T(prorab, 'sub_topshiriq_bekor', { topshiriq_id: tA })); mumkin('PTO A ni qaytarib oladi', await T(pto, 'sub_topshiriq_bekor', { topshiriq_id: tA }));
  mumkin('PTO C narxini 800 000 qilib belgilaydi', await topshir(pto, { qatorlar: [{ qator_id: C, narx: 800000 }] })); teng('bitta faol topshiriq: 8 m3 x 800 000', (await sql(`select hajm, narx from t2_sub_topshiriq where holat = 'faol'`)).map((x) => [n(x.hajm), n(x.narx)]), [[8, 800000]]);
  // narx.read yo'q rollar (omborchi, usta): /api/sb smeta narxini bermaydi, tomon o'qishi ham bermasligi kerak
  taqiq('omborchi smeta qatorlarini o\'qiy olmaydi', await omborchi.jadval('t2_qator', `obyekt_id=eq.${o}`));
  for (const w of [omborchi, usta]) { const r = await O(w, 'sub_boshqaruv', { obyekt_id: o }); rost(`${w.nom} subpudrat narxini ko'rmaydi`, r.status === 403 || (r.j.topshiriqlar ?? []).every((x) => x.narx == null), r.j, { nuqson: 'R-BPSUB-4 sub_boshqaruv narx.read ni tekshirmaydi' }); }
  const kap = await amalOchiqmi('sub.qaror', 'prorab'); rost('topshirish/qabul prorabga faqat server qabul qilsa ochiq', !kap, { amal_reestri_prorabga_ochiq: kap, server: 'ROL_YETARLI_EMAS' }, { nuqson: 'R-BPSUB-5 Subpudrat boshqaruvi prorabga tugmalari bilan ochiq, server hammasini rad etadi' });

  // ── 2. Noyabr akti: 3 m3 -> tuzatish -> 2.5 m3 -> qabul (bitta fakt, bitta xarajat, bitta qarz)
  const a1 = mumkin('P akti 3 m3 (sahna)', await aktYoz(pPto, { oy: '2026-11-01', raqam: 'P-11', qatorlar: [{ topshiriq_id: t, hajm: 3 }] })).id; let tq = mumkin('P yuboradi (sahna)', await T(pPto, 'sub_akt_yubor', { sub_akt_id: a1 })).id;
  const kel = mumkin('PTO kelgan aktni ko\'radi', await O(pto, 'sub_aktlar', { yonalish: 'kelgan' })).aktlar; teng('kelgan akt 3 x 800 000', kel.map((x) => [x.id, x.holat, x.jami_qqs_siz]), [[a1, 'yuborilgan', 2400000]]);
  for (const w of [prorab, bugalter, omborchi, kuz]) taqiq(`${w.nom} aktga qaror chiqara olmaydi`, await qaror(w, tq, 'qabul')); for (const w of [xBoss, xPto]) taqiq(`${w.nom} begona aktga qaror chiqara olmaydi`, await qaror(w, tq, 'qabul'));
  // K subpudratchining aktini o'zi o'zgartira olmaydi
  radKod('K sub aktini tahrirlay olmaydi', await aktYoz(pto, { akt_id: a1, oy: '2026-11-01', qatorlar: [{ topshiriq_id: t, hajm: 1 }] }), 'ALOQA_YOQ'); for (const amal of ['sub_akt_yubor', 'sub_akt_qaytar', 'sub_akt_qabulli']) taqiq(`K: ${amal} (P ning akti) yopiq`, await T(boss, amal, { sub_akt_id: a1 }));
  taqiq('K P o\'rniga kunlik yoza olmaydi', await T(pto, 'sub_kun_hisobot', { topshiriq_id: t, sana: '2026-12-10', hajm: 1 })); teng('akt o\'zgarmadi', (await sql(`select hajm from t2_sub_akt_qator where sub_akt_id = $1`, [a1])).map((x) => n(x.hajm)), [3]);
  radKod('izohsiz tuzatish rad', await qaror(pto, tq, 'tuzatish'), 'IZOH_KERAK'); mumkin('PTO tuzatishga qaytaradi', await qaror(pto, tq, 'tuzatish', 'Olchovda 2.5 m3')); radKod('qaytarilgan aktni qabul qilib bo\'lmaydi', await qaror(pto, tq, 'qabul'), 'HOLAT');
  teng('tuzatishda fakt/xarajat/qarz yo\'q', [await son(`t2_akt_qator where qator_id = $1`, [C]), await son('t2_xarajat'), await son('t2_qarz_asos')], [0, 0, 0]);
  mumkin('P 2.5 ga tuzatadi (sahna)', await aktYoz(pPto, { akt_id: a1, oy: '2026-11-01', qatorlar: [{ topshiriq_id: t, hajm: 2.5 }] })); tq = mumkin('P qayta yuboradi (sahna)', await T(pPto, 'sub_akt_yubor', { sub_akt_id: a1 })).id;
  const q1 = mumkin('PTO qabul qiladi', await qaror(pto, tq, 'qabul')); const q2 = mumkin('takror qabul', await qaror(boss, tq, 'qabul')); teng('takror qabul o\'sha fakt va xarajat', [q2.qayta, q2.fakt_akt_id, q2.xarajat_id], [true, q1.fakt_akt_id, q1.xarajat_id]);
  const iz = async () => [(await sql(`select a.oy::text oy, q.hajm from t2_akt a join t2_akt_qator q on q.akt_id = a.id where a.tur = 'fakt' and a.holat <> 'bekor' and q.qator_id = $1 order by a.id`, [C])).map((x) => [x.oy, n(x.hajm)]), (await sql(`select summa from t2_xarajat where toifa = 'subpudrat' order by id`)).map((x) => n(x.summa)), (await sql(`select summa from t2_qarz_asos where shartnoma_id = $1 order by id`, [sh])).map((x) => n(x.summa))];
  teng('fakt 2.5 m3 (noyabr), xarajat 2 000 000, qarz 2 240 000 (QQS bilan)', await iz(), [[['2026-11-01', 2.5]], [2000000], [2240000]]);
  teng('noyabr F-2 si muzlagan: 22 560 000', [n((await one(`select hujjat_jami v from t2_akt where id = $1`, [S.f2])).v), await son(`t2_akt_qator where akt_id = $1`, [S.f2])], [22560000, 2]);
  teng('akti bor ishning narxi qulflangan', birinchi(await topshir(pto, { qatorlar: [{ qator_id: C, narx: 700000 }] })), 'NARX_QULF'); teng('qabul qilingandan kam hajm rad', birinchi(await topshir(pto, { qatorlar: [{ qator_id: C, hajm: 2 }] })), 'HAJM_PAST'); radKod('akti bor topshiriq qaytarib olinmaydi', await T(pto, 'sub_topshiriq_bekor', { topshiriq_id: t }), 'ISHLATILGAN');

  // ── 3. Dekabr: kunlik 2 + 1.5 + 1; qisman qabul (3.5)
  const kop = [uuid(), uuid(), uuid()]; let k; for (const [i, sana, hajm] of [[0, '2026-12-10', 2], [1, '2026-12-11', 1.5], [2, '2026-12-12', 1]]) k = mumkin(`P kunlik ${hajm} (sahna)`, await T(pProrab, 'sub_kun_hisobot', { topshiriq_id: t, sana, hajm, operation_id: kop[i] }));
  const nav = mumkin('PTO kunlik navbatni ko\'radi', await O(pto, 'sub_kun_navbat')).aktlar; teng('navbat: 3 ta kutilmoqda', nav.map((x) => [x.sub_akt_id, x.kutilmoqda, x.tomon]), [[k.sub_akt_id, 3, 'bosh_pudratchi']]); teng('X navbati bo\'sh', (await O(xBoss, 'sub_kun_navbat')).j.aktlar, []);
  const kq = (i, q, sabab) => ({ qator_id: k.qator_id, kun_operation_id: kop[i], qaror: q, sabab });
  mumkin('PTO kunlik yozuvni qabul qiladi (shlyuz)', await T(pto, 'sub_kun_qaror', kq(0, 'qabul')), { nuqson: 'R-BPSUB-1 shlyuz sub-akt qatori id sini smeta qatori (t2_qator) deb tekshiradi: kunlik qaror 403' });
  for (const w of [prorab, bugalter, kuz]) taqiq(`${w.nom} kunlikka qaror bera olmaydi`, await kunQaror(w, kq(1, 'qabul'))); taqiq('X kunlikka qaror bera olmaydi', await kunQaror(xBoss, kq(1, 'qabul')));
  radKod('sababsiz rad qabul qilinmaydi', await kunQaror(pto, kq(2, 'rad')), 'SABAB_KERAK'); for (const i of [0, 1]) mumkin(`PTO ${i + 1}-kunni qabul qiladi`, await kunQaror(pto, kq(i, 'qabul'))); mumkin('PTO 3-kunni rad qiladi', await kunQaror(pto, kq(2, 'rad', 'Notekis')));
  teng('takror qaror — bitta yozuv', [(await kunQaror(pto, kq(0, 'qabul'))).j.qayta, await son('t2_sub_kun_qaror')], [true, 3]);
  mumkin('P aktni to\'ldiradi (sahna)', await T(pPto, 'sub_akt_qabulli', { sub_akt_id: k.sub_akt_id })); tq = mumkin('P dekabrni yuboradi (sahna)', await T(pPto, 'sub_akt_yubor', { sub_akt_id: k.sub_akt_id })).id; mumkin('boss dekabrni qabul qiladi', await qaror(boss, tq, 'qabul'));
  teng('ikki oy: fakt 2.5 + 3.5, xarajat 2 000 000 + 2 800 000, qarz 2 240 000 + 3 136 000', await iz(), [[['2026-11-01', 2.5], ['2026-12-01', 3.5]], [2000000, 2800000], [2240000, 3136000]]);
  const xul = mumkin('PTO dekabr xulosasi', await O(pto, 'sub_oy_xulosa', { oy: '2026-12-01' })).subpudratchilar; teng('dekabr: 1 akt, 2 800 000', xul.map((x) => [x.sub_nom, x.akt_soni, x.qabul, x.rad, x.summa_qqs_siz]), [[S.P.nom, 1, 2, 1, 2800000]]);
  const b2 = (await O(pto, 'sub_boshqaruv', { obyekt_id: o })).j.topshiriqlar[0]; teng('boshqaruv: 8 dan 6 qabul, K o\'z fakti 0', [b2.hajm, b2.qabul_hajm, b2.gc_fakt_hajm], [8, 6, 0]);

  // ── 4. K ning dekabr F-2 si: A 3 x 1 760 000 = 5 280 000 + C 6 x 1 000 000 = 6 000 000 -> 11 280 000 (sub narxi emas, o'z narxi).
  // Ish qatori narxsiz, pul resurs qatorlarida (ekran shunday yuboradi). C bo'yicha marja 6 000 000 - 4 800 000 = 1 200 000
  const narxli = (qator_id, h, narx) => ({ qator_id, certified_quantity: h, certified_unit_price: narx, certified_amount: h * narx }), narxsiz = (qator_id, h) => ({ qator_id, certified_quantity: h, price_intentionally_absent: true });
  const f2q = [narxsiz(A, 3), narxli(S.ishA.res['Beton M300'], 3.06, 500000), narxli(S.ishA.res['Armatura A500'], 0.3, 12000000), narxli(S.ishA.res.Ishchi, 15, 10000), narxsiz(S.ishA.res.Qoplama, 6), narxsiz(C, 6), narxli(S.ishC.res.Gisht, 2400, 2500)];
  const f2 = mumkin('PTO dekabr F-2 (sub ishi bilan)', await pto.yoz('akt_yarat_v2', { obyekt_id: o, oy: '2026-12-01', raqam: 'F2-12', qatorlar: f2q })).akt_id;
  for (const [w, to_status] of [[pto, 'submitted'], [boss, 'checked'], [boss, 'approved']]) mumkin(`F-2 ${to_status}`, await w.yoz('akt_lifecycle_transition_v1', { akt_id: f2, to_status, kutilgan_versiya: (await one(`select versiya from t2_akt where id = $1`, [f2])).versiya }));
  const pak = await rpc('_t2_f2_ustamali', { p_kompaniya_id: S.K.id, p_shartnoma_id: null, p_akt_ids: [f2] }); teng('F-2 ustamasiz 11 280 000', n(pak.pryamye), 11280000);
  // K prorabi shu ishga o'zi ham 1 m3 fakt yozadi -> subga 1 m3 qoladi; 1.5 m3 lik akt ikki marta hisob bo'lardi
  mumkin('prorab C ga o\'z fakti 1 m3', await prorab.yoz('fakt_yoz_v2', { obyekt_id: o, sana: '2026-12-20', qatorlar: [{ qator_id: C, hajm: 1 }] })); teng('o\'z fakti alohida ko\'rinadi', (await O(pto, 'sub_boshqaruv', { obyekt_id: o })).j.topshiriqlar[0].gc_fakt_hajm, 1);
  const a3 = mumkin('P ikkinchi dekabr akti 1.5 (sahna)', await aktYoz(pPto, { oy: '2026-12-01', qatorlar: [{ topshiriq_id: t, hajm: 1.5 }] })).id; tq = mumkin('P uni yuboradi (sahna)', await T(pPto, 'sub_akt_yubor', { sub_akt_id: a3 })).id;
  const ort = radKod('6 + 1 + 1.5 > 8: ikki marta hisob rad', await qaror(pto, tq, 'qabul'), 'ORTIQCHA'); teng('qolgan hajm 1 aytiladi', ort.qatorlar?.[0]?.qolgan_hajm, 1);
  teng('raddan keyin fakt/xarajat/qarz o\'sha', [(await iz())[1], (await iz())[2]], [[2000000, 2800000], [2240000, 3136000]]); mumkin('boss aktni rad etadi', await qaror(boss, tq, 'rad', 'Hajm ortiq'));

  // ── 5. Qarz, muddat, to'lov: 5 376 000 - 2 100 000 = 3 276 000
  mumkin('PTO to\'lov muddatini belgilaydi', await T(pto, 'sub_qamrov_muddat', { sub_akt_id: a1, muddat: '2026-12-31' })); taqiq('prorab muddat belgilay olmaydi', await T(prorab, 'sub_qamrov_muddat', { sub_akt_id: a1, muddat: '2027-12-31' })); taqiq('X muddat belgilay olmaydi', await T(xBoss, 'sub_qamrov_muddat', { sub_akt_id: a1, muddat: '2027-12-31' }));
  const tolov = (w, operation_id = uuid()) => w.yoz('tolov_yoz', { shartnoma_id: sh, summa: 2100000, sana: '2026-12-22', obyekt_id: o, operation_id }); for (const w of [pto, prorab, omborchi]) taqiq(`${w.nom} to'lov kirita olmaydi`, await tolov(w)); taqiq('X bugalteri to\'lov kirita olmaydi', await tolov(kim('X', 'bugalter')));
  const opT = uuid(); const tl = mumkin('bugalter 2 100 000 to\'laydi', await tolov(bugalter, opT)).tolov_id; teng('takror to\'lov ikkinchi yozuv ochmaydi', [(await tolov(bugalter, opT)).j.tolov_id ?? 'takror', await son('t2_tolov')], [tl, 1]);
  const qz = mumkin('bugalter qarzdorlikni ko\'radi', await bugalter.soro('qarzdorlik_royxat_v1')).natija.shartnomalar.find((x) => (x.id ?? x.shartnoma_id) === sh); rost('qarzdorlik: asos 5 376 000, to\'langan 2 100 000', JSON.stringify(qz ?? null).includes('5376000') && JSON.stringify(qz).includes('2100000'), qz);

  // ── 6. Kelishuv yo'li (B, 20 m2): P ga 8, X ga 5; marja; ikki subpudratchi bitta ishda
  const xAl = mumkin('boss X ni ikkinchi subpudratchi qilib taklif etadi', await T(boss, 'taklif', { qabul_inn: S.X.inn, taklif_rol: 'pudratchi', qabul_rol: 'subpudratchi', turi: 'shartnoma', nom: 'Ikkinchi sub' })).id; mumkin('X qabul qiladi (sahna)', await T(xBoss, 'javob', { aloqa_id: xAl, qaror: 'qabul' }));
  teng('P ga berilgan C ni X ga topshirib bo\'lmaydi', birinchi(await topshir(pto, { aloqa_id: xAl, qatorlar: [{ qator_id: C, hajm: 1, narx: 800000 }] })), 'QATOR_BAND');
  const saqla = (w, al, usul, param, hajm, narx) => T(w, 'sub_qamrov_saqla', { aloqa_id: al, obyekt_id: o, usul, param, qatorlar: [{ qator_id: B, hajm, narx }], qqs_foiz: 12 });
  for (const w of [prorab, bugalter]) taqiq(`${w.nom} taklif tuza olmaydi`, await saqla(w, aloqa_id, 'koef', { k: 0.9 }, 8)); teng('20 m2 dan ortiq taklif rad', birinchi(await saqla(pto, aloqa_id, 'koef', { k: 0.9 }, 21)), 'HAJM_ORTIQ');
  const q = mumkin('PTO P ga 8 m2 taklif (koef 0.9)', await saqla(pto, aloqa_id, 'koef', { k: 0.9 }, 8)).id; const h = mumkin('PTO marjani ko\'radi', await O(pto, 'sub_qamrov_hisob', { qamrov_id: q })).qatorlar[0]; teng('8 000 000 - 7 200 000 = 800 000', [h.bp_summa, h.sp_summa, h.marja], [8000000, 7200000, 800000]);
  for (const w of [prorab, bugalter, omborchi, kuz]) taqiq(`${w.nom} marjani ko'rmaydi`, await O(w, 'sub_qamrov_hisob', { qamrov_id: q })); taqiq('X marjani ko\'rmaydi', await O(xBoss, 'sub_qamrov_hisob', { qamrov_id: q }));
  mumkin('PTO taklifni yuboradi (ruxsat ish topshirilganda berilgan)', await T(pto, 'sub_qamrov_yubor', { qamrov_id: q })); teng('kutilayotgan taklif ham hisobda: X ga 13 m2 rad', birinchi(await saqla(pto, xAl, 'birlik', {}, 13, 920000)), 'HAJM_ORTIQ');
  const x = mumkin('PTO X ga 5 m2 taklif (920 000)', await saqla(pto, xAl, 'birlik', {}, 5, 920000)).id; taqiq('PTO yangi tomonga ruxsatni o\'zi ocha olmaydi (birinchi yuborish — boss)', await T(pto, 'sub_qamrov_yubor', { qamrov_id: x })); mumkin('boss X ga yuboradi', await T(boss, 'sub_qamrov_yubor', { qamrov_id: x }));
  radKod('K o\'z taklifini P o\'rniga qabul qila olmaydi', await T(boss, 'sub_qamrov_javob', { qamrov_id: q, versiya: 1, javob: 'qabul' }), 'NAVBAT_EMAS'); taqiq('X P ning taklifini ko\'rmaydi', await O(xBoss, 'sub_qamrov', { qamrov_id: q })); taqiq('P X ning taklifini ko\'rmaydi', await O(pPto, 'sub_qamrov', { qamrov_id: x }));
  mumkin('P qabul qiladi (sahna)', await T(pPto, 'sub_qamrov_javob', { qamrov_id: q, versiya: 1, javob: 'qabul' }));
  mumkin('X shu ishning qolgan 5 m2 ini qabul qiladi (8 + 5 <= 20)', await T(xBoss, 'sub_qamrov_javob', { qamrov_id: x, versiya: 1, javob: 'qabul' }), { nuqson: 'R-BPSUB-2 bitta ish ikki subpudratchiga bo\'linmaydi: eski yagona indeks (t2_sub_topshiriq_qator_ildiz_faol_uq) olib tashlanmagan' });
  teng('X P ning ishini va aktini ko\'rmaydi', [((await O(xBoss, 'sub_ishlarim')).j.ishlar ?? []).filter((z) => z.narx !== 920000), (await O(xBoss, 'sub_akt', { sub_akt_id: a1 })).j.code], [[], 'TOPILMADI']);
  // Imzodan keyin faqat qo'shimcha kelishuv; K taklif qiladi, P javob beradi
  radKod('imzolangan kelishuv tahrirlanmaydi', await T(pto, 'sub_qamrov_saqla', { aloqa_id, obyekt_id: o, qamrov_id: q, usul: 'koef', param: { k: 0.5 }, qatorlar: [{ qator_id: B, hajm: 8 }], qqs_foiz: 12 }), 'IMZOLANGAN'); radKod('kelishuv qatori tez usulda o\'zgarmaydi', await topshir(pto, { qatorlar: [{ qator_id: B, hajm: 7 }] }), /SUB_QAMROV_QULF|QATOR_NOTOGRI/);
  const qk = mumkin('PTO qo\'shimcha kelishuv: 10 m2', await T(pto, 'sub_qamrov_qk_yubor', { qamrov_id: q, versiya: 1, qatorlar: [{ qator_id: B, hajm: 10 }] })).raqam; const qj = (w, javob) => T(w, 'sub_qamrov_qk_javob', { qamrov_id: q, raqam: qk, javob }); radKod('K o\'z qo\'shimcha kelishuvini o\'zi qabul qila olmaydi', await qj(boss, 'qabul'), 'NAVBAT_EMAS'); taqiq('P prorabi javob bera olmaydi', await qj(pProrab, 'qabul')); mumkin('P qabul qiladi (qo\'shimcha kelishuv, sahna)', await qj(pPto, 'qabul'));
  teng('10 m2 x 900 000', (await sql(`select hajm, narx from t2_sub_topshiriq where qamrov_id = $1 and holat = 'faol'`, [q])).map((z) => [n(z.hajm), n(z.narx)]), [[10, 900000]]);
  for (const w of [prorab, bugalter]) taqiq(`${w.nom} shartnoma bog'lay olmaydi`, await T(w, 'sub_qamrov_shartnoma', { qamrov_id: q, shartnoma_id: sh })); radKod('buyurtmachi shartnomasi subpudratga bog\'lanmaydi', await T(pto, 'sub_qamrov_shartnoma', { qamrov_id: q, shartnoma_id: S.sh }), 'SHARTNOMA_YOQ'); mumkin('PTO subpudrat shartnomasini bog\'laydi', await T(pto, 'sub_qamrov_shartnoma', { qamrov_id: q, shartnoma_id: sh }));
  mumkin('PTO o\'z xarajat bahosini yozadi', await T(pto, 'sub_qamrov_xarajat', { qamrov_id: q, summa: 6500000 })); teng('o\'z xarajati faqat K ga ko\'rinadi', [(await O(pto, 'sub_qamrov_jarayon', { qamrov_id: q })).j.bp_xarajat, (await O(pPto, 'sub_qamrov_jarayon', { qamrov_id: q })).j.bp_xarajat], [6500000, null]);
});
