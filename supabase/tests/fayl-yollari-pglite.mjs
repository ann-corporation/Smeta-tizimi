// 20270303210900_t2_fayl_yollari_v1 — FAYL BERADIGAN HAR YO'L bitta tekshiruvdan o'tadi (sintetik pglite, HAMMA haqiqiy migratsiya; prodga TEGMAYDI).
//   1) QO'RIQCHI: bazada saqlash kalitiga (r2_key, r2_kalit, blob_key ...) tegadigan har funksiya pastdagi ro'yxatda turishi kerak. Yangi funksiya qo'shilsa sinov YIQILADI:
//      fayl odamga chiqadigan bo'lsa uni YOL ga (umumiy tekshiruv bilan) va YOLLAR ga (to'qqiz past lavozim sinovi) yozing, aks holda XIZMAT ga sababi bilan.
//   2) Har yo'l x to'qqiz past lavozim: F-2, M-29, ijro paketi va turi yozilmagan fayl ochilmaydi; ishi uchun kerak hujjat (AOSR, chizma, foto) va vakolatli lavozimlar yo'qotmaydi.
//   3) Migratsiyani qaytarganda o'sha yo'llar yana ochilishi ko'rsatiladi: sinov haqiqatan teshikni ushlaydi.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/fayl-yollari-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, S, sql, one } = await ptoDunyo();
const M = '20270303210900_t2_fayl_yollari_v1', M2 = '20270303210950_t2_brigadir_doira_v1';
const fayl = (m, s) => readFileSync(migratsiya(m + s), 'utf8');
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const sha = (x) => String(x).padStart(64, '0');

