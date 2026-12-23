// 20270220100000_t2_darvoza_v1 — pglite qabul testi (prodga TEGMAYDI; sintetik qatorlar faqat shu bir martalik bazada).
// Rol, ruxsat, a'zolik va obyekt doirasi funksiyalari HAQIQIY migratsiyalardan (oldingi ta'rif) yuklanadi; asosiy jadvallar stub.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/darvoza-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID as U } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MIG_DIR, songiTarif, faylIboralari, iboralar } from './lib/migratsiya-yuklash.mjs';
import { auditFkSql } from './lib/audit-fk.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const M = '20270220100000_t2_darvoza_v1';
const fayl = (s) => readFileSync(MIG_DIR + M + s, 'utf8');
const q = async (t, p = []) => (await db.query(t, p)).rows;
const rpc = async (fn, ...a) => (await q(`select public.${fn}(${a.map((_, i) => '$' + (i + 1)).join(',')}) r`, a.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : x))))[0].r;
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text, faol boolean default true, turi text default 'kompaniya');
  create table public.t2_foydalanuvchi(id bigint primary key, login text, ism text, email text, holat text default 'faol');
  create table public.t2_azolik(id bigint primary key, kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text default 'faol', ruxsat_versiya bigint not null default 0);
  create table public.t2_azolik_ruxsat_qoshimcha(azolik_id bigint, ruxsat text, berilgan boolean not null default true);
  create table public.t2_loyiha(id bigint primary key, kompaniya_id bigint, nom text);
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, loyiha_id bigint, holat text default 'faol');
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, raqam text, nom text);
  create table public.t2_shartnoma_bog(id bigserial primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_ish_joyi_taklif (id bigint generated always as identity primary key, kompaniya_id bigint, kod_xesh text, rol text not null, muddat timestamptz, max_soni int, izoh text, yaratdi_actor_id bigint);
  create table public.t2_onboarding_command_log (operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
  create table public.t2_kadr_mustaqil(id bigint primary key, kompaniya_id bigint, ism_sharif text, lavozim text, holat text default 'faol', foydalanuvchi_id bigint);
  create table public.t2_kadr_bog(id bigserial primary key, kadr_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_hr_tabel(kadr_id bigint, oy date, kompaniya_id bigint, kunlar jsonb default '{}', primary key (kadr_id, oy));
  create table public.t2_bildirishnoma_sozlama(foydalanuvchi_id bigint primary key, guruhlar jsonb not null default '{}');
  create table public.t2_outbox(id bigserial primary key, mavzu text, payload jsonb, kompaniyalar bigint[], odamlar bigint[], operation_id uuid);
  create table public.t2_outbox_mavzu_ruxsat(mavzu_naqsh text primary key, ruxsatlar text[] not null, izoh text);
  create function public.t2_outbox_yoz(p_k bigint, a text, b text, c bigint, d jsonb, e bigint, f uuid, g bigint default null, h bigint default null, i bigint[] default '{}', j bigint[] default '{}') returns bigint
    language sql as $$ insert into public.t2_outbox(mavzu, payload, kompaniyalar, odamlar, operation_id) values (a, d, i, j, f) returning id $$;
  ${auditFkSql()}
`);
await db.exec(iboralar('20260915120000_t2_effective_authorization_core_v1.sql').find((s) => /create table if not exists public\.t2_obyekt_foydalanuvchi_ruxsat/.test(s)));
const G = { gacha: M };
const fn = [['t2_permission_catalog_v2', 0], ['t2_role_permissions_v2', 1], ['t2_platforma_superadmin', 1], ['t2_azolik_permissions_v2', 1], ['t2_permission_allowed_v2', 3], ['t2_require_permission_v2', 3],
  ['t2_actor_kompaniya_azo_tekshir', 2], ['_t2_obyekt_doira_ok', 3], ['_t2_kirish_taklif_rol_yaroqli_v1', 2], ['_t2_rol_daraja_v1', 1], ['t2_ish_joyi_taklif_yarat_v1', 8], ['_t2_bildirishnoma_guruhlar_v1', 0]];
for (const [f, a] of fn) await db.exec(songiTarif(f, a, G).sql);
for (const [f, nima] of [['20261124000000_t2_uy_sotuv_v1.sql', 't2_ish_joyi_taklif_yarat_v1'], ['20270208000700_t2_yangi_azo_rollar_v1.sql', 't2_ish_joyi_taklif_yarat_v1']])
  for (const s of faylIboralari(f, (x) => /^do\s/i.test(x) && x.includes(nima))) await db.exec(s);
const ROLLAR = ['boss', 'admin', 'rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'omborchi', 'mexanik', 'kadr', 'taminotchi', 'usta', 'brigadir', 'haydovchi', 'inspektor', 'loyihachi', 'sotuvchi',
  'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert'];
const surat = async () => Object.fromEntries(await Promise.all(ROLLAR.map(async (r) => [r, [...(await q('select public.t2_role_permissions_v2($1) p', [r]))[0].p].sort()])));
const tana = async () => Object.fromEntries(await Promise.all(fn.map(async ([f]) => [f, (await q(`select pg_get_functiondef(oid) d from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [f]))[0].d])));
const OLD = await surat(), OLDT = await tana();
await db.exec(fayl('.sql')); await db.exec(fayl('.sql')); await db.exec(fayl('.acceptance.sql'));
const NEW = await surat();
for (const r of ROLLAR) assert.deepEqual(NEW[r].filter((x) => x !== 'gate.write'), OLD[r], r);
assert.ok(NEW.boss.includes('gate.write') && !NEW.prorab.includes('gate.write'));
ok('migratsiya ikki marta + acceptance; mavjud rollar o\'zgarmadi, gate.write faqat boshqaruvda');
const taklif = async (rol) => (await q(`select public.t2_ish_joyi_taklif_yarat_v1(1, 1, repeat('a', 64), $1, 24, 5, null, gen_random_uuid()) r`, [rol]).catch((e) => [{ r: { code: e.message } }]))[0].r;

