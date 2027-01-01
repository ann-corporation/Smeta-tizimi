// QABUL QILINGAN F-2 SUMMASI MUZLAYDI (egasi 2026-12-31: «F-2 qabul qilingach, summasi o'zgarmasin»). Smeta podvali YO'Q obyekt: foiz shartnomadan.
// Noyabr F-2 (sahna, standart foiz): 22 560 000 -> ustamali 28 550 546,32 -> QQS bilan 31 976 611,88. Keyin foizlar o'zgartiriladi va HAR BIR ko'rinish o'lchanadi.
// Har "o'zgarmadi" yonida o'zgarishi SHART bo'lgan raqam ham tekshiriladi (smeta, qoralama): foiz haqiqatan o'zgargani isboti.
import { rolSinovi } from '../lib/rol-sinovi.mjs';
import { kaskad, nkBirlash, matn } from '../lib/pto-oracle.mjs';

const T = '/api/tomon'; const son = (x) => (x == null ? null : Number(x));
const kas = (chel, mat, nk = {}) => { const k = kaskad({ chel: BigInt(chel) * 100n, mat: BigInt(mat) * 100n }, nkBirlash(nk)); return [k.itogo4, k.qqs_bilan].map((x) => Number(matn(x))); };
const yig = (...l) => l.reduce((a, b) => a.map((x, i) => Math.round((x + b[i]) * 100) / 100));
const NOY = [28550546.32, 31976611.88];

