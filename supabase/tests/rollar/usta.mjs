// MAYDON ODAMLARI — usta, brigadir, ishchi, qorovul. Har biri alohida sahnada (alohida jarayon: USTA_ROL). Umumiy qoida: faqat o'z obyekti,
// o'z naryadi va o'z oyligi; narx, smeta va F-2 summasi, boshqalarning maoshi — yopiq; o'z hajmini o'zi tasdiqlamaydi.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROL = process.env.USTA_ROL;
if (!ROL) {
  let kod = 0; for (const r of ['usta', 'brigadir', 'ishchi', 'qorovul']) {
    const p = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, USTA_ROL: r }, encoding: 'utf8', maxBuffer: 64e6 });
    process.stdout.write(p.stdout); process.stderr.write(p.stderr); kod ||= p.status ?? 1;
    if (!/^@@ROL /m.test(p.stdout)) process.stdout.write(`\n@@ROL ${JSON.stringify({ rol: r, natija: [{ rol: r, tur: 'qadam', nom: 'sahna ishga tushdi', holat: 'FAIL', tafsil: p.stderr.slice(-800) }], tashqi: [] })}\n`);
  }
  process.exit(kod);
}
const { rolSinovi } = await import('../lib/rol-sinovi.mjs');
const PUL = { nuqson: 'R-RUXSAT-2 pul ruxsati yoq rolga pul keladi: oqish faqat document.read bilan ochilgan (permission-policy.ts sukut)' };
const DOIRA = { nuqson: 'R-DOIRA-1 biriktirilmagan obyekt: usta yozuvi va obyektlar royxati doirani tekshirmaydi (E2_TENANCY_RUXSAT 3.4, 6-band)' };
const QOLDIQ_XOM = /qoldiq_hajm: num\(x\.qoldiq_hajm\)/.test(readFileSync(new URL('../../../frontend/src/lib/usta/bugungi-ishlar.ts', import.meta.url), 'utf8')); // ekran «Qoldi» ni qaysi ustundan oladi
const QOLDI = { nuqson: 'R-USTA-1 «Bugun» ekrani «Qoldi» ga smeta - F-2 ni beradi (bugungi-ishlar.ts:31), smeta - fakt emas: ish bajarilsa ham kamaymaydi' };
const OYLIK = { nuqson: 'R-ISHCHI-1 «Mening oyligim» yopiq: requestPermission company.read, sb.ts ichki tekshiruvi esa document.read talab qiladi' };