// 1-kompaniya: 1 boss, 2 prorab, 3 qorovul, 4 omborchi, 5 ishchi, 6 kuzatuvchi, 7 ikkinchi qorovul, 8 rahbar, 10 usta (hisobi bor). 2-kompaniya: 9 boss.
await db.exec(`
  insert into public.t2_kompaniya values (1, 'A'), (2, 'B');
  insert into public.t2_foydalanuvchi(id, login, ism) select g, 'u' || g, 'Odam ' || g from generate_series(1, 10) g;
  insert into public.t2_azolik(id, kompaniya_id, foydalanuvchi_id, rol) values (1,1,1,'boss'),(2,1,2,'prorab'),(3,1,3,'qorovul'),(4,1,4,'omborchi'),(5,1,5,'ishchi'),(6,1,6,'kuzatuvchi'),(7,1,7,'qorovul'),(8,1,8,'rahbar'),(9,2,9,'boss'),(10,1,10,'usta');
  insert into public.t2_loyiha values (1, 1, 'Loyiha');
  insert into public.t2_obyekt(id, nom, kompaniya_id, loyiha_id) values (10, 'Maktab', 1, 1), (11, 'Bog', 1, 1), (20, 'Begona', 2, null);
  insert into public.t2_shartnoma values (1, 1, '12-SH', 'Shartnoma'); insert into public.t2_shartnoma_bog(shartnoma_id, obyekt_id) values (1, 10);
`);
assert.equal((await taklif('qorovul')).ok, true); assert.equal((await taklif('ishchi')).ok, true); assert.equal((await taklif('boss')).code, 'ROL_NOTOGRI');
ok('qorovul va ishchiga taklif havolasi beriladi');

const holat = (a, d = {}, k = 1) => rpc('t2_dv_holat_v1', k, a, d);
const yoz = (a, d, op = U(), k = 1) => rpc('t2_dv_yoz_v1', k, a, op, { obyekt_id: 10, ...d });
const propusk = (a, d, op = U(), k = 1) => rpc('t2_dv_ruxsat_v1', k, a, op, { obyekt_id: 10, ...d });
assert.deepEqual((await holat(3)).obyektlar, []);
assert.equal((await yoz(3, { tur: 'aylanma' })).code, 'OBYEKT_DOIRA');
ok('biriktirilmagan qorovul hech qaysi obyektni ko\'rmaydi va yoza olmaydi');

