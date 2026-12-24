// XARID NARXI TARIXI (20270220231000): ta'minotchi 12 oylik xarid narxlarini ko'radi - smeta va F-2 summasisiz; kesh kirim o'zgarsa yangilanadi.
// Ishga tushirish: PGLITE_DIR=<paket papkasi> node supabase/tests/xarid-narx-pglite.mjs
import { K, K2, S, O1, O2, U, RAD, assert, begona, db, def, mig, odam, one, prixod, q, randomUUID, rpc } from './lib/ombor-taminot-baza.mjs';

const B = '20270220231000_t2_xarid_narx_tarixi_v1';
const oy = async (n) => (await one(`select ((date_trunc('month', now() at time zone 'Asia/Tashkent') - ($1 || ' months')::interval)::date + 2)::text d`, [String(n)])).d;
await db.exec(mig(B)); await db.exec(mig(B, '.acceptance')); await db.exec(mig(B));

await prixod('Sement M400', 'tn', 5, 100, 'Yetkazuvchi A', await oy(6));
await prixod('Sement M400', 'tn', 5, 120, 'Yetkazuvchi B', await oy(1));
await prixod('Sement M400', 'tn', 5, 90, 'Yetkazuvchi B', await oy(14));
await prixod('Kabel', 'm', 10, null, 'Yetkazuvchi A', await oy(1));
const xato = await prixod('Sement M400', 'tn', 1, 999, 'Yetkazuvchi A', await oy(1));
const ol = (u = U.taminotchi, k = K) => rpc('t2_kesh_pul_xarid_narx_v1', { p_kompaniya_id: k, p_actor_id: u });
let r = await ol();
assert.deepEqual([r.ok, r.kirimlar.length, r.jami], [true, 4, 4], '12 oydan eskisi kirmaydi');
assert.deepEqual(Object.keys(r.kirimlar[0]).sort(), ['birligi', 'id', 'miqdor', 'narx', 'nds', 'nomi', 'sana', 'taminotchi'], 'smeta/F-2/obyekt maydoni yo\'q');
assert.equal(r.kirimlar.find((x) => x.nomi === 'Kabel').narx, null, 'noma\'lum narx 0 emas');
assert.equal(Number(r.kirimlar[0].narx), 100);

// Bekor qilingan kirim narxi tarixdan chiqadi (kesh ham yangilanadi).
assert.equal((await rpc('t2_ombor_tuzat_v1', { p_actor_id: U.omborchi, p_kompaniya_id: K, p_sklad_id: S, p_harakat_id: xato, p_yangi: null, p_sabab: 'Narx xato', p_operation_id: randomUUID() })).ok, true);
r = await ol(); assert.ok(!r.kirimlar.some((x) => x.id === xato)); assert.equal(r.kirimlar.length, 3);
assert.deepEqual(await ol(), r, 'keshdan bir xil javob');

// Obyekt kirimi: faqat biriktirilgan obyekt doirasida.
const ichki = async (o) => (await one(`select public.t2_skladga_yozish($1, 'prixod', $2, 'mat', $3::date, 'Qum', 'm3', 4, 'Yetkazuvchi A', null, 'xarid', null, $4, 'zayavka_xarid', 'actor:1') r`, [K, o, await oy(0), randomUUID()])).r.harakat_id;
await ichki(O1); await ichki(O2);
assert.equal((await ol()).kirimlar.filter((x) => x.nomi === 'Qum').length, 2);
await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [O1, U.taminotchi]);
assert.equal((await ol()).kirimlar.filter((x) => x.nomi === 'Qum').length, 1, 'biriktirilgan ta\'minotchi faqat o\'z obyekti kirimini ko\'radi');

// Ruxsat: omborchi, prorab, usta va begona kompaniya ko'rmaydi; rahbar ko'radi.
for (const u of [U.omborchi, U.prorab, U.usta, begona]) await assert.rejects(ol(u), RAD);
await assert.rejects(ol(U.taminotchi, K2), RAD);
assert.equal((await ol(U.boss)).kirimlar.filter((x) => x.nomi === 'Qum').length, 2); assert.equal((await ol(await odam('bugalter'))).ok, true);

await db.exec(mig(B, '.rollback'));
await assert.rejects(def('public.t2_xarid_narx_tarixi_v1(bigint,bigint)')); await db.close();
console.log('xarid-narx-pglite: OK');