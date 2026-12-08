/**
 * QOBIQ — yangi Telegramsimon qobiq (Faza 1). Eski admin qobig'iga PARALLEL va ixtiyoriy (opt-in): /q/*.
 * Chap ingichka reja (4 bo'lim; telefonda pastki 4 tugma), yuqorida ish joyi + qidiruv + ikki hisob + «+» + profil.
 * Eski sahifalar o'ng oynada (AsbobOyna) ochiladi — qayta yozilmagan. Bo'limlar `qobiq-reestr.json` dan.
 */
import { useMemo } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useSessiya } from '../api/hooks';
import { KompaniyaProvider, useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { CommandPalette } from '../umumiy/ui/CommandPalette';
import { SahifaChegarasi } from '../umumiy/ui/XatoChegarasi';
import { SahifaYuklanmoqda } from '../umumiy/ui/SahifaYuklanmoqda';
import { AlertTriangle } from 'lucide-react';
import { menyuQur } from '../lib/nav/navFiltr';
import { useNavKontekst } from './useNavKontekst';
import { t } from '../i18n/til';
import { Balanslar, IshJoyiTanlagich, ProfilTugma, QidiruvTugma, QoshTugma } from './QobiqUstBar';
import { QOBIQ_BOLIMLAR, bolimYoldan, qobiqTanlovQoy, qoshishBandlari } from './reestr';

export default function QobiqShell() {
  return (
    <KompaniyaProvider>
      <QobiqIchki />
    </KompaniyaProvider>
  );
}

function QobiqIchki() {
  const sess = useSessiya();
  const k = useKompaniya();
  const joy = useLocation();
  const navigate = useNavigate();
  const nk = useNavKontekst();
  const faol = bolimYoldan(joy.pathname);
  const qoshish = useMemo(() => qoshishBandlari(nk), [nk]);
  /* Qidiruv palitrasi: menyu bilan bir xil filtrdan o'tgan sahifalar; natija Qobiq ichida ochiladi. */
  const bandlar = useMemo(() => menyuQur({ ...nk, ilova: 'hammasi' }).flatMap((g) => g.bandlar.flatMap((b) => (b.tablar
    ? b.tablar.map((tb) => ({ yol: tb.yol, nom: tb.nom, guruh: g.nom }))
    : [{ yol: b.yol, nom: b.nom, guruh: g.nom }]))), [nk]);

  if (sess.isLoading) return <SahifaYuklanmoqda />;
  if (sess.isError) {
    if ((sess.error as Error)?.message === "Sessiya yo'q") return <Navigate to="/" replace />;
    return (
      <div className="flex h-dvh items-center justify-center bg-bg">
        <div className="max-w-sm px-6 text-center">
          <AlertTriangle size={28} className="mx-auto mb-3 text-warn" aria-hidden="true" />
          <p className="mb-1 font-medium text-text">{t('Server bilan aloqa yo‘q')}</p>
          <button type="button" onClick={() => { void sess.refetch(); }} disabled={sess.isFetching} className="mt-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            {sess.isFetching ? t('Tekshirilmoqda…') : t('Qayta urinish')}
          </button>
        </div>
      </div>
    );
  }

  const eski = () => { qobiqTanlovQoy(k.foydalanuvchi?.id ?? null, false); window.location.assign('/admin'); };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg font-sans text-text" data-testid="qobiq-qobiq">
      <CommandPalette bandlar={bandlar} permissions={nk.permissions} marshrut={(yol) => (yol.startsWith('/admin/') ? '/q/a/' + yol.slice('/admin/'.length) : yol)} />
      <header className="flex flex-shrink-0 items-center gap-2 border-b border-border px-3 py-2" data-testid="qobiq-ustbar">
        <span className="hidden text-[13px] font-bold tracking-wide text-accent sm:inline" aria-hidden="true">{t('QURAI')}</span>
        <IshJoyiTanlagich />
        <QidiruvTugma />
        <Balanslar />
        <QoshTugma bandlar={qoshish} />
        <button type="button" onClick={eski} data-testid="qobiq-eski-havola" className="hidden text-[12px] text-text-dim underline hover:text-text lg:inline">{t('Eski ko‘rinish')}</button>
        <ProfilTugma />
      </header>
      <div className="flex min-h-0 flex-1">
        <nav aria-label={t('Asosiy bo‘limlar')} data-testid="qobiq-rels" className="hidden w-16 flex-shrink-0 flex-col items-center gap-1 border-r border-border py-2 md:flex">
          {QOBIQ_BOLIMLAR.map((b) => (
            <NavLink key={b.kod} to={b.yol} title={t(b.nom)} aria-label={t(b.nom)} data-testid={`rels-${b.kod}`}
              className={() => `flex h-12 w-12 flex-col items-center justify-center rounded-lg text-lg ${faol === b.kod ? 'bg-accent-soft text-accent' : 'text-text-dim hover:bg-surface-2'}`}>
              <span aria-hidden="true">{b.belgi}</span>
              <span className="text-[9px] leading-none">{t(b.nom)}</span>
            </NavLink>
          ))}
        </nav>
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <SahifaChegarasi><Outlet /></SahifaChegarasi>
        </main>
      </div>
      <nav aria-label={t('Bo‘limlar')} data-testid="qobiq-tablar" className="grid flex-shrink-0 grid-cols-4 border-t border-border md:hidden">
        {QOBIQ_BOLIMLAR.map((b) => (
          <button key={b.kod} type="button" onClick={() => navigate(b.yol)} data-testid={`tab-${b.kod}`} aria-current={faol === b.kod ? 'page' : undefined}
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${faol === b.kod ? 'text-accent' : 'text-text-dim'}`}>
            <span className="text-lg" aria-hidden="true">{b.belgi}</span>{t(b.nom)}
          </button>
        ))}
      </nav>
    </div>
  );
}
