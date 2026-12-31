// 20270303201000_t2_darvoza_sozlama_qabul_v1 — aylanish sozlamasi (obyekt bo'yicha) va «darvozadan kirdi, qabul qilinmagan» ro'yxati.
// Hamma migratsiya yuklangan toza bazada, HAQIQIY rollar, HAQIQIY darvoza va HAQIQIY kirim buyruqlari (ombor kirimi, xarid «keldi», buyurtma qabuli) bilan.
// Stub faqat repoda ta'rifi yo'q ikkita prod funksiyasi: t2_skladga_yozish (zayavka-xarid-oddiy-pglite.mjs dagi jonli mantiq) va t2_audit_yoz (yozuvni yig'adi).
// Faqat sintetik ma'lumot. PGLITE_DIR — paket papkasi; DSQ_SNAP — (ixtiyoriy) tayyor baza nusxasi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID as U } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const M = '20270303201000_t2_darvoza_sozlama_qabul_v1';
const mig = (t = '') => readFileSync(new URL(`../migrations/${M}${t}.sql`, import.meta.url), 'utf8');
let db;
if (process.env.DSQ_SNAP) db = new PGlite({ loadDataDir: new Blob([readFileSync(process.env.DSQ_SNAP)]) });
else { db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270303200999' }); }
await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rpc = async (fn, ...a) => (await one(`select public.${fn}(${a.map((_, i) => '$' + (i + 1)).join(',')}) r`, a.map((x) => (x && typeof x === 'object' && !Array.isArray(x) ? JSON.stringify(x) : x)))).r;
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec(`
  create table public.sinov_audit(id bigserial, amal text, obyekt_id bigint, tafsilot text, kim text);
  create or replace function public.t2_audit_yoz(p_kompaniya_id bigint, p_amal_turi text, p_modul text, p_obyekt_id bigint, p_tafsilot text, p_kim text, p_ip text) returns jsonb language sql as
    $$ insert into public.sinov_audit(amal, obyekt_id, tafsilot, kim) values (p_amal_turi, p_obyekt_id, p_tafsilot, p_kim) returning '{}'::jsonb $$;
  create or replace function public.t2_skladga_yozish(p_kompaniya_id bigint, p_operatsiya text, p_obyekt_id bigint, p_turi text, p_sana date, p_nomi text, p_birligi text, p_obyomi numeric,
      p_postavshik text default null, p_qabul_qiluvchi text default null, p_qabul_turi text default null, p_izoh text default null, p_operation_id uuid default null, p_manba text default 'frontend', p_kim text default null)
    returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $f$
    declare v_id bigint; begin
      if p_operation_id is not null then select id into v_id from t2_sklad_harakat where operation_id = p_operation_id;
        if v_id is not null then return jsonb_build_object('ok', true, 'harakat_id', v_id, 'takror', true); end if; end if;
      insert into t2_sklad_qoldiq (kompaniya_id, obyekt_id, turi, nomi, birligi, qoldiq) values (p_kompaniya_id, p_obyekt_id, coalesce(p_turi, 'mat'), p_nomi, p_birligi, p_obyomi)
        on conflict (obyekt_id, nomi) do update set qoldiq = t2_sklad_qoldiq.qoldiq + p_obyomi;
      insert into t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, postavshik, izoh, operation_id, manba, kim)
        values (p_kompaniya_id, p_obyekt_id, p_operatsiya, coalesce(p_turi, 'mat'), p_sana, p_nomi, p_birligi, p_obyomi, p_postavshik, p_izoh, p_operation_id, p_manba, p_kim) returning id into v_id;
      return jsonb_build_object('ok', true, 'harakat_id', v_id, 'takror', false); end $f$;`);

const kompaniya = async (nom) => (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $1, true) returning id::int id`, [nom])).id;
const K = await kompaniya('SinovDSQ1'), K2 = await kompaniya('SinovDSQ2'), ZAVOD = await kompaniya('Sinov zavodi');
const odam = async (nom, rol, k = K) => {
  const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id::int id`, ['dsq_' + nom])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u;
};
const A = {};
for (const r of ['boss', 'prorab', 'pto', 'omborchi', 'dispetcher', 'taminotchi', 'rahbar', 'kuzatuvchi', 'ishchi', 'qorovul']) A[r] = await odam(r, r);
A.omborchi2 = await odam('omborchi2', 'omborchi'); A.qorovul2 = await odam('qorovul2', 'qorovul'); A.begona = await odam('begona', 'boss', K2); A.begonaQ = await odam('begonaQ', 'qorovul', K2);
const obyekt = async (nom, k = K) => (await one(`insert into t2_obyekt(kompaniya_id, nom, holat) values ($1, $2, 'faol') returning id::int id`, [k, nom])).id;
const O1 = await obyekt('Maktab'), O2 = await obyekt('Bog'), OB = await obyekt('Begona', K2);
const SK = (await one(`insert into t2_sklad_mustaqil(kompaniya_id, nomi, holat) values ($1, 'Markaz', 'faol') returning id::int id`, [K])).id;