const bir = (a, d, k = 1) => rpc('t2_dv_biriktir_v1', k, a, U(), { obyekt_id: 10, ...d });
await assert.rejects(bir(3, { foydalanuvchi_id: 3 }), /PERMISSION_DENIED/); await assert.rejects(bir(4, { foydalanuvchi_id: 3 }), /PERMISSION_DENIED/);
assert.equal((await bir(2, { foydalanuvchi_id: 4 })).code, 'QOROVUL_EMAS'); assert.equal((await bir(1, { obyekt_id: 20, foydalanuvchi_id: 3 })).code, 'OBYEKT_DOIRA');
assert.equal((await bir(2, { foydalanuvchi_id: 3 })).ok, true); assert.equal((await bir(2, { foydalanuvchi_id: 3 })).ok, true);
let h = await holat(3); assert.equal(h.obyekt.nom, 'Maktab'); assert.equal(h.obyekt.shartnoma, '12-SH'); assert.equal(h.obyekt.loyiha, 'Loyiha'); assert.equal(h.sanoq.tabel, null); assert.equal(h.qorovullar, null);
assert.deepEqual(h.huquq, { yoz: true, ruxsat: false, biriktir: false, kor: true });
assert.equal((await holat(3, { obyekt_id: 11 })).code, 'OBYEKT_DOIRA');
// Loyiha domenining ichki yozuvchisi: begona obyekt/odam rad, service_role chaqira olmaydi
await assert.rejects(rpc('_t2_obyekt_xodim_biriktir_v1', 1, 1, 20, 3, true, U()), /OBYEKT_BEGONA/); await assert.rejects(rpc('_t2_obyekt_xodim_biriktir_v1', 1, 1, 10, 9, true, U()), /AZO_EMAS/);
await db.exec('set role service_role'); await assert.rejects(rpc('_t2_obyekt_xodim_biriktir_v1', 1, 1, 10, 7, true, U()), /permission denied/); await db.exec('reset role');
assert.deepEqual(await q('select obyekt_id::int o, foydalanuvchi_id::int f, holat from public.t2_obyekt_foydalanuvchi_ruxsat'), [{ o: 10, f: 3, holat: 'faol' }]);
ok('biriktirish loyiha domeni funksiyasi orqali; begona obyekt/odam rad; service_role to\'g\'ridan-to\'g\'ri chaqira olmaydi');
ok('prorab qorovulni qo\'yadi; qorovul faqat o\'z obyektini ko\'radi (loyiha, shartnoma nomi bilan)');

// Begona kompaniya va obyekt
await assert.rejects(holat(9), /./); await assert.rejects(yoz(9, { tur: 'aylanma' }), /./); assert.equal((await yoz(9, { tur: 'aylanma', obyekt_id: 10 }, U(), 2)).code, 'OBYEKT_DOIRA');
assert.equal((await yoz(1, { tur: 'aylanma', obyekt_id: 20 })).code, 'OBYEKT_DOIRA'); await assert.rejects(holat(6), /PERMISSION_DENIED/); await assert.rejects(yoz(2, { tur: 'aylanma' }), /PERMISSION_DENIED/);
ok('begona kompaniya, begona obyekt va huquqsiz rol rad etiladi (kuzatuvchi ko\'rmaydi, prorab jurnalga yozmaydi)');

