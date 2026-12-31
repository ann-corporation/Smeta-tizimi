// 20270303210950_t2_brigadir_doira_v1 — brigadir bonus, jarima va tabelni faqat O'Z brigadasiga yozadi (sintetik pglite, HAMMA haqiqiy migratsiya; prodga TEGMAYDI).
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/brigadir-doira-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, S, sql, one } = await ptoDunyo();
const M = '20270303210950_t2_brigadir_doira_v1', fayl = (s) => readFileSync(migratsiya(M + s), 'utf8');
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const K = Number(S.k), OY = '2026-11';
const odam = async (rol, login) => { const u = Number((await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1,$1,'faol') returning id`, [login])).id); if (rol) await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1,$2,$3,'faol')`, [u, K, rol]); return u; };
const kadr = async (nom, u = null) => Number((await one(`insert into t2_kadr_mustaqil(kompaniya_id, ism_sharif, lavozim, foydalanuvchi_id) values ($1,$2,'ishchi',$3) returning id`, [K, nom, u])).id);
const U = { boss: S.u.boss, prorab: S.u.prorab, bugalter: S.u.bugalter, brig1: await odam('brigadir', 'brig1'), brig2: await odam('brigadir', 'brig2'), brigsiz: await odam('brigadir', 'brigsiz'), kadr: await odam('kadr', 'kadrchi'), usta: await odam('usta', 'ustacha') };
const X = { brig1: await kadr('Brigadir bir', U.brig1), brig2: await kadr('Brigadir ikki', U.brig2), brigsiz: await kadr('Brigadasiz', U.brigsiz), a: await kadr('Ishchi A'), b: await kadr('Ishchi B'), bosh: await kadr('Ishchi bo\'sh'), buxgalter: await kadr('Buxgalter', U.bugalter) };
const fn = async (nom, ...a) => { try { return (await one(`select public.${nom}(${a.map((_, i) => '$' + (i + 1)).join(',')}) r`, a)).r; } catch (e) { if (!/42501|PERMISSION_DENIED/.test(e.message + e.code)) throw e; return { ok: false, code: 'RAD' }; } };
const kod = (r) => (r.ok ? 'ok' : r.code);
const brigada = (kim, id, ver, nom, bosh, holat = 'faol') => fn('t2_maydon_brigada_saqla_v1', kim, K, randomUUID(), id, ver, nom, bosh, holat);
const azo = (kim, b, k, amal = 'qosh', sana = '2026-11-03') => fn('t2_maydon_brigada_azo_v1', kim, K, randomUUID(), b, k, amal, sana);
const bonus = async (kim, k, tur = 'bonus', oy = OY, id = null) => fn('t2_hr_tuzatma_saqla_v1', kim, K, JSON.stringify({ id, kadr_id: k, oy, tur, summa: 5000000, izoh: 'sinov' }), null, randomUUID());
const tabel = async (kim, ...k) => fn('t2_hr_tabel_saqla_v1', kim, K, OY, JSON.stringify(k.map((x) => ({ kadr_id: x, kunlar: { 4: 'K' } }))), randomUUID());
await sql(`insert into t2_hr_xodim(kadr_id, kompaniya_id, rol) values ($1, $2, 'ishchi')`, [X.bosh, K]); // kadrlar kartasida ishchi
// bugungi sana chegarasi (62 kun) uchun sinov kuni qotiriladi
await db.exec(`create or replace function public._t2_maydon_bugun() returns date language sql stable as $$ select date '2026-11-20' $$`);

// ───── eski holat: qaytarilganda brigadir kimga xohlasa bonus yozadi ─────
await db.exec(fayl('.rollback.sql'));
assert.equal(kod(await bonus(U.brig1, X.buxgalter)), 'ok', 'topilma: brigadir buxgalterga 5 000 000 bonus yozardi');
await db.exec(fayl('.sql')); await db.exec(fayl('.acceptance.sql'));
await sql('delete from t2_hr_tuzatma');

