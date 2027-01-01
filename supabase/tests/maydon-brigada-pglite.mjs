// 20270212014100_t2_maydon_brigada_v1 uchun lokal sintetik test (real ma'lumot yo'q, hech qaysi bazaga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/maydon-brigada-pglite.mjs
// Zayavka mavjud t2_usta_zayavka_v1 (20261214300000) ning o'zi bilan sinaladi (parallel zanjir yo'qligini isbotlash uchun).
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270212014100_t2_maydon_brigada_v1';
const oqi = (f) => readFile(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const sql = await oqi(`${nom}.sql`);
const rollback = await oqi(`${nom}.rollback.sql`);
const acceptance = await oqi(`${nom}.acceptance.sql`);
const usta = await oqi('20261214300000_t2_usta_bugun_v1.sql');
let checks = 0;
const rpc = async (fn, ...a) => (await db.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const rad = async (p, re, m) => { await assert.rejects(p, re, m); checks++; };
let n = 0;
const op = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

// Rollar: 11 prorab (hr.tabel.write, fakt.*, procurement.write, smeta.write), 12 brigadir (self.work.*, hr.tabel.write, fakt.read),
// 13 usta/master (self.work.*, fakt.read), 14 kuzatuvchi (faqat fakt.read), 21 boshqa kompaniya prorabi.
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key);
  create table t2_foydalanuvchi(id bigint primary key);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text);
  create table t2_kadr_mustaqil(id bigint primary key, kompaniya_id bigint, ism_sharif text, foydalanuvchi_id bigint);
  create table t2_hr_xodim(kadr_id bigint primary key, kompaniya_id bigint, rol text);
  create table t2_kadr_bog(kadr_id bigint, obyekt_id bigint, holat text, dan date, gacha date);
  create table t2_qator(id bigint primary key, obyekt_id bigint, ota_id bigint, tur text, kod text, nom text, birlik text, hajm numeric, kat text, tartib integer, versiya_holat text default 'faol');
  create table t2_naryad(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, raqam text, holat text, versiya integer);
  create table t2_erp_taminot(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, item_text text, requested_qty numeric,
    unit text, required_date date, note text, status text, requested_by text, operation_id uuid, delivered_qty numeric default 0, version integer default 1);
  create table t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
  create table audit(k bigint, amal text, matn text);
  create table azo(actor bigint, komp bigint, rol text, huquq text[]);
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $$ declare r text; begin
    select rol into r from azo where actor = a and komp = k;
    if r is null then raise exception 'AZO_EMAS' using errcode = '42501'; end if; return r; end $$;
  create function t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql as $$
    select exists (select 1 from azo where actor = a and komp = k and p = any(huquq)) $$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$ begin
    if not t2_permission_allowed_v2(k, a, p) then raise exception 'PERMISSION_DENIED: %', p using errcode = '42501'; end if; end $$;
  create function _t2_topshiriq_doira(a bigint, k bigint, o bigint) returns boolean language sql as $$ select o <> 101 $$;
  create function t2_audit_yoz(k bigint, amal text, tur text, o bigint, matn text, kim text, x text) returns void language sql as $$ insert into audit values (k, amal, matn) $$;
  insert into t2_kompaniya values (1), (2);
  insert into t2_foydalanuvchi values (11), (12), (13), (14), (21);
  insert into t2_obyekt values (100, 1, 'Sintetik obyekt A'), (101, 1, 'Doiradan tashqari'), (200, 2, 'Begona obyekt');
  insert into t2_kadr_mustaqil values (501, 1, 'Ali Sintetik', null), (502, 1, 'Vali Sintetik', null), (503, 1, 'Soli Sintetik', null), (601, 2, 'Begona Odam', null);
  insert into t2_hr_xodim values (501, 1, 'brigadir'), (502, 1, 'ishchi'), (503, 1, 'ishchi');
  insert into t2_kadr_bog values (502, 100, 'faol', null, null);
  insert into t2_qator values
    (1000, 100, null, 'bl', 'E06-001', 'Beton quyish (sintetik)', 'm3', 10, null, 1, 'faol'),
    (1001, 100, 1000, 'rs', 'C101', 'Beton B25', 'm3', 10.15, 'МАТ', 2, 'faol'),
    (1002, 100, 1000, 'rs', 'L001', 'Betonchi mehnati', 'chel.soat', 42, 'ЧЕЛ', 3, 'faol'),
    (1003, 100, 1000, 'rs', 'M001', 'Kran', 'mash.soat', 3, 'МАШ', 4, 'faol'),
    (1004, 100, 1000, 'rs', 'C102', 'Eski armatura', 't', 1, 'МАТ', 5, 'almashtirilgan'),
    (1100, 100, null, 'bl', 'E07-002', 'Faqat mehnat ishi', 'm2', 5, null, 6, 'faol'),
    (1101, 100, 1100, 'rs', 'L002', 'Mehnat', 'chel.soat', 9, 'ЧЕЛ', 7, 'faol'),
    (2000, 200, null, 'bl', 'X', 'Begona ish', 'm3', 1, null, 1, 'faol'),
    (2001, 200, 2000, 'rs', 'X1', 'Begona material', 'm3', 1, 'МАТ', 2, 'faol');
  insert into t2_naryad values (700, 1, 100, 'N-1', 'bajarildi', 3), (701, 1, 100, 'N-2', 'berildi', 1), (702, 2, 200, 'N-9', 'bajarildi', 1);
  insert into azo values
    (11, 1, 'prorab', array['fakt.read','fakt.write','hr.tabel.write','procurement.write','smeta.write']),
    (12, 1, 'brigadir', array['fakt.read','self.work.read','self.work.write','hr.tabel.write']),
    (13, 1, 'usta', array['fakt.read','self.work.read','self.work.write']),
    (14, 1, 'kuzatuvchi', array['fakt.read']),
    (21, 2, 'prorab', array['fakt.read','fakt.write','hr.tabel.write','procurement.write','smeta.write']);
