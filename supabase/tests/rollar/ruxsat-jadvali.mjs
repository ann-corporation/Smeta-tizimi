// HAMMA ROL: RUXSAT JADVALI — 28 rolning har biri bir xil yuk bilan 33 ta asosiy yozuv va 20 ta asosiy o'qishni bosadi; kutilgan jadval QO'LDA yozilgan
// (asos: t2_role_permissions_v2 va write-command-policy.ts). Yana: (1) pul ruxsati yo'q rolga pul keladimi, (2) rolning o'z bosh sahifa tugmasi ochiladimi.
// Natija har amal uchun: «o'tdi» = ruxsat eshigidan o'tdi (bajarildi yoki aniq biznes javobi), «rad» = 401/403/ruxsat kodi. Boshqa javob — «?kod» (yuk xatosi).
import { readFileSync } from 'node:fs';
import { rolSinovi } from '../lib/rol-sinovi.mjs';
import { ROLLAR } from '../lib/rol-sahna.mjs';

const N = (id, s) => ({ nuqson: `R-${id} ${s}` });
const OMBOR = N('RUXSAT-1', "skladga_yozish / sklad_berdim_v1 'warehouse.write|document.write': ombori yo'q hujjat rollari ham kirim-chiqim qiladi");
const ADDREPL = N('PRORAB-1', "t2_addrepl_execute_v1 rol ro'yxatida prorab yo'q, smeta.write esa bor");
const PUL = N('RUXSAT-2', "pul ruxsati yo'q rolga pul keladi: o'qish faqat document.read bilan ochilgan");
const RAHB = 'boss admin', YOZ = RAHB + ' pto prorab', HUJJAT_FAQAT = 'loyihachi yurist laborant mehnat_muhofaza ekspert', BUX = RAHB + ' bugalter';
const HUJJAT = "boss admin rahbar bugalter pto prorab buyurtmachi pudratchi kuzatuvchi omborchi mexanik kadr taminotchi usta brigadir inspektor loyihachi yurist laborant dispetcher sifat mehnat_muhofaza tender ekspert"; // document.read
const PUL_KORADI = 'boss admin rahbar bugalter buyurtmachi', NARX_KORADI = PUL_KORADI + ' pto prorab pudratchi tender ekspert', F2_KORADI = PUL_KORADI + ' pto prorab pudratchi kuzatuvchi';
const SMETA_KORADI = NARX_KORADI + ' kuzatuvchi', HAMMA = ROLLAR.join(' ');

