// Q2-SHARTNOMA-TOLOV-PARAM: t2_shartnoma_tolov_param_v1 kontrakti (pglite, sintetik ma'lumot).
// HAQIQIY: yangi migratsiya to'liq, acceptance, rollback; t2_onboarding_command_log DDL migratsiyadan (nusxa emas); 20270303163000 (takror javobi va ruxsat tuzatishi);
//   ruxsat zanjiri (t2_role_permissions_v2, _catalog_v2, _azolik_permissions_v2, _allowed_v2, _require_v2) va obyekt doirasi funksiyalari.
// FIKSTURA (chegaradagi tashqi tizim): a'zolik (t2_actor_kompaniya_azo_tekshir), audit (t2_audit_yoz — jonli bazada, migratsiyada yo'q: chaqiruvni yozib qo'yadi);
// t2_shartnoma — ishlatiladigan ustunlar + #897 (20270208000500) ustunlari va cheklovlari jonli sxemadagi kabi.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { jadvalDDL, songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const MIG = '../migrations/20270208001300_t2_shartnoma_tolov_param_v1';
const MIG2 = '../migrations/20270303163000_t2_shartnoma_yakuniy_qabul_v1';
const sql = f => readFile(new URL(f, import.meta.url), 'utf8');
const q1 = async (s, p = []) => (await db.query(s, p)).rows[0];
const OP = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const yoz = async (param, { k = 1, a = 7, sh = 10, v = null, manba = 'qolda', tasdiq = false, op = null } = {}) =>
  (await q1('select public.t2_shartnoma_tolov_param_v1($1,$2,$3,$4,$5::jsonb,$6,$7,$8::uuid) r', [a, k, sh, v, JSON.stringify(param), manba, tasdiq, op])).r;
const xato = async (p, o, re) => { await db.exec('savepoint x'); await assert.rejects(yoz(p, o), re); await db.exec('rollback to savepoint x'); };
const holat = id => q1('select retention_foiz::text f, retention_baza b, avans_zachet_foiz::text z, kafolat_oy k, versiya v from public.t2_shartnoma where id = $1', [id]);
const auditSoni = async () => Number((await q1('select count(*) n from public.audit_chaqiruv')).n);
const logSoni = async () => Number((await q1('select count(*) n from public.t2_onboarding_command_log')).n);

