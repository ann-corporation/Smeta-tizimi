// BUGALTER: Forma-3, buyurtmachi to'lovi, qaytarim, qarz zanjiri, DS va sotuv, xarajat, faktura, kassa, daftar. F-2, fakt va smetaga tegmaydi.
// Noyabr F-2: ustamasiz 22 560 000, ustamali (ИТОГО-4) 28 550 546.32, QQS bilan 31 976 611.88. To'lov 10 000 000 + avans 5 000 000 - qaytarim 1 000 000 = 14 000 000.
// Qarz (QQS bilan) = 31 976 611.88 - 14 000 000 = 17 976 611.88.
import { rolSinovi } from '../lib/rol-sinovi.mjs';
import { f2Obyekt, OYLAR } from './yordam/f2-obyekt.mjs';

const son = (x) => (x == null ? null : Number(x)); const SOTUV = 31976611.88, QARZ = 17976611.88;

await rolSinovi('bugalter', async (c) => {
  const { S, kim, mumkin, taqiq, radKod, teng, rost, otkazildi, qadam, one, sql } = c; const K = S.K.id;
  const men = kim('K', 'bugalter'), boss = kim('K', 'boss'), begona = kim('X', 'bugalter'); const D = await f2Obyekt(c); const { O, A, sh } = D; const op = () => crypto.randomUUID();
  const ICHKI = "R-BUGALTER-1 sb-yoz ichki tekshiruvi buyruq siyosati o'rniga nom bo'yicha document.write talab qiladi";
  const tolov = (b, k = men) => k.yoz('tolov_yoz', { shartnoma_id: sh, obyekt_id: O, tur: 'tolov', sana: '2026-12-01', ...b });
  const tolovlar = async () => (await sql(`select tur, summa, holat from t2_tolov where shartnoma_id = $1 order by id`, [sh])).map((x) => [x.tur, son(x.summa), x.holat]);
  const qarz = async () => { const x = (await men.soro('qarz_svod_v1')).j.natija.qatorlar.find((q) => q.shartnoma_id === sh); return { qarz: son(x.qarz), sotuv: son(x.f3_sotuv), tolangan: son(x.tolangan), f2: son(x.f2_nakrutkasiz), shartnoma: son(x.shartnoma_summa), sabab: x.qarz_sabab ?? null }; };
  /** Bugalter qila olmasa (ma'lum nuqson) — zanjir davomi uchun direktor bajaradi. */
  const sverka = async (nom, b) => { const r = await men.yoz('sverka_yozuv_v1', { shartnoma_id: sh, ...b }); mumkin(nom, r, { nuqson: ICHKI }); if (r.j?.ok !== true) await D.ok(nom, await boss.yoz('sverka_yozuv_v1', { shartnoma_id: sh, ...b })); };

  await qadam('Forma-3', async () => {
    const b = { amal: 'forma3-yarat', obyekt_id: O, shartnoma_id: sh, loyiha_id: S.loyiha, davr_boshi: OYLAR.noy, davr_oxiri: '2026-11-30', akt_ids: [D.f2n], raqam: 'F3-2/11', operation_id: op() };
    const f = mumkin('noyabr Forma-3 ni tuzadi', await men.yubor('/api/hujjat-nazorat', b)); teng('takror bosish shu Forma-3 ni qaytaradi', (await men.yubor('/api/hujjat-nazorat', b)).j.forma3_id, f.forma3_id);
    const sv = mumkin('shartnoma svodini ochadi', await men.soro('shartnoma_svod_v1')).natija.shartnomalar.find((x) => x.id === sh);
    teng('javob, baza va svodda bajarilgan F-2 bir xil: 22 560 000 (Q-S1)', [f.bajarilgan_f2_summa, (await one(`select bajarilgan_f2_summa s from t2_forma3 where id = $1`, [f.forma3_id])).s, sv.f3[0].bajarilgan_f2_summa, sv.f2[0].hujjat_jami].map(son), [22560000, 22560000, 22560000, 22560000]);
    const h = mumkin("qayta hisoblashni ko'radi", await men.yubor('/api/hujjat-nazorat', { amal: 'forma3-qayta-hisobla', forma3_id: f.forma3_id })); teng('qayta hisob ustamali va QQS bilan summani beradi', [son(h.yadro?.ustamali), son(h.yadro?.qqs_bilan)], [28550546.32, SOTUV]);
  });

  await qadam("to'lov", async () => {
    teng("to'lov va sotuv yo'q: qarz noma'lum (0 emas)", await qarz(), { qarz: null, sotuv: 0, tolangan: 0, f2: 22560000, shartnoma: 112000000, sabab: 'F3_YOQ' });
    const o = op(); const t = mumkin("buyurtmachi to'lovini yozadi", await tolov({ summa: 10000000, operation_id: o })); teng("takror operation_id ikkinchi to'lov yozmaydi", (await tolov({ summa: 10000000, operation_id: o })).j.tolov_id, t.tolov_id);
    radKod("bir xil sana va summa — dublikat so'raydi", await tolov({ summa: 10000000 }), 'DUBLIKAT_OGOH'); radKod("manfiy to'lov rad", await tolov({ summa: -5 }), 'SUMMA_MANFIY'); radKod("nol to'lov rad", await tolov({ summa: 0 }), /summa 0/);
    mumkin("qaytarilgan pulni «qaytarim» qilib yozadi", await tolov({ summa: 1000000, tur: 'qaytarim', sana: '2026-12-10' })); mumkin('avans yozadi', await tolov({ summa: 5000000, tur: 'avans', sana: '2026-12-11' }));
    teng('bazada uch yozuv, radlar iz qoldirmadi', await tolovlar(), [['tolov', 10000000, 'faol'], ['qaytarim', 1000000, 'faol'], ['avans', 5000000, 'faol']]);
    teng("to'langan 10 000 000 + 5 000 000 - 1 000 000, qarz hali noma'lum", [(await qarz()).tolangan, (await qarz()).qarz], [14000000, null]);
    const v = async () => (await one(`select versiya v from t2_tolov where id = $1`, [t.tolov_id])).v; const eski = await v();
    mumkin("to'lov izohini tuzatadi", await men.yoz('tolov_tahrir', { tolov_id: t.tolov_id, izoh: "to'lov topshiriqnomasi 15", kutilgan_versiya: eski }));
    rost('eskirgan versiya bilan tuzatish rad', (await men.yoz('tolov_tahrir', { tolov_id: t.tolov_id, summa: 1, kutilgan_versiya: eski })).j.sabab === 'versiya');
    const m = (await men.yoz('tolov_tahrir', { tolov_id: t.tolov_id, summa: -7, kutilgan_versiya: await v() })).j; rost("tahrirlashda ham manfiy to'lov rad", m.ok === false, { javob: m, baza: await tolovlar() }, { nuqson: "R-BUGALTER-2 tolov_tahrir manfiy summani qabul qiladi (tolov_yoz dagi himoya tahrirda yo'q)" });
    if (m.ok) await D.ok('summani joyiga qaytarish', await men.yoz('tolov_tahrir', { tolov_id: t.tolov_id, summa: 10000000, kutilgan_versiya: await v() }));
  });

  await qadam('qarz zanjiri va DS', async () => {
    await sverka('Forma-3 sotuvini (QQS bilan) yozadi', { tur: 'f3_sotuv', malumot: { raqam: 'S-1', sotuv_sana: '2026-12-02', sotuv_summa: SOTUV, nds_foiz: 12 } });
    await sverka("qo'shimcha kelishuvni (DS) yozadi", { tur: 'ds', malumot: { raqam: 'DS-1', sana: '2026-12-02', jami_nds_bilan: 120000000 } });
    teng('qarz 31 976 611.88 - 14 000 000 = 17 976 611.88, shartnoma summasi DS dan', await qarz(), { qarz: QARZ, sotuv: SOTUV, tolangan: 14000000, f2: 22560000, shartnoma: 120000000, sabab: null });
    const z = (await c.rpc('t2_tolov_zanjir_v1', { p_kompaniya_id: K, p_actor_id: men.id, p_obyekt_id: null, p_shartnoma_id: sh })).yuqori[0];
    teng("to'lov zanjiri ham shu raqamlar", [z.f2_ustamasiz, z.ustama.ustamali, z.f3_sotuv_qqs_bilan, z.tolangan_qqs_bilan, z.qarz_qqs_bilan].map(son), [22560000, 28550546.32, SOTUV, 14000000, QARZ]);
    const p = (await boss.soro('rahbar_panel_v1', {})).j.natija.kartalar; teng('direktor panelida ham qarz shu', [son(p.debitor.qiymat), son(p.debitor.tolangan)], [QARZ, 14000000]);
    const d = (await men.jadval('t2_bux_dashboard', `kompaniya_id=eq.${K}`)).j.qatorlar.find((x) => x.shartnoma_id === sh); teng("«To'lovlar» sahifasidagi to'lanmagan summa ham shu", [son(d.tolangan), son(d.debitor)], [14000000, QARZ],
      { nuqson: "R-BUGALTER-4 t2_bux_dashboard qarzni ustamasiz va QQS siz F-2 dan ayiradi: 22 560 000 - 14 000 000" });
    mumkin('sverka moslashtirishini ochadi', await men.soro('sverka_moslash_v1'));
    mumkin("obyekt moliyasiga qo'lda raqam kiritadi", await men.yoz('moliya_qolda_yoz_v1', { obyekt_id: O, kod: 'yakunlash_talab', qiymat: 100000, sana: '2026-12-03', izoh: 'sinov' }), { nuqson: ICHKI });
  });

  await qadam('xarajat va faktura', async () => {
    const o = op(); const b = { obyekt_id: O, sana: '2026-12-03', kat: 'МАТ', summa: 700000, hujjat_ref: 'N-1' }; const x = mumkin('xarajat yozadi', await men.yoz('xarajat_kirit_v1', { ...b, operation_id: o }));
    teng('takror xarajat yozilmaydi', (await men.yoz('xarajat_kirit_v1', { ...b, operation_id: o })).j.xarajat_id, x.xarajat_id); radKod('nol xarajat rad', await men.yoz('xarajat_kirit_v1', { ...b, summa: 0 }), /summa/);
    taqiq('begona obyektga xarajat yozmaydi', await begona.yoz('xarajat_kirit_v1', b)); taqiq('begona bugalter xarajatni bekor qilmaydi', await begona.yoz('xarajat_bekor_v1', { id: x.xarajat_id }));
    const y = mumkin("umumiy xarajat yozadi (obyektsiz)", await men.yoz('xarajat_yoz', { toifa: 'ofis', sana: '2026-12-03', summa: 900 }));
    teng("umumiy xarajat o'z kompaniyasiga tushadi", (await one(`select kompaniya_id k from t2_xarajat where id = $1`, [y.xarajat_id])).k, K, { nuqson: "R-BUGALTER-3 xarajat_yoz kompaniyani uzatmaydi, SQL birinchi (begona) kompaniyaga yozadi" });
    mumkin('xarajatni bekor qiladi', await men.yoz('xarajat_bekor_v1', { id: x.xarajat_id, versiya: 1 })); teng("xarajat o'chmaydi, bekor bo'ladi", (await one(`select holat, summa::float s from t2_xarajat where id = $1`, [x.xarajat_id])), { holat: 'bekor', s: 700000 });
    const fo = op(); const fk = { raqam: 'EF-1', inn: S.B.inn, kontragent: S.B.nom, sana: '2026-12-04', summa: 1120000, items: [], operation_id: fo }; const f = mumkin('faktura yozadi', await men.yoz('faktura_yoz', fk));
    teng('takror faktura yozilmaydi', (await men.yoz('faktura_yoz', fk)).j.id, f.id); const bf = (await begona.yoz('faktura_yoz', fk)).j; rost('begona bugalter shu operation_id bilan K ning fakturasini ololmaydi', bf.ok === false && bf.id == null, bf, { nuqson: "R-BUGALTER-5 faktura_yoz takrorni kompaniyasiz qidiradi: begonaga ok:true va K ning id si qaytadi" });
    teng('faktura bitta', (await one(`select count(*)::int n from t2_faktura`)).n, 1);
  });

  await qadam('daftar va kassa', async () => {
    mumkin('buxgalteriyani boshlaydi', await men.yoz('bux_boshlash_v1')); mumkin("avto provodkalarni o'tkazadi", await men.yoz('bux_avto_v1', { dry: false }));
    const osv = async () => { const x = (await men.soro('bux_osv_v1', { dan: '2026-01-01', gacha: '2026-12-31' })).j.natija; return { x, q: Object.fromEntries(x.qatorlar.map((h) => [h.kod, [son(h.dt), son(h.kt)]])) }; }; const a = await osv();
    teng('bank hisobi (5110) debeti = to\'langan 14 000 000; avans 6310 da 5 000 000', [a.q['5110'], a.q['6310']], [[14000000, 0], [0, 5000000]]); teng('ОСВ muvozanatda', son(a.x.jami_dt), son(a.x.jami_kt));
    mumkin('kassa kirimini yozadi', await men.yoz('bux_kassa_yoz_v1', { tur: 'kirim', sana: '2026-12-12', summa: 2000000, qarshi: '4010', shartnoma_id: sh, asos: 'sinov' }));
    radKod("kassada yo'q pulni chiqarmaydi", await men.yoz('bux_kassa_yoz_v1', { tur: 'chiqim', sana: '2026-12-13', summa: 3000000, qarshi: '6710', asos: 'sinov' }), 'KASSA_MANFIY');
    teng('kassa kitobi yopilishi 2 000 000', son((await men.soro('bux_kassa_kitob_v1', { dan: '2026-12-01', gacha: '2026-12-31' })).j.natija.yopilish), 2000000);
    radKod("dalilsiz qo'lda provodka rad", await men.yoz('bux_qolda_v1', { sana: '2026-12-15', dt_kod: '9420', kt_kod: '5110', summa: 100000 }), 'DALIL_KERAK'); mumkin('noyabr davrini yopadi', await men.yoz('bux_davr_v1', { oy: '2026-11', davr_amal: 'yop' }));
    otkazildi('ish haqi hujjati va oylik', "xodim va tabel kadr rolida yaratiladi; hr_* amallari kadr va bugalterda R-BUGALTER-1 sababli yopiq (hr_oylik_v1 ham)"); otkazildi('Didox ESF yuborish', "tashqi xizmat, sinovda tarmoq yopiq");
  });

  await qadam('F-2, fakt, smeta yopiq', async () => {
    const l = [{ qator_id: A, certified_quantity: 1, price_intentionally_absent: true }];
    taqiq('F-2 tuzmaydi', await men.yoz('akt_yarat_v2', { obyekt_id: O, oy: OYLAR.dek, qatorlar: l })); for (const to of ['submitted', 'checked', 'approved']) taqiq(`F-2 ni ${to} qilmaydi`, await D.holat(men, D.f2n, to)); taqiq('F-2 ni bekor qilmaydi', await D.holat(men, D.f2n, 'cancelled', { sabab: 'x' }));
    taqiq('fakt yozmaydi', await men.yoz('fakt_yoz_v2', { obyekt_id: O, sana: '2026-12-09', qatorlar: [{ qator_id: A, hajm: 1 }] })); taqiq("smetaga ish qo'shmaydi", await men.yoz('ish_abc_saqla_v1', { obyekt_id: O, command: 'additional', ota_qator_id: D.bolim, sabab: 'x', ish: { nom: 'X', birlik: 'm', hajm: 1 } }));
    taqiq('AOSR yozmaydi', await men.yoz('aosr_yoz_v2', { obyekt_id: O, malumot: { tur: 'aosr', raqam: '1' } })); taqiq("a'zo qo'shmaydi", await men.yubor('/api/company', { action: 'member_add', login: 'sinov_b', rol: 'pto' }));
    mumkin("F-2 ni o'qiydi", await men.jadval('t2_akt', `obyekt_id=eq.${O}`)); teng('F-2 va smeta joyida', await one(`select (select lifecycle_status from t2_akt where id = $1) s, (select count(*)::int from t2_akt where obyekt_id = $2) a, (select count(*)::int from t2_qator where obyekt_id = $2) q`, [D.f2n, O]), { s: 'approved', a: 3, q: 8 });
  });

  await qadam('begona kompaniya', async () => {
    const id = (await one(`select id from t2_tolov where shartnoma_id = $1 order by id limit 1`, [sh])).id; taqiq("begona bugalter to'lovni o'chirmaydi", await begona.yoz('tolov_ochir', { tolov_id: id })); taqiq("begona bugalter to'lovni o'zgartirmaydi", await begona.yoz('tolov_tahrir', { tolov_id: id, summa: 3 }));
    taqiq("begona shartnomaga to'lov yozmaydi", await tolov({ summa: 3, obyekt_id: null }, begona)); for (const j of ['t2_tolov', 't2_bux_dashboard', 't2_xarajat']) taqiq(`begona ${j} ni o'qimaydi`, await begona.jadval(j, `kompaniya_id=eq.${K}`)); taqiq("begona daftarni o'qimaydi", await begona.soro('bux_osv_v1', { kompaniya_id: K }));
    teng("to'lovlar joyida", await tolovlar(), [['tolov', 10000000, 'faol'], ['qaytarim', 1000000, 'faol'], ['avans', 5000000, 'faol']]); const v = (await one(`select versiya v from t2_tolov where id = $1`, [id])).v;
    mumkin("o'zi to'lovni bekor qiladi", await men.yoz('tolov_ochir', { tolov_id: id, kutilgan_versiya: v })); teng("bekor to'lov tarixda qoladi, to'langan 4 000 000 ga tushadi", [(await tolovlar())[0][2], (await qarz()).tolangan], ['bekor', 4000000]);
  });
});
