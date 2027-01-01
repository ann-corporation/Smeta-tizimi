// PLANYORKA BAYONI (20270304130000): obyekt egasi yozadi, buyurtmachi / nazorat / subpudratchi ko'radi, qaror = mavjud t2_topshiriq, kechikkani birinchi ekranda.
// Hamma migratsiya yuklangan toza bazada HAQIQIY funksiyalar bilan (stub yo'q). Sintetik ma'lumot. PLB_SNAP - (ixtiyoriy) tayyor baza nusxasi.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/planyorka-pglite.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';
const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const NOM = '20270304130000_t2_planyorka_v1';
const mig = (t = '') => readFileSync(new URL(`../migrations/${NOM}${t}.sql`, import.meta.url), 'utf8');
const SNAP = process.env.PLB_SNAP;
let db;
if (SNAP && existsSync(SNAP)) db = new PGlite({ loadDataDir: new Blob([readFileSync(SNAP)]) });
else {
  db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270304129999' });
  if (SNAP) writeFileSync(SNAP, Buffer.from(await (await db.dumpDataDir('none')).arrayBuffer()));
}
await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args))).r; };
let n = 0;
const teng = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('  ok ' + m); };
const rad = async (p, m) => { await assert.rejects(p, (e) => e.code === '42501', m); n++; console.log('  ok ' + m); };
const KUT = 'public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)', ASOS = 'public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)';
const def = async (f) => (await one(`select pg_get_functiondef('${f}'::regprocedure) d`)).d;

// ── Fixture ──
const komp = async (nom, kod) => (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $2, true) returning id`, [nom, kod])).id;
const P = await komp('Sinov Pudrat', 'PLP'), Z = await komp('Sinov Buyurtmachi', 'PLZ'), T = await komp('Sinov Nazorat', 'PLT'), S = await komp('Sinov Sub', 'PLS'), B = await komp('Begona', 'PLB');
const odam = async (login, k, rol) => { const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $2, 'faol') returning id`, [`pl_${login}`, `Ism ${login}`])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u; };
const u = { boss: await odam('boss', P, 'boss'), pto: await odam('pto', P, 'pto'), prorab: await odam('prorab', P, 'prorab'), usta: await odam('usta', P, 'usta'), bux: await odam('bux', P, 'bugalter'),
  z: await odam('z', Z, 'boss'), zk: await odam('zk', Z, 'kuzatuvchi'), zb: await odam('zb', Z, 'bugalter'), t: await odam('t', T, 'boss'), s: await odam('s', S, 'boss'), b: await odam('b', B, 'boss') };
const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'L') returning id`, [P])).id;
const ob = async (k, nom) => (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [k, k === P ? L : null, nom])).id;
const O1 = await ob(P, 'A blok'), O2 = await ob(P, 'B blok');
const aloqa = async (k, tr, qr) => (await one(`insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id) values ($1, $2, $3, $4, 'faol', $5) returning id`, [P, k, tr, qr, u.boss])).id;
const AZ = await aloqa(Z, 'pudratchi', 'buyurtmachi'), AS = await aloqa(S, 'pudratchi', 'subpudratchi'), AB = await aloqa(B, 'pudratchi', 'subpudratchi');
const grant = (a, k, o) => q(`insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id) values ($1, $2, $3, 'obyekt_holat', array['korish'], $4, $5)`, [a, P, k, o, u.boss]);
await grant(AZ, Z, O1);
const AT = (await one(`insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id) values ($1, $2, 'buyurtmachi', 'texnadzor', 'faol', $3) returning id`, [Z, T, u.z])).id;
await q(`insert into t2_tomon_vakolat(beruvchi_kompaniya_id, vakil_kompaniya_id, aloqa_id, obyekt_id, resurslar, amallar, berdi_actor_id) values ($1, $2, $3, $4, array['obyekt_holat'], array['korish'], $5)`, [Z, T, AT, O1, u.z]);
const BL = (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm) values ($1, $2, 'bl', 'E1', 'Beton', 'm3', 10) returning id`, [O1, P])).id;
await q(`insert into t2_sub_topshiriq(kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, qator_id, hajm, kim_actor) values ($1, $2, $3, $4, $5, 1, $6)`, [P, S, AS, O1, BL, u.boss]);
await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [O1, u.prorab]);

