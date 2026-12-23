/**
 * Ta'minot nazorati — o'qish (faqat /api/sb, joriy ruxsat bilan) va narx paketini yozish (/api/ombor-buyruq `narx_paket`).
 * Og'ir o'qish izga (fingerprint) bog'lanadi: `nazoratIzi` 3 ta yengil so'rov (limit 1); iz o'zgarmaguncha kirimlar qayta o'qilmaydi.
 * Haqiqiy narx = coalesce(t2_ombor_narx_keyin.narx, t2_sklad_harakat.narx), ikkalasi QQS siz. 0 — «noma'lum».
 */
import { haqiqiyHarakatlar, type HarakatQator } from '../lib/ombor-moslash/hisobot';
import type { Kirim, SmetaNarxlar, SmetaNarx } from '../lib/taminot-nazorat/hisob';
import { materialKaliti } from '../lib/taminot-nazorat/hisob';
import type { KatalogNarx } from '../lib/taminot-nazorat/narx-harakati';
import { kuzatuvlarga, type Kuzatuv, type XomKuzatuv } from '../lib/taminot-nazorat/kuzatuv';
import type { ExcelNarx, HujjatYozuv, NarxYozuv, NdsTanlov } from '../lib/taminot-nazorat/narx-kiritish';
import type { YopishQator } from '../lib/taminot-nazorat/solishtirma';
import { materialmi } from '../lib/taminot-nazorat/materialmi';
import { omborKontekst, omborLugatRoyxat, type OmborLugatYozuv } from './t2-ombor';
import { sinonimXaritasi } from '../lib/taminot-nazorat/bir-c';
import { narxKatalogi } from '../lib/narx-katalog/price-remote';
import type { NarxDinamikaPaket } from '../lib/narx-dinamika/tiplar';
import { narxDinamikaOqi } from './narx-dinamika-api';
import { sbOqi, type SbJavob, type SbSoro } from './supabase';
import { t2ToliqOqi } from './t2-toliq-oqish';
import { narxManbaniYukla, sbNarxManbalarOl } from './t2-narx-dalil';

export type NazoratIzi = { iz: string; /** false — keyin qo'yilgan narxlarni ko'rishga ruxsat yo'q (narx.read). */ narxRuxsat: boolean };
export type Natija<T> = { ok: true; d: T } | { ok: false; xato: string; code?: string };
/** react-query uchun: xato javob — istisno (matni foydalanuvchiga ko'rsatiladi). */
export async function natijaOl<T>(p: Promise<Natija<T>>): Promise<T> { const r = await p; if (!r.ok) throw new Error(r.xato); return r.d; }
const NOTOGRI = 'Server javobi noto‘g‘ri. Qayta urinib ko‘ring.';
const RAD = /FORBIDDEN|DENIED/;

/** /api/sb javobi chegarada tekshiriladi: ro'yxat bo'lmasa — oddiy xato (bo'sh ro'yxat emas). */
async function oqi<T>(s: SbSoro): Promise<SbJavob<T>> {
  const r = await sbOqi<T>(s);
  return r.ok && !Array.isArray(r.qatorlar) ? { ok: false, error: NOTOGRI, code: 'SERVER_JAVOB' } : r;
}
const xato = (r: SbJavob<unknown>): { ok: false; xato: string; code?: string } => ({ ok: false, xato: r.error || NOTOGRI, code: r.code });

const PRIXOD = (k: number) => `kompaniya_id=eq.${k}&holat=eq.faol&operatsiya=eq.prixod`;
const STORNO = (k: number) => `kompaniya_id=eq.${k}&manba=in.(c11_warehouse_storno_v1,ombor_tuzat_storno_v1)`;

export async function nazoratIzi(k: number): Promise<Natija<string>> {
  const [p, s] = await Promise.all([
    oqi<{ id: number }>({ jadval: 't2_sklad_harakat', filtr: PRIXOD(k), ustunlar: 'id', tartib: 'id.desc', limit: 1 }),
    oqi<{ id: number }>({ jadval: 't2_sklad_harakat', filtr: STORNO(k), ustunlar: 'id', tartib: 'id.desc', limit: 1 }),
  ]);
  if (!p.ok) return xato(p);
  if (!s.ok) return xato(s);
  const b = (r: SbJavob<{ id: number }>) => `${r.jamiServerda ?? '?'}:${r.qatorlar?.[0]?.id ?? 0}`;
  return { ok: true, d: `${b(p)}|${b(s)}` };
}

