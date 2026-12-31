// 20270303164100: TO qoidalari, bajarilgan TO, ta'mir jurnali, ombor chiqimiga havola - ruxsat, tenant, idempotentlik, muddat, bekor qilish, rollback.
// Sintetik pglite (prod emas). Transport moduli (t2_tr_*) HAQIQIY migratsiyadan yuradi; kutilgan qiymatlar qo'lda hisoblangan.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { AUDIT_FK_MIGRATSIYA, auditFkSql } from './lib/audit-fk.mjs';

const dir = process.env.PGLITE_DIR;
const { PGlite } = await import(dir ? pathToFileURL(resolve(dir, 'dist/index.js')).href : '@electric-sql/pglite');
const sql = (p) => readFile(new URL(p, import.meta.url), 'utf8');
const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const tayyor = await sql('../migrations/20270101000000_t2_ombor_tayyor_v1.sql');
const kalitFn = /CREATE OR REPLACE FUNCTION public\.t2_ombor_kalit_v1\([\s\S]*?\$function\$;/.exec(tayyor); assert.ok(kalitFn);

const olFn = async (fayl, nom) => { const m = new RegExp(`create or replace function public\\.${nom}\\([\\s\\S]*?end \\$\\$;`).exec(await sql(`../migrations/${fayl}.sql`)); assert.ok(m, nom); return m[0]; };
const doiraFn = [await olFn('20270220100000_t2_darvoza_v1', '_t2_obyekt_doira_ok'), await olFn('20261108600000_t2_topshiriq_v1', '_t2_topshiriq_doira')]; // obyekt doirasi - HAQIQIY funksiyalar

// 15 - mexanik, faqat 8-obyekt biriktirilgan (18-obyekt unga yopiq);
// 10 - mexanik, 11 - rahbar (faqat ko'radi), 12 - ruxsatsiz a'zo, 13 - mexanik, lekin ombor/hujjat ruxsati yo'q, 14 - dispetcher, 20 - 2-kompaniya mexanigi
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key); insert into public.t2_kompaniya values (1), (2);
  create table public.t2_foydalanuvchi(id bigint primary key); insert into public.t2_foydalanuvchi values (10), (11), (12), (13), (14), (15), (20);
  create table public.t2_kontragent(id bigint primary key, kompaniya_id bigint);
  create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, holat text);
  insert into public.t2_azolik select case when id = 20 then 2 else 1 end, id, 'faol' from public.t2_foydalanuvchi;
  alter table public.t2_azolik add column rol text not null default 'mexanik';
  create table public.t2_obyekt_foydalanuvchi_ruxsat(obyekt_id bigint, foydalanuvchi_id bigint, holat text); insert into public.t2_obyekt_foydalanuvchi_ruxsat values (8, 15, 'faol'), (18, 15, 'bekor');
  create function public.t2_platforma_superadmin(bigint) returns boolean language sql as $$ select false $$;
  create table public.t2_kadr_mustaqil(id bigint primary key, kompaniya_id bigint);
  create table public.t2_texnika_mustaqil(id bigint primary key, kompaniya_id bigint, nomi text); insert into public.t2_texnika_mustaqil values (500, 1, 'Eski yozuv');
  create table public.t2_sklad_mustaqil(id bigint primary key, kompaniya_id bigint, nomi text); insert into public.t2_sklad_mustaqil values (9, 1, 'Markaziy'), (99, 2, 'Begona');
  create function public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id bigint, p_actor_id bigint) returns text language plpgsql as $$
    begin if (p_kompaniya_id = 1 and p_actor_id between 10 and 15) or (p_kompaniya_id = 2 and p_actor_id = 20) then return 'azo'; end if; raise exception 'NOT_MEMBER' using errcode = '42501'; end $$;
  create function public.t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql as $$ select
    (a in (10, 15, 20) and p in ('machinery.read', 'machinery.write', 'warehouse.read')) or (a = 13 and p in ('machinery.read', 'machinery.write')) or (a = 11 and p in ('machinery.read', 'warehouse.read', 'fakt.read')) or (a = 14 and p in ('logistics.read', 'logistics.dispatch', 'logistics.trip')) $$;
  create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$
    begin if not public.t2_permission_allowed_v2(k, a, p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create function public.t2_xarajat_kirit_v1() returns jsonb language sql as $$ select '{}'::jsonb $$;
`);
await db.exec(auditFkSql());
await db.exec('alter table public.t2_obyekt add column if not exists nom text; alter table public.t2_obyekt add column if not exists lat numeric; alter table public.t2_obyekt add column if not exists lng numeric');
await db.exec("insert into public.t2_obyekt(id, kompaniya_id, nom) values (8, 1, 'Obyekt A'), (18, 1, 'Obyekt B'), (80, 2, 'Begona')");
await db.exec(await sql(AUDIT_FK_MIGRATSIYA + '.sql'));
await db.exec(await sql('../migrations/20261123000000_t2_transport_v1.sql'));
await db.exec("alter table public.t2_tr_mashina add column tur_kod text");
await db.exec(kalitFn[0]);
for (const f of doiraFn) await db.exec(f);
await db.exec(`
  create table public.t2_maydon_prostoy(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, sana date, soat numeric, sabab text, izoh text, holat text default 'faol');
  create table public.t2_sklad_harakat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, operatsiya text, sana date, nomi text, birligi text, obyomi numeric, qabul_qiluvchi text, izoh text, holat text default 'faol', manba text,
    narx numeric, m29_hujjat_id bigint, c11_sklad_id bigint, c11_storno_of_id bigint, c11_hedef_obyekt_id bigint, c11_juft_id bigint);
