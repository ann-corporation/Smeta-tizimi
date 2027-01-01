// LABORATORIYA (L kompaniyasi: boss, laborant) va pudratchi (K): sinov so'rovi -> protokol -> «mos emas» АОСР ni to'sadi -> qayta sinov -> qabul.
// Laborant pul, smeta va boshqa kompaniya namunalarini ko'rmaydi.
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const L = '/api/laboratoriya', T = '/api/tomon';
const LABORANT = { nuqson: "R-LABORATORIYA-2 «laborant» roli natija/namuna yoza olmaydi (_t2_lab_rol_ok da yoq), ekranda tugma bor" };

await rolSinovi('laboratoriya', async ({ S, kim, mumkin, taqiq, radKod, teng, rost, one, sql, rpc, qadam }) => {
  const men = kim('L', 'laborant'), lBoss = kim('L', 'boss'), pto = kim('K', 'pto'), boss = kim('K', 'boss'), ins = kim('T', 'inspektor'), begona = kim('X', 'pto'); const al = S.aloqa.L;
  const ol = (k, bolim, q = {}) => k.ol(L, { bolim, ...q }); const okmi = (r) => r.status === 200 && r.j?.ok !== false;
  const yokiBaza = async (r, nom, args) => { rost(nom + ' shlyuz orqali', okmi(r), r); return r.j; };
  const fayl = async (k, nom) => Number((await one(`insert into t2_document_registry(id, kompaniya_id, document_type, status, original_filename, mime_type, size_bytes, sha256, sha256_verified, canonical_storage_status, finalized_at)
    select coalesce(max(id), 0) + 1, $1, 'lab_protokol', 'active', $2, 'application/pdf', 100, md5($2) || md5($2), true, 'stored', now() from t2_document_registry returning id`, [S[k].id, nom])).id);
  const sorovH = (id) => one('select natija, versiya, aosr_id::int a from t2_lab_sinov_sorov where murojaat_id = $1', [id]);

  // ── 1. pudratchi so'rovi
  const A = mumkin('pudratchi PTO АОСР tuzadi', await pto.yoz('aosr_yoz_v2', { obyekt_id: S.o, malumot: { raqam: 'A-1', ish_nomi: 'Beton poydevor', boshlanish_sana: '2026-12-01', tugash_sana: '2026-12-05' } })).id;
  const kub = mumkin("sinov turlari katalogi", await ol(men, 'turlar')).natija?.find((x) => x.kalit === 'beton_kub'); teng("beton kub: majburiy maydonlar", kub?.maydonlar.filter((x) => x.majburiy).map((x) => x.kalit), ['marka_sinf', 'yosh_kun', 'olchangan_mpa', 'talab_mpa']);
  const sr = { amal: 'sorov_yarat', aloqa_id: al, sinov_turi: 'beton_kub', obyekt_id: S.o, aosr_id: A, qator_id: S.ishA.id, konstruksiya: 'Poydevor P-1', joy: 'O‘q 1-3', namuna_soni: 3, muddat: '2027-01-05' };
  for (const r of ['kuzatuvchi', 'omborchi', 'bugalter']) taqiq(`pudratchi ${r} so'rov yubora olmaydi`, await kim('K', r).yubor(L, sr));
  taqiq('laboratoriya pudratchi nomidan so\'rov ocholmaydi', await lBoss.yubor(L, { ...sr, kompaniya_id: S.K.id })); taqiq("begona kompaniya shu aloqadan so'rov ocholmaydi", await begona.yubor(L, { ...sr, obyekt_id: undefined, qator_id: undefined })); radKod("texnazorat aloqasiga sinov so'rovi ketmaydi", await pto.yubor(L, { ...sr, aloqa_id: S.aloqa.T }), 'LAB_EMAS');
  teng('raddan keyin so\'rov yo\'q', (await one('select count(*)::int n from t2_lab_sinov_sorov')).n, 0);
  const op = crypto.randomUUID(); const s1 = mumkin('PTO sinov so\'rovini yuboradi', await pto.yubor(L, { ...sr, operation_id: op })).id;
  const tk = await pto.yubor(L, { ...sr, operation_id: op }); teng('takror operation_id: bitta so\'rov', [tk.j.id, tk.j.qayta, (await one('select count(*)::int n from t2_lab_sinov_sorov')).n], [s1, true, 1]);

  // ── 2. laborant nimani ko'radi
  const rx = mumkin("laborant kelgan so'rovlarni ko'radi", await ol(men, 'royxat', { yonalish: 'kelgan' })).natija; teng("so'rov: turi, joy, muddat, natija kutilmoqda", rx?.map((x) => [x.id, x.sinov_turi, x.konstruksiya, x.muddat, x.natija]), [[s1, 'beton_kub', 'Poydevor P-1', '2027-01-05', 'kutilmoqda']]);
  const tf = mumkin("so'rov tafsiloti", await ol(men, 'tafsilot', { murojaat_id: s1 })); teng('namuna 3 ta, men laboratoriyaman', [tf.sorov?.namuna_soni, tf.sorov?.men_laboratoriyaman, tf.sorov?.beruvchi_nom], [3, true, S.K.nom]);
  teng('laboratoriya stoli: 1 ta kutilmoqda', mumkin('stol', await ol(men, 'stol', { filtr: 'hammasi' })).jami?.kutilmoqda, 1); mumkin("stolni obyekt bo'yicha filtrlash", await ol(men, 'stol', { filtr: 'hammasi', obyekt_id: S.o }));
  for (const [n, k] of [['begona pudratchi', begona], ['begona texnazorat', ins], ['buyurtmachi', kim('B', 'boss')]]) { taqiq(`${n} so'rov tafsilotini ocholmaydi`, await ol(k, 'tafsilot', { murojaat_id: s1 })); }
  teng("begonaning ro'yxatlari bo'sh", [(await ol(begona, 'royxat', { yonalish: 'kelgan' })).j.natija, (await ol(begona, 'natija_royxat')).j.natija], [[], []]);
  const uz = (id, k = pto) => k.yubor(T, { amal: 'taqdim_yarat', aloqa_id: S.aloqa.T, resurs: 'aosr', manba_id: id });
  radKod('natija kelmaguncha АОСР nazoratga yuborilmaydi', await uz(A), 'LAB_SINOV_KUTILMOQDA');

  // ── 3. «mos emas» natija
  const f1 = await fayl('L', 'protokol-1.pdf'), fk = await fayl('K', 'begona.pdf'); const v1 = (await sorovH(s1)).versiya;
  const nt = { amal: 'natija', murojaat_id: s1, versiya: v1, natija: 'mos_emas', protokol_raqam: 'P-1', protokol_sana: '2026-12-20', maydon: { marka_sinf: 'B22.5', yosh_kun: 28, olchangan_mpa: 12.5, talab_mpa: 20 }, xulosa: 'Mustahkamlik yetarli emas', document_ids: [f1], summa: 500000 };
  taqiq("pudratchi o'z sinoviga natija yoza olmaydi", await pto.yubor(L, nt)); taqiq('pudratchi rahbari ham', await boss.yubor(L, nt)); taqiq('texnazorat natija yoza olmaydi', await ins.yubor(L, nt)); taqiq('begona natija yoza olmaydi', await begona.yubor(L, nt));
  taqiq('begona kompaniya fayli protokol bo\'lmaydi', await lBoss.yubor(L, { ...nt, document_ids: [fk] })); radKod('faylsiz natija yo\'q', await lBoss.yubor(L, { ...nt, document_ids: [] }), /FAYL/); radKod('«mos emas» xulosasiz yo\'q', await lBoss.yubor(L, { ...nt, xulosa: '' }), 'XULOSA_KERAK');
  radKod('majburiy maydonsiz yo\'q', await lBoss.yubor(L, { ...nt, maydon: { marka_sinf: 'B22.5' } }), 'MAYDON'); radKod('12,5 MPa < 20 MPa ni «mos» deb bo\'lmaydi', await lBoss.yubor(L, { ...nt, natija: 'mos' }), 'LAB_NATIJA_ZID');
  teng('raddan keyin natija hali kutilmoqda, versiya o\'zgarmadi', await sorovH(s1), { natija: 'kutilmoqda', versiya: v1, a: A });
  const nr = await men.yubor(L, nt); mumkin('laborant «mos emas» natijasini yozadi', nr, LABORANT);
  const n1 = okmi(nr) ? nr.j : mumkin("laboratoriya rahbari «mos emas» natijasini yozadi", await lBoss.yubor(L, nt)); rost('natija bilan predpisaniya ochildi', n1.predpisaniya_id > 0, n1);
  radKod('takror yuborish ikkinchi yozuv qilmaydi (versiya)', await lBoss.yubor(L, nt), 'VERSIYA'); teng('protokol bitta', (await one('select count(*)::int n from t2_lab_protokol')).n, 1);

  // ── 4. pudratchi va nazoratchi ko'rinishi; АОСР to'silgan
  const kt = mumkin("pudratchi natijani ko'radi", await ol(pto, 'tafsilot', { murojaat_id: s1 })).sorov; teng('protokol P-1, mos emas, 12,5 / 20 MPa', [kt?.protokol_raqam, kt?.natija, kt?.natija_maydon?.olchangan_mpa, kt?.natija_maydon?.talab_mpa], ['P-1', 'mos_emas', 12.5, 20]);
  teng("akt bo'yicha sinov holati: bloklangan", mumkin('АОСР sinov natijalari', await ol(pto, 'aosr_lab', { aosr_id: A })).bloklangan, true); radKod('«mos emas» turganda АОСР yuborilmaydi', await uz(A), 'LAB_MOS_EMAS');
  const tn = mumkin("texnazorat natijani o'qiydi (lab_natija ruxsati)", await ol(ins, 'natija_royxat')).natija; teng('texnazoratda P-1 mos emas', tn?.map((x) => [x.protokol_raqam, x.natija]), [['P-1', 'mos_emas']]);
  const td = mumkin('texnazorat: natija tafsiloti', await ol(ins, 'natija_tafsilot', { murojaat_id: s1 })); rost("sinov narxi (500 000) texnazorat va buyurtmachiga ko'rinmaydi", !/500000|"summa"|invoys/.test(JSON.stringify([tn, td, (await ol(kim('B', 'buyurtmachi'), 'natija_royxat')).j])), td);
  mumkin("texnazorat natijalarni obyekt bo'yicha filtrlaydi", await ol(ins, 'natija_royxat', { obyekt_id: S.o })); taqiq('laboratoriya АОСР kartasini ocholmaydi (unga berilmagan)', await ol(lBoss, 'aosr_lab', { aosr_id: A }));

  // ── 5. qayta sinov: avval noma'lum (o'tmaydi), keyin mos
  radKod("«mos» so'rovdan qayta sinov ochilmaydi / begona asl", await begona.yubor(L, { amal: 'sorov_yarat', aloqa_id: al, asl_sorov_id: s1 }), /TOPILMADI|ASL_YOQ/);
  const s2 = mumkin('pudratchi qayta sinov so\'raydi', await pto.yubor(L, { amal: 'sorov_yarat', aloqa_id: al, asl_sorov_id: s1, namuna_soni: 3 })).id; teng("qayta sinov o'sha aktga bog'landi", (await sorovH(s2)).a, A);
  const n2 = { ...nt, murojaat_id: s2, versiya: (await sorovH(s2)).versiya, protokol_raqam: 'P-2', document_ids: [await fayl('L', 'protokol-2.pdf')], summa: null };
  mumkin("natija «noma'lum»", await lBoss.yubor(L, { ...n2, natija: 'nomalum', xulosa: 'Namuna shikastlangan' })); radKod("«noma'lum» mos emas kabi to'sadi", await uz(A), 'LAB_MOS_EMAS');
  const s3 = mumkin('yana qayta sinov', await pto.yubor(L, { amal: 'sorov_yarat', aloqa_id: al, asl_sorov_id: s2 })).id;
  mumkin('uchinchi sinov mos: 26 MPa >= 20', await lBoss.yubor(L, { ...n2, murojaat_id: s3, versiya: (await sorovH(s3)).versiya, natija: 'mos', protokol_raqam: 'P-3', xulosa: 'Mos', document_ids: [await fayl('L', 'protokol-3.pdf')], maydon: { marka_sinf: 'B22.5', yosh_kun: 28, olchangan_mpa: 26, talab_mpa: 20 } }));
  teng("endi akt to'silmagan", mumkin('АОСР sinov holati', await ol(pto, 'aosr_lab', { aosr_id: A })).bloklangan, false); radKod('mos natijadan qayta sinov ochilmaydi', await pto.yubor(L, { amal: 'sorov_yarat', aloqa_id: al, asl_sorov_id: s3 }), 'ASL_YOQ');
  const t1 = mumkin('АОСР nazoratga yuborildi', await uz(A)).id;
  // «mos emas» protokoldan nazoratchiga tushgan qoralama predpisaniyalar: nazoratchi ko'rib chiqadi (tasdiqlaydi yoki bekor qiladi), keyin qabul
  radKod("nazoratchi qoralama predpisaniyani hal qilmaguncha qabul yo'q", await ins.yubor(T, { amal: 'qaror', taqdim_id: t1, qaror: 'qabul' }), 'AOSR_REMARK_OCHIQ');
  const qr = mumkin("nazoratchi qoralamalarni ko'radi", await ins.ol(T, { bolim: 'aosr_remarklar', aosr_id: A })).remarklar?.filter((x) => x.holat === 'qoralama') ?? []; rost('qoralama bor', qr.length > 0, qr);
  for (const x of qr) mumkin(`nazoratchi qoralamani bekor qiladi (${x.id})`, await ins.yubor(T, { amal: 'murojaat_bekor', murojaat_id: x.id, sabab: 'Qayta sinov mos' }));
  mumkin('nazoratchi АОСР ni qabul qiladi', await ins.yubor(T, { amal: 'qaror', taqdim_id: t1, qaror: 'qabul' })); teng('АОСР tasdiqlandi', (await one('select holat from t2_aosr where id = $1', [A])).holat, 'tasdiqlangan');

  // ── 6. laboratoriyaning o'z ishi: namuna jurnali, pudratchi taklifi bo'yicha protokol yuklash
  const nm = { amal: 'namuna_yoz', obyekt_nom: 'Shahar obyekti', konstruksiya: 'Plita', klass: 'B25', quyish_sana: '2026-12-10', kub_soni: 6 };
  mumkin('laborant namuna seriyasini yozadi', await men.yubor(L, nm), LABORANT); const nid = mumkin('rahbar namuna yozadi', await lBoss.yubor(L, nm)).id; teng("namuna jurnalda", mumkin('ish oynasi', await ol(men, 'ish')).namunalar?.some((x) => x.id === nid && x.kub_soni === 6), true);
  taqiq('boshqa kompaniya laboratoriya namunasini bekor qilolmaydi', await kim('T', 'boss').yubor(L, { amal: 'namuna_amal', namuna_id: nid, namuna_amal: 'bekor' })); teng('begonada namuna ko\'rinmaydi', (await ol(begona, 'ish')).j.namunalar, []);
  teng("taklifsiz obyektlar ro'yxati bo'sh", mumkin('taklif etilgan obyektlar', await ol(men, 'obyektlar')).obyektlar, []);
  await qadam('protokol yuklash', async () => {
    mumkin('pudratchi shu obyektga protokol yuklash ruxsatini beradi', await boss.yubor(T, { amal: 'grant_saqla', aloqa_id: al, grantlar: [{ resurs: 'lab_protokol', amallar: ['taqdim'], obyekt_id: S.o }] }));
    const ob = mumkin("laborant obyektni ko'radi", await ol(men, 'obyektlar')).obyektlar; teng('bitta obyekt, akt nomi bilan, pulsiz', [ob?.map((x) => x.obyekt_id), ob?.[0].aosrlar.map((x) => x.raqam)], [[S.o], ['A-1']]);
    const bf = mumkin('namunasi olinmagan beton kunlari', await ol(men, 'beton_fakt')).natija; rost("ro'yxatda hajm va pul yo'q", Array.isArray(bf) && bf.every((x) => !('hajm' in x) && !('summa' in x)), bf);
    const d = await fayl('L', 'protokol-9.pdf'), op2 = crypto.randomUUID(); const py = { amal: 'protokol_yukla', aloqa_id: al, obyekt_id: S.o, sinov_turi: 'boshqa', namuna: 'Kub 1', natija: 'mos', protokol_raqam: 'P-9', protokol_sana: '2026-12-21', maydon: { tavsif: 'Zichlik' }, document_ids: [d], operation_id: op2 };
    const pr = await lBoss.yubor(L, py); mumkin("laboratoriya protokolni o'zi yuklaydi", pr);
    const args = { p_actor_id: lBoss.id, p_kompaniya_id: lBoss.kid, p_aloqa_id: al, p_obyekt_id: S.o, p_sinov_turi: 'boshqa', p_aosr_id: null, p_qator_id: null, p_namuna: 'Kub 1', p_natija: 'mos', p_malumot: { protokol_raqam: 'P-9', protokol_sana: '2026-12-21', maydon: { tavsif: 'Zichlik' } }, p_document_ids: [d], p_asl_sorov_id: null, p_izoh: null, p_operation_id: op2 };
    const p9 = await yokiBaza(pr, 't2_lab_protokol_yukla_v1', args); rost('protokol pudratchiga topshirildi (baza)', p9.ok && p9.taqdim_id > 0, p9); teng('takror yuklash ikkinchi protokol qilmaydi (baza)', (await rpc('t2_lab_protokol_yukla_v1', args)).id, p9.id);
    teng("pudratchi kelgan protokolni ko'radi", mumkin('pudratchi kelgan hujjatlari', await boss.ol(T, { bolim: 'taqdimlar', yonalish: 'kelgan' })).natija?.map((x) => [x.id, x.resurs, x.summa]), [[p9.taqdim_id, 'lab_protokol', null]]);
    taqiq("laboratoriya o'z protokolini o'zi qabul qila olmaydi", await lBoss.yubor(T, { amal: 'qaror', taqdim_id: p9.taqdim_id, qaror: 'qabul' })); mumkin('pudratchi rahbari protokolni qabul qiladi', await boss.yubor(T, { amal: 'qaror', taqdim_id: p9.taqdim_id, qaror: 'qabul' }));
  });

  await qadam("so'ralmagan «mos emas» protokol aktni to'xtatmaydi", async () => {
    const A2 = mumkin('PTO ikkinchi aktni tuzadi', await pto.yoz('aosr_yoz_v2', { obyekt_id: S.o, malumot: { raqam: 'A-2', ish_nomi: 'Gidroizolyatsiya', boshlanish_sana: '2026-12-01', tugash_sana: '2026-12-05' } })).id;
    const yukla = async (raqam, natija = 'mos_emas', x = {}) => mumkin(`laboratoriya so'ralmagan protokol yuklaydi (${raqam}, ${natija})`, await lBoss.yubor(L, { amal: 'protokol_yukla', aloqa_id: al, hamkor_obyekt_id: S.o, aosr_id: A2, sinov_turi: 'boshqa', namuna: 'Kub', natija, protokol_raqam: raqam, protokol_sana: '2026-12-21', xulosa: 'Xulosa matni', maydon: { tavsif: 'Zichlik' }, document_ids: [await fayl('L', raqam + '.pdf')], operation_id: crypto.randomUUID(), ...x }));
    const tosiq = async () => mumkin('akt sinov holati', await ol(pto, 'aosr_lab', { aosr_id: A2 })).bloklangan; const bog = async () => (await one('select count(*)::int n from t2_lab_protokol_bog where aosr_id = $1', [A2])).n;
    const qaror = (q, b) => boss.yubor(T, { amal: 'qaror', taqdim_id: q.taqdim_id, qaror: b, izoh: b === 'qabul' ? undefined : 'Bu sinovni so‘ramaganmiz' });
    const p1 = await yukla('S-1'); teng("qabul qilinmagan: akt to'silmagan, ilova yo'q", [await tosiq(), await bog()], [false, 0]); rost('predpisaniya bor, lekin aktga bog\'lanmagan', (await one('select aosr_id a from t2_tomon_murojaat where id = $1', [p1.predpisaniya_id])).a === null);
    mumkin('pudratchi rad etadi', await qaror(p1, 'rad')); teng("rad etilgach ham to'siq yo'q", [await tosiq(), await bog(), (await sorovH(p1.id)).a], [false, 0, null]);
    const p2 = await yukla('S-2'); mumkin('pudratchi qabul qiladi', await qaror(p2, 'qabul')); teng("qabul qilingan «mos emas» to'sadi, ilova bog'landi", [await tosiq(), await bog()], [true, 1]); radKod('akt yuborilmaydi', await uz(A2), 'LAB_MOS_EMAS');
    const p3 = await yukla('S-3', 'mos', { asl_sorov_id: p2.id, sinov_turi: undefined }); teng("mos qayta sinov ochadi", await tosiq(), false); mumkin('pudratchi qayta sinovni rad etadi', await qaror(p3, 'rad')); teng("rad etilgan qayta sinov aslini yopmaydi", await tosiq(), true);
    const p4 = await yukla('S-4', 'mos', { asl_sorov_id: p2.id, sinov_turi: undefined }); mumkin('ikkinchisini qabul qiladi', await qaror(p4, 'qabul')); teng("akt ochiq", await tosiq(), false);
    const ozgartir = async (p, raqam, natija, xulosa = 'O‘zgardi') => { mumkin(`laboratoriya ${raqam} natijasini «${natija}» ga o'zgartiradi`, await lBoss.yubor(L, { amal: 'natija', murojaat_id: p.id, versiya: (await sorovH(p.id)).versiya, natija, protokol_raqam: raqam, protokol_sana: '2026-12-21', xulosa, maydon: { tavsif: 'Zichlik' }, document_ids: [] })); return { id: p.id, taqdim_id: (await one('select taqdim_id t from t2_lab_sinov_sorov where murojaat_id = $1', [p.id])).t }; };
    const taqdimH = async (id) => (await one('select holat h from t2_tomon_taqdim where id = $1', [id])).h; const majburiy = async (id, n) => (await one('select public._t2_lab_aosr_majburiy_v1($1, $2) a', [id, n])).a;
    const p5 = await ozgartir(p4, 'S-4', 'mos_emas'); teng("yangi natija qabul qilinmaguncha majburiy emas (asl S-2 esa yana to'sadi)", [await majburiy(p4.id, 'mos_emas'), await tosiq()], [null, true]);
    teng('eski taqdim qaytarildi, yangisi pudratchida turibdi', [p5.taqdim_id !== p4.taqdim_id, await taqdimH(p4.taqdim_id), await taqdimH(p5.taqdim_id)], [true, 'qaytarilgan', 'yuborilgan']); radKod("eskisiga qaror yo'q", await qaror(p4, 'rad'), 'HOLAT');
    mumkin("pudratchi o'zgargan natijani qabul qiladi", await qaror(p5, 'qabul')); teng("endi u ham majburiy", Number(await majburiy(p4.id, 'mos_emas')), Number(A2));
    // Qabul qilingan yomon natija «noma'lum» ga aylantirilsa ham, o'sha o'zgarish rad etilsa ham to'saveradi.
    const p6 = await ozgartir(p2, 'S-2', 'nomalum'); teng("«mos emas» -> «noma'lum»: to'siq qoladi", [await tosiq(), Number(await majburiy(p2.id, 'nomalum'))], [true, Number(A2)]); mumkin("pudratchi o'zgarishni rad etadi", await qaror(p6, 'rad')); teng("rad etilgan o'zgarish eski qabulni bekor qilmaydi", [await tosiq(), Number((await sorovH(p2.id)).a)], [true, Number(A2)]);
    // Ko'rib chiqilmagan «mos» qayta sinovni laboratoriya qaytarib olsa asl to'siq qaytadi.
    const oldS = await ozgartir(p5, 'S-4', 'mos'); mumkin('qabul', await qaror(oldS, 'qabul')); const p7 = await yukla('S-7', 'mos', { asl_sorov_id: p2.id, sinov_turi: undefined }); teng('zanjir ochiq', await tosiq(), false);
    const p8 = await ozgartir(p7, 'S-7', 'mos', 'Xulosa aniqlandi'); teng("izohi o'zgarsa ham qayta topshiriladi", [await taqdimH(p7.taqdim_id), await taqdimH(p8.taqdim_id)], ['qaytarilgan', 'yuborilgan']); mumkin('laboratoriya qaytarib oladi', await lBoss.yubor(T, { amal: 'taqdim_qaytar', taqdim_id: p8.taqdim_id, sabab: 'Xato fayl' })); teng("qaytarilgan qayta sinov hisobga o'tmaydi", (await one('select aosr_id a from t2_lab_sinov_sorov where murojaat_id = $1', [p7.id])).a, null);
  });

  // ── 7. laboratoriyaga yopiq narsalar
  const lb = [(await lBoss.ol(T, { bolim: 'obyektlar' })).j, (await lBoss.ol(T, { bolim: 'bugun' })).j]; rost("laboratoriya rahbariga ham shartnoma, F-2 va qarz summasi ko'rinmaydi", lb.every((x) => x.ok) && lb[0].natija?.every((x) => x.shartnoma == null && x.f2 == null) && lb[1].obyektlar?.every((x) => x.shartnoma_summa == null && x.qarz == null && x.f2 == null), lb);
  taqiq('pudratchi smetasi yopiq', await lBoss.jadval('t2_qator', `obyekt_id=eq.${S.o}`)); teng('filtr aylantirilsa ham kelmaydi', (await lBoss.jadval('t2_qator', `obyekt_id=in.(${S.o})`)).j.qatorlar ?? [], []); taqiq('obyekt moliyasi yopiq', await lBoss.ol('/api/object-financials', { obyektlar: S.o }));
  taqiq('laborantga pudratchi ombori yopiq', await men.soro('ombor_qoldiq', { kompaniya_id: S.K.id, sklad_id: S.sklad })); taqiq('laborant АОСР ga qaror chiqara olmaydi', await men.yubor(T, { amal: 'qaror', taqdim_id: t1, qaror: 'qabul' }));
  taqiq("laboratoriya F-2 ni ko'ra olmaydi", await lBoss.ol(T, { bolim: 'f2_tekshiruv', akt_id: S.f2 })); taqiq('laborant pudratchi nomidan fakt yoza olmaydi', await men.yoz('fakt_yoz_v2', { obyekt_id: S.o, sana: '2026-12-10', qatorlar: [{ qator_id: S.ishA.id, hajm: 1 }] }));
  taqiq('aloqa to\'xtatilsa begona nomidan davom etolmaydi', await begona.yubor(T, { amal: 'holat', aloqa_id: al, harakat: 'davom' })); mumkin("pudratchi aloqani to'xtatadi", await boss.yubor(T, { amal: 'holat', aloqa_id: al, harakat: 'toxtatish', sabab: 'Sinov' }));
  radKod("to'xtatilgan aloqada yangi so'rov yo'q", await pto.yubor(L, sr), 'HOLAT'); teng("to'xtatilganda obyektlar yopiladi", (await ol(men, 'obyektlar')).j.obyektlar, []);
  teng("sinovlar soni: 3 so'rov + 6 yuklangan", (await sql('select murojaat_id from t2_lab_sinov_sorov')).length, 9);
});
