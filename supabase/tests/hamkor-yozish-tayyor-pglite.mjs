// HAMKOR YOZISHGA TAYYORLIK (20270304130100): imzochi roli obyekt bo'yicha, egasiz qolgan imzochi, o'z to'lovini o'zi tasdiqlamaslik, kunlik chek.
// Hamma migratsiya yuklangan toza bazada HAQIQIY funksiyalar bilan (stub yo'q). Sintetik ma'lumot. HYT_SNAP - (ixtiyoriy) tayyor baza nusxasi.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/hamkor-yozish-tayyor-pglite.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID as U } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';
const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const NOM = '20270304130100_t2_hamkor_yozish_tayyorlash_v1';
const mig = (t = '') => readFileSync(new URL(`../migrations/${NOM}${t}.sql`, import.meta.url), 'utf8');
const SNAP = process.env.HYT_SNAP;
let db;
if (SNAP && existsSync(SNAP)) db = new PGlite({ loadDataDir: new Blob([readFileSync(SNAP)]) });
else {
  db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270304130099' });
  if (SNAP) writeFileSync(SNAP, Buffer.from(await (await db.dumpDataDir('none')).arrayBuffer()));
}
await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const V = async (s, p) => Object.values((await q(s, p))[0])[0];
const call = (fn, ...a) => V(`select public.${fn}(${a.map((_, i) => '$' + (i + 1)).join(',')})`, a);
let n = 0;
const teng = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('  ok ' + m); };

// ── Sahna: K pudratchi; F 1-obyektda subpudratchi, 2-obyektda buyurtmachi; Z 1-obyektning haqiqiy buyurtmachisi; T nazorat ──
const komp = (nom, kod, inn) => V(`insert into t2_kompaniya(nom, toliq_nom, kod, faol, inn) values ($1, $1, $2, true, $3) returning id`, [nom, kod, inn]);
const K = await komp('Sinov Pudrat', 'HYK', '301000001'), F = await komp('Sinov Ikki Rol', 'HYF', '301000002'), Z = await komp('Sinov Buyurtmachi', 'HYZ', '301000003'), T = await komp('Sinov Nazorat', 'HYT', '301000004');
const azo = (u, k, rol) => q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]);
const odam = async (login, k, rol) => { const u = await V(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $2, 'faol') returning id`, [`hy_${login}`, `Ism ${login}`]); await azo(u, k, rol); return u; };
const k1 = await odam('k1', K, 'boss'), k2 = await odam('k2', K, 'director'), f1 = await odam('f1', F, 'boss'), z1 = await odam('z1', Z, 'boss'), t1 = await odam('t1', T, 'boss');
const ikki = await odam('ikki', K, 'boss'); await azo(ikki, Z, 'boss');
const L = await V(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'L') returning id`, [K]);
const ob = (nom) => V(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [K, L, nom]);
const O1 = await ob('A blok'), O2 = await ob('B blok');
const SH = await V(`insert into t2_shartnoma(kompaniya_id, raqam, holat, asosiy) values ($1, 'SH-1', 'faol', true) returning id`, [K]);
await q(`insert into t2_shartnoma_bog(shartnoma_id, obyekt_id, holat) values ($1, $2, 'faol')`, [SH, O1]);
const aloqa = (k, rol) => V(`insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id) values ($1, $2, 'pudratchi', $3, 'faol', $4) returning id`, [K, k, rol, k1]);
const grant = (a, k, o, r) => q(`insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id) values ($1, $2, $3, $4, array['korish'], $5, $6)`, [a, K, k, r, o, k1]);
const AFz = await aloqa(F, 'buyurtmachi'), AFs = await aloqa(F, 'subpudratchi'), AZ = await aloqa(Z, 'buyurtmachi'), AT = await aloqa(T, 'texnadzor');
await grant(AFz, F, O2, 'obyekt_holat'); await grant(AFs, F, O1, 'obyekt_holat'); await grant(AZ, Z, O1, 'obyekt_holat'); await grant(AZ, Z, O1, 'tolov_holati'); await grant(AT, T, O1, 'obyekt_holat');

const IMZOLAR = ['_t2_imzochi_kontekst(bigint,bigint)', '_t2_imzochi_yozish_sabab(bigint,boolean,text,text,public.t2_obyekt_imzochi)', 't2_obyekt_imzochi_saqla_v1(bigint,bigint,bigint,text,text,bigint,text,text,text,uuid)',
  't2_tomon_tolov_qaror_v1(bigint,bigint,bigint,text,text)', 't2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', 't2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)'];
