/**
 * Subpudratda topshirish, yuborish, qabul va kelishuv — rahbar yoki PTO ishi (server ham shuni tekshiradi). Prorab va dala xodimiga
 * rad etiladigan tugma o'rniga kim bajarishi aytiladi. `jim` — izohsiz yashirish (bir ekranda izoh bir marta chiqsin).
 */
import type { ReactNode } from 'react';
import { t } from '../../i18n/til';
import { subBoshqaraOladi } from '../../lib/subpudratchi/ruxsat';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';

export function useSubBoshqaradi(): boolean {
  const { joriy, superadmin } = useKompaniya();
  return subBoshqaraOladi(joriy?.rol, superadmin);
}

export function FaqatBoshqaruv({ children, jim = false }: { children: ReactNode; jim?: boolean }) {
  if (useSubBoshqaradi()) return <>{children}</>;
  return jim ? null : <span className="text-[12.5px] text-text-mute">{t('Buni kompaniya rahbari yoki PTO bajaradi.')}</span>;
}