const eskiKut = await def(KUT), eskiAsos = await def(ASOS);
await db.exec(mig()); await db.exec(mig('.acceptance'));
await db.exec(mig()); await db.exec(mig('.acceptance'));
const yamalgan = await def(ASOS);
teng([await def(KUT), yamalgan.split('\n').filter((x) => !eskiAsos.split('\n').includes(x)).length, yamalgan.split('\n').length], [eskiKut, 1, eskiAsos.split('\n').length], 'takror qo\'llash zararsiz; navbat yadrosida faqat bitta satr o\'zgargan, t2_kutilmoqda_v1 ga tegilmagan');

const kun = (d) => { const x = new Date(Date.now() + 5 * 3600e3 + d * 86400e3); return x.toISOString().slice(0, 10); };
const saqla = (o = {}) => rpc('t2_planyorka_saqla_v1', { p_actor_id: o.u ?? u.pto, p_kompaniya_id: o.k ?? P, p_operation_id: o.op ?? randomUUID(), p_id: o.id ?? null, p_kutilgan_versiya: o.v ?? null,
  p_obyekt_id: o.o ?? O1, p_sana: o.sana ?? kun(0), p_joy: 'Shtab', p_izoh: 'Kun tartibi', p_tomonlar: JSON.stringify(o.t ?? [{ kompaniya_id: Z, vakillar: 'Buyurtmachi vakili' }, { kompaniya_id: T }, { kompaniya_id: S }]), p_bandlar: JSON.stringify(o.b ?? []) });
const yakunla = (id, v, a = u.pto, k = P) => rpc('t2_planyorka_yakunla_v1', { p_actor_id: a, p_kompaniya_id: k, p_id: id, p_kutilgan_versiya: v });
const och = (id, a, k) => rpc('t2_planyorka_v1', { p_actor_id: a, p_kompaniya_id: k, p_id: id });
const roy = (a, k, o = null, l = null, keyin = null) => rpc('t2_planyorkalar_v1', { p_actor_id: a, p_kompaniya_id: k, p_obyekt_id: o, p_limit: l, p_keyin_id: keyin });
const kut = async (a, k, o = null, off = 0, lim = 50) => rpc('t2_kutilmoqda_v1', { p_kompaniya_id: k, p_actor_id: a, p_limit: lim, p_offset: off, p_obyekt_id: o });
const pl = (r) => r.qatorlar.filter((x) => x.manba_jadval === 't2_planyorka');

// ── Tomonlar tanlovi ──
const tn = await rpc('t2_planyorka_tanlov_v1', { p_actor_id: u.pto, p_kompaniya_id: P, p_obyekt_id: O1 });
teng(tn.tomonlar.map((x) => [x.kompaniya_id, x.rol, x.topshiriq_mumkin]), [[Z, 'buyurtmachi', true], [T, 'texnadzor', false], [S, 'subpudratchi', true]], 'obyekt A tomonlari: buyurtmachi, tayinlangan nazorat (topshiriqsiz), subpudratchi; ishi yo\'q firma yo\'q');
teng((await rpc('t2_planyorka_tanlov_v1', { p_actor_id: u.pto, p_kompaniya_id: P, p_obyekt_id: O2 })).tomonlar, [], 'obyekt B hech kimga ochilmagan: tomon yo\'q');
teng((await rpc('t2_planyorka_tanlov_v1', { p_actor_id: u.z, p_kompaniya_id: Z, p_obyekt_id: O1 })).code, 'TOPILMADI', 'buyurtmachi pudratchining tomonlar ro\'yxatini ololmaydi');

