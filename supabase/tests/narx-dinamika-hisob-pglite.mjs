// NARX-DINAMIKA-F4: hisob dvigateli + kesh (sintetik PGlite). Har raqam QO'LDA hisoblangan (izohlarda).
// Haqiqiy migratsiyalar: F1 (kuzatuv, joriy_v1), F4 (hisob+kesh), siblinglar (kalit/a'zolik funksiyalari).
// Fixture (tashqi chegara): t2_obyekt/t2_qator/akt/yaxlit/..., _t2_qator_holat_v2 (ustun ro'yxati haqiqiy migratsiyaga solishtiriladi),
// _t2_obyekt_nk_v1 va _t2_summa_paket_hisob_v1 (CHIZIQLI ustama stubi: ustamali = chel*1.5 + mash*1.25 + mat*1.2 + ob*2 + nomalum).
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
  await db.exec(await sql(AUDIT_FK_MIGRATSIYA + '.sql'));

  // ── Sintetik smeta (obyekt 1). Ierarxiya: 1 = bo'lim (barg emas); 10 = yaxlit bo'lim ──
  const H = (id, ota, kod, nom, bir, kat, h, n, s, f2, vh = 'faol', ob = 1) =>
    db.query('insert into public.holat_fix values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)', [id, ob, ota, kod, nom, bir, kat, h, n, s, f2, vh]);
  await H(1, null, null, 'Bolim', null, null, null, null, null, 0);
  await H(2, 1, 'MAT-1', 'Sement', 'tn', 'МАТ', 10, 100, 1000, 4);        // qoldiq 6
  await H(3, 1, 'MAT-1', 'Sement', 'tn', 'МАТ', 20, 110, 2200, 25);       // F2>smeta: qoldiq 0, ortiqcha 5 (550 baza)
  await H(4, 1, 'CHEL-1', 'Chilangar', 'soat', 'ЧЕЛ', 100, 5, 500, 40);   // qoldiq 60
  await H(5, 1, 'MASH-1', 'Kran', 'soat', 'МАШ', 10, 50, 500, 0);         // qoldiq 10
  await H(6, 1, null, 'Qum', 'm3', 'МАТ', 50, 20, 1000, 10);              // kodsiz; qoldiq 40
  await H(7, 1, 'MAT-9', 'Notanish', 'kg', 'МАТ', 100, 10, 1000, 0);      // kuzatuvsiz => NOMA'LUM
  await H(8, 1, 'MAT-8', 'Narxsiz', 'kg', 'МАТ', 5, null, null, 0);       // baza narx yo'q => bazasiz
  await H(9, 1, 'MAT-5', 'Minus', 'tn', 'МАТ', -10, 50, -500, 0);         // MINUS qator: qoldiq -10
  await H(10, null, null, 'Yaxlit bolim', null, null, null, null, null, 0);
  await H(11, 10, 'MAT-1', 'Sement', 'tn', 'МАТ', 1, 1000, 1000, 0);      // yaxlit ichida => narxlanmaydi
  await H(12, 1, 'MAT-1', 'Sement', 'tn', 'МАТ', 999, 100, 99900, 0, 'almashtirilgan'); // eski versiya
  await H(13, 1, 'OB-1', 'Obor', 'dona', 'ОБ', 2, 1000, 2000, 0);        // kuzatuvsiz
  await H(14, 1, null, null, 'kg', 'МАТ', 3, 10, 30, 0);                  // kalitsiz
  await H(20, null, 'MAT-9', 'Notanish', 'kg', 'МАТ', 7, 10, 70, 0, 'faol', 3); // boshqa kompaniya obyekti
  await db.exec(`insert into public.t2_svod_yaxlit values (1, 1, 1, 10, true)`);

  // ── Kuzatuvlar (F1 yozish RPC) ──
  await yoz({ kod: 'MAT-1', nom: 'Sement', birlik: 'tn', kat: 'МАТ', sana: '2026-01-10', narx: 120, tur: 'qol' });
  await yoz({ kod: 'MAT-1', nom: 'Sement', birlik: 'tn', kat: 'МАТ', sana: '2026-04-01', narx: 999, tur: 'qol' }); // kelajak
  await yoz({ kod: 'CHEL-1', nom: 'Chilangar', birlik: 'soat', kat: 'ЧЕЛ', sana: '2026-02-01', narx: 8 });
  await yoz({ kod: 'MASH-1', nom: 'Kran', birlik: 'soat', kat: 'МАШ', sana: '2026-02-01', narx: 45 });
  await yoz({ kod: null, nom: 'Qum', birlik: 'm3', kat: 'МАТ', sana: '2026-03-01', narx: 25 });
  await yoz({ kod: 'MAT-5', nom: 'Minus', birlik: 'tn', kat: 'МАТ', sana: '2026-03-01', narx: 60 });
  await yoz({ kod: 'MAT-9', nom: 'Notanish', birlik: 'kg', kat: 'МАТ', sana: '2026-03-10', narx: 77 }, 2, 20); // BOSHQA kompaniya

  // ── 0) Kesh yo'q: o'qish jonli hisoblamaydi ──
  let r = await kesh();
  assert.equal(r.ok, true); assert.equal(r.kesh, 'yoq'); assert.equal(r.paket, null); assert.deepEqual(r.mavjud_sanalar, []);
  assert.equal((await q('select count(*)::int c from public.t2_obyekt_narx_kesh'))[0].c, 0);

  // ── 1) INDEKS bahosi (F3 tutashuvi) — hisob qayta yozilmasdan taxminiy qamrovga kiradi ──
  await db.exec(`create or replace function public._t2_narx_indeks_koef_v1(p_kompaniya_id bigint, p_kat text, p_hudud text, p_sana date, p_baza_sana date)
    returns numeric language sql stable as $$ select case when p_kat = 'МАТ' then 1.5 else null end $$;`);
  let h = await hisobla(1, D, '2026-01-01');
  const m9 = resurs(h, 'k:MAT9');
  assert.equal(num(m9.joriy_narx), 15); assert.equal(m9.taxminiy, true); assert.equal(m9.manba, 'indeks'); assert.equal(m9.daraja, 4);
  assert.equal(h.qamrov.qoldiqli_taxminiy_resurs_soni, 1); assert.equal(num(h.qamrov.taxminiy), 1000);   // MAT-9 qoldiq baza 100*10
  assert.equal(h.qamrov.qoldiqli_nomalum_resurs_soni, 2, 'OB-1 (koef NULL) va kalitsiz qator noma\'lum qoladi');
  h = await hisobla(1, D, null);
  assert.equal(resurs(h, 'k:MAT9'), undefined, 'baza_sana yoq => indeks bahosi yo\'q => NOMA\'LUM');
  await db.exec(`create or replace function public._t2_narx_indeks_koef_v1(p_kompaniya_id bigint, p_kat text, p_hudud text, p_sana date, p_baza_sana date)
    returns numeric language sql stable as $$ select null::numeric $$;`);

  // ── 2) Yangilash RPC + hisob raqamlari ──
  let y = await yangila();
  assert.equal(y.ok, true); assert.equal(y.yangilandi, true);
  r = await kesh();
  assert.equal(r.kesh, 'toza'); const p = r.paket;
  // smeta: MAT-1 3200 (1000+2200), CHEL 500, MASH 500, Qum 1000, MAT-5 -500 => baza_malum 4700; joriy: 3600+800+450+1250-600 = 5500; farq 800
  assert.equal(num(p.smeta.malum.baza), 4700); assert.equal(num(p.smeta.malum.joriy), 5500); assert.equal(num(p.smeta.malum.farq), 800);
  // noma'lum qism: MAT-9 1000 + OB-1 2000 + kalitsiz 30 = 3030 (BAZA narxda, ALOHIDA; joriy jamiga QO'SHILMAGAN)
  assert.equal(num(p.smeta.nomalum.baza), 3030); assert.equal(num(p.smeta.baza), 7730);
  // qolgan ish baza: MAT-1 6*100=600, CHEL 60*5=300, MASH 10*50=500, Qum 40*20=800, MAT-5 -10*50=-500 => 1700; joriy 720+480+450+1000-600 = 2050
  assert.equal(num(p.qoldiq.malum.baza), 1700); assert.equal(num(p.qoldiq.malum.joriy), 2050); assert.equal(num(p.qoldiq.malum.farq), 350);
  assert.equal(num(p.qoldiq.nomalum.baza), 3030); assert.equal(num(p.qoldiq.baza), 4730);
  assert.equal(num(p.qoldiq.ortiqcha.baza_summa), 550); assert.equal(p.qoldiq.ortiqcha.soni, 1, 'F2>smeta H3 ga kirmaydi, alohida');
  // qamrov (|qoldiq baza|): ma'lum 600+300+500+800+500 = 2700; noma'lum 3030; jami 5730
  assert.equal(num(p.qamrov.malum), 2700); assert.equal(num(p.qamrov.nomalum), 3030); assert.equal(num(p.qamrov.jami), 5730);
  close(p.qamrov.malum_foiz, 2700 / 5730 * 100, 'malum_foiz'); close(p.qamrov.nomalum_foiz, 3030 / 5730 * 100, 'nomalum_foiz');
  assert.equal(p.qamrov.qoldiqli_malum_resurs_soni, 5); assert.equal(p.qamrov.qoldiqli_nomalum_resurs_soni, 3);
  assert.equal(p.qamrov.bazasiz_qator_soni, 1); assert.equal(p.qamrov.kalitsiz_qator_soni, 1); assert.equal(p.qamrov.yaxlit_qator_soni, 1);
  assert.equal(p.qamrov.qator_soni, 9, 'faol, yaxlitsiz, narxli barg qatorlar (almashtirilgan, bolim, yaxlit chiqarilgan)');
  assert.equal(p.pul.ustamali_taxminiy, true);
  // ustamali (stub koef): malum_baza МАТ 3700*1.2 + ЧЕЛ 500*1.5 + МАШ 500*1.25 = 5815; joriy МАТ 4250*1.2 + 800*1.5 + 450*1.25 = 6862.5
  assert.equal(num(p.smeta.ustamali.malum_baza), 5815); assert.equal(num(p.smeta.ustamali.malum_joriy), 6862.5); assert.equal(num(p.smeta.ustamali.malum_farq), 1047.5);
  assert.equal(num(p.smeta.ustamali.nomalum_baza), 5236); assert.equal(num(p.smeta.ustamali.baza), 11051); assert.equal(p.smeta.ustamali.taxminiy, true);
  // qoldiq ustamali: baza МАТ 900*1.2 + 300*1.5 + 500*1.25 = 2155; joriy МАТ 1120*1.2 + 480*1.5 + 450*1.25 = 2626.5
  assert.equal(num(p.qoldiq.ustamali.malum_baza), 2155); assert.equal(num(p.qoldiq.ustamali.malum_joriy), 2626.5); assert.equal(num(p.qoldiq.ustamali.malum_farq), 471.5);
  assert.equal(num(p.qoldiq.ustamali.nomalum_baza), 5236); assert.equal(num(p.qoldiq.ustamali.baza), 7391);
  // kategoriya kesimi
  const kat = Object.fromEntries(p.kat.map(k => [k.kat, k]));
  assert.equal(num(kat['МАТ'].qoldiq_joriy_malum), 1120); assert.equal(num(kat['ЧЕЛ'].qoldiq_baza_malum), 300); assert.equal(num(kat['ОБ'].qoldiq_baza_nomalum), 2000);
  // resurs bo'yicha narx farqi
  const qum = resurs(p, 'n:QUM');
  assert.equal(num(qum.baza_narx), 20); assert.equal(num(qum.joriy_narx), 25); assert.equal(num(qum.farq), 5); close(qum.farq_foiz, 25, 'qum %');
  assert.equal(num(qum.qoldiq_farq), 200); assert.equal(num(qum.smeta_farq), 250); assert.equal(qum.manba, 'kp_katalog'); assert.equal(qum.daraja, 3);
  const sem = resurs(p, 'k:MAT1');
  close(sem.baza_narx, 3200 / 30, 'sement baza narx (hajm bo\'yicha vaznli)'); assert.equal(sem.baza_narx_har_xil, true);
  assert.equal(num(sem.joriy_narx), 120, 'kelajak (04-01) kuzatuvi ishlatilmaydi'); assert.equal(num(sem.qoldiq_farq), 120); assert.equal(num(sem.smeta_farq), 400);
  assert.equal(sem.eskirgan_kun, 64);
  assert.equal(num(resurs(p, 'k:MASH1').farq_foiz), -10); assert.equal(num(resurs(p, 'k:MASH1').qoldiq_farq), -50);
  assert.equal(num(resurs(p, 'k:MAT5').qoldiq_farq), -100, 'MINUS qator: -10 * (60-50)');
  assert.deepEqual(p.resurslar.map(x => x.kalit), ['n:QUM', 'k:CHEL1', 'k:MAT1', 'k:MAT5', 'k:MASH1'], '|qoldiq farqi| kamayish tartibi');
  assert.deepEqual(p.nomalum_resurslar.map(x => x.kalit), ['k:OB1', 'k:MAT9', '?'], 'noma\'lum: baza qoldiq qiymati bo\'yicha');
  assert.equal(p.nomalum_resurslar[0].joriy_narx, undefined, 'noma\'lumda joriy narx YO\'Q (0 ham, baza ham emas)');
  assert.ok(!p.resurslar.some(x => x.kalit === 'k:MAT9' || x.kalit === 'k:OB1'));
  // kat filtri va limit (jami FILTRLANMAYDI)
  r = await kesh({ kat: 'ЧЕЛ' }); assert.deepEqual(r.paket.resurslar.map(x => x.kalit), ['k:CHEL1']); assert.equal(num(r.paket.qoldiq.malum.baza), 1700);
  r = await kesh({ limit: 2 }); assert.equal(r.paket.resurslar.length, 2); assert.equal(r.paket.nomalum_resurslar.length, 2);

  // ── 3) Idempotentlik ──
  y = await yangila(); assert.equal(y.yangilandi, false); assert.equal(y.sabab, 'yangi', '60 s ichida toza kesh qayta hisoblanmaydi');
  y = await yangila({ majbur: true }); assert.equal(y.yangilandi, true);
  assert.deepEqual((await kesh()).paket, p, 'qayta hisob aynan shu paket');
  assert.equal((await q('select count(*)::int c from public.t2_obyekt_narx_kesh where obyekt_id = 1'))[0].c, 1);

  // ── 4) Iflos: kuzatuv yozilsa kesh ESKIRGAN; qayta hisob yangi raqam beradi ──
  const u = await yoz({ kod: 'MAT-9', nom: 'Notanish', birlik: 'kg', kat: 'МАТ', sana: '2026-03-10', narx: 12 });
  assert.equal(u.ok, true);
  r = await kesh(); assert.equal(r.kesh, 'eskirgan'); assert.deepEqual(r.paket, p, 'eskirgan paket ham o\'qiladi (belgi bilan)');
  await yangila({ majbur: true });
  r = await kesh(); assert.equal(r.kesh, 'toza');
  // MAT-9: 100 kg * 12 = 1200 (baza 1000) => smeta malum baza 5700, joriy 6700, farq 1000; qoldiq farq 550, baza 2700, joriy 3250; noma'lum 2030
  assert.equal(num(r.paket.smeta.malum.baza), 5700); assert.equal(num(r.paket.smeta.malum.joriy), 6700); assert.equal(num(r.paket.smeta.malum.farq), 1000);
  assert.equal(num(r.paket.qoldiq.malum.farq), 550); assert.equal(num(r.paket.qoldiq.malum.baza), 2700); assert.equal(num(r.paket.qoldiq.malum.joriy), 3250);
  assert.equal(num(r.paket.qoldiq.nomalum.baza), 2030);
  close(r.paket.qamrov.malum_foiz, 3700 / 5730 * 100, 'qamrov o\'sdi');
  // bekor => yana iflos
  const kid = (await q(`select id, versiya from public.t2_narx_kuzatuv where resurs_kod_key='MAT9' and kompaniya_id=1`))[0];
  assert.equal((await q('select public.t2_narx_kuzatuv_bekor_v1(1,10,$1,$2) as r', [kid.id, kid.versiya]))[0].r.ok, true);
  assert.equal((await kesh()).kesh, 'eskirgan');
  await yangila({ majbur: true });
  assert.equal(num((await kesh()).paket.qoldiq.nomalum.baza), 3030, 'bekor qilingan kuzatuv qaytadan NOMA\'LUM qiladi');
  // boshqa kompaniya kuzatuvi bu kompaniya keshini iflos qilmaydi
  await yoz({ kod: 'X-1', nom: 'X', birlik: 'tn', sana: '2026-03-01', narx: 5 }, 2, 20);
  assert.equal((await kesh()).kesh, 'toza');
  // smeta qatori o'zgarishi (statement trigger): faqat shu obyekt
  await db.exec(`insert into public.t2_qator values (1, 1, 1, 100, 'МАТ')`);
  assert.equal((await kesh()).kesh, 'eskirgan');
  const fl = await q('select obyekt_id from public.t2_obyekt_narx_iflos order by obyekt_id');
  assert.ok(!fl.some(x => String(x.obyekt_id) === '2'), '2-obyekt iflos emas');
  // F2 hajmi o'zgarishi (akt_qator)
  await yangila({ majbur: true }); assert.equal((await kesh()).kesh, 'toza');
  await db.exec(`insert into public.t2_akt values (1, 1); insert into public.t2_akt_qator values (1, 1, null)`);
  assert.equal((await kesh()).kesh, 'eskirgan', 'akt_qator o\'zgarishi akt orqali obyektni topadi');

  // ── 5) Sana: boshqa sana alohida kesh qatori; kelajak kuzatuv shu sanada ishlaydi; eng so'nggi 2 sana saqlanadi ──
  await yangila({ sana: '2026-04-02', majbur: true });
  assert.equal(num(resurs((await kesh({ sana: '2026-04-02' })).paket, 'k:MAT1').joriy_narx), 999);
  assert.equal(num(resurs((await kesh({ sana: D })).paket, 'k:MAT1').joriy_narx), 120);
  await yangila({ sana: '2026-05-01', majbur: true });
  assert.equal((await q('select count(*)::int c from public.t2_obyekt_narx_kesh where obyekt_id = 1'))[0].c, 2);
  assert.equal((await kesh({ sana: D })).kesh, 'yoq'); assert.equal((await kesh({ sana: D })).mavjud_sanalar.length, 2);
  assert.equal((await yangila({ sana: '1990-01-01' })).code, 'SANA_NOTOGRI');

  // ── 6) Partiya yangilash ──
  assert.equal((await q(`select public.t2_obyekt_narx_kesh_yangila_v1(40,'xato',null) as r`))[0].r.code, 'INVALID_INPUT');
  let b = (await q(`select public.t2_obyekt_narx_kesh_yangila_v1(40,'iflos',$1) as r`, [D]))[0].r;
  assert.equal(b.ok, true); assert.equal(b.hisoblandi, 1, 'faqat iflos 1-obyekt'); assert.equal((await kesh()).kesh, 'toza');
  b = (await q(`select public.t2_obyekt_narx_kesh_yangila_v1(40,'iflos',$1) as r`, [D]))[0].r; assert.equal(b.hisoblandi, 0, 'qayta chaqirish ish qilmaydi');
  b = (await q(`select public.t2_obyekt_narx_kesh_yangila_v1(40,'barchasi',$1) as r`, [D]))[0].r; assert.equal(b.hisoblandi, 3);
  assert.equal(b.xato, 0);
  // bo'sh obyekt (2): hamma NULL/0 to'g'ri; ulush NULL (0 emas)
  const e = (await kesh({}, 1, 10, 2)).paket;
  assert.equal(num(e.smeta.baza), 0); assert.equal(e.qamrov.malum_foiz, null); assert.equal(e.qamrov.nomalum_foiz, null); assert.equal(e.resurslar.length, 0);

  // ── 7) Tenant izolyatsiyasi ──
  assert.equal((await kesh({}, 1, 10, 3)).code, 'OBYEKT_NOT_FOUND');
  assert.equal((await kesh({}, 2, 20, 1)).code, 'OBYEKT_NOT_FOUND');
  assert.equal((await yangila({}, 1, 10, 3)).code, 'OBYEKT_NOT_FOUND');
  await fails('select public.t2_narx_dinamika_v1(1,20,1,null,null,50)', [], '42501');
  await fails('select public.t2_narx_dinamika_yangila_v1(1,20,1,null,false,null)', [], '42501');
  // 3-obyekt (kompaniya 2): MAT-9 kuzatuvi 77 — faqat o'z kompaniyasida
  await yangila({ majbur: true }, 2, 20, 3);
  const c2 = (await kesh({}, 2, 20, 3)).paket;
  assert.equal(num(resurs(c2, 'k:MAT9').joriy_narx), 77); assert.equal(num(c2.smeta.malum.farq), 7 * (77 - 10));
  assert.equal(num((await kesh()).paket.qoldiq.nomalum.baza), 3030, '1-kompaniya MAT-9 ni 77 da KO\'RMAYDI');

  // ── 8) Huquqlar / RLS ──
  const g = (await q(`select has_table_privilege('authenticated','public.t2_obyekt_narx_kesh','select') a, has_table_privilege('service_role','public.t2_obyekt_narx_kesh','delete') w,
    has_function_privilege('service_role','public.t2_narx_dinamika_v1(bigint,bigint,bigint,date,text,integer)','execute') x`))[0];
  assert.deepEqual(g, { a: false, w: false, x: true });
  console.log('narx-dinamika-hisob-pglite: OK');
} finally {
  await db.close();
}
