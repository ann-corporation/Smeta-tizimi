// DISPETCHER + HAYDOVCHI, o'z parki: mashina -> reys tayinlash -> yo'lda -> bekatlar -> yetkazildi -> yopish (tannarx, obyektlarga taqsim).
// Buyruqlar sb-yoz `transport_*`, o'qish sb `transport_ol_v1`. R-SHLYUZ-1 sababli ikki rolning o'z bosishi hozir rad etiladi:
// har qadam avval ROLNING o'zidan so'raladi, 403 bo'lsa direktor (o'sha shlyuz) davom ettiradi — zanjir va sonlar baribir tekshiriladi.
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const SHLYUZ = { nuqson: "R-SHLYUZ-1 sb-yoz ikkinchi darvozasi write-command-policy o'rniga nom bo'yicha eski ruxsatni so'raydi" };
const OQISH = { nuqson: "R-HAYDOVCHI-1 haydovchi o'z reyslarini o'qiy olmaydi: shlyuz document.read so'raydi" };
const SHARTNOMA = { nuqson: 'R-OMBORCHI-3 shartnoma summasi document.read bilan ochiq' };

await rolSinovi('dispetcher', async ({ S, kim, mumkin, taqiq, radKod, teng, rost, one, sql, uuid }) => {
  const men = kim('K', 'dispetcher'); const hayd = kim('K', 'haydovchi'); const boss = kim('K', 'boss'); const bux = kim('K', 'bugalter'); const kuz = kim('K', 'kuzatuvchi'); const begona = kim('X', 'boss');
  const qadamQil = async (nom, k, amal, data, op = uuid()) => { const r = await k.yoz(amal, { data, operation_id: op }); mumkin(nom, r, SHLYUZ); return r.status === 403 ? (await boss.yoz(amal, { data, operation_id: op })).j : r.j; };
  const rad = async (nom, k, amal, data, kod) => { const r = await k.yoz(amal, { data }); return radKod(nom, r.status === 403 ? await boss.yoz(amal, { data }) : r, kod); };
  const bugun = async (k) => { const r = await k.soro('transport_ol_v1', { bolim: 'bugun' }); return { status: r.status, j: r.j.natija ?? r.j }; };
  const reys = (id) => one('select holat, versiya, km_oxiri::float km from t2_tr_reys where id = $1', [id]);

  // ── Tayyorlov (park mexanikda; alohida sinovda): mashina, haydovchi, yoqilg'i narxi, ikkinchi obyekt
  const m = mumkin('(tayyorlov) mashina', await boss.yoz('transport_mashina_saqla_v1', { data: { nomi: 'KamAZ', davlat_raqami: '01A111AA', yuk_t: 10, norma_100km: 30, odometr_km: 1000 } })).id;
  const h = mumkin('(tayyorlov) haydovchi', await boss.yoz('transport_haydovchi_saqla_v1', { data: { ism: 'Sinov haydovchi', foydalanuvchi_id: hayd.id, tolov_turi: 'reys', tolov_stavka: 100000 } })).id;
  mumkin("(tayyorlov) yoqilg'i narxi", await boss.yoz('transport_yoqilgi_narx_saqla_v1', { data: { yoqilgi_turi: 'dizel', sana: '2026-12-01', narx: 10000 } }));
  const o2 = (await boss.yoz('obyekt_yarat', { nom: 'Sinov ikkinchi obyekt', loyiha_id: S.loyiha })).j.obyekt_id;
  const park = mumkin("dispetcher parkni ko'radi", await men.soro('transport_ol_v1', { bolim: 'park' })).natija;
  teng('bitta mashina, bitta haydovchi', [park?.mashinalar?.length, park?.haydovchilar?.length], [1, 1]);

  // ── Tayinlash
  const reja = { mashina_id: m, haydovchi_id: h, reja_km: 50, narx_qqs_siz: 900000, bekatlar: [{ nom: 'Karyer', turi: 'yuklash' }, { nom: 'Sinov obyekt', turi: 'tushirish', obyekt_id: S.o }, { nom: 'Ikkinchi', turi: 'tushirish', obyekt_id: o2 }],
    yuklar: [{ nom: 'Qum', ogirlik_t: 6, obyekt_id: S.o }, { nom: 'Qum', ogirlik_t: 2, obyekt_id: o2 }] };
  await rad('bitta bekat bilan reys ochilmaydi', men, 'transport_reys_saqla_v1', { ...reja, bekatlar: reja.bekatlar.slice(0, 1) }, 'BEKATLAR_INVALID');
  const op = uuid(); const r = await qadamQil('dispetcher reys tayinlaydi', men, 'transport_reys_saqla_v1', reja, op);
  await boss.yoz('transport_reys_saqla_v1', { data: reja, operation_id: op });
  teng('takror bosish ikkinchi reys ochmaydi', (await sql('select id from t2_tr_reys')).length, 1);
  let v = r.versiya; const id = r.id;
  const yur = async (nom, data) => { const j = await qadamQil(nom, hayd, 'transport_reys_yurish_v1', { id, versiya: v, ...data }); if (j.versiya) v = j.versiya; return j; };
  const db = await bugun(men); teng("dispetcher bugungi reyslarda ko'radi", db.j.reyslar?.map((x) => [x.id, x.holat]), [[id, 'reja']]);
  const hb = await bugun(hayd); mumkin("haydovchi o'z reysini ko'radi", hb, OQISH);

  // ── Yo'l
  await rad("boshlanmagan reysda bekat yopilmaydi", hayd, 'transport_reys_yurish_v1', { id, versiya: v, harakat: 'bekat', bekat_tartib: 1, bekat_holat: 'bajarildi' }, 'HOLAT_NOTOGRI');
  await yur("haydovchi yo'lga chiqdi", { harakat: 'boshla', km: 1000 });
  teng("reys yo'lda", (await reys(id)).holat, 'yolda');
  await rad('bekatlar yopilmasdan yetkazildi deyilmaydi', hayd, 'transport_reys_yurish_v1', { id, versiya: v, harakat: 'yetkaz', km: 1050 }, 'BEKATLAR_YOPILMAGAN');
  await rad('eski versiya bilan', hayd, 'transport_reys_yurish_v1', { id, versiya: 1, harakat: 'yetkaz', km: 1050 }, 'VERSION_CONFLICT');
  for (const t of [1, 2, 3]) await yur(`${t}-bekat bajarildi`, { harakat: 'bekat', bekat_tartib: t, bekat_holat: 'bajarildi', ...(t > 1 ? { qabul_qiluvchi: 'Sinov K prorab' } : {}) });
  await rad('odometr orqaga ketmaydi', hayd, 'transport_reys_yurish_v1', { id, versiya: v, harakat: 'yetkaz', km: 900 }, 'ODOMETR_KICHIK');
  await yur('yetkazildi: 1050 km, 16 l', { harakat: 'yetkaz', km: 1050, yoqilgi_sarfi_l: 16 });
  teng('yetkazildi', await reys(id).then((x) => [x.holat, x.km]), ['yetkazildi', 1050]);
  teng('mashina odometri yangilandi', (await one('select odometr_km::float k from t2_tr_mashina where id = $1', [m])).k, 1050);

  // ── Yopish: yoqilg'i 16 x 10 000 = 160 000; haydovchi 100 000 x 1.12 = 112 000; jami 272 000; 6 t va 2 t -> 75% / 25%
  const y = await qadamQil('dispetcher reysni yopadi', men, 'transport_reys_yop_v1', { id, versiya: v }); v = y.versiya;
  teng("yoqilg'i, haydovchi, jami", [y.tannarx?.yoqilgi?.summa, y.tannarx?.haydovchi, y.tannarx?.jami], [160000, 112000, 272000]);
  teng("norma 50 km x 30/100 = 15 l, og'ish 6.7%", [y.tannarx?.yoqilgi?.norma_l, y.tannarx?.yoqilgi?.ogish_foiz], [15, 6.7]);
  teng("amortizatsiya kiritilmagan: noma'lum, 0 emas", [y.tannarx?.amortizatsiya, y.tannarx?.toliq], [null, false]);
  teng("obyektlarga og'irlik bo'yicha: 204 000 + 68 000", (await sql('select obyekt_id::int o, summa_qqs_siz::float s from t2_tr_taqsim where reys_id = $1 order by 1', [id])).map((x) => [x.o, x.s]), [[S.o, 204000], [o2, 68000]]);
  await rad('yopilgan reys bekor qilinmaydi', men, 'transport_reys_bekor_v1', { id, versiya: v, sabab: 'x' }, 'HOLAT_NOTOGRI');
  taqiq("dispetcher pulni xarajatga o'tkazmaydi", await men.yoz('transport_xarajat_otkaz_v1', { data: { id } }));
  radKod("buxgalter: tannarx to'liq emasligi aytiladi", await bux.yoz('transport_xarajat_otkaz_v1', { data: { id } }), 'TANNARX_TOLIQ_EMAS');
  for (const nom of ["buxgalter ochiq tasdiq bilan o'tkazadi", 'takror bosish']) mumkin(nom, await bux.yoz('transport_xarajat_otkaz_v1', { data: { id, toliq_emas_ham: true } }));
  teng('obyekt xarajati: bir martadan', (await sql(`select obyekt_id::int o, summa::float s from t2_xarajat where kat = 'МАШ' and holat = 'faol' order by 1`)).map((x) => [x.o, x.s]), [[S.o, 204000], [o2, 68000]]);

  // ── Bekor: ikkinchi reys
  const r2 = await qadamQil('ikkinchi reys', men, 'transport_reys_saqla_v1', reja);
  await rad('sababsiz bekor emas', men, 'transport_reys_bekor_v1', { id: r2.id, versiya: r2.versiya }, 'SABAB_REQUIRED');
  await qadamQil('bekor (sabab bilan)', men, 'transport_reys_bekor_v1', { id: r2.id, versiya: r2.versiya, sabab: 'mashina buzildi' });
  teng('bekor', (await reys(r2.id)).holat, 'bekor');

  // ── Kim qila olmaydi
  const r3 = (await boss.yoz('transport_reys_saqla_v1', { data: { ...reja, haydovchi_id: null } })).j;
  taqiq('haydovchi reys tayinlamaydi', await hayd.yoz('transport_reys_saqla_v1', { data: reja }));
  taqiq('haydovchi reysni yopmaydi', await hayd.yoz('transport_reys_yop_v1', { data: { id: r3.id, versiya: r3.versiya } }));
  taqiq('haydovchi birovning reysini yurgizmaydi', await hayd.yoz('transport_reys_yurish_v1', { data: { id: r3.id, versiya: r3.versiya, harakat: 'boshla' } }));
  taqiq('kuzatuvchi tayinlamaydi', await kuz.yoz('transport_reys_saqla_v1', { data: reja }));
  taqiq('begona: K reysini yopish', await begona.yoz('transport_reys_yop_v1', { data: { id: r3.id, versiya: r3.versiya } }));
  taqiq('begona: K mashinasi bilan reys', await begona.yoz('transport_reys_saqla_v1', { data: reja }).then((x) => (x.j.code === 'MASHINA_INVALID' ? { status: 200, j: { ok: false, code: 'TOPILMADI' } } : x)));
  taqiq("begona: K parkini o'qish", await begona.soro('transport_ol_v1', { kompaniya_id: S.K.id, bolim: 'park' }));
  teng("begona o'z parkida bo'sh", (await begona.soro('transport_ol_v1', { bolim: 'park' })).j.natija?.mashinalar, []);
  teng('radlar iz qoldirmadi', (await sql('select id from t2_tr_reys')).length, 3);
  for (const [nom, j, fl] of [["to'lovlar", 't2_tolov', `kompaniya_id=eq.${S.K.id}`], ['F-2', 't2_akt', `obyekt_id=eq.${S.o}`], ['smeta', 't2_qator', `obyekt_id=eq.${S.o}`]]) taqiq(`dispetcher: ${nom} yopiq`, await men.jadval(j, fl));
  for (const [nom, j] of [['shartnoma', 't2_shartnoma'], ['ombor harakati', 't2_sklad_harakat'], ['zayavkalar', 't2_zayavka_royxat'], ["to'lovlar", 't2_tolov']]) taqiq(`haydovchi: ${nom} yopiq`, await hayd.jadval(j, `kompaniya_id=eq.${S.K.id}`));
  rost("dispetcherga shartnoma summasi ko'rinmaydi", !JSON.stringify((await men.jadval('t2_shartnoma', `kompaniya_id=eq.${S.K.id}`)).j).includes('1000000000'), 'summa_bez_nds: 1000000000', SHARTNOMA);
});
