/** Raqam yonidagi kichik «qanday hisoblangan» izohi (klaviatura bilan ham ochiladi). */
import { t } from '../../i18n/til';

export function Qanday({ matn }: { matn: string }) {
  return (
    <details className="mt-1 text-[11px] text-text-mute" data-testid="qanday">
      <summary className="cursor-pointer underline decoration-dotted underline-offset-2">{t('qanday hisoblangan')}</summary>
      <p className="mt-0.5">{matn}</p>
    </details>
  );
}
