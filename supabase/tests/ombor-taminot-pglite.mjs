// OMBOR VA TA'MINOT (20270220230000): omborchi tasdiqlangan talabnomani omboridan beradi; miqdor ikki marta sotib olinmaydi; tuzatish - teskari yozuv.
// Ishga tushirish: PGLITE_DIR=<paket papkasi> node supabase/tests/ombor-taminot-pglite.mjs
import { K, K2, NAVB, O2, OLDIM, RAD, S, S2, U, assert, ber, begona, db, def, holat, mig, navbat, obyektda, oldim, one, prixod, qoldiq, randomUUID, rpc, soni, sorov, tasdiq } from './lib/ombor-taminot-baza.mjs';

const A = '20270220230000_t2_ombor_zayavka_v1';
const ROY = 'public.t2_ombor_harakat_royxat_v1(bigint,bigint,bigint,jsonb,integer,integer)', STO = 'public.t2_sklad_markaziy_prixod_storno_v1(bigint,bigint,bigint,text,uuid)';
const eski = { o: await def(OLDIM), n: await def(NAVB), r: await def(ROY), s: await def(STO) };
await db.exec(mig(A)); await db.exec(mig(A, '.acceptance'));
const y = await def(NAVB); await db.exec(mig(A)); assert.equal(await def(NAVB), y, 'takror qo\'llash o\'zgartirmaydi');

// ── Navbat: faqat tasdiqlangan talabnoma, mos ombor materiali bilan ──
await prixod('Sement M400', 'tn', 8); await prixod('Armatura 12', 'tn', 3);
const z2 = await sorov('Kabel VVG', 100, 'm'), z1 = await sorov('Sement M400', 10, 't');
assert.equal((await navbat()).qatorlar.length, 0, 'tasdiqlanmagan talabnoma ko\'rinmaydi');
assert.equal((await ber(z1, 'Sement M400', 'tn', 1)).code, 'HOLAT_NOTOGRI');
assert.equal((await tasdiq(z1)).ok, true); assert.equal((await tasdiq(z2)).ok, true);
const n = await navbat();
assert.equal(n.jami, 2);
assert.deepEqual([n.qatorlar[0].id, n.qatorlar[0].omborda.map((x) => [x.nomi, Number(x.qoldiq)])], [z1, [['Sement M400', 8]]], 'omborda bori birinchi');
assert.deepEqual(n.qatorlar[1].omborda, []);

// ── Rad etishlar: hech narsa yozilmaydi ──
const s0 = await soni();
assert.equal((await ber(z1, 'Sement M400', 'tn', 9)).code, 'QOLDIQ_YETMAYDI');
assert.equal((await ber(z1, 'Sement M400', 'tn', 11)).code, 'MIQDOR_KOP');
assert.equal((await ber(z1, 'Sement M400', 'kg', 1)).code, 'BIRLIK_FARQ');
assert.equal((await ber(z1, 'Sement M400', 'tn', 0)).code, 'INVALID_INPUT');
assert.equal((await ber(z1, 'Sement M400', 'tn', 1, randomUUID(), U.omborchi, S2)).code, 'WAREHOUSE_SCOPE_MISMATCH');
for (const u of [U.usta, U.taminotchi, begona]) await assert.rejects(ber(z1, 'Sement M400', 'tn', 1, randomUUID(), u), RAD);
await assert.rejects(navbat(U.usta), RAD);
assert.equal(await soni(), s0);

// ── Berish: qoldiq kamayadi, obyektga kiradi, talabnoma holati va sotib olish miqdori to'g'rilanadi ──
const op = randomUUID(); const b = await ber(z1, 'Sement M400', 'tn', 6, op);
assert.equal(b.ok, true, JSON.stringify(b)); assert.equal(Number(b.qoldiq_keyin), 2); assert.equal(Number(b.qolgan), 4);
assert.equal(await qoldiq('Sement M400', 'tn'), 2); assert.equal(await obyektda('Sement M400'), 6);
assert.deepEqual(await holat(z1), ['partially_delivered', 6]);
const s1 = await soni(); const takror = await ber(z1, 'Sement M400', 'tn', 6, op);
assert.deepEqual([takror.ok, takror.takror, takror.markaz_harakat_id], [true, true, b.markaz_harakat_id]); assert.equal(await soni(), s1, 'qayta yuborish takror yozmaydi');
assert.equal((await ber(z1, 'Sement M400', 'tn', 5, op)).code, 'OPERATION_ID_CONFLICT');
const juft = await one('select c11_juft_id j, c11_taminot_id t, manba from t2_sklad_harakat where id = $1', [b.markaz_harakat_id]);
assert.deepEqual([juft.j, juft.t, juft.manba], [b.obyekt_harakat_id, z1, 'c11_warehouse_berdim_v1']);
assert.match(JSON.stringify(await rpc('t2_zayavka_navbatim_v1', { p_actor_id: U.taminotchi, p_kompaniya_id: K })), /"qolgan": ?4[,}]/, 'ta\'minotchi faqat qolgan 4 ni oladi');
assert.equal((await oldim(z1, 5)).code, 'MIQDOR_KOP'); assert.equal((await oldim(z1, 3)).ok, true);
assert.equal((await ber(z1, 'Sement M400', 'tn', 2)).code, 'MIQDOR_KOP', 'sotib olinayotgani ustiga berilmaydi');
assert.equal((await ber(z1, 'Sement M400', 'tn', 1)).ok, true);
const xarid = (await one('select id from t2_zayavka_xarid where zayavka_id = $1', [z1])).id;
assert.equal((await rpc('t2_zayavka_xarid_keldi_v1', { p_actor_id: U.prorab, p_kompaniya_id: K, p_xarid_id: xarid, p_miqdor: null, p_izoh: null, p_operation_id: randomUUID() })).zayavka_holat, 'delivered');
assert.deepEqual(await holat(z1), ['delivered', 10]); assert.equal(await obyektda('Sement M400'), 10);
assert.ok(!(await navbat()).qatorlar.some((x) => x.id === z1));
// Bir marta to'liq berish: approved -> delivered.
const z3 = await sorov('Armatura 12', 3, 'tn'); await tasdiq(z3);
assert.equal((await ber(z3, 'Armatura 12', 'tn', 3)).zayavka_holat, 'delivered'); assert.equal(await qoldiq('Armatura 12', 'tn'), 0);

