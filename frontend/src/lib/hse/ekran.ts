/**
 * ekran.ts — HseKengaytma ekranining turlari va sof tekshiruvlari (komponentdan tashqarida).
 */
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { hseOk, hseXato, type HseKengYoz } from '../../api/t2-hse';
import type { naryadAmal } from './bir-marta';
import type { HseKengaytma, HseNaryad } from './kengaytma';
import type { KengHujjatKirish, KengHujjatTuri } from './kengaytma-hujjat';
import type { HseBolim } from '../../admin/hr/HseKengaytma';
import type { MehnatHavola } from '../../admin/hr/HrMehnat';

export type Props = {
  kid: number; kompaniyaNom: string; bolim: HseBolim; obyektId: number | null; obyektNomi: string;
  data: HseKengaytma | null; qollanmagan: boolean; xato: string | null; qayta: () => Promise<void>;
  /** Havoladan kelgan boshlang'ich holat (obyekt, xodim, yangi shakl, xavf xabari). */
  havola?: MehnatHavola | null;
};
export type Ichki = Props & { data: HseKengaytma };
export type Yuklash = (tur: KengHujjatTuri, k: Omit<KengHujjatKirish, 'tashkilot' | 'obyekt' | 'bugun' | 'odamlar'>, sabab: string) => Promise<void>;
export type NaryadKartaProps = { n: HseNaryad; data: HseKengaytma; kid: number; qayta: () => Promise<void>; qollanmagan: boolean; yuklash: Yuklash };
export type NaryadAmalTuri = Parameters<ReturnType<typeof naryadAmal>>[2];
export type NaryadAmalQoshimcha = Parameters<ReturnType<typeof naryadAmal>>[3];

/** Saqlash natijasi: muvaffaqiyat — toast + qayta yuklash; aks holda odam tilidagi xato. */
export async function natija(r: HseKengYoz, okMatn: string, qayta: () => Promise<void>): Promise<boolean> {
  if (hseOk(r)) { toast(t(okMatn), 'ok'); await qayta(); return true; }
  toast(t(hseXato(r)), 'danger', undefined, 8000);
  return false;
}

/** Ismlardan birortasi yozilmagan (2 belgidan qisqa). */
export const ismQisqa = (...ismlar: string[]): boolean => ismlar.some((x) => x.trim().length < 2);
/** СИЗ soni butun 1..100 bo'lishi kerak. */
export const sizSoniXato = (qatorlar: ReadonlyArray<{ soni: string }>): boolean =>
  qatorlar.some((x) => !/^\d+$/.test(x.soni) || Number(x.soni) < 1 || Number(x.soni) > 100);
/** Muddati yaqini birinchi; muddatsizlar oxirida. */
export const muddatTartib = (a: { amalGacha: string | null }, b: { amalGacha: string | null }): number =>
  (a.amalGacha ?? '9999') < (b.amalGacha ?? '9999') ? -1 : 1;