const b1 = (await brigada(U.prorab, null, null, 'Beton', X.brig1)).id, b2 = (await brigada(U.prorab, null, null, 'Armatura', X.brig2)).id;
assert.deepEqual([kod(await azo(U.prorab, b1, X.a)), kod(await azo(U.prorab, b2, X.b))], ['ok', 'ok']);
// ───── bonus va jarima ─────
assert.deepEqual(await Promise.all([[U.brig1, X.a], [U.brig2, X.b]].map(async (x) => kod(await bonus(...x)))), ['ok', 'ok'], 'o\'z brigadasidagi odamga');
for (const [kim, k, izoh] of [[U.brig1, X.buxgalter, 'buxgalter'], [U.brig1, X.b, 'boshqa brigada odami'], [U.brig1, X.bosh, 'brigadasiz ishchi'], [U.brig1, X.brig1, 'o\'ziga'], [U.brig1, 999999, 'yo\'q odam'], [U.brigsiz, X.a, 'brigadasi yo\'q brigadir'], [U.brigsiz, X.brigsiz, 'o\'ziga']])
  for (const tur of ['bonus', 'jarima']) assert.equal(kod(await bonus(kim, k, tur)), 'BRIGADA_BEGONA', `${tur}: ${izoh}`);
assert.equal(kod(await bonus(U.brig1, X.a, 'bonus', '2026-10')), 'BRIGADA_BEGONA', 'a\'zo bo\'lmagan oyga');
assert.equal(kod(await bonus(U.usta, X.a)), 'RAD');
for (const kim of [U.prorab, U.kadr, U.bugalter, U.boss]) for (const k of [X.buxgalter, X.b, X.bosh]) if (kim !== U.bugalter) assert.equal(kod(await bonus(kim, k)), 'ok', 'prorab, kadr va boss avvalgidek');
const oz = (await sql(`select id from t2_hr_tuzatma where yaratgan = $1 and kadr_id = $2 limit 1`, [U.brig1, X.a]))[0].id;
assert.equal(kod(await bonus(U.brig1, X.buxgalter, 'bonus', OY, oz)), 'BRIGADA_BEGONA', 'o\'z qoralamasini boshqa odamga ko\'chirib bo\'lmaydi');
assert.equal((await one('select count(*)::int c from t2_hr_tuzatma where yaratgan = $1 and kadr_id <> $2', [U.brig1, X.a])).c, 0);
ok('bonus va jarima: faqat o\'z brigadasi, o\'ziga ham, brigadasiz ham yozolmaydi; prorab, kadr, boss avvalgidek');

// ───── cheklovni aylanib o'tish: odam qo'shib, brigadani egallab ─────
assert.equal(kod(await azo(U.brig1, b1, X.bosh)), 'ok', 'bo\'sh ishchini brigadasiga qo\'shadi'); assert.equal(kod(await tabel(U.brig1, X.bosh)), 'ok', 'tabelini yozadi');
assert.equal(kod(await bonus(U.brig1, X.bosh)), 'BRIGADA_BEGONA', 'o\'zi qo\'shgan odamga bonus yozolmaydi');
for (const [r, izoh] of [[await azo(U.brig1, b1, X.b), 'boshqa brigadaning odamini o\'tkazish'], [await azo(U.brig1, b2, X.bosh), 'boshqa brigadaga qo\'shish'], [await azo(U.brig1, b2, X.b, 'chiqar'), 'boshqa brigadadan chiqarish'],
  [await brigada(U.brig1, b2, 1, 'Armatura', X.brig1), 'boshqa brigadani egallash'], [await brigada(U.brig1, b1, 1, 'Beton', X.brig2), 'brigadirni almashtirish'], [await brigada(U.brig1, null, null, 'Yangi', X.brig2), 'boshqani brigadir qilish']]) assert.equal(kod(r), 'BRIGADA_BEGONA', izoh);
