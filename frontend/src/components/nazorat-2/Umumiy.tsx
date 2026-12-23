import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { t } from '../../i18n/til';

/** Uchala ko'rinish uchun bir xil bosh qism: xulosa, rasm (children), izoh, bitta ish. */
export function Xulosa({ bosh, ikkinchi, izohlar, birinchi, testId, children }: { bosh: string; ikkinchi: string | null; izohlar: string[]; birinchi: { matn: string; amal: string; yol: string } | null; testId: string; children?: ReactNode }) {
  return (
    <section className="fz-panel mb-4" data-testid={testId}>
      <h2 className="text-[20px] font-bold leading-snug md:text-[24px]">{bosh}</h2>
      {children}
      {ikkinchi && <p className="text-[14px]">{ikkinchi}</p>}
      {birinchi && <div className="flex flex-wrap items-center gap-2 text-[13px]"><span className="min-w-0 break-words">{t('Birinchi ish: {nom}', { nom: birinchi.matn })}</span>
        <Link className="fz-btn fz-btn--primary fz-btn--sm" to={birinchi.yol}>{birinchi.amal}<ArrowRight aria-hidden="true" /></Link></div>}
      {izohlar.length > 0 && <details className="text-[12.5px] text-warn"><summary className="min-h-[32px] cursor-pointer">{t('Hisob to‘liq emas: {n} ta sabab', { n: izohlar.length })}</summary><ul className="m-0 list-none p-0" data-testid={`${testId}-izoh`}>{izohlar.map((i) => <li key={i} className="py-0.5">{i}</li>)}</ul></details>}
    </section>
  );
}

export function Sahna({ testId, children }: { testId: string; children: ReactNode }) {
  return <div className="h-full overflow-y-auto p-3 md:p-6" data-testid={testId}><div className="mx-auto max-w-[900px]">{children}</div></div>;
}
