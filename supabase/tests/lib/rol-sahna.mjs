// ROL SAHNASI: har rolga tayyor uydirma obyekt. Rol sinovlari (supabase/tests/rollar/*.mjs) shu holatdan boshlanadi va bir-biriga tegmaydi:
// har fayl bazaning o'z nusxasida ishlaydi. Yozish/o'qish HAQIQIY shlyuz orqali (lib/jonli/darvoza.mjs): cookie -> ruxsat -> handler -> SQL.
// Ma'lumot to'liq uydirma. Sanalar 2026-11 (1-oy, tasdiqlangan F-2) va 2026-12 (2-oy, ochiq).
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bazaQur } from './quruvchi-bootstrap.mjs';
import { darvozaOch } from './jonli/darvoza.mjs';

const RT = process.env.PGLITE_DIR;
const PG = async (yol, paket) => import(RT ? pathToFileURL(resolve(RT, yol)).href : paket);
const { PGlite } = await PG('dist/index.js', '@electric-sql/pglite');
const { pg_trgm } = await PG('dist/contrib/pg_trgm.js', '@electric-sql/pglite/contrib/pg_trgm');

/** Bosh pudratchi (K) dagi hamma kompaniya rollari: har biri alohida odam. */
export const ROLLAR = ['boss', 'admin', 'rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'omborchi', 'mexanik', 'kadr', 'taminotchi', 'usta', 'brigadir',
  'haydovchi', 'inspektor', 'loyihachi', 'sotuvchi', 'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert', 'qorovul', 'ishchi'];
/** Yangi idora rollari: faqat baza ularni tanisa (20270303210000) sahnaga qo'shiladi, S.idora = true. ROLLAR 28 ta bo'lib qoladi. */
export const IDORA_ROLLAR = ['bosh_muhandis', 'smetachi', 'kassir', 'geodezist'];

const uuid = () => crypto.randomUUID();
const op = uuid;

/** Baza + SQL yordamchilari (shlyuzsiz). */
function sqlYordam(db) {
  const sql = async (s, p = []) => (await db.query(s, p)).rows;
  const one = async (s, p = []) => (await sql(s, p))[0];
  /** RPC ni to'g'ridan chaqirish — faqat SAHNA qurish uchun; rol sinovi shlyuzdan o'tishi kerak. */
  const rpc = async (nom, args) => {
    const k = Object.keys(args);
    const tip = await one(`select proargnames n, array(select format_type(t, null) from unnest(proargtypes) with ordinality u(t, o) order by o) t from pg_proc where pronamespace = 'public'::regnamespace and proname = $1 and $2::text[] <@ proargnames order by pronargs limit 1`, [nom, k]);
    if (!tip) throw new Error('RPC topilmadi: ' + nom + '(' + k + ')');
    const P = k.map((x) => { const t = tip.t[tip.n.indexOf(x)]; const v = args[x]; return v == null ? null : t === 'jsonb' ? JSON.stringify(v) : t.endsWith('[]') ? '{' + v.join(',') + '}' : String(v); });
    return (await one(`select to_jsonb(public.${nom}(${k.map((x, i) => `${x} => $${i + 1}::text::${tip.t[tip.n.indexOf(x)]}`).join(', ')})) v`, P)).v;
  };
  return { sql, one, rpc };
}
const shart = (r, nom) => { if (!r || r.ok === false) throw new Error('SAHNA: ' + nom + ' -> ' + JSON.stringify(r).slice(0, 500)); return r; };