// Mashina kirdi-chiqdi, takror va aloqasiz tartib
const op1 = U(); assert.equal((await yoz(3, { tur: 'mashina_kirdi', raqam: '85 a 001-aa' }, op1)).ok, true); assert.equal((await yoz(3, { tur: 'mashina_kirdi', raqam: '85 a 001-aa' }, op1)).takror, true);
assert.equal((await yoz(1, { tur: 'aylanma' }, op1)).code, 'OPERATION_CONFLICT');
assert.equal((await yoz(3, { tur: 'mashina_kirdi' })).code, 'RAQAM_KERAK'); assert.equal((await yoz(3, { tur: 'nimadir' })).code, 'TUR_INVALID');
h = await holat(3); assert.equal(h.ichkarida.length, 1); assert.equal(h.ichkarida[0].raqam, '85A001AA');
assert.equal((await yoz(3, { tur: 'mashina_chiqdi', bog_operation_id: U() })).code, 'BOG_TOPILMADI');
assert.equal((await yoz(3, { tur: 'mehmon_chiqdi', bog_operation_id: op1 })).code, 'BOG_INVALID');
const op2 = U(); assert.equal((await yoz(3, { tur: 'mashina_chiqdi', bog_operation_id: op1 }, op2)).ok, true); assert.equal((await yoz(3, { tur: 'mashina_chiqdi', bog_operation_id: op1 })).code, 'ALLAQACHON_CHIQQAN');
assert.equal((await holat(3)).ichkarida.length, 0);
ok('mashina kirdi/chiqdi: takror yozilmaydi, ikki marta chiqmaydi, raqam bir xil ko\'rinishga keladi');

// Tuzatish — yangi yozuv; jurnal o'zgarmas
assert.equal((await yoz(3, { tur: 'tuzatish', bog_operation_id: op2 })).code, 'SABAB_KERAK');
assert.equal((await yoz(3, { tur: 'tuzatish', bog_operation_id: op2, matn: 'Hali chiqmagan' })).ok, true); assert.equal((await yoz(3, { tur: 'tuzatish', bog_operation_id: op2, matn: 'yana' })).code, 'YOZUV_TUZATILGAN');
h = await holat(3); assert.equal(h.ichkarida.length, 1); assert.equal(h.yozuvlar.find((x) => x.operation_id === op2).tuzatildi, 'Hali chiqmagan'); assert.equal(h.yozuvlar.length, 3);
await assert.rejects(db.exec(`update public.t2_dv_yozuv set raqam = 'X11'`), /DARVOZA_YOZUVI_OZGARMAYDI/); await assert.rejects(db.exec('delete from public.t2_dv_yozuv'), /DARVOZA_YOZUVI_OZGARMAYDI/);
ok('xato yozuv o\'chmaydi: tuzatish bilan bekor bo\'ladi; UPDATE va DELETE taqiqlangan');

// Vaqt
const soat = (s) => new Date(Date.now() + s * 3600e3).toISOString();
assert.equal((await yoz(3, { tur: 'aylanma', vaqt: soat(2) })).code, 'VAQT_KELAJAK'); assert.equal((await yoz(3, { tur: 'aylanma', vaqt: soat(-200) })).code, 'VAQT_ESKI'); assert.equal((await yoz(3, { tur: 'aylanma', vaqt: 'kecha' })).code, 'VAQT_INVALID');
assert.equal((await yoz(3, { tur: 'aylanma', vaqt: soat(-1) })).ok, true);
const kech = (await q(`select vaqt < yaratildi - interval '50 minutes' k from public.t2_dv_yozuv where tur = 'aylanma'`))[0]; assert.equal(kech.k, true);
ok('keyin yuborilgan yozuv o\'z vaqti bilan qoladi, server vaqti alohida; kelajak va juda eski vaqt rad');

