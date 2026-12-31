/**
 * F-2 da summa ≠ hajm × narx qatorlari, yordamchi tasdiqlash kartasi uchun (sahifada qatorlar allaqachon o'qilgan). Faqat o'qiydi.
 * null: farq yo'q. O'qilmasa jim o'tilmaydi: tekshirilmagani aytiladi.
 */
import { sbOqi } from './supabase';
import { aktQatorlariOl } from './f2-oylik-paket';
import { summaFarqlari, summaFarqMatni } from '../lib/f2-summa-farq';
import { t } from '../i18n/til';

export async function f2SummaFarqOl(obyektId: number, aktId: number): Promise<string | null> {
  try {
    const f = summaFarqlari((await aktQatorlariOl(obyektId, [aktId])).get(aktId) ?? []);
    if (!f.length) return null;
    const ids = f.slice(0, 5).flatMap((x) => (x.qatorId != null ? [x.qatorId] : []));
    const r = ids.length ? await sbOqi<{ id: number; nom: string | null }>({ jadval: 't2_qator', filtr: `obyekt_id=eq.${obyektId}&id=in.(${ids.join(',')})`, versiya: 'tarix', ustunlar: 'id,nom', limit: 5 }) : null;
    const nom = new Map((r?.ok ? r.qatorlar ?? [] : []).map((q) => [q.id, q.nom] as const));
    return summaFarqMatni(f, (id) => nom.get(id));
  } catch { return t('Qatorlar o‘qilmadi: summa hajm × narxga tengligi tekshirilmadi.'); }
}