`);
await db.exec(usta);
await db.exec(sql);
const bugun = (await db.query(`select (now() at time zone 'Asia/Tashkent')::date::text d`)).rows[0].d;
const kun = (d) => { const x = new Date(`${bugun}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
const kecha = kun(-1);

// ── P1: brigada ──
let r = await rpc('t2_maydon_brigada_saqla_v1', 11, 1, op(), null, null, '  1-brigada ', 501, null);
ok(r.ok === true && r.versiya === 1, 'brigada yaratildi');
const b1 = r.id;
r = await rpc('t2_maydon_brigada_saqla_v1', 11, 1, op(), null, null, '1-BRIGADA', null, null);
ok(r.ok === false && r.code === 'NOM_BAND', 'faol brigada nomi takrorlanmaydi (katta-kichik harf farqsiz)');
r = await rpc('t2_maydon_brigada_saqla_v1', 11, 1, op(), null, null, '2-brigada', 601, null);
ok(r.ok === false && r.code === 'KADR_BEGONA', 'boshqa kompaniya kadri brigadir bo\'lolmaydi');
const opB2 = op();
r = await rpc('t2_maydon_brigada_saqla_v1', 12, 1, opB2, null, null, '2-brigada', null, null);
ok(r.ok === true, 'brigadir ham brigada yarata oladi (hr.tabel.write)');
const b2 = r.id;
r = await rpc('t2_maydon_brigada_saqla_v1', 12, 1, opB2, null, null, '2-brigada', null, null);
ok(r.ok === true && r.takror === true && r.id === b2, 'bir xil operation_id - ikkinchi brigada yaratilmaydi');
ok((await db.query(`select count(*)::int n from t2_maydon_brigada`)).rows[0].n === 2, 'jadvalda 2 ta brigada');
r = await rpc('t2_maydon_brigada_azo_v1', 11, 1, opB2, b1, 502, 'qosh', bugun);
ok(r.ok === false && r.code === 'OPERATION_ID_ZIDDIYAT', 'boshqa amal bilan shu operation_id - ziddiyat');
await rad(rpc('t2_maydon_brigada_saqla_v1', 13, 1, op(), null, null, '3-brigada', null, null), /PERMISSION_DENIED: hr.tabel.write/, 'usta brigada yarata olmaydi');
await rad(rpc('t2_maydon_brigada_saqla_v1', 21, 1, op(), null, null, 'x', null, null), /AZO_EMAS/, 'a\'zo bo\'lmagan rad');
r = await rpc('t2_maydon_brigada_saqla_v1', 11, 1, op(), b1, 5, '1-brigada', 501, 'faol');
ok(r.ok === false && r.code === 'VERSIYA_ESKI' && r.versiya === 1, 'eski versiya rad');

