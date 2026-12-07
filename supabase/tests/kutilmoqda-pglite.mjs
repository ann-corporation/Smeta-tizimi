import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Sintetik PGlite contract testi: S1 «Sizdan kutilmoqda» (t2_kutilmoqda_v1). Kirish SQL — paketlangan haqiqiy migratsiya.
// Jadvallar faqat RPC o'qiydigan ustunlar bilan sintetik; yordamchi ruxsat funksiyalari (t2_require_permission_v2 va h.k.) stub.
const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const sql = await readFile(new URL('../migrations/20270206000100_t2_kutilmoqda_v1.sql', import.meta.url), 'utf8');
const rollback = await readFile(new URL('../migrations/20270206000100_t2_kutilmoqda_v1.rollback.sql', import.meta.url), 'utf8');
const acceptance = await readFile(new URL('../migrations/20270206000100_t2_kutilmoqda_v1.acceptance.sql', import.meta.url), 'utf8');
const db = new PGlite();
const call = async (k, a, ...rest) => (await db.query('select public.t2_kutilmoqda_v1($1,$2,$3,$4,$5) as r', [k, a, rest[0] ?? 50, rest[1] ?? 0, rest[2] ?? null])).rows[0].r;
const denied = async (promise) => {
  await assert.rejects(promise, (e) => /PERMISSION_DENIED/.test(String(e.message)));
};
const kalit = (r) => r.qatorlar.map((q) => `${q.manba_jadval}:${q.manba_id}`);

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key, nom text not null);
    create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text default 'faol');
    create function public.t2_platforma_superadmin(p_actor_id bigint) returns boolean language sql stable as $$ select p_actor_id = 99 $$;
    create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language plpgsql stable as $$
    begin
      if not (public.t2_platforma_superadmin(p_a) or exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and holat = 'faol')) then
        raise exception 'PERMISSION_DENIED' using errcode = '42501';
      end if;
    end $$;
    -- obyekt doirasi (stub): 31 va 32 — 1-kompaniya obyektlari; 32 faqat 12-foydalanuvchiga yopiq.
    create function public._t2_obyekt_doira_ok(p_a bigint, p_k bigint, p_o bigint) returns boolean language sql stable as $$
      select not (p_o = 32 and p_a = 11) $$;
    create table public.t2_outbox(id bigint generated always as identity primary key, entity_jadval text, entity_id bigint);
    create table public.t2_bildirishnoma(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, outbox_id bigint, oqildi timestamptz);
    create table public.t2_hujjat_zanjir(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, sarlavha text, holat text, yaratildi timestamptz default now());
    create table public.t2_hujjat_zanjir_qadam(id bigint generated always as identity primary key, zanjir_id bigint, kompaniya_id bigint, holat text, muddat date);
    create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, taqdim_etuvchi_kompaniya_id bigint, qabul_qiluvchi_kompaniya_id bigint, obyekt_id bigint, nom text, summa numeric(20,2), holat text, taqdim_vaqti timestamptz default now());
    create table public.t2_tomon_murojaat(id bigint generated always as identity primary key, beruvchi_kompaniya_id bigint, ijrochi_kompaniya_id bigint, obyekt_id bigint, sarlavha text, muddat date, holat text, yaratildi timestamptz default now());
    create table public.t2_xat(id bigint generated always as identity primary key, kompaniya_id bigint, qabul_kompaniya_id bigint, obyekt_id bigint, mavzu text, javob_muddati date, holat text, yaratildi timestamptz default now());
    create table public.t2_izoh(id bigint generated always as identity primary key, kompaniya_id bigint, egasi_kompaniya_id bigint, aloqa_id bigint, matn text, holat text default 'faol', yaratildi timestamptz default now());
    create table public.t2_topshiriq(id bigint generated always as identity primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, ijrochi_foydalanuvchi_id bigint, obyekt_id bigint, sarlavha text, muddat date, holat text, yaratildi timestamptz default now(), yangilandi timestamptz default now());

    insert into public.t2_kompaniya values (1,'GP Alfa'),(2,'Texnadzor Beta'),(3,'Begona Gamma');
    insert into public.t2_azolik values (1,11,'pto','faol'),(1,12,'usta','faol'),(1,13,'prorab','faol'),(1,14,'pto','nofaol'),(2,21,'inspektor','faol'),(3,31,'pto','faol');
  `);
  await db.exec(sql);
  await db.exec(acceptance);

  await db.exec(`
    -- 1-kompaniya uchun HAR MANBADAN kutilayotgan (+ yakunlangan / begona tenant kartalari — ko'rinmasligi kerak)
    insert into public.t2_hujjat_zanjir(kompaniya_id, obyekt_id, sarlavha, holat) values (2,null,'F-2 №12 tasdiq','jarayonda'),(2,null,'Yopilgan zanjir','tasdiqlandi'),(1,null,'Begona qadam','jarayonda');
    insert into public.t2_hujjat_zanjir_qadam(zanjir_id, kompaniya_id, holat, muddat) values (1,1,'navbat','2026-12-10'),(2,1,'tasdiqlandi',null),(3,3,'navbat',null);
    insert into public.t2_tomon_taqdim(taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, obyekt_id, nom, summa, holat) values
      (2,1,null,'AOSR-14',null,'yuborilgan'),(2,1,null,'F-2 №12 taqdim',412000000,'ko_rilmoqda'),(2,1,null,'Qabul qilingan',5,'qabul'),(2,3,null,'Begonaga',9,'yuborilgan');
    insert into public.t2_tomon_murojaat(beruvchi_kompaniya_id, ijrochi_kompaniya_id, sarlavha, muddat, holat) values (2,1,'Predpisaniya №3','2026-12-05','ochiq'),(2,1,'Yopilgan murojaat',null,'yopildi'),(2,3,'Begona murojaat',null,'ochiq');
    insert into public.t2_xat(kompaniya_id, qabul_kompaniya_id, mavzu, javob_muddati, holat) values (2,1,'Talabnoma','2026-12-08','yuborilgan'),(2,1,'Javob berilgan',null,'javob_berildi'),(2,3,'Begona xat',null,'yuborilgan');
    insert into public.t2_izoh(kompaniya_id, egasi_kompaniya_id, aloqa_id, matn, holat) values (2,1,7,'Hajm noto''g''ri','faol'),(2,1,7,'Hal qilingan','hal_qilingan'),(1,1,null,'Ichki izoh','faol'),(2,3,7,'Begona izoh','faol');
    insert into public.t2_topshiriq(kompaniya_id, ijrochi_kompaniya_id, ijrochi_foydalanuvchi_id, obyekt_id, sarlavha, muddat, holat) values
      (2,1,12,31,'Foto yuklash (usta)','2026-12-06','qabul_qilindi'),(2,1,null,31,'Yangi topshiriq','2026-12-12','berildi'),
      (2,1,null,32,'Yopiq obyekt topshirig''i',null,'berildi'),(2,1,null,null,'Tugagan',null,'tasdiqlandi'),
      (1,2,null,31,'Sub bajardi — tasdiqlang',null,'bajarildi'),(3,3,null,null,'Begona topshiriq',null,'berildi');
    -- bildirishnoma: 11-foydalanuvchiga taqdim 1 va murojaat 1 bo'yicha o'qilmagan, taqdim 2 bo'yicha o'qilgan
    insert into public.t2_outbox(entity_jadval, entity_id) values ('t2_tomon_taqdim',1),('t2_tomon_murojaat',1),('t2_tomon_taqdim',2);
    insert into public.t2_bildirishnoma(foydalanuvchi_id, kompaniya_id, outbox_id, oqildi) values (11,1,1,null),(11,1,2,null),(11,1,3,now()),(12,1,1,null);
  `);

  // ── 1) ≥5 manba bitta ro'yxatda; yakunlangan va begona tenant kartalari YO'Q
  const r = await call(1, 11);
  assert.equal(r.ok, true);
  const manbalar = new Set(r.qatorlar.map((q) => q.manba_jadval));
  for (const m of ['t2_hujjat_zanjir', 't2_tomon_taqdim', 't2_tomon_murojaat', 't2_xat', 't2_izoh', 't2_topshiriq']) assert.ok(manbalar.has(m), 'manba yetishmaydi: ' + m);
  assert.ok(manbalar.size >= 5);
  const sarlavhalar = r.qatorlar.map((q) => q.sarlavha);
  for (const yoq of ['Yopilgan zanjir', 'Qabul qilingan', 'Begonaga', 'Yopilgan murojaat', 'Begona murojaat', 'Javob berilgan', 'Begona xat', 'Hal qilingan', 'Ichki izoh', 'Begona izoh', 'Tugagan', 'Begona topshiriq', 'Begona qadam']) {
    assert.ok(!sarlavhalar.includes(yoq), 'ko\'rinmasligi kerak edi: ' + yoq);
  }
  assert.equal(r.jami, 10, JSON.stringify(sarlavhalar));

  // ── 2) tur va amallar; qaror roli (pto) tasdiq/rad tugmasini oladi
  const zanjir = r.qatorlar.find((q) => q.manba_jadval === 't2_hujjat_zanjir');
  assert.deepEqual([zanjir.tur, zanjir.holat, zanjir.kimdan, zanjir.muddat], ['tasdiq', 'yuborildi', 'Texnadzor Beta', '2026-12-10']);
  assert.deepEqual(zanjir.amallar, ['ochish', 'tasdiqlash', 'rad', 'izoh']);
  assert.deepEqual(r.qatorlar.find((q) => q.sarlavha === 'F-2 №12 taqdim').holat, 'korildi');
  assert.deepEqual(r.qatorlar.find((q) => q.sarlavha === 'Foto yuklash (usta)').amallar, ['ochish', 'yuklash']);
  assert.deepEqual(r.qatorlar.find((q) => q.sarlavha === 'Yangi topshiriq').amallar, ['ochish', 'qabul']);
  assert.equal(r.qatorlar.find((q) => q.sarlavha === 'Sub bajardi — tasdiqlang').tur, 'tasdiq');
  assert.equal(r.qatorlar.find((q) => q.manba_jadval === 't2_izoh').tur, 'javob');

  // ── 3) tartib: muddat yaqin birinchi, muddatsizlar oxirida (ular orasida summa katta oldin)
  const muddatlar = r.qatorlar.map((q) => q.muddat);
  const muddatli = muddatlar.filter(Boolean);
  assert.deepEqual(muddatli, [...muddatli].sort(), 'muddat o\'sish tartibida');
  assert.equal(muddatlar.indexOf(null) > muddatlar.lastIndexOf(muddatlar.find(Boolean)), true, 'null muddatlar oxirida');
  assert.equal(r.qatorlar[muddatli.length].sarlavha, 'F-2 №12 taqdim', 'muddatsizlar ichida summasi katta birinchi');
  assert.equal(r.qatorlar[0].muddat, '2026-12-05');
  assert.equal(r.qatorlar[0].kechikkan, new Date('2026-12-05') < new Date(new Date().toISOString().slice(0, 10)));

  // ── 4) o'qilmaganlik: faqat o'qilmagan bildirishnomasi bor kartalar; o'qilgan va boshqa foydalanuvchinikisi hisobga olinmaydi
  assert.equal(r.oqilmagan, 2);
  const oq = r.qatorlar.filter((q) => q.oqilmagan).map((q) => q.sarlavha).sort();
  assert.deepEqual(oq, ['AOSR-14', 'Predpisaniya №3']);
  assert.deepEqual(r.qatorlar.find((q) => q.sarlavha === 'AOSR-14').bildirishnoma_idlar, [1]);
  assert.equal((await call(1, 13)).oqilmagan, 0, 'boshqa foydalanuvchining bildirishnomasi ko\'rinmaydi');
  await db.exec('update public.t2_bildirishnoma set oqildi = now() where foydalanuvchi_id = 11');
  assert.equal((await call(1, 11)).oqilmagan, 0, 'mavjud t2_bildirishnoma_oqildi_v1 izidan o\'qilmaganlik tushadi');

  // ── 5) sahifalash
  const p1 = await call(1, 11, 4, 0); const p2 = await call(1, 11, 4, 4); const p3 = await call(1, 11, 4, 8);
  assert.deepEqual([p1.qatorlar.length, p2.qatorlar.length, p3.qatorlar.length, p1.jami], [4, 4, 2, 10]);
  assert.deepEqual([...kalit(p1), ...kalit(p2), ...kalit(p3)], kalit(r), 'sahifalar yig\'indisi to\'liq ro\'yxatga teng');
  assert.equal((await call(1, 11, 0, 0)).qatorlar.length, 1, 'limit kamida 1');

  // ── 6) rol cheklovlari
  const usta = await call(1, 12);
  assert.deepEqual(usta.qatorlar.filter((q) => q.manba_jadval === 't2_topshiriq').map((q) => q.sarlavha), ['Foto yuklash (usta)'], 'usta faqat o\'ziga biriktirilganini ko\'radi');
  assert.ok(!usta.qatorlar.some((q) => q.tur === 'tasdiq' && q.manba_jadval === 't2_topshiriq'), 'dala roli bajarilganini tasdiqlamaydi');
  const prorab = await call(1, 13);
  assert.deepEqual(prorab.qatorlar.find((q) => q.manba_jadval === 't2_hujjat_zanjir').amallar, ['ochish'], 'qaror roli bo\'lmasa tasdiqlash tugmasi yo\'q');
  assert.ok(prorab.qatorlar.some((q) => q.sarlavha === 'Yopiq obyekt topshirig\'i'), 'ofis roli (obyekt doirasi stub: 13 ochiq)');
  // obyekt doirasi: bu topshiriq boshqa tenantdan (2->1) — doira faqat o'z tenant obyektiga; shuning uchun ko'rinadi
  assert.ok((await call(1, 11)).qatorlar.some((q) => q.sarlavha === 'Yopiq obyekt topshirig\'i'));
  // o'z tenantidagi yopiq obyekt: 32-obyektdagi ichki topshiriq 11-foydalanuvchiga ko'rinmaydi
  await db.exec(`insert into public.t2_topshiriq(kompaniya_id, ijrochi_kompaniya_id, obyekt_id, sarlavha, holat) values (1,2,32,'Ichki yopiq obyekt','bajarildi')`);
  assert.ok(!(await call(1, 11)).qatorlar.some((q) => q.sarlavha === 'Ichki yopiq obyekt'), 'o\'z tenanti obyekt doirasidan tashqari — ko\'rinmaydi');
  assert.ok((await call(1, 13)).qatorlar.some((q) => q.sarlavha === 'Ichki yopiq obyekt'));

  // ── 7) obyekt filtri
  const o31 = await call(1, 11, 50, 0, 31);
  assert.deepEqual(o31.qatorlar.map((q) => q.obyekt_id).filter((x) => x !== 31), []);
  assert.ok(o31.jami >= 2);

  // ── 8) tenant izolyatsiyasi va ruxsat yo'qotilishi
  await denied(call(1, 21));  // 2-kompaniya a'zosi 1-kompaniya ro'yxatini ocholmaydi
  await denied(call(1, 31));
  await denied(call(1, 14));  // nofaol a'zolik: karta yo'qoladi (ruxsat yo'q)
  await denied(call(1, 999));
  const beta = await call(2, 21);
  assert.ok(beta.qatorlar.every((q) => !['AOSR-14', 'Predpisaniya №3', 'Talabnoma'].includes(q.sarlavha)), '2-kompaniya 1-kompaniya kartalarini ko\'rmaydi');
  assert.deepEqual([beta.qatorlar.length, beta.jami], [0, 0], "2-kompaniyaga manzillangan karta yo'q");
  assert.deepEqual((await call(3, 31)).qatorlar.map((q) => q.sarlavha).sort(), ['Begona izoh', 'Begona murojaat', 'Begona topshiriq', 'Begona xat', 'Begonaga', 'Begona qadam'].sort());
  await db.exec(`update public.t2_azolik set holat = 'nofaol' where foydalanuvchi_id = 11`);
  await denied(call(1, 11));
  await db.exec(`update public.t2_azolik set holat = 'faol' where foydalanuvchi_id = 11`);

  // ── 9) faqat o'qish va takror chaqiruv bir xil natija (idempotent); hech qaysi jadval o'zgarmaydi
  const sanoq = async () => (await db.query(`select (select count(*) from public.t2_outbox) a, (select count(*) from public.t2_bildirishnoma) b, (select count(*) from public.t2_topshiriq) c, (select count(*) from public.t2_izoh) d, (select count(*) from public.t2_tomon_taqdim) e`)).rows[0];
  const oldin = await sanoq(); const x1 = await call(1, 11); const x2 = await call(1, 11);
  assert.deepEqual(x1, x2); assert.deepEqual(await sanoq(), oldin);
  assert.equal((await db.query(`select provolatile from pg_proc where proname = 't2_kutilmoqda_v1'`)).rows[0].provolatile, 's');
  const superadmin = await call(1, 99);
  assert.equal(superadmin.ok, true);
  assert.deepEqual(superadmin.qatorlar.find((q) => q.manba_jadval === 't2_hujjat_zanjir').amallar, ['ochish', 'tasdiqlash', 'rad', 'izoh']);

  // ── 10) grantlar va izoh
  const g = (await db.query(`select has_function_privilege('anon','public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)','execute') anon_x,
      has_function_privilege('authenticated','public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)','execute') auth_x,
      has_function_privilege('service_role','public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)','execute') service_x,
      obj_description('public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)'::regprocedure,'pg_proc') like 'versiya: %' versiya`)).rows[0];
  assert.deepEqual(g, { anon_x: false, auth_x: false, service_x: true, versiya: true });

  // ── 11) rollback
  await db.exec(rollback);
  const gone = (await db.query(`select to_regprocedure('public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)') is null fn, to_regclass('public.t2_izoh_egasi_faol_idx') is null idx`)).rows[0];
  assert.deepEqual(gone, { fn: true, idx: true });
  console.log('PASS Kutilmoqda PGlite: >=5 manba, tenant izolyatsiyasi, ruxsat, rol, tartib, sahifalash, o\'qilmaganlik, faqat o\'qish, grant, rollback');
} finally {
  await db.close();
}