const son = (v: unknown): number | null => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN; return Number.isFinite(n) ? n : null; };
const narxOl = (v: unknown): number | null => { const n = son(v); return n != null && n > 0 ? n : null; };
type Xom = HarakatQator & { obyekt_id?: number | null; c11_sf_tasdiq?: string | null };

/** Haqiqiy tashqi kirimlar: storno qilinganlar va ombordan obyektga ichki berish (c11_berdim_obyekt_v1) chiqariladi. */
export function kirimlarga(xom: readonly Xom[]): Kirim[] {
  return (haqiqiyHarakatlar(xom).haqiqiy as Xom[]).filter((q) => q.operatsiya === 'prixod' && q.manba !== 'c11_berdim_obyekt_v1' && !!q.sana).map((q) => ({
    id: Number(q.id), sana: String(q.sana).slice(0, 10), nomi: (q.nomi ?? '').trim(), birligi: (q.birligi ?? '').trim(), miqdor: son(q.obyomi),
    narx: null, taminotchi: q.postavshik?.trim() || null, obyektId: q.obyekt_id ?? q.c11_hedef_obyekt_id ?? null, hujjat: q.c11_sf_tasdiq?.trim() || null,
  }));
}
/** Narxsiz ro'yxat: narx alohida (narxBiriktir), shuning uchun narx yozilganda kirimlar qayta o'qilmaydi. */
export async function nazoratKirimlari(k: number): Promise<Natija<Kirim[]>> {
  const ustunlar = 'id,sana,operatsiya,nomi,birligi,obyomi,postavshik,manba,obyekt_id,c11_hedef_obyekt_id,c11_storno_of_id,c11_juft_id,c11_sf_tasdiq';
  const p = await t2ToliqOqi<Xom>(oqi, { jadval: 't2_sklad_harakat', filtr: PRIXOD(k), ustunlar }, 'id');
  if (!p.ok) return xato(p);
  const s = await t2ToliqOqi<Xom>(oqi, { jadval: 't2_sklad_harakat', filtr: STORNO(k), ustunlar }, 'id');
  return s.ok ? { ok: true, d: kirimlarga([...p.qatorlar!, ...s.qatorlar!]) } : xato(s);
}

/* ───── Narx kuzatuvlari: hamma o'quvchining yagona narx manbasi ───── */
const KUZ = (k: number) => `kompaniya_id=eq.${k}&holat=eq.faol&manba_tur=in.(prixod,faktura)`;
export type KuzatuvPaketi = { iz: string; ruxsat: boolean; qatorlar: Kuzatuv[] };
const kuzKesh = new Map<number, KuzatuvPaketi>();
/** Yengil iz (soni + oxirgi id) o'zgarmasa qatorlar qayta o'qilmaydi. Faqat xotirada: narx qurilmada qolmaydi. */
export async function narxKuzatuvlari(k: number): Promise<Natija<KuzatuvPaketi>> {
  const [n, s] = await Promise.all([
    oqi<{ id: number }>({ jadval: 't2_narx_kuzatuv', filtr: KUZ(k), ustunlar: 'id', tartib: 'id.desc', limit: 1 }),
    oqi<{ c11_storno_of_id: number | null }>({ jadval: 't2_sklad_harakat', filtr: STORNO(k), ustunlar: 'id,c11_storno_of_id', tartib: 'id.desc', limit: 5000 }),
  ]);
  if (!n.ok) return RAD.test(n.code ?? '') ? { ok: true, d: { iz: 'ruxsatsiz', ruxsat: false, qatorlar: [] } } : xato(n);
  if (!s.ok) return xato(s);
  const iz = `${n.jamiServerda ?? '?'}:${n.qatorlar![0]?.id ?? 0}|${s.jamiServerda ?? s.qatorlar!.length}`, bor = kuzKesh.get(k);
  if (bor?.iz === iz) return { ok: true, d: bor };
  const r = await t2ToliqOqi<XomKuzatuv>(oqi, { jadval: 't2_narx_kuzatuv', filtr: KUZ(k), ustunlar: 'id,manba_tur,manba_id,narx,nds_holati,ishonch,sana,nom_key,birlik_key,manba_snapshot' }, 'id');
  if (!r.ok) return xato(r);
  const d = { iz, ruxsat: true, qatorlar: kuzatuvlarga(r.qatorlar!, new Set(s.qatorlar!.flatMap((x) => (x.c11_storno_of_id ? [Number(x.c11_storno_of_id)] : [])))) };
  kuzKesh.set(k, d);
  return { ok: true, d };
}
export const kuzatuvKeshTozala = () => kuzKesh.clear();

