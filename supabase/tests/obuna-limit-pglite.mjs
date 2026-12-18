// OBUNA-LIMIT-20261218 (20270212009500) — pglite: obuna + 5 soatlik / haftalik oyna, yagona helper (_t2_obuna_yech_v1).
// Isbotlar: (1) faol obuna YO'Q — hujjat sarfi, AI sarfi va disk ortiqchasi AYNAN avvalgidek (OLD-vs-NEW, REAL eski tanalar);
// (2) limit ichida balans o'zgarmaydi; (3) limitdan oshganda ortiqcha_ruxsat true/false; (4) 5 soatlik va haftalik oyna tiklanishi;
// (5) kompaniya o'rni vs shaxsiy; (6) idempotentlik (operation_id) va qaytarishda oyna tiklanishi; (7) RPC shakli (limit soni yo'q);
// (8) acceptance va rollback (balans saqlanadi). REAL migratsiya matnlari; faqat tashqi chegara (a'zolik, audit, AI katalogi) — fixture.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const M = '../migrations/';
const NEW = '20270212009500_t2_obuna_limit_v1';
const extract = (src, start, end) => {
  const a = src.indexOf(start); assert.ok(a >= 0, 'topilmadi: ' + start);
  const b = src.indexOf(end, a); assert.ok(b > a, 'oxiri topilmadi: ' + end);
  return src.slice(a, b + end.length);
};
const u = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const XESH = (c) => c.repeat(32).slice(0, 32);
let checks = 0; const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const pto = await sql(M + '20261105270000_t2_pto_tijorat_v1.sql');
const narx2 = await sql(M + '20261105310000_t2_token_narx_v2_tolov.sql');
const paket = await sql(M + '20261213200000_t2_token_paket_narx_v1.sql');
const tez = await sql(M + '20270111200000_t2_oylik_paket_tez_v1.sql');
const saga = await sql(M + '20261106800000_t2_token_saga_v1.sql');
const bosh = await sql(M + '20261105300000_t2_boshqaruv_panel_v1.sql');
const sa = await sql(M + '20260914120000_t2_platforma_superadmin_context_v1.sql');
const azo = await sql(M + '20260830052000_t2_company_storage_foundation_v1.sql');
const kvit = await sql(M + '20270204001100_t2_token_kvitansiya_v1.sql');
const ust = await sql(M + '20261106300000_t2_agent_hisob_ustama_v1.sql');
const ks = await sql(M + '20261106310000_t2_agent_kompaniya_sozlama_v1.sql');
const disk = await sql(M + '20270212000200_t2_disk_ortiqcha_token_v1.sql');
const yangi = await sql(M + NEW + '.sql');
const acceptance = await sql(M + NEW + '.acceptance.sql');
const rollback = await sql(M + NEW + '.rollback.sql');

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key, nom text, inn text, telefon text, shaxsiy_egasi_id bigint);
    create table public.t2_foydalanuvchi(id bigint primary key, login text, email text, telefon text, holat text default 'faol');
    create table public.t2_token_paket(kod text primary key);
    create table public.t2_azolik(id bigint generated always as identity primary key, kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text);
    create table public.t2_audit_jurnal(k bigint, amal text, tur text, obyekt bigint, izoh text, kim text);
    create function public.t2_audit_yoz(k bigint, amal text, tur text, o bigint, izoh text, kim text, ip text) returns void language sql as
      'insert into public.t2_audit_jurnal values ($1,$2,$3,$4,$5,$6)';
    insert into public.t2_kompaniya(id, nom) values (1,'A'),(2,'B'),(3,'C');
    insert into public.t2_kompaniya(id, nom, shaxsiy_egasi_id) values (50,'Shaxsiy 7',7);
    insert into public.t2_foydalanuvchi(id, login) values (7,'u7'),(8,'u8'),(80,'u80'),(81,'u81'),(99,'admin');
    insert into public.t2_azolik(kompaniya_id, foydalanuvchi_id, rol, holat) values (1,7,'boss','faol'),(2,7,'boss','faol'),(3,8,'boss','faol'),
      (3,80,'pto','faol'),(3,81,'pto','faol'),(50,7,'boss','faol'),(1,99,'superadmin','faol');`);
  await db.exec(extract(azo, 'create or replace function public.t2_actor_kompaniya_azo_tekshir', 'end $$;'));
  await db.exec(extract(sa, 'create or replace function public.t2_platforma_superadmin', '$$;'));
  await db.exec(extract(bosh, 'create or replace function public._t2_boshqaruv_tekshir', 'end $$;'));
  await db.exec(extract(narx2, 'create table if not exists public.t2_tolov_sorov (', 'revoke all on public.t2_tolov_sorov from anon, authenticated;'));
  await db.exec(extract(pto, 'create table if not exists public.t2_token_harakat (', 'for each row execute function public.t2_token_harakat_ozgarmas_trg();'));
  await db.exec(extract(pto, 'create or replace function public.t2_token_balans', 'where kompaniya_id = p_kompaniya_id $$;'));
  await db.exec(extract(narx2, 'create table if not exists public.t2_token_sozlama (', 'insert into public.t2_token_sozlama(id) values (1) on conflict (id) do nothing;'));
  await db.exec(`alter table public.t2_token_sozlama add column if not exists usd_kurs numeric default 12700;
    alter table public.t2_token_sozlama add column if not exists token_som numeric default 100;
    alter table public.t2_token_sozlama add column if not exists ai_ustama_foiz numeric default 40;
    update public.t2_token_sozlama set usd_kurs = 12700, token_som = 100 where id = 1;
    create table public.t2_token_narx(amal text primary key, nom text, tur text, birlik integer, asos_som numeric(14,2) default 0, birlik_som numeric(14,4) default 0,
      min_som numeric(14,2) default 0, max_som numeric(14,2), foyda_foiz numeric(6,2), faol boolean default true);
    insert into public.t2_token_narx values ('hujjat','Hujjat','yacheyka',100,0,1000,0,null,null,true),('f2_hujjat','F2','yacheyka',100,20000,1000,30000,100000,null,true);`);
  await db.exec(extract(narx2, 'create or replace function public.t2_token_hisobla_v2', 'end $$;'));
  await db.exec(extract(paket, 'create or replace function public.t2_token_hisobla_paket_v1', 'end $$;'));
  await db.exec(extract(tez, 'create or replace function public.t2_token_yangi_xeshlar_v1', 'end $fn$;'));
  await db.exec(extract(narx2, 'create or replace function public.t2_tolov_hal_qil_v1', 'end $$;'));
  await db.exec(extract(saga, 'create table if not exists public.t2_token_saga (', 'execute function public._t2_token_saga_trg();'));
  await db.exec(extract(saga, 'create or replace function public.t2_token_yakunla_v1', 'end $$;'));
  await db.exec(extract(saga, 'create or replace function public.t2_token_qaytar_v1', 'end $function$;'));
  await db.exec(tez.slice(tez.indexOf('create or replace function public.t2_token_sarfla_v1'), tez.lastIndexOf('end $$;') + 'end $$;'.length));
  await db.exec(kvit);   // hozirgi main: kvitansiya + sarfla (OLD)
  // AI: REAL eski tanalar (ustama + kompaniya sozlamasi), tashqi chegara — fixture
  await db.exec(`create table public.t2_agent_byudjet(kompaniya_id bigint, faol boolean, oylik_limit_usd numeric, ogohlantirish_foiz numeric);
    insert into public.t2_agent_byudjet values (null, true, 1000, 80);
    create table public.t2_agent_kompaniya_sozlama(kompaniya_id bigint primary key, ai_yoqilgan boolean, oylik_token_limit numeric);
    create table public.t2_agent_ustama(kompaniya_id bigint primary key, foiz numeric, actor_id bigint, yangilandi timestamptz);
    create table public.t2_agent_model_katalog(id text primary key, narx_kirish_usd numeric, narx_chiqish_usd numeric);
    insert into public.t2_agent_model_katalog values ('m1', 3, 15);
    create table public.t2_agent_sarf(id bigint generated always as identity, kompaniya_id bigint, actor_id bigint, profil_kod text, amal text, model_id text,
      kirish_token integer, chiqish_token integer, narx_usd numeric, manba text, muvaffaqiyat boolean, mijoz_usd numeric, mijoz_token numeric, ustama_foiz numeric, vaqt timestamptz default now());
    create function public.t2_agent_scope_guard_v1(a bigint, k bigint) returns jsonb language sql as $$ select '{"ok":true}'::jsonb $$;
    create function public._t2_agent_oy_sarfi_v1(k bigint) returns numeric language sql as $$ select 0::numeric $$;`);
  await db.exec(extract(ust, 'create or replace function public._t2_agent_ustama_v1', '$$;'));
  await db.exec(extract(ust, 'create or replace function public.t2_agent_sarf_yoz_v1', 'end $$;'));
  await db.exec(extract(ks, 'create or replace function public.t2_agent_sarf_tekshir_v1', 'end $$;'));
  // Disk: REAL jadval va eski tanalar; kvota/hajm o'quvchilari — fixture (yig'ish bosqichi bu testda bo'sh)
  await db.exec(extract(disk, 'create table if not exists public.t2_hm_xotira_oy (', 'primary key (kompaniya_id, oy));'));
  await db.exec(`create table public.t2_hm_fayl(id bigint, kompaniya_id bigint);
    create function public._t2_disk_ortiqcha_token_v1(p_bayt_kun numeric, p_oy date default current_date) returns numeric language sql as $$ select round(p_bayt_kun / 1000.0, 2) $$;`);
  await db.exec(extract(disk, 'create or replace function public._t2_disk_qarz_yech_v1', 'end $function$;'));
  await db.exec(extract(disk, 'create or replace function public.t2_disk_ortiqcha_yech_v1', 'end $function$;'));
  await db.exec(`insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, izoh, operation_id) values
      (1, 100000, 'toldirish', 'x', '${u(9001)}'), (3, 100000, 'toldirish', 'x', '${u(9002)}'), (50, 1000, 'toldirish', 'x', '${u(9003)}')`);

  // ═══ 1. Obunasiz: OLD == NEW (hujjat, AI, disk) ═══
  const call = (a) => q(`select public.t2_token_sarfla_v1($1,$2,$3,$4,$5,$6) r`, [a.actor ?? 7, a.kid ?? 1, a.amal ?? 'hujjat', a.n ?? 250, a.op === undefined ? u(1) : a.op, JSON.stringify(a.meta ?? {})]).then((r) => r[0].r);
  const bosqichlar = [
    { a: { op: u(11), meta: { xesh: XESH('a'), hujjat: 'F-2' } } },
    { a: { op: u(11), meta: { xesh: XESH('a'), hujjat: 'F-2' } } },
    { a: { op: u(12), meta: { xesh: XESH('a') } } },
    { a: { op: u(13), n: 120, meta: { xesh: XESH('b') } } },
    { a: { op: u(14), amal: 'yoq_amal' } },
    { a: { op: null } },
    { a: { op: u(16), meta: { fayl_yacheykalar: [100, 200, 100], fayl_xeshlar: [XESH('c'), XESH('d'), XESH('c')] } } },
    { a: { op: u(17), meta: { fayl_yacheykalar: [100, 300], fayl_xeshlar: [XESH('c'), XESH('e')] } } },
    { a: { op: u(19), kid: 2 } },
    { a: { op: u(20), actor: 8, kid: 1 } },
    { qaytar: u(13), a: { op: u(21), n: 120, meta: { xesh: XESH('b') } } },
    { a: { op: u(22), n: 1e9 } },
  ];
  const yurgiz = async () => {
    await db.exec('begin');
    const out = [];
    try {
      for (const b of bosqichlar) {
        if (b.qaytar) await q('select public.t2_token_qaytar_v1(7,1,$1::uuid,$2::uuid,$3::text) r', [b.qaytar, u(900 + out.length), 'sinov']);
        await db.exec('savepoint sp');
        out.push(await call(b.a).then(({ kvitansiya_id, ...x }) => ({ ...x, kv: kvitansiya_id != null })).catch(async (e) => { await db.exec('rollback to sp'); return { XATO: String(e.message) }; }));
      }
      // AI: tekshir + yoz (obunasiz), balans 0 bo'lgan kompaniya 2 da tekshir
      out.push(await q('select public.t2_agent_sarf_tekshir_v1(7, 1) r').then((r) => r[0].r));
      out.push(await q('select public.t2_agent_sarf_tekshir_v1(7, 2) r').then((r) => r[0].r));
      out.push(await q(`select public.t2_agent_sarf_yoz_v1(7, 1, 'p', 'savol', 'm1', 1000, 500) r`).then((r) => r[0].r));
      // Disk: o'tgan oy yopilishi (balans yetadi / yetmaydi -> qarz) va qarz yechish
      await db.exec(`insert into public.t2_hm_xotira_oy(kompaniya_id, oy, bayt_kun, oxirgi_sana) values (1, date '2026-10-01', 5000, date '2026-10-30'), (2, date '2026-10-01', 5000, date '2026-10-30')`);
      out.push(await q(`select public.t2_disk_ortiqcha_yech_v1(date '2026-12-18') r`).then((r) => r[0].r));
      await db.exec(`insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, izoh, operation_id) values (2, 100, 'toldirish', 'x', '${u(9100)}')`);
      out.push(await q(`select holat, token::text from public.t2_hm_xotira_oy order by kompaniya_id`));
      const daftar = await q(`select kompaniya_id::int, miqdor::text, tur, amal, birlik_soni::text, (meta - 'mijoz_usd' - 'tannarx_usd') meta,
          case when amal = 'ai_sarf' then null else operation_id::text end op, bogliq_operation_id::text from public.t2_token_harakat order by kompaniya_id, tur, amal, miqdor, op`);
      const balans = await q('select k.id::int, public.t2_token_balans(k.id)::text b from public.t2_kompaniya k order by k.id');
      return { out, daftar, balans };
    } finally { await db.exec('rollback'); }
  };
  const eski = await yurgiz();
  await db.exec(yangi);
  const yangiNat = await yurgiz();
  bosqichlar.forEach((_, i) => eq(yangiNat.out[i], eski.out[i], 'OLD==NEW hujjat sarfi #' + i));
  eq(yangiNat.out.slice(bosqichlar.length), eski.out.slice(bosqichlar.length), 'OLD==NEW AI (tekshir, yoz) va disk (yopish, qarz)');
  eq(yangiNat.daftar, eski.daftar, 'OLD==NEW daftar');
  eq(yangiNat.balans, eski.balans, 'OLD==NEW balanslar');
  ok(eski.out[1].takror === true && eski.out[2].bepul_takror === true && eski.out[11].code === 'TOKEN_YETMAYDI', 'senariy qamrovi (takror, bepul, yetmaydi)');
  ok(eski.out[bosqichlar.length + 1].code === 'TOKEN_YETMAYDI', 'senariy: AI balans 0');

  const bal = async (k) => Number((await q('select public.t2_token_balans($1) b', [k]))[0].b);
  const oyna = async (uid) => (await q(`select y.* from public.t2_obuna_oyna y join public.t2_obuna_faol o on o.id = y.obuna_id where y.foydalanuvchi_id = $1 and o.holat = 'faol' order by o.id desc limit 1`, [uid]))[0];
  const holat = async (k, a) => (await q('select public.t2_obuna_holat_v1($1, $2) r', [k, a]))[0].r;
  const ber = async (reja, k, f, op, orin = 1) => (await q('select public.t2_boshqaruv_obuna_ber_v1(99, $1, $2, $3, $4, $5, $6) r', [reja, k, f, 'oylik', orin, op]))[0].r;
  const hisob = (await q(`select public.t2_token_hisobla_v2('hujjat', 250) h`))[0].h;   // X token (250 yacheyka)
  const X = Number(hisob.token);

  // ═══ 2. RPC shakli: rejalar (placeholder narx yo'q), holat (obunasiz), so'rov ═══
  const rj = (await q('select public.t2_obuna_rejalar_v1(1, 7) r'))[0].r;
  eq(rj.rejalar.map((r) => r.kod), ['bepul', 'pro', 'max', 'jamoa_pro', 'jamoa_max'], 'seed rejalar tartibi');
  ok(rj.rejalar.every((r) => r.narx_belgilandi === false && r.oylik_som === null && r.yillik_som === null), 'placeholder: narx yo\'q, sotilmaydi');
  ok(rj.rejalar.every((r) => Object.keys(r).every((k) => ['kod', 'nom', 'daraja', 'tavsif', 'oylik_som', 'yillik_som', 'narx_belgilandi', 'imkoniyatlar'].includes(k))),'rejalar javobida limit raqami yo\'q');
  eq((await holat(1, 7)), { ok: true, obuna: null, oyna_5soat: null, hafta: null, balans: await bal(1), sorov: null }, 'obunasiz holat');
  eq((await q(`select public.t2_obuna_sorov_v1(1, 7, 'pro', 'oylik', 1, $1) r`, [u(600)]))[0].r.code, 'NARX_BELGILANMAGAN', 'placeholder reja sotilmaydi');
  const saqla = (kod, l5, lh, op) => q(`select public.t2_boshqaruv_obuna_reja_saqla_v1(99, $1, $2, null, null, 100000, 1000000, $3, $4, true, null, true, $5) r`, [kod, kod.toUpperCase(), l5, lh, op]).then((r) => r[0].r);
  ok(/SUPERADMIN_KERAK/.test(await q(`select public.t2_boshqaruv_obuna_reja_saqla_v1(7, 'pro', 'Pro', null, null, 1, 1, 1, 1, true, null, true, '${u(601)}')`).then(() => '', (e) => e.message)), 'pult faqat superadmin');
  eq((await q(`select public.t2_boshqaruv_obuna_reja_saqla_v1(99, 'pro', 'Pro', null, null, 1, null, 1, 1, true, null, true, '${u(602)}') r`))[0].r.code, 'NARX_TOLIQ_EMAS', 'sotuv uchun narx/limit to\'liq');
  eq((await saqla('pro', 3 * X, 5 * X, u(603))).ok, true, 'pro narx/limit saqlandi');
  eq((await saqla('jamoa_pro', 2 * X, 10 * X, u(604))).ok, true, 'jamoa_pro saqlandi');
  const s1 = (await q(`select public.t2_obuna_sorov_v1(1, 7, 'pro', 'oylik', 1, $1) r`, [u(605)]))[0].r;
  eq([s1.ok, s1.holat], [true, 'kutilmoqda'], 'so\'rov yuborildi');
  eq((await q(`select public.t2_obuna_sorov_v1(1, 7, 'pro', 'oylik', 1, $1) r`, [u(605)]))[0].r.takror, true, 'so\'rov idempotent');
  eq((await holat(1, 7)).sorov.reja_kod, 'pro', 'holatda kutilayotgan so\'rov');
  eq((await q(`select public.t2_obuna_sorov_v1(3, 80, 'jamoa_pro', 'oylik', 2, $1) r`, [u(606)]))[0].r.code, 'RUXSAT_YOQ', 'kompaniya rejasi — faqat boss/admin');

  // ═══ 3. Superadmin tasdiqlaydi -> shaxsiy obuna faol; limit ichida balans o'zgarmaydi ═══
  const hal = (await q(`select public.t2_boshqaruv_obuna_sorov_hal_v1(99, $1, 'tasdiqlandi', null, $2) r`, [s1.sorov_id, u(607)]))[0].r;
  ok(hal.ok && hal.obuna_id > 0, 'so\'rov tasdiqlandi');
  eq((await q(`select public.t2_boshqaruv_obuna_sorov_hal_v1(99, $1, 'rad', null, $2) r`, [s1.sorov_id, u(608)]))[0].r.takror, true, 'hal idempotent');
  const b1 = await bal(1);
  const r1 = await call({ op: u(101), meta: { xesh: XESH('p'), hujjat: 'F-2' } });
  eq([r1.ok, r1.manba, r1.sarflandi, await bal(1)], [true, 'obuna', X, b1], 'limit ichida: obuna, balans o\'zgarmadi');
  const d1 = (await q(`select miqdor::numeric m, (meta->>'obuna_id')::bigint o, tur from public.t2_token_harakat where operation_id = $1`, [u(101)]))[0];
  eq([Number(d1.m), Number(d1.o), d1.tur], [-X, Number(hal.obuna_id), 'sarf'], 'daftarga yozildi (miqdor token, obuna belgisi)');
  ok(r1.kvitansiya_id != null, 'kvitansiya avvalgidek');
  eq((await call({ op: u(102), meta: { xesh: XESH('p') } })).bepul_takror, true, 'obuna bilan to\'langan mazmun ham bepul takror');
  const t1 = await call({ op: u(101), meta: { xesh: XESH('p') } });
  eq([t1.takror, Number((await oyna(7)).oyna5_sarf)], [true, X], 'operation_id takrori oynani ikki marta sanamaydi');
  const h1 = await holat(1, 7);
  eq(Object.keys(h1).sort(), ['balans', 'hafta', 'obuna', 'ok', 'oyna_5soat', 'sorov'], 'holat kalitlari (kontrakt)');
  eq([h1.oyna_5soat.foiz, h1.hafta.foiz, h1.obuna.reja_kod, h1.obuna.daraja, h1.obuna.ortiqcha_ruxsat, h1.obuna.ortiqcha_kim], [33, 20, 'pro', 'shaxsiy', false, 'shaxsiy'], 'foizlar va reja');
  ok(!/limit|sarf"/.test(JSON.stringify(h1)) && typeof h1.oyna_5soat.tiklanadi === 'string', 'holatda limit/sarf token soni yo\'q, tiklanadi ISO');
  await call({ op: u(103), meta: { xesh: XESH('q') } }); await call({ op: u(104), meta: { xesh: XESH('r') } });
  eq([(await holat(1, 7)).oyna_5soat.foiz, await bal(1)], [100, b1], '3 X: 5 soatlik oyna 100%, balans hamon o\'zgarmagan');

  // ═══ 4. Limitdan oshdi: ortiqcha yopiq -> LIMIT_TUGADI; yoqilgan -> shaxsiy ish joyi balansidan ═══
  const lt = await call({ op: u(105), meta: { xesh: XESH('s') } });
  const o7 = await oyna(7);
  eq([lt.ok, lt.code, lt.oyna], [false, 'LIMIT_TUGADI', '5soat'], 'limit tugadi');
  eq(new Date(lt.tiklanadi).getTime(), new Date(o7.oyna5_boshlandi).getTime() + 5 * 3600e3, 'tiklanadi = birinchi sarf + 5 soat');
  eq((await q(`select count(*)::int c from public.t2_token_harakat where operation_id = $1`, [u(105)]))[0].c, 0, 'LIMIT_TUGADI: daftarga yozilmadi');
  eq((await q(`select public.t2_agent_sarf_tekshir_v1(7, 1) r`))[0].r.code, 'LIMIT_TUGADI', 'AI oldindan tekshiruv: LIMIT_TUGADI');
  eq((await q(`select public.t2_obuna_ortiqcha_v1(1, 7, true, $1) r`, [u(610)]))[0].r, { ok: true, ortiqcha_ruxsat: true }, 'ortiqcha yoqildi');
  const b50 = await bal(50);
  const ot = await call({ op: u(106), meta: { xesh: XESH('t') } });
  const d6 = (await q(`select kompaniya_id::int k, meta->>'kontekst_kompaniya_id' kk, meta ? 'obuna_id' ob from public.t2_token_harakat where operation_id = $1`, [u(106)]))[0];
  eq([ot.ok, ot.manba, ot.ortiqcha, await bal(50), await bal(1)], [true, 'balans', true, b50 - X, b1], 'ortiqcha: shaxsiy ish joyi balansidan');
  eq([d6.k, d6.kk, d6.ob], [50, '1', false], 'ortiqcha qator: hamyon=shaxsiy, kontekst saqlandi');
  eq((await call({ op: u(106), meta: { xesh: XESH('t') } })).takror, true, 'ortiqcha takrori (boshqa hamyon) — OPERATION_ID_BAND emas');
  eq((await q(`select public.t2_agent_sarf_tekshir_v1(7, 1) r`))[0].r.ok, true, 'AI tekshir: ortiqcha yoqilgan, hamyonda token bor');
  await q(`select public.t2_obuna_ortiqcha_v1(1, 7, false, $1)`, [u(611)]);

  // ═══ 5. Oyna tiklanishi: 5 soat va hafta ═══
  await db.exec(`update public.t2_obuna_oyna set oyna5_boshlandi = now() - interval '6 hours' where foydalanuvchi_id = 7`);
  const r5 = await call({ op: u(107), meta: { xesh: XESH('u') } });
  const o7b = await oyna(7);
  eq([r5.manba, Number(o7b.oyna5_sarf), Number(o7b.hafta_sarf)], ['obuna', X, 4 * X], '5 soat o\'tdi: yangi oyna, haftalik davom etadi');
  await db.exec(`update public.t2_obuna_oyna set oyna5_boshlandi = now() - interval '6 hours', hafta_sarf = 5 * ${X} where foydalanuvchi_id = 7`);
  eq([(await call({ op: u(108), meta: { xesh: XESH('v') } })).oyna, (await holat(1, 7)).hafta.foiz], ['hafta', 100], 'haftalik limit tugadi (5 soatlik bo\'sh)');
  const hb = (await q(`select (public._t2_obuna_hafta_boshi_v1(boshlandi, now()) + interval '7 days') t from public.t2_obuna_faol where id = $1`, [hal.obuna_id]))[0].t;
  eq(new Date((await holat(1, 7)).hafta.tiklanadi).getTime(), hb.getTime(), 'haftalik tiklanish = obuna boshidan davriy 7 kun');
  await db.exec(`update public.t2_obuna_faol set boshlandi = now() - interval '8 days' where id = ${hal.obuna_id}`);
  eq((await call({ op: u(109), meta: { xesh: XESH('w') } })).manba, 'obuna', 'yangi hafta: oyna tiklandi');
  eq(Number((await oyna(7)).hafta_sarf), X, 'haftalik sarf yangi davrdan');

  // ═══ 6. Qaytarish: oyna tiklanadi, balans o'zgarmaydi ═══
  const bq = await bal(1);
  eq((await q(`select public.t2_token_qaytar_v1(7, 1, $1, $2, 'xato') r`, [u(109), u(612)]))[0].r.ok, true, 'obuna sarfi qaytarildi');
  eq([Number((await oyna(7)).oyna5_sarf), Number((await oyna(7)).hafta_sarf), await bal(1)], [0, 0, bq],'qaytarish: oyna tiklandi, balans o\'zgarmadi');

  // ═══ 7. Kompaniya o'rni vs shaxsiy ═══
  const kob = await ber('jamoa_pro', 3, null, u(620), 1);
  eq((await ber('jamoa_pro', 3, null, u(620), 1)).takror, true, 'obuna berish idempotent');
  const b3 = await bal(3);
  const k8 = await call({ actor: 8, kid: 3, op: u(201), meta: { xesh: XESH('k') } });
  eq([k8.manba, await bal(3)], ['obuna', b3], 'kompaniya rejasi: a\'zo 8 o\'rin oldi');
  const k80 = await call({ actor: 80, kid: 3, op: u(202), meta: { xesh: XESH('l') } });
  eq([k80.manba, await bal(3)], [undefined, b3 - X], 'o\'rin tugadi, shaxsiy reja yo\'q -> obunasiz (kompaniya balansi, avvalgidek)');
  await ber('pro', null, 81, u(621));
  const k81 = await call({ actor: 81, kid: 3, op: u(203), meta: { xesh: XESH('m') } });
  eq([k81.manba, await bal(3)], ['obuna', b3 - X], 'o\'rinsiz a\'zo — o\'z shaxsiy rejasi');
  eq((await holat(3, 8)).obuna, { reja_kod: 'jamoa_pro', nom: 'JAMOA_PRO', daraja: 'kompaniya', davr: 'oylik', tugaydi: (await holat(3, 8)).obuna.tugaydi, ortiqcha_ruxsat: false, ortiqcha_kim: 'kompaniya', boshqara_oladi: true }, 'kompaniya holati');
  eq((await holat(3, 81)).obuna.daraja, 'shaxsiy', 'o\'rinsiz a\'zoda shaxsiy reja');
  eq((await q(`select public.t2_obuna_ortiqcha_v1(3, 81, true, $1) r`, [u(622)]))[0].r.ok, true, 'shaxsiy ortiqcha — egasi o\'zi');
  await db.exec(`update public.t2_obuna_oyna set oyna5_sarf = 2 * ${X} where obuna_id = ${kob.obuna_id}`);
  eq((await q(`select public.t2_obuna_ortiqcha_v1(3, 8, true, $1) r`, [u(623)]))[0].r.ok, true, 'kompaniya ortiqcha — boss');
  const k8b = await call({ actor: 8, kid: 3, op: u(204), meta: { xesh: XESH('n') } });
  eq([k8b.ortiqcha, await bal(3)], [true, b3 - 2 * X], 'kompaniya rejasi ortiqchasi — kompaniya balansidan');

  // ═══ 8. AI yozish: obuna oynasidan (balans o'zgarmaydi), oyna to'lgan bo'lsa ham majburiy (javob berilgan) ═══
  const ba = await bal(1);
  const ai = (await q(`select public.t2_agent_sarf_yoz_v1(7, 1, 'p', 'savol', 'm1', 1000, 500) r`))[0].r;
  const da = (await q(`select miqdor::numeric m, meta ? 'obuna_id' ob from public.t2_token_harakat where amal = 'ai_sarf' order by id desc limit 1`))[0];
  eq([await bal(1), Number(da.m), da.ob], [ba, -Number(ai.token), true], 'AI sarfi obuna oynasida, token soni (narx) o\'zgarmagan');

  // ═══ 9. Bekor qilingan obuna -> avvalgi xatti-harakat ═══
  eq((await q(`select public.t2_boshqaruv_obuna_bekor_v1(99, $1, 'sinov tugadi', $2) r`, [hal.obuna_id, u(630)]))[0].r.holat, 'bekor', 'obuna bekor');
  const bz = await bal(1);
  const rz = await call({ op: u(301), meta: { xesh: XESH('z') } });
  eq([rz.manba, await bal(1)], [undefined, bz - X], 'bekordan keyin — balansdan (avvalgidek)');
  eq((await holat(1, 7)).obuna, null, 'holat: obuna yo\'q');

  // ═══ 10. Acceptance va rollback (balans saqlanadi) ═══
  await db.exec(acceptance); checks++;
  const oldin = await q('select k.id::int, public.t2_token_balans(k.id)::text b from public.t2_kompaniya k order by k.id');
  await db.exec(rollback);
  eq(await q('select k.id::int, public.t2_token_balans(k.id)::text b from public.t2_kompaniya k order by k.id'), oldin, 'rollback: balanslar o\'zgarmadi');
  eq((await q(`select to_regclass('public.t2_obuna_faol') r`))[0].r, null, 'rollback: jadvallar ketdi');
  ok(!(await q(`select pg_get_functiondef('public.t2_token_sarfla_v1(bigint,bigint,text,numeric,uuid,jsonb)'::regprocedure) d`))[0].d.includes('_t2_obuna'), 'rollback: sarfla eski tanasi');
  ok((await call({ op: u(401), meta: { xesh: XESH('y') } })).ok, 'rollback: sarf ishlaydi');
  console.log(`obuna-limit-pglite: OK (${checks} tekshiruv)`);
} finally { await db.close?.(); }