await rolSinovi('F-2 muzlashi', async ({ S, kim, mumkin, radKod, teng, rost, one, sql, rpc, qadam, uuid }) => {
  const K = S.K.id, pto = kim('K', 'pto'), boss = kim('K', 'boss'), buyurtmachi = kim('B', 'buyurtmachi'), o = S.o, r = S.ishA.res;
  const foiz = async (kod, qiymat) => mumkin(`shartnoma foizi: ${kod} ${qiymat}%`, await pto.yoz('nakrutka_koef_saqla', { shartnoma_id: S.sh, koef_kod: kod, qiymat }));
  const akt = async (id) => { const p = (await pto.soro('akt_summa_paket_v1', { akt_id: id })).j; const x = p.natija?.paket ?? p.natija; return [son(x?.ustamali), son(x?.qqs_bilan)]; };
  const pv = (id) => sql(`select blok, manba, nk, tekshiruv from t2_akt_podval where akt_id = $1 order by blok`, [id]);
  const holatga = async (k, id, to) => k.yoz('akt_lifecycle_transition_v1', { akt_id: id, to_status: to, kutilgan_versiya: (await one('select versiya from t2_akt where id = $1', [id])).versiya });
  const tasdiq = async (id) => { for (const [to, k] of [['submitted', pto], ['checked', boss], ['approved', boss]]) mumkin(`F-2 ${to}`, await holatga(k, id, to)); };
  const q = (id, h, n, x = {}) => ({ qator_id: id, certified_quantity: h, ...(n == null ? { price_intentionally_absent: true } : { certified_unit_price: n, certified_amount: Math.round(h * n * 100) / 100 }), ...x });
  /** Tasdiqlangan F-2 yig'indisi KO'RINADIGAN hamma joy: [ustamali, QQS bilan]. */
  const joylar = async () => {
    const m = (await rpc('t2_moliya_tahlil_v1', { p_kompaniya_id: K, p_actor_id: boss.id, p_obyekt_id: o })).korsatkichlar[1], p = await rpc('t2_pul_tahlil_v1', { p_kompaniya_id: K, p_actor_id: boss.id, p_obyekt_id: o });
    const ids = (await sql(`select id from t2_akt where obyekt_id = $1 and tur = 'f2' and holat = 'tasdiqlangan' order by id`, [o])).map((x) => Number(x.id)); const u = []; for (const id of ids) u.push(await akt(id));
    const paket = async (f) => { const x = (await one(`select paket p from ${f}(array[$1]::bigint[], 'f2')`, [o])).p; return [son(x.ustamali), son(x.qqs_bilan)]; };
    const rahbar = (await rpc('t2_rahbar_pult_pnl_v1', { p_kompaniya_id: K, p_actor_id: boss.id, p_obyekt_id: o })).f2, reestr = await one(`select sum(qqssiz)::float8 a, sum(qqs_bilan)::float8 b from t2_f2_reestr_jami where shartnoma_id = $1 and holat = 'faol'`, [S.sh]);
    return { aktlar: yig([0, 0], ...u), obyekt: await paket('_t2_summa_paket_v1'), kesh: await paket('_t2_summa_paket_kesh_v1'), rahbar: [son(rahbar.ustamali), son(rahbar.qqs_bilan)], moliya: [son(m.ustamali_qqssiz), son(m.akt_qqs_bilan)],
      pul: [son(p.zanjir.f2_jami.itogo4), son(p.zanjir.f2_jami.vsego)], reestr: [reestr.a, reestr.b] };
  };
  const hammasi = (x) => ({ aktlar: x, obyekt: x, kesh: x, rahbar: x, moliya: x, pul: x, reestr: x });
  const smeta = async () => son((await one(`select paket->>'qqs_bilan' v from _t2_summa_paket_v1(array[$1]::bigint[], 'smeta_joriy')`, [o])).v);
  const kalit = (v) => sql(`insert into t2_platforma_sozlama(kalit, qiymat) values ('f2_himoya_tasdiqlangan', $1::jsonb) on conflict (kalit) do update set qiymat = excluded.qiymat`, [v]);
  const f3 = () => one(`select bajarilgan_f2_summa::float8 s, sotuv_summa::float8 v from t2_forma3 where id = $1`, [S.f3]); const qarz = async () => { const x = (await rpc('t2_qarz_svod_v1', { p_kompaniya_id: K, p_actor_id: boss.id })).qatorlar.find((y) => y.shartnoma_id === S.sh); return [son(x.f3_sotuv), son(x.qarz)]; };

  mumkin('bugalter Forma-3 sotuvini yozadi (F-2 ning QQS bilan summasi)', await kim('K', 'bugalter').yoz('sverka_yozuv_v1', { shartnoma_id: S.sh, tur: 'f3_sotuv', malumot: { raqam: 'S-1', sotuv_sana: '2026-12-02', sotuv_summa: NOY[1], nds_foiz: 12 } }));
  await qadam('foiz o\'zgarsa tasdiqlangan F-2 qimirlamaydi', async () => {
    const p = await pv(S.f2); teng('tasdiqda foiz yozildi: manbasi standart foiz', p.map((x) => [x.blok, x.tekshiruv.muzlatildi, x.tekshiruv.avto, x.nk['РИСК']]), [['', true, 'sukut', 0]]);
    teng("hamma joyda bir xil: 28 550 546,32 / 31 976 611,88", await joylar(), hammasi(NOY)); const s0 = await smeta(), F0 = await f3(), Q0 = await qarz();
    await foiz('РИСК', 5); await foiz('ПРОЧИЕ_ПОДРЯДЧИК', 10);
    rost("foiz haqiqatan o'zgardi: smeta jami boshqa", (await smeta()) !== s0, [s0, await smeta()]);
    teng("tasdiqlangan F-2 hamma joyda o'zgarmadi", await joylar(), hammasi(NOY)); teng("Forma-3 va qarz ham: sotuv = qarz = 31 976 611,88 = F-2", [await f3(), await qarz(), Q0], [F0, [NOY[1], NOY[1]], Q0]);
  });

  // Dekabr: A 3 m3 = beton 1 530 000 + armatura 3 600 000 + ishchi 150 000, foizlar endi риск 5%, прочие 10%.
  const DEK = kas(150000, 5130000, { 'РИСК': 5, 'ПРОЧИЕ_ПОДРЯДЧИК': 10 }), DEK0 = kas(150000, 5130000, { 'РИСК': 0, 'ПРОЧИЕ_ПОДРЯДЧИК': 10 }); let f2;
  await qadam('yangi F-2: qoralama joriy foizda, tasdiqda muzlaydi', async () => {
    f2 = mumkin('dekabr F-2 qoralamasi', await pto.yoz('akt_yarat_v2', { obyekt_id: o, oy: '2026-12-01', raqam: 'F2-12', operation_id: uuid(), qatorlar: [q(S.ishA.id, 3), q(r['Beton M300'], 3.06, 500000), q(r['Armatura A500'], 0.3, 12000000), q(r.Ishchi, 15, 10000), q(r.Qoplama, 6)] })).akt_id;
    teng('qoralama joriy foiz bilan (риск 5%, прочие 10%), qo\'lda hisobga teng', await akt(f2), DEK);
    await foiz('РИСК', 0); teng("qoralama foiz bilan birga o'zgaradi (muzlamagan)", await akt(f2), DEK0); await foiz('РИСК', 5);
    await tasdiq(f2); await foiz('РИСК', 0); await foiz('ПРОЧИЕ_ПОДРЯДЧИК', 18);
    teng('tasdiqlangach muzladi', await akt(f2), DEK); teng("ikki oy, ikki xil foiz: hamma joyda noyabr + dekabr", await joylar(), hammasi(yig(NOY, DEK)));
  });

  await qadam('buyurtmachi qabul qilgan F-2', async () => {
    const t = mumkin('F-2 buyurtmachiga yuboriladi', await pto.yubor(T, { amal: 'taqdim_yarat', aloqa_id: S.aloqa.B, resurs: 'f2', manba_id: S.f2 })).id;
    const usul = (id, u) => pto.yubor('/api/transport', { amal: 'belgila', obyekt_id: o, qator_idlar: [id], usul: u });
    // Nazorat namunasi (himoya vaqtincha o'chiq): usul o'zgarishi F-2 summasiga chindan ta'sir qiladi, qaytarilsa summa ham qaytadi.
    radKod("qabulgacha ham: tasdiqlangan F-2 materialining usuli o'zgarmaydi", await usul(r['Beton M300'], 'narx_ichida'), 'F2_QABUL_QILINGAN');
    await kalit('false');
    mumkin("qabulgacha material transport usuli o'zgartiriladi", await usul(r['Beton M300'], 'narx_ichida')); rost("va u F-2 summasini o'zgartiradi (shuning uchun qabuldan keyin yopiq)", (await akt(S.f2))[1] < NOY[1], await akt(S.f2));
    mumkin('usul qaytariladi', await usul(r['Beton M300'], 'foiz')); teng('summa joyiga qaytdi', await akt(S.f2), NOY); await kalit('true');
    mumkin('buyurtmachi qabul qiladi', await buyurtmachi.yubor(T, { amal: 'qaror', taqdim_id: t, qaror: 'qabul' }));
    const jami = async () => { const d = (await buyurtmachi.ol(T, { bolim: 'taqdim', taqdim_id: t })).j; return [d.mijoz_jami?.ustamali, d.mijoz_jami?.qqs_bilan]; };
    teng('buyurtmachi 31 976 611,88 ni ko\'radi', await jami(), NOY);
    const rad = await usul(r['Beton M300'], 'narx_ichida'); radKod("qabul qilingan F-2 materialining transport usuli o'zgarmaydi", rad, 'F2_QABUL_QILINGAN');
    rost('rad javobi qaysi material va qaysi F-2 ekanini aytadi', /Beton M300 \(F-2 № .+\)/.test(rad.j.xabar ?? ''), rad.j);
    const belgi = await rpc('t2_ustamasiz_belgila_v1', { p_kompaniya_id: K, p_actor_id: boss.id, p_qator_id: S.bolim, p_turi: 'ustamasiz', p_kontragent_id: null, p_kontragent_nom: null, p_sabab: 'sinov', p_dalil: null, p_operation_id: uuid() }).catch((e) => ({ xato: e.message }));
    rost("bo'lim ham «ustamasiz» deb belgilanmaydi", /F2_QABUL_QILINGAN/.test(belgi.xato ?? ''), belgi);
    // Bo'limga ko'chirish: belgisiz bo'limga mumkin (summa o'zgarmaydi), «ustamasiz» bo'limga yo'q.
    const bolim = async (nom) => (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, nom, daraja, tartib) values ($1, $2, 'rz', $3, 0, 9000) returning id`, [o, K, nom])).id;
    const kochir = (id, ota) => sql(`update t2_qator set ota_id = $2 where id = $1`, [id, ota]).then(() => 'ok').catch((e) => (/F2_QABUL_QILINGAN/.test(e.message) ? 'rad' : e.message));
    const oddiy = await bolim('Oddiy'), belgili = await bolim('Belgili'); await sql(`insert into t2_svod_yaxlit(kompaniya_id, obyekt_id, qator_id, turi, faol, sabab) values ($1, $2, $3, 'ustamasiz', true, 'sinov')`, [K, o, belgili]);
    const ota0 = (await one(`select ota_id from t2_qator where id = $1`, [S.ishA.id])).ota_id;
    teng("ish belgisiz bo'limga ko'chadi va qaytadi, «ustamasiz» bo'limga ko'chmaydi", [await kochir(S.ishA.id, oddiy), await kochir(S.ishA.id, belgili), await kochir(S.ishA.id, ota0)], ['ok', 'rad', 'ok']);
    teng("bo'limning o'zi ham «ustamasiz» ichiga kirmaydi", await kochir(S.bolim, belgili), 'rad'); teng("F-2 ga kirmagan ish erkin ko'chadi", await kochir(S.ishC.id, belgili), 'ok'); await kochir(S.ishC.id, ota0);
    mumkin("F-2 ga kirmagan material (g'isht) erkin", await usul(Object.values(S.ishC.res)[0], 'narx_ichida')); mumkin("g'isht qaytariladi", await usul(Object.values(S.ishC.res)[0], 'foiz'));
    const podval = { nk: { 'НДС': 12, 'РИСК': 50 }, qatorlar: [], tekshiruv: { toliq: true } };
    radKod("fayldan podval tiklash qabul qilingan F-2 ga tegmaydi", await pto.yoz('akt_podval_yoz_v1', { kompaniya_id: K, akt_id: S.f2, blok: '', manba: 'backfill', podval }), 'F2_QABUL_QILINGAN');
    await foiz('СТРАХОВАНИЕ', 1); teng("foiz yana o'zgardi: buyurtmachi ko'radigan summa o'sha", await jami(), NOY); teng('hamma joyda ham', await joylar(), hammasi(yig(NOY, DEK))); await foiz('СТРАХОВАНИЕ', 0.32);
  });

  await qadam("himoya hamma tasdiqlangan F-2 da, buyurtmachi tizimda bo'lmasa ham (egasi qarori 2026-12-31)", async () => {
    // Qabulni vaqtincha olib turamiz: qatorlar endi faqat TASDIQLANGAN (qabul qilinmagan) F-2 larda.
    const tq = (h) => sql(`set session_replication_role = replica`).then(() => sql(`update t2_tomon_taqdim set holat = $2 where manba_jadval = 't2_akt' and manba_id = $1`, [S.f2, h])).then(() => sql(`set session_replication_role = origin`));
    const h0 = (await one(`select holat from t2_tomon_taqdim where manba_jadval = 't2_akt' and manba_id = $1`, [S.f2])).holat; await tq('yuborilgan'); await sql(`delete from t2_platforma_sozlama where kalit = 'f2_himoya_tasdiqlangan'`);
    const usul = (u) => pto.yubor('/api/transport', { amal: 'belgila', obyekt_id: o, qator_idlar: [r['Beton M300']], usul: u });
    radKod("sukut: tasdiqlangan F-2 materialining usuli o'zgarmaydi", await usul('narx_ichida'), 'F2_QABUL_QILINGAN'); teng('summa joyida', await akt(S.f2), NOY);
    radKod("fayldan podval tiklash ham tegmaydi", await pto.yoz('akt_podval_yoz_v1', { kompaniya_id: K, akt_id: S.f2, blok: '', manba: 'backfill', podval: { nk: { 'НДС': 12, 'РИСК': 50 }, qatorlar: [], tekshiruv: { toliq: true } } }), 'F2_QABUL_QILINGAN');
    const nom = await rpc('t2_akt_podval_nomzod_v1', { p_obyekt_id: o, p_actor_id: pto.id }); teng("va tiklash oynasida nomzod bo'lib turmaydi", nom.aktlar.find((x) => x.akt_id === Number(S.f2))?.podval_manba, 'smeta');
    await kalit('false'); mumkin("platforma kaliti o'chirilsa eski qoida: faqat qabul qilingani yopiq", await usul('narx_ichida')); mumkin('qaytariladi', await usul('foiz')); await kalit('true'); await tq(h0);
  });

  await qadam('tuzatish: storno asl summani aynan qaytaradi, korrektirovka yangi hujjat', async () => {
    await foiz('РИСК', 7); const m = await sql(`select id, qator_id, coalesce(certified_quantity, hajm)::float8 h, coalesce(certified_unit_price, narx)::float8 n from t2_akt_qator where akt_id = $1 order by id`, [S.f2]);
    const st = mumkin('noyabr F-2 ga to\'liq storno (yanvar)', await pto.yoz('akt_yarat_v2', { obyekt_id: o, oy: '2027-01-01', raqam: 'F2-01S', operation_id: uuid(), qatorlar: m.map((x) => q(x.qator_id, -x.h, x.n, { raw_snapshot: { source: 'storno', stornoOf: S.f2, manba_akt_qator_id: x.id } })) })).akt_id;
    // Ekran stornoga manba foizini nusxalaydi; nusxalamagan (eski yoki boshqa yo'l) holatda ham tasdiq uni manbadan oladi.
    await tasdiq(st); teng('storno foizi manba aktdan', (await pv(st)).map((x) => [x.blok, x.manba, x.tekshiruv.avto, x.nk['РИСК']]), [[String(S.f2), 'storno', 'manba_akt', 0]]);
    teng('storno = -31 976 611,88 (joriy foiz 7% bo\'lsa ham)', await akt(st), NOY.map((x) => -x)); teng('qoldi: faqat dekabr', await joylar(), hammasi(DEK));
    const kr = mumkin('dekabrga korrektirovka F-2', await pto.yoz('akt_correction_create_v1', { source_akt_id: f2, akt_id: f2, expected_source_version: (await one('select versiya from t2_akt where id = $1', [f2])).versiya, reason: 'foiz xato', operation_id: uuid() }));
    teng("korrektirovka ochilgani asl F-2 ga tegmaydi", [await akt(f2), (await one('select holat from t2_akt where id = $1', [kr.replacement_akt_id])).holat], [DEK, 'qoralama']);
    await foiz('РИСК', 0);
  });

  await qadam('shu ish chiqquncha tasdiqlangan F-2', async () => {
    // Eski holat: foiz yozuvi yo'q, summa joriy foizdan. Prodda faqat shunday aktlar to'ldiriladi.
    await sql(`delete from t2_akt_podval where akt_id = any($1::bigint[])`, [[S.f2, f2]]); await foiz('РИСК', 0); await foiz('ПРОЧИЕ_ПОДРЯДЧИК', 18);
    const oldin = [await akt(S.f2), await akt(f2)], surat = async () => JSON.stringify((await one(`select _t2_nashr_manba_holat_v1('t2_akt', $1) x`, [S.f2])).x); const s0 = await surat();
    teng('noyabr standart foizda turibdi, dekabr esa siljigan (eski kamchilik)', oldin, [NOY, kas(150000, 5130000)]);
    const toldir = async (tasdiq = []) => (await one(`select _t2_f2_muzlat_toldir_v1(null, $1::bigint[]) x`, [tasdiq])).x, farq = (x) => [x.akt_id, son(x.reestrda), son(x.hozir)];
    const n = await toldir();
    teng("reestr bilan bir xil akt muzladi, 1000 so'mdan ortiq farqlisi muzlamadi va ikkala raqami bilan aytildi", [n.muzlatildi, n.farqli, n.siljigan, n.reestr_farq.map(farq)], [1, [], [], [[Number(f2), DEK[1], oldin[1][1]]]]);
    teng("bugungi summalar tiyinigacha o'sha", [await akt(S.f2), await akt(f2)], oldin); teng("chop etilgan hujjat «eskirgan» bo'lib qolmadi", await surat(), s0);
    const nom = await rpc('t2_akt_podval_nomzod_v1', { p_obyekt_id: o, p_actor_id: pto.id }); teng("fayldan tiklash oynasida nomzod bo'lib qoladi", nom.aktlar.filter((x) => [Number(S.f2), Number(f2)].includes(x.akt_id)).map((x) => x.podval_manba), [null, null]);
    await foiz('РИСК', 9); teng("foiz o'zgarsa muzlagani qimirlamaydi, qaror kutayotgani esa hali ochiq", [(await akt(S.f2))[1], (await akt(f2))[1] !== oldin[1][1]], [NOY[1], true]);
    // Muzlamagan F-2 buyurtmachiga ketsa ham qabul qilinmaydi: aks holda qabuldan keyin foiz bilan o'zgarardi.
    const t2 = mumkin('muzlamagan F-2 buyurtmachiga yuboriladi', await pto.yubor(T, { amal: 'taqdim_yarat', aloqa_id: S.aloqa.B, resurs: 'f2', manba_id: f2 })).id, qaror = (q, izoh) => buyurtmachi.yubor(T, { amal: 'qaror', taqdim_id: t2, qaror: q, izoh });
    mumkin("buyurtmachi ko'rib chiqishga oladi", await qaror('korilmoqda')); const qr = await qaror('qabul'); radKod("lekin qabul qila olmaydi: summa hali aniqlanmagan", qr, 'F2_SUMMA_ANIQLANMAGAN'); rost('sababi tushunarli aytiladi', /pudratchi to‘g‘ri summani tasdiqlasin/.test(qr.j.error ?? ''), qr.j);
    teng("rad urinishi iz qoldirmaydi: holat o'sha, summa jim muzlamadi", [(await one(`select holat from t2_tomon_taqdim where id = $1`, [t2])).holat, (await pv(f2)).length], ['ko_rilmoqda', 0]);
    await foiz('РИСК', 0); const n2 = await toldir([f2]); teng("egasi hozirgi raqamni tasdiqladi: endi u ham muzladi, farqi yozuvda qoladi", [n2.muzlatildi, n2.reestr_farq, n2.siljigan.map(farq)], [1, [], [[Number(f2), DEK[1], oldin[1][1]]]]);
    mumkin('raqam tasdiqlangach buyurtmachi qabul qiladi', await qaror('qabul'));
    await foiz('РИСК', 9); teng("endi foiz o'zgarsa ham ikkalasi qimirlamaydi", [await akt(S.f2), await akt(f2)], oldin);
    teng("ikkinchi marta to'ldirish hech narsa yozmaydi", (await toldir()).muzlatildi, 0);
  });

  await qadam('imzolangan summasidan siljigan eski F-2: reestrdagi imzolangan raqam tiklanadi', async () => {
    // Fevral F-2 imzolangan paytda risk 4% edi; keyin (muzlatish chiqquncha) foiz o'zgardi va ish bo'limiga «ustamasiz» belgisi qo'yildi. Foizni topish endi summani tiklamaydi.
    const yangiAkt = async (oy, raqam, ishH, x = {}) => mumkin(`F-2 ${raqam} qoralamasi`, await pto.yoz('akt_yarat_v2', { obyekt_id: o, oy, raqam, operation_id: uuid(), qatorlar: [q(S.ishA.id, ishH, null, x), q(r['Beton M300'], ishH, 500000, x), q(r['Armatura A500'], ishH / 10, 12000000, x), q(r.Ishchi, ishH * 5, 10000, x)] })).akt_id;
    await foiz('РИСК', 4); const f = await yangiAkt('2027-02-01', 'F2-14', 2); await tasdiq(f);
    const IMZO = kas(100000, 1000000 + 2400000, { 'РИСК': 4 }); teng('imzolangan paytdagi summa', await akt(f), IMZO);
    // Uning to'liq stornosi eski usulda: qatorlarda stornoOf yo'q, akt o'zi «shu aktni tuzatadi» deydi.
    const st = await yangiAkt('2027-03-01', 'F2-14S', -2); await sql(`set session_replication_role = replica`); await sql(`update t2_akt set correction_of_akt_id = $2 where id = $1`, [st, f]); await sql(`set session_replication_role = origin`); await tasdiq(st);
    await sql(`delete from t2_akt_podval where akt_id = any($1::bigint[])`, [[f, st]]); await foiz('РИСК', 0);
    await sql(`set session_replication_role = replica`); await sql(`insert into t2_svod_yaxlit(kompaniya_id, obyekt_id, qator_id, turi, faol, sabab) values ($1, $2, $3, 'ustamasiz', true, 'sinov')`, [K, o, r['Armatura A500']]); await sql(`set session_replication_role = origin`);
    const SIL = await akt(f); rost('endi u boshqa summa ko\'rsatadi', SIL[1] < IMZO[1], [SIL, IMZO]); teng('stornosi ham siljigan, teskari ishora bilan', await akt(st), SIL.map((x) => -x));
    const tikla = async (idlar, yoz = false) => (await one(`select _t2_f2_imzo_tikla_v1($1::bigint[], $2, $3::jsonb) x`, [idlar, yoz, { kim: 'egasi', summa: Object.fromEntries((await sql(`select akt_id, qqs_bilan::float8 b from t2_f2_reestr_jami where akt_id = any($1::bigint[]) and holat = 'faol'`, [idlar])).map((x) => [x.akt_id, x.b])) }])).x;
    teng("reestrdagi yozuvni tizimning o'zi yozgan bo'lsa dalil emas: rad", (await tikla([f])).rad.map((x) => x.sabab), ['REESTRDA_QOLDA_YOZILGAN_IKKI_JAMI_YOQ']);
    await sql(`update t2_f2_reestr_jami set kim = 'actor:' || $2 where akt_id = any($1::bigint[]) and holat = 'faol'`, [[f], String(pto.id)]);
    teng('reestrda imzolangan raqam turibdi', await one(`select qqssiz::float8 a, qqs_bilan::float8 b from t2_f2_reestr_jami where akt_id = $1 and holat = 'faol'`, [f]), { a: IMZO[0], b: IMZO[1] });
    const oldin = await joylar(), ko = await tikla([f]);
    teng("ko'rish: oldin, keyin, reestr va to'liq stornosi aytiladi", [ko.ok, ko.yozildi, ko.aktlar.map((x) => [x.akt_id, son(x.oldin), son(x.keyin), son(x.reestrda), x.storno.map((y) => [y.akt_id, y.toliq, son(y.oldin), son(y.keyin)])])], [true, false, [[Number(f), SIL[1], IMZO[1], IMZO[1], [[Number(st), true, -SIL[1], -IMZO[1]]]]]]);
    teng("ko'rish bazada hech narsani o'zgartirmaydi", [await akt(f), await akt(st), (await pv(f)).length, await joylar()], [SIL, SIL.map((x) => -x), 0, oldin]);
    // Stornosiz holatda hamma joyni o'lchash uchun storno vaqtincha qoralamaga olinadi.
    const h = (to) => sql(`set session_replication_role = replica`).then(() => sql(`update t2_akt set holat = $2 where id = $1`, [st, to])).then(() => sql(`set session_replication_role = origin`)).then(() => sql(`select _t2_kesh_hisobla_v1($1::bigint)`, [o]).catch(() => null));
    const y = await tikla([f, st], true); teng('yozildi; stornoning o\'zi alohida so\'ralsa rad (raqami asl aktdan keladi)', [y.aktlar.map((x) => x.akt_id), y.rad.map((x) => x.akt_id)], [[Number(f)], [Number(st)]]);
    teng("F-2 imzolangan summasini ko'rsatadi, stornosi aynan teskarisini", [await akt(f), await akt(st)], [IMZO, IMZO.map((x) => -x)]);
    teng("ikkalasi birga nol: umumiy yig'indi hamma joyda o'sha", await joylar(), oldin);
    await h('qoralama'); const usti = await joylar(); for (const k of ['aktlar', 'obyekt', 'rahbar', 'moliya', 'pul']) teng(`stornosiz: ${k} ga aynan imzolangan summa qo'shiladi`, usti[k], yig(oldin[k], IMZO)); await h('tasdiqlangan');
    await foiz('РИСК', 9); await sql(`set session_replication_role = replica`); await sql(`update t2_svod_yaxlit set faol = false where qator_id = $1`, [r['Armatura A500']]); await sql(`set session_replication_role = origin`);
    teng("foiz ham, bo'lim belgisi ham o'zgardi: imzolangan summa qimirlamaydi", [await akt(f), await akt(st)], [IMZO, IMZO.map((x) => -x)]); await foiz('РИСК', 0);
    teng("ikkinchi marta yozish natijani o'zgartirmaydi", [(await tikla([f], true)).ok, await akt(f)], [true, IMZO]);
    // Keyingi stornolar: to'liq storno imzolangan summani aynan qaytaradi, qisman storno o'z qatorlari va foizidan.
    const f5 = await yangiAkt('2027-04-01', 'F2-15', 2); await tasdiq(f5); await sql(`update t2_f2_reestr_jami set kim = 'actor:1', qqssiz = $2, qqs_bilan = $3 where akt_id = $1 and holat = 'faol'`, [f5, ...IMZO]);
    teng('ikkinchi F-2 ham muhrlandi', [(await tikla([f5], true)).ok, await akt(f5)], [true, IMZO]); const belgi = { raw_snapshot: { source: 'storno', stornoOf: String(f5) } };
    const qis = await yangiAkt('2027-05-01', 'F2-15Q', -1, belgi); await tasdiq(qis); teng('qisman storno: yarmi, akt foizidan', await akt(qis), kas(50000, 1700000).map((x) => -x));
    const tol = await yangiAkt('2027-06-01', 'F2-15T', -1, belgi); await tasdiq(tol); const Q1 = await akt(qis), Q2 = await akt(tol); teng("qolgan yarmi: imzolangan summaning qoldig'i, uchalasi birga aynan nol", IMZO.map((x, i) => Math.round((x + Q1[i] + Q2[i]) * 100)), [0, 0]);
    const izoh = await rpc('t2_raqam_hisob_izoh_v1', { p_kompaniya_id: K, p_actor_id: boss.id, p_akt_id: f }); rost('«raqam qayerdan» izohi imzolangan jamini aytadi', /imzolangan hujjatdan olingan/.test(JSON.stringify(izoh)), izoh?.code);
  });

  await qadam("fayldan import qilingan F-2: svod bo'limida ham imzolangan hujjat foizlari (egasi 2026-11-14, 20270303150300)", async () => {
    // Beton «svod» bo'limiga aylantiriladi. Import (fayl podvali) summasi belgidan oldingi, ya'ni hujjatdagi summa bo'lib qolishi shart; smetadan tuzilgan F-2 esa svod qoidasida.
    const nk = { 'ПРОЧИЕ_ПОДРЯДЧИК': 18, 'НДС': 12, 'СТРАХОВАНИЕ': 0.32 }, qoralama = async (oy, raqam, ishH, x = {}) => mumkin(`F-2 ${raqam} qoralamasi`, await pto.yoz('akt_yarat_v2', { obyekt_id: o, oy, raqam, operation_id: uuid(), qatorlar: [q(r['Beton M300'], ishH, 500000, x), q(r.Ishchi, ishH * 5, 10000, x)] })).akt_id;
    const podvalYoz = async (id, tekshiruv = {}) => mumkin('fayl podvali yoziladi', await pto.yoz('akt_podval_yoz_v1', { kompaniya_id: K, akt_id: id, blok: '', manba: 'import', podval: { nk, qatorlar: [], hujjat: { itogo4: 9e9, nds: 9e9, vsego: 9e9 }, tekshiruv: { toliq: true, ...tekshiruv } } }));
    const im = await qoralama('2027-07-01', 'F2-20', 2), sm = await qoralama('2027-08-01', 'F2-21', 2); await podvalYoz(im); const HUJ = await akt(im), SM0 = await akt(sm);
    await sql(`set session_replication_role = replica`); await sql(`insert into t2_svod_yaxlit(kompaniya_id, obyekt_id, qator_id, turi, faol, sabab) values ($1, $2, $3, 'svod', true, 'sinov')`, [K, o, r['Beton M300']]); await sql(`set session_replication_role = origin`);
    teng("import qilingan F-2 hujjatdagi summada", await akt(im), HUJ); const SM = await akt(sm); rost("smetadan tuzilgani svod qoidasida (beton ustamasiz)", SM[1] < SM0[1], [SM0, SM]);
    await tasdiq(im); await tasdiq(sm); teng('tasdiqda ikkalasi ham siljimaydi', [await akt(im), await akt(sm)], [HUJ, SM]);
    const st = await qoralama('2027-09-01', 'F2-20S', -2, { raw_snapshot: { source: 'storno', stornoOf: String(im) } }); mumkin('storno manba podvalini oladi', await pto.yoz('akt_podval_yoz_v1', { kompaniya_id: K, akt_id: st, blok: String(im), manba: 'storno', podval: null, manba_akt_id: im }));
    await tasdiq(st); teng("import stornosi aynan teskarisi", await akt(st), HUJ.map((x) => -x));
    // Ekrandan kelgan podval bilan «imzolangan jami» yoki qoida belgisini qo'yib bo'lmaydi.
    const fr = await qoralama('2027-10-01', 'F2-22', 2); await podvalYoz(fr, { imzo: { ustamasiz: HUJ[0], manba: 'reestr' }, toldirildi: true, svod_qoida: 'smeta', avto: 'sukut' });
    const tk = (await pv(fr))[0].tekshiruv; teng("yuborilgan xizmat belgilari olinmaydi, qoidani server qo'yadi", [tk.imzo ?? null, tk.toldirildi ?? null, tk.avto ?? null, tk.svod_qoida], [null, null, null, 'hujjat']); teng('summa qatorlardan, yuborilgan 9 mlrd emas', await akt(fr), HUJ);
  });
});
