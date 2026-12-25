import { Link, useInRouterContext } from 'react-router-dom';
import type { DublikatTolov } from '../../api/t2-tolov-dublikat';
import { t } from '../../i18n/til';

/** Saqlash oldidan topilgan o'xshash to'lovlar — har biri o'z hujjatiga havola bilan. */
export function TolovDublikatRoyxati({ royxat }: { royxat: readonly DublikatTolov[] }) {
  const router = useInRouterContext();
  if (royxat.length === 0) return null;
  return (
    <ul role="status" className="m-0 list-none space-y-0.5 p-0 text-[12.5px] text-warn">
      {royxat.map((x) => {
        const matn = `${t('Mavjud to‘lov')}: ${x.sana ? x.sana.split('-').reverse().join('.') : '—'} · ${x.summa == null ? '—' : x.summa.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}${x.hujjat_raqam ? ` · ${x.hujjat_raqam}` : ''}`;
        return <li key={x.id}>{router ? <Link to={`/admin/moliya?tab=tolov&tolov=${x.id}`} className="text-accent underline">{matn}</Link> : matn}</li>;
      })}
    </ul>
  );
}
