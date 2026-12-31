// 20270303210000_t2_idora_rollar_v1 — bosh_muhandis, smetachi, kassir, geodezist (sintetik pglite; prodga TEGMAYDI).
// Rol, ruxsat, taklif, hujjat zanjiri, «Sizdan kutilmoqda» va buxgalteriya eshigi HAQIQIY migratsiyalardan (eng oxirgi oldingi ta'rif) yuklanadi; jadvallar stub.
// Har rol uchun ikki tomon tekshiriladi: nima qila oladi VA nima rad etiladi. Mavjud rollar surati migratsiyadan oldingisiga teng.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/idora-rollar-pglite.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MIG_DIR, songiTarif, faylIboralari, iboralar } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const M = '20270303210000_t2_idora_rollar_v1', G = { gacha: M };
const fayl = (s) => readFileSync(MIG_DIR + M + s, 'utf8');
const q = async (t, p = []) => (await db.query(t, p)).rows;
const v = async (t, p = []) => Object.values((await q(t, p))[0])[0];
const rad = async (fn, re) => { try { await fn(); } catch (e) { assert.match(String(e.message), re); return; } assert.fail('rad etilishi kerak edi: ' + re); };
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text, faol boolean default true, turi text default 'kompaniya');
  create table public.t2_foydalanuvchi(id bigint primary key, login text, holat text default 'faol');
  create table public.t2_azolik(id bigint primary key, kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text default 'faol', ruxsat_versiya bigint not null default 0);
  create table public.t2_azolik_ruxsat_qoshimcha(azolik_id bigint, ruxsat text, berilgan boolean not null default true);
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, loyiha_id bigint, holat text default 'faol');
  create table public.t2_obyekt_foydalanuvchi_ruxsat(id bigserial primary key, obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_ish_joyi_taklif(id bigint generated always as identity primary key, kompaniya_id bigint, kod_xesh text, rol text not null, muddat timestamptz, max_soni int, izoh text, yaratdi_actor_id bigint);
  create table public.t2_kirish_taklif(id bigint generated always as identity primary key, rol text not null);
  create table public.t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
  create function public.t2_audit_yoz(bigint, text, text, bigint, text, text, text) returns void language sql as 'select';
  create function public._t2_tomon_sub_mi(bigint, bigint) returns boolean language sql stable as 'select false';
  create function public._t2_tomon_mijoz_mi(bigint, bigint) returns boolean language sql stable as 'select false';
  -- Navbat hisobi (kim nima qilishi) bu testning mavzusi emas: kelgan taqdim — qabul qiluvchining yakuniy qadami (STUB).
  create function public._t2_tomon_navbat_v1(bigint, k bigint, bigint) returns jsonb language sql stable as $$ select jsonb_build_object('kutilmoqda_kompaniya_id', k, 'amal', 'yakuniy') $$;
  create table public.t2_tomon_vakolat(id bigint, aloqa_id bigint, beruvchi_kompaniya_id bigint, vakil_kompaniya_id bigint, obyekt_id bigint, resurslar text[], holat text);
  create table public.t2_tomon_aloqa(id bigint, holat text);
  create table public.t2_tomon_tolov(id bigint, obyekt_id bigint, hujjat_raqam text, summa numeric, yaratildi timestamptz, sana date, tolovchi_kompaniya_id bigint, oluvchi_kompaniya_id bigint, holat text);
  create table public.t2_yonalish(kalit text primary key); insert into public.t2_yonalish values ('bosh_pudratchi');
  create table public.t2_outbox(id bigint generated always as identity primary key, entity_jadval text, entity_id bigint);
  create table public.t2_bildirishnoma(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, outbox_id bigint, oqildi timestamptz);
  create table public.t2_hujjat_zanjir(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, sarlavha text, holat text, yaratildi timestamptz default now());
  create table public.t2_hujjat_zanjir_qadam(id bigint generated always as identity primary key, zanjir_id bigint, kompaniya_id bigint, holat text, muddat date);
  create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, taqdim_etuvchi_kompaniya_id bigint, qabul_qiluvchi_kompaniya_id bigint, obyekt_id bigint, resurs text, nom text, summa numeric(20,2), holat text, taqdim_vaqti timestamptz default now(), qaror_vaqti timestamptz, yangilandi timestamptz default now());
  create table public.t2_tomon_murojaat(id bigint generated always as identity primary key, beruvchi_kompaniya_id bigint, ijrochi_kompaniya_id bigint, obyekt_id bigint, sarlavha text, muddat date, holat text, yaratildi timestamptz default now());
  create table public.t2_xat(id bigint generated always as identity primary key, kompaniya_id bigint, qabul_kompaniya_id bigint, obyekt_id bigint, mavzu text, javob_muddati date, holat text, yaratildi timestamptz default now());
  create table public.t2_izoh(id bigint generated always as identity primary key, kompaniya_id bigint, egasi_kompaniya_id bigint, aloqa_id bigint, matn text, holat text default 'faol', yaratildi timestamptz default now());
  create table public.t2_topshiriq(id bigint generated always as identity primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, ijrochi_foydalanuvchi_id bigint, obyekt_id bigint, sarlavha text, muddat date, holat text, yaratildi timestamptz default now(), yangilandi timestamptz default now());
