/** Server javobi shakli: ekran ham, yordamchi ham shu tekshiruvdan o'tkazadi. Mos kelmasa null (chaqiruvchi xato beradi, bo'sh ro'yxat emas). */
import type { NarxTarixiXom, TannarxObyektXom, TannarxXom } from './turlar';

const ob = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const royxat = (x: unknown): x is Record<string, unknown>[] => Array.isArray(x) && x.every(ob);

export function tannarxTekshir(x: unknown): TannarxXom | null {
  if (!ob(x) || x.ok !== true || typeof x.boshlanmagan_soni !== 'number' || !royxat(x.obyektlar)) return null;
  return x.obyektlar.every((o) => typeof o.obyekt_id === 'number' && royxat(o.oylar) && ob(o.xarajat_kesim) && ob(o.bekor_qilingan) && ob(o.omborda) && (o.qoldiq === null || ob(o.qoldiq))) ? x as unknown as TannarxXom : null;
}
export function tannarxObyektTekshir(x: unknown): TannarxObyektXom | null {
  if (!ob(x) || x.ok !== true || typeof x.obyekt_id !== 'number' || !royxat(x.materiallar) || !royxat(x.yopilgan) || !royxat(x.chiqim)) return null;
  if (!x.materiallar.every((m) => Array.isArray(m.razdellar) && royxat(m.oylar))) return null;
  const q = x.qoldiq;
  if (q !== null && (!ob(q) || !ob(q.paket) || !ob(q.paket.qoldiq) || !ob(q.paket.qoldiq.malum) || !ob(q.paket.qoldiq.nomalum) || !royxat(q.paket.resurslar) || !royxat(q.paket.nomalum_resurslar))) return null;
  return x as unknown as TannarxObyektXom;
}
export function narxTarixiTekshir(x: unknown): NarxTarixiXom | null {
  return ob(x) && x.ok === true && royxat(x.kuzatuvlar) && royxat(x.kirimlar) && royxat(x.smeta) && royxat(x.lugat) && typeof x.kuzatuv_jami === 'number' && typeof x.kirim_jami === 'number' ? x as unknown as NarxTarixiXom : null;
}