// A'zolik: 502 va 503 kecha 1-brigadaga, bugun 503 2-brigadaga ko'chadi.
r = await rpc('t2_maydon_brigada_azo_v1', 11, 1, op(), b1, 502, 'qosh', kecha); ok(r.ok === true, '502 kechadan 1-brigadada');
r = await rpc('t2_maydon_brigada_azo_v1', 11, 1, op(), b1, 503, 'qosh', kecha); ok(r.ok === true, '503 kechadan 1-brigadada');
r = await rpc('t2_maydon_brigada_azo_v1', 11, 1, op(), b1, 502, 'qosh', bugun); ok(r.ok === true && r.ozgarmadi === true, 'allaqachon a\'zo - o\'zgarmadi');
r = await rpc('t2_maydon_brigada_azo_v1', 12, 1, op(), b2, 503, 'qosh', bugun);
ok(r.ok === true && r.kochirildi_brigadadan === b1, '503 bugun 2-brigadaga ko\'chdi');
let azo503 = (await db.query(`select brigada_id, dan::text, gacha::text from t2_maydon_brigada_azo where kadr_id = 503 order by dan`)).rows;
ok(azo503.length === 2 && azo503[0].gacha === kecha && azo503[1].dan === bugun && azo503[1].gacha === null, '503 tarixi: kecha 1-brigada, bugundan 2-brigada');
r = await rpc('t2_maydon_brigada_azo_v1', 11, 1, op(), b1, 601, 'qosh', bugun); ok(r.ok === false && r.code === 'KADR_BEGONA', 'begona kadr a\'zo bo\'lmaydi');
r = await rpc('t2_maydon_brigada_azo_v1', 11, 1, op(), b1, 503, 'chiqar', bugun); ok(r.ok === false && r.code === 'AZO_EMAS', '503 bugun 1-brigadada emas');
r = await rpc('t2_maydon_ol_v1', 14, 1, 'brigadalar', JSON.stringify({ obyekt_id: 100, sana: bugun }));
const br = Object.fromEntries(r.brigadalar.map((x) => [x.nom, x.azolar.map((a) => a.kadr_id)]));
ok(r.ok === true && JSON.stringify(br['1-brigada']) === '[502]' && JSON.stringify(br['2-brigada']) === '[503]' && r.brigadalar.find((x) => x.nom === '1-brigada').brigadir === 'Ali Sintetik', 'bugungi tarkib: 1-brigada [502], 2-brigada [503]');
ok(r.kadrlar.length === 3 && r.kadrlar[0].kadr_id === 502 && r.kadrlar[0].obyektda === true && !r.kadrlar.some((k) => k.kadr_id === 601), 'kadrlar: obyektdagi birinchi, begona yo\'q');
r = await rpc('t2_maydon_ol_v1', 14, 1, 'brigadalar', JSON.stringify({ sana: kecha }));
ok(JSON.stringify(r.brigadalar.find((x) => x.nom === '1-brigada').azolar.map((a) => a.kadr_id)) === '[503,502]', 'kechagi tarkib: 1-brigada [502, 503]');