// Propusk
assert.equal((await yoz(3, { tur: 'material_chiqdi', matn: 'Armatura' })).code, 'PROPUSK_KERAK');
await assert.rejects(propusk(3, { tur: 'material', matn: 'Armatura' }), /PERMISSION_DENIED/); assert.equal((await propusk(2, { tur: 'material', matn: 'A' })).code, 'MATN_KERAK'); assert.equal((await propusk(2, { tur: 'material', matn: 'Armatura', kun: '2020-01-01' })).code, 'KUN_INVALID');
const p1 = await propusk(4, { tur: 'material', matn: 'Armatura 12 mm, 2 t', ism: 'Haydovchi Ali', raqam: '85 B 2' }); assert.equal(p1.ok, true);
h = await holat(3); assert.equal(h.chiqish.length, 1); assert.equal(h.chiqish[0].bergan, 'Odam 4');
assert.equal((await yoz(3, { tur: 'mashina_kirdi', manba_tur: 'ruxsat', manba_id: p1.id })).code, 'MANBA_TOPILMADI');
assert.equal((await yoz(3, { tur: 'material_chiqdi', manba_tur: 'ruxsat', manba_id: p1.id })).ok, true); assert.equal((await yoz(3, { tur: 'material_chiqdi', manba_tur: 'ruxsat', manba_id: p1.id })).code, 'PROPUSK_ISHLATILGAN');
assert.equal((await propusk(4, { bekor_id: p1.id })).code, 'PROPUSK_ISHLATILGAN'); assert.equal((await holat(3)).chiqish.length, 0);
const p2 = await propusk(2, { tur: 'material', matn: 'Sement 10 qop' }); assert.equal((await propusk(2, { bekor_id: p2.id })).ok, true); assert.equal((await yoz(3, { tur: 'material_chiqdi', manba_tur: 'ruxsat', manba_id: p2.id })).code, 'PROPUSK_BEKOR');
assert.equal((await propusk(9, { bekor_id: p2.id }, U(), 2)).code, 'MANBA_TOPILMADI');
await assert.rejects(db.exec(`update public.t2_dv_ruxsat set matn = 'boshqa'`), /OZGARMAYDI/);
ok('material faqat propusk bilan chiqadi: bir marta, bekor qilingani o\'tmaydi, qorovul o\'ziga propusk yozolmaydi');

const p3 = await propusk(2, { tur: 'mashina', matn: 'Beton M300', raqam: '85C3' }); await propusk(2, { tur: 'mehmon', matn: 'Texnadzor', ism: 'Vali' });
h = await holat(3); assert.equal(h.kutilayotgan.length, 2);
await db.exec('truncate public.t2_outbox'); assert.equal((await yoz(3, { tur: 'mashina_kirdi', manba_tur: 'ruxsat', manba_id: p3.id })).ok, true);
h = await holat(3); assert.equal(h.kutilayotgan.length, 1); assert.equal(h.yozuvlar[0].raqam, '85C3');
let ob = await q('select * from public.t2_outbox'); assert.equal(ob[0].mavzu, 'darvoza.yuk_keldi'); assert.deepEqual(ob[0].odamlar.map(Number).sort(), [2, 4]);
ok('kutilgan mashina bitta bosish bilan kiritiladi: raqami propuskdan keladi, omborchi va prorabga xabar ketadi');

// Xavf va hujjatsiz material
await db.exec('truncate public.t2_outbox'); assert.equal((await yoz(3, { tur: 'material_toxtatildi' })).code, 'MATN_KERAK'); assert.equal((await yoz(3, { tur: 'material_toxtatildi', matn: 'Hujjatsiz kabel' })).ok, true);
const foto = { foto_r2: `dv/u3/${U()}.jpg`, foto_sha256: 'a'.repeat(64) };
assert.equal((await yoz(3, { tur: 'hodisa', matn: 'Devor buzilgan', ...foto, foto_r2: `dv/u4/${U()}.jpg` })).code, 'FOTO_INVALID');
const hod = await yoz(3, { tur: 'hodisa', matn: 'Devor buzilgan', ...foto }); assert.equal(hod.ok, true);
ob = await q('select mavzu, kompaniyalar from public.t2_outbox order by id'); assert.deepEqual(ob.map((x) => x.mavzu), ['darvoza.material_toxtatildi', 'darvoza.hodisa']); assert.deepEqual(ob[0].kompaniyalar.map(Number), [1]);
const f = (a, k = 1) => rpc('t2_dv_foto_v1', k, a, { id: hod.id });
assert.equal((await f(8)).r2_kalit, foto.foto_r2); assert.equal((await f(6)).code, 'TOPILMADI'); assert.equal((await f(7)).code, 'TOPILMADI'); assert.equal((await f(9, 2)).code, 'TOPILMADI');
ok('xavf va hujjatsiz material rahbariyatga xabar bo\'ladi; begona rasm kaliti yozilmaydi va o\'qilmaydi');

