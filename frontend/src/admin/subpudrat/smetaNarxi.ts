/**
 * Topshirilgan qatorning smeta birlik narxi: qatorda narx bo'lmasa (ish qatori) — resurslari summasi / hajmi.
 * Biror resurs narxsiz bo'lsa null qoladi (0 emas).
 */
import type { SubTopshiriq } from '../../api/t2-sub';
import { daraxtQur, smetaSummasi, type Qd } from './daraxt';

export function smetaNarxiBilan(topshiriqlar: SubTopshiriq[], qatorlar: Qd[]): SubTopshiriq[] {
  if (!topshiriqlar.some((x) => x.smeta_narx == null)) return topshiriqlar;
  const d = daraxtQur(qatorlar);
  return topshiriqlar.map((x) => {
    const q = x.smeta_narx == null ? d.id.get(x.qator_id) : undefined;
    if (!q || !((q.hajm ?? 0) > 0)) return x;
    const s = smetaSummasi(d, q);
    return s == null ? x : { ...x, smeta_narx: s / (q.hajm as number) };
  });
}
