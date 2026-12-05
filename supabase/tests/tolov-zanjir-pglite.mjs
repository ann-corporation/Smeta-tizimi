// Q2-S7-TOLOV-ZANJIR: t2_tolov_zanjir_v1 / t2_retention_holat_v1 / t2_avans_zachet_v1 kontrakti (pglite, sintetik ma'lumot).
// HAQIQIY: yangi migratsiya to'liq, acceptance, rollback; mavjud t2_qarz_svod_v1, t2_sub_akt_royxat_v1, _t2_sub_azo, _t2_sub_rol_ok
// va t2_sub_topshiriq / t2_sub_akt / t2_sub_akt_qator / t2_forma3_akt DDL migratsiyalardan (nusxa emas).
// FIKSTURA (chegaradagi tashqi tizim): a'zolik/ruxsat (t2_actor_kompaniya_azo_tekshir, t2_require_permission_v2) va yadro
// _t2_f2_ustamali (stub: chaqiruv argumentlarini yozadi, sintetik ustamali = 2 x ustamasiz — yadro alohida testlangan). Jadvallarning faqat
// ishlatiladigan ustunlari jonli sxemadagi tur/cheklovlar bilan.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif, jadvalDDL, faylIboralari } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const MIG = '../migrations/20270208000500_t2_tolov_zanjir_v1';
const sql = f => readFile(new URL(f, import.meta.url), 'utf8');
const q1 = async (s, p = []) => (await db.query(s, p)).rows[0];
const zanjir = async (k = 1, a = 7, ob = null, sh = null) => (await q1('select public.t2_tolov_zanjir_v1($1,$2,$3,$4) r', [k, a, ob, sh])).r;
const retention = async (k = 1, a = 7, sh = null) => (await q1('select public.t2_retention_holat_v1($1,$2,$3) r', [k, a, sh])).r;
const avans = async (k = 1, a = 7, sh = null) => (await q1('select public.t2_avans_zachet_v1($1,$2,$3) r', [k, a, sh])).r;
const xato = async (s, re) => { await db.exec('savepoint x'); await assert.rejects(db.exec(s), re); await db.exec('rollback to savepoint x'); };
const num = v => (v == null ? v : Number(v));