export type ObyektPaket = { obyektId: number; paket: NarxDinamikaPaket };
/** Smeta narxlari — serverda allaqachon hisoblangan narx dinamikasi keshidan (t2_qator qayta o'qilmaydi). Keshi yo'q obyekt — smeta narxi noma'lum. */
export async function obyektPaketlari(k: number, idlar: readonly number[]): Promise<ObyektPaket[]> {
  const out: ObyektPaket[] = [];
  for (let i = 0; i < idlar.length; i += 4) {
    const r = await Promise.all(idlar.slice(i, i + 4).map((id) => narxDinamikaOqi(k, id)));
    r.forEach((x, j) => { if (x.ok && x.paket && Array.isArray(x.paket.resurslar) && Array.isArray(x.paket.nomalum_resurslar)) out.push({ obyektId: idlar[i + j], paket: x.paket }); });
  }
  return out;
}
export function smetaNarxlari(paketlar: readonly ObyektPaket[]): SmetaNarxlar {
  const m: Record<string, SmetaNarx[]> = {};
  for (const { obyektId, paket } of paketlar) for (const r of [...paket.resurslar, ...paket.nomalum_resurslar]) {
    const kalit = materialKaliti(r.nom, r.birlik);
    if (kalit && r.baza_narx > 0) (m[kalit] ??= []).push({ obyektId, narx: r.baza_narx });
  }
  return m;
}

/** Kompaniya kiritgan katalog narxlari (chorak va QQS siz deb belgilangan manbalar). Boshqa manbalar solishtirilmaydi. */
export async function katalogNarxlari(k: number): Promise<KatalogNarx[]> {
  const m = await sbNarxManbalarOl(k);
  if (!m.ok || !Array.isArray(m.qatorlar)) return [];
  const mos = new Map(m.qatorlar.filter((x) => x.tur === 'katalog' && x.nds_holati === 'nds_siz' && x.yil && x.kvartal).map((x) => [x.id, `${x.yil}-Q${x.kvartal}`]));
  if (!mos.size) return [];
  const r = await t2ToliqOqi<{ id: number; manba_id: number; nom: string; birlik: string | null; narx: unknown }>(oqi,
    { jadval: 't2_narx_manba_qator', filtr: `kompaniya_id=eq.${k}&manba_id=in.(${[...mos.keys()].slice(0, 100).join(',')})`, ustunlar: 'id,manba_id,nom,birlik,narx' }, 'id');
  return r.ok ? r.qatorlar!.flatMap((x) => { const n = narxOl(x.narx), c = mos.get(x.manba_id); return n != null && c ? [{ nomi: x.nom, birligi: x.birlik, narx: n, chorak: c }] : []; }) : [];
}

