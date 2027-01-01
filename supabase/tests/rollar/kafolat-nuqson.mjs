// KAFOLAT DAVRI NUQSONI: yakuniy qabuldan keyingi nuqson oddiy shartnomaga yoziladi, ushlanma oldidan ochiq nuqson soni chiqadi (20270305100000).
// Yozadi: fakt, F-2 yoki sifat ishi bor odam; tuzatgan odam o'zi tasdiqlamaydi. document.write (laborant, yurist, ekspert) yetmaydi.
// To'lov, ushlanma summasi va bitim (UK) nuqsonlari o'zgarmaydi. Oxirida: acceptance, rollback va qayta qo'llash.
import { readFile } from 'node:fs/promises';
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const MIG = '20270305100000_t2_kafolat_nuqson_v1';
const sqlFayl = (s) => readFile(new URL(`../../migrations/${MIG}${s}.sql`, import.meta.url), 'utf8');
const YOZADI = ['admin', 'bosh_muhandis', 'boss', 'prorab', 'pto', 'sifat']; // inspektor ham (quality.decide), lekin faqat o'ziga biriktirilgan obyektda

await rolSinovi('kafolat-nuqson', async ({ S, kim, mumkin, taqiq, teng, rost, one, sql, db, uuid }) => {
  const Y = '/api/bitim', sh = S.sh, pto = kim('K', 'pto'), prorab = kim('K', 'prorab'), bug = kim('K', 'bugalter');
  const { bugun, k10, k5, otgan } = await one(`select b::text bugun, (b - 10)::text k10, (b - 5)::text k5, (b - 400)::text otgan from (select (now() at time zone 'Asia/Tashkent')::date b) x`);
  const kun = async (n) => (await one(`select ($1::date + $2::int)::text d`, [bugun, n])).d;
  const holat = (w = pto, s = sh) => w.ol(Y, { kafolat_nuqson: 1, shartnoma_id: s });
  const yoz = (w, o = {}, op = uuid()) => w.yubor(Y, { amal: 'kafolat_nuqson_yoz', shartnoma_id: sh, sarlavha: 'Tomdan suv o‘tadi', joy: '3-blok', aniqlangan_sana: k5, muddat: k5, operation_id: op, ...o });
  const otish = (w, id, versiya, h, o = {}, op = uuid()) => w.yubor(Y, { amal: 'kafolat_nuqson_otish', nuqson_id: id, versiya, holat: h, operation_id: op, ...o });
  const kod = (r) => r.j?.code ?? null;
  const pul = () => one(`select (select md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from t2_tolov t) t, (select md5(coalesce(string_agg(a::text, '|' order by a.id), '')) from t2_akt a) a`); const pul0 = await pul();

  // 1. Yakuniy qabul sanasi yo'q: kafolat davri boshlanmagan
  teng("qabul sanasi yo'q shartnomaga nuqson yozilmaydi", kod(await yoz(pto)), 'YAKUNIY_QABUL_YOQ');
  const bosh = mumkin("PTO kafolat holatini ochadi", await holat());
  teng("boshlang'ich holat: sana ham, nuqson ham yo'q", [bosh.yonalish, bosh.qabul, bosh.kafolat_tugash, bosh.sonlar.ochiq, bosh.obyektlar.length], ['debitor', null, null, 0, 1]);

  // 2. Buxgalter qabul sanasini yozadi (#1361 yo'li), keyin PTO nuqson yozadi
  const ver = async (id = sh) => (await one('select versiya v from t2_shartnoma where id = $1', [id])).v;
  mumkin('buxgalter yakuniy qabul sanasini yozadi', await bug.yoz('shartnoma_tolov_qabul_yoz_v1', { shartnoma_id: sh, kutilgan_versiya: await ver(), sana: k10, hujjat_ref: 'Akt № 1', sabab: null }));
  rost("kafolat muddati noma'lum: tugash sanasi null (0 emas)", (await holat()).j.kafolat_tugash === null, (await holat()).j);
  mumkin('buxgalter ushlanma foizi va kafolat oyini yozadi', await bug.yoz('shartnoma_tolov_param_v1', { shartnoma_id: sh, kutilgan_versiya: await ver(), param: { retention_foiz: 5, kafolat_oy: 24 } }));
  for (const [nom, o, k] of [['qabuldan oldingi sana', { aniqlangan_sana: await kun(-11) }, 'SANA_QABULDAN_OLDIN'], ['kelajakdagi sana', { aniqlangan_sana: await kun(1), muddat: await kun(2) }, 'SANA_KELAJAKDA'],
    ['muddat topilgan sanadan oldin', { muddat: await kun(-6) }, 'MUDDAT_NOTOGRI'], ['qisqa nom', { sarlavha: 'ab' }, 'SARLAVHA_KERAK']]) teng(`yozilmaydi: ${nom}`, kod(await yoz(pto, o)), k);
  const op1 = uuid(); const n1 = mumkin('PTO nuqson yozadi', await yoz(pto, { asos_ref: 'Xat № 12' }, op1)).nuqson_id;
  teng('takror bosish ikkinchi nuqson yozmaydi', [(await yoz(pto, { asos_ref: 'Xat № 12' }, op1)).j.nuqson_id, (await one('select count(*)::int n from t2_bitim_nuqson where shartnoma_id = $1', [sh])).n], [n1, 1]);
  teng("boshqa odam o'sha raqam bilan natijani ololmaydi", kod(await yoz(kim('K', 'boss'), {}, op1)), 'OPERATION_ID_BAND');
  const h1 = (await holat()).j; const q = h1.nuqsonlar[0];
  teng("nuqson: obyekt o'zi tushdi, muddati o'tgan, kafolat ichida", [q.obyekt_id, q.kechikkan, q.kafolatdan_keyin, q.asos_ref, q.yonalish], [S.o, true, false, 'Xat № 12', 'debitor']);
  teng('ogohlantirish sonlari', [h1.sonlar.ochiq, h1.sonlar.kechikkan, h1.sonlar.kafolatdan_keyin], [1, 1, 0]);
  const ob = mumkin("yagona ro'yxat: obyekt bo'yicha ham chiqadi", await prorab.ol(Y, { kafolat_nuqson: 1, obyekt_id: S.o })); teng("obyekt ro'yxati", ob.nuqsonlar.map((x) => x.id), [n1]);
  teng('bitim (UK) nuqsonlariga aralashmaydi', (await pto.ol(Y, { nuqsonlar: 1 })).j.nuqsonlar, []);
  rost('kompaniyaga xabar yozildi', (await one(`select count(*)::int n from t2_outbox where mavzu = 'nuqson.yangi' and entity_id = $1 and kompaniya_id = $2`, [n1, S.K.id])).n === 1);

  // 3. Zamechaniya ham sanaladi: buyurtmachining obyektga yozgani
  const esl0 = h1.sonlar.eslatma; rost('zamechaniya soni aniq son (debitor)', Number.isInteger(esl0), h1.sonlar);

  // 4. Lavozimlar: kim yozadi, kim qaror qiladi (baza va shlyuz bir xil)
  const rollar = Object.keys(S.K.u).sort(), ochiq = [], qaror = [], noaniq = [];
  for (const rol of rollar) {
    const w = kim('K', rol); const a = await yoz(w, { shartnoma_id: sh, sarlavha: 'x' }); const b = await otish(w, n1, 999, 'bekor', { izoh: 'sinov' });
    if (kod(a) === 'SARLAVHA_KERAK') ochiq.push(rol); else if (a.status !== 403) noaniq.push([rol, 'yoz', a.status, kod(a)]);
    if (kod(b) === 'VERSIYA_ESKIRGAN') qaror.push(rol); else if (b.status !== 403) noaniq.push([rol, 'otish', b.status, kod(b)]);
  }
  const bor = (r) => r.filter((x) => rollar.includes(x));
  teng('nuqson yozadigan lavozimlar', ochiq, bor(YOZADI)); teng('holatini o‘zgartiradigan lavozimlar', qaror, bor(YOZADI)); teng('rad javoblari aniq', noaniq, []);
  for (const k of ['B', 'T', 'P', 'L', 'X']) for (const rol of Object.keys(S[k].u)) {
    const b = { ...kim(k, rol), ...kim(S[k].u[rol], S.K.id) }; taqiq(`${k}/${rol}: begona shartnoma nuqsonlari`, await holat(b)); taqiq(`${k}/${rol}: begona shartnomaga yozish`, await yoz(b));
  }
  teng('begona kompaniya nomidan topilmaydi', kod(await holat(kim('X', 'boss'))), 'TOPILMADI');

  // 5. Tuzatish yo'li: prorab tuzatdi, tasdiq PTO da va hujjat bilan; qayta ochish sabab bilan
  mumkin('prorab tuzatishni boshlaydi', await otish(prorab, n1, 1, 'jarayonda')); mumkin('prorab tuzatdi', await otish(prorab, n1, 2, 'bartaraf'));
  teng("tuzatilgan, lekin tasdiqlanmagan nuqson ogohlantirishda qoladi", [(await holat()).j.sonlar.ochiq, (await holat()).j.sonlar.tekshiruvda], [1, 1]);
  const oz = await otish(prorab, n1, 3, 'tasdiqlandi', { hujjat_ref: 'Akt № 2' }); teng("tuzatgan odam o'zi tasdiqlay olmaydi, kim tasdiqlashi aytiladi", [kod(oz), oz.j.kimlar?.includes('Sinov K pto'), oz.j.kimlar?.includes('Sinov K laborant')], ['OZI_TUZATGAN', true, false]);
  teng('hujjatsiz yopilmaydi', kod(await otish(pto, n1, 3, 'tasdiqlandi')), 'HUJJAT_KERAK'); teng('sababsiz qayta ochilmaydi', kod(await otish(pto, n1, 3, 'ochiq')), 'IZOH_KERAK');
  teng('eskirgan versiya rad etiladi', kod(await otish(pto, n1, 2, 'ochiq', { izoh: 'Hali oqyapti' })), 'VERSIYA_ESKIRGAN');
  mumkin('PTO qayta ochadi', await otish(pto, n1, 3, 'ochiq', { izoh: 'Hali oqyapti' })); mumkin('prorab yana tuzatdi', await otish(prorab, n1, 4, 'bartaraf'));
  const op2 = uuid(); mumkin('PTO hujjat bilan yopadi', await otish(pto, n1, 5, 'tasdiqlandi', { hujjat_ref: 'Dalolatnoma № 7' }, op2)); mumkin('takror bosish xato bermaydi', await otish(pto, n1, 5, 'tasdiqlandi', { hujjat_ref: 'Dalolatnoma № 7' }, op2));
  const h2 = (await holat()).j; teng("yopilgach ogohlantirish yo'qoladi, yozuv qoladi", [h2.sonlar.ochiq, h2.sonlar.jami, h2.nuqsonlar[0].yopish_ref], [0, 1, 'Dalolatnoma № 7']);
  teng('yopilgan nuqson qayta ochilmaydi', kod(await otish(pto, n1, 6, 'ochiq', { izoh: 'sinov' })), 'OTISH_NOTOGRI');
  const n2 = mumkin('prorab ikkinchi nuqsonni yozadi', await yoz(prorab, { sarlavha: 'Eshik yopilmaydi', muddat: await kun(2) })).nuqson_id; teng('sababsiz bekor qilinmaydi', kod(await otish(prorab, n2, 1, 'bekor')), 'IZOH_KERAK');
  mumkin('PTO xato yozilganini bekor qiladi', await otish(pto, n2, 1, 'bekor', { izoh: 'Ikki marta yozilgan' })); teng('auditda hamma o‘tish bor', (await one(`select count(*)::int n from t2_audit_log a where a::text like '%kafolat_nuqson_otish%'`)).n, 6);

  // 6. Kafolat tugagandan keyin: rad etilmaydi, alohida sanaladi
  mumkin('buxgalter qabul sanasini tuzatadi', await bug.yoz('shartnoma_tolov_qabul_yoz_v1', { shartnoma_id: sh, kutilgan_versiya: await ver(), sana: otgan, hujjat_ref: 'Akt № 1', sabab: 'sinov' }));
  mumkin('kafolat 12 oy', await bug.yoz('shartnoma_tolov_param_v1', { shartnoma_id: sh, kutilgan_versiya: await ver(), param: { kafolat_oy: 12 } }));
  const kech = mumkin('kafolatdan keyin topilgani ham yoziladi', await yoz(pto, { sarlavha: 'Kechki nuqson', muddat: await kun(5) })); teng("belgisi bor, ogohlantirishda alohida", [kech.kafolatdan_keyin, (await holat()).j.sonlar.ochiq, (await holat()).j.sonlar.kafolatdan_keyin], [true, 0, 1]);

  // 7. Subpudrat shartnomasi (kreditor): zamechaniya soni noma'lum (null), 0 emas
  const sub = (await one(`insert into t2_shartnoma(kompaniya_id, loyiha_id, raqam, nom, holat, turi, asosiy, kafolat_oy, yakuniy_qabul_sana) select kompaniya_id, loyiha_id, 'SUB-1', 'Sinov subpudrat', 'faol', 'Subpudrat', false, 12, $2::date from t2_shartnoma where id = $1 returning id`, [sh, k10])).id;
  await sql(`insert into t2_shartnoma_qoshimcha_bog(kompaniya_id, shartnoma_id, obyekt_id, holat) values ($1, $2, $3, 'faol')`, [S.K.id, sub, S.o]);
  mumkin('PTO subpudratchi nuqsonini yozadi', await yoz(pto, { shartnoma_id: sub, sarlavha: 'Suvoq ko‘chgan', muddat: await kun(1) }));
  const hs = (await holat(pto, sub)).j; teng("kreditor: nuqson sanaladi, zamechaniya soni noma'lum", [hs.yonalish, hs.sonlar.ochiq, hs.sonlar.eslatma, hs.nuqsonlar[0].bildirgan_nom], ['kreditor', 1, null, S.K.nom]);

  // 8. Kunlik eslatma: takror yurganda ko'paymaydi; kafolat tugashiga oz qolganda ochiq nuqson haqida
  await sql(`update t2_shartnoma set yakuniy_qabul_sana = ($2::date - interval '12 months' + interval '10 days')::date where id = $1`, [sub, bugun]);
  const son = async () => (await one(`select count(*) filter (where mavzu = 'nuqson.muddat_yaqin')::int y, count(*) filter (where mavzu = 'nuqson.kafolat_tugaydi')::int k from t2_outbox`));
  await one('select public.t2_bitim_eslatma_v1(30)'); const e1 = await son(); await one('select public.t2_bitim_eslatma_v1(30)'); teng('eslatma bir marta', await son(), e1);
  rost('muddati yaqin va kafolati tugayotgan nuqson eslatiladi', e1.y >= 1 && e1.k === 1, e1);
  teng("to'lov va aktlar o'zgarmadi", await pul(), pul0);

  // 9. Migratsiyaning o'zi
  const acc = (await db.query(await sqlFayl('.acceptance'))).rows; teng('acceptance: hammasi ok', [acc.length, acc.filter((r) => !r.ok)], [6, []]);
  let xato = ''; try { await db.exec(await sqlFayl('.rollback')); } catch (e) { xato = e.message; } rost("yozuv bor: rollback to'xtaydi", /ROLLBACK_TOXTADI/.test(xato), xato);
  await sql('delete from t2_bitim_nuqson where shartnoma_id is not null'); await db.exec(await sqlFayl('.rollback'));
  teng('rollbackdan keyin ustunlar avvalgidek', (await one(`select count(*)::int n from information_schema.columns where table_name = 't2_bitim_nuqson' and column_name = 'shartnoma_id'`)).n, 0);
  await db.exec('begin;' + await sqlFayl('') + 'commit;'); await db.exec('begin;' + await sqlFayl('') + 'commit;'); teng('ikki marta qo‘llash xato bermaydi', (await db.query(await sqlFayl('.acceptance'))).rows.filter((r) => !r.ok), []);
});