// ── P1: obyekt tabeli ──
r = await rpc('t2_maydon_davomat_yoz_v1', 12, 1, op(), 100, bugun, JSON.stringify([{ kadr_id: 502, soat: 8 }, { kadr_id: 503, soat: 0, sabab: 'kasal' }, { kadr_id: 501, soat: 10.5 }]));
ok(r.ok === true && r.yangi === 3 && r.ozgardi === 0, 'brigadir bugungi tabelni yozdi: 3 yangi');
let dv = (await db.query(`select kadr_id, brigada_id, soat::text, sabab from t2_maydon_davomat order by kadr_id`)).rows;
ok(dv[0].kadr_id === 501 && dv[0].brigada_id === null && dv[1].brigada_id === b1 && dv[2].brigada_id === b2 && dv[2].sabab === 'kasal' && dv[1].soat === '8.00',
  'brigada sanadagi a\'zolikdan: 501 brigadasiz, 502 -> 1, 503 -> 2');
r = await rpc('t2_maydon_davomat_yoz_v1', 12, 1, op(), 100, bugun, JSON.stringify([{ kadr_id: 502, soat: 8 }, { kadr_id: 501, soat: 9, sabab: 'kasal' }, { kadr_id: 503, ochir: true }]));
ok(r.ok === true && r.yangi === 0 && r.ozgardi === 1 && r.ozgarmadi === 1 && r.ochirildi === 1, 'faqat o\'zgargan yoziladi: 1 o\'zgardi, 1 tegilmadi, 1 o\'chdi');
ok((await db.query(`select sabab from t2_maydon_davomat where kadr_id = 501`)).rows[0].sabab === null, 'soat > 0 bo\'lsa kelmaslik sababi saqlanmaydi');
r = await rpc('t2_maydon_davomat_yoz_v1', 12, 1, op(), 100, bugun, JSON.stringify([{ kadr_id: 502, soat: 0 }]));
ok(r.ok === false && r.code === 'SABAB_KERAK', '0 soat - sabab majburiy');
r = await rpc('t2_maydon_davomat_yoz_v1', 12, 1, op(), 100, bugun, JSON.stringify([{ kadr_id: 502, soat: 25 }]));
ok(r.ok === false && r.code === 'SOAT_NOTOGRI', '24 soatdan ko\'p rad');
r = await rpc('t2_maydon_davomat_yoz_v1', 12, 1, op(), 100, bugun, JSON.stringify([{ kadr_id: 502, soat: 8 }, { kadr_id: 601, soat: 8 }]));
ok(r.ok === false && r.code === 'KADR_BEGONA', 'begona kadr - hech narsa yozilmaydi');
r = await rpc('t2_maydon_davomat_yoz_v1', 12, 1, op(), 100, kun(1), JSON.stringify([{ kadr_id: 502, soat: 8 }]));
ok(r.ok === false && r.code === 'SANA_NOTOGRI', 'ertangi kun tabeli rad');
r = await rpc('t2_maydon_davomat_yoz_v1', 12, 1, op(), 101, bugun, JSON.stringify([{ kadr_id: 502, soat: 8 }]));
ok(r.ok === false && r.code === 'DOIRA_YOQ', 'obyekt doirasidan tashqari rad');
r = await rpc('t2_maydon_davomat_yoz_v1', 11, 1, op(), 200, bugun, JSON.stringify([{ kadr_id: 502, soat: 8 }]));
ok(r.ok === false && r.code === 'OBYEKT_BEGONA', 'boshqa kompaniya obyekti rad');
await rad(rpc('t2_maydon_davomat_yoz_v1', 13, 1, op(), 100, bugun, JSON.stringify([{ kadr_id: 502, soat: 8 }])), /PERMISSION_DENIED/, 'usta tabel yoza olmaydi');
r = await rpc('t2_maydon_ol_v1', 14, 1, 'davomat', JSON.stringify({ obyekt_id: 100, dan: kecha, gacha: bugun }));
ok(r.ok === true && r.qatorlar.length === 2 && r.qatorlar.map((x) => `${x.kadr_id}:${Number(x.soat)}`).join(',') === '501:9,502:8','o\'qish: 2 qator (501: 9, 502: 8)');
r = await rpc('t2_maydon_ol_v1', 14, 1, 'davomat', JSON.stringify({ obyekt_id: 100, dan: kun(-70), gacha: bugun }));
ok(r.ok === false && r.code === 'DAVR_NOTOGRI', '62 kundan uzun davr rad');

