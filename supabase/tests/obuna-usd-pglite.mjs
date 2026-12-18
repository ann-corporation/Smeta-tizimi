// OBUNA-USD-YUK-20261218 (20270212009600) — pglite: obuna narxi USD da, limit narxdan (formula), kompaniya narxi = baza + yuk.
// Isbotlar: (1) obunasiz holat O'ZGARMAGAN (009500 holati vs 009600 holati: hujjat, AI, disk sarfi, daftar, balans); (2) USD -> so'm (usd_kurs), QQS alohida;
// (3) limit formulasi (haftalik = USD x kurs / token_som / 4.33 x k, 5 soatlik = haftalik / 4), qo'lda qiymat ustun; (4) yuk hisobi (a'zo, obyekt, disk, sarf),
// kesh (bir marta o'lchanadi), kvota va ortiq birlik narxi, boss/admin cheklovi; (5) pult faqat superadmin; (6) acceptance va rollback.
// Barcha qiymatlar SINTETIK (sinov kursi, sinov narxlari). REAL migratsiya matnlari; faqat tashqi chegara (a'zolik, audit, AI katalogi, Disk hajmi) — fixture.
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
const NEW2 = '20270212009600_t2_obuna_usd_yuk_v1';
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
const rollback1 = await sql(M + NEW + '.rollback.sql');
const yangi2 = await sql(M + NEW2 + '.sql');
const acceptance2 = await sql(M + NEW2 + '.acceptance.sql');
const NEW3 = '20270212009700_t2_obuna_tarif_tahrir_v1';
const yangi3 = await sql(M + NEW3 + '.sql');
const acceptance3 = await sql(M + NEW3 + '.acceptance.sql');
const rollback3 = await sql(M + NEW3 + '.rollback.sql');
const rollback2 = await sql(M + NEW2 + '.rollback.sql');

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
    create function public._t2_agent_oy_sarfi_v1(k bigint) returns numeric language sql as $$ select 0::numeric $$;
    create function public._t2_pul_yaxlit_v1(a numeric) returns numeric language sql immutable as $$ select round(a, 2) $$;`);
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

  await db.exec(yangi);   // 009500: obuna + oyna (ASOS holat)
  // Yuk o'lchovlari uchun tashqi chegara (fixture): obyektlar, Disk xizmati hajmi (_t2_hm_kvota_v1 — haqiqiy funksiya o'z migratsiyasida)
  await db.exec(`create table public.t2_obyekt(id bigint generated always as identity primary key, kompaniya_id bigint, holat text default 'faol');
    create table public.t2_disk_fixture(kompaniya_id bigint primary key, bayt bigint);
    create function public._t2_hm_kvota_v1(p_kompaniya bigint, p_egasi bigint) returns jsonb language sql stable as
      $$ select jsonb_build_object('ishlatilgan', coalesce((select bayt from public.t2_disk_fixture where kompaniya_id = p_kompaniya), 0)) $$;
    alter table public.t2_token_sozlama add column if not exists qqs_foiz numeric default 12;
    update public.t2_token_sozlama set qqs_foiz = 12 where id = 1;`);

  const call = (a) => q(`select public.t2_token_sarfla_v1($1,$2,$3,$4,$5,$6) r`, [a.actor ?? 7, a.kid ?? 1, a.amal ?? 'hujjat', a.n ?? 250, a.op === undefined ? u(1) : a.op, JSON.stringify(a.meta ?? {})]).then((r) => r[0].r);
  const bal = async (k) => Number((await q('select public.t2_token_balans($1) b', [k]))[0].b);
  const holat = async (k, a) => (await q('select public.t2_obuna_holat_v1($1, $2) r', [k, a]))[0].r;

  // Obunasiz senariy: sarf (hujjat, takror, bepul), AI tekshir/yoz, disk yopish -> natija + daftar + balans (har safar rollback)
  const senariy = async () => {
    await db.exec('begin');
    try {
      const out = [];
      for (const a of [{ op: u(11), meta: { xesh: XESH('a') } }, { op: u(11), meta: { xesh: XESH('a') } }, { op: u(12), meta: { xesh: XESH('a') } },
        { op: u(13), n: 120, meta: { xesh: XESH('b') } }, { op: u(14), amal: 'yoq_amal' }, { op: u(22), n: 1e9 }, { op: u(20), actor: 8, kid: 1 }]) {
        await db.exec('savepoint sp');
        out.push(await call(a).then(({ kvitansiya_id, ...x }) => ({ ...x, kv: kvitansiya_id != null })).catch(async (e) => { await db.exec('rollback to sp'); return { XATO: String(e.message) }; }));
      }
      out.push(await q('select public.t2_agent_sarf_tekshir_v1(7, 1) r').then((r) => r[0].r));
      out.push(await q(`select public.t2_agent_sarf_yoz_v1(7, 1, 'p', 'savol', 'm1', 1000, 500) r`).then((r) => r[0].r));
      await db.exec(`insert into public.t2_hm_xotira_oy(kompaniya_id, oy, bayt_kun, oxirgi_sana) values (1, date '2026-10-01', 5000, date '2026-10-30')`);
      out.push(await q(`select public.t2_disk_ortiqcha_yech_v1(date '2026-12-18') r`).then((r) => r[0].r));
      const daftar = await q(`select kompaniya_id::int, miqdor::text, tur, amal, (meta - 'mijoz_usd' - 'tannarx_usd') meta, case when amal = 'ai_sarf' then null else operation_id::text end op
          from public.t2_token_harakat order by kompaniya_id, tur, amal, miqdor, op`);
      return { out, daftar, balans: await q('select k.id::int, public.t2_token_balans(k.id)::text b from public.t2_kompaniya k order by k.id') };
    } finally { await db.exec('rollback'); }
  };

  // ═══ 0. 009500 holatida (eski) obunasiz natija — 009600 dan keyin AYNAN shunday bo'lishi kerak ═══
  const eski = await senariy();
  ok(eski.out[1].takror === true && eski.out[2].bepul_takror === true, 'senariy qamrovi (takror, bepul)');
  await db.exec(yangi2);
  eq(await senariy(), eski, 'obunasiz: 009600 dan keyin hujjat, AI, disk sarfi va daftar AYNAN avvalgidek');

  // ═══ 1. Narx USD da; so'm = USD x usd_kurs; QQS ustiga ═══
  const kurs = 12700;
  const rj = (await q('select public.t2_obuna_rejalar_v1(1, 7) r'))[0].r;
  eq(rj.rejalar.map((r) => r.kod), ['bepul', 'oddiy', 'kuchli', 'ekotizim', 'jamoa_oddiy', 'jamoa_kuchli', 'jamoa_ekotizim'], 'faol rejalar (eski pro/max nofaol)');
  eq(rj.rejalar.slice(0, 4).map((r) => [r.oylik_som, r.yillik_som]), [[0, 0], [5 * kurs, 48 * kurs], [20 * kurs, 192 * kurs], [100 * kurs, 960 * kurs]], 'USD 0 / 5 / 20 / 100 -> so\'m; yillik = oylik x 12 x 0.8');
  ok(!JSON.stringify(rj).includes('usd'), 'mijoz javobida USD kaliti yo\'q (faqat so\'m)');
    eq(rj.qqs_foiz, 12, 'QQS ustiga (alohida maydon)');
  ok(rj.rejalar.every((r) => r.narx_belgilandi === true), 'narx qo\'yilgan rejalar sotuvda');
  eq((await q(`select kod from public.t2_obuna_reja where not faol order by kod`)).map((r) => r.kod), ['jamoa_max', 'jamoa_pro', 'max', 'pro'], 'eski placeholderlar nofaol, o\'chirilmagan');
  await db.exec(`update public.t2_token_sozlama set usd_kurs = 10000 where id = 1`);
  eq((await q('select public.t2_obuna_rejalar_v1(1, 7) r'))[0].r.rejalar[1].oylik_som, 50000, 'kurs o\'zgarsa so\'m ham o\'zgaradi (USD saqlanadi)');
  await db.exec(`update public.t2_token_sozlama set usd_kurs = ${kurs} where id = 1`);
  eq((await q(`select public.t2_obuna_sorov_v1(1, 7, 'pro', 'oylik', 1, $1) r`, [u(600)]))[0].r.code, 'REJA_TOPILMADI', 'nofaol/eski reja sotilmaydi');
  eq((await q(`select public.t2_obuna_sorov_v1(1, 7, 'bepul', 'oylik', 1, $1) r`, [u(601)]))[0].r.code, 'BEPUL_REJA', 'bepul reja so\'rovi kerak emas');
  const s1 = (await q(`select public.t2_obuna_sorov_v1(1, 7, 'oddiy', 'yillik', 1, $1) r`, [u(602)]))[0].r;
  eq([s1.ok, s1.holat], [true, 'kutilmoqda'], 'USD narxli reja so\'rovi');

  // ═══ 2. Limit narxdan: haftalik = USD x kurs / token_som / 4.33 x k; 5 soatlik = haftalik / 4 ═══
  const pult = async () => (await q('select public.t2_boshqaruv_obuna_usd_v1(99) r'))[0].r;
  const lim = async (kod) => (await pult()).limitlar.find((x) => x.kod === kod);
  const h5 = Math.round(5 * kurs / 100 / 4.33 * 100) / 100;
  eq([Number((await lim('oddiy')).limit_hafta), Number((await lim('oddiy')).limit_5soat)], [h5, Math.round(h5 / 4 * 100) / 100], 'oddiy: limit formuladan');
  eq(Number((await lim('kuchli')).limit_hafta), Math.round(20 * kurs / 100 / 4.33 * 100) / 100, 'kuchli: 4 baravar');
  eq(Number((await lim('jamoa_oddiy')).limit_hafta), h5, 'kompaniya rejasi: har a\'zo asosi (limit_asos_usd) bilan');
  ok((await lim('bepul')).limit_hafta === null, 'bepul ($0): limit yo\'q (obuna qoplamaydi)');
  eq((await q(`select public.t2_boshqaruv_obuna_sozlama_saqla_v1(99, 2, 4.33, 6, $1) r`, [u(610)]))[0].r.ok, true, 'k = 2 (pult)');
  eq(Number((await lim('oddiy')).limit_hafta), Math.round(5 * kurs / 100 / 4.33 * 2 * 100) / 100, 'k=2: haftalik 2 baravar');
  await q(`select public.t2_boshqaruv_obuna_sozlama_saqla_v1(99, 1, 4.33, 6, $1)`, [u(611)]);
  // qo'lda qiymat formuladan ustun
  eq((await q(`select public.t2_boshqaruv_obuna_narx_saqla_v1(99, 'oddiy', 5, null, null, 7, null, true, $1) r`, [u(612)]))[0].r.yillik_usd, 48, 'yillik default = oylik x 12 x 0.8');
  eq([Number((await lim('oddiy')).limit_5soat), Number((await lim('oddiy')).limit_hafta)], [7, h5], 'qo\'lda 5 soatlik limit — o\'sha qiymat, haftalik formuladan');
  await q(`select public.t2_boshqaruv_obuna_narx_saqla_v1(99, 'oddiy', 5, 48, null, null, null, true, $1)`, [u(613)]);

  // Obuna haqiqatan formula bilan ishlaydi: X token 5 soatlik limitga sig'adi, ketma-ket ikkinchisi sig'maydi
  let N = 250, X = 0;
  for (const n of [40, 60, 80, 100, 120, 150, 200, 250]) { X = Number((await q(`select public.t2_token_hisobla_v2('hujjat', $1) h`, [n]))[0].h.token); N = n; if (X <= h5 / 4 && 2 * X > h5 / 4) break; }
  ok(X > 0 && X <= h5 / 4 && 2 * X > h5 / 4, 'senariy: bitta sarf 5 soatlik limitga sig\'adi, ikkita sig\'maydi (X=' + X + ', 5s=' + h5 / 4 + ')');
  const hal = (await q(`select public.t2_boshqaruv_obuna_sorov_hal_v1(99, $1, 'tasdiqlandi', null, $2) r`, [s1.sorov_id, u(620)]))[0].r;
  const b1 = await bal(1);
  const r1 = await call({ op: u(101), n: N, meta: { xesh: XESH('p') } });
  eq([r1.ok, r1.manba, await bal(1)], [true, 'obuna', b1], 'USD obuna: limit ichida balans o\'zgarmadi');
  const r2 = await call({ op: u(102), n: N, meta: { xesh: XESH('q') } });
  eq([r2.ok, r2.code, await bal(1)], [false, 'LIMIT_TUGADI', b1], 'formula limiti to\'ldi');
  const h = await holat(1, 7);
  eq(Object.keys(h).sort(), ['balans', 'hafta', 'obuna', 'ok', 'oyna_5soat', 'sorov'], 'holat kalitlari o\'zgarmadi');
  ok(h.oyna_5soat.foiz > 0 && !/limit|usd|som"/.test(JSON.stringify(h.oyna_5soat)), 'mijozga faqat foiz va vaqt');

  // ═══ 3. Kompaniya: baza + yuk ═══
  await q(`select public.t2_boshqaruv_obuna_ber_v1(99, 'jamoa_oddiy', 3, null, 'oylik', 5, $1)`, [u(630)]);
  await db.exec(`insert into public.t2_obyekt(kompaniya_id) select 3 from generate_series(1, 4); insert into public.t2_obyekt(kompaniya_id, holat) values (3, 'bekor'), (1, 'faol');
    insert into public.t2_disk_fixture values (3, ${700 * 1048576}), (1, 5);`);
  const yh = async (k, a, kod = null) => (await q('select public.t2_obuna_yuk_hisob_v1($1, $2, $3) r', [k, a, kod]))[0].r;
  const y0 = await yh(3, 8);
  eq([y0.ok, y0.reja_kod, y0.obuna_faol, y0.baza_som], [true, 'jamoa_oddiy', true, 15 * kurs], 'kompaniya hisobi: faol reja bazasi');
  eq(y0.yuk, { azo: 3, obyekt: 4, disk_mb: 700, oylik_sarf: Number(y0.yuk.oylik_sarf) }, 'yuk: faqat faol a\'zo/obyekt; disk MB');
  eq([y0.qoshimcha, y0.jami_som, y0.qqs_foiz], [[], 15 * kurs, 12], 'kvota ichida: faqat baza (so\'m = USD x kurs, QQS alohida)');
  eq(Object.keys(y0).sort(), ['baza_som', 'jami_som', 'keshdan', 'kvota', 'nom', 'obuna_faol', 'ok', 'qoshimcha', 'qqs_foiz', 'reja_kod', 'yuk'], 'javob kalitlari (kontrakt; USD yo\'q)');
  ok(!JSON.stringify(y0).includes('usd'), 'yuk javobida USD yo\'q');
  eq(y0.keshdan, false, 'kesh yo\'q: jonli o\'lchandi (yozilmadi)');
  eq((await q('select count(*)::int c from public.t2_obuna_yuk_kesh'))[0].c, 0, 'stable RPC yozmaydi');
  eq((await q('select public.t2_obuna_yuk_kesh_yangila_v1(3) r'))[0].r.yangilandi, 1, 'kesh yangilandi');
  // yuk oshadi: 2 a'zo, 5 obyekt, disk 1800 MB (kvota 1000, qadam 500 -> 2 qadam)
  await db.exec(`insert into public.t2_azolik(kompaniya_id, foydalanuvchi_id, rol, holat) values (3, 7, 'pto', 'faol'), (3, 99, 'pto', 'faol');
    insert into public.t2_obyekt(kompaniya_id) select 3 from generate_series(1, 4);
    update public.t2_disk_fixture set bayt = ${1800 * 1048576} where kompaniya_id = 3`);
  const yKesh = await yh(3, 8);
  eq([yKesh.keshdan, yKesh.jami_som], [true, 15 * kurs], 'BIR MARTA hisoblandi: kesh muddatida yuk o\'zgarsa ham natija o\'zgarmaydi');
  await q('select public.t2_obuna_yuk_kesh_yangila_v1(3, true)');
  const y1 = await yh(3, 8);
  eq(y1.yuk.azo, 5, 'a\'zolar'); eq(y1.yuk.obyekt, 8, 'obyektlar'); eq(y1.yuk.disk_mb, 1800, 'disk');
  const qosh = Object.fromEntries(y1.qoshimcha.map((x) => [x.ulchov, x]));
  eq([qosh.azo.birlik_soni, qosh.azo.som, qosh.obyekt.birlik_soni, qosh.obyekt.som, qosh.disk_mb.birlik_soni, qosh.disk_mb.som], [2, 8 * kurs, 3, 6 * kurs, 2, 2 * kurs], 'ortiq birliklar x narx: 2x4, 3x2, 2x1');
  eq([y1.jami_som, y1.keshdan], [(15 + 8 + 6 + 2) * kurs, true], 'jami = baza + qo\'shimcha; so\'m = USD x kurs');
  // boshqa tarif ustida kalkulyator
  const yk = await yh(3, 8, 'jamoa_kuchli');
  eq([yk.reja_kod, yk.obuna_faol, yk.baza_som, yk.jami_som], ['jamoa_kuchli', false, 60 * kurs, 60 * kurs], 'kalkulyator: tanlangan reja (kvota katta)');
  eq((await yh(3, 8, 'oddiy')).code, 'REJA_TOPILMADI', 'shaxsiy reja kompaniya hisobiga kirmaydi');
  eq((await yh(3, 80)).code, 'RUXSAT_YOQ', 'faqat boss/admin');
  eq((await yh(3, 99)).ok, true, 'superadmin ko\'radi');
  await db.exec(`update public.t2_obuna_yuk_narx set qadam_usd = 3 where reja_kod = 'jamoa_oddiy' and ulchov = 'azo'`);
  eq((await yh(3, 8)).jami_som, (15 + 6 + 6 + 2) * kurs, 'pultdagi birlik narxi o\'zgarsa hisob ham o\'zgaradi');
  eq((await q(`select public.t2_boshqaruv_obuna_yuk_saqla_v1(99, 'jamoa_oddiy', 'azo', 3, 1, 4, $1) r`, [u(640)]))[0].r.ok, true, 'pult: yuk narxi saqlandi');
  eq((await q(`select public.t2_boshqaruv_obuna_yuk_saqla_v1(99, 'oddiy', 'azo', 3, 1, 4, $1) r`, [u(641)]))[0].r.code, 'REJA_TOPILMADI', 'pult: faqat kompaniya rejasi');
  eq((await q(`select public.t2_boshqaruv_obuna_yuk_saqla_v1(99, 'jamoa_oddiy', 'azo', -1, 1, 4, $1) r`, [u(642)]))[0].r.code, 'QIYMAT_NOTOGRI', 'pult: manfiy rad');
  ok(/SUPERADMIN_KERAK/.test(await q(`select public.t2_boshqaruv_obuna_yuk_saqla_v1(7, 'jamoa_oddiy', 'azo', 3, 1, 4, '${u(643)}')`).then(() => '', (e) => e.message)), 'pult yozuvi faqat superadmin');
  ok(/SUPERADMIN_KERAK/.test(await q(`select public.t2_boshqaruv_obuna_usd_v1(7)`).then(() => '', (e) => e.message)), 'pult o\'qishi faqat superadmin');
  eq((await q(`select public.t2_boshqaruv_obuna_narx_saqla_v1(99, 'jamoa_oddiy', null, null, null, null, null, true, $1) r`, [u(644)]))[0].r.code, 'NARX_TOLIQ_EMAS', 'narx yo\'q bo\'lsa sotuvga qo\'yib bo\'lmaydi');
  // sarf yuki: oylik sarf daftardan (disk xotirasi kirmaydi)
  ok(Number(y1.yuk.oylik_sarf) >= 0, 'oylik sarf o\'lchandi');

  // ═══ 3b. 009700: tarifning barcha parametri bitta amalda ═══
  await db.exec(yangi3);
  let opN = 700;
  const saqla = async (t, actor = 99) => (await q('select public.t2_boshqaruv_obuna_tarif_saqla_v1($1, $2, $3) r', [actor, JSON.stringify(t), u(opN++)]))[0].r;
  const reja = async (kod) => (await q('select * from public.t2_obuna_reja where kod = $1', [kod]))[0];
  const T = { kod: 'oddiy', nom: 'Oddiy 2', tavsif: 'yangi', oylik_usd: 6, yillik_usd: null, limit_5soat: 1000, limit_hafta: 3000, narx_belgilandi: true, faol: true, tartib: 21, imkoniyatlar: ['bir', 'ikki'] };
  eq([(await saqla(T)).ok, (await reja('oddiy')).nom, Number((await reja('oddiy')).yillik_usd), (await reja('oddiy')).imkoniyatlar, (await reja('oddiy')).tartib],
    [true, 'Oddiy 2', 57.6, ['bir', 'ikki'], 21], 'tarif: nom, imkoniyat, tartib, yillik default saqlandi');
  eq([Number((await lim('oddiy')).limit_5soat), Number((await lim('oddiy')).limit_hafta)], [1000, 3000], 'tarif: yangi limit kuchda');
  eq((await call({ op: u(103), n: N, meta: { xesh: XESH('r') } })).manba, 'obuna', 'limit oshirilgach faol obuna darhol davom etadi');
  eq((await saqla({ ...T, limit_5soat: 5000 })).code, 'LIMIT_ZID', '5 soatlik > haftalik rad');
  eq((await saqla({ ...T, oylik_usd: -1 })).code, 'MANFIY_QIYMAT', 'manfiy rad');
  eq((await saqla({ ...T, oylik_usd: null })).code, 'NARX_TOLIQ_EMAS', 'narxsiz sotuv rad');
  eq((await saqla({ ...T, yuk: [{ ulchov: 'azo', kvota: 1, qadam: 1, qadam_usd: 1 }] })).code, 'YUK_FAQAT_KOMPANIYA', 'shaxsiy tarifda yuk yo\'q');
  eq((await saqla({ ...T, yangi: true, daraja: 'shaxsiy' })).code, 'KOD_BAND', 'mavjud kod ustidan yangi ochilmaydi');
  eq((await saqla({ ...T, kod: 'yoq_tarif' })).code, 'REJA_TOPILMADI', 'noma\'lum tarif jim ochilmaydi');
  const J = { kod: 'jamoa_sinov', yangi: true, daraja: 'kompaniya', nom: 'Jamoa Sinov', oylik_usd: 30, limit_5soat: 10, limit_hafta: 20, narx_belgilandi: true };
  eq((await saqla({ ...J, yuk: [{ ulchov: 'azo', kvota: 1, qadam: 0, qadam_usd: 1 }] })).code, 'YUK_NOTOGRI', 'noto\'g\'ri yuk rad');
  eq(await reja('jamoa_sinov'), undefined, 'rad bo\'lganda hech narsa yozilmadi');
  eq((await saqla({ ...J, yuk: [{ ulchov: 'azo', kvota: 1, qadam: 1, qadam_usd: 2 }] })).ok, true, 'yangi kompaniya tarifi ochildi');
  eq((await yh(3, 8, 'jamoa_sinov')).jami_som, (30 + 4 * 2) * kurs, 'yangi tarif hisobda ishlaydi (5 a\'zo, kvota 1)');
  ok(/SUPERADMIN_KERAK/.test(await saqla(T, 7).then(() => '', (e) => e.message)), 'tarif tahriri faqat superadmin');
  eq((await q(`select count(*)::int c from public.t2_audit_jurnal where amal = 'obuna_tarif_saqla'`))[0].c, 2, 'faqat muvaffaqiyatli saqlashlar auditda');
  await db.exec(acceptance3); checks++;
  await db.exec(rollback3);
  eq((await q(`select to_regprocedure('public.t2_boshqaruv_obuna_tarif_saqla_v1(bigint,jsonb,uuid)') r`))[0].r, null, 'rollback 009700: funksiya ketdi');

  // ═══ 4. Acceptance va rollback ═══
  await db.exec(acceptance2); checks++;
  const oldin = await q('select k.id::int, public.t2_token_balans(k.id)::text b from public.t2_kompaniya k order by k.id');
  await db.exec(rollback2);
  eq(await q('select k.id::int, public.t2_token_balans(k.id)::text b from public.t2_kompaniya k order by k.id'), oldin, 'rollback 009600: balanslar o\'zgarmadi');
  eq((await q(`select to_regclass('public.t2_obuna_yuk_kesh') a, to_regclass('public.t2_obuna_yuk_narx') b, to_regclass('public.t2_obuna_sozlama') c`))[0], { a: null, b: null, c: null }, 'rollback: yuk jadvallari ketdi');
  eq((await q(`select count(*)::int c from information_schema.columns where table_name = 't2_obuna_reja' and column_name in ('oylik_usd', 'yillik_usd', 'limit_asos_usd')`))[0].c, 0, 'rollback: USD ustunlari ketdi');
  ok(!(await q(`select pg_get_functiondef('public._t2_obuna_yech_v1(bigint,bigint,numeric,boolean,boolean)'::regprocedure) d`))[0].d.includes('_t2_obuna_limit_v1'), 'rollback: helper eski tanasi');
  const await_kods = (await q('select public.t2_obuna_rejalar_v1(1, 7) r'))[0].r.rejalar.map((r) => r.kod);
  ok(['bepul', 'pro', 'max', 'jamoa_pro', 'jamoa_max'].every((k) => (await_kods).includes(k)), 'rollback: eski rejalar qaytdi');
  // 009500 holati: avvalgi limit ustunlari bilan ishlaydi
  eq((await holat(1, 7)).ok, true, 'rollback: holat ishlaydi');
  await db.exec(rollback1);
  eq((await q(`select to_regclass('public.t2_obuna_faol') r`))[0].r, null, 'to\'liq rollback: obuna jadvallari ketdi');
  console.log(`obuna-usd-pglite: OK (${checks} tekshiruv)`);
} finally { await db.close?.(); }