// ── OLDIN: v1 javobi va raqam ──
const raqam = async (r) => (await one('select public._t2_dv_raqam_v1($1) r', [r])).r;
const eski = async (f) => (await one(`select pg_get_functiondef('${f}'::regprocedure) d`)).d;
const ESKI_RAQAM = await eski('public._t2_dv_raqam_v1(text)'), V1 = await eski('public.t2_dv_holat_v1(bigint,bigint,jsonb)');
assert.notEqual(await raqam('01 А 123 ВС'), '01A123BC', 'oldin: kirill va lotin raqam ikki xil mashina edi');
await db.exec(mig()); await db.exec(mig()); await db.exec(mig('.acceptance'));
assert.equal(await eski('public.t2_dv_holat_v1(bigint,bigint,jsonb)'), V1);
ok('migratsiya ikki marta + acceptance; t2_dv_holat_v1 o\'zgarmadi');

for (const r of ['01A123BC', '01 а 123 вс', '01-А-123-ВС', '01 a 123 bc']) assert.equal(await raqam(r), '01A123BC', r);
assert.equal(await raqam('85 Ж 777'), '85Ж777'); assert.equal(await raqam('  '), null);
ok('raqam: kirill va lotin yozuv bitta mashina bo\'ladi');

for (const [q1, o] of [[A.qorovul, O1], [A.qorovul2, O2]]) assert.equal((await rpc('t2_dv_biriktir_v1', K, A.prorab, U(), { obyekt_id: o, foydalanuvchi_id: q1 })).ok, true);
const holat = (a, d = {}, k = K) => rpc('t2_dv_holat_v2', k, a, d);
const yoz = (a, d, op = U(), k = K) => rpc('t2_dv_yoz_v1', k, a, op, { obyekt_id: O1, ...d });
const soz = (a, d, op = U(), k = K) => rpc('t2_dv_sozlama_yoz_v1', k, a, op, { obyekt_id: O1, faol: true, boshi: 1200, oxiri: 360, oraliq: 120, ...d });
const RAD = /PERMISSION_DENIED/;

// ── 1. Aylanish sozlamasi ──
let h = await holat(A.qorovul);
assert.deepEqual(h.aylanma, { faol: true, boshi: 1200, oxiri: 360, oraliq: 120, sukut: true, kim: null, vaqt: null });
ok('sozlanmagan obyekt — avvalgi qoida: 20:00-06:00, har 2 soat');
for (const r of ['qorovul', 'omborchi', 'dispetcher', 'rahbar', 'kuzatuvchi', 'ishchi', 'taminotchi']) await assert.rejects(soz(A[r], {}), RAD, r);
await assert.rejects(soz(A.begona, {}), /./); assert.equal((await soz(A.begona, {}, U(), K2)).code, 'OBYEKT_DOIRA'); assert.equal((await soz(A.boss, { obyekt_id: OB })).code, 'OBYEKT_DOIRA');
assert.equal((await q('select count(*)::int c from t2_dv_sozlama'))[0].c, 0);
ok('sozlamani qorovul, omborchi, logist, rahbar, kuzatuvchi, ishchi va begona kompaniya o\'zgartira olmaydi');
for (const [d, kod] of [[{ faol: 'balki' }, 'SOZLAMA_INVALID'], [{ boshi: 1440 }, 'SOZLAMA_VAQT'], [{ oxiri: '6:00' }, 'SOZLAMA_VAQT'], [{ boshi: -5 }, 'SOZLAMA_VAQT'], [{ oraliq: 5 }, 'SOZLAMA_ORALIQ'], [{ oraliq: null }, 'SOZLAMA_ORALIQ'],
  [{ boshi: 480, oxiri: 600, oraliq: 180 }, 'SOZLAMA_ORALIQ'], [{ obyekt_id: null }, 'OBYEKT_KERAK']]) assert.equal((await soz(A.prorab, d)).code, kod, JSON.stringify(d));
