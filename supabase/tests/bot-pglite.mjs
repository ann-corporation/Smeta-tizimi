import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Sintetik PGlite contract testi: F6 botlari (20270212004200 yadro + 004300 hisob + 004400 AI ishchilarni to'xtatish).
// Kirish SQL — paketlangan HAQIQIY migratsiyalar; tashqi jadvallar faqat o'qiladigan ustunlar bilan sintetik, yordamchilar stub.
const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const oqi = (n) => readFile(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
const yadro = await oqi('20270212004200_t2_bot_yadro_v1.sql');
const hisob = await oqi('20270212004210_t2_bot_hisob_v1.sql');
const toxtat = await oqi('20270212004220_t2_ai_ishchi_toxtat_v1.sql');
const rb = { yadro: await oqi('20270212004200_t2_bot_yadro_v1.rollback.sql'), hisob: await oqi('20270212004210_t2_bot_hisob_v1.rollback.sql'), toxtat: await oqi('20270212004220_t2_ai_ishchi_toxtat_v1.rollback.sql') };
const db = new PGlite();
const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const bir = async (sql, params = []) => (await q(sql, params))[0].r;
const uid = () => crypto.randomUUID();

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.t2_foydalanuvchi(id bigint primary key, holat text default 'faol');
    create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text default 'faol');
    create function public.t2_platforma_superadmin(p bigint) returns boolean language sql stable as $$ select p = 99 $$;
    create function public._t2_actor_faol_v1(p bigint) returns boolean language sql stable as $$ select exists (select 1 from public.t2_foydalanuvchi where id = p and holat = 'faol') $$;
    create table public.t2_agent_command_log(operation_id uuid primary key, actor_id bigint not null references public.t2_foydalanuvchi(id), command text not null, natija jsonb not null, created_at timestamptz default now());
    create table public.t2_telegram_ulanish(foydalanuvchi_id bigint, holat text, chat_id bigint, til text);
    create table public.t2_obyekt(id bigint primary key, nom text, tur text default 'obyekt', holat text default 'faol');
    create table public.t2_akt(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, tur text, holat text default 'tasdiqlangan');
    create table public.t2_akt_qator(akt_id bigint, qator_id bigint, hajm numeric);
    create table public.t2_sklad_ombor_qoldiq_v1(kompaniya_id bigint, sklad_nomi text, material_nomi text, birligi text, qoldiq numeric);
    create table public.t2_ai_ishchi(kod text primary key, faol boolean default true);
    create table public.t2_ai_sozlama(id bigint generated always as identity, ishchi_kod text, yoqilgan boolean default false);
    create table public.t2_ai_ish(id bigint generated always as identity, yaratildi timestamptz default now(), holat text);
    -- t2_kutilmoqda_v1 stub: 7-foydalanuvchi uchun 3 qator (1 muddati o'tgan), qolganlarga bo'sh; 8 — ruxsatsiz (xato).
    create function public.t2_kutilmoqda_v1(k bigint, a bigint, l integer default 50, o integer default 0, ob bigint default null) returns jsonb language plpgsql as $$
    begin
      if a = 8 then raise exception 'PERMISSION_DENIED'; end if;
      if a <> 7 then return jsonb_build_object('ok', true, 'qatorlar', '[]'::jsonb, 'jami', 0); end if;
      return jsonb_build_object('ok', true, 'jami', 3, 'qatorlar', jsonb_build_array(
        jsonb_build_object('tur','imzo','manba_jadval','t2_tomon_taqdim','manba_id',1,'obyekt_id',31,'sarlavha','AOSR №5 imzosi','muddat',(current_date - 3)::text,'kechikkan',true),
        jsonb_build_object('tur','tasdiq','manba_jadval','t2_hujjat_zanjir','manba_id',2,'obyekt_id',31,'sarlavha','F-2 akt tasdig''i','muddat',(current_date + 2)::text,'kechikkan',false),
        jsonb_build_object('tur','javob','manba_jadval','t2_xat','manba_id',3,'obyekt_id',null,'sarlavha','Xatga javob','kechikkan',false)));
    end $$;
    insert into public.t2_foydalanuvchi(id) values (7), (8), (9), (99);
    insert into public.t2_azolik values (1, 7, 'boss', 'faol'), (1, 8, 'boss', 'faol'), (1, 9, 'usta', 'faol');
    insert into public.t2_obyekt values (31, 'Bog'' A', 'obyekt', 'faol'), (32, 'SINOV 1', 'obyekt', 'faol');
    insert into public.t2_akt values (1, 1, 31, 'fakt', 'tasdiqlangan'), (2, 1, 31, 'f2', 'tasdiqlangan'), (3, 1, 32, 'fakt', 'tasdiqlangan');
    insert into public.t2_akt_qator values (1, 100, 5), (1, 101, 5), (1, 102, 5), (2, 100, 5), (3, 200, 5);
    insert into public.t2_sklad_ombor_qoldiq_v1 values (1, 'Asosiy', 'Sement', 'tn', -4.5), (1, 'Asosiy', 'Qum', 'm3', 12), (1, 'Asosiy', 'Armatura', 'tn', -0.2);
    insert into public.t2_ai_ishchi(kod) values ('kunlik_nazoratchi'), ('hujjat_tekshiruvchi');
    insert into public.t2_ai_sozlama(ishchi_kod, yoqilgan) values ('kunlik_nazoratchi', true), ('hujjat_tekshiruvchi', true);
  `);
  await db.exec(yadro); await db.exec(hisob);

  // 1. katalog, ro'yxat, ruxsat
  assert.equal((await q('select count(*)::int n from public.t2_bot'))[0].n, 3);
  let r = await bir('select public.t2_bot_ol_v1(7, $1) r', ['royxat']);
  assert.deepEqual(r.royxat.map((b) => b.kod), ['kutilmoqda', 'f2_tayyor', 'ombor']);
  assert.ok(r.royxat.every((b) => b.yoqilgan === false && b.narx_token === 0));
  r = await bir('select public.t2_bot_ol_v1(9, $1) r', ['royxat']);
  assert.deepEqual(r.royxat.map((b) => b.kod), ['kutilmoqda'], 'usta faqat Kutilmoqda botini ko\'radi');

  // 2. yoqish: idempotent, soat chegarasi, ruxsat
  const op = uid();
  r = await bir('select public.t2_bot_sozlama_v1(7, $1, true, 0, true, $2) r', ['kutilmoqda', op]);
  assert.equal(r.ok, true); assert.equal(r.telegram_ulangan, false);
  assert.deepEqual(await bir('select public.t2_bot_sozlama_v1(7, $1, false, 5, false, $2) r', ['kutilmoqda', op]), r, 'bir xil operation_id — bir xil natija');
  assert.equal((await bir('select public.t2_bot_sozlama_v1(7, $1, true, 24, false, $2) r', ['kutilmoqda', uid()])).code, 'SOAT_NOTOGRI');
  assert.equal((await bir('select public.t2_bot_sozlama_v1(9, $1, true, 3, false, $2) r', ['ombor', uid()])).code, 'RUXSAT_YOQ');
  assert.equal((await bir('select public.t2_bot_sozlama_v1(7, $1, true, 3, false, $2) r', ['yoq', uid()])).code, 'BOT_YOQ');
  assert.equal((await bir('select public.t2_bot_sozlama_v1(7, $1, true, 3, false, null) r', ['ombor'])).code, 'OPERATION_ID_REQUIRED');

  // 3. kutilmoqda: karta, jamlama, bir kunda bir marta
  assert.equal((await bir('select public.t2_bot_ish_v1(9, $1) r', ['kutilmoqda'])).sabab, 'OCHIQ');
  let ish = await bir('select public.t2_bot_ish_v1(7, $1) r', ['kutilmoqda']);
  assert.equal(ish.ok, true);
  assert.equal(ish.xabar.bot_id, 9000000001);
  assert.match(ish.xabar.sarlavha, /Kutilmoqda: 3 ta/);
  assert.match(ish.xabar.matn, /muddati o'tgan: 1/);
  assert.match(ish.xabar.matn, /Bog' A — 2/);
  assert.match(ish.xabar.matn, /Obyektsiz — 1/);
  assert.match(ish.xabar.matn, /• Bog' A — imzo: AOSR №5 imzosi \(muddat \d\d\.\d\d, 3 kun kechikdi\)/, 'element: obyekt, tur, sarlavha, necha kun kechikkan');
  assert.match(ish.xabar.matn, /• Bog' A — tasdiq: F-2 akt tasdig'i \(muddat \d\d\.\d\d\)/);
  assert.match(ish.xabar.matn, /• Obyektsiz — javob: Xatga javob/);
  assert.ok(ish.xabar.matn.indexOf('AOSR') < ish.xabar.matn.indexOf('F-2 akt'), 'kechikkani birinchi');
  assert.doesNotMatch(ish.xabar.matn, /ta yana/, 'hammasi sigdi');
  assert.equal(ish.xabar.suhbatga, true); assert.equal(ish.xabar.telegram.yuborish, false, 'Telegram ulanmagan');
  assert.equal((await bir('select public.t2_bot_yuborildi_v1($1, true, false) r', [ish.xabar.id])).ok, true);
  assert.equal((await bir('select public.t2_bot_ish_v1(7, $1) r', ['kutilmoqda'])).sabab, 'YANGI_YOQ', 'yetkazilgach qayta yuborilmaydi');
  assert.equal((await q('select count(*)::int n from public.t2_bot_xabar'))[0].n, 1);

  // 4. Telegram: ulangan bo'lsa tg_kerak, yetkazilmaguncha navbatda
  await db.exec(`insert into public.t2_telegram_ulanish values (7, 'faol', 555, 'uz')`);
  await db.exec(`update public.t2_bot_sozlama set oxirgi_hisob = null where foydalanuvchi_id = 7`);
  await db.exec(`delete from public.t2_bot_xabar`);
  ish = await bir('select public.t2_bot_ish_v1(7, $1) r', ['kutilmoqda']);
  assert.equal(ish.xabar.telegram.yuborish, true); assert.equal(ish.xabar.telegram.chat_id, 555);
  const nav = await bir('select public.t2_bot_navbat_v1(4, 0) r');
  assert.ok(nav.royxat.some((x) => x.foydalanuvchi_id === 7), 'yetkazilmagan karta navbatda');
  await bir('select public.t2_bot_yuborildi_v1($1, true, true) r', [ish.xabar.id]);
  assert.equal((await bir('select public.t2_bot_navbat_v1(4, 0) r')).royxat.length, 0);

  // 5. qabul belgisi: faqat o'z kartasi, orqaga qaytmaydi, ulush
  assert.equal((await bir('select public.t2_bot_xabar_holat_v1(9, $1, $2, $3) r', [ish.xabar.id, 'rad', uid()])).code, 'TOPILMADI');
  assert.equal((await bir('select public.t2_bot_xabar_holat_v1(7, $1, $2, $3) r', [ish.xabar.id, 'yangi', uid()])).code, 'HOLAT_INVALID');
  assert.equal((await bir('select public.t2_bot_xabar_holat_v1(7, $1, $2, $3) r', [ish.xabar.id, 'bajarildi', uid()])).holat, 'bajarildi');
  assert.equal((await bir('select public.t2_bot_xabar_holat_v1(7, $1, $2, $3) r', [ish.xabar.id, 'rad', uid()])).holat, 'bajarildi', 'bajarildi rad bo\'lmaydi');
  r = await bir('select public.t2_bot_ol_v1(7, $1) r', ['royxat']);
  const kb = r.royxat.find((b) => b.kod === 'kutilmoqda');
  assert.equal(kb.yuborildi_30k, 1); assert.equal(kb.qabul_ulushi, 1);
  assert.equal((await bir('select public.t2_bot_ol_v1(7, $1) r', ['natija'])).royxat.length, 1);

  // 6. f2_tayyor: kesh kuniga bir marta, SINOV obyekt chiqarilmaydi; ombor: faqat minus
  await bir('select public.t2_bot_sozlama_v1(7, $1, true, 0, false, $2) r', ['f2_tayyor', uid()]);
  await bir('select public.t2_bot_sozlama_v1(7, $1, true, 0, false, $2) r', ['ombor', uid()]);
  ish = await bir('select public.t2_bot_ish_v1(7, $1) r', ['f2_tayyor']);
  assert.match(ish.xabar.sarlavha, /F-2 tayyorlik: 1 ta obyekt/);
  assert.match(ish.xabar.matn, /Bog' A — 2 \/ 3 qator/);
  assert.doesNotMatch(ish.xabar.matn, /SINOV/);
  await db.exec(`insert into public.t2_akt_qator values (1, 103, 5)`);   // kesh bugunga tegishli: qayta hisoblanmaydi
  assert.equal((await bir('select public._t2_bot_f2_kesh_v1(1) r')).obyektlar[0].fakt, 3);
  assert.equal((await q('select count(*)::int n from public.t2_bot_kesh where bot_kod = $1', ['f2_tayyor']))[0].n, 1);
  ish = await bir('select public.t2_bot_ish_v1(7, $1) r', ['ombor']);
  assert.match(ish.xabar.sarlavha, /Ombor: 2 pozitsiyada/);
  assert.match(ish.xabar.matn, /Sement — -4\.5 tn/);
  assert.doesNotMatch(ish.xabar.matn, /Qum/);

  // 7. ruxsatsiz kompaniya (8) — Kutilmoqda jim bo'sh; yashash qoidasi: 5 karta, 0 qabul -> bot o'zi o'chadi
  await bir('select public.t2_bot_sozlama_v1(8, $1, true, 0, false, $2) r', ['kutilmoqda', uid()]);
  assert.equal((await bir('select public.t2_bot_ish_v1(8, $1) r', ['kutilmoqda'])).sabab, 'YANGI_YOQ');
  await db.exec(`insert into public.t2_bot_xabar (foydalanuvchi_id, bot_kod, sana, sarlavha, matn, soni, imzo, suhbat_yuborildi)
                 select 8, 'ombor', current_date - g, 's', 'm', 1, 'x' || g, true from generate_series(1, 5) g`);
  await bir('select public.t2_bot_sozlama_v1(8, $1, true, 0, false, $2) r', ['ombor', uid()]);
  nav.ozi = await bir('select public.t2_bot_navbat_v1(20, 0) r');
  assert.equal(nav.ozi.ozi_ochdi, 1);
  assert.equal((await q(`select yoqilgan from public.t2_bot_sozlama where foydalanuvchi_id = 8 and bot_kod = 'ombor'`))[0].yoqilgan, false);

  // 8. monitor holati va AI ishchilarni to'xtatish (+ rollback)
  assert.ok((await bir('select public.t2_ai_ishchi_holat_v1() r')).yoqilgan >= 3);
  await db.exec(toxtat);
  assert.equal((await q('select count(*)::int n from public.t2_ai_ishchi where faol'))[0].n, 0);
  assert.equal((await q('select count(*)::int n from public.t2_ai_sozlama where yoqilgan'))[0].n, 0);
  await db.exec(rb.toxtat);
  assert.equal((await q('select count(*)::int n from public.t2_ai_ishchi where faol'))[0].n, 2);

  // 9. rollback: hisob, keyin yadro (jadvallar yo'qoladi), eski holat funksiyasi qaytadi
  await db.exec(rb.hisob);
  assert.equal((await bir('select public.t2_ai_ishchi_holat_v1() r')).yoqilgan, 2);
  await db.exec(rb.yadro);
  assert.equal((await q(`select to_regclass('public.t2_bot') as t`))[0].t, null);
  console.log('bot-pglite: OK');
} finally {
  await db.close();
}
