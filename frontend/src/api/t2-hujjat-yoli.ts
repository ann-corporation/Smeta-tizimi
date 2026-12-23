/**
 * t2-hujjat-yoli.ts — hujjat hozir kimda turibdi (t2_tomon_yol_v1) va texnik nazorat qarori (t2_nazorat_qaror_v1). Shlyuz: /api/tomon.
 * Ruxsat, navbat va summa ko'rinishi SERVERDA. Server hali yangilanmagan bo'lsa — null: ekran avvalgi ko'rinishda ishlaydi.
 */
import type { Navbat } from '../lib/kutilmoqda/kutilmoqda';
import { tomonOqi, tomonYoz, type TaqdimHolat, type TomonJavob } from './t2-tomon';

export type BosqichKaliti = 'ichki' | 'yuborildi' | 'texnik' | 'yakuniy' | 'tolov';
export type BosqichHolati = 'bajarildi' | 'navbatda' | 'kutmoqda' | 'kamchilik' | 'rad' | 'qaytarildi' | 'xabar' | 'forma3_kerak' | 'tolov_kutilmoqda';
export type Bosqich = { kalit: BosqichKaliti; holat: BosqichHolati; kompaniya?: string | null; kim?: string | null; vaqt?: string | null; izoh?: string | null };
export type HujjatYoli = { taqdim_id: number; holat: TaqdimHolat; navbat: Navbat; bosqichlar: Bosqich[] };
export type YuborilganYol = {
  id: number; nom: string; resurs: string; oy: string | null; holat: TaqdimHolat; obyekt_id: number | null; obyekt_nom: string | null;
  taqdim_vaqti: string; summa: number | null; navbat: Navbat;
};

const jim = async <T,>(p: () => Promise<TomonJavob<T>>): Promise<T | null> => { try { const r = await p(); return r.ok ? r.natija : null; } catch { return null; } };

/** Bitta hujjat yo'li; ko'rinmasa (server eski yoki ruxsat yo'q) — null. */
export const hujjatYoliOl = (k: number, taqdimId: number) => jim(() => tomonOqi<HujjatYoli>('yol', k, { taqdim_id: taqdimId }));
/** Men yuborgan va hali yakunlanmagan hujjatlar: har biri hozir kimda. */
export const yuborilganYollarOl = async (k: number) => (await jim(() => tomonOqi<{ qatorlar: YuborilganYol[] }>('yol', k)))?.qatorlar ?? null;
/** Texnik nazorat qarori (buyurtmachining o'z nazoratchisi yoki yollangan texnadzor). Yakuniy qabul — taqdimQarori. */
export const nazoratQarori = (k: number, taqdimId: number, qaror: 'qabul' | 'tuzatish' | 'rad', izoh?: string) =>
  tomonYoz('nazorat_qaror', k, { taqdim_id: taqdimId, qaror, izoh: izoh || null });