`);
const mig = '../migrations/20270303164100_t2_tr_tamir_v1';
await db.exec(await sql(mig + '.sql'));
await db.exec(await sql(mig + '.sql')); // qayta qo'llash xavfsiz
const qabul = async () => { for (const r of await q(await sql(mig + '.acceptance.sql'))) assert.equal(r.ok, true, r.tekshiruv); };
await qabul();

const kun = (n) => new Date(Date.now() + 5 * 3600_000 + n * 86400_000).toISOString().slice(0, 10); // Toshkent kuni
let n = 0;
const U = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const yozOp = async (op, amal, d, { actor = 10, k = 1 } = {}) => (await q('select public.t2_tr_tamir_yoz_v1($1,$2,$3,$4) as r', [k, actor, op, { amal, ...d }]))[0].r;
const yoz = (amal, d, x) => yozOp(U(++n), amal, d, x);
const ok = async (amal, d, x) => { const r = await yoz(amal, d, x); assert.equal(r.ok, true, `${amal}: ${JSON.stringify(r)}`); return r; };
const rad = async (kod, amal, d, x) => { const r = await yoz(amal, d, x); assert.equal(r.ok, false, `${amal} ${kod}`); assert.equal(r.code, kod, JSON.stringify(r)); return r; };
const ol = async (bolim, f = {}, { actor = 10, k = 1 } = {}) => (await q('select public.t2_tr_tamir_ol_v1($1,$2,$3,$4) as r', [k, actor, bolim, f]))[0].r;
const mashina = async (id) => { const r = await ol('mashina', { id }); assert.equal(r.ok, true, JSON.stringify(r)); return r; };
const karta = async (id) => { const [m] = await q('select odometr_km::float8 as km, motosoat::float8 as soat, holat, versiya from public.t2_tr_mashina where id = $1', [id]); return m; };
let reysOp = 900000;
const tr = async (fn, d, { actor = 10, k = 1 } = {}) => { const r = (await q(`select public.${fn}($1,$2,$3,$4) as r`, [k, actor, U(++reysOp), d]))[0].r; assert.equal(r.ok, true, fn + JSON.stringify(r)); return r; };

// Mashinalar MAVJUD RPC orqali (yangi mashina jadvali yo'q)
const eks = (await tr('t2_tr_mashina_saqla_v1', { nomi: 'Ekskavator S', turi: 'ekskavator', davlat_raqami: '01S001', motosoat: 1000, texnika_id: 500 })).id;
const sam = (await tr('t2_tr_mashina_saqla_v1', { nomi: 'Samosval S', turi: 'samosval' })).id;
const beg = (await tr('t2_tr_mashina_saqla_v1', { nomi: 'Begona', turi: 'yuk', odometr_km: 5 }, { actor: 20, k: 2 })).id;

// --- Ruxsat va tenant
await assert.rejects(yoz('hisoblagich', { mashina_id: eks, versiya: 1, motosoat: 1001 }, { actor: 11 }), /PERMISSION_DENIED/);
await assert.rejects(yoz('hisoblagich', { mashina_id: eks, versiya: 1, motosoat: 1001 }, { actor: 20 }), /NOT_MEMBER/);
await assert.rejects(ol('royxat', {}, { actor: 12 }), /PERMISSION_DENIED/);
await assert.rejects(ol('royxat', {}, { actor: 20 }), /NOT_MEMBER/);
await assert.rejects(ol('prostoylar', {}, { actor: 11 }), /PERMISSION_DENIED/);
assert.equal((await ol('royxat', {}, { actor: 14 })).ok, true); // dispetcher ko'radi (logistics.read)
await rad('MASHINA_TOPILMADI', 'hisoblagich', { mashina_id: beg, versiya: 1, km: 10 });
assert.equal((await ol('mashina', { id: beg })).code, 'MASHINA_TOPILMADI');
assert.deepEqual((await ol('royxat')).mashinalar.map((m) => m.nomi), ['Ekskavator S', 'Samosval S']);
assert.equal((await yozOp(null, 'tamir_och', { mashina_id: eks })).code, 'OPERATION_ID_REQUIRED');
await rad('INVALID_INPUT', 'boshqa', {});

// --- Qoida: oraliqni foydalanuvchi kiritadi, tizim o'ylab topmaydi
await rad('INTERVAL_KERAK', 'qoida_saqla', { mashina_id: eks, nom: 'TO-1' });
await rad('YAQIN_KATTA', 'qoida_saqla', { mashina_id: eks, nom: 'TO-1', interval_soat: 250, yaqin_soat: 251 });
await rad('YAQIN_KATTA', 'qoida_saqla', { mashina_id: eks, nom: 'TO-1', interval_soat: 250, yaqin_km: 5 });
await rad('INVALID_INPUT', 'qoida_saqla', { mashina_id: eks, nom: 'T', interval_soat: 250 });
await rad('INVALID_INPUT', 'qoida_saqla', { mashina_id: eks, nom: 'TO-1', interval_soat: 0 });
await rad('INVALID_INPUT', 'qoida_saqla', { mashina_id: eks, nom: 'TO-1', interval_soat: 'ko‘p' });
await rad('INVALID_INPUT', 'qoida_saqla', { mashina_id: eks, nom: 'TO-1', interval_kun: '1.5' });
await rad('SANA_KERAK', 'qoida_saqla', { mashina_id: eks, nom: 'TO-1', interval_soat: 250, motosoat: 900 });
await rad('DATE_IN_FUTURE', 'qoida_saqla', { mashina_id: eks, nom: 'TO-1', interval_soat: 250, oxirgi_sana: kun(1) });
const to1 = (await ok('qoida_saqla', { mashina_id: eks, nom: 'TO-1', interval_soat: 250, yaqin_soat: 20, oxirgi_sana: kun(-40), motosoat: 800 })).id;
await rad('QOIDA_BOR', 'qoida_saqla', { mashina_id: eks, nom: ' to-1 ', interval_kun: 30 });
const moy = (await ok('qoida_saqla', { mashina_id: eks, nom: 'Moy almashtirish', interval_soat: 500, interval_kun: 180, yaqin_kun: 10 })).id;
{
  const m = (await mashina(eks)).mashina;
  // TO-1: 800 + 250 = 1050; hozir 1000 -> 50 qoldi, chegara 20 -> vaqtida
  assert.deepEqual([m.motosoat, m.soat_manba, m.soat_sana, m.km, m.km_manba], [1000, 'karta', null, null, null]);
  assert.deepEqual(m.qoidalar[0].muddat, { holat: 'vaqtida', mezonlar: [{ tur: 'soat', holat: 'vaqtida', qoldi: 50, sabab: null, keyingi: 1050, chegara_yoq: false }] });
  assert.deepEqual([m.qoidalar[0].oxirgi.boshlangich, m.qoidalar[0].oxirgi.motosoat], [true, 800]);
  // Moy: oxirgisi yozilmagan -> nomalum (0 yoki "vaqtida" emas)
  assert.equal(m.qoidalar[1].muddat.holat, 'nomalum'); assert.equal(m.qoidalar[1].oxirgi, null);
  assert.deepEqual(m.qoidalar[1].muddat.mezonlar.map((x) => x.sabab), ['oxirgi_yoq', 'oxirgi_yoq']);
}
assert.equal((await karta(eks)).soat, 1000, 'eski (kichik) ko‘rsatkich kartani tushirmaydi');

// --- Hisoblagich: oshishi erkin, kamayishi sabab bilan
{
  const v = (await karta(eks)).versiya;
  assert.equal((await rad('VERSIYA_ESKI', 'hisoblagich', { mashina_id: eks, versiya: v + 5, motosoat: 1031 })).versiya, v);
  await ok('hisoblagich', { mashina_id: eks, versiya: v, motosoat: 1031, sana: kun(-1) });
  let m = (await mashina(eks)).mashina; // 1050 - 1031 = 19 <= 20 -> yaqin
  assert.deepEqual([m.motosoat, m.soat_sana, m.qoidalar[0].muddat.holat, m.qoidalar[0].muddat.mezonlar[0].qoldi], [1031, kun(-1), 'yaqin', 19]);
  await rad('SABAB_KERAK', 'hisoblagich', { mashina_id: eks, versiya: m.versiya, motosoat: 3 });
  await rad('INVALID_INPUT', 'hisoblagich', { mashina_id: eks, versiya: m.versiya });
  await rad('INVALID_INPUT', 'hisoblagich', { mashina_id: eks, versiya: m.versiya, motosoat: 0 });
  await ok('hisoblagich', { mashina_id: eks, versiya: m.versiya, motosoat: 1051 });
  m = (await mashina(eks)).mashina;
  assert.deepEqual([m.qoidalar[0].muddat.holat, m.qoidalar[0].muddat.mezonlar[0].qoldi], ['otgan', -1]);
}

// --- TO bajarildi: idempotent, bitta bosishda ikki qoida, bekor qilinsa avvalgisi qaytadi
await rad('SANA_KERAK', 'to_bajarildi', { mashina_id: eks, qoida_idlar: [to1] });
await rad('DATE_IN_FUTURE', 'to_bajarildi', { mashina_id: eks, qoida_idlar: [to1], sana: kun(1) });
await rad('QOIDA_TOPILMADI', 'to_bajarildi', { mashina_id: sam, qoida_idlar: [to1], sana: kun(0) }); // boshqa mashinaning qoidasi
await rad('INVALID_INPUT', 'to_bajarildi', { mashina_id: eks, qoida_idlar: [], sana: kun(0) });
assert.equal((await rad('KORSATKICH_KICHIK', 'to_bajarildi', { mashina_id: eks, qoida_idlar: [to1], sana: kun(0), motosoat: 105 })).motosoat, 1051);
{
  const op = U(++n), d = { mashina_id: eks, qoida_idlar: [to1, moy], sana: kun(0), motosoat: 10600, bajaruvchi: 'Slesar' }; // xato: 1060 o'rniga 10600
  const a = await yozOp(op, 'to_bajarildi', d); assert.deepEqual([a.ok, a.takror, a.soni], [true, false, 2]);
  const p = await Promise.all([yozOp(op, 'to_bajarildi', d), yozOp(op, 'to_bajarildi', d)]);
  for (const b of p) assert.deepEqual(b, { ...a, takror: true });
  assert.equal((await yozOp(op, 'to_bajarildi', { ...d, motosoat: 10601 })).code, 'OPERATION_ID_CONFLICT');
  assert.equal((await q('select count(*)::int as n from public.t2_tr_to_yozuv where not boshlangich'))[0].n, 2);
  await rad('TO_BOR', 'to_bajarildi', { mashina_id: eks, qoida_idlar: [to1], sana: kun(0), motosoat: 10600 });
  assert.equal((await karta(eks)).soat, 10600);
  let r = await mashina(eks);
  assert.deepEqual(r.mashina.qoidalar.map((x) => x.muddat.holat), ['vaqtida', 'vaqtida']);
  // moy: 180 kun -> keyingi kun = bugun + 180
  assert.equal(r.mashina.qoidalar[1].muddat.mezonlar[1].keyingi, kun(180));
  const [y1, y2] = r.yozuvlar.filter((x) => !x.boshlangich).map((x) => x.id);
  await rad('SABAB_KERAK', 'to_bekor', { id: y1 });
  await ok('to_bekor', { id: y1, sabab: 'xato raqam' });
  assert.equal((await karta(eks)).soat, 10600, 'ikkinchi yozuv hali shu qiymatni tasdiqlaydi');
  await ok('to_bekor', { id: y2, sabab: 'xato raqam' });
  assert.equal((await karta(eks)).soat, 1051, 'hammasi bekor - karta avvalgi qiymatga qaytdi');
  await rad('ALREADY_REVERSED', 'to_bekor', { id: y1, sabab: 'yana' });
  await rad('YOZUV_TOPILMADI', 'to_bekor', { id: y1, sabab: 'begona' }, { actor: 20, k: 2 });
  r = await mashina(eks);
  assert.deepEqual([r.mashina.qoidalar[0].oxirgi.motosoat, r.mashina.qoidalar[0].muddat.holat, r.mashina.qoidalar[1].muddat.holat], [800, 'otgan', 'nomalum']);
  assert.equal(r.yozuvlar.filter((x) => x.holat === 'bekor').length, 2, 'bekor yozuv tarixda qoladi');
  await ok('to_bajarildi', { mashina_id: eks, qoida_idlar: [to1], sana: kun(0), motosoat: 1060 }); // o'sha kunga to'g'risi yoziladi
  assert.equal((await mashina(eks)).mashina.qoidalar[0].muddat.mezonlar[0].keyingi, 1310);
}
// Hisoblagich almashdi: karta kichrayadi, oxirgi TO kattaroq -> nomalum, "vaqtida" emas
{
  await ok('hisoblagich', { mashina_id: eks, versiya: (await karta(eks)).versiya, motosoat: 5, sabab: 'yangi hisoblagich' });
  assert.deepEqual((await mashina(eks)).mashina.qoidalar[0].muddat, { holat: 'nomalum', mezonlar: [{ tur: 'soat', holat: 'nomalum', qoldi: null, sabab: 'hisoblagich_kichik', keyingi: 1310, chegara_yoq: false }] });
}
// Qoida tahriri: versiya bilan
{
  const v = (await mashina(eks)).mashina.qoidalar[0].versiya;
  await rad('VERSIYA_ESKI', 'qoida_saqla', { id: to1, versiya: v + 1, nom: 'TO-1', interval_soat: 200 });
  await ok('qoida_saqla', { id: to1, versiya: v, nom: 'TO-1', interval_soat: 200 });
  await rad('QOIDA_TOPILMADI', 'qoida_saqla', { id: to1, versiya: v + 1, nom: 'TO-1', interval_soat: 200 }, { actor: 20, k: 2 });
  await ok('qoida_bekor', { id: moy, versiya: 1, sabab: 'kerak emas' });
  assert.deepEqual((await mashina(eks)).mashina.qoidalar.map((x) => [x.nom, x.interval_soat, x.yaqin_soat]), [['TO-1', 200, null]]);
}

// --- Ko'rsatkich reysdan: karta bo'sh; mavjud RPC faqat km kiritilganda moto-soatni 0 qiladi - 0 noma'lum deb o'qiladi
{
  const h = (await tr('t2_tr_haydovchi_saqla_v1', { ism: 'Haydovchi' })).id;
  const d = { actor: 14 };
  const r1 = await tr('t2_tr_reys_saqla_v1', { mashina_id: sam, haydovchi_id: h, sana: kun(-3), bekatlar: [{ nom: 'A' }, { nom: 'B' }] }, d);
  await db.exec(`update public.t2_tr_reys set holat = 'yetkazildi', km_boshi = 70000, km_oxiri = 70120 where id = ${r1.id}`); // tarixiy reys, karta ko'tarilmagan
  let m = (await mashina(sam)).mashina;
  assert.deepEqual([m.km, m.km_manba, m.km_sana, m.motosoat], [70120, 'reys', kun(-3), null]);
  const r2 = await tr('t2_tr_reys_saqla_v1', { mashina_id: sam, haydovchi_id: h, sana: kun(-1), bekatlar: [{ nom: 'A' }, { nom: 'B' }] }, d);
  await tr('t2_tr_reys_yurish_v1', { id: r2.id, versiya: r2.versiya, harakat: 'boshla', km: 70200 }, d);
  await db.exec(`update public.t2_tr_bekat set holat = 'bajarildi' where reys_id = ${r2.id}`);
  await tr('t2_tr_reys_yurish_v1', { id: r2.id, versiya: r2.versiya + 1, harakat: 'yetkaz', km: 70350 }, d);
  assert.deepEqual([(await karta(sam)).km, (await karta(sam)).soat], [70350, 0]);
  m = (await mashina(sam)).mashina;
  assert.deepEqual([m.km, m.km_manba, m.km_sana, m.motosoat], [70350, 'karta', kun(-1), null]);
  await ok('qoida_saqla', { mashina_id: sam, nom: 'TO soat', interval_soat: 100, oxirgi_sana: kun(-5), motosoat: 10 });
  assert.equal((await karta(sam)).soat, 10);
}

// --- Muddat: TS bilan bitta namunalar fayli
{
  const { namunalar } = JSON.parse(await sql('../../frontend/src/lib/texnika-tamir/muddat-namunalar.json'));
  assert.ok(namunalar.length >= 15);
  for (const x of namunalar) {
    const o = x.oxirgi ?? {}, i = x.qoida;
    const [{ r }] = await q('select public._t2_tr_to_muddat_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) as r', [i.interval_km ?? null, i.interval_soat ?? null, i.interval_kun ?? null, i.yaqin_km ?? null, i.yaqin_soat ?? null, i.yaqin_kun ?? null,
      o.sana ?? null, o.km ?? null, o.motosoat ?? null, x.km ?? null, x.motosoat ?? null, x.bugun]);
    assert.equal(r.holat, x.holat, x.nom); assert.equal(r.mezonlar.length, x.mezonlar.length, x.nom);
    x.mezonlar.forEach((k, j) => { for (const [kalit, v] of Object.entries(k)) assert.deepEqual(r.mezonlar[j][kalit], v, `${x.nom}: ${kalit}`); });
  }
}

// --- Ta'mir: to'xtagan mashina kartada ham 'remontda'; kunlar hisobi; bir vaqtda ikki ta'mir
await db.exec(`insert into public.t2_maydon_prostoy values (60, 1, 8, '${kun(-6)}', 4, 'texnika', 'gidravlika', 'faol'), (61, 1, 8, '${kun(-6)}', 4, 'ob_havo', null, 'faol'), (62, 2, 80, '${kun(-6)}', 4, 'texnika', null, 'faol'), (63, 1, 8, '${kun(-6)}', 2, 'texnika', null, 'bekor')`);
await rad('INVALID_INPUT', 'tamir_och', { mashina_id: eks, buzilgan_sana: kun(-6), tavsif: 'x' });
await rad('SANA_KERAK', 'tamir_och', { mashina_id: eks, tavsif: 'Gidravlika oqdi' });
await rad('DATE_IN_FUTURE', 'tamir_och', { mashina_id: eks, buzilgan_sana: kun(1), tavsif: 'Gidravlika oqdi' });
await rad('SANA_TARTIBI', 'tamir_och', { mashina_id: eks, buzilgan_sana: kun(-3), toxtagan_dan: kun(-4), tavsif: 'Gidravlika oqdi' });
await rad('OBYEKT_BEGONA', 'tamir_och', { mashina_id: eks, buzilgan_sana: kun(-6), obyekt_id: 80, tavsif: 'Gidravlika oqdi' });
for (const p of [61, 62, 63]) await rad('PROSTOY_TOPILMADI', 'tamir_och', { mashina_id: eks, buzilgan_sana: kun(-6), prostoy_id: p, tavsif: 'Gidravlika oqdi' });
await rad('INVALID_INPUT', 'tamir_och', { mashina_id: eks, buzilgan_sana: kun(-6), tavsif: 'Gidravlika oqdi', bajaruvchi_turi: 'boshqa' });
const T1 = await ok('tamir_och', { mashina_id: eks, buzilgan_sana: kun(-6), toxtagan_dan: kun(-5), xabar_bergan: 'Mashinist', tavsif: 'Gidravlika oqdi', obyekt_id: 8, prostoy_id: 60 });
assert.equal((await karta(eks)).holat, 'remontda');
{ // mavjud qoida: 'faol' bo'lmagan mashinaga yangi reys rejalashtirilmaydi
  const r = (await q('select public.t2_tr_reys_saqla_v1(1, 14, $1, $2) as r', [U(++reysOp), { mashina_id: eks, bekatlar: [{ nom: 'A' }, { nom: 'B' }] }]))[0].r;
  assert.equal(r.ok, false);
}
{
  const r = await mashina(eks), t = r.tamirlar[0];
  assert.deepEqual([t.toxtagan_kun, t.obyekt, t.prostoy.soat, t.holat], [6, 'Obyekt A', 4, 'xabar']); // -5..0 = 6 kun, bugun ham kiradi
  assert.deepEqual(r.mashina.ochiq.map((x) => [x.id, x.toxtagan_dan]), [[T1.id, kun(-5)]]);
  assert.deepEqual((await ol('prostoylar')).qatorlar.map((p) => [p.id, p.izoh]), [[60, null]]); // mexanikda fakt.read yo'q -> izoh berilmaydi
}
await rad('VERSIYA_ESKI', 'tamir_tahrir', { id: T1.id, versiya: 9, holat: 'tamirda' });
await rad('TAMIR_TOPILMADI', 'tamir_tahrir', { id: T1.id, versiya: 1, holat: 'tamirda' }, { actor: 20, k: 2 });
await ok('tamir_tahrir', { id: T1.id, versiya: 1, holat: 'tamirda', bajaruvchi_turi: 'tashqi', bajaruvchi: 'Ustaxona' });
const T2 = await ok('tamir_och', { mashina_id: eks, buzilgan_sana: kun(-2), toxtagan_dan: kun(-2), tavsif: 'Starter ishlamaydi' });
await rad('NIMA_QILINDI_KERAK', 'tamir_tugat', { id: T1.id, versiya: 2, tugagan_sana: kun(-1), toxtagan_gacha: kun(-1) });
await rad('TOXTAGAN_GACHA_KERAK', 'tamir_tugat', { id: T1.id, versiya: 2, tugagan_sana: kun(-1), nima_qilindi: 'Shlang almashdi' });
await rad('SANA_TARTIBI', 'tamir_tugat', { id: T1.id, versiya: 2, tugagan_sana: kun(-1), toxtagan_gacha: kun(-6), nima_qilindi: 'Shlang almashdi' });
await rad('SANA_TARTIBI', 'tamir_tugat', { id: T1.id, versiya: 2, tugagan_sana: kun(-7), toxtagan_gacha: kun(-2), nima_qilindi: 'Shlang almashdi' });
await ok('tamir_tugat', { id: T1.id, versiya: 2, tugagan_sana: kun(-1), toxtagan_gacha: kun(-2), nima_qilindi: 'Shlang almashdi' });
assert.equal((await karta(eks)).holat, 'remontda', 'ikkinchi ta’mir hali ochiq');
{ const t = (await mashina(eks)).tamirlar.find((x) => x.id === T1.id); assert.deepEqual([t.toxtagan_kun, t.holat, t.bajaruvchi], [4, 'tugadi', 'Ustaxona']); } // -5,-4,-3,-2
await rad('TAMIR_YOPIQ', 'tamir_tahrir', { id: T1.id, versiya: 3, holat: 'tamirda' });

// --- Object jurnali uchun bandlik
assert.deepEqual((await ol('bandlik', { dan: kun(-4), gacha: kun(-3) }, { actor: 11 })).qatorlar.map((x) => [x.tamir_id, x.gacha, x.ochiq]), [[T1.id, kun(-2), false]]);
assert.deepEqual((await ol('bandlik', { dan: kun(-1), gacha: kun(0) })).qatorlar.map((x) => [x.tamir_id, x.gacha, x.ochiq]), [[T2.id, null, true]]);
assert.equal((await ol('bandlik', { dan: kun(0), gacha: kun(-1) })).code, 'INVALID_INPUT');

// --- Ehtiyot qism: faqat mavjud ombor chiqimi, ikkinchi hisob yo'q
await db.exec(`insert into public.t2_sklad_harakat(id, kompaniya_id, operatsiya, sana, nomi, birligi, obyomi, manba, m29_hujjat_id, c11_sklad_id, c11_storno_of_id, c11_juft_id, qabul_qiluvchi, narx) values
  (1, 1, 'rasxod', '${kun(-3)}', 'Шланг РВД', 'шт', 2, 'ombor_chiqim_v1', null, 9, null, null, 'Mexanik', 100000),
  (2, 1, 'rasxod', '${kun(-3)}', 'Масло гидравлическое', 'л', 20, 'ombor_chiqim_v1', null, 9, null, null, null, null),
  (3, 1, 'prixod', '${kun(-2)}', 'Масло гидравлическое', 'л', 5, 'ombor_chiqim_qaytarish_v1', null, 9, null, 2, null, null),
  (4, 1, 'rasxod', '${kun(-3)}', 'Фильтр', 'шт', 1, 'ombor_chiqim_v1', null, 9, null, null, null, null),
  (5, 1, 'prixod', '${kun(-3)}', 'Фильтр', 'шт', 1, 'ombor_tuzat_storno_v1', null, 9, null, 4, null, null),
  (6, 1, 'rasxod', '${kun(-3)}', 'Цемент', 'т', 3, 'm29_v1', 77, 9, null, null, null, null),
  (7, 1, 'prixod', '${kun(-9)}', 'Шланг РВД', 'шт', 9, 'ombor_prixod_v1', null, 9, null, null, null, null),
  (8, 1, 'rasxod', '${kun(-9)}', 'Кирпич', 'шт', 9, 'c11_warehouse_storno_v1', null, 9, 70, null, null, null),
  (9, 2, 'rasxod', '${kun(-3)}', 'Begona qism', 'шт', 1, 'ombor_chiqim_v1', null, 99, null, null, null, null),
  (10, 1, 'rasxod', '${kun(-3)}', 'Болт', 'шт', 4, 'ombor_chiqim_v1', null, 9, null, null, null, null),
  (11, 1, 'prixod', '${kun(-2)}', 'Болт', 'шт', 4, 'ombor_chiqim_qaytarish_v1', null, 9, null, 10, null, null)`);
{
  const r = await ol('chiqimlar');
  assert.deepEqual(r.qatorlar.map((x) => x.id), [2, 1]); // storno, M-29, kirim, to'liq qaytgan va begona yo'q
  assert.deepEqual([r.qatorlar[0].miqdor, r.qatorlar[0].qaytgan, r.qatorlar[0].ombor], [20, 5, 'Markaziy']);
  assert.ok(!JSON.stringify(r).includes('100000') && !('narx' in r.qatorlar[1]), 'narx chiqmaydi');
  assert.deepEqual((await ol('chiqimlar', { qidir: 'shlang' })).qatorlar.map((x) => x.id), [1]); // lotincha qidiruv
  assert.equal((await ol('chiqimlar', {}, { actor: 13 })).code, 'OMBOR_RUXSAT_YOQ');
}
await rad('OMBOR_RUXSAT_YOQ', 'qism_bogla', { id: T1.id, harakat_idlar: [1] }, { actor: 13 });
for (const h of [[4], [6], [7], [8], [9], [10], [999], [1, 9]]) await rad('CHIQIM_TOPILMADI', 'qism_bogla', { id: T1.id, harakat_idlar: h });
await ok('qism_bogla', { id: T1.id, harakat_idlar: [1, 2] });
await rad('CHIQIM_BAND', 'qism_bogla', { id: T2.id, harakat_idlar: [1] });
assert.deepEqual((await ol('chiqimlar')).qatorlar, []);
{
  const qism = async () => (await mashina(eks)).tamirlar.find((x) => x.id === T1.id).qismlar;
  assert.deepEqual((await qism()).map((x) => [x.nomi, x.birligi, x.miqdor, x.qaytgan, x.bekor]), [['Шланг РВД', 'шт', 2, 0, false], ['Масло гидравлическое', 'л', 20, 5, false]]);
  await db.exec(`insert into public.t2_sklad_harakat(id, kompaniya_id, operatsiya, sana, nomi, birligi, obyomi, manba, c11_juft_id) values (12, 1, 'prixod', '${kun(0)}', 'Шланг РВД', 'шт', 2, 'ombor_tuzat_storno_v1', 1)`);
  assert.equal((await qism())[0].bekor, true, 'ombor chiqimni bekor qilsa ta’mirda ham ko‘rinadi');
  await db.exec('delete from public.t2_sklad_harakat where id = 1');
  assert.deepEqual([(await qism())[0].yoq, (await qism())[0].miqdor], [true, null]);
  await ok('qism_ajrat', { id: (await qism())[1].id });
  assert.equal((await qism()).length, 1);
  await ok('qism_bogla', { id: T2.id, harakat_idlar: [2] });
}

// --- Bekor qilish: chiqim bo'shaydi, karta 'faol' ga qaytadi, ta'mir kunlari hisoblanmaydi
await rad('SABAB_KERAK', 'tamir_bekor', { id: T2.id, versiya: 1 });
await ok('tamir_bekor', { id: T2.id, versiya: 1, sabab: 'adashib yozilgan' });
assert.equal((await karta(eks)).holat, 'faol');
assert.deepEqual((await ol('chiqimlar')).qatorlar.map((x) => x.id), [2]);
assert.equal((await mashina(eks)).tamirlar.find((x) => x.id === T2.id).toxtagan_kun, null);
assert.deepEqual((await ol('bandlik', { dan: kun(-1), gacha: kun(0) })).qatorlar, []);
await rad('TAMIR_YOPIQ', 'qism_bogla', { id: T2.id, harakat_idlar: [2] });
await rad('ALREADY_REVERSED', 'tamir_bekor', { id: T2.id, versiya: 2, sabab: 'yana' });
// To'xtamagan ta'mir kartani o'zgartirmaydi; odam o'zi 'remontda' qo'ygan bo'lsa bekor qilish uni 'faol' qilmaydi
{
  const a = await ok('tamir_och', { mashina_id: sam, buzilgan_sana: kun(0), tavsif: 'Chiroq yonmaydi' });
  assert.equal((await karta(sam)).holat, 'faol');
  await ok('tamir_tugat', { id: a.id, versiya: 1, tugagan_sana: kun(0), nima_qilindi: 'Lampa almashdi' });
  assert.equal((await mashina(sam)).tamirlar[0].toxtagan_kun, null);
  await db.exec(`update public.t2_tr_mashina set holat = 'remontda' where id = ${sam}`);
  const b = await ok('tamir_och', { mashina_id: sam, buzilgan_sana: kun(0), toxtagan_dan: kun(0), tavsif: 'Dvigatel', km: 99999 });
  assert.equal((await karta(sam)).km, 99999);
  await ok('tamir_bekor', { id: b.id, versiya: 1, sabab: 'adashib yozilgan' });
  assert.deepEqual([(await karta(sam)).holat, (await karta(sam)).km], ['remontda', 70350]);
}

// --- Obyekt doirasi: faqat 8-obyekt biriktirilgan mexanik (15) 18-obyektdagi ta'mirni yozolmaydi, tafsilotini ko'rmaydi; mashina band ekani ko'rinadi
{
  const d15 = { actor: 15 };
  await db.exec(`insert into public.t2_maydon_prostoy values (70, 1, 18, '${kun(-2)}', 3, 'texnika', null, 'faol')`);
  await db.exec(`insert into public.t2_sklad_harakat(id, kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, manba, c11_sklad_id) values (20, 1, 18, 'rasxod', '${kun(-1)}', 'Ремень', 'шт', 1, 'ombor_chiqim_v1', 9), (21, 1, 8, 'rasxod', '${kun(-1)}', 'Свеча', 'шт', 4, 'ombor_chiqim_v1', 9)`);
  await rad('DOIRA_YOQ', 'tamir_och', { mashina_id: eks, buzilgan_sana: kun(-2), obyekt_id: 18, tavsif: 'Tormoz' }, d15);
  await rad('PROSTOY_TOPILMADI', 'tamir_och', { mashina_id: eks, buzilgan_sana: kun(-2), prostoy_id: 70, tavsif: 'Tormoz' }, d15);
  const y = await ok('tamir_och', { mashina_id: eks, buzilgan_sana: kun(-2), toxtagan_dan: kun(-2), obyekt_id: 18, prostoy_id: 70, xabar_bergan: 'Maxfiy ism', tavsif: 'Tormoz ishlamaydi' });
  await ok('qism_bogla', { id: y.id, harakat_idlar: [20] });
  for (const [amal, x] of [['tamir_tahrir', { holat: 'tamirda' }], ['tamir_tugat', { tugagan_sana: kun(0), toxtagan_gacha: kun(0), nima_qilindi: 'Kolodka' }], ['tamir_bekor', { sabab: 'kerak emas' }], ['qism_bogla', { harakat_idlar: [21] }]]) await rad('DOIRA_YOQ', amal, { id: y.id, versiya: 1, ...x }, d15);
  const r = await ol('mashina', { id: eks }, d15), t = r.tamirlar.find((x) => x.id === y.id);
  await rad('DOIRA_YOQ', 'qism_ajrat', { id: (await mashina(eks)).tamirlar.find((x) => x.id === y.id).qismlar[0].id }, d15);
  assert.deepEqual([t.yopiq, t.tavsif, t.xabar_bergan, t.obyekt, t.obyekt_id, t.prostoy, t.prostoy_id, t.toxtagan_kun, t.holat, t.qismlar], [true, null, null, null, null, null, null, 3, 'xabar', []]);
  assert.ok(!/Maxfiy|Tormoz|Obyekt B|Ремень/.test(JSON.stringify(r)), 'yopiq obyekt tafsiloti chiqmaydi');
  assert.deepEqual(r.mashina.ochiq.map((x) => [x.id, x.yopiq, x.tavsif, x.toxtagan_dan]), [[y.id, true, null, kun(-2)]]);
  assert.deepEqual((await ol('bandlik', { dan: kun(0), gacha: kun(0) }, d15)).qatorlar.map((x) => [x.tamir_id, x.obyekt_id]), [[y.id, null]]);
  assert.deepEqual((await ol('bandlik', { dan: kun(0), gacha: kun(0) })).qatorlar.map((x) => [x.tamir_id, x.obyekt_id]), [[y.id, 18]]);
  assert.deepEqual((await ol('prostoylar', {}, d15)).qatorlar.map((x) => x.id), [60]);
  assert.deepEqual((await ol('chiqimlar', {}, d15)).qatorlar.map((x) => x.id), [21, 2]);
  const z = await ok('tamir_och', { mashina_id: sam, buzilgan_sana: kun(0), obyekt_id: 8, tavsif: 'Kamar' }, d15); // o'z obyekti - yozadi
  await rad('CHIQIM_TOPILMADI', 'qism_bogla', { id: z.id, harakat_idlar: [20] }, d15);
  await rad('DOIRA_YOQ', 'tamir_tahrir', { id: z.id, versiya: 1, obyekt_id: 18 }, d15);
  assert.equal((await mashina(sam)).tamirlar.find((x) => x.id === z.id).yopiq, false);
  await ok('tamir_bekor', { id: y.id, versiya: 1, sabab: 'sinov tugadi' });
  // Obyektsiz ta'mir hammaga ochiq, lekin unga ketgan qism (ombor yozuvi) - o'z obyekti va ombor ruxsati bo'yicha
  const w = await ok('tamir_och', { mashina_id: sam, buzilgan_sana: kun(0), tavsif: 'Umumiy ta’mir' });
  await ok('qism_bogla', { id: w.id, harakat_idlar: [2, 20, 21] });
  const qism = async (actor) => (await ol('mashina', { id: sam }, { actor })).tamirlar.find((t) => t.id === w.id).qismlar;
  assert.deepEqual((await qism(10)).map((x) => [x.nomi, x.miqdor, x.yopiq]), [['Масло гидравлическое', 20, false], ['Ремень', 1, false], ['Свеча', 4, false]]);
  assert.deepEqual((await qism(15)).map((x) => [x.nomi, x.miqdor, x.birligi, x.harakat_id, x.yopiq]), [['Масло гидравлическое', 20, 'л', 2, false], [null, null, null, null, true], ['Свеча', 4, 'шт', 21, false]]);
  for (const a of [13, 14]) { const l = await qism(a); assert.deepEqual([l.length, l.every((x) => x.yopiq && x.nomi === null && x.miqdor === null && x.ombor === null)], [3, true], 'ombor ruxsatisiz ' + a); }
  const yopiqId = (await qism(10))[1].id;
  await rad('DOIRA_YOQ', 'qism_ajrat', { id: yopiqId }, d15); await rad('OMBOR_RUXSAT_YOQ', 'qism_ajrat', { id: yopiqId }, { actor: 13 });
  await ok('qism_ajrat', { id: yopiqId }); await ok('tamir_bekor', { id: w.id, versiya: 1, sabab: 'sinov tugadi' });
}
assert.equal((await q("select count(*)::int as n from public.t2_audit_log where modul = 'texnika' and amal_turi = 'texnika_tamir_bekor'"))[0].n, 4);

// --- Karta ko'rsatkichi: eng yangi amaldagi qayddan; orqa sanali qiymat va bekor qilish zanjiri
{
  const yangi = async (nomi, km) => { const id = (await tr('t2_tr_mashina_saqla_v1', { nomi, turi: 'yuk', odometr_km: km })).id;
    const q = []; for (const x of ['A', 'B', 'C', 'D']) q.push((await ok('qoida_saqla', { mashina_id: id, nom: 'TO ' + x, interval_km: 1000 })).id); return { id, q }; };
  const to = (m, i, sana, km) => ok('to_bajarildi', { mashina_id: m.id, qoida_idlar: [m.q[i]], sana, km });
  const oxTo = async (m, km) => (await mashina(m.id)).yozuvlar.find((x) => x.km === km && x.holat === 'amalda').id;
  const bekor = async (m, km) => ok('to_bekor', { id: await oxTo(m, km), sabab: 'xato kiritilgan' });
  const km = async (m) => (await karta(m.id)).km;
  const qolda = async (m, d) => yoz('hisoblagich', { mashina_id: m.id, versiya: (await karta(m.id)).versiya, ...d });

  // Bekor qilish zanjiri (karta 5000, TO 6000, TO 7000): qaysi tartibda bekor qilinsa ham 5000 ga qaytadi
  for (const tartib of [[6000, 7000], [7000, 6000]]) {
    const m = await yangi('Zanjir ' + tartib[0], 5000);
    await to(m, 0, kun(-2), 6000); await to(m, 1, kun(-1), 7000); assert.equal(await km(m), 7000);
    await bekor(m, tartib[0]); assert.equal(await km(m), tartib[0] === 6000 ? 7000 : 6000);
    await bekor(m, tartib[1]); assert.equal(await km(m), 5000, 'zanjir ' + tartib);
    await to(m, 2, kun(0), 5400); assert.equal(await km(m), 5400); await bekor(m, 5400); assert.equal(await km(m), 5000, 'keyingi yozuvdan ham 5000');
  }
  { // orada karta qo'lda tahrirlangan: o'sha qiymat asos bo'ladi
    const m = await yangi('Tahrir', 5000); await to(m, 0, kun(-2), 6000);
    await tr('t2_tr_mashina_saqla_v1', { id: m.id, versiya: (await karta(m.id)).versiya, nomi: 'Tahrir', turi: 'yuk', odometr_km: 6500 });
    await to(m, 1, kun(-1), 7000); await bekor(m, 7000); assert.equal(await km(m), 6500); await bekor(m, 6000); assert.equal(await km(m), 6500, 'tahrir TO dan emas');
  }
  // Orqa sanali qiymat: keyingi sanada ko'rsatkich bor - karta o'zgarmaydi, qayd tarixda qoladi
  const m = await yangi('Orqa sana', 5000);
  await to(m, 0, kun(-1), 7000);
  assert.equal((await to(m, 1, kun(-5), 7500)).faqat_tarix, true); assert.equal(await km(m), 7000);
  assert.equal((await mashina(m.id)).yozuvlar.some((x) => x.km === 7500 && x.holat === 'amalda'), true, 'yozuv tarixda');
  const x1 = await ok('tamir_och', { mashina_id: m.id, buzilgan_sana: kun(-4), tavsif: 'Balon teshildi', km: 7600 }); assert.equal(x1.faqat_tarix, true); assert.equal(await km(m), 7000);
  await ok('qoida_saqla', { mashina_id: m.id, nom: 'TO E', interval_km: 1000, oxirgi_sana: kun(-9), km: 9000 }); assert.equal(await km(m), 7000);
  { const v = (await karta(m.id)).versiya, r = await qolda(m, { sana: kun(-3), km: 6800 }); // o'sha kuni haqiqatan kichik bo'lgan: sabab so'ralmaydi, karta turadi
    assert.deepEqual([r.ok, r.faqat_tarix, r.versiya, await km(m)], [true, true, v, 7000]); }
  assert.equal((await qolda(m, { sana: kun(0), km: 6800 })).code, 'SABAB_KERAK');
  // Keyingisi bekor qilinsa - qolganlaridan eng yangisi (-3 kungi 6800) kuchga kiradi, -5 kungi 7500 emas
  await bekor(m, 7000); assert.equal(await km(m), 6800);
  { const r = await to(m, 2, kun(0), 7010); assert.deepEqual([r.faqat_tarix, await km(m)], [undefined, 7010]); }
  // Hisoblagich almashdi: undan oldingi sanadagi (eski hisoblagichdagi) qiymat kartani ko'tarmaydi
  assert.equal((await qolda(m, { sana: kun(-1), km: 5 })).faqat_tarix, true, 'bugungi TO bor - kechagi sana bilan almashtirib bo‘lmaydi');
  await bekor(m, 7010);
  assert.equal((await qolda(m, { sana: kun(-1), km: 5, sabab: 'yangi hisoblagich' })).ok, true); assert.equal(await km(m), 5);
  await to(m, 2, kun(-2), 7100); assert.equal(await km(m), 5); await ok('tamir_och', { mashina_id: m.id, buzilgan_sana: kun(-2), tavsif: 'Tormoz', km: 7100 }); assert.equal(await km(m), 5);
  assert.equal((await to(m, 2, kun(-1), 7120)).faqat_tarix, true); assert.equal(await km(m), 5, 'almashgan kunning o‘zida eski hisoblagich qiymati');
  await to(m, 3, kun(-1), 8); assert.equal(await km(m), 8, 'yangi hisoblagich qiymati o‘tadi');
  await bekor(m, 8); assert.equal(await km(m), 5);
  { // karta sahifasida kamaytirilgan (sanasi yo'q): undan oldingi kun bilan yozilgan katta qiymat ko'tarmaydi, bugungisi ko'taradi
    const y = await yangi('Karta', 5000); await to(y, 0, kun(0), 5100);
    await tr('t2_tr_mashina_saqla_v1', { id: y.id, versiya: (await karta(y.id)).versiya, nomi: 'Karta', turi: 'yuk', odometr_km: 7 });
    await bekor(y, 5100); assert.equal(await km(y), 7);
    await to(y, 1, kun(-1), 5050); assert.equal(await km(y), 7); await to(y, 2, kun(0), 9); assert.equal(await km(y), 9);
  }
  { // reys: tugagan reysning kiritilgan km si - keyingi ko'rsatkich; km kiritilmagan reys (kartadan ko'chirilgan bosh km) - emas
    const y = await yangi('Reysli', 5000), hd = (await tr('t2_tr_haydovchi_saqla_v1', { ism: 'Haydovchi 2' })).id;
    const reys = async (sana, d) => { const r = await tr('t2_tr_reys_saqla_v1', { mashina_id: y.id, haydovchi_id: hd, sana, bekatlar: [{ nom: 'A' }, { nom: 'B' }] }, { actor: 14 });
      await tr('t2_tr_reys_yurish_v1', { id: r.id, versiya: r.versiya, harakat: 'boshla' }, { actor: 14 }); await db.exec(`update public.t2_tr_bekat set holat = 'bajarildi' where reys_id = ${r.id}`);
      await tr('t2_tr_reys_yurish_v1', { id: r.id, versiya: r.versiya + 1, harakat: 'yetkaz', ...d }, { actor: 14 }); };
    await reys(kun(-1), {}); await to(y, 0, kun(-3), 5200); assert.equal(await km(y), 5200, 'km si yozilmagan reys to‘smaydi');
    await reys(kun(-1), { km: 5300 }); assert.equal(await km(y), 5300);
    await to(y, 1, kun(-2), 5900); assert.equal(await km(y), 5300, 'keyingi kungi reysda 5300 - 5900 xato');
    await to(y, 2, kun(0), 5400); await reys(kun(0), { km: 5400 }); await bekor(y, 5400); assert.equal(await km(y), 5400, 'reys ham shu qiymatni tasdiqlagan');
    await bekor(y, 5200); assert.equal(await km(y), 5400);
  }
}

// --- Rollback: yozuv bor - jadval qoladi; bo'sh bo'lsa o'chadi
await qabul();
await db.exec(await sql(mig + '.rollback.sql'));
assert.equal((await q("select to_regclass('public.t2_tr_tamir') is not null as b"))[0].b, true);
await db.exec(await sql(mig + '.sql')); await qabul();
await db.exec('delete from public.t2_tr_tamir_qism; delete from public.t2_tr_tamir; delete from public.t2_tr_to_yozuv; delete from public.t2_tr_to_qoida; delete from public.t2_tr_hisoblagich');
await db.exec(await sql(mig + '.rollback.sql'));
assert.equal((await q("select to_regclass('public.t2_tr_tamir') is null and to_regclass('public.t2_tr_mashina') is not null as b"))[0].b, true);
console.log(`texnika-tamir-pglite: hammasi o'tdi (${n} yozuv chaqiruvi)`);
