import { t } from '../../i18n/til';
import { OGIR_TIMEOUT_XABAR, ogirTimeoutmi } from '../../lib/og-ir-rpc-navbat';

/**
 * Og'ir panel xatosi: bo'sh/cheksiz spinner o'rniga aniq xabar + «Qayta urinish». Timeout bo'lsa — standart xabar;
 * boshqa xatoda — `xato` matni yoki umumiy matn. Qayta urinish FAQAT foydalanuvchi bosganda (avtomatik bo'ron yo'q).
 */
export function OgirSorovXato({ xato, onQayta, yuklanmoqda = false, nom }: { xato?: unknown; onQayta: () => void; yuklanmoqda?: boolean; nom?: string }) {
  const matn = ogirTimeoutmi(xato) ? t(OGIR_TIMEOUT_XABAR)
    : (typeof xato === 'string' && xato) || (xato instanceof Error && xato.message) || t('Ma’lumot yuklanmadi.');
  return (
    <div role="alert" data-testid={nom ? `og-ir-xato-${nom}` : 'og-ir-xato'} className="flex flex-wrap items-center gap-2 rounded border border-warning/40 px-3 py-2 text-[13px] text-text-dim">
      <span>{matn}</span>
      <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={yuklanmoqda} onClick={onQayta}>{t('Qayta urinish')}</button>
    </div>
  );
}
