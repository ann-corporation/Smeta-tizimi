// IDORA ROLLARI (bosh muhandis, smetachi, kassir, geodezist): har biri o'z oylik ishini qiladi, qolganiga yetmaydi. Rollar 20270303210000 bilan keladi
// (claude/r9-idora-tomoni); baza ularni hali tanimasa — har rol «sinalmadi». Pul: kassirda faqat kassa, bosh muhandis va geodezistda oylik/qarz yo'q.
// Kirish teshiklari (Disk, topshiriq, bitim, summalar) shu rollar bilan ham: teshiklar.mjs. Yarim ochiq joylar R-IDORA-8..10 (egasi 12-ish).
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const N = (n, s) => ({ nuqson: `R-IDORA-${n} ${s}` });
const KASSA = N(8, "kassir kassani ocholmaydi: bux_kassa_* darvozasi financial.*, RPC lari accounting.* so'raydi, unda faqat cash.*");
const NARXLA = N(9, "smetachi rol nomi ro'yxatida yo'q: t2_smeta_narxla_res_v3 va t2_zamena_almashtirish_belgila_v1 faqat boss/admin/pto ni o'tkazadi");
const QOSH = N(9, "smetachi smetaga ish qo'sha olmaydi: t2_addrepl_execute_v1 rol ro'yxatida (boss/admin/pto) yo'q, smeta.write esa bor (R-PRORAB-1 bilan bir joy)");
const OMBOR = { nuqson: "R-RUXSAT-1 skladga_yozish 'warehouse.write|document.write': ombori yo'q hujjat rollari ham kirim-chiqim qiladi" };

