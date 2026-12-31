/**
 * PUL HISOBOTI SAHIFALARI: ulardagi har o'qish serverda `financial.read` so'raydi, shuning uchun ruxsatsiz odam sahifani manzil
 * orqali ochsa bir nechta «rad etildi» kartasi va foydasiz «Qayta urinish» emas, bitta tushunarli xabar ko'radi (RuxsatGuard).
 */
const PUL_SAHIFALARI: ReadonlySet<string> = new Set(['moliya', 'qarzdorlik', 'buxgalteriya', 'solishtiruv']);
export function pulSahifasiYopiq(path: string, permissions: readonly string[] | null | undefined): boolean {
  return !!permissions && PUL_SAHIFALARI.has(path.replace(/^\/admin\//, '').split('/')[0]) && !permissions.includes('financial.read');
}