`);
const fn = [['t2_permission_catalog_v2', 0], ['t2_role_permissions_v2', 1], ['t2_platforma_superadmin', 1], ['t2_azolik_permissions_v2', 1], ['t2_permission_allowed_v2', 3], ['t2_require_permission_v2', 3],
  ['t2_actor_kompaniya_azo_tekshir', 2], ['_t2_obyekt_doira_ok', 3], ['_t2_kirish_taklif_rol_yaroqli_v1', 2], ['_t2_rol_daraja_v1', 1], ['t2_ish_joyi_taklif_yarat_v1', 8], ['_t2_hujjat_azo', 3], ['_t2_bux_ruxsat', 3], ['_t2_tomon_rol_ok', 2]];
for (const [f, a] of fn) await db.exec(songiTarif(f, a, G).sql);
await db.exec(songiTarif('_t2_tomon_pul_korinadi', 2, G).sql);
// Navbat: 20270219130000 tanasi 20270227100000 da _t2_kutilmoqda_asos deb qayta nomlangan, ustiga o'ram qo'yilgan.
await db.exec(songiTarif('t2_kutilmoqda_v1', 5, { gacha: '20270227100000' }).sql);
await db.exec('alter function public.t2_kutilmoqda_v1(bigint, bigint, integer, integer, bigint) rename to _t2_kutilmoqda_asos');
await db.exec(songiTarif('t2_kutilmoqda_v1', 5, G).sql);
for (const f of ['20261124000000_t2_uy_sotuv_v1.sql', '20270208000700_t2_yangi_azo_rollar_v1.sql', '20270220100000_t2_darvoza_v1.sql'])
  for (const s of faylIboralari(f, (x) => /^do\s/i.test(x) && x.includes('t2_ish_joyi_taklif'))) if (s.includes('t2_ish_joyi_taklif_yarat_v1') || s.includes('t2_ish_joyi_taklif_rol_check')) await db.exec(s);
const BOLIM = '20270208000400_t2_tomon_bolim_v1.sql';
await db.exec(iboralar(BOLIM).find((s) => /^create table if not exists public\.t2_tomon_bolim/.test(s)));
await db.exec(`insert into public.t2_tomon_bolim(yonalish, kalit, nom, nom_ru, rollar) values ('bosh_pudratchi','rahbariyat','Rahbariyat','Rukovodstvo','{boss,rahbar,admin}'),
  ('bosh_pudratchi','pto_smeta','PTO va smeta','PTO','{pto}'),('bosh_pudratchi','uchastka','Uchastka','Uchastok','{prorab,usta,brigadir}'),('bosh_pudratchi','moliya','Moliya','Finansy','{bugalter}')`);

const MAVJUD = ['rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'omborchi', 'mexanik', 'kadr', 'taminotchi', 'usta', 'brigadir', 'haydovchi', 'inspektor', 'loyihachi', 'sotuvchi',
  'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert', 'qorovul', 'ishchi'];
const BOSHQARUV = ['boss', 'admin', 'superadmin'];
const YANGI = ['bosh_muhandis', 'smetachi', 'kassir', 'geodezist'];
const rolRuxsat = async (r) => [...(await v('select public.t2_role_permissions_v2($1)', [r]))].sort();
const surat = async () => {
  const rp = {}, y = {}, d = {};
  for (const r of [...BOSHQARUV, ...MAVJUD, 'nomalum']) {
    rp[r] = await rolRuxsat(r); d[r] = await v('select public._t2_rol_daraja_v1($1)', [r]);
    y[r] = [await v(`select public._t2_kirish_taklif_rol_yaroqli_v1($1,'boshqaruv')`, [r]), await v(`select public._t2_kirish_taklif_rol_yaroqli_v1($1,'dala')`, [r])];
  }
  return { rp, y, d };
};
const TANA = [...fn.map(([f]) => f), '_t2_kutilmoqda_asos', 't2_kutilmoqda_v1'];
const tana = async () => Object.fromEntries(await Promise.all(TANA.map(async (f) => [f, await v(`select pg_get_functiondef(oid) from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [f])])));
const cheklov = async () => q(`select conname, pg_get_constraintdef(oid) d from pg_constraint where conname in ('t2_ish_joyi_taklif_rol_check','t2_tomon_bolim_rollar_check') order by 1`);
const bolim = async () => q('select kalit, rollar from public.t2_tomon_bolim order by kalit');
const OLD = await surat(), OLDT = await tana(), OLDC = await cheklov(), OLDB = await bolim();
for (const r of YANGI) assert.deepEqual(await rolRuxsat(r), [], 'oldin yo\'q: ' + r);