export type PaketNatija = { yozildi: number; hujjat: number; otkazildi: { harakat_id: number | null; sabab: string }[] };
export type NarxManbai = { kelib: 'keyin' | 'import'; manba_id?: number; hujjat_raqam?: string; hujjat_sana?: string };
/** Mazmundan operation_id: xuddi shu yozuv qayta yuborilsa server ikkinchi marta yozmaydi. */
async function mazmunId(x: unknown): Promise<string> {
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(x))))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
/** Haqiqiy narxning yagona yozish yo'li (t2_haqiqiy_narx_yoz_v1), 100 tadan. */
export async function narxPaketYoz(k: number, manba: NarxManbai, qatorlar: readonly (NarxYozuv | HujjatYozuv)[], jarayon?: (n: number) => void): Promise<Natija<PaketNatija> & { qisman?: number }> {
  const j: PaketNatija = { yozildi: 0, hujjat: 0, otkazildi: [] };
  for (let i = 0; i < qatorlar.length; i += 100) {
    const bolak = qatorlar.slice(i, i + 100);
    let r: Record<string, unknown> | null = null;
    try {
      const x = await fetch('/api/ombor-buyruq', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal: 'narx_paket', kompaniya_id: k, operation_id: await mazmunId([k, manba, bolak]), manba, qatorlar: bolak }) });
      r = await x.json().catch(() => null) as Record<string, unknown> | null;
    } catch { return { ok: false, xato: 'Tarmoq xatosi — qayta urinib ko‘ring.', code: 'NETWORK', qisman: j.yozildi }; }
    if (!r || r.ok !== true || typeof r.yozildi !== 'number' || !Array.isArray(r.otkazildi)) {
      const code = String(r?.code ?? 'SERVER_JAVOB');
      return { ok: false, code, qisman: j.yozildi, xato: RAD.test(code) ? 'Narx kiritishga ruxsat yo‘q.' : code === 'MIGRATSIYA_YOQ' ? 'Narx kiritish serverda hali yoqilmagan.' : NOTOGRI };
    }
    j.yozildi += r.yozildi + (Number(r.takror) || 0); j.hujjat += Number(r.hujjat) || 0; j.otkazildi.push(...r.otkazildi as PaketNatija['otkazildi']); jarayon?.(Math.min(i + 100, qatorlar.length));
  }
  return { ok: true, d: j };
}

/** 1C hisoboti asl holida narx manbasi (tur=faktura) bo'lib saqlanadi; kuzatuvlar shu manbaga ishora qiladi. Bir xil fayl — bir xil operation_id. */
export async function fakturaSaqla(k: number, nom: string, qatorlar: readonly ExcelNarx[], nds: NdsTanlov): Promise<Natija<{ id: number }>> {
  const r = await narxManbaniYukla(k, { tur: 'faktura', nom: nom.slice(0, 200), nds_holati: nds === 'bilan' ? 'nds_bilan' : nds === 'siz' ? 'nds_siz' : 'nomalum' },
    qatorlar.map((x) => ({ kod: x.kod, nom: x.nomi, birlik: x.birligi, narx: x.narx, izoh: [x.sana, x.taminotchi].filter(Boolean).join(' | ') || null })), await mazmunId([k, 'faktura', nds, qatorlar.map((x) => ({ ...x, miqdor: undefined }))]));
  return r.ok && r.id ? { ok: true, d: { id: r.id } } : { ok: false, xato: r.error || NOTOGRI };
}

export type NarxManbasi = { id: number; nom: string; nds: NdsTanlov; soni: number };
/** Saqlangan 1C / faktura manbalari (yangisi birinchi). Ruxsat yo'q bo'lsa bo'sh ro'yxat emas, xato. */
export async function narxManbalari(k: number): Promise<Natija<NarxManbasi[]>> {
  const r = await sbNarxManbalarOl(k);
  if (!r.ok || !Array.isArray(r.qatorlar)) return { ok: false, xato: r.error || NOTOGRI };
  return { ok: true, d: r.qatorlar.filter((x) => x.tur === 'faktura' && x.holat === 'faol' && x.qator_soni > 0).sort((a, b) => b.id - a.id)
    .map((x) => ({ id: x.id, nom: x.nom, soni: x.qator_soni, nds: x.nds_holati === 'nds_siz' ? 'siz' : x.nds_holati === 'nds_bilan' ? 'bilan' : 'nomalum' })) };
}
/** Manba qatorlari fayldagi shaklda. Sana faqat izohda aniq yozilgan bo'lsa olinadi; ta'minotchi faqat o'zimiz yozgan «sana | ta'minotchi» shaklidan. */
export async function manbaQatorlari(k: number, id: number): Promise<Natija<ExcelNarx[]>> {
  const r = await t2ToliqOqi<{ id: number; kod: string | null; nom: string; birlik: string | null; narx: unknown; izoh: string | null }>(oqi,
    { jadval: 't2_narx_manba_qator', filtr: `kompaniya_id=eq.${k}&manba_id=eq.${id}`, ustunlar: 'id,kod,nom,birlik,narx,izoh' }, 'id');
  if (!r.ok) return xato(r);
  return { ok: true, d: r.qatorlar!.flatMap((x): ExcelNarx[] => {
    const narx = narxOl(x.narx), s = /\b(20\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))\b/.exec(x.izoh ?? '')?.[1] ?? null, t = /^20\d\d-\d\d-\d\d \| (.+)$/.exec(x.izoh ?? '')?.[1] ?? null;
    return narx != null && x.nom && x.birlik ? [{ qator: x.id, kod: x.kod, nomi: x.nom, birligi: x.birlik, sana: s, taminotchi: t, narx, hujjat: null }] : [];
  }) };
}

