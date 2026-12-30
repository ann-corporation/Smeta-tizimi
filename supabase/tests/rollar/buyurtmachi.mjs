// BUYURTMACHI (B kompaniyasi: boss, buyurtmachi, bugalter, kuzatuvchi): pudratchi (K) yuborgan F-2 ni ko'radi, qaytaradi, qabul qiladi, hajm va
// sverkani ko'radi, to'lov xabarini yuboradi, savol beradi. Narx/tannarx, ombor, begona obyekt va K nomidan yozish — rad.
// F-2 bu yerda ekran yuboradigan shaklda (ish narxsiz + resurslar narxli) shlyuz orqali tuziladi: 2026-12, Beton quyish 3 m3.
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const T = '/api/tomon';
// Qo'lda: mat 3,06 x 500 000 + 0,3 x 12 000 000 = 5 130 000; mehnat 15 x 10 000 = 150 000; to'g'ridan 5 280 000 (Qoplama 6 m2 — narxsiz).
//   transport 5% = 256 500; sklad 2% = 102 600; ИТОГО-1 5 639 100; прочие 10% (shartnoma foizi) = 563 910 -> 6 203 010;
//   страхование 0,32% = 19 849,63 -> ustamali (ИТОГО-4) 6 222 859,63; QQS 12% = 746 743,16 -> 6 969 602,79.
const USTAMALI = 6222859.63, QQS_BILAN = 6969602.79;
const ESHIK = { nuqson: 'R-BUYURTMACHI-1 shlyuz obyekt_id/akt_id egasi (pudratchi) kompaniyasida ham azolik talab qiladi — tomon oynasi yopiq' };

