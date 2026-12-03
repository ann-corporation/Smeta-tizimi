// T2-TOKEN-KVITANSIYA-001 — pglite: kvitansiya, bepul takror (mavjud kvitansiya), admin qaytarish, sinov bonusi bir marta, OLD-vs-NEW ekvivalentlik.
// REAL migratsiya matnlari ishlatiladi (daftar, saga, hisobla_v2, paket, OLD sarfla); faqat tashqi chegara (a'zolik jadvali, audit) — fixture.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const M = '../migrations/';
const NEW = '20270204001100_t2_token_kvitansiya_v1';
const extract = (src, start, end, from = 0) => {
  const a = src.indexOf(start, from); assert.ok(a >= 0, 'topilmadi: ' + start);
  const b = src.indexOf(end, a); assert.ok(b > a, 'oxiri topilmadi: ' + end);
  return src.slice(a, b + end.length);
};
const u = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const XESH = (c) => c.repeat(32).slice(0, 32);
let checks = 0; const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const xato = async (f) => { try { await f(); } catch (e) { return String(e.message); } return null; };

const pto = await sql(M + '20261105270000_t2_pto_tijorat_v1.sql');
const narx2 = await sql(M + '20261105310000_t2_token_narx_v2_tolov.sql');
const paket = await sql(M + '20261213200000_t2_token_paket_narx_v1.sql');
const tez = await sql(M + '20270111200000_t2_oylik_paket_tez_v1.sql');
const saga = await sql(M + '20261106800000_t2_token_saga_v1.sql');
const bosh = await sql(M + '20261105300000_t2_boshqaruv_panel_v1.sql');
const sa = await sql(M + '20260914120000_t2_platforma_superadmin_context_v1.sql');
const azo = await sql(M + '20260830052000_t2_company_storage_foundation_v1.sql');
const yangi = await sql(M + NEW + '.sql');
const acceptance = await sql(M + NEW + '.acceptance.sql');
const rollback = await sql(M + NEW + '.rollback.sql');

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key);
    create table public.t2_azolik(id bigint generated always as identity primary key, kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text);
    create table public.t2_audit_jurnal(amal text, tur text, obyekt bigint, izoh text, kim text);
    create function public.t2_audit_yoz(k bigint, amal text, tur text, o bigint, izoh text, kim text, ip text) returns void language sql as
      'insert into public.t2_audit_jurnal values ($2,$3,$4,$5,$6)';
    insert into public.t2_kompaniya values (1),(2),(3);
    insert into public.t2_azolik(kompaniya_id, foydalanuvchi_id, rol, holat) values (1,7,'boss','faol'),(2,7,'boss','faol'),(3,8,'boss','faol'),(1,99,'superadmin','faol');`);
  await db.exec(extract(azo, 'create or replace function public.t2_actor_kompaniya_azo_tekshir', 'end $$;'));
  await db.exec(extract(sa, 'create or replace function public.t2_platforma_superadmin', '$$;'));
  await db.exec(extract(bosh, 'create or replace function public._t2_boshqaruv_tekshir', 'end $$;'));
  // REAL daftar + balans + sozlama + saga
  await db.exec(extract(pto, 'create table if not exists public.t2_token_harakat (', 'for each row execute function public.t2_token_harakat_ozgarmas_trg();'));
  await db.exec(extract(pto, 'create or replace function public.t2_token_balans', 'where kompaniya_id = p_kompaniya_id $$;'));
  await db.exec(extract(narx2, 'create table if not exists public.t2_token_sozlama (', 'insert into public.t2_token_sozlama(id) values (1) on conflict (id) do nothing;'));
  await db.exec(`create table public.t2_token_narx(amal text primary key, nom text, tur text, birlik integer, asos_som numeric(14,2) default 0, birlik_som numeric(14,4) default 0,
      min_som numeric(14,2) default 0, max_som numeric(14,2), foyda_foiz numeric(6,2), faol boolean default true);
    insert into public.t2_token_narx values ('hujjat','Hujjat','yacheyka',100,0,1000,0,null,null,true),('f2_hujjat','F2','yacheyka',100,20000,1000,30000,100000,null,true),
      ('ai_kirish','AI','ai',1000,0,38.1,0,null,null,true);`);
  await db.exec(extract(narx2, 'create or replace function public.t2_token_hisobla_v2', 'end $$;'));
  await db.exec(extract(paket, 'create or replace function public.t2_token_hisobla_paket_v1', 'end $$;'));
  await db.exec(extract(tez, 'create or replace function public.t2_token_yangi_xeshlar_v1', 'end $fn$;'));
  await db.exec(extract(saga, 'create table if not exists public.t2_token_saga (', 'execute function public._t2_token_saga_trg();'));
  await db.exec(extract(saga, 'create or replace function public.t2_token_yakunla_v1', 'end $$;'));
  await db.exec(extract(saga, 'create or replace function public.t2_token_qaytar_v1', 'end $function$;'));
  // OLD sarfla (REAL, hozirgi main) + nusxasi t2_token_sarfla_old
  const oldSarfla = tez.slice(tez.indexOf('create or replace function public.t2_token_sarfla_v1'), tez.lastIndexOf('end $$;') + 'end $$;'.length);
  await db.exec(oldSarfla);
  await db.exec(oldSarfla.replace('public.t2_token_sarfla_v1', 'public.t2_token_sarfla_old'));
  // Migratsiyagacha berilgan eski sinov bonusi (foydalanuvchi 7 kompaniya 1) — backfill sinovi
  await db.exec(`insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, izoh, operation_id) values
      (1, 7, 500, 'bonus', 'Sinov bonusi (bir marta)', '${u(5001)}'), (1, null, 100000, 'toldirish', 'toldirish', '${u(9001)}'), (3, 8, 100000, 'toldirish', 'toldirish', '${u(9002)}');`);

  // ═══ 1. OLD-vs-NEW ekvivalentlik (migratsiyadan OLDIN OLD ni ushlab qolamiz, keyin NEW) ═══
  const call = (fn, a) => q(`select public.${fn}($1,$2,$3,$4,$5,$6) r`, [a.actor ?? 7, a.kid ?? 1, a.amal ?? 'hujjat', a.n ?? 250, a.op === undefined ? u(1) : a.op, JSON.stringify(a.meta ?? {})]).then((r) => r[0].r);
  const bosqichlar = [
    { nom: 'yangi sarf', a: { op: u(11), meta: { xesh: XESH('a'), hujjat: 'F-2' } } },
    { nom: 'takror operation_id', a: { op: u(11), meta: { xesh: XESH('a'), hujjat: 'F-2' } } },
    { nom: 'bir xil mazmun - bepul takror', a: { op: u(12), meta: { xesh: XESH('a') } } },
    { nom: 'boshqa mazmun - yangi yechim', a: { op: u(13), n: 120, meta: { xesh: XESH('b') } } },
    { nom: 'noma\'lum amal', a: { op: u(14), amal: 'yoq_amal' } },
    { nom: 'operation_id yoq', a: { op: null } },
    { nom: 'nol narx', a: { op: u(15), amal: 'ai_kirish', n: 0 } },
    { nom: 'paket 3 fayl (takror xesh)', a: { op: u(16), meta: { fayl_yacheykalar: [100, 200, 100], fayl_xeshlar: [XESH('c'), XESH('d'), XESH('c')] } } },
    { nom: 'paket: bittasi yangi', a: { op: u(17), meta: { fayl_yacheykalar: [100, 300], fayl_xeshlar: [XESH('c'), XESH('e')] } } },
    { nom: 'paket: hammasi to\'langan', a: { op: u(18), meta: { fayl_yacheykalar: [100, 300], fayl_xeshlar: [XESH('c'), XESH('e')] } } },
    { nom: 'token yetmaydi (kompaniya 2)', a: { op: u(19), kid: 2, actor: 7 } },
    { nom: 'begona aktor', a: { op: u(20), actor: 8, kid: 1 } },
    { nom: 'qaytarilgan sarf qayta yechiladi', qaytar: u(13), a: { op: u(21), n: 120, meta: { xesh: XESH('b') } } },
  ];
  const yurgiz = async (fn) => {
    await db.exec('begin');
    const out = [];
    try {
      for (const b of bosqichlar) {
        if (b.qaytar) await q('select public.t2_token_qaytar_v1(7,1,$1::uuid,$2::uuid,$3::text) r', [b.qaytar, u(900 + out.length), 'sinov']);
        await db.exec('savepoint sp'); out.push(await call(fn, b.a).catch(async (e) => { await db.exec('rollback to sp'); return { XATO: String(e.message) }; }));
      }
      const daftar = await q(`select miqdor::text, tur, amal, birlik_soni::text, meta, operation_id::text, bogliq_operation_id::text from public.t2_token_harakat order by operation_id`);
      return { out, daftar };
    } finally { await db.exec('rollback'); }
  };
  const eski = await yurgiz('t2_token_sarfla_old');
  await db.exec(yangi);
  const yangiNat = await yurgiz('t2_token_sarfla_v1');
  const tozala = (r) => { if (r && typeof r === 'object') { const { kvitansiya_id, qqs_foiz, ...x } = r; return x; } return r; };
  bosqichlar.forEach((b, i) => eq(yangiNat.out[i] && tozala(yangiNat.out[i]), eski.out[i], 'OLD==NEW: ' + b.nom));
  eq(yangiNat.daftar.filter((d) => !['oylik'].includes(d.tur)), eski.daftar, 'OLD==NEW daftar (pul harakatlari bir xil)');
  ok(yangiNat.out[0].kvitansiya_id != null && yangiNat.out[2].kvitansiya_id === yangiNat.out[0].kvitansiya_id, 'takror/bepul = MAVJUD kvitansiya id');
  ok(yangiNat.out[0].qqs_foiz === '12.00' || Number(yangiNat.out[0].qqs_foiz) === 12, 'qqs_foiz javobda');
  ok(eski.out[2].bepul_takror === true && eski.out[3].sarflandi > 0, 'senariy: bepul takror + yangi yechim (OLD)');

  // ═══ 2. Kvitansiya mazmuni ═══
  const hisob = (await q(`select public.t2_token_hisobla_v2('hujjat', 250) h`))[0].h;
  const s1 = await call('t2_token_sarfla_v1', { op: u(101), meta: { xesh: XESH('a'), hujjat: 'F-2' } });
  eq(s1.sarflandi, hisob.token, 'token = hisob'); eq(s1.bepul_takror, undefined, 'bepul emas (sinov bonusi ... dastlabki 7 foydalanuvchi)');
  const kv = (await q('select * from public.t2_token_kvitansiya where id = $1', [s1.kvitansiya_id]))[0];
  eq([Number(kv.token), Number(kv.narx_som), Number(kv.qqs_foiz), kv.mazmun_xesh, kv.hujjat_turi, kv.amal, Number(kv.kompaniya_id), Number(kv.foydalanuvchi_id)],
    [hisob.token, hisob.yakuniy_som, 12, XESH('a'), 'F-2', 'hujjat', 1, 7], 'kvitansiya maydonlari');
  ok(kv.operation_id === u(101) && kv.yaratildi instanceof Date, 'operation_id va vaqt');
  eq((await q(`select count(*)::int c from public.t2_token_kvitansiya where kompaniya_id = 1 and mazmun_xesh = $1`, [XESH('a')]))[0].c, 1, 'bir kvitansiya');
  // o'zgarmagan mazmun: qayta yechilmaydi, mavjud kvitansiya qaytadi; o'zgargan: yangi yechim + yangi kvitansiya
  const balansOldin = Number((await q('select public.t2_token_balans(1) b'))[0].b);
  const s2 = await call('t2_token_sarfla_v1', { op: u(102), meta: { xesh: XESH('a') } });
  eq([s2.sarflandi, s2.bepul_takror, s2.kvitansiya_id], [0, true, s1.kvitansiya_id], 'o\'zgarmagan mazmun bepul, mavjud kvitansiya');
  eq(Number((await q('select public.t2_token_balans(1) b'))[0].b), balansOldin, 'balans o\'zgarmadi');
  const s3 = await call('t2_token_sarfla_v1', { op: u(103), meta: { xesh: XESH('f') } });
  ok(s3.sarflandi > 0 && s3.kvitansiya_id !== s1.kvitansiya_id, 'o\'zgargan mazmun = yangi yechim va yangi kvitansiya');
  // boshqa foydalanuvchi, shu kompaniya, bir xil mazmun: kompaniya tenant — bepul
  await db.exec(`insert into public.t2_azolik(kompaniya_id, foydalanuvchi_id, rol, holat) values (1, 70, 'pto', 'faol')`);
  eq((await call('t2_token_sarfla_v1', { actor: 70, op: u(104), meta: { xesh: XESH('a') } })).bepul_takror, true, 'kompaniya a\'zosi bir xil mazmun - bepul');
  // boshqa kompaniya bir xil mazmun: alohida to'lov (tenant)
  await db.exec(`insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, izoh, operation_id) values (2, 100000, 'toldirish', 'x', '${u(9003)}')`);
  ok((await call('t2_token_sarfla_v1', { kid: 2, op: u(105), meta: { xesh: XESH('a') } })).sarflandi > 0, 'boshqa kompaniya alohida to\'laydi');
  // noma'lum xesh: kvitansiyada NULL (0/bo'sh emas), takror xeshsiz bepul bo'lmaydi
  const sn = await call('t2_token_sarfla_v1', { op: u(106), meta: {} });
  eq((await q('select mazmun_xesh from public.t2_token_kvitansiya where id = $1', [sn.kvitansiya_id]))[0].mazmun_xesh, null, 'xesh noma\'lum = NULL');
  ok((await call('t2_token_sarfla_v1', { op: u(107), meta: {} })).sarflandi > 0, 'xeshsiz takror bepul emas');
  // paket: kanonik JSON SHA-256
  const pk = await call('t2_token_sarfla_v1', { op: u(108), meta: { fayl_yacheykalar: [100, 200], fayl_xeshlar: [XESH('p'), XESH('q')] } });
  const kutilgan = createHash('sha256').update(JSON.stringify([XESH('p'), XESH('q')]), 'utf8').digest('hex');
  eq((await q('select mazmun_xesh from public.t2_token_kvitansiya where id = $1', [pk.kvitansiya_id]))[0].mazmun_xesh, kutilgan, 'paket xeshi = kanonik JSON SHA-256');
  // AI/disk haqlari kvitansiyaga kirmaydi
  await db.exec(`insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, operation_id) values (1, -5, 'sarf', 'ai_sarf', '${u(109)}'), (1, -5, 'sarf', 'disk_reja', '${u(110)}')`);
  eq((await q(`select count(*)::int c from public.t2_token_kvitansiya where operation_id in ('${u(109)}','${u(110)}')`))[0].c, 0, 'ai/disk — kvitansiya yoq');
  // o'zgarmaslik va yengillik
  ok(/KVITANSIYA_OZGARMAS/.test(await xato(() => q(`update public.t2_token_kvitansiya set token = 1`))), 'UPDATE taqiqlangan');
  ok(/KVITANSIYA_OZGARMAS/.test(await xato(() => q(`delete from public.t2_token_kvitansiya`))), 'DELETE taqiqlangan');
  eq((await q(`select count(*)::int c from information_schema.columns where table_name = 't2_token_kvitansiya' and data_type in ('jsonb','json','bytea')`))[0].c, 0, 'payload/blob ustuni yoq');
  ok((await q('select max(pg_column_size(k.*))::int s from public.t2_token_kvitansiya k'))[0].s < 220, 'qator kichik (<220 bayt)');

  // ═══ 3. Admin qaytarish: faqat tizim xatosi, faqat superadmin ═══
  const R = (a) => q('select public.t2_token_kvitansiya_qaytar_v1($1::bigint,$2::bigint,$3::text,$4::text,$5::uuid) r', [a.actor ?? 99, a.kv, a.sabab ?? 'Tizim xatosi: fayl yozilmadi (R2 500)', a.dalil === undefined ? 'sentry-evt-1234abcd' : a.dalil, a.op === undefined ? u(300) : a.op]).then((r) => r[0].r);
  ok(/SUPERADMIN_KERAK/.test(await xato(() => R({ actor: 7, kv: s3.kvitansiya_id, op: u(301) }))), 'oddiy foydalanuvchi (hatto o\'z kvitansiyasi) qaytara olmaydi');
  eq((await R({ kv: s3.kvitansiya_id, dalil: null, op: u(302) })).code, 'DALIL_KERAK', 'dalil majburiy');
  eq((await R({ kv: s3.kvitansiya_id, dalil: 'x', op: u(302) })).code, 'DALIL_KERAK', 'dalil formati');
  eq((await R({ kv: s3.kvitansiya_id, sabab: 'bekor', op: u(303) })).code, 'SABAB_KERAK', 'sabab majburiy (foydalanuvchi bekor qilishi emas)');
  eq((await R({ kv: 987654, op: u(304) })).code, 'KVITANSIYA_TOPILMADI', 'noma\'lum kvitansiya');
  eq((await R({ kv: s3.kvitansiya_id, op: null })).code, 'OPERATION_ID_REQUIRED', 'operation_id majburiy');
  await q(`select public.t2_token_yakunla_v1(7, 1, $1::uuid)`, [u(103)]);                // yakunlangan sarf: foydalanuvchi qaytara olmaydi
  eq((await q('select public.t2_token_qaytar_v1(7,1,$1::uuid,$2::uuid,$3::text) r', [u(103), u(310), 'bekor qildim']))[0].r.code, 'YAKUNLANGAN', 'foydalanuvchi qaytarishi yakunlangan sarfda yopiq');
  const b0 = Number((await q('select public.t2_token_balans(1) b'))[0].b);
  const r1 = await R({ kv: s3.kvitansiya_id, op: u(305) });
  eq([r1.ok, r1.qaytarildi], [true, s3.sarflandi], 'qaytarildi'); eq(Number((await q('select public.t2_token_balans(1) b'))[0].b), b0 + s3.sarflandi, 'balans tiklandi');
  const qd = (await q(`select miqdor::numeric m, meta, bogliq_operation_id::text b from public.t2_token_harakat where operation_id = $1`, [u(305)]))[0];
  eq([Number(qd.m), qd.b, qd.meta.dalil_id, qd.meta.tur, qd.meta.kvitansiya_id], [s3.sarflandi, u(103), 'sentry-evt-1234abcd', 'tizim_xatosi', Number(s3.kvitansiya_id)], 'daftar: dalil va sabab bilan');
  eq((await R({ kv: s3.kvitansiya_id, op: u(305) })).takror, true, 'bir xil operation_id: takror');
  const r2 = await R({ kv: s3.kvitansiya_id, op: u(306) });
  eq([r2.code, Number((await q('select public.t2_token_balans(1) b'))[0].b)], ['ALLAQACHON_QAYTARILGAN', b0 + s3.sarflandi], 'ikki marta qaytarilmaydi');
  eq((await q(`select count(*)::int c from public.t2_audit_jurnal where amal = 'token_kvitansiya_qaytar'`))[0].c, 1, 'audit yozildi');
  // qaytarilgandan keyin shu mazmun yana to'lanadi (bepul emas) va ro'yxatda holat
  const s4 = await call('t2_token_sarfla_v1', { op: u(111), meta: { xesh: XESH('f') } });
  ok(s4.sarflandi > 0 && s4.kvitansiya_id !== s3.kvitansiya_id, 'qaytarilgan kvitansiya bepul takror bermaydi');
  const L = (await q('select public.t2_token_kvitansiya_royxat_v1(1, 7, 3, null) r'))[0].r;
  eq([L.ok, Number(L.qqs_foiz), L.kvitansiyalar.length], [true, 12, 3], 'royxat + limit');
  const hammasi = (await q('select public.t2_token_kvitansiya_royxat_v1(1, 7, 200, null) r'))[0].r.kvitansiyalar;
  eq(hammasi.find((k) => k.id === Number(s3.kvitansiya_id)).holat, 'qaytarilgan', 'holat: qaytarilgan');
  eq(hammasi.find((k) => k.id === Number(s1.kvitansiya_id)).holat, 'tolangan', 'holat: tolangan');
  ok(hammasi.every((k, i, a) => i === 0 || a[i - 1].id > k.id), 'kamayish tartibi');
  const keyingi = (await q('select public.t2_token_kvitansiya_royxat_v1(1, 7, 200, $1) r', [L.kvitansiyalar[2].id]))[0].r.kvitansiyalar;
  ok(keyingi.every((k) => k.id < L.kvitansiyalar[2].id), 'sahifalash (oldin)');
  ok(/42501|a'zosi emas/.test(await xato(() => q('select public.t2_token_kvitansiya_royxat_v1(1, 8, 5, null)'))), 'begona kompaniya kvitansiyasini ko\'rmaydi');
  ok(hammasi.every((k) => !('foydalanuvchi_id' in k)), 'ro\'yxatda shaxsiy id yoq');

  // ═══ 4. Sinov tokeni: bir hisobga bir marta ═══
  eq((await q(`select count(*)::int c from public.t2_token_sinov_bonus_hisob where foydalanuvchi_id = 7`))[0].c, 1, 'eski bonus ko\'chirildi (backfill)');
  const bonus = (kid, uid, op, izoh = 'Sinov bonusi (bir marta)', amal = null) => q(`insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, izoh, operation_id) values ($1,$2,500,'bonus',$3,$4,$5) on conflict (operation_id) do nothing`, [kid, uid, amal, izoh, op]);
  const sanoq = async (uid) => (await q(`select count(*)::int c from public.t2_token_harakat where tur = 'bonus' and foydalanuvchi_id = $1`, [uid]))[0].c;
  await bonus(2, 7, u(401)); eq(await sanoq(7), 1, 'ikkinchi kompaniyada sinov bonusi berilmaydi');
  await bonus(2, 7, u(402), 'x', 'sinov_boshlangich'); eq(await sanoq(7), 1, 'sinov_boshlangich yo\'li ham yopiq');
  await bonus(3, 8, u(403)); await bonus(3, 8, u(404)); eq(await sanoq(8), 1, 'yangi hisob: aynan bir marta');
  await bonus(2, 7, u(405), 'Operator bonusi (qo\'lda)'); eq(await sanoq(7), 2, 'operator bonusi to\'silmaydi');
  await bonus(3, null, u(406)); await bonus(3, null, u(407)); eq((await q(`select count(*)::int c from public.t2_token_harakat where foydalanuvchi_id is null and tur = 'bonus'`))[0].c, 2, 'foydalanuvchisiz qator trigger tegmaydi');

  // ═══ 5. Acceptance (REAL fayl) ═══
  await db.exec(acceptance);
  checks++;

  // ═══ 6. Rollback: OLD ga qaytadi ═══
  await db.exec(rollback);
  const orqaga = await call('t2_token_sarfla_v1', { op: u(501), meta: { xesh: XESH('z') } });
  eq([Object.keys(orqaga).includes('kvitansiya_id'), orqaga.ok], [false, true], 'rollback: sarfla OLD javobi');
  eq((await q(`select to_regclass('public.t2_token_kvitansiya') r`))[0].r, null, 'rollback: jadval ketdi');
  console.log(`token-kvitansiya-pglite: OK (${checks} tekshiruv)`);
} finally { await db.close?.(); }
