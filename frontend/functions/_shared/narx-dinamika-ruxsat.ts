/**
 * Narx dinamikasi capability'lari (NARX_DINAMIKASI.md §6, F5).
 *
 * `narx.dinamika.read` — MANTIQIY capability: DB rol jadvaliga (t2_role_permissions_v2) YANGI kod yozilmaydi (parallel PR'lar bilan
 * ziddiyat bo'lmasin va yangi massiv ochilmasin). U mavjud uchta o'qish capability'sining YIG'INDISI:
 *   smeta.read (smeta/resurs) + f2.read (qolgan ish = smeta - F2) + narx.read (narx va ustama) — `obyekt-paket` darvozasi bilan bir xil.
 * Kompaniya bo'yicha jami (rahbar plitkasi) qo'shimcha `financial.read` talab qiladi (rahbar paneli bilan bir xil).
 * Yangilash (keshni qayta hisoblash) o'qish bilan bir xil capability: u biznes ma'lumotni o'zgartirmaydi, faqat hosila keshni to'ldiradi;
 * ortiqcha yuk bazada cheklangan (60 s «yangi kesh qayta hisoblanmaydi», advisory lock, majbur=true faqat aniq so'ralganda).
 * Agar DB keyinchalik `narx.dinamika.read` ni to'g'ridan beradigan bo'lsa (aniq berilgan) — u ham qabul qilinadi; aniq rad etish ustun.
 */
export const NARX_DINAMIKA_OQISH = 'narx.dinamika.read';
export const NARX_DINAMIKA_ASOS = ['smeta.read', 'f2.read', 'narx.read'] as const;
export const NARX_DINAMIKA_RAHBAR = [...NARX_DINAMIKA_ASOS, 'financial.read'] as const;

/** `bor` — shu kompaniyadagi capability ro'yxati; `rad` — aniq rad etilganlar. */
export function narxDinamikaRuxsatiBormi(bor: readonly string[] | undefined, rad: readonly string[] | undefined, rahbar = false): boolean {
  const b = bor ?? []; const r = rad ?? [];
  const kerak = rahbar ? NARX_DINAMIKA_RAHBAR : NARX_DINAMIKA_ASOS;
  if (kerak.some((p) => r.includes(p)) || r.includes(NARX_DINAMIKA_OQISH)) return false;
  if (rahbar && !b.includes('financial.read')) return false;
  return b.includes(NARX_DINAMIKA_OQISH) || NARX_DINAMIKA_ASOS.every((p) => b.includes(p));
}
