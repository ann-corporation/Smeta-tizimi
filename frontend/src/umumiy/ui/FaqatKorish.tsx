import type { ReactNode } from 'react';
import { Eye } from 'lucide-react';
import { t } from '../../i18n/til';
import { useRuxsat } from '../kontekst/useRuxsat';

/** Sahifa to‘liq «faqat ko‘rish» rejimida (yozish boshqaruvlari yashirilgan) ekanini bildiradigan kichik belgi. */
export function FaqatKorish() {
  return <span className="fz-chip inline-flex items-center gap-1" data-testid="faqat-korish"><Eye size={13} aria-hidden="true" /> {t('faqat ko‘rish')}</span>;
}

/** Ichidagi yozish boshqaruvi faqat shu huquq bilan ko‘rinadi (yakuniy to‘siq serverda). */
export function Yozadi({ kod, children }: { kod: string; children: ReactNode }) {
  return useRuxsat(kod) ? <>{children}</> : null;
}
