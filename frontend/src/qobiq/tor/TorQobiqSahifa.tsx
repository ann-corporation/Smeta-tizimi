/**
 * Tor rol qobig'i ko'rinishi: tepada ism va yulduz, pastda (keng ekranda tepada) faqat shu ishning tablari. Kompaniya tanlagich, qurilish bo'limlari,
 * yordamchi va qidiruv chizilmaydi — o'chirilgan emas, umuman yo'q. Begona manzil — oddiy izoh va qaytish yo'li.
 */
import { useEffect } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Package, Truck, User, Wallet } from 'lucide-react';
import { t } from '../../i18n/til';
import { reytingSon } from '../../lib/yuk-tashish/baho';
import { RuxsatGuard } from '../../umumiy/kontekst/RuxsatGuard';
import { SahifaChegarasi } from '../../umumiy/ui/XatoChegarasi';
import { torBoshYol, torTab, torYol, type TorBelgi, type TorQobiq } from './torRol';
import { useTor } from './torKontekst';

const BELGI: Record<TorBelgi, typeof Truck> = { Package, Truck, Wallet, User };

export default function TorQobiqSahifa({ q, ism, reyting, tabsiz = false }: { q: TorQobiq; ism: string; /** null — hali o'qilmagan. */ reyting: { ortacha: number | null } | null; /** Ro'yxatdan o'tish: tab hali yo'q. */ tabsiz?: boolean }) {
  const joy = useLocation();
  const tor = useTor();
  const y = torYol(q, joy.pathname, joy.search);
  const faol = y.tur === 'ochiq' ? torTab(q, joy.pathname, joy.search) : null;
  /* «Haydovchi rejimi» menyularni yashiradi — Esc va ko'rinadigan tugma qaytaradi (faqat haydovchining boshqa ko'rinishi yo'q). */
  const qayta = tor && !tor.faqat ? tor.yop : null;
  useEffect(() => {
    if (!qayta) return;
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[role="dialog"],[role="alertdialog"]') || el?.closest?.('input,textarea,select')) return;
      qayta();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [qayta]);
  if (y.tur === 'yonalt') return <Navigate to={y.yol} replace />;
  const yulduz = reyting ? reytingSon(reyting.ortacha) : null;
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg text-text" data-testid="tor-qobiq" data-rol={q.rol}>
      <header className="flex min-h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-4 py-2" data-testid="tor-sarlavha">
        <Link to={torBoshYol(q)} aria-label={t('Yuklar')} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-accent text-[16px] font-extrabold text-white no-underline">Q</Link>
        <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{ism || t('Haydovchi')}</span>
        {reyting && <span className="shrink-0 rounded-full bg-surface-2 px-3 py-1 text-[15px] font-semibold" aria-label={`${t('Reyting')}: ${yulduz ?? t('yangi')}`}>{yulduz != null ? <><span aria-hidden="true" className="text-warn">★</span> {yulduz}</> : t('yangi')}</span>}
        {tabsiz && <button type="button" onClick={() => tor?.yop()} className="min-h-[44px] shrink-0 text-[14px] text-accent underline">{t('Haydovchi emasman')}</button>}
        {!tabsiz && qayta && <button type="button" onClick={qayta} title={`${t('Oddiy ko‘rinish')} (Esc)`} className="min-h-[44px] shrink-0 rounded-[10px] border border-border px-3 text-[14px] font-semibold">{t('Oddiy ko‘rinish')}</button>}
      </header>
      {!tabsiz && (
        <nav aria-label={t('Bo‘limlar')} data-testid="tor-tablar" style={{ gridTemplateColumns: `repeat(${q.tablar.length}, minmax(0, 1fr))` }}
          className="order-last grid shrink-0 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] print:hidden md:order-none md:border-b md:border-t-0">
          {q.tablar.map((x) => {
            const Ikon = BELGI[x.belgi], on = faol?.kod === x.kod;
            return (
              <Link key={x.kod} to={x.yol} data-testid={`tor-tab-${x.kod}`} aria-current={on ? 'page' : undefined}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-1 text-[13px] no-underline focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent md:min-h-12 md:flex-row md:gap-2 md:text-[15px] ${on ? 'font-semibold text-accent md:shadow-[inset_0_-2px_0_var(--accent)]' : 'text-text-dim'}`}>
                <Ikon size={24} strokeWidth={on ? 2.2 : 1.8} aria-hidden="true" />{t(x.nom)}
              </Link>
            );
          })}
        </nav>
      )}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto">
        <SahifaChegarasi>{y.tur === 'ochiq' ? <RuxsatGuard /> : <Begona q={q} />}</SahifaChegarasi>
      </main>
    </div>
  );
}

/** Boshqa ishning sahifasi: nima bo'lgani va qayerga qaytish — oddiy gap bilan. */
function Begona({ q }: { q: TorQobiq }) {
  const tor = useTor();
  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-4 p-6 pt-10 text-center" data-testid="tor-begona">
      <h1 className="m-0 text-[20px] font-semibold">{t('Bu sahifa sizga tegishli emas')}</h1>
      <p className="m-0 text-[15px] text-text-mute">{tor?.faqat ? t('Bu havola boshqa ish uchun. Sizga kerakli hamma narsa shu ekrandagi bo‘limlarda.') : t('Siz hozir haydovchi rejimidasiz. Bu sahifa oddiy ko‘rinishda ochiladi.')}</p>
      <Link to={torBoshYol(q)} className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-accent px-4 text-[16px] font-semibold text-white no-underline">{t('Yuklarga qaytish')}</Link>
      {tor && !tor.faqat && <button type="button" onClick={tor.yop} className="min-h-[52px] rounded-xl border border-border px-4 text-[16px] font-semibold">{t('Oddiy ko‘rinishga o‘tish')}</button>}
    </section>
  );
}
