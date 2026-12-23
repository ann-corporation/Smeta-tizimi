// 20270219120000 — ta'minot nazorati va F-2 narx signali: BRAUZER = SERVER isboti. Sintetik pglite (haqiqiy bazaga tegilmaydi; faqat bir martalik baza).
// Bir xil xom qatorlar ikki yo'ldan o'tadi: 1) ilgari brauzerda ishlagan hisob (frontend/src/lib/taminot-nazorat/etalon.ts, o'zgartirilmagan), 2) SQL. Natijalar deepStrictEqual.
// Ma'lumot: qo'lda hisoblangan ssenariy (ssenariy.ts) + tasodifiy (urug'i belgilangan) kompaniyalar. Yana: ruxsat, begona kompaniya, kesh, rollback.
// Eslatma: pglite da ICU yo'q, shuning uchun teng qiymatda nom tartibi ikkala tomonda ham kod nuqtasi bo'yicha (prodda t2_narx_tartib = ICU, brauzerdagi localeCompare kabi).
// Ishga tushirish (Node 22.18+): PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/taminot-nazorat-pglite.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { auditFkSql } from './lib/audit-fk.mjs';
// Frontend modullari kengaytmasiz import qilinadi: './hisob' -> './hisob.ts' yoki './hisob/index.ts'.
registerHooks({ resolve(nom, ctx, keyin) {
  if (nom.startsWith('.') && ctx.parentURL?.startsWith('file:') && !/\.\w+$/.test(nom)) for (const q of ['.ts', '/index.ts']) { const u = new URL(nom + q, ctx.parentURL); if (existsSync(fileURLToPath(u))) return keyin(u.href, ctx); }
  return keyin(nom, ctx);
} });
String.prototype.localeCompare = function (b) { const a = String(this); return a < b ? -1 : a > b ? 1 : 0; };
const fe = (f) => import(new URL('../../frontend/src/lib/' + f + '.ts', import.meta.url).href);
const E = await fe('taminot-nazorat/etalon'), H = await fe('taminot-nazorat/hisob'), KZ = await fe('taminot-nazorat/kuzatuv'), ST = await fe('taminot-nazorat/statistika'), BC = await fe('taminot-nazorat/bir-c');
const { haqiqiyHarakatlar } = await fe('ombor-moslash/hisobot'), { lugatKalit } = await fe('ombor-moslash/lugat'), { materialmi } = await fe('taminot-nazorat/materialmi'), { SSENARIY_KIRIMLAR, SSENARIY_PAKET } = await fe('taminot-nazorat/ssenariy');
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL('../migrations/' + f + '.sql', import.meta.url), 'utf8');
const NOM = '20270219120000_t2_taminot_nazorat_v1';
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
let ok = 0; const tek = (nom, f) => { try { f(); ok += 1; } catch (e) { console.error('XATO: ' + nom); throw e; } };
const jadval = (src, nom) => { const i = src.indexOf(`create table if not exists public.${nom}`); assert.ok(i >= 0, nom); return src.slice(i, src.indexOf('\n);', i) + 3); };
const funksiya = (src, nom) => {
  const m = new RegExp(`create or replace function public\\.${nom}\\(`, 'i').exec(src); assert.ok(m, nom);
  const rest = src.slice(m.index), d = /\$[a-z]*\$/.exec(rest), oxir = rest.indexOf(d[0], d.index + d[0].length); return rest.slice(0, rest.indexOf(';', oxir) + 1);
};
const BUGUN = (await q(`select to_char(now() at time zone 'Asia/Tashkent', 'YYYY-MM-DD') d`))[0].d;

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text);
  create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, holat text default 'faol');
  create table public.t2_sklad_harakat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, operatsiya text, sana date, nomi text, birligi text, obyomi numeric, narx numeric, holat text default 'faol', manba text,
    postavshik text, c11_hedef_obyekt_id bigint, c11_storno_of_id bigint, c11_juft_id bigint, c11_sf_tasdiq text);
  create table public.t2_narx_kuzatuv(id bigint primary key, kompaniya_id bigint, manba_tur text, manba_id bigint, narx numeric, nds_holati text, ishonch text, sana date, nom_key text, birlik_key text, manba_snapshot jsonb, holat text default 'faol');
  create table public.t2_ombor_lugat(id bigint primary key, kompaniya_id bigint, tur text, ibora text, ibora_kalit text, kanonik text, birlik text, holat text default 'faol');
  create table public.t2_narx_nom_juft(id bigint primary key, kompaniya_id bigint, kirim_nom text, kirim_birlik text, manba_nom text, manba_birlik text);
  create table public.t2_narx_manba(id bigint primary key, kompaniya_id bigint, tur text, nds_holati text, yil smallint, kvartal smallint, holat text default 'faol', yangilandi timestamptz default now());
  create table public.t2_narx_manba_qator(id bigint primary key, kompaniya_id bigint, manba_id bigint, nom text, birlik text, narx numeric);
  create table public.t2_obyekt_narx_kesh(obyekt_id bigint, hisob_sana date, kompaniya_id bigint, paket jsonb, hisoblandi timestamptz default clock_timestamp());
  create table public.t2_obyekt_jurnal(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint);
  create table public.t2_akt(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, tur text, holat text, oy date, sana date, raqam text);
  create table public.t2_akt_qator(id bigint primary key, kompaniya_id bigint, akt_id bigint, qator_id bigint, hajm numeric, narx numeric, certified_quantity numeric, certified_unit_price numeric);
  create table public.t2_qator(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, tur text, nom text, birlik text, kat text, versiya_holat text default 'faol');
  create table public._azo(kompaniya_id bigint, actor_id bigint, ruxsat text[]);
  create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql stable as $$ begin if not exists (select 1 from public._azo where kompaniya_id=k and actor_id=a) then raise exception 'AZO_EMAS' using errcode='42501'; end if; return 'admin'; end $$;
  create function public.t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql stable as $$ select exists (select 1 from public._azo where kompaniya_id=k and actor_id=a and p = any(ruxsat)) $$;
  create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql stable as $$ begin if not public.t2_permission_allowed_v2(k,a,p) then raise exception 'PERMISSION_DENIED' using errcode='42501'; end if; end $$;
