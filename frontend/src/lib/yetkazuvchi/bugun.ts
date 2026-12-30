/**
 * Yetkazuvchi «Bugun» hisobi (sof funksiyalar): kelgan so'rovlar, takliflar natijasi, buyurtmalar navbati.
 * Raqamlar serverdan kelgan qatorlardan sanaladi; pul bu yerda hisoblanmaydi (yagona hisob yadrosi qoidasi).
 */
import type { BuyurtmaRoyxatQator } from '../../api/t2-buyurtma';
import { IJROCHI_QADAM, buyurtmaYakunlandi } from './buyurtma-holat';

export { sorovHisobi, type SorovHisobi } from './sorov-hisobi';

export type BuyurtmaHisobi = {
  /** Mening qadamim kerak: yuborildi (qabul), qabul qilindi (boshlash), bajarilmoqda (tayyor), tayyor (topshirish). */
  harakatKerak: BuyurtmaRoyxatQator[];
  /** Topshirdim: xaridor qabul qilishini kutyapman. */
  qabulKutilmoqda: BuyurtmaRoyxatQator[];
  /** Xaridor qabul qilgan (qisman ham): pul/hisob-faktura bosqichi. */
  qabulQilingan: BuyurtmaRoyxatQator[];
  nizo: BuyurtmaRoyxatQator[];
  yakunlangan: number;
};

export function buyurtmaHisobi(qatorlar: readonly BuyurtmaRoyxatQator[]): BuyurtmaHisobi {
  const r: BuyurtmaHisobi = { harakatKerak: [], qabulKutilmoqda: [], qabulQilingan: [], nizo: [], yakunlangan: 0 };
  for (const b of qatorlar) {
    if (IJROCHI_QADAM[b.holat]) r.harakatKerak.push(b);
    else if (b.holat === 'topshirildi') r.qabulKutilmoqda.push(b);
    else if (b.holat === 'qabul_qilindi_yakuniy' || b.holat === 'qisman') r.qabulQilingan.push(b);
    else if (b.holat === 'nizo') r.nizo.push(b);
    if (buyurtmaYakunlandi(b.holat)) r.yakunlangan += 1;
  }
  return r;
}
