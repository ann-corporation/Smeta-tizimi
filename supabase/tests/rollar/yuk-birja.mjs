// YUK BIRJASI, tashuvchi tomoni bilan (docs/QURUVCHI_YOLI_SINOV.md 21-qadamda sinalmagan qism):
// K prorabi yuk e'lon qiladi -> X (tashuvchi firma) taklif beradi -> qarshi narx -> kelishuv -> X haydovchisi: keldi, yuklandi, yo'lda, yetkazdi -> K tasdiqlaydi -> yopildi.
// X ning haydovchisi — X/pto (sahnada X da haydovchi yo'q; firma a'zosi bo'lsa yetarli). Rasm fayli: faqat R2 kaliti yoziladi (fayl yuklash alohida yo'l).
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const SHLYUZ = { nuqson: "R-SHLYUZ-1 sb-yoz ikkinchi darvozasi write-command-policy o'rniga nom bo'yicha eski ruxsatni so'raydi" };
const NARX = { nuqson: "R-HAYDOVCHI-2 firmaning tayinlangan haydovchisiga reys narxi ko'rinadi" };
const RAD500 = { nuqson: "R-HAYDOVCHI-3 qat'iy narxli yukni olishdagi rad (sig'im, mashina) sabab o'rniga 500 SERVER_XATO bo'lib keladi" };

