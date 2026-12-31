/**
 * bir-marta.ts — ikki marta bosish yoki javobi yo'qolgan so'rovni qayta yuborish ikkinchi yozuv ochmaydi: bir xil mazmunli yozuv
 * bitta operation_id bilan ketadi (muvaffaqiyatdan keyin 5 s saqlanadi); hali javobi kelmagan bo'lsa — o'sha so'rovning o'zi kutiladi.
 */
import { yangiOperationId } from '../../api/supabase';
import {
  hseBekor, hseChoraYoz, hseGuvohnomaYoz, hseHodisaYoz, hseNaryadAmal, hseNaryadYoz, hseOk, hseSizYoz, type HseKengYoz,
} from '../../api/t2-hse';
import { hseXabarYoz } from '../../api/t2-hse-xabar';

const kutilmoqda = new Map<string, { op: string; p?: Promise<HseKengYoz> }>();
const bir = <A extends unknown[]>(nom: string, fn: (kid: number, op: string, ...a: A) => Promise<HseKengYoz>) => async (kid: number, ...a: A): Promise<HseKengYoz> => {
  const kalit = JSON.stringify([nom, kid, a]);
  const e = kutilmoqda.get(kalit) ?? { op: yangiOperationId() };
  kutilmoqda.set(kalit, e);
  if (e.p) return e.p;
  e.p = fn(kid, e.op, ...a);
  try {
    const x = await e.p;
    if (hseOk(x)) setTimeout(() => { if (kutilmoqda.get(kalit) === e) kutilmoqda.delete(kalit); }, 5000);
    return x;
  } finally { e.p = undefined; }
};

export const choraYoz = bir('chora', hseChoraYoz);
export const naryadYoz = bir('naryad', hseNaryadYoz);
export const sizYoz = bir('siz', hseSizYoz);
export const guvohnomaYoz = bir('guvohnoma', hseGuvohnomaYoz);
export const hodisaYoz = bir('hodisa', hseHodisaYoz);
export const bekorYoz = bir('bekor', hseBekor);
/** Xavf xabaridan hodisa: hodisa va bog' bitta operatsiya, takror bosish ikkinchi hodisa ochmaydi. */
export const xabardanHodisa = bir('xabar-hodisa', (kid, op, yozuvId: number, hodisa: Record<string, unknown>) => hseXabarYoz(kid, op, yozuvId, 'hodisa', { hodisa }));
/** Naryad amali versiyaga bog'liq: boshqa versiyadagi o'sha amal — yangi yozuv. */
export const naryadAmal = (versiya: number) => bir(`naryad-amal:${versiya}`, hseNaryadAmal);
