// Isolated synthetic Postgres. Never reads env credentials or connects to a server.
// Suhbat: har qanday faol akkaunt bilan yozishish + tizim bo'yicha odam qidiruvi (yadro yordamchilari soddalashtirilgan stub).
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const { PGlite } = await import(process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR,'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const file = suffix => readFile(new URL(`../migrations/20270212000100_t2_suhbat_hamroh_hamma_v1${suffix}.sql`,import.meta.url),'utf8');
const rpc = async (sql, ...p) => (await db.query(`select ${sql} r`, p)).rows[0].r;
try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table public.t2_foydalanuvchi(id bigint primary key, ism text, username text, telefon_e164 text, email text, avatar_rang text, holat text, telefon_qidiruv text not null default 'hammasi');
    create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, holat text);
    create function public._t2_actor_faol_v1(a bigint) returns boolean language sql stable as $$ select a>0 and exists(select 1 from public.t2_foydalanuvchi where id=a and coalesce(holat,'faol')='faol') $$;
    create function public._t2_azo_kompaniyadosh_v1(a bigint,b bigint) returns boolean language sql stable as $$ select a=b or exists(select 1 from public.t2_azolik x join public.t2_azolik y on y.kompaniya_id=x.kompaniya_id and y.holat='faol' where x.foydalanuvchi_id=a and x.holat='faol' and y.foydalanuvchi_id=b) $$;
    create function public._t2_profil_min_v1(p bigint) returns jsonb language sql stable as $$ select jsonb_build_object('id',u.id,'ism',u.ism,'username',u.username,'avatar_rang',u.avatar_rang) from public.t2_foydalanuvchi u where u.id=p $$;
    create function public._t2_kirish_limit_v1(k text, s text, w interval, m int) returns boolean language sql as $$ select true $$;
    create function public._t2_foydalanuvchi_qidir_ichki_v1(a bigint, q text, out o_tur text, out o_id bigint) language sql as $$
      select (case when q ~ '^\\+' then 'telefon' else 'username' end), (select id from public.t2_foydalanuvchi where holat='faol' and (lower(username)=lower(ltrim(q,'@')) or telefon_e164=q) and (telefon_qidiruv<>'hech' or id=a)) $$;
    insert into public.t2_foydalanuvchi values
      (1,'Anvar Aliyev','anvar_a','+998901111111','a@x.uz','#111','faol','hammasi'),
      (2,'Bobur Begona','bobur_b','+998902222222','b@x.uz','#222','faol','hammasi'),
      (3,'Botir Yopiq','botir_y','+998903333333','c@x.uz','#333','faol','hech'),
      (4,'Bekor Bekov','bekor_b','+998904444444','d@x.uz','#444','bekor','hammasi'),
      (5,'Birlashgan Bir','birl_b','+998905555555','e@x.uz','#555','birlashtirildi','hammasi'),
      (6,'Hamkasb Bobo','hamkasb_h','+998906666666','f@x.uz','#666','faol','hammasi');
    insert into public.t2_azolik values (10,1,'faol'),(10,6,'faol'),(20,2,'faol');`);
  await db.exec(await file('')); await db.exec(await file(''));
  await db.exec('begin'); await db.exec(await file('.acceptance')); await db.exec('rollback');
  // boshqa kompaniya odami bilan ruxsat; faol bo'lmaganlar rad
  let x = await rpc('public.t2_suhbat_hamroh_ruxsat_v1(1, array[2,3,4,5,6,1])');
  assert.deepEqual(x.ruxsat, [2,3,6]);
  assert.equal(x.profillar['2'].telefon, undefined); assert.equal(x.profillar['2'].email, undefined);
  // kompaniya guruhi ichki qoladi
  assert.deepEqual((await rpc('public.t2_suhbat_hamroh_ruxsat_v1(1, array[2,6], 10)')).ruxsat, [6]);
  assert.deepEqual((await rpc('public.t2_suhbat_hamroh_ruxsat_v1(1, array[2], 20)')).ruxsat, []);
  // faol bo'lmagan aktor
  assert.equal((await rpc('public.t2_suhbat_hamroh_ruxsat_v1(4, array[1])')).code, 'ACTOR_NOT_FOUND');
  // qidiruv: min uzunlik
  assert.equal((await rpc("public.t2_suhbat_odam_qidir_v1(1, 'bo')")).code, 'SOZ_QISQA');
  assert.equal((await rpc("public.t2_suhbat_odam_qidir_v1(1, '@bo')")).code, 'SOZ_QISQA');
  assert.equal((await rpc("public.t2_suhbat_odam_qidir_v1(4, 'bob')")).code, 'ACTOR_NOT_FOUND');
  // ism prefiksi: faqat faol, begona kompaniya ham topiladi, o'zi yo'q
  x = await rpc("public.t2_suhbat_odam_qidir_v1(1, 'bo')".replace("'bo'", "'bob'"));
  assert.deepEqual(x.royxat.map(e => e.id), [2, 6]);
  assert.equal(x.royxat.find(e => e.id === 2).umumiy_kompaniya, false);
  assert.equal(x.royxat.find(e => e.id === 6).umumiy_kompaniya, true);
  // so'z boshi bo'yicha (familiya)
  assert.deepEqual((await rpc("public.t2_suhbat_odam_qidir_v1(1, 'beg')")).royxat.map(e => e.id), [2]);
  // LIKE belgilari qochiriladi
  assert.deepEqual((await rpc("public.t2_suhbat_odam_qidir_v1(1, '%%%')")).royxat, []);
  // aniq username/telefon, maxfiylik sozlamasi hurmat qilinadi
  assert.deepEqual((await rpc("public.t2_suhbat_odam_qidir_v1(1, '@bobur_b')")).royxat.map(e => e.id), [2]);
  assert.deepEqual((await rpc("public.t2_suhbat_odam_qidir_v1(1, '+998902222222')")).royxat.map(e => e.id), [2]);
  assert.deepEqual((await rpc("public.t2_suhbat_odam_qidir_v1(1, '+998903333333')")).royxat, []);
  // telefon/email natijada yo'q
  const s = JSON.stringify(await rpc("public.t2_suhbat_odam_qidir_v1(1, 'bob')"));
  assert.ok(!/telefon|email|@x\.uz|\+998/.test(s), s);
  // limit 20
  await db.exec(`insert into public.t2_foydalanuvchi select 100+g, 'Zzz '||g, null, null, null, null, 'faol', 'hammasi' from generate_series(1,30) g`);
  assert.equal((await rpc("public.t2_suhbat_odam_qidir_v1(1, 'zzz', 500)")).royxat.length, 20);
  // ===== maxfiylik sozlamalari =====
  const yoz = (u, o) => rpc('public.t2_suhbat_sozlama_yoz_v1($1, $2::jsonb)', u, JSON.stringify(o));
  const guruh = async (u, ids) => rpc(`public.t2_suhbat_guruh_ruxsat_v1($1, array[${ids}])`, u);
  // sukut: guruhga qo'shish — kontakt/hamkasb; begona -> taklif_kerak
  x = await guruh(1, '2,6,4');
  assert.deepEqual([x.ruxsat, x.taklif_kerak], [[6], [2]]);
  // 2 odam 1 ni o'z kontaktiga qo'shsa, 1 uni guruhga qo'sha oladi; olib tashlansa — yana taklif
  assert.equal((await rpc('public.t2_suhbat_kontakt_v1(2, 1, true)')).ok, true);
  assert.deepEqual((await guruh(1, '2')).ruxsat, [2]);
  await rpc('public.t2_suhbat_kontakt_v1(2, 1, false)');
  assert.deepEqual((await guruh(1, '2')).taklif_kerak, [2]);
  // 2 — guruh sozlamasini 'hamma' qiladi
  assert.equal((await yoz(2, { guruh: { m: 'hamma' } })).ok, true);
  assert.deepEqual((await guruh(1, '2')).ruxsat, [2]);
  // istisno: hech-ro'yxat 'hamma'ni bekor qiladi, doim-ro'yxat 'hech'ni bekor qiladi
  await yoz(2, { guruh: { m: 'hamma', hech: [1] } });
  assert.deepEqual((await guruh(1, '2')).taklif_kerak, [2]);
  await yoz(2, { guruh: { m: 'hech', doim: [1] } });
  assert.deepEqual((await guruh(1, '2')).ruxsat, [2]);
  await yoz(2, { guruh: { m: 'hech' } });
  assert.deepEqual((await guruh(6, '2')).ruxsat, []);
  // yozish: hech -> rad; doim istisno -> ruxsat; kontakt rejimi hamkasbni ham o'tkazadi
  await yoz(2, { yozish: { m: 'hech', doim: [6] } });
  assert.deepEqual((await rpc('public.t2_suhbat_hamroh_ruxsat_v1(1, array[2])')).ruxsat, []);
  assert.deepEqual((await rpc('public.t2_suhbat_hamroh_ruxsat_v1(6, array[2])')).ruxsat, [2]);
  await yoz(2, { yozish: { m: 'kontakt' } });
  assert.deepEqual((await rpc('public.t2_suhbat_hamroh_ruxsat_v1(1, array[2])')).ruxsat, []); // 1 — 2 ning kontakti ham, hamkasbi ham emas
  await rpc('public.t2_suhbat_kontakt_v1(2, 1, true)');
  assert.deepEqual((await rpc('public.t2_suhbat_hamroh_ruxsat_v1(1, array[2])')).ruxsat, [2]);
  assert.deepEqual((await rpc('public.t2_suhbat_hamroh_ruxsat_v1(3, array[2])')).ruxsat, []);
  await yoz(2, { yozish: { m: 'hamma' } });
  // noto'g'ri sozlama rad etiladi
  for (const bad of [{ yozish: { m: 'x' } }, { rasm: { m: 'hech' } }, { telefon_topish: { m: 'hech' } }, { nomalum: { m: 'hamma' } }, { yozish: { m: 'hamma', doim: ['a'] } }, { yozish: { m: 'hamma', xx: 1 } }])
    assert.equal((await yoz(1, bad)).code, 'SOZLAMA_NOTOGRI', JSON.stringify(bad));
  // blok: ikki yo'nalishda yozish/guruh/qidiruv/yozish_mumkin rad
  assert.equal((await rpc('public.t2_suhbat_blok_v1(1, 2, true)')).ok, true);
  assert.deepEqual((await rpc('public.t2_suhbat_hamroh_ruxsat_v1(1, array[2])')).ruxsat, []);
  assert.deepEqual((await rpc('public.t2_suhbat_hamroh_ruxsat_v1(2, array[1])')).ruxsat, []);
  x = await guruh(2, '1'); assert.deepEqual([x.ruxsat, x.taklif_kerak], [[], []]);
  assert.equal((await rpc('public.t2_suhbat_yozish_mumkin_v1(2, 1)')).mumkin, false);
  assert.ok(!(await rpc("public.t2_suhbat_odam_qidir_v1(2, 'anv')")).royxat.some(e => e.id === 1));
  assert.equal((await rpc('public.t2_suhbat_blok_v1(1, 1, true)')).code, 'ID_NOTOGRI');
  x = await rpc('public.t2_suhbat_sozlama_ol_v1(1)');
  assert.deepEqual(x.bloklangan.map(p => p.id), [2]);
  assert.equal(x.sozlama.guruh.m, 'kontakt'); assert.equal(x.sozlama.telefon_korish.m, 'hech');
  // bloklangan odam rasm/ismni to'liq ko'rmaydi
  x = await rpc('public.t2_suhbat_profillar_v1(2, array[1])');
  assert.deepEqual([x.profillar['1'].avatar_rang, x.profillar['1'].ism], [null, 'Anvar']);
  await rpc('public.t2_suhbat_blok_v1(1, 2, false)');
  assert.equal((await rpc('public.t2_suhbat_yozish_mumkin_v1(2, 1)')).mumkin, true);
  // rasm: kontakt rejimi — begonaga yashirin, hamkasbga ochiq
  await yoz(1, { rasm: { m: 'kontakt' } });
  assert.equal((await rpc('public.t2_suhbat_profillar_v1(3, array[1])')).profillar['1'].avatar_rang, null);
  assert.equal((await rpc('public.t2_suhbat_profillar_v1(6, array[1])')).profillar['1'].avatar_rang, '#111');
  // qidiruvda ham avatar yashirin; telefon/email yo'q
  assert.equal((await rpc("public.t2_suhbat_odam_qidir_v1(3, 'anv')")).royxat[0].avatar_rang, null);
  // telefon bo'yicha topish: kontakt rejimida begona topa olmaydi, hamkasb topadi
  await yoz(1, { telefon_topish: { m: 'kontakt' } });
  assert.deepEqual((await rpc("public.t2_suhbat_odam_qidir_v1(3, '+998901111111')")).royxat, []);
  assert.deepEqual((await rpc("public.t2_suhbat_odam_qidir_v1(6, '+998901111111')")).royxat.map(e => e.id), [1]);
  // username bo'yicha topish telefon sozlamasiga bog'liq emas
  assert.deepEqual((await rpc("public.t2_suhbat_odam_qidir_v1(3, '@anvar_a')")).royxat.map(e => e.id), [1]);
  // telefon ko'rish: sukut hech kim; doim istisno / hamma
  assert.equal((await rpc('public.t2_suhbat_telefon_korish_v1(6, 1)')).telefon, null);
  await yoz(1, { telefon_korish: { m: 'hech', doim: [6] } });
  assert.equal((await rpc('public.t2_suhbat_telefon_korish_v1(6, 1)')).telefon, '+998901111111');
  assert.equal((await rpc('public.t2_suhbat_telefon_korish_v1(3, 1)')).telefon, null);
  // faollik: ikki tomonlama
  assert.deepEqual((await rpc('public.t2_suhbat_faollik_korish_v1(1, array[2,6])')).korinadi, [2, 6]);
  await yoz(2, { faollik: { m: 'hech' } });
  assert.deepEqual((await rpc('public.t2_suhbat_faollik_korish_v1(1, array[2,6])')).korinadi, [6]); // 2 yashirdi
  assert.deepEqual((await rpc('public.t2_suhbat_faollik_korish_v1(2, array[1,6])')).korinadi, []);   // 2 yashirgani uchun o'zi ham ko'rmaydi
  await yoz(2, { faollik: { m: 'hech', doim: [1] } });
  assert.deepEqual((await rpc('public.t2_suhbat_faollik_korish_v1(1, array[2])')).korinadi, [2]);
  assert.deepEqual((await rpc('public.t2_suhbat_faollik_korish_v1(2, array[1])')).korinadi, [1]);
  // kontakt qo'shish/olib tashlash
  assert.equal((await rpc('public.t2_suhbat_kontakt_v1(1, 4, true)')).code, 'ID_NOTOGRI'); // faol emas
  // rollback to'xtaydi (ma'lumot bor)
  await assert.rejects(db.exec(await file('.rollback')), /SUHBAT_ROLLBACK_NONEMPTY/);
  await db.exec('delete from public.t2_suhbat_sozlama; delete from public.t2_suhbat_blok; delete from public.t2_suhbat_kontakt');
  // faqat service_role
  await db.exec('begin; set local role authenticated');
  await assert.rejects(db.query("select public.t2_suhbat_odam_qidir_v1(1,'abc')"), /permission denied/);
  await db.exec('rollback');
  // rollback / qayta qo'llash
  await db.exec(await file('.rollback'));
  assert.equal((await db.query("select to_regprocedure('public.t2_suhbat_odam_qidir_v1(bigint,text,integer)') n")).rows[0].n, null);
  assert.deepEqual((await rpc('public.t2_suhbat_hamroh_ruxsat_v1(1, array[2,6])')).ruxsat, [6]);
  await db.exec(await file(''));
  console.log('PASS suhbat hamma bilan: ruxsat, qidiruv, maxfiylik, limit, rollback/reapply');
} finally { await db.close(); }