const tanalar = async () => Promise.all(IMZOLAR.map((f) => V(`select pg_get_functiondef('public.${f}'::regprocedure)`)));
const saqla = async (u, k, o, rol, fio, daraja = 'obyekt') => { const r = await call('t2_obyekt_imzochi_saqla_v1', u, k, o, rol, daraja, null, fio && 'Tashkilot', fio && 'Rahbar', fio, U()); return r.ok ? r.manba ?? 'ochirildi' : r.code; };
const kim = async (o, rol) => (await q(`select fio, manba, tomon_kompaniya_id::int t from t2_obyekt_imzochi where obyekt_id = $1 and rol = $2`, [o, rol]))[0] ?? null;

// Audit jadvali bu bazada yo'q (asos funksiyasi stub): chaqiruvning o'zi yoziladi.
await db.exec(`create table sinov_audit(id bigint generated always as identity, tur text, tafsilot text);
  create or replace function public.t2_audit_yoz(p_kompaniya_id bigint, p_amal_turi text, p_modul text, p_obyekt_id bigint, p_tafsilot text, p_kim text, p_ip text) returns jsonb language sql as $$ insert into public.sinov_audit(tur, tafsilot) values (p_amal_turi, p_tafsilot); select '{}'::jsonb $$`);

// ── Oldin: kamchilik haqiqatan bor ──
teng(await saqla(f1, F, O1, 'zakazchik', 'Soxta Buyurtmachi'), 'ozi', 'oldin: 1-obyekt subpudratchisi o‘sha yerga buyurtmachi imzochisini qo‘yardi');
teng([await saqla(z1, Z, O1, 'zakazchik', 'Haqiqiy'), await saqla(k1, K, O1, 'zakazchik', 'Egasi yozdi')], ['ROL_BAND', 'NOT_YOUR_SIDE'], 'oldin: haqiqiy buyurtmachi ham, obyekt egasi ham uni tuzatolmasdi');

const asl = await tanalar();
await db.exec(mig()); await db.exec(mig('.acceptance')); const yangi = await tanalar();
await db.exec(mig()); await db.exec(mig('.acceptance'));
teng(await tanalar(), yangi, 'takror qo‘llash zararsiz');
await db.exec(mig('.rollback')); teng(await tanalar(), asl, 'rollback oltala funksiyani aynan avvalgi holiga qaytaradi');
await db.exec(mig('.rollback')); await db.exec(mig()); teng(await tanalar(), yangi, 'rollbackdan keyin qayta qo‘llash bir xil');

// ── 1. Imzochi ──
teng(await saqla(f1, F, O1, 'zakazchik', 'Yana soxta'), 'NOT_YOUR_SIDE', '1-obyektda subpudratchi bo‘lgan firma buyurtmachi imzochisini yozolmaydi');
teng([await saqla(f1, F, O1, 'subpudratchi', 'Sub Imzochi'), await saqla(f1, F, O2, 'zakazchik', 'B buyurtmachi')], ['ozi', 'ozi'], 'har obyektda o‘z rolini yozadi');
teng([await saqla(z1, Z, O1, 'zakazchik', 'Haqiqiy'), await kim(O1, 'zakazchik')], ['ozi', { fio: 'Haqiqiy', manba: 'ozi', t: Number(Z) }], 'eski soxta yozuvni haqiqiy buyurtmachi almashtiradi');
const iz = await V(`select tafsilot from sinov_audit where tur = 'obyekt_imzochi' order by id desc limit 1`);
teng([/Soxta Buyurtmachi/.test(iz), iz.includes(`kompaniya ${F}`)], [true, true], 'auditda almashtirilgan odam va uning kompaniyasi qoladi');
teng([await saqla(k1, K, O1, 'zakazchik', 'Egasi yozdi'), await saqla(k1, K, O1, 'zakazchik', null), (await kim(O1, 'zakazchik')).fio], ['NOT_YOUR_SIDE', 'NOT_YOUR_SIDE', 'Haqiqiy'], 'hamkorlik davom etsa egasi buyurtmachi tanlagan odamni o‘zgartirmaydi ham, o‘chirmaydi ham');
const yozish = async (u, k) => (await call('t2_obyekt_imzochilar_v1', u, k, O1, null)).imzochilar.find((x) => x.rol === 'zakazchik').yozish.obyekt;
teng([await yozish(k1, K), await yozish(z1, Z), await yozish(f1, F)], [false, true, false], 'ekrandagi tugma ham shu qoidada');
await q(`update t2_tomon_grant set holat = 'bekor' where aloqa_id = $1 and obyekt_id = $2`, [AZ, O1]);
teng([await yozish(k1, K), await saqla(k1, K, O1, 'zakazchik', 'Egasi yozdi'), (await kim(O1, 'zakazchik')).manba], [true, 'kiritilgan', 'kiritilgan'], 'obyekt buyurtmachidan olingach egasi almashtira oladi');
await q(`update t2_tomon_grant set holat = 'faol' where aloqa_id = $1`, [AZ]); await saqla(z1, Z, O1, 'zakazchik', 'Haqiqiy 2');
await q(`update t2_tomon_aloqa set holat = 'yopilgan' where id = $1`, [AZ]);
teng([await saqla(k1, K, O1, 'zakazchik', null), await kim(O1, 'zakazchik')], ['ochirildi', null], 'aloqa yopilgach egasi uni o‘chira oladi');
await q(`update t2_tomon_aloqa set holat = 'faol' where id = $1`, [AZ]);
await q(`insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, loyiha_id, berdi_actor_id) values ($1, $2, $3, 'obyekt_holat', array['korish'], $4, $5)`, [AZ, K, Z, L, k1]);
const lYoz = await saqla(z1, Z, O1, 'zakazchik', 'Loyiha imzochisi', 'loyiha'); const lEga = await saqla(k1, K, O1, 'zakazchik', 'Egasi', 'loyiha');
await q(`update t2_tomon_aloqa set holat = 'yopilgan' where id = $1`, [AZ]);
teng([lYoz, lEga, await saqla(k1, K, O1, 'zakazchik', 'Egasi', 'loyiha')], ['ozi', 'NOT_YOUR_SIDE', 'kiritilgan'], 'butun loyiha darajasida ham qoida shu');
await q(`update t2_tomon_aloqa set holat = 'faol' where id = $1`, [AZ]);

