/** Qobiq ramkasi (sessiya hali noma'lum) va «server sekin» tasmasi: ekran hech qachon bo'sh turmaydi. */
import { useMavzu } from '../umumiy/ui/Mavzu';
import { useContext, useEffect, useState } from 'react';
import { QueryClientContext, useIsFetching } from '@tanstack/react-query';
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

/** Skelet shuncha soniyadan uzoq tursa — «Qayta urinish» chiqadi (hech qaysi ekran abadiy skeletda qolmaydi). */
export const SKELET_CHEGARA_S = 8;
const SKELET = 'main :is(.skel, [data-holat="yuklanmoqda"], [aria-busy="true"], [data-testid$="skelet"])';

export function SkeletNazorati() {
  const qc = useContext(QueryClientContext);
  const [uzoq, setUzoq] = useState(false);
  const [urinish, setUrinish] = useState(0);
  useEffect(() => {
    let soniya = 0;
    const iv = window.setInterval(() => {
      const el = document.querySelector(`[data-qobiq] ${SKELET}`);
      /* Sahifaning o'zi kutishni ko'rsatayotgan yoki qayta urinishni taklif qilayotgan bo'lsa ikkinchi tugma chiqarilmaydi. */
      const ozida = !!document.querySelector('[data-qobiq] main [data-testid="yuklanish-holati"]')
        || [...document.querySelectorAll('[data-qobiq] main button')].some((b) => b.textContent?.trim() === t('Qayta urinish'));
      soniya = el && !ozida && !el.closest('[hidden], .hidden') ? soniya + 1 : 0;
      setUzoq(soniya >= SKELET_CHEGARA_S);
    }, 1000);
    return () => window.clearInterval(iv);
  }, [urinish]);
  if (!uzoq) return null;
  /* Birinchi urinish — so'rovlarni qayta yuborish; yordam bermasa sahifa qayta yuklanadi (osilgan modul/so'rov). */
  const qayta = () => {
    if (urinish > 0 || !qc) { window.location.reload(); return; }
    void qc.cancelQueries({ predicate: (q) => q.state.fetchStatus !== 'idle' }).then(() => qc.refetchQueries({ type: 'active' }));
    setUzoq(false);
    setUrinish((u) => u + 1);
  };
  return (
    <div role="alert" data-testid="skelet-uzoq" className="flex flex-shrink-0 flex-wrap items-center justify-center gap-3 border-b border-border bg-surface-2 px-3 py-2 text-[13px] text-text">
      {t('Yuklanish odatdagidan uzoq davom etyapti.')}
      <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={qayta}>{t('Qayta urinish')}</button>
    </div>
  );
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
      <SkeletNazorati />
      <div className="flex min-h-0 flex-1">
        <div aria-hidden="true" className="hidden w-[72px] flex-shrink-0 flex-col items-center gap-3 border-r border-border bg-surface py-3 md:flex">{[0, 1, 2, 3].map((i) => <div key={i} className="skel h-10 w-12" />)}</div>
        <main className="min-w-0 flex-1 overflow-hidden"><SahifaYuklanmoqda /></main>
      </div>
      <div aria-hidden="true" className="flex min-h-14 flex-shrink-0 items-center justify-around border-t border-border bg-surface md:hidden">{[0, 1, 2, 3].map((i) => <div key={i} className="skel h-8 w-12" />)}</div>
    </div>
  );
}
