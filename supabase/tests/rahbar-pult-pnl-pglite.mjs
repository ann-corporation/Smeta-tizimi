// R1 NARX-DINAMIKA: t2_rahbar_pult_pnl_v1 — sintetik pglite acceptance (prod DB'ga TEGILMAYDI).
// Haqiqiy ustama kaskadi (migratsiyalardan ajratib olinadi); smeta agregati/ruxsat/kesh — fixture.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = f => readFile(new URL(f, import.meta.url), 'utf8');
const M = '../migrations/';
const yangi = await sql(M + '20270204000900_t2_rahbar_pult_pnl_v1.sql');

// ── Statik: mavjud pul funksiyalari o'zgarmagan (faqat bitta yangi funksiya) ──
const defs = [...yangi.matchAll(/create or replace function\s+([a-z0-9_.]+)/gi)].map(m => m[1]);
assert.deepEqual(defs, ['public._t2_pul_yaxlit_v1', 'public._t2_pul_farq_v1', 'public.t2_rahbar_pult_pnl_v1'], 'migratsiya faqat 2 ta markaziy pul yordamchisi + pnl funksiyasini yozadi, boshqa funksiyani qayta yozmaydi');
// Inline round(<pul>, 2) YO'Q: yaxlitlash/farq faqat markaziy yordamchilarda (domen.arxitektura c-guard bilan bir xil qoida).
assert.ok(!/round\s*\([^;]*,\s*2\s*\)/.test(yangi.slice(yangi.indexOf('create or replace function public.t2_rahbar_pult_pnl_v1')).replace(/--.*$/gm, '')), 'pnl funksiyasida inline round(.., 2) qolmasligi kerak');
assert.ok(!/\b(insert|update|delete)\s+(into|public)/i.test(yangi.replace(/--.*$/gm, '')), 'faqat o\'qish');
assert.ok(!/create trigger|create table/i.test(yangi), 'trigger/jadval yo\'q');

const extract = (src, name) => {
  const re = new RegExp(`create or replace function public\\.${name}\\(`, 'i');
  const m = re.exec(src); assert.ok(m, name);
  const rest = src.slice(m.index);
  const end = /^(end )?\$[a-z]*\$;/m.exec(rest); assert.ok(end, 'end ' + name);
  return rest.slice(0, end.index + end[0].length);
};
const yadro = await sql(M + '20261116000000_t2_hisob_yadro_sql_moslash_v1.sql');
const deflt = await sql(M + '20261014090000_t2_nakrutka_v1.sql');
const asl = await sql(M + '20261203001300_t2_smeta_asl_const_v1.sql');
const kalit = await sql(M + '20261013090000_t2_resurs_kategoriya_registry_v1.sql');

