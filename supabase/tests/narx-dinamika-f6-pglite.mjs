// NARX-DINAMIKA-F6: signal (chegara sukut bo'yicha O'CHIQ), sozlama, prognoz agregatlari, outbox/Telegram navbati (sintetik PGlite).
// Haqiqiy migratsiyalar: F1, F4, F6, signal dvigateli, outbox/bildirishnoma jadvallari; fixture — smeta tashqi chegarasi (F4 testidagidek).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditFkSql, AUDIT_FK_MIGRATSIYA } from './lib/audit-fk.mjs';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = file => readFile(new URL(file, import.meta.url), 'utf8');
const f1 = '../migrations/20270201000100_t2_narx_kuzatuv_v1';
const f4 = '../migrations/20270201000400_t2_narx_dinamika_hisob_v1';
const f6 = '../migrations/20270201000600_t2_narx_dinamika_f6_v1';
const extract = (source, start, end) => {
  const from = source.indexOf(start); const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `extract: ${start}`); return source.slice(from, to + end.length);
};
const q = async (text, params = []) => (await db.query(text, params)).rows;
const fails = async (text, params, code) => {
  try { await db.query(text, params); } catch (e) { if (code) assert.equal(e.code, code); return e; }
  assert.fail('expected failure: ' + text);
};
const num = v => (v === null || v === undefined ? null : Number(v));
const close = (a, b, msg) => assert.ok(Math.abs(Number(a) - b) < 1e-6, `${msg}: ${a} != ${b}`);
const D = '2026-03-15';
const yoz = async (o, komp = 1, actor = 10) => (await q(
  'select public.t2_narx_kuzatuv_yoz_v1($1,$2,$3,$4,$5,$6,$7,null,$8,$9,\'nds_siz\',null,$10,null,null,\'kuzatilgan\',null) as r',
  [komp, actor, randomUUID(), o.kod ?? null, o.nom, o.birlik, o.kat ?? null, o.sana, o.narx, o.tur ?? 'qol']))[0].r;
const kesh = async (o = {}, komp = 1, actor = 10, ob = 1) => (await q('select public.t2_narx_dinamika_v1($1,$2,$3,$4,$5,$6) as r',
  [komp, actor, ob, o.sana ?? D, o.kat ?? null, o.limit ?? 50]))[0].r;
const yangila = async (o = {}, komp = 1, actor = 10, ob = 1) => (await q('select public.t2_narx_dinamika_yangila_v1($1,$2,$3,$4,$5,$6) as r',
  [komp, actor, ob, o.sana ?? D, o.majbur ?? false, o.baza ?? null]))[0].r;