// ── P6: to'xtalish ──
r = await rpc('t2_maydon_prostoy_yoz_v1', 13, 1, op(), 100, bugun, 3.5, 'ob_havo', null, 1000, b1, 6, null);
ok(r.ok === true && r.javobgar === 'tabiat', 'master to\'xtalish yozdi; javobgar sababdan: ob-havo -> tabiat');
const p1 = r.id;
r = await rpc('t2_maydon_prostoy_yoz_v1', 11, 1, op(), 100, bugun, 2, 'material_yoq', 'yetkazuvchi', null, null, null, null);
ok(r.ok === true && r.javobgar === 'yetkazuvchi', 'prorab javobgarni o\'zgartirdi');
r = await rpc('t2_maydon_prostoy_yoz_v1', 11, 1, op(), 100, bugun, 1, 'boshqa', null, null, null, null, ' ');
ok(r.ok === false && r.code === 'IZOH_KERAK', '«boshqa» sababga izoh majburiy');
r = await rpc('t2_maydon_prostoy_yoz_v1', 11, 1, op(), 100, bugun, 1, 'front_yoq', null, 2000, null, null, null);
ok(r.ok === false && r.code === 'ISH_BEGONA', 'boshqa obyekt ishi bog\'lanmaydi');
r = await rpc('t2_maydon_prostoy_yoz_v1', 11, 1, op(), 100, bugun, 1, 'front_yoq', null, 1004, null, null, null);
ok(r.ok === false && r.code === 'ISH_BEGONA', 'almashtirilgan (faol emas) qator bog\'lanmaydi');
r = await rpc('t2_maydon_prostoy_yoz_v1', 11, 1, op(), 100, bugun, 0, 'texnika', null, null, null, null, null);
ok(r.ok === false && r.code === 'SOAT_NOTOGRI', '0 soat to\'xtalish rad');
await rad(rpc('t2_maydon_prostoy_yoz_v1', 14, 1, op(), 100, bugun, 1, 'texnika', null, null, null, null, null), /PERMISSION_DENIED: fakt.write/, 'kuzatuvchi to\'xtalish yoza olmaydi');
r = await rpc('t2_maydon_prostoy_bekor_v1', 11, 1, op(), p1, '');
ok(r.ok === false && r.code === 'SABAB_KERAK', 'bekor qilish sababsiz emas');
const opBekor = op();
r = await rpc('t2_maydon_prostoy_bekor_v1', 11, 1, opBekor, p1, 'xato kiritilgan');
ok(r.ok === true, 'to\'xtalish bekor qilindi');
r = await rpc('t2_maydon_prostoy_bekor_v1', 11, 1, opBekor, p1, 'xato kiritilgan');
ok(r.ok === true && r.takror === true, 'bekor - idempotent');
r = await rpc('t2_maydon_ol_v1', 14, 1, 'prostoy', JSON.stringify({ obyekt_id: 100, dan: bugun, gacha: bugun }));
ok(r.qatorlar.length === 2 && r.qatorlar[0].holat === 'bekor' && r.qatorlar[0].ish === 'Beton quyish (sintetik)' && r.qatorlar[0].brigada === '1-brigada' && r.qatorlar[1].holat === 'faol', 'o\'qish: bekor ham ko\'rinadi (tarix), ish va brigada nomi bilan');