// ── Yozish: kim va nima ──
for (const r of ['usta', 'bux']) await rad(saqla({ u: u[r] }), `${r} bayon yozolmaydi`);
teng((await saqla({ u: u.z, k: Z })).code, 'OBYEKT_BEGONA', 'buyurtmachi pudratchi obyektiga bayon yozolmaydi');
teng((await saqla({ u: u.prorab, o: O2, t: [] })).code, 'DOIRA_YOQ', 'prorab biriktirilmagan obyektga yozolmaydi');
teng((await saqla({ t: [{ kompaniya_id: B }] })).code, 'TOMON_BEGONA', 'obyektda ishi yo\'q firma qatnashchi bo\'lolmaydi');
teng(await saqla({ b: [{ matn: 'Qaror matni', ijrochi_kompaniya_id: T, muddat: kun(1) }] }).then((r) => [r.code, r.band]), ['IJROCHI_BEGONA', 1], 'bevosita aloqasi yo\'q nazoratga topshiriq berilmaydi');
teng(await saqla({ t: [], b: [{ matn: 'Qaror matni', ijrochi_kompaniya_id: Z, muddat: kun(1) }] }).then((r) => r.code), 'IJROCHI_BEGONA', 'qatnashmagan tomonga qaror yozilmaydi');
teng(await saqla({ b: [{ matn: 'Qaror matni', ijrochi_kompaniya_id: Z, ijrochi_foydalanuvchi_id: u.z, muddat: kun(1) }] }).then((r) => r.code), 'IJROCHI_BEGONA', 'begona firmaning odami tanlanmaydi');
teng(await saqla({ b: [{ matn: 'Qaror matni', ijrochi_kompaniya_id: P, ijrochi_foydalanuvchi_id: u.z, muddat: kun(1) }] }).then((r) => r.code), 'IJROCHI_AZO_EMAS', 'o\'z xodimi emas');
teng(await saqla({ b: [{ matn: 'ok' }] }).then((r) => [r.code, r.band]), ['MATN_NOTOGRI', 1], 'qisqa matn');
teng(await saqla({ b: [{ matn: 'Qaror matni', ijrochi_kompaniya_id: Z, muddat: kun(-3) }] }).then((r) => r.code), 'MUDDAT_NOTOGRI', 'muddat yig\'ilishdan oldin bo\'lmaydi');
teng((await saqla({ sana: kun(40) })).code, 'SANA_NOTOGRI', 'uzoq kelajak sanasi');
teng((await one('select count(*)::int c from t2_planyorka')).c, 0, 'rad etilganda hech narsa yozilmadi');

const op = randomUUID();
const bandlar = [{ matn: 'Beton markasini tasdiqlash', ijrochi_kompaniya_id: Z, muddat: kun(2) }, { matn: 'Armatura yetkazish', ijrochi_kompaniya_id: S, muddat: kun(3) },
  { matn: 'Grafikni yangilash', ijrochi_kompaniya_id: P, ijrochi_foydalanuvchi_id: u.prorab, muddat: kun(1) }, { matn: 'Ob-havo sovuq, ma\'lumot uchun' }];
const q1 = await saqla({ op, b: bandlar.map((x) => ({ ...x, muddat: undefined })) });
teng([q1.ok, q1.versiya], [true, 1], 'qoralama saqlandi (muddatsiz ham)');
teng((await saqla({ op })).takror, true, 'takror yuborish ikkinchi bayon ochmaydi');
teng(await yakunla(q1.id, 1).then((r) => [r.code, r.band]), ['MUDDAT_KERAK', 1], 'mas\'uli bor qaror muddatsiz yakunlanmaydi');
teng((await saqla({ id: q1.id, v: 9, b: bandlar })).code, 'VERSIYA_ESKI', 'eski versiya bilan saqlanmaydi');
teng((await saqla({ id: q1.id, v: 1, o: O2, t: [], b: [] })).code, 'OBYEKT_OZGARMAYDI', 'qoralamaning obyekti almashmaydi');
teng((await saqla({ id: q1.id, v: 1, b: bandlar })).versiya, 2, 'qoralama yangilandi');
teng([(await och(q1.id, u.z, Z)).code, (await roy(u.z, Z)).qatorlar.length], ['TOPILMADI', 0], 'qoralamani buyurtmachi ko\'rmaydi');
teng((await one('select count(*)::int c from t2_topshiriq')).c, 0, 'qoralama topshiriq bermaydi');
for (const [a, k, m] of [[u.z, Z, 'buyurtmachi'], [u.b, B, 'begona']]) teng((await yakunla(q1.id, 2, a, k)).code, 'TOPILMADI', `${m} yakunlay olmaydi`);

// Yakunlash atomar: aloqa to'xtasa birorta topshiriq ham yozilmaydi.
await q(`update t2_tomon_aloqa set holat = 'toxtatilgan' where id = $1`, [AS]);
teng([await yakunla(q1.id, 2).then((r) => [r.code, r.band]), (await one('select count(*)::int c from t2_topshiriq')).c, (await one('select holat from t2_planyorka where id = $1', [q1.id])).holat],
  [['IJROCHI_BEGONA', 2], 0, 'qoralama'], 'subpudratchi aloqasi to\'xtagan: 1-qaror ham yozilmadi, bayon qoralama qoldi');
