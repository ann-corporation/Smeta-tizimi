/**
 * QOBIQ — yangi Telegramsimon qobiq (Faza 1). Eski admin qobig'iga PARALLEL va ixtiyoriy (opt-in): /q/*.
 * Chap ingichka reja (4 bo'lim; telefonda pastki 4 tugma), yuqorida ish joyi + qidiruv + ikki hisob + «+» + profil.
 * Eski sahifalar o'ng oynada (AsbobOyna) ochiladi — qayta yozilmagan. Bo'limlar `qobiq-reestr.json` dan.
 */
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { OrqaOldinga } from '../umumiy/ui/OrqaOldinga';
import { useSessiya } from '../api/hooks';
import { KompaniyaProvider, useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { CommandPalette } from '../umumiy/ui/CommandPalette';
import { SahifaChegarasi } from '../umumiy/ui/XatoChegarasi';
import { QobiqSkelet, SekinTasma, SkeletNazorati } from './QobiqKutish';
import { ustunEniUla } from '../umumiy/ui/tizim/ustun-eni';
import { zichlikOqi, zichlikQollash } from '../components/akkaunt/korinish-sozlama';
import { UstTil } from './UstTil';
import { AlertTriangle } from 'lucide-react';
import { menyuQur } from '../lib/nav/navFiltr';
import { BolimTablariKontekst } from '../admin/bolimTablariKontekst';
import { ishJoyiMenyu } from '../lib/nav/ishJoyiMenyu';
import { useYangiMenyu } from '../lib/nav/yangiMenyu';
import { qidiruvQoshimchaBandlari } from './nativ/nativReestr';
import { useNavKontekst } from './useNavKontekst';
import { YordamchiSahifaYozuvchi } from '../lib/yordamchi/sahifa-store';
import { yordamchiRoyxati } from '../lib/yordamchi/sahifa-royxati';
import { nishonMatni, usePushQobiq } from './usePushQobiq';
import { t } from '../i18n/til';
import { Balanslar, IshJoyiTanlagich, ProfilTugma, QidiruvProvider, QobiqQidiruv, QoshTugma } from './QobiqUstBar';
import { OynaXotira } from './AsbobOyna';
import { TorDarvoza } from './tor/TorDarvoza';
import { bolimYoldan, qoshishBandlari } from './reestr';
import { bolimIkoni } from './ikonlar';
import { korinadiganBolimlar, tabbarBolimlari } from './bolimKorinish';
import { useSozlamaKontekst } from './sozlama/useSozlamaKontekst';
import { sozlamaBandlari } from './sozlama/qidiruv';
import { useMavzu } from '../umumiy/ui/Mavzu';
import { useQobiqKontekstQabul } from '../lib/jarvis/useSahifaKontekst';
import { AvtoMenyu } from '../umumiy/ui/AvtoMenyu';
import { SanalYonaltirgich } from './nativ/SanalYonaltirgich';
import { TasmaVaOynalar, UstPanelImkoniyatlari } from './EskiImkoniyatlar';
import './qobiq-a.css';
import '../dizayn/qobiq-standart.css';
import '../dizayn/kartali-jadval.css';

/* QURAI AI: mavjud AiHelper paneli Qobiqning o'zida (iframe emas). Og'ir bo'lgani uchun birinchi «ai:ochish» yoki «kamchilik:ochish»
   so'rovigacha yuklanmaydi; yuklangach so'rov AiHelper tinglovchisi tayyor bo'lgach qayta yuboriladi. */
const AI_HODISALAR = ['ai:ochish', 'kamchilik:ochish'] as const;
function useAiYuklagich() {
  const [kerak, setKerak] = useState(false);
  const saqla = useRef<CustomEvent | null>(null);
  useEffect(() => {
    if (kerak) return;
    const f = (e: Event) => { saqla.current = new CustomEvent(e.type, { detail: (e as CustomEvent).detail ?? {} }); setKerak(true); };
    for (const h of AI_HODISALAR) window.addEventListener(h, f, { once: true });
    return () => { for (const h of AI_HODISALAR) window.removeEventListener(h, f); };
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
      <TorDarvoza><QidiruvProvider><QobiqIchki /></QidiruvProvider></TorDarvoza>
    </KompaniyaProvider>
  );
}

function QobiqIchki() {
  const sess = useSessiya();
  const k = useKompaniya();
  const joy = useLocation();
  const nk = useNavKontekst();
  const sozlamaK = useSozlamaKontekst();
  const aiPanel = useAiYuklagich();
  const [modulOynasi, setModulOynasi] = useState(false);
  /* Oyna (iframe) ichidagi sahifa konteksti -> Qobiq yordamchisi (o'z origin, o'z oynasi, tekshirilgan shakl). */
  useQobiqKontekstQabul(k.joriyId ?? null);
  useEffect(() => { zichlikQollash(zichlikOqi()); return ustunEniUla(); }, []);
  const oqilmagan = nishonMatni(usePushQobiq());
  const faol = bolimYoldan(joy.pathname);
  /* Bo'limlar reestrdan (v3): Kompaniya - ruxsatlilarga, Pult - faqat superadminga; telefon tabbari - tabbar:false dan tashqari. */
  const bolimlar = useMemo(() => korinadiganBolimlar(sozlamaK), [sozlamaK]);
  const tabbar = useMemo(() => tabbarBolimlari(bolimlar), [bolimlar]);
  /* Variant A tokenlari faqat shu ildizda (data-variant="a"); tun/ganch sayt mavzusidan: firuza (qorong'i) = tun. */
  const mavzu = useMavzu().amaldagi === 'ganch' ? 'ganch' : 'tun';
  const qoshish = useMemo(() => qoshishBandlari(nk), [nk]);
  /* Qidiruv palitrasi: menyu bilan bir xil filtrdan o'tgan sahifalar; natija Qobiq ichida ochiladi. */
  const bandlar = useMemo(() => menyuQur({ ...nk, ilova: 'hammasi' }).flatMap((g) => g.bandlar.flatMap((b) => (b.tablar
    ? b.tablar.map((tb) => ({ yol: tb.yol, nom: tb.nom, guruh: g.nom }))
    : [{ yol: b.yol, nom: b.nom, guruh: g.nom }]))), [nk]);

  /* Sahifa tepasidagi bo'lim tablari — menyu bilan bir manba (rol/ruxsat/modul filtridan o'tgan). */
  const [yangiMenyu] = useYangiMenyu();
  const tabGuruhlari = useMemo(() => (yangiMenyu
    ? ishJoyiMenyu({ ...nk, ilova: 'hammasi' }).flatMap((g) => [...g.bandlar, ...g.yana])
    : menyuQur({ ...nk, ilova: 'hammasi' }).flatMap((g) => g.bandlar)
  ).flatMap((b) => (b.tablar ? [b.tablar] : [])), [nk, yangiMenyu]);
  const qidiruvBandlari = useMemo(() => [...bandlar, ...qidiruvQoshimchaBandlari(!!nk.superadmin)], [bandlar, nk.superadmin]);

  /* QURAI AI ochadigan sahifalar (AdminShell bilan bir manba): ro'yxat bo'sh bo'lsa «… och» buyrug'i sahifani ochmaydi. */
  const yordamchiBandlar = useMemo(() => yordamchiRoyxati(bandlar, nk), [bandlar, nk]);

  /* Sozlama bo'limlari qidiruvda: faqat ko'rishga haqi borlari (Sozlama menyusi bilan bir xil qoida). */
  const sozlamalar = useMemo(() => sozlamaBandlari(sozlamaK, t), [sozlamaK]);

  if (sess.isLoading) return <QobiqSkelet />;
  const sessiyaYoq = sess.isError && (sess.error as Error)?.message === "Sessiya yo'q";
  if (sessiyaYoq) return <Navigate to="/" replace />;
  /* Saqlangan sessiya bilan chizilgan qobiq vaqtinchalik xatoda yopilmaydi — tepada tasma chiqadi. */
  if (sess.isError && !sess.data) {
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
    <AvtoMenyu>
    <div className="flex h-dvh flex-col overflow-hidden bg-bg text-text" data-testid="qobiq-qobiq" data-variant="a" data-mavzu={mavzu} data-qobiq="">
      <SanalYonaltirgich>{aiPanel}</SanalYonaltirgich>
      <YordamchiSahifaYozuvchi bandlar={yordamchiBandlar} />
      <CommandPalette bandlar={qidiruvBandlari} permissions={nk.permissions} rol={nk.rol} sozlamalar={sozlamalar} odamlar marshrut={(yol) => (yol.startsWith('/admin/') ? '/q/a/' + yol.slice('/admin/'.length) : yol)} />
      <header className="relative z-[39] flex h-14 flex-shrink-0 items-center gap-2 border-b border-border bg-surface px-3 md:gap-3 md:px-4" data-testid="qobiq-ustbar">
        <span aria-hidden="true" className="hidden h-8 w-8 flex-none items-center justify-center rounded-[10px] bg-accent text-[15px] font-extrabold tracking-tight text-on-accent md:inline-flex">Q</span>
        <span className="hidden flex-none md:contents"><OrqaOldinga /></span>
        <IshJoyiTanlagich />
        <div className="hidden min-w-0 flex-1 sm:flex"><QobiqQidiruv nk={nk} /></div>
        <span className="flex-1 sm:hidden" />
        <Balanslar />
        <UstTil />
        <QoshTugma bandlar={qoshish} />
        <UstPanelImkoniyatlari foydalanuvchi={sess.data?.email} bloklangan={modulOynasi} />
        <ProfilTugma />
      </header>
      <SekinTasma />
      <SkeletNazorati key={joy.pathname} />
      <TasmaVaOynalar onModulOynasi={setModulOynasi} />
      {sess.isError && !sess.isFetching && (
        <div role="alert" data-testid="qobiq-aloqa-yoq" className="flex flex-shrink-0 items-center justify-center gap-3 border-b border-border bg-surface-2 px-3 py-1.5 text-[13px]">
          {t('Server bilan aloqa yo‘q')}
          <button type="button" className="font-semibold text-accent-text underline" onClick={() => { void sess.refetch(); k.qayta(); }}>{t('Qayta urinish')}</button>
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <nav aria-label={t('Asosiy bo‘limlar')} data-testid="qobiq-rels" className="hidden w-[72px] flex-shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-border bg-surface py-2 md:flex">
          {bolimlar.map((b) => {
            const Ikon = bolimIkoni(b.kod);
            return (
              <NavLink key={b.kod} to={b.yol} title={t(b.nom)} aria-label={t(b.nom)} data-testid={`rels-${b.kod}`}
                className={() => `relative flex min-h-14 w-16 flex-col items-center justify-center gap-0.5 rounded-xl text-[12px] transition-colors ${faol === b.kod ? 'bg-accent-soft font-semibold text-accent-text' : 'text-text-dim hover:bg-surface-3 hover:text-text'}`}>
                <span aria-hidden="true" className="relative"><Ikon size={22} strokeWidth={1.8} />{b.kod === 'bosh' && oqilmagan && <span data-testid="rels-bosh-son" className="absolute -right-3 -top-1.5 box-content min-w-[18px] rounded-full border-2 border-surface bg-accent px-[5px] text-center text-[11px] font-bold leading-[18px] text-on-accent">{oqilmagan}</span>}</span>
                <span className="max-w-full truncate px-0.5 text-[11px] leading-none">{t(b.nom)}</span>
              </NavLink>
            );
          })}
        </nav>
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <BolimTablariKontekst.Provider value={tabGuruhlari}>
            <OynaXotira><SahifaChegarasi><Outlet /></SahifaChegarasi></OynaXotira>
          </BolimTablariKontekst.Provider>
        </main>
      </div>
      <nav aria-label={t('Bo‘limlar')} data-testid="qobiq-tablar" style={{ gridTemplateColumns: `repeat(${tabbar.length}, minmax(0, 1fr))` }} className="grid flex-shrink-0 border-t border-border bg-surface md:hidden">
        {tabbar.map((b) => {
          const Ikon = bolimIkoni(b.kod);
          return (
            <Link key={b.kod} to={b.yol} data-testid={`tab-${b.kod}`} aria-current={faol === b.kod ? 'page' : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[12px] ${faol === b.kod ? 'font-semibold text-accent-text' : 'text-text-dim'}`}>
              <span className="relative" aria-hidden="true"><Ikon size={22} strokeWidth={1.8} />{b.kod === 'bosh' && oqilmagan && <span data-testid="tab-bosh-son" className="absolute -right-3 -top-1.5 box-content min-w-[18px] rounded-full border-2 border-surface bg-accent px-[5px] text-center text-[11px] font-bold leading-[18px] text-on-accent">{oqilmagan}</span>}</span>{t(b.nom)}
            </Link>
          );
        })}
      </nav>
    </div>
    </AvtoMenyu>
  );
}