const q = async (s, p) => (await db.query(s, p)).rows;
const pnl = async (...a) => (await q('select public.t2_rahbar_pult_pnl_v1($1,$2,$3,$4,$5,$6,$7) r', [a[0] ?? 1, a[1] ?? 7, a[2] ?? 10, a[3] ?? 'smeta', a[4] ?? null, a[5] ?? null, a[6] ?? null]))[0].r;
const num = x => (x == null ? null : Number(x));

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, hudud text);
    create table public.t2_qator(id bigint primary key, obyekt_id bigint, ota_id bigint, tur text, kat text, kod text, nom text, birlik text,
      hajm numeric, narx numeric, summa numeric, nom_key text, birlik_key text, versiya_holat text default 'faol', change_type text, qoshimcha boolean default false, zamena boolean default false);
    create table public.t2_svod_yaxlit(id bigint primary key, obyekt_id bigint, qator_id bigint, faol boolean default true);
    create table public.t2_narx_manba(id bigint primary key, kompaniya_id bigint, tur text, sana date, region text, yil smallint, kvartal smallint, nds_holati text default 'nomalum', holat text default 'faol');
    create table public.t2_narx_manba_qator(id bigint primary key, manba_id bigint, kompaniya_id bigint, kod text, nom text, birlik text, narx numeric, kod_key text, nom_key text, birlik_key text,
      hudud text, yil smallint, kvartal smallint, nds_holati text, sarlavha boolean not null default false);
    create table public.t2_birja_rfq_qator(id bigint primary key, kompaniya_id bigint, resurs_kodi text, nom text, birlik text, golib_taklif_qator_id bigint);
    create table public.t2_birja_taklif(id bigint primary key, holat text);
    create table public.t2_birja_taklif_qator(id bigint primary key, taklif_id bigint, rfq_qator_id bigint, narx numeric, yaratildi timestamptz default now());
    create table public.t2_sklad_harakat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, operatsiya text, sana date, nomi text, birligi text, obyomi numeric, narx numeric, holat text default 'faol');
    create table public.t2_ombor_narx_keyin(kompaniya_id bigint, harakat_id bigint, narx numeric, primary key(kompaniya_id, harakat_id));
    create table public.t2_xarajat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, kat text, summa numeric, holat text default 'faol');`);
  await db.exec(extract(kalit, 't2_resurs_nom_kalit') + '\n' + extract(kalit, 't2_resurs_birlik_kalit'));
  await db.exec(extract(asl, 't2_qator_asl_v1'));
  await db.exec(extract(deflt, 't2_nakrutka_default_v1'));
  for (const n of ['_t2_r2_v1', '_t2_nakrutka_kaskad_v1', 't2_nakrutka_hisobla_v1', '_t2_kaskad_yakun_v1', 't2_nakrutka_yaxlit_qosh_v1']) await db.exec(extract(yadro, n));
  const paketHisob = extract(yadro.replace(/CREATE OR REPLACE FUNCTION public\._t2_summa_paket_hisob_v1/i, 'create or replace function public._t2_summa_paket_hisob_v1'), '_t2_summa_paket_hisob_v1');
  await db.exec(paketHisob);

  // Fixture: ruxsat, nk, agregat (haqiqiy agregat qoidasi: faol+asl, barg, bolimsiz), kesh = jonli hisob.
  await db.exec(`
    create function public.t2_actor_kompaniya_azo_tekshir(bigint,bigint) returns text language plpgsql as
      $$ begin if $2 not in (7,8) or $1 <> 1 then raise exception 'FORBIDDEN'; end if; return 'boss'; end $$;
    create function public.t2_require_permission_v2(bigint,bigint,text) returns void language plpgsql as
      $$ begin if $3 = 'financial.read' and $2 = 8 then raise exception 'PERMISSION_DENIED'; end if; end $$;
    create function public._t2_obyekt_nk_v1(bigint) returns jsonb language sql as
      $$ select jsonb_build_object('nk', public.t2_nakrutka_default_v1(), 'nk_manba', 'sukut') $$;
    create function public._t2_summa_agg_v1(p_ids bigint[], p_olchov text, a bigint[] default null, d date default null, g date default null)
      returns table(obyekt_id bigint, agg jsonb) language sql as $$
      select o.id, jsonb_build_object(
        'chel', coalesce(sum(q.summa) filter (where q.kat='ЧЕЛ'),0), 'mash', coalesce(sum(q.summa) filter (where q.kat='МАШ'),0),
        'mat', coalesce(sum(q.summa) filter (where q.kat in ('МАТ','М/К','КАБ','БЕЗСКЛАД')),0), 'ob', coalesce(sum(q.summa) filter (where q.kat='ОБ'),0),
        'mk', coalesce(sum(q.summa) filter (where q.kat='М/К'),0), 'kab', coalesce(sum(q.summa) filter (where q.kat='КАБ'),0), 'bez', coalesce(sum(q.summa) filter (where q.kat='БЕЗСКЛАД'),0),
        'nomalum', coalesce(sum(q.summa) filter (where q.kat is null or q.kat not in ('ЧЕЛ','МАШ','МАТ','М/К','КАБ','БЕЗСКЛАД','ОБ')),0),
        'svod',0,'svod_qqssiz',0,'subpudrat',0,'ustamasiz',0,'qator_soni',count(*),'narxsiz_soni',count(*) filter (where q.summa is null))
      from unnest(p_ids) o(id) left join public.t2_qator q on q.obyekt_id=o.id and q.versiya_holat='faol' and public.t2_qator_asl_v1(q.change_type,q.qoshimcha,q.zamena)
        and not exists (select 1 from public.t2_qator c where c.ota_id=q.id) and q.tur in ('rs','mat','ob')
      group by o.id $$;
    create function public._t2_summa_paket_kesh_v1(p_ids bigint[], p_olchov text, p_dan date default null, p_gacha date default null)
      returns table(obyekt_id bigint, paket jsonb) language sql as $$
      select a.obyekt_id, case when p_olchov='smeta' then public._t2_summa_paket_hisob_v1(a.agg, (public._t2_obyekt_nk_v1(a.obyekt_id))->'nk')
        else public._t2_summa_paket_hisob_v1(jsonb_build_object('chel',1000,'mash',500,'mat',2000,'ob',0), public.t2_nakrutka_default_v1()) end
      from public._t2_summa_agg_v1(p_ids,'smeta') a $$;
    insert into public.t2_obyekt values (10,1,'A','Navoiy'),(11,1,'B',null),(12,2,'Boshqa kompaniya','Navoiy');
    -- Smeta: ЧЕЛ 1000, МАШ 500, МАТ 2000 (cement 100 x 10 = 1000, qum 50 x 20 = 1000), narxsiz mat qator, bolim ostidagi qator
    insert into public.t2_qator(id,obyekt_id,tur,kat,kod,nom,birlik,hajm,narx,summa,nom_key,birlik_key) values
      (1,10,'rs','ЧЕЛ','','Usta','чел-ч',100,10,1000,public.t2_resurs_nom_kalit('Usta'),public.t2_resurs_birlik_kalit('чел-ч')),
      (2,10,'rs','МАШ','','Kran','маш-ч',50,10,500,public.t2_resurs_nom_kalit('Kran'),public.t2_resurs_birlik_kalit('маш-ч')),
      (3,10,'mat','МАТ','C-1','Sement','т',100,10,1000,public.t2_resurs_nom_kalit('Sement'),public.t2_resurs_birlik_kalit('т')),
      (4,10,'mat','МАТ','Q-1','Qum','м3',50,20,1000,public.t2_resurs_nom_kalit('Qum'),public.t2_resurs_birlik_kalit('м3')),
      (5,10,'mat','МАТ','S-1','Shag''al','м3',10,null,null,public.t2_resurs_nom_kalit('Shag''al'),public.t2_resurs_birlik_kalit('м3'));
    insert into public.t2_narx_manba values
      (1,null,'katalog','2026-10-01','Navoiy',2026,4,'nds_siz','faol'),
      (2,1,'katalog','2026-07-01','Toshkent',2026,3,'nds_siz','faol'),
      (3,1,'katalog','2026-10-01','Navoiy',2026,4,'nds_bilan','faol'),
      (4,1,'faktura','2026-11-01',null,null,null,'nds_siz','faol');
    insert into public.t2_narx_manba_qator(id,manba_id,kompaniya_id,kod,nom,birlik,narx,kod_key,nom_key,birlik_key,hudud) values
      (1,1,null,'C-1','Sement','т',12,'C1',public.t2_resurs_nom_kalit('Sement'),public.t2_resurs_birlik_kalit('т'),'Navoiy'),
      (2,2,1,'C-1','Sement','т',99,'C1',public.t2_resurs_nom_kalit('Sement'),public.t2_resurs_birlik_kalit('т'),'Toshkent'),
      (3,3,1,'Q-1','Qum','м3',999,'Q1',public.t2_resurs_nom_kalit('Qum'),public.t2_resurs_birlik_kalit('м3'),'Navoiy'),
      (4,4,1,'C-1','Sement','т',11,'C1',public.t2_resurs_nom_kalit('Sement'),public.t2_resurs_birlik_kalit('т'),null);
    update public.t2_narx_manba_qator set nds_holati=null;`);
  // yadro funksiyalari ichida kod_key = t2_resurs_nom_kalit(kod): 'C-1' -> 'C1' (testda shunday kiritilgan)
  await db.exec(await sql(M + '20270204000900_t2_rahbar_pult_pnl_v1.sql'));
  await db.exec(await sql('./fixtures/rahbar-pnl-eski-v1.sql'));   // OLD (helpersiz) tana: t2_rahbar_pult_pnl_eski_v1
  await db.exec((await sql(M + '20270204000900_t2_rahbar_pult_pnl_v1.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, ''));

  // ── Ruxsat / tenant / validatsiya ──
  assert.equal((await pnl(1, 7, 12)).code, 'OBYEKT_SCOPE_MISMATCH');
  assert.equal((await pnl(1, 7, 10, 'xato')).code, 'MANBA_NOTOGRI');
  assert.equal((await pnl(1, 7, 10, 'katalog', null, 1999)).code, 'DAVR_NOTOGRI');
  await assert.rejects(pnl(1, 8, 10), /PERMISSION_DENIED/);
  await assert.rejects(pnl(2, 7, 10), /FORBIDDEN/);

  // ── OLD-vs-NEW: manba=smeta -> smeta paketi bilan AYNAN; yangi funksiya joriy = smeta ──
  const eski = (await q(`select public._t2_summa_paket_hisob_v1(agg, public.t2_nakrutka_default_v1()) p from public._t2_summa_agg_v1(array[10::bigint],'smeta')`))[0].p;
  const s = await pnl();
  assert.deepEqual(s.smeta, eski); assert.deepEqual(s.joriy, eski);
  assert.equal(s.qamrov.foiz_summa, 100);
  assert.equal(num(s.smeta.ustamasiz), 3500);   // 1000+500+2000; narxsiz qator 0 emas, narxsiz_soni da
  assert.equal(s.smeta.narxsiz_soni, 1);

  // ── Katalog (Navoiy, nds_siz): sement 12 (platforma), qum — nds_bilan -> o'tkazildi, shag'al — narx yo'q ──
  const k = await pnl(1, 7, 10, 'katalog');
  assert.equal(k.hudud.qiymat, 'navoiy'); assert.equal(k.hudud.manba, 'obyekt');
  assert.equal(k.qamrov.narxli_soni, 1); assert.equal(k.qamrov.narxsiz_soni, 4);   // sement; qum, shag'al, usta, kran
  assert.equal(k.qamrov.nds_otkazildi, 1);
  assert.equal(k.qamrov.toliq, false);
  // sement 100 t: (12-10)*100 = +200 ustamasiz; ustama jonli qayta hisoblanadi
  assert.equal(num(k.farq.ustamasiz), 200);
  const kutilgan = (await q(`select public._t2_summa_paket_hisob_v1(jsonb_build_object('chel',1000,'mash',500,'mat',2200,'ob',0,'mk',0,'kab',0,'bez',0,'nomalum',0,'svod',0,'svod_qqssiz',0,'subpudrat',0,'ustamasiz',0), public.t2_nakrutka_default_v1()) p`))[0].p;
  assert.equal(num(k.joriy.ustamali), num(kutilgan.ustamali)); assert.equal(num(k.joriy.qqs), num(kutilgan.qqs));
  assert.ok(num(k.farq.ustamali) > 200, 'ustama (накладные) ham oshdi');
  // Hudud: boshqa hudud (Toshkent) narxi 99 ishlatilmadi; param bilan Toshkent -> 99
  const t = await pnl(1, 7, 10, 'katalog', 'Toshkent');
  assert.equal(t.hudud.manba, 'parametr'); assert.equal(num(t.farq.ustamasiz), (99 - 10) * 100);
  // Chorak filtri: 2026-3 faqat Toshkent satri
  assert.equal((await pnl(1, 7, 10, 'katalog', 'Navoiy', 2026, 3)).joriy, null);
  // Hududsiz obyekt: hudud qatorlari 'boshqa' -> hech narsa ishlatilmaydi, joriy = null (smeta narxi o'rniga qo'yilmaydi)
  await db.exec(`insert into public.t2_qator select 100+id, 11, ota_id, tur, kat, kod, nom, birlik, hajm, narx, summa, nom_key, birlik_key from public.t2_qator where obyekt_id=10 and id=3`);
  const h0 = await pnl(1, 7, 11, 'katalog');
  assert.equal(h0.joriy, null); assert.equal(h0.farq, null); assert.equal(h0.hudud.qiymat, null);
  // Faktura: hududsiz (nomalum) narx qabul qilinadi
  const fk = await pnl(1, 7, 10, 'faktura');
  assert.equal(num(fk.farq.ustamasiz), 100); assert.equal(fk.qamrov.hudud_nomalum, 1);

  // ── Prixod: narx sklad_harakat.narx yoki keyin qo'yilgan; narx 0/null — noma'lum ──
  await db.exec(`insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,narx) values
    (1,1,10,'prixod','2026-11-01','Sement','т',40,11),(2,1,10,'prixod','2026-12-01','Sement','т',60,null),(3,1,10,'prixod','2026-12-02','Qum','м3',10,0),
    (4,1,10,'rasxod','2026-12-03','Sement','т',5,15)`);
  const p0 = await pnl(1, 7, 10, 'prixod');
  assert.equal(num(p0.farq.ustamasiz), 100);      // 11 (id=1), keyin narx yo'q (id=2 hali narxsiz); 0 narx va rasxod hisobga olinmaydi
  await db.exec(`insert into public.t2_ombor_narx_keyin values (1,2,13)`);
  const p1 = await pnl(1, 7, 10, 'prixod');
  assert.equal(num(p1.farq.ustamasiz), 300);      // eng yangi prixod 13 (keyin)

  // ── Birja ──
  await db.exec(`insert into public.t2_birja_rfq_qator values (1,1,'Q-1','Qum','м3',null);
    insert into public.t2_birja_taklif values (1,'faol'),(2,'bekor');
    insert into public.t2_birja_taklif_qator values (1,1,1,22,now()),(2,2,1,1,now())`);
  const b = await pnl(1, 7, 10, 'birja');
  assert.equal(num(b.farq.ustamasiz), 100);       // qum 50 x (22-20); bekor taklif hisobga olinmaydi
  assert.equal(b.qamrov.hudud_nomalum, 1);

  // ── Xarajat / foyda: null = noma'lum ──
  assert.equal(s.fakt.jami, null); assert.equal(s.foyda.ustamali, null); assert.equal(s.foyda.toliq, false);
  assert.equal(s.foyda.sabab, 'xarajat_toliq_emas');
  await db.exec(`insert into public.t2_xarajat values (1,1,10,'ЧЕЛ',900,'faol'),(2,1,10,'МАШ',400,'faol'),(3,1,10,null,50,'faol'),(4,1,10,'МАТ',77,'bekor'),(5,1,11,'МАТ',5000,'faol')`);
  const f1 = await pnl();
  assert.deepEqual(f1.fakt.yetishmaydi, ['МАТ']); assert.equal(num(f1.fakt.jami), 900 + 400 + 50 + 40 * 11 + 60 * 13); assert.equal(f1.foyda.ustamali, null);
  // МАТ bux da yo'q -> prixod (narxsiz qator bor -> to'liq emas)
  assert.equal(f1.fakt.manba.МАТ, 'prixod'); assert.ok(f1.fakt.prixod.narxsiz_soni > 0);
  await db.exec(`update public.t2_sklad_harakat set narx = 1 where id = 3`);
  const f2 = await pnl();
  assert.equal(f2.fakt.prixod.narxsiz_soni, 0); assert.equal(f2.fakt.toliq, true);
  const prix = 40 * 11 + 60 * 13 + 10 * 1;           // narx>0 sklad_harakat.narx ustun (id3: 1)
  assert.equal(num(f2.fakt.prixod.jami), prix);
  assert.equal(num(f2.fakt.jami), 900 + 400 + 50 + prix);
  assert.equal(num(f2.foyda.ustamasiz), num(f2.f2.ustamasiz) - num(f2.fakt.jami));
  assert.equal(num(f2.foyda.ustamali), Math.round((num(f2.f2.ustamali) - num(f2.fakt.jami)) * 100) / 100);
  assert.equal(f2.foyda.toliq, true);
  // Material: ikkala manba alohida; biri null -> farq null
  assert.equal(f2.fakt.mat.buxgalteriya, null); assert.equal(f2.fakt.mat.farq, null); assert.equal(f2.fakt.mat.asos, 'prixod');
  assert.equal(num(f2.fakt.mat.prixod), prix);
  assert.equal(s.fakt.mat.prixod, null); assert.equal(s.fakt.mat.buxgalteriya, null); assert.equal(s.fakt.mat.farq, null); assert.equal(s.fakt.mat.asos, null);
  // bux МАТ bo'lsa prixod ikki marta sanalmaydi
  await db.exec(`insert into public.t2_xarajat values (6,1,10,'МАТ',2000,'faol')`);
  const f3 = await pnl();
  assert.equal(f3.fakt.manba.МАТ, 'bux'); assert.equal(num(f3.fakt.mat.buxgalteriya), 2000); assert.equal(num(f3.fakt.mat.prixod), prix); assert.equal(num(f3.fakt.mat.farq), 2000 - prix); assert.equal(f3.fakt.mat.asos, 'bux'); assert.equal(num(f3.fakt.jami), 900 + 400 + 50 + 2000);

  // ── OLD-vs-NEW: helper kiritilgach natija AYNAN o'zgarmagan (jsonb teng; faqat generated_at = now() olib tashlanadi) ──
  const MANBALAR = ['smeta', 'katalog', 'birja', 'prixod', 'faktura'];
  let solishtirildi = 0, nullli = 0, manfiy = 0, tie = 0;
  const bir = async (label) => {
    for (const ob of [10, 11]) for (const m of MANBALAR) for (const h of [null, 'Toshkent']) {
      const prm = [1, 7, ob, m, h, null, null];
      const [n, o] = await Promise.all([
        q('select public.t2_rahbar_pult_pnl_v1($1,$2,$3,$4,$5,$6,$7) r', prm), q('select public.t2_rahbar_pult_pnl_eski_v1($1,$2,$3,$4,$5,$6,$7) r', prm)]);
      const a = n[0].r, b = o[0].r; delete a.generated_at; delete b.generated_at;
      assert.deepEqual(a, b, `OLD!=NEW: ${label} ob=${ob} manba=${m} hudud=${h}`);
      assert.equal(JSON.stringify(a), JSON.stringify(b));
      solishtirildi++;
      const js = JSON.stringify(a);
      if (a.fakt && (a.fakt.mat.farq === null || a.farq === null)) nullli++;
      if (/-\d+\.\d/.test(js)) manfiy++;
      if (/\.\d{2}[,}\]]/.test(js) && a.fakt && a.fakt.jami != null) tie++;
    }
  };
  const holat = async (label, xar, sk, nk = '') => {
    await db.exec(`delete from public.t2_xarajat; delete from public.t2_sklad_harakat; delete from public.t2_ombor_narx_keyin; ${xar}; ${sk}; ${nk}`);
    await bir(label);
  };
  await holat('bosh (xarajat/prixod yo\'q)', '', '');
  await holat('faqat bux, МАТ null summa', `insert into public.t2_xarajat values (1,1,10,'ЧЕЛ',900.005,'faol'),(2,1,10,'МАШ',null,'faol'),(3,1,10,'МАТ',null,'faol'),(4,1,11,'МАТ',100.115,'faol')`, '');
  await holat('yarim tiyin tielar (bux)', `insert into public.t2_xarajat values (1,1,10,'ЧЕЛ',1000.005,'faol'),(2,1,10,'МАШ',499.995,'faol'),(3,1,10,'МАТ',2000.125,'faol'),(4,1,10,'ОБ',0.005,'faol'),(5,1,10,null,0.015,'faol'),(6,1,10,'SUB',10.025,'faol'),(7,1,10,'OTK',10.035,'faol')`,
    `insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,narx) values (1,1,10,'prixod','2026-11-01','Sement','т',0.5,0.01),(2,1,10,'prixod','2026-11-02','Qum','м3',3,0.335)`);
  await holat('manfiy xarajat va storno', `insert into public.t2_xarajat values (1,1,10,'ЧЕЛ',-250.555,'faol'),(2,1,10,'МАШ',-0.005,'faol'),(3,1,10,'МАТ',-1999.995,'faol'),(4,1,10,'ЧЕЛ',3000.01,'faol'),(5,1,10,'ОБ',-5,'bekor')`,
    `insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,narx) values (1,1,10,'prixod','2026-11-01','Sement','т',-3,11.115),(2,1,10,'prixod','2026-11-02','Qum','м3',7,20)`);
  await holat('katta sonlar', `insert into public.t2_xarajat values (1,1,10,'ЧЕЛ',123456789012.345,'faol'),(2,1,10,'МАШ',999999999999.995,'faol'),(3,1,10,'МАТ',987654321098.765,'faol'),(4,1,10,'ОБ',1e12,'faol')`,
    `insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,narx) values (1,1,10,'prixod','2026-11-01','Sement','т',1234567.891,98765.4321),(2,1,10,'prixod','2026-11-02','Qum','м3',1e9,1.005)`);
  await holat('bux МАТ yo\'q, prixod narxsiz + keyin narx', '', `insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,narx) values (1,1,10,'prixod','2026-11-01','Sement','т',40,11),(2,1,10,'prixod','2026-12-01','Sement','т',60,null),(3,1,10,'prixod','2026-12-02','Qum','м3',null,5),(4,1,11,'prixod','2026-12-02','Sement','т',1,1)`,
    "insert into public.t2_ombor_narx_keyin values (1,2,13.335);");
  await holat('to\'liq: bux ЧЕЛ/МАШ/МАТ/ОB + prixod (farq)', `insert into public.t2_xarajat values (1,1,10,'ЧЕЛ',900,'faol'),(2,1,10,'МАШ',400,'faol'),(3,1,10,'МАТ',2000.5,'faol'),(4,1,10,'ОБ',10,'faol')`,
    `insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,narx) values (1,1,10,'prixod','2026-11-01','Sement','т',40,11.0049),(2,1,10,'prixod','2026-11-02','Qum','м3',10,1)`);
  await holat('bux МАТ = 0 va prixod = 0', `insert into public.t2_xarajat values (1,1,10,'МАТ',0,'faol'),(2,1,10,'ЧЕЛ',0,'faol')`, `insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,narx) values (1,1,10,'prixod','2026-11-01','Sement','т',0,5)`);
  // Boshqa smeta holati: narxsiz/boshqa narxlar bilan ham (katalog/faktura farqi ishlaydi)
  await db.exec(`update public.t2_narx_manba_qator set narx = 12.3456 where id = 1; update public.t2_qator set narx = 9.995, summa = 999.5 where id = 3`);
  await holat('smeta narxi o\'zgargan (kasr narx)', `insert into public.t2_xarajat values (1,1,10,'ЧЕЛ',900,'faol'),(2,1,10,'МАШ',400,'faol'),(3,1,10,'МАТ',-12.505,'faol')`, `insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,narx) values (1,1,10,'prixod','2026-11-01','Sement','т',3,1.115)`);
  assert.ok(solishtirildi >= 180, 'OLD=NEW solishtirishlar soni: ' + solishtirildi);
  assert.ok(nullli > 0 && manfiy > 0, 'fixture null/manfiy holatlarni qamrashi kerak');
  console.log(`OLD=NEW: ${solishtirildi} solishtirish (9 holat x 2 obyekt x 5 manba x 2 hudud), null-farqli ${nullli}, manfiyli ${manfiy}, tiyin-tie ${tie}`);

  // ── Faqat o'qish: PG tomonidan stable ──
  assert.equal((await q(`select provolatile from pg_proc where proname='t2_rahbar_pult_pnl_v1'`))[0].provolatile, 's');
  console.log('rahbar-pult-pnl-pglite: OK');
} finally { await db.close?.(); }