ok('noto\'g\'ri vaqt, juda qisqa yoki oynadan uzun oraliq rad etiladi');
const sop = U(); assert.equal((await soz(A.prorab, { boshi: 1320, oxiri: 300, oraliq: 60 }, sop)).ok, true);
assert.equal((await soz(A.pto, { boshi: 480, oxiri: 1080, oraliq: 90 })).ok, true);
const tk = await soz(A.prorab, { boshi: 1320, oxiri: 300, oraliq: 60 }, sop); assert.equal(tk.takror, true); assert.equal(tk.aylanma.boshi, 480, 'qayta yuborilgan eski so\'rov yangisini bosib ketmaydi');
assert.equal((await soz(A.pto, {}, sop)).code, 'OPERATION_CONFLICT');
h = await holat(A.qorovul); assert.deepEqual([h.aylanma.boshi, h.aylanma.oxiri, h.aylanma.oraliq, h.aylanma.sukut, h.aylanma.kim], [480, 1080, 90, false, 'dsq_pto']);
assert.equal((await holat(A.qorovul2)).aylanma.sukut, true, 'boshqa obyekt o\'zgarmaydi');
assert.equal((await soz(A.boss, { boshi: 1320, oxiri: 1320, oraliq: 240 })).ok, true, 'sutka bo\'yi');
assert.equal((await soz(A.prorab, { faol: false, boshi: null, oxiri: null, oraliq: null })).ok, true);
h = await holat(A.qorovul); assert.deepEqual([h.aylanma.faol, h.aylanma.boshi, h.aylanma.oraliq], [false, 1320, 240], 'o\'chirilganda vaqtlar esda qoladi');
await assert.rejects(db.exec('update public.t2_dv_sozlama set oraliq = 15'), /OZGARMAYDI/); await assert.rejects(db.exec('delete from public.t2_dv_sozlama'), /OZGARMAYDI/);
const au = await q(`select * from sinov_audit where amal = 'aylanish_sozlandi' order by id`); assert.equal(au.length, 4); assert.equal(Number(au[1].obyekt_id), O1); assert.match(au[1].tafsilot, /boshi:480.*oldin.*boshi:1320/);
ok('prorab, PTO va rahbariyat o\'zgartiradi: faqat shu obyektda, takror yozilmaydi, tarix va audit qoladi');

// Aylanish yozuvi: kechagi va bugungi (telefon vaqti bilan, keyin yuborilgan)
const soat = (s) => new Date(Date.now() + s * 3600e3).toISOString();
assert.equal((await yoz(A.qorovul, { tur: 'aylanma', vaqt: soat(-20) })).ok, true);
assert.equal((await holat(A.qorovul)).aylanmalar.length, 1, '20 soat oldingi aylanish ham oxirgi aylanish sifatida ma\'lum');
const TK = 5 * 3600e3; const kechaKun = new Date(Date.now() + TK - 864e5).toISOString().slice(0, 10); const kech2359 = kechaKun + 'T18:59:00Z';
const kop = U(); assert.equal((await yoz(A.qorovul, { tur: 'mashina_kirdi', raqam: '30 А 001 АА', vaqt: kech2359 }, kop)).ok, true);
assert.ok((await holat(A.qorovul, { kun: kechaKun })).yozuvlar.some((x) => x.operation_id === kop)); assert.ok(!(await holat(A.qorovul)).yozuvlar.some((x) => x.operation_id === kop));
assert.equal((await yoz(A.qorovul, { tur: 'mashina_chiqdi', bog_operation_id: kop })).ok, true);
ok('23:59 da yozilib ertasi yuborilgan kirish kechagi kunda qoladi va bugun chiqarib bo\'ladi');

