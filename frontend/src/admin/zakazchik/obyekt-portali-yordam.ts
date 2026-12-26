import type { TaqdimQisqa } from '../../api/t2-tomon';

/** Bajarilish foizi = tasdiqlangan F-2 (ustamali, QQSsiz) / shartnoma (QQSsiz). Faqat ikkala qiymat ma'lum va shartnoma > 0 bo'lsa; aks holda null (0 emas). */
export function bajarilishFoizi(f2Jami: number | null | undefined, shartnomaBezNds: number | null | undefined): number | null {
  if (f2Jami == null || shartnomaBezNds == null || !Number.isFinite(f2Jami) || !Number.isFinite(shartnomaBezNds) || shartnomaBezNds <= 0) return null;
  return Math.round((f2Jami / shartnomaBezNds) * 1000) / 10;
}

/** Foizning yagona ko'rinishi: ko'pi bilan bitta o'nlik (4,9 · 25). */
export const foizMatni = (f: number): string => f.toLocaleString('ru-RU', { maximumFractionDigits: 1 });

/** Aktning BUYURTMACHI qabuli (ichki tasdiqdan alohida): shu aktga oxirgi kelgan taqdim.
 *  'yuborilmagan' — sizga yuborilmagan; null — server taqdimni aktga bog'lamaydi (aniqlab bo'lmaydi). */
export function aktQabuli(aktId: number, hujjatlar: readonly TaqdimQisqa[]): TaqdimQisqa | 'yuborilmagan' | null {
  const f2 = hujjatlar.filter((x) => x.resurs === 'f2');
  let oxirgi: TaqdimQisqa | null = null;
  for (const x of f2) if (x.manba_id === aktId && (x.manba_jadval == null || x.manba_jadval === 't2_akt') && (!oxirgi || x.id > oxirgi.id)) oxirgi = x;
  if (oxirgi) return oxirgi;
  return f2.some((x) => x.manba_id == null) ? null : 'yuborilmagan';
}

/** Yuborilgan hujjatlar yig'indisi holat bo'yicha (summasi yo'q hujjat yig'indiga kirmaydi, soni alohida). */
export function holatYigindisi(royxat: readonly TaqdimQisqa[]) {
  const m: Record<string, { soni: number; summa: number; summasiz: number }> = {};
  for (const x of royxat) {
    const g = (m[x.holat] ??= { soni: 0, summa: 0, summasiz: 0 });
    g.soni += 1;
    if (x.summa == null) g.summasiz += 1; else g.summa += Number(x.summa);
  }
  return m;
}