// Odam sanog'i va tabel
await db.exec(`insert into public.t2_kadr_mustaqil(id, kompaniya_id, ism_sharif, lavozim, foydalanuvchi_id) values (1, 1, 'Ishchi Bir', 'Betonchi', 5), (2, 1, 'Ishchi Ikki', null, null), (3, 1, 'Usta', 'Usta', 10);
  insert into public.t2_kadr_bog(kadr_id, obyekt_id) values (1, 10), (2, 10), (3, 11);
  insert into public.t2_hr_tabel(kadr_id, oy, kompaniya_id, kunlar) select g, date_trunc('month', (now() at time zone 'Asia/Tashkent')::date)::date, 1, jsonb_build_object(extract(day from (now() at time zone 'Asia/Tashkent')::date)::int::text, case g when 1 then 'K' else 'N' end) from generate_series(1, 2) g`);
assert.equal((await yoz(3, { tur: 'ishchi_sanoq' })).code, 'SONI_KERAK'); assert.equal((await yoz(3, { tur: 'ishchi_sanoq', soni: 3 })).ok, true);
h = await holat(3); assert.equal(h.sanoq.soni, 3); assert.equal(h.sanoq.tabel, 1);
ok('darvoza sanog\'i tabel yonida; tabel yuritilmagan bo\'lsa noma\'lum');

// Ishchi
let i = await rpc('t2_ishchi_men_v1', 1, 5, {}); assert.equal(i.ism, 'Ishchi Bir'); assert.equal(i.obyektlar.length, 1); assert.equal(Object.values(i.tabel)[0], 'K'); assert.equal(i.instruktaj, null); assert.deepEqual(i.siz, []);
assert.ok(!/maosh|summa|narx/.test(JSON.stringify(i)));
await assert.rejects(rpc('t2_ishchi_men_v1', 1, 6, {}), /PERMISSION_DENIED/); assert.equal((await rpc('t2_ishchi_men_v1', 1, 3, {})).code, 'KADR_BOGLANMAGAN');
assert.equal((await yoz(5, { tur: 'hodisa', matn: 'Havoza qimirlayapti' })).ok, true);
await assert.rejects(yoz(5, { tur: 'aylanma' }), /PERMISSION_DENIED/); await assert.rejects(yoz(5, { tur: 'hodisa', matn: 'boshqa obyekt', obyekt_id: 11 }), /PERMISSION_DENIED/); await assert.rejects(holat(5), /PERMISSION_DENIED/);
assert.equal((await yoz(10, { tur: 'hodisa', matn: 'Sim ochiq', obyekt_id: 11 })).ok, true);
ok('ishchi faqat o\'zini ko\'radi, o\'z obyekti bo\'yicha xavf haqida xabar beradi, jurnalni ko\'rmaydi');

// HSE jadvallari bor holat (haqiqiy ustunlar)
await db.exec(`create table public.t2_hse_sozlama(kompaniya_id bigint, takroriy_davr_oy integer); create table public.t2_hr_hse_instruktaj(id bigserial, kompaniya_id bigint, kadr_id bigint, tur text, sana date, bekor timestamptz);
  create table public.t2_hse_siz(id bigserial, kompaniya_id bigint, kadr_id bigint, kod text, nom text, berildi date, keyingi date, bekor timestamptz); create table public.t2_hse_guvohnoma(id bigserial, kompaniya_id bigint, kadr_id bigint, tur text, amal_gacha date, bekor timestamptz);
  insert into public.t2_hr_hse_instruktaj(kompaniya_id, kadr_id, tur, sana) values (1, 1, 'birlamchi', '2026-06-01'), (1, 2, 'birlamchi', '2026-12-01');
  insert into public.t2_hse_siz(kompaniya_id, kadr_id, kod, berildi, keyingi) values (1, 1, 'kaska', '2024-01-01', '2026-01-01'), (1, 1, 'kaska', '2026-01-02', '2028-01-02'), (1, 2, 'plash', '2026-01-01', null)`);
