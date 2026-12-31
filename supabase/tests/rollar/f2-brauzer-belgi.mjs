// PUL BELGISINI BRAUZER QO'YA OLMAYDI (nazorat ko'rigi 2026-12-31). F-2 jamisini belgilaydigan yoki muzlatadigan har bir maydon haqiqiy shlyuz orqali noto'g'ri yuboriladi:
// yo rad etiladi, yo server uni e'tiborsiz qoldiradi. Har holatda tasdiqlangan F-2 summasi qatorlardan hisoblangan halol summaga teng bo'lishi shart.
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const son = (x) => (x == null ? null : Number(x));
await rolSinovi('F-2 pul belgilari', async ({ S, kim, mumkin, radKod, teng, rost, one, sql, qadam, uuid }) => {
  const K = S.K.id, pto = kim('K', 'pto'), prorab = kim('K', 'prorab'), boss = kim('K', 'boss'), buyurtmachi = kim('B', 'buyurtmachi'), o = S.o, r = S.ishA.res;
  const akt = async (id) => { const p = (await pto.soro('akt_summa_paket_v1', { akt_id: id })).j; const x = p.natija?.paket ?? p.natija; return [son(x?.ustamali), son(x?.qqs_bilan)]; };
  const pv = (id, blok = '') => one(`select manba, nk, tekshiruv from t2_akt_podval where akt_id = $1 and blok = $2`, [id, blok]);
  const holatga = async (k, id, to) => k.yoz('akt_lifecycle_transition_v1', { akt_id: id, to_status: to, kutilgan_versiya: (await one('select versiya from t2_akt where id = $1', [id])).versiya });
  const tasdiq = async (id) => { for (const [to, k] of [['submitted', pto], ['checked', boss], ['approved', boss]]) mumkin(`F-2 ${to}`, await holatga(k, id, to)); };
  const q = (id, h, n, x = {}) => ({ qator_id: id, certified_quantity: h, ...(n == null ? { price_intentionally_absent: true } : { certified_unit_price: n, certified_amount: Math.round(h * n * 100) / 100 }), ...x });
  const std = (h = 2, x = {}) => [q(r['Beton M300'], h, 500000, x), q(r.Ishchi, h * 5, 10000, x)]; let oy = 0;
  const yarat = (qatorlar, raqam) => pto.yoz('akt_yarat_v2', { obyekt_id: o, oy: new Date(Date.UTC(2027, oy++, 1)).toISOString().slice(0, 10), raqam, operation_id: uuid(), qatorlar });
  const qoralama = async (raqam, qatorlar = std()) => mumkin(`F-2 ${raqam} qoralamasi`, await yarat(qatorlar, raqam)).akt_id;
  const podval = (id, x, k = pto) => k.yoz('akt_podval_yoz_v1', { kompaniya_id: K, akt_id: id, blok: '', manba: 'import', podval: { nk: { 'НДС': 12, 'ПРОЧИЕ_ПОДРЯДЧИК': 18 }, qatorlar: [] }, ...x });
  const replica = async (s, p) => { await sql(`set session_replication_role = replica`); await sql(s, p); await sql(`set session_replication_role = origin`); };
  const qaytar = async (id, ulush = 1, x = {}) => (await sql(`select id, qator_id, coalesce(certified_quantity, hajm)::float8 h, certified_unit_price::float8 n from t2_akt_qator where akt_id = $1 order by id`, [id]))
    .map((m) => q(m.qator_id, -m.h * ulush, m.n, { raw_snapshot: { source: 'storno', stornoOf: String(id), manba_akt_qator_id: m.id }, ...x }));
  // Halol namuna: fayl podvali bilan 2 m3 beton va 10 soat ishchi.
  const h0 = await qoralama('H-0'); mumkin('halol fayl podvali', await podval(h0, {})); const HALOL = await akt(h0);

  await qadam('podvaldagi xizmat belgilari', async () => {
    const KATTA = { itogo4: 892857141.96, nds: 107142857.04, vsego: 999999999 };
    for (const [belgi, qiymat, kimdan] of [['imzo', { ustamasiz: 1100000, manba: 'reestr' }, pto], ['toldirildi', true, prorab], ['muzlatildi', true, pto], ['svod_qoida', 'smeta', pto], ['avto', 'smeta_podvali', pto], ['hujjat_asl', { vsego: 1 }, pto]]) {
      const id = await qoralama(`B-${belgi}`); mumkin(`«${belgi}» belgisi bilan podval yuborildi`, await podval(id, { podval: { nk: { 'НДС': 12, 'ПРОЧИЕ_ПОДРЯДЧИК': 18 }, qatorlar: [], hujjat: KATTA, tekshiruv: { toliq: true, [belgi]: qiymat } } }, kimdan));
      const t = (await pv(id)).tekshiruv; teng(`«${belgi}» saqlanmadi (svod_qoida ni server o'zi qo'yadi)`, [t[belgi] ?? null, t.toliq], [belgi === 'svod_qoida' ? 'hujjat' : null, true]);
      await tasdiq(id); teng(`«${belgi}»: tasdiqlangan F-2 halol summada, 999 999 999 emas`, await akt(id), HALOL);
      radKod(`«${belgi}»: tasdiqdan keyin foiz almashtirilmaydi`, await podval(id, { manba: 'backfill', podval: { nk: { 'НДС': 12, 'РИСК': 50 }, qatorlar: [] } }), 'F2_QABUL_QILINGAN');
    }
    const id = (await one(`select id from t2_akt where raqam = 'B-imzo' and obyekt_id = $1`, [o])).id, t = mumkin('F-2 buyurtmachiga', await pto.yubor('/api/tomon', { amal: 'taqdim_yarat', aloqa_id: S.aloqa.B, resurs: 'f2', manba_id: id })).id;
    const d = (await buyurtmachi.ol('/api/tomon', { bolim: 'taqdim', taqdim_id: t })).j; teng('buyurtmachi ham halol summani ko\'radi', [d.mijoz_jami?.ustamali, d.mijoz_jami?.qqs_bilan], HALOL);
  });

  await qadam('foiz manbasi', async () => {
    const id = await qoralama('S-0'), oldin = await akt(id); await podval(id, { manba: 'smeta', podval: { nk: { 'НДС': 12, 'РИСК': 200, 'ПРОЧИЕ_ПОДРЯДЧИК': 200 }, qatorlar: [] } });
    teng("«smetadan» deb yuborilgan 200% foiz olinmaydi", await akt(id), oldin);
    radKod('storno blokiga fayl foizi yozilmaydi', await podval(id, { blok: String(S.f2) }), 'STORNO_MANBA_NOTOGRI');
    // Eski (shu ish chiqquncha tasdiqlangan) F-2: fayldan tiklash faqat reestrdagi imzolangan raqamga olib kelsa.
    await tasdiq(id); await replica(`update t2_akt_podval set tekshiruv = tekshiruv || '{"toldirildi": true}' where akt_id = $1`, [id]); const T = await akt(id);
    const bf = (nk) => podval(id, { manba: 'backfill', podval: { nk, qatorlar: [] } });
    radKod("tasdiqlangan F-2 ga 200% foiz yozib bo'lmaydi", await bf({ 'НДС': 12, 'РИСК': 200 }), 'F2_REESTRGA_MOS_EMAS'); teng('summa joyida', await akt(id), T);
    await sql(`update t2_f2_reestr_jami set kim = 'actor:1', qqssiz = $2, qqs_bilan = $3 where akt_id = $1 and holat = 'faol'`, [id, ...HALOL]);
    radKod("reestrda qo'lda yozilgan raqam bo'lsa ham boshqa summa beradigan foiz o'tmaydi", await bf({ 'НДС': 12, 'РИСК': 200 }), 'F2_REESTRGA_MOS_EMAS');
    mumkin('reestrdagi imzolangan summani beradigan fayl foizi yoziladi', await bf({ 'НДС': 12, 'ПРОЧИЕ_ПОДРЯДЧИК': 18 })); teng("va F-2 reestrdagi summani ko'rsatadi", await akt(id), HALOL);
    radKod('ikkinchi marta yozilmaydi', await bf({ 'НДС': 12, 'РИСК': 50 }), 'F2_QABUL_QILINGAN');
  });

  await qadam('storno belgisi va summasi', async () => {
    const boshqa = await qoralama('Y-0'); mumkin('boshqa qoralamaga katta foiz', await podval(boshqa, { podval: { nk: { 'НДС': 12, 'РИСК': 150 }, qatorlar: [] } }));
    for (const [nom, s] of [['tasdiqlangan F-2', String(S.f2)], ['qoralama F-2', String(boshqa)], ['yozuv', 'abc']]) {
      const x = await yarat(std(2, { raw_snapshot: { stornoOf: s } }), 'M'); rost(`oddiy (musbat) qatorga stornoOf = ${nom} qo'yib bo'lmaydi`, ['STORNO_LINE_INVALID', 'STORNO_SOURCE_NOT_APPROVED'].includes(x.j.code), x.j);
    }
    const f = await qoralama('F-0', std(4)); mumkin('fayl podvali', await podval(f, {})); await tasdiq(f); const F = await akt(f), bir = await qaytar(f);
    radKod('storno summasi 1 so\'m deb yuborilsa rad', await yarat(bir.map((x) => ({ ...x, certified_amount: -1 })), 'F-1'), 'STORNO_LINE_INVALID');
    radKod("manba F-2 si aytilmagan storno rad", await yarat(bir.map((x) => ({ ...x, raw_snapshot: { source: 'storno', manba_akt_qator_id: x.raw_snapshot.manba_akt_qator_id } })), 'F-1'), 'STORNO_LINE_INVALID');
    const s1 = await qoralama('F-S1', bir), s2 = await qoralama('F-S2', bir);
    radKod("storno foizi begona aktdan olinmaydi", await podval(s1, { blok: String(f), manba: 'storno', podval: null, manba_akt_id: boshqa }), 'STORNO_MANBA_NOTOGRI');
    // Qoralamaga eski yo'l bilan yozilib qolgan noto'g'ri foiz ham tasdiqda manbadan almashadi.
    await replica(`insert into t2_akt_podval(akt_id, blok, kompaniya_id, obyekt_id, manba, manba_akt_id, ishora, nk, nds_foiz, tekshiruv) select $1, $2, kompaniya_id, obyekt_id, 'import', null, 1, t2_nakrutka_default_v1() || '{"РИСК": 150}', 12, '{}' from t2_akt where id = $1`, [s1, String(f)]);
    await tasdiq(s1); teng("tasdiqlangan storno asl F-2 ning aynan teskarisi", await akt(s1), F.map((x) => -x)); teng('foizi manbadan', (await pv(s1, String(f))).nk, (await pv(f)).nk);
    for (const [to, k] of [['submitted', pto], ['checked', boss]]) mumkin(`ikkinchi storno ${to}`, await holatga(k, s2, to));
    const ort = await holatga(boss, s2, 'approved'); radKod("bir F-2 ikki marta qaytarilmaydi: parallel ikkinchi storno tasdiqlanmaydi", ort, 'STORNO_ORTIQCHA'); rost('rad javobi qaysi qator va F-2 ekanini aytadi', /\(F-2 № F-0\)/.test(ort.j.error ?? ort.j.xato ?? ''), ort.j);
    radKod('yangisi ochilmaydi ham', await yarat(bir, 'F-S3'), 'STORNO_LINE_INVALID');
    // Qisman: 1/4 + 3/4 mumkin, ustiga yana 1/4 yo'q.
    const g = await qoralama('G-0', std(4)); await tasdiq(g); const G = await akt(g), a = await qoralama('G-1', await qaytar(g, 0.25)), b = await qoralama('G-2', await qaytar(g, 0.75)); await tasdiq(a); await tasdiq(b);
    const jam = [G, await akt(a), await akt(b)]; rost("qisman stornolar birga aslini qaytaradi", [0, 1].every((i) => Math.abs(jam[0][i] + jam[1][i] + jam[2][i]) < 0.03), jam); radKod("undan ortig'i yo'q", await yarat(await qaytar(g, 0.25), 'G-3'), 'STORNO_LINE_INVALID');
  });

  await qadam('storno manbasi', async () => {
    // Summasi hali muzlamagan (reestrdagi raqami boshqa, egasini kutayotgan) eski F-2: storno bugungi foizda qotib qolsa, keyin qoldiq pul qolardi.
    const f = await qoralama('N-0'); await tasdiq(f); await replica(`delete from t2_akt_podval where akt_id = $1`, [f]);
    const s1 = await qoralama('N-1', await qaytar(f)); for (const [to, k] of [['submitted', pto], ['checked', boss]]) mumkin(`storno ${to}`, await holatga(k, s1, to));
    radKod('summasi aniqlanmagan F-2 ning stornosi tasdiqlanmaydi', await holatga(boss, s1, 'approved'), 'F2_SUMMA_ANIQLANMAGAN');
    // Stornoning stornosi yo'q; sababi «allaqachon qaytarilgan» emas.
    const m = await qoralama('N-2'); await tasdiq(m); const st = await qoralama('N-2S', await qaytar(m)); await tasdiq(st);
    const ss = await yarat((await qaytar(st)), 'N-2SS');
    if (ss.j.ok) { const id = ss.j.akt_id; for (const [to, k] of [['submitted', pto], ['checked', boss]]) mumkin(`stornoning stornosi ${to}`, await holatga(k, id, to)); radKod('stornoning stornosi tasdiqlanmaydi', await holatga(boss, id, 'approved'), 'STORNO_MANBA_NOTOGRI'); }
    else radKod('stornoning stornosi ochilmaydi', ss, ss.j.code);
  });

  await qadam("tasdiqlangan F-2 dagi ish va material", async () => {
    // Resurssiz ish o'z summasi bilan F-2 da: unga resurs qo'shilsa u «ota» bo'lib, F-2 jamisidan butunlay chiqib ketardi.
    const ish = (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, nom, birlik, hajm, narx, summa, kat, daraja, tartib, ota_id) values ($1, $2, 'bl', 'Resurssiz ish', 'm3', 10, 300000, 3000000, 'МАШ', 1, 9100, $3) returning id`, [o, K, S.bolim])).id;
    const resurs = async () => pto.yoz('resurs_bola_qosh_v1', { kompaniya_id: K, obyekt_id: o, ota_qator_id: ish, tur: 'rs', nom: 'Yangi resurs', birlik: 'm3', hajm: 1, sabab: 'sinov', operation_id: uuid(), kutilgan_versiya: (await one('select versiya from t2_qator where id = $1', [ish])).versiya });
    const f = await qoralama('R-0', [q(ish, 10, 300000)]); await tasdiq(f); const R = await akt(f); rost("F-2 ning puli shu ishda", R[1] > 3000000, R);
    radKod("puli tasdiqlangan F-2 da turgan ishga resurs qo'shilmaydi", await resurs(), 'F2_QABUL_QILINGAN'); teng('F-2 summasi joyida (0 emas)', await akt(f), R);
    // Teskarisi: resursi bor ishning o'z puli hisobga kirmaydi. Oxirgi resursi o'chirilsa ish «resurssiz» bo'lib, shu pul tasdiqlangan F-2 ga qo'shilib ketardi.
    const ver = async (id) => (await one('select versiya from t2_qator where id = $1', [id])).versiya, ochir = async (id) => pto.yoz('qator_ish_abc_ochir_v2', { obyekt_id: o, qator_id: id, sabab: 'sinov', kutilgan_versiya: await ver(id), operation_id: uuid() });
    const ish2 = async (nom, n) => { const j = mumkin(`«${nom}» ishi`, await pto.yoz('ish_abc_saqla_v1', { obyekt_id: o, command: 'additional', ota_qator_id: S.bolim, kutilgan_versiya: await ver(S.bolim), sabab: 'sinov', operation_id: uuid(),
      ish: { nom, birlik: 'm3', hajm: 10 }, resurslar: Array.from({ length: n }, (_, i) => ({ nom: `${nom} resursi ${i + 1}`, birlik: 'm3', norma: 1, kat: 'МАТ', narx: 1000 })) }));
      const id = j.qator_id ?? j.ish_qator_id ?? (await one('select id from t2_qator where obyekt_id = $1 and nom = $2', [o, nom])).id; return { id, bola: (await sql('select id from t2_qator where ota_id = $1 order by id', [id])).map((x) => x.id) }; };
    const bitta = await ish2('Bir resursli ish', 1), ikki = await ish2('Ikki resursli ish', 2), erkin = await ish2('F-2 siz ish', 1);
    const g = await qoralama('R-1', [...std(), q(bitta.id, 10, 90000000), q(ikki.id, 10, 90000000)]); await tasdiq(g); const R1 = await akt(g); teng("resursli ishning o'z puli jamiga kirmaydi", R1, await akt(await qoralama('R-1N')));
    radKod("oxirgi resursi o'chirilmaydi", await ochir(bitta.bola[0]), 'F2_QABUL_QILINGAN'); teng("F-2 jamisi o'sha", await akt(g), R1);
    mumkin("ikkitadan bittasi o'chiriladi", await ochir(ikki.bola[0])); radKod("qolgan oxirgisi yo'q", await ochir(ikki.bola[1]), 'F2_QABUL_QILINGAN'); teng("jami baribir o'sha", await akt(g), R1);
    let kochdi = null; try { await sql('update t2_qator set ota_id = $2 where id = $1', [bitta.bola[0], S.bolim]); } catch (e) { kochdi = String(e.message); } rost("oxirgi resursi boshqa bo'limga ko'chirilmaydi ham", /F2_QABUL_QILINGAN/.test(kochdi ?? ''), kochdi); teng("jami o'zgarmadi", await akt(g), R1);
    mumkin("F-2 da yo'q ishning resursi erkin o'chadi", await ochir(erkin.bola[0])); mumkin("ishning o'zi ham", await ochir(erkin.id));
    // 7-band: qatorning hamma tasdiqlangan F-2 lari to'liq qaytarilgan bo'lsa u yana ochiladi, F-2 va stornosi esa qimirlamaydi.
    const m = (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, nom, birlik, hajm, narx, summa, kat, daraja, tartib, ota_id) values ($1, $2, 'mat', 'Qum', 'm3', 10, 100000, 1000000, 'МАТ', 1, 9200, $3) returning id`, [o, K, S.bolim])).id;
    const usul = (u) => pto.yubor('/api/transport', { amal: 'belgila', obyekt_id: o, qator_idlar: [m], usul: u });
    const f1 = await qoralama('Q-0', [q(m, 10, 100000)]); await tasdiq(f1); const Q = await akt(f1); radKod('tasdiqlangan F-2 materialining usuli yopiq', await usul('narx_ichida'), 'F2_QABUL_QILINGAN');
    const yar = await qoralama('Q-1', await qaytar(f1, 0.5)); await tasdiq(yar); radKod("yarmi qaytarilganda ham yopiq", await usul('narx_ichida'), 'F2_QABUL_QILINGAN');
    const qol = await qoralama('Q-2', await qaytar(f1, 0.5)); await tasdiq(qol); const S1 = [await akt(f1), await akt(yar), await akt(qol)];
    mumkin("to'liq qaytarilgach ochiladi", await usul('narx_ichida')); teng("F-2 va ikkala stornosining summasi o'sha", [await akt(f1), await akt(yar), await akt(qol)], S1); teng('asl summa ham', S1[0], Q);
    const yangi = await qoralama('Q-3', [q(m, 10, 100000)]); rost("yangi F-2 esa yangi usul bilan hisoblanadi", (await akt(yangi))[1] < Q[1], [await akt(yangi), Q]);
  });

  await qadam("tasdiqlovchi ko'rgan summa jimgina o'zgarmaydi", async () => {
    // Yuborilgan/tekshirilgan F-2 da smeta tahriri to'xtamaydi, lekin akt versiyasi oshadi: eski raqamni ko'rib turgan tasdiqlovchi STALE_VERSION oladi.
    const V = async (id) => (await one('select versiya v from t2_akt where id = $1', [id])).v, bilan = (id, to, v) => boss.yoz('akt_lifecycle_transition_v1', { akt_id: id, to_status: to, kutilgan_versiya: v });
    const tur = async (tur, nom, narx, ota = S.bolim, ob = o) => (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, nom, birlik, hajm, narx, summa, kat, daraja, tartib, ota_id) values ($1, $2, $3, $4, 'm3', 10, $5::numeric, $5::numeric * 10, $6, 1, 9400, $7) returning id`, [ob, K, tur, nom, narx, tur === 'bl' ? 'МАШ' : 'МАТ', ota])).id;
    const ish = await tur('bl', 'Kutilayotgan ish', 9000000), bola = await tur('rs', 'Kutilayotgan resurs', 1000, ish), bola2 = await tur('rs', 'Ikkinchi resurs', 1000, ish);
    const f = await qoralama('K-0', [...std(), q(ish, 10, 9000000)]); await holatga(pto, f, 'submitted'); await holatga(boss, f, 'checked');
    const v = await V(f), A = await akt(f); teng("ishning o'z puli hali jamida yo'q", A, await akt(await qoralama('K-N')));
    await sql('delete from t2_qator where id = $1', [bola2]); teng("oxirgisi bo'lmagan resurs: summa ham, versiya ham joyida", [await akt(f), await V(f)], [A, v]);
    await sql('delete from t2_qator where id = $1', [bola]); rost("oxirgi resurs o'chirildi: ishning o'z puli jamiga qo'shildi", (await akt(f))[1] > A[1] + 9e7, [A, await akt(f)]);
    radKod("rahbar ko'rgan versiya bilan tasdiqlanmaydi", await bilan(f, 'approved', v), 'STALE_VERSION'); teng('F-2 hali tekshirilgan holatda', (await one('select lifecycle_status s from t2_akt where id = $1', [f])).s, 'checked');
    const v2 = await V(f), qosh = await tur('rs', 'Qaytarilgan resurs', 1000, ish); teng("resurs qo'shildi: summa yana avvalgidek", await akt(f), A); radKod("bu ham o'zgarish: eski versiya o'tmaydi", await bilan(f, 'approved', v2), 'STALE_VERSION');
    mumkin("yangi summani ko'rgach tasdiqlanadi", await holatga(boss, f, 'approved')); teng('va u muzladi', await akt(f), A); let x = null; try { await sql('delete from t2_qator where id = $1', [qosh]); } catch (e) { x = String(e.message); } rost("tasdiqdan keyin oxirgi resurs o'chmaydi", /F2_QABUL_QILINGAN/.test(x ?? ''), x);
    // Material usuli va foiz ham summani o'zgartiradi. F-2 da yo'q qator tahriri versiyaga tegmaydi.
    const m = await tur('mat', 'Chaqiq tosh', 100000), boshqa = await tur('mat', 'F-2 siz material', 5), g = await qoralama('K-1', [q(m, 10, 100000)]); await holatga(pto, g, 'submitted'); const G = await akt(g); let w = await V(g);
    await sql(`update t2_qator set transport_usul = 'narx_ichida' where id = $1`, [boshqa]); await sql(`update t2_qator set nom = 'Chaqiq tosh 5-20' where id = $1`, [m]); teng("aloqasiz tahrir: versiya o'sha", await V(g), w);
    await sql(`update t2_qator set transport_usul = 'narx_ichida' where id = $1`, [m]); rost("usul almashdi: summa kamaydi", (await akt(g))[1] < G[1], [G, await akt(g)]); radKod("tekshiruvchi eski raqam bilan o'tkaza olmaydi", await bilan(g, 'checked', w), 'STALE_VERSION');
    w = await V(g); mumkin('shartnoma foizi almashdi', await pto.yoz('nakrutka_koef_saqla', { shartnoma_id: S.sh, koef_kod: 'РИСК', qiymat: 3 })); radKod('foizdan keyin ham shunday', await bilan(g, 'checked', w), 'STALE_VERSION');
    w = await V(g); mumkin("o'sha foiz qayta saqlansa versiya o'zgarmaydi", await pto.yoz('nakrutka_koef_saqla', { shartnoma_id: S.sh, koef_kod: 'РИСК', qiymat: 3 })); teng("o'zgarmadi", await V(g), w);
    mumkin('foiz qaytarildi', await pto.yoz('nakrutka_koef_saqla', { shartnoma_id: S.sh, koef_kod: 'РИСК', qiymat: 0 })); teng("tasdiqlangan F-2 foizdan qimirlamadi", await akt(f), A);
  });

  await qadam("begona obyektdagi bola F-2 ni aldamaydi", async () => {
    // Hisob bolani faqat ishning o'z obyektidan sanaydi. Bolaning boshqa obyektga o'tishi o'chirish bilan teng, begona bola esa himoyani ochmaydi.
    const ob2 = (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom) select kompaniya_id, loyiha_id, 'Yon obyekt' from t2_obyekt where id = $1 returning id`, [o])).id;
    const ish = (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, nom, birlik, hajm, narx, summa, kat, daraja, tartib, ota_id) values ($1, $2, 'bl', 'Bolasi bor ish', 'm3', 10, 9000000, 90000000, 'МАШ', 1, 9500, $3) returning id`, [o, K, S.bolim])).id;
    const bola = async (ob) => (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, nom, birlik, hajm, narx, summa, kat, daraja, tartib, ota_id) values ($1, $2, 'rs', 'Bola', 'm3', 1, 1, 1, 'МАТ', 2, 9501, $3) returning id`, [ob, K, ish])).id;
    const oz = await bola(o), f = await qoralama('E-0', [...std(), q(ish, 10, 9000000)]); await tasdiq(f); const A = await akt(f);
    const rad = async (nom, s, p) => { let x = null; try { await sql(s, p); } catch (e) { x = String(e.message); } rost(nom, /F2_QABUL_QILINGAN/.test(x ?? ''), x); teng('jami joyida', await akt(f), A); };
    const begona = await bola(ob2); teng('begona bola osildi: jami joyida', await akt(f), A);
    await rad("begona bola turganda ham o'z oxirgi bolasi o'chmaydi", 'delete from t2_qator where id = $1', [oz]);
    await rad("o'z bolasining obyekti almashtirilmaydi", 'update t2_qator set obyekt_id = $2 where id = $1', [oz, ob2]);
    await rad("ishning o'zi ham boshqa obyektga o'tmaydi", 'update t2_qator set obyekt_id = $2 where id = $1', [ish, ob2]);
    await sql('delete from t2_qator where id = $1', [begona]); teng("begona bolaning o'zi erkin o'chadi", await akt(f), A);
  });

  await qadam("tasdiqdan oldingi nusxaga qaytish", async () => {
    // Smeta podvali yo'q obyekt: tasdiq foizni t2_akt_podval ga yozadi, nusxada esa bu jadval yo'q. Ilgari qaytarish FK tekshiruvida butunlay bekor bo'lardi.
    // (Shartnomali obyektda nusxadan keyin TASDIQLANGAN yangi F-2 reestr yozuvi bilan himoyalangan: u eski qoida, tegilmagan.)
    const ob = (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom) select kompaniya_id, loyiha_id, 'Nusxa obyekti' from t2_obyekt where id = $1 returning id`, [o])).id;
    const m = (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, nom, birlik, hajm, narx, summa, kat, daraja, tartib) values ($1, $2, 'mat', 'Beton', 'm3', 10, 500000, 5000000, 'МАТ', 1, 1) returning id`, [ob, K])).id;
    const f2 = async (raqam, oy) => mumkin(`F-2 ${raqam}`, await pto.yoz('akt_yarat_v2', { obyekt_id: ob, oy, raqam, operation_id: uuid(), qatorlar: [q(m, 2, 500000)] })).akt_id;
    const pod = () => sql(`select akt_id, blok, nk from t2_akt_podval where obyekt_id = $1 order by 1, 2`, [ob]);
    const oldin = await f2('NU-0', '2026-09-01'); await tasdiq(oldin); const bor = await f2('NU-1', '2026-10-01'), B = await akt(bor), P = await pod();
    const nusxa = Number((await one(`select snapshot.ol($1, 'qolda', 'sinov', 'sinov') id`, [ob])).id);
    const yangi = await f2('NU-2', '2026-11-01'); await tasdiq(yangi); await tasdiq(bor); teng('uchala F-2 ning foizi yozilgan', (await pod()).length, 3);
    let j = null, x = null; try { j = (await one(`select snapshot.qaytar($1, $2, 'sinov') j`, [nusxa, `QAYTAR ${nusxa}`])).j; } catch (e) { x = String(e.message); }
    rost('nusxaga qaytdi', Number(j?.snapshot_id) === nusxa, x); teng("keyingi F-2 ketdi, nusxadagi qoralama yana qoralama", [(await sql('select id from t2_akt where id = $1', [yangi])).length, (await one('select holat h from t2_akt where id = $1', [bor])).h], [0, 'qoralama']);
    teng("nusxadan oldin tasdiqlangan F-2 ning foizi joyida, qolgani yo'q", await pod(), P); teng('qoralama summasi joyida', await akt(bor), B);
    if (j) { await tasdiq(bor); teng('qayta tasdiqlanadi va muzlaydi', [await akt(bor), (await pod()).length], [B, 2]); }
  });

  await qadam("summa hajm × narxga teng emas: faqat ogohlantirish (egasi 2026-12-31)", async () => {
    // 2 × 500 000 = 1 000 000, hujjatda 100 000 000. Tasdiqlovchi ikkala raqamni ko'radi, tasdiq o'tadi, hujjat summasi o'zgarmaydi.
    const katta = [{ ...q(r['Beton M300'], 2, 500000), certified_amount: 1e8 }, q(r.Ishchi, 10, 10000)], ogoh = (j) => (j.ogohlantirishlar ?? []).filter((x) => x.code === 'SUMMA_HAJM_NARX_FARQ');
    const o1 = await qoralama('O-0', katta), yub = ogoh((await holatga(pto, o1, 'submitted')).j); await holatga(boss, o1, 'checked'); const ts = await holatga(boss, o1, 'approved'); mumkin('farqli F-2 tasdiqlanadi', ts);
    const g = ogoh(ts.j)[0]; teng('yuborishda ham, tasdiqda ham bitta ogohlantirish: qator, ikkala raqam va farq', [yub.length, g?.soni, g?.qatorlar.map((x) => [x.qator_id, son(x.summa), son(x.hisob), son(x.farq)])], [1, 1, [[Number(r['Beton M300']), 1e8, 1e6, 99e6]]]);
    rost('matnda ham ikkala raqam', /Beton M300.*hujjatda 100 000 000\.00, hajm x narx 1 000 000\.00, farq 99 000 000\.00/.test(g?.xabar ?? ''), g?.xabar); teng("hujjatdagi summa o'zgarmadi", (await one('select sum(certified_amount)::float8 s from t2_akt_qator where akt_id = $1', [o1])).s, 1e8 + 1e5);
    const st = await qoralama('O-S', (await qaytar(o1)).map((x) => ({ ...x, certified_amount: x.qator_id == r['Beton M300'] ? -1e8 : x.certified_amount }))); teng('storno qayta aytmaydi: summasi manbadan', ogoh((await holatga(pto, st, 'submitted')).j), []);
    const o2 = await qoralama('O-1', [{ ...q(r['Beton M300'], 2, 500000), certified_amount: 1000000.9 }, q(r.Ishchi, 10, 10000)]); teng('yaxlitlash farqi (0,90 so\'m) aytilmaydi', ogoh((await holatga(pto, o2, 'submitted')).j), []);
    const sim = (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, nom, birlik, hajm, narx, summa, kat, daraja, tartib, ota_id) values ($1, $2, 'mat', 'Sim', 'm', 10, 1000, 10000, 'МАТ', 1, 9300, $3) returning id`, [o, K, S.bolim])).id;
    const o3 = await qoralama('O-2', [{ ...q(sim, 5, 1000), certified_amount: 7000 }]), v = (await one('select versiya from t2_akt where id = $1', [o3])).versiya, y = await boss.yoz('akt_tasdiqlash', { akt_id: o3, kutilgan_versiya: v, operation_id: uuid() });
    mumkin('yordamchi yo\'li ham tasdiqlaydi', y); teng('va u ham aytadi', ogoh(y.j.natija ?? y.j).length, 1);
  });

  await qadam('imzolangan jami tiklangandan keyin', async () => {
    const f = await qoralama('T-0', std(3)); await tasdiq(f); const st = await qoralama('T-S', await qaytar(f)); await pto.yoz('akt_podval_yoz_v1', { kompaniya_id: K, akt_id: st, blok: String(f), manba: 'storno', podval: null, manba_akt_id: f });
    await sql(`update t2_f2_reestr_jami set kim = 'actor:1', qqssiz = 2500000, qqs_bilan = 2800000 where akt_id = $1 and holat = 'faol'`, [f]);
    const y = (await one(`select _t2_f2_imzo_tikla_v1(array[$1]::bigint[], true, $2::jsonb) x`, [f, { kim: 'egasi', summa: { [f]: 2800000 } }])).x; teng('tiklandi, qoralama stornosi aytildi', [y.ok, y.aktlar[0]?.qoralama_storno, await akt(f)], [true, [Number(st)], [2500000, 2800000]]);
    await tasdiq(st); teng("tiklashdan OLDIN tuzilgan storno ham imzolangan summani aynan qaytaradi", await akt(st), [-2500000, -2800000]);
    // Buyurtmachi qabul qilgan F-2 (yoki stornosi) reestrdan tiklanmaydi.
    const qabul = async (id) => { const t = mumkin('buyurtmachiga', await pto.yubor('/api/tomon', { amal: 'taqdim_yarat', aloqa_id: S.aloqa.B, resurs: 'f2', manba_id: id })).id; mumkin('buyurtmachi qabul qildi', await buyurtmachi.yubor('/api/tomon', { amal: 'qaror', taqdim_id: t, qaror: 'qabul' })); };
    const tikla = async (id) => (await one(`select _t2_f2_imzo_tikla_v1(array[$1]::bigint[]) x`, [id])).x.rad.map((x) => x.sabab), qolda = (id) => sql(`update t2_f2_reestr_jami set kim = 'actor:1', qqssiz = 2500000, qqs_bilan = 2800000 where akt_id = $1 and holat = 'faol'`, [id]);
    const v = await qoralama('V-0', std(3)); await tasdiq(v); await qolda(v); teng('qabuldan oldin tiklash mumkin', await tikla(v), []); await qabul(v); teng('buyurtmachi qabul qilgan F-2 tiklanmaydi', await tikla(v), ['BUYURTMACHI_QABUL_QILGAN']);
    const w = await qoralama('W-0', std(3)); await tasdiq(w); await qolda(w); const ws = await qoralama('W-S', await qaytar(w)); await tasdiq(ws); await qabul(ws); teng('stornosi qabul qilingani ham', await tikla(w), ['STORNOSINI_BUYURTMACHI_QABUL_QILGAN']);
  });
});
