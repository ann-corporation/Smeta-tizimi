/**
 * Dalada qolgan hajm: bajarilgani (fakt) ayiriladi. Bazadagi `qoldiq_hajm` smeta − F-2 (− almashtirilgan): akt yopilguncha bajarilgan ish ham «qoldi» bo'lib turardi.
 * Shu qoldiqdan aktga kirmagan fakt (fakt − F-2) olib tashlanadi. F-2 faktdan katta bo'lsa qoldiq o'zgarmaydi, noma'lum hajm noma'lum qoladi (0 emas).
 */
export function dalaQoldigi(x: { qoldiq: number | null; fakt: number | null; f2: number | null }): number | null {
  if (x.qoldiq == null || x.fakt == null || x.f2 == null || x.fakt <= x.f2) return x.qoldiq;
  return Math.max(0, Math.round((x.qoldiq - (x.fakt - x.f2)) * 1e6) / 1e6);
}
