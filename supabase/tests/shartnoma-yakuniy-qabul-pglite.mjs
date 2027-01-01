// TOLOV-R9-YAKUNIY-QABUL: t2_shartnoma_tolov_qabul_yoz_v1 / _holat_v1 kontrakti (pglite, sintetik ma'lumot).
// HAQIQIY: 20270303163000 (migratsiya, acceptance, rollback), 20270208000500 (ustunlar + _t2_akt_hisob_v1 hisobi), t2_onboarding_command_log DDL,
//   20270208001300 (qayta ta'riflanadigan t2_shartnoma_tolov_param_v1), obyekt doirasi (_t2_topshiriq_doira, _t2_obyekt_doira_ok).
// FIKSTURA (chegara): a'zolik, ruxsat, audit, svod/sub royxat (bo'sh), _t2_f2_ustamali (o'qiydigan stub).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { jadvalDDL, faylIboralari, songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const MIG = '../migrations/20270303163000_t2_shartnoma_yakuniy_qabul_v1';
const sql = f => readFile(new URL(f, import.meta.url), 'utf8');
const q1 = async (s, p = []) => (await db.query(s, p)).rows[0];
const OP = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const yoz = async (sana, { ref = 'Акт № 5 от 30.06.2026', sabab = null, k = 1, a = 7, sh = 10, v, op }) =>
  (await q1('select public.t2_shartnoma_tolov_qabul_yoz_v1($1,$2,$3,$4::date,$5,$6,$7,$8::uuid) r', [a, k, sh, sana, ref, sabab, v, op])).r;
const holat = async (sh = 10, k = 1, a = 7) => (await q1('select public.t2_shartnoma_tolov_qabul_holat_v1($1,$2,$3) r', [k, a, sh])).r;
const sh10 = () => q1('select yakuniy_qabul_sana::text s, versiya v from public.t2_shartnoma where id = 10');
const soni = async j => Number((await q1(`select count(*) n from public.${j}`)).n);
const rad = async (f, re) => { await db.exec('savepoint x'); await assert.rejects(f(), re); await db.exec('rollback to savepoint x'); };

