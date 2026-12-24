// Ombor va ta'minot testlari uchun umumiy baza: hamma migratsiya, HAQIQIY rollar va funksiyalar (ombor-taminot, xarid-narx, usta-biriktir ... pglite).
// PGLITE_DIR - paket papkasi; OT_SNAP - (ixtiyoriy) tayyor nusxa (bo'lmasa yaratiladi).
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const { pg_trgm } = await import(pathToFileURL(resolve(runtime, 'dist/contrib/pg_trgm.js')).href);
const extensions = { pg_trgm };
const mig = (nom, t = '') => readFileSync(new URL(`../../migrations/${nom}${t}.sql`, import.meta.url), 'utf8');

const snap = process.env.OT_SNAP;
let db;
if (snap && existsSync(snap)) db = new PGlite({ extensions, loadDataDir: new Blob([readFileSync(snap)]) });
else {
  db = new PGlite({ extensions }); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270220179999' });
  if (snap) writeFileSync(snap, Buffer.from(await (await db.dumpDataDir('none')).arrayBuffer()));
}
await db.waitReady;
await db.exec('create schema if not exists extensions; create extension if not exists pg_trgm with schema extensions');
// t2_skladga_yozish faqat jonli bazada (migratsiyalarda yo'q): mavjud testdagi aynan shu ta'rif olinadi.
const manba = readFileSync(new URL('../zayavka-xarid-oddiy-pglite.mjs', import.meta.url), 'utf8');
await db.exec(manba.match(/create function public\.t2_skladga_yozish[\s\S]*?end \$function\$;/)[0].replace('create function', 'create or replace function'));

const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args))).r; };
const def = async (f) => (await one(`select pg_get_functiondef('${f}'::regprocedure) d`)).d;
const OLDIM = 'public.t2_zayavka_xarid_oldim_v1(bigint,bigint,bigint,numeric,numeric,numeric,text,bigint,text,text,uuid)', NAVB = 'public.t2_zayavka_navbatim_v1(bigint,bigint)';
const RAD = /PERMISSION_DENIED|42501|a'zo|AZO|MEMBER/i;

const kompaniya = async (nom, kod) => (await one('insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $2, true) returning id', [nom, kod])).id;
const K = await kompaniya('Sinov OM', 'OMT1'), K2 = await kompaniya('Begona OM', 'OMT2');
const odam = async (rol, k = K) => {
  const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, [`omt_${rol}_${k}`])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u;
};
const U = {}; for (const r of ['usta', 'prorab', 'omborchi', 'taminotchi', 'boss']) U[r] = await odam(r);
const begona = await odam('omborchi', K2);
const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov loyiha') returning id`, [K])).id;
const obyekt = async (nom) => (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [K, L, nom])).id;
const O1 = await obyekt('A blok'), O2 = await obyekt('B blok');
const sklad = async (k, nom) => (await one(`insert into t2_sklad_mustaqil(kompaniya_id, nomi, holat) values ($1, $2, 'faol') returning id`, [k, nom])).id;
const S = await sklad(K, 'Asosiy ombor'), S2 = await sklad(K2, 'Begona ombor');
const bugun = (await one(`select ((now() at time zone 'Asia/Tashkent')::date)::text d`)).d;

const prixod = async (nomi, birligi, miqdor, narx = null, kont = 'Yetkazuvchi A', sana = bugun) => {
  const v = { p_actor_id: U.omborchi, p_kompaniya_id: K, p_sklad_id: S, p_nomi: nomi, p_birligi: birligi, p_miqdor: miqdor, p_sana: sana, p_postavshik: kont, p_tur: null, p_izoh: null, p_sf: null, p_operation_id: randomUUID() };
  const r = await rpc('t2_ombor_prixod_v1', v);
  assert.equal(r.ok, true, JSON.stringify(r));
  const id = r.harakat_id ?? (await one('select max(id) id from t2_sklad_harakat')).id;
  if (narx != null) assert.equal((await rpc('t2_ombor_narx_qoy_v1', { p_actor_id: U.omborchi, p_kompaniya_id: K, p_sklad_id: S, p_harakat_id: id, p_narx: narx })).ok, true);
  return id;
};
const sorov = async (nomi, miqdor, birligi, o = O1, u = U.prorab) => (await rpc('t2_zayavka_sorov_v1', { p_actor_id: u, p_kompaniya_id: K, p_obyekt_id: o, p_nomi: nomi, p_miqdor: miqdor, p_birligi: birligi, p_kerak_sana: null, p_izoh: null, p_operation_id: randomUUID() })).id;
const tasdiq = (id, u = U.taminotchi) => rpc('t2_zayavka_tasdiq_v1', { p_actor_id: u, p_kompaniya_id: K, p_zayavka_id: id, p_qaror: 'tasdiq', p_izoh: null, p_operation_id: randomUUID() });
const oldim = (id, miqdor) => rpc('t2_zayavka_xarid_oldim_v1', { p_actor_id: U.taminotchi, p_kompaniya_id: K, p_zayavka_id: id, p_miqdor: miqdor, p_narx: null, p_qqs_foiz: null, p_yetkazuvchi: 'Bozor', p_kontragent_id: null, p_birligi: null, p_izoh: null, p_operation_id: randomUUID() });
const navbat = (u = U.omborchi, s = S, k = K) => rpc('t2_ombor_zayavka_navbat_v1', { p_actor_id: u, p_kompaniya_id: k, p_sklad_id: s });
const ber = (z, nomi, birligi, miqdor, op = randomUUID(), u = U.omborchi, s = S) => rpc('t2_ombor_zayavka_berdim_v1', { p_actor_id: u, p_kompaniya_id: K, p_sklad_id: s, p_zayavka_id: z, p_nomi: nomi, p_birligi: birligi, p_miqdor: miqdor, p_qabul_qiluvchi: 'Prorab', p_operation_id: op });
const qoldiq = async (nomi, b) => Number((await one('select public.t2_ombor_guruh_qoldiq_v1($1, $2, $3, $4) x', [K, S, nomi, b])).x);
const obyektda = async (nomi) => Number((await one(`select coalesce(sum(case operatsiya when 'prixod' then obyomi else -obyomi end), 0) x from t2_sklad_harakat where obyekt_id = $1 and nomi = $2 and holat = 'faol'`, [O1, nomi])).x);
const holat = async (id) => { const r = await one('select status, delivered_qty::float8 d from t2_erp_taminot where id = $1', [id]); return [r.status, r.d]; };
const soni = async () => Number((await one('select count(*) c from t2_sklad_harakat')).c);

export { K, K2, O1, O2, S, S2, U, L, NAVB, OLDIM, RAD, assert, ber, begona, bugun, db, def, holat, mig, navbat, obyektda, odam, oldim, one, prixod, q, qoldiq, randomUUID, rpc, soni, sorov, tasdiq };
