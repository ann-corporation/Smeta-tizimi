// HAMKOR DOIRASI: aloqasi bor, lekin SHU ishga haqqi yo'q hamkor. begona-tomon.mjs umuman begonani sinaydi; bu yerda K ning haqiqiy hamkorlari chegaradan chiqadi:
//   1) unga ochilmagan boshqa obyekt (yoki boshqa hamkorning yozuvi);  2) yopilgan aloqa;  3) past rol.
// Har rad oldidan o'sha odamning O'Z haqli so'rovi o'tgani tekshiriladi, demak rad shakl xatosi emas. Yozuvlar kaliti ochiq holatda.
import { rolSinovi } from '../lib/rol-sinovi.mjs';
import { hamkorSahna } from '../lib/hamkor-sahna.mjs';
import { TOMON_YOZISH } from '../../../frontend/functions/_shared/tomon-nishon.ts';

/** Doira radi: AYNAN shu kodlar. Shakl va holat kodlari rad isboti emas. */
const DOIRA = new Set(['TOPILMADI', 'ALOQA_YOQ', 'RUXSAT_YOQ', 'HUJJAT_YOQ', 'DOIRA_BEGONA', 'OBYEKT_YOPIQ', 'OBYEKT_BEGONA', 'OBYEKT_TOPILMADI', 'OBYEKT_OCHILMAGAN', 'OBYEKT_TAKLIF_YOQ', 'LOYIHA_YOPIQ', 'NOT_YOUR_SIDE', 'LAB_EMAS']);

