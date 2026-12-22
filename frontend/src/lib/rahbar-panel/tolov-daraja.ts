/**
 * To'lov qaysi DARAJADA yozilgani (M-08). Obyekt qatorida `tolangan_foiz`/`qarz` null bo'lsa, bu «to'lov yo'q» degani emas:
 * to'lov shartnoma darajasida (t2_tolov_taqsimot obyektga taqsimlanmagan) yozilgan bo'lishi mumkin.
 * Bu yerda hisob YO'Q: son `RahbarPanel.shartnomalar[].tolangan` dan o'zgarmay olinadi; taqsimlanmaydi, bo'linmaydi.
 */
import type { RahbarObyekt, RahbarPanel } from '../../api/t2-rahbar-panel';

export type TolovDaraja =
  | { daraja: 'obyekt' }
  | { daraja: 'shartnoma'; shartnomaId: number; raqam: string | null; summa: number }
  | { daraja: 'yoq' };

export function tolovDaraja(o: RahbarObyekt, shartnomalar: RahbarPanel['shartnomalar'] | undefined): TolovDaraja {
  if (o.tolangan != null || o.tolangan_foiz != null) return { daraja: 'obyekt' };
  const sh = o.shartnoma ? (shartnomalar ?? []).find((s) => s.id === o.shartnoma?.id) : undefined;
  if (sh && sh.tolangan != null) return { daraja: 'shartnoma', shartnomaId: sh.id, raqam: sh.raqam, summa: sh.tolangan };
  return { daraja: 'yoq' };
}
