/**
 * api/t2-davalcheskiy.ts — давальческие materiallar hujjatlari uchun smeta o'qish (faqat o'qish, NARXSIZ).
 * M-29 kirishi uchun kerak qatorlar: ish (bl) va resurs (rs/mat/ob). Bo'lim (rz) qatorlari o'qilmaydi: ba'zi obyektlarda 26 000 qator bor.
 * `narx`/`summa` ustunlari so'ralmaydi — buyurtmachi materiali pudratchining F-2 puliga kirmaydi. t2_daraxt bazada faqat faol versiyani beradi.
 */
import { sbOqi, type SbJavob, type SbSoro } from './supabase';
import { t2ToliqOqiParallel } from './t2-toliq-oqish';
import type { M29SmetaQator } from '../lib/m29';

export const DAVALCHESKIY_USTUNLAR = 'id,ota_id,tur,kod,nom,birlik,hajm,norma,kat,tartib';

type Xom = Omit<M29SmetaQator, 'narx'>;
const SHAKL_XATO = 'Smeta javobi noto‘g‘ri shaklda.';

/** Server javobi tekshiruvi (API chegarasi): ro'yxat massiv bo'lmasa — "bo'sh smeta" emas, xato. */
const tekshirilganOqi = async (s: SbSoro): Promise<SbJavob<Xom>> => {
  const r = await sbOqi<Xom>(s);
  return r.ok && !Array.isArray(r.qatorlar) ? { ok: false, error: SHAKL_XATO, qatorlar: [] } : r;
};

/** M-29 hisobi kutadigan shakl; narx doim null (bu hujjatlarda narx yo'q). */
export async function davalcheskiySmetaOl(obyektId: number): Promise<{ ok: boolean; qatorlar?: M29SmetaQator[]; error?: string }> {
  const r = await t2ToliqOqiParallel<Xom>(tekshirilganOqi, {
    jadval: 't2_daraxt', filtr: `obyekt_id=eq.${obyektId}&tur=in.(bl,rs,mat,ob)`, ustunlar: DAVALCHESKIY_USTUNLAR, tartib: 'id.asc', limit: 200000,
  }, 'id');
  if (!r.ok || r.toliq === false || !Array.isArray(r.qatorlar)) return { ok: false, error: r.error || 'Smeta qatorlari to‘liq o‘qilmadi.' };
  return { ok: true, qatorlar: r.qatorlar.map((q) => ({ ...q, narx: null })) };
}
