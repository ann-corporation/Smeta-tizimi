// T2-BITIM-ESHIK — 20270212003900_t2_bitim_eshik_v1 pglite qabul testi (prodga TEGMAYDI). Haqiqiy migratsiyalar yuklanadi.
// Isbot: (1) taklif havolasi orqali hisobsiz odam FAQAT shu bitimga kiradi, summani va boshqa bitimni ko'rmaydi;
// (2) imzo/javob/o'z ma'lumotini yuklash bepul va idempotent; (3) da'vo -> to'liq kompaniya tomoni; (4) «Yangi bitim»; (5) backfill idempotent.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/bitim-eshik-pglite.mjs
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = (f) => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8');
const extract = (src, start, ends) => {
  const i = src.indexOf(start); assert.ok(i >= 0, 'topilmadi: ' + start);
  let best = -1, bl = 0;
  for (const e of ends) { const j = src.indexOf(e, i); if (j >= 0 && (best < 0 || j < best)) { best = j; bl = e.length; } }
  assert.ok(best > 0, "oxiri yo'q: " + start);
  return src.slice(i, best + bl);
};
const q = async (t, p = []) => (await db.query(t, p)).rows;
const one = async (t, p = []) => (await q(t, p))[0];
const call = async (fn, ...a) => (await one(`select public.${fn}(${a.map((_, i) => '$' + (i + 1)).join(',')}) as r`, a)).r;
const denied = async (fn, ...a) => { await assert.rejects(() => call(fn, ...a), (e) => /faol a'zosi emas|ruxsat|42501/.test(String(e.message) + (e.code || ''))); };
const xesh = (s) => createHash('sha256').update(s).digest('hex');
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text unique, ism text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, faol boolean not null default true, turi text not null default 'tashkilot');
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint references public.t2_foydalanuvchi(id),
    kompaniya_id bigint references public.t2_kompaniya(id), rol text not null, holat text not null default 'faol');
  create table public.t2_obyekt(id bigint generated always as identity primary key, kompaniya_id bigint, nom text, tur text, hudud text, manzil text,
    holat text default 'faol', loyiha_id bigint, yakuniy_qabul_sana date);
  create table public.t2_obyekt_foydalanuvchi_ruxsat(id bigint generated always as identity primary key, obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, nom text, holat text default 'faol',
    summa_bez_nds numeric, zakazchik_kompaniya_id bigint, zakazchik_toliq_nom text);
  create table public.t2_shartnoma_bog(id bigint generated always as identity primary key, obyekt_id bigint, shartnoma_id bigint, holat text default 'faol');
  create table public.t2_shartnoma_tomon(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, rol text,
    tomon_kompaniya_id bigint, nom text, tartib integer);
  create table public.t2_tomon_aloqa(id bigint generated always as identity primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint,
    taklif_rol text, qabul_rol text, turi text default 'shartnoma', nom text, qabul_nom text, holat text default 'faol');
  create table public.t2_tomon_resurs(kalit text primary key, amallar text[], faol boolean default true);
  insert into public.t2_tomon_resurs values ('shartnoma_xulosa','{korish}',true),('f2','{korish,tafsilot}',true),('tolov_holati','{korish}',true);
  create table public.t2_tomon_grant(id bigint generated always as identity primary key, aloqa_id bigint, beruvchi_kompaniya_id bigint, oluvchi_kompaniya_id bigint,
    resurs text, amallar text[] default '{korish}', loyiha_id bigint, obyekt_id bigint, shartnoma_id bigint, holat text default 'faol');
  create table public.t2_tomon_vakolat(id bigint generated always as identity primary key, aloqa_id bigint, vakil_kompaniya_id bigint, beruvchi_kompaniya_id bigint,
    obyekt_id bigint, resurslar text[], amallar text[], holat text default 'faol');
  create table public.t2_akt(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, shartnoma_id bigint, tur text, holat text);
  create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, summa numeric, holat text default 'faol');
  create table public.t2_tomon_tolov(id bigint generated always as identity primary key, aloqa_id bigint, obyekt_id bigint, summa numeric, holat text);
  create table public.t2_sub_topshiriq(id bigint generated always as identity primary key, kompaniya_id bigint, sub_kompaniya_id bigint, aloqa_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_sub_akt(id bigint generated always as identity primary key, kompaniya_id bigint, sub_kompaniya_id bigint, aloqa_id bigint, obyekt_id bigint, holat text);
  create table public.t2_buyurtma(id bigint generated always as identity primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, aloqa_id bigint, obyekt_id bigint, holat text);
  create table public.t2_lab_sinov_sorov(murojaat_id bigint primary key, kompaniya_id bigint, lab_kompaniya_id bigint, obyekt_id bigint, natija text, protokol_raqam text);
  -- Stublar: audit; DB limit (haqiqiysi t2_kirish_limit jadvali bilan, bu yerda doim ruxsat).
  create function public.t2_audit_yoz(a bigint, b text, c text, d bigint, e text, f text, g bigint) returns void language sql as $$ select $$;
  create table public.lim_log(tur text, kalit text, maks integer);
  create function public._t2_kirish_limit_v1(p_tur text, p_kalit text, p_oyna interval, p_max integer) returns boolean language sql as $$ insert into public.lim_log values (p_tur, p_kalit, p_max); select true $$;
`);
await db.exec(extract(await sql('20260914120000_t2_platforma_superadmin_context_v1.sql'), 'create or replace function public.t2_platforma_superadmin(', ['\n$$;']));
await db.exec(extract(await sql('20260905150000_t2_actor_azo_tekshir_for_share_regression_fix.sql'), 'create or replace function public.t2_actor_kompaniya_azo_tekshir(', ['\nend $function$;']));
// Ruxsat stub: company.read / document.write = faol a'zo; company.member.manage = boss/admin/rahbar (haqiqiy funksiya kabi 42501).
await db.exec(`create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language plpgsql as $$
  begin
    perform public.t2_actor_kompaniya_azo_tekshir(p_k, p_a);
    if p_p = 'company.member.manage' and not exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and holat = 'faol' and rol in ('boss','admin','rahbar')) then
      raise exception 'ruxsat yo''q' using errcode = '42501';
    end if;
  end $$;`);
await db.exec(extract(await sql('20261108000000_t2_ekotizim_f1_yadro_v1.sql'), 'create or replace function public._t2_obyekt_doira_ok(', ['\nend $$;']));
const nazorat = await sql('20261218300000_t2_nazorat_uch_tur_v1.sql');
await db.exec(extract(nazorat, 'create or replace function public._t2_tomon_ruxsat_togri(', ['\n$f$;']));
await db.exec(extract(nazorat, 'create or replace function public.t2_tomon_ruxsat_bor(', ['\n$f$;']));

const user = async (l) => (await one('insert into public.t2_foydalanuvchi(login, ism) values ($1,$1) returning id', [l])).id;
const komp = async (nom) => (await one('insert into public.t2_kompaniya(nom) values ($1) returning id', [nom])).id;
const azo = async (u, k, rol) => { await q('insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values ($1,$2,$3)', [u, k, rol]); };

const PLAT = await komp('Platforma'), NT = await komp('NEW TIMES'), DIR = await komp('Direksiya'), BET = await komp('Beton MChJ'), BEG = await komp('Begona'), SNV = await komp('SINOV — test');
const uSuper = await user('super'), uNT = await user('nt_boss'), uUsta = await user('nt_usta'), uBet = await user('bet_boss'), uBeg = await user('beg_boss'), uDir = await user('dir_boss');
await azo(uSuper, PLAT, 'superadmin'); await azo(uNT, NT, 'boss'); await azo(uUsta, NT, 'usta'); await azo(uBet, BET, 'boss'); await azo(uBeg, BEG, 'boss'); await azo(uDir, DIR, 'boss');
const OB = (await one(`insert into public.t2_obyekt(kompaniya_id, nom, tur) values ($1,'Amfiteatr','bino') returning id`, [NT])).id;
const OBX = (await one(`insert into public.t2_obyekt(kompaniya_id, nom) values ($1,'Begona obyekt') returning id`, [BEG])).id;
const SH = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom, summa_bez_nds) values ($1,'№3','Amfiteatr majmuasi', 1234567.89) returning id`, [NT])).id;
const SH2 = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom, summa_bez_nds, zakazchik_toliq_nom) values ($1,'№5','1-lot', 777000, 'DKS Direksiya (tashqi)') returning id`, [NT])).id;
const SHS = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom, summa_bez_nds) values ($1,'SINOV-1','SINOV test shartnoma', 1) returning id`, [NT])).id;
const SH3 = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom, summa_bez_nds, zakazchik_toliq_nom) values ($1,'№9','Yangi shartnoma', 5, 'Yangi buyurtmachi') returning id`, [NT])).id;
await q('insert into public.t2_shartnoma_bog(obyekt_id, shartnoma_id) values ($1,$2),($1,$3),($1,$4)', [OB, SH, SH2, SHS]);
const aDir = (await one(`insert into public.t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol) values ($1,$2,'pudratchi','zakazchik') returning id`, [NT, DIR])).id;
await q(`insert into public.t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, shartnoma_id) values ($1,$2,$3,'shartnoma_xulosa',$4)`, [aDir, NT, DIR, SH]);

await db.exec(await sql('20270212001900_t2_bitim_reestr_v1.sql'));
await db.exec(await sql('20270212003900_t2_bitim_eshik_v1.sql'));
await db.exec(await sql('20270212003900_t2_bitim_eshik_v1.sql')); // qayta qo'llash xavfsiz
await db.exec(await sql('20270212003900_t2_bitim_eshik_v1.acceptance.sql'));
ok('migratsiya + qayta qo\'llash + acceptance (rollback)');

// 1. Grantlar
for (const f of ['t2_bitim_eshik_kir_v1(text,text,text,bigint,bigint,text)', 't2_bitim_eshik_ol_v1(text)', 't2_bitim_yangi_v1(bigint,bigint,text,text,text,bigint[],bigint,text,uuid)']) {
  const r = await one(`select has_function_privilege('anon','public.${f}','execute') a, has_function_privilege('authenticated','public.${f}','execute') u, has_function_privilege('service_role','public.${f}','execute') s`);
  assert.deepEqual([r.a, r.u, r.s], [false, false, true], f);
}
ok('RPC lar faqat service_role');

// 2. Backfill (superadmin), dry-run avval; ikkinchi yurish idempotent
let r = await call('t2_bitim_backfill_v1', uSuper, NT, true, null);
assert.equal(r.yangi, 3); assert.equal((await one('select count(*)::int c from public.t2_bitim')).c, 0, 'dry-run yozmaydi');
const op1 = randomUUID();
r = await call('t2_bitim_backfill_v1', uSuper, NT, false, op1);
assert.equal(r.yangi, 3); assert.equal(r.tomon_qatorlari, 6);
r = await call('t2_bitim_backfill_v1', uSuper, NT, false, randomUUID());
assert.equal(r.yangi, 0); assert.equal(r.tomon_qatorlari, 0);
assert.equal((await one('select count(*)::int c from public.t2_bitim')).c, 3);
const B = async (sh) => (await one(`select id from public.t2_bitim where manba_jadval='t2_shartnoma' and manba_id=$1`, [sh])).id;
const B1 = await B(SH), B2 = await B(SH2), B3 = await B(SH3);
ok('backfill: dry-run yozmaydi, 3 bitim + 6 tomon, qayta yurish yangi=0 (idempotent), SINOV chiqarilgan');

// 3. Taklif yaratish: faqat boss; faol (kompaniya) buyurtmachisi bor bitimda kutilayotgan tomon yo'q
const tok = 'tok-' + randomUUID(), tokX = xesh(tok), op2 = randomUUID();
await denied('t2_bitim_taklif_yarat_v1', uUsta, NT, B2, tokX, 'havola', 168, randomUUID());
await denied('t2_bitim_taklif_yarat_v1', uBeg, NT, B2, tokX, 'havola', 168, randomUUID());
assert.equal((await call('t2_bitim_taklif_yarat_v1', uNT, NT, B1, xesh('x1'), 'havola', 168, randomUUID())).code, 'KUTILAYOTGAN_TOMON_YOQ');
assert.equal((await call('t2_bitim_taklif_yarat_v1', uNT, NT, B2, 'noto\'g\'ri', 'havola', 168, randomUUID())).code, 'NOTOGRI');
assert.equal((await call('t2_bitim_taklif_yarat_v1', uNT, NT, B2, tokX, 'sms', 168, randomUUID())).code, 'USUL_YOPIQ');
r = await call('t2_bitim_taklif_yarat_v1', uNT, NT, B2, tokX, 'havola', 168, op2);
assert.equal(r.ok, true); assert.equal(r.tomon_rol, 'buyurtmachi'); assert.match(r.tomon_nom, /DKS Direksiya/);
assert.equal((await call('t2_bitim_taklif_yarat_v1', uNT, NT, B2, tokX, 'havola', 168, op2)).takror, true);
assert.equal((await call('t2_bitim_taklif_yarat_v1', uNT, NT, B2, xesh('boshqa'), 'havola', 168, op2)).code, 'OPERATION_ID_BOSHQA');
assert.equal((await one('select token_xesh from public.t2_bitim_taklif where bitim_id=$1', [B2])).token_xesh, tokX);
assert.equal((await q(`select 1 from public.t2_bitim_taklif where token_xesh like '%tok-%'`)).length, 0, 'xom token saqlanmaydi');
ok('taklif: faqat boss, bitta faol, takror o\'sha, bazada faqat xesh');

// 4. Mehmon kirishi
assert.equal((await call('t2_bitim_eshik_kir_v1', xesh('yoq'), xesh('s0'), 'Ali Valiyev', null, null, null)).code, 'TAKLIF_YOQ');
assert.equal((await call('t2_bitim_eshik_kir_v1', tokX, xesh('s0'), ' ', null, null, null)).code, 'ISM_KERAK');
const sess = 'sess-' + randomUUID(), sessX = xesh(sess);
r = await call('t2_bitim_eshik_kir_v1', tokX, sessX, 'Ali Valiyev', null, null, null);
assert.equal(r.ok, true); assert.equal(r.bitim_id, B2); assert.equal(r.tomon_rol, 'buyurtmachi');
let o = await call('t2_bitim_eshik_ol_v1', sessX);
assert.equal(o.ok, true); assert.equal(o.bitim.id, B2); assert.equal(o.mehmon.rol, 'buyurtmachi');
assert.ok(o.bitim.tomonlar.some((t) => /DKS Direksiya/.test(t.nom)));
assert.doesNotMatch(JSON.stringify(o), /summa|777000|1234567/, 'mehmon summani ko\'rmaydi');
assert.doesNotMatch(JSON.stringify(o), /№3|№9|Yangi shartnoma/, 'boshqa bitim ko\'rinmaydi');
assert.equal((await call('t2_bitim_eshik_ol_v1', xesh('begona-sessiya'))).code, 'SESSIYA_YOQ');
ok('mehmon: faqat shu bitim, summasiz, begona sessiya yo\'q');

// 5. Kartalar: a'zo imzo so'raydi, mehmon imzolaydi (bepul, idempotent); mehmon imzo so'ray olmaydi
const kop = randomUUID();
r = await call('t2_bitim_karta_qosh_v1', uNT, NT, B2, 'kelishuv', 'imzo', 'Shartnomaga ilova imzosi', 'DS 1/1 ni imzolang', null, 'buyurtmachi', null, kop);
assert.equal(r.ok, true); const KI = r.karta_id;
assert.equal((await call('t2_bitim_karta_qosh_v1', uNT, NT, B2, 'kelishuv', 'imzo', 'Shartnomaga ilova imzosi', 'DS 1/1 ni imzolang', null, 'buyurtmachi', null, kop)).takror, true);
assert.equal((await one('select count(*)::int c from public.t2_bitim_karta where bitim_id=$1', [B2])).c, 1);
assert.equal((await call('t2_bitim_karta_qosh_v1', uNT, NT, B2, 'kelishuv', 'imzo', 'Kimdan?', null, null, null, null, randomUUID())).code, 'IMZO_KIMDAN');
await denied('t2_bitim_karta_qosh_v1', uBeg, NT, B2, 'ijro', 'xabar', 'Salom', null, null, null, null, randomUUID());
assert.equal((await call('t2_bitim_karta_qosh_v1', uBeg, BEG, B2, 'ijro', 'xabar', 'Salom', null, null, null, null, randomUUID())).code, 'TOPILMADI');
assert.equal((await call('t2_bitim_eshik_karta_qosh_v1', sessX, 'kelishuv', 'imzo', 'Men imzo so\'rayman', null, null, null, randomUUID())).code, 'RUXSAT_YOQ');
assert.equal((await call('t2_bitim_eshik_karta_amal_v1', sessX, KI, 'korildi')).code, 'IMZO_KERAK');
r = await call('t2_bitim_eshik_karta_amal_v1', sessX, KI, 'imzola');
assert.equal(r.ok, true);
r = await call('t2_bitim_eshik_karta_amal_v1', sessX, KI, 'imzola');
assert.equal(r.takror, true);
let kk = (await call('t2_bitim_eshik_ol_v1', sessX)).kartalar.find((x) => x.id === KI);
assert.equal(kk.holat, 'bajarildi'); assert.match(kk.bajardi_nom, /Ali Valiyev/);
assert.equal(kk.bajardi_usul, 'havola', 'mehmon imzosi tasdiqlanmagan (havola orqali) deb saqlanadi');
const kop2 = randomUUID();
r = await call('t2_bitim_eshik_karta_qosh_v1', sessX, 'ijro', 'yuklama', 'Yetkazish hajmi', 'Bugun 12 m3', { hajm: 12, birlik: 'm3' }, null, kop2);
assert.equal(r.ok, true);
assert.equal((await call('t2_bitim_eshik_karta_qosh_v1', sessX, 'ijro', 'yuklama', 'Yetkazish hajmi', 'Bugun 12 m3', { hajm: 12 }, null, kop2)).takror, true);
const KH = (await call('t2_bitim_karta_qosh_v1', uNT, NT, B2, 'ijro', 'hujjat', 'Chizma', 'ko\'ring', null, 'buyurtmachi', null, randomUUID())).karta_id;
assert.equal((await call('t2_bitim_eshik_karta_qosh_v1', sessX, 'ijro', 'javob', 'Qabul qildim', 'ok', null, KH, randomUUID())).ok, true);
assert.equal((await q('select holat from public.t2_bitim_karta where id=$1', [KH]))[0].holat, 'bajarildi');
const KX = (await call('t2_bitim_karta_qosh_v1', uNT, NT, B2, 'ijro', 'xabar', 'Ijrochiga', null, null, 'ijrochi', null, randomUUID())).karta_id;
assert.equal((await call('t2_bitim_eshik_karta_amal_v1', sessX, KX, 'korildi')).code, 'SIZ_EMAS');
ok('kartalar: imzo/ko\'rildi/yuklama/javob mehmon uchun bepul; idempotent; ijro/imzo so\'rovi faqat a\'zoda; SIZ_EMAS');

// 6. Suhbat: tomon ko'radi, begona ko'rmaydi; takliflar/mehmonlar faqat egasiga
const s = await call('t2_bitim_suhbat_v1', uNT, NT, B2);
assert.equal(s.ok, true); assert.ok(s.kartalar.length >= 4); assert.equal(s.mehmonlar.length, 1); assert.equal(s.takliflar.length, 1);
assert.equal((await call('t2_bitim_suhbat_v1', uBeg, BEG, B2)).code, 'TOPILMADI');
ok('suhbat: faqat tomon; begona TOPILMADI');

// 7. Da'vo (claim): beton kompaniyasi (boss) mehmon o'rnini oladi
await denied('t2_bitim_mehmon_talab_v1', uUsta, NT, sessX);
assert.equal((await call('t2_bitim_mehmon_talab_v1', uNT, NT, sessX)).code, 'O_ZI_TOMON');
r = await call('t2_bitim_mehmon_talab_v1', uDir, DIR, sessX);
assert.equal(r.ok, true); assert.equal(r.bitim_id, B2);
assert.equal((await call('t2_bitim_mehmon_talab_v1', uDir, DIR, sessX)).takror, true);
assert.equal((await call('t2_bitim_mehmon_talab_v1', uBet, BET, sessX)).code, 'SESSIYA_YOQ', 'da\'vodan keyin eski sessiya boshqa kompaniya uchun yaroqsiz');
assert.equal((await call('t2_bitim_suhbat_v1', uDir, DIR, B2)).ok, true, 'da\'vodan keyin to\'liq tomon');
assert.equal((await call('t2_bitim_eshik_kir_v1', tokX, xesh('s9'), 'Boshqa', null, null, null)).code, 'TAKLIF_YOQ');
assert.equal((await call('t2_bitim_eshik_ol_v1', sessX)).code, 'SESSIYA_YOQ', 'da\'vodan keyin mehmon sessiyalari yopiladi');
assert.equal((await q('select holat from public.t2_bitim_mehmon where bitim_id=$1', [B2]))[0].holat, 'chiqgan');
ok('da\'vo: tomon o\'rni kompaniyaga o\'tadi, taklif ishlatildi, ikkinchi da\'vo/begona rad');

// 8. Yangi bitim (mustaqil) + muddat/bekor
await denied('t2_bitim_yangi_v1', uUsta, NT, 'yetkazib_berish', 'Beton yetkazish', 'Beton MChJ', [OB], null, 'havola', randomUUID());
assert.equal((await call('t2_bitim_yangi_v1', uNT, NT, 'yetkazib_berish', 'Beton yetkazish', 'Beton MChJ', [OBX], null, 'havola', randomUUID())).code, 'OBYEKT_BEGONA');
assert.equal((await call('t2_bitim_yangi_v1', uNT, NT, 'yetkazib_berish', 'Beton yetkazish', 'B', [OB], null, 'havola', randomUUID())).code, 'QARSHI_NOM_KERAK');
assert.equal((await call('t2_bitim_yangi_v1', uNT, NT, 'yetkazib_berish', 'X', 'Beton MChJ', [OB], null, 'havola', randomUUID())).code, 'NOM_KERAK');
assert.equal((await call('t2_bitim_yangi_v1', uNT, NT, 'subpudrat', 'Sub', 'Sub MChJ', [OB], null, 'sms', randomUUID())).code, 'USUL_YOPIQ');
assert.equal((await call('t2_bitim_yangi_v1', uNT, NT, 'yetkazib_berish', null, 'Beton MChJ', [], SH2, 'havola', randomUUID())).code, 'FAQAT_PUDRAT');
assert.equal((await call('t2_bitim_yangi_v1', uNT, NT, 'pudrat', null, 'Direksiya', [], SH2, 'havola', randomUUID())).code, 'ALLAQACHON');
const op3 = randomUUID();
r = await call('t2_bitim_yangi_v1', uNT, NT, 'yetkazib_berish', 'Beton yetkazish №1', 'Beton MChJ', [OB], null, 'telegram', op3);
assert.equal(r.ok, true); const BM = r.bitim_id; assert.equal(r.qarshi_rol, 'ijrochi');
assert.equal((await call('t2_bitim_yangi_v1', uNT, NT, 'yetkazib_berish', 'Beton yetkazish №1', 'Beton MChJ', [OB], null, 'telegram', op3)).takror, true);
assert.equal((await q(`select count(*)::int c from public.t2_bitim where manba_jadval='mustaqil'`))[0].c, 1);
let ro = (await call('t2_bitim_royxat_v1', uNT, NT, OB)).bitimlar.find((x) => x.id === BM);
assert.equal(ro.nom, 'Beton yetkazish №1'); assert.equal(ro.mening_rolim, 'buyurtmachi'); assert.equal(ro.qarshi_tomon, 'Beton MChJ'); assert.equal(ro.holat_chizigi.joriy, 'kelishuv');
assert.equal((await call('t2_bitim_royxat_v1', uBeg, BEG, null)).bitimlar.length, 0);
// yangi shartnomadan bitim (pudrat, mavjud shartnoma, reestrda yo'q) — SH3 backfill'da bor edi; yangisi:
const SH4 = (await one(`insert into public.t2_shartnoma(kompaniya_id, raqam, nom, summa_bez_nds) values ($1,'№10','Boshqa', 9) returning id`, [NT])).id;
r = await call('t2_bitim_yangi_v1', uNT, NT, 'pudrat', null, 'Yangi Direksiya', [], SH4, 'havola', randomUUID());
assert.equal(r.ok, true); assert.equal(r.qarshi_rol, 'buyurtmachi');
// mehmon imzosi qadamni yopadi
const tok3 = 'tok3-' + randomUUID(); assert.equal((await call('t2_bitim_taklif_yarat_v1', uNT, NT, BM, xesh(tok3), 'telegram', 24, randomUUID())).ok, true);
const sess3 = xesh('sess3-' + randomUUID());
assert.equal((await call('t2_bitim_eshik_kir_v1', xesh(tok3), sess3, null, 777001, 555001, null)).ok, true);
const tgR = await call('t2_bitim_eshik_kir_v1', xesh(tok3), xesh('sess3b'), null, 777001, 555001, null); // telegram qayta /start: yangi sessiya
assert.equal(tgR.takror, true);
assert.equal((await call('t2_bitim_eshik_ol_v1', sess3)).code, 'SESSIYA_YOQ', 'eski sessiya almashtirildi');
const sess3b = xesh('sess3b');
const KM = (await call('t2_bitim_karta_qosh_v1', uNT, NT, BM, 'kelishuv', 'imzo', 'Shartnoma', null, null, 'ijrochi', null, randomUUID())).karta_id;
assert.equal((await call('t2_bitim_eshik_karta_amal_v1', sess3b, KM, 'imzola')).ok, true);
ro = (await call('t2_bitim_royxat_v1', uNT, NT, OB)).bitimlar.find((x) => x.id === BM);
assert.equal(ro.holat_chizigi.joriy, 'kelishuv', 'mehmon (havola) imzosi qadamni YOPMAYDI - tasdiqlanmagan');
const KM2 = (await call('t2_bitim_karta_qosh_v1', uNT, NT, BM, 'kelishuv', 'imzo', 'A\'zo imzosi', null, null, 'buyurtmachi', null, randomUUID())).karta_id;
assert.equal((await call('t2_bitim_karta_amal_v1', uNT, NT, BM, KM2, 'imzola')).ok, true);
ro = (await call('t2_bitim_royxat_v1', uNT, NT, OB)).bitimlar.find((x) => x.id === BM);
assert.equal(ro.holat_chizigi.joriy, 'ijro'); assert.equal(ro.holat_chizigi.qadamlar[0].bajarildi, true);
assert.equal((await q('select bajardi_usul from public.t2_bitim_karta where id=$1', [KM2]))[0].bajardi_usul, 'hisob');
// bekor: mehmon chiqariladi
assert.equal((await call('t2_bitim_taklif_bekor_v1', uNT, NT, BM)).chiqarilgan_mehmon, 1);
assert.equal((await call('t2_bitim_eshik_ol_v1', sess3b)).code, 'SESSIYA_YOQ');
await denied('t2_bitim_taklif_bekor_v1', uUsta, NT, BM);
// muddati o'tgan taklif
const tok4 = xesh('tok4'); assert.equal((await call('t2_bitim_taklif_yarat_v1', uNT, NT, BM, tok4, 'havola', 1, randomUUID())).ok, true);
await q(`update public.t2_bitim_taklif set muddat = now() - interval '1 minute' where token_xesh = $1`, [tok4]);
assert.equal((await call('t2_bitim_eshik_kir_v1', tok4, xesh('s4'), 'Vali', null, null, null)).code, 'TAKLIF_YOQ');
ok('yangi bitim: mustaqil/shartnomadan, validatsiya, idempotent, faqat hisobli imzo qadamni yopadi, bekor mehmonni chiqaradi, muddat');

// 9. M2: sessiya taklifga bog'liq; yangi havola / da'vo / chiqarish mehmonlarni yopadi
const tok5 = 'tok5-' + randomUUID();
assert.equal((await call('t2_bitim_taklif_yarat_v1', uNT, NT, BM, xesh(tok5), 'havola', 24, randomUUID())).ok, true);
const sA = xesh('sA'), sB = xesh('sB'), sC = xesh('sC');
for (const [sx, ism] of [[sA, 'Mehmon A'], [sB, 'Mehmon B'], [sC, 'Mehmon C']]) assert.equal((await call('t2_bitim_eshik_kir_v1', xesh(tok5), sx, ism, null, null, 'ip1')).ok, true);
// bitta mehmonni egasi chiqaradi
const mB = (await one('select id from public.t2_bitim_mehmon where sessiya_xesh=$1', [sB])).id;
await denied('t2_bitim_mehmon_chiqar_v1', uUsta, NT, BM, mB);
assert.equal((await call('t2_bitim_mehmon_chiqar_v1', uBeg, BEG, BM, mB)).code, 'TOPILMADI');
assert.equal((await call('t2_bitim_mehmon_chiqar_v1', uNT, NT, BM, mB)).ok, true);
assert.equal((await call('t2_bitim_eshik_ol_v1', sB)).code, 'SESSIYA_YOQ');
assert.equal((await call('t2_bitim_eshik_ol_v1', sA)).ok, true);
assert.equal((await call('t2_bitim_mehmon_chiqar_v1', uNT, NT, BM, mB)).code, 'TOPILMADI', 'qayta chiqarib bo\'lmaydi');
// taklif muddati o'tsa sessiya ham o'ladi
await q('update public.t2_bitim_taklif set muddat = now() - interval \'1 minute\' where token_xesh = $1', [xesh(tok5)]);
assert.equal((await call('t2_bitim_eshik_ol_v1', sA)).code, 'SESSIYA_YOQ', 'muddati o\'tgan taklif sessiyani ham yopadi');
await q('update public.t2_bitim_taklif set muddat = now() + interval \'1 hour\' where token_xesh = $1', [xesh(tok5)]);
assert.equal((await call('t2_bitim_eshik_ol_v1', sA)).ok, true);
// yangi havola yaratilsa eski havoladagi mehmonlar chiqadi
assert.equal((await call('t2_bitim_taklif_yarat_v1', uNT, NT, BM, xesh('tok6'), 'havola', 24, randomUUID())).ok, true);
assert.equal((await call('t2_bitim_eshik_ol_v1', sA)).code, 'SESSIYA_YOQ'); assert.equal((await call('t2_bitim_eshik_ol_v1', sC)).code, 'SESSIYA_YOQ');
ok('M2: sessiya taklifga bog\'liq (muddat), yangi havola/da\'vo/chiqarish mehmonlarni yopadi');

// 10. L3: limit kalitlari va kvotalar
await q('delete from public.lim_log');
assert.equal((await call('t2_bitim_eshik_kir_v1', xesh('tasodifiy-' + randomUUID()), xesh('sz'), 'Ali Valiyev', null, null, null)).code, 'TAKLIF_YOQ');
const lg = await q('select tur, kalit, maks from public.lim_log');
assert.equal(lg.filter((x) => x.tur === 'bitim_eshik_kir').length, 0, 'tasodifiy token limit qatori yaratmaydi');
assert.deepEqual(lg.map((x) => [x.tur, x.kalit, x.maks]), [['bitim_eshik_ip', 'ip-yoq', 400]], 'IP yo\'q bo\'lsa ham zaxira kalit bilan limit');
// mehmon kvotasi: faqat o'ziniki
const tok7 = 'tok7-' + randomUUID();
assert.equal((await call('t2_bitim_taklif_yarat_v1', uNT, NT, BM, xesh(tok7), 'havola', 24, randomUUID())).ok, true);
const s1 = xesh('s1'), s2 = xesh('s2');
assert.equal((await call('t2_bitim_eshik_kir_v1', xesh(tok7), s1, 'Birinchi', null, null, 'ip2')).ok, true);
assert.equal((await call('t2_bitim_eshik_kir_v1', xesh(tok7), s2, 'Ikkinchi', null, null, 'ip2')).ok, true);
for (let i = 0; i < 60; i++) assert.equal((await call('t2_bitim_eshik_karta_qosh_v1', s1, 'ijro', 'xabar', 'Spam ' + i, null, null, null, randomUUID())).ok, true);
assert.equal((await call('t2_bitim_eshik_karta_qosh_v1', s1, 'ijro', 'xabar', 'Spam 61', null, null, null, randomUUID())).code, 'LIMIT');
assert.equal((await call('t2_bitim_eshik_karta_qosh_v1', s2, 'ijro', 'xabar', 'Salom', null, null, null, randomUUID())).ok, true, 'boshqa mehmon / bitim kvotasi to\'lmagan');
assert.equal((await call('t2_bitim_karta_qosh_v1', uNT, NT, BM, 'ijro', 'xabar', 'A\'zo xabari', null, null, null, null, randomUUID())).ok, true, 'a\'zo kvotasiga mehmon spami ta\'sir qilmaydi');
ok('L3: tasodifiy token limit qatori yaratmaydi, IP zaxira kalit, mehmon kvotasi faqat o\'ziniki');

console.log(`BITIM-ESHIK pglite: ${n} blok o'tdi`);
await db.close();
