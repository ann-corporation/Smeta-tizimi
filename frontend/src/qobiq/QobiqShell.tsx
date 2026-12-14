/**
 * QOBIQ — yangi Telegramsimon qobiq (Faza 1). Eski admin qobig'iga PARALLEL va ixtiyoriy (opt-in): /q/*.
 * Chap ingichka reja (4 bo'lim; telefonda pastki 4 tugma), yuqorida ish joyi + qidiruv + ikki hisob + «+» + profil.
 * Eski sahifalar o'ng oynada (AsbobOyna) ochiladi — qayta yozilmagan. Bo'limlar `qobiq-reestr.json` dan.
 */
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useSessiya } from '../api/hooks';
import { KompaniyaProvider, useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { CommandPalette } from '../umumiy/ui/CommandPalette';
import { SahifaChegarasi } from '../umumiy/ui/XatoChegarasi';
import { SahifaYuklanmoqda } from '../umumiy/ui/SahifaYuklanmoqda';
import { AlertTriangle } from 'lucide-react';
import { menyuQur } from '../lib/nav/navFiltr';
import { useNavKontekst } from './useNavKontekst';
import { nishonMatni, usePushQobiq } from './usePushQobiq';
import { t } from '../i18n/til';
import { Balanslar, IshJoyiTanlagich, ProfilTugma, QidiruvProvider, QobiqQidiruv, QoshTugma } from './QobiqUstBar';
import { OynaXotira } from './AsbobOyna';
import { QOBIQ_BOLIMLAR, bolimYoldan, qoshishBandlari } from './reestr';

/* QURAI AI: mavjud AiHelper paneli Qobiqning o'zida (iframe emas). Og'ir bo'lgani uchun birinchi «ai:ochish» so'rovigacha yuklanmaydi;
   yuklangach so'rov (savol bilan) AiHelper tinglovchisi tayyor bo'lgach qayta yuboriladi. */
function useAiYuklagich() {
  const [kerak, setKerak] = useState(false);
  const saqla = useRef<CustomEvent | null>(null);
  useEffect(() => {
    if (kerak) return;
    const f = (e: Event) => { saqla.current = new CustomEvent('ai:ochish', { detail: (e as CustomEvent).detail ?? {} }); setKerak(true); };
    window.addEventListener('ai:ochish', f, { once: true });
    return () => window.removeEventListener('ai:ochish', f);
  }, [kerak]);
  const Panel = useMemo(() => lazy(async () => {
    const m = await import('../umumiy/ui/AiHelper');
    return { default: function QobiqAi() {
      useEffect(() => { const e = saqla.current; saqla.current = null; if (e) window.dispatchEvent(e); }, []);
      return <m.AiHelper />;
    } };
  }), []);
  return kerak ? <Suspense fallback={null}><Panel /></Suspense> : null;
}

export default function QobiqShell() {
  return (
    <KompaniyaProvider>
      <QidiruvProvider><QobiqIchki /></QidiruvProvider>
    </KompaniyaProvider>
  );
}

function QobiqIchki() {
  const sess = useSessiya();
  const k = useKompaniya();
  const joy = useLocation();
  const navigate = useNavigate();
  const nk = useNavKontekst();
  const aiPanel = useAiYuklagich();
  const oqilmagan = nishonMatni(usePushQobiq());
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

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg font-sans text-text" data-testid="qobiq-qobiq">
      {aiPanel}
      <CommandPalette bandlar={bandlar} permissions={nk.permissions} marshrut={(yol) => (yol.startsWith('/admin/') ? '/q/a/' + yol.slice('/admin/'.length) : yol)} />
      <header className="flex h-12 flex-shrink-0 items-center gap-2 border-b border-border px-3" data-testid="qobiq-ustbar">
        <IshJoyiTanlagich />
        <QobiqQidiruv nk={nk} />
        <Balanslar />
        <QoshTugma bandlar={qoshish} />
        <ProfilTugma />
      </header>
      <div className="flex min-h-0 flex-1">
        <nav aria-label={t('Asosiy bo‘limlar')} data-testid="qobiq-rels" className="hidden w-[72px] flex-shrink-0 flex-col items-center gap-1 border-r border-border py-2 md:flex">
          {QOBIQ_BOLIMLAR.map((b) => (
            <NavLink key={b.kod} to={b.yol} title={t(b.nom)} aria-label={t(b.nom)} data-testid={`rels-${b.kod}`}
              className={() => `flex h-14 w-16 flex-col items-center justify-center rounded-lg text-xl ${faol === b.kod ? 'bg-accent-soft text-accent' : 'text-text-dim hover:bg-surface-2'}`}>
              <span aria-hidden="true" className="relative">{b.belgi}{b.kod === 'bosh' && oqilmagan && <span data-testid="rels-bosh-son" className="absolute -right-3 -top-1 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] leading-4 text-white">{oqilmagan}</span>}</span>
              <span className="mt-0.5 text-[12px] leading-none">{t(b.nom)}</span>
            </NavLink>
          ))}
        </nav>
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <OynaXotira><SahifaChegarasi><Outlet /></SahifaChegarasi></OynaXotira>
        </main>
      </div>
      <nav aria-label={t('Bo‘limlar')} data-testid="qobiq-tablar" className="grid flex-shrink-0 grid-cols-2 border-t border-border md:hidden">
        {QOBIQ_BOLIMLAR.map((b) => (
          <button key={b.kod} type="button" onClick={() => navigate(b.yol)} data-testid={`tab-${b.kod}`} aria-current={faol === b.kod ? 'page' : undefined}
            className={`flex flex-col items-center gap-0.5 py-2 text-[12px] ${faol === b.kod ? 'text-accent' : 'text-text-dim'}`}>
            <span className="relative text-lg" aria-hidden="true">{b.belgi}{b.kod === 'bosh' && oqilmagan && <span data-testid="tab-bosh-son" className="absolute -right-3 -top-1 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] leading-4 text-white">{oqilmagan}</span>}</span>{t(b.nom)}
          </button>
        ))}
      </nav>
    </div>
  );
}
