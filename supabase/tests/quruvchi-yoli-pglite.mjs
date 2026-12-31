// Quruvchi yo'li — to'liq hayot sikli, HAQIQIY SQL ustida (PGlite), faqat sintetik ma'lumot. Prodga ulanmaydi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/quruvchi-yoli-pglite.mjs
//   (ixtiyoriy) SINOV_SNAP=<fayl.tgz> — bootstrap'dan keyingi baza surati keshi (tezroq qayta ishga tushirish)
// Harness: supabase/tests/lib/quruvchi-bootstrap.mjs — baseline/inventory asos jadvallari + HAMMA migratsiya iborama-ibora
// (yiqilganlari jurnalga). Mavjud neighbour pglite testlari STUB ishlatadi; bu yerda haqiqiy funksiyalar zanjiri ishlaydi.
// Natija: docs/QURUVCHI_YOLI_SINOV.md ga qo'lda o'tkaziladigan hisobot (stdout) + fixtures/quruvchi-yoli/*.json.
// Qadam holatlari: PASS | FAIL (haqiqiy nuqson yoki kutilmagan) | CANNOT (ishga tushirib bo'lmadi — sabab yoziladi) |
// KUTADI (faqat SINOV_REJIM=prod: tuzatish repoda bor, prodga hali qo'llanmagan). FAIL yoki CANNOT bo'lsa chiqish kodi 1.
import { readdirSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { bazaQur } from './lib/quruvchi-bootstrap.mjs';

const T0 = Date.now();
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const FIX = fileURLToPath(new URL('./fixtures/quruvchi-yoli/', import.meta.url));
const FIX_YOZ = process.env.SINOV_FIXTURE_YOZ === '1'; // fixture faqat ataylab yangilanadi (CI ish daraxtini iflos qilmaydi)
if (FIX_YOZ) mkdirSync(FIX, { recursive: true });

// ---------- baza ----------
// Prod tuzilmasi (funksiya, trigger, view) + hali qo'llanmagan migratsiyalar. SINOV_REJIM=prod — faqat bugungi prod.
const { pg_trgm } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/contrib/pg_trgm.js')).href : '@electric-sql/pglite/contrib/pg_trgm');
let db; let boot = { jurnal: [], st: null, snap: false };
const SNAP = process.env.SINOV_SNAP;
if (SNAP && existsSync(SNAP)) {
  db = new PGlite({ loadDataDir: new Blob([readFileSync(SNAP)]), extensions: { pg_trgm } }); boot.snap = true;
} else {
  const r = await bazaQur(PGlite, { rejim: process.env.SINOV_REJIM === 'prod' ? 'prod' : 'main', ext: { pg_trgm } });
  db = r.db; boot = { ...r.boot, snap: false };
  if (SNAP) writeFileSync(SNAP, Buffer.from(await (await db.dumpDataDir('gzip')).arrayBuffer()));
}
const bootMs = Date.now() - T0;

// ---------- yordamchilar ----------
const lit = (v) => {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`;
  if (v && v.__j !== undefined) return `'${JSON.stringify(v.__j).replace(/'/g, "''")}'::jsonb`;
  if (Array.isArray(v)) return v.length ? `array[${v.map(lit).join(',')}]` : `'{}'`;
  return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
};
let opSeq = 0;
/** deterministik operation_id (idempotentlik testlari uchun nom bo'yicha) */
const op = (nom) => { const n = nom.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); return `00000000-0000-4000-8000-${String(n).padStart(4, '0').slice(-4)}${String(++opSeq).padStart(8, '0')}`; };
const opFix = new Map(); const opOf = (nom) => { if (!opFix.has(nom)) opFix.set(nom, op(nom)); return opFix.get(nom); };

/** RPC chaqiruvi: {ok, v} yoki {threw, msg, code}. Fixture saqlanadi (capture=<fayl nomi>). */
let curStep = null;
async function rpc(nom, args, capture) {
  const a = Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(', ');
  try {
    const r = await db.query(`select public.${nom}(${a}) as v`);
    const v = r.rows[0]?.v;
    if (capture) saqla(capture, nom, args, { v });
    return { v, threw: false };
  } catch (e) {
    const res = { threw: true, msg: String(e.message), code: e.code ?? null };
    if (capture) saqla(capture, nom, args, { threw: res.msg });
    return res;
  }
}
const fixList = []; const fixFarq = []; const fixBugun = new Map();
function saqla(fayl, nom, args, natija) {
  const f = `${fayl}.json`; fixList.push(f); const matn = JSON.stringify({ rpc: nom, args, ...natija }, null, 2);
  if (FIX_YOZ) writeFileSync(FIX + f, matn); else fixBugun.set(f, matn); // bitta nomga ikki yozuvda oxirgisi qoladi
}
/** Saqlangan namuna bugungi javob bilan bir xilmi (vaqt va tasodifiy uuid/xesh dan tashqari). Farq — sayt sinovi eski shaklni sinayotgani. */
function solishtir(f, matn) {
  const tekis = (x) => JSON.stringify(JSON.parse(x)).replace(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d(:?\d\d)?)?/g, '<vaqt>').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<uuid>').replace(/\b[0-9a-f]{32,64}\b/g, '<xesh>').replace(/"bugun":"[\d-]+"/g, '"bugun":"<vaqt>"');
  if (!existsSync(FIX + f)) { fixFarq.push(`${f}: saqlanmagan`); return; }
  const a = tekis(readFileSync(FIX + f, 'utf8')), b = tekis(matn); if (a === b) return;
  let i = 0; while (a[i] === b[i]) i++; fixFarq.push(`${f}: saqlangan …${a.slice(Math.max(0, i - 40), i + 60)}… bugun …${b.slice(Math.max(0, i - 40), i + 60)}…`);
}
const sql = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p = []) => (await sql(s, p))[0];
const num = (x) => (x === null || x === undefined ? null : Number(x));
const tiyin = (x) => (x === null || x === undefined ? null : Math.round(Number(x) * 100));