i = await rpc('t2_ishchi_men_v1', 1, 5, {}); assert.equal(i.instruktaj.keyingi, null); assert.equal(i.siz.length, 1); assert.equal(i.siz[0].keyingi, '2028-01-02');
await db.exec('insert into public.t2_hse_sozlama values (1, 6)'); assert.equal((await rpc('t2_ishchi_men_v1', 1, 5, {})).instruktaj.keyingi, '2026-12-01');
ok('instruktaj muddati korxona sozlamasidan; sozlama yo\'q bo\'lsa noma\'lum; almashgan SIZ ning oxirgisi');

// Logistika, buyurtma va ko'chirish: o'qiladi, o'zgarmaydi
await db.exec(`
  create table public.t2_yb_yuk(id bigint primary key, kompaniya_id bigint, nom text, a_nom text, a_obyekt_id bigint, b_obyekt_id bigint, holat text, sana_dan date, sana_gacha date);
  create table public.t2_yb_mashina(id bigint primary key, davlat_raqami text); create table public.t2_yb_bron(id bigint primary key, yuk_id bigint, mashina_id bigint, holat text, narx_qqs_siz numeric);
  create table public.t2_buyurtma(id bigint primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, obyekt_id bigint, tur text, holat text, bosqich text, summa_nds_siz numeric);
  create table public.t2_buyurtma_qator(id bigserial primary key, buyurtma_id bigint, qator_no int, nom text, birlik text, miqdor numeric, narx numeric);
  insert into public.t2_yb_yuk values (1, 1, 'Sement', 'Zavod', null, 10, 'yolda', null, '2026-12-23'), (2, 1, 'Boshqa', null, null, 11, 'yolda', null, null), (3, 2, 'Begona', null, null, 20, 'yolda', null, null), (4, 1, 'Elon', null, null, 10, 'elon', null, null);
  insert into public.t2_yb_mashina values (1, '85 A 777 AA'); insert into public.t2_yb_bron values (1, 1, 1, 'yolda', 999111), (2, 2, 1, 'yolda', 1), (3, 3, 1, 'yolda', 1);
  insert into public.t2_buyurtma values (1, 1, 2, 10, 'material', 'tayyor', null, 888222), (2, 1, 2, 10, 'material', 'bekor', null, 1); insert into public.t2_buyurtma_qator(buyurtma_id, qator_no, nom) values (1, 1, 'Pishgan gisht');
`);
for (const s of iboralar('20270218140000_t2_bux_kuchli_v1.sql').filter((x) => /^create table if not exists public\.t2_sklad_kochirish/.test(x))) await db.exec(s);
await db.exec(`insert into public.t2_sklad_kochirish(kompaniya_id, raqam, sana, beruvchi_obyekt_id, qabul_obyekt_id, sabab, sorov, operation_id, yozdi) values (1, 1, current_date, 10, 11, 'kerak', '{}', gen_random_uuid(), 1), (1, 2, current_date, 11, 10, 'kerak', '{}', gen_random_uuid(), 1);
  insert into public.t2_sklad_kochirish_harakat(kochirish_id, qator_no, tomon, obyekt_id, nomi, birligi, miqdor) values (1, 1, 'chiqim', 10, 'Taxta', 'm3', 2.50), (1, 1, 'kirim', 11, 'Taxta', 'm3', 2.50), (2, 1, 'chiqim', 11, 'Mix', 'kg', 5), (2, 1, 'kirim', 10, 'Mix', 'kg', 5)`);