`);
await db.exec(auditFkSql());
const ombor = await sql('20270101000000_t2_ombor_tayyor_v1');
await db.exec(funksiya(ombor, 't2_ombor_kalit_v1') + funksiya(ombor, 't2_ombor_birlik_v1') + funksiya(await sql('20270204000900_t2_rahbar_pult_pnl_v1'), '_t2_pul_yaxlit_v1'));
const kesh = await sql('20270212002400_t2_hisob_kesh_v1');
await db.exec(jadval(kesh, 't2_hisob_kesh')); for (const f of ['_t2_kesh_ol', '_t2_kesh_yoz']) await db.exec(funksiya(kesh, f));
await db.exec(await sql(NOM));
await db.exec(await sql(NOM + '.acceptance'));
await db.exec(await sql(NOM)); // ikkinchi marta qo'llash ham xavfsiz
tek('1. Migratsiya va qabul testi o\'tdi', () => {});

/* ───── ma'lumot ───── */
let urug = 20270219; const rnd = () => { urug = (Math.imul(urug, 1103515245) + 12345) & 0x7fffffff; return (urug >>> 8) / 0x800000; };
const tanla = (xs) => xs[Math.floor(rnd() * xs.length)], nx = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
const kun = (n) => new Date(Date.parse(BUGUN + 'T00:00:00Z') - n * 86_400_000).toISOString().slice(0, 10);
const NOMLAR = [['Sement M400', 'Цемент М400', 'цемент  м-400 '], ['Qum yuvilgan', 'Песок yuvilgan'], ['Armatura d12', 'Арматура ф12'], ['Beton B15', 'Бетон В15', 'Beton M200'], ['Труба ПЭ ф25', 'Полиэтилен труба 25'], ['Кабель ВВГ 3х2,5', 'Кабель ВВГ 3x2.5'], ['Плита 60*60', 'Плита 60х60'], ['Kley']];
const BIRLIK = [['tn', 'т', 'тн'], ['m3', 'м3', 'куб'], ['kg', 'кг'], ['Quti'], ['п.м', 'м'], ['']], TAM = ['Alfa Snab', 'АЛФА СНАБ', 'Beta Qurilish', 'Gamma MCHJ', 'Delta', 'Epsilon', null, ' '];
let id = 0;
async function qosh(t, x) { const k = Object.keys(x); await db.query(`insert into public.${t}(${k.join(',')}) values (${k.map((_, i) => '$' + (i + 1)).join(',')})`, k.map((z) => (x[z] && typeof x[z] === 'object' ? JSON.stringify(x[z]) : x[z]))); }
// `zich` - oxirgi oylarda ko'p ta'minotchidan tez-tez xarid: { oshish: kunlik o'sish, sakrash: oxirgi kunlardagi narx barobari }.
async function kompaniya(k, soni, zich = null) {
  const D = { k, harakat: [], kuz: [], lugat: [], juft: [], manba: [], mq: [], paket: [], akt: [], aq: [], qator: [], obyekt: [] };
  const yoz = async (r, t, x) => { D[r].push(x); await qosh(t, x); return x; };
  await qosh('t2_kompaniya', { id: k, nom: 'K' + k });
  for (let i = 1; i <= 3; i++) await yoz('obyekt', 't2_obyekt', { id: k * 100 + i, kompaniya_id: k, nom: 'Obyekt ' + (4 - i) });
  const ob = () => tanla([null, k * 100 + 1, k * 100 + 2, k * 100 + 3]);
  const narxlari = NOMLAR.map(() => 10 ** (2 + rnd() * 5));
  // Bir kompaniyada narx tekis, birida oshib boradi, birida ta'minotchiga qarab farq qiladi: qoidaning hamma shoxi ishlasin.
  const oshish = zich ? zich.oshish : tanla([0, 0.0004, 0.0012]), farq = new Map(TAM.map((t) => [t, k % 2 && !zich ? 0.8 + rnd() * 0.6 : 1])), tarqoq = zich ? 0.03 : tanla([0.02, 0.1, 0.5]), DAVR = zich ? 200 : 900;
  for (let i = 0; i < soni; i++) {
    const m = Math.floor(rnd() ** 1.6 * NOMLAR.length), ko = zich || rnd() < 0.85 ? BIRLIK[m % 5] : tanla(BIRLIK), nomi = rnd() < 0.01 ? ' ' : tanla(NOMLAR[m]), birligi = tanla(ko), kech = Math.floor(rnd() * DAVR), sana = kun(kech);
    const h = await yoz('harakat', 't2_sklad_harakat', { id: ++id, kompaniya_id: k, obyekt_id: rnd() < 0.5 ? null : ob(), operatsiya: rnd() < 0.05 ? 'rasxod' : 'prixod', sana, nomi, birligi, obyomi: rnd() < 0.05 ? null : rnd() < 0.04 ? 0 : nx(rnd() * 200, 3),
      narx: null, holat: rnd() < 0.03 ? 'bekor' : 'faol', manba: tanla(['ombor_prixod_v1', 'ombor_prixod_v1', 'ombor_prixod_v1', null, 'c11_warehouse_receipt_v1', 'c11_berdim_obyekt_v1']), postavshik: tanla(TAM), c11_hedef_obyekt_id: rnd() < 0.2 ? ob() : null, c11_storno_of_id: null, c11_juft_id: null, c11_sf_tasdiq: rnd() < 0.2 ? ' SF-' + i : null });
    if (rnd() < 0.05) await yoz('harakat', 't2_sklad_harakat', { ...h, id: ++id, operatsiya: 'prixod', manba: tanla(['c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1', 'ombor_chiqim_qaytarish_v1']), c11_storno_of_id: rnd() < 0.7 ? h.id : null, c11_juft_id: rnd() < 0.5 ? h.id : null });
    const narx = () => nx(narxlari[m] * (1 + (DAVR - kech) * oshish) * (zich && kech < 12 && rnd() < 0.5 ? zich.sakrash : 1) * farq.get(h.postavshik) * (1 - tarqoq / 2 + rnd() * tarqoq) * (rnd() < 0.02 ? 8 : 1), tanla([0, 2, 2, 4]));
    for (let j = rnd() < 0.8 ? (rnd() < 0.05 ? 2 : 1) : 0; j > 0; j--) await yoz('kuz', 't2_narx_kuzatuv', { id: ++id, kompaniya_id: k, manba_tur: 'prixod', manba_id: h.id, narx: narx(), nds_holati: tanla(['nds_siz', 'nds_siz', 'nds_bilan', 'nomalum']), ishonch: tanla(['kuzatilgan', 'tasdiqlangan', 'taxminiy']), sana,
      nom_key: 'x', birlik_key: 'y', manba_snapshot: { nom: nomi, birlik: birligi, postavshik: h.postavshik, hujjat_raqam: rnd() < 0.3 ? 'H-' + i : null }, holat: rnd() < 0.03 ? 'bekor' : 'faol' });
    if (rnd() < 0.2) await yoz('kuz', 't2_narx_kuzatuv', { id: ++id, kompaniya_id: k, manba_tur: tanla(['faktura', 'faktura', 'kp']), manba_id: 1, narx: nx(narxlari[m] * (0.8 + rnd() * 0.6), 2), nds_holati: tanla(['nds_siz', 'nomalum']), ishonch: 'kuzatilgan', sana: kun(Math.floor(rnd() * 900)), nom_key: 'sement m400', birlik_key: 'tn', manba_snapshot: rnd() < 0.1 ? null : { nom: tanla(NOMLAR[m]), birlik: tanla(BIRLIK[m % 5]), postavshik: tanla(TAM) }, holat: 'faol' });
  }
  for (const [a, b] of [['Kley', 'Sement M400'], ['Плита 60*60', 'Kley']]) await yoz('juft', 't2_narx_nom_juft', { id: ++id, kompaniya_id: k, kirim_nom: a, kirim_birlik: tanla(BIRLIK[NOMLAR.findIndex((x) => x.includes(a)) % 5]), manba_nom: b, manba_birlik: 'tn' });
  for (const [ibora, kanonik, birlik] of [['Портландцемент ПЦ400', 'Sement M400', null], ['Бетон тяжелый В15 (М200)', 'Beton B15', 'м'], ['Песок строительный', 'Qum yuvilgan', 'м3']]) await yoz('lugat', 't2_ombor_lugat', { id: ++id, kompaniya_id: k, tur: 'material', ibora, ibora_kalit: lugatKalit(ibora), kanonik, birlik });
  for (let i = 0; i < 4; i++) { const m = await yoz('manba', 't2_narx_manba', { id: ++id, kompaniya_id: k, tur: i === 3 ? 'faktura' : 'katalog', nds_holati: i === 2 ? 'nds_bilan' : 'nds_siz', yil: 2026, kvartal: i % 4 + 1 }); for (const [j, n] of NOMLAR.entries()) for (const nom of n) await yoz('mq', 't2_narx_manba_qator', { id: ++id, kompaniya_id: k, manba_id: m.id, nom, birlik: tanla(BIRLIK[j % 5]), narx: nx(narxlari[j] * (0.8 + rnd() * 0.4), 2) }); }
  for (const o of D.obyekt) { const r = () => NOMLAR.map((n, j) => ({ nom: tanla(n), birlik: tanla(BIRLIK[j % 5]), baza_narx: rnd() < 0.1 ? 0 : nx(narxlari[j] * (0.6 + rnd() * 0.6), 2) })); await yoz('paket', 't2_obyekt_narx_kesh', { obyekt_id: o.id, hisob_sana: BUGUN, kompaniya_id: k, paket: { resurslar: r(), nomalum_resurslar: r() } }); }
  await qosh('t2_obyekt_narx_kesh', { obyekt_id: D.obyekt[0].id, hisob_sana: kun(3), kompaniya_id: k, paket: { resurslar: [{ nom: 'Sement M400', birlik: 'tn', baza_narx: 1 }], nomalum_resurslar: [] } });
  const QN = [...NOMLAR.flatMap((ns, b) => ns.map((n) => [n, b % 5])), ['Портландцемент ПЦ400', 0], ['Бетон тяжелый В15 (М200)', 3], ['Песок строительный', 1], ['Nomalum narsa', 0]];
  for (const [n, b] of QN) for (const [tur, kat] of [['rs', ' мат'], ['mat', null], ['rs', 'ЧЕЛ'], ['bl', 'МАТ']]) await yoz('qator', 't2_qator', { id: ++id, obyekt_id: k * 100 + 1, kompaniya_id: k, tur, nom: n, birlik: rnd() < 0.05 ? null : tanla(BIRLIK[b]), kat, versiya_holat: rnd() < 0.3 ? 'arxiv' : 'faol' });
  for (let i = 0; i < 12; i++) {
    const a = await yoz('akt', 't2_akt', { id: ++id, kompaniya_id: k, obyekt_id: k * 100 + 1 + (i % 3), tur: 'f2', holat: i === 11 ? 'qoralama' : 'tasdiqlangan', oy: i === 5 ? null : kun(i * 40).slice(0, 7) + '-01', sana: i === 6 ? null : kun(i * 40), raqam: i % 4 === 3 ? null : String(i % 3) });
    for (let j = 0; j < 25; j++) { const z = tanla(D.qator), m = Math.max(0, NOMLAR.findIndex((x) => x.includes(z.nom))), hajm = rnd() < 0.05 ? 0 : nx((rnd() - 0.15) * 50, 6);
      const r = await yoz('aq', 't2_akt_qator', { id: ++id, kompaniya_id: k, akt_id: a.id, qator_id: z.id, hajm, narx: rnd() < 0.06 ? null : nx(narxlari[m] * tanla([0.6, 0.9, 1, 1.3]), 2), certified_quantity: rnd() < 0.3 ? nx(hajm * 0.9, 6) : null, certified_unit_price: rnd() < 0.2 ? nx(narxlari[m] * 0.8, 2) : null });
      if (rnd() < 0.1) await yoz('aq', 't2_akt_qator', { ...r, id: ++id, hajm: -r.hajm, certified_quantity: r.certified_quantity == null ? null : -r.certified_quantity }); }
  }
  return D;
}

/* ───── brauzer yo'li: api/t2-taminot-nazorat.ts dagi o'girishlar + etalon ───── */
const son = (v) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN; return Number.isFinite(n) ? n : null; };
const musbat = (v) => { const n = son(v); return n != null && n > 0 ? n : null; };
const STORNO = ['c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1'];
function brauzer(D, { dan, obyekt = null, narxli = true, smetali = true }) {
  const xom = [...D.harakat.filter((x) => x.holat === 'faol' && x.operatsiya === 'prixod'), ...D.harakat.filter((x) => STORNO.includes(x.manba))];
  const kirimlar0 = haqiqiyHarakatlar(xom).haqiqiy.filter((x) => x.operatsiya === 'prixod' && x.manba !== 'c11_berdim_obyekt_v1' && !!x.sana).map((x) => ({ id: x.id, sana: x.sana, nomi: (x.nomi ?? '').trim(), birligi: (x.birligi ?? '').trim(), miqdor: son(x.obyomi), narx: null,
    taminotchi: x.postavshik?.trim() || null, obyektId: x.obyekt_id ?? x.c11_hedef_obyekt_id ?? null, hujjat: x.c11_sf_tasdiq?.trim() || null }));
  const kuz = narxli ? KZ.kuzatuvlarga(D.kuz.filter((x) => x.holat === 'faol' && ['prixod', 'faktura'].includes(x.manba_tur)), new Set(D.harakat.filter((x) => STORNO.includes(x.manba)).flatMap((x) => { const b = x.c11_storno_of_id ?? x.c11_juft_id; return b ? [b] : []; }))) : []; // 23.12.2026 qoidasi: tuzatish stornosi juft orqali ham narxni bekor qiladi
  const kirimlar = KZ.narxBiriktir(kirimlar0, kuz), mos = (x) => (!dan || x.sana >= dan) && (obyekt == null || x.obyektId === obyekt);
  const davrda = KZ.bittaNds(kirimlar.filter(mos)), smeta = {};
  if (smetali && kirimlar.some((x) => x.narx != null)) for (const p of [...D.paket].sort((a, b) => b.obyekt_id - a.obyekt_id)) for (const r of [...p.paket.resurslar, ...p.paket.nomalum_resurslar]) { const k = H.materialKaliti(r.nom, r.birlik); if (k && r.baza_narx > 0) (smeta[k] ??= []).push({ obyektId: p.obyekt_id, narx: r.baza_narx }); }
  const n = E.nazoratHisobla(davrda.kirimlar, smeta, obyekt);
  const sabab = E.narxsizSabablari(kirimlar.filter((x) => x.narx == null && mos(x)), kuz, BC.juftXaritasi(D.juft));
  const kat = new Map(D.manba.filter((x) => x.tur === 'katalog' && x.nds_holati === 'nds_siz').map((x) => [x.id, `${x.yil}-Q${x.kvartal}`]));
  const katalog = narxli ? D.mq.flatMap((x) => (kat.has(x.manba_id) && musbat(x.narx) ? [{ nomi: x.nom, birligi: x.birlik, narx: x.narx, chorak: kat.get(x.manba_id) }] : [])) : [];
  return { n, sabab, davrda, kuz, katalog };
}
const oz = (x) => JSON.parse(JSON.stringify(x)); // undefined maydonlar JSON dagi kabi tushib qoladi, -0 -> 0
const materialYengil = (m) => { const { kirimlar, oylik, tarqoqlik, taminotchilar, oxirgi, ...q } = m; return { ...q, taminotchiSoni: taminotchilar.length, oxirgi: oxirgi && { sana: oxirgi.sana, narx: oxirgi.narx, taminotchi: oxirgi.taminotchi } }; };
const kutilganRoyxat = ({ n, sabab, davrda }) => oz({ materiallar: n.materiallar.map(materialYengil), taminotchilar: n.taminotchilar, materialSoni: n.materiallar.length, taminotchiSoni: n.taminotchilar.length,
  darajalar: Object.fromEntries(['shubhali', 'kuzatuv', 'normal', 'kam'].map((d) => [d, n.materiallar.filter((m) => m.xulosa.daraja === d).length])), kirimSoni: n.kirimSoni, narxliSoni: n.narxliSoni, tashlangan: n.tashlangan, chetda: davrda.chetda, nomalum: davrda.nomalum,
  taxminiy: davrda.kirimlar.filter((x) => x.narx != null && x.ishonch === 'taxminiy').length, ortiqcha: n.ortiqcha, jamiSumma: n.jamiSumma, sabab });
const kutilganMaterial = (m, { kuz, katalog }) => { const t = E.tortNarx(m.kalit, { smeta: m.smeta, kirimlar: m.kirimlar, kuzatuvlar: kuz, katalog });
  return oz({ ...materialYengil(m), oylik: m.oylik, tarqoqlik: m.tarqoqlik, taminotchilar: m.taminotchilar, tort: t, tortXulosa: E.tortXulosa(t),
    kirimlar: [...m.kirimlar].reverse().slice(0, 200).map((x) => ({ ...x, nds: x.nds ?? null, ishonch: x.ishonch ?? null })) }); };
const server = async (k, { dan = null, obyekt = null, narxli = true, smetali = true }, kalit = null) => (await q('select public._t2_narx_nazorat_hisob_v1($1,$2,$3,$4,$5,$6::date,$7) r', [k, dan, obyekt, narxli, smetali, BUGUN, kalit]))[0].r;
async function solishtir(nom, D, p) {
  const b = brauzer(D, p), s = await server(D.k, p), bk = kutilganRoyxat(b);
  tek(nom + ': ro\'yxat', () => { for (const [i, m] of bk.materiallar.entries()) assert.deepStrictEqual(s.materiallar[i], m); for (const [i, m] of bk.taminotchilar.entries()) assert.deepStrictEqual(s.taminotchilar[i], m); assert.deepStrictEqual(s, bk); });
  for (const m of b.n.materiallar) { const d = await server(D.k, p, m.kalit); tek(`${nom}: ${m.kalit}`, () => assert.deepStrictEqual(d, kutilganMaterial(m, b))); }
  return b;
}

/* ───── 2. Lug'at va material kalitlari ───── */
const KM = [...NOMLAR.flat(), 'Бетон тяжелый В15 (М200)', 'Beton B 22,5 M300', 'бетон в25.5', 'Beton b-7,5', 'Раствор М 150 М150', 'B15 beton b155 М2000', "G'isht qizil", 'Shag‘al 5-20', 'taxta 25x100', 'Хомут betonli', 'qora kahva HH', '', '  ', 'Ø25 ⌀30 25,5×3', 'Beton b7.55 b5,5 b12.5', 'xshh sch mhm'];
for (const x of KM) { const r = (await q('select public._t2_narx_nazorat_lugat_kalit_v1($1) l, public._t2_narx_nazorat_kalit_v1($1, $2) k', [x, 'п.м']))[0]; tek('2. lug\'at kaliti: ' + x, () => { assert.equal(r.l, lugatKalit(x)); assert.equal(r.k, H.materialKaliti(x, 'п.м')); }); }
for (const b of ['т', 'Тн.', 'мт', 'м/п', 'пог.м', 'почка', 'гектар', 'Quti', '.', ' ', null, 'км', '10м3', 'шт', 'к-т']) { const r = (await q('select public._t2_narx_nazorat_kalit_v1($1, $2) k', ['Sement', b]))[0]; tek('2. birlik: ' + b, () => assert.equal(r.k, H.materialKaliti('Sement', b))); }

/* ───── 3. Qo'lda hisoblangan ssenariy ───── */
const S = { k: 1, harakat: [], kuz: [], juft: [], manba: [], mq: [], paket: [{ obyekt_id: 5, paket: SSENARIY_PAKET }] };
await qosh('t2_kompaniya', { id: 1, nom: 'S' }); for (const o of [5, 6]) await qosh('t2_obyekt', { id: o, kompaniya_id: 1, nom: 'O' + o });
for (const x of SSENARIY_KIRIMLAR) {
  const h = { id: x.id, kompaniya_id: 1, obyekt_id: x.obyektId, operatsiya: 'prixod', sana: x.sana, nomi: x.nomi, birligi: x.birligi, obyomi: x.miqdor, narx: null, holat: 'faol', manba: 'ombor_prixod_v1', postavshik: x.taminotchi, c11_hedef_obyekt_id: null, c11_storno_of_id: null, c11_juft_id: null, c11_sf_tasdiq: null };
  S.harakat.push(h); await qosh('t2_sklad_harakat', h);
  if (x.narx != null) { const z = { id: x.id, kompaniya_id: 1, manba_tur: 'prixod', manba_id: x.id, narx: x.narx, nds_holati: 'nds_siz', ishonch: 'kuzatilgan', sana: x.sana, nom_key: '', birlik_key: '', manba_snapshot: { nom: x.nomi, birlik: x.birligi, postavshik: x.taminotchi }, holat: 'faol' }; S.kuz.push(z); await qosh('t2_narx_kuzatuv', z); }
}
await qosh('t2_obyekt_narx_kesh', { obyekt_id: 5, hisob_sana: BUGUN, kompaniya_id: 1, paket: SSENARIY_PAKET });
id = 1000;
const s1 = await solishtir('3. ssenariy, hammasi', S, {}); await solishtir('3. ssenariy, 2025-dan', S, { dan: '2025-01-01' }); await solishtir('3. ssenariy, obyekt 5', S, { obyekt: 5 });
tek('3. ssenariy bo\'sh emas', () => { assert.ok(s1.n.ortiqcha.summa > 0); assert.ok(s1.n.materiallar.some((m) => m.xulosa.daraja === 'shubhali')); });

/* ───── 4. Tasodifiy kompaniyalar ───── */
const qamrov = new Set(), T = [];
for (const [k, soni, zich] of [[2, 420], [3, 90], [4, 30], [5, 12], [6, 60], [7, 60], [8, 60], [9, 60], [10, 45], [11, 45], [12, 150], [13, 150], [14, 150, { oshish: 0.01, sakrash: 1 }], [15, 150, { oshish: 0, sakrash: 7 }], [16, 60, { oshish: 0, sakrash: 1 }], [17, 90, { oshish: 0.004, sakrash: 1.3 }], [18, 200, { oshish: 0, sakrash: 1.6 }], [19, 200, { oshish: 0, sakrash: 1.4 }]]) {
  const D = await kompaniya(k, soni, zich); T.push(D);
  for (const p of [{}, { dan: ST.davrBoshi(BUGUN, '12') }, { dan: ST.davrBoshi(BUGUN, '3'), obyekt: k * 100 + 1 }, { obyekt: k * 100 + 2 }, { narxli: false, smetali: false }, { smetali: false }]) {
    const b = await solishtir(`4. kompaniya ${k} ${JSON.stringify(p)}`, D, p);
    for (const m of b.n.materiallar) for (const s of m.xulosa.sabablar) qamrov.add(s.kod); for (const t of b.n.taminotchilar) qamrov.add(t.xulosa.kod); for (const [x, v] of Object.entries(b.sabab)) if (v) qamrov.add(x); if (b.davrda.chetda) qamrov.add('chetda');
    for (const m of b.n.materiallar) for (const x of E.tortXulosa(E.tortNarx(m.kalit, { smeta: m.smeta, kirimlar: m.kirimlar, kuzatuvlar: b.kuz, katalog: b.katalog }))) qamrov.add(x.kod);
  }
}
tek('4. Tasodifiy ma\'lumot hamma qoida shoxini ishlatdi', () => assert.deepEqual(['KAM', 'OY_BOSHQA', 'MEDIANA', 'MEDIANA_YOLGIZ', 'OLDINGI_KIRIM', 'BOZOR', 'BOSHQALAR_HAM', 'OLDINGI', 'SMETA', 'XATO', 'ODATDA', 'SOLISHTIRIB_BOLMAYDI', 'MUNTAZAM_QIMMAT', 'BIROZ_QIMMAT', 'ARZON', 'nomsiz', 'sanaUzoq', 'yozilmagan', 'nomTopilmadi', 'chetda',
  'NARX_YOQ', 'KIRIM_YUQORI', 'FAKTURA_YUQORI', 'SMETA_PAST', 'SMETA_YUQORI', 'KATALOG_PAST', 'KATALOG_YUQORI'].filter((x) => !qamrov.has(x)), []));

/* ───── 5. F-2: yopilgan aktlar va signal ───── */
const oyOxiri = (s) => (s && /^\d{4}-\d{2}/.test(s) ? `${s.slice(0, 7)}-31` : null);
const kalitOl = (D) => BC.sinonimXaritasi(D.lugat);
const yopilgan = (D) => { const akt = new Map(D.akt.filter((a) => a.holat === 'tasdiqlangan').map((a) => [a.id, a])), nom = new Map(D.qator.filter((x) => ['rs', 'mat', 'ob'].includes(x.tur) && materialmi(x)).map((x) => [x.id, x]));
  return D.aq.filter((x) => akt.has(x.akt_id)).sort((a, b) => a.id - b.id).flatMap((x) => { const z = nom.get(x.qator_id), t = akt.get(x.akt_id), gacha = oyOxiri(t.oy) ?? oyOxiri(t.sana), hajm = son(x.certified_quantity) ?? son(x.hajm);
    return z?.nom && gacha && hajm ? [{ ref: x.qator_id, nomi: z.nom, birligi: z.birlik, hajm, narx: musbat(x.certified_unit_price) ?? musbat(x.narx), gacha, obyektId: t.obyekt_id, akt: t.raqam ?? String(t.id) }] : []; }); };
const RUX = ['document.read', 'narx.read', 'f2.read', 'smeta.read'];
for (const D of [S, ...T]) await db.query('insert into public._azo values ($1, 7, $2)', [D.k, RUX]);
const chaqir = async (f, args) => (await q(`select public.${f}(${args.map((_, i) => '$' + (i + 1)).join(',')}) r`, args))[0].r;
let arzonSoni = 0, faktura = 0;
for (const D of T) {
  const real = E.realNarxTopuvchi(brauzer(D, {}).kuz), hammasi = yopilgan(D);
  for (const ob of [null, D.k * 100 + 1]) {
    const r = await chaqir('t2_kesh_pul_yopilgan_narx_v1', [D.k, 7, ob]), kut = E.yopishTahlili(hammasi.filter((x) => ob == null || x.obyektId === ob), real, kalitOl(D));
    tek(`5. yopilgan F-2, kompaniya ${D.k}, obyekt ${ob}`, () => { const { ok: o, narxBor, ...y } = r; assert.equal(o, true); assert.equal(narxBor, true); assert.deepStrictEqual(y, oz(kut)); });
    arzonSoni += kut.arzon.length; faktura += kut.arzon.filter((x) => x.real.manba === 'faktura').length;
  }
  const a = D.akt[11], nom = new Map(D.qator.map((x) => [x.id, x])), oy = a.oy, satrlar = D.aq.filter((x) => x.akt_id === a.id).sort((x, y) => x.id - y.id);
  // Saytdagi tahrir: narxsiz qator solishtirilmaydi (F2NarxSignali dagi eski filtr bilan bir xil).
  const F2 = satrlar.map((x) => { const z = nom.get(x.qator_id); return { id: x.id, nom: z.nom, birlik: z.birlik, tur: z.tur, kat: z.kat, hajm: x.hajm, narx: x.narx }; }).filter((x) => x.narx != null);
  const kut = E.yopishTahlili(F2.filter((x) => materialmi(x) && x.hajm !== 0).map((x) => ({ ref: x.id, nomi: x.nom, birligi: x.birlik, hajm: x.hajm, narx: x.narx, gacha: `${oy.slice(0, 7)}-31`, akt: String(x.id) })), real, kalitOl(D));
  const r = await chaqir('t2_kesh_pul_f2_narx_v1', [D.k, 7, null, oy, JSON.stringify(F2.map((x) => ({ ref: x.id, nomi: x.nom, birligi: x.birlik, hajm: x.hajm, narx: x.narx, tur: x.tur, kat: x.kat })))]);
  tek(`5. F-2 signali (saytdagi tahrir), kompaniya ${D.k}`, () => { const { ok: o, narxBor, ...y } = r; assert.equal(o, true); assert.deepStrictEqual(y, oz(kut)); });
  const saq = satrlar.flatMap((x) => { const z = nom.get(x.qator_id), narx = musbat(x.certified_unit_price) ?? musbat(x.narx), hajm = x.certified_quantity ?? x.hajm; return materialmi(z) && hajm && narx != null ? [{ ref: x.qator_id, nomi: z.nom, birligi: z.birlik, hajm, narx, gacha: `${oy.slice(0, 7)}-31`, obyektId: a.obyekt_id, akt: String(x.qator_id) }] : []; });
  const ra = await chaqir('t2_kesh_pul_f2_narx_v1', [D.k, 7, a.id]);
  tek(`5. F-2 signali (saqlangan akt), kompaniya ${D.k}`, () => { const { ok: o, narxBor, ...y } = ra; assert.equal(o, true); assert.deepStrictEqual(y, oz(E.yopishTahlili(saq, real, kalitOl(D)))); });
}
tek('5. F-2 solishtirishi bo\'sh emas, faktura asosi ham uchradi', () => { assert.ok(arzonSoni > 20, String(arzonSoni)); assert.ok(faktura > 0); });

/* ───── 5b. Ombor tuzatishi bilan bekor qilingan kirim (faqat c11_juft_id): narxi hech qayerda qatnashmaydi ───── */
await qosh('t2_kompaniya', { id: 90, nom: 'J' }); await db.exec("insert into public._azo values (90, 7, '{document.read,narx.read,f2.read,smeta.read}')");
const J = { k: 90, harakat: [], kuz: [], juft: [], manba: [], mq: [], paket: [] };
for (const [i, sana, narx, manba, juft] of [[900001, '2026-01-10', 110, 'ombor_prixod_v1', null], [900002, '2026-02-10', 500, 'ombor_prixod_v1', null], [900003, '2026-02-11', null, 'ombor_tuzat_storno_v1', 900002]]) {
  const h = { id: i, kompaniya_id: 90, obyekt_id: null, operatsiya: 'prixod', sana, nomi: 'Sement', birligi: 'tn', obyomi: juft ? -3 : 3, narx: null, holat: 'faol', manba, postavshik: 'Sinov', c11_hedef_obyekt_id: null, c11_storno_of_id: null, c11_juft_id: juft, c11_sf_tasdiq: null };
  J.harakat.push(h); await qosh('t2_sklad_harakat', h);
  if (narx) { const z = { id: i, kompaniya_id: 90, manba_tur: 'prixod', manba_id: i, narx, nds_holati: 'nds_siz', ishonch: 'kuzatilgan', sana, nom_key: '', birlik_key: '', manba_snapshot: { nom: 'Sement', birlik: 'tn', postavshik: 'Sinov' }, holat: 'faol' }; J.kuz.push(z); await qosh('t2_narx_kuzatuv', z); }
}
await solishtir('5b. tuzatish stornosi', J, {});
const jr = await chaqir('t2_kesh_pul_f2_narx_v1', [90, 7, null, '2026-03', JSON.stringify([{ ref: 1, nomi: 'Sement', birligi: 'tn', hajm: 2, narx: 100, tur: 'mat', kat: null }])]);
tek('5b. F-2 signali bekor qilingan 500 ni emas, amaldagi 110 ni oladi: (110 - 100) x 2 = 20', () => assert.deepStrictEqual([jr.tekshirildi, jr.arzon[0]?.real.narx, jr.zarar], [1, 110, 20]));
const js = await chaqir('t2_kesh_pul_taminot_v1', [90, 7, 'hammasi', null, null]);
tek('5b. xulosada bitta kirim va bitta narx', () => assert.deepStrictEqual([js.kirimSoni, js.narxliSoni, js.materiallar[0].oxirgi.narx, js.materiallar[0].max], [1, 1, 110, 110]));

/* ───── 6. O'ram: davr, chegara, ruxsat, begona kompaniya ───── */
const D2 = T[0], tam = (k = 2, a = 7, d = '12', o = null, l = null) => chaqir('t2_kesh_pul_taminot_v1', [k, a, d, o, l]);
for (const d of ['3', '6', '12', 'hammasi']) { const r = await tam(2, 7, d), { ok: o, narxRuxsat, davr, obyektId, ...y } = r; tek('6. o\'ram davri ' + d, () => { assert.deepStrictEqual([o, narxRuxsat, davr, obyektId], [true, true, d, null]); assert.deepStrictEqual(y, kutilganRoyxat(brauzer(D2, { dan: ST.davrBoshi(BUGUN, d) }))); }); }
const toliq = await tam(), qisqa = await tam(2, 7, '12', null, 2);
tek('6. limit faqat ro\'yxatni qisqartiradi, sonlar to\'liq', () => { assert.equal(qisqa.materiallar.length, 2); assert.equal(qisqa.taminotchilar.length, 2); assert.deepStrictEqual({ ...qisqa, materiallar: 0, taminotchilar: 0 }, { ...toliq, materiallar: 0, taminotchilar: 0 }); });
const m0 = toliq.materiallar[0], md = await chaqir('t2_kesh_pul_taminot_material_v1', [2, 7, m0.kalit, '12', null, null]);
tek('6. material kartasi ro\'yxatdagi bilan bir xil sonni aytadi', () => { assert.equal(md.ok, true); for (const k of Object.keys(m0)) assert.deepStrictEqual(md.material[k], m0[k]); });
const mk = await chaqir('t2_kesh_pul_taminot_material_v1', [2, 7, m0.kalit, '12', null, JSON.stringify([{ narx: 1, chorak: '2099-Q1' }])]);
tek('6. platforma katalogi narxi qo\'shiladi', () => assert.deepStrictEqual(mk.material.tort.katalog, { narx: 1, chorak: '2099-Q1', soni: 1 }));
const kod = async (nom, r, k) => { const x = await r; tek('6. kod: ' + nom, () => assert.deepStrictEqual(x, { ok: false, code: k })); };
await kod('yo\'q material', chaqir('t2_kesh_pul_taminot_material_v1', [2, 7, 'yoq|tn', '12', null, null]), 'TOPILMADI'); await kod('noto\'g\'ri davr', tam(2, 7, '5'), 'INVALID_INPUT');
await db.exec(`insert into public._azo values (2, 8, '{document.read}'), (2, 9, '{narx.read}'), (2, 10, '{document.read,narx.read}'), (3, 11, '{document.read,narx.read,f2.read,smeta.read}')`);
const nr = await tam(2, 8);
tek('6. narx.read yo\'q: hech qanday narx va summa chiqmaydi (keshda to\'liq natija turgan bo\'lsa ham)', () => { assert.equal(nr.narxRuxsat, false); assert.equal(nr.narxliSoni, 0); assert.equal(nr.jamiSumma, null); assert.equal(nr.ortiqcha.summa, null);
  for (const m of nr.materiallar) for (const k of ['oxirgi', 'min', 'mediana', 'max', 'smeta', 'smetaFarq', 'summa', 'ortiqcha', 'xavf']) assert.equal(m[k], null); for (const x of nr.taminotchilar) for (const k of ['summa', 'ulush', 'ortachaFarq', 'ortiqcha', 'trend']) assert.equal(x[k], null); });
const ns = await tam(2, 10); tek('6. smeta ruxsati yo\'q: smeta narxi chiqmaydi', () => { assert.ok(ns.materiallar.some((m) => m.oxirgi)); assert.ok(ns.materiallar.every((m) => m.smeta === null)); });
const rad = async (nom, f, xatosi) => { let e = null; try { await f(); } catch (x) { e = x; } tek('6. rad: ' + nom, () => assert.match(String(e?.message), xatosi)); };
await rad('document.read yo\'q', () => tam(2, 9), /PERMISSION_DENIED/);
await rad('begona kompaniya (azo emas)', () => tam(2, 11), /AZO_EMAS/); await rad('begona obyekt', () => tam(3, 11, '12', 201), /OBYEKT_NOT_FOUND/);
await rad('begona kompaniya: material', () => chaqir('t2_kesh_pul_taminot_material_v1', [2, 11, m0.kalit, '12', null, null]), /AZO_EMAS/);
await rad('begona kompaniya: yopilgan', () => chaqir('t2_kesh_pul_yopilgan_narx_v1', [2, 11, null]), /AZO_EMAS/); await rad('begona kompaniya: F-2', () => chaqir('t2_kesh_pul_f2_narx_v1', [2, 11, D2.akt[0].id]), /AZO_EMAS/);
await rad('F-2: narx.read yo\'q', () => chaqir('t2_kesh_pul_f2_narx_v1', [2, 8, null, '2026-01', '[]']), /PERMISSION_DENIED/); await rad('yopilgan: f2.read yo\'q', () => chaqir('t2_kesh_pul_yopilgan_narx_v1', [2, 10, null]), /PERMISSION_DENIED/);
await kod('o\'z kompaniyasidan begona akt ochilmaydi', chaqir('t2_kesh_pul_f2_narx_v1', [3, 11, D2.akt[0].id]), 'TOPILMADI');

/* ───── 7. Kesh: bir marta hisoblanadi, kirim/narx/akt o'zgarsa yangilanadi ───── */
const vaqt = async (tur) => JSON.stringify(await q('select kalit, hisoblandi::text h from public.t2_hisob_kesh where tur = $1 and kompaniya_id = 2 order by kalit', [tur]));
await tam(); const v1 = await vaqt('narx_taminot'); await tam(); const v2 = await vaqt('narx_taminot'); tek('7. ikkinchi o\'qish keshdan', () => assert.equal(v2, v1));
const yangilandi = async (nom, s, f, tur) => { await f(); const a = await vaqt(tur); await db.exec(s); await f(); const b = await vaqt(tur); tek('7. kesh yangilanadi: ' + nom, () => assert.notEqual(b, a)); };
const yop = () => chaqir('t2_kesh_pul_yopilgan_narx_v1', [2, 7, null]);
const h0 = D2.harakat.find((x) => x.operatsiya === 'prixod').id, z0 = D2.kuz.find((x) => x.holat === 'faol').id;
await yangilandi('kirim o\'zgardi', `update public.t2_sklad_harakat set obyomi = coalesce(obyomi, 0) + 1 where id = ${h0}`, tam, 'narx_taminot');
await yangilandi('narx kuzatuvi o\'zgardi', `update public.t2_narx_kuzatuv set narx = narx + 1 where id = ${z0}`, tam, 'narx_taminot');
await yangilandi('smeta narxi qayta hisoblandi', `update public.t2_obyekt_narx_kesh set hisoblandi = clock_timestamp() where obyekt_id = 201`, tam, 'narx_taminot');
await yangilandi('narx kuzatuvi (F-2)', `update public.t2_narx_kuzatuv set narx = narx + 1 where id = ${z0}`, yop, 'narx_yopilgan');
await yangilandi('akt qatori (jurnal)', `update public.t2_akt_qator set hajm = hajm + 1 where id = ${D2.aq[0].id}; insert into public.t2_obyekt_jurnal(kompaniya_id, obyekt_id) values (2, 201)`, yop, 'narx_yopilgan');
await yangilandi('lug\'at', `update public.t2_ombor_lugat set kanonik = 'Kley' where id = ${D2.lugat[0].id}`, yop, 'narx_yopilgan');
await yangilandi('akt bekor qilindi', `update public.t2_akt set holat = 'bekor' where id = ${D2.akt[0].id}`, yop, 'narx_yopilgan');
await tam(); const b1 = await vaqt('narx_taminot'); await db.exec(`update public.t2_sklad_harakat set obyomi = 1 where id = ${T[1].harakat[0].id}`); await tam(); const b2 = await vaqt('narx_taminot'); tek('7. boshqa kompaniya o\'zgarishi keshni bekor qilmaydi', () => assert.equal(b2, b1));

/* ───── 8. Orqaga ───── */
await db.exec(await sql(NOM + '.rollback'));
const qoldi = await q(`select proname from pg_proc where proname like '%narx_nazorat%' or proname in ('t2_kesh_pul_taminot_v1','t2_kesh_pul_taminot_material_v1','t2_kesh_pul_yopilgan_narx_v1','t2_kesh_pul_f2_narx_v1')`), kq = await q(`select 1 from public.t2_hisob_kesh where tur like 'narx\\_%'`), cq = await q(`select 1 from pg_collation where collname = 't2_narx_tartib'`);
tek('8. rollback hammasini olib tashlaydi', () => assert.deepStrictEqual([qoldi.length, kq.length, cq.length], [0, 0, 0]));
console.log(`taminot-nazorat: ${ok} ta tekshiruv o'tdi`);
await db.close();