assert.equal(kod(await brigada(U.brig1, b1, 1, 'Beton ishlari', X.brig1)), 'ok', 'o\'z brigadasi nomini o\'zgartiradi');
const y = await brigada(U.brigsiz, null, null, 'O\'zim ochdim', X.brigsiz); assert.equal(kod(y), 'ok'); assert.equal(kod(await bonus(U.brigsiz, X.buxgalter)), 'BRIGADA_BEGONA', 'o\'zi brigada ochib buxgalterga bonus yozolmaydi');
// Idora xodimi va lavozimi noma'lum odam: brigadir o'zi qo'shmaydi, prorab qo'shadi
const hisobsiz = await kadr('Hisobsiz noma\'lum'), pto = await kadr('Hisobsiz PTO'), obyektda = await kadr('Obyektdagi ishchi'), begonaOb = await kadr('Boshqa obyektda'), ustaK = await kadr('Usta hisobli', U.usta), ikki = await odam('usta', 'ikki_rol'), ikkiK = await kadr('Ikki rolli', ikki);
await sql(`insert into t2_hr_xodim(kadr_id, kompaniya_id, rol) values ($1, $2, 'pto')`, [pto, K]); await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, 'bugalter', 'faol')`, [ikki, K]).catch(async () => { await sql(`update t2_azolik set rol = 'bugalter' where foydalanuvchi_id = $1`, [ikki]); });
const O2 = Number((await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, 'Ikkinchi', 'faol') returning id`, [K, S.loyiha])).id);
await sql(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [S.o, U.brigsiz]);
await sql(`insert into t2_kadr_bog(kadr_id, obyekt_id, holat) values ($1, $2, 'faol'), ($3, $4, 'faol')`, [obyektda, S.o, begonaOb, O2]);
for (const [k, izoh] of [[X.buxgalter, 'buxgalter'], [hisobsiz, 'lavozimi noma\'lum'], [pto, 'kartada PTO'], [begonaOb, 'boshqa obyekt odami'], [ikkiK, 'idora roli ham bor'], [999999, 'yo\'q odam']]) assert.equal(kod(await azo(U.brigsiz, y.id, k)), 'BRIGADA_BEGONA', izoh);
assert.deepEqual([kod(await azo(U.brigsiz, y.id, obyektda)), kod(await azo(U.brigsiz, y.id, ustaK)), kod(await azo(U.prorab, y.id, hisobsiz))], ['ok', 'ok', 'ok'], 'obyektdagi ishchi va dala rolidagi odamni o\'zi, qolganini prorab qo\'shadi');
assert.equal(kod(await tabel(U.brigsiz, X.buxgalter)), 'BRIGADA_BEGONA', 'brigada ochib ham buxgalter tabelini yozolmaydi');
assert.equal(kod(await brigada(U.prorab, b2, 1, 'Armatura', X.brig1)), 'ok'); assert.equal(kod(await bonus(U.brig1, X.b)), 'ok', 'prorab tayinlasa yozadi'); assert.equal(kod(await bonus(U.brig2, X.b)), 'BRIGADA_BEGONA');
assert.equal(kod(await brigada(U.prorab, b2, 2, 'Armatura', X.brig2)), 'ok');
ok('aylanib o\'tish yopiq: brigadani egallash, brigadirni almashtirish, begona odamni o\'tkazish, o\'zi qo\'shgan odamga bonus');

