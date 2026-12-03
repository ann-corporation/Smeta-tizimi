/**
 * Asosiy vositalar (0100/0200) — sof yordamchilar (UI yorliqlari, shakl tekshiruvi). Amortizatsiya HISOBI serverda
 * (`t2_bux_amort_yurgiz_v1`, supabase/migrations/20270204001500): bu yerda ikkinchi hisoblash mantig'i YO'Q (dublikat yaratilmaydi).
 * null = noma'lum (0 emas).
 */
import type { BuxOsMuammo, BuxOsUsul, BuxOsYoz } from '../../api/t2-bux-hisob';

export const OS_USULLAR: ReadonlyArray<BuxOsUsul> = ['togri_chiziqli', 'kamayuvchi', 'yoq'];
/** Amortizatsiya Debeti (T — buxgalter tasdig'i): 2010 obyekt ishlab chiqarishi, 2510 umumishlab chiqarish, 9420 ma'muriy. */
export const OS_XARAJAT_KODLAR: ReadonlyArray<string> = ['2010', '2510', '9420'];

export type OsShakl = {
  inv_raqam: string; nom: string; xarajat_kod: string; obyekt_id: string; boshlangich_qiymat: string; qoldiq_qiymat: string;
  foydalanish_sanasi: string; muddat_oy: string; usul: BuxOsUsul; tezlik: string; izoh: string;
};
export const OS_BOSH_SHAKL: OsShakl = {
  inv_raqam: '', nom: '', xarajat_kod: '2010', obyekt_id: '', boshlangich_qiymat: '', qoldiq_qiymat: '0', foydalanish_sanasi: '', muddat_oy: '', usul: 'togri_chiziqli', tezlik: '2', izoh: '',
};

const bosh = (s: string) => s.trim() === '';
const son = (s: string): number | null => { if (bosh(s)) return null; const n = Number(s.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; };

/** Shakl → server obyekti. Bo'sh maydon null (noma'lum), 0 EMAS. Xato bo'lsa sabab kodi. */
export function osShakldan(f: OsShakl, id?: number): { ok: true; os: BuxOsYoz } | { ok: false; xato: 'nom_inv' | 'qiymat' | 'muddat' | 'obyekt' } {
  if (bosh(f.inv_raqam) || bosh(f.nom)) return { ok: false, xato: 'nom_inv' };
  const q = son(f.boshlangich_qiymat); const qq = son(f.qoldiq_qiymat) ?? 0; const mo = son(f.muddat_oy); const ob = son(f.obyekt_id); const kf = son(f.tezlik) ?? 2;
  if (Number.isNaN(q) || Number.isNaN(qq) || Number.isNaN(kf) || (q != null && (q <= 0 || qq < 0 || qq >= q))) return { ok: false, xato: 'qiymat' };
  if (Number.isNaN(mo) || (mo != null && (!Number.isInteger(mo) || mo < 1 || mo > 600))) return { ok: false, xato: 'muddat' };
  if (Number.isNaN(ob) || (ob != null && (!Number.isInteger(ob) || ob <= 0))) return { ok: false, xato: 'obyekt' };
  return {
    ok: true,
    os: {
      ...(id != null ? { id } : {}), inv_raqam: f.inv_raqam.trim(), nom: f.nom.trim(), xarajat_kod: f.xarajat_kod, obyekt_id: ob, boshlangich_qiymat: q, qoldiq_qiymat: qq,
      foydalanish_sanasi: bosh(f.foydalanish_sanasi) ? null : f.foydalanish_sanasi, muddat_oy: mo, usul: f.usul, tezlik: kf, izoh: bosh(f.izoh) ? null : f.izoh.trim(),
    },
  };
}

/** Amortizatsiya yozilmaydigan OS sababi (server `muammo` kodi) → oddiy so'z (t() kalitlari lugatda). */
export function osMuammoMatni(m: BuxOsMuammo | null, t: (k: string) => string): string | null {
  if (m == null) return null;
  switch (m) {
    case 'qiymat_yoq': return t('Boshlang‘ich qiymat kiritilmagan — amortizatsiya yozilmaydi');
    case 'sana_yoq': return t('Foydalanishga berilgan sana kiritilmagan — amortizatsiya yozilmaydi');
    case 'muddat_yoq': return t('Foydali muddat kiritilmagan — amortizatsiya yozilmaydi');
    case 'obyekt_yoq': return t('Debet 2010 uchun obyekt tanlanmagan — amortizatsiya yozilmaydi');
  }
}
