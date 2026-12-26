/** Qamrovda qabul belgisi yo'q: belgi va MAVJUD F-3 imzolash oqimiga yo'l (yangi yozuv yo'li yo'q — Nakopitelniy sahifasidagi «F3 holati»). */
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';

export function QabulBelgisiz({ amal = true, obyektId }: { amal?: boolean; /** Qamrov bitta obyekt bo'lsa - sahifada shu obyekt tanlangan ochiladi (`?obyekt=`). */ obyektId?: number | null }) {
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]" data-testid="qabul-belgilanmagan">
      <span className="fz-chip fz-chip--warn">{t('qabul belgilanmagan')}</span>
      {amal && <Link to={obyektId ? `/admin/nakopitelniy?obyekt=${obyektId}` : '/admin/nakopitelniy'} className="text-accent underline" onClick={(e) => e.stopPropagation()}>{t('F-3 imzolangan deb belgilash')}</Link>}
    </span>
  );
}