await db.exec(fayl('.sql'));
const T1 = await tana();
await db.exec(fayl('.sql'));
assert.deepEqual(await tana(), T1, 'ikkinchi qo\'llash hech narsani o\'zgartirmaydi');
await db.exec(fayl('.acceptance.sql'));
const NEW = await surat();
for (const r of [...MAVJUD, 'nomalum']) assert.deepEqual([NEW.rp[r], NEW.y[r], NEW.d[r]], [OLD.rp[r], OLD.y[r], OLD.d[r]], 'MAVJUD rol o\'zgardi: ' + r);
for (const r of BOSHQARUV) assert.deepEqual(NEW.rp[r].filter((x) => !x.startsWith('cash.') && x !== 'survey.write'), OLD.rp[r], r);
ok(`ikki marta + acceptance; ${MAVJUD.length} mavjud rol aynan o'zi, boshqaruvga faqat cash.* va survey.write qo'shildi`);

// ───── a'zolar ─────
const K = { boss: 1, rahbar: 2, bugalter: 3, pto: 4, prorab: 5, kadr: 6, bosh_muhandis: 11, smetachi: 12, kassir: 13, geodezist: 14, qorovul: 15 };
await db.exec(`insert into public.t2_kompaniya(id, nom) values (1,'Sinov A'),(2,'Sinov B');
  insert into public.t2_foydalanuvchi(id, login) select x, 'u' || x from generate_series(1, 20) x;
  insert into public.t2_azolik(id, kompaniya_id, foydalanuvchi_id, rol) values ${Object.entries(K).map(([r, i]) => `(${i},1,${i},'${r}')`).join(',')}, (30,2,20,'kassir');
  insert into public.t2_obyekt(id, nom, kompaniya_id) values (101,'Obyekt',1)`);
const bor = (rol, p, k = 1) => v('select public.t2_permission_allowed_v2($1,$2,$3)', [k, K[rol], p]);
const JADVAL = {
  bosh_muhandis: { ha: ['f2.approve', 'quality.decide', 'document.write', 'smeta.read', 'narx.read', 'fakt.read', 'design.read'],
    yoq: ['f2.prepare', 'f2.import', 'f2.cancel', 'f2.correct', 'smeta.write', 'narx.write', 'fakt.write', 'financial.read', 'accounting.read', 'cash.read', 'payroll.read', 'hr.read', 'hr.pii.read', 'company.member.manage', 'control.company.read', 'object.write'] },
  smetachi: { ha: ['smeta.write', 'narx.write', 'smeta.read', 'f2.read', 'fakt.read', 'document.write'],
    yoq: ['fakt.write', 'f2.prepare', 'f2.approve', 'f2.import', 'financial.read', 'accounting.read', 'cash.read', 'payroll.read', 'hr.read', 'object.write', 'procurement.approve', 'company.member.manage'] },
  kassir: { ha: ['cash.read', 'cash.write', 'company.read'],
    yoq: ['financial.read', 'financial.write', 'accounting.read', 'accounting.write', 'accounting.approve', 'payroll.read', 'payroll.write', 'hr.read', 'document.read', 'object.read', 'f2.read', 'smeta.read', 'narx.read', 'company.member.manage'] },
  geodezist: { ha: ['survey.write', 'self.work.read', 'company.read'],
    yoq: ['document.read', 'document.write', 'fakt.read', 'object.read', 'quality.read', 'design.read', 'smeta.read', 'narx.read', 'f2.read', 'fakt.write', 'financial.read', 'cash.read', 'quality.decide', 'design.write', 'hr.read'] },
};
for (const [r, { ha, yoq }] of Object.entries(JADVAL)) {
  for (const p of ha) assert.equal(await bor(r, p), true, `${r} qila olishi kerak: ${p}`);
  for (const p of yoq) { assert.equal(await bor(r, p), false, `${r} ga ORTIQCHA: ${p}`); await rad(() => db.query('select public.t2_require_permission_v2(1,$1,$2)', [K[r], p]), /PERMISSION_DENIED/); }
  assert.equal(await bor(r, 'company.read', 2), false, r + ' boshqa kompaniyada hech kim');
}
ok('har yangi rol: ruxsat va rad ro\'yxati, boshqa kompaniya yopiq');
await db.exec(`insert into public.t2_azolik_ruxsat_qoshimcha values (13,'cash.write',false)`);
assert.equal(await bor('kassir', 'cash.write'), false); await db.exec('delete from public.t2_azolik_ruxsat_qoshimcha');
ok('shaxsiy yopilgan ruxsat rol sukutidan ustun');

