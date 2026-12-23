/**
 * t2-kompaniya-taklif.ts — tashqi kompaniyani taklif havolasi bilan qo'shish klienti. Shlyuz: /api/kompaniya-taklif.
 * Hamma ruxsat serverda (a'zolik, rol, INN, tenant); bu fayl faqat so'rov yuboradi va javobni tiplaydi.
 */
import { yangiOperationId } from './supabase';

export type TaklifHolat = { id: number; holat: string; havola_holat: 'ochiq' | 'tekshiruvda' | 'qabul' | 'bekor'; qabul_nom: string | null; qabul_inn: string | null; qabul_rol: string;
  shartnoma_tomon_id: number | null; kod_muddati: string | null; taklif_vaqti: string; muddati_otgan: boolean; qabul_kompaniya_id: number | null; qabul_kompaniya_nom: string | null };
export type TaklifTomon = { id: number; rol: string; nom: string; inn: string | null; shartnoma_raqam: string | null; shartnoma_nom: string | null; taklif_bor: boolean };
export type TaklifKoruv = { taklif_qiluvchi: string | null; qabul_rol: string; taklif_rol: string; qabul_nom: string | null; qabul_inn: string | null; muddat: string | null; ozi_azo: boolean; doira?: TaklifDoira | null };
/** Taklif bilan nima ochilishi (20270219130000): faqat nomlar. */
export type TaklifDoira = { obyektlar: string[]; shartnoma: string | null; resurslar: Array<{ kalit: string; nom: string; nom_ru: string | null }>; vakolat: boolean };
export type DoiraVariant = {
  rol: string; resurslar: TaklifDoira['resurslar'];
  obyektlar: Array<{ id: number; nom: string; loyiha: string | null; shartnoma: string | null }>;
  /** Buyurtmachiga pudratchi ochgan obyektlar: texnadzorga vakolat berish uchun. */
  ochilgan: Array<{ id: number; nom: string; ega: string | null }>;
  shartnomalar: Array<{ id: number; raqam: string | null; nom: string | null; obyekt_soni: number }>;
  hamkorlar: Array<{ aloqa_id: number; nom: string; rol: string }>;
};
export type DoiraKirish = { obyekt_idlar?: number[]; shartnoma_id?: number };
export type TekshiruvQator = { id: number; login: string; nom: string; inn: string; telefon: string | null; sabab_turi: 'inn_mavjud' | 'noaniq' | null;
  kandidatlar: Array<{ id: number; nom: string; inn: string }> | null; nishon_kompaniya_id: number | null; taklif_qiluvchi: string | null; created_at: string };
export type QabulNatija = { holat: 'faol' | 'tekshiruvda'; kompaniya_id?: number; yangi: boolean; ulangan_tomon?: number; sabab_turi?: string | null; royxat_id?: number; takror?: boolean };

export type TaklifJavob<T> = { ok: true; natija: T } | { ok: false; error: string; code?: string };
type Xom = { ok?: boolean; error?: string; code?: string } & Record<string, unknown>;

const XATO: Record<string, string> = {
  TAKLIF_RAD: 'Havola noto‘g‘ri, muddati tugagan yoki ishlatilgan.', KOP_XATO: 'Juda ko‘p noto‘g‘ri urinish. Bir soatdan keyin qayta urining.',
  OZI_KOMPANIYA: 'Taklif qiluvchi kompaniya a‘zosi bu taklifni qabul qila olmaydi.', INN_MOS_EMAS: 'INN taklifga mos emas.', INN_KERAK: 'INN (9 raqam) kiriting.',
  KOP_KOMPANIYA: 'Taklif orqali 30 kunda 3 tadan ko‘p kompaniya ochib bo‘lmaydi.', RUXSAT_YOQ: 'Bu kompaniyada boshqaruvchi emassiz.',
};
async function chaqir(url: string, init?: RequestInit): Promise<Xom> {
  try {
    const r = await fetch(url, init);
    const j = await r.json().catch(() => ({})) as Xom;
    if (r.ok && j.ok !== false) return { ...j, ok: true };
    return { ok: false, code: j.code, error: (j.code && XATO[j.code]) || j.error || 'Bajarib bo‘lmadi' };
  } catch { return { ok: false, error: 'Server bilan aloqa yo‘q' }; }
}
const qism = <T>(x: Xom, tanla: (x: Xom) => T): TaklifJavob<T> => (x.ok ? { ok: true, natija: tanla(x) } : { ok: false, error: x.error ?? 'Xato', code: x.code });
const oqi = (qs: string) => chaqir('/api/kompaniya-taklif?' + qs);
const yoz = (b: Record<string, unknown>) => chaqir('/api/kompaniya-taklif', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ operation_id: yangiOperationId(), ...b }) });

