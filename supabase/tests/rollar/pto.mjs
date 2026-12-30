// PTO: smeta -> fakt -> F-2 -> nakopitelniy -> ostatka -> Forma-3 -> hujjat, dekabr oyi to'liq sikli. Pul qo'lda hisoblangan; ustama — mustaqil oracle (kaskad).
// Dekabr F-2: A 3 m3 = 5 760 000 (beton 1 530 000 + armatura 3 600 000 + ishchi 150 000 + qoplama keramik 480 000), B +4 m2 = 4 000 000,
// noyabrdagi B dan storno -2 m2 = -2 000 000. Jami 7 760 000. Ikki oy: 30 320 000.
import { rolSinovi } from '../lib/rol-sinovi.mjs';
import { kaskad, nkBirlash, matn } from '../lib/pto-oracle.mjs';
import { f2Obyekt, OYLAR } from './yordam/f2-obyekt.mjs';

const T = (s) => BigInt(s) * 100n; const son = (x) => (x == null ? null : Number(x));
/** Qo'lda yig'ilgan kategoriyalardan: [ustamasiz, ИТОГО-4 ustamali, QQS bilan]. */
const ustama = (chel, mat) => { const k = kaskad({ chel: T(chel), mat: T(mat) }, nkBirlash()); return [k.ustamasiz, k.itogo4, k.qqs_bilan].map((x) => Number(matn(x))); };
const uch = (p) => (p ? [son(p.ustamasiz), son(p.ustamali), son(p.qqs_bilan)] : p);
const NOY = ustama(300000, 22260000), DEK = ustama(150000, 7610000);