// ── 2. Darvozadan ombor qabuligacha ──
await db.exec('set session_replication_role = replica');
const yuk = async (nom, ust = {}) => { const d = { kompaniya_id: K, yaratuvchi_id: A.boss, nom, a_nom: 'Sinov karyeri', b_obyekt_id: O1, holat: 'yolda', ...ust }; const k = Object.keys(d);
  return (await one(`insert into t2_yb_yuk(${k.join(',')}) values (${k.map((_, i) => '$' + (i + 1)).join(',')}) returning id::int id`, Object.values(d))).id; };
const buyurtma = async (holatB, qatorlar, tur = 'material') => { const id = (await one(`insert into t2_buyurtma(kompaniya_id, ijrochi_kompaniya_id, aloqa_id, tur, obyekt_id, holat, summa_nds_siz, operation_id, yaratdi_actor_id)
    values ($1, $2, $8, $3, $4, $5, 888222, $6, $7) returning id::int id`, [K, ZAVOD, tur, O1, holatB, U(), A.boss, AL])).id;
  let i = 0; for (const [nom, birlik, m] of qatorlar) await q('insert into t2_buyurtma_qator(kompaniya_id, buyurtma_id, qator_no, nom, birlik, miqdor, narx) values ($1, $2, $3, $4, $5, $6, 777333)', [K, id, ++i, nom, birlik, m]); return id; };
const AL = (await one(`insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id) values ($1, $2, 'pudratchi', 'taminotchi', 'faol', $3) returning id::int id`, [K, ZAVOD, A.boss])).id;
const B1 = await buyurtma('topshirildi', [['G\'isht', 'dona', 5000], ['Sement M400', 't', 12.5]]);
const Y1 = await yuk('Qum', { tonna: 20 }), Y2 = await yuk('Beton M300', { buyurtma_id: B1 }), YB = await yuk('Begona', { kompaniya_id: K2, b_obyekt_id: OB });
await db.exec('set session_replication_role = origin');
const Z = (await rpc('t2_zayavka_sorov_v1', A.prorab, K, O1, 'Armatura 12', 5, 't', null, null, U())).id;
assert.equal((await rpc('t2_zayavka_tasdiq_v1', A.taminotchi, K, Z, 'tasdiq', null, U())).ok, true);
const X1 = (await rpc('t2_zayavka_xarid_oldim_v1', A.taminotchi, K, Z, 5, 654321, null, 'Metall bozor', null, 't', null, U())).xarid_id;
assert.ok(X1 > 0);
await db.exec('set session_replication_role = replica'); const Y3 = await yuk('Armatura', { zayavka_id: Z }); await db.exec('set session_replication_role = origin');

const qab = async (a, d = {}, k = K) => (await rpc('t2_dv_qabul_v1', k, a, d)).kirganlar;
const top = async (op, a = A.omborchi) => (await qab(a)).find((x) => x.operation_id === op);
const zaxira = async () => JSON.stringify([await q('select obyekt_id, nomi, qoldiq from t2_sklad_qoldiq order by 1, 2'), await q('select count(*)::int c from t2_sklad_harakat')]);
const oldin = await zaxira();
const G = { qum: U(), beton: U(), arm: U(), nomalum: U(), gisht: U() };
assert.equal((await yoz(A.qorovul, { tur: 'mashina_kirdi', manba_tur: 'yuk', manba_id: Y1, raqam: '85 A 111 AA' }, G.qum)).ok, true);
assert.equal((await yoz(A.qorovul, { tur: 'mashina_kirdi', manba_tur: 'yuk', manba_id: Y2, raqam: '85 A 222 AA' }, G.beton)).ok, true);
assert.equal((await yoz(A.qorovul, { tur: 'mashina_kirdi', manba_tur: 'yuk', manba_id: Y3 , raqam: '85 A 333 AA', foto_r2: `dv/u${A.qorovul}/${U()}.jpg`, foto_sha256: 'a'.repeat(64) }, G.arm)).ok, true);
assert.equal((await yoz(A.qorovul, { tur: 'mashina_kirdi', manba_tur: 'buyurtma', manba_id: B1, raqam: '85 A 444 AA' }, G.gisht)).ok, true);
assert.equal((await yoz(A.qorovul, { tur: 'mashina_kirdi', raqam: '85 A 555 AA' }, G.nomalum)).ok, true);
assert.equal(await zaxira(), oldin); ok('darvozadan kirish zaxirani o\'zgartirmaydi');