// ── P8: master material talabnomasi ──
r = await rpc('t2_maydon_ol_v1', 13, 1, 'ishlar', JSON.stringify({ obyekt_id: 100 }));
ok(r.ok === true && r.qatorlar.length === 1 && r.qatorlar[0].qator_id === 1000 && r.qatorlar[0].resurs_soni === 1, '1-bosish: faqat material resursi bor faol ish (mehnat ishi yo\'q)');
r = await rpc('t2_maydon_ol_v1', 13, 1, 'ish_resurs', JSON.stringify({ obyekt_id: 100, qator_id: 1000 }));
ok(r.qatorlar.length === 1 && r.qatorlar[0].nom === 'Beton B25' && r.qatorlar[0].birlik === 'm3', '2-bosish: faqat material (mehnat, mashina, almashtirilgan yo\'q)');
const opM = op();
r = await rpc('t2_maydon_material_sorov_v1', 13, 1, opM, 100, 1000, 1001, 4.5, kun(2), 'ertalab');
ok(r.ok === true && r.holat === 'submitted' && r.nomi === 'Beton B25' && r.birlik === 'm3', '3-bosish: talabnoma yuborildi, nom/birlik smetadan');
const z = (await db.query(`select item_text, requested_qty::text q, unit, status, note from t2_erp_taminot where id = $1`, [r.zayavka_id])).rows[0];
ok(z.item_text === 'Beton B25' && z.q === '4.5' && z.unit === 'm3' && z.status === 'submitted' && z.note.startsWith('Ustadan: E06-001 Beton quyish'), 'zayavka mavjud zanjirda (t2_erp_taminot, Ustadan, ish nomi izohda)');
r = await rpc('t2_maydon_material_sorov_v1', 13, 1, opM, 100, 1000, 1001, 4.5, kun(2), 'ertalab');
ok(r.ok === true && r.takror === true, 'takror bosish - ikkinchi zayavka yo\'q');
ok((await db.query(`select count(*)::int n from t2_erp_taminot`)).rows[0].n === 1, 'zayavkalar soni 1');
r = await rpc('t2_maydon_material_sorov_v1', 13, 1, op(), 100, 1000, 1002, 3, null, null);
ok(r.ok === false && r.code === 'RESURS_BEGONA', 'mehnat resursi talab qilinmaydi');
r = await rpc('t2_maydon_material_sorov_v1', 13, 1, op(), 100, 1000, 1004, 3, null, null);
ok(r.ok === false && r.code === 'RESURS_BEGONA', 'almashtirilgan resurs talab qilinmaydi');
r = await rpc('t2_maydon_material_sorov_v1', 13, 1, op(), 100, 2000, 2001, 3, null, null);
ok(r.ok === false && r.code === 'ISH_BEGONA', 'boshqa obyekt ishi rad');
r = await rpc('t2_maydon_material_sorov_v1', 13, 1, op(), 100, 1000, 1001, 0, null, null);
ok(r.ok === false && r.code === 'MIQDOR_NOTOGRI', 'miqdor 0 rad');
await rad(rpc('t2_maydon_material_sorov_v1', 14, 1, op(), 100, 1000, 1001, 1, null, null), /PERMISSION_DENIED: procurement.write/, 'kuzatuvchi talabnoma bera olmaydi');
r = await rpc('t2_maydon_ol_v1', 14, 1, 'material', JSON.stringify({ obyekt_id: 100, dan: bugun, gacha: bugun }));
ok(r.qatorlar.length === 1 && r.qatorlar[0].holat === 'submitted' && r.qatorlar[0].ish === 'Beton quyish (sintetik)', 'talabnomalar ro\'yxati zayavka holati bilan');

// ── P8: naryad qabul imzosi ──
r = await rpc('t2_maydon_naryad_imzo_v1', 13, 1, op(), 701, 'master', null);
ok(r.ok === false && r.code === 'NARYAD_BAJARILMAGAN', 'bajarilmagan naryad imzolanmaydi');
r = await rpc('t2_maydon_naryad_imzo_v1', 13, 1, op(), 700, 'master', 'hajm mos');
ok(r.ok === true && r.rol === 'master', 'master imzoladi');
r = await rpc('t2_maydon_naryad_imzo_v1', 12, 1, op(), 700, 'master', null);
ok(r.ok === true && r.allaqachon === true && r.imzoladi_actor_id === 13, 'shu rolda ikkinchi imzo yo\'q - kim imzolagani qaytadi');
r = await rpc('t2_maydon_naryad_imzo_v1', 12, 1, op(), 700, 'brigadir', null);
ok(r.ok === true && !r.allaqachon, 'brigadir imzoladi');
r = await rpc('t2_maydon_naryad_imzo_v1', 12, 1, op(), 702, 'brigadir', null);
ok(r.ok === false && r.code === 'TOPILMADI', 'boshqa kompaniya naryadi topilmaydi');
await rad(rpc('t2_maydon_naryad_imzo_v1', 14, 1, op(), 700, 'master', null), /PERMISSION_DENIED: smeta.write/, 'kuzatuvchi imzolay olmaydi');
ok((await db.query(`select holat from t2_naryad where id = 700`)).rows[0].holat === 'bajarildi', 'naryad holati o\'zgarmadi');
r = await rpc('t2_maydon_ol_v1', 14, 1, 'naryad_imzo', JSON.stringify({ obyekt_id: 100 }));
ok(r.qatorlar.length === 2 && r.qatorlar.map((x) => x.rol).join(',') === 'brigadir,master' && r.qatorlar[0].naryad_versiya === 3, 'imzolar ro\'yxati (naryad versiyasi bilan)');

