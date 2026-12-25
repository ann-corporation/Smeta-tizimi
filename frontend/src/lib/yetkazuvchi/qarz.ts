/**
 * «Mening qarzdorligim» — xaridor bo'yicha (sof). Manba: t2_yet_tolov_holati_v1 (qabul qilingan buyurtmalar).
 * Qarz va to'lov SHARTNOMA darajasida keladi: bitta shartnoma ikki buyurtmada takrorlansa bir marta olinadi.
 * Xaridor ko'rsatmagan yoki shartnoma yo'q bo'lsa — null va sabab (0 emas).
 */
import { yigindi2Qatiy } from '../hisob-yadro';
import type { TolovHolatiQator } from '../../api/t2-buyurtma';

export type XaridorQarzi = {
  xaridorId: number; nom: string; buyurtmalar: number; qabul: number | null; tolangan: number | null; qarz: number | null; sabab: string | null;
};

export function xaridorQarzlari(qatorlar: readonly TolovHolatiQator[]): XaridorQarzi[] {
  const guruh = new Map<number, TolovHolatiQator[]>();
  for (const q of qatorlar) guruh.set(q.xaridor_kompaniya_id, [...(guruh.get(q.xaridor_kompaniya_id) ?? []), q]);
  return [...guruh.entries()].map(([xaridorId, rs]): XaridorQarzi => {
    const asos = { xaridorId, nom: rs[0].xaridor_nom, buyurtmalar: rs.length };
    const bosh = (sabab: string): XaridorQarzi => ({ ...asos, qabul: null, tolangan: null, qarz: null, sabab });
    if (rs.some((r) => !r.ruxsat)) return bosh('Xaridor to‘lov holatini sizga ochmagan');
    if (rs.some((r) => r.shartnoma_id == null)) return bosh('Buyurtma shartnomaga bog‘lanmagan — xaridor qabulni yakunlamagan');
    const bitta = [...new Map(rs.map((r) => [r.shartnoma_id, r])).values()];
    const jami = (f: (r: TolovHolatiQator) => number | null) => yigindi2Qatiy(bitta.map(f));
    const qarz = jami((r) => r.qarz_qqs_bilan);
    return { ...asos, qabul: yigindi2Qatiy(rs.map((r) => r.qabul_qqs_bilan)), tolangan: jami((r) => r.tolangan_qqs_bilan), qarz, sabab: qarz == null ? 'Qarz asosi yozilmagan' : null };
  });
}