for (const r of ['qorovul', 'dispetcher', 'taminotchi', 'rahbar', 'kuzatuvchi', 'ishchi']) await assert.rejects(qab(A[r]), RAD, r);
await assert.rejects(qab(A.begona), /./); assert.deepEqual(await qab(A.begona, {}, K2), []); assert.equal((await rpc('t2_dv_qabul_v1', K2, A.begona, { obyekt_id: O1 })).code, 'OBYEKT_DOIRA');
await assert.rejects(rpc('t2_ombor_prixod_v1', A.qorovul, K, SK, 'Qum', 't', 20, null, null, null, null, null, U()), RAD);
await assert.rejects(rpc('t2_zayavka_xarid_keldi_v1', A.qorovul, K, X1, 5, null, U()), RAD);
await assert.rejects(rpc('t2_buyurtma_qabul_v1', A.qorovul, K, U(), B1, 1, '[]', null, null), /./);
await assert.rejects(rpc('t2_dv_ruxsat_v1', K, A.qorovul, U(), { obyekt_id: O1, tur: 'material', matn: 'Sement' }), RAD);
assert.equal((await yoz(A.qorovul, { tur: 'aylanma', obyekt_id: O2 })).code, 'OBYEKT_DOIRA'); assert.equal((await holat(A.qorovul, { obyekt_id: O2 })).code, 'OBYEKT_DOIRA');
await assert.rejects(holat(A.begonaQ), /./); assert.equal((await yoz(A.qorovul, { tur: 'mashina_kirdi', manba_tur: 'yuk', manba_id: YB })).code, 'MANBA_TOPILMADI');
await assert.rejects(db.query('update public.t2_dv_yozuv set raqam = $1 where operation_id = $2', ['X1', G.qum]), /OZGARMAYDI/);
for (const p of ['smeta.read', 'financial.read', 'narx.read', 'warehouse.read', 'warehouse.write', 'warehouse.receive', 'object.read', 'f2.read', 'document.read']) assert.equal((await one('select public.t2_permission_allowed_v2($1, $2, $3) r', [K, A.qorovul, p])).r, false, p);
assert.equal(await zaxira(), oldin);
ok('qorovul: qabul ro\'yxati, kirim, xarid, buyurtma qabuli, propusk, sozlama, boshqa obyekt, begona kompaniya, yozuv tahriri, pul va smeta — hammasi rad');