try {
  await db.exec(`begin;
    create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya (id bigint primary key, nom text);
    create table public.t2_foydalanuvchi (id bigint primary key, ism text);
    create table public.t2_obyekt (id bigint primary key, kompaniya_id bigint references public.t2_kompaniya(id), nom text);
    create table public.t2_azolik (foydalanuvchi_id bigint, kompaniya_id bigint, holat text not null default 'faol', rol text);
    create table public.t2_obyekt_foydalanuvchi_ruxsat (obyekt_id bigint, foydalanuvchi_id bigint, holat text not null default 'faol');
    create function public.t2_platforma_superadmin(p_a bigint) returns boolean language sql stable as $f$ select false $f$;
    create table public.t2_qator (id bigint primary key);
    create table public.t2_tomon_aloqa (id bigint primary key);
    create table public.t2_tomon_taqdim (id bigint primary key, holat text, qaror_izoh text, taqdim_vaqti timestamptz, qaror_vaqti timestamptz);
    create table public.t2_xarajat (id bigint primary key);
    create table public.t2_shartnoma (id bigint primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
      raqam text not null, nom text, holat text not null default 'faol', turi text, asosiy boolean not null default true, jami_nds_bilan numeric, summa_bez_nds numeric,
      sana date, versiya integer not null default 1, yangilandi timestamptz);
    create table public.t2_shartnoma_ds (id bigint primary key, shartnoma_id bigint, holat text, sana date, jami_nds_bilan numeric);
    create table public.t2_shartnoma_tomon (id bigint primary key, shartnoma_id bigint, nom text, rol text, tartib int);
    create table public.t2_shartnoma_bog (shartnoma_id bigint, obyekt_id bigint, holat text);
    create table public.t2_shartnoma_qoshimcha_bog (shartnoma_id bigint, obyekt_id bigint, holat text);
    create table public.t2_akt (id bigint primary key, obyekt_id bigint not null, kompaniya_id bigint, tur text not null, raqam text,
      oy date not null, sana date, hujjat_jami numeric, holat text not null, shartnoma_id bigint);
    create table public.t2_forma3 (id bigint primary key, kompaniya_id bigint not null, obyekt_id bigint, shartnoma_id bigint, raqam text,
      holat text not null default 'qoralama', manba text not null default 'f2', sotuv_summa numeric, sotuv_sana date, esf_holat text);
    create table public.t2_tolov (id bigint primary key, kompaniya_id bigint not null, shartnoma_id bigint not null references public.t2_shartnoma(id) on delete cascade,
      obyekt_id bigint, sana date not null default current_date, summa numeric not null, tur text not null default 'tolov', holat text not null default 'faol', izoh text);
    create table public.audit (k bigint, amal text, matn text, kim text);
    create function public.t2_audit_yoz(p_k bigint, p_amal text, p_tur text, p_id bigint, p_matn text, p_kim text, p_x text) returns void language sql as $f$
      insert into public.audit values (p_k, p_amal, p_matn, p_kim) $f$;
    -- 7 = 1-kompaniya buxgalteri (yozadi); 8 = a'zo, faqat o'qiydi; 9 = 3-kompaniya; 5 = buxgalter, faqat 100-obyekt; 4 = buxgalter, faqat 102-obyekt
    create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns text language plpgsql as $f$
    begin if (p_k = 1 and p_a in (7, 8, 6, 5, 4)) or (p_k = 3 and p_a = 9) then return 'boss'; end if; raise exception 'AZO_EMAS' using errcode = '42501'; end $f$;
    create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_perm text) returns void language plpgsql as $f$
    begin if p_a = 8 and p_perm <> 'financial.read' then raise exception 'PERMISSION_DENIED: %', p_perm using errcode = '42501'; end if; end $f$;
    create function public._t2_f2_ustamali(p_k bigint, p_sh bigint, p_a bigint[]) returns jsonb language sql stable as $f$ select jsonb_build_object('ustamali', null) $f$;`);
  for (const n of ['t2_sub_topshiriq', 't2_sub_akt', 't2_sub_akt_qator', 't2_onboarding_command_log']) await db.exec(jadvalDDL(n)[0].sql);
  for (const s of faylIboralari('20260912120000_t2_forma3_closeout_v1.sql', s => /^create table if not exists public\.t2_forma3_akt/i.test(s))) await db.exec(s);
  for (const [n, a] of [['_t2_sub_rol_ok', 2], ['_t2_sub_azo', 3], ['t2_sub_akt_royxat_v1', 3], ['t2_qarz_svod_v1', 2]]) await db.exec(songiTarif(n, a, { gacha: '20270208000500' }).sql);
  await db.exec((await sql('../migrations/20270208000500_t2_tolov_zanjir_v1.sql')).replace(/^begin;\s*/m, '').replace(/^commit;\s*$/m, ''));
  await db.exec((await sql('../migrations/20270208001300_t2_shartnoma_tolov_param_v1.sql')).replace(/^begin;\s*/m, '').replace(/^commit;\s*$/m, ''));
  const eskiParam = (await q1(`select pg_get_functiondef(p.oid) d from pg_proc p where proname = 't2_shartnoma_tolov_param_v1'`)).d;
  await rad(async () => db.exec(await sql(MIG + '.sql')), /avval 20261108600000/);                  // obyekt doirasi funksiyasisiz qo'llanmaydi
  for (const n of ['_t2_obyekt_doira_ok', '_t2_topshiriq_doira']) await db.exec(songiTarif(n, 3).sql);
  await db.exec(await sql(MIG + '.sql'));
  const acc = (await db.query(await sql(MIG + '.acceptance.sql'))).rows;
  assert.equal(acc.length, 5); for (const r of acc) assert.equal(r.ok, true, r.tekshiruv);

  await db.exec(`
    insert into public.t2_kompaniya values (1,'GC'),(3,'Boshqa');
    insert into public.t2_foydalanuvchi values (6,'Test kishi 6'),(7,'Test kishi 7'),(9,'Test kishi 9');
    insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) select g, 1, 'bugalter' from generate_series(4, 8) g; insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol) values (9, 3, 'boss');
    insert into public.t2_obyekt_foydalanuvchi_ruxsat (obyekt_id, foydalanuvchi_id) values (100, 5), (102, 4);
    insert into public.t2_obyekt (id,kompaniya_id,nom) values (100,1,'O-100'),(101,1,'O-101'),(102,1,'O-102'),(300,3,'X-300');
    insert into public.t2_shartnoma (id,kompaniya_id,raqam,sana,retention_foiz,kafolat_oy) values (10,1,'A-10','2025-03-01',5,12),(11,1,'A-11',null,null,null),(12,1,'A-12',null,null,null),(30,3,'X-30',null,null,null);
    update public.t2_shartnoma set holat = 'bekor' where id = 12;
    insert into public.t2_shartnoma_bog values (10,100,'faol'),(11,101,'faol');
    insert into public.t2_akt values (1000,100,1,'f2','1','2025-06-01','2025-06-30',1000,'tasdiqlangan',10),(1001,100,1,'f2','2','2025-07-01','2025-07-31',500,'tasdiqlangan',10);
    insert into public.t2_forma3 values (2000,1,100,10,'F3-1','tasdiqlangan','sotuv',1120,'2025-06-30',null),(2001,1,100,10,'F3-2','tasdiqlangan','sotuv',560,'2025-07-31',null);
    insert into public.t2_forma3_akt values (2000,1000),(2001,1001);
    insert into public.t2_tolov (id,kompaniya_id,shartnoma_id,summa,tur) values (1,1,10,300,'avans');`);

  // 1. Boshlang'ich: noma'lum (NULL), sababi bilan
  let h = await holat();
  assert.deepEqual([h.sana, h.hujjat_ref, h.kafolat_tugash, h.kafolat_sabab, h.kafolat_tugagan, h.tarix], [null, null, null, 'YAKUNIY_QABUL_SANA_YOQ', null, []]);
  assert.deepEqual((await holat(11)).kafolat_oy, null);

  // 2. Rad etishlar - hech narsa yozilmaydi
  const bugun = (await q1(`select (now() at time zone 'Asia/Tashkent')::date::text b, ((now() at time zone 'Asia/Tashkent')::date + 1)::text e`));
  const kod = async (...x) => (await yoz(...x)).code;
  assert.equal(await kod(bugun.e, { v: 1, op: OP(1) }), 'SANA_KELAJAKDA');
  assert.equal(await kod('2026-06-30', { v: 1, op: OP(1), ref: '  ' }), 'HUJJAT_KERAK');
  assert.equal(await kod('2026-06-30', { v: 1, op: OP(1), ref: 'x'.repeat(301) }), 'MATN_UZUN');
  assert.equal(await kod(null, { v: 1, op: OP(1), sabab: 'xato kiritilgan' }), 'SANA_KERAK');       // bekor qiladigan sana yo'q
  assert.equal(await kod('2026-06-30', { v: null, op: OP(1) }), 'STALE_VERSION');                    // versiyasiz yozilmaydi
  assert.equal(await kod('2026-06-30', { v: 5, op: OP(1) }), 'STALE_VERSION');
  assert.equal(await kod('2026-06-30', { v: 1, op: null }), 'OPERATION_ID_REQUIRED');
  assert.equal(await kod('2026-06-30', { v: 1, op: OP(1), sh: 30 }), 'SHARTNOMA_NOT_FOUND');        // boshqa kompaniya shartnomasi
  assert.equal(await kod('2026-06-30', { v: 1, op: OP(1), sh: 12 }), 'SHARTNOMA_BEKOR');
  await rad(() => yoz('2026-06-30', { v: 1, op: OP(1), a: 8 }), /PERMISSION_DENIED: financial\.write/);
  await rad(() => yoz('2026-06-30', { v: 1, op: OP(1), a: 9 }), /AZO_EMAS/);
  await rad(() => holat(10, 1, 9), /AZO_EMAS/);
  assert.equal((await holat(30)).code, 'SHARTNOMA_NOT_FOUND');
  assert.deepEqual([await soni('audit'), await soni('t2_onboarding_command_log'), await soni('t2_shartnoma_yakuniy_qabul')], [0, 0, 0]);
  assert.deepEqual(await sh10(), { s: null, v: 1 });

  // 3. Ushlanma: sana yo'q -> qaytarish sanasi noma'lum. 5% x 1120 = 56; 5% x 560 = 28; jami 84
  const hisob = async () => (await q1('select public.t2_tolov_zanjir_v1(1,7,null,10) r')).r.yuqori[0].hisob;
  let z = await hisob();
  assert.deepEqual([Number(z.retention_jami), z.qaytarish_sanasi], [84, null]);

  // 4. Birinchi yozuv: sabab shart emas. 2025-01-31 + 12 oy = 2026-01-31
  const r1 = await yoz('2025-01-31', { v: 1, op: OP(2) });
  assert.deepEqual([r1.ok, r1.amal, r1.versiya, r1.sana, r1.kafolat_tugash, r1.ogohlantirish], [true, 'yozildi', 2, '2025-01-31', '2026-01-31', 'SHARTNOMA_SANASIDAN_OLDIN']);
  assert.deepEqual(await sh10(), { s: '2025-01-31', v: 2 });
  z = await hisob();
  assert.equal(z.qaytarish_sanasi, '2026-01-31');                                                   // mavjud hisob shu sanadan yuradi

  // 5. Takror (o'sha operation_id): ikkinchi yozuv yo'q; boshqa odam yoki boshqa shartnoma - birovning natijasi emas
  assert.deepEqual(await yoz('2026-02-02', { v: 2, op: OP(2) }), r1);
  assert.equal(await kod('2026-02-02', { v: 2, op: OP(2), a: 6 }), 'OPERATION_ID_BAND');
  assert.equal(await kod('2026-02-02', { v: 1, op: OP(2), sh: 11 }), 'OPERATION_ID_BAND');
  assert.deepEqual([await soni('audit'), await soni('t2_shartnoma_yakuniy_qabul')], [1, 1]);

  // 6. Tuzatish faqat sabab bilan (sana ham, faqat hujjat asosi ham)
  let x = await yoz('2025-08-31', { v: 2, op: OP(3) });
  assert.deepEqual([x.code, x.joriy_sana], ['SABAB_KERAK', '2025-01-31']);
  assert.equal(await kod('2025-01-31', { v: 2, op: OP(3), ref: 'Акт № 6' }), 'SABAB_KERAK');
  assert.equal((await yoz('2025-01-31', { v: 2, op: OP(4) })).ozgarish_yoq, true);
  assert.deepEqual(await sh10(), { s: '2025-01-31', v: 2 });
  x = await yoz('2025-08-31', { v: 2, op: OP(5), ref: 'Акт № 6 от 31.08.2025', sabab: 'Сана хато эди' });
  assert.deepEqual([x.amal, x.versiya, x.kafolat_tugash, x.ogohlantirish], ['tuzatildi', 3, '2026-08-31', null]);
  h = await holat();
  assert.deepEqual([h.sana, h.hujjat_ref, h.kafolat_tugash, h.kafolat_sabab], ['2025-08-31', 'Акт № 6 от 31.08.2025', '2026-08-31', null]);
  assert.deepEqual(h.tarix.map(t => [t.amal, t.sana, t.oldingi_sana, t.sabab, t.kim]),
    [['tuzatildi', '2025-08-31', '2025-01-31', 'Сана хато эди', 'Test kishi 7'], ['yozildi', '2025-01-31', null, null, 'Test kishi 7']]);
  assert.match((await q1(`select matn from public.audit order by ctid desc limit 1`)).matn, /eski=2025-01-31 yangi=2025-08-31 .*sabab=Сана хато эди/);

  // 7. Kafolat muddati noma'lum bo'lsa tugash sanasi ham noma'lum (0 oy - ongli nol, noma'lum emas); oy oxiri: 31.08 + 6 oy = 28.02
  await db.exec('update public.t2_shartnoma set kafolat_oy = null where id = 10');
  h = await holat(); assert.deepEqual([h.kafolat_tugash, h.kafolat_sabab, h.kafolat_tugagan], [null, 'KAFOLAT_OY_NOMALUM', null]);
  await db.exec('update public.t2_shartnoma set kafolat_oy = 0 where id = 10');
  h = await holat(); assert.deepEqual([h.kafolat_tugash, h.kafolat_tugagan], ['2025-08-31', true]);
  await db.exec('update public.t2_shartnoma set kafolat_oy = 6 where id = 10');
  assert.equal((await holat()).kafolat_tugash, '2026-02-28');
  await db.exec('update public.t2_shartnoma set kafolat_oy = 240 where id = 10');
  assert.equal((await holat()).kafolat_tugagan, false);

  // 8. Bekor qilish - sabab bilan; tarix saqlanadi, sana yana noma'lum
  assert.equal(await kod(null, { v: 3, op: OP(6), ref: null }), 'SABAB_KERAK');
  x = await yoz(null, { v: 3, op: OP(6), ref: null, sabab: 'Акт имзоланмаган' });
  assert.deepEqual([x.amal, x.sana, x.kafolat_tugash, x.versiya], ['bekor', null, null, 4]);
  h = await holat();
  assert.deepEqual([h.sana, h.hujjat_ref, h.tarix.length], [null, null, 3]);
  assert.equal((await hisob()).qaytarish_sanasi, null);

  // 9. Obyekt sanasi faqat ko'rsatiladi; bugungi sana qabul qilinadi
  await db.exec(`update public.t2_obyekt set yakuniy_qabul_sana = '2025-05-05' where id = 101`);
  assert.deepEqual((await holat(11)).obyekt_sanalari, [{ obyekt_id: 101, nom: 'O-101', sana: '2025-05-05' }]);
  assert.equal((await yoz(bugun.b, { v: 1, op: OP(7), sh: 11 })).ok, true);

  // 9a. Obyekt doirasi. 13-shartnoma: 100 (asosiy bog') + 102 (qo'shimcha bog'); 14 - obyektsiz. 5 ga faqat 100, 4 ga faqat 102 ochiq
  await db.exec(`insert into public.t2_shartnoma (id,kompaniya_id,raqam) values (13,1,'A-13'),(14,1,'A-14'),(15,1,'A-15');
    insert into public.t2_shartnoma_bog values (13,100,'faol'),(13,101,'bekor'),(15,101,'faol'),(15,100,'faol'),(15,300,'faol'); insert into public.t2_shartnoma_qoshimcha_bog values (13,102,'faol');
    update public.t2_obyekt set yakuniy_qabul_sana = '2025-06-06' where id = 100`);
  const a13 = { v: 1, sh: 13 };
  for (const a of [5, 4]) assert.equal(await kod('2026-06-30', { ...a13, op: OP(20), a }), 'DOIRA_YOQ');              // bittasi yopiq - yozilmaydi
  assert.equal(await soni('t2_onboarding_command_log where operation_id = \'' + OP(20) + '\''), 0);
  assert.equal((await yoz('2026-06-30', { ...a13, op: OP(20) })).ok, true);                         // cheklanmagan buxgalter yozadi
  assert.equal(await kod('2026-06-30', { v: 4, sh: 10, op: OP(21), a: 4 }), 'DOIRA_YOQ'); assert.equal((await holat(10, 1, 4)).code, 'DOIRA_YOQ');   // birorta ochiq obyekt yo'q - o'qish ham yo'q
  assert.equal(JSON.stringify(await holat(10, 1, 4)).includes('tarix'), false);
  h = await holat(13, 1, 5); assert.deepEqual([h.sana, h.yopiq_obyekt_soni], ['2026-06-30', 1]);     // kamida bittasi ochiq - o'qiydi
  assert.deepEqual([(await holat(13)).yopiq_obyekt_soni, (await holat(14, 1, 5)).yopiq_obyekt_soni], [0, 0]);
  assert.deepEqual([(await holat(15, 1, 5)).obyekt_sanalari.map(o => o.nom), (await holat(15)).obyekt_sanalari.map(o => o.nom)], [['O-100'], ['O-100', 'O-101']]);   // yopiq obyekt sanasi va nomi chiqmaydi
  assert.equal((await yoz('2026-06-30', { v: 1, sh: 14, op: OP(22), a: 5 })).ok, true);              // obyektsiz shartnoma - avvalgidek
  // Doira toraygach eski operation_id ham javob bermaydi
  assert.equal((await yoz('2026-06-30', { v: 1, sh: 15, op: OP(23), a: 6 })).ok, true);
  await db.exec('insert into public.t2_obyekt_foydalanuvchi_ruxsat (obyekt_id, foydalanuvchi_id) values (102, 6)');
  assert.equal(await kod('2026-06-30', { v: 1, sh: 15, op: OP(23), a: 6 }), 'DOIRA_YOQ');

  // 10. Shlyuz bu ikki o'qishni GET (faqat o'qish tranzaksiyasi) bilan chaqiradi - yozuvchi ibora bo'lmasligi shart
  await db.exec('commit; begin transaction read only;');
  assert.equal((await q1('select public.t2_tolov_zanjir_v1(1,7,null,10) r')).r.ok, true);
  assert.equal((await holat()).ok, true);
  await db.exec('commit; begin;');

  // 11. Rollback: tarix bor bo'lsa to'xtaydi; bo'sh bo'lsa o'chadi, ustun qoladi; qayta qo'llash mumkin
  const rb = await sql(MIG + '.rollback.sql');
  await rad(() => db.exec(rb), /ROLLBACK_TOXTADI/);
  await db.exec('delete from public.t2_shartnoma_yakuniy_qabul'); await db.exec(rb);
  assert.equal((await q1(`select count(*)::int n from pg_proc where proname like '%t2_shartnoma_tolov_qabul%'`)).n, 0);
  assert.equal((await q1(`select pg_get_functiondef(p.oid) d from pg_proc p where proname = 't2_shartnoma_tolov_param_v1'`)).d, eskiParam);
  assert.equal((await q1('select yakuniy_qabul_sana::text s from public.t2_shartnoma where id = 11')).s, bugun.b);
  await db.exec(await sql(MIG + '.sql')); await db.exec(await sql(MIG + '.sql'));
  console.log('shartnoma-yakuniy-qabul-pglite: OK');
} catch (e) { console.error(e); process.exit(1); } finally { await db.close?.(); }