// ── Tuzatish (mavjud t2_ombor_tuzat_v1, warehouse.write): sababsiz bo'lmaydi, asl qator qoladi, teskarisi bog'langan ──
const pid = await prixod('Gisht', 'dona', 500);
const tuzat = (sabab, u = U.omborchi) => rpc('t2_ombor_tuzat_v1', { p_actor_id: u, p_kompaniya_id: K, p_sklad_id: S, p_harakat_id: pid, p_yangi: null, p_sabab: sabab, p_operation_id: randomUUID() });
assert.equal((await tuzat('')).ok, false, 'sabab majburiy');
await assert.rejects(tuzat('Xato', U.taminotchi), RAD);
const st = await tuzat('Ikki marta yozilgan'); assert.equal(st.ok, true, JSON.stringify(st));
const asl = await one('select holat, obyomi::float8 o from t2_sklad_harakat where id = $1', [pid]); assert.deepEqual([asl.holat, asl.o], ['faol', 500]);
const tes = await one('select operatsiya, c11_juft_id j, izoh from t2_sklad_harakat where id = $1', [st.teskari_id]);
assert.deepEqual([tes.operatsiya, tes.j], ['rasxod', pid]); assert.match(tes.izoh, /Ikki marta yozilgan/); assert.equal(await qoldiq('Gisht', 'dona'), 0);
assert.equal((await tuzat('Yana')).code, 'ALREADY_REVERSED');

// Ro'yxat bekor yozuvi va sababini aytadi; asl hujjat bog'lanadi va almashtirilmaydi.
const royxat = async (id) => (await rpc('t2_ombor_harakat_royxat_v1', { p_actor_id: U.omborchi, p_kompaniya_id: K, p_sklad_id: S, p_filtr: '{"operatsiya":"prixod"}', p_limit: 100, p_offset: 0 })).qatorlar.find((x) => x.id === id);
assert.deepEqual([(await royxat(pid)).teskari, (await royxat(pid)).qoshimcha.bekor_id, (await royxat(pid)).qoshimcha.bekor_sabab], [true, st.teskari_id, 'Ikki marta yozilgan']);
const hujjat = async (k) => (await one(`insert into t2_document_registry(kompaniya_id, original_filename, provider, document_type, status) values ($1, 'nakladnoy.jpg', 'cloudflare_r2', 'asl_boshqa', 'active') returning id`, [k])).id;
const h1 = await hujjat(K), h2 = await hujjat(K), hb = await hujjat(K2);
const kid = await prixod('Shagal', 'm3', 12); assert.equal((await royxat(kid)).qoshimcha.hujjat_id, null);
const bogla = (d, ids = [kid], u = U.omborchi, s = S) => rpc('t2_ombor_kirim_hujjat_v1', { p_actor_id: u, p_kompaniya_id: K, p_sklad_id: s, p_document_id: d, p_harakatlar: ids });
assert.equal((await bogla(hb)).code, 'HUJJAT_TOPILMADI', 'begona hujjat'); assert.equal((await bogla(h1, [kid, b.markaz_harakat_id])).code, 'MOVEMENT_NOT_FOUND', 'chiqimga emas');
await assert.rejects(bogla(h1, [kid], U.usta), RAD);
assert.deepEqual(await bogla(h1), { ok: true, boglandi: 1 }); assert.deepEqual(await bogla(h2), { ok: true, boglandi: 0 }); assert.equal((await royxat(kid)).qoshimcha.hujjat_id, h1);

// ── ROLLBACK: ta'riflar belgima-belgi avvalgisi; berilgan yozuvlar o'chmaydi ──
await db.exec(mig(A, '.rollback'));
assert.equal(await def(OLDIM), eski.o); assert.equal(await def(NAVB), eski.n); assert.equal(await def(ROY), eski.r); assert.equal(await def(STO), eski.s);
assert.equal(Number((await one('select count(*) c from t2_zayavka_ombor_berdim')).c), 3);
assert.ok(O2 > 0);
await db.close();
console.log('ombor-taminot-pglite: OK');