async function sahnaQur(db) {
  const { sql, one, rpc } = sqlYordam(db); const S = { K: {}, B: {}, T: {}, P: {}, L: {}, X: {}, u: {} };
  // ── odamlar va tashkilotlar
  const odam = async (login, ism) => (await one(`insert into t2_foydalanuvchi(login, ism, holat, email) values ($1, $2, 'faol', $3) returning id`, [login, ism, login + '@sinov.invalid'])).id;
  S.super = await odam('sinov_super', 'Sinov Platforma egasi');
  const plat = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Sinov platforma', 'Sinov platforma', 'SPLAT', true) returning id`)).id;
  await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, 'superadmin', 'faol')`, [S.super, plat]);
  const kompaniya = async (kalit, nom, inn, rollar) => {
    const r = shart(await rpc('t2_kompaniya_yarat_v1', { p_actor_id: S.super, p_nom: nom, p_inn: inn, p_telefon: null, p_operation_id: op() }), nom);
    S[kalit] = { id: r.kompaniya_id, nom, inn, u: {} };
    await sql(`delete from t2_azolik where kompaniya_id = $1`, [r.kompaniya_id]); // yaratuvchi superadmin avtomatik boss bo'ladi; sinovda direktor alohida odam
    for (const rol of rollar) {
      const id = await odam(`sinov_${kalit.toLowerCase()}_${rol}`, `Sinov ${kalit} ${rol}`);
      await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [id, r.kompaniya_id, rol]);
      S[kalit].u[rol] = id;
    }
    return S[kalit];
  };
  S.idora = (await one(`select cardinality(public.t2_role_permissions_v2('kassir')) > 0 v`)).v === true;
  await kompaniya('K', 'Sinov Qurilish MChJ', '300000001', S.idora ? [...ROLLAR, ...IDORA_ROLLAR] : ROLLAR);
  await kompaniya('B', 'Sinov Buyurtmachi DUK', '300000002', ['boss', 'buyurtmachi', 'bugalter', 'kuzatuvchi']);
  await kompaniya('T', 'Sinov Texnik nazorat MChJ', '300000003', ['boss', 'inspektor', 'kuzatuvchi']);
  await kompaniya('P', 'Sinov Subpudrat MChJ', '300000004', ['boss', 'pto', 'prorab', 'usta', 'bugalter', 'kuzatuvchi']);
  await kompaniya('L', 'Sinov Laboratoriya MChJ', '300000005', ['boss', 'laborant']);
  await kompaniya('X', 'Sinov Begona MChJ', '300000006', ['boss', 'pto', 'bugalter']);
  await kompaniya('Y', 'Sinov Yetkazuvchi MChJ', '300000007', ['boss', 'sotuvchi']);
  const K = S.K.id; S.u = S.K.u; const { boss, pto, prorab, bugalter } = S.u;

  // ── loyiha, obyekt, shartnoma
  const l = shart(await rpc('t2_loyiha_yarat', { p_actor_id: boss, p_kompaniya_id: K, p_nom: 'Sinov loyiha', p_izoh: null, p_hudud: 'Sinov hudud', p_byudjet: 1000000000 }), 'loyiha');
  S.loyiha = l.id ?? l.loyiha_id;
  S.o = shart(await rpc('t2_obyekt_yarat_v1', { p_kompaniya_id: K, p_actor_id: pto, p_loyiha_id: S.loyiha, p_nom: 'Sinov obyekt', p_operation_id: op() }), 'obyekt').obyekt_id;
  S.sh = shart(await rpc('t2_shartnoma_saqla_v2', { p_actor_id: pto, p_kompaniya_id: K, p_id: null, p_kutilgan_versiya: null,
    p_malumot: { raqam: 'SH-1', nom: 'Sinov shartnoma', loyiha_id: S.loyiha, summa_bez_nds: 1000000000, nds: 120000000, jami_nds_bilan: 1120000000, asosiy: true },
    p_tomonlar: [{ rol: 'zakazchik', nom: S.B.nom, inn: S.B.inn }, { rol: 'pudratchi', nom: S.K.nom, inn: S.K.inn }], p_obyektlar: [S.o], p_operation_id: op() }), 'shartnoma').id;

  // ── smeta: bo'lim + 3 ish. A: 10 m3 = 17 600 000 (+ narxsiz qoplama), B: 20 m2 = 20 000 000, C: 8 m3 = 8 000 000 (subpudratga)
  S.bolim = shart(await rpc('t2_smeta_bolim_yarat_v1', { p_actor_id: pto, p_kompaniya_id: K, p_obyekt_id: S.o, p_nom: 'Poydevor', p_ota_qator_id: null, p_keyin_qator_id: null, p_sabab: 'sinov', p_operation_id: op() }), "bo'lim").qator_id;
  const ish = async (nom, birlik, hajm, kod, resurslar) => {
    const ver = (await one(`select versiya from t2_qator where id = $1`, [S.bolim])).versiya;
    const r = shart(await rpc('t2_ish_abc_saqla_v1', { p_actor_id: pto, p_kompaniya_id: K, p_obyekt_id: S.o, p_command: 'additional', p_ota_qator_id: S.bolim, p_almashtirilayotgan_qator_id: null,
      p_ish: { nom, birlik, hajm, kod }, p_resurslar: resurslar, p_fakt_hajm: null, p_sana: null, p_sabab: 'sinov smeta', p_operation_id: op(), p_kutilgan_versiya: ver }), nom);
    return { id: r.qator_id, res: Object.fromEntries((await sql(`select id, nom from t2_qator where ota_id = $1`, [r.qator_id])).map((x) => [x.nom, x.id])) };
  };
  S.ishA = await ish('Beton quyish', 'm3', 10, 'S-A', [{ nom: 'Beton M300', birlik: 'm3', norma: 1.02, kat: 'МАТ', narx: 500000 }, { nom: 'Armatura A500', birlik: 't', norma: 0.1, kat: 'МАТ', narx: 12000000 },
    { nom: 'Ishchi', birlik: 'soat', norma: 5, kat: 'ЧЕЛ', narx: 10000 }, { nom: 'Qoplama', birlik: 'm2', norma: 2, kat: 'МАТ' }]);
  S.ishB = await ish('Qolip', 'm2', 20, 'S-B', [{ nom: 'Qolip taxtasi', birlik: 'm3', norma: 0.5, kat: 'МАТ', narx: 2000000 }]);
  S.ishC = await ish('Gisht terish', 'm3', 8, 'S-C', [{ nom: 'Gisht', birlik: 'dona', norma: 400, kat: 'МАТ', narx: 2500 }]);

  // ── ombor: 10.2 m3 beton kirim, 6 m3 obyektga
  S.sklad = (await one(`insert into t2_sklad_mustaqil(kompaniya_id, nomi, holat) values ($1, 'Sinov ombor', 'faol') returning id`, [K])).id;
  shart(await rpc('t2_ombor_prixod_v3', { p_actor_id: S.u.omborchi, p_kompaniya_id: K, p_sklad_id: S.sklad, p_nomi: 'Beton M300', p_birligi: 'm3', p_miqdor: 10.2, p_sana: '2026-11-05', p_postavshik: 'Sinov Yetkazuvchi', p_tur: 'mat', p_izoh: null, p_sf: 'SF-1', p_narx: 500000, p_nds_holati: 'nds_siz', p_narx_xom: null, p_operation_id: op() }), 'prixod');
  shart(await rpc('t2_ombor_chiqim_v1', { p_actor_id: S.u.omborchi, p_kompaniya_id: K, p_sklad_id: S.sklad, p_nomi: 'Beton M300', p_birligi: 'm3', p_miqdor: 6, p_sana: '2026-11-10', p_qabul_qiluvchi: 'Sinov K prorab', p_qabul_turi: 'brigada', p_obyekt_id: S.o, p_izoh: null, p_operation_id: op(), p_manfiy_ruxsat: false }), 'chiqim');

  // ── 1-oy: fakt A 6 m3, B 12 m2; F-2 = 6 x 1 760 000 + 12 x 1 000 000 = 22 560 000.00 (ustama bilan 28 550 546.32, QQS bilan 31 976 611.88); tasdiqlangan
  for (const [id, h, d] of [[S.ishA.id, 6, '2026-11-12'], [S.ishB.id, 12, '2026-11-20']]) shart(await rpc('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: d, p_qatorlar: [{ qator_id: id, hajm: h }], p_actor_id: prorab, p_operation_id: op(), p_izoh: null, p_raqam: null, p_actor_label: null }), 'fakt');
  // Ekran yuboradigan shakl (frontend/src/lib/f2-tayyor.ts): ISH qatori narxsiz, pul RESURS qatorlarida (hajm = norma x ish hajmi). Qoplama narxsiz.
  const nq = (id, h) => ({ qator_id: id, certified_quantity: h, price_intentionally_absent: true });
  const pq = (id, h, n) => ({ qator_id: id, certified_quantity: h, certified_unit_price: n, certified_amount: Math.round(h * n * 100) / 100 });
  const [rA, rB] = [S.ishA.res, S.ishB.res];
  S.f2 = shart(await rpc('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-11-01', p_actor_id: pto, p_raqam: 'F2-11', p_operation_id: op(), p_manba: 'sinov',
    p_qatorlar: [nq(S.ishA.id, 6), pq(rA['Beton M300'], 6.12, 500000), pq(rA['Armatura A500'], 0.6, 12000000), pq(rA.Ishchi, 30, 10000), nq(rA.Qoplama, 12), nq(S.ishB.id, 12), pq(rB['Qolip taxtasi'], 6, 2000000)] }), 'F-2').akt_id;
  for (const [to, a] of [['submitted', pto], ['checked', boss], ['approved', boss]]) {
    const v = (await one(`select versiya from t2_akt where id = $1`, [S.f2])).versiya;
    shart(await rpc('t2_akt_lifecycle_transition_v1', { p_kompaniya_id: K, p_akt_id: S.f2, p_to_status: to, p_actor_id: a, p_expected_version: v, p_operation_id: op(), p_reason: null }), 'F-2 ' + to);
  }
  S.f3 = shart(await rpc('t2_forma3_yarat_v1', { p_actor_id: bugalter, p_loyiha_id: S.loyiha, p_obyekt_id: S.o, p_shartnoma_id: S.sh, p_davr_boshi: '2026-11-01', p_davr_oxiri: '2026-11-30', p_akt_ids: [S.f2], p_raqam: 'F3-11', p_operation_id: op() }), 'F-3').forma3_id;
  // ── 2-oy ochiq: fakt A 3 m3 (F-2 siz)
  shart(await rpc('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-12-05', p_qatorlar: [{ qator_id: S.ishA.id, hajm: 3 }], p_actor_id: prorab, p_operation_id: op(), p_izoh: null, p_raqam: null, p_actor_label: null }), 'fakt 2');

  // ── tomonlar: buyurtmachi, texnazorat, subpudratchi, laboratoriya (aloqa + shu obyektga andaza ruxsatlari)
  S.aloqa = {};
  for (const [kalit, qrol] of [['B', 'zakazchik'], ['T', 'texnadzor'], ['P', 'subpudratchi'], ['L', 'laboratoriya']]) {
    const t = shart(await rpc('t2_tomon_taklif_v1', { p_actor_id: boss, p_kompaniya_id: K, p_qabul_kompaniya_id: S[kalit].id, p_qabul_inn: S[kalit].inn, p_qabul_nom: null, p_taklif_rol: 'pudratchi', p_qabul_rol: qrol, p_turi: 'shartnoma', p_nom: 'Sinov ' + qrol, p_izoh: null, p_kod_xesh: null, p_operation_id: op() }), 'aloqa ' + qrol);
    shart(await rpc('t2_tomon_javob_v1', { p_actor_id: S[kalit].u.boss, p_kompaniya_id: S[kalit].id, p_aloqa_id: t.id, p_qaror: 'qabul', p_izoh: null }), 'aloqa javob ' + qrol);
    shart(await rpc('t2_tomon_doira_ber_v1', { p_actor_id: boss, p_kompaniya_id: K, p_aloqa_id: t.id, p_obyekt_idlar: [S.o], p_shartnoma_id: null, p_operation_id: op() }), 'doira ' + qrol);
    S.aloqa[kalit] = t.id;
  }
  // Yetkazib beruvchi: ulangan firma + shartnoma (taraf = yetkazuvchi). Qarz shu shartnomaga yoziladi.
  { const t = shart(await rpc('t2_tomon_taklif_v1', { p_actor_id: boss, p_kompaniya_id: K, p_qabul_kompaniya_id: S.Y.id, p_qabul_inn: S.Y.inn, p_qabul_nom: null, p_taklif_rol: 'pudratchi', p_qabul_rol: 'yetkazuvchi', p_turi: 'shartnoma', p_nom: 'Sinov yetkazib beruvchi', p_izoh: null, p_kod_xesh: null, p_operation_id: op() }), 'aloqa yetkazuvchi');
    shart(await rpc('t2_tomon_javob_v1', { p_actor_id: S.Y.u.boss, p_kompaniya_id: S.Y.id, p_aloqa_id: t.id, p_qaror: 'qabul', p_izoh: null }), 'aloqa javob yetkazuvchi');
    S.aloqa.Y = t.id;
    S.shY = (await one(`insert into t2_shartnoma(kompaniya_id, raqam, nom, taraf, asosiy, holat, loyiha_id) values ($1, 'Y-1', 'Sinov yetkazib berish', $2, false, 'faol', $3) returning id`, [K, S.Y.nom, S.loyiha])).id; }
  return S;
}

const yukla = async (fayl) => new PGlite({ loadDataDir: new Blob([readFileSync(fayl)]), extensions: { pg_trgm } });

/** Keshli sahna fayli: <kesh>/sahna-<rejim>.tgz + .json. Kesh papkasi har ishga tushirishda yangidan quriladi (rol-sikl.mjs). */
export async function sahnaTayyorla({ kesh, rejim = 'main' }) {
  mkdirSync(kesh, { recursive: true }); const f = resolve(kesh, `sahna-${rejim}`);
  if (!existsSync(f + '.json')) {
    const { db, boot } = await bazaQur(PGlite, { rejim, ext: { pg_trgm } });
    const muhim = [...boot.jurnal.filter((x) => /^prod |^generated |^aniqlik /.test(x)), ...(boot.kutayotgan?.xatolar ?? []).map((x) => x.fayl + ': ' + x.xato)];
    const S = await sahnaQur(db);
    writeFileSync(f + '.tgz', Buffer.from(await (await db.dumpDataDir('gzip')).arrayBuffer())); writeFileSync(f + '.json', JSON.stringify({ S, muhim }));
    await db.close();
  }
  return f;
}

/** Rol sinovi uchun: bazaning o'z nusxasi + shlyuz. */
export async function sahnaOch({ kesh = process.env.SINOV_KESH, rejim = process.env.SINOV_REJIM === 'prod' ? 'prod' : 'main' } = {}) {
  if (!kesh) throw new Error('SINOV_KESH kerak (yoki rol-sikl.mjs orqali ishga tushiring)');
  const f = await sahnaTayyorla({ kesh, rejim }); const { S, muhim } = JSON.parse(readFileSync(f + '.json', 'utf8'));
  const db = await yukla(f + '.tgz'); const G = await darvozaOch(db);
  return { db, S, muhim, G, ...sqlYordam(db), uuid };
}
