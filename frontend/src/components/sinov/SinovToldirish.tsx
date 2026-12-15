import { t } from '../../i18n/til';
import { SinovIzoh } from './SinovIzoh';
import { adminHavola } from '../../lib/sayt/rekvizit';

/**
 * Sinov rejimida «Token sotib olish» o'rniga: onlayn to'lov (Payme/Click), bank o'tkazmasi va schet yopiq.
 * Tokenni administrator (superadmin) qo'lda beradi. Funksiyalar o'chirilmagan: `rejim: "ishchi"` bo'lganda qaytadi.
 */
export function SinovToldirish() {
  const h = adminHavola();
  return (
    <div className="mt-3 space-y-2 text-[13px]" data-testid="sinov-toldirish">
      <p className="fz-note fz-note--info">{t("Hozir xizmat sinov rejimida: onlayn toʻlov va bank schet yopiq. Qoʻshimcha token kerak boʻlsa, administratorga yozing — tokenni qoʻlda hisobingizga yozadi.")}</p>
      <SinovIzoh className="text-text-dim" />
      {h && <a className="fz-btn fz-btn--primary" href={h} target="_blank" rel="noopener" data-testid="sinov-admin-havola">{t('Administratorga yozish')}</a>}
    </div>
  );
}
