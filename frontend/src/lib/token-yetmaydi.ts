/**
 * «Token yetmaydi» xabarini tanib olish va to'ldirish sahifasiga BIR BOSISHDA olib borish (sotuvga tayyorlash, 2026-12-14).
 * Xabar har xil sahifada `toast(tokenXato(r), 'danger')` orqali chiqadi; har chaqiruvni o'zgartirmasdan, tokenXato yaratgan
 * matn shu yerda belgilanadi va Toast unga «Hisobni to'ldirish» tugmasini qo'shadi (tildan qat'i nazar ishlaydi).
 */
export const TOKEN_TOLDIRISH_YOL = '/admin/tokenlar';
const belgilangan = new Set<string>();

export function tokenYetmaydiBelgila(matn: string): string {
  belgilangan.add(matn);
  if (belgilangan.size > 50) belgilangan.delete(belgilangan.values().next().value as string);
  return matn;
}
export function tokenYetmaydiMi(matn: string): boolean {
  return belgilangan.has(matn);
}
/** SPA ichida o'tish (sahifa qayta yuklanmaydi): BrowserRouter popstate'ni tinglaydi. */
export function tokenToldirishgaOt(): void {
  if (typeof window === 'undefined') return;
  window.history.pushState({}, '', TOKEN_TOLDIRISH_YOL);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