export const takliflarRoyxati = async (k: number) => qism(await oqi(`bolim=royxat&kompaniya_id=${k}`), (x) => (x.takliflar as TaklifHolat[]) ?? []);
export const taklifTomonlari = async (k: number) => qism(await oqi(`bolim=tomonlar&kompaniya_id=${k}`), (x) => (x.tomonlar as TaklifTomon[]) ?? []);
export const taklifYarat = async (k: number, p: { shartnoma_tomon_id?: number; inn?: string; nom?: string; taklif_rol: string; qabul_rol?: string; muddat_kun?: number } & DoiraKirish) =>
  qism(await yoz({ amal: 'yarat', kompaniya_id: k, ...p }), (x) => ({ id: Number(x.id), kod: x.kod as string | undefined, havola: x.havola as string | undefined, takror: x.takror === true }));
/** Shu rolga nima ochsa bo'ladi. Server eski bo'lsa (FUNKSIYA_YOQ) yoki shakl noto'g'ri bo'lsa — ok:false, forma doirasiz ishlaydi. */
export const doiraVariantOl = async (k: number, rol: string): Promise<TaklifJavob<DoiraVariant>> => {
  const x = await oqi(`bolim=doira&kompaniya_id=${k}&rol=${encodeURIComponent(rol)}`);
  if (x.ok && !(['resurslar', 'obyektlar', 'ochilgan', 'shartnomalar', 'hamkorlar'] as const).every((n) => Array.isArray(x[n]))) return { ok: false, error: 'Server javobi noto‘g‘ri' };
  return qism(x, (y) => y as unknown as DoiraVariant);
};
/** Ulangan hamkorga yangi obyekt yoki shartnoma ochish (yangi havola kerak emas). */
export const hamkorgaDoiraOch = async (k: number, aloqaId: number, d: DoiraKirish) =>
  qism(await yoz({ amal: 'yarat', kompaniya_id: k, aloqa_id: aloqaId, ...d }), (x) => ({ qollandi: Number(x.qollandi ?? 0), tashlandi: Number(x.tashlandi ?? 0) }));
export const taklifBekor = async (k: number, aloqaId: number) => qism(await yoz({ amal: 'bekor', kompaniya_id: k, aloqa_id: aloqaId }), () => true);
export const taklifKorish = async (kod: string) => qism(await yoz({ amal: 'korish', kod }), (x) => x.taklif as TaklifKoruv);
export const taklifQabul = async (kod: string, p: { rejim?: 'yangi' | 'mavjud'; mavjud_kompaniya_id?: number; nom?: string; inn?: string; telefon?: string }) =>
  qism(await yoz({ amal: 'qabul', kod, ...p }), (x) => x as unknown as QabulNatija);
export const tekshiruvRoyxati = async () => qism(await oqi('bolim=tekshiruv'), (x) => (x.royxatlar as TekshiruvQator[]) ?? []);
export const tekshiruvQarori = async (royxatId: number, qaror: 'ulash' | 'yangi' | 'rad', kompaniyaId?: number, sabab?: string) =>
  qism(await yoz({ amal: 'tekshiruv_qaror', royxat_id: royxatId, qaror, kompaniya_id: kompaniyaId, sabab }), () => true);
