// PTO oylik yo'li sinovlari uchun umumiy dunyo (sintetik, prodga ulanmaydi): HAMMA haqiqiy migratsiya (quruvchi-bootstrap) + bitta kompaniya,
// obyekt, shartnoma, smeta, maydondan kelgan hajm va PTO tuzib, direktor tasdiqlagan oylik F-2.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './quruvchi-bootstrap.mjs';

const J = (v) => (v && typeof v === 'object' && !Array.isArray(v) && v.j !== undefined ? JSON.stringify(v.j) : v);
export async function ptoDunyo() {
  const runtime = process.env.PGLITE_DIR;
  const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
  const db = new PGlite(); const jurnal = [];
  await db.exec(BOSHLANG_SQL); await asosJadvallar(db, jurnal); await migratsiyalarniYurgiz(db);
  // Prodda bor, repoda yo'q yordamchi (quruvchi-yoli-pglite.mjs dagi bilan bir xil o'rinbosar)
  await db.exec('create or replace function public.t2_manba_belgila(text) returns void language sql as $$ select $$');
  let n = 0; const op = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  const sql = async (s, p = []) => (await db.query(s, p)).rows;
  const one = async (s, p = []) => (await sql(s, p))[0];
  /** RPC: natija jsonb yoki { rad: matn } */
  const rpc = async (nom, a) => {
    const k = Object.keys(a);
    try { return (await db.query(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => J(a[x])))).rows[0].v; }
    catch (e) { return { ok: false, rad: String(e.message) }; }
  };
  const ok = async (nom, a) => { const v = await rpc(nom, a); assert.equal(v?.ok, true, `${nom}: ${JSON.stringify(v)}`); return v; };
  const S = { u: {} };
  S.super = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ('sinov_super', 'Sinov', 'faol') returning id`)).id;
  const plat = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Platforma', 'Platforma', 'PLAT', true) returning id`)).id;
  await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, 'superadmin', 'faol')`, [S.super, plat]);
  S.k = (await ok('t2_kompaniya_yarat_v1', { p_actor_id: S.super, p_nom: 'Sinov Qurilish', p_inn: '123456789', p_telefon: null, p_operation_id: op() })).kompaniya_id;
  for (const rol of ['boss', 'pto', 'prorab', 'bugalter', 'kuzatuvchi'])
    S.u[rol] = (await ok('t2_azolik_qosh_v1', { p_actor_id: S.super, p_kompaniya_id: S.k, p_login: `sinov_${rol}`, p_rol: rol, p_email: null, p_ism: `Sinov ${rol}`, p_operation_id: op() })).foydalanuvchi_id;
  const l = await ok('t2_loyiha_yarat', { p_actor_id: S.u.boss, p_kompaniya_id: S.k, p_nom: 'Sinov loyiha', p_izoh: null, p_hudud: null, p_byudjet: null }); S.loyiha = l.id ?? l.loyiha_id;
  const pto = { p_actor_id: S.u.pto, p_kompaniya_id: S.k };
  S.o = (await ok('t2_obyekt_yarat_v1', { ...pto, p_loyiha_id: S.loyiha, p_nom: 'Sinov obyekt', p_operation_id: op() })).obyekt_id;
  S.sh = (await ok('t2_shartnoma_saqla_v2', { ...pto, p_id: null, p_kutilgan_versiya: null, p_malumot: { j: { raqam: 'SINOV-1', nom: 'Sinov shartnoma', loyiha_id: S.loyiha, summa_bez_nds: 1000000, asosiy: true } },
    p_tomonlar: { j: [{ rol: 'zakazchik', nom: 'Sinov Buyurtmachi', inn: '111111111' }] }, p_obyektlar: { j: [S.o] }, p_operation_id: op() })).id;
  const bolim = (await ok('t2_smeta_bolim_yarat_v1', { ...pto, p_obyekt_id: S.o, p_nom: 'Poydevor', p_ota_qator_id: null, p_keyin_qator_id: null, p_sabab: 'sinov', p_operation_id: op() })).qator_id;
  S.ish = (await ok('t2_ish_abc_saqla_v1', { ...pto, p_obyekt_id: S.o, p_command: 'additional', p_ota_qator_id: bolim, p_almashtirilayotgan_qator_id: null, p_ish: { j: { nom: 'Qolip', birlik: 'm2', hajm: 20, kod: 'S-B' } },
    p_resurslar: { j: [{ nom: 'Taxta', birlik: 'm3', norma: 0.5, kat: 'МАТ', narx: 2000 }] }, p_fakt_hajm: null, p_sana: null, p_sabab: 'sinov', p_operation_id: op(),
    p_kutilgan_versiya: (await one('select versiya from t2_qator where id = $1', [bolim])).versiya })).qator_id;
  // Hajm maydondan (prorab), F-2 PTO dan: 12 m2 x 1 000 = 12 000.00
  await ok('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-11-10', p_qatorlar: { j: [{ qator_id: S.ish, hajm: 12 }] }, p_actor_id: S.u.prorab, p_operation_id: op(), p_izoh: null, p_raqam: null, p_actor_label: null });
  S.f2 = (await ok('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-11-01', p_qatorlar: { j: [{ qator_id: S.ish, certified_quantity: 12, certified_unit_price: 1000, certified_amount: 12000 }] }, p_actor_id: S.u.pto, p_raqam: 'F2-11', p_operation_id: op(), p_manba: 'sinov' })).akt_id;
  for (const [to, kim] of [['submitted', 'pto'], ['checked', 'boss'], ['approved', 'boss']])
    await ok('t2_akt_lifecycle_transition_v1', { p_kompaniya_id: S.k, p_akt_id: S.f2, p_to_status: to, p_actor_id: S.u[kim], p_expected_version: (await one('select versiya from t2_akt where id = $1', [S.f2])).versiya, p_operation_id: op(), p_reason: null });

  /** F-2 summasi, qatorlari va reestri: «hech narsa o'zgarmadi» isboti uchun. */
  const pulSurat = async () => JSON.stringify([
    await sql('select id, holat, lifecycle_status, hujjat_jami::text j from t2_akt order by id'),
    await sql('select id, akt_id, hajm::text, narx::text, summa::text, certified_quantity::text, certified_unit_price::text, certified_amount::text from t2_akt_qator order by id'),
    await sql('select id, akt_id, qqssiz::text, qqs_bilan::text, holat from t2_f2_reestr_jami order by id'),
  ]);
  const f3 = (rol, qosh = {}) => rpc('t2_forma3_yarat_v1', { p_actor_id: S.u[rol], p_loyiha_id: S.loyiha, p_obyekt_id: null, p_shartnoma_id: S.sh, p_davr_boshi: '2026-11-01', p_davr_oxiri: '2026-11-30', p_akt_ids: [S.f2], p_raqam: 'F3-11', p_operation_id: op(), ...qosh });
  const rekvizit = (rol, maydonlar, versiya = 0, qosh = {}) => rpc('t2_akt_rekvizit_yoz_v1', { p_actor_id: S.u[rol], p_kompaniya_id: S.k, p_akt_id: S.f2, p_expected_version: versiya, p_maydonlar: { j: maydonlar }, p_sabab: null, p_operation_id: op(), ...qosh });
  return { db, S, sql, one, rpc, ok, op, pulSurat, f3, rekvizit };
}
export const migratsiya = (nom) => new URL(`../../migrations/${nom}`, import.meta.url);
