import { t } from '../../i18n/til';
import { SINOV_REJIMI } from '../../lib/sayt/rekvizit';

/** Kichik doimiy «Sinov rejimi (beta)» belgisi: ilova sarlavhasi va ochiq sahifalarda. Faqat `rejim: "sinov"` (public/kompaniya-rekvizit.json) bo'lganda ko'rinadi.
 * `ixcham` — tor sarlavhada (telefon) qisqa «Beta» ko'rinadi (CSS: .sinov-tola / .sinov-qisqa). */
export function SinovBelgisi({ className = '', ixcham = false }: { className?: string; ixcham?: boolean }) {
  if (!SINOV_REJIMI) return null;
  const matn = t('Sinov rejimi (beta)');
  return <span data-testid="sinov-belgisi" className={`fz-stamp fz-stamp--warn ${className}`} title={t("Bepul sinov (beta) rejimi: xizmat \"mavjud holida\" beriladi")}>{ixcham ? <><span className="sinov-tola">{matn}</span><span className="sinov-qisqa" aria-hidden="true">{t('Beta')}</span></> : matn}</span>;
}