await q(`update t2_tomon_aloqa set holat = 'faol' where id = $1`, [AS]);
const y1 = await yakunla(q1.id, 2);
teng([y1.ok, y1.raqam, y1.topshiriq_soni], [true, 1, 3], 'yakunlandi: 1-raqam, 3 ta topshiriq (ma\'lumot bandi topshiriq emas)');
teng((await yakunla(q1.id, 2)).takror, true, 'takror yakunlash zararsiz');
teng((await one('select count(*)::int c from t2_topshiriq')).c, 3, 'topshiriq ikki marta yozilmadi');
teng((await saqla({ id: q1.id, v: 3, b: bandlar })).code, 'YAKUNLANGAN', 'yakunlangan bayon tahrirlanmaydi');
teng((await rpc('t2_planyorka_bekor_v1', { p_actor_id: u.pto, p_kompaniya_id: P, p_id: q1.id, p_kutilgan_versiya: 3 })).code, 'YAKUNLANGAN', 'yakunlangan bayon bekor qilinmaydi');
const tp = await q(`select t.*, b.tartib from t2_topshiriq t join t2_planyorka_band b on b.topshiriq_id = t.id order by b.tartib`);
teng(tp.map((t) => [t.kompaniya_id, t.ijrochi_kompaniya_id, t.obyekt_id, t.holat, t.manba.tur, t.manba.raqam]), [[P, Z, O1, 'berildi', 'planyorka', 1], [P, S, O1, 'berildi', 'planyorka', 1], [P, P, O1, tp[2].holat, 'planyorka', 1]], 'topshiriqlar mavjud tizimda, manbasi planyorka');

// ── O'qish: har tomon ──
const pz = await och(q1.id, u.z, Z), pp = await och(q1.id, u.pto, P), pt = await och(q1.id, u.t, T), ps = await och(q1.id, u.s, S);
teng([pp.bayon.egasimi, pz.bayon.egasimi, pt.ok, ps.ok], [true, false, true, true], 'pudratchi, buyurtmachi, nazorat, subpudratchi bitta bayonni ko\'radi');
teng(pz.bandlar.map((b) => [b.matn, b.yonalish]), [['Beton markasini tasdiqlash', 'menga'], ['Armatura yetkazish', null], ['Grafikni yangilash', null], ['Ob-havo sovuq, ma\'lumot uchun', null]], 'buyurtmachi: faqat o\'z qarori «menga»');
teng([pp.bandlar[2].ijrochi_ism, pz.bandlar[2].ijrochi_ism, pz.bandlar[2].ijrochi_foydalanuvchi_id, pz.bandlar[2].topshiriq_versiya], ['Ism prorab', null, null, null], 'pudratchi xodimining ismi va topshiriq versiyasi buyurtmachiga ko\'rinmaydi');
teng(pz.tomonlar.map((x) => [x.kompaniya_id, x.rol]), [[P, 'pudratchi'], [Z, 'buyurtmachi'], [T, 'texnadzor'], [S, 'subpudratchi']], 'qatnashchilar roli bilan');
teng([(await och(q1.id, u.b, B)).code, (await och(999999, u.pto, P)).code], ['TOPILMADI', 'TOPILMADI'], 'begona firma va yo\'q bayon bir xil javob');
await rad(och(q1.id, u.b, Z), 'boshqa firma nomidan ochib bo\'lmaydi');
await rad(och(q1.id, u.usta, P), 'usta bayonni emas, o\'z topshirig\'ini ko\'radi');
teng([(await och(q1.id, u.zk, Z)).ok, (await och(q1.id, u.zb, Z)).ok, (await och(q1.id, u.bux, P)).ok], [true, true, true], 'kuzatuvchi va buxgalter faqat ko\'radi');
await rad(saqla({ u: u.zk, k: Z }), 'kuzatuvchi yozolmaydi');
teng([(await roy(u.pto, P)).yoza_oladi, (await roy(u.bux, P)).yoza_oladi, (await roy(u.z, Z)).yoza_oladi], [true, false, false], 'yozish belgisi: pudratchi PTO ha; buxgalter va obyektsiz buyurtmachi yo\'q');

// ── Mavjud topshiriq amallari bayonda jonli ko'rinadi ──
const otish = async (a, k, id, holat, izoh = null) => rpc('t2_topshiriq_otish_v1', { p_actor_id: a, p_kompaniya_id: k, p_topshiriq_id: id, p_operation_id: randomUUID(), p_holat: holat, p_izoh: izoh, p_dalil_hujjat_idlar: null,
  p_kutilgan_versiya: (await one('select versiya from t2_topshiriq where id = $1', [id])).versiya });
