// PRETENZIYA: matni, holati va dalilini faqat shartnomani yuritadigan odam va yurist yozadi; o'qiydigani - ular va moliyani ko'radigan rol.
// document.write laborant, ekspert, loyihachi va mehnat muhofazasida ham bor: ularga shlyuz ham, bazaning o'zi ham yopiq (20270303164200).
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const YOZADI = ['admin', 'boss', 'prorab', 'pto', 'yurist'], FAQAT_OQIYDI = ['bugalter', 'buyurtmachi', 'rahbar'], SUMMA = ['admin', 'boss', 'bugalter'];
const SIR = 'Sir matn 7f3';

await rolSinovi('pretenziya', async ({ S, kim, mumkin, taqiq, teng, rost, one, rpc, uuid }) => {
  const sh = S.sh, yur = kim('K', 'yurist'), rollar = Object.keys(S.K.u), bugun = (await one(`select (now() at time zone 'Asia/Tashkent')::date::text d`)).d;
  const M = { yonalish: 'bizdan', mavzu: 'sifat', tomon_nom: S.B.nom, matn: SIR };
  const yangi = mumkin('yurist pretenziya qoralamasini yozadi', await yur.yoz('shartnoma_pretenziya_saqla_v1', { shartnoma_id: sh, malumot: M })); const id = yangi.id ?? yangi.natija?.id;
  if (!id) return;
  const ver = async () => (await one('select versiya from t2_shartnoma_pretenziya where id = $1', [id])).versiya;
  const OQISH = { royxat: {}, 'royxat (shartnoma)': { shartnoma_id: sh }, ol: { id }, manba: { shartnoma_id: sh } };
  const oqi = (w, n) => w.soro(`shartnoma_pretenziya_${n.split(' ')[0]}_v1`, OQISH[n]);
  /** Uch yozish amali. Versiya ataylab eski: ruxsati bor odam «eskirgan» javobini oladi, hech narsa o'zgarmaydi. */
  const YOZISH = {
    matn: (w) => w.yoz('shartnoma_pretenziya_saqla_v1', { id, kutilgan_versiya: 999, malumot: M, sabab: 'sinov' }), holat: (w) => w.yoz('shartnoma_pretenziya_holat_v1', { id, kutilgan_versiya: 999, holat_amal: 'bekor', sabab: 'sinov' }),
    dalil: (w) => w.yoz('shartnoma_pretenziya_dalil_v1', { id, qosh: null, olish: [999999], sabab: 'sinov' }), summa: (w) => w.yoz('shartnoma_pretenziya_summa_v1', { id, kutilgan_versiya: 999, tur: 'talab', summa: 10, qqs: 'siz', asos: 'x' }),
  };
  const iz = () => one('select (select count(*) from t2_shartnoma_pretenziya)::int p, (select count(*) from t2_shartnoma_pretenziya_tarix)::int t, (select md5(p::text) from t2_shartnoma_pretenziya p where id = $1) h', [id]); const oldin = await iz();
  const rad = (r) => r.status === 403 && /PERMISSION_DENIED/.test(JSON.stringify(r.j));

  const ochiq = Object.fromEntries([...Object.keys(OQISH), ...Object.keys(YOZISH)].map((n) => [n, []])); const sizgan = [], noaniq = [];
  for (const rol of rollar) {
    const w = kim('K', rol);
    for (const n of Object.keys(OQISH)) { const r = await oqi(w, n); if (r.status < 300 && r.j?.ok !== false && r.j?.natija?.ok !== false) ochiq[n].push(rol); else { if (r.status !== 403) noaniq.push([rol, n, r.status]); if (JSON.stringify(r.j ?? '').includes(SIR)) sizgan.push([rol, n]); } }
    for (const n of Object.keys(YOZISH)) { const r = await YOZISH[n](w); if (rad(r)) continue; if (r.status >= 500) noaniq.push([rol, n, r.status]); ochiq[n].push(rol); }
  }
  for (const n of Object.keys(OQISH)) teng(`o'qish, ${n}: faqat shu rollar`, ochiq[n].sort(), [...YOZADI, ...FAQAT_OQIYDI].sort());
  for (const n of ['matn', 'holat', 'dalil']) teng(`yozish, ${n}: faqat shu rollar`, ochiq[n].sort(), YOZADI);
  teng('yozish, summa: faqat moliya', ochiq.summa.sort(), SUMMA);
  teng("rad javobida pretenziya matni yo'q", sizgan, []); teng('javoblar aniq (server yiqilmaydi)', noaniq, []); teng("rad etilgan urinishlardan iz qolmadi", await iz(), oldin);

  // Shlyuzni chetlab o'tib bazaning o'ziga: document.write bor, lekin shartnoma ishi emas
  for (const rol of ['laborant', 'ekspert', 'loyihachi', 'mehnat_muhofaza', 'omborchi', 'usta']) {
    const a = S.K.u[rol], p = { p_kompaniya_id: S.K.id, p_actor_id: a };
    for (const [nom, f] of [['ro\'yxat', () => rpc('t2_shartnoma_pretenziya_royxat_v1', { ...p, p_shartnoma_id: sh })], ['matn', () => rpc('t2_shartnoma_pretenziya_ol_v1', { ...p, p_id: id })],
      ['holat', async () => rpc('t2_shartnoma_pretenziya_holat_v1', { ...p, p_id: id, p_amal: 'bekor', p_malumot: {}, p_sabab: 'sinov', p_kutilgan_versiya: await ver(), p_operation_id: uuid() })],
      ['dalil', () => rpc('t2_shartnoma_pretenziya_dalil_v1', { ...p, p_id: id, p_qosh: null, p_olish: [999999], p_sabab: 'sinov', p_operation_id: uuid() })]]) {
      let x; try { x = JSON.stringify(await f()); } catch (e) { x = 'RAD ' + e.message; } rost(`baza: ${rol} uchun ${nom} yopiq`, /^RAD .*PERMISSION_DENIED|"code":"PERMISSION_DENIED"/.test(x), x);
    }
  }

  // Bitta odamga shaxsan berilgan document.write ham yetmaydi; boshqa kompaniya esa hech qaysi yo'l bilan ko'rmaydi
  for (const k of ['B', 'T', 'P', 'L', 'X']) for (const rol of Object.keys(S[k].u)) taqiq(`${k}/${rol}: begona pretenziya`, await oqi({ ...kim(k, rol), ...kim(S[k].u[rol], S.K.id) }, 'ol'));

  // Kerakli odamning yo'li ochiq qolgan: yurist topshiradi, buxgalter summa yozadi, PTO o'qiydi (summasiz)
  mumkin('yurist topshirilganini qayd qiladi', await yur.yoz('shartnoma_pretenziya_holat_v1', { id, kutilgan_versiya: await ver(), holat_amal: 'topshir', malumot: { sana: bugun } }));
  mumkin("buxgalter da'vo summasini yozadi", await kim('K', 'bugalter').yoz('shartnoma_pretenziya_summa_v1', { id, kutilgan_versiya: await ver(), tur: 'talab', summa: 987654, qqs: 'siz', asos: 'Shartnoma, 7.2-band' }));
  const pto = mumkin('PTO pretenziyani ochadi', await oqi(kim('K', 'pto'), 'ol')); rost("PTO matnni ko'radi, summani yo'q", JSON.stringify(pto).includes(SIR) && !JSON.stringify(pto).includes('987654'), pto);
  rost("buxgalter summani ko'radi", JSON.stringify(mumkin('buxgalter ochadi', await oqi(kim('K', 'bugalter'), 'ol'))).includes('987654'));
});
