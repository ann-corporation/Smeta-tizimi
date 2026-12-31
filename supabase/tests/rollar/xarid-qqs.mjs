// TO'G'RIDAN-TO'G'RI XARID: K ta'minotchi buyurtmasi (QQS, sana) -> Y yetkazib beruvchi -> K omborchi qabuli -> sifat rad etadi va qaytaradi. Ikki tomon summasi har qadamda teng.
import { rolSinovi } from '../lib/rol-sinovi.mjs';

await rolSinovi('xarid-qqs', async ({ S, kim, mumkin, taqiq, radKod, teng, rost, one, sql, uuid }) => {
  const men = kim('K', 'taminotchi'); const boss = kim('K', 'boss'); const prorab = kim('K', 'prorab'); const ombor = kim('K', 'omborchi'); const bux = kim('K', 'bugalter'); const sifat = kim('K', 'sifat'); const yet = kim('Y', 'boss');
  const n = (v) => (v == null ? null : Number(v));
  const buyr = async (shart, qator) => {
    const z = (await prorab.yoz('zayavka_sorov_v1', { obyekt_id: S.o, nomi: qator.nom, miqdor: qator.miqdor, birligi: qator.birlik })).j.id;
    await boss.yoz('zayavka_tasdiq_v1', { zayavka_id: z, qaror: 'tasdiq' });
    const j = mumkin(`buyurtma: ${qator.nom}`, await men.yoz('buyurtma_yarat_v1', { ijrochi_kompaniya_id: S.Y.id, obyekt_id: S.o, aloqa_id: S.aloqa.Y, tur: 'material', shart, qatorlar: [{ ...qator, zayavka_id: z }] }));
    return { id: j.id, z };
  };
  const taf = async (k, id) => { const r = (await k.yoz('buyurtma_tafsilot_v1', { buyurtma_id: id })).j; return r; };
  const ver = async (id) => (await one('select versiya from t2_buyurtma where id = $1', [id])).versiya;
  const ot = async (k, id, holat) => mumkin(`#${id} -> ${holat}`, await k.yoz('buyurtma_otish_v1', { buyurtma_id: id, kutilgan_versiya: await ver(id), holat, bosqich: null, izoh: null }));
  const yetkaz = async (id) => { await ot(yet, id, 'qabul_qilindi'); await ot(yet, id, 'bajarilmoqda'); mumkin('olish joyi', await yet.yoz('buyurtma_olish_yoz_v1', { buyurtma_id: id, kutilgan_versiya: await ver(id), olish: { manzil: 'Zavod' } })); await ot(yet, id, 'tayyor'); await ot(yet, id, 'topshirildi'); };
  const qabul = async (k, id, m) => { const t = await taf(k, id); mumkin(`#${id} qabul ${m}`, await k.yoz('buyurtma_qabul_v1', { buyurtma_id: id, kutilgan_versiya: t.buyurtma.versiya, qatorlar: [{ buyurtma_qator_id: t.qatorlar[0].id, qabul_miqdor: m, holat: 'butun' }], izoh: null }));
    return mumkin(`#${id} qabul yakuni`, await k.yoz('buyurtma_qabul_yakunla_v1', { buyurtma_id: id })); };
  /** Yetkazib beruvchi ekrani: qabul miqdori x narx + QQS (o'z o'qishi bilan). Xaridor: t2_qarz_asos yig'indisi. */
  const yetQarz = async (id) => { const r = (await yet.soro('yet_qarz_v1')).j; const q = (r.natija ?? r).qatorlar?.find((x) => x.buyurtma_id === id); if (!q) return 'YOQ'; const siz = q.qabul.reduce((a, x) => a + n(x.miqdor) * n(x.narx), 0); return q.qqs_foiz == null ? null : Math.round(siz * (100 + n(q.qqs_foiz))) / 100; };
  const xarQarz = async (id) => { const r = await one(`select count(*)::int c, bool_or(a.summa is null) nn, sum(a.summa)::float s from t2_qarz_asos a join t2_buyurtma_qator q on q.id = a.buyurtma_qator_id where q.buyurtma_id = $1 and a.holat = 'faol'`, [id]); return r.c === 0 ? 'YOQ' : r.nn ? null : r.s; };
  const ikki = async (nom, id, kut) => teng(nom, [await xarQarz(id), await yetQarz(id)], [kut, kut]);

  // ── A. QQS 12 %, sana bor, qisman qabul 8 / 10, keyin 3 tasi yaroqsiz
  const A = await buyr({ qqs_foiz: 12, oyna_gacha: '2027-01-20' }, { nom: 'Sinov sement', birlik: 't', miqdor: 10, narx: 850000 });
  const ro = (r) => (r.j.qatorlar ?? []).find((x) => x.id === A.id); const rk = ro(await men.yoz('buyurtma_royxat_v1', { yonalish: 'meniki' })); const ry = ro(await yet.yoz('buyurtma_royxat_v1', { yonalish: 'menga' }));
  teng('ikki tomon: summa, QQS, muddat bir xil', [n(rk?.summa_nds_siz), n(rk?.qqs_foiz), rk?.muddat], [n(ry?.summa_nds_siz), n(ry?.qqs_foiz), ry?.muddat]); teng('muddat va QQS', [n(rk?.qqs_foiz), rk?.muddat], [12, '2027-01-20']);
  await yetkaz(A.id); await qabul(men, A.id, 8);
  await ikki('8 t: 8 x 850 000 x 1,12', A.id, 7616000);
  const kirim = async (id) => (await one(`select h.id from t2_sklad_harakat h where h.buyurtma_id = $1 and h.operatsiya = 'prixod' and h.obyomi > 0 and coalesce(h.holat, 'faol') = 'faol' order by 1 desc limit 1`, [id]))?.id;
  const hA = await kirim(A.id); const nz = (k, h, rad) => k.yoz('sklad_kirish_nazorat_yoz_v1', { obyekt_id: S.o, harakat_id: h, qator_id: null, malumot: { natija: 'rad', rad_miqdor: String(rad), izoh: 'nam tortgan', tekshirdi_fio: 'Sinov Sifat' } });
  const n1 = await nz(sifat, hA, 3); mumkin('sifat 3 t ni rad etadi', n1); const nid = n1.j.id ?? n1.j.nazorat_id;
  const qayt = (k, nazorat_id) => k.yoz('yetkazuvchiga_qaytar_v1', { nazorat_id, malumot: { talab: 'pul', sabab: 'nam tortgan', yetkazuvchi: 'Sinov Yetkazuvchi MChJ' } });
  taqiq('omborchi qaytara olmaydi', await qayt(ombor, nid)); taqiq("ta'minotchi qaytara olmaydi", await qayt(men, nid));
  mumkin('sifat qaytaradi', await qayt(sifat, nid));
  await ikki('5 t qoldi: 5 x 850 000 x 1,12', A.id, 4760000);

  const zh = async (id) => { const r = await one('select status, delivered_qty::float d from t2_erp_taminot where id = $1', [id]); const nv = ((await men.soro('zayavka_navbatim_v1')).j.natija.sotib_olish ?? []).find((q) => q.id === id); return [r.status, r.d, nv?.qolgan ?? null]; };
  teng("so'rov holati buyurtmadan keyin (kutilgan: qisman, 5, qolgan 5)", await zh(A.z), ['partially_delivered', 5, 5]);
  const kop = await men.yoz('buyurtma_yarat_v1', { ijrochi_kompaniya_id: S.Y.id, obyekt_id: S.o, aloqa_id: S.aloqa.Y, tur: 'material', shart: {}, qatorlar: [{ nom: 'Sinov sement', birlik: 't', miqdor: 6, narx: 1, zayavka_id: A.z }] }); radKod('qolganidan ko‘p buyurtma berilmaydi', kop, 'MIQDOR_KOP'); radKod('qolganidan ko‘p xarid ham', await men.yoz('zayavka_xarid_oldim_v1', { zayavka_id: A.z, miqdor: 6, yetkazuvchi: 'Bozor' }), 'MIQDOR_KOP');

  // ── B. QQS noma'lum: qarz ham noma'lum; keyin 0 % tanlansa aniq
  const B = await buyr({}, { nom: 'Sinov qum', birlik: 'm3', miqdor: 4, narx: 120000 }); await yetkaz(B.id); const y = await qabul(men, B.id, 4);
  teng('ogohlantirish', y.ogohlantirish, ['QQS_NOMALUM']); await ikki("QQS noma'lum: summa ham noma'lum", B.id, null);
  const belgi = (k, qqs_foiz) => k.yoz('buyurtma_qabul_yakunla_v1', { buyurtma_id: B.id, qqs_foiz });
  taqiq('yetkazib beruvchi QQSni xaridor nomidan yozolmaydi', await belgi(yet, 0)); mumkin("ta'minotchi 0 % belgilaydi", await belgi(men, 0)); await ikki('0 %: 480 000', B.id, 480000);
  radKod("ikkinchi marta boshqa stavka yo'q", await belgi(men, 12), 'QQS_KELISHILGAN');

  // ── C. Omborchi qoidani aylanib o'ta oladimi: yaroqsiz molni o'zi chiqarib yuborish yo'llari
  const C = await buyr({ qqs_foiz: 12 }, { nom: 'Sinov mix', birlik: 'kg', miqdor: 100, narx: 9000 }); await yetkaz(C.id); await qabul(men, C.id, 100); const hC = await kirim(C.id);
  const yol = async (nom, r, k) => rost('YOL ' + nom, false, { status: r.status, j: r.j, qoldiq: (await one('select qoldiq::float q from t2_sklad_qoldiq where obyekt_id = $1 and nomi = $2', [S.o, k]))?.q, nazorat: (await sql('select natija, holat from t2_sklad_kirish_nazorat order by id desc limit 1')) }, { nuqson: 'tadqiqot' });
  const n3 = await nz(sifat, hC, 40); mumkin('sifat 40 kg ni rad etadi', n3);
  await yol('buyurtma kirimi: chiqim (rasxod) 40', await ombor.yoz('skladga_yozish', { operatsiya: 'rasxod', obyekt_id: S.o, turi: 'mat', sana: '2026-12-31', nomi: 'Sinov mix', birligi: 'kg', obyomi: 40, izoh: 'yaroqsiz' }), 'Sinov mix');
  for (const amal of ['bekor', 'ochir', 'arxiv']) await yol('buyurtma kirimi: ' + amal, await ombor.yubor('/api/sb-yoz', { amal, jadval: 't2_sklad_harakat', id: hC, sabab: 'yaroqsiz' }), 'Sinov mix');
  // Oddiy xarid: so'rov -> sotib oldim -> keldi (omborchi) -> sifat rad -> omborchi kirimni bekor qiladi
  const xarid = async (nomi) => { const z = (await prorab.yoz('zayavka_sorov_v1', { obyekt_id: S.o, nomi, miqdor: 10, birligi: 't' })).j.id; await boss.yoz('zayavka_tasdiq_v1', { zayavka_id: z, qaror: 'tasdiq' });
    const x = (await men.yoz('zayavka_xarid_oldim_v1', { zayavka_id: z, miqdor: 10, narx: 1000, qqs_foiz: 12, yetkazuvchi: 'Bozor' })).j; const k = (await ombor.yoz('zayavka_xarid_keldi_v1', { xarid_id: x.xarid_id, miqdor: 10 })).j; return { z, x: x.xarid_id, h: k.harakat_id }; };
  const D = await xarid('Sinov ohak'); mumkin('sifat 4 t ni rad etadi', await nz(sifat, D.h, 4));
  await yol('xarid, sifat rad etgandan KEYIN: kirimni bekor qilish', await ombor.yoz('zayavka_xarid_storno_v1', { xarid_id: D.x, sabab: 'yaroqsiz ekan' }), 'Sinov ohak');
  const E = await xarid('Sinov shag‘al'); await yol('xarid, sifat ko‘rmasidan OLDIN: kirimni bekor qilish', await ombor.yoz('zayavka_xarid_storno_v1', { xarid_id: E.x, sabab: 'yaroqsiz ekan' }), 'Sinov shag‘al');
  await yol('xarid: chiqim 4', await ombor.yoz('skladga_yozish', { operatsiya: 'rasxod', obyekt_id: S.o, turi: 'mat', sana: '2026-12-31', nomi: 'Beton M300', birligi: 'm3', obyomi: 1, izoh: 'yaroqsiz' }), 'Beton M300');
  taqiq('omborchi rad etilgan yozuvni o‘zi yopa olmaydi', await ombor.yoz('sklad_kirish_nazorat_yop_v1', { nazorat_id: n3.j.id, yop_amal: 'bekor', sabab: 'mos ekan' }));
});
