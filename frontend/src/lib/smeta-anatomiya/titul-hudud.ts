/**
 * Smeta titul varag'idan obyekt HUDUDINI topish (egasi 2026-12-20, «bir marta kiritish»): obyektning hududi bo'sh bo'lsa,
 * smeta yuklashda titulda yozilgan hudud TAKLIF qilinadi (tasdiq oynasida oldindan to'ldirilgan, o'zgartiriladigan).
 * Taxmin qilinmaydi: titulning boshidagi qatorlarda aynan BITTA hudud ko'rsatilgan bo'lsa — taklif; bir nechta yoki yo'q — taklif yo'q.
 * Kalitlar `lib/hudud.ts` va SQL `t2_hudud_kalit` bilan bir xil. Sof funksiya.
 */
import type { HududKalit } from '../hudud';

const QOIDALAR: ReadonlyArray<readonly [Exclude<HududKalit, 'toshkent_sh' | 'toshkent_vil'>, RegExp]> = [
  ['qoraqalpogiston', /(каракалпак|қорақалпоғ|коракалпок|qoraqalpoq|qoraqalpog|karakalpak)/],
  ['andijon', /(андижан|андижон|andijon|andijan)/],
  ['buxoro', /(бухар|бухоро|buxoro|bukhar)/],
  ['jizzax', /(джизак|жиззах|жиззак|jizzax|djizak)/],
  ['qashqadaryo', /(кашкадар|қашқадар|кошкадар|qashqadar|kashkadar)/],
  ['navoiy', /(навои|навой|navoi)/],
  ['namangan', /(наманган|namangan)/],
  ['samarqand', /(самарканд|самарқанд|самарканд|samarqand|samarkand)/],
  ['surxondaryo', /(сурхандар|сурхондар|surxondar|surkhandar)/],
  ['sirdaryo', /(сырдар|сирдар|sirdar|syrdar)/],
  ['fargona', /(ферган|фарғон|фаргон|farg.?ona|fergan)/],
  ['xorazm', /(хорезм|хоразм|xorazm|khorezm)/],
];
const TOSHKENT = /(ташкент|тошкент|toshkent|tashkent)/;
const VILOYAT = /(обл|вилоят|viloyat|region)/;

export type TitulHududTaklifi = { hudud: HududKalit; matn: string; qator: number };

/** Bitta katak matnidan hudud (yo'q yoki noaniq — null). */
export function matndanHudud(matn: string): HududKalit | null {
  const t = matn.toLowerCase().replace(/ё/g, 'е');
  const topilgan = new Set<HududKalit>();
  for (const [k, re] of QOIDALAR) if (re.test(t)) topilgan.add(k);
  if (TOSHKENT.test(t)) topilgan.add(VILOYAT.test(t) ? 'toshkent_vil' : 'toshkent_sh');
  return topilgan.size === 1 ? [...topilgan][0] : null;
}

/** Titul qatorlaridan (varaqning boshi) yagona hudud taklifi. Bir nechta har xil hudud ko'rsatilsa — taklif yo'q. */
export function titulHududi(rows: ReadonlyArray<ReadonlyArray<unknown>>, maxQator = 25): TitulHududTaklifi | null {
  let birinchi: TitulHududTaklifi | null = null;
  for (let r = 0; r < Math.min(rows.length, maxQator); r++) {
    for (const v of rows[r] ?? []) {
      if (typeof v !== 'string' || v.length < 4 || v.length > 400) continue;
      const k = matndanHudud(v);
      if (!k) continue;
      if (!birinchi) birinchi = { hudud: k, matn: v.trim().replace(/\s+/g, ' ').slice(0, 160), qator: r + 1 };
      else if (birinchi.hudud !== k) return null;
    }
  }
  return birinchi;
}