await rolSinovi('pto', async (c) => {
  const { S, G, kim, mumkin, taqiq, radKod, teng, rost, otkazildi, qadam, one, sql } = c;
  const men = kim('K', 'pto'), prorab = kim('K', 'prorab'), boss = kim('K', 'boss'), begona = kim('X', 'pto');
  const D = await f2Obyekt(c); const { O, A, B, sh } = D; const op = () => crypto.randomUUID(); let f2;
  const nak = async (davr) => (await men.ol('/api/hujjat-nazorat', { amal: 'nakopitelniy', obyekt_id: O, davr })).j;
  const jami = async (id) => { const a = await one(`select hujjat_jami j, lifecycle_status s from t2_akt where id = $1`, [id]); return [son(a.j), a.s]; };

  await qadam('smeta', async () => {
    const q = Object.fromEntries((await sql(`select nom, summa from t2_qator where obyekt_id = $1`, [O])).map((x) => [x.nom, son(x.summa)]));
    teng("smeta: A 17 600 000, B 20 000 000, narxsiz qoplama NULL (0 emas)", [q['Beton quyish'], q.Qolip, q.Qoplama], [17600000, 20000000, null]);
    teng('noyabr F-2 jami 22 560 000, tasdiqlangan', await jami(D.f2n), [22560000, 'approved']);
  });

  await qadam('dekabr fakti va zamena', async () => {
    await D.ok('fakt A', await prorab.yoz('fakt_yoz_v2', { obyekt_id: O, sana: '2026-12-05', qatorlar: [{ qator_id: A, hajm: 3 }] }));
    const b = { obyekt_id: O, sana: '2026-12-08', qatorlar: [{ qator_id: B, hajm: 4 }], operation_id: op() };
    mumkin('B ga fakt yozadi (4 m2)', await men.yoz('fakt_yoz_v2', b)); const t = mumkin('takror operation_id qabul qilinadi', await men.yoz('fakt_yoz_v2', b));
    teng('takror ikkinchi fakt yaratmadi', [t.takror, (await one(`select sum(q.hajm)::float s from t2_akt_qator q join t2_akt a on a.id = q.akt_id where a.tur = 'fakt' and q.qator_id = $1`, [B])).s], [true, 16]);
    const qop = (await one(`select id from t2_qator where ota_id = $1 and nom = 'Qoplama'`, [A])).id;
    mumkin('narxsiz qoplamani narxlisiga zamena qiladi', await men.yoz('ish_abc_saqla_v1', { obyekt_id: O, command: 'resurs_zamena', almashtirilayotgan_qator_id: qop, sabab: 'narx topildi', resurslar: [{ nom: 'Qoplama keramik', birlik: 'm2', norma: 2, kat: 'МАТ', narx: 80000 }] }));
    teng('zamenadan keyin A = 19 200 000, asl qator joyida va NULL', [son((await one(`select summa from t2_qator where id = $1`, [A])).summa), (await one(`select summa from t2_qator where id = $1`, [qop])).summa], [19200000, null]);
  });

  await qadam('F-2 qoralama', async () => {
    const faqatA = await D.qur([[A, 3]]), toliq = await D.qur([[A, 3], [B, 4]]);
    const pv = mumkin('saqlashdan oldin jamini ko\'radi', await men.yubor('/api/f2-qoralama-preview', { obyekt_id: O, qatorlar: toliq }));
    teng("ko'rik: 9 760 000 ustamasiz, ustamali va QQS bilan oracle ga teng", uch(pv.natija?.paket), ustama(150000, 9610000));
    const b = { obyekt_id: O, oy: OYLAR.dek, qatorlar: faqatA, raqam: 'SH-2/12', operation_id: op() };
    f2 = mumkin('dekabr F-2 qoralamasini tuzadi', await men.yoz('akt_yarat_v2', b)).akt_id;
    teng('takror operation_id shu hujjatni qaytaradi', (await men.yoz('akt_yarat_v2', b)).j.akt_id, f2);
    radKod('shu oyga ikkinchi F-2 (boshqa ish) ochilmaydi', await men.yoz('akt_yarat_v2', { ...b, qatorlar: await D.qur([[B, 4]]), raqam: 'SH-2/12b', operation_id: op() }), 'F2_OY_HUJJAT_BOR');
    const manba = await sql(`select id, qator_id, certified_unit_price narx, certified_quantity hajm from t2_akt_qator where akt_id = $1 and qator_id in (select id from t2_qator where id = $2 or ota_id = $2)`, [D.f2n, B]);
    const storno = (ulush) => manba.map((m) => { const h = -Number(m.hajm) * ulush; return { qator_id: m.qator_id, certified_quantity: h, ...(m.narx == null ? { price_intentionally_absent: true } : { certified_unit_price: Number(m.narx), certified_amount: h * Number(m.narx) }),
      izoh: 'Сторно (eski F2)', raw_snapshot: { source: 'storno', stornoOf: D.f2n, manba_akt_qator_id: m.id } }; });
    const l = [...toliq, ...storno(2 / 12)]; const pv2 = (await men.yubor('/api/f2-qoralama-preview', { obyekt_id: O, akt_id: f2, qatorlar: l })).j;
    teng("storno + yangi hajm bor qoralamaning server jami ko'rinadi", uch(pv2.natija?.paket) ?? pv2.natija?.code, DEK, { nuqson: "R-PTO-1 ko'rik storno va yangi hajmni bir ishda ko'rsa QATOR_TAKROR deydi, saqlash esa qabul qiladi" });
    const v = await D.versiya(f2);
    radKod('manbadan ortiq storno rad (15 > 12)', await men.yoz('f2_qoralama_yangila_v1', { akt_id: f2, kutilgan_versiya: v, qatorlar: [...toliq, ...storno(15 / 12)] }), 'STORNO_LINE_INVALID');
    mumkin('qoralamaga B va stornoni qo\'shadi', await men.yoz('f2_qoralama_yangila_v1', { akt_id: f2, kutilgan_versiya: v, qatorlar: l }));
    radKod('eskirgan versiya bilan ustidan yozilmaydi', await men.yoz('f2_qoralama_yangila_v1', { akt_id: f2, kutilgan_versiya: v, qatorlar: faqatA }), 'STALE_VERSION');
    teng('qoralama jami 5 760 000 + 4 000 000 - 2 000 000 = 7 760 000', await jami(f2), [7760000, 'draft']);
    mumkin('storno hajmi faktdan ham ayriladi (-2 m2)', await men.yoz('fakt_yoz_v2', { obyekt_id: O, sana: '2026-12-20', qatorlar: [{ qator_id: B, hajm: -2, izoh: 'storno' }] }));
    mumkin('direktorga yuboradi', await D.holat(men, f2, 'submitted'));
    radKod('yuborilgan F-2 tahrirlanmaydi', await men.yoz('f2_qoralama_yangila_v1', { akt_id: f2, kutilgan_versiya: await D.versiya(f2), qatorlar: faqatA }), 'AKT_QORALAMA_EMAS');
    for (const to of ['checked', 'approved']) await D.ok(to, await D.holat(boss, f2, to));
    teng('noyabr F-2 muzlagan: jami o\'zgarmadi', await jami(D.f2n), [22560000, 'approved']);
  });

  await qadam('bir xil jami hamma joyda', async () => {
    for (const [akt, k, oy] of [[D.f2n, NOY, 'noyabr'], [f2, DEK, 'dekabr']]) { const p = (await men.soro('akt_summa_paket_v1', { akt_id: akt })).j; teng(`${oy} F-2: ustamasiz, ИТОГО-4, QQS bilan = qo'lda kaskad`, uch(p.natija?.paket ?? p.natija), k); }
    const n = await nak(OYLAR.noy), d = await nak(OYLAR.dek);
    teng('nakopitelniy noyabr: oldingi 0, oy 22 560 000, jami 22 560 000', [n.jami.oldingi_summa, n.jami.joriy_tasdiqlangan_summa, n.jami.jami_tasdiqlangan_summa], [0, 22560000, 22560000]);
    teng('nakopitelniy dekabr: oldingi 22 560 000, oy 7 760 000, jami 30 320 000', [d.jami.oldingi_summa, d.jami.joriy_tasdiqlangan_summa, d.jami.jami_tasdiqlangan_summa], [22560000, 7760000, 30320000]);
    const h = (j, id) => { const q = j.qatorlar.find((x) => x.qator_id === id); return [q.oldingi_hajm, q.joriy_hajm, q.jami_hajm, q.qoldiq_hajm].map(son); };
    teng('hajm: A 6 + 3 = 9, qoldiq 1; B 12 + 4 - 2 = 14, qoldiq 6', [h(d, A), h(d, B)], [[6, 3, 9, 1], [12, 2, 14, 6]]);
    // Ostatka: A 1 m3 = 510 000 + 1 200 000 + 50 000; keramik qoplama 20 - 12 (narxsiz olingan) - 6 = 2 m2 = 160 000; B 6 m2 = 6 000 000.
    teng('ostatka 7 920 000 ustamasiz, ustamali oracle ga teng', uch((await men.ol('/api/object-ostatka', { obyektlar: O })).j.objects?.[0]?.paket), ustama(50000, 7870000));
    const f3 = (akt, oy, oxiri, raqam) => men.yubor('/api/hujjat-nazorat', { amal: 'forma3-yarat', obyekt_id: O, shartnoma_id: sh, loyiha_id: S.loyiha, davr_boshi: oy, davr_oxiri: oxiri, akt_ids: [akt], raqam });
    const n3 = mumkin('noyabr Forma-3', await f3(D.f2n, OYLAR.noy, '2026-11-30', 'F3-2/11')), d3 = mumkin('dekabr Forma-3', await f3(f2, OYLAR.dek, '2026-12-31', 'F3-2/12'));
    radKod('bitta F-2 ikkinchi Forma-3 ga kirmaydi', await f3(f2, OYLAR.dek, '2026-12-31', 'F3-2/12b'), 'FORMA3_AKT_BAND', { nuqson: "R-PTO-4 Forma-3 biznes radi 502 va «Ma'lumotni yuklab bo'lmadi» bo'lib chiqadi, sababi yo'qoladi" });
    teng('takror Forma-3 yozilmadi', (await one(`select count(*)::int n from t2_forma3 where obyekt_id = $1`, [O])).n, 2);
    const sv = (await men.soro('shartnoma_svod_v1')).j.natija.shartnomalar.find((x) => x.id === sh);
    teng('shartnoma svodida F-2 va Forma-3 summalari bir xil', [sv.f2.map((x) => son(x.hujjat_jami)), sv.f3.map((x) => son(x.bajarilgan_f2_summa)), [n3, d3].map((x) => son(x.bajarilgan_f2_summa))], [[22560000, 7760000], [22560000, 7760000], [22560000, 7760000]]);
    const rp = (await boss.soro('rahbar_panel_v1', {})).j.natija.obyektlar.find((x) => x.obyekt_id === O);
    teng('rahbar paneli: shu obyekt F-2 si 30 320 000 va ustamali oylar yig\'indisi', uch(rp.f2), [30320000, NOY[1] + DEK[1], NOY[2] + DEK[2]].map((x) => Math.round(x * 100) / 100));
    teng('direktor sahifasi: tasdiqlangan 30 320 000', son((await boss.ol('/api/boss-dashboard')).j.executive.objects.find((x) => x.object_id === O).approved_known), 30320000);
    await D.ok('doira', await boss.yubor('/api/kompaniya-taklif', { amal: 'yarat', aloqa_id: S.aloqa.B, obyekt_idlar: [O] })); const by = kim('B', 'buyurtmachi');
    mumkin('buyurtmachiga F-2 ni topshiradi', await men.yubor('/api/tomon', { amal: 'taqdim_yarat', aloqa_id: S.aloqa.B, resurs: 'f2', manba_id: D.f2n }));
    teng("buyurtmachi topshirilgan F-2 ni ko'radi (1 ta)", (await by.ol('/api/tomon', { bolim: 'obyektlar' })).j.natija?.find((x) => x.obyekt_id === O)?.f2?.soni, 1);
    const bk = (await by.ol('/api/tomon', { bolim: 'obyektlar', ustama: 1, obyekt_id: O })).j;
    teng("buyurtmachi ko'radigan ustamali = PTO dagi", son(bk.natija?.[0]?.f2?.ustama_jami?.ustamali) ?? bk.code, NOY[1], { nuqson: "R-PTO-2 darvoza tomon so'rovidagi obyekt_id ni egasi kompaniyasi bilan tekshiradi: hamkor doim 403 oladi" });
  });

  await qadam('hujjatlar', async () => {
    const h = (b) => men.yubor('/api/hujjat-yarat', { obyekt_id: O, ...b }); const bor = (j, x) => JSON.stringify(j).replace(/\s| /g, '').includes(x.toFixed(2).replace('.', ','));
    teng("hujjatlar ro'yxatida ikki F-2 bor", (mumkin("hujjatlar ro'yxati", await h({ amal: 'royxat' })).hujjatlar ?? []).filter((x) => x.tur === 'f2').length, 2);
    const f = mumkin("F-2 ko'rinishi yasaladi", await h({ amal: 'korinish', tur: 'f2', akt_id: D.f2n })); rost("F-2 qog'ozida ustamali va QQS bilan summa bazadagidek", bor(f, NOY[1]) && bor(f, NOY[2]), f.fayl_nomi);
    for (const [tur, b] of [['nakopitelniy', { oy: '2026-12' }], ['ostatka', {}], ['slichitelniy', {}], ['m29', { oy: '2026-12' }]]) mumkin(`${tur} ko'rinishi yasaladi`, await h({ amal: 'korinish', tur, ...b }));
    await D.ok('token', await kim(S.super, S.K.id).yoz('token_toldir_v1', { maqsad_kompaniya_id: S.K.id, miqdor: 1000, tur_harakat: 'toldirish', izoh: 'sinov' }));
    for (const [format, bosh] of [['xlsx', 'PK'], ['pdf', '%PDF']]) {
      const r = await G.sorov(new Request('https://qurai.sinov.invalid/api/hujjat-yarat', { method: 'POST', headers: { Origin: 'https://qurai.sinov.invalid', Cookie: await G.cookie(men.id), 'Content-Type': 'application/json' },
        body: JSON.stringify({ amal: 'yarat', tur: 'f2', format, akt_id: D.f2n, obyekt_id: O, kompaniya_id: S.K.id }) }));
      const b = Buffer.from(await r.arrayBuffer()); rost(`F-2 ${format} fayli yuklanadi`, r.status === 200 && b.subarray(0, bosh.length).toString() === bosh, { status: r.status, bosh: b.subarray(0, 120).toString() });
    }
    otkazildi('hujjatning kompaniya diskiga yozilishi', "R2 sinovda yo'q (X-Disk-Holat: xato:CONFIG), fayl baribir beriladi");
  });

  await qadam('ijro hujjatlari', async () => {
    const m = { tur: 'aosr', raqam: 'AOSR-1', sana: '2026-12-06', ish_nomi: 'Beton quyish', ish_tavsifi: 'poydevor', boshlanish_sana: '2026-12-05', tugash_sana: '2026-12-06', materiallar: 'Beton M300' }; const o = op();
    const a = mumkin('AOSR tuzadi', await men.yoz('aosr_yoz_v2', { obyekt_id: O, malumot: m, operation_id: o }));
    teng('AOSR takrori ikkinchi akt yaratmaydi', (await men.yoz('aosr_yoz_v2', { obyekt_id: O, malumot: m, operation_id: o })).j.id, a.id);
    radKod("AOSR ni o'zi «tasdiqlangan» qila olmaydi", await men.yoz('aosr_yoz_v2', { obyekt_id: O, malumot: { ...m, raqam: 'AOSR-2', holat: 'tasdiqlangan' } }), 'TASDIQ_BOSHQA_TOMON');
    mumkin("AOSR ni smeta ishiga bog'laydi", await men.yoz('aosr_bog_saqla', { aosr_ids: [a.id], qator_ids: [A] }));
    mumkin('ish jurnali kunini yozadi', await men.yoz('aosr_jurnal_kun_yoz_v1', { obyekt_id: O, sana: '2026-12-05', malumot: { ob_havo: 'quyoshli', harorat: 4 } }));
    mumkin('beton jurnaliga yozadi', await men.yoz('aosr_jurnal_yozuv_yoz_v1', { obyekt_id: O, sana: '2026-12-05', tur: 'beton', qiymatlar: { marka: 'M300', hajm: 3 }, boglam: { qator_id: A } }));
    teng('jurnal bazada: 1 kun, 1 beton yozuvi', (await one(`select (select count(*)::int from t2_aosr_jurnal_kun where obyekt_id = $1) k, (select count(*)::int from t2_aosr_jurnal_yozuv where obyekt_id = $1 and holat = 'faol') y`, [O])), { k: 1, y: 1 });
    otkazildi("ish jurnalini qayta o'qish (aosr_jurnal_ol_v1)", "sinov asbobi: lib/jonli/postgrest.mjs GET dagi jsonb parametrni matn qilib yuboradi (FILTR_NOTOGRI)");
  });

  await qadam('smeta versiyasi', async () => {
    const surat = async () => (await one(`select md5(string_agg(id || ':' || coalesce(hajm::text, '-') || ':' || coalesce(narx::text, '-') || ':' || versiya_holat, ',' order by id)) m from t2_qator where obyekt_id = $1`, [O])).m; const oldin = await surat();
    const v = mumkin('korrektirovka versiyasini ochadi', await men.yoz('smeta_versiya_yarat_v1', { obyekt_id: O, nom: 'Dekabr korrektirovkasi', tur: 'korrektirovka', manba_sana: '2026-12-20' }));
    mumkin('versiyaga pozitsiya kiritadi', await men.yoz('smeta_versiya_pozitsiya_yoz_v1', { versiya_id: v.versiya_id, pozitsiyalar: [{ tartib: 1, tur: 'ish', kod: 'S-A', nom: 'Beton quyish', birlik: 'm3', hajm: 12 }] }));
    teng("yangi versiya joriy smeta qatorlariga tegmadi", await surat(), oldin);
    const q = (await men.jadval('t2_qator', `obyekt_id=eq.${O}`)).j; rost("sukut o'qish faqat faol qatorlarni beradi", q.qatorlar?.length === 9 && q.qatorlar.every((x) => x.versiya_holat === 'faol'), { soni: q.qatorlar?.length });
  });

  await qadam('ish qatorida ham puli bor F-2', async () => {
    // Pul resurslarda turadi. Ish qatoriga ham narx yozilsa hujjat jami uni qo'shadi, server yadrosi (barg qoidasi) esa qo'shmaydi: ikki xil jami chiqadi.
    const narxli = { qator_id: B, certified_quantity: 1, certified_unit_price: 1000000, certified_amount: 1000000 };
    for (const [nom, qatorlar] of [['faqat ishda', [narxli]], ['ishda ham, resursda ham', [narxli, ...(await D.qur([[B, 1]])).slice(1)]]]) {
      const r = (await men.yoz('akt_yarat_v2', { obyekt_id: O, oy: '2027-01-01', raqam: 'SH-2/01 ' + nom, qatorlar })).j; const p = r.ok ? (await men.soro('akt_summa_paket_v1', { akt_id: r.akt_id })).j.natija : null;
      rost(`pul ${nom}: hujjat jami = yadro jami (yoki server rad etadi)`, r.ok === false || son(r.jami) === son((p?.paket ?? p)?.ustamasiz), { hujjat: r.jami, yadro: (p?.paket ?? p)?.ustamasiz },
        { nuqson: "R-PTO-3 hujjat jami ish va resurs pulini qo'shib sanaydi, yadro faqat resursni (Q-S1 ildizi)" });
      if (r.akt_id) mumkin('sinov qoralamasi bekor qilinadi', await D.holat(men, r.akt_id, 'cancelled', { sabab: 'sinov' }));
    }
  });

  await qadam('ruxsat chegaralari', async () => {
    taqiq("to'lov yozmaydi", await men.yoz('tolov_yoz', { shartnoma_id: sh, summa: 5, tur: 'tolov', sana: '2026-12-01' }));
    taqiq("to'lovlarni o'qimaydi", await men.jadval('t2_tolov', `kompaniya_id=eq.${S.K.id}`));
    taqiq('xarajat yozmaydi', await men.yoz('xarajat_kirit_v1', { sana: '2026-12-01', kat: 'МАТ', summa: 5 }));
    taqiq("buxgalteriya daftarini ko'rmaydi", await men.soro('bux_osv_v1', {}));
    taqiq("a'zo qo'shmaydi", await men.yubor('/api/company', { action: 'member_add', login: 'sinov_z', rol: 'pto' }));
    taqiq('oylik hisoblamaydi', await men.yoz('hr_oylik_v1', { oy: '2026-11-01' }));
    const l = [{ qator_id: A, certified_quantity: 1, price_intentionally_absent: true }];
    taqiq("begona PTO F-2 tuzmaydi", await begona.yoz('akt_yarat_v2', { obyekt_id: O, oy: '2027-02-01', qatorlar: l })); taqiq('begona PTO fakt yozmaydi', await begona.yoz('fakt_yoz_v2', { obyekt_id: O, sana: '2026-12-09', qatorlar: [{ qator_id: A, hajm: 1 }] }));
    taqiq('begona PTO F-2 ni bekor qilmaydi', await D.holat(begona, f2, 'cancelled', { sabab: 'x' })); taqiq("begona PTO nakopitelniyni ko'rmaydi", await begona.ol('/api/hujjat-nazorat', { amal: 'nakopitelniy', obyekt_id: O }));
    taqiq("begona PTO F-2 qatorlarini o'qimaydi", await begona.jadval('t2_akt_qator', `obyekt_id=eq.${O}`)); taqiq("begona PTO hujjat ro'yxatini ko'rmaydi", await begona.yubor('/api/hujjat-yarat', { amal: 'royxat', obyekt_id: O }));
    taqiq("begona PTO ko'rik orqali narx bilmaydi", await begona.yubor('/api/f2-qoralama-preview', { obyekt_id: O, qatorlar: l }));
    teng('radlardan keyin F-2 va fakt o\'zgarmadi', [await jami(f2), (await one(`select count(*)::int n from t2_akt where obyekt_id = $1 and tur = 'fakt'`, [O])).n], [[7760000, 'approved'], 5]);
  });
});
