/**
 * Chizma fayl nomidan marka / varaq / nom. Faqat aniq ko'ringan narsa olinadi; topilmasa bo'sh qoladi (odam yozadi).
 * Masalan: «КЖ-12 План фундамента.pdf», «АР_3.pdf», «ОВ-2.1 Вентиляция.dwg».
 */
export type FaylNomidan = { marka: string; varaq: string; nom: string };

export function faylNomidan(fayl: string, markalar: readonly string[]): FaylNomidan {
  const toza = fayl.replace(/\.[^.]+$/, '').trim();
  const tartib = [...markalar].sort((a, b) => b.length - a.length);
  for (const m of tartib) {
    const qoch = m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const x = new RegExp(`(?:^|[\\s_\\-.])${qoch}[\\s_\\-.]*(?:л(?:ист)?\\.?\\s*)?(\\d+(?:\\.\\d+)?)(?![\\d])`, 'iu').exec(toza);
    if (!x) continue;
    const qolgan = toza.slice(x.index + x[0].length).replace(/^[\s_\-.]+/, '').replace(/_/g, ' ').trim();
    return { marka: m, varaq: x[1], nom: qolgan };
  }
  return { marka: '', varaq: '', nom: toza.replace(/_/g, ' ') };
}

/** Server reyestrdagi nom (functions/api/hujjat-yukla.ts `safeName`) — ro'yxatdagi `fayl` bilan solishtirish uchun. */
export const reyestrNomi = (nom: string): string =>
  (nom.split('/').join('_').split('\\').join('_').replace(/\.\.+/g, '_').replace(/\s+/g, '_').slice(0, 180) || 'fayl').toLowerCase();
