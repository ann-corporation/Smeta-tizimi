/** Namuna obyekt F-2 si yuborilmaydi va tasdiqlanmaydi (baza trigger'i `_t2_akt_namuna_guard_v1`, 20270303111000): sabab xom SQL emas, tayyor matn. */
export function namunaAktXabari(matn: string): string | null {
  try {
    const j = JSON.parse(matn) as { code?: unknown; message?: unknown };
    const m = typeof j.message === 'string' ? /^NAMUNA_AKT:\s*(.{1,400})$/s.exec(j.message) : null;
    if (j.code === '23514' && m) return m[1].trim();
  } catch { /* JSON emas */ }
  return null;
}
