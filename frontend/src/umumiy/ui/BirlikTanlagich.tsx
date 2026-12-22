import { t } from '../../i18n/til';
import { BIRLIKLAR, BIRLIK_OILALAR, ESKI_BIRLIK_KODLARI, birlikTopish } from '../../lib/birlik/reestr';

/**
 * O'lchov birligi tanlagichi (yagona lug'atdan). Qiymat — birlik KODI (m, m2, tonna …; eski saqlangan kodlar o'zgarmagan).
 * Birinchi guruh «Ko‘p ishlatiladigan» (eski 13 kod), keyin oilalar bo'yicha. Lug'atda yo'q eski qiymat ham ko'rinib turadi.
 */
export function BirlikTanlagich({ qiymat, onChange, className, ariaLabel, disabled }: {
  qiymat: string; onChange: (kod: string) => void; className?: string; ariaLabel?: string; disabled?: boolean;
}) {
  const nom = (kod: string) => { const b = birlikTopish(kod); return b ? `${t(b.uz)} (${b.belgi.uz})` : kod; };
  return (
    <select className={className} aria-label={ariaLabel ?? t('Birlik')} value={qiymat} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {qiymat && !birlikTopish(qiymat) && <option value={qiymat}>{qiymat}</option>}
      <optgroup label={t('Ko‘p ishlatiladigan')}>
        {ESKI_BIRLIK_KODLARI.map((k) => <option key={`k:${k}`} value={k}>{nom(k)}</option>)}
      </optgroup>
      {BIRLIK_OILALAR.map((o) => (
        <optgroup key={o.kod} label={t(o.uz)}>
          {BIRLIKLAR.filter((b) => b.oila === o.kod && !ESKI_BIRLIK_KODLARI.includes(b.kod)).map((b) => <option key={b.kod} value={b.kod}>{nom(b.kod)}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