const hisobla = async (ob, sana, baza = null) => (await q('select public._t2_narx_dinamika_hisobla_v1($1,$2,$3) as r', [ob, sana, baza]))[0].r;
const resurs = (p, kalit) => p.resurslar.find(r => r.kalit === kalit);

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key); insert into public.t2_kompaniya values (1),(2);
    create table public.t2_foydalanuvchi(id bigint primary key); insert into public.t2_foydalanuvchi values (10),(20);
    create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text);
    insert into public.t2_azolik values (1,10,'owner','faol'),(2,20,'owner','faol');
    create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint not null);
    insert into public.t2_obyekt values (1,1),(2,1),(3,2);
    create table public.t2_qator(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, narx numeric, kat text);
    create table public.t2_akt(id bigint primary key, obyekt_id bigint);
    create table public.t2_akt_qator(id bigint primary key, akt_id bigint, obyekt_id bigint);
    create table public.t2_svod_yaxlit(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, qator_id bigint, faol boolean default true);
    create table public.t2_nakrutka_podval(id bigint primary key, obyekt_id bigint, kompaniya_id bigint);
    create table public.t2_nakrutka_koef(id bigint primary key, kompaniya_id bigint, shartnoma_id bigint);
    create table public.t2_shartnoma_bog(shartnoma_id bigint, obyekt_id bigint);
    create table public.audit_fix(hodisa text);
    create function public.t2_audit_yoz(bigint,text,text,bigint,text,text,text) returns void language sql as $$ insert into public.audit_fix values ($2) $$;
    create table public.holat_fix(qator_id bigint, obyekt_id bigint, ota_id bigint, kod text, nom text, birlik text, kat text, smeta_hajm numeric,
      smeta_narx numeric, smeta_summa numeric, f2_hajm numeric, versiya_holat text);
    create function public._t2_qator_holat_v2(p bigint[]) returns table(id bigint, qator_id bigint, obyekt_id bigint, ota_id bigint, kod text, nom text,
      birlik text, kat text, smeta_hajm numeric, smeta_narx numeric, smeta_summa numeric, f2_hajm numeric, versiya_holat text)
      language sql stable as $$ select h.qator_id, h.qator_id, h.obyekt_id, h.ota_id, h.kod, h.nom, h.birlik, h.kat, h.smeta_hajm, h.smeta_narx,
        h.smeta_summa, h.f2_hajm, h.versiya_holat from public.holat_fix h where h.obyekt_id = any(p) $$;
    create function public._t2_obyekt_nk_v1(p bigint) returns jsonb language sql stable as $$ select jsonb_build_object('nk', '{}'::jsonb) $$;
    create function public._t2_summa_paket_hisob_v1(a jsonb, nk jsonb) returns jsonb language sql stable as $$
      select jsonb_build_object('ustamali', coalesce((a->>'chel')::numeric,0)*1.5 + coalesce((a->>'mash')::numeric,0)*1.25
        + coalesce((a->>'mat')::numeric,0)*1.2 + coalesce((a->>'ob')::numeric,0)*2 + coalesce((a->>'nomalum')::numeric,0)) $$;`);

  // fixture ustunlari haqiqiy _t2_qator_holat_v2 ustunlariga mos (drift himoyasi)
  const real = extract(await sql('../migrations/20261212300000_t2_tezlik_rpc_v1.sql'), 'RETURNS TABLE(', 'LANGUAGE sql');
  for (const c of ['qator_id', 'obyekt_id', 'ota_id', 'kod', 'nom', 'birlik', 'kat', 'smeta_hajm', 'smeta_narx', 'smeta_summa', 'f2_hajm', 'versiya_holat'])
    assert.ok(new RegExp(`\\b${c} `).test(real), 'haqiqiy holat funksiyasida ustun yoq: ' + c);

  const reg = await sql('../migrations/20261013090000_t2_resurs_kategoriya_registry_v1.sql');
  await db.exec(extract(reg, 'create or replace function public.t2_resurs_nom_kalit', '$$;'));
  await db.exec(extract(reg, 'create or replace function public.t2_resurs_birlik_kalit', '$$;'));
  const azo = await sql('../migrations/20260903050000_t2_actor_azo_tekshir_remove_for_share_p0.sql');
  await db.exec(extract(azo, 'create or replace function public.t2_actor_kompaniya_azo_tekshir', 'end $function$;'));
  const pc = await sql('../migrations/20260921120000_t2_price_control_v1.sql');
  await db.exec(extract(pc, 'create table if not exists public.t2_price_basis (', '\n);'));
  await db.exec(extract(pc, 'create table if not exists public.t2_price_basis_line (', '\n);'));
  await db.exec(extract(pc, 'create or replace function public.t2_price_basis_resolve_v1', '$function$;'));
  await db.exec(auditFkSql({ nusxa: 'insert into public.audit_fix values (p_amal_turi);' })); // audit FK proddagidek
  await db.exec(await sql(f1 + '.sql'));
  await db.exec(await sql(f4 + '.sql'));
  await db.exec((await sql(f4 + '.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, ''));


  // ── F6 fixture: rollar, signal dvigateli (haqiqiy), outbox/bildirishnoma (haqiqiy jadvallar) ──
  await db.exec(`alter table public.t2_foydalanuvchi add column holat text default 'faol';
    insert into public.t2_foydalanuvchi values (11),(12),(13);
    insert into public.t2_azolik values (1,11,'worker','faol'),(1,12,'admin','faol'),(1,13,'boss','faol');`);
  await db.exec(await sql('../migrations/20260829050000_t2_signal_engine.sql'));
  const yadro = await sql('../migrations/20261108000000_t2_ekotizim_f1_yadro_v1.sql');
  await db.exec(extract(yadro, 'create table if not exists public.t2_outbox (', '\n);'));
  await db.exec(extract(yadro, 'create table if not exists public.t2_outbox_kursor (', '\n);'));
  await db.exec(extract(yadro, 'create or replace function public.t2_outbox_yoz(', 'end $$;'));
  await db.exec(extract(yadro, 'create table if not exists public.t2_bildirishnoma (', '\n);'));
  await db.exec(extract(yadro, 'create or replace function public.t2_outbox_ishlov_v1(', 'end $$;'));
  const esl = await sql('../migrations/20261203000500_t2_hujjat_eslatma_cron_v1.sql');
  await db.exec(extract(esl, 'create table if not exists public.t2_bildirishnoma_tg (', '\n);'));
  await db.exec(extract(esl, 'create or replace function public.t2_bildirishnoma_tg_navbat_v1', 'end $$;'));   // F6 dan OLDINGI holat
  assert.ok(!(await q("select pg_get_functiondef('public.t2_bildirishnoma_tg_navbat_v1(integer,integer)'::regprocedure) d"))[0].d.includes('narx.%'));
  await db.exec(await sql(f6 + '.sql'));
  await db.exec((await sql(f6 + '.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, ''));
  await db.exec(await sql(AUDIT_FK_MIGRATSIYA + '.sql'));
  assert.ok((await q("select pg_get_functiondef('public.t2_bildirishnoma_tg_navbat_v1(integer,integer)'::regprocedure) d"))[0].d.includes('narx.%'), 'navbat narx.% ni oladi');

  // ── Sintetik smeta (obyekt 1, kompaniya 1) ──
  const H = (id, ota, kod, nom, bir, kat, h, n, s, f2, vh = 'faol', ob = 1) =>
    db.query('insert into public.holat_fix values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)', [id, ob, ota, kod, nom, bir, kat, h, n, s, f2, vh]);
  await H(1, null, null, 'Bolim', null, null, null, null, null, 0);
  await H(2, 1, 'MAT-1', 'Sement', 'tn', 'МАТ', 10, 100, 1000, 4);      // qoldiq 6; baza 100
  await H(3, 1, 'CHEL-1', 'Chilangar', 'soat', 'ЧЕЛ', 100, 5, 500, 0);  // qoldiq 100; baza 5
  await H(4, 1, 'MAT-2', 'Qum', 'm3', 'МАТ', 10, 20, 200, 10);         // qoldiq 0 (F2 hammasini bajargan)
  await H(5, null, 'MAT-1', 'Sement', 'tn', 'МАТ', 10, 100, 1000, 0, 'faol', 3);   // boshqa kompaniya obyekti
  await yoz({ kod: 'MAT-1', nom: 'Sement', birlik: 'tn', kat: 'МАТ', sana: '2026-01-10', narx: 150 });       // +50%
  await yoz({ kod: 'CHEL-1', nom: 'Chilangar', birlik: 'soat', kat: 'ЧЕЛ', sana: '2026-01-10', narx: 5.5 }); // +10%
  await yoz({ kod: 'MAT-2', nom: 'Qum', birlik: 'm3', kat: 'МАТ', sana: '2026-01-10', narx: 40 });          // +100%, lekin qoldiq 0
  await yoz({ kod: 'MAT-1', nom: 'Sement', birlik: 'tn', kat: 'МАТ', sana: '2026-01-10', narx: 500 }, 2, 20); // BOSHQA kompaniya
  const bugun = (await q("select (now() at time zone 'Asia/Tashkent')::date::text d"))[0].d;
  const yangilaB = async (o = {}, komp = 1, actor = 10, ob = 1) => yangila({ sana: bugun, majbur: true, ...o }, komp, actor, ob);
  const signallar = async () => q("select entity_id, signal_type, state, title, details from public.t2_signal order by id");
  const outbox = async () => q("select mavzu, payload, operation_id::text op from public.t2_outbox order by id");

  // ── 1) SUKUT: chegara yo'q => signal O'CHIQ ──
  assert.equal((await q('select count(*)::int c from public.t2_narx_signal_sozlama'))[0].c, 0);
  let y = await yangilaB(); assert.equal(y.ok, true);
  assert.equal((await signallar()).length, 0, 'chegarasiz signal yuborilmaydi');
  assert.equal((await outbox()).length, 0);

  // ── 2) Sozlama: rol va qiymat tekshiruvi ──
  const soz = async (komp, actor, foiz) => (await q('select public.t2_narx_signal_sozlama_v1($1,$2,$3) as r', [komp, actor, foiz]))[0].r;
  assert.equal((await soz(1, 11, 30)).code, 'WRITE_ROLE_REQUIRED');      // worker
  await fails('select public.t2_narx_signal_sozlama_v1(1, 20, 30)');      // boshqa kompaniya a'zosi
  for (const bad of [0, -5, 1001]) assert.equal((await soz(1, 12, bad)).code, 'INVALID_INPUT');
  assert.equal((await q('select count(*)::int c from public.t2_narx_signal_sozlama'))[0].c, 0);
  assert.deepEqual(await soz(1, 12, 30), { ok: true, katta_sakrash_foiz: 30, yoqilgan: true });
  assert.equal(num((await q('select katta_sakrash_foiz from public.t2_narx_signal_sozlama where kompaniya_id=1'))[0].katta_sakrash_foiz), 30);

  // ── 3) Signal: faqat |farq| >= 30% VA qoldiq hajmi bor resurs (Sement +50%); Chilangar +10%, Qum (qoldiq 0) — yo'q ──
  y = await yangilaB(); assert.equal(y.ok, true);
  let sg = await signallar();
  assert.equal(sg.length, 1);
  assert.equal(sg[0].signal_type, 'narx_sakrash'); assert.equal(sg[0].entity_id, '1'); assert.equal(sg[0].state, 'open');
  assert.equal(sg[0].details.nom, 'Sement'); close(sg[0].details.farq_foiz, 50, 'farq_foiz'); assert.equal(sg[0].details.yonalish, 'oshdi');
  assert.match(sg[0].title, /Sement \(50\.0%\)/);
  let ob = await outbox();
  assert.equal(ob.length, 1); assert.equal(ob[0].mavzu, 'narx.sakrash'); assert.equal(ob[0].payload.nom, 'Sement'); assert.equal(ob[0].payload.obyekt_id, 1);

  // ── 4) Dedupe: resurs+oy bo'yicha bitta; yopilgan signal qayta ochilmaydi ──
  await yangilaB(); await yangilaB();
  assert.equal((await signallar()).length, 1); assert.equal((await outbox()).length, 1);
  await db.exec("update public.t2_signal set state = 'dismissed'");
  await yangilaB();
  assert.equal((await signallar())[0].state, 'dismissed', 'rad etilgan signal qayta ochilmadi');

  // ── 5) Chegara oshirilsa (60%) yangi signal yo'q; o'chirilsa (NULL) — o'chiq ──
  await db.exec('delete from public.t2_signal; delete from public.t2_outbox');
  assert.equal((await soz(1, 12, 60)).ok, true); await yangilaB();
  assert.equal((await signallar()).length, 0);
  assert.deepEqual(await soz(1, 12, null), { ok: true, katta_sakrash_foiz: null, yoqilgan: false }); await yangilaB();
  assert.equal((await signallar()).length, 0);

  // ── 6) Tenant: 2-kompaniyada chegara yo'q — +400% bo'lsa ham signal yo'q; 1-kompaniya chegarasi 2-ga ta'sir qilmaydi ──
  await soz(1, 12, 30);
  y = await yangila({ sana: bugun, majbur: true }, 2, 20, 3); assert.equal(y.ok, true);
  assert.equal((await signallar()).length, 0);

  // ── 7) Tarixiy hisob sanasi signal bermaydi ──
  y = await yangila({ sana: '2026-03-15', majbur: true }); assert.equal(y.ok, true);
  assert.equal((await signallar()).length, 0, 'bugungi bo\'lmagan sana — signal yo\'q');

  // ── 8) Bildirishnoma zanjiri: outbox -> t2_bildirishnoma (boss/admin; actor null) -> Telegram navbati (narx.%) ──
  await yangilaB();
  assert.equal((await signallar()).length, 1);
  // outbox yaratilish vaqti 60 s oynasidan chiqishi uchun ortga suramiz
  await db.exec("update public.t2_outbox set yaratildi = now() - interval '5 minutes'");
  const ish = (await q('select public.t2_outbox_ishlov_v1() r'))[0].r;
  assert.equal(ish.ok, true);
  const bild = await q('select foydalanuvchi_id::int u, mavzu from public.t2_bildirishnoma order by 1');
  assert.deepEqual(bild.map(b => b.u), [12, 13]);   // admin + boss (worker 11 va 10 'owner' — qabul rollarida emas)
  assert.ok(bild.every(b => b.mavzu === 'narx.sakrash'));
  const nav = (await q('select public.t2_bildirishnoma_tg_navbat_v1() r'))[0].r;
  assert.equal(nav.qatorlar.length, 2); assert.equal(nav.qatorlar[0].mavzu, 'narx.sakrash'); assert.equal(nav.qatorlar[0].parametrlar.nom, 'Sement');

  // ── 9) Signal xatosi kesh yangilanishini BUZMAYDI ──
  await db.exec('delete from public.t2_bildirishnoma_tg; delete from public.t2_bildirishnoma; delete from public.t2_signal; delete from public.t2_outbox');
  await db.exec(`drop function public.t2_signal_emit(bigint,text,text,text,text,text,text,uuid,text,jsonb,timestamptz);
    create function public.t2_signal_emit(bigint,text,text,text,text,text,text,uuid default null,text default null,jsonb default null,timestamptz default null)
    returns bigint language plpgsql as $$ begin raise exception 'sinov xatosi'; end $$;`);
  y = await yangilaB(); assert.equal(y.ok, true); assert.equal(y.yangilandi, true);
  assert.equal((await signallar()).length, 0);
  assert.equal(num((await q('select count(*)::int c from public.t2_obyekt_narx_kesh where obyekt_id = 1 and hisob_sana = $1', [bugun]))[0].c), 1);

  // ── 10) Prognoz agregatlari: t2_narx_davr_v1 (oylik, hudud bo'yicha n-vaznli o'rtacha) ──
  const kz = async (sana, narx, hudud = null) => (await q(
    'select public.t2_narx_kuzatuv_yoz_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,\'nds_siz\',null,\'qol\',null,null,\'kuzatilgan\',null) as r',
    [1, 10, randomUUID(), 'CEM-7', 'Tsement', 'tn', 'МАТ', hudud, sana, narx]))[0].r;
  await kz('2026-01-05', 100); await kz('2026-01-20', 120); await kz('2026-01-25', 140, 'Navoiy');   // yan: 100,120 (hududsiz) + 140 (Navoiy)
  await kz('2026-02-10', 130); await kz('2026-03-10', 150);
  const davr = async (kalit, komp = 1, actor = 10, birlik = 'tn', oy = 24) =>
    (await q('select public.t2_narx_davr_v1($1,$2,$3,$4,$5) r', [komp, actor, kalit, birlik, oy]))[0].r;
  const dr = await davr('k:CEM7');
  assert.equal(dr.ok, true); assert.deepEqual(dr.oylar.map(o => o.oy), ['2026-01-01', '2026-02-01', '2026-03-01']);
  assert.equal(dr.oylar[0].n, 3); close(dr.oylar[0].ortacha_narx, 120, 'yan o\'rtacha (100+120+140)/3'); close(dr.oylar[0].min_narx, 100, 'min'); close(dr.oylar[0].max_narx, 140, 'max');
  assert.equal((await davr('k:CEM7', 1, 10, 'tn', 2)).oylar.length, 2, 'oxirgi 2 oy');
  assert.equal((await davr('k:CEM7', 1, 10, 'kg')).oylar.length, 0, 'boshqa birlik — bo\'sh (0 emas, qator yo\'q)');
  assert.equal((await davr('bad')).code, 'KALIT_REQUIRED');
  await fails('select public.t2_narx_davr_v1(1, 20, \'k:CEM7\', \'tn\', 24)');   // boshqa kompaniya a'zosi
  assert.equal((await davr('k:CEM7', 2, 20)).oylar.length, 0, 'boshqa kompaniya ma\'lumotini ko\'rmaydi');

  // ── 11) Rollback (F6 oldingi holatga): sozlama/trigger/funksiyalar o'chadi, navbat eski shartga qaytadi, F4 qoladi ──
  await db.exec((await sql(f6 + '.rollback.sql')).replace(/^begin;\s*/m, '').replace(/^commit;\s*/m, ''));
  assert.equal((await q("select to_regclass('public.t2_narx_signal_sozlama') t"))[0].t, null);
  assert.equal((await q("select count(*)::int c from pg_trigger where tgname='t2_obyekt_narx_kesh_signal_trg'"))[0].c, 0);
  assert.equal((await q("select to_regprocedure('public.t2_narx_davr_v1(bigint,bigint,text,text,integer)') f"))[0].f, null);
  assert.ok(!(await q("select pg_get_functiondef('public.t2_bildirishnoma_tg_navbat_v1(integer,integer)'::regprocedure) d"))[0].d.includes('narx.%'));
  assert.ok(await q("select 1 from pg_class where relname='t2_obyekt_narx_kesh'"));
  console.log('NARX_DINAMIKA_F6_SIGNAL_OFF_BY_DEFAULT_DEDUPE_TENANT_OUTBOX_PROGNOZ_DAVR_ROLLBACK_PASS');
} finally { await db.close(); }