// ───── tabel ─────
const surat = async () => JSON.stringify(await sql('select kadr_id, kunlar, versiya from t2_hr_tabel order by kadr_id'));
const s0 = await surat(); assert.equal(kod(await tabel(U.brig1, X.a, X.b)), 'BRIGADA_BEGONA'); assert.equal(await surat(), s0, 'bitta begona qator bo\'lsa hech narsa yozilmaydi');
assert.deepEqual([kod(await tabel(U.brig1, X.a, X.brig1)), kod(await tabel(U.brig2, X.b)), kod(await tabel(U.prorab, X.a, X.b, X.buxgalter)), kod(await tabel(U.kadr, X.buxgalter)), kod(await tabel(U.usta, X.a))], ['ok', 'ok', 'ok', 'ok', 'RAD']);
await brigada(U.prorab, y.id, 1, 'O\'zim ochdim', null, 'yopilgan'); 
await sql('update t2_maydon_brigada_azo set gacha = dan where brigada_id = $1', [y.id]); await sql(`update t2_maydon_brigada_azo set dan = '2026-10-01', gacha = '2026-10-02' where brigada_id = $1`, [y.id]);
await sql(`insert into t2_hr_tabel(kadr_id, oy, kompaniya_id, kunlar, holat, kim) values ($1, '2026-11-01', $2, '{"4":"B"}', 'qoralama', 'kadr')`, [X.bosh, K]).catch(() => sql(`update t2_hr_tabel set kunlar = '{"4":"B"}' where kadr_id = $1`, [X.bosh]));
for (const [k, izoh] of [[X.a, 'boshqa brigada odami'], [X.bosh, 'kadrlar «kasal» yozgan odam'], [X.buxgalter, 'buxgalter']]) assert.equal(kod(await tabel(U.brigsiz, k)), 'BRIGADA_BEGONA', `brigadasiz: ${izoh}`);
assert.equal((await one('select kunlar from t2_hr_tabel where kadr_id = $1', [X.bosh])).kunlar[4], 'B'); assert.equal(kod(await tabel(U.brigsiz, X.brigsiz)), 'ok', 'brigadasiz brigadir o\'z qatorini yozadi');
// Telefon navbati: brigadadan chiqqan odam nomma-nom qaytadi, qolganlari saqlanadi
const navbat = await fn('t2_hr_tabel_saqla_v1', U.brig1, K, OY, JSON.stringify([X.a, X.b].map((k) => ({ kadr_id: k, kunlar: { 6: 'K' }, kun_asos: { 6: [''] } }))), randomUUID());
assert.deepEqual([navbat.ok, navbat.saqlandi, navbat.otkazildi], [true, 1, [{ kadr_id: X.b, sabab: 'brigada_emas' }]]); assert.equal((await one('select kunlar from t2_hr_tabel where kadr_id = $1', [X.b])).kunlar[6], undefined);
// Kunlik davomat ham shu qoidada
const davomat = (kim, k) => fn('t2_maydon_davomat_yoz_v1', kim, K, randomUUID(), S.o, '2026-11-12', JSON.stringify([{ kadr_id: k, soat: 8, sabab: null, izoh: null }]));
await sql(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [S.o, U.brig1]);
assert.deepEqual([kod(await davomat(U.brig1, X.a)), kod(await davomat(U.brig1, X.b)), kod(await davomat(U.brigsiz, X.a)), kod(await davomat(U.brigsiz, X.brigsiz)), kod(await davomat(U.prorab, X.b))], ['ok', 'BRIGADA_BEGONA', 'BRIGADA_BEGONA', 'ok', 'ok']);
// Ro'yxat: brigadir faqat yoza oladigan odamini ko'radi; sinov oyi o'tib ketgani uchun a'zolik ochiq (gacha yo'q)
const idlar = async (kim) => (await fn('t2_hr_xodimlar_v1', K, kim)).xodimlar.map((x) => x.kadr_id).sort((p, q) => p - q);
assert.deepEqual(await idlar(U.brig1), [X.a, X.brig1, X.bosh].sort((p, q) => p - q)); assert.deepEqual(await idlar(U.brigsiz), [X.brigsiz]); assert.ok((await idlar(U.kadr)).includes(X.buxgalter)); assert.ok((await idlar(U.prorab)).includes(X.b));
ok('tabel: o\'z odamlari va o\'zi; brigadasi yo\'q brigadir faqat o\'ziga; telefon navbatida begona odam qolganlarni to\'xtatmaydi; prorab va kadr cheklanmagan');
console.log(`OK brigadir-doira: ${n} guruh`);