/** Platforma katalogidan (R2, bir marta yuklanadi) aniq nom + birlik bo'yicha, faqat QQS siz va choragi ma'lum narxlar. */
export async function platformaKatalog(xs: readonly { nomi: string; birligi: string | null }[]): Promise<KatalogNarx[]> {
  const c = await narxKatalogi();
  return xs.flatMap((x) => c.aniqMoslik(x.nomi, x.birligi).flatMap((q): KatalogNarx[] => {
    const n = narxOl(q.narx);
    return n != null && q.nds_holati === 'nds_siz' && q.yil && q.kvartal ? [{ nomi: x.nomi, birligi: x.birligi, narx: n, chorak: `${q.yil}-Q${q.kvartal}` }] : [];
  }));
}

/* ───── Tasdiqlangan F-2 lar ───── */
const oyOxiri = (s: string | null) => (s && /^\d{4}-\d{2}/.test(s) ? `${s.slice(0, 7)}-31` : null);
export async function f2Izi(k: number): Promise<Natija<string>> {
  const r = await oqi<{ id: number }>({ jadval: 't2_akt', filtr: `kompaniya_id=eq.${k}&tur=eq.f2&holat=eq.tasdiqlangan`, ustunlar: 'id', tartib: 'id.desc', limit: 1 });
  return r.ok ? { ok: true, d: `${r.jamiServerda ?? '?'}:${r.qatorlar![0]?.id ?? 0}` } : xato(r);
}
/** Tasdiqlangan F-2 larning material qatorlari (aktdagi hajm va narx bilan). Faqat o'qish. */
export async function yopilganQatorlar(k: number): Promise<Natija<YopishQator[]>> {
  const a = await t2ToliqOqi<{ id: number; obyekt_id: number; raqam: string | null; oy: string | null; sana: string | null }>(oqi, { jadval: 't2_akt', filtr: `kompaniya_id=eq.${k}&tur=eq.f2&holat=eq.tasdiqlangan`, ustunlar: 'id,obyekt_id,raqam,oy,sana' }, 'id');
  if (!a.ok) return xato(a);
  const akt = new Map(a.qatorlar!.map((x) => [x.id, x])), idlar = [...akt.keys()];
  type Q = { id: number; akt_id: number; qator_id: number | null; hajm: unknown; certified_quantity: unknown; narx: unknown; certified_unit_price: unknown };
  const q: Q[] = [];
  for (let i = 0; i < idlar.length; i += 100) {
    const r = await t2ToliqOqi<Q>(oqi, { jadval: 't2_akt_qator', filtr: `kompaniya_id=eq.${k}&akt_id=in.(${idlar.slice(i, i + 100).join(',')})`, ustunlar: 'id,akt_id,qator_id,hajm,certified_quantity,narx,certified_unit_price' }, 'id');
    if (!r.ok) return xato(r);
    q.push(...r.qatorlar!);
  }
  // Tasdiqlangan akt eski smeta versiyasiga bog'langan bo'lishi mumkin: qator nomi versiyadan qat'i nazar id bo'yicha olinadi.
  const nom = new Map<number, { nom: string | null; birlik: string | null }>(), qid = [...new Set(q.flatMap((x) => (x.qator_id ? [x.qator_id] : [])))];
  for (let i = 0; i < qid.length; i += 300) {
    const r = await oqi<{ id: number; tur: string; kat: string | null; nom: string | null; birlik: string | null }>({ jadval: 't2_qator', filtr: `kompaniya_id=eq.${k}&id=in.(${qid.slice(i, i + 300).join(',')})&tur=in.(rs,mat,ob)`, ustunlar: 'id,tur,kat,nom,birlik', limit: 300 });
    if (!r.ok) return xato(r);
    for (const x of r.qatorlar!) if (materialmi(x)) nom.set(x.id, x);
  }
  return { ok: true, d: q.flatMap((x): YopishQator[] => {
    const n = nom.get(x.qator_id ?? 0), t = akt.get(x.akt_id), gacha = oyOxiri(t?.oy ?? null) ?? oyOxiri(t?.sana ?? null), hajm = son(x.certified_quantity) ?? son(x.hajm);
    return n?.nom && t && gacha && hajm ? [{ ref: x.qator_id!, nomi: n.nom, birligi: n.birlik, hajm, narx: narxOl(x.certified_unit_price) ?? narxOl(x.narx), gacha, obyektId: t.obyekt_id, akt: t.raqam ?? String(t.id) }] : [];
  }) };
}
/** Material yoki uskuna (ish haqi va mashina emas). */
export { materialmi };