try {
  await db.exec(`begin;
    create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya (id bigint primary key, nom text);
    create table public.t2_shartnoma (id bigint primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
      raqam text not null, versiya integer not null default 1, yangilandi timestamptz,
      retention_foiz numeric, retention_baza text, kafolat_oy integer, avans_zachet_foiz numeric, yakuniy_qabul_sana date,
      constraint t2_shartnoma_retention_foiz_chk check (retention_foiz is null or (retention_foiz >= 0 and retention_foiz <= 100)),
      constraint t2_shartnoma_retention_baza_chk check (retention_baza is null or retention_baza in ('f3_qqs', 'f2_ustamali')),
      constraint t2_shartnoma_kafolat_oy_chk check (kafolat_oy is null or (kafolat_oy >= 0 and kafolat_oy <= 240)),
      constraint t2_shartnoma_avans_zachet_foiz_chk check (avans_zachet_foiz is null or (avans_zachet_foiz >= 0 and avans_zachet_foiz <= 100)));
    create table public.t2_foydalanuvchi (id bigint primary key, ism text, holat text not null default 'faol');
    alter table public.t2_kompaniya add column faol boolean not null default true;
    create table public.t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, holat text not null default 'faol', rol text);
    create table public.t2_azolik_ruxsat_qoshimcha (azolik_id bigint, ruxsat text, berilgan boolean);
    create table public.t2_obyekt (id bigint primary key, kompaniya_id bigint, nom text, yakuniy_qabul_sana date);
    create table public.t2_obyekt_foydalanuvchi_ruxsat (obyekt_id bigint, foydalanuvchi_id bigint, holat text not null default 'faol');
    create table public.t2_shartnoma_bog (shartnoma_id bigint, obyekt_id bigint, holat text); create table public.t2_shartnoma_qoshimcha_bog (shartnoma_id bigint, obyekt_id bigint, holat text);
    alter table public.t2_shartnoma add column holat text not null default 'faol', add column sana date;
    create function public.t2_platforma_superadmin(p_a bigint) returns boolean language sql stable as $f$ select false $f$;
    create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns text language plpgsql as $f$ declare r text;
    begin select rol into r from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and holat = 'faol'; if r is null then raise exception 'AZO_EMAS' using errcode = '42501'; end if; return r; end $f$;
    create table public.audit_chaqiruv (k bigint, amal text, matn text, kim text);
    create function public.t2_audit_yoz(p_k bigint, p_amal text, p_tur text, p_id bigint, p_matn text, p_kim text, p_x text) returns void language sql as $f$
      insert into public.audit_chaqiruv values (p_k, p_amal, p_matn, p_kim) $f$;`);
  await db.exec(jadvalDDL('t2_onboarding_command_log')[0].sql);
  for (const [n, a] of [['t2_permission_catalog_v2', 0], ['t2_role_permissions_v2', 1], ['t2_azolik_permissions_v2', 1], ['t2_permission_allowed_v2', 3], ['t2_require_permission_v2', 3], ['_t2_obyekt_doira_ok', 3], ['_t2_topshiriq_doira', 3]])
    await db.exec(songiTarif(n, a).sql);
  // 7 = 1-kompaniya boss; 8 = usta; 5 = pto; 6 = bugalter; 4 = director; 9 = 3-kompaniya boss; 12 = ikkala kompaniyada boss; boshqasi a'zo emas
  await db.exec(`insert into public.t2_foydalanuvchi select g, 'Kishi ' || g from generate_series(1, 12) g;
    insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (7,1,'boss'),(8,1,'usta'),(5,1,'pto'),(6,1,'bugalter'),(4,1,'director'),(9,3,'boss'),(12,1,'boss'),(12,3,'boss');
    insert into public.t2_kompaniya values (1,'GC'),(3,'Boshqa');
    insert into public.t2_shartnoma (id,kompaniya_id,raqam) values (10,1,'A-10'),(11,1,'A-11'),(30,3,'X-30');`);

  await db.exec((await sql(MIG + '.sql')).replace(/^begin;\s*/m, '').replace(/^commit;\s*$/m, ''));
  const eskiAcc = (await sql(MIG + '.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*$/m, '');
  await db.exec(eskiAcc);

  // 0. 20270303163000 dan OLDIN (nuqson isboti): begona kompaniya a'zosi va umuman a'zo bo'lmagan odam operation_id bilan eski foizlarni olardi
  const tarif = async () => (await q1(`select pg_get_functiondef(p.oid) d from pg_proc p where proname = 't2_shartnoma_tolov_param_v1'`)).d;
  const eskiTarif = await tarif();
  await db.exec('savepoint nuqson');
  await yoz({ retention_foiz: 7.5 }, { op: OP(90) });
  for (const a of [9, 11]) assert.equal((await yoz({ retention_foiz: 1 }, { a, k: 3, sh: 30, op: OP(90) })).ozgarish.retention_foiz.yangi, 7.5);
  await db.exec('rollback to savepoint nuqson');
  await db.exec(await sql(MIG2 + '.sql'));
  for (const x of (await db.query(await sql(MIG2 + '.acceptance.sql'))).rows) assert.equal(x.ok, true, x.tekshiruv);
  await db.exec(eskiAcc);                                                                          // imzo, huquqlar va so'rov shakli tekshiruvi o'sha
  assert.notEqual(await tarif(), eskiTarif);

  // 1. Boshlang'ich holat: hammasi NULL
  assert.deepEqual(await holat(10), { f: null, b: null, z: null, k: null, v: 1 });

  // 2. Yozish (qolda) + audit + versiya
  let r = await yoz({ retention_foiz: 5, retention_baza: 'f3_qqs', avans_zachet_foiz: 30, kafolat_oy: 12 }, { op: OP(1) });
  assert.equal(r.ok, true); assert.equal(r.versiya, 2); assert.equal(r.manba, 'qolda');
  assert.deepEqual(await holat(10), { f: '5', b: 'f3_qqs', z: '30', k: 12, v: 2 });
  assert.equal(await auditSoni(), 1);
  const aud = await q1('select * from public.audit_chaqiruv');
  assert.match(aud.matn, /manba=qolda/); assert.equal(aud.kim, 'actor:7');

  // 3. Idempotentlik: bir xil operation_id -> avvalgi natija, ikkinchi yozuv/audit/versiya yo'q (hatto boshqa qiymat bilan ham)
  const r2 = await yoz({ retention_foiz: 99 }, { op: OP(1) });
  assert.deepEqual(r2, r);
  assert.deepEqual(await holat(10), { f: '5', b: 'f3_qqs', z: '30', k: 12, v: 2 });
  assert.equal(await auditSoni(), 1); assert.equal(await logSoni(), 1);
  assert.equal((await yoz({ retention_foiz: 7 })).code, 'OPERATION_ID_REQUIRED'); // qolda: operation_id majburiy

  // 4. Qisman yangilash: yo'q kalit o'zgarmaydi
  r = await yoz({ retention_foiz: 10 }, { op: OP(2) });
  assert.equal(r.versiya, 3);
  assert.deepEqual(await holat(10), { f: '10', b: 'f3_qqs', z: '30', k: 12, v: 3 });

  // 5. NULL saqlanadi va 0 ga aylanmaydi: kalit null -> NULL; 0 -> 0 (ushlanmaydi, noma'lum emas)
  r = await yoz({ retention_baza: null, kafolat_oy: null }, { op: OP(3) });
  assert.deepEqual(await holat(10), { f: '10', b: null, z: '30', k: null, v: 4 });
  r = await yoz({ retention_foiz: 0 }, { op: OP(4) });
  assert.deepEqual(await holat(10), { f: '0', b: null, z: '30', k: null, v: 5 });
  r = await yoz({ retention_foiz: null, avans_zachet_foiz: null }, { op: OP(5) });
  assert.deepEqual(await holat(10), { f: null, b: null, z: null, k: null, v: 6 });
  // yangi shartnoma: parametr yozilmaguncha NULL
  assert.deepEqual(await holat(11), { f: null, b: null, z: null, k: null, v: 1 });

  // 6. O'zgarish yo'q: versiya oshmaydi, audit yo'q, lekin command_log yoziladi (takror xavfsiz)
  const a0 = await auditSoni();
  r = await yoz({ retention_foiz: null }, { op: OP(6) });
  assert.equal(r.ozgarish_yoq, true); assert.equal(r.versiya, 6); assert.equal(await auditSoni(), a0);

  // 7. Validatsiya (yozuv o'zgarmaydi, command_log yo'q)
  const L0 = await logSoni();
  for (const [p, code] of [
    [{ retention_foiz: -0.1 }, 'FOIZ_0_100'], [{ retention_foiz: 100.5 }, 'FOIZ_0_100'], [{ avans_zachet_foiz: 101 }, 'FOIZ_0_100'],
    [{ retention_foiz: '5' }, 'FOIZ_INVALID'], [{ avans_zachet_foiz: true }, 'FOIZ_INVALID'], [{ retention_foiz: '' }, 'FOIZ_INVALID'],
    [{ kafolat_oy: 241 }, 'KAFOLAT_OY_0_240'], [{ kafolat_oy: -1 }, 'KAFOLAT_OY_0_240'], [{ kafolat_oy: 12.5 }, 'KAFOLAT_OY_0_240'], [{ kafolat_oy: '12' }, 'KAFOLAT_OY_INVALID'],
    [{ retention_baza: 'f2_ustamasiz' }, 'BAZA_INVALID'], [{ retention_baza: 5 }, 'BAZA_INVALID'], [{ retention_baza: '' }, 'BAZA_INVALID'],
    [{ yakuniy_qabul_sana: '2030-01-01' }, 'PARAM_NOMA_LUM_KALIT'], [{ narx: 1 }, 'PARAM_NOMA_LUM_KALIT'],
    [{}, 'PARAM_BOSH'],
  ]) {
    const x = await yoz(p, { op: OP(50) });
    assert.equal(x.ok, false, JSON.stringify(p)); assert.equal(x.code, code, JSON.stringify(p));
  }
  assert.equal((await yoz([1], { op: OP(50) })).code, 'PARAM_BOSH');
  assert.equal((await yoz({ retention_foiz: 1 }, { op: OP(50), manba: 'boshqa' })).code, 'MANBA_INVALID');
  // chegara qiymatlar qabul qilinadi
  r = await yoz({ retention_foiz: 100, avans_zachet_foiz: 0, kafolat_oy: 240, retention_baza: 'f2_ustamali' }, { op: OP(7) });
  assert.equal(r.ok, true);
  assert.deepEqual(await holat(10), { f: '100', b: 'f2_ustamali', z: '0', k: 240, v: 7 });
  assert.equal(await logSoni(), L0 + 1);
  r = await yoz({ retention_foiz: 2.5 }, { op: OP(8) });
  assert.equal((await holat(10)).f, '2.5');

  // 8. kutilgan_versiya
  r = await yoz({ retention_foiz: 3 }, { op: OP(9), v: 1 });
  assert.equal(r.code, 'STALE_VERSION'); assert.equal((await holat(10)).f, '2.5');
  r = await yoz({ retention_foiz: 3 }, { op: OP(10), v: (await holat(10)).v });
  assert.equal(r.ok, true); assert.equal((await holat(10)).f, '3');

  // 9. AI taklifi: tasdiqsiz YOZILMAYDI (na ustun, na audit, na command_log); ozgarish ko'rsatiladi
  const before = await holat(10); const a1 = await auditSoni(); const L1 = await logSoni();
  r = await yoz({ retention_foiz: 7, kafolat_oy: 24 }, { manba: 'ai_taklif', tasdiq: false });
  assert.equal(r.ok, true); assert.equal(r.yozilmadi, true); assert.equal(r.code, 'AI_TAKLIF_TASDIQ_KERAK');
  assert.deepEqual(r.ozgarish, { retention_foiz: { eski: 3, yangi: 7 }, kafolat_oy: { eski: 240, yangi: 24 } });
  assert.deepEqual(await holat(10), before); assert.equal(await auditSoni(), a1); assert.equal(await logSoni(), L1);
  // operation_id berilsa ham tasdiqsiz yozilmaydi
  r = await yoz({ retention_foiz: 7 }, { manba: 'ai_taklif', tasdiq: false, op: OP(11) });
  assert.equal(r.yozilmadi, true); assert.equal(await logSoni(), L1);
  // AI taklifi yaroqsiz qiymat bilan — tasdiqsiz ham tekshiriladi
  assert.equal((await yoz({ retention_foiz: 150 }, { manba: 'ai_taklif' })).code, 'FOIZ_0_100');
  // Tasdiqlangach yoziladi; operation_id majburiy; audit da manba=ai_taklif
  assert.equal((await yoz({ retention_foiz: 7 }, { manba: 'ai_taklif', tasdiq: true })).code, 'OPERATION_ID_REQUIRED');
  r = await yoz({ retention_foiz: 7, kafolat_oy: 24 }, { manba: 'ai_taklif', tasdiq: true, op: OP(12) });
  assert.equal(r.ok, true); assert.equal(r.manba, 'ai_taklif');
  assert.equal((await holat(10)).f, '7'); assert.equal((await holat(10)).k, 24);
  assert.match((await q1('select matn from public.audit_chaqiruv order by ctid desc limit 1')).matn, /manba=ai_taklif tasdiq=true/);
  assert.deepEqual(await yoz({ retention_foiz: 1 }, { manba: 'ai_taklif', tasdiq: true, op: OP(12) }), r); // idempotent

  // 10. Tenant / rol izolyatsiyasi
  await xato({ retention_foiz: 1 }, { k: 3, a: 7, sh: 30, op: OP(20) }, /AZO_EMAS/);        // actor boshqa kompaniya a'zosi emas
  await xato({ retention_foiz: 1 }, { k: 1, a: 9, sh: 10, op: OP(21) }, /AZO_EMAS/);
  r = await yoz({ retention_foiz: 1 }, { k: 1, a: 7, sh: 30, op: OP(22) });                                    // 3-kompaniya shartnomasi 1-kompaniya orqali
  assert.equal(r.code, 'SHARTNOMA_NOT_FOUND');
  r = await yoz({ retention_foiz: 1 }, { k: 3, a: 9, sh: 10, op: OP(23) });                                    // 1-kompaniya shartnomasi 3-kompaniya orqali
  assert.equal(r.code, 'SHARTNOMA_NOT_FOUND');
  assert.equal((await holat(30)).f, null);
  // Ruxsat - financial.write: usta, pto (avval yozardi) va director (v2 da umuman ruxsati yo'q) yozmaydi, AI taklifini ham tekshira olmaydi; buxgalter yozadi
  for (const a of [8, 5, 4]) { await xato({ retention_foiz: 1 }, { a, op: OP(24) }, /PERMISSION_DENIED/); await xato({ retention_foiz: 1 }, { a, manba: 'ai_taklif' }, /PERMISSION_DENIED/); }
  assert.equal((await holat(10)).f, '7');
  // boshqa kompaniya o'z shartnomasiga yozadi
  assert.equal((await yoz({ retention_foiz: 4 }, { k: 3, a: 9, sh: 30, op: OP(25) })).ok, true);
  assert.equal((await holat(30)).f, '4');

  // 10a. Takror javobi: begona va a'zo bo'lmagan odam operation_id ni bilsa ham foizlarni olmaydi; boshqa odam, shartnoma, kompaniya yoki buyruq - OPERATION_ID_BAND
  assert.equal((await yoz({ retention_foiz: 6.25 }, { a: 6, op: OP(40) })).ozgarish.retention_foiz.yangi, 6.25);
  assert.equal((await yoz({ retention_foiz: 1 }, { a: 6, op: OP(40) })).ozgarish.retention_foiz.yangi, 6.25);         // o'zi - avvalgi natija
  await xato({ retention_foiz: 1 }, { a: 9, k: 1, op: OP(40) }, /AZO_EMAS/); await xato({ retention_foiz: 1 }, { a: 11, k: 3, sh: 30, op: OP(40) }, /AZO_EMAS/);
  await xato({ retention_foiz: 1 }, { a: 8, op: OP(40) }, /PERMISSION_DENIED/);
  const band = { ok: false, code: 'OPERATION_ID_BAND' };
  for (const o of [{ a: 9, k: 3, sh: 30 }, { a: 7 }, { a: 6, sh: 11 }]) assert.deepEqual(await yoz({ retention_foiz: 1 }, { ...o, op: OP(40) }), band);
  await yoz({ retention_foiz: 6.5 }, { a: 12, op: OP(41) });
  assert.deepEqual(await yoz({ retention_foiz: 1 }, { a: 12, k: 3, sh: 10, op: OP(41) }), band);   // o'sha odam, shartnoma so'ralgan kompaniyaniki emas
  await db.query(`insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values ($1, 7, 'boshqa_v1', '{"ok": true, "id": "matn-id", "maxfiy": 1}'), ($2, 7, 'shartnoma_tolov_param_v1', '{"ok": true, "ozgarish": {}}'), ($3, 7, 'shartnoma_karta_v1', '{"ok": true, "id": 10, "maxfiy": 1}')`, [OP(42), OP(43), OP(44)]);
  for (const n of [42, 43, 44]) assert.deepEqual(await yoz({ retention_foiz: 1 }, { op: OP(n) }), band);                  // boshqa buyruq (44 - shartnomasi ham o'sha); shartnomasi noma'lum eski yozuv
  assert.equal((await holat(10)).f, '6.5');

  // 10b. 20270303163000 rollback: funksiya eski ta'rifiga AYNAN qaytadi
  await db.exec(await sql(MIG2 + '.rollback.sql')); assert.equal(await tarif(), eskiTarif); await db.exec(eskiAcc);

  // 11. Rollback (HAQIQIY fayl): funksiya yo'qoladi, ustun qiymatlari qoladi
  await db.exec((await sql(MIG + '.rollback.sql')).replace(/^begin;\s*/m, '').replace(/^commit;\s*$/m, ''));
  assert.equal((await q1(`select count(*) n from pg_proc where proname = 't2_shartnoma_tolov_param_v1'`)).n, 0);
  assert.equal((await holat(10)).f, '6.5');
  await db.exec((await sql(MIG + '.sql')).replace(/^begin;\s*/m, '').replace(/^commit;\s*$/m, '')); // qayta qo'llash mumkin
  assert.equal((await yoz({ retention_foiz: 8 }, { op: OP(30) })).ok, true);

  // 12. Migratsiya shakli
  const m = await sql(MIG + '.sql');
  assert.match(m, /QO'LLANMAYDI/); assert.match(m, /begin;\s*\nset local lock_timeout = '3s';/); assert.match(m.trimEnd(), /commit;$/);
  console.log('shartnoma-tolov-param-pglite: OK');
} catch (e) { console.error(e); process.exit(1); } finally { await db.close?.(); }
