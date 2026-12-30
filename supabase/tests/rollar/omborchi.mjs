// OMBORCHI: kirim -> chiqim -> sanoq -> tuzatish -> obyekt qoldig'i -> M-29. Asosiy yo'l /api/ombor-buyruq (ekran shuni chaqiradi), ikkinchisi sb-yoz.
// Boshlanish (sahna): 10.2 m3 beton kirim, 6 m3 obyektga, omborda 4.2 m3. Kutilgan sonlar qo'lda hisoblangan.
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const SHLYUZ = { nuqson: "R-SHLYUZ-1 sb-yoz ikkinchi darvozasi write-command-policy o'rniga nom bo'yicha eski ruxsatni so'raydi" };
const NARX = { nuqson: "R-OMBORCHI-1 kirim miqdorini tuzatsa narxi yo'qoladi" };
const ZAYAVKA = { nuqson: "R-OMBORCHI-2 qabul ekrani zayavkani omborchi nomidan suradi, server boss ruxsatini so'raydi" };
const SHARTNOMA = { nuqson: 'R-OMBORCHI-3 shartnoma summasi document.read bilan ochiq' };
const OPID = { nuqson: "R-OMBORCHI-4 tuzatishda operation_id boshqa yozuv bilan kelsa ziddiyat aytilmaydi" };
const BEKOR_NARX = { nuqson: "R-OMBORCHI-5 bekor qilingan kirim narxi oxirgi narx bo'lib ko'rinaveradi" };