await rolSinovi('hamkor doirasi', async ({ S, kim, teng, rost, radKod, taqiq, mumkin, one, sql, rpc, uuid }) => {
  const K = S.K.id, al = S.aloqa, o = S.o, T = '/api/tomon', L = '/api/laboratoriya', boss = kim('K', 'boss');
  const o2 = mumkin('sahna: ikkinchi obyekt, hech kimga ochilmagan', { status: 200, j: await rpc('t2_obyekt_yarat_v1', { p_kompaniya_id: K, p_actor_id: S.K.u.pto, p_loyiha_id: S.loyiha, p_nom: 'Yopiq obyekt', p_operation_id: uuid() }) }).obyekt_id;
  const q2 = Number((await one(`insert into t2_qator(obyekt_id, tur, kod, nom, birlik, hajm) values ($1, 'bl', 'Y-1', 'Yopiq ish', 'm3', 5) returning id`, [o2])).id);
  const { YOZ, n } = await hamkorSahna({ S, kim, mumkin, one, uuid });
  const amallar = Object.entries(YOZ).flatMap(([api, r]) => Object.entries(r).map(([amal, [k, rol, b]]) => ({ api, amal, k, rol, b })));
  teng("ro'yxatdagi har yozuv sinaladi", amallar.map((x) => x.amal).sort(), Object.values(TOMON_YOZISH).flatMap((r) => Object.keys(r)).sort());
  const jadvallar = (await sql(`select c.relname n from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname ~ '^t2_(tomon|sub|tekshiruv|texnika|izoh|lab|obyekt_imzochi|nazorat|zakazchik|akt)' order by 1`)).map((x) => x.n);
  const holat = () => one('select ' + jadvallar.map((j) => `(select count(*) || ':' || coalesce(sum(hashtext(t::text)::bigint), 0) from public."${j}" t) as "${j}"`).join(', '));
  /** Bosadi va: javob doira radi, hech bir jadval o'zgarmagan. */
  const rad = async (nom, w, api, b, kodmi = (r) => DOIRA.has(r.j?.code)) => {
    const a = await holat(), r = await w.yubor('/api/' + api, b), c = await holat(); const farq = jadvallar.filter((j) => a[j] !== c[j]);
    rost(nom, r.status < 500 && r.j?.ok !== true && kodmi(r) && !farq.length, { status: r.status, j: r.j, farq });
  };

  // ── 1) Boshqa obyekt. Yozuv raqami bilan ishlaydigan ikki amalda (obyekt so'ralmaydi) boshqa hamkorning yozuvi.
  const BOSHQA = { sub_kun_qaror: 'T', texnika_akt_amal: 'T' };
  for (const { api, amal, k, rol, b } of amallar) {
    if (BOSHQA[amal]) { await rad(`${amal}: boshqa hamkor (${BOSHQA[amal]}) ${k} ning yozuviga tega olmaydi`, kim(BOSHQA[amal], 'boss'), api, { amal, ...b }); continue; }
    await rad(`${amal}: ${k} ochilmagan obyektga yoza olmaydi`, kim(k, rol), api, { amal, ...b, obyekt_id: o2, qator_id: undefined });
    if ('qator_id' in b) for (const ob of [undefined, o]) await rad(`${amal}: ochilmagan obyekt ishi orqali ham (obyekt ${ob ? 'ochig‘i' : 'berilmagan'})`, kim(k, rol), api, { amal, ...b, obyekt_id: ob, qator_id: q2 }, (r) => DOIRA.has(r.j?.code) || /^QATOR_(YOQ|BEGONA)$/.test(r.j?.code) || (r.status === 400 && /obyekt_id/.test(r.j?.error)));
  }
  // Loyiha darajasidagi imzochi yopiq obyektga ham tegadi: bitta obyekt ochilgan hamkorga yo'q, loyihaning o'zi ochilganga va egasiga bor.
  const imzo = (rol, daraja) => ({ ...YOZ.tomon.imzochi_saqla[2], amal: 'imzochi_saqla', rol, daraja }); const B = kim('B', 'boss');
  await rad("imzochi: bitta obyekt ochilgan buyurtmachi butun loyihaga qo'ya olmaydi", B, 'tomon', imzo('zakazchik', 'loyiha'), (r) => r.j?.code === 'LOYIHA_YOPIQ');
  teng('yopiq obyektga hech narsa tushmadi', (await sql(`select 1 from t2_obyekt_imzochi where daraja = 'loyiha'`)).length, 0);
  mumkin("egasi o'z imzochisini loyiha darajasida qo'yadi", await boss.yubor(T, imzo('pudratchi', 'loyiha')));
  await n('loyiha ochiladi', boss, T, { amal: 'grant_saqla', aloqa_id: al.B, grantlar: [{ resurs: 'obyekt_holat', amallar: ['korish'], loyiha_id: S.loyiha }] });
  mumkin("loyihaning o'zi ochilgan buyurtmachi qo'ya oladi", await B.yubor(T, imzo('zakazchik', 'loyiha')));

  // ── 2) Past rol: hamkor kompaniyaning kuzatuvchisi (laboratoriyada sinov uchun bunday xodim yo'q).
  for (const { api, amal, k, b } of amallar) { const past = S[k].u.kuzatuvchi ? kim(k, 'kuzatuvchi') : null; if (past) await rad(`${amal}: ${k} ning kuzatuvchisi yoza olmaydi`, past, api, { amal, ...b }, (r) => r.status === 403 || /ROL|RUXSAT|DENIED/.test(JSON.stringify(r.j))); }

  // ── Rol: aloqa va obyekt joyida, lekin bu amal shu tomonning ishi emas. Tuzatishi #1360 da (20270303180000).
  const pred = (k) => ({ ...YOZ.tomon.murojaat_yarat[2], amal: 'murojaat_yarat', aloqa_id: al[k], turi: 'predpisaniya', sarlavha: 'Begona predpisaniya' });
  radKod('laboratoriya pudratchiga predpisaniya yozmaydi', await kim('L', 'boss').yubor(T, pred('L')), 'ROL_NOTOGRI', { nuqson: 'R-HAMKOR-ROL-1 predpisaniya turi yozuvchining roliga qaramaydi (#1360 da tuzatilgan)', yopadi: '20270303180000' });
  radKod('subpudratchi ham', await kim('P', 'boss').yubor(T, pred('P')), 'ROL_NOTOGRI', { nuqson: 'R-HAMKOR-ROL-1 predpisaniya turi yozuvchining roliga qaramaydi (#1360 da tuzatilgan)', yopadi: '20270303180000' });
  mumkin('nazoratchi yozadi', await kim('T', 'boss').yubor(T, pred('T')));
  await n("subga to'lov holati ochiladi", boss, T, { amal: 'grant_saqla', aloqa_id: al.P, grantlar: [{ resurs: 'tolov_holati', amallar: ['korish'], obyekt_id: o }] });
  taqiq("subpudratchi bosh pudratchiga «to'lov qildim» deb yozmaydi", await kim('P', 'boss').yubor(T, { ...YOZ.tomon.tolov_xabar[2], amal: 'tolov_xabar' }), { nuqson: "R-HAMKOR-ROL-2 to'lov xabarini istalgan hamkor yozadi: #1360 tuzatadi", yopadi: '20270303180000' });

  // ── 3) Yopilgan aloqa. Laboratoriyada oldindan kelgan so'rov bor: eski so'rov obyektni ochiq qoldirmasin.
  await n("laboratoriya so'rovi", boss, L, { amal: 'sorov_yarat', aloqa_id: al.L, sinov_turi: 'beton_kub', obyekt_id: o, konstruksiya: 'Plita', namuna_soni: 3, muddat: '2027-01-05' });
  for (const { api, amal, k, rol, b } of amallar) mumkin(`yopilishidan oldin ${amal} o'tadi (${k})`, await kim(k, rol).yubor('/api/' + api, { amal, ...b, ...(amal === 'sub_akt_yoz' ? { oy: '2026-10-01', raqam: 'KALIT-2' } : {}) }));
  await n('K texnika aktini tuzatishga qaytaradi', boss, T, { amal: 'texnika_akt_amal', akt_id: YOZ.tomon.texnika_akt_amal[2].akt_id, harakat: 'tuzatish', izoh: 'Sanani tekshiring' });
  const yopiq = await sql(`select id from t2_tomon_aloqa where holat = 'faol' and $1 in (taklif_kompaniya_id, qabul_kompaniya_id)`, [K]);
  // Avval to'xtatish (ruxsat qatorlari joyida qoladi, demak aloqa holatining o'zi tekshirilishi shart), davom ettirish, keyin yopish.
  const holatga = async (harakat) => { for (const { id } of yopiq) await n(`aloqa ${id}: ${harakat}`, boss, T, { amal: 'holat', aloqa_id: Number(id), harakat, sabab: 'Ish tugadi' }); };
  const bosib = async (nom) => {
    for (const { api, amal, k, rol, b } of amallar) {
      if (k === 'K' || amal === 'texnika_akt_amal') continue; // sub_kun_qaror: qarorni K ning o'zi chiqaradi; texnika akti pastda alohida
      await rad(`${nom} aloqada ${amal} o'tmaydi (${k})`, kim(k, rol), api, { amal, ...b, ...(amal === 'sub_akt_yoz' ? { oy: '2026-09-01', raqam: 'KALIT-3' } : {}) }, (r) => DOIRA.has(r.j?.code) || r.j?.code === 'HOLAT');
    }
    // Obyektsiz ham: aloqaning o'zi yopiq.
    await rad(`${nom} aloqada obyektsiz murojaat ham o'tmaydi`, kim('T', 'boss'), 'tomon', { amal: 'murojaat_yarat', ...YOZ.tomon.murojaat_yarat[2], obyekt_id: undefined, qator_id: undefined }, (r) => r.j?.code === 'HOLAT');
    await rad(`${nom} aloqaga obyektsiz namuna ham bog'lanmaydi`, kim('L', 'boss'), 'laboratoriya', { amal: 'namuna_yoz', ...YOZ.laboratoriya.namuna_yoz[2], obyekt_id: undefined }, (r) => r.j?.code === 'ALOQA_YOQ');
    await rad(`${nom} aloqadagi eski so'rov namunaga yo'l ochmaydi`, kim('L', 'boss'), 'laboratoriya', { amal: 'namuna_yoz', ...YOZ.laboratoriya.namuna_yoz[2], aloqa_id: undefined });
  };
  await holatga('toxtatish'); await bosib("to'xtatilgan"); await holatga('davom'); mumkin('davom ettirilgach yana yozadi', await kim('T', 'boss').yubor(T, { amal: 'tekshiruv_yoz', ...YOZ.tomon.tekshiruv_yoz[2] }));
  await holatga('yopish'); await bosib('yopilgan');
  // Texnika akti: aloqa yopilsa ham egasi K IMZOLAGAN kunlar uchun aktini topshira oladi (haqini olishi kerak), summa faqat o'sha kunlardan.
  teng('yopilgan aloqada texnika akti: faqat imzolangan 8 soat x 100 000', mumkin('texnika egasi aktini topshiradi', await kim('P', 'boss').yubor(T, { amal: 'texnika_akt_amal', ...YOZ.tomon.texnika_akt_amal[2] })).summa_qqs_siz, 800000);
});
