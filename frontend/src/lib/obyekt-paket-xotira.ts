/**
 * QOBIQ F2 — Obyekt paketi ETag xotirasi (modul darajasida). Kompaniya/foydalanuvchi almashganda `qc.clear()` bilan BIRGA tozalanadi
 * (KompaniyaKontekst), aks holda eski kompaniya xulosasi 304 bilan qaytib qolishi mumkin. Qiymat — qobiq/obyekt PaketXulosa (bu yerda shakli ahamiyatsiz).
 */
export const paketXotira = new Map<number, { etag: string; x: unknown }>();
export const paketXotiraTozala = (): void => paketXotira.clear();