import { Link, useInRouterContext } from 'react-router-dom';
import { t } from '../../i18n/til';
import { yozuvYol } from '../../lib/buxgalteriya/hisob';
import type { Mavjud } from './yozTasdiqBilan';

/** Dublikat ogohlantirishidagi mavjud yozuvlar — havola bilan (oyna yopilgandan keyin ham ko'rinadi). */
export function MavjudYozuvlar({ royxat }: { royxat: readonly Mavjud[] }) {
  const router = useInRouterContext();
  if (royxat.length === 0) return null;
  return (
    <div role="status" className="text-[12.5px] text-warn">
      {t('Mavjud yozuv')}:{' '}
      {royxat.map((x, i) => {
        const yol = yozuvYol(x.manba_tur ?? '', x.manba_id);
        const matn = x.hujjat ?? `#${x.manba_id ?? '—'}`;
        return <span key={`${x.manba_tur}:${x.manba_id}`}>{i > 0 ? '; ' : ''}{yol && router ? <Link to={yol} className="text-accent underline">{matn}</Link> : matn}</span>;
      })}
    </div>
  );
}
