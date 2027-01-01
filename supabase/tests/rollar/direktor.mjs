// DIREKTOR (boss): F-2 zanjiri, qaytarish, bekor qilish, ish taqsimoti (korporativ rejim), a'zolar, panel raqamlari.
// (Rahbar roli: rahbar.mjs.)
// Dekabr F-2 (A 3 m3, resurslari bilan): 1 530 000 + 3 600 000 + 150 000 = 5 280 000; qoplama narxsiz.
import { rolSinovi } from '../lib/rol-sinovi.mjs';
import { kaskad, nkBirlash, matn } from '../lib/pto-oracle.mjs';
import { f2Obyekt, OYLAR } from './yordam/f2-obyekt.mjs';

const T = (s) => BigInt(s) * 100n; const son = (x) => (x == null ? null : Number(x)); const kop = (x) => Math.round(x * 100) / 100;
const ustama = (chel, mat) => { const k = kaskad({ chel: T(chel), mat: T(mat) }, nkBirlash()); return [k.ustamasiz, k.itogo4, k.qqs_bilan].map((x) => Number(matn(x))); };
const NOY = ustama(300000, 22260000), DEK = ustama(150000, 5130000);

await rolSinovi('boss', async (c) => {
  const { S, G, kim, mumkin, taqiq, radKod, teng, otkazildi, qadam, one } = c; const K = S.K.id;
  const men = kim('K', 'boss'), pto = kim('K', 'pto'), admin = kim('K', 'admin'), prorab = kim('K', 'prorab'), bux = kim('K', 'bugalter');
  const D = await f2Obyekt(c); const { O, A, sh } = D;
  await D.ok('fakt', await prorab.yoz('fakt_yoz_v2', { obyekt_id: O, sana: '2026-12-05', qatorlar: [{ qator_id: A, hajm: 3 }] }));
  const yangi = async (oy, raqam) => D.ok('F-2', await pto.yoz('akt_yarat_v2', { obyekt_id: O, oy, raqam, qatorlar: await D.qur([[A, 3]]) })).akt_id;
  const holati = async (id) => (await one(`select lifecycle_status s from t2_akt where id = $1`, [id])).s;
  const panel = async (o = men) => (await o.soro('rahbar_panel_v1', {})).j.natija; const sahifa = async (o = men) => (await o.ol('/api/boss-dashboard')).j;
  const raqamlar = async () => { const p = await panel(), s = await sahifa(); return { panel: ['ustamasiz', 'ustamali', 'qqs_bilan'].map((k) => son(p.kartalar.bajarildi.davr[k])), sahifa: son(s.executive.totals.approved_known), aktlar: s.executive.totals.approved_count, qoralama: s.executive.totals.draft_count + s.executive.totals.review_count, tolandi: son(p.kartalar.tolandi.jami) ?? 0 }; };
  const farq = (a, b) => ({ panel: a.panel.map((x, i) => kop(b.panel[i] - x)), sahifa: b.sahifa - a.sahifa, aktlar: b.aktlar - a.aktlar, tolandi: b.tolandi - a.tolandi });

  await qadam('F-2 tasdiqlash zanjiri', async () => {
    const f2 = await yangi(OYLAR.dek, 'SH-2/12'); const r0 = await raqamlar();
    radKod("yuborilmagan F-2 tekshirilmaydi", await D.holat(men, f2, 'checked'), 'INVALID_LIFECYCLE_TRANSITION');
    await D.ok('yuborish', await D.holat(pto, f2, 'submitted')); const v = await D.versiya(f2);
    mumkin('direktor tekshiradi', await men.yoz('akt_lifecycle_transition_v1', { akt_id: f2, to_status: 'checked', kutilgan_versiya: v }));
    radKod('eskirgan versiya bilan tasdiqlamaydi', await men.yoz('akt_lifecycle_transition_v1', { akt_id: f2, to_status: 'approved', kutilgan_versiya: v }), 'STALE_VERSION');
    radKod('sababsiz qaytarmaydi', await D.holat(men, f2, 'rejected'), 'REASON_REQUIRED');
    mumkin('sababi bilan PTO ga qaytaradi', await D.holat(men, f2, 'rejected', { sabab: 'hajm qayta sanalsin' }));
    mumkin('PTO qaytarilganini tuzatib yana yuboradi', await D.holat(pto, f2, 'submitted')); mumkin('direktor yana tekshiradi', await D.holat(men, f2, 'checked'));
    teng('tasdiqlanmagan F-2 panelga kirmaydi', farq(r0, await raqamlar()), { panel: [0, 0, 0], sahifa: 0, aktlar: 0, tolandi: 0 });
    const b = { akt_id: f2, to_status: 'approved', kutilgan_versiya: await D.versiya(f2), operation_id: crypto.randomUUID() };
    mumkin('direktor tasdiqlaydi', await men.yoz('akt_lifecycle_transition_v1', b)); teng('takror bosish ikkinchi tasdiq yozmaydi', [(await men.yoz('akt_lifecycle_transition_v1', b)).j.retry, (await one(`select count(*)::int n from t2_akt_holat_tarix where akt_id = $1 and to_status = 'approved'`, [f2])).n], [true, 1]);
    teng('tarixda sabab va kim qilgani bor', (await men.soro('akt_lifecycle_history_v1', { akt_id: f2 })).j.natija.map((x) => [x.to_status, x.actor_id]), [['submitted', pto.id], ['checked', men.id], ['rejected', men.id], ['submitted', pto.id], ['checked', men.id], ['approved', men.id]]);
    const r1 = await raqamlar(); teng('panel aynan shu F-2 ga oshdi: 5 280 000 va ustamasi', farq(r0, r1), { panel: DEK, sahifa: 5280000, aktlar: 1, tolandi: 0 });
    const p = (await panel()).obyektlar.find((x) => x.obyekt_id === O).f2; teng('obyekt F-2 si ikki oy: 27 840 000 va ustamali', [son(p.ustamasiz), son(p.ustamali)], [27840000, kop(NOY[1] + DEK[1])]);
    radKod("sababsiz bekor qilmaydi", await D.holat(men, f2, 'cancelled'), 'REASON_REQUIRED');
    mumkin('tasdiqlangan F-2 ni sababi bilan bekor qiladi', await D.holat(men, f2, 'cancelled', { sabab: 'hajm xato' })); teng('bekordan keyin panel avvalgi holiga qaytdi', farq(r0, await raqamlar()), { panel: [0, 0, 0], sahifa: 0, aktlar: 0, tolandi: 0 });
    await D.ok('F-3', await bux.yubor('/api/hujjat-nazorat', { amal: 'forma3-yarat', obyekt_id: O, shartnoma_id: sh, loyiha_id: S.loyiha, davr_boshi: OYLAR.noy, davr_oxiri: '2026-11-30', akt_ids: [D.f2n], raqam: 'F3-2/11' }));
    radKod("Forma-3 ga kirgan F-2 ni bekor qilmaydi", await D.holat(men, D.f2n, 'cancelled', { sabab: 'x' }), 'DEPENDENTS_EXIST');
  });

  await qadam("to'lov raqami panelda", async () => {
    const r0 = await raqamlar(); mumkin("direktor to'lov yozadi", await men.yoz('tolov_yoz', { shartnoma_id: sh, obyekt_id: O, summa: 9000000, tur: 'tolov', sana: '2026-12-15' }));
    mumkin('qaytarim yozadi', await men.yoz('tolov_yoz', { shartnoma_id: sh, obyekt_id: O, summa: 1000000, tur: 'qaytarim', sana: '2026-12-16' })); const r1 = await raqamlar();
    teng("panelda to'langan 9 000 000 - 1 000 000", farq(r0, r1).tolandi, 8000000); teng("direktor sahifasida ham shu", son((await sahifa()).moliya.jami_tolangan), 8000000);
    const s = await sahifa(); teng('sahifadagi F-2 va shartnoma soni bazadagidek (0 emas)', [s.f2.soni, s.shartnoma.soni], [2, 2], { nuqson: "R-BOSS-1 t2_boss_decision_v1 javobida f2 va shartnoma soni qotirilgan 0 (ekran hozir executive dan o'qiydi)" });
    const q = (await panel()).kartalar.debitor.qiymat; teng('buyurtmachi qarzi ikki joyda bir xil', son(s.moliya.jami_debitor), q == null ? null : son(q), { nuqson: "R-BUGALTER-4 sahifadagi jami_debitor F-2 ni ustamasiz va QQS siz oladi, to'lovni QQS bilan: panel bilan mos emas" });
  });

  await qadam("ish taqsimoti ('korporativ')", async () => {
    taqiq("PTO tasdiq rejimini o'zgartirmaydi", await pto.yubor('/api/kompaniya-sozlama', { kalit: 'f2.tasdiq_rejimi', qiymat: 'shaxsiy' }));
    mumkin('korporativ rejimni yoqadi', await men.yubor('/api/kompaniya-sozlama', { kalit: 'f2.tasdiq_rejimi', qiymat: 'korporativ' }));
    const f2 = await yangi('2026-12-01', 'SH-2/12k'); await D.ok('yuborish', await D.holat(men, f2, 'submitted'));
    radKod("yuborgan odam o'zi tekshirmaydi", await D.holat(men, f2, 'checked'), 'SOD_TEKSHIRUVCHI_YUBORUVCHI'); await D.ok('tekshirish', await D.holat(pto, f2, 'checked'));
    radKod('tekshirgan odam tasdiqlamaydi', await D.holat(pto, f2, 'approved'), 'SOD_TASDIQLOVCHI_TAKRORLANDI'); radKod('yuborgan odam ham tasdiqlamaydi', await D.holat(men, f2, 'approved'), 'SOD_TASDIQLOVCHI_TAKRORLANDI');
    teng('radlardan keyin holat checked', await holati(f2), 'checked'); mumkin('uchinchi odam tasdiqlaydi', await D.holat(admin, f2, 'approved'));
    mumkin('shaxsiy rejimga qaytaradi', await men.yubor('/api/kompaniya-sozlama', { kalit: 'f2.tasdiq_rejimi', qiymat: 'shaxsiy' }));
  });

  await qadam("a'zolar", async () => {
    const qosh = { action: 'member_add', login: 'sinov_yangi', rol: 'pto', ism: 'Sinov Yangi', operation_id: crypto.randomUUID() }; const az = mumkin("xodim qo'shadi", await men.yubor('/api/company', qosh));
    teng('takror bosish ikkinchi xodim ochmaydi', (await men.yubor('/api/company', qosh)).j.azolik_id, az.azolik_id); radKod("bor xodim yana qo'shilmaydi", await men.yubor('/api/company', { ...qosh, operation_id: crypto.randomUUID() }), 'ALREADY_MEMBER');
    const xodim = kim(az.foydalanuvchi_id, K); const fakt = () => xodim.yoz('fakt_yoz_v2', { obyekt_id: O, sana: '2026-12-21', qatorlar: [{ qator_id: A, hajm: 0.5 }] });
    mumkin('yangi PTO darrov fakt yoza oladi', await fakt()); mumkin('rolini kuzatuvchiga tushiradi', await men.yubor('/api/company', { action: 'member_role', azolik_id: az.azolik_id, rol: 'kuzatuvchi' }));
    taqiq('roli tushgan xodim endi yozmaydi', await fakt()); radKod("platforma egasi rolini bera olmaydi", await men.yubor('/api/company', { action: 'member_role', azolik_id: az.azolik_id, rol: 'superadmin' }), 'ROLE_INVALID');
    mumkin("ishdan bo'shaganini chiqaradi", await men.yubor('/api/company', { action: 'member_remove', azolik_id: az.azolik_id })); taqiq("chiqarilgan xodim o'qimaydi ham", await xodim.jadval('t2_obyekt', `kompaniya_id=eq.${K}`));
    const x = (await one(`select id from t2_azolik where kompaniya_id = $1 and rol = 'pto'`, [S.X.id])).id;
    taqiq("begona kompaniya xodimining rolini o'zgartirmaydi", await men.yubor('/api/company', { action: 'member_role', azolik_id: x, rol: 'kuzatuvchi' })); taqiq("begona kompaniyaga xodim qo'shmaydi", await men.yubor('/api/company', { action: 'member_add', kompaniya_id: S.X.id, login: 'sinov_w', rol: 'pto' }));
    teng('begona xodim roli joyida', (await one(`select rol, holat from t2_azolik where id = $1`, [x])), { rol: 'pto', holat: 'faol' });
    // Omborchi, usta va boshqa kasblar taklif havolasi bilan qo'shiladi (KompaniyaPage). Server sozlamasi sukut bo'yicha o'chiq — sinovda yoqamiz.
    radKod("omborchini to'g'ridan qo'shish yopiq", await men.yubor('/api/company', { action: 'member_add', login: 'sinov_o', rol: 'omborchi' }), 'ROLE_INVALID');
    Object.assign(G.env, { KIRISH_TAKLIF_YOQILGAN: '1', KIRISH_KOD_KALIT: 'sinov-uchun-uydirma-kalit-9876543210' });
    const tk = mumkin('omborchiga taklif havolasi beradi', await men.yubor('/api/kirish-taklif', { amal: 'yarat', ism: 'Sinov Omborchi', telefon: '+998900000001', rol: 'omborchi' }));
    teng("taklif a'zolik emas: qabul qilinmaguncha omborchi bitta", [!!tk.havola, (await one(`select count(*)::int n from t2_azolik where kompaniya_id = $1 and rol = 'omborchi' and holat = 'faol'`, [K])).n], [true, 1]);
    otkazildi("omborchi havola orqali parol qo'yib kirishi", "pgcrypto (crypt/gen_salt) PGlite sinov bazasida yo'q: 42883");
    taqiq("rahbar xodim taklif qilmaydi", await kim('K', 'rahbar').yubor('/api/kirish-taklif', { amal: 'yarat', ism: 'X', telefon: '+998900000002', rol: 'omborchi' }));
    const azo = async (r) => (await one(`select id from t2_azolik where kompaniya_id = $1 and foydalanuvchi_id = $2`, [K, S.u[r]])).id;
    mumkin('adminni chiqaradi', await men.yubor('/api/company', { action: 'member_remove', azolik_id: await azo('admin') }));
    radKod("yagona direktor o'zini chiqara olmaydi", await men.yubor('/api/company', { action: 'member_remove', azolik_id: await azo('boss') }), 'LAST_DIRECTOR'); radKod("yagona direktor rolini tushira olmaydi", await men.yubor('/api/company', { action: 'member_role', azolik_id: await azo('boss'), rol: 'pto' }), 'LAST_DIRECTOR');
  });

  await qadam('begona kompaniya', async () => {
    const x = kim('X', 'boss'); taqiq("begona direktor F-2 ni bekor qilmaydi", await D.holat(x, D.f2n, 'cancelled', { sabab: 'x' })); taqiq("begona direktor panelni ko'rmaydi", await x.soro('rahbar_panel_v1', { kompaniya_id: K }));
    taqiq("begona direktor sahifani ko'rmaydi", await x.ol('/api/boss-dashboard', { kompaniya_id: K })); teng("begona direktorning o'z paneli bo'sh", (await panel(x)).obyektlar.length, 0); teng('noyabr F-2 tasdiqligicha', await holati(D.f2n), 'approved');
  });
});
