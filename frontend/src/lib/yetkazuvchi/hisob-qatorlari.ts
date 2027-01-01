/**
 * «Счёт на оплату» qaysi miqdordan chiqishi (egasi qarori, 2026-12-31): qabul qilingan miqdordan. Qabulgacha hujjat dastlabki, buyurtma miqdorida.
 * Qoida yetkazuvchi qarzi (t2_yet_qarz_v1) bilan aynan bir xil: yakuniy yoki qisman qabul, 0 dan ko'p, shikastlanmagan qatorlar.
 * Shu sabab hisob summasi «Qarz» bo'limidagi summaga teng, yetkazuvchiga mol qaytsa ikkalasi birga kamayadi.
 */
import type { BuyurtmaTafsilot } from '../../api/t2-buyurtma';
import type { BuyurtmaHolat } from './buyurtma-holat';

export const qabulQilingan = (h: BuyurtmaHolat): boolean => h === 'qabul_qilindi_yakuniy' || h === 'qisman';

type Qator = BuyurtmaTafsilot['qatorlar'][number];
export type HisobQatorlari = {
  yakuniy: boolean; qatorlar: Array<Qator & { hisobMiqdor: number }>;
  /** ekranda aytiladigan holat (chop etilmaydi) */ eslatma: 'qabul_kutilmoqda' | 'nizo' | 'miqdor_yozilmagan' | 'farq' | 'qabul_nol' | null;
};

export function hisobQatorlari(holat: BuyurtmaHolat, qatorlar: readonly Qator[]): HisobQatorlari {
  const dastlabki = (eslatma: HisobQatorlari['eslatma']): HisobQatorlari => ({ yakuniy: false, qatorlar: qatorlar.map((x) => ({ ...x, hisobMiqdor: x.miqdor })), eslatma });
  if (holat === 'nizo') return dastlabki('nizo');
  if (!qabulQilingan(holat)) return dastlabki('qabul_kutilmoqda');
  /* Xaridor miqdor yozmagan: qabul 0 deb ham, to'liq deb ham taxmin qilinmaydi. */
  if (!qatorlar.some((x) => x.qabul_miqdor != null)) return dastlabki('miqdor_yozilmagan');
  const olingan = qatorlar.flatMap((x) => (x.qabul_miqdor != null && x.qabul_miqdor > 0 && x.qabul_holat !== 'shikast' ? [{ ...x, hisobMiqdor: x.qabul_miqdor }] : []));
  const farq = olingan.length !== qatorlar.length || olingan.some((x) => x.hisobMiqdor !== x.miqdor);
  return { yakuniy: true, qatorlar: olingan, eslatma: olingan.length === 0 ? 'qabul_nol' : farq ? 'farq' : null };
}