// ── 2. To'lov xabari ──
const xabar = (u, s = 1000) => call('t2_zakazchik_tolov_yoz_v1', u, Z, O1, null, s, '2026-12-20', null, null, U()), qaror = (u, id, x, izoh = null) => call('t2_tomon_tolov_qaror_v1', u, K, id, x, izoh);
const x1 = await xabar(ikki), x2 = await xabar(z1), x3 = await xabar(z1); assert.equal(x1.ok && x2.ok && x3.ok, true, JSON.stringify([x1, x2, x3]));
const r1 = await qaror(ikki, x1.id, 'tasdiq'), r2 = await qaror(ikki, x2.id, 'tasdiq');
teng([r1.code, r2.code, r1.kim_tasdiqlaydi, /Ism k1, Ism k2/.test(r1.error), Number(await V('select count(*) from t2_tolov'))], ['OZ_TOLOV_TASDIQ', 'OZ_TOLOV_TASDIQ', ['Ism k1', 'Ism k2'], true, 0], 'ikki tomonda a’zo odam tasdiqlamaydi (hamkasbi yozganini ham), to‘lov yaratilmaydi, kim tasdiqlashi aytiladi');
teng([(await qaror(k2, x1.id, 'tasdiq')).holat, Number(await V('select count(*) from t2_tolov')), (await qaror(ikki, x3.id, 'rad', 'Pul kelmagan')).holat], ['tasdiqlangan', 1, 'rad'], 'boshqa rahbar tasdiqlaydi; rad etish esa o‘ziga ham ochiq');
await q(`update t2_azolik set holat = 'chiqarilgan' where foydalanuvchi_id = $1 and kompaniya_id = $2`, [ikki, Z]).catch(() => q(`delete from t2_azolik where foydalanuvchi_id = $1 and kompaniya_id = $2`, [ikki, Z]));
teng((await qaror(ikki, x2.id, 'tasdiq')).holat, 'tasdiqlangan', 'to‘lovchidan ketgan odam tasdiqlay oladi');

// ── 3. Kunlik chek ──
const op = U(); const mur = (i, o = U(), a = AT, u = t1, k = T) => call('t2_tomon_murojaat_yarat_v1', u, k, a, 'remark', `Remark ${i}`, null, 'oddiy', null, O1, null, o);
for (let i = 1; i <= 99; i++) assert.equal((await mur(i)).ok, true); const yuz = await mur(100, op), ortiq = await mur(101);
teng([yuz.ok, ortiq.code, ortiq.chek, (await mur(100, op)).qayta, Number(await V('select count(*) from t2_tomon_murojaat where aloqa_id = $1', [AT]))], [true, 'KUNLIK_CHEK', 100, true, 100], '100 tadan keyin murojaat yozilmaydi, takror so‘rov esa xato bermaydi');
teng([(await mur(1, U(), AT, k1, K)).ok, (await mur(1, U(), AZ, z1, Z)).ok], [true, true], 'chek faqat shu tomonning shu aloqasiga: qarshi tomon va boshqa hamkor yozaveradi');
await q(`update t2_tomon_murojaat set yaratildi = now() - interval '1 day' where aloqa_id = $1`, [AT]); teng((await mur(102)).ok, true, 'ertasi kuni yana yoziladi');
let tn = 3; while ((await xabar(z1, 10)).ok) tn++; teng([tn, (await xabar(z1, 10)).code], [30, 'KUNLIK_CHEK'], 'to‘lov xabari bir kunda 30 ta (rad etilgani ham sanaladi)');

console.log(`HAMMASI O'TDI: ${n}`);
