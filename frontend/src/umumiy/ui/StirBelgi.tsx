import { BadgeCheck } from 'lucide-react';
import { t } from '../../i18n/til';

/** Kompaniya STIR tekshiruvi holati (baza: t2_kompaniya.stir_holat). Yagona belgi — kompaniya nomi ko'rinadigan HAR joyda shu ishlatiladi. */
export type StirHolat = 'tasdiqlanmagan' | 'kutilmoqda' | 'tasdiqlangan' | 'rad';

export const STIR_NOMI: Readonly<Record<StirHolat, string>> = {
  tasdiqlanmagan: 'STIR tasdiqlanmagan',
  kutilmoqda: 'STIR tekshirilmoqda',
  tasdiqlangan: 'tasdiqlangan',
  rad: 'STIR rad etilgan',
};

/** `hammasi=false` (sukut): faqat «tasdiqlangan ✓» chiqadi (ro'yxat/katalog). `hammasi`: profilda har holat. */
export function StirBelgi({ holat, hammasi = false }: { holat?: string | null; hammasi?: boolean }) {
  if (!holat || !(holat in STIR_NOMI)) return null;
  const h = holat as StirHolat;
  if (h === 'tasdiqlangan') {
    return <span className="fz-chip fz-chip--accent ml-1.5 inline-flex items-center gap-1" data-testid="stir-belgi" title={t('Kompaniya STIR i tekshirilgan')}><BadgeCheck size={12} aria-hidden="true" />{t(STIR_NOMI[h])} ✓</span>;
  }
  if (!hammasi) return null;
  return <span className="fz-chip ml-1.5" data-testid="stir-belgi">{t(STIR_NOMI[h])}</span>;
}