for (const r of ['omborchi', 'prorab', 'pto', 'boss']) assert.equal((await qab(A[r])).filter((x) => x.holat === 'kutmoqda').length, 5, r);
let e = await top(G.qum); assert.deepEqual([e.raqam, e.obyekt, e.yetkazuvchi, e.qatorlar, e.xarid, e.buyurtma, e.foto], ['85A111AA', 'Maktab', 'Sinov karyeri', [{ nom: 'Qum', birlik: 't', miqdor: 20 }], null, null, false]);
e = await top(G.gisht); assert.deepEqual([e.yetkazuvchi, e.buyurtma, e.qatorlar], ['Sinov zavodi', { id: B1, holat: 'topshirildi' }, [{ nom: 'G\'isht', birlik: 'dona', miqdor: 5000 }, { nom: 'Sement M400', birlik: 't', miqdor: 12.5 }]]);
assert.equal((await top(G.beton)).buyurtma.id, B1, 'reys buyurtmaga ulangan bo\'lsa — o\'sha buyurtma');
e = await top(G.arm); assert.deepEqual([e.xarid, e.foto], [{ id: X1, zayavka_id: Z, nomi: 'Armatura 12', birligi: 't', miqdor: 5, yetkazuvchi: 'Metall bozor' }, true]);
e = await top(G.nomalum); assert.deepEqual([e.qatorlar, e.yetkazuvchi, e.manba_tur], [[], null, null], 'manbasi yo\'q: miqdor noma\'lum, 0 emas');
assert.ok(!/888222|777333|654321|narx|summa/.test(JSON.stringify(await qab(A.omborchi))), 'narx va summa chiqmaydi');
ok('omborchi, prorab, PTO va rahbariyatga tayyor chiqadi: yetkazuvchi, material, miqdor, raqam, rasm; narxsiz');

// Ombor kirimi (mavjud buyruq) + takror va ikki odam
e = await top(G.qum); const op1 = e.keyingi_op;
const prixod = (a, op, nomi = 'Qum', m = 19.5) => rpc('t2_ombor_prixod_v1', a, K, SK, nomi, 't', m, null, 'Sinov karyeri', null, null, null, op);
const k1 = await prixod(A.omborchi, op1); assert.equal(k1.ok, true); assert.equal((await prixod(A.omborchi, op1)).takror, true);
assert.equal((await prixod(A.omborchi2, op1, 'Qum', 20)).code, 'OPERATION_ID_CONFLICT');
assert.equal((await q('select count(*)::int c from t2_sklad_harakat where c11_operation_id = $1', [op1]))[0].c, 1);
e = await top(G.qum); assert.deepEqual([e.holat, e.qabul_soni], ['qabul_qilindi', 1]); assert.notEqual(e.keyingi_op, op1);
ok('kirim yozilgach ro\'yxatdan ketadi; qayta bosish va ikkinchi odam ikkinchi kirim yozmaydi');
assert.equal((await prixod(A.omborchi2, e.keyingi_op, 'Shag\'al', 3)).ok, true); assert.equal((await top(G.qum)).qabul_soni, 2);
ok('bitta mashinadagi ikkinchi material alohida kalit bilan qabul qilinadi');

// Tuzatish va storno
const tuzat = (id, yangi) => rpc('t2_ombor_tuzat_v1', A.omborchi, K, SK, id, yangi, 'xato', U());
const t1 = await tuzat(k1.harakat_id, { miqdor: '18' }); assert.equal(t1.ok, true); assert.equal((await top(G.qum)).qabul_soni, 2, 'tuzatilgan kirim ham kirim');
assert.equal((await tuzat(t1.yangi_id, null)).ok, true); assert.equal((await top(G.qum)).qabul_soni, 1);
const n0 = U(); assert.equal((await yoz(A.qorovul, { tur: 'mashina_kirdi', raqam: '85 A 666 AA' }, n0)).ok, true);
const k3 = await prixod(A.omborchi, (await top(n0)).keyingi_op, 'Klinets', 7); assert.equal((await top(n0)).holat, 'qabul_qilindi');
assert.equal((await tuzat(k3.harakat_id, null)).ok, true); e = await top(n0); assert.deepEqual([e.holat, e.qabul_soni], ['kutmoqda', 0]);
assert.equal((await prixod(A.omborchi, e.keyingi_op, 'Klinets', 6)).ok, true); assert.equal((await top(n0)).holat, 'qabul_qilindi');
ok('storno qilingan kirim mashinani ro\'yxatga qaytaradi va qayta qabul qilish mumkin; tuzatilgani qaytarmaydi');

