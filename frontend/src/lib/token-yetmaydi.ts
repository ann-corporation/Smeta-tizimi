/**
 * «Token yetmaydi» xabarini tanib olish va to'ldirish sahifasiga BIR BOSISHDA olib borish (sotuvga tayyorlash, 2026-12-14).
 * Xabar har xil sahifada `toast(tokenXato(r), 'danger')` orqali chiqadi; har chaqiruvni o'zgartirmasdan, tokenXato yaratgan
 * matn shu yerda belgilanadi va Toast unga «Hisobni to'ldirish» tugmasini qo'shadi (tildan qat'i nazar ishlaydi).
 */
import { ichkiOt } from './ichki-otish';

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
/** SPA ichida o'tish (sahifa qayta yuklanmaydi). */
export function tokenToldirishgaOt(): void {
  ichkiOt(TOKEN_TOLDIRISH_YOL);
}