teng((await otish(u.z, Z, tp[0].id, 'qabul_qilindi')).ok, true, 'buyurtmachi qarorni qabul qildi (mavjud topshiriq amali)');
teng([(await och(q1.id, u.pto, P)).bandlar[0].holat, (await och(q1.id, u.t, T)).bandlar[0].holat], ['qabul_qilindi', 'qabul_qilindi'], 'yangi holat hamma tomonda darhol ko\'rinadi');
teng((await otish(u.s, S, tp[1].id, 'rad', 'Zavodda armatura yo\'q')).ok, true, 'subpudratchi rad etdi');
teng([(await och(q1.id, u.pto, P)).bandlar[1].izoh, (await och(q1.id, u.s, S)).bandlar[1].izoh, (await och(q1.id, u.z, Z)).bandlar[1].izoh], ['Zavodda armatura yo\'q', 'Zavodda armatura yo\'q', null], 'rad sababi faqat ikki tomonga');

// ── Muddati o'tganlar birinchi ekranda ──
teng(pl(await kut(u.z, Z)).length, 0, 'muddat o\'tmagan: buyurtmachida qo\'shimcha karta yo\'q');
const radk = pl(await kut(u.pto, P));
teng(radk.map((x) => [x.sarlavha, x.kechikkan, x.kimdan]), [['Planyorka: rad etilgan qaror 1 ta', false, 'Sinov Sub']], 'rad etilgan qaror bayon egasiga qaytadi');
// Oddiy topshiriq kartasi current_date (UTC) bilan, planyorka Toshkent kuni bilan hisoblaydi: 2 kun oldingi sana ikkalasida ham kechikkan.
await q(`update t2_topshiriq set muddat = $1`, [kun(-2)]);
const kp = await kut(u.pto, P), kz = await kut(u.z, Z), kt = await kut(u.t, T), ks = await kut(u.s, S);
teng(pl(kp).map((x) => [x.sarlavha, x.kechikkan, x.manba_id, x.obyekt_nom, x.amallar]), [['Planyorka: muddati o‘tgan qaror 1 ta, rad etilgan 1 ta', true, q1.id, 'A blok', ['ochish']]], 'pudratchi: obyektga bitta karta');
teng(pl(kt).map((x) => x.sarlavha), ['Planyorka: muddati o‘tgan qaror 2 ta'], 'nazorat: ikkala tomonning kechikkani');
teng([pl(kz).map((x) => x.sarlavha), kz.qatorlar.filter((x) => x.manba_jadval === 't2_topshiriq').map((x) => [x.sarlavha, x.kechikkan])], [['Planyorka: muddati o‘tgan qaror 1 ta'], [['Beton markasini tasdiqlash', true]]], 'buyurtmachi: o\'z qarori topshiriq kartasida, pudratchiniki planyorka kartasida (ikki marta sanalmaydi)');
teng(pl(ks).map((x) => x.sarlavha), ['Planyorka: muddati o‘tgan qaror 2 ta'], 'subpudratchi: boshqalarniki ko\'rinadi, o\'zining rad etgani yo\'q');
teng(pl(await kut(u.b, B)).length + pl(await kut(u.usta, P)).length, 0, 'begona firma va usta: karta yo\'q');
teng([kp.jami, kp.qatorlar.length, pl(await kut(u.pto, P, null, 50)).length, (await kut(u.pto, P, null, 0, 1)).jami, pl(await kut(u.pto, P, O2)).length], [kp.qatorlar.length, kp.qatorlar.length, 0, kp.jami, 0], 'jami to\'g\'ri; ikkinchi sahifada takrorlanmaydi; obyekt filtri ishlaydi');
await db.exec(eskiKut);
teng(pl(await kut(u.pto, P)).length, 1, 'boshqa migratsiya t2_kutilmoqda_v1 ni qayta yozsa ham karta qoladi (#1352 dan oldin yoki keyin)');
const r1 = (await roy(u.t, T)).qatorlar[0];
teng([r1.jami, r1.ochiq, r1.kechikkan, r1.rad, r1.egasimi], [4, 2, 2, 1, false], 'ro\'yxat: 4 band, 2 ochiq, 2 kechikkan, 1 rad');