// Xarid yo'li
e = await top(G.arm); assert.equal((await rpc('t2_zayavka_xarid_keldi_v1', A.prorab, K, X1, 5, null, e.keyingi_op)).ok, true); assert.equal((await top(G.arm)).holat, 'qabul_qilindi');
assert.equal((await rpc('t2_zayavka_xarid_keldi_v1', A.omborchi, K, X1, 5, null, e.keyingi_op)).code, 'OPERATION_ID_CONFLICT'); assert.equal((await rpc('t2_zayavka_xarid_keldi_v1', A.omborchi, K, X1, 5, null, U())).code, 'HOLAT_NOTOGRI');
assert.equal(Number((await one('select qoldiq from t2_sklad_qoldiq where obyekt_id = $1 and nomi = $2', [O1, 'Armatura 12'])).qoldiq), 5);
ok('xarid «keldi» bo\'lsa ro\'yxatdan ketadi, ikkinchi marta kirim bo\'lmaydi');

// Buyurtma yo'li: bitta qabul shu buyurtmaning ikkala mashinasini ham yopadi
const bq = (await q('select id::int id, miqdor from t2_buyurtma_qator where buyurtma_id = $1', [B1])).map((x) => ({ buyurtma_qator_id: x.id, qabul_miqdor: Number(x.miqdor), holat: 'butun' }));
const bv = (await one('select versiya from t2_buyurtma where id = $1', [B1])).versiya;
const br = (await one('select public.t2_buyurtma_qabul_v1($1, $2, $3, $4, $5, $6::jsonb, null, null) r', [A.omborchi, K, U(), B1, bv, JSON.stringify(bq)])).r; assert.equal(br.ok, true, JSON.stringify(br));
assert.deepEqual([(await top(G.gisht)).holat, (await top(G.beton)).holat], ['qabul_qilindi', 'qabul_qilindi']);
ok('buyurtma qabul qilingach unga tegishli hamma mashina ro\'yxatdan ketadi');
// Qisman kelgan buyurtma: qabuldan OLDIN kirgani yopiladi, keyingi mashina oddiy kirim bo'lib, faqat kelmagan miqdor bilan ko'rinadi
await db.exec('set session_replication_role = replica'); const B2 = await buyurtma('topshirildi', [['Shifer', 'dona', 100], ['Mix', 'kg', 5]]); await db.exec('set session_replication_role = origin');
const gq1 = U(), gq2 = U(); assert.equal((await yoz(A.qorovul, { tur: 'mashina_kirdi', manba_tur: 'buyurtma', manba_id: B2, raqam: '85 A 445 AA' }, gq1)).ok, true);
const b2q = (await q('select id::int id, nom from t2_buyurtma_qator where buyurtma_id = $1 order by qator_no', [B2])).map((x) => ({ buyurtma_qator_id: x.id, qabul_miqdor: x.nom === 'Mix' ? 5 : 60 }));
assert.equal((await one('select public.t2_buyurtma_qabul_v1($1, $2, $3, $4, 1, $5::jsonb, null, null) r', [A.omborchi, K, U(), B2, JSON.stringify(b2q)])).r.holat, 'qisman');
assert.equal((await top(gq1)).holat, 'qabul_qilindi');
assert.equal((await yoz(A.qorovul, { tur: 'mashina_kirdi', manba_tur: 'buyurtma', manba_id: B2, raqam: '85 A 446 AA' }, gq2)).ok, true);
e = await top(gq2); assert.deepEqual([e.holat, e.buyurtma, e.yetkazuvchi, e.qatorlar], ['kutmoqda', null, 'Sinov zavodi', [{ nom: 'Shifer', birlik: 'dona', miqdor: 40 }]]);
assert.equal((await prixod(A.omborchi, e.keyingi_op, 'Shifer', 40)).ok, true); assert.equal((await top(gq2)).holat, 'qabul_qilindi'); assert.equal((await top(gq1)).holat, 'qabul_qilindi');
ok('qisman kelgan buyurtmaning keyingi mashinasi yo\'qolmaydi: qolgan miqdor bilan oddiy kirim qilinadi');

