/** Kasb/lavozim manbai alohida faylda: imzochilar paneli (F-2 va b.) hujjat, material, texnika katalogini birga yuklamaydi. Boshqalar — manba.ts. */
import { KASBLAR, KASB_GURUHLAR, kasbMatndan } from '../kasb/reestr';
import type { Til3 } from '../variant/turi';
import type { TanlovGuruhi, TanlovManba } from './manba';

export const guruhOl = <T extends { kod: string } & Til3>(g: readonly T[]): TanlovGuruhi[] => g.map((x) => ({ kod: x.kod, uz: x.uz, ru: x.ru, en: x.en }));

/** Kasb/lavozim. Saqlangan qiymat kod YOKI o'zbekcha nom YOKI eski erkin matn (kasbMatndan hal qiladi). */
export const KASB_MANBA: TanlovManba = {
  royxat: KASBLAR, guruhlar: guruhOl(KASB_GURUHLAR),
  kodHal: (q) => kasbMatndan(q)?.kod ?? null,
};
