/**
 * Kontekst menyuga qo'shiladigan umumiy bandlar reestri. `StandartQatlam` (ilova ildizi) ulaydi; ulanmagan joyda
 * (ochiq sahifalar, birlik testlar) menyu avvalgidek qoladi. Bu fayl menyuni import qilmaydi — aylanma bog'liqlik yo'q.
 */
import type { Band } from './KontekstMenyu';

export type MenyuQoshimcha = {
  /** Sahifa darajasidagi umumiy amallar (qidiruv, kamchilik, AI, klaviatura). */
  sahifa(): Band[];
  /** Qator/karta ustida: `bandlar` — menyuda allaqachon bor bandlar; faqat QO'SHILADIGANLARI qaytadi. */
  element(el: HTMLElement, bandlar: Band[]): Band[];
  /** Faqat «AI dan so'rash» (element menyusi boshqa joyda quriladigan holat uchun). */
  ai(matn: string): Band[];
};

let joriy: MenyuQoshimcha | null = null;
export const menyuQoshimcha = (): MenyuQoshimcha | null => joriy;
export function menyuQoshimchaOrnat(q: MenyuQoshimcha): () => void {
  joriy = q;
  return () => { if (joriy === q) joriy = null; };
}
