/** Yuklash xatosi: server aytgan haqiqiy sabab va «Qayta urinish» — «ma'lumot yo'q» bilan aralashmaydi. */
import { t } from '../../i18n/til';
import { tugma } from './tomon-yordam';

export function YuklashXatosi({ xato, qayta, rol = 'alert' }: { xato: string; qayta: () => void; rol?: 'alert' | 'status' }) {
  return (
    <div role={rol} data-testid="yuklash-xatosi" className="fz-note fz-note--danger flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1">{t('Ma’lumot yuklanmadi')}: {t(xato)}</span>
      <button type="button" className={tugma} onClick={qayta}>{t('Qayta urinish')}</button>
    </div>
  );
}
