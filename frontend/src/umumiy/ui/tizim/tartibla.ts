import type { Column } from './DataTable';

/** Saralash faqat ko'rsatish tartibi: noma'lum (null) har doim oxirida. */
export function tartibla<T>(rows: T[], c: Column<T> | undefined, kamayish: boolean): T[] {
  if (!c?.value) return rows;
  const sonli = c.type === 'number' || c.type === 'money';
  const ol = c.value;
  return [...rows].sort((a, b) => {
    const x = ol(a), y = ol(b);
    const xy = x == null || x === '', yy = y == null || y === '';
    if (xy || yy) return xy === yy ? 0 : xy ? 1 : -1;
    const f = sonli ? Number(x) - Number(y) : String(x).localeCompare(String(y), undefined, { numeric: true });
    return kamayish ? -f : f;
  });
}