// ── P5: kunlik hisobot ──
const bolim = { fakt: [{ kod: 'E06-001', nom: 'Beton quyish (sintetik)', birlik: 'm3', hajm: 4 }], texnika: [{ nom: 'Kran', raqam: '01A001AA', reys: 2 }], foto: { soni: 3 } };
const opH = op();
r = await rpc('t2_maydon_kunlik_hisobot_v1', 11, 1, opH, 100, bugun, JSON.stringify(bolim));
const yil = Number(bugun.slice(0, 4));
ok(r.ok === true && r.raqam === `ЕО-1/${yil}` && r.versiya === 1 && r.sana === bugun, 'hisobot: raqam ЕО-1/<yil>, versiya 1');
const h1 = r.id;
r = await rpc('t2_maydon_kunlik_hisobot_v1', 11, 1, opH, 100, bugun, JSON.stringify(bolim));
ok(r.ok === true && r.takror === true && r.id === h1, 'takror bosish - o\'sha hujjat');
r = await rpc('t2_maydon_kunlik_hisobot_v1', 11, 1, op(), 100, bugun, JSON.stringify(bolim));
ok(r.ok === true && r.ozgarmadi === true && r.id === h1, 'mazmun o\'zgarmasa yangi versiya yo\'q');
r = await rpc('t2_maydon_ol_v1', 14, 1, 'hisobot', JSON.stringify({ id: h1 }));
const t1 = r.hisobot.tarkib;
ok(t1.obyekt === 'Sintetik obyekt A' && t1.odamlar.length === 2 && t1.prostoy.length === 1 && t1.prostoy[0].sabab === 'material_yoq' && t1.material_sorov.length === 1
  && t1.fakt[0].hajm === 4 && t1.foto_soni === 3 && t1.manba.odamlar === 'server' && t1.manba.fakt === 'mijoz', 'tarkib: odamlar 2, to\'xtalish 1 (bekor kirmaydi), talabnoma 1, fakt, foto, manba belgisi');