// Tuzatish (qorovul adashgan), qabul qilinmasdan chiqib ketish, ko'chirish, boshqa obyekt
const xop = U(); await yoz(A.qorovul, { tur: 'mashina_kirdi', raqam: '85 A 777 AA' }, xop); assert.ok(await top(xop)); await yoz(A.qorovul, { tur: 'tuzatish', bog_operation_id: xop, matn: 'raqam xato' }); assert.equal(await top(xop), undefined);
assert.equal((await yoz(A.qorovul, { tur: 'mashina_chiqdi', bog_operation_id: G.nomalum })).ok, true); e = await top(G.nomalum); assert.equal(e.holat, 'chiqib_ketdi'); assert.ok(e.chiqdi); assert.ok(e.keyingi_op);
ok('tuzatilgan yozuv ketadi; qabul qilinmasdan chiqib ketgan mashina yashirilmaydi');
await db.exec('set session_replication_role = replica');
const kid = (await one(`insert into t2_sklad_kochirish(kompaniya_id, raqam, sana, beruvchi_obyekt_id, qabul_obyekt_id, sabab, sorov, operation_id, yozdi) values ($1, 1, current_date, $2, $3, 'kerak', '{}', $4, $5) returning id::int id`, [K, O2, O1, U(), A.boss])).id;
await q(`insert into t2_sklad_kochirish_harakat(kochirish_id, qator_no, tomon, obyekt_id, nomi, birligi, miqdor) values ($1, 1, 'chiqim', $2, 'Taxta', 'm3', 2.5), ($1, 1, 'kirim', $3, 'Taxta', 'm3', 2.5)`, [kid, O2, O1]);
await db.exec('set session_replication_role = origin');
const kg = U(); assert.equal((await yoz(A.qorovul, { tur: 'mashina_kirdi', raqam: '85 A 888 AA', manba_tur: 'kochirish', manba_id: kid }, kg)).ok, true);
e = await top(kg); assert.deepEqual([e.holat, e.yetkazuvchi, e.qatorlar], ['kochirish', 'Bog', [{ nom: 'Taxta', birlik: 'm3', miqdor: 2.5 }]]);
ok('ko\'chirish bilan kelgan mol qayta qabul so\'ramaydi: hujjat uni zaxiraga allaqachon yozgan');
const o2 = U(); assert.equal((await rpc('t2_dv_yoz_v1', K, A.qorovul2, o2, { obyekt_id: O2, tur: 'mashina_kirdi', raqam: '85 A 999 AA' })).ok, true);
assert.ok((await qab(A.omborchi)).some((x) => x.operation_id === o2)); assert.ok(!(await qab(A.omborchi, { obyekt_id: O1 })).some((x) => x.operation_id === o2));
await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [O1, A.omborchi2]);
assert.ok(!(await qab(A.omborchi2)).some((x) => x.operation_id === o2)); assert.equal((await rpc('t2_dv_qabul_v1', K, A.omborchi2, { obyekt_id: O2 })).code, 'OBYEKT_DOIRA');
ok('bir obyektga biriktirilgan omborchi boshqa obyekt mashinasini ko\'rmaydi');

await db.exec('set role service_role'); await assert.rejects(db.exec('insert into public.t2_dv_sozlama(kompaniya_id) values (1)'), /permission denied/); await db.exec('reset role');

// ── Rollback ──
await assert.rejects(db.exec(mig('.rollback')), /ROLLBACK_BLOCKED/); await db.exec('rollback');
await db.exec('drop table public.t2_dv_sozlama'); await db.exec(mig('.rollback'));
assert.equal(await eski('public._t2_dv_raqam_v1(text)'), ESKI_RAQAM); assert.equal(await eski('public.t2_dv_holat_v1(bigint,bigint,jsonb)'), V1);
assert.equal((await q(`select count(*)::int c from pg_proc where proname in ('t2_dv_holat_v2', 't2_dv_qabul_v1', 't2_dv_sozlama_yoz_v1', '_t2_dv_aylanma_v1', '_t2_dv_qabul_op_v1', '_t2_dv_kirim_tirik_v1')`))[0].c, 0);
ok('rollback: sozlama bo\'lsa to\'xtaydi; bo\'sh bo\'lsa avvalgi holat aynan qaytadi');
await db.close();
console.log(`OK darvoza-sozlama-qabul: ${n} guruh`);
