// NAMUNA OBYEKT HAQIQIY JAMLARGA KIRMAYDI (20270303111000) va ESKI NAMUNA ALMASHADI (20270303110000). Prodga TEGMAYDI.
// Hamma migratsiya yuklangan toza bazada bitta haqiqiy obyektli kompaniya: har hisobot (1) namunasiz, (2) namuna bor + eski kod, (3) namuna bor + yangi kod.
// Talab: (3) = (1) - namuna bitta ham son, sanoq, ogohlantirish yoki narxni o'zgartirmaydi; (2) da esa farq bor (sinov sezgirligi isboti).
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/namuna-jamisiz-pglite.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';
import { oqi } from './lib/migratsiya-yuklash.mjs';

const { PGlite } = await import(process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const mig = (nom, t = '') => readFileSync(new URL(`../migrations/${nom}${t}.sql`, import.meta.url), 'utf8');
const RESURS = '20270303110000_t2_namuna_resurslar_v1', JAMISIZ = '20270303111000_t2_namuna_jamisiz_v1';
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rad = async (s) => { try { await db.exec('begin; ' + s); } catch (e) { return e.message; } finally { await db.exec('rollback'); } return null; };
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270303109999' });
/* Prod tartibi: 20261017100629 dagi import tanasi nomi almashtirilgandan keyin qo'llangan. */
const it = oqi('20261017100629_t2_individual_permission_constructor_v2.sql');
const ib = it.indexOf('CREATE OR REPLACE FUNCTION public.t2_smeta_import_bulk_unlocked_v1('); let tana = it.slice(ib, it.indexOf('$body$', ib));
tana = tana.replace("public.t2_kat_birlik(x->>'birlik', x->>'nom')) end,", () => "case when (x->>'tur') = 'ob' then 'ОБ' else public.t2_kat_birlik(x->>'birlik', x->>'nom') end) end,");
await db.exec(tana);
/* Prodda bor, repoda manbasi yo'q (yoki asos ro'yxatida yo'q) bog'liqliklar: kichik o'rinbosarlar; signal ishlab chiqaruvchi - prod tanasi. */
await db.exec(`
create or replace function public.t2_kat_birlik(p_birlik text, p_nom text) returns text language sql immutable as $$ select case when upper(coalesce(p_birlik,'')) like '%ЧЕЛ%' then 'ЧЕЛ' when upper(coalesce(p_birlik,'')) like '%МАШ%' then 'МАШ' else 'МАТ' end $$;
create or replace function public.t2_manba_belgila(text) returns void language sql as $$ select $$;
create or replace function public.t2_signal_producer_apply(p_kompaniya_id bigint, p_entity_type text, p_entity_id text, p_signal_type text, p_severity text, p_title text, p_manba text, p_manba_id text, p_active boolean, p_details jsonb default '{}'::jsonb, p_due_at timestamptz default null) returns bigint language plpgsql security definer set search_path=public, pg_temp as $f$
declare
  v_operation_id uuid;
  v_entity_id text := coalesce(nullif(p_entity_id, ''), 'kompaniya:' || p_kompaniya_id::text);
  v_signal_id bigint;
begin
  v_operation_id := md5(format('t2-signal-producer:%s:%s:%s:%s', p_kompaniya_id, p_signal_type, p_manba, p_manba_id))::uuid;
  if p_active then
    v_signal_id := public.t2_signal_emit(
      p_kompaniya_id, p_entity_type, v_entity_id, p_signal_type, p_severity,
      p_title, p_manba, v_operation_id, p_manba_id, p_details, p_due_at);
    return v_signal_id;
  end if;
  perform public.t2_signal_resolve(p_kompaniya_id, v_operation_id);
  return null;
end;
$f$;
create or replace function public.t2_yashirin_mi(p_nom text) returns boolean language sql immutable as $$ SELECT upper(coalesce(p_nom,'')) ~* ('ЗЕМЛЯ|ФУНДАМЕНТ|АРМАТУР|ГИДРОИЗОЛ|ЗАСЫПК|СВАЙ|БЕТОН|КЛАДК|ЗАКЛАДН|ПОДГОТОВ|УСТРОЙСТВО ОСНОВ|УТЕПЛЕН|МОНОЛИТ|ИЗОЛЯЦ|ГРУНТОВ|ПРОКЛАДК|ШТУКАТУР|СКРЫТ') $$;
create view public.t2_loyiha_royxat as SELECT id,kompaniya_id,nom,izoh,hudud,byudjet,holat,versiya,yaratildi, COALESCE((SELECT jsonb_agg(jsonb_build_object('obyekt_id', o.id, 'obyekt_nom', o.nom) ORDER BY o.nom) FROM t2_obyekt o WHERE o.loyiha_id = l.id), '[]'::jsonb) AS obyektlar, (SELECT count(*) FROM t2_obyekt o WHERE o.loyiha_id = l.id) AS obyekt_soni, '[]'::jsonb AS qatnashchilar FROM t2_loyiha l WHERE holat <> 'bekor';
create view public.t2_bux_umumiy as select id kompaniya_id, 0::numeric jami_tolangan, 0::numeric jami_debitor, 0::numeric jami_xarajat, 0::numeric sof_natija from t2_kompaniya;
create view public.t2_aosr_coverage as SELECT qator_id, obyekt_id, nom, kod, birlik, kat, fakt_hajm, t2_yashirin_mi(nom) AS yashirin, (EXISTS (SELECT 1 FROM t2_aosr_bog b JOIN t2_aosr a ON a.id = b.aosr_id AND a.holat <> 'bekor' WHERE b.qator_id = h.qator_id)) AS akt_bor FROM t2_qator_holat h WHERE fakt_hajm > 0 AND tur = ANY (ARRAY['bl','mat','ob']);`);

const HISOBOTLAR = [
  ['boss_decision', `select to_jsonb(public.t2_boss_decision_v1(900,1))`],
  ['boss_dashboard', `select to_jsonb(public.t2_boss_dashboard_v1(900,1))`],
  ['rahbar_pult', `select to_jsonb(public.t2_rahbar_pult_v1(900,1))`],
  ['mindmap (butun)', `select to_jsonb(public.t2_mindmap_grafi(900))`],
  ['bux_pnl', `select to_jsonb(public.t2_bux_kompaniya_pnl_v1(900,1,date_trunc('year',current_date)::date,current_date,null))`],
  ['narx_dinamika', `select to_jsonb(public.t2_narx_dinamika_rahbar_v1(900,1,current_date,10))`],
  ['akt_reestr', `select to_jsonb(public.t2_akt_reestr_kompaniya_v1(900,1,null))`],
  ['moslash', `select coalesce(jsonb_agg(to_jsonb(z)),'[]') from public._t2_moslash_hisob_v1(900) z`],
  ['mutaxassis', `select to_jsonb(public._t2_mutaxassis_statistika(1))`],
  ['kutilmoqda', `select to_jsonb(public._t2_kutilmoqda_asos(900,1,50,0,null))`],
  ['raqam_nazorat', `select to_jsonb(public.t2_kesh_raqam_nazorat_v1(900,1,null,50))`],
  ['pto_qarz', `select to_jsonb(public.t2_kesh_pto_qarz_v1(900,1,null,50))`],
  ['aosr_yetishmaydi', `select to_jsonb(public.t2_aosr_yetishmaydi_v1(1,900))`],
  ['bot_f2_kesh', `select coalesce(jsonb_agg(to_jsonb(z)),'[]') from public._t2_bot_f2_kesh_v1(900) z`],
  ['prorab_bugun', `select to_jsonb(public.t2_prorab_bugun_v1(1,900))`],
  ['ish_joylarim', `select to_jsonb(public.t2_ish_joylarim_v1(1))`],
  ['hujjat_paket_nomzod', `select to_jsonb(public.t2_hujjat_paket_nomzod_v1(1,900,'{}'))`],
  ['narx_tajriba', `select to_jsonb(public.t2_narx_tajriba_v1(1,900,(select jsonb_agg(distinct jsonb_build_object('resurs',nom_key||'|'||birlik_key)) from t2_qator where kompaniya_id=900 and nom ilike 'Кирпич%')))`],
  ['narx_anomaliya', `select to_jsonb(public.t2_narx_anomaliya_v1(1,900,null,50,1.1,1.1,1.1))`],
  ['narx_nazorat_smeta', `select coalesce(jsonb_agg(to_jsonb(z)),'[]') from public._t2_narx_nazorat_smeta_v1(900,null,current_date) z`],
  ['resurs_narx_taklif', `select to_jsonb(public.t2_resurs_narx_taklif_v1((select id from t2_obyekt where kompaniya_id=900 and not namuna limit 1),1,'[{"i":1,"nom":"Кирпич керамический","birlik":"ТЫС.ШТ"},{"i":2,"nom":"Перемычка железобетонная","birlik":"ШТ"}]'))`],
  ['resurs_qidir', `select to_jsonb(public.t2_resurs_qidir_v1((select id from t2_obyekt where kompaniya_id=900 and not namuna limit 1),1,'Кирпич',null))`],
  ['ish_turi_qidir', `select to_jsonb(public.t2_ish_turi_qidir_v1((select id from t2_obyekt where kompaniya_id=900 and not namuna limit 1),1,'Кладка'))`],
  ['agent_qidiruv', `select to_jsonb(public.t2_agent_qidiruv_v1(1,900,null,array['кирпич'],null))`],
  ['yb_narx', `select coalesce(jsonb_agg(to_jsonb(z)),'[]') from public._t2_yb_narx_asos(900,true) z`],
  ['agent_fakt', `select to_jsonb(public.t2_agent_fakt_v1(1,900,array['obyektlar','smeta_pul','f2_fakt_pul','hajm'],null))`],
  ['ai_umumiy', `select to_jsonb(z) from (select jsonb_agg(to_jsonb(q)) z from (select public.t2_ai_umumiy(900)) q) w`],
  ['ai_faktlar', `select to_jsonb(public._t2_ai_faktlar_v1('kunlik_nazoratchi',900,null))`],
  ['ai_bolaklar', `select jsonb_build_array(public._t2_ai_bolaklar_v1('hujjat_tekshiruvchi',900,'{}'),public._t2_ai_bolaklar_v1('aosr_tekshiruvchi',900,'{}'),public._t2_ai_bolaklar_v1('narx_kuzatuvchi',900,'{}'))`],
  ['obuna_yuk', `select to_jsonb(public._t2_obuna_yuk_olchash_v1(900))`],
  ['dv_holat', `select to_jsonb(public.t2_dv_holat_v1(900,1,'{}'))`],
  ['boshqaruv_kompaniyalar', `select to_jsonb(public.t2_boshqaruv_kompaniyalar_v1(2))`],
  ['boshqaruv_manba', `select to_jsonb(public.t2_boshqaruv_manba_v1(2,30,50))`],
  ['boshqaruv_umumiy', `select to_jsonb(public.t2_boshqaruv_umumiy_v1(2))`],
  ['signallar', `select coalesce(jsonb_agg(jsonb_build_object('t',signal_type,'s',severity,'n',title) order by signal_type,title),'[]') from t2_signal where kompaniya_id=900 and state='open'`],
  ['narx_markaz', `select coalesce(jsonb_agg(jsonb_build_object('n',nom_key,'q',qator_soni) order by nom_key),'[]') from t2_narx_markaz where kompaniya_id=900`],
  ['haqiqiy obyektlar jami', `select coalesce(jsonb_agg(jsonb_build_object('j',jami) order by id),'[]') from t2_obyekt_jami where kompaniya_id=900 and nom not like 'Namuna%'`],
  ['solishtiruv', `select coalesce(jsonb_agg(jsonb_build_object('k',qoida_kod) order by qoida_kod, id),'[]') from t2_solishtiruv_istisno where kompaniya_id=900 and holat='ochiq'`],
  ['tajriba_qatorlar', `select jsonb_agg(public.t2_tajriba_obyekt_qatorlar_v1(id)) filter (where jsonb_array_length(public.t2_tajriba_obyekt_qatorlar_v1(id))>0) from t2_obyekt where kompaniya_id=900`],
];
const OZGARUVCHAN = /(vaqt|faollik|hisoblandi|generated|as_of|_at$|sana$|ms$|elapsed|muhr|hash)/i;
const toza = (x) => Array.isArray(x) ? x.map(toza) : x && typeof x === 'object' && !(x instanceof Date) ? Object.fromEntries(Object.keys(x).sort().filter((k) => !OZGARUVCHAN.test(k)).map((k) => [k, toza(x[k])])) : x;
const surat = async () => { const m = new Map(); for (const [nom, s] of HISOBOTLAR) { const r = await one(s); m.set(nom, JSON.stringify(toza(Object.values(r)[0]))); } return m; };
const kalitlar = () => db.exec(`update t2_qator set nom_key = upper(nom), birlik_key = upper(birlik) where kompaniya_id = 900 and nom_key is null`);
const signalVaIstisno = () => db.exec(`select public.t2_signal_refresh_object(900, id) from t2_obyekt where kompaniya_id = 900; select public._t2_solishtiruv_yangila_ich(900, null)`);

await db.exec(`
insert into t2_foydalanuvchi(id, login, ism, holat) overriding system value values (1,'a','A','faol'),(2,'s','S','faol');
insert into t2_kompaniya(id, nom, toliq_nom, kod, faol) overriding system value values (900,'K','K','K900',true),(901,'P','P','K901',true),(902,'E','E','K902',true) on conflict do nothing;
insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values (1,900,'boss','faol'),(1,902,'boss','faol'),(2,901,'superadmin','faol');
insert into t2_ozi_royxat_log(foydalanuvchi_id, yaratildi) values (1, now() - interval '1 day');
insert into t2_narx(kompaniya_id, nom, birlik, nom_key, birlik_key, narx) values (900,'Кирпич керамический','ТЫС.ШТ','КИРПИЧ КЕРАМИЧЕСКИЙ','ТЫС.ШТ',750000);`);
const haqiqiy = (await one(`select t2_obyekt_yarat_v1(900, 1, null, 'Haqiqiy uy', gen_random_uuid()) r`)).r.obyekt_id;
const imp = (await one(`select t2_smeta_import_bulk_v1(900, 1, $1, gen_random_uuid(), null, $2::jsonb) r`, [haqiqiy, JSON.stringify([
  { local_id: 's', tur: 'rz', kod: '1', nom: 'СТЕНЫ' }, { local_id: 'b', parent_local_id: 's', tur: 'bl', kod: 'Е8-1', nom: 'Кладка стен', birlik: 'м3', hajm: 10, summa: 3000000 },
  { local_id: 'r', parent_local_id: 'b', tur: 'rs', nom: 'Кирпич керамический', birlik: 'ТЫС.ШТ', norma: 0.4, hajm: 4, narx: 750000, summa: 3000000 }])])).r;
assert.equal(imp.ok, true, JSON.stringify(imp));
await kalitlar(); await signalVaIstisno();
const namunasiz = await surat();

await db.exec(mig(RESURS));
const nam = (await one(`select t2_namuna_obyekt_yarat_v1(900, 1, gen_random_uuid()) r`)).r; assert.equal(nam.ok, true, JSON.stringify(nam));
await kalitlar(); await signalVaIstisno();
const eski = await surat();
const oqadi = HISOBOTLAR.map(([nom]) => nom).filter((nom) => eski.get(nom) !== namunasiz.get(nom));
assert.ok(oqadi.length >= 30, `eski kodda namuna ${oqadi.length} ta hisobotga kirishi kerak edi (sinov sezgirligi)`); ok(`eski kod: namuna ${oqadi.length} ta hisobotni o'zgartiradi`);

const tarif = async () => new Map((await q(`select p.oid::regprocedure::text f, md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') h from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'`)).map((x) => [x.f, x.h]));
const oldin = await tarif();
await db.exec(mig(JAMISIZ)); await db.exec(mig(JAMISIZ)); ok('migratsiya ikki marta qo\'llandi');
await signalVaIstisno();
const yangi = await surat();
for (const [nom] of HISOBOTLAR) assert.equal(yangi.get(nom), namunasiz.get(nom), `${nom}: namuna kompaniya hisobotini o'zgartirdi`);
ok(`yangi kod: ${HISOBOTLAR.length} ta hisobotning hammasi namunasiz holat bilan aynan teng`);

const j = await q(`select nom, jami::float8 jami, namuna from t2_obyekt_jami where kompaniya_id = 900 order by id`);
assert.deepEqual(j, [{ nom: 'Haqiqiy uy', jami: 3000000, namuna: false }, { nom: 'Namuna obyekt', jami: 491629000, namuna: true }]); ok('namunaning o\'zi ro\'yxatda, belgisi va jami bilan');

for (const s of ['submitted', 'approved']) assert.match(await rad(`select set_config('t2.akt.lifecycle_transition', '1', true); update t2_akt set lifecycle_status = '${s}' where id = ${nam.akt_id}`) ?? '', /^NAMUNA_AKT: /);
assert.match(await rad(`update t2_akt set holat = 'tasdiqlangan' where id = ${nam.akt_id}`) ?? '', /^NAMUNA_AKT: /);
assert.equal(await rad(`update t2_akt set izoh = 'x' where id = ${nam.akt_id}`), null);
assert.equal(await rad(`insert into t2_akt(obyekt_id, kompaniya_id, tur, holat, oy, raqam) values (${haqiqiy}, 900, 'f2', 'tasdiqlangan', '2026-01-01', 'H-1')`), null);
ok('namuna F-2 yuborilmaydi va tasdiqlanmaydi; qoralama tahriri va haqiqiy F-2 ochiq');

/* Qabul SQL ayni matni: namunasi yo'q kompaniyani (902) o'zi topadi, hammasi rollback. */
await db.exec(mig(JAMISIZ, '.acceptance')); assert.equal((await q(`select 1 from t2_obyekt where kompaniya_id = 902`)).length, 0); ok('acceptance SQL o\'tdi va iz qoldirmadi');

/* Eski shakldagi namuna (resurssiz, F-2 si 0) tugma bosilganda yangisiga almashadi. */
await db.exec(mig(RESURS, '.rollback'));
const e1 = (await one(`select t2_namuna_obyekt_yarat_v1(902, 1, gen_random_uuid()) r`)).r; assert.equal(e1.qator_soni, 20);
await db.exec(mig(RESURS));
await db.exec(`alter function t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text) rename to asl_v2; create function t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text) returns jsonb language sql as $$ select '{"ok":false,"code":"SINOV"}'::jsonb $$`);
assert.equal((await one(`select t2_namuna_obyekt_yarat_v1(902, 1, gen_random_uuid()) r`)).r.ok, false);
assert.deepEqual(await q(`select id::int, holat from t2_obyekt where kompaniya_id = 902`), [{ id: Number(e1.obyekt_id), holat: 'faol' }]); ok('yangisi yaratilmasa eski namuna joyida qoladi');
await db.exec(`drop function t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text); alter function asl_v2(bigint,date,jsonb,bigint,text,uuid,text) rename to t2_akt_yarat_v2`);
const e2 = (await one(`select t2_namuna_obyekt_yarat_v1(902, 1, gen_random_uuid()) r`)).r;
assert.deepEqual([e2.ok, e2.yangilandi, e2.takror, e2.qator_soni, e2.token], [true, true, false, 72, 0]);
assert.equal(Number((await one(`select hujjat_jami from t2_akt where id = $1`, [e2.akt_id])).hujjat_jami), 113787000);
assert.deepEqual(await q(`select holat, (select count(*)::int from t2_akt a where a.obyekt_id = o.id and a.holat <> 'bekor') akt from t2_obyekt o where kompaniya_id = 902 order by id`), [{ holat: 'bekor', akt: 0 }, { holat: 'faol', akt: 2 }]);
const e3 = (await one(`select t2_namuna_obyekt_yarat_v1(902, 1, gen_random_uuid()) r`)).r; assert.deepEqual([e3.takror, e3.obyekt_id], [true, e2.obyekt_id]);
ok('eski namuna bir marta almashadi: F-2 0 emas, 113 787 000; eskisi korzinkada');

await db.exec(mig(JAMISIZ, '.rollback'));
const keyin = await tarif(); const farq = [...oldin].filter(([f, h]) => keyin.get(f) !== h && !f.startsWith('t2_akt_yarat_v2')).map(([f]) => f);
assert.deepEqual([farq, [...keyin.keys()].filter((f) => !oldin.has(f))], [[], []]); ok('rollback: hamma funksiya aynan avvalgi ta\'rifda');
await db.close(); console.log(`namuna-jamisiz: ${n} ta tekshiruv o'tdi`);
