/**
 * Uzoq yuklanish holati: jim kulrang quti o'rniga NIMA yuklanayotgani va necha soniya o'tgani ko'rinadi;
 * `UZOQ_SONIYA` dan keyin «odatdagidan uzoq» deb aytiladi.
 */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';

export const UZOQ_SONIYA = 8;

export function YuklanishHolati({ nima, className = '' }: { nima: string; className?: string }) {
  const [soniya, setSoniya] = useState(0);
  useEffect(() => {
    const boshi = Date.now();
    const i = setInterval(() => setSoniya(Math.floor((Date.now() - boshi) / 1000)), 1000);
    return () => clearInterval(i);
  }, []);
  return (
    <div role="status" data-testid="yuklanish-holati" className={`flex flex-col gap-2 ${className}`}>
      <p className="m-0 text-[14px] font-semibold text-text">{nima} {t('Yuklanmoqda… {n} s', { n: soniya })}</p>
      {soniya >= UZOQ_SONIYA && <p className="m-0 text-[13px] text-warn">{t('Odatdagidan uzoq davom etyapti. Server band bo‘lishi mumkin — kuting, ma’lumot kelishi bilan o‘zi ochiladi.')}</p>}
      <div className="skel min-h-[180px] flex-1 rounded-[var(--radius-md)]" aria-hidden="true" />
    </div>
  );
}