// ───── 1. Qo'riqchi: kalitga tegadigan har funksiya hisobda ─────
/** Fayl kaliti (yoki fayl baytiga yo'l) odamga chiqadigan funksiyalar va ulardagi majburiy tekshiruv. */
const YOL = {
  t2_document_canonical_get_v1: '_t2_hujjat_yopiq_v1(', t2_tomon_hujjat_ol_v1: '_t2_hujjat_azo_ochiq_v1(', t2_hujjat_aylanish_hujjat_ol_v1: '_t2_hujjat_azo_ochiq_v1(', t2_chizma_fayl_ol_v1: '_t2_hujjat_azo_ochiq_v1(',
  t2_nashr_hujjat_ol_v1: '_t2_hujjat_azo_ochiq_v1(', t2_foto_dalil_hujjat_ol_v1: '_t2_hujjat_azo_ochiq_v1(', t2_hm_yuklab_v1: '_t2_hm_daraja_v1(', t2_hm_taqdim_yuklab_v1: '_t2_hm_taqdim_fayl_ochiq_v1(', t2_hm_qidir_v1: '_t2_hm_fayl_yashirin_v1(',
};
/** Kalitga tegadi, lekin past lavozimga kompaniya faylini bermaydi: sababi yonida. */
const XIZMAT = {
  // havola: egasi tarqatgan token bilan; havolani faqat tahrir darajasi (3) ochadi - pastda sinaladi
  t2_hm_havola_ol_v1: 'token', t2_hm_bosh_ol_v1: 'daraja 4', t2_hm_tozala_ol_v1: 'o\'chirish, daraja 3', t2_hm_matn_yoz_v1: 'matn indeksi yozuvi', t2_hm_yuklash_reserve_v1: 'yangi fayl joyi', t2_hm_taqdim_yarat_v1: 'yaratish, TAQDIM_MAXFIY', _t2_hm_taqdim_yig_v1: 'ichki',
  // baytlar faqat xesh uchun workerda o'qiladi, brauzerga qaytmaydi (functions/api/imzo.ts)
  t2_imzo_manba_v1: 'xesh',
  // boshqa mavzu, hujjat emas: darvoza surati va reys dalili - o'z tekshiruvi bor
  t2_dv_foto_v1: 'darvoza surati', t2_dv_holat_v1: 'surat bor-yo\'qligi', t2_dv_yoz_v1: 'yozish', t2_dv_qabul_v1: 'surat bor-yo\'qligi (#1359)', t2_hse_xabarlar_v1: 'surat bor-yo\'qligi (#1359)', t2_yb_dalil_qosh_v1: 'reys', t2_yb_hujjat_ol_v1: 'reys maydonlari, fayl emas', t2_yb_joy_tozala_v1: 'reys', t2_yb_ol_v1: 'reys', t2_yb_p1_qadam_v1: 'reys', t2_yb_p2_dalil_v1: 'reys', t2_yb_p2_iz_arxivla_v1: 'reys', t2_yb_p2_qadam_v1: 'reys', t2_yb_p4_dalil_ol_v1: 'reys qatnashchisi', t2_yb_p4_yakun_v1: 'reys',
  // yozish yo'li (yuklash) va server xizmati (arxiv, takror, yetim fayl): foydalanuvchi chaqirmaydi
  t2_document_canonical_finalize_v1: 'yozish', t2_document_canonical_reconcile_v1: 'xizmat', t2_document_canonical_reserve_slot_v1: 'yozish', t2_document_canonical_reserve_v1: 'yozish', t2_document_canonical_share_v1: 'yozish', _t2_disk_tizim_yoz_ich_v1: 'yozish',
  t2_arxiv_manifest_v1: 'arxiv', t2_arxiv_ochir_v1: 'arxiv', t2_arxiv_snap_sovut_v1: 'arxiv', t2_arxiv_tikla_v1: 'arxiv', t2_arxiv_tozalash_onboarding_tikla_v1: 'arxiv', t2_arxiv_tozalash_snap_sovut_v1: 'arxiv', t2_arxiv_tozalash_snap_tasdiqli_v1: 'arxiv', t2_arxiv_yoz_v1: 'arxiv',
  t2_qator_muhr_isit_nomzod_v1: 'arxiv', t2_qator_muhr_sovuq_yoz_v1: 'arxiv', t2_r2_dublikat_birlashtir_v1: 'xizmat', t2_r2_dublikat_royxat_v1: 'xizmat', t2_r2_kalit_ishlatiladimi: 'xizmat', t2_r2_yetim_ochirildi_v1: 'xizmat', t2_r2_yetim_royxat_v1: 'xizmat',
  t2_normativ_qidir_v1: 'ochiq me\'yoriy hujjat', t2_sklad_markaziy_prixod_import_v1: 'ombor importi, yozish',
};
const KALIT_RE = '(r2_key|r2_kalit|blob_key|r2_obyekt|foto_r2|fayl_kalit|storage_key)';
const hisobsiz = async () => (await sql(`select distinct p.proname f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prosrc ~* '${KALIT_RE}' and has_function_privilege('service_role', p.oid, 'execute') order by 1`)).map((x) => x.f).filter((f) => !(f in YOL) && !(f in XIZMAT));
assert.deepEqual(await hisobsiz(), [], 'fayl kalitiga tegadigan YANGI funksiya: YOL yoki XIZMAT ro\'yxatiga yozing va umumiy tekshiruvdan o\'tkazing');
const tekshiruvsiz = async () => { const x = []; for (const [f, belgi] of Object.entries(YOL)) if (!(await one(`select bool_and(position($2 in prosrc) > 0) b from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [f, belgi])).b) x.push(f); return x; };
assert.deepEqual(await tekshiruvsiz(), [], 'fayl yo\'lida umumiy tekshiruv yo\'q');
await db.exec('begin; create function public.t2_sinov_yangi_yol_v1(p_actor_id bigint, p_id bigint) returns jsonb language sql as $$ select jsonb_build_object(\'r2_key\', r2_key) from public.t2_document_registry where id = p_id $$; grant execute on function public.t2_sinov_yangi_yol_v1(bigint, bigint) to service_role');
assert.deepEqual(await hisobsiz(), ['t2_sinov_yangi_yol_v1'], 'qo\'riqchi yangi yo\'lni ushlaydi'); await db.exec('rollback');
// Saqlash kaliti turadigan ustun ham hisobda: yangi jadvalda fayl saqlansa, uni kim o'qishi shu yerda hal qilinadi.
const USTUN = ['t2_arxiv_bolak.r2_key', 't2_document_registry.blob_key', 't2_document_registry.r2_key', 't2_dv_yozuv.foto_r2', 't2_hm_matn.r2_kalit', 't2_hm_taqdim_el.r2_kalit', 't2_hm_versiya.r2_kalit', 't2_loyiha_miqdor.manba_r2', 't2_normativ_bolak.r2_key', 't2_normativ_hujjat.manifest_r2_key',
  't2_normativ_hujjat.original_r2_key', 't2_obyekt.chegara_r2_key', 't2_qator_muhr_sovuq.r2_key', 't2_r2_yetim.r2_key', 't2_sotuv_planirovka.fayl_kalit', 't2_yb_bron.imzo_r2_kalit', 't2_yb_dalil.r2_kalit', 't2_yb_joy.iz_r2_kalit'];
assert.deepEqual((await sql(`select table_name || '.' || column_name c from information_schema.columns where table_schema = 'public' and column_name ~ '(r2_key|r2_kalit|blob_key|foto_r2|manba_r2|fayl_kalit)$' order by 1`)).map((x) => x.c), USTUN, 'fayl kaliti saqlanadigan yangi ustun');
ok(`qo'riqchi: ${Object.keys(YOL).length} fayl yo'li, ${Object.keys(XIZMAT).length} xizmat funksiyasi, ${USTUN.length} kalit ustuni; yangisi qo'shilsa sinov yiqiladi`);

// ───── 2. Dunyo: A - hujjat egasi, B - hujjat yuborilgan hamkor. Har lavozim ikkala kompaniyada bittadan ─────
const NOZIK = ['usta', 'brigadir', 'mexanik', 'omborchi', 'ishchi', 'qorovul', 'kassir', 'haydovchi', 'geodezist']; // taklif qilinmoqchi bo'lgan to'qqiz lavozim
const OQIYDI = NOZIK.slice(0, 4); // document.read bori
const VAKOLAT = ['boss', 'admin', 'rahbar', 'pto', 'prorab', 'bosh_muhandis', 'smetachi', 'bugalter'];
const A = Number(S.k), O = Number(S.o);
const B = Number((await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Sinov hamkor', 'Sinov hamkor', 'SNVB', true) returning id`)).id);
await db.exec('set session_replication_role = replica'); // faqat sinov qatorlari: chet jadval bog'lari va triggerlar bu mavzuga kirmaydi
const ins = async (t, o) => { const k = Object.keys(o); return Number((await one(`insert into public.${t}(${k.join(',')}) values (${k.map((_, i) => '$' + (i + 1)).join(',')}) returning ${t === 't2_lab_sinov_sorov' ? 'murojaat_id' : 'id'} id`, Object.values(o))).id); };
const odam = async (k, rol, x) => { const u = await ins('t2_foydalanuvchi', { login: `s_${x}_${rol}`, ism: `${x} ${rol}`, holat: 'faol' }); await ins('t2_azolik', { foydalanuvchi_id: u, kompaniya_id: k, rol, holat: 'faol' }); return u; };
const ROL = [...NOZIK, ...VAKOLAT, 'inspektor', 'laborant', 'kadr', 'buyurtmachi'];
const UA = {}, UB = {}; for (const r of ROL) { UA[r] = await odam(A, r, 'a'); UB[r] = await odam(B, r, 'b'); }
const EGA = UA.boss, BEGONA = await odam((await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Begona', 'Begona', 'SNVC', true) returning id`)).id, 'boss', 'c');
const aloqa = await ins('t2_tomon_aloqa', { taklif_kompaniya_id: A, qabul_kompaniya_id: B, taklif_rol: 'pudratchi', qabul_rol: 'buyurtmachi', holat: 'faol', taklif_actor_id: EGA, operation_id: randomUUID() });
for (const resurs of ['hujjat', 'foto', 'lab_natija']) {
  assert.ok((await one('select count(*)::int c from t2_tomon_resurs where kalit = $1 and faol', [resurs])).c === 1, resurs);
  await db.query(`insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, holat, berdi_actor_id) values ($1,$2,$3,$4,array['korish'],$5,'faol',$6)`, [aloqa, A, B, resurs, O, EGA]);
}
let sn = 0;
const hujjat = (tur, nom = `Sinov_${tur}.xlsx`, kim = EGA) => { sn++; return ins('t2_document_registry', { kompaniya_id: A, loyiha_id: Number(S.loyiha), obyekt_id: O, document_type: tur, original_filename: nom, mime_type: 'application/x', size_bytes: 10, sha256: sha(sn), r2_key: `docs/sinov/${sn}`, canonical_storage_status: 'stored', status: 'active', actor_id: kim }); };
/** Bitta hujjatni hamma yo'lga bir vaqtda qo'yadi: tasdiq zanjiri, xat, taqdim, murojaat, AOSR ilovasi, laboratoriya, chizma, QR nusxa, foto, Disk va Disk taqdimi. */
async function hammaYolga(tur) {
  const h = {}; const yangi = () => hujjat(tur);
  h.kanon = await yangi();
  h.zanjir = await yangi(); const z = await ins('t2_hujjat_zanjir', { kompaniya_id: A, obyekt_id: O, hujjat_turi: 'sinov', sarlavha: 'Sinov zanjiri', document_id: h.zanjir, holat: 'jarayonda', actor_id: EGA, operation_id: randomUUID() });
  await ins('t2_hujjat_zanjir_qadam', { zanjir_id: z, tartib: 1, rol: 'pto', kompaniya_id: A, holat: 'tasdiqlandi' }); await ins('t2_hujjat_zanjir_qadam', { zanjir_id: z, tartib: 2, rol: 'buyurtmachi', kompaniya_id: B, holat: 'navbat' });
  h.xat = await yangi(); await ins('t2_xat', { kompaniya_id: A, qabul_kompaniya_id: B, chiquvchi_raqam: 'X-' + h.xat, mavzu: 'Sinov xati', document_id: h.xat, actor_id: EGA, operation_id: randomUUID() });
  const taqdim = (jadval, id, resurs) => ins('t2_tomon_taqdim', { aloqa_id: aloqa, taqdim_etuvchi_kompaniya_id: A, qabul_qiluvchi_kompaniya_id: B, resurs, manba_jadval: jadval, manba_id: id, obyekt_id: O, nom: 'Sinov taqdimi', holat: 'yuborilgan', taqdim_actor_id: EGA, operation_id: randomUUID(), snapshot: {}, snapshot_xesh: sha(1) });
  h.taqdim = await yangi(); await taqdim('t2_document_registry', h.taqdim, 'hujjat');
  h.murojaat = await yangi(); const m = await ins('t2_tomon_murojaat', { aloqa_id: aloqa, turi: 'savol', beruvchi_kompaniya_id: A, ijrochi_kompaniya_id: B, sarlavha: 'Sinov murojaati', holat: 'ochiq', beruvchi_actor_id: EGA, operation_id: randomUUID() });
  await ins('t2_tomon_murojaat_hujjat', { murojaat_id: m, document_id: h.murojaat, kompaniya_id: A, raund: 1, actor_id: EGA });
  h.aosr = await yangi(); await ins('t2_aosr_foto', { aosr_id: 9000 + h.aosr, document_id: h.aosr, kompaniya_id: A, actor_id: EGA }); await taqdim('t2_aosr', 9000 + h.aosr, 'aosr');
  h.lab = await yangi(); await ins('t2_lab_sinov_sorov', { murojaat_id: 9000 + h.lab, kompaniya_id: A, lab_kompaniya_id: 777, obyekt_id: O, sinov_turi: 'beton', natija: 'mos', fayl_document_id: h.lab });
  const tp = await ins('t2_chizma_toplam', { kompaniya_id: A, aloqa_id: aloqa, obyekt_id: O, bosqich: 'RD', marka: 'KJ', varaq: String(h.lab), yaratdi_actor_id: EGA, operation_id: randomUUID() });
  h.chizma = await yangi(); const rv = await ins('t2_chizma_revizya', { toplam_id: tp, revizya: 0, document_id: h.chizma, holat: 'ruxsat', yaratdi_actor_id: EGA, operation_id: randomUUID() }); await taqdim('t2_chizma_revizya', rv, 'chizma');
  h.nashr = await yangi(); await ins('t2_nashr', { token: String(h.nashr).padStart(22, 'n'), kompaniya_id: A, obyekt_id: O, turi: tur, mazmun_xesh: sha(h.nashr), chiqargan_id: EGA, hujjat_id: h.nashr });
  h.foto = await yangi(); await ins('t2_foto_dalil', { kompaniya_id: A, obyekt_id: O, document_id: h.foto, manba_turi: 'umumiy', actor_id: EGA, holat: 'faol', operation_id: randomUUID() });
  return h;
}
/** Disk fayli: turi yozilgan (tizim) yoki qo'lda qo'yilgan (tur = null) va uning hamkorga taqdimi. */
async function diskka(tur, nom, kim = EGA) {
  sn++; const f = await ins('t2_hm_fayl', { kompaniya_id: A, nom, yaratdi_id: kim, manba_turi: tur, hujjat_kalit: tur && `${tur}:sinov:${sn}` });
  const v = await ins('t2_hm_versiya', { fayl_id: f, raqam: 1, r2_kalit: `hm/sinov/${sn}`, bayt: 10, sha256: sha(sn), mime: 'application/x', holat: 'tayyor', yukladi_id: kim });
  await db.query('update t2_hm_fayl set joriy_versiya_id = $1 where id = $2', [v, f]);
  const t = await ins('t2_hm_taqdim', { aloqa_id: aloqa, yuboruvchi_kompaniya_id: A, qabul_kompaniya_id: B, nishon_turi: 'fayl', nom, fayl_soni: 1, jami_bayt: 10, holat: 'faol', taqdim_actor_id: EGA, operation_id: randomUUID() });
  const e = await ins('t2_hm_taqdim_el', { taqdim_id: t, yol: '', nom, fayl_id: f, versiya_id: v, raqam: 1, r2_kalit: `hm/sinov/${sn}`, bayt: 10, sha256: sha(sn), mime: 'application/x' });
  return { f, v, t, e, nom };
}
const H = {}; for (const t of ['f2', 'm29', 'ijro_paket', 'hujjat', 'aosr']) H[t] = await hammaYolga(t);
H.chizma = { chizma: await (async () => { const h = await hammaYolga('chizma'); return h.chizma; })() }; H.foto_dalil = await hammaYolga('foto_dalil');
const D = { f2: await diskka('f2', 'F2_oktabr.xlsx'), m29: await diskka('m29', 'M29_oktabr.xlsx'), tursiz: await diskka(null, 'qolda.xlsx'), aosr: await diskka('aosr', 'AOSR_7.xlsx') };
await db.exec('set session_replication_role = origin');

// Tashqi tranzaksiya ichida rad (exception) uni buzmasin: har chaqiruv o'z savepoint ida.
let ichida = false; const boshla = async () => { await db.exec('begin'); ichida = true; }, qaytar = async () => { await db.exec('rollback'); ichida = false; };
const chaqir = async (nom, ...a) => {
  if (ichida) await db.exec('savepoint chaqiruv');
  try { return (await one(`select public.${nom}(${a.map((_, i) => '$' + (i + 1)).join(',')}) r`, a)).r; }
  catch (e) { if (!/42501|PERMISSION_DENIED|faol a.zosi emas/.test(e.message + e.code)) throw e; if (ichida) await db.exec('rollback to savepoint chaqiruv'); return { ok: false, code: 'RAD' }; }
};
const kalit = (r) => (r?.ok === true && (r.r2_key || r.kalit) ? 'ok' : 'yopiq');
/** /api/hujjat-ol tartibi: kanonik eshik, keyin zaxira yo'llar - birortasi bersa fayl chiqadi. */
const HUJJAT_OL = ['t2_document_canonical_get_v1', 't2_tomon_hujjat_ol_v1', 't2_hujjat_aylanish_hujjat_ol_v1', 't2_chizma_fayl_ol_v1', 't2_nashr_hujjat_ol_v1', 't2_foto_dalil_hujjat_ol_v1'];
{ // kod bilan sinov bir xil yo'llarni biladi
  const kod = readFileSync(new URL('../../frontend/functions/api/hujjat-ol.ts', import.meta.url), 'utf8');
  assert.deepEqual([...new Set([...kod.matchAll(/rpc\(ctx\.env, '(t2_[a-z0-9_]+)'/g)].map((m) => m[1]))], HUJJAT_OL, 'hujjat-ol.ts ga yangi yo\'l qo\'shildi: sinovga ham qo\'shing');
}
const hujjatOl = async (kim, id) => { const x = []; for (const f of HUJJAT_OL) if (kalit(await chaqir(f, kim, id)) === 'ok') x.push(f); return x; };
/** Yo'l nomi -> (odam, tomon) shu yo'ldagi fayllarni ochib ko'radi. */
const YOLLAR = {
  'hujjat-ol: o\'z kompaniyasi': (kim, t) => hujjatOl(UA[kim], H[t].kanon), 'tasdiq zanjiri: egasi': (kim, t) => hujjatOl(UA[kim], H[t].zanjir), 'tasdiq zanjiri: hamkor': (kim, t) => hujjatOl(UB[kim], H[t].zanjir), 'xat: hamkor': (kim, t) => hujjatOl(UB[kim], H[t].xat),
  'tomon taqdimi: hamkor': (kim, t) => hujjatOl(UB[kim], H[t].taqdim), 'murojaat ilovasi: egasi': (kim, t) => hujjatOl(UA[kim], H[t].murojaat), 'murojaat ilovasi: hamkor': (kim, t) => hujjatOl(UB[kim], H[t].murojaat), 'AOSR ilovasi: hamkor': (kim, t) => hujjatOl(UB[kim], H[t].aosr),
  'laboratoriya: hamkor': (kim, t) => hujjatOl(UB[kim], H[t].lab), 'chizma: egasi': (kim, t) => hujjatOl(UA[kim], H[t].chizma), 'chizma: hamkor': (kim, t) => hujjatOl(UB[kim], H[t].chizma), 'QR nusxa: hamkor': (kim, t) => hujjatOl(UB[kim], H[t].nashr), 'foto: hamkor': (kim, t) => hujjatOl(UB[kim], H[t].foto),
};
// ───── 3. Har yo'l x to'qqiz past lavozim ─────
let soni = 0;
const past = async () => { const o = {}; for (const [y, f] of Object.entries(YOLLAR)) for (const t of ['f2', 'm29', 'ijro_paket', 'hujjat']) for (const r of NOZIK) { soni++; const x = await f(r, t); if (x.length) (o[y] ??= new Set()).add(`${r}:${t}`); } return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v]])); };
assert.deepEqual(await past(), {}, 'past lavozimga pulli yoki turi noma\'lum hujjat ochildi');
for (const [y, f] of Object.entries(YOLLAR)) {
  const faqatFoto = y.startsWith('foto'); // bu yo'l turi 'foto_dalil' bo'lgan hujjatdan boshqasini hech kimga bermaydi
  for (const r of VAKOLAT) for (const t of faqatFoto ? ['foto_dalil'] : ['f2', 'hujjat', 'aosr']) assert.ok((await f(r, t)).length, `${y}: ${r} ${t} faylini yo'qotdi`);
  // ishiga kerak hujjat avvalgidek; document.read yo'q rolga zaxira yo'llar hech narsa bermaydi (kanonik eshikni unga shlyuz yopadi: permission-policy, fayl-yollari.test.ts)
  for (const r of NOZIK) for (const t of faqatFoto ? ['foto_dalil'] : ['aosr', 'foto_dalil']) { const x = await f(r, t); assert.equal((OQIYDI.includes(r) ? x : x.filter((z) => z !== HUJJAT_OL[0])).length > 0, OQIYDI.includes(r), `${y}: ${r} ${t}`); }
  if (/hamkor/.test(y) && !faqatFoto) assert.ok((await f('inspektor', 'f2')).length && (await f('buyurtmachi', 'f2')).length, `${y}: qaror chiqaradigan odam yuborilgan hujjatni ochadi`);
}
for (const r of NOZIK) assert.equal((await hujjatOl(UA[r], H.chizma.chizma)).includes('t2_chizma_fayl_ol_v1'), OQIYDI.includes(r), 'chizma ' + r);
for (const h of [H.f2, H.aosr]) for (const id of Object.values(h)) assert.deepEqual(await hujjatOl(BEGONA, id), [], 'uchinchi kompaniya');
assert.equal((await chaqir('t2_tomon_hujjat_ol_v1', UB.usta, H.f2.taqdim)).code, 'DOCUMENT_FORBIDDEN');
ok(`hujjat yo'llari: ${Object.keys(YOLLAR).length} yo'l x 9 past lavozim x 4 tur (${soni} tekshiruv) yopiq; ${VAKOLAT.length} vakolatli lavozim, buyurtmachi va inspektor yo'qotmadi`);

// Ikki kompaniyada ishlaydigan odam: hujjatga aloqasi yo'q uchinchi kompaniyadagi boshliqligi hisobga olinmaydi
await boshla(); await db.query(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) select $1, kompaniya_id, 'boss', 'faol' from t2_azolik where foydalanuvchi_id = $2`, [UB.usta, BEGONA]);
for (const id of Object.values(H.f2)) assert.deepEqual(await hujjatOl(UB.usta, id), [], 'begona kompaniyadagi lavozim eshik ochmaydi'); await qaytar();

// ───── 4. Disk: qo'lda qo'yilgan fayl, taqdim (yuborilgan va kelgan), ro'yxat, havola ─────
const disk = async (u, k, yon, x) => { const roy = await chaqir('t2_hm_taqdim_royxat_v1', u, k, yon), taf = await chaqir('t2_hm_taqdim_tafsilot_v1', u, x.t); return [kalit(await chaqir('t2_hm_taqdim_yuklab_v1', u, x.t, x.e)), roy.ok ? roy.royxat.some((z) => Number(z.id) === x.t) : roy.code, taf.ok ? taf.fayllar.length : taf.code]; };
for (const [U, k, yon] of [[UA, A, 'yuborilgan'], [UB, B, 'kelgan']]) {
  for (const r of NOZIK) for (const t of ['f2', 'm29', 'tursiz']) assert.deepEqual(await disk(U[r], k, yon, D[t]), ['yopiq', OQIYDI.includes(r) ? false : 'RUXSAT_YOQ', 'TAQDIM_TOPILMADI'], `Disk taqdimi ${yon} ${r} ${t}: nomi ham chiqmaydi`);
  for (const r of [...VAKOLAT, 'buyurtmachi']) for (const t of ['f2', 'tursiz', 'aosr']) assert.deepEqual(await disk(U[r], k, yon, D[t]), ['ok', true, 1], `Disk taqdimi ${yon} ${r} ${t}`);
}
assert.deepEqual([await disk(UB.inspektor, B, 'kelgan', D.f2), await disk(UB.laborant, B, 'kelgan', D.f2), await disk(UB.laborant, B, 'kelgan', D.tursiz), await disk(UA.usta, A, 'yuborilgan', D.aosr)], [['ok', true, 1], ['yopiq', false, 'TAQDIM_TOPILMADI'], ['ok', true, 1], ['ok', true, 1]], 'kelgan taqdim: qaror lavozimi hammasini, hujjat yozadigan odam turi yopiq bo\'lmaganini');
assert.deepEqual(await disk(BEGONA, B, 'kelgan', D.aosr), ['yopiq', 'RUXSAT_YOQ', 'TAQDIM_TOPILMADI']);
// taqdimdan keyin Diskdan butunlay o'chirilgan fayl: surati vakolatli odamda qoladi, past lavozimga ochilmaydi
await boshla(); await db.exec(`set local session_replication_role = replica; delete from public.t2_hm_fayl where id = ${D.f2.f}`);
assert.deepEqual([(await disk(UB.pto, B, 'kelgan', D.f2))[0], (await disk(UA.pto, A, 'yuborilgan', D.f2))[0], (await disk(UB.usta, B, 'kelgan', D.f2))[0], (await disk(UA.usta, A, 'yuborilgan', D.f2))[0]], ['ok', 'ok', 'yopiq', 'yopiq']); await qaytar();
for (const r of NOZIK) {
  for (const t of ['f2', 'm29', 'tursiz']) assert.equal(kalit(await chaqir('t2_hm_yuklab_v1', UA[r], D[t].f, null)), 'yopiq', `Disk ${r} ${t}`);
  assert.equal(kalit(await chaqir('t2_hm_yuklab_v1', UA[r], D.aosr.f, null)), OQIYDI.includes(r) ? 'ok' : 'yopiq', 'Disk AOSR ' + r);
  const q = await chaqir('t2_hm_qidir_v1', UA[r], A, 'oktabr', null); assert.ok(!JSON.stringify(q).includes('oktabr.xlsx'), 'qidiruv ' + r);
  assert.equal((await chaqir('t2_hm_ulash_v1', UA[r], 'bering', 'fayl', D.tursiz.f, 'havola', null, null, 'korish', null, null, null)).ok, false, 'ochiq havola ' + r);
  for (const [f, ...a] of [['t2_hm_bosh_ol_v1', UA[r], A, 'savat'], ['t2_hm_tozala_ol_v1', UA[r], D.tursiz.f, 1], ['t2_hm_versiyalar_v1', UA[r], D.tursiz.f]]) assert.equal((await chaqir(f, ...a)).ok, false, `${f} ${r}`);
}
for (const r of VAKOLAT) assert.equal(kalit(await chaqir('t2_hm_yuklab_v1', UA[r], D.tursiz.f, null)), 'ok', 'qo\'lda qo\'yilgan fayl ' + r);
ok('Disk: qo\'lda qo\'yilgan fayl, yuborilgan va kelgan taqdim, qidiruv, ochiq havola - to\'qqiz past lavozimga yopiq, ro\'yxatda nomi ham yo\'q');

// Qo'lda qo'yilgan fayl: egasiga va ulashilgan odamga ochiq
await boshla(); await db.exec('set local session_replication_role = replica'); const oz = await diskka(null, 'ustaniki.jpg', UA.usta); await db.exec('set local session_replication_role = origin');
const koradi = async (r) => ((await chaqir('t2_hm_royxat_v1', UA[r], A, null, false)).fayllar ?? []).map((x) => x.nom).filter((x) => ['ustaniki.jpg', 'qolda.xlsx'].includes(x)).sort();
assert.deepEqual([kalit(await chaqir('t2_hm_yuklab_v1', UA.usta, oz.f, null)), kalit(await chaqir('t2_hm_yuklab_v1', UA.brigadir, oz.f, null)), kalit(await chaqir('t2_hm_yuklab_v1', UA.prorab, oz.f, null))], ['ok', 'yopiq', 'ok']);
assert.deepEqual([await koradi('usta'), await koradi('brigadir'), await koradi('pto')], [['ustaniki.jpg'], [], ['qolda.xlsx', 'ustaniki.jpg']]);
assert.equal((await chaqir('t2_hm_ulash_v1', EGA, 'bering', 'fayl', D.tursiz.f, 'foydalanuvchi', UA.usta, null, 'korish', null, null, null)).ok, true);
assert.deepEqual([await koradi('usta'), kalit(await chaqir('t2_hm_yuklab_v1', UA.usta, D.tursiz.f, null))], [['qolda.xlsx', 'ustaniki.jpg'], 'ok'], 'nomma-nom ulashilgan fayl ochiladi'); await qaytar();
// 2000 ta qo'lda qo'yilgan fayl: ro'yxat sekinlashmaydi
await boshla(); await db.exec(`set local session_replication_role = replica; insert into public.t2_hm_fayl(kompaniya_id, nom, yaratdi_id) select ${A}, 'ko''p ' || x, ${EGA} from generate_series(1, 2000) x`);
const t0 = performance.now(); await chaqir('t2_hm_royxat_v1', UA.usta, A, null, false); const ms = Math.round(performance.now() - t0); await qaytar(); assert.ok(ms < 4000, 'ro\'yxat sekin: ' + ms);
ok(`qo'lda qo'yilgan fayl egasiga va ulashilgan odamga ochiq; 2000 faylli papka ${ms} ms`);

// ───── 5. QR nusxa (t2_nashr_nusxa_v1) ─────
const nusxa = async (kim, hujjatId) => { const token = randomUUID().replaceAll('-', '').slice(0, 22); await db.query(`insert into t2_nashr(token, kompaniya_id, obyekt_id, turi, mazmun_xesh, chiqargan_id) values ($1,$2,$3,'aosr',$4,$5)`, [token, A, O, sha(++sn + 50000), kim]); return chaqir('t2_nashr_nusxa_v1', kim, token, hujjatId); };
await boshla();
for (const r of NOZIK) { assert.equal((await nusxa(UA[r], H.f2.kanon)).code, 'RUXSAT_YOQ', 'QR ga bosh hujjatini bog\'lash ' + r); assert.deepEqual(await hujjatOl(UA[r], H.f2.kanon), []); }
await db.exec('set local session_replication_role = replica'); const ustaniki = await hujjat('aosr', 'ustaniki.xlsx', UA.usta); await db.exec('set local session_replication_role = origin');
assert.deepEqual([(await nusxa(UA.usta, ustaniki)).ok, (await nusxa(UA.pto, H.f2.kanon)).ok, (await nusxa(UA.laborant, H.f2.kanon)).code, (await nusxa(BEGONA, H.f2.kanon)).code], [true, true, 'RUXSAT_YOQ', 'RUXSAT_YOQ']); await qaytar();
ok('QR nusxa: past lavozim faqat o\'zi yuklagan faylni biriktiradi, PTO avvalgidek');

// ───── 6. Teshik haqiqatan shu yerda edi: qaytarilsa yana ochiladi ─────
await db.exec(fayl(M2, '.rollback.sql')); await db.exec(fayl(M, '.rollback.sql'));
assert.deepEqual((await tekshiruvsiz()).sort(), ['t2_chizma_fayl_ol_v1', 't2_foto_dalil_hujjat_ol_v1', 't2_hm_taqdim_yuklab_v1', 't2_hujjat_aylanish_hujjat_ol_v1', 't2_nashr_hujjat_ol_v1', 't2_tomon_hujjat_ol_v1'], 'qo\'riqchi tekshiruvsiz yo\'lni ko\'rsatadi');
const eski = await past(); assert.deepEqual(Object.keys(eski).sort(), Object.keys(YOLLAR).filter((x) => x !== 'hujjat-ol: o\'z kompaniyasi' && !x.startsWith('foto')).sort(), 'eski holatda har zaxira yo\'l ochiq edi');
for (const v of Object.values(eski)) assert.equal(v.filter((x) => x.endsWith(':f2')).length, 9);
assert.deepEqual(await hujjatOl(UB.ishchi, H.foto_dalil.foto), ['t2_foto_dalil_hujjat_ol_v1']);
assert.equal((await disk(UA.ishchi, A, 'yuborilgan', D.f2))[0], 'ok', 'ishchi buyurtmachiga ketgan F-2 ni olardi');
await db.exec(fayl(M, '.sql')); await db.exec(fayl(M, '.acceptance.sql')); await db.exec(fayl(M2, '.sql')); await db.exec(fayl(M2, '.acceptance.sql'));
assert.deepEqual([await tekshiruvsiz(), await past()], [[], {}]);
ok(`qaytarilganda ${Object.keys(eski).length} yo'l to'qqiz lavozimga yana ochiladi, qayta qo'llanganda yopiladi`);
console.log(`OK fayl-yollari: ${n} guruh`);
