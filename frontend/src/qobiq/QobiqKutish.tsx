/** Qobiq ramkasi (sessiya hali noma'lum) va «server sekin» tasmasi: ekran hech qachon bo'sh turmaydi. */
import { useMavzu } from '../umumiy/ui/Mavzu';
import { useEffect, useState } from 'react';
import { useIsFetching } from '@tanstack/react-query';
import { SahifaYuklanmoqda } from '../umumiy/ui/SahifaYuklanmoqda';
import { t } from '../i18n/til';

/** Shuncha soniyadan keyin kutish haqida aytiladi. */
export const SEKIN_BOSHLANADI = 2;

export function SekinTasma() {
  const kutyapti = useIsFetching({ queryKey: ['sessiya'] }) + useIsFetching({ queryKey: ['men'] }) > 0;
  const [soniya, setSoniya] = useState(0);
  useEffect(() => {
    setSoniya(0);
    if (!kutyapti) return;
    const boshi = Date.now();
    const iv = window.setInterval(() => setSoniya(Math.floor((Date.now() - boshi) / 1000)), 1000);
    return () => window.clearInterval(iv);
  }, [kutyapti]);
  if (!kutyapti || soniya < SEKIN_BOSHLANADI) return null;
  return <div role="status" data-testid="qobiq-sekin" className="flex-shrink-0 border-b border-border bg-surface-2 px-3 py-1.5 text-center text-[13px] text-text">{t('Server sekin javob beryapti… {n} s', { n: soniya })}</div>;
}

/** Keshsiz birinchi ochilish: qobiqning shakli darhol, ma'lumot joylari skelet. */
export function QobiqSkelet() {
  /* Mavzu birinchi chizishdan: atributsiz Variant A tokenlari yorug' bo'ladi (qorong'i ilovada oq miltillash). */
  const mavzu = useMavzu().amaldagi === 'ganch' ? 'ganch' : 'tun';
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg text-text" data-testid="qobiq-skelet" data-variant="a" data-mavzu={mavzu} data-qobiq="">
      <header className="flex h-14 flex-shrink-0 items-center gap-3 border-b border-border bg-surface px-3 md:px-4">
        <span aria-hidden="true" className="hidden h-8 w-8 flex-none items-center justify-center rounded-[10px] bg-accent text-[15px] font-extrabold text-on-accent md:inline-flex">Q</span>
        <div className="skel h-8 w-40" /><span className="flex-1" /><div className="skel h-8 w-8" /><div className="skel h-8 w-8" />
      </header>
      <SekinTasma />
      <div className="flex min-h-0 flex-1">
        <div aria-hidden="true" className="hidden w-[72px] flex-shrink-0 flex-col items-center gap-3 border-r border-border bg-surface py-3 md:flex">{[0, 1, 2, 3].map((i) => <div key={i} className="skel h-10 w-12" />)}</div>
        <main className="min-w-0 flex-1 overflow-hidden"><SahifaYuklanmoqda /></main>
      </div>
      <div aria-hidden="true" className="flex min-h-14 flex-shrink-0 items-center justify-around border-t border-border bg-surface md:hidden">{[0, 1, 2, 3].map((i) => <div key={i} className="skel h-8 w-12" />)}</div>
    </div>
  );
}
