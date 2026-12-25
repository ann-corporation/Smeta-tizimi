/**
 * Kompaniya foyda/zarar + F-3/F-2 tenglik (S4b). Toza TS.
 * Qoida: hamma summa serverdan keladi (t2_bux_obyekt_pnl_v1 yig'indisi va tenglik); bu yerda HECH QANDAY pul formulasi yo'q.
 * Noma'lum (null) hech qachon 0 ga aylantirilmaydi.
 */
import { t } from '../../i18n/til';

export type KompaniyaPnlObyekt = {
  obyekt_id: number; nom: string | null; daromad: number | null; qqs: number | null; boshqa_xarajat: number | null; ustama: number | null;
  mat_a: number | null; mat_b: number | null; mat_holat: string | null;
  foyda_A: number | null; foyda_B: number | null; sabab_A: string[]; sabab_B: string[];
  ustamali_A: number | null; ustamali_B: number | null; ustamali_sabab: string[];
};
export type KompaniyaPnlJami = {
  obyekt_soni: number; daromad: number | null; daromad_nomalum: number; qqs: number | null; boshqa_xarajat: number | null; ustama: number | null;
  mat_a: number | null; mat_b: number | null;
  foyda_A: number | null; foyda_A_nomalum: number; foyda_B: number | null; foyda_B_nomalum: number;
  ustamali_A: number | null; ustamali_A_nomalum: number; ustamali_B: number | null; ustamali_B_nomalum: number;
};
export type KompaniyaPnl = {
  ok: true; rejim: 'kompaniya_pnl'; kompaniya_id: number; dan: string | null; gacha: string | null;
  obyektlar: KompaniyaPnlObyekt[]; jami: KompaniyaPnlJami | null;
  obyektsiz: { qator_soni: number; daromad: number | null; xarajat_2010: number | null } | null;
  qamrov: { obyekt_soni: number; cheklangan: boolean };
};
export type TenglikFarqli = { forma3_id: number; obyekt_id: number | null; manba?: number | null; daftar?: number | null; saqlangan?: number | null; jonli?: number | null; farq: number | null; holat?: 'farq' | 'sinxronlanmagan' };
export type Tenglik = {
  ok: true; rejim: 'tenglik'; mos: boolean;
  f3: { holat?: 'tekshirib_bolmadi'; soni: number; manba: number | null; daftar: number | null; farq: number | null; mos: boolean; sinxronlanmagan_soni: number; farqli: TenglikFarqli[] };
  f2: { holat?: 'tekshirib_bolmadi'; saqlangan: number | null; jonli: number | null; farq: number | null; mos: boolean; nomalum_soni: number; farqli: TenglikFarqli[] };
  obyektlar: Array<{ obyekt_id: number | null; f3_soni: number; f3_manba: number | null; f3_daftar: number | null; f3_farq: number | null; f2_saqlangan: number | null; f2_jonli: number | null }>;
  yetim_daftar: { summa: number | null; qator_soni: number | null };
};
export type KompaniyaPnlKesh = {
  ok: true; rejim: 'kesh_pnl'; pnl: KompaniyaPnl; tenglik: Tenglik; hisoblangan_vaqt?: string;
  /** Eskirgan (manba o'zgargan, fon yangilamoqda): eski natija ko'rsatiladi. */
  eskirgan?: boolean;
};
export type KompaniyaPnlHisoblanmoqda = { ok: true; hisoblanmoqda: true; qayta_urinish_soniya?: number };
export type KompaniyaPnlJavob = KompaniyaPnlKesh | KompaniyaPnlHisoblanmoqda;
export const pnlHisoblanmoqdami = (x: KompaniyaPnlJavob): x is KompaniyaPnlHisoblanmoqda => (x as KompaniyaPnlHisoblanmoqda).hisoblanmoqda === true;

/** Tenglik holati: «mos» (farq 0, tiyinigacha) | «farq» | «sinxronlanmagan» (hujjat bor, daftarga hali tushmagan). */
export type TenglikHolat = 'mos' | 'farq' | 'sinxronlanmagan';
export function tenglikHolat(farq: number | null | undefined, sinxronlanmagan = 0): TenglikHolat {
  if (farq == null || farq === 0) return sinxronlanmagan > 0 ? 'sinxronlanmagan' : 'mos';
  return sinxronlanmagan > 0 ? 'sinxronlanmagan' : 'farq';
}
export const tenglikHolatNom = (h: TenglikHolat): string =>
  h === 'mos' ? t('Mos (tiyinigacha)') : h === 'sinxronlanmagan' ? t('Daftarga hali tushmagan') : t('Farq bor');
export const tenglikHolatSinf = (h: TenglikHolat): string =>
  h === 'mos' ? 'border-ok/40 text-ok' : h === 'sinxronlanmagan' ? 'border-warn/40 text-warn' : 'border-danger/40 text-danger';