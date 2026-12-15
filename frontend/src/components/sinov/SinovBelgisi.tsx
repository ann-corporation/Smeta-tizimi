import { t } from '../../i18n/til';
import { SINOV_REJIMI } from '../../lib/sayt/rekvizit';

/** Kichik doimiy «Sinov rejimi (beta)» belgisi: ilova sarlavhasi va ochiq sahifalarda. Faqat `rejim: "sinov"` (public/kompaniya-rekvizit.json) bo'lganda ko'rinadi. */
export function SinovBelgisi({ className = '' }: { className?: string }) {
  if (!SINOV_REJIMI) return null;
  return <span data-testid="sinov-belgisi" className={`fz-stamp fz-stamp--warn ${className}`} title={t("Bepul sinov (beta) rejimi: xizmat \"mavjud holida\" beriladi")}>{t('Sinov rejimi (beta)')}</span>;
}
