/** Ajratish va marja uchun smeta qatorlari: `t2_daraxt` + transport usuli (`t2_qator`, view'da yo'q). */
import { sbT2DaraxtOl, type T2Qator } from '../../api/supabase';
import { transportBilan } from '../../api/t2-transport';
import { t } from '../../i18n/til';
import { DARAXT_USTUNLAR, type Qd } from './daraxt';

export async function ajratishDaraxtiOl(obyektId: number): Promise<{ ok: true; qatorlar: Qd[] } | { ok: false; error: string }> {
  const r = await sbT2DaraxtOl(obyektId, DARAXT_USTUNLAR);
  if (!r.ok) return { ok: false, error: r.error ? t(r.error) : t('Smeta yuklanmadi') };
  try {
    const q = await transportBilan(obyektId, (r.qatorlar ?? []) as T2Qator[]);
    return { ok: true, qatorlar: q.map((x) => ({ ...x, transport_usul: x.transport_usul ?? null })) as unknown as Qd[] };
  } catch {
    /* Transport belgisi o'qilmasa narx usullari transportni ikki marta hisoblashi mumkin — jim davom etilmaydi. */
    return { ok: false, error: t('Smeta yuklanmadi') };
  }
}