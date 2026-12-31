// 20270303210500: imzolangan nusxasi belgilanmagan aktlar soni (faqat o'qish). HAMMA haqiqiy migratsiya ustida; sintetik, prodga ulanmaydi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/idora-xulosa-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { migratsiya, ptoDunyo } from './lib/pto-oylik.mjs';

const nom = '20270303210500_t2_idora_xulosa_v1';
const { db, S, one, ok, op, rpc, sql, pulSurat, rekvizit } = await ptoDunyo();
const yurgiz = async (q = '') => db.exec(await readFile(migratsiya(`${nom}${q}.sql`), 'utf8'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const soni = (u, k = S.k) => rpc('t2_akt_imzosiz_v1', { p_kompaniya_id: k, p_actor_id: u });
const radmi = (r, m) => { assert.ok(r.rad, `${m}: rad kutilgan, keldi ${JSON.stringify(r)}`); n++; };

await yurgiz(); await yurgiz('.acceptance');
const azo = async (k, rol, login) => {
  const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, [login])).id;
  await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u;
};
for (const r of ['kadr', 'omborchi', 'rahbar']) S.u[r] = await azo(S.k, r, `sinov_x_${r}`);
const k2 = (await ok('t2_kompaniya_yarat_v1', { p_actor_id: S.super, p_nom: 'Boshqa Qurilish', p_inn: '987654321', p_telefon: null, p_operation_id: op() })).kompaniya_id;
const begona = await azo(k2, 'bugalter', 'sinov_begona');

const surat = await pulSurat();
// Ko'ra oladi: f2.read borlar. Akt raqami bor (F2-11), imzo sanasi va skani yo'q.
const kutilgan = { ok: true, skansiz: 1, raqamsiz: 0, eng_eski_oy: '2026-11', imzo_sanasiz: 1, tasdiqlangan: 1 };
for (const r of ['bugalter', 'boss', 'rahbar', 'pto', 'kuzatuvchi']) eq(await soni(S.u[r]), kutilgan, r);
// Direktor sahifasidagi sonlar bazadan (avval doim 0 edi)
{ await db.exec('create table if not exists public.t2_bux_umumiy(kompaniya_id bigint, jami_tolangan numeric, jami_debitor numeric, jami_xarajat numeric)'); // sinov dunyosida bu ko'rinish yo'q; pul bu yerda tekshirilmaydi
  const q = async (u, k) => { const v = await rpc('t2_boss_decision_v1', { p_kompaniya_id: k, p_actor_id: u }); return [v.f2, v.shartnoma]; };
  const b = await one(`select count(*)::int n, count(*) filter (where holat = 'faol')::int f from t2_shartnoma where kompaniya_id = $1 and holat <> 'bekor'`, [S.k]); assert.ok(b.n > 0);
  eq(await q(S.u.boss, S.k), [{ jami: null, soni: 1, tasdiqlangan: 1, qoralama: 0, oxirgi_oy: '2026-11' }, { soni: b.n, jami_summa: null, faol: b.f }], 'direktor: F-2 va shartnoma soni');
  eq(await q(begona, k2), [{ jami: null, soni: 0, tasdiqlangan: 0, qoralama: 0, oxirgi_oy: null }, { soni: 0, jami_summa: null, faol: 0 }], 'boshqa kompaniyada nol, begona hujjat sanalmaydi'); }
// Rad: F-2 ni ko'rmaydigan rollar, boshqa kompaniya a'zosi, notanish odam, parametrsiz
for (const r of ['kadr', 'omborchi']) radmi(await soni(S.u[r]), `${r} F-2 ni ko'rmaydi`);
radmi(await soni(begona), 'boshqa kompaniya buxgalteri'); radmi(await soni(999999), 'notanish odam');
eq(await soni(begona, k2), { ok: true, skansiz: 0, raqamsiz: 0, eng_eski_oy: null, imzo_sanasiz: 0, tasdiqlangan: 0 }, 'o\'z kompaniyasida begona akt sanalmaydi');
eq((await rpc('t2_akt_imzosiz_v1', { p_kompaniya_id: null, p_actor_id: S.u.boss })).code, 'PARAMS', 'parametrsiz');
eq(Object.keys(kutilgan).some((x) => /summa|jami|narx/.test(x)), false, 'pul qaytarilmaydi');

// Imzo sanasi yozilgach kamayadi; qoralama akt sanalmaydi
eq((await rekvizit('bugalter', { imzo_sana: '2026-12-01', sana_manba: 'imzolangan qogoz' })).ok, true, 'imzo sanasi yozildi');
eq(await soni(S.u.bugalter), { ...kutilgan, imzo_sanasiz: 0, eng_eski_oy: null }, 'imzo sanasi bor akt chiqib ketdi');
await sql(`update t2_akt_rekvizit set skan_ref = '  ' where akt_id = $1`, [S.f2]);
eq((await soni(S.u.bugalter)).skansiz, 1, 'bo\'sh joyli skan — skan emas');
eq(await pulSurat(), surat, 'akt summasi va qatorlari o\'zgarmadi');

// Ikkinchi qo'llash zararsiz; rollback faqat funksiyani oladi
await yurgiz(); await yurgiz('.rollback');
eq((await one(`select to_regprocedure('public.t2_akt_imzosiz_v1(bigint,bigint)') f`)).f, null, 'rollback');
eq(await pulSurat(), surat, 'rollbackdan keyin ham ma\'lumot o\'sha');
console.log(`OK: ${n} tekshiruv`);