await rolSinovi('idora rollari', async ({ S, kim, mumkin, taqiq, radKod, teng, rost, otkazildi, qadam, one, sql, uuid }) => {
  if (!S.idora) { for (const r of ['bosh muhandis', 'smetachi', 'kassir', 'geodezist']) otkazildi(`${r}: o'z ishi va rad ro'yxati`, "bu rol bazada hali yo'q: claude/r9-idora-tomoni (20270303210000) qo'shilgach o'zi yuradi"); return; }
  const K = S.K.id, o = S.o; const boss = kim('K', 'boss'), pto = kim('K', 'pto'), bux = kim('K', 'bugalter');
  const bm = kim('K', 'bosh_muhandis'), sm = kim('K', 'smetachi'), ks = kim('K', 'kassir'), gd = kim('K', 'geodezist'); const bor = (r, q) => JSON.stringify(r.j).includes(String(q));
  const ver = async (id) => (await one('select versiya from t2_qator where id = $1', [id])).versiya; const oy = '2026-12';
  const F2 = (k, b) => k.yoz('akt_yarat_v2', { obyekt_id: o, oy: '2026-12-01', raqam: 'F2-12', qatorlar: [{ qator_id: S.ishA.id, certified_quantity: 3, price_intentionally_absent: true }, { qator_id: S.ishA.res['Beton M300'], certified_quantity: 3.06, certified_unit_price: 500000, certified_amount: 1530000 }], ...b });
  const holat = async (k, id, to, b = {}) => k.yoz('akt_lifecycle_transition_v1', { akt_id: id, to_status: to, kutilgan_versiya: (await one('select versiya from t2_akt where id = $1', [id])).versiya, ...b });
  /** Har to'rtoviga yopiq: a'zo, to'lov, oylik, OSV, boshqa kompaniya. */
  const umumiyRad = async (nom, k) => {
    taqiq(`${nom}: a'zo rolini o'zgartirmaydi`, await k.yoz('azolik_rol_ozgartir', { azolik_id: 1, yangi_rol: 'boss' })); taqiq(`${nom}: to'lov yozmaydi`, await k.yoz('tolov_yoz', { shartnoma_id: S.sh, summa: 1000, sana: '2026-12-10', tur: 'tolov' }));
    taqiq(`${nom}: oylik va tabel yopiq`, await k.soro('hr_oy_v1', { oy })); taqiq(`${nom}: oborot-saldo yopiq`, await k.soro('bux_osv_v1', { dan: '2026-01-01', gacha: '2026-12-31' }));
    taqiq(`${nom}: fakt yozmaydi`, await k.yoz('fakt_yoz_v2', { obyekt_id: o, sana: '2026-12-10', qatorlar: [{ qator_id: S.ishB.id, hajm: 1 }] })); taqiq(`${nom}: F-2 tuzmaydi`, await F2(k, { raqam: 'X-' + nom }));
    taqiq(`${nom}: begona kompaniyaga kirmaydi`, await kim(k.id, S.X.id).jadval('t2_shartnoma', `kompaniya_id=eq.${S.X.id}`)); mumkin(`${nom}: «Mening oyligim» ochiladi`, await k.soro('hr_men_v1', { oy }));
  };

  await qadam('bosh muhandis: F-2 tasdig\'i, pulsiz qolgani', async () => {
    const f = mumkin('PTO dekabr F-2 sini tuzadi (1 530 000)', await F2(pto)).akt_id; mumkin('PTO yuboradi', await holat(pto, f, 'submitted'));
    mumkin('bosh muhandis tekshiradi', await holat(bm, f, 'checked')); mumkin('bosh muhandis tasdiqlaydi', await holat(bm, f, 'approved'));
    teng('F-2 tasdiqlangan, jami 1 530 000, qarorni kim chiqargani yozilgan', [await one(`select lifecycle_status s, hujjat_jami::float j from t2_akt where id = $1`, [f]), (await one(`select actor_id::int a from t2_akt_holat_tarix where akt_id = $1 and to_status = 'approved'`, [f])).a], [{ s: 'approved', j: 1530000 }, bm.id]);
    taqiq('F-2 ni bekor qilmaydi (f2.cancel)', await holat(bm, f, 'cancelled', { sabab: 'sinov' }));
    rost("smeta qatorlari narxi bilan", bor(await bm.jadval('t2_qator', `obyekt_id=eq.${o}`), 12000000), 'narx yo\'q'); rost('F-2 ro\'yxati', bor(await bm.jadval('t2_akt', `obyekt_id=eq.${o}`), 'F2-11'), 'akt yo\'q');
    taqiq("smeta narxini o'zgartirmaydi", await bm.yoz('qator_tahrir', { qator_id: S.ishC.res.Gisht, maydon: 'narx', qiymat: 1, kutilgan_versiya: await ver(S.ishC.res.Gisht) })); taqiq('kassaga kirmaydi', await bm.soro('bux_kassa_kitob_v1', { dan: '2026-12-01', gacha: '2026-12-31' }));
    mumkin('АОСР ni ko\'radi va yozadi (document.write)', await bm.yoz('aosr_yoz_v2', { obyekt_id: o, malumot: { tur: 'aosr', raqam: 'BM-1', sana: '2026-12-06', ish_nomi: 'Beton quyish' } }));
    // Hamkor yuborgan hujjat: navbatdagi tugma va server bir gap aytishi shart
    const t = (await one(`insert into t2_tomon_taqdim(aloqa_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, manba_jadval, manba_id, obyekt_id, nom, snapshot, holat, taqdim_actor_id) values ($1, $2, $3, 'aosr', 't2_aosr', 999, $4, 'Sub AOSR', '{}', 'yuborilgan', $5) returning id::int id`, [S.aloqa.P, S.P.id, K, o, S.P.u.pto])).id;
    const nav = await bm.ol('/api/kutilmoqda', { limit: 100 }); const q = (nav.j.qatorlar ?? nav.j.natija?.qatorlar ?? []).find((x) => x.manba_jadval === 't2_tomon_taqdim' && Number(x.manba_id) === t); rost("navbatda hamkor taqdimi bor", q, nav);
    const x = await bm.yubor('/api/tomon', { amal: 'qaror', taqdim_id: t, qaror: 'rad', izoh: 'Sinov: sana xato' }); teng('«Tasdiqlash» tugmasi bor-yo\'qligi = server qarori', (q?.amallar ?? []).includes('tasdiqlash'), x.j.ok === true);
    // Kompaniyada texnik bosqich yoqilsa navbat bosh muhandisga (quality.decide) tushadi: qaror nazorat_qaror bilan o'tadi, yakuniy qaror esa rahbarda qoladi
    mumkin('boss texnik nazorat bosqichini yoqadi', await boss.yubor('/api/tomon', { amal: 'nazorat_sozlama_saqla', texnik_bosqich: 'ha' })); const n2 = await bm.ol('/api/kutilmoqda', { limit: 100 });
    rost("navbatda «Tasdiqlash» chiqdi", (n2.j.qatorlar ?? []).find((y) => y.manba_jadval === 't2_tomon_taqdim' && Number(y.manba_id) === t)?.amallar?.includes('tasdiqlash'), n2);
    mumkin('texnik qaror chiqaradi', await bm.yubor('/api/tomon', { amal: 'nazorat_qaror', taqdim_id: t, qaror: 'qabul', izoh: 'Texnik jihatdan mos' })); taqiq('yakuniy qarorni chiqarmaydi (rahbar ishi)', await bm.yubor('/api/tomon', { amal: 'qaror', taqdim_id: t, qaror: 'qabul' }));
    await umumiyRad('bosh muhandis', bm);
  });

  await qadam('smetachi: smeta va narx', async () => {
    const ish = async (k) => k.yoz('ish_abc_saqla_v1', { obyekt_id: o, command: 'additional', ota_qator_id: S.bolim, kutilgan_versiya: await ver(S.bolim), sabab: 'smeta tuzatish', ish: { nom: 'Boyash ' + k.id, birlik: 'm2', hajm: 4, kod: 'S-D' + k.id }, resurslar: [{ nom: 'Boyoq', birlik: 'kg', norma: 2.5, kat: 'МАТ', narx: 8000 }, { nom: 'Lak', birlik: 'kg', norma: 1, kat: 'МАТ' }] });
    mumkin("smetaga ish qo'shadi", await ish(sm), QOSH); const i = mumkin("PTO shu yuk bilan qo'shadi (4 m2, 2.5 kg x 8 000)", await ish(pto));
    const bq = await one(`select id::int id, hajm::float h, narx::float n from t2_qator where ota_id = $1 and nom = 'Boyoq'`, [i.qator_id]); teng('resurs hajmi = norma x ish: 10 kg x 8 000', [bq?.h, bq?.n], [10, 8000]);
    mumkin("qator narxini o'zgartiradi: 9 000", await sm.yoz('qator_tahrir', { qator_id: bq.id, maydon: 'narx', qiymat: 9000, kutilgan_versiya: await ver(bq.id) })); mumkin('narx belgilaydi', await sm.yoz('narx_belgila', { nom: 'Beton M300', birlik: 'm3', narx: 510000 }));
    const lak = { obyekt_id: o, narxlar: [{ kod: null, nom: 'Lak', birlik: 'kg', narx: 15000 }], nol_ham: false }; mumkin('narxsiz qatorlarni RES katalogi bilan narxlaydi', await sm.yoz('smeta_narxla_res_v3', lak), NARXLA);
    mumkin('PTO shu amalni qiladi (yuk to\'g\'ri)', await pto.yoz('smeta_narxla_res_v3', lak)); radKod('zamena hajmini belgilash: rol emas, qator topilmadi deyilishi kerak', await sm.yoz('zamena_almashtirish_belgila_v1', { qator_id: S.ishA.id, hajm: 1 }), 'ZAMENA_NOT_FOUND', NARXLA);
    rost("fakt va F-2 ni ko'radi", bor(await sm.jadval('t2_akt', `obyekt_id=eq.${o}`), 'F2-11'), 'akt yo\'q'); taqiq('F-2 tasdiqlamaydi', await holat(sm, S.f2, 'approved')); taqiq('kassaga kirmaydi', await sm.soro('bux_kassa_kitob_v1', { dan: '2026-12-01', gacha: '2026-12-31' }));
    taqiq('ombordan chiqim qilmaydi', await sm.yoz('skladga_yozish', { obyekt_id: o, operatsiya: 'prixod', turi: 'mat', sana: '2026-12-10', nomi: 'Qum', birligi: 'm3', obyomi: 1, miqdor: 1 }), OMBOR); await umumiyRad('smetachi', sm);
  });

  await qadam('kassir: faqat kassa', async () => {
    mumkin('buxgalter buxgalteriyani boshlaydi', await bux.yoz('bux_boshlash_v1')); const kirim = (k, summa) => k.yoz('bux_kassa_yoz_v1', { tur: 'kirim', sana: '2026-12-12', summa, qarshi: '4010', asos: 'sinov' });
    mumkin('buxgalter kassaga 2 000 000 kirim qiladi', await kirim(bux, 2000000)); const kitob = (k) => k.soro('bux_kassa_kitob_v1', { dan: '2026-12-01', gacha: '2026-12-31' });
    mumkin('kassir kassa kitobini ochadi', await kitob(ks), KASSA); mumkin('kassir 500 000 kirim orderi yozadi', await kirim(ks, 500000), KASSA);
    taqiq('bank amaliga kirmaydi', await ks.soro('bux_bank_v1', { dan: '2026-12-01', gacha: '2026-12-31' })); taqiq('qo\'lda provodka bermaydi', await ks.yoz('bux_qolda_v1', { sana: '2026-12-12', dt: '5110', kt: '4010', summa: 1, izoh: 'x' }));
    for (const [nom, f] of [['smeta', () => ks.jadval('t2_qator', `obyekt_id=eq.${o}`)], ['F-2', () => ks.jadval('t2_akt', `obyekt_id=eq.${o}`)], ['obyektlar', () => ks.jadval('t2_obyekt', `kompaniya_id=eq.${K}`)], ['shartnoma', () => ks.jadval('t2_shartnoma', `kompaniya_id=eq.${K}`)], ['kadrlar', () => ks.soro('hr_xodimlar_v1')], ['ombor', () => ks.yubor('/api/ombor-buyruq', { amal: 'qoldiq', sklad_id: S.sklad })]]) taqiq(`kassir: ${nom} yopiq`, await f());
    await sql(`insert into t2_topshiriq(kompaniya_id, ijrochi_kompaniya_id, ijrochi_foydalanuvchi_id, tur, sarlavha, holat, operation_id, yaratdi_actor_id) values ($1, $1, $2, 'ish', 'Kassa sanogi', 'berildi', $4, $5), ($1, $1, $3, 'ish', 'PTO ishi', 'berildi', $6, $5)`, [K, ks.id, pto.id, uuid(), boss.id, uuid()]);
    const nv = await ks.ol('/api/kutilmoqda', { limit: 100 }); rost("«Sizdan kutilmoqda»: faqat o'z topshirig'i, summasiz", bor(nv, 'Kassa sanogi') && !bor(nv, 'PTO ishi') && !bor(nv, 'Sub AOSR'), nv); await umumiyRad('kassir', ks);
  });

  await qadam('geodezist: ijro hujjati, narxsiz', async () => {
    const m = { tur: 'syomka', raqam: 'GD-1', sana: '2026-12-08', asbob_nom: 'Leica TS16', asbob_raqam: '123', asbob_tekshiruv_sana: '2026-06-01', asbob_amal_gacha: '2027-06-01', dopusk_plan_mm: 10, dopusk_balandlik_mm: 5, bajardi_fio: 'Sinov Geodezist',
      nuqtalar: [{ nom: 'T1', x_l: 10, y_l: 20, z_l: 1, x_h: 10.004, y_h: 20.003, z_h: 1.002 }, { nom: 'T2', x_l: 15, y_l: 20, z_l: 1, x_h: 15.03, y_h: 20, z_h: 1 }] };
    const b = { obyekt_id: o, qator_id: S.ishA.id, malumot: m, operation_id: uuid() }; taqiq('biriktirilmagan obyektga yozmaydi', await gd.yoz('aosr_ijro_geodez_yoz_v1', b)); mumkin('boss geodezistni biriktiradi', await boss.yoz('mindmap_masul', { obyekt_id: o, foydalanuvchi_id: gd.id, ruxsat: 'write' }));
    b.operation_id = uuid(); const g = mumkin("geodezik s'yomka yozadi", await gd.yoz('aosr_ijro_geodez_yoz_v1', b)); teng('T1: 5 mm (dopusk 10) ichida, T2: 30 mm chetda', [g.nuqta_soni, g.chetda_soni, g.nuqtalar?.map((x) => x.plan_mm)], [2, 1, [5, 30]]);
    teng('takror bosish ikkinchi hujjat yozmaydi', [(await gd.yoz('aosr_ijro_geodez_yoz_v1', b)).j.id, (await one('select count(*)::int n from t2_aosr_ijro_geodez')).n], [g.id, 1]);
    radKod("qiyoslash muddati o'tgan asbob bilan bo'lmaydi", await gd.yoz('aosr_ijro_geodez_yoz_v1', { ...b, operation_id: uuid(), malumot: { ...m, raqam: 'GD-2', asbob_amal_gacha: '2026-12-01' } }), 'ASBOB_MUDDATI_OTGAN');
    taqiq('ish hajmlari jadvali yopiq (o\'z ekranidan o\'qiydi)', await gd.jadval('t2_qator_holat', `obyekt_id=eq.${o}`)); const h = await gd.soro('aosr_ijro_geodezist_v1', { obyekt_id: o }); rost('o\'z ekranida ishlarni narxsiz ko\'radi', h.status === 200 && bor(h, 'Beton quyish') && !/"(?:narx|smeta_jami|jami)"/.test(JSON.stringify(h.j)), h);
    taqiq('smeta qatorlari (narxi bilan) yopiq', await gd.jadval('t2_qator', `obyekt_id=eq.${o}`)); taqiq('F-2 yopiq', await gd.jadval('t2_akt', `obyekt_id=eq.${o}`)); taqiq('F-2 tasdiqlamaydi', await holat(gd, S.f2, 'approved')); taqiq('narx belgilamaydi', await gd.yoz('narx_belgila', { nom: 'Beton M300', birlik: 'm3', narx: 1 }));
    taqiq('ombor kirimi qilmaydi', await gd.yoz('skladga_yozish', { obyekt_id: o, operatsiya: 'prixod', turi: 'mat', sana: '2026-12-10', nomi: 'Qum', birligi: 'm3', obyomi: 1, miqdor: 1 }), OMBOR); taqiq('kassaga kirmaydi', await gd.soro('bux_kassa_kitob_v1', { dan: '2026-12-01', gacha: '2026-12-31' })); await umumiyRad('geodezist', gd);
  });

  await qadam('geodezist: syomkadan hajm prorab tasdig\'i bilan faktga, cho\'kish kuzatuvi', async () => {
    const C = S.ishC.id; const prorab = kim('K', 'prorab'), kuz = kim('K', 'kuzatuvchi'); const fakt = async () => Number((await one('select fakt_hajm n from t2_qator_holat where qator_id = $1', [C])).n);
    const asbob = { asbob_nom: 'Leica TS16', asbob_raqam: '123', asbob_tekshiruv_sana: '2026-06-01', asbob_amal_gacha: '2027-06-01', bajardi_fio: 'Sinov Geodezist' };
    const m = { raqam: 'H-1', sana: '2026-12-10', joy: 'Asos, 1-qism', usul: 'qatlam', ...asbob, kiritma: { uzunlik: '10', eni: '1', nuqtalar: [{ z1: '100', z2: '100,19' }, { h_mm: '210' }] } }; const hy = (k, x = {}) => k.yoz('aosr_ijro_hajm_yoz_v1', { obyekt_id: o, malumot: { ...m, ...x }, operation_id: uuid() });
    /* Uch yozish amali faqat o'lchov qiladigan lavozimlarga: obyektga yozish huquqi bilan biriktirilgan bo'lsa ham boshqalar rad. */
    for (const r of ['laborant', 'yurist', 'ekspert', 'loyihachi', 'smetachi', 'mehnat_muhofaza']) {
      const x = kim('K', r); await boss.yoz('mindmap_masul', { obyekt_id: o, foydalanuvchi_id: x.id, ruxsat: 'write' }); taqiq(`${r}: syomka hajmi yozmaydi`, await hy(x));
      taqiq(`${r}: hajmni faktga taklif qilmaydi`, await x.yoz('aosr_ijro_hajm_holat_v1', { hajm_id: 1, hajm_amal: 'taklif', malumot: { qator_id: C, olchov: 'tokish' }, operation_id: uuid() }));
      taqiq(`${r}: cho'kish yozmaydi`, await x.yoz('aosr_ijro_chokish_yoz_v1', { obyekt_id: o, chokish_amal: 'markalar', malumot: { markalar: [{ nom: 'X1' }] }, operation_id: uuid() }));
    }
    taqiq('kuzatuvchi hajm yozmaydi', await hy(kuz)); radKod('otmetkasi yozilmagan nuqta: hajm chiqarilmaydi', await hy(gd, { kiritma: { ...m.kiritma, nuqtalar: [{ z1: '100' }] } }), 'HISOB_OTMETKA');
    const h = mumkin('geodezist qatlam hajmini yozadi', await hy(gd)); const f0 = await fakt(); teng('10 x 1 x 0,2 = 2 m3 (server hisobi)', Number(h.tokish ?? h.hisob?.tokish), 2);
    const t = (k, x = {}) => k.yoz('aosr_ijro_hajm_holat_v1', { hajm_id: h.id, hajm_amal: 'taklif', malumot: { qator_id: C, olchov: 'tokish' }, operation_id: uuid(), ...x });
    mumkin('hajmni smeta ishiga taklif qiladi', await t(gd)); teng('taklif faktni o\'zgartirmaydi', await fakt(), f0); const nav = (await prorab.jadval('t2_usta_fakt_qoralama', `kompaniya_id=eq.${K}&holat=eq.qoralama&qator_id=eq.${C}`)).j; const idlar = (nav.qatorlar ?? nav.data ?? []).map((x) => x.id); teng('prorab navbatida bitta taklif', idlar.length, 1);
    taqiq('geodezist o\'z taklifini tasdiqlay olmaydi', await gd.yoz('usta_fakt_qaror_v1', { idlar, qaror: 'tasdiqlangan' })); mumkin('prorab tasdiqlaydi', await prorab.yoz('usta_fakt_qaror_v1', { idlar, qaror: 'tasdiqlangan' })); teng('fakt 2 m3 ga oshdi', await fakt(), f0 + 2);
    const r = await gd.soro('aosr_ijro_geodezist_hajm_v1', { obyekt_id: o }); rost('geodezist o\'z hisobini narxsiz ko\'radi, holati tasdiqlangan', r.status === 200 && bor(r, 'tasdiqlangan') && !/"(?:narx|smeta_jami|jami|summa)"/.test(JSON.stringify(r.j)), r);
    const ch = (k, chokish_amal, malumot) => k.yoz('aosr_ijro_chokish_yoz_v1', { obyekt_id: o, chokish_amal, malumot, operation_id: uuid() }); taqiq('kuzatuvchi marka qo\'shmaydi', await ch(kuz, 'markalar', { markalar: [{ nom: 'M1' }] })); mumkin('marka loyihadagi chegarasi bilan', await ch(gd, 'markalar', { markalar: [{ nom: 'M1', chegara_mm: '10', chegara_manba: 'KJ-3' }] }));
    const mk = (await one(`select id::int id from t2_aosr_ijro_marka where nom = 'M1' and obyekt_id = $1`, [o])).id; const sikl = (sana, hh) => ch(gd, 'olchov', { sana, reper: 'Rp-1', ...asbob, olchovlar: [{ marka_id: mk, h: hh }] });
    mumkin('birinchi o\'lchov', await sikl('2026-12-01', '100')); teng('12 mm cho\'kdi, chegara 10: oshgan 1', mumkin('ikkinchi o\'lchov', await sikl('2026-12-10', '99,988')).oshgan, 1); teng('kompaniyada bitta ochiq ogohlantirish', (await one(`select count(*)::int n from t2_signal where kompaniya_id = $1 and signal_type = 'chokish_chegara' and state = 'open'`, [K])).n, 1);
  });
});