// ── Keyingi bayon: oldingi ochiq qarorlar, raqam, sahifalash ──
const q2 = await saqla({ b: [{ matn: 'Ikkinchi yig\'ilish qarori', ijrochi_kompaniya_id: P, muddat: kun(2) }], t: [{ kompaniya_id: Z }] });
teng((await och(q2.id, u.pto, P)).oldingi.map((x) => [x.raqam, x.holat]).length, 3, 'qoralamada oldingi yopilmagan 3 qaror ko\'rinadi');
teng((await yakunla(q2.id, 1, u.boss)).raqam, 2, 'keyingi raqam 2');
teng([(await och(q2.id, u.z, Z)).oldingi.length, (await och(q2.id, u.t, T)).code, (await och(q1.id, u.pto, P)).oldingi.length], [3, 'TOPILMADI', 0], 'qatnashmagan nazorat 2-bayonni ko\'rmaydi; 1-bayonda oldingisi yo\'q');
const s1 = await roy(u.pto, P, null, 1); const s2 = await roy(u.pto, P, null, 1, s1.keyingi_id);
teng([s1.qatorlar[0].raqam, s2.qatorlar[0].raqam, s2.keyingi_id], [2, 1, null], 'sahifalash');
teng([(await roy(u.prorab, P, O2)).qatorlar.length, (await roy(u.prorab, P)).qatorlar.length], [0, 2], 'prorab o\'z obyektidagilarni ko\'radi');
const q3 = await saqla({ o: O2, t: [], b: [{ matn: 'B blok qarori', ijrochi_kompaniya_id: P, muddat: kun(2) }] });
teng([(await yakunla(q3.id, 1)).raqam, (await och(q3.id, u.prorab, P)).code, (await roy(u.prorab, P)).qatorlar.length], [1, 'TOPILMADI', 2], 'boshqa obyekt raqami 1 dan; prorabga yopiq obyekt bayoni ko\'rinmaydi');
const q4 = await saqla({ b: [] });
teng([(await yakunla(q4.id, 1)).code, (await rpc('t2_planyorka_bekor_v1', { p_actor_id: u.pto, p_kompaniya_id: P, p_id: q4.id, p_kutilgan_versiya: 1 })).ok, (await och(q4.id, u.pto, P)).code], ['BAND_YOQ', true, 'TOPILMADI'], 'bo\'sh bayon yakunlanmaydi, qoralama bekor qilinadi');

// ── Aloqa yoki ruxsat tugasa bayon yopiladi ──
await q(`update t2_tomon_grant set holat = 'bekor' where oluvchi_kompaniya_id = $1`, [Z]);
teng([(await och(q1.id, u.z, Z)).code, (await roy(u.z, Z)).qatorlar.length, pl(await kut(u.z, Z)).length], ['TOPILMADI', 0, 0], 'ruxsat olib tashlandi: buyurtmachiga bayon, ro\'yxat va karta yopildi');
teng((await och(q1.id, u.t, T)).code, 'TOPILMADI', 'buyurtmachi ruxsati bilan birga uning nazoratchisi ham');
teng((await och(q1.id, u.pto, P)).ok, true, 'pudratchida bayon qoladi');

// ── Brauzerga yopiq, rollback ──
for (const t of ['t2_planyorka', 't2_planyorka_tomon', 't2_planyorka_band']) for (const r of ['anon', 'authenticated']) {
  await db.exec(`set role ${r}`); await assert.rejects(db.query(`select * from public.${t}`), /permission denied/); await db.exec('reset role'); n++; }
await db.exec(mig('.rollback'));
teng([await def(KUT), await def(ASOS), (await one(`select to_regprocedure('public.t2_planyorka_v1(bigint,bigint,bigint)') f, (select count(*)::int from public.t2_planyorka) c, (select count(*)::int from public.t2_topshiriq) t`))], [eskiKut, eskiAsos, { f: null, c: 4, t: 5 }], 'rollback: navbat aynan qaytdi, yozilgan bayon va topshiriqlar saqlandi');
await db.exec(mig()); await db.exec(mig('.acceptance'));
teng((await och(q1.id, u.pto, P)).bandlar.length, 4, 'qayta qo\'llanganda bayon o\'z joyida');
await q('truncate t2_planyorka_band, t2_planyorka_tomon, t2_planyorka'); await db.exec(mig('.rollback'));
teng((await one(`select to_regclass('public.t2_planyorka')::text t`)).t, null, 'bo\'sh jadvallar rollbackda o\'chadi');
console.log(`PASS planyorka: ${n} tekshiruv`);
await db.close();
