// SUBPUDRATCHI (P): topshirilgan ish -> oylik akt / kunlik hisobot -> yuborish -> qaror -> to'lov holati; keyin kelishuv (qamrov) -> o'z obyektida F-2 -> bosh pudratchiga yuborish.
// Ish C (Gisht terish) 8 m3 x 800 000 = 6 400 000 (QQS siz). Ish B (Qolip) 8 m2 kelishuv orqali 950 000 dan. Bosh pudratchi narxi (C 1 000 000, resurs 2 500) P ga hech qayerda ko'rinmasligi shart.
import { readFileSync } from 'node:fs';
import { rolSinovi } from '../lib/rol-sinovi.mjs';

await rolSinovi('subpudratchi', async ({ S, kim, mumkin, taqiq, radKod, teng, rost, one, sql, rpc, uuid, qadam }) => {
  const C = S.ishC.id; const o = S.o; const aloqa_id = S.aloqa.P; const n = (x) => (x == null ? null : Number(x));
  const [boss, pto, prorab, usta, bugalter, kuz] = ['boss', 'pto', 'prorab', 'usta', 'bugalter', 'kuzatuvchi'].map((r) => kim('P', r));
  const [kPto, kBoss, kBux] = ['pto', 'boss', 'bugalter'].map((r) => kim('K', r)); const X = kim('X', 'boss');
  const T = (w, amal, b = {}) => w.yubor('/api/tomon', { amal, ...b }); const O = (w, bolim, q = {}) => w.ol('/api/tomon', { bolim, ...q });
  const pul = async (id) => n((await one(`select sum(hajm * narx) v from t2_sub_akt_qator where sub_akt_id = $1`, [id])).v);
  /** Ma'lum shlyuz nuqsoni (R-SUB-1, R-BPSUB-1) keyingi qadamlarni to'smasin: shlyuz ruxsatdan 403 bersa, AYNAN shu buyruqning SQL funksiyasi chaqiriladi. Nuqson tuzalgach yo'l shlyuzniki. */
  const yoki = async (r, nom, w, a) => { if (r.j?.code !== 'PERMISSION_DENIED') return r; try { return { status: 200, j: await rpc(nom, { p_actor_id: w.id, p_kompaniya_id: w.kid, ...a }) }; } catch (e) { return { status: e.code === '42501' ? 403 : 500, j: { ok: false, code: 'SQL_' + e.code, error: e.message } }; } };
  const aktYoz = async (w, b) => yoki(await T(w, 'sub_akt_yoz', { aloqa_id, obyekt_id: o, ...b }), 't2_sub_akt_yoz_v1', w, { p_aloqa_id: aloqa_id, p_obyekt_id: o, p_oy: b.oy ?? null, p_qatorlar: b.qatorlar, p_akt_id: b.akt_id ?? null, p_raqam: b.raqam ?? null, p_izoh: null, p_operation_id: b.operation_id ?? uuid() });
  const kunQaror = async (w, b) => yoki(await T(w, 'sub_kun_qaror', b), 't2_sub_kun_qaror_v1', w, { p_qator_id: b.qator_id, p_kun_operation_id: b.kun_operation_id, p_qaror: b.qaror, p_sabab: b.sabab ?? null });

  /** Begona obyekt: shlyuz 403 yoki SQL «obyekt topilmadi» — ikkalasi ham yopiq. */ const yopiq = (nom, r) => rost(nom, r.status === 403 || ['OBYEKT_YOQ', 'TOPILMADI'].includes(r.j?.code), r);
  /** Amal reestri (ekran tugmasi/yordamchi) shu amalni qaysi ruxsat bilan ochadi va rolda u bormi. */ const amalOchiqmi = async (kalit, rol) => { const cap = new RegExp(`kalit: '${kalit.replace('.', '\\.')}'[^\n]*?capability: '([^']+)'`).exec(readFileSync(new URL('../../../frontend/src/lib/reestr/amal.ts', import.meta.url), 'utf8'))[1]; return (await one(`select $1 = any(public.t2_role_permissions_v2($2)) v`, [cap, rol])).v; };

  // ── 1. Ish topshirilguncha hech narsa yo'q; K tomoni (sahna): shartnoma + 8 m3 dan 800 000
  teng("topshirilguncha ish ro'yxati bo'sh", (await O(boss, 'sub_ishlarim')).j.ishlar, []);
  const sh = mumkin('K: subpudrat shartnomasi (sahna)', await kPto.yoz('shartnoma_saqla_v2', { malumot: { raqam: 'SUB-1', nom: 'Gisht subpudrat', turi: 'subpudrat', loyiha_id: S.loyiha, summa_bez_nds: 6400000, nds: 768000, jami_nds_bilan: 7168000, asosiy: false },
    tomonlar: [{ rol: 'pudratchi', nom: S.K.nom, inn: S.K.inn }, { rol: 'subpudratchi', nom: S.P.nom, inn: S.P.inn, tomon_kompaniya_id: S.P.id }], obyektlar: [o] })).id;
  mumkin('K: C 8 m3 topshirildi (sahna)', await T(kPto, 'sub_topshir', { aloqa_id, obyekt_id: o, shartnoma_id: sh, qqs_foiz: 12, qatorlar: [{ qator_id: C, hajm: 8, narx: 800000 }] }));
  const ish = mumkin('PTO topshirilgan ishni ko\'radi', await O(pto, 'sub_ishlarim')).ishlar; const t = ish[0].id;
  teng('faqat bitta ish, kelishilgan narx bilan', ish.map((i) => [i.nom, i.hajm, i.narx, i.qqs_foiz, i.qabul_hajm]), [['Gisht terish', 8, 800000, 12, 0]]);
  for (const w of [prorab, bugalter, kuz]) mumkin(`${w.nom} ish ro'yxatini ko'radi`, await O(w, 'sub_ishlarim'));
  // usta ro'li narx.read siz (t2_role_permissions_v2): ish hajmini ko'radi, kelishilgan narxni emas
  const uIsh = mumkin('usta ishini ko\'radi', await O(usta, 'sub_ishlarim')).ishlar;
  rost('ustaga kelishilgan narx berilmaydi (narx.read yo\'q)', uIsh.length === 1 && uIsh[0].narx == null, uIsh, { nuqson: 'R-SUB-3 sub_* o\'qishlari narx.read ni tekshirmaydi: usta kelishilgan narxni ko\'radi' });

  // ── 2. 1-oy (2026-11) oylik akt: 3 m3 -> K tuzatishga qaytaradi -> 2.5 m3 -> qabul
  mumkin('PTO oylik akt yozadi (shlyuz)', await T(pto, 'sub_akt_yoz', { aloqa_id, obyekt_id: o, oy: '2026-11-01', raqam: 'SHLYUZ', qatorlar: [{ topshiriq_id: t, hajm: 0.5 }] }), { nuqson: 'R-SUB-1 shlyuz obyekt_id egasini (K) talab qiladi: subpudratchi aktni umuman yoza olmaydi' });
  mumkin('prorab obyekt bo\'yicha savol yozadi (shlyuz)', await T(prorab, 'murojaat_yarat', { aloqa_id, turi: 'savol', sarlavha: 'Gisht markasi qaysi?', obyekt_id: o }), { nuqson: 'R-SUB-1 shlyuz obyekt_id egasini (K) talab qiladi: obyektga bog\'langan murojaat ham rad' });
  await sql(`delete from t2_sub_akt where raqam = 'SHLYUZ'`); // nuqson tuzalgach yuqoridagi sinov akti hisobga aralashmasin
  const op1 = uuid(); const yuk1 = { oy: '2026-11-01', raqam: 'P-11', qatorlar: [{ topshiriq_id: t, hajm: 3 }], operation_id: op1 };
  taqiq('kuzatuvchi akt yoza olmaydi', await aktYoz(kuz, { ...yuk1, operation_id: uuid() })); taqiq('bugalter akt yoza olmaydi', await aktYoz(bugalter, { ...yuk1, operation_id: uuid() }));
  radKod('8 m3 dan ortiq akt rad (8.5)', await aktYoz(pto, { oy: '2026-11-01', qatorlar: [{ topshiriq_id: t, hajm: 8.5 }] }), 'QATOR_NOTOGRI');
  teng('radlardan keyin akt yo\'q', (await one(`select count(*)::int n from t2_sub_akt`)).n, 0);
  const a1 = mumkin('PTO akt qoralamasi 3 m3', await aktYoz(pto, yuk1)).id;
  teng('takror operation_id — o\'sha akt', [(await aktYoz(pto, yuk1)).j.id, (await one(`select count(*)::int n from t2_sub_akt`)).n], [a1, 1]);
  const kelgan0 = mumkin('K kelgan aktlarni o\'qiydi', await O(kPto, 'sub_aktlar', { yonalish: 'kelgan' })).aktlar;
  teng('qoralama K ga ko\'rinmaydi', kelgan0, []); taqiq('K qoralamani id bilan ocha olmaydi', await O(kPto, 'sub_akt', { sub_akt_id: a1 }));
  for (const w of [usta, kuz, bugalter]) taqiq(`${w.nom} aktni yubora olmaydi`, await T(w, 'sub_akt_yubor', { sub_akt_id: a1 }));
  taqiq('prorab aktni yubora olmaydi (taqdim: PTO va yuqori)', await T(prorab, 'sub_akt_yubor', { sub_akt_id: a1 }));
  const kap = await amalOchiqmi('sub.akt_yubor', 'prorab'); rost('«Yuborish» prorabga faqat server qabul qilsa ochiq', !kap, { amal_reestri_prorabga_ochiq: kap, server: 'ROL_YETARLI_EMAS' }, { nuqson: 'R-SUB-4 «Bosh pudratchiga yuborish» prorabga ochiq (f2.prepare), server esa rad etadi' });
  const opY = uuid(); let tq = mumkin('PTO aktni yuboradi', await T(pto, 'sub_akt_yubor', { sub_akt_id: a1, operation_id: opY })).id;
  teng('takror yuborish — o\'sha taqdim', [(await T(pto, 'sub_akt_yubor', { sub_akt_id: a1, operation_id: opY })).j.id, (await one(`select count(*)::int n from t2_tomon_taqdim where resurs = 'sub_akt'`)).n], [tq, 1]);
  teng('taqdim summasi 3 x 800 000', n((await one(`select summa v from t2_tomon_taqdim where id = $1`, [tq])).v), 2400000);
  radKod('yuborilgan akt tahrirlanmaydi', await aktYoz(pto, { akt_id: a1, oy: '2026-11-01', qatorlar: [{ topshiriq_id: t, hajm: 4 }] }), 'HOLAT');
  taqiq('P o\'z aktiga o\'zi qaror chiqara olmaydi', await T(boss, 'sub_qaror', { taqdim_id: tq, qaror: 'qabul' }));
  mumkin('K tuzatishga qaytaradi (sahna)', await T(kPto, 'sub_qaror', { taqdim_id: tq, qaror: 'tuzatish', izoh: 'Olchovda 2.5 m3' }));
  const qay = mumkin('P qaror izohini ko\'radi', await O(pto, 'sub_aktlar', { yonalish: 'yuborilgan' })).aktlar[0]; teng('holat va izoh', [qay.holat, qay.qaror_izoh], ['tuzatish', 'Olchovda 2.5 m3']);
  mumkin('prorab hajmni 2.5 ga tuzatadi', await aktYoz(prorab, { akt_id: a1, oy: '2026-11-01', qatorlar: [{ topshiriq_id: t, hajm: 2.5 }] }));
  tq = mumkin('PTO qayta yuboradi', await T(pto, 'sub_akt_yubor', { sub_akt_id: a1 })).id;
  teng('eski narx, yangi hajm: 2.5 x 800 000', await pul(a1), 2000000);
  mumkin('K qabul qiladi (sahna)', await T(kPto, 'sub_qaror', { taqdim_id: tq, qaror: 'qabul' }));
  radKod('qabul qilingan aktni qaytarib ololmaydi', await T(pto, 'sub_akt_qaytar', { sub_akt_id: a1, sabab: 'xato' }), 'HOLAT');

  // ── 3. To'lov holati (hali to'lanmagan): ma'lum 0, «ochilmagan» emas
  const tl0 = mumkin('bugalter to\'lov holatini ko\'radi', await O(bugalter, 'sub_tolov')).aktlar[0];
  teng('qabul 2 000 000, QQS 12 %, ruxsat ochiq', [tl0.jami_qqs_siz, tl0.shartnoma_qabul_qqs_siz, tl0.qqs_foiz, tl0.ruxsat], [2000000, 2000000, 12, true]);
  teng('to\'lov kiritilmagan = 0 (qarz 2 240 000)', tl0.tolangan, 0, { nuqson: 'R-SUB-2 to\'lov yo\'q bo\'lsa tolangan = null: ekran qarz o\'rniga «To\'lov ma\'lumoti ochilmagan» deydi' });

  // ── 4. 2-oy (2026-12): kunlik hisobot 2 + 1.5 + 1; K 2 tasini qabul, 1 tasini rad qiladi -> akt 3.5 m3
  const kop = [uuid(), uuid(), uuid()]; const kun = (w, sana, hajm, operation_id = uuid()) => T(w, 'sub_kun_hisobot', { topshiriq_id: t, sana, hajm, operation_id });
  const k1 = mumkin('prorab kunlik 2 m3', await kun(prorab, '2026-12-10', 2, kop[0])); const a2 = k1.sub_akt_id;
  mumkin('usta kunlik 1.5 m3', await kun(usta, '2026-12-11', 1.5, kop[1])); mumkin('usta kunlik 1 m3', await kun(usta, '2026-12-12', 1, kop[2]));
  teng('takror kunlik ikkinchi yozuv yaratmaydi', [(await kun(prorab, '2026-12-10', 2, kop[0])).j.qayta, (await one(`select jsonb_array_length(kunlik) n from t2_sub_akt_qator where sub_akt_id = $1`, [a2])).n], [true, 3]);
  taqiq('kuzatuvchi kunlik yoza olmaydi', await kun(kuz, '2026-12-12', 0.1)); taqiq('bugalter kunlik yoza olmaydi', await kun(bugalter, '2026-12-12', 0.1)); taqiq('begona X kunlik yoza olmaydi', await kun(X, '2026-12-12', 0.1));
  radKod('qoldiqdan ortiq: 2.5 + 4.5 + 1.1 > 8', await kun(usta, '2026-12-13', 1.1), 'HAJM_ORTIQ'); radKod('qabul qilingan noyabrga kunlik yozilmaydi', await kun(usta, '2026-11-15', 0.5), 'HOLAT'); radKod('kelajak sanasi rad', await kun(usta, '2099-01-10', 0.5), 'SANA_OYDAN_TASHQARI');
  teng('kelajak sanasi bo\'sh akt qoldirmadi', (await one(`select count(*)::int n from t2_sub_akt`)).n, 2);
  radKod('K qarorigacha akt yuborilmaydi', await T(pto, 'sub_akt_yubor', { sub_akt_id: a2 }), 'SUB_KUN_QABUL_KERAK'); radKod('qarorgacha aktga to\'ldirilmaydi', await T(prorab, 'sub_akt_qabulli', { sub_akt_id: a2 }), 'KUTILMOQDA');
  taqiq('P o\'z kunligini o\'zi qabul qila olmaydi', await kunQaror(pto, { qator_id: k1.qator_id, kun_operation_id: kop[0], qaror: 'qabul' }));
  for (const [i, qaror, sabab] of [[0, 'qabul'], [1, 'qabul'], [2, 'rad', 'Chok notekis']]) mumkin(`K kunlikka qaror: ${qaror} (sahna)`, await kunQaror(kPto, { qator_id: k1.qator_id, kun_operation_id: kop[i], qaror, sabab }));
  const nav = mumkin('usta qarorlarni ko\'radi', await O(usta, 'sub_kun_navbat', { sub_akt_id: a2 })).qatorlar[0];
  teng('qarorlar, sabab va qabul jami', [nav.kunlar.map((x) => x.qaror), nav.kunlar[2].sabab, nav.qabul_jami], [['qabul', 'qabul', 'rad'], 'Chok notekis', 3.5]);
  mumkin('prorab aktni qabul qilinganlardan to\'ldiradi', await T(prorab, 'sub_akt_qabulli', { sub_akt_id: a2 }));
  const tqB = mumkin('PTO dekabr aktini yuboradi', await T(pto, 'sub_akt_yubor', { sub_akt_id: a2 })).id;
  taqiq('prorab yuborilgan aktni qaytarib ololmaydi', await T(prorab, 'sub_akt_qaytar', { sub_akt_id: a2 })); mumkin('PTO qaytarib oladi', await T(pto, 'sub_akt_qaytar', { sub_akt_id: a2, sabab: 'Raqam qo\'shiladi' }));
  radKod('qaytarilgan taqdimni K qabul qila olmaydi', await T(kPto, 'sub_qaror', { taqdim_id: tqB, qaror: 'qabul' }), 'HOLAT');
  const tq2 = mumkin('PTO qayta yuboradi (dekabr)', await T(pto, 'sub_akt_yubor', { sub_akt_id: a2 })).id; mumkin('K qabul qiladi (dekabr, sahna)', await T(kBoss, 'sub_qaror', { taqdim_id: tq2, qaror: 'qabul' }));
  // ── 5. Jamlanish: 2.5 + 3.5 = 6 m3 = 4 800 000; QQS 576 000; 5 376 000; to'landi 2 100 000 -> qarz 3 276 000
  const i2 = (await O(pto, 'sub_ishlarim')).j.ishlar[0]; teng('qabul 6, qoldiq 2', [i2.qabul_hajm, i2.hajm - i2.qabul_hajm - i2.kutilayotgan_hajm], [6, 2]);
  radKod('ikki oydan keyin 2.5 m3 ortiqcha', await aktYoz(pto, { oy: '2026-12-01', qatorlar: [{ topshiriq_id: t, hajm: 2.5 }] }), 'QATOR_NOTOGRI');
  const xul = mumkin('dekabr xulosasi', await O(bugalter, 'sub_oy_xulosa', { oy: '2026-12-01' })); teng('dekabr: 3.5 x 800 000, 2 qabul, 1 rad', [xul.aktlar.length, xul.aktlar[0].summa_qqs_siz, xul.aktlar[0].qabul, xul.aktlar[0].rad, xul.subpudratchilar[0].summa_qqs_siz], [1, 2800000, 2, 1, 2800000]);
  taqiq('P bugalteri K shartnomasiga to\'lov kirita olmaydi', await bugalter.yoz('tolov_yoz', { shartnoma_id: sh, summa: 9000000, sana: '2026-12-20' }));
  mumkin('K bugalteri 2 100 000 to\'laydi (sahna)', await kBux.yoz('tolov_yoz', { shartnoma_id: sh, summa: 2100000, sana: '2026-12-20', obyekt_id: o }));
  const tl = (await O(bugalter, 'sub_tolov')).j.aktlar; teng('to\'lov holati ikki akt', tl.map((x) => [x.jami_qqs_siz, x.shartnoma_qabul_qqs_siz, x.tolangan]), [[2800000, 4800000, 2100000], [2000000, 4800000, 2100000]]);
  teng('qarz (QQS bilan)', tl[0].shartnoma_qabul_qqs_siz + tl[0].shartnoma_qabul_qqs_siz * tl[0].qqs_foiz / 100 - tl[0].tolangan, 3276000);

  // ── 6. Kelishuv yo'li: B 8 m2, K taklifi 0.9 koef (900 000) -> P qarshi 950 000 -> K qabul -> o'z obyekti -> F-2 5 m2 -> yuborish
  const B = S.ishB.id; const qm = mumkin('K taklif tuzadi (sahna)', await T(kPto, 'sub_qamrov_saqla', { aloqa_id, obyekt_id: o, usul: 'koef', param: { k: 0.9 }, qatorlar: [{ qator_id: B, hajm: 8 }], qqs_foiz: 12 })).id;
  taqiq('qoralama taklif P ga ko\'rinmaydi', await O(pto, 'sub_qamrov', { qamrov_id: qm })); mumkin('K taklifni yuboradi (sahna)', await T(kBoss, 'sub_qamrov_yubor', { qamrov_id: qm }));
  const tk = mumkin('PTO taklifni ko\'radi', await O(pto, 'sub_qamrov', { qamrov_id: qm })); teng('taklif: 8 m2 x 900 000; koeffitsient yashirin', [tk.versiyalar[0].qatorlar[0].ish_narx, tk.versiyalar[0].qatorlar[0].summa, tk.versiyalar[0].param, tk.qamrov.sozlama], [900000, 7200000, {}, null]);
  const jv = (w, versiya, javob, b = {}) => T(w, 'sub_qamrov_javob', { qamrov_id: qm, versiya, javob, ...b });
  for (const w of [prorab, usta, bugalter, kuz]) taqiq(`${w.nom} taklifga javob bera olmaydi`, await jv(w, 1, 'qabul')); taqiq('X begona taklifga javob bera olmaydi', await jv(X, 1, 'qabul'));
  radKod('o\'zgarishsiz qarshi taklif rad', await jv(pto, 1, 'qarshi', { narxlar: [{ qator_id: B, narx: 900000 }] }), 'OZGARISH_YOQ');
  const opJ = uuid(); mumkin('PTO qarshi taklif 950 000', await jv(pto, 1, 'qarshi', { narxlar: [{ qator_id: B, narx: 950000 }], operation_id: opJ })); teng('takror qarshi taklif yangi versiya ochmaydi', [(await jv(pto, 1, 'qarshi', { narxlar: [{ qator_id: B, narx: 950000 }], operation_id: opJ })).j.qayta, (await one(`select max(raqam) n from t2_sub_qamrov_versiya where qamrov_id = $1`, [qm])).n], [true, 2]);
  radKod('o\'z qarshi taklifini o\'zi qabul qila olmaydi', await jv(boss, 2, 'qabul'), 'NAVBAT_EMAS'); mumkin('K qarshi taklifni qabul qiladi (sahna)', await T(kPto, 'sub_qamrov_javob', { qamrov_id: qm, versiya: 2, javob: 'qabul' }));
  const oy = mumkin('kelishuvlar ro\'yxati', await O(pto, 'sub_qamrovlar')).qamrovlar[0].oyna_obyekt_id;
  const oq = mumkin('o\'z obyekti smetasi', await pto.jadval('t2_qator', `obyekt_id=eq.${oy}`)).qatorlar; const bl = oq.find((q) => q.tur === 'bl'); const rs = oq.filter((q) => q.tur === 'rs');
  teng('o\'z smetasi: 8 m2, jami 7 600 000', [n(bl.hajm), rs.reduce((s, q) => s + n(q.summa), 0)], [8, 7600000]);
  mumkin('prorab o\'z obyektida fakt 5 m2', await prorab.yoz('fakt_yoz_v2', { obyekt_id: oy, sana: '2026-12-15', qatorlar: [{ qator_id: bl.id, hajm: 5 }] }));
  radKod('kelishilgan 8 dan ortiq fakt (5 + 3.5) rad', await prorab.yoz('fakt_yoz_v2', { obyekt_id: oy, sana: '2026-12-16', qatorlar: [{ qator_id: bl.id, hajm: 3.5 }] }), 'BAZA_QOIDA');
  const f2 = mumkin('PTO F-2 tuzadi', await pto.yoz('akt_yarat_v2', { obyekt_id: oy, oy: '2026-12-01', raqam: 'PF-12', qatorlar: [{ qator_id: bl.id, certified_quantity: 5, price_intentionally_absent: true }, ...rs.map((q) => ({ qator_id: q.id, certified_quantity: 5 * n(q.norma), certified_unit_price: n(q.narx), certified_amount: 5 * n(q.norma) * n(q.narx) }))] })).akt_id;
  const f2yub = (w) => T(w, 'sub_f2_yubor', { qamrov_id: qm, f2_akt_id: f2 }); radKod('tasdiqlanmagan F-2 yuborilmaydi', await f2yub(pto), 'F2_TASDIQLANMAGAN');
  for (const [w, to_status] of [[pto, 'submitted'], [boss, 'checked'], [boss, 'approved']]) mumkin(`F-2 ${to_status}`, await w.yoz('akt_lifecycle_transition_v1', { akt_id: f2, to_status, kutilgan_versiya: (await one(`select versiya from t2_akt where id = $1`, [f2])).versiya }));
  for (const w of [prorab, bugalter, kuz]) taqiq(`${w.nom} F-2 ni yubora olmaydi`, await f2yub(w));
  const fy = mumkin('PTO F-2 ni bosh pudratchiga yuboradi', await f2yub(pto)); teng('5 x 950 000 = 4 750 000; QQS bilan 5 320 000', [fy.summa_qqs_siz, fy.summa_qqs_bilan], [4750000, 5320000]);
  teng('takror yuborish ikkinchi akt ochmaydi', [(await f2yub(pto)).j.sub_akt_id, (await one(`select count(*)::int n from t2_sub_akt where f2_akt_id = $1`, [f2])).n], [fy.sub_akt_id, 1]);
  mumkin('K F-2 aktini qabul qiladi (sahna)', await T(kPto, 'sub_qaror', { taqdim_id: fy.taqdim_id, qaror: 'qabul' }));
  const jr = mumkin('bugalter kelishuv hisob-kitobi', await O(bugalter, 'sub_qamrov_jarayon', { qamrov_id: qm })); teng('hisob-kitob: qabul 5 320 000; shartnoma bog\'lanmagan — sabab aytiladi', [jr.aktlar[0].jami_qqs_bilan, jr.tolangan, jr.tolov_sabab, jr.bp_xarajat], [5320000, null, 'SHARTNOMA_YOQ', null]);

  // ── 7. SIR: P ning barcha o'qishlarida K narxi, marjasi va boshqa ishlari yo'q; begona X hech narsa ko'rmaydi
  const SIR = new Set([2500, 1000000, 8000000, 1760000, 17600000, 20000000, 22560000, 10560000, 12000000, 500000, 1000000000, 1120000000]); // C/A/B smeta narxlari va jami, K F-2 si, buyurtmachi shartnomasi (2 000 000 — P ning o'z akti ham)
  const NOM = /Beton quyish|Beton M300|Armatura|F2-11|"SH-1"|Sinov Buyurtmachi|"(marja|smeta_narx|bp_summa|bp_nk|k)":/;
  const sirlar = (j) => { const s = []; const yur = (v) => { if (v && typeof v === 'object') Object.values(v).forEach(yur); else if (v != null && v !== '' && SIR.has(Number(v))) s.push(Number(v)); }; yur(j); const m = NOM.exec(JSON.stringify(j)); if (m) s.push(m[0]); return s; };
  rost('skaner ishlaydi: K ning o\'zi narxni ko\'radi', sirlar((await kPto.jadval('t2_qator', `obyekt_id=eq.${o}`)).j).includes(2500));
  const yollar = [['aloqalar'], ['aloqa', { aloqa_id }], ['taqdimlar'], ['taqdim', { taqdim_id: tq2 }], ['taqdim', { taqdim_id: fy.taqdim_id }], ['obyektlar'], ['bugun'], ['hamkorlar'], ['tolovlar'], ['sub_ishlarim'], ['sub_aktlar', { yonalish: 'yuborilgan' }], ['sub_akt', { sub_akt_id: a1 }], ['sub_akt', { sub_akt_id: fy.sub_akt_id }], ['sub_tolov'], ['sub_zanjir', { aloqa_id }],
    ['sub_kun_navbat'], ['sub_kun_navbat', { sub_akt_id: a2 }], ['sub_oy_xulosa', { oy: '2026-12-01' }], ['sub_qamrovlar'], ['sub_qamrov', { qamrov_id: qm }], ['sub_qamrov_jarayon', { qamrov_id: qm }], ['sub_qamrov_rekvizit', { qamrov_id: qm }]];
  const topildi = []; for (const w of [boss, bugalter]) for (const [b, q] of yollar) { const r = await O(w, b, q); if (r.status !== 200 || r.j.ok === false) topildi.push([b, 'ochilmadi', r.j]); const s = sirlar(r.j); if (s.length) topildi.push([w.nom, b, s]); }
  teng(`${yollar.length} ta o'qishda (boss, bugalter) K narxi/marjasi/boshqa ishi yo'q`, topildi, []);
  const oynaS = await boss.jadval('t2_qator', `obyekt_id=eq.${oy}`); teng('o\'z obyekti smetasida ham K narxi yo\'q', sirlar(oynaS.j), []);
  await qadam('begona o\'qishlar', async () => {
    taqiq('K marjasi (sub_qamrov_hisob) P ga yopiq', await O(boss, 'sub_qamrov_hisob', { qamrov_id: qm })); yopiq('K subpudrat boshqaruvi P ga yopiq', await O(boss, 'sub_boshqaruv', { obyekt_id: o }));
    for (const [j, f] of [['t2_qator', `obyekt_id=eq.${o}`], ['t2_akt', `id=eq.${S.f2}`], ['t2_shartnoma', `id=eq.${S.sh}`]]) { const r = await boss.jadval(j, f); rost(`K ${j} P ga yopiq`, r.status === 403 || (r.j.qatorlar ?? []).length === 0, r); }
    taqiq('P boss K nomidan o\'qiy olmaydi', await O(boss, 'sub_boshqaruv', { obyekt_id: o, kompaniya_id: S.K.id })); taqiq('P K ning F-2 sini o\'zgartira olmaydi', await pto.yoz('akt_lifecycle_transition_v1', { akt_id: S.f2, to_status: 'cancelled', kutilgan_versiya: 6 }));
    yopiq('P o\'ziga K ishini topshira olmaydi', await T(boss, 'sub_topshir', { aloqa_id, obyekt_id: o, qatorlar: [{ qator_id: S.ishA.id, narx: 1 }] }));
    for (const [b, q] of [['sub_akt', { sub_akt_id: a1 }], ['sub_zanjir', { aloqa_id }], ['sub_qamrov', { qamrov_id: qm }], ['sub_qamrov_jarayon', { qamrov_id: qm }], ['sub_kun_navbat', { sub_akt_id: a2 }]]) taqiq(`X: ${b} yopiq`, await O(X, b, q));
    teng('X ro\'yxatlari bo\'sh', [(await O(X, 'sub_ishlarim')).j.ishlar, (await O(X, 'sub_tolov')).j.aktlar, (await O(X, 'sub_aktlar', { yonalish: 'yuborilgan' })).j.aktlar], [[], [], []]);
  });
});
