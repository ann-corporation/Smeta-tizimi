/**
 * Sana tekshiruvi (sof): brauzerning sana maydoni yil yozilayotganda «0002-05-01» kabi qiymat beradi — bunday sana saqlanmaydi.
 * Ekran ham, shlyuz ham (functions/_shared/yuk-tashish.ts) shu qoidadan foydalanadi. Sana mazmuni (o'tgan yoki kelajak) bu yerda baholanmaydi.
 */
export const YIL_MIN = 2000;
export const YIL_MAX = 2100;

/** 'YYYY-MM-DD', haqiqiy kalendar kuni va yil oralig'ida. */
export function sanaYaroqli(v: unknown, yilMin: number = YIL_MIN): v is string {
  const m = typeof v === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null;
  if (!m) return false;
  const [y, oy, kun] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(y, oy - 1, kun));
  return y >= yilMin && y <= YIL_MAX && d.getUTCMonth() === oy - 1 && d.getUTCDate() === kun;
}
/** O'zi saqlanadigan sana maydoni: `false` — saqlanmadi. */
export type SanaSaqla = (v: string | null) => PromiseLike<boolean>;
