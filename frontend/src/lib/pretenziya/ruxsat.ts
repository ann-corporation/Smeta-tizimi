/**
 * Pretenziyani kim yozadi va kim o'qiydi: server (sb.ts, sb-yoz.ts) va ekran uchun BITTA qoida. SQL egizagi: _t2_shartnoma_pretenziya_yozadi / _oqiy (20270303164200).
 * document.write ning o'zi yetmaydi: u laborant, ekspert, loyihachi va mehnat muhofazasida ham bor. Pretenziya esa shartnoma ishi: loyihani yoki moliyani yuritadigan odam va yurist.
 */
type Ruxsatlar = readonly string[] | undefined;
export const pretenziyaYozadimi = (r: Ruxsatlar, rol: string | null | undefined): boolean =>
  !!r?.includes('document.write') && (r.includes('project.write') || r.includes('financial.write') || rol === 'yurist');
export const pretenziyaOqiydimi = (r: Ruxsatlar, rol: string | null | undefined): boolean => pretenziyaYozadimi(r, rol) || !!r?.includes('financial.read');
