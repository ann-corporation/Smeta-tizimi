/**
 * Yashirin ish (АОСР) ko'rigiga SANA bilan chaqiruv (20270303183000). Chaqiruv - murojaatning 'korik_chaqiruv' turi: sana = muddat, akt = aosr_id.
 * Javob, jurnal va xabar umumiy murojaat mexanizmidan (murojaat_javob / murojaat_qaror). Akt o'zgarmaydi va yuborilmaydi.
 */
import { tomonOqi, tomonYoz } from './t2-tomon';

export const CHAQIRUV_TURI = 'korik_chaqiruv';
/** Shu rolli hamkor ko'rikka chaqiriladi (server ham tekshiradi: _t2_tomon_rolim_v1). */
const CHAQIRILADI = ['buyurtmachi', 'zakazchik', 'xaridor', 'buyurtmachi_davlat', 'direksiya', 'texnadzor', 'inspeksiya', 'mualliflik_nazorati', 'loyihachi', 'bosh_pudratchi', 'pudratchi'];
export const chaqiriladimi = (rol: string | null | undefined): boolean => CHAQIRILADI.includes(String(rol ?? '').trim().toLowerCase());

export type AosrChaqiruv = { id: number; aloqa_id: number; kimga: string; sana: string; holat: 'ochiq' | 'bajarildi' | 'yopildi'; joy: string | null; javob: string | null; otgan: boolean };
/** Menga kelgan chaqiruv (nazorat bosh sahifasi). */
export type MengaChaqiruv = { id: number; sana: string; qolgan_kun: number; holat: 'ochiq' | 'bajarildi'; joy: string | null; sarlavha: string; javob: string | null; obyekt_id: number | null; obyekt_nom: string | null; kimdan: string; aosr_raqam: string | null; ish_nomi: string | null };

export const aosrChaqiruvlarOl = (k: number, aosrId: number) => tomonOqi<{ chaqiruvlar: AosrChaqiruv[] }>('aosr_chaqiruvlar', k, { aosr_id: aosrId });
export const korikkaChaqir = (k: number, p: { aosrId: number; aloqaIdlar: number[]; sana: string; joy?: string; izoh?: string; operationId: string }) =>
  tomonYoz<{ idlar: number[]; sana: string; almashdi: number }>('korik_chaqir', k, { aosr_id: p.aosrId, aloqa_idlar: p.aloqaIdlar, sana: p.sana, joy: p.joy || null, izoh: p.izoh || null, operation_id: p.operationId });
