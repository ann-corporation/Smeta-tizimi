// TA'MINOTCHI: prorab zayavkasi -> tasdiq -> «Sotib oldim» -> omborda «Keldi» (qisman) -> qoldiq -> «To'landi». Kim nimani qila olmasligi ham.
// R-SHLYUZ-1 tufayli ta'minotchi, omborchi va buxgalterning o'z bosishi hozir rad etiladi; zanjir tekshirilsin uchun o'sha qadamni direktor
// (o'sha shlyuz, o'sha buyruq) davom ettiradi. Nuqson tuzalgach `qadamQil` direktorga umuman bormaydi va belgilar olib tashlanadi.
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const SHLYUZ = { nuqson: "R-SHLYUZ-1 sb-yoz ikkinchi darvozasi write-command-policy o'rniga nom bo'yicha eski ruxsatni so'raydi" };
const QOLDIQ = { nuqson: "R-TAMINOT-1 kam kelgan xarid zayavkani abadiy ochiq qoldiradi: yetishmagan miqdorni qayta sotib olib bo'lmaydi" };
const SHARTNOMA = { nuqson: 'R-OMBORCHI-3 shartnoma summasi document.read bilan ochiq' };

await rolSinovi('taminotchi', async ({ S, kim, mumkin, taqiq, radKod, teng, rost, otkazildi, one, uuid }) => {
  const men = kim('K', 'taminotchi'); const boss = kim('K', 'boss'); const prorab = kim('K', 'prorab'); const ombor = kim('K', 'omborchi'); const bux = kim('K', 'bugalter');
  const begona = kim('X', 'boss'); const kuz = kim('K', 'kuzatuvchi');
  /** Rolning o'z bosishi; hozirgi nuqson 403 bersa — direktor davom ettiradi (operation_id bir xil emas: aktor boshqa). */
  const qadamQil = async (nom, k, amal, b, o = SHLYUZ) => { const r = await k.yoz(amal, b); mumkin(nom, r, o); return r.status === 403 ? (await boss.yoz(amal, b)).j : r.j; };
  /** Biznes rad: rolning o'zi hali 403 olsa — direktorda tekshiriladi. */
  const rad = async (nom, k, amal, b, kod) => { const r = await k.yoz(amal, b); return radKod(nom, r.status === 403 ? await boss.yoz(amal, b) : r, kod); };
  const navbat = async (k) => (await k.soro('zayavka_navbatim_v1')).j.natija;
  const holat = async (id) => { const z = await one('select status, delivered_qty::float q from t2_erp_taminot where id = $1', [id]); return [z.status, z.q]; };
  const obyektda = async (nomi) => Number((await one('select qoldiq from t2_sklad_qoldiq where obyekt_id = $1 and nomi = $2', [S.o, nomi]))?.qoldiq ?? 0);

  // ── 1. Smetadan kerakli hajm: pulsiz
  const mat = mumkin("smeta materiallarini ko'radi (hajm)", await men.jadval('t2_qator_holat', `obyekt_id=eq.${S.o}&tur=in.(mat,rs)`)).qatorlar ?? [];
  teng("armatura 1 t, g'isht 3200 dona kerak", ['Armatura A500', 'Gisht'].map((n) => mat.find((x) => x.nom === n)?.smeta_hajm), [1, 3200]);
  rost("narx va summa yo'q", mat.length > 0 && !/narx|summa/.test(JSON.stringify(mat)), mat[0]);

  // ── 2. Prorab so'raydi, usta ham
  const opS = uuid(); const so = { obyekt_id: S.o, nomi: 'Armatura A500', miqdor: 1, birligi: 't', kerak_sana: '2026-12-20', operation_id: opS };
  const z = mumkin("prorab: «Material kerak» armatura 1 t", await prorab.yoz('zayavka_sorov_v1', so)).id;
  teng('takror bosish ikkinchi zayavka ochmaydi', (await prorab.yoz('zayavka_sorov_v1', so)).j.id, z);
  mumkin("usta ham so'raydi", await kim('K', 'usta').yoz('usta_zayavka_v1', { obyekt_id: S.o, nomi: 'Mix', miqdor: 5, birlik: 'kg' }));
  const n1 = await navbat(men);
  teng("ta'minotchi navbatida ikkalasi", [n1.imkon.tasdiq, n1.imkon.xarid, n1.tasdiqlash.map((x) => x.nomi)], [true, true, ['Armatura A500', 'Mix']]);
  await rad("tasdiqdan oldin sotib olib bo'lmaydi", men, 'zayavka_xarid_oldim_v1', { zayavka_id: z, miqdor: 1, yetkazuvchi: 'Bozor' }, 'HOLAT_NOTOGRI');

  // ── 3. Tasdiq: faqat procurement.approve
  taqiq("prorab o'z so'rovini tasdiqlamaydi", await prorab.yoz('zayavka_tasdiq_v1', { zayavka_id: z, qaror: 'tasdiq' }));
  for (const [nom, k] of [['omborchi', ombor], ['bugalter', bux], ['kuzatuvchi', kuz]]) taqiq(`${nom} tasdiqlamaydi`, await k.yoz('zayavka_tasdiq_v1', { zayavka_id: z, qaror: 'tasdiq' }));
  taqiq('begona kompaniya tasdiqlamaydi', await begona.yoz('zayavka_tasdiq_v1', { zayavka_id: z, qaror: 'tasdiq' }));
  taqiq('begona: K nomidan', await begona.yoz('zayavka_tasdiq_v1', { kompaniya_id: S.K.id, zayavka_id: z, qaror: 'tasdiq' }));
  teng('hamon kutmoqda', await holat(z), ['submitted', 0]);
  await rad('sababsiz rad etib bo\'lmaydi', men, 'zayavka_tasdiq_v1', { zayavka_id: z, qaror: 'rad' }, 'SABAB_KERAK');
  await qadamQil("ta'minotchi tasdiqlaydi", men, 'zayavka_tasdiq_v1', { zayavka_id: z, qaror: 'tasdiq' });
  teng('tasdiqlandi', await holat(z), ['approved', 0]);
  const mix = (await navbat(men)).tasdiqlash.find((x) => x.nomi === 'Mix').id;
  await qadamQil('ustanikini rad etadi (sabab bilan)', men, 'zayavka_tasdiq_v1', { zayavka_id: mix, qaror: 'rad', izoh: 'Omborda bor' });
  teng('usta rad sababini ko\'radi', (await navbat(kim('K', 'usta'))).meniki.find((x) => x.id === mix)?.izoh?.includes('Omborda bor'), true);

  // ── 4. Sotib oldim: miqdor so'ralgandan oshmaydi, narx QQS siz
  await rad("so'ralganidan ko'p emas", men, 'zayavka_xarid_oldim_v1', { zayavka_id: z, miqdor: 1.1, yetkazuvchi: 'Bozor' }, 'MIQDOR_KOP');
  const opX = uuid(); const xb = { zayavka_id: z, miqdor: 1, narx: 11500000, qqs_foiz: 12, yetkazuvchi: 'Sinov Yetkazuvchi', operation_id: opX };
  const x = await qadamQil('«Sotib oldim»: 1 t, 11 500 000', men, 'zayavka_xarid_oldim_v1', xb);
  teng('buyurtma qilindi', [x.zayavka_holat, x.qolgan], ['ordered', 0]);
  teng('takror bosish ikkinchi xarid yozmaydi', (await one('select count(*)::int n from t2_zayavka_xarid where zayavka_id = $1', [z])).n + ((await boss.yoz('zayavka_xarid_oldim_v1', xb)).j.takror ? 0 : 9), 1);
  taqiq('kuzatuvchi xarid yozmaydi', await kuz.yoz('zayavka_xarid_oldim_v1', { ...xb, operation_id: uuid() }));

  // ── 5. Keldi (qisman): 0.8 t. Yetishmagan 0.2 t qayta olinishi kerak
  taqiq("ta'minotchi o'zi «Keldi» demaydi (qabul — omborda)", await men.yoz('zayavka_xarid_keldi_v1', { xarid_id: x.xarid_id, miqdor: 0.8 }));
  const k1 = await qadamQil('omborchi: «Keldi» 0.8 t', ombor, 'zayavka_xarid_keldi_v1', { xarid_id: x.xarid_id, miqdor: 0.8, izoh: 'Накладная № 7' });
  teng('farq -0.2', k1.farq, -0.2);
  teng('zayavka qisman yetkazildi', await holat(z), ['partially_delivered', 0.8]);
  teng('obyekt omborida 0.8 t', await obyektda('Armatura A500'), 0.8);
  const h = await one('select narx::float, postavshik, c11_taminot_id::int z, manba from t2_sklad_harakat where id = $1', [k1.harakat_id]);
  teng("kirim zayavka va narx bilan bog'landi", h, { narx: 11500000, postavshik: 'Sinov Yetkazuvchi', z, manba: 'zayavka_xarid' });
  await rad("ikki marta kelmaydi", ombor, 'zayavka_xarid_keldi_v1', { xarid_id: x.xarid_id, miqdor: 0.2 }, 'HOLAT_NOTOGRI');
  teng("yetishmagan 0.2 t yana «sotib olish»da", (await navbat(men)).sotib_olish.find((q) => q.id === z)?.qolgan, 0.2, QOLDIQ);
  const q2 = await boss.yoz('zayavka_xarid_oldim_v1', { zayavka_id: z, miqdor: 0.2, narx: 11600000, yetkazuvchi: 'Sinov Yetkazuvchi' });
  mumkin('qolgan 0.2 t sotib olinadi', q2, QOLDIQ);
  if (q2.j.ok) { const r = await boss.yoz('zayavka_xarid_keldi_v1', { xarid_id: q2.j.xarid_id, miqdor: 0.2 }); teng('yopildi', [r.j.zayavka_holat, await obyektda('Armatura A500')], ['delivered', 1]); }

  // ── 6. Qismlab olib, to'liq kelsa yopiladi; ortiq kelgani omborda haqiqiy, zayavkada so'ralgancha
  const g = mumkin("g'isht 3200", await prorab.yoz('zayavka_sorov_v1', { obyekt_id: S.o, nomi: 'Gisht', miqdor: 3200, birligi: 'dona' })).id;
  await boss.yoz('zayavka_tasdiq_v1', { zayavka_id: g, qaror: 'tasdiq' });
  const g1 = (await boss.yoz('zayavka_xarid_oldim_v1', { zayavka_id: g, miqdor: 2000, narx: 2400, yetkazuvchi: "G'isht zavodi" })).j;
  teng('2000 dan keyin 1200 qoldi', [g1.qolgan, (await navbat(men)).sotib_olish.find((q) => q.id === g)?.qolgan], [1200, 1200]);
  const g2 = (await boss.yoz('zayavka_xarid_oldim_v1', { zayavka_id: g, miqdor: 1200, yetkazuvchi: "G'isht zavodi" })).j;
  await qadamQil("yetkazuvchi aynidi: 2-xarid bekor", men, 'zayavka_xarid_bekor_v1', { xarid_id: g2.xarid_id, sabab: 'Yetkazuvchi aynidi' });
  teng('1200 yana ochildi', (await navbat(men)).sotib_olish.find((q) => q.id === g)?.qolgan, 1200);
  const g3 = (await boss.yoz('zayavka_xarid_oldim_v1', { zayavka_id: g, miqdor: 1200, yetkazuvchi: "G'isht zavodi" })).j;
  await boss.yoz('zayavka_xarid_keldi_v1', { xarid_id: g1.xarid_id, miqdor: 2000 }); await boss.yoz('zayavka_xarid_keldi_v1', { xarid_id: g3.xarid_id, miqdor: 1250 });
  teng("to'liq yetkazildi: zayavkada 3200, omborda 3250", [await holat(g), await obyektda('Gisht')], [['delivered', 3200], 3250]);
  await rad("kelgan xarid bekor bo'lmaydi", men, 'zayavka_xarid_bekor_v1', { xarid_id: g1.xarid_id, sabab: 'kech' }, 'HOLAT_NOTOGRI');

  // ── 7. Buxgalter: to'lash navbati = narx x KELGAN miqdor; narxsiz — null
  const t = (await navbat(bux)).tolash; const top = (id) => t.find((q) => q.id === id);
  teng('0.8 x 11 500 000 = 9 200 000', top(x.xarid_id)?.summa, 9200000);
  teng("narxsiz xarid summasi noma'lum (0 emas)", [top(g3.xarid_id)?.miqdor, top(g3.xarid_id)?.summa], [1250, null]);
  await qadamQil('buxgalter «To\'landi»', bux, 'zayavka_xarid_tolandi_v1', { xarid_id: x.xarid_id });
  await rad("ikki marta to'lanmaydi", bux, 'zayavka_xarid_tolandi_v1', { xarid_id: x.xarid_id }, 'ALLAQACHON_TOLANGAN');
  taqiq("ta'minotchi «To'landi» demaydi", await men.yoz('zayavka_xarid_tolandi_v1', { xarid_id: g1.xarid_id }));

  // ── 8. O'zi so'rashi, tender qoralamasi, yuk
  await qadamQil("o'zi ham material so'raydi", men, 'zayavka_sorov_v1', { obyekt_id: S.o, nomi: 'Qoplama', miqdor: 20, birligi: 'm2' });
  mumkin("tender ro'yxatini ochadi", await men.soro('tender_royxat_v1', { yonalish: 'meniki' }).then((r) => ({ status: r.status, j: r.j.natija ?? r.j })));
  mumkin("yetkazuvchi buyurtmalari ro'yxati", await men.yoz('buyurtma_royxat_v1', { yonalish: 'meniki' }));

  const kop = (await boss.yoz('zayavka_sorov_v1', { obyekt_id: S.o, nomi: 'Gisht', miqdor: 100000, birligi: 'dona' })).j;
  otkazildi('smetadan ortiq so\'rov chegarasi', `serverda bunday qoida yo'q: smeta 3200 dona, 100 000 dona so'rov ${kop.ok ? 'qabul qilindi' : 'rad etildi (' + kop.code + ')'} — egasi qarori kerak`);
  otkazildi('tender, taklif, yetkazuvchi buyurtmasi', "alohida oqim (ulangan yetkazuvchi kompaniya kerak); bu yerda faqat ro'yxatlar ochilishi sinaldi");

  // ── 9. Ko'rmasligi va qila olmasligi kerak
  const f = `obyekt_id=eq.${S.o}`; const kf = `kompaniya_id=eq.${S.K.id}`;
  for (const [nom, j, fl] of [["to'lovlar", 't2_tolov', kf], ['xarajatlar', 't2_xarajat', f], ['F-2', 't2_akt', f], ['F-2 qatorlari', 't2_akt_qator', `akt_id=eq.${S.f2}`], ['smeta', 't2_qator', f]]) taqiq(nom, await men.jadval(j, fl));
  taqiq('rahbar paneli', await men.ol('/api/boss-dashboard'));
  rost("shartnoma summasi ko'rinmaydi", !JSON.stringify((await men.jadval('t2_shartnoma', kf)).j).includes('1000000000'), 'summa_bez_nds: 1000000000', SHARTNOMA);
  taqiq("omborga o'zi kirim yozmaydi", await men.yubor('/api/ombor-buyruq', { amal: 'yoz', sklad_id: S.sklad, operatsiya: 'prixod', nomi: 'Beton M300', birligi: 'm3', miqdor: '1' }));
  taqiq('M-29 bajarmaydi', await men.yoz('m29_bajar_v2', { obyekt_id: S.o, davr: '2026-12', qatorlar: [{ nomi: 'Gisht', birligi: 'dona', miqdor: 1 }] }));
  taqiq('begona obyektga zayavka: X K obyektiga', await begona.yoz('zayavka_sorov_v1', { obyekt_id: S.o, nomi: 'x', miqdor: 1 }));
  const nx = await navbat(begona); teng("begona navbatida K ishi yo'q", [nx.jami.tasdiqlash, nx.jami.sotib_olish, nx.jami.kelishi, nx.jami.tolash], [0, 0, 0, 0]);
  await taqiq('begona xaridni «keldi» qilmaydi', await begona.yoz('zayavka_xarid_keldi_v1', { xarid_id: g1.xarid_id, miqdor: 1 }));
  teng('ombor o\'zgarmadi', await obyektda('Gisht'), 3250);
});
