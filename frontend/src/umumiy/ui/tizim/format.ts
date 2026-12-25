/** Kit formatlari (VIZUAL-TIZIM): sana `25.12.2026`, vaqt `25.12.2026 16:48`, noma'lum — «—». Pul/hajm — `lib/format-yagona`. */
import { NOMALUM } from '../../../lib/format-yagona';

const ikki = (n: number) => String(n).padStart(2, '0');

/** `2026-12-25` -> `25.12.2026` (vaqt zonasi siljitmaydi); ISO vaqt belgisi -> mahalliy sana/vaqt; bo'sh/yaroqsiz -> «—». */
export function sanaMatn(v: string | number | Date | null | undefined, vaqt = false): string {
  if (v == null || v === '') return NOMALUM;
  if (typeof v === 'string') {
    const k = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (k) return `${k[3]}.${k[2]}.${k[1]}`;
  }
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) return NOMALUM;
  const sana = `${ikki(d.getDate())}.${ikki(d.getMonth() + 1)}.${d.getFullYear()}`;
  return vaqt ? `${sana} ${ikki(d.getHours())}:${ikki(d.getMinutes())}` : sana;
}
