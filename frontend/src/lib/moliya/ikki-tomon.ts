/**
 * Shartnoma svodini ikki tomonga ajratadi: Buyurtmachi (daromad) va Subpudrat/ta'minot (xarajat) — bitta «jami»ga qo'shilmaydi.
 * Yangi pul formulasi YO'Q: lib/nakopitelniy-svod natijalari (tiyinda) tomon bo'yicha yig'iladi. Tomon — shartnomadagi «asosiy» belgisidan.
 */
import { somga, tolovTiyin, type ShartnomaSvodi } from '../nakopitelniy-svod';

export type BuyurtmachiTomon = {
  soni: number; shartnoma: number | null; summasiz: number; f2: number; f2Soni: number; f3: number; f3Soni: number; tushum: number;
  /** Qarz va ishlanmagan avans alohida (bir-birini yopmaydi). */
  qarz: number; ortiqcha: number; avans: number;
};
export type SubTomon = { soni: number; shartnoma: number | null; summasiz: number; tolov: number };

const yig = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const shSumma = (xs: readonly ShartnomaSvodi[]) => {
  const bor = xs.filter((s) => s.joriy.summa != null);
  return { shartnoma: bor.length ? somga(yig(bor.map((s) => Math.round((s.joriy.summa as number) * 100)))) : null, summasiz: xs.length - bor.length };
};

export function ikkiTomon(svodlar: readonly ShartnomaSvodi[]): { buyurtmachi: BuyurtmachiTomon; sub: SubTomon } {
  const b = svodlar.filter((s) => s.shartnoma.asosiy);
  const p = svodlar.filter((s) => !s.shartnoma.asosiy);
  return {
    buyurtmachi: {
      soni: b.length, ...shSumma(b),
      f2: somga(yig(b.map((s) => s.f2))), f2Soni: yig(b.map((s) => s.f2Soni)), f3: somga(yig(b.map((s) => s.f3))), f3Soni: yig(b.map((s) => s.f3Soni)),
      tushum: somga(yig(b.map((s) => s.tolov))),
      qarz: somga(yig(b.map((s) => Math.max(0, s.qoldiq)))), ortiqcha: somga(yig(b.map((s) => Math.max(0, -s.qoldiq)))),
      avans: somga(yig(b.flatMap((s) => s.shartnoma.tolovlar.filter((x) => x.tur === 'avans').map(tolovTiyin)))),
    },
    sub: { soni: p.length, ...shSumma(p), tolov: somga(yig(p.map((s) => s.tolov))) },
  };
}

/** Shartnomalar farqi (REJA, haqiqiy foyda emas): ikkala tomonning hamma summasi ma'lum bo'lsagina; aks holda null. */
export function shartnomaFarqi(b: BuyurtmachiTomon, p: SubTomon): number | null {
  if (b.shartnoma == null || b.summasiz > 0 || p.summasiz > 0 || (p.soni > 0 && p.shartnoma == null)) return null;
  return somga(Math.round(b.shartnoma * 100) - Math.round((p.shartnoma ?? 0) * 100));
}