await rpc('t2_maydon_davomat_yoz_v1', 12, 1, op(), 100, bugun, JSON.stringify([{ kadr_id: 503, soat: 4 }]));
r = await rpc('t2_maydon_kunlik_hisobot_v1', 11, 1, op(), 100, bugun, JSON.stringify(bolim));
ok(r.ok === true && r.versiya === 2 && r.raqam === `ЕО-1/${yil}` && r.id !== h1, 'odam qo\'shildi - 2-versiya, raqam o\'sha');
ok((await db.query(`select jsonb_array_length(tarkib->'odamlar') n from t2_maydon_kunlik_hisobot where id = $1`, [h1])).rows[0].n === 2, '1-versiya o\'zgarmadi (muzlagan)');
r = await rpc('t2_maydon_kunlik_hisobot_v1', 11, 1, op(), 100, kecha, JSON.stringify({}));
// Raqam hisobot kunining yili bo'yicha yuradi: 1-yanvarda «kecha» o'tgan yil, unda birinchi raqam.
const kechaYil = Number(kecha.slice(0, 4));
ok(r.ok === true && r.raqam === (kechaYil === yil ? `ЕО-2/${yil}` : `ЕО-1/${kechaYil}`) && r.versiya === 1, 'kechagi kun - o\'z yilida keyingi raqam');
r = await rpc('t2_maydon_kunlik_hisobot_v1', 11, 1, op(), 100, bugun, JSON.stringify({ fakt: [{ nom: 'x', hajm: 'ko\'p' }] }));
ok(r.ok === false && r.code === 'FAKT_QATOR_NOTOGRI', 'hajm son emas - rad');
r = await rpc('t2_maydon_kunlik_hisobot_v1', 11, 1, op(), 100, bugun, JSON.stringify({ fakt: { nom: 'x' } }));
ok(r.ok === false && r.code === 'BOLIMLAR_NOTOGRI', 'fakt ro\'yxat emas - rad');
await rad(rpc('t2_maydon_kunlik_hisobot_v1', 13, 1, op(), 100, bugun, JSON.stringify(bolim)), /PERMISSION_DENIED: fakt.write/, 'usta buyurtmachiga hisobot chiqara olmaydi');
r = await rpc('t2_maydon_ol_v1', 14, 1, 'hisobotlar', JSON.stringify({ obyekt_id: 100, dan: kecha, gacha: bugun }));
ok(r.qatorlar.length === 2 && r.qatorlar[0].sana === bugun && r.qatorlar[0].versiya === 2, 'ro\'yxat: har kun oxirgi versiya');
r = await rpc('t2_maydon_kunlik_hisobot_v1', 21, 2, op(), 200, bugun, JSON.stringify({}));
ok(r.ok === true && r.raqam === `ЕО-1/${yil}`, 'boshqa kompaniyada raqam alohida');
r = await rpc('t2_maydon_ol_v1', 21, 2, 'hisobot', JSON.stringify({ id: h1 }));
ok(r.ok === false && r.code === 'TOPILMADI', 'boshqa kompaniya hisobotni ko\'rmaydi');

// ── O'qish: ruxsat va noto'g'ri so'rov ──
await rad(rpc('t2_maydon_ol_v1', 21, 1, 'brigadalar', '{}'), /AZO_EMAS/, 'a\'zo emas - o\'qiy olmaydi');
r = await rpc('t2_maydon_ol_v1', 14, 1, 'nomalum', '{}'); ok(r.ok === false && r.code === 'BOLIM_NOMALUM', 'noma\'lum bo\'lim');
r = await rpc('t2_maydon_ol_v1', 14, 1, 'davomat', JSON.stringify({ obyekt_id: 'abc' })); ok(r.ok === false && r.code === 'FILTR_NOTOGRI', 'filtr turi xato');
r = await rpc('t2_maydon_ol_v1', 14, 1, 'davomat', JSON.stringify({ obyekt_id: 200, dan: bugun, gacha: bugun })); ok(r.ok === false && r.code === 'OBYEKT_BEGONA', 'begona obyekt');
ok((await db.query(`select count(*)::int n from audit where amal like 'maydon_%'`)).rows[0].n >= 15, 'har yozuv auditga tushdi');

// ── Qabul va rollback ──
const acc = await db.query(acceptance);
ok(acc.rows.length === 7 && acc.rows.every((x) => x.ok === true), 'acceptance: hamma qator true ' + JSON.stringify(acc.rows.filter((x) => x.ok !== true)));
await db.exec(rollback);
const qoldi = (await db.query(`select count(*)::int n from pg_class where relname like 't2_maydon_%'`)).rows[0].n
  + (await db.query(`select count(*)::int n from pg_proc where proname like 't2_maydon_%' or proname like '_t2_maydon_%'`)).rows[0].n;
ok(qoldi === 0, 'rollback hammasini olib tashladi');
ok((await db.query(`select count(*)::int n from t2_erp_taminot`)).rows[0].n === 1, 'rollback mavjud zayavkaga tegmadi');
console.log(`maydon-brigada-pglite: ${checks} tekshiruv o'tdi`);