await rolSinovi('omborchi', async ({ S, kim, mumkin, taqiq, radKod, teng, rost, qadam, one, sql, uuid }) => {
  const men = kim('K', 'omborchi'); const boss = kim('K', 'boss'); const prorab = kim('K', 'prorab');
  const O = (k, amal, b = {}) => k.yubor('/api/ombor-buyruq', { amal, sklad_id: S.sklad, ...b });
  const kirim = (b) => O(men, 'yoz', { operatsiya: 'prixod', sana: '2026-12-10', kontragent: 'Sinov Yetkazuvchi', tur: 'mat', ...b });
  const chiqim = (b) => O(men, 'yoz', { operatsiya: 'chiqim', sana: '2026-12-11', nomi: 'Beton M300', birligi: 'm3', ...b });
  /** Omborchi ko'radigan qoldiq (ekran javobi). */
  const qoldiq = async (nomi) => Number((await O(men, 'qoldiq', { limit: 200 })).j.qatorlar?.find((x) => x.nomi === nomi)?.qoldiq ?? NaN);
  const obyektda = async (nomi, o = S.o) => Number((await one('select qoldiq from t2_sklad_qoldiq where obyekt_id = $1 and nomi = $2', [o, nomi]))?.qoldiq ?? 0);
  const harakat = async (id) => { const h = await one('select obyomi, narx from t2_sklad_harakat where id = $1', [id]); return { hajm: Number(h.obyomi), narx: h.narx == null ? null : Number(h.narx) }; };
  const soni = async () => (await one('select count(*)::int n from t2_sklad_harakat where kompaniya_id = $1', [S.K.id])).n;
  const hisobot = async (qidir) => (await O(men, 'hisobot', { filtr: { ...(qidir ? { qidir } : {}), operatsiya: 'prixod' } })).j.jami;

  // ── 1. Boshlang'ich holat
  const om = mumkin("o'z omborini ko'radi va yoza oladi", await O(men, 'kontekst'));
  teng('bitta ombor, yozish ochiq', om.omborlar?.map((x) => [x.id, x.yozish]), [[S.sklad, true]]);
  teng('omborda beton 10.2 - 6 = 4.2', await qoldiq('Beton M300'), 4.2);
  teng('obyektda 6', await obyektda('Beton M300'), 6);
  teng('5-noyabrdan keyin, berishdan oldin 10.2 edi', (await O(men, 'qoldiq', { sana: '2026-11-07' })).j.qatorlar?.[0]?.qoldiq, 10.2);

  // ── 2. Kirim: narxli, narxsiz, narxi keyin, QQS bilan
  const opA = uuid(); const aYuk = { nomi: 'Armatura A500', birligi: 't', miqdor: '2', narx: '12000000', nds_holati: 'nds_siz', operation_id: opA };
  const a = mumkin('narxli kirim: armatura 2 t', await kirim(aYuk));
  const takror = mumkin("bir xil operation_id: ikkinchi yozuv yo'q", await kirim(aYuk));
  teng("takrorda o'sha yozuv", [takror.takror, takror.harakat_id], [true, a.harakat_id]);
  radKod('shu operation_id boshqa miqdor bilan', await kirim({ ...aYuk, miqdor: '3' }), 'OPERATION_ID_CONFLICT');
  teng('armatura summasi 2 x 12 000 000, QQS bilan x 1.12', await hisobot('Armatura').then((j) => [j.kirim_summa, j.kirim_summa_qqs]), [24000000, 26880000]);
  const n = mumkin('narxsiz kirim: qoplama 50 m2', await kirim({ nomi: 'Qoplama', birligi: 'm2', miqdor: '50' }));
  teng("narxsiz: NULL, 0 emas", await harakat(n.harakat_id), { hajm: 50, narx: null });
  teng('hisobot: 1 ta narxsiz qator', (await hisobot('Qoplama')).narxsiz_soni, 1);
  mumkin('narxi keyin yoziladi: 30 000', await O(men, 'narx_qoy', { harakat_id: n.harakat_id, narx: '30000' }));
  teng('endi 50 x 30 000', await hisobot('Qoplama').then((j) => [j.kirim_summa, j.narxsiz_soni]), [1500000, 0]);
  radKod('QQS bilan narxda xom narx majburiy', await kirim({ nomi: 'Sement', birligi: 't', miqdor: '5', narx: '1000000', nds_holati: 'nds_bilan' }), 'NARX_XOM_REQUIRED');
  const s1 = mumkin('QQS bilan kirim: sement 5 t (1 120 000 QQS bilan)', await kirim({ nomi: 'Sement', birligi: 't', miqdor: '5', narx: '1000000', narx_xom: '1120000', nds_holati: 'nds_bilan' }));
  teng('saqlangan narx QQS siz', (await harakat(s1.harakat_id)).narx, 1000000);
  const s2 = mumkin("matn yo'li: 'QQS bilan' 1 120 000 (server o'zi ajratadi)", await kirim({ nomi: 'Sement', birligi: 't', miqdor: '1', narx: '1120000', narx_rejim: 'bilan' }));
  teng('1 120 000 / 1.12 = 1 000 000', (await harakat(s2.harakat_id)).narx, 1000000);
  teng('jami kirim: 5 100 000 + 24 000 000 + 1 500 000 + 6 000 000', (await hisobot()).kirim_summa, 36600000);
  let oldin = await soni();
  radKod('kelajak sanasi', await kirim({ nomi: 'Sement', birligi: 't', miqdor: '1', sana: '2999-01-01' }), 'DATE_IN_FUTURE');
  radKod('manfiy miqdor', await kirim({ nomi: 'Sement', birligi: 't', miqdor: '-1' }), 'INVALID_INPUT');

  // ── 3. Chiqim: brigadaga, obyektga, ortiqcha
  radKod("qoldiqdan ko'p berib bo'lmaydi", await chiqim({ miqdor: '4.3', kontragent: 'Brigada 1', qabul_turi: 'brigada' }), 'QOLDIQ_YETMAYDI');
  teng("radlar iz qoldirmadi", await soni(), oldin);
  const c1 = mumkin('brigadaga 1 m3', await chiqim({ miqdor: '1', kontragent: 'Brigada 1', qabul_turi: 'brigada' }));
  const opB = uuid(); const bYuk = { miqdor: '2', kontragent: 'Sinov K prorab', qabul_turi: 'obyekt', obyekt_id: S.o, operation_id: opB };
  const c2 = mumkin('obyektga 2 m3', await chiqim(bYuk));
  teng('takror berish', (await chiqim(bYuk)).j.takror, true);
  teng('ombor 4.2 - 1 - 2 = 1.2, obyekt 6 + 2 = 8', [await qoldiq('Beton M300'), await obyektda('Beton M300')], [1.2, 8]);
  mumkin("sb-yoz yo'li: berdim 0.2 m3", await men.yoz('sklad_berdim_v1', { sklad_id: S.sklad, obyekt_id: S.o, nomi: 'Beton M300', birligi: 'm3', miqdor: '0.2', qabul_qiluvchi: 'Usta' }));
  radKod("sb-yoz yo'lida ham ortiqcha rad", await men.yoz('sklad_berdim_v1', { sklad_id: S.sklad, obyekt_id: S.o, nomi: 'Beton M300', birligi: 'm3', miqdor: '1.1' }), 'QOLDIQ_YETMAYDI');
  teng('1.2 - 0.2 = 1, 8 + 0.2 = 8.2', [await qoldiq('Beton M300'), await obyektda('Beton M300')], [1, 8.2]);

  // ── 4. Tuzatish va bekor
  const T = (id, yangi, b = {}) => O(men, 'tuzat', { harakat_id: id, yangi, sabab: 'xato yozilgan', ...b });
  mumkin('obyektga berish bekor: ikkala tomon qaytadi', await T(c2.harakat_id, null));
  teng('ombor 3, obyekt 6.2', [await qoldiq('Beton M300'), await obyektda('Beton M300')], [3, 6.2]);
  radKod("ikki marta bekor bo'lmaydi", await T(c2.harakat_id, null), 'ALREADY_REVERSED');
  mumkin('brigada chiqimi 1 emas, 0.5 edi', await T(c1.harakat_id, { miqdor: '0.5' }));
  teng('ombor 3.5', await qoldiq('Beton M300'), 3.5);
  const opT = uuid(); const t1 = mumkin('armatura 2 t emas, 1.5 t edi', await T(a.harakat_id, { miqdor: '1.5' }, { operation_id: opT }));
  teng('armatura qoldig\'i 1.5', await qoldiq('Armatura A500'), 1.5);
  teng('tuzatilgan kirim narxi saqlandi', await harakat(t1.yangi_id), { hajm: 1.5, narx: 12000000 }, NARX);
  teng('hisobot: 1.5 x 12 000 000', (await hisobot('Armatura')).kirim_summa, 18000000, NARX);
  teng('takror tuzatish yangi yozuv yaratmaydi', [(await T(a.harakat_id, { miqdor: '1.5' }, { operation_id: opT })).j.takror, await qoldiq('Armatura A500')], [true, 1.5]);
  radKod('shu operation_id boshqa yozuvga', await T(s1.harakat_id, null, { operation_id: opT }), 'OPERATION_ID_CONFLICT', OPID);
  mumkin('sement: 6 t dan 4 t berildi', await chiqim({ nomi: 'Sement', birligi: 't', miqdor: '4', kontragent: 'Brigada 1' }));
  radKod("ishlatilgan kirimni bekor qilib bo'lmaydi", await T(s1.harakat_id, null), 'QOLDIQ_YETMAYDI');
  teng('sement qoldig\'i 2 (rad iz qoldirmadi)', await qoldiq('Sement'), 2);
  radKod('sababsiz tuzatish', await T(s2.harakat_id, null, { sabab: ' ' }), 'REQUIRED_FIELD');

  const xk = await kirim({ nomi: 'Shifer', birligi: 'dona', miqdor: '10', narx: '99000', nds_holati: 'nds_siz' }); await T(xk.j.harakat_id, null);
  teng("bekor qilingan kirim narxi «oxirgi narx»da qolmaydi", (await O(men, 'joriy_narx', { nomi: 'Shifer', birligi: 'dona' })).j.narx, null, BEKOR_NARX);

  // ── 5. Sanoq: hujjat, qoldiqqa tegmaydi
  oldin = await soni();
  mumkin('sanoq saqlanadi', await O(men, 'qayd_yoz', { tur: 'sanoq', sana: '2026-12-12', malumot: { sanaldi: { 'beton m300|m3': '3.4' } } }));
  teng('oxirgi sanoq', (await O(men, 'qayd_oxirgi', { tur: 'sanoq' })).j.qayd?.malumot?.sanaldi, { 'beton m300|m3': '3.4' });
  teng("sanoq harakat yozmaydi", await soni(), oldin);

  // ── 6. Obyektdan obyektga ko'chirish
  const o2 = mumkin('(tayyorlov) ikkinchi obyekt', await boss.yoz('obyekt_yarat', { nom: 'Sinov ikkinchi obyekt', loyiha_id: S.loyiha })).obyekt_id;
  const ko = (miqdor) => O(men, 'kochirish_yoz', { beruvchi_obyekt_id: S.o, qabul_obyekt_id: o2, sana: '2026-12-20', sabab: 'boshqa obyektga kerak', qatorlar: [{ nomi: 'Beton M300', birligi: 'm3', miqdor }] });
  const k1 = mumkin("2 m3 ko'chirildi", await ko(2));
  teng('6.2 - 2 = 4.2 va 2', [await obyektda('Beton M300'), await obyektda('Beton M300', o2)], [4.2, 2]);
  radKod("bordan ko'p ko'chmaydi", await ko(5), /YETMAYDI/);
  mumkin("ko'chirish bekor", await O(men, 'kochirish_bekor', { kochirish_id: k1.kochirish_id, sabab: 'adashib yozilgan' }));
  teng('aynan qaytdi', [await obyektda('Beton M300'), await obyektda('Beton M300', o2)], [6.2, 0]);

  // ── 7. Zanjir: obyekt qoldig'i -> M-29 (prorab). Omborchi M-29 bajarmaydi: egasi qarori (docs/OBYEKT_TOMONI_YOLI.md, 3-bo'lim)
  const m29 = (k, miqdor, b = {}) => k.yoz('m29_bajar_v2', { obyekt_id: S.o, davr: '2026-12', trigger_bekor: true, qatorlar: [{ nomi: 'Beton M300', birligi: 'm3', miqdor, qatorlar: [{ qator_id: S.ishA.res['Beton M300'] }] }], ...b });
  taqiq('omborchi M-29 ni o\'zi bajarmaydi', await m29(men, 1));
  taqiq('kuzatuvchi ham', await m29(kim('K', 'kuzatuvchi'), 1));
  radKod('obyektda 6.2 bor, 7 ketmaydi', await m29(prorab, 7), 'QOLDIQ_YETMAYDI');
  const opM = uuid(); const h = mumkin('prorab: 3 m3 ish x 1.02 = 3.06', await m29(prorab, 3.06, { operation_id: opM }));
  teng('6.2 - 3.06 = 3.14', await obyektda('Beton M300'), 3.14);
  teng('takror chiqim yozmaydi', [(await m29(prorab, 3.06, { operation_id: opM })).j.takror, await obyektda('Beton M300')], [true, 3.14]);
  radKod("bu davr allaqachon bajarilgan", await m29(prorab, 1), 'DAVR_BAJARILGAN');
  const izi = mumkin("omborchi material izini ko'radi", await men.soro('m29_chiqim_izi_v1', { obyekt_id: S.o })).natija?.chiqimlar?.[0];
  teng('izi: 3.06 -> Beton quyish', [izi?.miqdor, izi?.qatorlar?.[0]?.ish_nom], [3.06, 'Beton quyish']);
  radKod('M-29 ga ketgan betonni ombor qaytarib ololmaydi', await T(3, null), 'OBYEKT_QOLDIQ_YETMAYDI');
  mumkin('M-29 bekor', await prorab.yoz('m29_bekor_v1', { hujjat_id: h.hujjat_id, sabab: 'sinov' }));
  teng('qoldiq aynan qaytdi: 6.2', await obyektda('Beton M300'), 6.2);
  mumkin('ikkinchi bekor zararsiz', await prorab.yoz('m29_bekor_v1', { hujjat_id: h.hujjat_id, sabab: 'sinov' }));
  teng("hali ham 6.2, markazda 3.5", [await obyektda('Beton M300'), await qoldiq('Beton M300')], [6.2, 3.5]);

  // ── 8. Xarid «Keldi», moddiy javobgarlik (warehouse.receive)
  await qadam('xarid keldi va MJSh', async () => {
    const z = (await prorab.yoz('zayavka_sorov_v1', { obyekt_id: S.o, nomi: 'Gisht', miqdor: 1000, birligi: 'dona' })).j.id;
    await boss.yoz('zayavka_tasdiq_v1', { zayavka_id: z, qaror: 'tasdiq' });
    const x = (await boss.yoz('zayavka_xarid_oldim_v1', { zayavka_id: z, miqdor: 1000, narx: 2400, yetkazuvchi: 'Sinov Yetkazuvchi' })).j.xarid_id;
    const nv = mumkin("yo'ldagi xarid omborchi navbatida", await men.soro('zayavka_navbatim_v1')).natija;
    teng("ekran 'Keldi' tugmasini beradi", [nv?.imkon?.qabul, nv?.jami?.kelishi], [true, 1]);
    const r = await men.yoz('zayavka_xarid_keldi_v1', { xarid_id: x, miqdor: 1000 });
    mumkin("«Keldi» ni bosadi", r, SHLYUZ);
    teng("g'isht obyekt omboriga tushdi", await obyektda('Gisht'), 1000, SHLYUZ);
    const akt = (await boss.yoz('sklad_mjsh_tayinla_v1', { obyekt_id: S.o, foydalanuvchi_id: men.id })).j.akt_id;
    mumkin('topshirish aktini qabul qiladi', await men.yoz('sklad_mjsh_qabul_v1', { akt_id: akt, farqlar: [] }), SHLYUZ);
  });
  await qadam('qabul ekrani: xaridsiz zayavka', async () => {
    const z = (await prorab.yoz('zayavka_sorov_v1', { obyekt_id: S.o, nomi: 'Mix', miqdor: 10, birligi: 'kg' })).j.id;
    await boss.yoz('zayavka_tasdiq_v1', { zayavka_id: z, qaror: 'tasdiq' });
    mumkin('zayavka bo\'yicha kirim', await kirim({ nomi: 'Mix', birligi: 'kg', miqdor: '10', izoh: `заявка №${z}` }));
    const sur = (status, v, q) => men.yoz('erp_amal', { operatsiya: 'zayavka_holat', payload: { id: z, status, delivered_qty: q, kutilgan_versiya: v, operation_id: uuid() } }); // QabulQilish.tsx zayavkaSur
    mumkin('zayavkani oldinga suradi', await sur('procurement', 2), ZAYAVKA); await sur('ordered', 3); await sur('delivered', 4, 10);
    teng("mol keldi, zayavka 'yetkazildi'", (await one('select status from t2_erp_taminot where id = $1', [z])).status, 'delivered', ZAYAVKA);
  });

  // ── 9. Ko'rmasligi va qila olmasligi kerak
  const f = `obyekt_id=eq.${S.o}`; const kf = `kompaniya_id=eq.${S.K.id}`;
  taqiq("to'lovlar", await men.jadval('t2_tolov', kf));
  taqiq('xarajatlar', await men.jadval('t2_xarajat', f));
  taqiq('F-2 aktlari', await men.jadval('t2_akt', f));
  taqiq('F-2 qator summalari', await men.jadval('t2_akt_qator', `akt_id=eq.${S.f2}`));
  taqiq('smeta narxlari', await men.jadval('t2_qator', f));
  taqiq('rahbar paneli', await men.ol('/api/boss-dashboard'));
  const oy = await men.soro('hr_oy_v1', { oy: '2026-12' }); rost('oylik (RPC 403 beradi)', oy.j.ok === false && /403/.test(oy.j.error ?? '') && !oy.j.natija, oy.j);
  const sh = await men.jadval('t2_shartnoma', kf); const li = await men.soro('shartnoma_liniya_v1');
  rost('shartnoma summasi ko\'rinmaydi (jadval)', !JSON.stringify(sh.j).includes('1000000000'), sh.j, SHARTNOMA);
  rost("shartnoma summasi ko'rinmaydi (liniya)", !JSON.stringify(li.j).includes('1000000000'), li.j, SHARTNOMA);
  const hj = await men.jadval('t2_qator_holat', f); rost('ish hajmlarini pulsiz ko\'radi', hj.j.qatorlar?.length === 10 && !/narx|summa/.test(JSON.stringify(hj.j.qatorlar)), hj.j);
  taqiq('fakt yozmaydi', await men.yoz('fakt_yoz_v2', { obyekt_id: S.o, sana: '2026-12-10', qatorlar: [{ qator_id: S.ishA.id, hajm: 1 }] }));
  taqiq('zayavkani tasdiqlamaydi', await men.yoz('zayavka_tasdiq_v1', { zayavka_id: 1, qaror: 'tasdiq' }));

  // ── 10. Boshqalar: kuzatuvchi yozmaydi; begona kompaniya sklad_id bilan ham kira olmaydi; begona obyektga berilmaydi
  oldin = await soni(); const kuz = kim('K', 'kuzatuvchi'); const begona = kim('X', 'boss');
  taqiq('kuzatuvchi kirim yozmaydi', await O(kuz, 'yoz', { operatsiya: 'prixod', nomi: 'Beton M300', birligi: 'm3', miqdor: '1' }));
  taqiq('kuzatuvchi tuzatmaydi', await O(kuz, 'tuzat', { harakat_id: 1, yangi: null, sabab: 'x' }));
  for (const amal of ['qoldiq', 'royxat', 'hisobot', 'taklif']) taqiq(`begona: K omborini o'z nomidan (${amal})`, await O(begona, amal, { q: 'be', tur: 'prixod' }).then((r) => (r.status < 400 && !JSON.stringify(r.j).includes('Beton') ? { status: 200, j: { ok: false, code: 'DOIRA', bosh: r.j } } : r)));
  taqiq('begona: K nomidan', await O(begona, 'qoldiq', { kompaniya_id: S.K.id }));
  taqiq('begona: K omboriga yozish', await O(begona, 'yoz', { operatsiya: 'prixod', nomi: 'Beton M300', birligi: 'm3', miqdor: '1' }));
  taqiq('begona: jadvaldan', await begona.jadval('t2_sklad_harakat', kf));
  taqiq('begona: M-29 bekor', await begona.yoz('m29_bekor_v1', { hujjat_id: h.hujjat_id, sabab: 'x' }));
  const xl = (await begona.yoz('loyiha_yarat', { nom: 'X loyiha' })).j; const xo = (await begona.yoz('obyekt_yarat', { nom: 'X obyekt', loyiha_id: xl.id ?? xl.loyiha_id })).j.obyekt_id;
  rost('(tayyorlov) begona obyekt bor', xo > 0, xl);
  taqiq("begona obyektga mol berilmaydi", await chiqim({ miqdor: '1', obyekt_id: xo }));
  taqiq("begona obyektga ko'chirilmaydi", await O(men, 'kochirish_yoz', { beruvchi_obyekt_id: S.o, qabul_obyekt_id: xo, sana: '2026-12-20', sabab: 'sinov uchun', qatorlar: [{ nomi: 'Beton M300', birligi: 'm3', miqdor: 1 }] }));
  teng('hech biri iz qoldirmadi', await soni(), oldin);
  rost('ombor ayniyati: kirim - chiqim = qoldiq', (await sql(`select sum(case operatsiya when 'prixod' then obyomi else -obyomi end)::float v from t2_sklad_harakat where c11_sklad_id = $1 and nomi = 'Beton M300' and holat = 'faol'`, [S.sklad]))[0].v.toFixed(4) === '3.5000');
});
