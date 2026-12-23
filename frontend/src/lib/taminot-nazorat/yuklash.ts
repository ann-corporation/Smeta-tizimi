/**
 * Ta'minot nazorati o'qishlari - o'quvchi (`oqi`) tashqaridan beriladi: sahifada /api/sb, yordamchida server o'qishi.
 * So'rov filtrlari va hisobga kiradigan qatorlar bitta joyda, shuning uchun sahifa va yordamchi raqami bir xil.
 */
import { haqiqiyHarakatlar, type HarakatQator } from '../ombor-moslash/hisobot';
import type { Kirim } from './hisob';
import { kuzatuvlarga, type Kuzatuv, type XomKuzatuv } from './kuzatuv';
import type { YopishQator } from './solishtirma';
import { materialmi } from './materialmi';
import type { SbJavob, SbSoro } from '../../api/supabase';
import { t2ToliqOqi } from '../../api/t2-toliq-oqish';

export type Oqi = <T>(s: SbSoro) => Promise<SbJavob<T>>;
export type Natija<T> = { ok: true; d: T } | { ok: false; xato: string; code?: string };
export const NOTOGRI = 'Server javobi noto‘g‘ri. Qayta urinib ko‘ring.';
export const xato = (r: SbJavob<unknown>): { ok: false; xato: string; code?: string } => ({ ok: false, xato: r.error || NOTOGRI, code: r.code });
export const PRIXOD = (k: number) => `kompaniya_id=eq.${k}&holat=eq.faol&operatsiya=eq.prixod`;
export const STORNO = (k: number) => `kompaniya_id=eq.${k}&manba=in.(c11_warehouse_storno_v1,ombor_tuzat_storno_v1)`;
export const KUZ = (k: number) => `kompaniya_id=eq.${k}&holat=eq.faol&manba_tur=in.(prixod,faktura)`;

export const son = (v: unknown): number | null => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN; return Number.isFinite(n) ? n : null; };
export const narxOl = (v: unknown): number | null => { const n = son(v); return n != null && n > 0 ? n : null; };
type Xom = HarakatQator & { obyekt_id?: number | null; c11_sf_tasdiq?: string | null };

/** Haqiqiy tashqi kirimlar: storno qilinganlar va ombordan obyektga ichki berish (c11_berdim_obyekt_v1) chiqariladi. */
export function kirimlarga(xom: readonly Xom[]): Kirim[] {
  return (haqiqiyHarakatlar(xom).haqiqiy as Xom[]).filter((q) => q.operatsiya === 'prixod' && q.manba !== 'c11_berdim_obyekt_v1' && !!q.sana).map((q) => ({
    id: Number(q.id), sana: String(q.sana).slice(0, 10), nomi: (q.nomi ?? '').trim(), birligi: (q.birligi ?? '').trim(), miqdor: son(q.obyomi),
    narx: null, taminotchi: q.postavshik?.trim() || null, obyektId: q.obyekt_id ?? q.c11_hedef_obyekt_id ?? null, hujjat: q.c11_sf_tasdiq?.trim() || null,
  }));
}

export async function kirimlarOqi(oqi: Oqi, k: number): Promise<Natija<Kirim[]>> {
  const ustunlar = 'id,sana,operatsiya,nomi,birligi,obyomi,postavshik,manba,obyekt_id,c11_hedef_obyekt_id,c11_storno_of_id,c11_juft_id,c11_sf_tasdiq';
  const p = await t2ToliqOqi<Xom>(oqi, { jadval: 't2_sklad_harakat', filtr: PRIXOD(k), ustunlar }, 'id');
  if (!p.ok) return xato(p);
  const s = await t2ToliqOqi<Xom>(oqi, { jadval: 't2_sklad_harakat', filtr: STORNO(k), ustunlar }, 'id');
  return s.ok ? { ok: true, d: kirimlarga([...p.qatorlar!, ...s.qatorlar!]) } : xato(s);
}

export const stornoIdlar = (xs: readonly { c11_storno_of_id: number | null }[]): Set<number> => new Set(xs.flatMap((x) => (x.c11_storno_of_id ? [Number(x.c11_storno_of_id)] : [])));
/** Narx kuzatuvlari (storno qilingan kirimniki tashlanadi). */
export async function kuzatuvQatorlari(oqi: Oqi, k: number, storno: ReadonlySet<number>): Promise<Natija<Kuzatuv[]>> {
  const r = await t2ToliqOqi<XomKuzatuv>(oqi, { jadval: 't2_narx_kuzatuv', filtr: KUZ(k), ustunlar: 'id,manba_tur,manba_id,narx,nds_holati,ishonch,sana,nom_key,birlik_key,manba_snapshot' }, 'id');
  return r.ok ? { ok: true, d: kuzatuvlarga(r.qatorlar!, storno) } : xato(r);
}

/* ───── Tasdiqlangan F-2 lar ───── */
const oyOxiri = (s: string | null) => (s && /^\d{4}-\d{2}/.test(s) ? `${s.slice(0, 7)}-31` : null);
/** Tasdiqlangan F-2 larning material qatorlari (aktdagi hajm va narx bilan). Faqat o'qish. */
export async function yopilganQatorlarOqi(oqi: Oqi, k: number): Promise<Natija<YopishQator[]>> {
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
