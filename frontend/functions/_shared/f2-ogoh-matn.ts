/**
 * F-2 tasdig'idan oldingi ogohlantirish: tayyor matn. Raqam va manba bazadan (`t2_f2_ogoh_v1`), so'zi F-2 sahifasidagi yozuvdan
 * (`src/lib/korrektirovka/matn.ts`), shuning uchun sayt, Telegram va ilovada bir xil. Faqat ogohlantiradi, tasdiqni to'xtatmaydi.
 */
import { f2OgohMatnlari, type F2OgohMatnlari } from '../../src/lib/korrektirovka/matn';
import type { F2OgohJavob } from '../../src/api/t2-korrektirovka';
import { tarjimon } from './tarjimon';

/** `matn_til` (uz/ru/en) so'ralgan bo'lsa javobga `matnlar` qo'shiladi; aks holda javob o'zgarmaydi. */
export async function f2OgohMatnBilan(natija: unknown, til: unknown): Promise<unknown> {
  if (til !== 'uz' && til !== 'ru' && til !== 'en') return natija;
  const n = natija as (Partial<F2OgohJavob> & { ok?: unknown }) | null;
  if (!n || n.ok !== true) return natija;
  const matnlar: F2OgohMatnlari = f2OgohMatnlari({ ogohlar: n.ogohlar ?? [], tekshirilmadi: n.tekshirilmadi ?? [] }, await tarjimon(til));
  return { ...n, matnlar };
}