const taklif = async (rol) => v(`select public.t2_ish_joyi_taklif_yarat_v1(1, 1, repeat('a', 64), $1, 24, 5, null, gen_random_uuid())`, [rol]);
for (const r of YANGI) {
  assert.equal((await taklif(r)).ok, true, 'havola-taklif ' + r);
  assert.equal(await v(`select public._t2_kirish_taklif_rol_yaroqli_v1($1,'boshqaruv')`, [r]), true);
  assert.equal(await v(`select public._t2_kirish_taklif_rol_yaroqli_v1($1,'dala')`, [r]), false, 'dala huquqi kengaymaydi: ' + r);
}
for (const r of ['boss', 'admin', 'nomalum']) assert.equal((await taklif(r)).code, 'ROL_NOTOGRI');
assert.deepEqual((await bolim()).map((b) => [b.kalit, b.rollar.at(-1)]), [['moliya', 'kassir'], ['pto_smeta', 'smetachi'], ['rahbariyat', 'bosh_muhandis'], ['uchastka', 'geodezist']]);
ok('taklif, telefon-taklif va bo\'lim katalogi');

// ───── hujjat zanjiri: qaror ─────
const azo = (r, amal) => v('select public._t2_hujjat_azo($1,1,$2)', [K[r], amal]);
for (const r of ['boss', 'rahbar', 'pto', 'bosh_muhandis']) assert.equal(await azo(r, 'qaror'), r);
for (const r of ['smetachi', 'kassir', 'geodezist', 'bugalter', 'prorab']) await rad(() => azo(r, 'qaror'), /HUJJAT_ROL_YETARLI_EMAS/);
const tomon = (r, a) => v('select public._t2_tomon_rol_ok($1,$2)', [r, a]);
for (const a of ['taqdim', 'murojaat', 'izoh']) assert.equal(await tomon('bosh_muhandis', a), true);
for (const a of ['qaror', 'boshqarish']) assert.equal(await tomon('bosh_muhandis', a), false, 'bosh muhandis tomon ' + a + ' olmaydi (PTO bilan bir xil)');
for (const r of ['kassir', 'smetachi', 'geodezist']) for (const a of ['taqdim', 'qaror', 'murojaat', 'boshqarish']) assert.equal(await tomon(r, a), false, r + ' ' + a);
assert.equal(await tomon('kassir', 'izoh'), false);
ok('hujjat qarori: bosh muhandis chiqaradi; smetachi, kassir, geodezist yo\'q; eski ro\'yxat saqlangan');

// ───── buxgalteriya eshigi ─────
const eshik = (r, p) => v('select public._t2_bux_ruxsat(1,$1,$2)', [K[r], p]);
for (const p of ['cash.read', 'cash.write']) { assert.equal(await eshik('kassir', p), 'kassir'); for (const r of ['bugalter', 'boss']) assert.equal(await eshik(r, p), r); }
assert.equal(await eshik('rahbar', 'cash.read'), 'rahbar', 'rahbar accounting.read bilan ko\'radi');
await rad(() => eshik('rahbar', 'cash.write'), /PERMISSION_DENIED/);
for (const p of ['accounting.read', 'accounting.write', 'accounting.approve', 'financial.read', 'payroll.read']) await rad(() => eshik('kassir', p), /PERMISSION_DENIED/);
for (const r of ['bosh_muhandis', 'smetachi', 'geodezist', 'prorab', 'kadr', 'pto']) for (const p of ['cash.read', 'cash.write', 'accounting.read']) await rad(() => eshik(r, p), /PERMISSION_DENIED/);
await rad(() => v('select public._t2_bux_ruxsat(1,20,$1)', ['cash.read']), /faol a.zosi emas/);
ok('buxgalteriya eshigi: kassir faqat cash.*; buxgalter avvalgidek; begona kompaniya kassiri kirmaydi');

