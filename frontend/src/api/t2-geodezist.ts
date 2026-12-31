/**
 * t2-geodezist.ts — syomkadan hajm va cho'kish kuzatuvi (20270304120000, 20270304120100). O'qish /api/sb, yozish /api/sb-yoz (functions/_shared/sifat-yuk.ts).
 * Fakt bu yerdan YOZILMAYDI: `hajmHolat('taklif')` hajmni prorabning «Tasdiqlash kutilmoqda» ro'yxatiga qo'yadi.
 */
import { yangiOperationId } from './supabase';
import { SIFAT_XATO, SIFAT_YOQ_SABAB, sbOqish, sifatYoz, type SifatYozNatija } from './t2-sifat';
import { chokishOqi, type Chokish } from '../lib/quruvchi/geodezist-chokish';
import { hajmRoyxatOqi, kiritmaOqi, kiritmaYuki, obyektmi, type HajmIsh, type HajmYozuv, type HajmUsul, type Kiritma, type Olchov, type Sirt } from '../lib/quruvchi/geodezist-hajm';

export type GeoOqish<T> = { ok: true; data: T; xom: unknown } | { ok: false; code: string | null; xato: string };
const SHAKL = 'Server javobi kutilgan shaklda emas';
async function oqi<T>(soro: string, kid: number, oid: number, f: (j: unknown) => T | null, qoshimcha?: Record<string, unknown>): Promise<GeoOqish<T>> {
  const r = await sbOqish(soro, kid, oid, qoshimcha);
  if (!r.ok) { const code = r.code ?? null; return { ok: false, code, xato: r.yoq ? SIFAT_YOQ_SABAB : code === 'NETWORK' ? 'Internet yo‘q yoki server javob bermadi' : (code && SIFAT_XATO[code]) || r.sabab }; }
  const code = obyektmi(r.natija) && r.natija.ok !== true && typeof r.natija.code === 'string' ? r.natija.code : null; const d = f(r.natija);
  return d ? { ok: true, data: d, xom: r.natija } : { ok: false, code, xato: (code && SIFAT_XATO[code]) || SHAKL };
}
export type HajmRoyxat = { yozuvlar: HajmYozuv[]; ishlar: HajmIsh[] };
export const hajmlarOl = (kid: number, oid: number): Promise<GeoOqish<HajmRoyxat>> => oqi('aosr_ijro_geodezist_hajm_v1', kid, oid, hajmRoyxatOqi);
export const chokishOl = (kid: number, oid: number): Promise<GeoOqish<Chokish>> => oqi('aosr_ijro_geodezist_chokish_v1', kid, oid, chokishOqi);
export const hajmKiritmaOl = (kid: number, oid: number, y: { id: number; usul: HajmUsul }): Promise<GeoOqish<Kiritma>> =>
  oqi('aosr_ijro_geodezist_hajm_v1', kid, oid, (j) => (obyektmi(j) && j.ok === true ? kiritmaOqi(y.usul, j.kiritma) : null), { yozuv_id: y.id });

export type AsbobYuki = { asbob_nom: string; asbob_raqam?: string; asbob_tekshiruv_sana: string; asbob_amal_gacha: string; bajardi_fio: string };
export type HajmYuki = AsbobYuki & { raqam: string; sana: string; oldingi_sana?: string; joy: string; sirt_1: Sirt; sirt_2: Sirt; izoh?: string; kiritma: Kiritma };
type Joy = { kompaniyaId: number; obyektId: number; documentId?: number | null; operationId?: string };
export const hajmYoz = (p: Joy & { forma: HajmYuki }): Promise<SifatYozNatija> => sifatYoz({ amal: 'aosr_ijro_hajm_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, document_id: p.documentId ?? null,
  malumot: { ...p.forma, usul: p.forma.kiritma.usul, kiritma: kiritmaYuki(p.forma.kiritma) }, operation_id: p.operationId ?? yangiOperationId() });
export type BogYuki = { qator_id: number; olchov: Olchov; qism?: string; zichlik?: string; zichlik_manba?: string };
export const hajmHolat = (p: { kompaniyaId: number; hajmId: number } & ({ amal: 'bogla' | 'taklif'; malumot: BogYuki } | { amal: 'bekor'; malumot: { sabab: string } })): Promise<SifatYozNatija> =>
  sifatYoz({ amal: 'aosr_ijro_hajm_holat_v1', kompaniya_id: p.kompaniyaId, hajm_id: p.hajmId, hajm_amal: p.amal, malumot: p.malumot, operation_id: yangiOperationId() });

export type SiklYuki = AsbobYuki & { sana: string; reper: string; yuklama?: string; izoh?: string; olchovlar: { marka_id: number; h: string; izoh?: string }[] };
export type MarkaYuki = { id?: number; nom: string; joy?: string; chegara_mm?: string; chegara_manba?: string };
export type ChokishYuki = { amal: 'olchov'; malumot: SiklYuki } | { amal: 'markalar'; malumot: { markalar: MarkaYuki[] } } | { amal: 'marka_holat'; malumot: { marka_id: number; holat: 'yoqolgan' | 'bekor'; sana?: string; sabab: string } }
  | { amal: 'bekor'; malumot: { yozuv_id: number; sabab: string } };
export const chokishYoz = (p: Joy & { forma: ChokishYuki }): Promise<SifatYozNatija> => sifatYoz({ amal: 'aosr_ijro_chokish_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, document_id: p.documentId ?? null,
  chokish_amal: p.forma.amal, malumot: p.forma.malumot, operation_id: p.operationId ?? yangiOperationId() });