try {
  await db.exec(`begin;
    create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya (id bigint primary key, nom text);
    create table public.t2_obyekt (id bigint primary key, kompaniya_id bigint references public.t2_kompaniya(id), nom text);
    create table public.t2_qator (id bigint primary key);
    create table public.t2_tomon_aloqa (id bigint primary key);
    create table public.t2_tomon_taqdim (id bigint primary key, holat text, qaror_izoh text, taqdim_vaqti timestamptz, qaror_vaqti timestamptz);
    create table public.t2_xarajat (id bigint primary key);
    create table public.t2_shartnoma (id bigint primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
      raqam text not null, nom text, holat text not null default 'faol' check (holat in ('faol','yopilgan','bekor')), turi text,
      asosiy boolean not null default true, jami_nds_bilan numeric, summa_bez_nds numeric);
    create table public.t2_shartnoma_ds (id bigint primary key, shartnoma_id bigint, holat text, sana date, jami_nds_bilan numeric);
    create table public.t2_shartnoma_tomon (id bigint primary key, shartnoma_id bigint, nom text, rol text, tartib int);
    create table public.t2_shartnoma_bog (shartnoma_id bigint, obyekt_id bigint, holat text);
    create table public.t2_shartnoma_qoshimcha_bog (shartnoma_id bigint, obyekt_id bigint, holat text);
    create table public.t2_akt (id bigint primary key, obyekt_id bigint not null, kompaniya_id bigint, tur text not null, raqam text,
      oy date not null, sana date, hujjat_jami numeric, holat text not null, shartnoma_id bigint);
    create table public.t2_forma3 (id bigint primary key, kompaniya_id bigint not null, obyekt_id bigint, shartnoma_id bigint, raqam text,
      holat text not null default 'qoralama', manba text not null default 'f2', sotuv_summa numeric, sotuv_sana date, esf_holat text);
    create table public.t2_tolov (id bigint primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
      shartnoma_id bigint not null references public.t2_shartnoma(id) on delete cascade, obyekt_id bigint, sana date not null default current_date,
      summa numeric not null check (summa <> 0), tur text not null default 'tolov' check (tur in ('avans','tolov','qaytarim')),
      holat text not null default 'faol' check (holat in ('faol','bekor')), izoh text);
    -- a'zolik/ruxsat chegarasi: actor 7 = 1-kompaniya boss (financial.read, f2.read); actor 8 = a'zo, ruxsatsiz; boshqasi a'zo emas
    create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns text language plpgsql as $f$
    begin if p_k = 1 and p_a in (7, 8) then return case p_a when 7 then 'boss' else 'usta' end; end if;
      raise exception 'AZO_EMAS' using errcode = '42501'; end $f$;
    create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_perm text) returns void language plpgsql as $f$
    begin if p_a <> 7 then raise exception 'PERMISSION_DENIED: %', p_perm using errcode = '42501'; end if; end $f$;
    create table public.ustamali_chaqiruv (k bigint, sh bigint, aktlar bigint[]);
    create function public._t2_f2_ustamali(p_k bigint, p_sh bigint, p_aktlar bigint[]) returns jsonb language plpgsql as $f$
    begin insert into public.ustamali_chaqiruv values (p_k, p_sh, p_aktlar);
      return jsonb_build_object('pryamye', (select sum(hujjat_jami) from public.t2_akt where id = any(p_aktlar)), 'ustamali', (select sum(hujjat_jami) * 2 from public.t2_akt where id = any(p_aktlar)), 'katsiz', null, 'narxsiz_qator', 0); end $f$;`);

  // Mavjud HAQIQIY DDL va funksiyalar
  for (const n of ['t2_sub_topshiriq', 't2_sub_akt', 't2_sub_akt_qator']) await db.exec(jadvalDDL(n)[0].sql);
  for (const s of faylIboralari('20260912120000_t2_forma3_closeout_v1.sql', s => /^create table if not exists public\.t2_forma3_akt/i.test(s))) await db.exec(s);
  for (const [n, a] of [['_t2_sub_rol_ok', 2], ['_t2_sub_azo', 3], ['t2_sub_akt_royxat_v1', 3], ['t2_qarz_svod_v1', 2]]) {
    const t = songiTarif(n, a, { gacha: '20270208000500' }); await db.exec(t.sql);
  }

  await db.exec((await sql(MIG + '.sql')).replace(/^begin;\s*/m, '').replace(/^commit;\s*$/m, ''));
  await db.exec((await sql(MIG + '.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*$/m, ''));

  // Sintetik ma'lumot: 1 = GC, 2 = sub, 3 = boshqa tenant
  await db.exec(`
    insert into public.t2_kompaniya values (1,'GC'),(2,'Sub'),(3,'Boshqa');
    insert into public.t2_obyekt values (100,1,'Bog'''),(101,1,'Maktab'),(102,1,'Klinika'),(300,3,'Begona');
    insert into public.t2_qator values (1),(2);
    insert into public.t2_tomon_aloqa values (50);
    insert into public.t2_shartnoma (id,kompaniya_id,raqam,asosiy,jami_nds_bilan) values
      (10,1,'A-10',true,5000),(11,1,'S-11',false,1000),(12,1,'A-12',true,null),(13,1,'A-13',true,null),(30,3,'X-30',true,100);
    insert into public.t2_shartnoma_bog values (10,100,'faol'),(12,101,'faol'),(13,102,'faol');
    insert into public.t2_akt values
      (1000,100,1,'f2','1','2020-01-01','2020-01-31',1000,'tasdiqlangan',null),
      (1001,100,1,'f2','2','2020-02-01','2020-02-29',500,'tasdiqlangan',10),
      (1002,100,1,'f2','3','2020-03-01',null,700,'qoralama',10),
      (1003,102,1,'f2','4','2020-01-01',null,100,'tasdiqlangan',13),
      (1004,102,1,'f2','5','2020-02-01',null,200,'tasdiqlangan',13),
      (3000,300,3,'f2','9','2020-01-01',null,50,'tasdiqlangan',30);
    insert into public.t2_forma3 values
      (2000,1,100,10,'F3-1','tasdiqlangan','sotuv',1120,'2020-01-31','yuborilgan'),
      (2002,1,100,10,'F3-2','tasdiqlangan','sotuv',560,'2020-02-29',null),
      (2001,1,100,10,'F3-x','bekor','sotuv',999,'2020-03-31',null),
      (2003,1,102,13,'F3-3','tasdiqlangan','sotuv',336,'2020-02-29',null);
    insert into public.t2_forma3_akt values (2000,1000),(2002,1001),(2001,1000),(2003,1003),(2003,1004);
    insert into public.t2_sub_topshiriq (kompaniya_id,sub_kompaniya_id,aloqa_id,obyekt_id,qator_id,shartnoma_id,hajm,narx,kim_actor)
      values (1,2,50,100,1,11,10,20,7),(1,2,50,101,2,null,4,null,7);
    insert into public.t2_sub_akt (kompaniya_id,sub_kompaniya_id,aloqa_id,obyekt_id,oy,raqam,holat,kim_actor)
      values (1,2,50,100,'2020-01-01','SA-1','qabul',9),(1,2,50,101,'2020-02-01','SA-2','yuborilgan',9);
    insert into public.t2_sub_akt_qator (sub_akt_id,topshiriq_id,hajm,narx) values (1,1,5,20),(2,2,1,null);`);

  // Trigger va cheklovlar
  await xato(`insert into public.t2_tolov (id,kompaniya_id,shartnoma_id,summa,akt_id) values (90,1,10,1,3000)`, /TOLOV_AKT_TENANT/);
  await xato(`insert into public.t2_tolov (id,kompaniya_id,shartnoma_id,summa,akt_id) values (90,1,12,1,1001)`, /TOLOV_AKT_SHARTNOMA/);
  await xato(`insert into public.t2_tolov (id,kompaniya_id,shartnoma_id,summa,akt_id,sub_akt_id) values (90,1,10,1,1000,1)`, /t2_tolov_akt_bitta_chk/);
  await xato(`insert into public.t2_tolov (id,kompaniya_id,shartnoma_id,summa,sub_akt_id) values (90,3,30,1,1)`, /TOLOV_SUB_AKT_TENANT/);
  await xato(`update public.t2_shartnoma set retention_foiz = 150 where id = 10`, /retention_foiz_chk/);
  await xato(`update public.t2_shartnoma set retention_baza = 'f2_ustamasiz' where id = 10`, /retention_baza_chk/);
  await xato(`update public.t2_shartnoma set avans_zachet_foiz = 101 where id = 10`, /avans_zachet_foiz_chk/);
  await xato(`update public.t2_shartnoma set kafolat_oy = 300 where id = 10`, /kafolat_oy_chk/);
  const param = await q1('select retention_baza b, retention_foiz f, kafolat_oy k, avans_zachet_foiz z from public.t2_shartnoma where id = 10');
  assert.deepEqual(param, { b: null, f: null, k: null, z: null }); // NULL = noma'lum / yo'nalish standarti

  await db.exec(`
    insert into public.t2_tolov (id,kompaniya_id,shartnoma_id,sana,summa,tur,akt_id,sub_akt_id) values
      (1,1,10,'2020-01-10',600,'avans',null,null),
      (2,1,10,'2020-03-10',840,'tolov',1000,null),
      (3,1,11,'2020-02-10',300,'tolov',null,1),
      (4,1,10,'2020-03-11',777,'tolov',1001,null);
    update public.t2_tolov set holat = 'bekor' where id = 4;
    update public.t2_shartnoma set retention_foiz = 5, kafolat_oy = 12 where id = 10;`);

  // Ruxsat va doira
  await xato('select public.t2_tolov_zanjir_v1(1,8,null,null)', /PERMISSION_DENIED/);
  await xato('select public.t2_retention_holat_v1(1,8,null)', /PERMISSION_DENIED/);
  await xato('select public.t2_avans_zachet_v1(3,7,null)', /AZO_EMAS/);
  assert.equal((await zanjir(1, 7, 300)).code, 'OBYEKT_SCOPE_MISMATCH');
  assert.equal((await zanjir(1, 7, null, 30)).code, 'SHARTNOMA_SCOPE_MISMATCH');
  assert.equal((await retention(1, 7, 30)).code, 'SHARTNOMA_SCOPE_MISMATCH');

  // Yuqori zanjir: buyurtmachi -> GC
  const z = await zanjir();
  assert.equal(z.ok, true);
  assert.deepEqual(z.yuqori.map(r => r.shartnoma_id), [10, 12, 13]);
  const a10 = z.yuqori[0];
  assert.equal(num(a10.f3_sotuv_qqs_bilan), 1680);           // bekor F3 sanalmaydi
  assert.equal(num(a10.tolangan_qqs_bilan), 1440);           // bekor to'lov sanalmaydi
  assert.equal(num(a10.qarz_qqs_bilan), 240);
  assert.equal(num(a10.f2_ustamasiz), 1500);
  assert.ok(!('tolangan' in a10) && !('f3_sotuv' in a10) && !('qarz' in a10), 'darajasiz eski kalitlar qolmasin');
  assert.deepEqual(a10.aktlar.map(x => x.akt_id), [1000, 1001]); // qoralama akt yo'q; bog' orqali shartnoma aniqlandi
  assert.deepEqual(a10.aktlar.map(x => num(x.f3_qqs)), [1120, 560]);
  assert.equal(num(a10.aktlar[0].tolangan_aktga_qqs_bilan), 840);
  assert.equal(a10.aktlar[1].tolangan_aktga_qqs_bilan, null);
  assert.equal(num(a10.aktlar[1].tolov_soni), 0);
  assert.deepEqual(a10.aktlar[0].forma3.map(f => f.id), [2000]);
  assert.equal(num(a10.aktga_bogsiz_tolov_qqs_bilan), 600);
  assert.equal(num(a10.ustama.ustamasiz), 1500);
  const chaqiruv = async () => (await db.query('select k, sh, aktlar from public.ustamali_chaqiruv order by sh, aktlar')).rows.map(r => [Number(r.k), Number(r.sh), r.aktlar.map(Number)]);
  assert.deepEqual(await chaqiruv(), [[1, 10, [1000, 1001]], [1, 13, [1003, 1004]]]); // f3_qqs bazada akt bo'yicha yadro chaqirilmaydi

  // R1/R2: retention har akt, baza f3_qqs (sukut); qaytarish sanasi: yakuniy qabul sanasi yo'q -> NULL (noma'lum)
  assert.deepEqual(a10.aktlar.map(x => num(x.retention.summa)), [56, 28]);
  assert.deepEqual(a10.aktlar.map(x => x.retention.baza_daraja), ['f3_qqs', 'f3_qqs']);
  assert.equal(a10.aktlar[0].retention.qaytarish_sanasi, null);
  assert.equal(a10.aktlar[0].retention.qaytarish_sanasi_matn, "noma'lum");
  assert.equal(a10.hisob.qaytarish_sanasi, null); assert.equal(a10.hisob.sana_sabab, 'BAZI_AKT_SANASI_NOMALUM');
  assert.equal(a10.aktlar[0].retention.sana_sabab, 'YAKUNIY_QABUL_SANA_YOQ');
  assert.equal(a10.aktlar[0].retention.holat, 'ushlanmoqda');
  assert.equal(num(a10.hisob.retention_jami), 84);
  assert.equal(a10.hisob.parametr.kafolat_oy, 12); assert.equal(a10.hisob.parametr.yakuniy_qabul_sana, null);
  // R3: avans zachoti foizi noma'lum -> zachet ham, qoldiq ham NULL (0 emas)
  assert.equal(a10.aktlar[0].avans_zachet.summa_qqs_bilan, null);
  assert.equal(a10.aktlar[0].avans_zachet.sabab, 'ZACHET_FOIZ_NOMALUM');
  assert.equal(a10.hisob.zachet_jami_qqs_bilan, null); assert.equal(a10.hisob.avans_qoldiq_qqs_bilan, null);
  assert.equal(num(a10.hisob.avans_qqs_bilan), 600);

  // NULL qoidasi: F3/to'lov/akt yo'q shartnoma
  const a12 = z.yuqori[1];
  assert.equal(a12.tolangan_qqs_bilan, null); assert.equal(a12.f3_sotuv_qqs_bilan, null);
  assert.equal(a12.shartnoma_summa_qqs_bilan, null); assert.equal(a12.ustama, null);
  assert.deepEqual(a12.aktlar, []); assert.equal(a12.aktga_bogsiz_tolov_qqs_bilan, null);
  assert.equal(a12.hisob.retention_jami, null); assert.equal(a12.hisob.avans_qoldiq_qqs_bilan, null);
  // Bitta F3 bir nechta aktni qamrasa — akt ulushi noma'lum (formula yozilmadi)
  const a13 = z.yuqori[2];
  assert.deepEqual(a13.aktlar.map(x => [x.f3_qqs, x.f3_sabab]), [[null, 'F3_BIR_NECHTA_AKT'], [null, 'F3_BIR_NECHTA_AKT']]);

  // Quyi zanjir: GC -> sub
  assert.deepEqual(z.quyi.map(r => r.shartnoma_id), [11]);
  const s11 = z.quyi[0];
  assert.deepEqual(s11.sub_aktlar.map(x => x.id), [1]);
  assert.equal(num(s11.sub_aktlar[0].jami_qqs_siz), 100);
  assert.equal(num(s11.sub_aktlar[0].tolangan_aktga_qqs_bilan), 300);
  assert.equal(s11.aktga_bogsiz_tolov_qqs_bilan, null);
  assert.equal(s11.sub_aktlar[0].retention.holat, 'nomalum');
  // R2: sub uchun standart baza f2_ustamali = sub akt jami_qqs_siz
  assert.equal(num(s11.sub_aktlar[0].retention.baza), 100); assert.equal(s11.sub_aktlar[0].retention.baza_daraja, 'sub_akt_qqs_siz');
  assert.equal(s11.sub_aktlar[0].retention.baza_sabab, null); assert.equal(s11.hisob.parametr.retention_baza_amal, 'f2_ustamali');
  assert.equal(a10.hisob.parametr.retention_baza_amal, 'f3_qqs');
  assert.deepEqual(z.shartnomasiz_sub_aktlar.map(x => x.id), [2]);
  assert.equal(z.shartnomasiz_sub_aktlar[0].jami_qqs_siz, null); // narxsiz -> NULL (mavjud royxat qoidasi)
  assert.deepEqual(z.platforma_kutilmoqda.map(x => x.kalit), ['yakuniy_qabul_sana', 'sub_esf', 'sub_ishchi_tolov']);

  // Filtrlar
  const zo = await zanjir(1, 7, 100);
  assert.deepEqual(zo.yuqori.map(r => r.shartnoma_id), [10]); assert.deepEqual(zo.quyi, []);
  assert.deepEqual(zo.shartnomasiz_sub_aktlar, []);
  const zs = await zanjir(1, 7, null, 11);
  assert.deepEqual(zs.yuqori, []); assert.deepEqual(zs.quyi.map(r => r.shartnoma_id), [11]); assert.deepEqual(zs.shartnomasiz_sub_aktlar, []);

  // R3: aniq zachet, avans qoldig'i bilan cheklanadi (QQS bilan <-> QQS bilan)
  await db.exec(`update public.t2_shartnoma set avans_zachet_foiz = 30 where id = 10`);
  let av = (await avans(1, 7, 10)).qatorlar[0];
  assert.deepEqual(av.aktlar.map(x => [num(x.avans_zachet.summa_qqs_bilan), num(x.avans_zachet.qoldiq_keyin_qqs_bilan)]), [[336, 264], [168, 96]]);
  assert.equal(num(av.zachet_jami_qqs_bilan), 504); assert.equal(num(av.avans_qoldiq_qqs_bilan), 96);
  assert.ok(av.aktlar.every(x => !('retention' in x)));
  await db.exec(`update public.t2_shartnoma set avans_zachet_foiz = 50 where id = 10`);
  av = (await avans(1, 7, 10)).qatorlar[0];
  assert.deepEqual(av.aktlar.map(x => [num(x.avans_zachet.summa_qqs_bilan), num(x.avans_zachet.qoldiq_keyin_qqs_bilan)]), [[560, 40], [40, 0]]);
  // Akt F3 summasi noma'lum -> zachet va keyingi qoldiq NULL
  await db.exec(`insert into public.t2_tolov (id,kompaniya_id,shartnoma_id,sana,summa,tur) values (6,1,13,'2020-01-05',100,'avans');
    update public.t2_shartnoma set avans_zachet_foiz = 10 where id = 13;`);
  const av13 = (await avans(1, 7, 13)).qatorlar[0];
  assert.equal(av13.aktlar[0].avans_zachet.summa_qqs_bilan, null);
  assert.equal(av13.aktlar[0].avans_zachet.sabab, 'AKT_SUMMA_NOMALUM:F3_BIR_NECHTA_AKT');
  assert.equal(av13.avans_qoldiq_qqs_bilan, null); assert.equal(av13.zachet_jami_qqs_bilan, null);
  // Kreditor: darajalar mos emas -> zachet NULL
  await db.exec(`insert into public.t2_tolov (id,kompaniya_id,shartnoma_id,sana,summa,tur,sub_akt_id) values (5,1,11,'2020-01-05',50,'avans',1)`);
  const av11 = (await avans(1, 7, 11)).qatorlar[0];
  assert.equal(av11.aktlar[0].avans_zachet.summa_qqs_bilan, null);
  assert.equal(av11.aktlar[0].avans_zachet.sabab, 'KREDITOR_DARAJA_MOS_EMAS');
  assert.equal(av11.avans_qoldiq_qqs_bilan, null);

  // R2: retention_baza = f2_ustamali — akt bo'yicha yadro (_t2_f2_ustamali) chaqiriladi
  await db.exec(`delete from public.ustamali_chaqiruv; update public.t2_shartnoma set retention_baza = 'f2_ustamali' where id = 10;
    update public.t2_shartnoma set retention_foiz = 10 where id = 11; update public.t2_shartnoma set retention_foiz = 0 where id = 12;`);
  const rt = await retention();
  assert.deepEqual(rt.qatorlar.map(r => r.shartnoma_id), [10, 12, 13, 11]);
  const r10 = rt.qatorlar[0];
  assert.deepEqual(r10.aktlar.map(x => [x.akt_id, num(x.retention.baza), num(x.retention.summa), x.retention.baza_daraja]),
    [[1000, 2000, 100, 'f2_ustamali'], [1001, 1000, 50, 'f2_ustamali']]);
  assert.ok(r10.aktlar.every(x => !('avans_zachet' in x)));
  assert.deepEqual(await chaqiruv(), [[1, 10, [1000]], [1, 10, [1001]]]);
  assert.equal(num(r10.retention_jami), 150);
  assert.equal(rt.qatorlar[1].retention_jami, null);                         // akti yo'q
  assert.equal(rt.qatorlar[2].retention_nomalum_akt, 2);                     // foiz noma'lum
  const r11 = rt.qatorlar[3];
  assert.equal(num(r11.aktlar[0].retention.baza), 100); assert.equal(r11.aktlar[0].retention.baza_daraja, 'sub_akt_qqs_siz');
  assert.equal(num(r11.retention_jami), 10);

  // Sub uchun f3_qqs tanlansa -> NULL (sub F3/ESF yo'q, #858)
  await db.exec(`update public.t2_shartnoma set retention_baza = 'f3_qqs' where id = 11`);
  const r11f3 = (await retention(1, 7, 11)).qatorlar[0];
  assert.equal(r11f3.aktlar[0].retention.baza, null); assert.equal(r11f3.aktlar[0].retention.baza_sabab, 'SUB_F3_YOQ');
  assert.equal(r11f3.retention_jami, null);

  // R1: qaytarish sanasi = yakuniy qabul sanasi (shartnoma, bo'lmasa akt obyekti) + kafolat_oy
  await db.exec(`update public.t2_obyekt set yakuniy_qabul_sana = '2020-06-30' where id = 100`);
  let rq = (await retention(1, 7, 10)).qatorlar[0];
  assert.deepEqual(rq.aktlar.map(x => [x.retention.yakuniy_qabul_sana, x.retention.qaytarish_sanasi, x.retention.holat, x.retention.sana_sabab]),
    [['2020-06-30', '2021-06-30', 'qaytarish_vaqti', null], ['2020-06-30', '2021-06-30', 'qaytarish_vaqti', null]]);
  assert.equal(rq.qaytarish_sanasi, '2021-06-30'); assert.equal(rq.qaytarish_sanasi_matn, '2021-06-30'); assert.equal(rq.sana_sabab, null);
  await db.exec(`update public.t2_shartnoma set yakuniy_qabul_sana = '2099-01-31', kafolat_oy = 1 where id = 10`);   // shartnoma sanasi ustun
  rq = (await retention(1, 7, 10)).qatorlar[0];
  assert.deepEqual(rq.aktlar.map(x => [x.retention.qaytarish_sanasi, x.retention.holat]), [['2099-02-28', 'ushlanmoqda'], ['2099-02-28', 'ushlanmoqda']]);
  assert.equal(rq.parametr.yakuniy_qabul_sana, '2099-01-31');
  await db.exec(`update public.t2_shartnoma set kafolat_oy = null where id = 10`);
  rq = (await retention(1, 7, 10)).qatorlar[0];
  assert.equal(rq.aktlar[0].retention.qaytarish_sanasi, null); assert.equal(rq.aktlar[0].retention.sana_sabab, 'KAFOLAT_OY_NOMALUM');
  const rq13 = (await retention(1, 7, 13)).qatorlar[0];                   // obyekt 102 sanasi yo'q
  assert.equal(rq13.aktlar[0].retention.sana_sabab, 'YAKUNIY_QABUL_SANA_YOQ');

  // Grantlar
  for (const f of ['t2_tolov_zanjir_v1(bigint,bigint,bigint,bigint)', 't2_retention_holat_v1(bigint,bigint,bigint)', 't2_avans_zachet_v1(bigint,bigint,bigint)']) {
    const g = await q1(`select has_function_privilege('anon','public.${f}','execute') a, has_function_privilege('authenticated','public.${f}','execute') u, has_function_privilege('service_role','public.${f}','execute') s`);
    assert.deepEqual(g, { a: false, u: false, s: true }, f);
  }

  // Rollback: ma'lumot bor -> to'xtaydi; tozalangach toza qaytadi; kafolat_oy (Q2-c bilan umumiy) qoladi
  const rb = (await sql(MIG + '.rollback.sql')).replace(/^begin;\s*/m, '').replace(/^commit;\s*$/m, '');
  await xato(rb, /ROLLBACK_TOXTADI/);
  await db.exec(`update public.t2_tolov set akt_id = null, sub_akt_id = null;
    update public.t2_shartnoma set retention_foiz = null, retention_baza = null, avans_zachet_foiz = null;`);
  await xato(rb, /yakuniy_qabul_sana/);
  await db.exec(`update public.t2_shartnoma set yakuniy_qabul_sana = null; update public.t2_obyekt set yakuniy_qabul_sana = null;`);
  await db.exec(rb);
  const qolgan = (await db.query(`select table_name || '.' || column_name c from information_schema.columns where table_schema='public'
    and column_name in ('akt_id','sub_akt_id','retention_foiz','retention_baza','avans_zachet_foiz','kafolat_oy','yakuniy_qabul_sana') and table_name in ('t2_tolov','t2_shartnoma','t2_obyekt')`)).rows.map(r => r.c);
  assert.deepEqual(qolgan, ['t2_shartnoma.kafolat_oy']);
  assert.equal((await q1(`select to_regprocedure('public.t2_tolov_zanjir_v1(bigint,bigint,bigint,bigint)') f`)).f, null);
  assert.equal((await q1('select count(*)::int n from public.t2_tolov')).n, 6);
  await db.exec('rollback');
  console.log('TOLOV_ZANJIR_AKT_RETENTION_ZACHET_TENANT_NULL_ROLLBACK_PASS');
} finally { await db.close(); }