// ───── «Sizdan kutilmoqda» ─────
await db.exec(`insert into public.t2_hujjat_zanjir(kompaniya_id, sarlavha, holat) values (2,'Zanjir','jarayonda');
  insert into public.t2_hujjat_zanjir_qadam(zanjir_id, kompaniya_id, holat) values (1,1,'navbat');
  insert into public.t2_tomon_taqdim(taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, nom, summa, holat) values (2,1,'hujjat','F-2 taqdim',412000000,'yuborilgan');
  insert into public.t2_topshiriq(kompaniya_id, ijrochi_kompaniya_id, sarlavha, muddat, holat) select 1,1,'Umumiy ' || x, '2026-01-01','berildi' from generate_series(1,120) x;
  insert into public.t2_topshiriq(kompaniya_id, ijrochi_kompaniya_id, ijrochi_foydalanuvchi_id, sarlavha, muddat, holat) values (1,1,13,'Kassa sanog''i','2027-01-01','berildi'),(1,1,4,'PTO ishi',null,'berildi')`);
const navbat = (r, l = 50, o = 0) => v('select public.t2_kutilmoqda_v1(1,$1,$2,$3,null)', [K[r], l, o]);
const kas = await navbat('kassir');
assert.deepEqual([kas.jami, kas.qatorlar.map((x) => x.sarlavha)], [1, ['Kassa sanog\'i']]);
assert.ok(!JSON.stringify(kas).includes('412000000'), 'kassirga F-2 summasi ketmaydi');
assert.deepEqual((await navbat('kassir', 50, 1)).qatorlar, []);
const hamma = async (r) => ({ qatorlar: [...(await navbat(r, 100, 0)).qatorlar, ...(await navbat(r, 100, 100)).qatorlar] });
const bm = await hamma('bosh_muhandis'), pt = await hamma('pto');
const amal = (d, j) => d.qatorlar.find((x) => x.manba_jadval === j)?.amallar;
for (const j of ['t2_hujjat_zanjir', 't2_tomon_taqdim']) { assert.ok(amal(bm, j).includes('tasdiqlash'), 'bosh muhandis qaror tugmasi ' + j); assert.deepEqual(amal(bm, j), amal(pt, j)); }
assert.ok(!amal(await hamma('smetachi'), 't2_hujjat_zanjir').includes('tasdiqlash'), 'smetachida qaror tugmasi yo\'q');
ok('navbat: kassir faqat o\'z topshirig\'ini (100 tadan ortiq bo\'lsa ham), bosh muhandis PTO bilan bir xil qarorni ko\'radi');

// ───── rollback ─────
await rad(() => db.exec(fayl('.rollback.sql')), /ROLLBACK_BLOCKED: yangi idora rolli/); await db.exec('rollback').catch(() => {});
await db.exec(`delete from public.t2_azolik where rol in ('bosh_muhandis','smetachi','kassir','geodezist')`);
await rad(() => db.exec(fayl('.rollback.sql')), /ROLLBACK_BLOCKED.*havola-taklif/); await db.exec('rollback').catch(() => {});
await db.exec(`delete from public.t2_ish_joyi_taklif; insert into public.t2_azolik_ruxsat_qoshimcha values (3,'cash.read',true)`);
await rad(() => db.exec(fayl('.rollback.sql')), /ROLLBACK_BLOCKED.*cash/); await db.exec('rollback').catch(() => {});
await db.exec('delete from public.t2_azolik_ruxsat_qoshimcha');
await db.exec(fayl('.rollback.sql'));
const RT = await tana();
for (const f of TANA) assert.equal(RT[f], OLDT[f], 'rollback tanasi: ' + f);
assert.deepEqual([await surat(), await cheklov(), await bolim()], [OLD, OLDC, OLDB]);
ok('rollback: a\'zo, taklif yoki shaxsiy ruxsat bo\'lsa to\'xtaydi; bo\'lmasa hammasi aynan oldingisi');
console.log(`OK idora-rollar: ${n} guruh`);