export type OmborHuquqi = { yozaOladi: boolean; lugat: OmborLugatYozuv[] };
/** Yozish huquqi (serverdan) va kompaniyaning tasdiqlangan nom juftlari. Aniqlab bo'lmasa forma ochiq qoladi — server o'zi rad etadi. */
export async function omborHuquqi(k: number): Promise<OmborHuquqi> {
  const r = await omborKontekst(), xs = r.ok && Array.isArray(r.omborlar) ? r.omborlar.filter((o) => o.kompaniya_id === k) : [], y = xs.find((o) => o.yozish), s = y ?? xs[0];
  const l = s ? await omborLugatRoyxat(k, s.id, 'material') : null;
  return { yozaOladi: !xs.length || !!y, lugat: l?.ok && Array.isArray(l.qatorlar) ? l.qatorlar : [] };
}
/** Boshqacha yozilgan nom -> kirimdagi material kaliti (tasdiqlangan juftlar). */
export const materialKalitOl = async (k: number) => sinonimXaritasi((await omborHuquqi(k)).lugat);

/* ───── Tasdiqlangan nom juftlari (kirimdagi nom -> 1C dagi nom), kompaniya bo'yicha ───── */
export type NomJuft = { kirim_nom: string; kirim_birlik: string; manba_nom: string; manba_birlik: string };
async function juftSorov(tana: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  try {
    const x = await fetch('/api/ombor-buyruq', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tana) });
    return await x.json() as Record<string, unknown> | null;
  } catch { return null; }
}
const juftXato = (r: Record<string, unknown> | null): { ok: false; xato: string; code: string } => {
  const code = String(r?.code ?? 'SERVER_JAVOB');
  return { ok: false, code, xato: code === 'MIGRATSIYA_YOQ' ? 'Nom juftlarini saqlash serverda hali yoqilmagan.' : RAD.test(code) ? 'Narx kiritishga ruxsat yo‘q.' : NOTOGRI };
};
export async function narxJuftlari(k: number): Promise<Natija<NomJuft[]>> {
  const r = await juftSorov({ amal: 'narx_juft_royxat', kompaniya_id: k });
  return r?.ok === true && Array.isArray(r.juftlar) ? { ok: true, d: r.juftlar as NomJuft[] } : juftXato(r);
}
/** 500 tadan. Qayta yuborish xavfsiz: bir kirim nomiga bitta juft (oxirgi tasdiq qoladi). */
export async function narxJuftYoz(k: number, juftlar: readonly NomJuft[]): Promise<Natija<number>> {
  let n = 0;
  for (let i = 0; i < juftlar.length; i += 500) {
    const bolak = juftlar.slice(i, i + 500);
    const r = await juftSorov({ amal: 'narx_juft_yoz', kompaniya_id: k, operation_id: await mazmunId([k, 'juft', bolak]), juftlar: bolak });
    if (r?.ok !== true || typeof r.yozildi !== 'number') return juftXato(r);
    n += r.yozildi;
  }
  return { ok: true, d: n };
}
