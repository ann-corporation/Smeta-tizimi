/** Planyorka (obyekt yig'ilishi) bayoni klienti. Shlyuz: /api/tomon. Qaror holati va amallari - mavjud topshiriq (t2-topshiriq.ts). Ruxsat bazada. */
import { yangiOperationId } from './supabase';
import { tomonOqi, tomonYoz, type TomonJavob } from './t2-tomon';
import type { TopshiriqHolat } from './t2-topshiriq';

export type PlanyorkaQisqa = {
  id: number; raqam: number | null; sana: string; joy: string | null; holat: 'qoralama' | 'yakunlandi'; obyekt_id: number; obyekt_nom: string;
  egasi_id: number; egasi_nom: string; egasimi: boolean; jami: number; ochiq: number; kechikkan: number; rad: number;
};
export type PlanyorkaBand = {
  id: number; tartib: number; matn: string; ijrochi_kompaniya_id: number | null; ijrochi_nom: string | null; ijrochi_foydalanuvchi_id: number | null; ijrochi_ism: string | null;
  muddat: string | null; topshiriq_id: number | null; holat: TopshiriqHolat | null; topshiriq_versiya: number | null; yonalish: 'menga' | 'mendan' | 'ichki' | null; izoh: string | null; kechikkan: boolean;
};
export type PlanyorkaTomon = { kompaniya_id: number; nom: string; rol: string | null; vakillar: string | null };
export type PlanyorkaTafsilot = {
  bayon: { id: number; raqam: number | null; sana: string; joy: string | null; izoh: string | null; holat: 'qoralama' | 'yakunlandi'; versiya: number; obyekt_id: number; obyekt_nom: string;
    egasi_id: number; egasi_nom: string; egasimi: boolean; yakunlandi: string | null };
  tomonlar: PlanyorkaTomon[]; bandlar: PlanyorkaBand[]; oldingi: Array<PlanyorkaBand & { raqam: number; sana: string }>;
};
export type TanlovTomon = { kompaniya_id: number; nom: string; rol: string; topshiriq_mumkin: boolean };
export type PlanyorkaQoralama = {
  id: number | null; versiya: number | null; obyektId: number; sana: string; joy: string; izoh: string; operationId: string;
  tomonlar: Array<{ kompaniya_id: number; vakillar: string }>;
  bandlar: Array<{ matn: string; ijrochi_kompaniya_id: number | null; ijrochi_foydalanuvchi_id: number | null; muddat: string }>;
};

export const planyorkalarOl = (k: number, p: { obyektId?: number | null; keyinId?: number | null } = {}) =>
  tomonOqi<{ qatorlar: PlanyorkaQisqa[]; keyingi_id: number | null; yoza_oladi: boolean }>('planyorkalar', k, { obyekt_id: p.obyektId, keyin_id: p.keyinId });
export const planyorkaOl = (k: number, id: number) => tomonOqi<PlanyorkaTafsilot>('planyorka', k, { id });
export const planyorkaTanlovOl = (k: number, obyektId: number) => tomonOqi<{ tomonlar: TanlovTomon[] }>('planyorka_tanlov', k, { obyekt_id: obyektId });
export const planyorkaSaqla = (k: number, q: PlanyorkaQoralama) => tomonYoz<{ id: number; versiya: number }>('planyorka_saqla', k, {
  id: q.id, versiya: q.versiya, obyekt_id: q.obyektId, sana: q.sana, joy: q.joy, izoh: q.izoh, operation_id: q.operationId, tomonlar: q.tomonlar, bandlar: q.bandlar });
export const planyorkaYakunla = (k: number, id: number, versiya: number) => tomonYoz<{ raqam: number; topshiriq_soni: number }>('planyorka_yakunla', k, { id, versiya });
export const planyorkaBekor = (k: number, id: number, versiya: number) => tomonYoz('planyorka_bekor', k, { id, versiya });
export const yangiQoralama = (obyektId: number, sana: string): PlanyorkaQoralama =>
  ({ id: null, versiya: null, obyektId, sana, joy: '', izoh: '', operationId: yangiOperationId(), tomonlar: [], bandlar: [{ matn: '', ijrochi_kompaniya_id: null, ijrochi_foydalanuvchi_id: null, muddat: '' }] });

const XATO: Record<string, string> = {
  VERSIYA_ESKI: 'Bayon shu orada o‘zgargan, qayta oching.',
  YAKUNLANGAN: 'Yakunlangan bayon o‘zgarmaydi. O‘zgarishni keyingi bayonda yozing.',
  TOMON_BEGONA: 'Tanlangan firma bu obyektda ishtirok etmayapti yoki aloqasi to‘xtagan.',
  IJROCHI_BEGONA: '{n}-qaror: mas’ul firma qatnashchilar orasida emas yoki aloqasi to‘xtagan.',
  IJROCHI_AZO_EMAS: '{n}-qaror: tanlangan odam endi firmangizda ishlamaydi.',
  MUDDAT_KERAK: '{n}-qaror: mas’ul bor, muddat yo‘q. Muddatni kiriting.',
  MUDDAT_NOTOGRI: '{n}-qaror: muddat yig‘ilish sanasidan oldin.',
  MATN_NOTOGRI: '{n}-qaror: matn kamida 3 belgi.',
  BAND_YOQ: 'Kamida bitta qaror yoki ma’lumot yozing.',
  SANA_NOTOGRI: 'Yig‘ilish sanasini tekshiring.',
  OBYEKT_BEGONA: 'Bu obyekt firmangizniki emas yoki yopilgan.',
  DOIRA_YOQ: 'Bu obyekt sizga biriktirilmagan.',
  TOPILMADI: 'Bayon topilmadi yoki sizga yopiq.',
  FUNKSIYA_YOQ: 'Planyorka bayoni hali yoqilmagan.',
  AZO_EMAS: 'Bu bo‘lim lavozimingizga ochiq emas.',
};
/** Javob xatosi: matn kaliti va band raqami (ekran t() bilan chiqaradi). */
export function planyorkaXato(r: Extract<TomonJavob<unknown>, { ok: false }> & { band?: number }): { matn: string; n: number } {
  return { matn: (r.code && XATO[r.code]) || r.error || 'Amal bajarilmadi.', n: r.band ?? 0 };
}
