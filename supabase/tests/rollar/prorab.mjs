// PRORAB: kunlik fakt (smetadan ortiq, 0, minus tuzatish, begona obyekt), usta hajmini tasdiqlash, material so'rovi -> qabul, M-29 hisobdan chiqarish,
// ish jurnali, naryad (yaratish -> qabul -> fakt), davomat/tabel, foto-dalil. Prorab faqat S.o obyektga biriktirilgan; ikkinchi obyekt unga begona.
import { createHash } from 'node:crypto';
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const DOIRA = { nuqson: 'R-DOIRA-1 biriktirilmagan obyektga yozadi: buyruqda obyekt doirasi tekshirilmaydi (E2_TENANCY_RUXSAT 3.4)' };
const TASHQI = { nuqson: 'R-PRORAB-1 smetadan tashqari ish oynasi prorabga ochiq, lekin t2_addrepl_execute_v1 rol royxatida prorab yoq' };

await rolSinovi('prorab', async ({ S, G, db, kim, mumkin, taqiq, radKod, teng, rost, one }) => {
  const men = kim('K', 'prorab'), usta = kim('K', 'usta'), boss = kim('K', 'boss'), pto = kim('K', 'pto'), kuz = kim('K', 'kuzatuvchi'), omb = kim('K', 'omborchi'), begona = kim('B', 'boss');
  const bugun = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10), oy = bugun.slice(0, 7), kun = String(Number(bugun.slice(8)));
  const o = S.o, op = () => crypto.randomUUID(); const A = S.ishA.id, B = S.ishB.id, C = S.ishC.id;
  const soni = async (j, sh = 'true') => (await one(`select count(*)::int n from ${j} where ${sh}`)).n;
  const ich = (r) => (r.j?.natija?.ok === false ? { status: r.status === 200 ? 400 : r.status, j: r.j.natija } : r); // /api/sb va /api/darvoza radni «natija» ichida beradi
  const qator = async (id, k = men) => (await k.jadval('t2_qator_holat', `obyekt_id=eq.${o}&tur=eq.bl`)).j.qatorlar?.find((x) => x.qator_id === id);
  const faktH = async (id, k) => { const x = await qator(id, k); return x && [x.smeta_hajm, x.fakt_hajm, x.f2_mumkin_hajm]; };
  const beton = async () => (await omb.jadval('t2_sklad_qoldiq', `obyekt_id=eq.${o}`)).j.qatorlar?.find((x) => x.nomi === 'Beton M300')?.qoldiq;
  const fakt = (obyekt_id, id, hajm, b = {}) => men.yoz('fakt_yoz_v2', { obyekt_id, sana: bugun, qatorlar: [{ qator_id: id, hajm }], ...b });

  // ── tayyorgarlik: ishi bor ikkinchi obyekt; prorab va usta faqat birinchisiga biriktirilgan
  const o2 = mumkin('PTO ikkinchi obyekt ochadi', await pto.yoz('obyekt_yarat', { nom: 'Ikkinchi obyekt', loyiha_id: S.loyiha })).obyekt_id;
  const rz = mumkin("PTO: ikkinchi obyektda bo'lim", await pto.yoz('smeta_bolim_yarat_v1', { obyekt_id: o2, nom: 'Yer ishlari', sabab: 'sinov' }));
  mumkin('PTO: ikkinchi obyektda ish', await pto.yoz('ish_abc_saqla_v1', { obyekt_id: o2, command: 'additional', ota_qator_id: rz.qator_id, kutilgan_versiya: rz.versiya, sabab: 'sinov',
    ish: { nom: 'Qazish', birlik: 'm3', hajm: 5, kod: 'E1' }, resurslar: [{ nom: 'Ekskavator', birlik: 'soat', norma: 1, kat: 'МАШ', narx: 10 }] }));
  const D = (await one(`select id from t2_qator where obyekt_id = $1 and tur = 'bl'`, [o2])).id;
  for (const k of [men, usta]) mumkin('boss birinchi obyektga biriktiradi: ' + k.nom, await boss.yoz('mindmap_masul', { obyekt_id: o, foydalanuvchi_id: k.id, ruxsat: 'write' }));
  const kadr = mumkin('boss ustani xodim qiladi (oylik 6 000 000)', await boss.yoz('hr_xodim_saqla_v1', { profil: { ism: 'Usta Kadr', lavozim: 'usta', foydalanuvchi_id: usta.id, rol: 'usta', grafik: 6, baza_turi: 'oylik', baza_summa: 6000000, qabul_sana: '2026-01-01' }, obyektlar: [{ obyekt_id: o, ulush_foiz: 100 }] })).kadr_id;

  // ── kunlik fakt. Boshida: A 10/9 (F-2 da 6), B 20/12 (F-2 da 12), C 8/0
  teng('boshida B: smeta 20, fakt 12, F-2 ga mumkin 0', await faktH(B), [20, 12, 0]);
  const op1 = op(); const f1 = mumkin('bugungi fakt: B +3', await fakt(o, B, 3, { operation_id: op1 })); teng('ortiq yoq — ogohlantirish 0', f1.ogohlantirish_soni ?? 0, 0);
  const f1t = mumkin('takror operation_id', await fakt(o, B, 3, { operation_id: op1 })); teng('takror: ikkinchi hujjat ochilmadi, fakt 15 (18 emas)', [f1t.akt_id, (await faktH(B))?.[1]], [f1.akt_id, 15]);
  const f2 = mumkin("smetadan ortiq fakt yoziladi, lekin ogohlantiradi: B +10 -> 25 / 20", await fakt(o, B, 10)); teng("ogohlantirish: bor 15, chegara 20, qo'shilmoqda 10", [f2.ogohlantirish_soni, ...['bor', 'chegara', 'qoshilmoqda'].map((k) => Number(f2.ogohlantirish?.[0]?.[k]))], [1, 15, 20, 10]);
  const n0 = await soni('t2_akt_qator'); radKod('0 hajm yozilmaydi', await fakt(o, B, 0), 'FAKT_LINE_INVALID');
  radKod("boshqa obyektning ishi shu obyekt faktiga o'tmaydi", await fakt(o, D, 1), 'FAKT_LINE_OUTSIDE_OBJECT'); taqiq('begona kompaniya faktni yozolmaydi', await begona.yoz('fakt_yoz_v2', { obyekt_id: o, sana: bugun, qatorlar: [{ qator_id: B, hajm: 1 }] }));
  teng('raddan keyin bazaga qator tushmadi', await soni('t2_akt_qator'), n0);
  mumkin('minus tuzatish: B -10', await fakt(o, B, -10)); teng('B yana 15; F-2 ga mumkin 15 - 12 = 3', await faktH(B), [20, 15, 3]);
  const kq = await qator(B, kuz); teng("kuzatuvchi ham o'sha 15 ni ko'radi", kq?.fakt_hajm, 15); teng('PTO: F-2 uchun B 3 (15 - 12), A 3 (9 - 6)', [(await qator(B, pto))?.f2_mumkin_hajm, (await qator(A, pto))?.f2_mumkin_hajm], [3, 3]);

  // ── smetadan tashqari ish: fakt oynasidagi «smetada yo'q ish» tugmasi
  const tb = { obyekt_id: o, command: 'additional', ota_qator_id: null, nom: "Qo'shimcha tekislash", birlik: 'm2', hajm: 2, sana: bugun, sabab: 'joyida', kutilgan_versiya: 1 };
  mumkin("prorab smetada yo'q ishni fakt bilan yozadi", await men.yoz('fakt_smetadan_tashqari_v1', tb), TASHQI); mumkin("xuddi shu yuk PTO da o'tadi", await pto.yoz('fakt_smetadan_tashqari_v1', tb));

  // ── usta yuborgan hajm prorab navbatida; tasdiq -> fakt, rad -> hech narsa
  const qor = (h) => usta.yoz('usta_fakt_qoralama_v1', { obyekt_id: o, sana: bugun, qatorlar: [{ qator_id: C, hajm: h }], izoh: 'terdik' });
  mumkin('usta C ga 2 m3 yuboradi', await qor(2)); teng('tasdiqgacha fakt 0', (await faktH(C))?.[1], 0);
  const nav = async () => mumkin("navbat: usta yuborganlari", await men.jadval('t2_usta_fakt_qoralama', `kompaniya_id=eq.${men.kid}&holat=eq.qoralama`)).qatorlar.map((x) => x.id);
  const kut = await men.ol('/api/kutilmoqda'); rost("«Kutilmoqda» da usta hajmi ko'rinadi", /usta_fakt_qoralama/.test(JSON.stringify(mumkin('«Kutilmoqda» ekrani', kut))), kut.j);
  const q1 = await nav(); taqiq("usta o'z hajmini tasdiqlay olmaydi", await usta.yoz('usta_fakt_qaror_v1', { idlar: q1, qaror: 'tasdiqlangan' })); taqiq('kuzatuvchi tasdiqlay olmaydi', await kuz.yoz('usta_fakt_qaror_v1', { idlar: q1, qaror: 'tasdiqlangan' }));
  mumkin('prorab tasdiqlaydi', await men.yoz('usta_fakt_qaror_v1', { idlar: q1, qaror: 'tasdiqlangan' })); teng("C: fakt 2, navbat bo'sh", [(await faktH(C))?.[1], (await nav()).length], [2, 0]);
  const q1b = mumkin("ikkinchi marta bosilsa fakt ikki marta yozilmaydi", await men.yoz('usta_fakt_qaror_v1', { idlar: q1, qaror: 'tasdiqlangan' })); teng('ikkinchi qaror 0 qator, C hamon 2', [q1b.qator_soni, (await faktH(C))?.[1]], [0, 2]);
  await qor(5); mumkin('prorab rad etadi (sabab bilan)', await men.yoz('usta_fakt_qaror_v1', { idlar: await nav(), qaror: 'rad', izoh: "O'lchanmagan" })); teng('rad: C hamon 2', (await faktH(C))?.[1], 2);

  // ── material: so'rov -> rahbar tasdig'i -> xarid -> obyektga keldi (6 + 4 = 10) -> M-29 chiqimi (5,1) -> bekor
  mumkin("ishdan turib material so'raydi", await men.yoz('maydon_material_sorov_v1', { obyekt_id: o, ish_qator_id: A, resurs_qator_id: S.ishA.res['Beton M300'], miqdor: 2 }));
  const z = mumkin('zayavka: Beton M300, 4 m3', await men.yoz('zayavka_sorov_v1', { obyekt_id: o, nomi: 'Beton M300', miqdor: 4, birligi: 'm3' })).id;
  taqiq("o'z zayavkasini o'zi tasdiqlay olmaydi", await men.yoz('zayavka_tasdiq_v1', { zayavka_id: z, qaror: 'tasdiq' })); mumkin('rahbar tasdiqlaydi', await boss.yoz('zayavka_tasdiq_v1', { zayavka_id: z, qaror: 'tasdiq' }));
  const x = mumkin('sotib oldim: 4 m3 x 510 000', await men.yoz('zayavka_xarid_oldim_v1', { zayavka_id: z, miqdor: 4, narx: 510000, yetkazuvchi: 'Sinov' })).xarid_id; teng('keldi bosilmaguncha qoldiq 6', await beton(), 6);
  const opk = op(); mumkin('keldi', await men.yoz('zayavka_xarid_keldi_v1', { xarid_id: x, miqdor: 4, operation_id: opk })); await men.yoz('zayavka_xarid_keldi_v1', { xarid_id: x, miqdor: 4, operation_id: opk }); teng("omborchi ko'radi: 10 (takrordan keyin ham)", await beton(), 10);
  const m29 = (m, b = {}) => men.yoz('m29_bajar_v2', { obyekt_id: o, davr: oy, qatorlar: [{ nomi: 'Beton M300', birligi: 'm3', miqdor: m, qatorlar: [{ qator_id: S.ishA.res['Beton M300'] }] }], ...b });
  radKod('M-29: qoldiqdan ortiq chiqim yozilmaydi', await m29(100), 'QOLDIQ_YETMAYDI'); teng('rad qoldiqqa tegmadi', await beton(), 10);
  const opm = op(); const h = mumkin('M-29: 5,1 m3 hisobdan chiqadi', await m29(5.1, { operation_id: opm })).hujjat_id; await m29(5.1, { operation_id: opm }); teng('10 - 5,1 = 4,9 (takror ikkinchi marta yechmadi)', await beton(), 4.9);
  radKod('shu oy uchun ikkinchi M-29 yoq', await m29(1), 'DAVR_BAJARILGAN'); mumkin('M-29 bekor', await men.yoz('m29_bekor_v1', { hujjat_id: h, sabab: 'xato' })); teng('bekordan keyin 10', await beton(), 10);

  // ── ish jurnali
  mumkin('jurnal: kun (ob-havo)', await men.yoz('aosr_jurnal_kun_yoz_v1', { obyekt_id: o, sana: bugun, malumot: { ob_havo: 'ochiq', harorat: '+3', izoh: 'beton' } })); mumkin('jurnal: beton yozuvi', await men.yoz('aosr_jurnal_yozuv_yoz_v1', { obyekt_id: o, sana: bugun, tur: 'beton', qiymatlar: { hajm: 1 } }));
  const jr = ich(await pto.soro('aosr_jurnal_ol_v1', { obyekt_id: o, dan: bugun, gacha: bugun, qator_ids: [B] })); rost("PTO jurnalda prorab yozganini ko'radi", /ochiq/.test(JSON.stringify(mumkin("PTO jurnalni o'qiydi", jr))), jr.j);
  taqiq("kuzatuvchi jurnalga yozolmaydi", await kuz.yoz('aosr_jurnal_kun_yoz_v1', { obyekt_id: o, sana: bugun, malumot: { izoh: 'x' } }));

  // ── naryad: B dan 5 m2 x 100 000 = 500 000 reja; usta 4 bajardi -> 4 x 100 000 = 400 000
  const nq = { obyekt_id: o, usta_nom: 'Usta', usta_foydalanuvchi_id: usta.id, davr_dan: bugun, davr_gacha: bugun, qatorlar: [{ qator_id: B, hajm: 5, usta_narx: 100000, fakt_boshida: 15 }] };
  const n = mumkin('naryad beradi: 5 x 100 000', await men.yoz('naryad_yoz_v1', { naryad_amal: 'yarat', yuk: nq })); const qid = (await one('select id from t2_naryad_qator where naryad_id = $1', [n.id]))?.id;
  const ny = (k, amal, v, b = {}, op2) => k.yoz('naryad_yoz_v1', { naryad_amal: amal, naryad_id: n.id, kutilgan_versiya: v, ...b, ...(op2 ? { operation_id: op2 } : {}) });
  taqiq('naryad begona kompaniya odamiga berilmaydi', await men.yoz('naryad_yoz_v1', { naryad_amal: 'yarat', yuk: { ...nq, usta_foydalanuvchi_id: S.P.u.usta, qatorlar: [{ ...nq.qatorlar[0], hajm: 1 }] } }), { nuqson: "R-PRORAB-2 naryad yaratishda usta_foydalanuvchi_id shu kompaniya a'zosi ekani tekshirilmaydi" });
  const nb = mumkin('usta 4 bajardim deydi', await usta.yoz('naryad_usta_bajarildi_v1', { naryad_amal: 'bajarildi', naryad_id: n.id, kutilgan_versiya: n.versiya, qatorlar: [{ id: qid, bajarilgan_hajm: 4 }], tugadi: true }));
  teng('qabulgacha fakt 15 da', (await faktH(B))?.[1], 15); rost('eski versiya bilan qabul rad', (await ny(men, 'qabul', n.versiya, { yuk: { qatorlar: [{ id: qid, qabul_hajm: 4, fakt_hozir: 15 }] } })).j?.ok === false);
  // Qabuldan oldin usta va brigadir imzosi shart (20270303205400): har biri o'z o'rniga, prorab ularning o'rniga imzolay olmaydi
  const QB = { yuk: { qatorlar: [{ id: qid, qabul_hajm: 4, fakt_hozir: 15 }] } }, im = (k, rol, versiya = nb.versiya) => k.yoz('maydon_naryad_imzo_v1', { naryad_id: n.id, rol, versiya }), brg = kim('K', 'brigadir');
  radKod('imzosiz qabul qilib bo‘lmaydi', await ny(men, 'qabul', nb.versiya, QB), 'IMZO_KERAK'); radKod('prorab usta o‘rniga imzolay olmaydi', await im(men, 'master'), 'IMZO_ORNI_BOSHQA');
  mumkin('prorab brigadirni obyektga biriktiradi', await men.yoz('maydon_odam_biriktir_v1', { obyekt_id: o, foydalanuvchi_id: brg.id, biriktir: true })); radKod('ko‘rmagan (eski) holatiga imzo qo‘yib bo‘lmaydi', await im(usta, 'master', n.versiya), 'STALE_VERSION'); mumkin('usta imzolaydi', await im(usta, 'master')); radKod('bitta imzo yetmaydi', await ny(men, 'qabul', nb.versiya, QB), 'IMZO_KERAK'); mumkin('brigadir imzolaydi', await im(brg, 'brigadir'));
  radKod('imzolangan hajmdan boshqa hajm qabul qilinmaydi', await ny(men, 'qabul', nb.versiya, { yuk: { qatorlar: [{ id: qid, qabul_hajm: 3, fakt_hozir: 15 }] } }), 'IMZODAN_FARQLI_HAJM');
  const nk = mumkin('prorab 4 ni qabul qiladi', await ny(men, 'qabul', nb.versiya, { yuk: { qatorlar: [{ id: qid, qabul_hajm: 4, fakt_hozir: 15 }] } }));
  radKod('imzolangan narx qabuldan keyin o‘zgarmaydi', await ny(men, 'narx', nk.versiya, { yuk: { qatorlar: [{ id: qid, usta_narx: 999000 }] } }), 'NARX_QULFLANGAN');
  const nf = mumkin('naryad fakti yoziladi', await fakt(o, B, 4, { operation_id: n.fakt_operation_id })); await fakt(o, B, 4, { operation_id: n.fakt_operation_id }); teng('15 + 4 = 19 (takror qayta yozmadi)', (await faktH(B))?.[1], 19);
  const ne = mumkin('naryad faktga bog\'landi', await ny(men, 'fakt_yozildi', nk.versiya, { yuk: { akt_id: nf.akt_id } })); taqiq("prorab pulni o'zi hisoblamaydi (xarajat yozuvi)", await ny(men, 'hisobla', ne.versiya));
  teng('rahbar hisoblaydi: 4 x 100 000 = 400 000', Number(mumkin('rahbar naryadni hisoblaydi', await ny(boss, 'hisobla', ne.versiya)).xarajat_summa), 400000);

  // ── davomat va tabel; oylik summasi prorabga yopiq
  mumkin('davomat: usta 8 soat', await men.yoz('maydon_davomat_yoz_v1', { obyekt_id: o, sana: bugun, qatorlar: [{ kadr_id: kadr, soat: 8 }] })); mumkin('tabel: bugun keldi', await men.yoz('hr_tabel_saqla_v1', { oy, qatorlar: [{ kadr_id: kadr, kunlar: { [kun]: 'K' }, holat: 'qoralama' }] }));
  mumkin("oylik ekrani (tabel)", ich(await men.soro('hr_oy_v1', { oy }))); const xs = mumkin("xodimlar ro'yxati", ich(await men.soro('hr_xodimlar_v1'))); rost("ro'yxatda usta bor, 6 000 000 oyligi yo'q", /Usta Kadr/.test(JSON.stringify(xs)) && !/6000000/.test(JSON.stringify(xs)), xs);
  taqiq('oylik hisoblay olmaydi', await men.yoz('hr_oylik_v1', { oy, oylik_amal: 'hisobla' })); taqiq("to'lov yozolmaydi", await men.yoz('tolov_yoz', { shartnoma_id: S.sh, summa: 1, sana: bugun })); taqiq("to'lovlarni ko'rmaydi", await men.jadval('t2_tolov', `kompaniya_id=eq.${men.kid}`));
  taqiq("a'zo qo'sholmaydi", await men.yubor('/api/company', { action: 'member_add', login: 'yangi', rol: 'pto', ism: 'x' }));

  // ── foto-dalil: R2 o'rnida xotiradagi soxta ombor (fayl baytlari tashqariga chiqmaydi)
  const xot = new Map(); const bayt = async (b) => new Uint8Array(await new Response(b).arrayBuffer()); const meta = (k) => ({ key: k, size: xot.get(k).length, etag: 'e', checksums: {} });
  G.env.R2_CANONICAL = { put: async (k, b) => { xot.set(k, await bayt(b)); return meta(k); }, head: async (k) => (xot.has(k) ? meta(k) : null), get: async (k) => (xot.has(k) ? { ...meta(k), body: new Response(xot.get(k)).body, arrayBuffer: async () => xot.get(k).buffer } : null), delete: async (k) => { xot.delete(k); } };
  const yukla = async (k, obyekt) => { const j = new Uint8Array(200); j.set([0xff, 0xd8, 0xff, 0xe0]); const d = new FormData(); d.set('fayl', new File([j], 'a.jpg', { type: 'image/jpeg' }));
    for (const [a, b] of Object.entries({ kompaniya_id: k.kid, obyekt_id: obyekt, turi: 'foto_dalil', sha256: createHash('sha256').update(j).digest('hex'), operation_id: op() })) d.set(a, String(b));
    const u = 'https://qurai.sinov.invalid'; const r = await G.sorov(new Request(`${u}/api/hujjat-yukla?kompaniya_id=${k.kid}&obyekt_id=${obyekt}`, { method: 'POST', headers: { Origin: u, Cookie: await G.cookie(k.id) }, body: d })); return { status: r.status, j: await r.json() }; };
  const dok = mumkin('foto yuklaydi', await yukla(men, o)).document_id; const opf = op(); const ft = { amal: 'bogla', obyekt_id: o, document_id: dok, manba_turi: 'qator', manba_id: B, izoh: 'qolip' };
  mumkin('fotoni B ishiga bog\'laydi', await men.yubor('/api/foto-dalil', { ...ft, operation_id: opf })); await men.yubor('/api/foto-dalil', { ...ft, operation_id: opf });
  teng("kuzatuvchi 1 ta foto ko'radi, ish nomi bilan", mumkin("kuzatuvchi fotolarni ko'radi", await kuz.ol('/api/foto-dalil', { obyekt_id: o })).fotolar?.map((y) => [y.manba_id, y.manba_nom]), [[B, 'S-B Qolip']]);
  taqiq('begona kompaniya fotoni ko\'rmaydi', await begona.ol('/api/foto-dalil', { kompaniya_id: men.kid, obyekt_id: o }));

  // ── biriktirilmagan ikkinchi obyekt: hammasi rad bo'lishi kerak
  for (const [nom, r, nq2] of [
    ['jurnal', await men.yoz('aosr_jurnal_kun_yoz_v1', { obyekt_id: o2, sana: bugun, malumot: { ob_havo: 'ochiq' } })],
    ['davomat', await men.yoz('maydon_davomat_yoz_v1', { obyekt_id: o2, sana: bugun, qatorlar: [{ kadr_id: kadr, soat: 8 }] })],
    ['propusk', ich(await men.yubor('/api/darvoza', { amal: 'propusk', obyekt_id: o2, data: { tur: 'material', matn: 'x' } }))],
    ['fakt', await fakt(o2, D, 1), DOIRA], ['zayavka', await men.yoz('zayavka_sorov_v1', { obyekt_id: o2, nomi: 'Mix', miqdor: 1, birligi: 'kg' }), DOIRA],
    ['naryad', await men.yoz('naryad_yoz_v1', { naryad_amal: 'yarat', yuk: { obyekt_id: o2, usta_nom: 'x', qatorlar: [{ qator_id: D, hajm: 1, usta_narx: 10 }] } }), DOIRA],
    ['M-29', await men.yoz('m29_bajar_v2', { obyekt_id: o2, davr: oy, qatorlar: [{ nomi: 'Beton M300', birligi: 'm3', miqdor: 1 }], manfiyga_ruxsat: true }), DOIRA],
    ["ombor kirimi", await men.yoz('skladga_yozish', { operatsiya: 'prixod', obyekt_id: o2, nomi: 'Qum', birligi: 'm3', obyomi: 1, sana: bugun }), DOIRA],
  ]) taqiq('biriktirilmagan obyekt: ' + nom, r, nq2);
  teng('PTO (biriktirish cheklovi yoq) ikkinchi obyektga fakt yozadi', (await pto.yoz('fakt_yoz_v2', { obyekt_id: o2, sana: bugun, qatorlar: [{ qator_id: D, hajm: 1 }] })).j?.ok, true);
});
