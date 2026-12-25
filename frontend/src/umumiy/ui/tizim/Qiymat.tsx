/**
 * Money / Quantity / DateText — raqam va sananing yagona ko'rinishi: bo'shliqli minglik, vergulli kasr, tabular-nums.
 * Faqat ko'rsatadi: hisob va yaxlitlash qoidasi `lib/format-yagona` (o'zgartirilmaydi). null — «—», hech qachon 0 emas.
 */
import { hajmMatni, pulMatni } from '../../../lib/format-yagona';
import { sanaMatn } from './format';

type Son = number | string | null | undefined;
const son = (v: Son): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** Pul: `1 234 567,00`. `signed` — musbatga «+» (farq ustuni uchun). */
export function Money({ value, signed = false, className = '' }: { value: Son; signed?: boolean; className?: string }) {
  const n = son(value);
  return <span className={`whitespace-nowrap tabular-nums ${className}`}>{signed && n != null && n > 0 ? '+' : ''}{pulMatni(n)}</span>;
}

/** Hajm: 3 kasrgacha, ortiqcha nolsiz (`1 234,568`, `3`). */
export function Quantity({ value, className = '' }: { value: Son; className?: string }) {
  return <span className={`whitespace-nowrap tabular-nums ${className}`}>{hajmMatni(son(value))}</span>;
}

/** Sana `25.12.2026`; `time` bilan `25.12.2026 16:48`. */
export function DateText({ value, time = false, className = '' }: { value: string | number | Date | null | undefined; time?: boolean; className?: string }) {
  return <span className={`whitespace-nowrap tabular-nums ${className}`}>{sanaMatn(value, time)}</span>;
}
