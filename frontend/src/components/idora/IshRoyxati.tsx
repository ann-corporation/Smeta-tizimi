/** «Bugun sizdan kutilmoqda»: qatorlar (nima, nechta, qancha pul) — butun qator bosiladi. Bo'sh, yuklanish va o'qilmagan manba holatlari alohida aytiladi. */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight } from 'lucide-react';
import { t } from '../../i18n/til';
import { Money } from '../../umumiy/ui/tizim';
import type { IshQatori, IshRoyxati as Royxat } from '../../lib/idora/ish-royxati';

export function IshRoyxati({ sarlavha, r, bosh, ichki, ost, qayta, testId }: {
  sarlavha: string; r: Royxat; bosh: string;
  /** Qator ichidagi tugmalar (masalan, xodim ismlari). Bor qatorda butun qator havola bo'lmaydi. */
  ichki?: (q: IshQatori) => ReactNode; ost?: ReactNode; qayta?: () => void; testId: string;
}) {
  return (
    <section className="flex flex-col gap-2" aria-label={sarlavha} data-testid={testId}>
      <h2 className="m-0 text-[15px] font-bold text-text">{sarlavha}</h2>
      {r.qatorlar.length > 0 && <ul className="m-0 flex list-none flex-col gap-2 p-0">{r.qatorlar.map((q) => {
        const qosh = ichki?.(q);
        const rang = q.ohang === 'ogir' ? 'bg-[var(--danger-soft)]' : 'bg-[var(--warn-soft)]';
        const tana = <>
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{q.matn}</span>
            {q.izoh && <span className="block text-[13px] text-text-dim">{q.izoh}</span>}
            {q.summa !== undefined && <span className="block text-[14px]"><b>{q.summa == null ? t('summasi noma’lum') : <Money value={q.summa} />}</b>{q.summaIzoh && <span className="text-[12px] text-text-dim"> {q.summaIzoh}</span>}</span>}</span>
          {q.soni !== undefined && <span className="shrink-0 text-[18px] font-semibold tabular-nums">{q.soni ?? '—'}</span>}</>;
        return (
          <li key={q.id} data-testid={`ish-${q.id}`} data-ohang={q.ohang} className={`rounded-[var(--radius-md)] text-text ${rang}`}>
            {q.yol && !qosh ? <Link to={q.yol} className="flex min-h-14 items-center gap-3 px-3 py-2">{tana}<ChevronRight size={18} aria-hidden="true" className="shrink-0" /></Link>
              : <div className="flex min-h-14 items-center gap-3 px-3 py-2">{tana}</div>}
            {qosh && <div className="flex flex-wrap gap-2 px-3 pb-3">{qosh}</div>}
          </li>);
      })}</ul>}
      {r.yuklanmoqda && <div role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} className="skel h-14 rounded-[var(--radius-md)]" />}
      {!r.yuklanmoqda && !r.qatorlar.length && !r.oqilmadi.length && <p className="m-0 flex min-h-14 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--ok-soft)] px-3 text-[15px] text-text"><CheckCircle2 size={20} aria-hidden="true" className="shrink-0 text-ok" />{bosh}</p>}
      {!r.yuklanmoqda && r.oqilmadi.length > 0 && <p role="alert" className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-text-dim">{t('O‘qib bo‘lmadi, shuning uchun bu yerda ko‘rinmaydi: {x}.', { x: r.oqilmadi.join(', ') })}
        {qayta && <button type="button" className="fz-btn fz-btn--sm min-h-11" onClick={qayta}>{t('Qayta urinish')}</button>}</p>}
      {ost}
    </section>
  );
}
