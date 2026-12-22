/**
 * api/t2-texnika-hujjat.ts — texnika/transport hujjatlari uchun reyslarni o'qish (FAQAT o'qish, FAQAT miqdor ustunlari).
 * Narx/xarajat ustunlari (yoqilgi_narx_fakt, yol_haqi, narx_qqs_siz, tannarx ...) so'ralmaydi — hujjatda pul yo'q.
 * Manba — transport moduli (t2_tr_*), ya'ni reys yozilgan reyestr; t2_yb_* va t2_texnika_* ga tegilmaydi.
 * Har javob chegarada tekshiriladi: ro'yxat massiv bo'lmasa yoki server «to'liq emas» desa — oddiy xato (qisman ma'lumot ustida hisob yo'q).
 */
import { sbOqi, type SbJavob } from './supabase';
import type { BekatQator, HaydovchiQator, MashinaQator, ReysQator } from '../lib/texnika-hujjat/hisob';

export type TexnikaMalumot = { mashinalar: MashinaQator[]; haydovchilar: HaydovchiQator[]; reyslar: ReysQator[]; bekatlar: BekatQator[] };
export type TexnikaNatija = ({ ok: true } & TexnikaMalumot) | { ok: false; error: string };

const son = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const butun = (v: unknown): number | null => { const n = son(v); return n != null && Number.isInteger(n) ? n : null; };

/** Javobni tekshiradi: massiv bo'lmasa yoki to'liq bo'lmasa — xato matni, aks holda null. */
function javobXatosi(r: SbJavob<Record<string, unknown>> | null | undefined, nom: string): string | null {
  if (!r || r.ok !== true) return (r && typeof r.error === 'string' && r.error) || `${nom}: ma’lumotni o‘qib bo‘lmadi.`;
  if (!Array.isArray(r.qatorlar)) return `${nom}: server javobi noto‘g‘ri (ro‘yxat kelmadi).`;
  if (r.toliq === false) return `${nom}: ma’lumot to‘liq o‘qilmadi — davrni qisqartiring.`;
  return null;
}

const MASHINA_USTUN = 'id,nomi,davlat_raqami,turi,yoqilgi_turi,norma_100km,norma_motosoat,haydovchi_id';
const HAYDOVCHI_USTUN = 'id,ism,telefon';
const REYS_USTUN = 'id,raqam,holat,sana,mashina_id,haydovchi_id,km_boshi,km_oxiri,fakt_km,moto_boshi,moto_oxiri,ish_soat,boshlandi,tugadi,kutish_daqiqa,yoqilgi_sarfi_l,yoqilgi_quyildi_l,norma_koef,izoh';
const BEKAT_USTUN = 'reys_id,tartib,turi,nom,obyekt_id';

export const normMashina = (x: Record<string, unknown>): MashinaQator | null => {
  const id = butun(x.id); const nomi = matn(x.nomi);
  return id == null || nomi == null ? null : { id, nomi, davlat_raqami: matn(x.davlat_raqami), turi: matn(x.turi), yoqilgi_turi: matn(x.yoqilgi_turi), norma_100km: son(x.norma_100km), norma_motosoat: son(x.norma_motosoat), haydovchi_id: butun(x.haydovchi_id) };
};
export const normHaydovchi = (x: Record<string, unknown>): HaydovchiQator | null => {
  const id = butun(x.id); const ism = matn(x.ism);
  return id == null || ism == null ? null : { id, ism, telefon: matn(x.telefon) };
};
export const normReys = (x: Record<string, unknown>): ReysQator | null => {
  const id = butun(x.id); const mashina = butun(x.mashina_id); const sana = matn(x.sana);
  if (id == null || mashina == null || sana == null) return null;
  return {
    id, raqam: matn(x.raqam), holat: matn(x.holat) ?? '', sana: sana.slice(0, 10), mashina_id: mashina, haydovchi_id: butun(x.haydovchi_id),
    km_boshi: son(x.km_boshi), km_oxiri: son(x.km_oxiri), fakt_km: son(x.fakt_km), moto_boshi: son(x.moto_boshi), moto_oxiri: son(x.moto_oxiri), ish_soat: son(x.ish_soat),
    boshlandi: matn(x.boshlandi), tugadi: matn(x.tugadi), kutish_daqiqa: son(x.kutish_daqiqa), yoqilgi_sarfi_l: son(x.yoqilgi_sarfi_l), yoqilgi_quyildi_l: son(x.yoqilgi_quyildi_l),
    norma_koef: son(x.norma_koef), izoh: matn(x.izoh),
  };
};
export const normBekat = (x: Record<string, unknown>): BekatQator | null => {
  const reys = butun(x.reys_id); const tartib = butun(x.tartib);
  return reys == null || tartib == null ? null : { reys_id: reys, tartib, turi: matn(x.turi), nom: matn(x.nom), obyekt_id: butun(x.obyekt_id) };
};
const toza = <T,>(q: unknown[], f: (x: Record<string, unknown>) => T | null): T[] =>
  q.map((x) => (x && typeof x === 'object' ? f(x as Record<string, unknown>) : null)).filter((x): x is T => x != null);

const SANA = /^\d{4}-\d{2}-\d{2}$/;

/** Davr (dan..gacha, ikkalasi ham kiritilgan) bo'yicha mashinalar, haydovchilar, reyslar va ularning bekatlari. */
export async function texnikaMalumotOl(kompaniyaId: number, dan: string, gacha: string): Promise<TexnikaNatija> {
  if (!SANA.test(dan) || !SANA.test(gacha) || dan > gacha) return { ok: false, error: 'Davr noto‘g‘ri: boshlanish sanasi tugash sanasidan keyin bo‘lmasligi kerak.' };
  const k = `kompaniya_id=eq.${kompaniyaId}`;
  const [m, h, r] = await Promise.all([
    sbOqi({ jadval: 't2_tr_mashina', filtr: k, ustunlar: MASHINA_USTUN, tartib: 'id.asc', limit: 5000 }),
    sbOqi({ jadval: 't2_tr_haydovchi', filtr: k, ustunlar: HAYDOVCHI_USTUN, tartib: 'id.asc', limit: 5000 }),
    sbOqi({ jadval: 't2_tr_reys', filtr: `${k}&sana=gte.${dan}&sana=lte.${gacha}`, ustunlar: REYS_USTUN, tartib: 'sana.asc,id.asc', limit: 20000 }),
  ]);
  const xato = javobXatosi(m, 'Mashinalar') ?? javobXatosi(h, 'Haydovchilar') ?? javobXatosi(r, 'Reyslar');
  if (xato) return { ok: false, error: xato };
  const reyslar = toza(r.qatorlar as unknown[], normReys);
  const bekatlar: BekatQator[] = [];
  const idlar = reyslar.map((x) => x.id);
  for (let i = 0; i < idlar.length; i += 200) {
    const b = await sbOqi({ jadval: 't2_tr_bekat', filtr: `${k}&reys_id=in.(${idlar.slice(i, i + 200).join(',')})`, ustunlar: BEKAT_USTUN, tartib: 'reys_id.asc,tartib.asc', limit: 20000 });
    const bx = javobXatosi(b, 'Bekatlar');
    if (bx) return { ok: false, error: bx };
    bekatlar.push(...toza(b.qatorlar as unknown[], normBekat));
  }
  return { ok: true, mashinalar: toza(m.qatorlar as unknown[], normMashina), haydovchilar: toza(h.qatorlar as unknown[], normHaydovchi), reyslar, bekatlar };
}