// ---------- qadam ro'yxati ----------
const qadamlar = []; const nuqsonlar = [];
class Cannot extends Error {}
const cannot = (sabab) => { throw new Cannot(sabab); };
async function qadam(id, nom, fn) {
  const q = { id, nom, holat: 'PASS', tekshiruv: 0, izoh: [] }; qadamlar.push(q); curStep = q;
  try { await fn(q); }
  catch (e) {
    if (e instanceof Cannot) { q.holat = 'CANNOT'; q.izoh.push(e.message); }
    else { q.holat = 'FAIL'; q.izoh.push('KUTILMAGAN: ' + (e.stack ?? e.message).split('\n').slice(0, 2).join(' / ')); nuqsonlar.push({ qadam: id, ... { kutilgan: 'qadam xatosiz', haqiqiy: String(e.message).slice(0, 300), daraja: 'tekshirilmagan' } }); }
  }
  if (q.holat === 'PASS' && q.fails) q.holat = 'FAIL'; else if (q.holat === 'PASS' && q.kutadi) q.holat = 'KUTADI';
}
/** tekshiruv: shart bajarilmasa — nuqson yoziladi (qadam FAIL), lekin qadam davom etadi */
function tek(shart, nom, { kutilgan, haqiqiy, fayl, daraja = 'o\'rta', harness = false, kutadi } = {}) {
  curStep.tekshiruv++;
  if (shart) return true;
  if (kutadi && process.env.SINOV_REJIM === 'prod') nom += ` [bugungi prod: ${kutadi} hali qo'llanmagan]`; else { curStep.fails = (curStep.fails ?? 0) + 1; }
  if (kutadi && process.env.SINOV_REJIM === 'prod') curStep.kutadi = true;
  curStep.izoh.push(`✗ ${nom}: kutilgan=${JSON.stringify(kutilgan)} haqiqiy=${JSON.stringify(haqiqiy)}`);
  nuqsonlar.push({ qadam: curStep.id, nom, kutilgan, haqiqiy, fayl, daraja, harness });
  return false;
}
const eq = (a, b, nom, ex = {}) => tek(JSON.stringify(a) === JSON.stringify(b), nom, { kutilgan: b, haqiqiy: a, ...ex });
const rad = (r) => r.threw || r.v?.ok === false;       // rad etildi (xato yoki ok:false)
const kod = (r) => r.threw ? (/PERMISSION_DENIED|42501|WRITE_ROLE|faol a'zosi|SUPERADMIN|DENIED/i.test(r.msg) ? 'RUXSAT' : r.msg.slice(0, 80)) : r.v?.code;

export { db, rpc, sql, one, num, tiyin, lit, op, opOf, qadam, tek, eq, cannot, rad, kod, saqla, qadamlar, nuqsonlar, boot, bootMs, T0, FIX, fixList, fixFarq };
const S = {}; // senariy holati (id lar)

// =====================================================================================================================
// 1. KOMPANIYA VA A'ZOLAR
// =====================================================================================================================
await qadam('01', 'platforma superadmini + kompaniya yaratish (t2_kompaniya_yarat_v1)', async () => {
  // Sintetik: superadmin "Test Super" (platforma egasi); kompaniya "Sinov Qurilish MChJ", INN 123456789 (9 raqam, sintetik).
  const su = await one(`insert into t2_foydalanuvchi(login, ism, holat) values ('sinov_super', 'Test Super', 'faol') returning id`);
  S.super = su.id;
  const kb = await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Platforma', 'Platforma', 'PLAT', true) returning id`);
  await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, 'superadmin', 'faol')`, [S.super, kb.id]);
  const odd = await one(`insert into t2_foydalanuvchi(login, ism, holat) values ('sinov_oddiy', 'Oddiy Foydalanuvchi', 'faol') returning id`); S.oddiy = odd.id;

  const rad1 = await rpc('t2_kompaniya_yarat_v1', { p_actor_id: S.oddiy, p_nom: 'Sinov Qurilish MChJ', p_inn: '123456789', p_telefon: null, p_operation_id: opOf('k1x') }, '01a-kompaniya-oddiy-rad');
  tek(rad(rad1), 'oddiy foydalanuvchi kompaniya ocholmaydi', { kutilgan: 'rad', haqiqiy: rad1.v ?? rad1.msg, fayl: 'migrations: t2_kompaniya_yarat_v1' });
  const r = await rpc('t2_kompaniya_yarat_v1', { p_actor_id: S.super, p_nom: 'Sinov Qurilish MChJ', p_inn: '123456789', p_telefon: null, p_operation_id: opOf('k1') }, '01b-kompaniya-yarat');
  tek(r.v?.ok === true && r.v.kompaniya_id > 0, 'kompaniya yaratildi', { kutilgan: 'ok:true+kompaniya_id', haqiqiy: r.v ?? r.msg });
  S.k = r.v?.kompaniya_id;
  const r2 = await rpc('t2_kompaniya_yarat_v1', { p_actor_id: S.super, p_nom: 'Sinov Qurilish MChJ', p_inn: '123456789', p_telefon: null, p_operation_id: opOf('k1') });
  eq(r2.v, r.v, 'idempotentlik: bir xil operation_id bir xil natija');
  const cnt = await one(`select count(*)::int n from t2_kompaniya where nom = 'Sinov Qurilish MChJ'`);
  eq(cnt.n, 1, 'takroriy operation_id ikkinchi kompaniya yaratmaydi');
  // Yaratuvchi (superadmin) avtomatik boss bo'ladi — haqiqiy direktor alohida a'zo sifatida qo'shiladi (superadmin hamma narsaga ruxsatli).
  tek((await one(`select count(*)::int n from t2_azolik where kompaniya_id = $1 and foydalanuvchi_id = $2 and rol = 'boss'`, [S.k, S.super])).n === 1, 'yaratuvchi superadmin boss a\'zolik oladi (hujjatlangan xatti-harakat)', { kutilgan: 1, haqiqiy: 'yo\'q' });
  const d = await rpc('t2_azolik_qosh_v1', { p_actor_id: S.super, p_kompaniya_id: S.k, p_login: 'sinov_direktor', p_rol: 'boss', p_email: null, p_ism: 'Test Direktor', p_operation_id: opOf('dir1') }, '01c-direktor-qosh');
  tek(d.v?.ok === true, 'direktor (boss) qo\'shildi', { kutilgan: 'ok', haqiqiy: d.v ?? d.msg });
  S.direktor = d.v?.foydalanuvchi_id;
});

await qadam('02', "a'zolar va rollar (t2_azolik_qosh_v1) + boshqa kompaniya izolyatsiyasi", async () => {
  S.u = {};
  for (const [login, rol] of [['sinov_pto', 'pto'], ['sinov_prorab', 'prorab'], ['sinov_bugalter', 'bugalter'], ['sinov_kuzatuv', 'kuzatuvchi']]) {
    const r = await rpc('t2_azolik_qosh_v1', { p_actor_id: S.direktor, p_kompaniya_id: S.k, p_login: login, p_rol: rol, p_email: null, p_ism: login, p_operation_id: opOf('az-' + login) }, '02a-azolik-' + rol);
    tek(r.v?.ok === true && r.v.rol === rol, `${rol} a'zo qo'shildi`, { kutilgan: { ok: true, rol }, haqiqiy: r.v ?? r.msg });
    S.u[rol] = r.v?.foydalanuvchi_id;
  }
  const rad2 = await rpc('t2_azolik_qosh_v1', { p_actor_id: S.u.kuzatuvchi, p_kompaniya_id: S.k, p_login: 'sinov_x', p_rol: 'pto', p_email: null, p_ism: 'x', p_operation_id: opOf('az-x') }, '02b-azolik-ruxsatsiz');
  tek(rad(rad2), "kuzatuvchi a'zo qo'sha olmaydi", { kutilgan: 'rad', haqiqiy: rad2.v ?? rad2.msg });
  const rep = await rpc('t2_azolik_qosh_v1', { p_actor_id: S.direktor, p_kompaniya_id: S.k, p_login: 'sinov_pto', p_rol: 'pto', p_email: null, p_ism: 'sinov_pto', p_operation_id: opOf('az-sinov_pto') });
  tek(rep.v?.ok === true && rep.v.azolik_id, 'idempotentlik: takroriy operation_id bir xil natija (ALREADY_MEMBER emas)', { kutilgan: 'ok:true', haqiqiy: rep.v ?? rep.msg });
  // Boshqa kompaniya
  const k2 = await rpc('t2_kompaniya_yarat_v1', { p_actor_id: S.super, p_nom: 'Boshqa Qurilish MChJ', p_inn: '987654321', p_telefon: null, p_operation_id: opOf('k2') }, '02c-kompaniya-2');
  S.k2 = k2.v?.kompaniya_id;
  const d2 = await rpc('t2_azolik_qosh_v1', { p_actor_id: S.super, p_kompaniya_id: S.k2, p_login: 'sinov_direktor2', p_rol: 'boss', p_email: null, p_ism: 'Test Direktor 2', p_operation_id: opOf('dir2') });
  S.boss2 = d2.v?.foydalanuvchi_id;
  tek(!!S.k2 && !!S.boss2, 'ikkinchi kompaniya + boss', { kutilgan: 'bor', haqiqiy: [S.k2, S.boss2] });
  const kross = await rpc('t2_obyekt_yarat_v1', { p_kompaniya_id: S.k, p_actor_id: S.boss2, p_loyiha_id: null, p_nom: 'Begona obyekt', p_operation_id: opOf('o-kross') });
  tek(rad(kross), "boshqa kompaniya boss'i bizning kompaniyada obyekt yarata olmaydi", { kutilgan: 'rad', haqiqiy: kross.v ?? kross.msg });
});

await qadam('03', 'loyiha + obyekt (t2_loyiha_yarat, t2_obyekt_yarat_v1)', async () => {
  const l = await rpc('t2_loyiha_yarat', { p_actor_id: S.direktor, p_kompaniya_id: S.k, p_nom: 'Sinov loyiha', p_izoh: null, p_hudud: 'Sinov hudud', p_byudjet: 1000000000 }, '03a-loyiha-yarat');
  tek(l.v?.ok === true, 'loyiha yaratildi', { kutilgan: 'ok', haqiqiy: l.v ?? l.msg });
  S.loyiha = l.v?.id ?? l.v?.loyiha_id;
  for (const rol of ['kuzatuvchi', 'bugalter']) { // (prorab matritsa bo'yicha object.write ga EGA — hujjatda kuzatuv sifatida)
    const x = await rpc('t2_obyekt_yarat_v1', { p_kompaniya_id: S.k, p_actor_id: S.u[rol], p_loyiha_id: S.loyiha, p_nom: 'Sinov obyekt ' + rol, p_operation_id: opOf('o-' + rol) });
    tek(rad(x), `${rol} obyekt yarata olmaydi`, { kutilgan: 'rad', haqiqiy: x.v ?? x.msg });
  }
  const o = await rpc('t2_obyekt_yarat_v1', { p_kompaniya_id: S.k, p_actor_id: S.u.pto, p_loyiha_id: S.loyiha, p_nom: 'Sinov obyekt', p_operation_id: opOf('o1') }, '03b-obyekt-yarat');
  tek(o.v?.ok === true && o.v.obyekt_id > 0, 'obyekt yaratildi (PTO)', { kutilgan: 'ok', haqiqiy: o.v ?? o.msg });
  S.o = o.v?.obyekt_id;
  const o2 = await rpc('t2_obyekt_yarat_v1', { p_kompaniya_id: S.k, p_actor_id: S.u.pto, p_loyiha_id: S.loyiha, p_nom: 'Sinov obyekt', p_operation_id: opOf('o1') });
  eq(o2.v, o.v, 'idempotentlik: obyekt');
  const n = await one(`select count(*)::int n from t2_obyekt where kompaniya_id = $1 and nom = 'Sinov obyekt'`, [S.k]); eq(n.n, 1, 'bitta obyekt');
  const dup = await rpc('t2_obyekt_yarat_v1', { p_kompaniya_id: S.k, p_actor_id: S.u.pto, p_loyiha_id: S.loyiha, p_nom: 'Sinov obyekt', p_operation_id: opOf('o1-dup') });
  eq(dup.v?.code, 'OBYEKT_NOM_MAVJUD', 'bir xil nom boshqa operation_id bilan rad');
});

await qadam('04', 'shartnoma + buyurtmachi (t2_shartnoma_saqla_v2)', async () => {
  // Sintetik shartnoma: 1 000 000 000.00 bez NDS, NDS 12% = 120 000 000.00, jami 1 120 000 000.00 (qo'lda).
  const r = await rpc('t2_shartnoma_saqla_v2', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_id: null, p_kutilgan_versiya: null,
    p_malumot: { raqam: 'SH-1', nom: 'Sinov shartnoma', loyiha_id: S.loyiha, summa_bez_nds: 1000000000, nds: 120000000, jami_nds_bilan: 1120000000, asosiy: true },
    p_tomonlar: { __j: [{ rol: 'zakazchik', nom: 'Sinov Buyurtmachi MChJ', inn: '111111111' }, { rol: 'pudratchi', nom: 'Sinov Qurilish MChJ' }] },
    p_obyektlar: { __j: [S.o] }, p_operation_id: opOf('sh1') }, '04a-shartnoma');
  tek(r.v?.ok === true, 'shartnoma yaratildi', { kutilgan: 'ok', haqiqiy: r.v ?? r.msg });
  S.sh = r.v?.id;
  const x = await rpc('t2_shartnoma_saqla_v2', { p_actor_id: S.u.kuzatuvchi, p_kompaniya_id: S.k, p_id: null, p_kutilgan_versiya: null, p_malumot: { raqam: 'SH-2', loyiha_id: S.loyiha }, p_tomonlar: null, p_obyektlar: null, p_operation_id: opOf('sh-x') });
  tek(rad(x), 'kuzatuvchi shartnoma yoza olmaydi', { kutilgan: 'rad', haqiqiy: x.v ?? x.msg });
  const rep = await rpc('t2_shartnoma_saqla_v2', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_id: null, p_kutilgan_versiya: null, p_malumot: { raqam: 'SH-1', loyiha_id: S.loyiha }, p_tomonlar: null, p_obyektlar: null, p_operation_id: opOf('sh1') });
  eq(rep.v, r.v, 'idempotentlik: shartnoma');
  const b = await one(`select shartnoma_id, holat from t2_shartnoma_bog where obyekt_id = $1`, [S.o]);
  eq([b?.shartnoma_id, b?.holat], [S.sh, 'faol'], 'obyekt shartnomaga bog\'landi');
  const sv = await rpc('t2_shartnoma_svod_v1', { p_kompaniya_id: S.k, p_actor_id: S.u.pto }, '04b-shartnoma-svod');
  tek(sv.v && !sv.threw, 'shartnoma svodi o\'qiladi', { kutilgan: 'jsonb', haqiqiy: sv.msg ?? typeof sv.v });
  const sv2 = await rpc('t2_shartnoma_svod_v1', { p_kompaniya_id: S.k, p_actor_id: S.boss2 });
  tek(rad(sv2) || JSON.stringify(sv2.v).indexOf('SH-1') < 0, 'boshqa kompaniya shartnomani ko\'rmaydi', { kutilgan: 'rad yoki bo\'sh', haqiqiy: sv2.v ?? sv2.msg });
});

await qadam('05', 'smeta: bo\'lim + ishlar + resurslar (narxli va narxsiz) (t2_smeta_bolim_yarat_v1, t2_ish_abc_saqla_v1)', async () => {
  const b = await rpc('t2_smeta_bolim_yarat_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_nom: 'Poydevor', p_ota_qator_id: null, p_keyin_qator_id: null, p_sabab: 'sinov', p_operation_id: opOf('b1') }, '05a-bolim');
  tek(b.v?.ok === true, "bo'lim yaratildi", { kutilgan: 'ok', haqiqiy: b.v ?? b.msg });
  S.bolim = b.v?.qator_id;
  const x = await rpc('t2_smeta_bolim_yarat_v1', { p_actor_id: S.u.kuzatuvchi, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_nom: 'Ruxsatsiz', p_ota_qator_id: null, p_keyin_qator_id: null, p_sabab: 'sinov', p_operation_id: opOf('b-x') });
  tek(rad(x), "kuzatuvchi bo'lim yarata olmaydi", { kutilgan: 'rad', haqiqiy: x.v ?? x.msg });
  const kross = await rpc('t2_smeta_bolim_yarat_v1', { p_actor_id: S.boss2, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_nom: 'Begona', p_ota_qator_id: null, p_keyin_qator_id: null, p_sabab: 'sinov', p_operation_id: opOf('b-kross') });
  tek(rad(kross), "boshqa kompaniya direktori bo'lim yarata olmaydi", { kutilgan: 'rad', haqiqiy: kross.v ?? kross.msg });
  const ver = (await one(`select versiya from t2_qator where id = $1`, [S.bolim])).versiya;
  // Ish A: 10 m3. Resurslar (hajm = norma x 10): beton 1.02 -> 10.2 m3 x 500000 = 5 100 000.00; armatura 0.1 -> 1.0 t x 12 000 000 = 12 000 000.00;
  // ishchi 5 -> 50 soat x 10 000 = 500 000.00; qoplama 2 -> 20 m2 NARXSIZ (summa null). Narxli jami = 17 600 000.00.
  const A = await rpc('t2_ish_abc_saqla_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_command: 'additional', p_ota_qator_id: S.bolim, p_almashtirilayotgan_qator_id: null,
    p_ish: { __j: { nom: 'Beton quyish', birlik: 'm3', hajm: 10, kod: 'S-A' } },
    p_resurslar: { __j: [{ nom: 'Beton M300', birlik: 'm3', norma: 1.02, kat: 'МАТ', narx: 500000 }, { nom: 'Armatura A500', birlik: 't', norma: 0.1, kat: 'МАТ', narx: 12000000 },
      { nom: 'Ishchi', birlik: 'soat', norma: 5, kat: 'ЧЕЛ', narx: 10000 }, { nom: 'Qoplama', birlik: 'm2', norma: 2, kat: 'МАТ' }] },
    p_fakt_hajm: null, p_sana: null, p_sabab: 'sinov smeta', p_operation_id: opOf('ishA'), p_kutilgan_versiya: ver }, '05b-ish-a');
  tek(A.v?.ok === true, 'ish A yaratildi', { kutilgan: 'ok', haqiqiy: A.v ?? A.msg });
  S.ishA = A.v?.qator_id; S.resA = A.v?.resurs_ids ?? [];
  const rep = await rpc('t2_ish_abc_saqla_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_command: 'additional', p_ota_qator_id: S.bolim, p_almashtirilayotgan_qator_id: null, p_ish: { __j: { nom: 'Beton quyish', birlik: 'm3', hajm: 10 } }, p_resurslar: null, p_fakt_hajm: null, p_sana: null, p_sabab: 'sinov smeta', p_operation_id: opOf('ishA'), p_kutilgan_versiya: ver });
  eq([rep.v?.ok, rep.v?.takror, rep.v?.qator_id], [true, true, S.ishA], 'idempotentlik: ish A takror operation_id');
  const cnt = await one(`select count(*)::int n from t2_qator where obyekt_id = $1 and nom = 'Beton quyish'`, [S.o]); eq(cnt.n, 1, 'takror operation_id ikkinchi ish yaratmaydi');
  const rows = await sql(`select nom, tur, kat, hajm, narx, summa, norma from t2_qator where ota_id = $1 order by id`, [S.ishA]);
  const by = Object.fromEntries(rows.map((r) => [r.nom, r]));
  eq(tiyin(by['Beton M300']?.summa), 510000000, 'beton summasi 5 100 000.00 (10.2 x 500000)');
  eq(tiyin(by['Armatura A500']?.summa), 1200000000, 'armatura summasi 12 000 000.00');
  eq(tiyin(by['Ishchi']?.summa), 50000000, 'ishchi summasi 500 000.00');
  tek(by['Qoplama'] && by['Qoplama'].summa === null && by['Qoplama'].narx === null, 'narxsiz resurs: narx va summa NULL (0 emas)', { kutilgan: null, haqiqiy: [by['Qoplama']?.narx, by['Qoplama']?.summa], daraja: 'yuqori' });
  const wa = await one(`select hajm, summa from t2_qator where id = $1`, [S.ishA]);
  eq(tiyin(wa.summa), 1760000000, 'ish A jami = narxli resurslar yig\'indisi 17 600 000.00 (narxsiz qism hisobga olinmaydi)');
  // Ish B: 20 m2, bitta resurs: qolip taxtasi norma 0.5 -> 10 m3 x 2 000 000 = 20 000 000.00
  const B = await rpc('t2_ish_abc_saqla_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_command: 'additional', p_ota_qator_id: S.bolim, p_almashtirilayotgan_qator_id: null,
    p_ish: { __j: { nom: 'Qolip', birlik: 'm2', hajm: 20, kod: 'S-B' } }, p_resurslar: { __j: [{ nom: 'Qolip taxtasi', birlik: 'm3', norma: 0.5, kat: 'МАТ', narx: 2000000 }] },
    p_fakt_hajm: null, p_sana: null, p_sabab: 'sinov smeta', p_operation_id: opOf('ishB'), p_kutilgan_versiya: (await one(`select versiya from t2_qator where id = $1`, [S.bolim])).versiya }, '05c-ish-b');
  tek(A.v?.ok === true && B.v?.ok === true, 'ish B yaratildi', { kutilgan: 'ok', haqiqiy: B.v ?? B.msg });
  S.ishB = B.v?.qator_id;
  const wb = await one(`select summa from t2_qator where id = $1`, [S.ishB]); eq(tiyin(wb.summa), 2000000000, 'ish B jami 20 000 000.00');
});

await qadam('06', 'kalendar reja (t2_grafik_sozlama_saqla_v1 + t2_grafik_reja_v1)', async () => {
  const ver = (await one(`select versiya from t2_qator where id = $1`, [S.bolim])).versiya;
  const r = await rpc('t2_grafik_sozlama_saqla_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_razdel_id: S.bolim, p_brigada: 2, p_smena_soat: 8, p_boshlanish_sana: '2026-11-02', p_kun: null, p_kutilgan_versiya: ver, p_tozala: false }, '06a-grafik-sozlama');
  tek(r.v?.ok === true, 'bo\'lim grafik sozlamasi saqlandi', { kutilgan: 'ok', haqiqiy: r.v ?? r.msg });
  const x = await rpc('t2_grafik_sozlama_saqla_v1', { p_actor_id: S.u.kuzatuvchi, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_razdel_id: S.bolim, p_brigada: 2, p_smena_soat: 8, p_boshlanish_sana: '2026-11-02', p_kun: null, p_kutilgan_versiya: ver, p_tozala: false });
  tek(rad(x), 'kuzatuvchi grafik sozlay olmaydi', { kutilgan: 'rad', haqiqiy: x.v ?? x.msg });
  const g = await rpc('t2_grafik_reja_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_obyekt_id: S.o }, '06b-grafik-reja');
  tek(g.v?.ok === true, 'reja o\'qildi', { kutilgan: 'ok', haqiqiy: g.v ?? g.msg });
  const g2 = await rpc('t2_grafik_reja_v1', { p_actor_id: S.boss2, p_kompaniya_id: S.k, p_obyekt_id: S.o });
  tek(rad(g2), 'boshqa kompaniya rejani ko\'rmaydi', { kutilgan: 'rad', haqiqiy: g2.v ?? g2.msg });
});

await qadam('07', 'ta\'minot: zayavka -> tasdiq -> xarid -> keldi (t2_zayavka_*)', async () => {
  const z = await rpc('t2_zayavka_sorov_v1', { p_actor_id: S.u.prorab, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_nomi: 'Beton M300', p_miqdor: 10.2, p_birligi: 'm3', p_kerak_sana: '2026-11-05', p_izoh: 'sinov', p_operation_id: opOf('z1') }, '07a-zayavka');
  tek(z.v?.ok === true, 'zayavka yuborildi (prorab)', { kutilgan: 'ok', haqiqiy: z.v ?? z.msg });
  S.zay = z.v?.id ?? z.v?.zayavka_id;
  const x = await rpc('t2_zayavka_sorov_v1', { p_actor_id: S.u.kuzatuvchi, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_nomi: 'X', p_miqdor: 1, p_birligi: 'sht', p_kerak_sana: null, p_izoh: null, p_operation_id: opOf('z-x') });
  tek(rad(x), 'kuzatuvchi zayavka yubora olmaydi', { kutilgan: 'rad', haqiqiy: x.v ?? x.msg });
  const rep = await rpc('t2_zayavka_sorov_v1', { p_actor_id: S.u.prorab, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_nomi: 'Beton M300', p_miqdor: 10.2, p_birligi: 'm3', p_kerak_sana: '2026-11-05', p_izoh: 'sinov', p_operation_id: opOf('z1') });
  eq({ ...rep.v, takror: undefined }, { ...z.v, takror: undefined }, 'idempotentlik: zayavka (takror:true belgisi bilan bir xil natija)');
  eq(rep.v?.takror, true, 'takror javobida takror:true');
  const t = await rpc('t2_zayavka_tasdiq_v1', { p_actor_id: S.direktor, p_kompaniya_id: S.k, p_zayavka_id: S.zay, p_qaror: 'tasdiq', p_izoh: null, p_operation_id: opOf('zt1') }, '07b-zayavka-tasdiq');
  tek(t.v?.ok === true, 'zayavka tasdiqlandi (direktor)', { kutilgan: 'ok', haqiqiy: t.v ?? t.msg });
  const o = await rpc('t2_zayavka_xarid_oldim_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_zayavka_id: S.zay, p_miqdor: 10.2, p_narx: 500000, p_qqs_foiz: 12, p_yetkazuvchi: 'Sinov Yetkazuvchi', p_kontragent_id: null, p_birligi: 'm3', p_izoh: null, p_operation_id: opOf('xo1') }, '07c-xarid-oldim');
  tek(o.v?.ok === true, 'xarid olindi', { kutilgan: 'ok', haqiqiy: o.v ?? o.msg });
  S.xarid = o.v?.xarid_id ?? o.v?.id;
  const rt = await one(`select narx, qqs_foiz, miqdor from t2_zayavka_xarid where id = $1`, [S.xarid]);
  eq([num(rt?.narx), num(rt?.qqs_foiz), num(rt?.miqdor)], [500000, 12, 10.2], 'xarid narxi/QQS/miqdori saqlandi');
  const kx = await rpc('t2_zayavka_xarid_keldi_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_xarid_id: S.xarid, p_miqdor: 10.2, p_izoh: null, p_operation_id: opOf('xk0') });
  tek(rad(kx), 'PTO (warehouse.receive yo\'q) keldi belgilay olmaydi', { kutilgan: 'rad', haqiqiy: kx.v ?? kx.msg });
  const k = await rpc('t2_zayavka_xarid_keldi_v1', { p_actor_id: S.u.prorab, p_kompaniya_id: S.k, p_xarid_id: S.xarid, p_miqdor: 10.2, p_izoh: null, p_operation_id: opOf('xk1') }, '07d-xarid-keldi');
  if (k.v?.code === 'SKLAD_XATO' || /t2_skladga_yozish/.test(k.msg ?? JSON.stringify(k.v))) {
    nuqsonlar.push({ qadam: '07', nom: 'xarid_keldi -> t2_skladga_yozish repoda yo\'q', kutilgan: 'funksiya migratsiyalarda', haqiqiy: k.msg ?? JSON.stringify(k.v), fayl: 'supabase/migrations/20261209*: t2_zayavka_xarid_keldi_v1 -> public.t2_skladga_yozish (baseline/inventory/functions.json da bor, ta\'rifi repoda yo\'q)', daraja: 'yuqori', harness: false });
    cannot('t2_zayavka_xarid_keldi_v1 ichida chaqiriladigan public.t2_skladga_yozish migratsiyalarda yo\'q (faqat prodda) — "keldi" qadami bo\'sh bazada ishlamaydi. Ombor kirimi 08-qadamda t2_ombor_prixod_v3 orqali alohida tekshiriladi.');
  }
  tek(k.v?.ok === true, 'xarid keldi', { kutilgan: 'ok', haqiqiy: k.v ?? k.msg });
});

/** Obyekt qoldig'i (M-29 shu yerdan yechadi). */
const obyektQoldiq = async (nomi) => num((await one(`select qoldiq from t2_sklad_qoldiq where obyekt_id = $1 and nomi = $2`, [S.o, nomi]))?.qoldiq);

await qadam('08', 'ombor: prixod + obyektga berish (t2_ombor_prixod_v3, t2_ombor_chiqim_v1, t2_ombor_qoldiq_v2)', async () => {
  // 07 dagi «keldi» molni to'g'ridan obyektga yozgan: 1 harakat, obyektda 10.2 m3. Markaziy ombor hali bo'sh.
  const harakat = () => sql(`select operatsiya, obyekt_id, c11_sklad_id, obyomi::float8 h, manba, id, c11_juft_id from t2_sklad_harakat where kompaniya_id = $1 order by id`, [S.k]);
  eq((await harakat()).map((h) => [h.operatsiya, h.obyekt_id, h.h, h.manba]), [['prixod', S.o, 10.2, 'zayavka_xarid']], '07 dan: «keldi» obyektga bitta kirim yozgan');
  eq(await obyektQoldiq('Beton M300'), 10.2, '07 dan: obyekt qoldig\'i 10.2 m3');
  const sk = await one(`insert into t2_sklad_mustaqil(kompaniya_id, nomi, holat) values ($1, 'Sinov ombor', 'faol') returning id`, [S.k]);
  S.sklad = sk.id;
  const x = await rpc('t2_ombor_prixod_v3', { p_actor_id: S.u.kuzatuvchi, p_kompaniya_id: S.k, p_sklad_id: S.sklad, p_nomi: 'Beton M300', p_birligi: 'm3', p_miqdor: 10.2, p_sana: '2026-11-05', p_postavshik: 'Sinov Yetkazuvchi', p_tur: 'mat', p_izoh: null, p_sf: 'SF-1', p_narx: 500000, p_nds_holati: 'nds_siz', p_narx_xom: null, p_operation_id: opOf('pr-x') });
  tek(rad(x), 'kuzatuvchi prixod yoza olmaydi', { kutilgan: 'rad', haqiqiy: x.v ?? x.msg });
  const p = await rpc('t2_ombor_prixod_v3', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_sklad_id: S.sklad, p_nomi: 'Beton M300', p_birligi: 'm3', p_miqdor: 10.2, p_sana: '2026-11-05', p_postavshik: 'Sinov Yetkazuvchi', p_tur: 'mat', p_izoh: null, p_sf: 'SF-1', p_narx: 500000, p_nds_holati: 'nds_siz', p_narx_xom: null, p_operation_id: opOf('pr1') }, '08a-prixod');
  tek(p.v?.ok === true, 'prixod yozildi', { kutilgan: 'ok', haqiqiy: p.v ?? p.msg });
  const rep = await rpc('t2_ombor_prixod_v3', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_sklad_id: S.sklad, p_nomi: 'Beton M300', p_birligi: 'm3', p_miqdor: 10.2, p_sana: '2026-11-05', p_postavshik: 'Sinov Yetkazuvchi', p_tur: 'mat', p_izoh: null, p_sf: 'SF-1', p_narx: 500000, p_nds_holati: 'nds_siz', p_narx_xom: null, p_operation_id: opOf('pr1') });
  tek(rep.v?.ok === true, 'takror prixod ok qaytaradi', { kutilgan: 'ok', haqiqiy: rep.v ?? rep.msg });
  eq((await harakat()).slice(1).map((h) => [h.operatsiya, h.obyekt_id, h.c11_sklad_id, h.h, h.manba]), [['prixod', null, S.sklad, 10.2, 'ombor_prixod_v1']], 'idempotentlik: markaziy omborga bitta kirim');
  const c = await rpc('t2_ombor_chiqim_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_sklad_id: S.sklad, p_nomi: 'Beton M300', p_birligi: 'm3', p_miqdor: 6, p_sana: '2026-11-10', p_qabul_qiluvchi: 'Sinov Prorab', p_qabul_turi: 'brigada', p_obyekt_id: S.o, p_izoh: null, p_operation_id: opOf('ch1'), p_manfiy_ruxsat: false }, '08b-chiqim');
  tek(c.v?.ok === true, 'obyektga berildi (6 m3)', { kutilgan: 'ok', haqiqiy: c.v ?? c.msg });
  const c2 = await rpc('t2_ombor_chiqim_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_sklad_id: S.sklad, p_nomi: 'Beton M300', p_birligi: 'm3', p_miqdor: 6, p_sana: '2026-11-10', p_qabul_qiluvchi: 'Sinov Prorab', p_qabul_turi: 'brigada', p_obyekt_id: S.o, p_izoh: null, p_operation_id: opOf('ch1'), p_manfiy_ruxsat: false });
  eq([c2.v?.ok, c2.v?.takror], [true, true], 'takror berish ikkinchi ko\'chirish qilmaydi');
  // Berish ikki tomonlama: markazdan rasxod 6 <-> obyektga prixod 6 (bir-biriga bog'langan juft).
  const juft = (await harakat()).slice(2); const ob = juft.find((h) => h.obyekt_id === S.o), mz = juft.find((h) => h.c11_sklad_id === S.sklad);
  eq([juft.length, ob?.operatsiya, ob?.h, mz?.operatsiya, mz?.h, mz?.c11_juft_id === ob?.id], [2, 'prixod', 6, 'rasxod', 6, true], 'berish jufti: markazdan rasxod 6, obyektga prixod 6');
  eq(await obyektQoldiq('Beton M300'), 16.2, 'obyekt qoldig\'i 10.2 + 6 = 16.2 m3');
  const ortiq = await rpc('t2_ombor_chiqim_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_sklad_id: S.sklad, p_nomi: 'Beton M300', p_birligi: 'm3', p_miqdor: 100, p_sana: '2026-11-10', p_qabul_qiluvchi: 'Sinov Prorab', p_qabul_turi: 'brigada', p_obyekt_id: S.o, p_izoh: null, p_operation_id: opOf('ch2'), p_manfiy_ruxsat: false });
  tek(rad(ortiq), 'qoldiqdan ortiq chiqim rad etiladi (manfiy qoldiq yo\'q)', { kutilgan: 'rad', haqiqiy: ortiq.v ?? ortiq.msg, daraja: 'yuqori' });
  const q = await rpc('t2_ombor_qoldiq_v2', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_sklad_id: S.sklad, p_filtr: { __j: {} }, p_limit: 50, p_offset: 0 }, '08c-qoldiq');
  // 10.2 - 6 = 4.2 m3
  eq((q.v?.qatorlar ?? []).filter((x) => x.nomi === 'Beton M300').map((x) => num(x.qoldiq)), [4.2], 'markaziy ombor qoldig\'i 4.2 m3 (10.2 - 6)');
  eq(await obyektQoldiq('Beton M300'), 16.2, 'rad etilgan ortiqcha chiqim obyekt qoldig\'ini o\'zgartirmaydi');
  const q2 = await rpc('t2_ombor_qoldiq_v2', { p_actor_id: S.boss2, p_kompaniya_id: S.k, p_sklad_id: S.sklad, p_filtr: { __j: {} }, p_limit: 50, p_offset: 0 });
  tek(rad(q2), 'boshqa kompaniya qoldiqni ko\'rmaydi', { kutilgan: 'rad', haqiqiy: q2.v ?? q2.msg });
});

/** Yon ta'sirsiz sinov: begin ... rollback (ruxsat/rad tekshiruvlari bazani o'zgartirmasin). */
async function sinay(fn) { await db.exec('begin'); try { return await fn(); } finally { await db.exec('rollback'); } }
const op2 = (a) => a; // o'qilishi uchun

await qadam('09', 'fakt yozuvlari — 1-oy (t2_fakt_yoz_v2)', async () => {
  // 1-oy: A ishi 6 m3 (10-noyabr), B ishi 12 m2 (20-noyabr).
  const a = await rpc('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-11-10', p_qatorlar: { __j: [{ qator_id: S.ishA, hajm: 6 }] }, p_actor_id: S.u.prorab, p_operation_id: opOf('f-a1'), p_izoh: 'sinov', p_raqam: null, p_actor_label: null }, '09a-fakt-a');
  tek(a.v?.ok === true, 'A ish fakti yozildi (6 m3)', { kutilgan: 'ok', haqiqiy: a.v ?? a.msg });
  const b = await rpc('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-11-20', p_qatorlar: { __j: [{ qator_id: S.ishB, hajm: 12 }] }, p_actor_id: S.u.prorab, p_operation_id: opOf('f-b1'), p_izoh: 'sinov', p_raqam: null, p_actor_label: null }, '09b-fakt-b');
  tek(b.v?.ok === true, 'B ish fakti yozildi (12 m2)', { kutilgan: 'ok', haqiqiy: b.v ?? b.msg });
  const rep = await rpc('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-11-10', p_qatorlar: { __j: [{ qator_id: S.ishA, hajm: 6 }] }, p_actor_id: S.u.prorab, p_operation_id: opOf('f-a1'), p_izoh: 'sinov', p_raqam: null, p_actor_label: null });
  const cnt = await one(`select count(*)::int n from t2_akt where obyekt_id = $1 and tur = 'fakt' and holat <> 'bekor'`, [S.o]);
  eq(cnt.n, 2, 'idempotentlik: takror operation_id yangi fakt hujjati yaratmaydi (2 ta fakt hujjati)', { fayl: 't2_fakt_yoz_v2' });
  // fakt hajmi jami: A=6, B=12
  const f = await sql(`select aq.qator_id, sum(aq.hajm) h from t2_akt a join t2_akt_qator aq on aq.akt_id = a.id where a.obyekt_id = $1 and a.tur = 'fakt' and a.holat <> 'bekor' group by 1`, [S.o]);
  const fm = Object.fromEntries(f.map((r) => [r.qator_id, num(r.h)]));
  eq([fm[S.ishA], fm[S.ishB]], [6, 12], 'fakt hajmlari A=6, B=12');
  // Ruxsat: kuzatuvchi (fakt.write yo'q) fakt yoza oladimi? (t2_fakt_yoz_v2 faqat a'zolikni tekshiradi — rolni emas)
  const kz = await sinay(() => rpc('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-11-21', p_qatorlar: { __j: [{ qator_id: S.ishA, hajm: 1 }] }, p_actor_id: S.u.kuzatuvchi, p_operation_id: opOf('f-kz'), p_izoh: null, p_raqam: null, p_actor_label: null }, '09c-fakt-kuzatuvchi'));
  tek(rad(kz), 'kuzatuvchi (fakt.write yo\'q) fakt yoza olmaydi (SQL darajasida)', { kutilgan: 'rad', haqiqiy: kz.v?.ok === true ? 'ok:true (yozildi)' : (kz.v ?? kz.msg), fayl: 'migrations: t2_fakt_yoz_v2 faqat t2_actor_kompaniya_azo_tekshir, fakt.write yo\'q (gateway: write-command-policy.ts:290)', daraja: 'o\'rta' });
  const bg = await rpc('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-11-21', p_qatorlar: { __j: [{ qator_id: S.ishA, hajm: 1 }] }, p_actor_id: S.boss2, p_operation_id: opOf('f-bg'), p_izoh: null, p_raqam: null, p_actor_label: null });
  tek(rad(bg), 'boshqa kompaniya fakt yoza olmaydi', { kutilgan: 'rad', haqiqiy: bg.v ?? bg.msg });
  const nol = await rpc('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-11-21', p_qatorlar: { __j: [{ qator_id: S.ishA, hajm: 0 }] }, p_actor_id: S.u.prorab, p_operation_id: opOf('f-nol'), p_izoh: null, p_raqam: null, p_actor_label: null });
  eq(nol.v?.code, 'FAKT_LINE_INVALID', 'nol hajm rad etiladi');
});

await qadam('10', 'ish jurnali (mijoz agregati: t2_akt/t2_akt_qator fakt qatorlari, kun bo\'yicha)', async () => {
  // Mijoz (frontend/src/api/t2-ish-jurnali.ts) RPC emas, to'g'ridan jadvaldan o'qiydi — xuddi shu so'rov bajariladi.
  const r = await sql(`select a.id, a.oy, a.sana, aq.qator_id, aq.hajm, aq.summa from t2_akt a join t2_akt_qator aq on aq.akt_id = a.id where a.obyekt_id = $1 and a.tur = 'fakt' and a.holat <> 'bekor' order by a.id`, [S.o]);
  eq(r.length, 2, '2 ta jurnal yozuvi');
  eq(r.map((x) => num(x.hajm)), [6, 12], 'jurnal hajmlari');
  const jm = JSON.stringify({ rpc: 'TABLE t2_akt+t2_akt_qator (mijoz o\'qiydi)', rows: r }, null, 2); if (FIX_YOZ) writeFileSync(FIX + '10-ish-jurnali-qatorlar.json', jm); else fixBugun.set('10-ish-jurnali-qatorlar.json', jm); fixList.push('10-ish-jurnali-qatorlar.json');
  // Fakt qatorida narx saqlanmaydi (narx F-2 da qayd etiladi): summa = null (noma'lum), 0 EMAS.
  eq(r.map((x) => x.summa), [null, null], 'fakt qator summasi noma\'lum = null (0 emas)');
});

await qadam('11', 'AOSR (t2_aosr_yoz_v2)', async () => {
  const m = { tur: 'aosr', raqam: 'AOSR-1', sana: '2026-11-12', ish_nomi: 'Beton quyish', ish_tavsifi: 'poydevor', boshlanish_sana: '2026-11-10', tugash_sana: '2026-11-12', materiallar: 'Beton M300', izoh: 'sinov' };
  const r = await rpc('t2_aosr_yoz_v2', { p_kompaniya_id: S.k, p_obyekt_id: S.o, p_malumot: { __j: m }, p_id: null, p_kutilgan_versiya: null, p_operation_id: opOf('aosr1'), p_kim: 'actor:' + S.u.pto }, '11a-aosr');
  tek(r.v?.ok === true, 'AOSR yaratildi', { kutilgan: 'ok', haqiqiy: r.v ?? r.msg });
  S.aosr = r.v?.id;
  const rep = await rpc('t2_aosr_yoz_v2', { p_kompaniya_id: S.k, p_obyekt_id: S.o, p_malumot: { __j: m }, p_id: null, p_kutilgan_versiya: null, p_operation_id: opOf('aosr1'), p_kim: 'actor:' + S.u.pto });
  eq((await one(`select count(*)::int n from t2_aosr where obyekt_id = $1 and raqam = 'AOSR-1'`, [S.o])).n, 1, 'idempotentlik: bitta AOSR');
  const bg = await rpc('t2_aosr_yoz_v2', { p_kompaniya_id: S.k2, p_obyekt_id: S.o, p_malumot: { __j: m }, p_id: null, p_kutilgan_versiya: null, p_operation_id: opOf('aosr-bg'), p_kim: 'x' });
  tek(rad(bg), 'boshqa kompaniya id si bilan begona obyektga AOSR yozib bo\'lmaydi', { kutilgan: 'rad', haqiqiy: bg.v ?? bg.msg });
  const ts = await rpc('t2_aosr_yoz_v2', { p_kompaniya_id: S.k, p_obyekt_id: S.o, p_malumot: { __j: { ...m, raqam: 'AOSR-2', holat: 'tasdiqlangan' } }, p_id: null, p_kutilgan_versiya: null, p_operation_id: opOf('aosr-ts'), p_kim: 'x' });
  eq(ts.v?.code, 'TASDIQ_BOSHQA_TOMON', 'yozuvchi o\'zi «tasdiqlangan» qo\'ya olmaydi');
  // Shakl: xato javoblarida ba'zan faqat `error` (code yo'q) — mijoz kodga tayanadi.
  const yomon = await rpc('t2_aosr_yoz_v2', { p_kompaniya_id: S.k, p_obyekt_id: S.o, p_malumot: { __j: { tur: 'xato' } }, p_id: null, p_kutilgan_versiya: null, p_operation_id: opOf('aosr-yomon'), p_kim: 'x' }, '11b-aosr-xato');
  tek(!!yomon.v?.code, 'ok:false javobida `code` maydoni bor (mijoz xato kodiga tayanadi)', { kutilgan: 'code', haqiqiy: yomon.v, fayl: 'migrations: t2_aosr_yoz_v2 — "tur noto\'g\'ri" faqat error matni qaytaradi', daraja: 'past' });
  // Ruxsat gateway qatlamida (frontend/functions/_shared/write-command-policy.ts: aosr_yoz_v2 -> document.write); SQL aktor qabul qilmaydi.
  const pol = readFileSync(new URL('../../frontend/functions/_shared/write-command-policy.ts', import.meta.url), 'utf8');
  tek(/aosr_yoz_v2:\s*'document\.write'/.test(pol), 'AOSR yozish ruxsati gateway siyosatida (document.write) belgilangan', { kutilgan: 'document.write', haqiqiy: 'yo\'q' });
});

/** F-2 qatorlari haqiqiy shaklda: ish narxsiz (ongli), narx uning resurslarida (hajm = norma x ish hajmi). Shunda hujjat jami = yadro jami. */
async function f2Ish(ishId, hajm, stornoAkt = null) {
  const res = await sql(`select id, coalesce(norma, hajm / (select w.hajm from t2_qator w where w.id = $1))::float8 norma, narx::float8 narx from t2_qator q where ota_id = $1 and versiya_holat = 'faol'
     and not exists (select 1 from t2_qator z where z.replaces_line_id = q.id) order by id`, [ishId]);
  const m2 = (x) => Math.round(x * 1e6) / 1e6;
  const l = [{ qator_id: ishId, certified_quantity: hajm, price_intentionally_absent: true },
    ...res.map((r) => { const h = m2(hajm * r.norma); return { qator_id: r.id, certified_quantity: h, ...(r.narx == null ? { price_intentionally_absent: true } : { certified_unit_price: r.narx, certified_amount: m2(h * r.narx) }) }; })];
  if (!stornoAkt) return l;
  for (const x of l) { const mq = (await one(`select id from t2_akt_qator where akt_id = $1 and qator_id = $2`, [stornoAkt, x.qator_id])).id; Object.assign(x, { manba_akt_qator_id: mq, raw_snapshot: { source: 'storno', stornoOf: stornoAkt }, izoh: 'storno: ortiqcha yozilgan' }); }
  return l;
}

await qadam('12', 'F-2 qoralama (1-oy) + bir obyekt/bir oy qoidasi (t2_akt_yarat_v2)', async () => {
  // 1-oy F-2, A 6 m3: beton 6.12 x 500 000 = 3 060 000; armatura 0.6 x 12 000 000 = 7 200 000; ishchi 30 x 10 000 = 300 000; qoplama 12 m2 NARXSIZ -> 10 560 000.00.
  // B 12 m2: qolip taxtasi 6 x 2 000 000 = 12 000 000.00. Jami 22 560 000.00 (ustamasiz, QQS siz).
  const lines = [...await f2Ish(S.ishA, 6), ...await f2Ish(S.ishB, 12)];
  eq(lines.map((x) => x.certified_amount ?? null), [null, 3060000, 7200000, 300000, null, null, 12000000], 'F-2 qatorlari: pul faqat resurslarda');
  const x = await sinay(() => rpc('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-11-01', p_qatorlar: { __j: lines }, p_actor_id: S.u.kuzatuvchi, p_raqam: 'F2-11', p_operation_id: opOf('f2x'), p_manba: 'sinov' }));
  tek(rad(x), 'kuzatuvchi F-2 tuza olmaydi (SQL darajasida)', { kutilgan: 'rad', haqiqiy: x.v ?? x.msg, fayl: 'migrations: t2_akt_yarat_v2 faqat t2_actor_kompaniya_azo_tekshir; f2.prepare faqat gateway siyosatida (write-command-policy.ts:138)', daraja: 'o\'rta' });
  const polF = readFileSync(new URL('../../frontend/functions/_shared/write-command-policy.ts', import.meta.url), 'utf8');
  tek(/akt_yarat_v2:\s*'f2\.prepare'/.test(polF) && /fakt_yoz_v2:\s*'fakt\.write'/.test(polF), 'gateway siyosati F-2/fakt yozishni f2.prepare/fakt.write bilan himoyalagan', { kutilgan: 'bor', haqiqiy: 'yo\'q' });
  const r = await rpc('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-11-01', p_qatorlar: { __j: lines }, p_actor_id: S.u.pto, p_raqam: 'F2-11', p_operation_id: opOf('f2m1'), p_manba: 'sinov' }, '12a-f2-yarat');
  tek(r.v?.ok === true, 'F-2 qoralama yaratildi', { kutilgan: 'ok', haqiqiy: r.v ?? r.msg });
  S.f2m1 = r.v?.akt_id;
  const a = await one(`select hujjat_jami, lifecycle_status, holat, versiya from t2_akt where id = $1`, [S.f2m1]);
  eq(tiyin(a?.hujjat_jami), 2256000000, 'F-2 jami 22 560 000.00 (10 560 000 + 12 000 000)');
  eq([a?.lifecycle_status, a?.holat], ['draft', 'qoralama'], 'boshlang\'ich holat draft/qoralama');
  const rep = await rpc('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-11-01', p_qatorlar: { __j: lines }, p_actor_id: S.u.pto, p_raqam: 'F2-11', p_operation_id: opOf('f2m1'), p_manba: 'sinov' }, '12a2-f2-takror');
  tek(rep.v?.ok === true && rep.v?.takror === true && rep.v?.akt_id === S.f2m1, 'idempotentlik: bir xil operation_id bilan F-2 yaratishni takrorlash o\'sha aktni (takror:true) qaytarishi kerak', { kutilgan: { ok: true, takror: true, akt_id: S.f2m1 }, haqiqiy: { ok: rep.v?.ok, code: rep.v?.code, kesish: rep.v?.kesish }, fayl: 'migrations: t2_akt_yarat_v2 — F2_OY_QATOR_TAKROR tekshiruvi operation_id qidiruvidan OLDIN ishlaydi; tarmoq qayta urinishi (retry) xato oladi', daraja: 'yuqori' });
  // Bir obyekt x bir oy = bitta F-2: shu oy uchun bir xil qatorlar bilan ikkinchi qoralama rad etiladi.
  const dup = await rpc('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-11-01', p_qatorlar: { __j: lines }, p_actor_id: S.u.pto, p_raqam: 'F2-11b', p_operation_id: opOf('f2m1-dup'), p_manba: 'sinov' }, '12b-f2-oy-takror');
  eq(dup.v?.code, 'F2_OY_QATOR_TAKROR', 'bir obyekt/bir oy: takroriy qatorlar bilan 2-qoralama rad');
  // Boshqa qator bilan 2-hujjat: qoida "obyekt x oy = bitta F-2" bo'lsa bu ham rad etilishi kerak.
  const ek = await rpc('t2_ish_abc_saqla_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_command: 'additional', p_ota_qator_id: S.bolim, p_almashtirilayotgan_qator_id: null, p_ish: { __j: { nom: 'Qo\'shimcha ish C', birlik: 'sht', hajm: 1 } }, p_resurslar: { __j: [{ nom: 'Detal', birlik: 'sht', hajm: 1, kat: 'МАТ', narx: 100000 }] }, p_fakt_hajm: null, p_sana: null, p_sabab: 'sinov C', p_operation_id: opOf('ishC'), p_kutilgan_versiya: (await one(`select versiya from t2_qator where id = $1`, [S.bolim])).versiya });
  S.ishC = ek.v?.qator_id;
  const ikkinchi = await rpc('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-11-01', p_qatorlar: { __j: await f2Ish(S.ishC, 1) }, p_actor_id: S.u.pto, p_raqam: 'F2-11c', p_operation_id: opOf('f2m1-c'), p_manba: 'sinov' }, '12c-f2-ikkinchi-hujjat');
  tek(ikkinchi.v?.code === 'F2_OY_HUJJAT_BOR', 'bir obyekt/bir oy: BOSHQA qator bilan ikkinchi F-2 qoralama ham rad etilishi kerak (qoida: obyekt x oy = bitta F-2)', { kutadi: '20270212014400', kutilgan: 'rad', haqiqiy: ikkinchi.v ?? ikkinchi.msg, fayl: 'migrations: t2_akt_yarat_v2 -> _t2_f2_qator_kesish_v1 faqat bir xil QATOR kesishishini tekshiradi, hujjat sonini emas', daraja: 'o\'rta' });
  if (ikkinchi.v?.ok === true) S.f2m1b = ikkinchi.v.akt_id;
  const t = await rpc('t2_f2_oy_takror_v1', { p_kompaniya_id: S.k, p_actor_id: S.u.pto, p_obyekt_ids: [S.o], p_oy: '2026-11-01' }, '12d-f2-oy-takror-hisobot');
  tek(!t.threw, 't2_f2_oy_takror_v1 o\'qiladi', { kutilgan: 'jsonb', haqiqiy: t.msg ?? 'ok' });
});

const holatOl = async (id) => (await one(`select versiya, lifecycle_status ls, holat, hujjat_jami from t2_akt where id = $1`, [id]));
const trans = (id, to, actor, ver, opn, reason = null) => rpc('t2_akt_lifecycle_transition_v1', { p_kompaniya_id: S.k, p_akt_id: id, p_to_status: to, p_actor_id: actor, p_expected_version: ver, p_operation_id: opOf(opn), p_reason: reason }, '13-lc-' + opn);

await qadam('13', 'F-2 tasdiqlash zanjiri (1-oy): draft -> submitted -> checked -> approved (t2_akt_lifecycle_transition_v1)', async () => {
  // Qo'shimcha (BOSHQA qatorli) 2-hujjat: bekor qilinadi, jami 22 560 000.00 dan qolmaydi.
  if (S.f2m1b) {
    const h = await holatOl(S.f2m1b);
    const c = await trans(S.f2m1b, 'cancelled', S.u.pto, h.versiya, 'c-b', 'sinov: ortiqcha hujjat');
    tek(c.v?.ok === true, 'ortiqcha F-2 qoralama bekor qilindi', { kutilgan: 'ok', haqiqiy: c.v ?? c.msg });
  }
  let h = await holatOl(S.f2m1);
  const bg = await trans(S.f2m1, 'submitted', S.boss2, h.versiya, 't-bg');
  tek(rad(bg), 'boshqa kompaniya direktori F-2 ni yubora olmaydi', { kutilgan: 'rad', haqiqiy: bg.v ?? bg.msg });
  const bux = await trans(S.f2m1, 'submitted', S.u.bugalter, h.versiya, 't-bux');
  tek(rad(bux), 'bugalter (f2.prepare yo\'q) yubora olmaydi', { kutilgan: 'rad', haqiqiy: bux.v ?? bux.msg });
  const s = await trans(S.f2m1, 'submitted', S.u.pto, h.versiya, 't-sub');
  tek(s.v?.ok === true, 'yuborildi', { kutilgan: 'ok', haqiqiy: s.v ?? s.msg });
  const s2 = await trans(S.f2m1, 'submitted', S.u.pto, h.versiya, 't-sub');
  eq([s2.v?.ok, s2.v?.retry], [true, true], 'idempotentlik: takror operation_id retry:true');
  const stale = await trans(S.f2m1, 'checked', S.direktor, h.versiya, 't-stale');
  eq(stale.v?.code, 'STALE_VERSION', 'eskirgan versiya rad etiladi');
  h = await holatOl(S.f2m1);
  const ck = await trans(S.f2m1, 'checked', S.direktor, h.versiya, 't-chk');
  tek(ck.v?.ok === true, 'tekshirildi', { kutilgan: 'ok', haqiqiy: ck.v ?? ck.msg });
  h = await holatOl(S.f2m1);
  const skip = await sinay(() => trans(S.f2m1, 'submitted', S.u.pto, h.versiya, 't-skip'));
  eq(skip.v?.code, 'INVALID_LIFECYCLE_TRANSITION', 'checked -> submitted taqiqlangan');
  const ap = await trans(S.f2m1, 'approved', S.direktor, h.versiya, 't-app');
  tek(ap.v?.ok === true, 'tasdiqlandi', { kutilgan: 'ok', haqiqiy: ap.v ?? ap.msg });
  h = await holatOl(S.f2m1);
  eq([h.ls, h.holat, tiyin(h.hujjat_jami)], ['approved', 'tasdiqlangan', 2256000000], 'tasdiqlangan F-2 jami 22 560 000.00');
  // Tasdiqlangan hujjat qatorlari o'zgarmas
  for (const [ustun, ifoda] of [['hajm', 'hajm + 1'], ['narx', 'narx + 1'], ['certified_quantity', 'certified_quantity + 1'], ['certified_amount', 'certified_amount + 1']]) {
    const mut = await sinay(async () => { try { await db.query(`update t2_akt_qator set ${ustun} = ${ifoda} where akt_id = $1`, [S.f2m1]); return { threw: false }; } catch (e) { return { threw: true, msg: e.message }; } });
    tek(mut.threw, `tasdiqlangan F-2 qatorining ${ustun} ustunini to'g'ridan UPDATE bilan o'zgartirib bo'lmaydi`, { kutilgan: 'xato', haqiqiy: 'o\'zgardi (UPDATE muvaffaqiyatli)', fayl: 'migrations: t2_akt_qator triggerlari (certified_freeze_v1_trg, versiya_guard_trg) tasdiqlangan hujjat qatorini to\'liq qulflamaydi', daraja: ustun.startsWith('certified') ? 'yuqori' : 'o\'rta' });
  }
  // SoD: korporativ rejimda bir kishi yuborib-tekshira olmaydi (boshqa oy, rollback)
  const sod = await sinay(async () => {
    await db.query(`update t2_kompaniya set f2_tasdiq_rejimi = 'korporativ' where id = $1`, [S.k]);
    const n = await rpc('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-10-01', p_qatorlar: { __j: await f2Ish(S.ishA, 1) }, p_actor_id: S.u.pto, p_raqam: 'F2-10', p_operation_id: opOf('sod-n'), p_manba: 'sinov' });
    const hh = await holatOl(n.v?.akt_id);
    await trans(n.v.akt_id, 'submitted', S.u.pto, hh.versiya, 'sod-1');
    const h2 = await holatOl(n.v.akt_id);
    return trans(n.v.akt_id, 'checked', S.u.pto, h2.versiya, 'sod-2');
  });
  eq(sod.v?.code, 'SOD_TEKSHIRUVCHI_YUBORUVCHI', 'korporativ rejim: yuboruvchi o\'zi tekshira olmaydi (SoD)');
});

await qadam('14', 'M-29 (material sarfi): t2_m29_bajar_v2', async () => {
  const bet = await one(`select id from t2_qator where ota_id = $1 and nom = 'Beton M300'`, [S.ishA]);
  // Manba — obyekt qoldig'i: 07 «keldi» (10.2) + 08 ombordan berilgan (6) = 16.2 m3. Qo'lda hech narsa kiritilmaydi.
  eq(await obyektQoldiq('Beton M300'), 16.2, 'M-29 dan oldin obyekt qoldig\'i 16.2 m3');
  const q = [{ nomi: 'Beton M300', birligi: 'm3', miqdor: 6, qatorlar: [{ qator_id: bet.id, miqdor: 6 }] }];
  const x = await sinay(() => rpc('t2_m29_bajar_v2', { p_actor_id: S.u.kuzatuvchi, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_davr: '2026-11', p_qatorlar: { __j: q }, p_operation_id: opOf('m29-x') }));
  tek(rad(x), 'kuzatuvchi M-29 bajara olmaydi', { kutilgan: 'rad', haqiqiy: x.v ?? x.msg });
  const r = await rpc('t2_m29_bajar_v2', { p_actor_id: S.u.prorab, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_davr: '2026-11', p_qatorlar: { __j: q }, p_operation_id: opOf('m29-1') }, '14a-m29');
  tek(r.v?.ok === true, 'M-29 bajarildi (6 m3 beton -> smeta qatori)', { kutilgan: 'ok', haqiqiy: r.v ?? r.msg });
  const rep = await rpc('t2_m29_bajar_v2', { p_actor_id: S.u.prorab, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_davr: '2026-11', p_qatorlar: { __j: q }, p_operation_id: opOf('m29-1') });
  tek(rep.v?.ok === true, 'idempotentlik: takror M-29 ok (ikkilanmaydi)', { kutilgan: 'ok', haqiqiy: rep.v ?? rep.msg });
  const n = await one(`select count(*)::int n, coalesce(sum(miqdor),0) s from t2_m29_chiqim_qator where obyekt_id = $1`, [S.o]);
  eq([n.n, num(n.s)], [1, 6], 'M-29 taqsimoti: 1 yozuv, 6 m3 (takrordan ikkilanmagan)');
  eq(await obyektQoldiq('Beton M300'), 10.2, 'sarf obyekt qoldig\'idan yechildi: 16.2 - 6 = 10.2 (bir marta)');
  const og = await rpc('t2_m29_bajar_v2', { p_actor_id: S.u.prorab, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_davr: '2026-12', p_qatorlar: { __j: [{ nomi: 'Beton M300', birligi: 'm3', miqdor: 50, qatorlar: [{ qator_id: bet.id, miqdor: 50 }] }] }, p_operation_id: opOf('m29-og') }, '14z-m29-qoldiqsiz');
  eq(og.v?.code, 'QOLDIQ_YETMAYDI', 'obyektda boridan ortiq sarf (50 > 10.2) rad etiladi', { daraja: 'yuqori' });
  eq(await obyektQoldiq('Beton M300'), 10.2, 'rad etilgan sarf qoldiqqa tegmaydi');
  const lst = await rpc('t2_m29_chiqim_izi_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_davr: '2026-11' }, '14b-m29-izi');
  tek(!lst.threw && lst.v?.ok !== false, 'M-29 izi o\'qiladi', { kutilgan: 'ok', haqiqiy: lst.v ?? lst.msg });
});

await qadam('15', 'nakopitelniy (t2_nakopitelniy_v2) — 1-oy', async () => {
  const r = await rpc('t2_nakopitelniy_v2', { p_obyekt_id: S.o, p_actor_id: S.u.pto, p_davr: '2026-11-30', p_limit: 200, p_faqat_faol: false, p_offset: 0 }, '15a-nakopitelniy-m1');
  tek(r.v && !r.threw, 'nakopitelniy o\'qildi', { kutilgan: 'jsonb', haqiqiy: r.msg ?? typeof r.v });
  S.nak1 = r.v;
  const bg = await rpc('t2_nakopitelniy_v2', { p_obyekt_id: S.o, p_actor_id: S.boss2, p_davr: '2026-11-30', p_limit: 10, p_faqat_faol: false, p_offset: 0 });
  tek(rad(bg), 'boshqa kompaniya nakopitelniyni ko\'rmaydi', { kutilgan: 'rad', haqiqiy: bg.v ? JSON.stringify(bg.v).slice(0, 120) : bg.msg });
  eq([tiyin(r.v?.jami?.baseline_summa), num(r.v?.jami?.narx_variance_summa)], [2256000000, 0], 'smeta narxida yozilgan F-2: baza summasi 22 560 000.00, narx farqi 0');
  const mt = readFileSync(new URL('../../frontend/src/api/t2-nakopitelniy.ts', import.meta.url), 'utf8');
  eq([r.v?.davrlar?.[0]?.davr_muhr, /davr_muhr: boolean \| null/.test(mt)], [false, true], 'davrlar[].davr_muhr: server boolean, mijoz turi ham boolean | null');
  eq([tiyin(r.v?.jami?.jami_tasdiqlangan_summa), tiyin(r.v?.jami?.joriy_tasdiqlangan_summa)], [2256000000, 2256000000], 'nakopitelniy 1-oy: jami va joriy tasdiqlangan 22 560 000.00');
});

await qadam('16', 'Forma-3 (t2_forma3_yarat_v1 / dastlabki / royxat) — 1-oy', async () => {
  const x = await sinay(() => rpc('t2_forma3_yarat_v1', { p_actor_id: S.u.kuzatuvchi, p_loyiha_id: S.loyiha, p_obyekt_id: S.o, p_shartnoma_id: S.sh, p_davr_boshi: '2026-11-01', p_davr_oxiri: '2026-11-30', p_akt_ids: [S.f2m1], p_raqam: 'F3-11', p_operation_id: opOf('f3-x') }));
  tek(rad(x), 'kuzatuvchi Forma-3 tuza olmaydi', { kutilgan: 'rad', haqiqiy: x.v ?? x.msg });
  const r = await rpc('t2_forma3_yarat_v1', { p_actor_id: S.u.bugalter, p_loyiha_id: S.loyiha, p_obyekt_id: S.o, p_shartnoma_id: S.sh, p_davr_boshi: '2026-11-01', p_davr_oxiri: '2026-11-30', p_akt_ids: [S.f2m1], p_raqam: 'F3-11', p_operation_id: opOf('f3-1') }, '16a-forma3-yarat');
  tek(r.v?.ok === true, 'Forma-3 yaratildi (bugalter)', { kutilgan: 'ok', haqiqiy: r.v ?? r.msg });
  S.f3 = r.v?.forma3_id;
  const rep = await rpc('t2_forma3_yarat_v1', { p_actor_id: S.u.bugalter, p_loyiha_id: S.loyiha, p_obyekt_id: S.o, p_shartnoma_id: S.sh, p_davr_boshi: '2026-11-01', p_davr_oxiri: '2026-11-30', p_akt_ids: [S.f2m1], p_raqam: 'F3-11', p_operation_id: opOf('f3-1') });
  eq([rep.v?.ok, rep.v?.takror, rep.v?.forma3_id], [true, true, S.f3], 'idempotentlik: takror operation_id bir xil Forma-3');
  eq(tiyin(r.v?.bajarilgan_f2_summa), 2256000000, 'Forma-3 bajarilgan F-2 summasi 22 560 000.00');
  eq(r.v?.f2_summa_nomalum, 1, 'narxi noma\'lum 1 ta material (Qoplama) ochiq aytiladi, 0 deb yutilmaydi');
  const dup = await rpc('t2_forma3_yarat_v1', { p_actor_id: S.u.bugalter, p_loyiha_id: S.loyiha, p_obyekt_id: S.o, p_shartnoma_id: S.sh, p_davr_boshi: '2026-11-01', p_davr_oxiri: '2026-11-30', p_akt_ids: [S.f2m1], p_raqam: 'F3-11b', p_operation_id: opOf('f3-dup') });
  tek(rad(dup), 'bir F-2 ikkinchi Forma-3 ga kirmaydi', { kutilgan: 'rad', haqiqiy: dup.v ?? dup.msg });
  const d = await rpc('t2_forma3_dastlabki_v1', { p_forma3_id: S.f3, p_actor_id: S.u.bugalter }, '16b-forma3-dastlabki');
  tek(!d.threw && d.v?.ok !== false, 'Forma-3 dastlabki hisob o\'qiladi', { kutilgan: 'ok', haqiqiy: d.v ?? d.msg });
  const l = await rpc('t2_forma3_royxat_v1', { p_loyiha_id: S.loyiha, p_obyekt_id: S.o, p_actor_id: S.u.bugalter }, '16c-forma3-royxat');
  tek(!l.threw && l.v?.ok !== false, 'Forma-3 ro\'yxati o\'qiladi', { kutilgan: 'ok', haqiqiy: l.v ?? l.msg });
  const bg = await rpc('t2_forma3_royxat_v1', { p_loyiha_id: S.loyiha, p_obyekt_id: S.o, p_actor_id: S.boss2 });
  tek(rad(bg) || JSON.stringify(bg.v).indexOf('F3-11') < 0, 'boshqa kompaniya Forma-3 ni ko\'rmaydi', { kutilgan: 'rad/bo\'sh', haqiqiy: bg.v ?? bg.msg });
});

await qadam('17', 'buyurtmachi to\'lovi + solishtirma (t2_tolov_yoz, t2_tolov_zanjir_v1, t2_shartnoma_svod_v1)', async () => {
  // To'lov: 10 000 000.00; F-2 22 560 000.00 => to'lanmagan qoldiq 12 560 000.00 (qo'lda).
  const x = await sinay(() => rpc('t2_tolov_yoz', { p_shartnoma_id: S.sh, p_summa: 10000000, p_tur: 'tolov', p_sana: '2026-12-01', p_obyekt_id: S.o, p_izoh: 'sinov', p_operation_id: opOf('tl-x'), p_kompaniya_id: S.k, p_manba: 'sinov', p_kim: 'actor:' + S.u.kuzatuvchi }));
  const r = await rpc('t2_tolov_yoz', { p_shartnoma_id: S.sh, p_summa: 10000000, p_tur: 'tolov', p_sana: '2026-12-01', p_obyekt_id: S.o, p_izoh: 'sinov', p_operation_id: opOf('tl-1'), p_kompaniya_id: S.k, p_manba: 'sinov', p_kim: 'actor:' + S.u.bugalter }, '17a-tolov-yoz');
  tek(r.v?.ok === true, 'to\'lov yozildi', { kutilgan: 'ok', haqiqiy: r.v ?? r.msg });
  const rep = await rpc('t2_tolov_yoz', { p_shartnoma_id: S.sh, p_summa: 10000000, p_tur: 'tolov', p_sana: '2026-12-01', p_obyekt_id: S.o, p_izoh: 'sinov', p_operation_id: opOf('tl-1'), p_kompaniya_id: S.k, p_manba: 'sinov', p_kim: 'actor:' + S.u.bugalter });
  eq((await one(`select count(*)::int n from t2_tolov where shartnoma_id = $1`, [S.sh])).n, 1, 'idempotentlik: bitta to\'lov');
  const z0 = await rpc('t2_tolov_zanjir_v1', { p_kompaniya_id: S.k, p_actor_id: S.u.bugalter, p_obyekt_id: S.o, p_shartnoma_id: S.sh }, '17b-tolov-zanjir');
  const sx = z0.v?.yuqori?.[0];
  eq([tiyin(sx?.f2_ustamasiz), tiyin(sx?.tolangan_qqs_bilan)], [2256000000, 1000000000], 'zanjir: F-2 22 560 000.00 va to\'langan 10 000 000.00');
  eq(tiyin(sx?.shartnoma_summa_qqs_bilan), 112000000000, 'zanjir: shartnoma summasi 1 120 000 000.00 (QQS bilan)');
  tek(sx?.qarz_qqs_bilan === null, 'F-3 sotuv summasi noma\'lum (null) bo\'lsa qarz ham noma\'lum (null) bo\'lishi kerak, -to\'langan emas', { kutilgan: null, haqiqiy: sx?.qarz_qqs_bilan, fayl: 'migrations: t2_tolov_zanjir_v1 (qarz_qqs_bilan = f3_sotuv(null) -> 0 - tolangan); mijoz lib/nakopitelniy-svod.ts ham f3=0 deb hisoblaydi (AVANS_ISHLANMAGAN) — qoida NULL != 0 bilan ziddiyat', daraja: 'o\'rta' });
  eq(sx?.aktga_bogsiz_tolov_soni, 1, 'to\'lov aktga bog\'lanmagan (1 ta)');
  const neg = await sinay(() => rpc('t2_tolov_yoz', { p_shartnoma_id: S.sh, p_summa: -5, p_tur: 'tolov', p_sana: '2026-12-01', p_obyekt_id: S.o, p_izoh: null, p_operation_id: opOf('tl-neg'), p_kompaniya_id: S.k, p_manba: 'sinov', p_kim: 'x' }));
  tek(rad(neg), 'manfiy to\'lov summasi (-5, tur=tolov) rad etilishi kerak', { kutilgan: 'rad', haqiqiy: neg.v ?? neg.msg, fayl: 'migrations: t2_tolov_yoz summa>0 tekshiruvi yo\'q', daraja: 'yuqori' });
  const nol = await sinay(() => rpc('t2_tolov_yoz', { p_shartnoma_id: S.sh, p_summa: 0, p_tur: 'tolov', p_sana: '2026-12-01', p_obyekt_id: S.o, p_izoh: null, p_operation_id: opOf('tl-nol'), p_kompaniya_id: S.k, p_manba: 'sinov', p_kim: 'x' }));
  tek(rad(nol), 'nol to\'lov summasi rad etilishi kerak', { kutilgan: 'rad', haqiqiy: nol.v ?? nol.msg, fayl: 'migrations: t2_tolov_yoz', daraja: 'o\'rta' });
  const sv = await rpc('t2_shartnoma_svod_v1', { p_kompaniya_id: S.k, p_actor_id: S.u.bugalter }, '17c-shartnoma-svod');
  const sh = (sv.v?.shartnomalar ?? []).find((s) => s.id === S.sh);
  eq((sh?.tolovlar ?? []).length, 1, 'shartnoma svodida 1 to\'lov');
  const f3 = (sh?.f3 ?? [])[0];
  tek(f3 && tiyin(f3.bajarilgan_f2_summa) === 2256000000, 'svoddagi Forma-3 bajarilgan_f2_summa tasdiqlangan F-2 jamiga (22 560 000.00) teng bo\'lishi kerak', { kutilgan: 22560000, haqiqiy: f3?.bajarilgan_f2_summa, fayl: 'migrations: t2_shartnoma_svod_v1 / t2_forma3.bajarilgan_f2_summa (default 0; t2_forma3_yarat_v1 javobida 22 560 000, t2_forma3_qayta_hisobla_v1 dan keyin ham 0). Mijoz (lib/nakopitelniy-svod.ts SvodF3) 0 ni haqiqiy qiymat deb o\'qiydi', daraja: 'yuqori' });
  const bg = await rpc('t2_tolov_zanjir_v1', { p_kompaniya_id: S.k, p_actor_id: S.boss2, p_obyekt_id: S.o, p_shartnoma_id: S.sh });
  tek(rad(bg), 'boshqa kompaniya zanjirni ko\'rmaydi', { kutilgan: 'rad', haqiqiy: bg.v ?? bg.msg });
});

await qadam('18', '2-oy: fakt + F-2 storno + zamena + totallar qaytishi', async () => {
  // Zamena (resurs almashtirish): «Qoplama» (narxsiz, 20 m2) -> «Qoplama keramik» norma 2 x narx 80 000 => 20 m2 x 80 000 = 1 600 000.00; A jami 19 200 000.00
  const q = await one(`select id, versiya from t2_qator where ota_id = $1 and nom = 'Qoplama'`, [S.ishA]);
  const z = await rpc('t2_ish_abc_saqla_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_obyekt_id: S.o, p_command: 'resurs_zamena', p_ota_qator_id: null, p_almashtirilayotgan_qator_id: q.id, p_ish: null, p_resurslar: { __j: [{ nom: 'Qoplama keramik', birlik: 'm2', norma: 2, kat: 'МАТ', narx: 80000 }] }, p_fakt_hajm: null, p_sana: null, p_sabab: 'sinov zamena', p_operation_id: opOf('zam1'), p_kutilgan_versiya: null }, '18a-zamena');
  tek(z.v?.ok === true, 'resurs zamena bajarildi', { kutilgan: 'ok', haqiqiy: z.v ?? z.msg });
  const wa = await one(`select summa from t2_qator where id = $1`, [S.ishA]);
  eq(tiyin(wa.summa), 1920000000, 'zamenadan keyin A ish jami 19 200 000.00 (17 600 000 + 1 600 000)');
  const eski = await one(`select nom, summa, hajm, change_type, zamena from t2_qator where id = $1`, [q.id]);
  eq([eski?.nom, num(eski?.hajm), eski?.summa], ['Qoplama', 20, null], 'asl smeta qatori o\'zgarmaydi (hajm 20, narxi noma\'lum)');
  // 2-oy fakt: A 3 m3 (5-dekabr)
  const f = await rpc('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-12-05', p_qatorlar: { __j: [{ qator_id: S.ishA, hajm: 3 }] }, p_actor_id: S.u.prorab, p_operation_id: opOf('f-a2'), p_izoh: null, p_raqam: null, p_actor_label: null }, '18b-fakt-m2');
  tek(f.v?.ok === true, '2-oy fakt yozildi', { kutilgan: 'ok', haqiqiy: f.v ?? f.msg });
  // 2-oy F-2, A +3 m3 (zamenadan keyin): beton 3.06 x 500 000 = 1 530 000; armatura 0.3 x 12 000 000 = 3 600 000; ishchi 15 x 10 000 = 150 000;
  // qoplama keramik 6 x 80 000 = 480 000 -> 5 760 000.00. B storno -2 m2: taxta -1 x 2 000 000 = -2 000 000.00 (manba: 1-oy F-2). Jami 3 760 000.00
  const lines2 = [...await f2Ish(S.ishA, 3), ...await f2Ish(S.ishB, -2, S.f2m1)]; const bM1 = { id: lines2.at(-1).manba_akt_qator_id }, bRes = lines2.at(-1).qator_id;
  const r = await rpc('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-12-01', p_qatorlar: { __j: lines2 }, p_actor_id: S.u.pto, p_raqam: 'F2-12', p_operation_id: opOf('f2m2'), p_manba: 'sinov' }, '18c-f2-m2-storno');
  tek(r.v?.ok === true, '2-oy F-2 (storno bilan) yaratildi', { kutilgan: 'ok', haqiqiy: r.v ?? r.msg });
  S.f2m2 = r.v?.akt_id;
  eq(tiyin((await one(`select hujjat_jami from t2_akt where id = $1`, [S.f2m2]))?.hujjat_jami), 376000000, '2-oy F-2 jami 3 760 000.00 (5 760 000 - 2 000 000)');
  // Storno noto'g'ri: manba hajmidan ortiq (-15 > 6) rad
  const ortiq = await rpc('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-10-01', p_qatorlar: { __j: [{ qator_id: bRes, certified_quantity: -15, certified_unit_price: 2000000, certified_amount: -30000000, manba_akt_qator_id: bM1.id, raw_snapshot: { source: 'storno', stornoOf: S.f2m1 } }] }, p_actor_id: S.u.pto, p_raqam: 'F2-s', p_operation_id: opOf('f2-so'), p_manba: 'sinov' }, '18d-storno-ortiq');
  const markersiz = await sinay(() => rpc('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-10-01', p_qatorlar: { __j: [{ qator_id: bRes, certified_quantity: -15, certified_unit_price: 2000000, certified_amount: -30000000 }] }, p_actor_id: S.u.pto, p_raqam: 'F2-s2', p_operation_id: opOf('f2-so2'), p_manba: 'sinov' }));
  tek(rad(markersiz), 'storno belgisiz (raw_snapshot.source/manba_akt_qator_id yo\'q) manfiy qator manba hajmidan ortiq bo\'lsa ham rad etilishi kerak', { kutadi: '20270212014400', kutilgan: 'rad', haqiqiy: markersiz.v?.ok === true ? 'ok:true (qabul qilindi, faqat ogohlantirish)' : (markersiz.v ?? markersiz.msg), fayl: 'migrations: _t2_f2_storno_qatormi — storno tekshiruvi faqat belgilangan qatorlarga; belgisiz manfiy qator chetlab o\'tadi', daraja: 'o\'rta' });
  eq(ortiq.v?.code, 'STORNO_LINE_INVALID', 'manbadan ortiq storno rad etiladi');
  // Tasdiqlash 2-oy
  let h = await holatOl(S.f2m2);
  for (const [to, actor, n] of [['submitted', S.u.pto, 'm2-s'], ['checked', S.direktor, 'm2-c'], ['approved', S.direktor, 'm2-a']]) { h = await holatOl(S.f2m2); const t = await trans(S.f2m2, to, actor, h.versiya, n); tek(t.v?.ok === true, `2-oy F-2 ${to}`, { kutilgan: 'ok', haqiqiy: t.v ?? t.msg }); }
  const n2 = await rpc('t2_nakopitelniy_v2', { p_obyekt_id: S.o, p_actor_id: S.u.pto, p_davr: '2026-12-31', p_limit: 200, p_faqat_faol: false, p_offset: 0 }, '18e-nakopitelniy-m2');
  // Jami 22 560 000 + 3 760 000 = 26 320 000.00
  eq(tiyin(n2.v?.jami?.jami_tasdiqlangan_summa), 2632000000, 'nakopitelniy 2-oy: 26 320 000.00 (22 560 000 + 3 760 000)');
  // 2-oy F-2 bekor qilinadi (approved -> cancelled) — jami 22 560 000 ga QAYTISHI kerak
  h = await holatOl(S.f2m2);
  const c = await trans(S.f2m2, 'cancelled', S.direktor, h.versiya, 'm2-cancel', 'sinov: storno bekor');
  tek(c.v?.ok === true, 'tasdiqlangan 2-oy F-2 bekor qilindi', { kutilgan: 'ok', haqiqiy: c.v ?? c.msg });
  const n3 = await rpc('t2_nakopitelniy_v2', { p_obyekt_id: S.o, p_actor_id: S.u.pto, p_davr: '2026-12-31', p_limit: 200, p_faqat_faol: false, p_offset: 0 }, '18f-nakopitelniy-bekordan-keyin');
  eq(tiyin(n3.v?.jami?.jami_tasdiqlangan_summa), 2256000000, 'bekordan keyin jami aynan 22 560 000.00 ga qaytdi');
});

await qadam('19', 'solishtirma (sverka): qo\'shimcha kelishuv (DS) yozuvi + moslashtirish', async () => {
  // DS: 1 120 000 000 shartnomaga +56 000 000.00 (QQS bilan) qo'shimcha kelishuv.
  const m = { raqam: 'DS-1', sana: '2026-12-10', jami_nds_bilan: 56000000, izoh: 'sinov' };
  const x = await sinay(() => rpc('t2_sverka_yozuv_v1', { p_actor_id: S.u.kuzatuvchi, p_kompaniya_id: S.k, p_shartnoma_id: S.sh, p_tur: 'ds', p_yozuv_id: null, p_kutilgan_versiya: null, p_malumot: { __j: m }, p_operation_id: opOf('ds-x') }));
  tek(rad(x), 'kuzatuvchi sverka yozuvi yoza olmaydi (financial.write)', { kutilgan: 'rad', haqiqiy: x.v ?? x.msg });
  const r = await rpc('t2_sverka_yozuv_v1', { p_actor_id: S.u.bugalter, p_kompaniya_id: S.k, p_shartnoma_id: S.sh, p_tur: 'ds', p_yozuv_id: null, p_kutilgan_versiya: null, p_malumot: { __j: m }, p_operation_id: opOf('ds-1') }, '19a-sverka-ds');
  tek(r.v?.ok === true, 'DS yozuvi yaratildi', { kutilgan: 'ok', haqiqiy: r.v ?? r.msg });
  const rep = await rpc('t2_sverka_yozuv_v1', { p_actor_id: S.u.bugalter, p_kompaniya_id: S.k, p_shartnoma_id: S.sh, p_tur: 'ds', p_yozuv_id: null, p_kutilgan_versiya: null, p_malumot: { __j: m }, p_operation_id: opOf('ds-1') });
  eq((await one(`select count(*)::int n from t2_shartnoma_ds where shartnoma_id = $1`, [S.sh])).n, 1, 'idempotentlik: bitta DS yozuvi');
  const neg = await sinay(() => rpc('t2_sverka_yozuv_v1', { p_actor_id: S.u.bugalter, p_kompaniya_id: S.k, p_shartnoma_id: S.sh, p_tur: 'ds', p_yozuv_id: null, p_kutilgan_versiya: null, p_malumot: { __j: { ...m, raqam: 'DS-2', jami_nds_bilan: -1 } }, p_operation_id: opOf('ds-neg') }));
  eq(neg.v?.code, 'DS_MAYDON', 'manfiy DS summasi rad etiladi');
  const bg = await rpc('t2_sverka_yozuv_v1', { p_actor_id: S.boss2, p_kompaniya_id: S.k, p_shartnoma_id: S.sh, p_tur: 'ds', p_yozuv_id: null, p_kutilgan_versiya: null, p_malumot: { __j: { ...m, raqam: 'DS-3' } }, p_operation_id: opOf('ds-bg') });
  tek(rad(bg), 'boshqa kompaniya sverka yoza olmaydi', { kutilgan: 'rad', haqiqiy: bg.v ?? bg.msg });
  const mm = await rpc('t2_sverka_moslash_v1', { p_kompaniya_id: S.k, p_actor_id: S.u.bugalter }, '19b-sverka-moslash');
  tek(!mm.threw && mm.v?.ok !== false, 'sverka moslashtirish o\'qiladi', { kutilgan: 'ok', haqiqiy: mm.v ?? mm.msg });
  const bg2 = await rpc('t2_sverka_moslash_v1', { p_kompaniya_id: S.k, p_actor_id: S.boss2 });
  tek(rad(bg2), 'boshqa kompaniya moslashtirishni ko\'rmaydi', { kutilgan: 'rad', haqiqiy: bg2.v ? JSON.stringify(bg2.v).slice(0, 100) : bg2.msg });
});

await qadam('20', 'subpudrat: aloqa -> topshiriq -> sub akt -> qabul (alohida akt)', async () => {
  // Aloqa: bizning kompaniya (GC, rol pudratchi) taklif qiladi; k2 (rol subpudratchi) qabul qiladi. INN: 9 raqam (sintetik).
  await sql(`update t2_kompaniya set inn = '300000001' where id = $1`, [S.k]); await sql(`update t2_kompaniya set inn = '300000002' where id = $1`, [S.k2]);
  const t = await rpc('t2_tomon_taklif_v1', { p_actor_id: S.direktor, p_kompaniya_id: S.k, p_qabul_kompaniya_id: S.k2, p_qabul_inn: '300000002', p_qabul_nom: null, p_taklif_rol: 'pudratchi', p_qabul_rol: 'subpudratchi', p_turi: 'shartnoma', p_nom: 'sinov sub', p_izoh: null, p_kod_xesh: null, p_operation_id: opOf('al-1') }, '20a-aloqa-taklif');
  tek(t.v?.ok === true, 'aloqa taklifi yuborildi', { kutilgan: 'ok', haqiqiy: t.v ?? t.msg });
  const j = await rpc('t2_tomon_javob_v1', { p_actor_id: S.boss2, p_kompaniya_id: S.k2, p_aloqa_id: t.v?.id, p_qaror: 'qabul', p_izoh: null }, '20b-aloqa-javob');
  tek(j.v?.ok === true, 'aloqa qabul qilindi', { kutilgan: 'ok', haqiqiy: j.v ?? j.msg });
  S.aloqa = t.v?.id;
  const ish = await one(`select id from t2_qator where id = $1`, [S.ishB]);
  const ts = await rpc('t2_sub_topshir_v1', { p_actor_id: S.direktor, p_kompaniya_id: S.k, p_aloqa_id: S.aloqa, p_obyekt_id: S.o, p_qatorlar: { __j: [{ qator_id: S.ishC, hajm: 1, narx: 90000 }] } }, '20c-sub-topshir');
  if (ts.v?.ok !== true) cannot('sub topshirish ishlamadi: ' + JSON.stringify(ts.v ?? ts.msg).slice(0, 300));
  tek(true, 'topshirildi', {});
  const tid = (await one(`select id from t2_sub_topshiriq order by id desc limit 1`).catch(() => null))?.id;
  const ak = await rpc('t2_sub_akt_yoz_v1', { p_actor_id: S.boss2, p_kompaniya_id: S.k2, p_aloqa_id: S.aloqa, p_obyekt_id: S.o, p_oy: '2026-12-01', p_qatorlar: { __j: [{ topshiriq_id: tid, hajm: 1 }] }, p_akt_id: null, p_raqam: 'SUB-1', p_izoh: null, p_operation_id: opOf('sa-1') }, '20d-sub-akt-yoz');
  tek(ak.v?.ok === true, 'sub akt yozildi', { kutilgan: 'ok', haqiqiy: ak.v ?? ak.msg });
  const yb = await rpc('t2_sub_akt_yubor_v1', { p_actor_id: S.boss2, p_kompaniya_id: S.k2, p_sub_akt_id: ak.v?.akt_id ?? ak.v?.id, p_izoh: null, p_operation_id: opOf('sa-y') }, '20e-sub-akt-yubor');
  tek(yb.v?.ok === true, 'sub akt yuborildi', { kutilgan: 'ok', haqiqiy: yb.v ?? yb.msg });
  const qr = await rpc('t2_sub_akt_qaror_v1', { p_actor_id: S.direktor, p_kompaniya_id: S.k, p_taqdim_id: yb.v?.taqdim_id ?? yb.v?.id, p_qaror: 'qabul', p_izoh: null }, '20f-sub-akt-qaror');
  tek(qr.v?.ok === true, 'sub akt qabul qilindi (GC fakti yoziladi)', { kutilgan: 'ok', haqiqiy: qr.v ?? qr.msg });
  const bg = await rpc('t2_sub_akt_tafsilot_v1', { p_actor_id: S.boss2, p_kompaniya_id: S.k, p_sub_akt_id: ak.v?.akt_id ?? ak.v?.id });
  tek(rad(bg), 'boshqa kompaniya direktori GC sub aktini ko\'rmaydi', { kutilgan: 'rad', haqiqiy: bg.v ?? bg.msg });
});

await qadam('21', 'yuk buyurtmasi: saqlash -> e\'lon (yuk egasi tomoni); davomi rollar/yuk-birja.mjs', async () => {
  const d = { nom: 'Beton tashish', yuk_turi: 'sochma', a_nom: 'Zavod', b_nom: 'Obyekt', masofa_km: 20, tonna: 10, sana_dan: '2026-12-03', sana_gacha: '2026-12-04', tolov_shakli: 'otkazma', narx_taklif_qqs_siz: 1000000 };
  const kz = await sinay(() => rpc('t2_yb_yuk_saqla_v1', { p_kompaniya_id: S.k, p_actor_id: S.u.kuzatuvchi, p_operation_id: opOf('yuk-kz'), p_data: { __j: d } }));
  tek(rad(kz), 'kuzatuvchi yuk e\'lon qoralamasini saqlay olmaydi', { kutilgan: 'rad', haqiqiy: kz.v ?? kz.msg, fayl: 'migrations: t2_yb_yuk_saqla_v1', daraja: 'o\'rta' });
  const s = await rpc('t2_yb_yuk_saqla_v1', { p_kompaniya_id: S.k, p_actor_id: S.u.prorab, p_operation_id: opOf('yuk-1'), p_data: { __j: d } }, '21a-yuk-saqla');
  tek(s.v?.ok === true, 'yuk qoralamasi saqlandi', { kutilgan: 'ok', haqiqiy: s.v ?? s.msg });
  const yid = s.v?.id ?? s.v?.yuk_id;
  const el = await rpc('t2_yb_yuk_elon_v1', { p_kompaniya_id: S.k, p_actor_id: S.u.prorab, p_operation_id: opOf('yuk-2'), p_data: { __j: { id: yid, versiya: s.v?.versiya ?? 1 } } }, '21b-yuk-elon');
  tek(el.v?.ok === true, 'yuk e\'lon qilindi', { kutilgan: 'ok', haqiqiy: el.v ?? el.msg });
  const rep = await rpc('t2_yb_yuk_elon_v1', { p_kompaniya_id: S.k, p_actor_id: S.u.prorab, p_operation_id: opOf('yuk-2'), p_data: { __j: { id: yid, versiya: s.v?.versiya ?? 1 } } });
  tek(rep.v?.ok === true, 'idempotentlik: takror e\'lon ok', { kutilgan: 'ok', haqiqiy: rep.v ?? rep.msg });
  const bg = await rpc('t2_yb_yuk_elon_v1', { p_kompaniya_id: S.k, p_actor_id: S.boss2, p_operation_id: opOf('yuk-bg'), p_data: { __j: { id: yid, versiya: 1 } } });
  tek(rad(bg), 'boshqa kompaniya e\'lon qila olmaydi', { kutilgan: 'rad', haqiqiy: bg.v ?? bg.msg });
  curStep.izoh.push('Tashuvchi tomoni (taklif, qarshi narx, bron, haydovchi, yetkazish, tasdiq, baho) alohida to\'liq sinovda: supabase/tests/rollar/yuk-birja.mjs; o\'z parki reysi: rollar/yuk-reys.mjs.');
});
// ---------- hisobot ----------
const jamla = () => {
  const c = { PASS: 0, FAIL: 0, CANNOT: 0, KUTADI: 0 }; for (const q of qadamlar) c[q.holat]++; return c;
};
if (process.env.SINOV_BOOT_JSON && boot.st) writeFileSync(process.env.SINOV_BOOT_JSON, JSON.stringify({ tartib: boot.st.tartib, xatolar: boot.st.xatolar.map(({ toliq, ...x }) => x), jurnal: boot.jurnal }, null, 1));
console.log(JSON.stringify({ qadamlar, nuqsonlar, boot: { snap: boot.snap, yiqildi: boot.st?.yiqildi, ibora: boot.st?.ibora, fayl: boot.st?.fayl, ms: bootMs }, jami: jamla(), ms: Date.now() - T0 }, null, 1));
// Namunalar (frontend/src/api/quruvchi-yoli-fixtures.test.ts shularni o'qiydi) bugungi javobdan orqada qolmasin; yangilash: SINOV_FIXTURE_YOZ=1. Eski rejimda (prod) va qadam yiqilganda solishtirilmaydi.
const fixTekshir = process.env.SINOV_REJIM !== 'prod' && !FIX_YOZ && !(jamla().FAIL + jamla().CANNOT);
if (fixTekshir) for (const [f, m] of fixBugun) solishtir(f, m);
if (fixTekshir) for (const f of readdirSync(FIX)) if (f.endsWith('.json') && !fixList.includes(f)) fixFarq.push(`${f}: endi yozilmaydi`);
if (fixTekshir && fixFarq.length) console.error(`Namuna eskirgan (${fixFarq.length}):\n  ` + fixFarq.join('\n  '));
process.exitCode = jamla().FAIL + jamla().CANNOT + (fixTekshir ? fixFarq.length : 0) ? 1 : 0;