await rolSinovi(ROL, async ({ S, db, kim, mumkin, taqiq, radKod, teng, rost, one }) => {
  const asl = db.query.bind(db); db.query = (s, p, ...r) => asl(s, p?.map((v) => (typeof v === 'string' && /^"[{[]/.test(v) ? JSON.parse(v) : v)), ...r); // GET jsonb matni (lib taqlidi ikki marta o'raydi)
  const men = kim('K', ROL), boss = kim('K', 'boss'), pto = kim('K', 'pto'), prorab = kim('K', 'prorab'), K = men.kid, o = S.o;
  const kunQosh = (n) => new Date(Date.now() + 5 * 3600e3 + n * 864e5).toISOString().slice(0, 10); const bugun = kunQosh(0), oy = bugun.slice(0, 7), kun = String(Number(bugun.slice(8)));
  const soni = async (j, sh = 'true') => (await one(`select count(*)::int n from ${j} where ${sh}`)).n;
  const ich = (r) => (r.j?.natija?.ok === false ? { status: r.status, j: r.j.natija } : /\(403\)/.test(String(r.j?.error)) ? { status: 403, j: r.j } : r); // /api/sb SQL 42501 ni 200 bilan qaytaradi
  const matn = (x) => JSON.stringify(x ?? null);
  const darvoza = async (k, amal, data, obyekt_id = o, b = {}) => ich(await k.yubor('/api/darvoza', { amal, ...(obyekt_id ? { obyekt_id } : {}), ...(data ? { data } : {}), ...b }));
  const kadr = async (ism, k, profil) => mumkin('boss xodim qiladi: ' + ism, await boss.yoz('hr_xodim_saqla_v1', { profil: { ism, lavozim: profil.rol, foydalanuvchi_id: k?.id ?? null, grafik: 6, qabul_sana: '2026-01-01', ...profil }, obyektlar: [{ obyekt_id: o, ulush_foiz: 100 }] })).kadr_id;
  const biriktir = async (k) => mumkin('boss obyektga biriktiradi: ' + k.nom, await boss.yoz('mindmap_masul', { obyekt_id: o, foydalanuvchi_id: k.id, ruxsat: 'write' }));
  const o2 = mumkin('PTO ikkinchi obyekt ochadi', await pto.yoz('obyekt_yarat', { nom: 'Ikkinchi obyekt', loyiha_id: S.loyiha })).obyekt_id;

  // ── hammasiga umumiy: pul, narx, boshqalarning maoshi va buyruqlar yopiq
  const yopiq = async () => {
    for (const [nom, j, f] of [["to'lovlar", 't2_tolov'], ['xarajatlar', 't2_xarajat'], ['smeta narxlari', 't2_daraxt', `&obyekt_id=eq.${o}`], ['F-2 qatorlari', 't2_akt_qator', ''], ['narxlar', 't2_narx', '']]) taqiq("ko'rmaydi: " + nom, await men.jadval(j, `kompaniya_id=eq.${K}${f ?? ''}`));
    taqiq('hajm jadvalida pul ustuni bilan filtr ham yopiq', await men.jadval('t2_qator_holat', `obyekt_id=eq.${o}&smeta_summa=gt.0`));
    const jadvali = ich(await men.soro('hr_oy_v1', { oy })); if (ROL === 'brigadir') rost("tabel jadvali ochiq, lekin maoshsiz", jadvali.j?.ok && !/7777777|6000000/.test(matn(jadvali.j)), jadvali.j); else taqiq('tabel va oylik jadvali (hamma xodim) yopiq', jadvali);
    const n0 = await soni('t2_audit_log'); const qa = S.ishA.id;
    for (const [nom, amal, b] of [['fakt', 'fakt_yoz_v2', { obyekt_id: o, sana: bugun, qatorlar: [{ qator_id: qa, hajm: 1 }] }], ['F-2', 'akt_yarat_v2', { obyekt_id: o, oy: '2026-12-01', raqam: 'X', qatorlar: [{ qator_id: qa, certified_quantity: 1, price_intentionally_absent: true }] }],
      ['narx', 'narx_belgila', { nom: 'Beton M300', birlik: 'm3', narx: 1 }], ["to'lov", 'tolov_yoz', { shartnoma_id: S.sh, summa: 1, sana: bugun }], ['oylik', 'hr_oylik_v1', { oy, oylik_amal: 'hisobla' }],
      ['ombor chiqimi', 'skladga_yozish', { operatsiya: 'rasxod', obyekt_id: o, nomi: 'Beton M300', birligi: 'm3', obyomi: 1, sana: bugun }], ['naryad berish', 'naryad_yoz_v1', { naryad_amal: 'yarat', yuk: { obyekt_id: o, usta_nom: 'x', qatorlar: [{ qator_id: qa, hajm: 1, usta_narx: 1 }] } }]]) taqiq('yozolmaydi: ' + nom, await men.yoz(amal, b));
    teng('raddan keyin auditda yangi yozuv yoq', await soni('t2_audit_log'), n0);
  };

  if (ROL === 'usta' || ROL === 'brigadir') {
    const sherik = kim('K', ROL === 'usta' ? 'brigadir' : 'usta'); const C = S.ishC.id, B = S.ishB.id;
    // ── «Bugun» ekrani: obyekt ishlari (hajm, pulsiz), o'z qoralamalari, o'z naryadlari
    await biriktir(men); const k1 = await kadr('Men', men, { rol: ROL, baza_turi: 'oylik', baza_summa: 6000000 }); await kadr('Boshqa', null, { rol: 'usta', baza_turi: 'oylik', baza_summa: 7777777 });
    const h = mumkin('ishlar: hajmi bilan', await men.jadval('t2_qator_holat', `obyekt_id=eq.${o}&tur=eq.bl`)).qatorlar; teng('C: smeta 8, fakt 0, qoldiq 8', ['smeta_hajm', 'fakt_hajm', 'qoldiq_hajm'].map((x) => h.find((q) => q.qator_id === C)?.[x]), [8, 0, 8]); rost("ishlar ro'yxatida narx va summa maydoni yo'q", !/narx|summa/.test(matn(h)), h);
    // ── bajardim -> qoralama -> prorab navbati
    const opq = crypto.randomUUID(); const qb = { obyekt_id: o, sana: bugun, qatorlar: [{ qator_id: C, hajm: 2 }], izoh: 'terdik' };
    mumkin('bugun 2 m3 terdim', await men.yoz('usta_fakt_qoralama_v1', { ...qb, operation_id: opq })); mumkin('takror operation_id', await men.yoz('usta_fakt_qoralama_v1', { ...qb, operation_id: opq })); teng('takror: bazada bitta qoralama, fakt hali 0', [await soni('t2_usta_fakt_qoralama'), Number((await one(`select fakt_hajm::float8 f from t2_qator_holat where qator_id = $1`, [C])).f)], [1, 0]);
    radKod('40 kun oldingi sana qabul qilinmaydi', await men.yoz('usta_fakt_qoralama_v1', { ...qb, sana: kunQosh(-40) }), 'SANA_NOTOGRI'); radKod('ertadan keyingi sana ham', await men.yoz('usta_fakt_qoralama_v1', { ...qb, sana: kunQosh(2) }), 'SANA_NOTOGRI');
    const nav = mumkin("prorab navbatida ko'rinadi", await prorab.jadval('t2_usta_fakt_qoralama', `kompaniya_id=eq.${K}&holat=eq.qoralama`)).qatorlar; teng('navbatda bitta: 2 m3, yozgani men', nav.map((q) => [Number(q.hajm), q.yozgan_actor_id]), [[2, men.id]]);
    taqiq("o'z hajmini o'zi tasdiqlay olmaydi", await men.yoz('usta_fakt_qaror_v1', { idlar: nav.map((q) => q.id), qaror: 'tasdiqlangan' })); mumkin('prorab tasdiqlaydi', await prorab.yoz('usta_fakt_qaror_v1', { idlar: nav.map((q) => q.id), qaror: 'tasdiqlangan' }));
    const c2 = (await men.jadval('t2_qator_holat', `obyekt_id=eq.${o}&tur=eq.bl`)).j.qatorlar.find((q) => q.qator_id === C); teng("«Meniki»: tasdiqlangan; ish fakti 2", [(await men.jadval('t2_usta_fakt_qoralama', `kompaniya_id=eq.${K}&yozgan_actor_id=eq.${men.id}`)).j.qatorlar?.[0]?.holat, c2.fakt_hajm], ['tasdiqlangan', 2]);
    teng("«Bugun» ekranidagi «Qoldi»: 8 - 2 = 6", QOLDIQ_XOM ? c2.qoldiq_hajm : c2.smeta_hajm - c2.fakt_hajm, 6, QOLDI);
    const zid = mumkin("material so'raydi", await men.yoz('usta_zayavka_v1', { obyekt_id: o, nomi: 'Mix', miqdor: 3, birlik: 'kg' })).id; taqiq("o'z so'rovini tasdiqlay olmaydi", await men.yoz('zayavka_tasdiq_v1', { zayavka_id: zid, qaror: 'tasdiq' }));
    teng("prorab so'rovni ko'radi: 3 kg", (await prorab.jadval('t2_zayavka_royxat', `kompaniya_id=eq.${K}`)).j.qatorlar?.map((z) => [z.id, z.miqdor, z.birlik]), [[zid, 3, 'kg']]);
    // ── naryad: faqat o'ziniki
    const ber = async (k, usta_narx) => mumkin('prorab naryad beradi: ' + k.nom, await prorab.yoz('naryad_yoz_v1', { naryad_amal: 'yarat', yuk: { obyekt_id: o, usta_nom: k.nom, usta_foydalanuvchi_id: k.id, davr_dan: bugun, davr_gacha: bugun, qatorlar: [{ qator_id: B, hajm: 2, usta_narx, fakt_boshida: 12 }] } }));
    const n1 = await ber(men, 100000), n2 = await ber(sherik, 90000); const ol = async (b, f) => ich(await men.soro('naryad_ol_v1', { bolim: b, filtr: f }));
    const roy = mumkin("naryadlarim ro'yxati", await ol('royxat', {})); rost("ro'yxatda faqat meniki (reja 2 x 100 000 = 200 000), sherikniki (180 000) yo'q", /200000/.test(matn(roy)) && !/180000|90000/.test(matn(roy)), roy);
    taqiq("sherik naryadini id bilan ham ocholmaydi", await ol('bitta', { id: n2.id })); const qid = mumkin("o'z naryadini ochadi", await ol('bitta', { id: n1.id })).natija?.naryad?.qatorlar?.[0]?.id ?? (await one('select id from t2_naryad_qator where naryad_id = $1', [n1.id])).id;
    const baj = (n, q, hajm) => men.yoz('naryad_usta_bajarildi_v1', { naryad_amal: 'bajarildi', naryad_id: n.id, kutilgan_versiya: n.versiya, qatorlar: [{ id: q, bajarilgan_hajm: hajm }], tugadi: true });
    const q2 = (await one('select id from t2_naryad_qator where naryad_id = $1', [n2.id])).id; radKod("sherik naryadini bajarildi deya olmaydi", await baj(n2, q2, 1), 'USTA_EMAS');
    const nb = mumkin('bajardim: 2 m2', await baj(n1, qid, 2)); taqiq("o'z naryadini o'zi qabul qilolmaydi", await men.yoz('naryad_yoz_v1', { naryad_amal: 'qabul', naryad_id: n1.id, kutilgan_versiya: nb.versiya, yuk: { qatorlar: [{ id: qid, qabul_hajm: 2, fakt_hozir: 12 }] } }));
    // qabul imzosi: naryadda ikki imzo bor (usta va brigadir) — bitta odam ikkalasini qo'ya olmasin
    const imzo = (rol) => men.yoz('maydon_naryad_imzo_v1', { naryad_id: n1.id, rol }); const oz = ROL === 'usta' ? 'master' : 'brigadir'; mumkin("o'z imzosini qo'yadi: " + oz, await imzo(oz));
    rost("ikkinchi (birovning) imzoni qo'ya olmaydi", (await imzo(oz === 'master' ? 'brigadir' : 'master')).j?.ok === false, 'ikkala imzo bitta odamdan qabul qilindi', { nuqson: "R-USTA-2 t2_maydon_naryad_imzo_v1 imzolovchi rolini va ikki imzo ikki odamdan ekanini tekshirmaydi" });
    // ── davomat/tabel: brigadirga ruxsat berilgan (hr.tabel.write), ustaga yo'q
    const dav = await men.yoz('maydon_davomat_yoz_v1', { obyekt_id: o, sana: bugun, qatorlar: [{ kadr_id: k1, soat: 8 }] }); const tab = (k) => k.yoz('hr_tabel_saqla_v1', { oy, qatorlar: [{ kadr_id: k1, kunlar: { [kun]: 'K' }, holat: 'qoralama' }] });
    if (ROL === 'brigadir') { mumkin('brigadir davomat yozadi', dav); const br = mumkin('brigada tuzadi', await men.yoz('maydon_brigada_saqla_v1', { nom: 'Birinchi brigada', brigadir_kadr_id: k1 })); mumkin("brigadaga a'zo qo'shadi", await men.yoz('maydon_brigada_azo_v1', { brigada_id: br.id, kadr_id: k1, amal_turi: 'qosh', sana: bugun }));
      mumkin('brigadir tabel yozadi', await tab(men), { nuqson: "R-SHLYUZ-1 sb-yoz ikkinchi darvozasi write-command-policy o'rniga nom bo'yicha eski ruxsatni so'raydi" });
      const xs = mumkin("brigadir xodimlar ro'yxatini ko'radi", ich(await men.soro('hr_xodimlar_v1'))); rost("lekin birovning maoshi (7 777 777) yo'q", !/7777777|6000000/.test(matn(xs)), xs);
    } else { taqiq('usta davomat yozolmaydi', dav); taqiq('usta tabel yozolmaydi', await tab(men)); taqiq("usta xodimlar ro'yxatini (hr) ko'rmaydi", ich(await men.soro('hr_xodimlar_v1'))); }
    // ── o'z oyligi: 6 000 000 / 27 ish kuni x 1 kun = 222 222,22 (dekabr 2026, 6 kunlik)
    mumkin('prorab tabel: men bugun keldim', await tab(prorab)); const oyl = mumkin("«Mening oyligim»", ich(await men.soro('hr_men_v1', { oy }))); rost("o'z bazasi 6 000 000 bor, birovniki 7 777 777 yo'q", /6000000/.test(matn(oyl)) && !/7777777/.test(matn(oyl)), oyl);
    if (oy === '2026-12') rost('bir kunlik haq 222 222,22', /222222\.22/.test(matn(oyl)), oyl);
    // ── pul sizib chiqishi (document.read): mavjud yo'llar
    mumkin('boss eski kadr kartasi (maosh bilan)', await boss.yoz('kadr_mustaqil_yarat', { ism_sharif: 'Eski Karta', lavozim: 'usta', oylik_maosh: 8888888 }));
    for (const [nom, r, iz] of [['shartnoma summasi (1 000 000 000)', await men.jadval('t2_shartnoma', `kompaniya_id=eq.${K}`), /"summa_bez_nds":1000000000/], ["birovning oyligi (kadrlar ro'yxati)", await men.jadval('t2_kadr_royxat', `kompaniya_id=eq.${K}`), /8888888/],
      ['ombor xarid narxi (500 000)', await men.jadval('t2_sklad_harakat', `kompaniya_id=eq.${K}`), /"narx":500000/], ['loyiha byudjeti (mindmap)', await men.soro('mindmap_grafi'), /"byudjet":1000000000/], ['F-2 summasi (hujjat nazorati)', await men.ol('/api/hujjat-nazorat', { amal: 'nakopitelniy', obyekt_id: o }), /22560000/],
      ['AI konteksti: F-2 va smeta summasi', await men.soro('ai_kontekst', { obyekt_id: o }), /22560000/]]) rost("pul ko'rinmaydi: " + nom, !iz.test(matn(r.j)), { status: r.status, topildi: matn(r.j).match(iz)?.[0] }, PUL);
    // ── ikkinchi obyekt unga begona
    taqiq('begona obyekt: qoralama', await men.yoz('usta_zayavka_v1', { obyekt_id: o2, nomi: 'Mix', miqdor: 1, birlik: 'kg' }), DOIRA); taqiq('begona obyekt: maydon ekrani', ich(await men.soro('maydon_ol_v1', { bolim: 'brigadalar', filtr: { obyekt_id: o2 } })));
    teng("obyektlar ro'yxatida faqat o'zining obyekti", (await men.jadval('t2_obyekt_jami', `kompaniya_id=eq.${K}`)).j.qatorlar?.map((x) => x.id ?? x.obyekt_id), [o], DOIRA);
    await yopiq(); return;
  }

  if (ROL === 'ishchi') {
    rost('karta ulanmaguncha darvoza yozuvi yoq', (await darvoza(men, 'yoz', { tur: 'hodisa', matn: 'x' })).j?.ok === false);
    const k1 = await kadr('Ishchi Men', men, { rol: 'ishchi', baza_turi: 'kunlik', baza_summa: 200000 }); await kadr('Boshqa', null, { rol: 'usta', baza_turi: 'oylik', baza_summa: 7777777 });
    const m = mumkin('«Men» ekrani (QR, obyektlarim)', await darvoza(men, 'men', null, null)); rost("faqat o'z obyekti", !matn(m).includes('Ikkinchi obyekt') && matn(m).includes('Ishchi Men'), m);
    const oph = crypto.randomUUID(), hb = { tur: 'hodisa', matn: "Panjara yo'q" }; mumkin('xavfni xabar qiladi', await darvoza(men, 'yoz', hb, o, { operation_id: oph })); await darvoza(men, 'yoz', hb, o, { operation_id: oph }); teng('takror: bitta yozuv', await soni('t2_dv_yozuv', `tur = 'hodisa'`), 1);
    rost('prorab darvoza jurnalida xavfni ko\'radi', matn(mumkin('prorab darvoza ekrani', await darvoza(prorab, 'holat', null))).includes("Panjara yo'q"));
    taqiq("ishchi mashina kirimini yozolmaydi", await darvoza(men, 'yoz', { tur: 'mashina_kirdi', raqam: '01A111BB' })); taqiq('begona obyektga hodisa yozolmaydi', await darvoza(men, 'yoz', hb, o2)); taqiq('propusk berolmaydi', await darvoza(men, 'propusk', { tur: 'material', matn: 'x' }));
    mumkin('prorab tabel: ishchi keldi', await prorab.yoz('hr_tabel_saqla_v1', { oy, qatorlar: [{ kadr_id: k1, kunlar: { [kun]: 'K' }, holat: 'qoralama' }] }));
    const r = ich(await men.soro('hr_men_v1', { oy })); mumkin("«Mening oyligim» ochiladi", r, OYLIK); rost("birovning maoshi ko'rinmaydi", !/7777777/.test(matn(r.j)));
    const bz = await one('select t2_hr_men_v1($1, $2, $3) j', [K, men.id, oy]).catch((e) => ({ xato: e.message })); rost("bazada RPC ishchiga o'z kunini beradi: 1 kun x 200 000", /200000/.test(matn(bz.j)), bz);
    taqiq("obyekt ishlari ro'yxati yopiq", await men.jadval('t2_qator_holat', `obyekt_id=eq.${o}&tur=eq.bl`)); taqiq('qoralama yozolmaydi', await men.yoz('usta_fakt_qoralama_v1', { obyekt_id: o, sana: bugun, qatorlar: [{ qator_id: S.ishC.id, hajm: 1 }] })); taqiq("shartnomalar yopiq", await men.jadval('t2_shartnoma', `kompaniya_id=eq.${K}`)); taqiq("kadrlar ro'yxati yopiq", await men.jadval('t2_kadr_royxat', `kompaniya_id=eq.${K}`));
    await yopiq(); return;
  }

  // ── QOROVUL: biriktirilgach darvoza jurnali; propusksiz material chiqmaydi
  const q0 = mumkin('«Darvoza» ekrani', await darvoza(men, 'holat', null, null)); teng("biriktirilmaguncha obyekt yo'q", (q0.natija ?? q0).obyektlar, []); taqiq('biriktirilmaguncha yozolmaydi', await darvoza(men, 'yoz', { tur: 'aylanma' }));
  mumkin('prorab qorovulni biriktiradi', await darvoza(prorab, 'biriktir', { foydalanuvchi_id: men.id, bor: true })); const q1 = mumkin("«Darvoza» ekrani (biriktirilgan)", await darvoza(men, 'holat', null)); rost("obyekt bor, pul maydoni yo'q", matn(q1).includes('Sinov obyekt') && !/narx|summa|byudjet/i.test(matn(q1)), q1);
  const y = (d, b) => darvoza(men, 'yoz', d, o, b); const opm = crypto.randomUUID(); mumkin('mashina kirdi', await y({ tur: 'mashina_kirdi', raqam: '01A111BB' }, { operation_id: opm })); await y({ tur: 'mashina_kirdi', raqam: '01A111BB' }, { operation_id: opm }); teng('takror: bitta kirim', await soni('t2_dv_yozuv', `tur = 'mashina_kirdi'`), 1);
  mumkin('mashina chiqdi (kirimga bog\'langan)', await y({ tur: 'mashina_chiqdi', bog_operation_id: opm })); mumkin('mehmon kirdi', await y({ tur: 'mehmon_kirdi', ism: 'Aliyev' })); mumkin('ishchi sanog\'i: 12', await y({ tur: 'ishchi_sanoq', soni: 12 })); mumkin('aylanma', await y({ tur: 'aylanma' }));
  radKod('propusksiz material chiqmaydi', await y({ tur: 'material_chiqdi', matn: 'Taxta' }), 'PROPUSK_KERAK'); taqiq("propuskni o'zi bera olmaydi", await darvoza(men, 'propusk', { tur: 'material', matn: 'Taxta' }));
  const p = mumkin('prorab propusk beradi', await darvoza(prorab, 'propusk', { tur: 'material', matn: 'Taxta 10 dona' })); const pid = (p.natija ?? p).id; mumkin('propusk bilan chiqdi', await y({ tur: 'material_chiqdi', manba_tur: 'ruxsat', manba_id: pid })); rost('bitta propusk bilan ikkinchi marta chiqmaydi', (await y({ tur: 'material_chiqdi', manba_tur: 'ruxsat', manba_id: pid })).j?.ok === false);
  rost("prorab jurnalda ko'radi: mashina va 12 ishchi", /01A111BB/.test(matn(mumkin('prorab darvoza ekrani', await darvoza(prorab, 'holat', null))))); taqiq('begona obyekt darvozasiga yozolmaydi', await darvoza(men, 'yoz', { tur: 'aylanma' }, o2)); taqiq('begona kompaniya qorovuli yozolmaydi', await darvoza(kim('B', 'boss'), 'yoz', { tur: 'aylanma' }, o, { kompaniya_id: K }));
  const kq = await kadr('Qorovul Men', men, { rol: 'boshqa', lavozim: 'qorovul', baza_turi: 'oylik', baza_summa: 3000000 }); rost('kadr kartasi bor', kq > 0); mumkin("«Mening oyligim» ochiladi", ich(await men.soro('hr_men_v1', { oy })), OYLIK);
  taqiq("shartnomalar yopiq", await men.jadval('t2_shartnoma', `kompaniya_id=eq.${K}`)); taqiq("obyekt ishlari yopiq", await men.jadval('t2_qator_holat', `obyekt_id=eq.${o}&tur=eq.bl`)); await yopiq();
});
