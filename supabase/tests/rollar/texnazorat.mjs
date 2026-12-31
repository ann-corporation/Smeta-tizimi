// TEXNIK NAZORAT (T kompaniyasi: boss, inspektor, kuzatuvchi) va pudratchining ichki inspektori: АОСР ko'rigi, remark, qaytarish, qabul; tekshiruv
// (predpisaniya); ishni qabul qilish oynasi; buyurtmachi vakili sifatida texnik qaror. Hech qayerda pul ko'rinmaydi; F-2 ga vakolatsiz tegmaydi.
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const T = '/api/tomon';
const PUL = /"(narx|summa|ustamali|ustamasiz|qqs_bilan|shartnoma_summa|summa_bez_nds|jami_nds_bilan|qarz|jami)":\s*\d/;

await rolSinovi('texnazorat', async ({ S, kim, mumkin, taqiq, radKod, teng, rost, one, sql, rpc, qadam, otkazildi }) => {
  const men = kim('T', 'inspektor'), tBoss = kim('T', 'boss'), tKuz = kim('T', 'kuzatuvchi'), pto = kim('K', 'pto'), boss = kim('K', 'boss'), ichki = kim('K', 'inspektor'), begona = kim('X', 'pto');
  const ol = (k, bolim, q = {}) => k.ol(T, { bolim, ...q }); const al = S.aloqa.T, doira = { aloqa_id: al, obyekt_id: S.o };
  const yokiBaza = async (r, nom, args) => { rost(nom + ' shlyuz orqali', r.j?.ok === true, r); return r.j; };
  /** Fayl reestri yozuvi (R2 ga yuklash sinovda yo'q; uydirma nom va xesh). */
  const fayl = async (k, nom) => Number((await one(`insert into t2_document_registry(id, kompaniya_id, document_type, status, original_filename, mime_type, size_bytes, sha256, sha256_verified, canonical_storage_status, finalized_at)
    select coalesce(max(id), 0) + 1, $1, 'boshqa', 'active', $2, 'image/jpeg', 100, md5($2) || md5($2), true, 'stored', now() from t2_document_registry returning id`, [S[k].id, nom])).id);
  const akt = async (id) => one('select holat, versiya, tasdiq_taqdim_id::int t from t2_aosr where id = $1', [id]);
  const aosr = async (raqam, ish) => mumkin(`pudratchi PTO АОСР ${raqam} tuzadi`, await pto.yoz('aosr_yoz_v2', { obyekt_id: S.o, malumot: { raqam, ish_nomi: ish, boshlanish_sana: '2026-12-01', tugash_sana: '2026-12-05', materiallar: 'A500', loyiha_hujjati: 'КЖ-1' } })).id;
  const yubor = (k, id, b = {}) => k.yubor(T, { amal: 'taqdim_yarat', aloqa_id: al, resurs: 'aosr', manba_id: id, ...b }); const qaror = (k, id, b) => k.yubor(T, { amal: 'qaror', taqdim_id: id, ...b });

  // ── 1. АОСР: tuzish, ishga bog'lash (3 m3), foto, topshirish
  const A = await aosr('A-1', 'Armatura karkasi');
  mumkin("АОСР smeta ishiga bog'landi: 3 m3", await pto.yoz('aosr_bog_hajm_v1', { aosr_id: A, bog: [{ qator_id: S.ishA.id, hajm: 3 }] }));
  const kFoto = await fayl('K', 'karkas.jpg'); mumkin('АОСР ga foto biriktirildi', await pto.yubor(T, { amal: 'aosr_foto', aosr_id: A, document_ids: [kFoto] }));
  teng("yuborilmaguncha nazoratchi stoli bo'sh", mumkin('nazoratchi АОСР stoli', await ol(men, 'nazorat_aosr_stol')).qatorlar, []);
  taqiq("yuborilmagan АОСР nazoratchiga ko'rinmaydi", await ol(men, 'aosr_dalil', { aosr_id: A }));
  // pudratchi o'zi tasdiqlay olmaydi
  taqiq("pudratchi PTO АОСР ni o'zi «tasdiqlangan» qila olmaydi", await pto.yoz('aosr_yoz', { id: A, obyekt_id: S.o, holat: 'tasdiqlangan', ish_nomi: 'Armatura karkasi', kutilgan_versiya: (await akt(A)).versiya }));
  radKod("yangi yo'l bilan ham (aosr_yoz_v2)", await pto.yoz('aosr_yoz_v2', { id: A, obyekt_id: S.o, malumot: { holat: 'tasdiqlangan' }, kutilgan_versiya: (await akt(A)).versiya }), 'TASDIQ_BOSHQA_TOMON');
  radKod('tahrirda holat maydoni yopiq', await boss.yoz('aosr_tahrir_v1', { aosr_id: A, maydon: { holat: 'tasdiqlangan' }, dry_run: false }), 'MAYDON_NOMA_LUM'); teng('АОСР hali «yangi»', (await akt(A)).holat, 'yangi');
  const op = crypto.randomUUID(); const t1 = mumkin('АОСР nazoratchiga yuborildi', await yubor(pto, A, { operation_id: op })).id;
  const tk = await yubor(pto, A, { operation_id: op }); teng('takror operation_id: shu hujjat', [tk.j.id, tk.j.qayta, (await one('select count(*)::int n from t2_tomon_taqdim')).n], [t1, true, 1]);

  // ── 2. nazoratchi ko'rigi
  const uy = mumkin('nazoratchi bosh sahifasi', await ol(men, 'nazorat_uy')); teng('kutayotgan АОСР 1 ta, F-2 0 ta', [uy.jami?.aosr_kutayotgan, uy.jami?.f2_kutayotgan], [1, 0]);
  teng('stolda 1 ta АОСР', mumkin('stol', await ol(men, 'nazorat_aosr_stol')).qatorlar?.map((x) => [x.taqdim_id, x.holat, x.ochiq_remark]), [[t1, 'yuborilgan', 0]]);
  mumkin("stolni obyekt bo'yicha filtrlaydi", await ol(men, 'nazorat_aosr_stol', { obyekt_id: S.o }));
  const kr = mumkin("ko'rik oynasi", await ol(men, 'aosr_korik', { taqdim_id: t1 })); teng("ko'rikda ish (3 m3) va foto bor", [kr.ishlar?.map((x) => [x.qator_id, x.hajm]), kr.fotolar?.map((x) => x.document_id)], [[[S.ishA.id, 3]], [kFoto]]);
  const tf = mumkin('АОСР tafsiloti', await ol(men, 'taqdim', { taqdim_id: t1 })); teng('akt mazmuni va butunlik', [tf.taqdim?.snapshot?.raqam, tf.taqdim?.snapshot?.ish_nomi, tf.butunlik_ok], ['A-1', 'Armatura karkasi', true]);
  const ob = mumkin("nazoratchi obyektlari", await ol(men, 'obyektlar')).natija; teng('bitta obyekt, shartnoma va F-2 siz', ob?.map((x) => [x.obyekt_id, x.shartnoma, x.f2]), [[S.o, null, null]]);
  for (const b of ['obyektlar', 'bugun', 'nazorat_uy', 'taqdimlar', 'nazorat_aosr_stol']) { const x = await ol(tBoss, b); rost(`${b}: nazorat rahbariga ham pul yo'q`, x.j.ok && !PUL.test(JSON.stringify(x.j)), x.j); }

  // ── 3. kim qaror chiqara olmaydi
  for (const [n, k] of [['pudratchi PTO', pto], ['pudratchi boss i', boss], ['pudratchi ichki inspektori', ichki], ['nazorat kuzatuvchisi', tKuz], ['buyurtmachi (АОСР unga yuborilmagan)', kim('B', 'buyurtmachi')], ['begona', begona]]) taqiq(n + ' АОСР ni qabul qila olmaydi', await qaror(k, t1, { qaror: 'qabul' }));
  teng("raddan keyin akt o'zgarmadi", (await akt(A)).holat, 'yangi');

  // ── 4. remark -> tuzatish -> qayta yuborish -> yopish -> qabul
  const rm = { amal: 'aosr_remark', taqdim_id: t1, sarlavha: 'Himoya qatlami 25 mm emas', matn: 'O‘q 1-3', muhimlik: 'yuqori', muddat: '2027-01-10' };
  taqiq('kuzatuvchi remark yoza olmaydi', await tKuz.yubor(T, rm)); taqiq('begona remark yoza olmaydi', await begona.yubor(T, rm));
  const op2 = crypto.randomUUID(); const R = mumkin('nazoratchi remark yozadi', await men.yubor(T, { ...rm, operation_id: op2 })); teng('remark aktni tuzatishga qaytaradi', R.taqdim_holat, 'tuzatish');
  await men.yubor(T, { ...rm, operation_id: op2 }); teng('takror remark ikkinchi yozuv qilmaydi', (await one('select count(*)::int n from t2_tomon_murojaat')).n, 1);
  teng("pudratchi remarkni ko'radi", mumkin('pudratchi: akt remarklari', await ol(pto, 'aosr_remarklar', { aosr_id: A })).remarklar?.map((x) => [x.id, x.holat, x.menga]), [[R.id, 'ochiq', true]]);
  radKod('qaytarilgan hujjat endi qabul qilinmaydi', await qaror(men, t1, { qaror: 'qabul' }), 'HOLAT');
  mumkin('pudratchi foto bilan javob beradi', await pto.yubor(T, { amal: 'murojaat_javob', murojaat_id: R.id, matn: 'Tuzatildi', document_ids: [kFoto] }));
  taqiq("pudratchi remarkni o'zi yopa olmaydi", await pto.yubor(T, { amal: 'murojaat_qaror', murojaat_id: R.id, qaror: 'yopish' }));
  const t2 = mumkin('pudratchi aktni qayta yuboradi', await pto.yubor(T, { amal: 'aosr_qayta_yubor', aosr_id: A, izoh: 'Tuzatildi' })).id;
  radKod('remark yopilmaguncha qabul yo\'q', await qaror(men, t2, { qaror: 'qabul' }), 'AOSR_REMARK_OCHIQ'); teng('akt «yangi» qoldi', (await akt(A)).holat, 'yangi');
  mumkin('nazoratchi remarkni yopadi', await men.yubor(T, { amal: 'murojaat_qaror', murojaat_id: R.id, qaror: 'yopish', izoh: 'Joyida ko‘rildi' }));
  mumkin('nazoratchi АОСР ni qabul qiladi', await qaror(men, t2, { qaror: 'qabul' })); teng('pudratchida akt «tasdiqlangan», shu qaror bilan', [(await akt(A)).holat, (await akt(A)).t], ['tasdiqlangan', t2]);
  radKod('qabul qilingan akt qayta hal qilinmaydi', await qaror(men, t2, { qaror: 'rad', izoh: 'fikr o‘zgardi' }), 'HOLAT');
  // qabul qilingan akt muzlagan: tahrir yo'li to'sadi, asosiy forma (aosr_yoz_v2) ham to'sishi shart
  radKod("tasdiqlangan akt tahrirlanmaydi (aosr_tahrir)", await pto.yoz('aosr_tahrir_v1', { aosr_id: A, maydon: { materiallar: 'A240' }, dry_run: false }), 'TASDIQLANGAN'); radKod("bog'langan hajm ham o'zgarmaydi", await pto.yoz('aosr_bog_hajm_v1', { aosr_id: A, bog: [{ qator_id: S.ishA.id, hajm: 10 }] }), 'TASDIQLANGAN');
  await pto.yoz('aosr_yoz_v2', { id: A, obyekt_id: S.o, malumot: { materiallar: 'A240' }, kutilgan_versiya: (await akt(A)).versiya }); await pto.yoz('aosr_yoz', { id: A, obyekt_id: S.o, ish_nomi: 'Boshqa ish', kutilgan_versiya: (await akt(A)).versiya });
  const am = await one('select ish_nomi, materiallar, holat from t2_aosr where id = $1', [A]); teng("qabul qilingan akt matni saqlandi: material (aosr_yoz_v2)", am.materiallar, 'A500'); teng('qabul qilingan akt matni saqlandi: ish nomi (aosr_yoz)', am.ish_nomi, 'Armatura karkasi');
  const eskiYol = async (b) => pto.yoz('aosr_yoz', { id: A, obyekt_id: S.o, ...b, kutilgan_versiya: (await akt(A)).versiya }), nusxa = () => one('select pdf_url, izoh from t2_aosr where id = $1', [A]);
  mumkin('imzolangan nusxa birinchi marta biriktiriladi', await eskiYol({ pdf_url: 'imzolangan.pdf' })); radKod('biriktirilgan nusxa almashtirilmaydi', await eskiYol({ pdf_url: 'boshqa.pdf' }), 'TASDIQLANGAN');
  radKod('nusxa bilan birga izoh ham almashtirilmaydi', await eskiYol({ pdf_url: 'imzolangan.pdf', izoh: 'keyin yozilgan izoh' }), 'TASDIQLANGAN'); teng('nusxa va izoh joyida', await nusxa(), { pdf_url: 'imzolangan.pdf', izoh: null });
  teng("nazoratchi tomonda butunlik belgisi", (await ol(men, 'taqdim', { taqdim_id: t2 })).j.butunlik_ok, true);

  // ── 5. tekshiruv (sayt tashrifi) -> predpisaniya
  const foto = await fayl('T', 'defekt.jpg'); const bandlar = [{ kod: 'qolip', nom: 'Qolip holati', natija: 'mos' }, { kod: 'himoya', nom: 'Himoya qatlami', natija: 'mos_emas', izoh: '15 mm, kerak 25 mm', muhimlik: 'yuqori', document_ids: [foto] }];
  const op3 = crypto.randomUUID(), tek = { amal: 'tekshiruv_yoz', ...doira, ish_turi: 'beton', joy: 'O‘q 1-3', bandlar, yakunla: true, muddat_kun: 5, operation_id: op3 };
  const tb = { p_actor_id: men.id, p_kompaniya_id: men.kid, p_operation_id: op3, p_id: null, p_aloqa_id: al, p_obyekt_id: S.o, p_sana: null, p_ish_turi: 'beton', p_joy: 'O‘q 1-3', p_bandlar: bandlar, p_izoh: null, p_yakunla: true, p_muddat_kun: 5 };
  const tr = await men.yubor(T, tek); mumkin('nazoratchi tekshiruvni yozadi va yakunlaydi', tr);
  const tj = await yokiBaza(tr, 't2_nazorat_tekshiruv_yoz_v1', tb); teng('nomuvofiq band -> 1 ta predpisaniya (baza)', [tj.natija, tj.predpisaniyalar?.length], ['mos_emas', 1]);
  await rpc('t2_nazorat_tekshiruv_yoz_v1', tb); teng('takror tekshiruv yozilmaydi (baza)', [(await one('select count(*)::int n from t2_tekshiruv')).n, (await one(`select count(*)::int n from t2_tomon_murojaat where turi = 'predpisaniya'`)).n], [1, 1]);
  const begonaTek = await rpc('t2_nazorat_tekshiruv_yoz_v1', { ...tb, p_operation_id: crypto.randomUUID(), p_bandlar: [{ ...bandlar[1], document_ids: [kFoto] }] }).catch((e) => ({ ok: false, code: e.message })); rost('begona kompaniya fotosi dalil bo\'lmaydi (baza)', begonaTek.ok === false && /FOTO|BEGONA/.test(begonaTek.code), begonaTek);
  const js = mumkin('tekshiruvlar jurnali', await ol(men, 'tekshiruvlar')).natija; teng('jurnalda 1 ta', js?.map((x) => [x.id, x.natija, x.predpisaniya_soni]), [[tj.id, 'mos_emas', 1]]);
  mumkin("obyekt bo'yicha tekshiruvlar", await ol(men, 'tekshiruvlar', { obyekt_id: S.o }));
  taqiq('tekshiruv tafsiloti begonaga yopiq', await ol(begona, 'tekshiruv', { tekshiruv_id: tj.id })); taqiq('kuzatuvchi tekshiruv yozolmaydi', await tKuz.yubor(T, { ...tek, operation_id: crypto.randomUUID() }));
  const pid = tj.predpisaniyalar[0]; rost("pudratchi predpisaniyani ko'radi", mumkin("pudratchi: kelgan ko'rsatmalar", await ol(pto, 'murojaatlar', { yonalish: 'menga' })).natija?.some((x) => x.id === pid && x.holat === 'ochiq' && x.turi === 'predpisaniya'));
  radKod('predpisaniyaga fotosiz javob o\'tmaydi', await pto.yubor(T, { amal: 'murojaat_javob', murojaat_id: pid, matn: 'Tuzatildi' }), /DALIL|FOTO/);
  mumkin('pudratchi foto bilan bajaradi', await pto.yubor(T, { amal: 'murojaat_javob', murojaat_id: pid, matn: 'Qalinlik 25 mm', document_ids: [kFoto] })); mumkin('nazoratchi qayta ochadi (2-raund)', await men.yubor(T, { amal: 'murojaat_qaror', murojaat_id: pid, qaror: 'qayta_ochish', izoh: 'Foto noaniq' }));
  mumkin('pudratchi yangi foto beradi', await pto.yubor(T, { amal: 'murojaat_javob', murojaat_id: pid, matn: 'Yangi foto', document_ids: [await fayl('K', 'yangi.jpg')] })); mumkin('nazoratchi yopadi', await men.yubor(T, { amal: 'murojaat_qaror', murojaat_id: pid, qaror: 'yopish' }));
  teng('ochiq predpisaniya qolmadi', (await ol(men, 'nazorat_uy')).j.jami?.pred_ochiq, 0);

  // ── 6. ishni qabul qilish oynasi (20270302210000)
  if (!(await one(`select to_regproc('public.t2_nazorat_qabul_v1') is not null b`)).b) otkazildi('ish qabuli oynasi', 'migratsiya 20270302210000 bu bazada hali qo\'llanmagan (prod rejimi)');
  else {
    const nq = await ol(men, 'nazorat_qabul', doira); mumkin('ish qabuli oynasi ochiladi', nq);
    const h = await yokiBaza(nq, 't2_nazorat_qabul_v1', { p_actor_id: men.id, p_kompaniya_id: men.kid, p_aloqa_id: al, p_obyekt_id: S.o, p_limit: 200, p_offset: 0 });
    teng('oyna (baza): 3 ish; A da qabul qilingan АОСР va foto; hajmlar ochilmagan -> NULL', [h.qatorlar?.length, h.qatorlar?.[0].aosr_hujjat.map((x) => x.holat).sort(), h.qatorlar?.[0].foto.includes(kFoto), h.qatorlar?.[0].joriy_hajm, h.ruxsat?.f2], [3, ['qabul', 'tuzatish'], true, null, false]);
    rost("qabul oynasida pul yo'q", !/narx|summa/i.test(JSON.stringify(h.qatorlar)), h.qatorlar);
    const hb = await rpc('t2_nazorat_qabul_v1', { p_actor_id: begona.id, p_kompaniya_id: begona.kid, p_aloqa_id: al, p_obyekt_id: S.o, p_limit: 200, p_offset: 0 }); teng('begona kompaniyaga oyna yopiq (baza)', hb.code, 'TOPILMADI');
  }

  // ── 7. F-2: vakolatsiz tegmaydi; buyurtmachi vakili bo'lsa faqat texnik qaror
  const f2 = mumkin('F-2 buyurtmachiga yuborildi', await pto.yubor(T, { amal: 'taqdim_yarat', aloqa_id: S.aloqa.B, resurs: 'f2', manba_id: S.f2 })).id;
  taqiq("nazoratchi buyurtmachiga ketgan F-2 ni ko'ra olmaydi", await ol(men, 'taqdim', { taqdim_id: f2 })); taqiq('F-2 tekshiruv xulosasi ham yopiq', await ol(men, 'f2_tekshiruv', { taqdim_id: f2 }));
  taqiq('vakolatsiz F-2 qarori rad', await qaror(men, f2, { qaror: 'qabul' })); taqiq('vakolatsiz texnik qaror rad', await men.yubor(T, { amal: 'nazorat_qaror', taqdim_id: f2, qaror: 'qabul' }));
  await qadam('buyurtmachi vakili', async () => {
    const bb = kim('B', 'boss'), bm = kim('B', 'buyurtmachi'); const a2 = mumkin('buyurtmachi nazorat tashkilotini taklif qiladi', await bb.yubor(T, { amal: 'taklif', qabul_kompaniya_id: S.T.id, qabul_inn: S.T.inn, taklif_rol: 'zakazchik', qabul_rol: 'texnadzor' })).id;
    mumkin('nazorat tashkiloti qabul qiladi', await tBoss.yubor(T, { amal: 'javob', aloqa_id: a2, qaror: 'qabul' })); const op4 = crypto.randomUUID();
    const vb = await bb.yubor(T, { amal: 'vakolat_ber', aloqa_id: a2, obyekt_id: S.o, resurslar: ['f2'], amallar: ['korish', 'texnik_qaror'], operation_id: op4 }); mumkin('buyurtmachi F-2 bo\'yicha texnik vakolat beradi', vb, { nuqson: 'R-VAKOLAT-1 vakolat_ber darvozada ataylab yopiq: RPC beruvchi buyurtmachi ekanini tekshirmaydi (tashqi tomonlar ishi tuzatgach ochiladi)' });
    const vk = vb.j?.ok ? vb.j : await rpc('t2_tomon_vakolat_ber_v1', { p_actor_id: bb.id, p_kompaniya_id: bb.kid, p_aloqa_id: a2, p_obyekt_id: S.o, p_resurslar: ['f2'], p_amallar: ['korish', 'texnik_qaror'], p_operation_id: op4 }); rost('vakolat yozildi', vk.ok, vk);
    radKod('texnik qarorsiz buyurtmachi F-2 ni qabul qila olmaydi', await qaror(bm, f2, { qaror: 'qabul' }), 'TEXNIK_QAROR_KERAK');
    radKod('vakil yakuniy qaror chiqara olmaydi', await qaror(men, f2, { qaror: 'qabul' }), 'FAQAT_TEXNIK'); taqiq('nazorat kuzatuvchisi texnik qaror chiqara olmaydi', await tKuz.yubor(T, { amal: 'nazorat_qaror', taqdim_id: f2, qaror: 'qabul' }));
    const ko = mumkin("vakil F-2 hajmlarini ko'radi", await ol(men, 'taqdim', { taqdim_id: f2 })); teng('ish hajmlari 6 va 12, resurslari bilan 7 qator', [ko.qatorlar?.length, [6, 12].every((h) => ko.qatorlar?.some((x) => Number(x.joriy_hajm ?? x.hajm) === h))], [7, true]); rost("vakilga F-2 summasi ko'rinmaydi", !PUL.test(JSON.stringify(ko)) && ko.mijoz_jami == null, ko);
    mumkin('vakil texnik qaror: qabul', await men.yubor(T, { amal: 'nazorat_qaror', taqdim_id: f2, qaror: 'qabul' })); mumkin('endi buyurtmachi yakuniy qabul qiladi', await qaror(bm, f2, { qaror: 'qabul' }));
  });

  // ── 8. pudratchining ichki nazorati (K inspektori)
  await qadam('ichki nazorat', async () => {
    taqiq("ichki nazoratni majburiy qilishni PTO yoqolmaydi", await pto.yubor(T, { amal: 'nazorat_sozlama_saqla', ichki_majburiy: true })); mumkin('rahbar ichki nazoratni majburiy qiladi', await boss.yubor(T, { amal: 'nazorat_sozlama_saqla', ichki_majburiy: true }));
    const I = await aosr('A-2', 'Beton quyish'); radKod('ichki nazoratsiz tashqariga yuborilmaydi', await yubor(pto, I), 'ICHKI_NAZORAT_KERAK'); mumkin("PTO ichki ko'rik so'raydi", await pto.yubor(T, { amal: 'ichki_sorov', resurs: 'aosr', manba_id: I }));
    teng('ichki inspektor navbatida 1 ta', mumkin('ichki navbat', await ol(ichki, 'ichki_navbat')).natija?.map((x) => [x.resurs, x.manba_id]), [['aosr', I]]);
    const iq = (k, b) => k.yubor(T, { amal: 'ichki_qaror', resurs: 'aosr', manba_id: I, ...b });
    taqiq("PTO o'z aktini ichki qabul qila olmaydi", await iq(pto, { qaror: 'qabul' })); taqiq('tashqi nazoratchi pudratchi ichki qarorini chiqara olmaydi', await iq(men, { qaror: 'qabul', kompaniya_id: S.K.id })); radKod('begona hujjatga ichki qaror yo\'q', await iq(men, { qaror: 'qabul' }), 'HUJJAT_YOQ');
    radKod('izohsiz tuzatish yo\'q', await iq(ichki, { qaror: 'tuzatish' }), 'IZOH_KERAK'); mumkin('ichki inspektor tuzatishga qaytaradi', await iq(ichki, { qaror: 'tuzatish', izoh: 'Sana xato' })); radKod('tuzatishdan keyin ham yuborilmaydi', await yubor(pto, I), 'ICHKI_NAZORAT_KERAK');
    mumkin('ichki inspektor qabul qiladi', await iq(ichki, { qaror: 'qabul' })); mumkin('endi tashqi nazoratga ketadi', await yubor(pto, I));
    const pul = await ichki.jadval('t2_qator', `obyekt_id=eq.${S.o}`); taqiq('ichki inspektorga smeta narxi yopiq', pul); taqiq('ichki inspektorga obyekt moliyasi yopiq', await ichki.ol('/api/object-financials', { obyektlar: S.o }));
  });

  // ── 9. begona va pul: jadval, moliya, ombor, K nomidan
  taqiq('pudratchi smetasi yopiq', await men.jadval('t2_qator', `obyekt_id=eq.${S.o}`)); teng("filtrni aylantirib ham kelmaydi", (await tBoss.jadval('t2_qator', `obyekt_id=in.(${S.o})`)).j.qatorlar ?? [], []); taqiq('obyekt moliyasi yopiq', await tBoss.ol('/api/object-financials', { obyektlar: S.o }));
  taqiq('pudratchi ombori yopiq', await tBoss.soro('ombor_qoldiq', { kompaniya_id: S.K.id, sklad_id: S.sklad })); taqiq('pudratchi nomidan АОСР yoza olmaydi', await men.yoz('aosr_yoz_v2', { kompaniya_id: S.K.id, obyekt_id: S.o, malumot: { raqam: 'X', ish_nomi: 'X' } }));
  taqiq("buyurtmachi aloqasi yopiq", await ol(men, 'aloqa', { aloqa_id: S.aloqa.B })); teng("to'lovlar ro'yxati bo'sh", (await ol(men, 'tolovlar')).j.natija ?? [], []);
  teng('pudratchi aktlari soni: 2', (await sql('select id from t2_aosr')).length, 2);
});