await rolSinovi('hamma rol: ruxsat', async ({ S, db, kim, mumkin, teng, rost, one, sql }) => {
  const K = S.K.id, o = S.o, boss = kim('K', 'boss'), bugun = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10), oy = bugun.slice(0, 7); const kf = `kompaniya_id=eq.${K}`, of = `obyekt_id=eq.${o}`; let n = 0;
  const R = Object.fromEntries(ROLLAR.map((r) => [r, kim('K', r)])); teng('28 rolning hammasi sahnada', ROLLAR.length, 28);
  const matn = (x) => JSON.stringify(x ?? null); const tart = (s) => (Array.isArray(s) ? s : s.split(' ').filter(Boolean)).slice().sort((a, b) => ROLLAR.indexOf(a) - ROLLAR.indexOf(b)); const ver = async (id) => (await one('select versiya from t2_qator where id = $1', [id])).versiya;
  const RAD = /PERMISSION|RUXSAT|ROL_YETARLI|DENIED|FORBIDDEN|WRITE_ROLE|DOIRA|ROLE|AKTOR|ACTOR|SCOPE|TOMON_EMAS/i;
  const holat = (r, biznes) => { const j = r.j?.natija?.ok === false ? r.j.natija : r.j; const kod = String(j?.code ?? j?.kod ?? j?.sabab ?? ''); if (r.status < 300 && j?.ok !== false) return "o'tdi";
    if (r.status === 401 || r.status === 403 || /\(403\)/.test(String(j?.error)) || (r.status < 500 && RAD.test(kod))) return 'rad'; return biznes?.test(kod) ? "o'tdi" : `?${r.status} ${kod || String(j?.error ?? '').slice(0, 60)}`; };
  /** Bir amalni 28 rol nomidan bosadi. kam/ortiq — ma'lum nuqson tufayli hozir rad etilayotgan / noto'g'ri o'tayotgan rollar. */
  const jadval = async (nom, kutilgan, so, { biznes, kam = '', kamN, ortiq = '', ortiqN = OMBOR } = {}) => {
    const h = {}, jav = {}; for (const r of ROLLAR) { const x = await so(R[r], r); jav[r] = x; h[r] = holat(x, biznes); }
    const olgan = ROLLAR.filter((r) => h[r] === "o'tdi"), k = tart(kutilgan), chet = [...tart(kam), ...tart(ortiq)], toza = (l) => l.filter((r) => !chet.includes(r)); const g = Object.entries(h).filter(([, v]) => v[0] === '?');
    teng(`${nom}: ${k.length === 28 ? 'hamma' : k.join(', ')} — boshqalar rad`, g.length ? { yukXatosi: g.slice(0, 3) } : toza(olgan), toza(k));
    if (kam) teng(`${nom}: huquqi bor, lekin rad etiladi — ${tart(kam).join(', ')}`, tart(kam).filter((r) => h[r] === "o'tdi"), tart(kam), kamN); if (ortiq) teng(`${nom}: huquqi yo'q, lekin o'tadi — ${tart(ortiq).join(', ')}`, tart(ortiq).filter((r) => h[r] === "o'tdi"), [], ortiqN);
    return jav;
  };

  // ── tayyorgarlik: maydon odamlari obyektga biriktirilgan, bitta xodim, bitta reys
  for (const r of ['usta', 'brigadir', 'haydovchi', 'qorovul', 'inspektor']) mumkin('biriktirildi: ' + r, await boss.yoz('mindmap_masul', { obyekt_id: o, foydalanuvchi_id: R[r].id, ruxsat: 'write' }));
  const kadr = mumkin('xodim', await boss.yoz('hr_xodim_saqla_v1', { profil: { ism: 'Sinov Kadr', lavozim: 'usta', rol: 'usta', grafik: 6, baza_turi: 'oylik', baza_summa: 7777777, qabul_sana: '2026-01-01' }, obyektlar: [{ obyekt_id: o, ulush_foiz: 100 }] })).kadr_id;
  // Brigadir boshqa odamga faqat o'z brigadasida yozadi (20270303205000): xodim uning brigadasiga qo'shiladi.
  const brk = mumkin('brigadir kartasi', await boss.yoz('hr_xodim_saqla_v1', { profil: { ism: 'Sinov Brigadir', lavozim: 'brigadir', rol: 'brigadir', foydalanuvchi_id: R.brigadir.id, grafik: 6, baza_turi: 'donabay', baza_summa: 0, qabul_sana: '2026-01-01' }, obyektlar: [{ obyekt_id: o, ulush_foiz: 100 }] })).kadr_id;
  const brg = mumkin('brigada', await boss.yoz('maydon_brigada_saqla_v1', { nom: 'Sinov', brigadir_kadr_id: brk })).id; mumkin("xodim brigadada", await boss.yoz('maydon_brigada_azo_v1', { brigada_id: brg, kadr_id: kadr, amal_turi: 'qosh', sana: oy + '-01' }));
  mumkin('eski kadr kartasi (maoshi 8 888 888)', await boss.yoz('kadr_mustaqil_yarat', { ism_sharif: 'Eski Karta', lavozim: 'usta', oylik_maosh: 8888888 }));
  const mash = mumkin('mashina', await boss.yoz('transport_mashina_saqla_v1', { data: { nomi: 'KamAZ', davlat_raqami: '01A111AA', yuk_t: 10, norma_100km: 30, odometr_km: 1000 } })).id, hay = mumkin('haydovchi kartasi', await boss.yoz('transport_haydovchi_saqla_v1', { data: { ism: 'Sinov', foydalanuvchi_id: R.haydovchi.id, tolov_turi: 'reys', tolov_stavka: 100000 } })).id;
  const reja = { mashina_id: mash, haydovchi_id: hay, reja_km: 5, narx_qqs_siz: 900000, bekatlar: [{ nom: 'Karyer', turi: 'yuklash' }, { nom: 'Obyekt', turi: 'tushirish', obyekt_id: o }], yuklar: [{ nom: 'Qum', ogirlik_t: 6, obyekt_id: o }] };
  const reys = mumkin('reys', await boss.yoz('transport_reys_saqla_v1', { data: reja })).id;
  const zayavka = async () => (await one(`insert into t2_erp_taminot(kompaniya_id, obyekt_id, item_text, requested_qty, unit, status, requested_by, operation_id, version, delivered_qty) values ($1, $2, 'Mix', 1, 'kg', 'submitted', $3, gen_random_uuid(), 1, 0) returning id`, [K, o, 'actor:' + R.prorab.id])).id;

  // ── YOZISH: kim bosadi (qo'lda yozilgan)
  const y = (amal, f) => async (k, r) => k.yoz(amal, await f(r)); const ombor = (operatsiya, nomi) => y('skladga_yozish', () => ({ operatsiya, obyekt_id: o, nomi, birligi: 'm3', obyomi: 0.01, sana: bugun }));
  const f2 = (to) => y('akt_lifecycle_transition_v1', () => ({ akt_id: S.f2, to_status: to, kutilgan_versiya: 999, sabab: 'sinov' })); const dv = (amal, data) => (k) => k.yubor('/api/darvoza', { amal, obyekt_id: o, data });
  await jadval('kunlik fakt', YOZ, y('fakt_yoz_v2', () => ({ obyekt_id: o, sana: bugun, qatorlar: [{ qator_id: S.ishB.id, hajm: 0.01 }] })));
  await jadval('F-2 tuzish', YOZ, y('akt_yarat_v2', () => ({ obyekt_id: o, oy: '2026-12-01', raqam: 'R-' + ++n, qatorlar: [{ qator_id: S.ishA.id, certified_quantity: 0.1, certified_unit_price: 1760000, certified_amount: 176000 }] })), { biznes: /TAKROR/ });
  await jadval('F-2 tasdiqlash', YOZ, f2('approved'), { biznes: /VERSION/ }); await jadval('F-2 bekor qilish', YOZ, f2('cancelled'), { biznes: /VERSION/ });
  await jadval("smetaga ish qo'shish", YOZ, y('ish_abc_saqla_v1', async () => ({ obyekt_id: o, command: 'additional', ota_qator_id: S.bolim, kutilgan_versiya: await ver(S.bolim), sabab: 'sinov', ish: { nom: 'Ish ' + ++n, birlik: 'm2', hajm: 1, kod: 'R' + n }, resurslar: [{ nom: 'r' + n, birlik: 'm2', norma: 1, kat: 'МАТ', narx: 10 }] })), { kam: 'prorab', kamN: ADDREPL });
  await jadval('narx belgilash', YOZ, y('narx_belgila', () => ({ nom: 'Beton M300', birlik: 'm3', narx: 510000 + ++n }))); await jadval('smeta qatori narxi', YOZ, y('qator_tahrir', async () => ({ qator_id: S.ishC.res.Gisht, maydon: 'narx', qiymat: 2500 + ++n, kutilgan_versiya: await ver(S.ishC.res.Gisht) })));
  await jadval("to'lov", BUX, y('tolov_yoz', () => ({ shartnoma_id: S.sh, summa: 1000 + ++n, sana: bugun }))); await jadval('xarajat', BUX, y('xarajat_kirit_v1', () => ({ obyekt_id: o, sana: bugun, kat: 'МАТ', summa: 100 + ++n })));
  await jadval('ombor kirimi', YOZ + ' omborchi', ombor('prixod', 'Qum'), { ortiq: HUJJAT_FAQAT }); await jadval('ombor chiqimi', YOZ + ' omborchi', ombor('rasxod', 'Beton M300'), { ortiq: HUJJAT_FAQAT });
  await jadval('ombordan berdim', YOZ + ' omborchi', y('sklad_berdim_v1', () => ({ sklad_id: S.sklad, obyekt_id: o, nomi: 'Beton M300', birligi: 'm3', miqdor: '0.01', qabul_qiluvchi: 'x' })), { biznes: /QOLDIQ/, ortiq: HUJJAT_FAQAT });
  await jadval('zayavka', YOZ + ' taminotchi tender', y('zayavka_sorov_v1', () => ({ obyekt_id: o, nomi: 'Mix', miqdor: 1, birligi: 'kg' }))); await jadval('zayavka tasdig\'i', RAHB + ' taminotchi tender', y('zayavka_tasdiq_v1', async () => ({ zayavka_id: await zayavka(), qaror: 'tasdiq' })));
  await jadval('oylik hisoblash', BUX, y('hr_oylik_v1', () => ({ oy, oylik_amal: 'hisobla' }))); await jadval('xodim kartasi', RAHB + ' kadr', y('hr_xodim_saqla_v1', () => ({ profil: { ism: 'Yangi ' + ++n, lavozim: 'usta' } })));
  await jadval('tabel', RAHB + ' prorab kadr brigadir', y('hr_tabel_saqla_v1', () => ({ oy, qatorlar: [{ kadr_id: kadr, kunlar: { 1: 'K' }, holat: 'qoralama' }] }))); await jadval('davomat', RAHB + ' prorab kadr brigadir', y('maydon_davomat_yoz_v1', () => ({ obyekt_id: o, sana: bugun, qatorlar: [{ kadr_id: kadr, soat: 8 }] })));
  await jadval('shartnoma saqlash', RAHB + ' pto bugalter', y('shartnoma_saqla_v2', () => ({ malumot: { raqam: 'SH-X' + ++n, nom: 'x', loyiha_id: S.loyiha, summa_bez_nds: 1 }, tomonlar: [{ rol: 'pudratchi', nom: 'a', inn: '1' }], obyektlar: [] })));
  await jadval('yashirin ish akti (АОСР)', YOZ, y('aosr_yoz_v2', () => ({ obyekt_id: o, malumot: { akt_raqam: 'A-' + ++n, raqam: 'A-' + n, ish_nomi: 'x', nom: 'x', sana: bugun } }))); await jadval('ish jurnali', YOZ, y('aosr_jurnal_yozuv_yoz_v1', () => ({ obyekt_id: o, sana: bugun, tur: 'beton', qiymatlar: { hajm: 1 } })));
  await jadval('obyekt ochish', YOZ, y('obyekt_yarat', () => ({ nom: 'Ob ' + ++n, loyiha_id: S.loyiha }))); await jadval('loyiha ochish', YOZ, y('loyiha_yarat', () => ({ nom: 'L ' + ++n })));
  await jadval('mashina kartasi', RAHB + ' mexanik', y('transport_mashina_saqla_v1', () => ({ data: { nomi: 'KamAZ', davlat_raqami: `01A${100 + ++n}BB` } }))); await jadval('reys tayinlash', RAHB + ' taminotchi dispetcher', y('transport_reys_saqla_v1', () => ({ data: { ...reja, bekatlar: reja.bekatlar.slice(0, 1) } })), { biznes: /BEKATLAR/ });
  await jadval("reysni yurgizish", RAHB + ' haydovchi', y('transport_reys_yurish_v1', () => ({ data: { id: reys, versiya: 999, harakat: 'boshla', km: 1000 } })), { biznes: /VERSION/ });
  await jadval('naryad berish', YOZ, y('naryad_yoz_v1', () => ({ naryad_amal: 'yarat', yuk: { obyekt_id: o, usta_nom: 'u', qatorlar: [{ qator_id: S.ishB.id, hajm: 1, usta_narx: 10 }] } }))); await jadval('M-29', YOZ, y('m29_bajar_v2', () => ({ obyekt_id: o, davr: `20${10 + (++n % 80)}-01`, qatorlar: [{ nomi: 'Beton M300', birligi: 'm3', miqdor: 0.01 }] })));
  await jadval('usta hajmi (qoralama)', RAHB + ' usta brigadir haydovchi', y('usta_fakt_qoralama_v1', () => ({ obyekt_id: o, sana: bugun, qatorlar: [{ qator_id: S.ishB.id, hajm: 0.01 }] }))); await jadval("usta material so'rovi", RAHB + ' usta brigadir haydovchi', y('usta_zayavka_v1', () => ({ obyekt_id: o, nomi: 'Mix', miqdor: 1, birlik: 'kg' })));
  await jadval("a'zo qo'shish", RAHB, (k) => k.yubor('/api/company', { action: 'member_add', login: 'yangi' + ++n, rol: 'pto', ism: 'x' })); await jadval('darvoza: mashina kirdi', RAHB + ' qorovul', dv('yoz', { tur: 'mashina_kirdi', raqam: '01A111BB' })); await jadval('darvoza: propusk', YOZ + ' omborchi taminotchi dispetcher', dv('propusk', { tur: 'material', matn: 'Taxta 10 dona' }));

  // ── O'QISH: kim ko'radi
  const j = (nom, f) => (k) => k.jadval(nom, f), q = (soro, b) => (k) => k.soro(soro, b), g = (yol, b) => (k) => k.ol(yol, b); const jv = {};
  for (const [nom, kut, so, b] of [["to'lovlar", PUL_KORADI, j('t2_tolov', kf)], ['xarajatlar', PUL_KORADI, j('t2_xarajat', kf)], ['buxgalteriya', PUL_KORADI, j('t2_bux_dashboard', kf)], ['narxlar', NARX_KORADI, j('t2_narx', '')], ['smeta narxlari', SMETA_KORADI, j('t2_daraxt', `${kf}&${of}`)], ['F-2 summalari', F2_KORADI, j('t2_f2_tafsilot', kf)],
    ['oylik va tabel', 'boss admin rahbar bugalter pto prorab kadr brigadir', q('hr_oy_v1', { oy })], ["xodimlar ro'yxati", 'boss admin rahbar bugalter pto prorab kadr brigadir', q('hr_xodimlar_v1')], ['«Mening oyligim»', HAMMA, q('hr_men_v1', { oy })], ['modul holati', HAMMA, q('modul_holat_v1')],
    ["ombor qoldig'i", HUJJAT, j('t2_sklad_qoldiq', kf)], ['ombor harakati', HUJJAT, j('t2_sklad_harakat', kf)], ['shartnomalar', HUJJAT, j('t2_shartnoma', kf)], ["kadrlar ro'yxati", 'boss admin rahbar bugalter pto prorab kadr', j('t2_kadr_royxat', kf)], ['ishlar hajmi', SMETA_KORADI + ' omborchi usta brigadir sifat', j('t2_qator_holat', `${of}&tur=eq.bl`)], ['mindmap', HUJJAT.replace(' usta brigadir', ''), q('mindmap_grafi')], ['AI konteksti', SMETA_KORADI, q('ai_kontekst', { obyekt_id: o })],
    ['nakopitelniy', F2_KORADI, g('/api/hujjat-nazorat', { amal: 'nakopitelniy', obyekt_id: o })], ['grafik', HUJJAT, g('/api/grafik', { obyekt_id: o })], ['mashina parki', 'boss admin rahbar pto prorab omborchi mexanik taminotchi dispetcher', q('transport_ol_v1', { bolim: 'park' })]]) jv[nom] = await jadval("o'qish — " + nom, kut, so, b);

  // ── PUL SIZISHI: hech bir pul huquqi yo'q rolga pul raqami kelmasin
  const PULLI = /^(financial|narx|smeta|f2|payroll|accounting)\.read$/; const pulsiz = []; for (const r of ROLLAR) if (!(await one('select t2_role_permissions_v2($1) p', [r])).p.some((x) => PULLI.test(x))) pulsiz.push(r);
  teng("pul huquqi yo'q rollar", pulsiz, tart('omborchi mexanik kadr taminotchi usta brigadir haydovchi inspektor loyihachi sotuvchi yurist laborant dispetcher sifat mehnat_muhofaza qorovul ishchi'));
  for (const [nom, iz, kimga] of [['shartnomalar', /"summa_bez_nds":1000000000/, 'yurist'], ["kadrlar ro'yxati", /8888888/, 'kadr'], ['ombor harakati', /"narx":500000\b/, 'omborchi taminotchi'], ['mindmap', /"byudjet":1000000000/, ''], ['AI konteksti', /22560000/, ''], ['nakopitelniy', /22560000/, ''], ["ombor qoldig'i", /"narx":\d{4}/, ''], ['ishlar hajmi', /summa|narx/, ''], ["xodimlar ro'yxati", /7777777/, 'kadr'], ['oylik va tabel', /7777777/, 'kadr']]) {
    const sizdi = pulsiz.filter((r) => !kimga.split(' ').includes(r) && iz.test(matn(jv[nom][r].j))); const ochiq = !["ombor qoldig'i", 'ishlar hajmi', "xodimlar ro'yxati", 'oylik va tabel'].includes(nom); teng(`pul sizishi — ${nom}: pul huquqi yo'q rolga summa kelmaydi`, sizdi, [], ochiq ? PUL : undefined); }

  // ── BOSH SAHIFA TUGMALARI: tugma ko'rinadi VA ochilgan sahifaning asosiy o'qishi o'tadi
  const L = (f) => readFileSync(new URL('../../../frontend/src/lib/reestr/' + f, import.meta.url), 'utf8');
  const sahifa = Object.fromEntries([...L('sahifa.ts').matchAll(/\{ kalit: '([^']+)'.*?ruxsat: \[([^\]]*)\]/g)].map((m) => [m[1], m[2].split(',').map((x) => x.trim()).filter(Boolean).flatMap((x) => (x === 'RAHBARIYAT' ? ['control.company.read'] : x === '...ICHKI_ISH' ? ['project.write', 'object.write'] : [x.replace(/'/g, '')]))]));
  const profil = [...L('tomonProfil.ts').matchAll(/\{ rol: '([^']+)', tugmalar: \[([^\]]*)\]/g)].map((m) => [m[1], m[2].match(/'([^']+)'/g).map((x) => x.slice(1, -1))]); const dar = j('t2_daraxt', `${kf}&${of}`), tomon = (bolim) => g('/api/tomon', { bolim });
  const ASOSIY = { obyektlar: j('t2_obyekt_jami', kf), 'f2-tayyorlash': dar, 'smeta-narxlash': dar, holat: dar, m29: dar, 'm29-ombor': j('t2_qator_holat', `${of}&tur=eq.bl`), fakt: j('t2_qator_holat', `${of}&tur=eq.bl`), nakopitelniy: j('t2_f2_kat_oy', `${kf}&${of}`), moliya: j('t2_tolov', kf), buxgalteriya: q('bux_holat_v1'), 'shartnoma-liniya': q('shartnoma_liniya_v1'), 'f2-tarix': j('t2_akt', `${kf}&${of}`), aosr: j('t2_aosr_reestr_v2', kf), logistika: j('t2_zayavka_royxat', kf),
    dashboard: q('rahbar_panel_v1'), 'f2-reestr': q('akt_reestr_kompaniya_v1'), qarzdorlik: q('qarzdorlik_royxat_v1'), kompaniya: (k) => k.ol('/api/company', { profile: K }), documents: g('/api/hujjat-royxat'), zakazchik: tomon('obyektlar'), taqdimlar: tomon('taqdimlar'), murojaatlar: tomon('murojaatlar'), nazorat: tomon('nazorat_uy'), topshiriqlar: g('/api/topshiriq', { yonalish: 'menga' }), 'ish-joylarim': g('/api/ish-joyi', { bolim: 'joylarim' }),
    'yuk-birjasi': (k) => k.yubor('/api/logistika', { amal: 'doska' }), tender: q('tender_royxat_v1'), erp: j('t2_texnika_royxat', kf), hr: q('hr_xodimlar_v1'), laboratoriya: g('/api/laboratoriya', { bolim: 'royxat', tomon: 'laboratoriya' }), 'hujjat-nazorat': g('/api/hujjat-nazorat', { amal: 'workbench', obyekt_id: o }), loyihachi: g('/api/loyihachi', { bolim: 'bugun' }), chizmalar: g('/api/loyihachi', { bolim: 'royxat' }), maydon: q('maydon_ol_v1', { bolim: 'brigadalar', filtr: { obyekt_id: o } }), darvoza: (k) => k.yubor('/api/darvoza', { amal: 'holat' }) };
  // Usta va brigadir ro'yxati Android bilan bir xil turadi: M-29 yozilgan, lekin ruxsati yo'q, tugma chizilmaydi.
  const YASHIRIN = { usta: ['m29'], brigadir: ['m29'] };
  /** Smeta huquqi yo'q rolga M-29 o'z ko'rinishini ochadi (M29Ombor: me'yor va berilgani), asosiy o'qishi boshqa. */
  const asosiysi = (t, p) => ASOSIY[t === 'm29' && !p.includes('smeta.read') ? 'm29-ombor' : t]; rost("tugmalar ro'yxati o'qildi (18 rol)", profil.length >= 18, profil.length); const tekshirilmadi = new Set();
  for (const [r, tugmalar] of profil) { const p = (await one('select t2_role_permissions_v2($1) p', [r])).p; const yomon = [];
    for (const t of tugmalar) { if (!sahifa[t]) { yomon.push([t, "sahifa yo'q"]); continue; } if (sahifa[t].length && !sahifa[t].some((x) => x.split('+').every((z) => p.includes(z)))) yomon.push([t, 'tugma yashirin']); else if (!asosiysi(t, p)) { if (R[r]) tekshirilmadi.add(t); } else { const h = holat(await asosiysi(t, p)(R[r] ?? kim('K', r))); if (h !== "o'tdi") yomon.push([t, h]); } }
    teng(`bosh sahifa — ${r}: ${tugmalar.length} tugma ochiladi`, yomon.filter(([x]) => !YASHIRIN[r]?.includes(x)), []); if (YASHIRIN[r]) teng(`bosh sahifa — ${r}: ${YASHIRIN[r]} ko'rinmaydi (ruxsati yo'q, o'lik tugma chiqmaydi)`, yomon, YASHIRIN[r].map((x) => [x, 'tugma yashirin'])); }
  teng("asosiy o'qishi sinovga yozilmagan tugmalar (statik sahifa yoki alohida sinov)", [...tekshirilmadi].sort(), ['ruxsatlar-jadvali', 'yetkazuvchi']);
  rost("sinov davomida begona kompaniyalarga hech narsa yozilmadi", (await sql(`select 1 from t2_akt a join t2_obyekt b on b.id = a.obyekt_id where b.kompaniya_id <> $1`, [K])).length === 0);
});