await rolSinovi('buyurtmachi', async ({ S, kim, mumkin, taqiq, radKod, teng, rost, one, sql, rpc, qadam }) => {
  const men = kim('B', 'buyurtmachi'), bBoss = kim('B', 'boss'), bBug = kim('B', 'bugalter'), bKuz = kim('B', 'kuzatuvchi');
  const pto = kim('K', 'pto'), boss = kim('K', 'boss'), kBug = kim('K', 'bugalter'), begona = kim('X', 'boss'); const al = S.aloqa.B;
  const soni = async (j, sh = 'true') => (await one(`select count(*)::int n from ${j} where ${sh}`)).n;
  const ol = (kimsa, bolim, q = {}) => kimsa.ol(T, { bolim, ...q });
  /** Shlyuz yopiq bo'lsa (ESHIK nuqsoni) keyingi qadamlar uchun shu amalni bazada qiladi; tuzalsa shlyuz javobi ishlatiladi. */
  const yokiBaza = async (r, nom, args) => (r.j?.ok ? r.j : rpc(nom, args));
  const T0 = { p_actor_id: men.id, p_kompaniya_id: men.kid };

  // ── tayyorgarlik (pudratchi, shlyuz orqali): shartnoma ustamasi 10%, dekabr F-2 si
  const r = S.ishA.res; const q = (id, h, n) => ({ qator_id: id, certified_quantity: h, ...(n == null ? { price_intentionally_absent: true } : { certified_unit_price: n, certified_amount: Math.round(h * n * 100) / 100 }) });
  mumkin('pudratchi: shartnoma ustamasi (прочие 10%)', await pto.yoz('nakrutka_koef_saqla', { shartnoma_id: S.sh, koef_kod: 'ПРОЧИЕ_ПОДРЯДЧИК', qiymat: 10 }));
  const f2 = mumkin('pudratchi: dekabr F-2 (ish + resurslar)', await pto.yoz('akt_yarat_v2', { obyekt_id: S.o, oy: '2026-12-01', raqam: 'F2-12',
    qatorlar: [q(S.ishA.id, 3), q(r['Beton M300'], 3.06, 500000), q(r['Armatura A500'], 0.3, 12000000), q(r.Ishchi, 15, 10000), q(r.Qoplama, 6)] })).akt_id;
  const yubor = (kimsa, b = {}) => kimsa.yubor(T, { amal: 'taqdim_yarat', aloqa_id: al, resurs: 'f2', manba_id: f2, ...b });
  radKod('ichki tasdiqlanmagan F-2 yuborilmaydi', await yubor(pto), 'TASDIQLANMAGAN');
  for (const [to, k] of [['submitted', pto], ['checked', boss], ['approved', boss]]) mumkin('pudratchi: F-2 ' + to, await k.yoz('akt_lifecycle_transition_v1', { akt_id: f2, to_status: to, kutilgan_versiya: (await one('select versiya from t2_akt where id = $1', [f2])).versiya }));

  // ── yuborilmaguncha: obyekt va shartnoma ko'rinadi, F-2 ko'rinmaydi
  const ob = mumkin("obyektlar ro'yxati", await ol(men, 'obyektlar')).natija;
  teng("faqat o'ziga ochilgan bitta obyekt", ob?.map((x) => x.obyekt_id), [S.o]);
  teng('shartnoma xulosasi: 1 000 000 000 QQS siz / 1 120 000 000 QQS bilan', [ob?.[0].shartnoma?.raqam, ob?.[0].shartnoma?.summa_bez_nds, ob?.[0].shartnoma?.jami_nds_bilan], ['SH-1', 1000000000, 1120000000]);
  teng("yuborilmagan F-2 lar ko'rinmaydi (2 ta tasdiqlangan bor)", ob?.[0].f2?.soni, 0);

  // ── topshirish va ko'rish
  taqiq('pudratchi prorabi F-2 yubora olmaydi', await yubor(kim('K', 'prorab')));
  const op = crypto.randomUUID(); const t1 = mumkin('pudratchi PTO F-2 ni yuboradi', await yubor(pto, { operation_id: op, izoh: 'Dekabr' })).id;
  const tk = mumkin('takror operation_id', await yubor(pto, { operation_id: op })); teng('takror: shu hujjat, ikkinchisi yozilmadi', [tk.id, tk.qayta, await soni('t2_tomon_taqdim')], [t1, true, 1]);
  radKod('ochiq turgan F-2 yangi operatsiya bilan ham ikkinchi marta ketmaydi', await yubor(pto), 'ALLAQACHON');
  teng('kelgan hujjatlar: 1 ta, qaror kutilmoqda', mumkin('kelgan hujjatlar', await ol(men, 'taqdimlar', { yonalish: 'kelgan' })).natija?.map((x) => [x.id, x.holat, x.summa]), [[t1, 'yuborilgan', null]]);
  const d = mumkin('F-2 tafsiloti', await ol(men, 'taqdim', { taqdim_id: t1 }));
  teng("F-2 jami: ustamali 6 222 859,63; QQS bilan 6 969 602,79; 1 ta qator narxsiz (0 emas)", [d.mijoz_jami?.ustamali, d.mijoz_jami?.qqs_bilan, d.mijoz_jami?.narxsiz_soni], [USTAMALI, QQS_BILAN, 1]);
  const A = d.qatorlar?.find((x) => x.qator_id === S.ishA.id); teng('Beton quyish: smeta 10, oldin 0, joriy 3, qoldiq 7', [A?.smeta_hajm, A?.oldingi_hajm, A?.joriy_hajm, A?.qoldiq_hajm], [10, 0, 3, 7]);
  rost("pudratchi narxi, tannarxi va ustamasiz jami yo'q", d.qatorlar?.every((x) => x.narx == null && x.summa == null) && !/5280000|12000000|500000|10000\b/.test(JSON.stringify(d)), d);
  rost("hujjat yo'li: navbat buyurtmachida", mumkin("hujjat yo'li", await ol(men, 'yol', { taqdim_id: t1 })).navbat?.mening_navbatim === true);

  // ── kim qaror chiqara olmaydi
  const qaror = (k, id, b) => k.yubor(T, { amal: 'qaror', taqdim_id: id, ...b });
  for (const [n, k] of [['buyurtmachi kuzatuvchisi', bKuz], ['buyurtmachi bugalteri', bBug], ['pudratchining boss i', boss], ['begona kompaniya', begona]]) taqiq(n + ' F-2 ni qabul qila olmaydi', await qaror(k, t1, { qaror: 'qabul' }));
  teng('raddan keyin holat o\'zgarmadi', (await one('select holat from t2_tomon_taqdim where id = $1', [t1])).holat, 'yuborilgan');
  const kuz = mumkin("kuzatuvchi hujjatni ko'radi", await ol(bKuz, 'taqdim', { taqdim_id: t1 })); teng("kuzatuvchiga F-2 summasi berilmaydi (narx.read yo'q)", kuz.mijoz_jami ?? null, null);
  const kb = await ol(bKuz, 'bugun'); rost("kuzatuvchining «Bugun» ekranida ham pul yo'q (bitta qoida: _t2_tomon_pul_korinadi)", kb.j?.ok && !JSON.stringify(kb.j.obyektlar).includes(String(QQS_BILAN)) && kb.j.obyektlar[0].shartnoma_summa == null, kb.j?.obyektlar,
    { nuqson: 'R-BUYURTMACHI-2 «Bugun» F-2, qarz va shartnoma summasini pul ruxsati yoq kuzatuvchiga beradi' });

  // ── qaytarish -> qayta yuborish -> qabul
  radKod('tuzatish izohsiz so\'ralmaydi', await qaror(men, t1, { qaror: 'tuzatish' }), 'IZOH_KERAK');
  mumkin('buyurtmachi F-2 ni tuzatishga qaytaradi', await qaror(men, t1, { qaror: 'tuzatish', izoh: 'Armatura hajmini tekshiring' }));
  const kk = mumkin("pudratchi yuborganlarini ko'radi", await ol(pto, 'taqdimlar', { yonalish: 'yuborilgan' })).natija?.[0]; teng("pudratchi qaror va sababni ko'radi", [kk?.holat, kk?.qaror_izoh], ['tuzatish', 'Armatura hajmini tekshiring']);
  radKod('hal bo\'lgan hujjatga ikkinchi qaror yo\'q', await qaror(men, t1, { qaror: 'qabul' }), 'HOLAT');
  const t2 = mumkin('pudratchi qayta yuboradi', await yubor(pto, { izoh: 'Tekshirildi' })).id; teng('yangi hujjat oldingisiga bog\'langan', Number((await one('select oldingi_taqdim_id o from t2_tomon_taqdim where id = $1', [t2])).o), t1);
  mumkin('buyurtmachi F-2 ni qabul qiladi', await qaror(men, t2, { qaror: 'qabul' }));
  teng("pudratchi: hujjat qabul qilingan", (await ol(pto, 'taqdimlar', { yonalish: 'yuborilgan', holat: 'qabul' })).j.natija?.map((x) => x.id), [t2]);
  const bugun = async () => mumkin('«Bugun» ekrani', await ol(men, 'bugun')).obyektlar?.[0];
  let b1 = await bugun(); teng("«Bugun»: qabul qilingan ish = qarz = 6 969 602,79; to'langan noma'lum (NULL)", [b1?.f2?.soni, b1?.f2?.qabul_qqs, b1?.qarz, b1?.tolangan?.summa ?? null], [1, QQS_BILAN, QQS_BILAN, null]);

  // ── hajm va sverka: ekran aloqa_id + obyekt_id yuboradi
  const doira = { aloqa_id: al, obyekt_id: S.o }, dArgs = { ...T0, p_aloqa_id: al, p_obyekt_id: S.o };
  const h = await yokiBaza(await ol(men, 'hajm', doira).then((x) => (mumkin('hajm ekrani ochiladi', x, ESHIK), x)), 't2_zakazchik_hajm_v1', { ...dArgs, p_limit: 200, p_offset: 0 });
  teng('hajm (baza): A 10/3, B 20/0, C 8/0; fakt ochilmagan -> NULL', h.qatorlar?.map((x) => [x.smeta_hajm, x.joriy_hajm, x.fakt_hajm]), [[10, 3, null], [20, 0, null], [8, 0, null]]);
  rost("hajm ko'rinishida narx/summa yo'q", !/narx|summa/i.test(JSON.stringify(h)), h);
  const sv = async (nom) => { const x = await ol(men, 'sverka', doira); if (nom) mumkin(nom, x, ESHIK); return yokiBaza(x, 't2_zakazchik_sverka_v1', dArgs); };
  teng('sverka (baza): bitta akt 6 969 602,79, to\'lov yo\'q', await sv('sverka ekrani ochiladi').then((x) => [x.aktlar?.map((y) => y.qqs_bilan), x.tolovlar]), [[QQS_BILAN], []]);
  mumkin('obyekt sahifasi: F-2 podvali (ustama=1)', await ol(men, 'obyektlar', { obyekt_id: S.o, ustama: 1 }), ESHIK);
  const px = await rpc('t2_zakazchik_obyektlar_v2', { ...T0, p_obyekt_id: S.o, p_ustama: true }); const po = px[0].f2.ustama_jami.podval;
  teng('podval (baza): transport, sklad, ИТОГО-1, прочие, страхование, НДС qo\'lda hisobga teng', [po.tr_mat, po.skl_mat, po.itogo1, po.prochie, po.strax, po.nds, po.vsego], [256500, 102600, 5639100, 563910, 19849.63, 746743.16, QQS_BILAN]);
  const qk = await sv(); const kuzSv = await rpc('t2_zakazchik_sverka_v1', { ...dArgs, p_actor_id: bKuz.id }); rost('sverka ham kuzatuvchiga summasiz', qk.ok && !JSON.stringify(kuzSv.aktlar).includes(String(QQS_BILAN)), kuzSv.aktlar, { nuqson: 'R-BUYURTMACHI-2 sverka summasi pul ruxsati yoq kuzatuvchiga ham boradi' });

  // ── Forma-3 va to'lov xabari
  mumkin('pudratchi bugalteri F-3 tuzadi', await kBug.yubor('/api/hujjat-nazorat', { amal: 'forma3-yarat', loyiha_id: S.loyiha, obyekt_id: S.o, shartnoma_id: S.sh, davr_boshi: '2026-12-01', davr_oxiri: '2026-12-31', akt_ids: [f2], raqam: 'F3-12' }));
  const f3 = await one(`select id, bajarilgan_f2_summa::float8 s from t2_forma3 where raqam = 'F3-12'`); teng("F-3 F-2 asosiga bog'landi (ustamasiz 5 280 000)", f3?.s, 5280000);
  const op2 = crypto.randomUUID(), tol = { amal: 'tolov_xabar', obyekt_id: S.o, forma3_id: f3?.id, summa: 2000000, sana: '2026-12-20', hujjat_raqam: 'PP-1' };
  const tArgs = { ...T0, p_obyekt_id: S.o, p_forma3_id: f3?.id ?? null, p_summa: 2000000, p_sana: '2026-12-20', p_hujjat_raqam: 'PP-1', p_izoh: null, p_operation_id: op2 };
  const tx = await men.yubor(T, { ...tol, operation_id: op2 }); mumkin("to'lov xabarini yuboradi", tx, ESHIK);
  const p1 = (await yokiBaza(tx, 't2_zakazchik_tolov_yoz_v1', tArgs)).id; teng("to'lov xabari takrori ikkinchi yozuv qilmaydi (baza)", [(await rpc('t2_zakazchik_tolov_yoz_v1', tArgs)).id, await soni('t2_tomon_tolov')], [p1, 1]);
  taqiq("kuzatuvchi to'lov xabari yubora olmaydi", await bKuz.yubor(T, tol));
  teng("pudratchi bugalteri xabarni ko'radi", mumkin('pudratchi: kelgan to\'lov xabarlari', await ol(kBug, 'tolovlar', { yonalish: 'menga' })).natija?.map((x) => [x.id, x.summa, x.holat]), [[p1, 2000000, 'xabar']]);
  teng("xabar tasdiqlanguncha to'lov yozilmaydi", await soni('t2_tolov'), 0);
  const tq = (k, b) => k.yubor(T, { amal: 'tolov_qaror', tolov_id: p1, ...b });
  taqiq("buyurtmachi o'z to'lovini o'zi tasdiqlay olmaydi", await tq(bBoss, { qaror: 'tasdiq' })); taqiq('pudratchi PTO tasdiqlay olmaydi', await tq(pto, { qaror: 'tasdiq' })); taqiq('begona tasdiqlay olmaydi', await tq(begona, { qaror: 'tasdiq' }));
  radKod('sababsiz rad etilmaydi', await tq(boss, { qaror: 'rad' }), 'SABAB_KERAK');
  mumkin("pudratchi rahbari to'lovni tasdiqlaydi", await tq(boss, { qaror: 'tasdiq' })); radKod('ikkinchi marta tasdiqlanmaydi', await tq(boss, { qaror: 'tasdiq' }), 'HOLAT');
  teng("to'lov aynan bir marta: 2 000 000, shartnomaga", await sql('select summa::float8 s, shartnoma_id::int sh, tur from t2_tolov'), [{ s: 2000000, sh: S.sh, tur: 'tolov' }]);
  b1 = await bugun(); teng("qarz = 6 969 602,79 - 2 000 000 = 4 969 602,79", [b1?.tolangan?.summa, b1?.qarz], [2000000, 4969602.79]);
  radKod("tasdiqlangan to'lov xabari qaytarib olinmaydi", await men.yubor(T, { amal: 'tolov_xabar_bekor', tolov_id: p1 }), /HOLAT/);

  // ── savol (RFI) va qator izohi
  const savol = { amal: 'murojaat_yarat', aloqa_id: al, turi: 'savol', sarlavha: 'Beton markasi qaysi?', matn: 'M300 mi?' };
  mumkin('obyekt bo\'yicha savol beradi', await men.yubor(T, { ...savol, obyekt_id: S.o }), ESHIK);
  const m1 = mumkin('umumiy savol beradi (obyektsiz)', await men.yubor(T, savol)).id; taqiq('kuzatuvchi savol yubora olmaydi', await bKuz.yubor(T, savol)); taqiq('begona shu aloqada yoza olmaydi', await begona.yubor(T, savol));
  mumkin('pudratchi PTO javob beradi', await pto.yubor(T, { amal: 'murojaat_javob', murojaat_id: m1, matn: 'Ha, M300' })); taqiq("ijrochi savolni o'zi yopa olmaydi", await pto.yubor(T, { amal: 'murojaat_qaror', murojaat_id: m1, qaror: 'yopish' }));
  mumkin('buyurtmachi savolni yopadi', await men.yubor(T, { amal: 'murojaat_qaror', murojaat_id: m1, qaror: 'yopish' }));
  const aq = (await one('select id from t2_akt_qator where akt_id = $1 and qator_id = $2', [f2, S.ishA.id])).id;
  mumkin('F-2 qatoriga izoh yozadi', await men.yubor(T, { amal: 'qator_izoh', manba_jadval: 't2_akt_qator', manba_id: aq, aloqa_id: al, matn: 'Hajm dalili?' }));
  mumkin("qator izohlarini o'qiydi", await ol(men, 'izohlar', { akt_id: f2, aloqa_id: al }), ESHIK); rost("pudratchi izohni ko'radi", JSON.stringify(mumkin("pudratchi izohlarni o'qiydi", await ol(pto, 'izohlar', { akt_id: f2, aloqa_id: al }))).includes('Hajm dalili?'));

  // ── begona ma'lumot: smeta narxi, ombor, fakt, moliya, boshqa aloqa, K nomidan yozish
  taqiq('pudratchi smetasi (narx) yopiq', await men.jadval('t2_qator', `obyekt_id=eq.${S.o}`)); taqiq('pudratchi F-2 qatorlari jadvaldan yopiq', await men.jadval('t2_akt_qator', `akt_id=eq.${f2}`));
  for (const [j, f] of [['t2_qator', `obyekt_id=in.(${S.o})`], ['t2_akt_qator', `akt_id=in.(${f2})`], ['t2_qator_holat', `obyekt_id=in.(${S.o})`]]) teng(`${j}: filtrni aylantirib ham begona qator kelmaydi`, (await men.jadval(j, f)).j.qatorlar ?? [], []);
  taqiq('pudratchi kompaniyasi raqami bilan o\'qish', await men.jadval('t2_obyekt', `kompaniya_id=eq.${S.K.id}`, { kompaniya_id: S.K.id })); taqiq('obyekt moliyasi (tannarx) yopiq', await men.ol('/api/object-financials', { obyektlar: S.o }));
  taqiq('pudratchi ombori yopiq', await men.soro('ombor_qoldiq', { kompaniya_id: S.K.id, sklad_id: S.sklad }));
  taqiq('pudratchi obyektiga fakt yoza olmaydi', await men.yoz('fakt_yoz_v2', { obyekt_id: S.o, sana: '2026-12-10', qatorlar: [{ qator_id: S.ishA.id, hajm: 1 }] }));
  taqiq('pudratchi nomidan hujjat yubora olmaydi', await men.yubor(T, { amal: 'taqdim_yarat', kompaniya_id: S.K.id, aloqa_id: al, resurs: 'f2', manba_id: S.f2 }));
  taqiq("o'ziga fakt ruxsatini o'zi bera olmaydi", await bBoss.yubor(T, { amal: 'grant_saqla', aloqa_id: al, grantlar: [{ resurs: 'fakt', amallar: ['korish'], obyekt_id: S.o }] }));
  taqiq("boshqa tomon (texnazorat) aloqasini ko'ra olmaydi", await ol(men, 'aloqa', { aloqa_id: S.aloqa.T })); taqiq('begona kompaniya F-2 ni ocholmaydi', await ol(begona, 'taqdim', { taqdim_id: t2 }));
  teng("pudratchi fakti o'zgarmadi", await soni('t2_akt', "tur = 'fakt'"), 3);

  // ── ruxsat olib tashlansa darrov yopiladi
  await qadam('ruxsatni bekor qilish', async () => {
    const g = (await one(`select id from t2_tomon_grant where aloqa_id = $1 and resurs = 'f2' and holat = 'faol'`, [al])).id; mumkin('pudratchi F-2 ruxsatini bekor qiladi', await boss.yubor(T, { amal: 'grant_bekor', grant_id: g }));
    teng("ro'yxatda F-2 qolmaydi", (await ol(men, 'obyektlar')).j.natija?.[0]?.f2 ?? null, null);
    mumkin('pudratchi ruxsatni qaytaradi', await boss.yubor(T, { amal: 'grant_saqla', aloqa_id: al, grantlar: [{ resurs: 'f2', amallar: ['korish', 'tafsilot'], obyekt_id: S.o }] }));
  });

  // ── qabul qilingan F-2 muzlaganmi: pudratchi keyin ustama foizini o'zgartiradi
  mumkin('pudratchi yangi ustama koeffitsienti qo\'shadi (риск 5%)', await pto.yoz('nakrutka_koef_saqla', { shartnoma_id: S.sh, koef_kod: 'РИСК', qiymat: 5 }));
  const d2 = (await ol(men, 'taqdim', { taqdim_id: t2 })).j; teng('qabul qilingan F-2 summasi o\'zgarmaydi (6 969 602,79)', d2.mijoz_jami?.qqs_bilan, QQS_BILAN, { nuqson: 'R-BUYURTMACHI-3 smeta podvali yoq obyektda tasdiqlangan F-2 foizlari muzlamaydi: jami keyin ozgaradi, butunlik_ok=true' });
  mumkin("shartnoma koeffitsientini ikkinchi marta o'zgartirish", await pto.yoz('nakrutka_koef_saqla', { shartnoma_id: S.sh, koef_kod: 'РИСК', qiymat: 0 }), { nuqson: 'R-BUYURTMACHI-4 shartnoma darajasidagi mavjud koeffitsient ozgarmaydi: 409 (23505)' });
});