await rolSinovi('haydovchi', async ({ S, kim, mumkin, taqiq, radKod, teng, rost, otkazildi, one, sql, uuid }) => {
  const prorab = kim('K', 'prorab'); const tam = kim('K', 'taminotchi'); const boss = kim('K', 'boss'); const bux = kim('K', 'bugalter');
  const firma = kim('X', 'boss'); const hayd = kim('X', 'pto'); const kHayd = kim('K', 'haydovchi'); const chet = kim('P', 'boss');
  const ich = (r) => ({ status: r.status, j: r.j.natija ?? r.j });
  /** /api/yuk-tashish; ega amallarida kompaniya_id o'zi ketadi. */
  const Y = async (k, amal, data = {}, b = {}) => ich(await k.yubor('/api/yuk-tashish', { amal, data, ...b }));
  const qadamQil = async (nom, k, amal, data) => { const r = await k.yoz(amal, { data }); mumkin(nom, r, SHLYUZ); return r.status === 403 ? (await boss.yoz(amal, { data })).j : r.j; };
  const yukHolat = async (id) => (await one('select holat from t2_yb_yuk where id = $1', [id])).holat;

  // ── 1. Yuk egasi: zayavkadan yuk, qoralama -> e'lon
  const z = (await prorab.yoz('zayavka_sorov_v1', { obyekt_id: S.o, nomi: 'Sement', miqdor: 10, birligi: 't' })).j.id;
  const yuk = { nom: 'Sement 10 t', yuk_turi: 'qoplangan', a_nom: 'Zavod', a_lat: 40.1, a_lng: 65.4, b_nom: 'Sinov obyekt', b_lat: 40.2, b_lng: 65.5, b_obyekt_id: S.o, masofa_km: 20, tonna: 10,
    sana_dan: '2026-12-31', sana_gacha: '2999-01-05', tolov_shakli: 'otkazma', narx_taklif_qqs_siz: 1000000 };
  const y1 = mumkin("prorab yuk ochadi", await prorab.yoz('yb_yuk_saqla_v1', { data: yuk })); const id = y1.id;
  mumkin("narx kelishiladi, zayavkaga bog'landi", await Y(prorab, 'yuk_qosh', { yuk_id: id, narx_rejim: 'taklif', zayavka_id: z }));
  teng("qoralama birjada ko'rinmaydi", (await Y(firma, 'yaqin', { lat: 40.1, lng: 65.4 })).j.code, 'YB_TASHUVCHI_YOQ');
  const versiya = (await one('select versiya from t2_yb_yuk where id = $1', [id])).versiya;
  taqiq('kuzatuvchi e\'lon qilmaydi', await kim('K', 'kuzatuvchi').yoz('yb_yuk_elon_v1', { data: { id, versiya } }));
  mumkin("e'lon", await prorab.yoz('yb_yuk_elon_v1', { data: { id, versiya } }));
  mumkin("ta'minotchi ham yuk ocha oladi", await tam.yoz('yb_yuk_saqla_v1', { data: { ...yuk, nom: "Ta'minotchi yuki" } }), SHLYUZ);

  // ── 2. Tashuvchi: ro'yxatdan o'tish, topish, taklif
  const opT = uuid(); const tb = { ism: 'Sinov Begona Trans', telefon: '+998900000000', davlat_raqami: '80X777XX', turi: 'yuk', yuk_t: 20, kompaniya_id: S.X.id };
  const t = mumkin('X firma tashuvchi bo\'ladi', await Y(firma, 'saqla', tb, { operation_id: opT }));
  teng('takror ikkinchi firma ochmaydi', [(await Y(firma, 'saqla', tb, { operation_id: opT })).j.tashuvchi_id, (await sql('select id from t2_yb_tashuvchi')).length], [t.tashuvchi_id, 1]);
  taqiq('birovning kompaniyasi nomidan firma ochilmaydi', await Y(chet, 'saqla', { ...tb, kompaniya_id: S.X.id }));
  mumkin("bo'sh: joyini bildiradi", await Y(firma, 'holat', { onlayn: true, lat: 40.1, lng: 65.4 }));
  const yq = mumkin('yaqin yuklar', await Y(firma, 'yaqin', { radius_km: 100 })).yuklar ?? [];
  teng("yuk ko'rinadi (egasi, izohi, telefonisiz)", [yq.map((x) => x.id), 'kompaniya_id' in (yq[0] ?? {})], [[id], false]);
  await Y(kHayd, 'saqla', { ism: 'K haydovchi', davlat_raqami: '80K111KK', yuk_t: 20 });
  radKod("K xodimi o'z kompaniyasi yukini ololmaydi", await Y(kHayd, 'qabul', { yuk_id: id, harakat: 'taklif', narx_qqs_siz: 5 }), 'OZ_YUKI');
  radKod("narx kelishiladigan yukni to'g'ridan bron qilib bo'lmaydi", await Y(firma, 'qabul', { yuk_id: id, harakat: 'bron', mashina_id: t.mashina_id }), 'REJIM_TAKLIF');
  mumkin('X taklifi: 1 200 000', await Y(firma, 'qabul', { yuk_id: id, harakat: 'taklif', narx_qqs_siz: 1200000, mashina_id: t.mashina_id }));
  teng("yukda 1 ta faol taklif", (await prorab.soro('yb_ol_v1', { bolim: 'yuklarim' })).j.natija?.yuklar?.find((x) => x.id === id)?.faol_takliflar, 1);
  const kor = ich(await prorab.soro('yb_ol_v1', { bolim: 'yuk', filtr: { id } }));
  if (kor.j.code === 'NOT_FOUND') otkazildi("prorab taklif kartasini ochadi", "sinov asbobi: lib/jonli/postgrest.mjs GET dagi jsonb argumentni (p_filtr) ikki marta o'raydi, filtr yetib bormaydi");
  else teng('taklif kartasi: narx va mashina', kor.j.takliflar?.map((x) => [x.narx_qqs_siz, x.mashina?.yuk_t]), [[1200000, 20]]);
  const tk = (await one(`select id::int from t2_yb_taklif where yuk_id = $1 and holat = 'faol'`, [id])).id;

  // ── 3. Kelishuv: qabul faqat procurement.approve; qarshi narx 1 100 000
  taqiq('prorab taklifni qabul qilmaydi', await prorab.yoz('yb_yuk_javob_v1', { data: { yuk_id: id, taklif_id: tk, harakat: 'qabul' } }));
  taqiq('begona taklifga javob bermaydi', await chet.yoz('yb_yuk_javob_v1', { data: { yuk_id: id, taklif_id: tk, harakat: 'qabul' } }).then((r) => (r.j.code === 'NOT_FOUND' ? { status: 403, j: r.j } : r)));
  const q = await qadamQil("ta'minotchi qarshi narx: 1 100 000", tam, 'yb_yuk_javob_v1', { yuk_id: id, taklif_id: tk, harakat: 'qarshi', narx_qqs_siz: 1100000 });
  teng("X qarshi narxni ko'radi", (await Y(firma, 'takliflarim')).j.takliflar?.map((x) => [x.natija, x.narx_qqs_siz, x.mening_narxim]), [['qarshi', 1100000, 1200000]]);
  radKod('birovning taklifini qabul qilib bo\'lmaydi', await Y(kHayd, 'taklif_javob', { taklif_id: q.taklif_id, harakat: 'qabul' }), 'TAKLIF_TOPILMADI');
  const b = mumkin('X rozi', await Y(firma, 'taklif_javob', { taklif_id: q.taklif_id, harakat: 'qabul' })).bron_id;
  const br = await one('select narx_qqs_siz::float n, qqs_foiz::float q, holat from t2_yb_bron where id = $1', [b]);
  teng('bron 1 100 000 (QQS bilan 1 232 000), yuk band', [br, Math.round(br.n * (1 + br.q / 100)), await yukHolat(id)], [{ n: 1100000, q: 12, holat: 'bron' }, 1232000, 'bron']);

  // ── 4. Firma haydovchi biriktiradi
  radKod('begona odam haydovchi bo\'lmaydi', await Y(firma, 'haydovchi_qosh', { login: 'sinov_p_boss' }), 'FIRMA_AZOSI_EMAS');
  mumkin("o'z xodimi haydovchi", await Y(firma, 'haydovchi_qosh', { login: 'sinov_x_pto' }));
  mumkin('reysga tayinlandi', await Y(firma, 'tayinla', { bron_id: b, haydovchi_id: hayd.id, mashina_id: t.mashina_id }));
  const mr = mumkin("haydovchi o'z reysini ko'radi", await Y(hayd, 'reys')).bronlar ?? [];
  teng('bitta reys, uniki', mr.map((x) => [x.id, x.mening, x.qadam]), [[b, true, 'bron']]);
  teng("hujjatda haydovchiga narx yo'q", await Y(hayd, 'hujjat_ol', { bron_id: b }).then((r) => [r.j.mening_rolim, r.j.bron?.narx_qqs_siz, r.j.pul_korinadi]), ['haydovchi', null, false]);
  teng("reys ro'yxatida ham haydovchiga narx yo'q", mr[0]?.narx_qqs_siz ?? null, null, NARX);
  teng("firma esa narxni ko'radi", (await Y(firma, 'reys')).j.bronlar?.[0]?.narx_qqs_siz, 1100000);
  teng("begona reysni ko'rmaydi", (await Y(chet, 'reys')).j.bronlar, []);

  // ── 5. Yo'l: tartib, dalil, kod
  const Q = (k, qadam, x = {}) => Y(k, 'qadam', { bron_id: b, qadam, ...x });
  radKod('tartibsiz: birdan yetkazdi', await Q(hayd, 'yetkazdi', { qabul_nom: 'x' }), 'QADAM_TARTIB');
  radKod('begona qadam bosmaydi', await Q(chet, 'keldi'), 'BRON_TOPILMADI');
  mumkin('keldi', await Q(hayd, 'keldi'));
  radKod('yuklash rasmisiz yuklandi deyilmaydi', await Q(hayd, 'yuklandi'), 'DALIL_KERAK');
  taqiq("birovning fayli dalil bo'lmaydi", await Y(hayd, 'dalil', { bron_id: b, tur: 'yuklash', r2_kalit: `yb/u${chet.id}/a.jpg` }).then((r) => (r.j.code === 'R2_KALIT_NOTOGRI' ? { status: 403, j: r.j } : r)));
  mumkin('yuklash rasmi', await Y(hayd, 'dalil', { bron_id: b, tur: 'yuklash', r2_kalit: `yb/u${hayd.id}/a.jpg`, sha256: 'a'.repeat(64) }));
  mumkin('yuklandi', await Q(hayd, 'yuklandi')); const opY = uuid();
  mumkin("yo'lda", await Y(hayd, 'qadam', { bron_id: b, qadam: 'yolda' }, { operation_id: opY }));
  mumkin('takror bosish zararsiz', await Y(hayd, 'qadam', { bron_id: b, qadam: 'yolda' }, { operation_id: opY }));
  mumkin('joyini yuboradi', await Y(hayd, 'joy', { bron_id: b, lat: 40.15, lng: 65.45, aniqlik_m: 10 }));
  const kz = mumkin("yuk egasi kuzatadi", await Y(prorab, 'ega_kuzat', { yuk_id: id }));
  teng("yo'lda, joyi bor", [kz.bron?.qadam, kz.joy?.lat], ['yolda', 40.15]); const kod = kz.bron?.qabul_kod;
  taqiq('begona kuzata olmaydi (K nomidan)', await Y(firma, 'ega_kuzat', { yuk_id: id }, { kompaniya_id: S.K.id }));
  radKod('begona o\'z nomidan', await Y(firma, 'ega_kuzat', { yuk_id: id }), 'YUK_TOPILMADI');
  radKod("noto'g'ri qabul kodi", await Q(hayd, 'yetkazdi', { kod: kod === '0000' ? '1111' : '0000' }), 'KOD_NOTOGRI');
  radKod('yetkazilmasdan tasdiqlanmaydi', await boss.yoz('yb_yuk_tasdiq_v1', { data: { yuk_id: id } }), 'HOLAT');
  mumkin("to'g'ri kod bilan yetkazdi", await Q(hayd, 'yetkazdi', { kod, qabul_nom: 'Sinov K prorab' }));
  teng('yetkazildi', await yukHolat(id), 'yetkazildi');

  // ── 6. Tasdiq, yopilish, baho, xarajat
  taqiq("tashuvchi o'zi tasdiqlamaydi", await firma.yoz('yb_yuk_tasdiq_v1', { data: { yuk_id: id } }).then((r) => (r.j.code === 'NOT_FOUND' ? { status: 403, j: r.j } : r)));
  await qadamQil("ta'minotchi yetkazishni tasdiqlaydi", tam, 'yb_yuk_tasdiq_v1', { yuk_id: id });
  teng('yopildi', [await yukHolat(id), (await one('select holat from t2_yb_bron where id = $1', [b])).holat], ['yopildi', 'yopildi']);
  mumkin('prorab baho beradi', await prorab.yoz('yb_yuk_baho_v1', { data: { bron_id: b, ball: 5 } }));
  const reyting = async () => { const r = await one('select reyting_ortacha::float r, reyting_soni::int n from t2_yb_tashuvchi where id = $1', [t.tashuvchi_id]); return [r.r, r.n]; };
  teng("ikkinchi tomon baholamaguncha baho yopiq", await reyting(), [null, 0]);
  mumkin('haydovchi ham yuk egasini baholaydi', await Y(hayd, 'baho_ber', { bron_id: b, ball: 4 }));
  teng('endi ochildi: X reytingi 5, 1 ta', await reyting(), [5, 1]);
  radKod('ikki marta baho', await prorab.yoz('yb_yuk_baho_v1', { data: { bron_id: b, ball: 4 } }), 'BAHO_BERILGAN');
  teng('yakunda haydovchiga pul bloki yo\'q', (await Y(hayd, 'yakun', { bron_id: b })).j.pul, null);
  radKod("begona yakunni ko'rmaydi", await Y(chet, 'yakun', { bron_id: b }), 'BRON_TOPILMADI');
  taqiq('prorab xarajat yozmaydi', await Y(prorab, 'xarajat_yoz', { bron_id: b }));
  for (const nom of ['buxgalter reysni obyekt xarajatiga yozadi', 'takror bosish']) mumkin(nom, await Y(bux, 'xarajat_yoz', { bron_id: b }));
  teng('obyektda bitta xarajat: 1 100 000 (QQS siz)', (await sql(`select obyekt_id::int o, summa::float s from t2_xarajat where hujjat_ref = $1 and holat = 'faol'`, ['ЮТ-' + b])).map((x) => [x.o, x.s]), [[S.o, 1100000]]);

  // ── 7. Qat'iy narx: birinchi olgan yutadi; egasi bron bo'lgan yukni bekor qilolmaydi
  const y2 = (await prorab.yoz('yb_yuk_saqla_v1', { data: { ...yuk, nom: 'Qum', tonna: 25 } })).j;
  mumkin("ikkinchi yuk: qat'iy narx", await prorab.yoz('yb_yuk_elon_v1', { data: { id: y2.id, versiya: y2.versiya } }));
  radKod("20 t mashinaga 25 t sig'maydi", await Y(firma, 'qabul', { yuk_id: y2.id, harakat: 'bron', mashina_id: t.mashina_id }), 'SIGIM_YETMAYDI', RAD500);
  teng('rad iz qoldirmadi: yuk hamon ochiq, taklif yo\'q', [await yukHolat(y2.id), (await sql('select id from t2_yb_taklif where yuk_id = $1', [y2.id])).length], ['elon', 0]);
  mumkin('egasi bekor qiladi (bron yo\'q)', await prorab.yoz('yb_yuk_bekor_v1', { data: { id: y2.id, yuk_id: y2.id, versiya: (await one('select versiya from t2_yb_yuk where id = $1', [y2.id])).versiya, sabab: 'kerak emas' } }));
  teng('bekor', await yukHolat(y2.id), 'bekor');

  // ── 8. K haydovchisi kompaniya ichida: narx, hujjat, ombor yopiq
  for (const j of ['t2_shartnoma', 't2_sklad_harakat', 't2_narx', 't2_tolov']) taqiq(`haydovchi: ${j} yopiq`, await kHayd.jadval(j, `kompaniya_id=eq.${S.K.id}`));
  taqiq('haydovchi: ombor yopiq', await kHayd.yubor('/api/ombor-buyruq', { amal: 'qoldiq', sklad_id: S.sklad }));
  taqiq("haydovchi: yuk egasi ro'yxati yopiq", await kHayd.soro('yb_ol_v1', { bolim: 'yuklarim' }));
  taqiq('haydovchi yuk e\'lon qilmaydi', await kHayd.yoz('yb_yuk_saqla_v1', { data: yuk }));
  rost("yaqin yuklarda ham egasining maxfiy narx hisobi yo'q", !/narx_hisob|tavsiya/.test(JSON.stringify(yq)), yq[0]);
});