h = await holat(3); const k = (t) => h.kutilayotgan.filter((x) => x.manba_tur === t);
assert.equal(k('yuk').length, 1); assert.equal(k('yuk')[0].raqam, '85A777AA'); assert.equal(k('yuk')[0].yolda, true); assert.equal(k('buyurtma').length, 1); assert.equal(k('buyurtma')[0].nom, 'Pishgan gisht'); assert.equal(k('kochirish')[0].nom, 'Mix');
assert.equal(h.chiqish.find((x) => x.manba_tur === 'kochirish').nom, 'Taxta 2.5 m3'); assert.ok(!/999111|888222/.test(JSON.stringify(h)), 'qorovulga summa chiqmasin');
assert.equal((await yoz(3, { tur: 'mashina_kirdi', manba_tur: 'yuk', manba_id: 2 })).code, 'MANBA_TOPILMADI'); assert.equal((await yoz(3, { tur: 'mashina_kirdi', manba_tur: 'yuk', manba_id: 3 })).code, 'MANBA_TOPILMADI');
assert.equal((await yoz(3, { tur: 'mashina_kirdi', manba_tur: 'yuk', manba_id: 1 })).ok, true); assert.equal((await yoz(3, { tur: 'mashina_kirdi', manba_tur: 'yuk', manba_id: 1 })).code, 'MANBA_KELGAN');
assert.equal((await yoz(3, { tur: 'mashina_kirdi', manba_tur: 'buyurtma', manba_id: 1 })).ok, true); assert.equal((await yoz(3, { tur: 'mashina_kirdi', manba_tur: 'buyurtma', manba_id: 1 })).ok, true);
assert.equal((await yoz(3, { tur: 'material_chiqdi', manba_tur: 'kochirish', manba_id: 2 })).code, 'MANBA_TOPILMADI'); assert.equal((await yoz(3, { tur: 'material_chiqdi', manba_tur: 'kochirish', manba_id: 1 })).ok, true);
h = await holat(3); assert.equal(k('yuk').length, 0); assert.equal(k('buyurtma')[0].keldi_soni, 2); assert.equal((await q('select holat from public.t2_yb_yuk where id = 1'))[0].holat, 'yolda');
ok('reys, buyurtma va ko\'chirish o\'zi keladi; summa ko\'rinmaydi; begona yoki boshqa obyekt yuki rad; reys holati o\'zgarmaydi');

// Rahbar ko'rinishi
h = await holat(8); assert.equal(h.obyektlar.length, 2); assert.equal(h.obyektlar[0].id, 10); assert.equal(h.obyektlar[0].xavf, 3); assert.equal(h.obyektlar[0].qorovul_soni, 1); assert.equal(h.obyektlar[1].oxirgi !== undefined, true);
h = await holat(1, { obyekt_id: 10 }); assert.equal(h.qorovullar.find((x) => x.id === 3).bor, true); assert.equal(h.qorovullar.find((x) => x.id === 7).bor, false);
assert.equal((await bir(2, { foydalanuvchi_id: 3, bor: false })).ok, true); assert.deepEqual((await holat(3)).obyektlar, []);
ok('rahbar hamma darvozani ko\'radi (xavfi bori tepada); olib qo\'yilgan qorovul darrov ko\'rmaydi');

// Rollback
await assert.rejects(db.exec(fayl('.rollback.sql')), /ROLLBACK_BLOCKED/); await db.exec('rollback');
await db.exec(`insert into public.t2_bildirishnoma_sozlama values (1, '{"darvoza":{"push":false},"hse":{"push":false}}'); drop table public.t2_dv_yozuv, public.t2_dv_ruxsat; delete from public.t2_azolik where rol in ('qorovul', 'ishchi'); delete from public.t2_ish_joyi_taklif`);
await db.exec(fayl('.rollback.sql')); assert.deepEqual(await surat(), OLD); assert.deepEqual(await tana(), OLDT);
assert.equal((await q(`select count(*)::int c from pg_proc where proname like '%t2_dv_%' or proname in ('t2_ishchi_men_v1', '_t2_obyekt_xodim_biriktir_v1')`))[0].c, 0);
assert.deepEqual((await q('select guruhlar from public.t2_bildirishnoma_sozlama'))[0].guruhlar, { hse: { push: false } });
ok('rollback: yozuv bo\'lsa to\'xtaydi, bo\'sh bo\'lsa tanalar aynan oldingisiga qaytadi');
console.log(`OK darvoza: ${n} guruh`);
