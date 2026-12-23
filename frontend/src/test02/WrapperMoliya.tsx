import { lazy, Suspense } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Briefcase, CalendarClock, CreditCard, FileText, Hourglass, LineChart, Scale, Split, TrendingDown, TrendingUp, UserRoundX } from 'lucide-react';
import { t } from '../i18n/til';
import { OpsTablar } from '../components/kompaniya-ops/OpsUi';
import { ZanjirChizigi } from '../admin/components/ZanjirChizigi';
import TestTolov from './TestTolov';
import TestFaktura from './TestFaktura';
const FoydaZarar = lazy(() => import('../components/moliya/FoydaZarar'));
const PulQotgan = lazy(() => import('../components/pul-va-zarar/PulQotgan'));
const ObyektZarar = lazy(() => import('../components/pul-va-zarar/ObyektZarar'));
const UchFoyda = lazy(() => import('../components/pul-va-zarar/UchFoyda'));
const NarxTannarx = lazy(() => import('../components/real-tannarx/NarxTannarx'));
const KimKechiktiryapti = lazy(() => import('../components/nazorat-2/KimKechiktiryapti'));
const MaterialFarqi = lazy(() => import('../components/nazorat-2/MaterialFarqi'));
const OyKerak = lazy(() => import('../components/nazorat-2/OyKerak'));

type Tab = 'foyda' | 'qotgan' | 'zarar' | 'tannarx' | 'uchfoyda' | 'kechikish' | 'material' | 'oy' | 'tolov' | 'faktura';
const TABLAR: readonly Tab[] = ['foyda', 'qotgan', 'zarar', 'tannarx', 'uchfoyda', 'kechikish', 'material', 'oy', 'tolov', 'faktura'];

/* 2026-09-30 egasi: "Smeta & F2" tabi olib tashlandi — smeta, F2, fakt PTO bo'limida
   (/admin/holat, /admin/f2); moliya paneli faqat shartnoma, to'lov va fakturalar. */
export default function WrapperMoliya() {
  // Egasi 2026-11-12: «loyiha plyusdami minusdami» — Foyda/zarar birinchi tab; Jarvis ?tab=foyda bilan ochadi.
  const [qs, setQs] = useSearchParams();
  /* Shartnomalar — YAGONA joy: «Shartnoma liniyasi» (egasi 2026-12-14); eski ?tab=shartnoma havolalari shu yerga yo'naltiriladi. */
  if (qs.get('tab') === 'shartnoma') return <Navigate to="/admin/shartnoma-liniya" replace />;
  const q = qs.get('tab') as Tab | null;
  const activeTab: Tab = q && TABLAR.includes(q) ? q : 'foyda';
  const setActiveTab = (x: Tab) => setQs((p) => { const n = new URLSearchParams(p); n.set('tab', x); return n; }, { replace: true });
  return (
    <div className="flex h-full flex-col">
      <div className="px-6 pt-3">
        <OpsTablar<Tab> yorliq={t('Moliya bo‘limlari')} joriy={activeTab} onTanla={setActiveTab} tablar={[
          { id: 'foyda', nom: t('Foyda / zarar'), ikon: <TrendingUp /> },
          { id: 'qotgan', nom: t('Pul qayerda qotgan'), ikon: <Hourglass /> },
          { id: 'zarar', nom: t('Qaysi obyekt zararda'), ikon: <TrendingDown /> },
          { id: 'tannarx', nom: t('Narx va tannarx'), ikon: <LineChart /> },
          { id: 'uchfoyda', nom: t('Uch foyda: nega farq qiladi'), ikon: <Split /> },
          { id: 'kechikish', nom: t('Kim kechiktiryapti'), ikon: <UserRoundX /> },
          { id: 'material', nom: t('Material: smeta va haqiqat'), ikon: <Scale /> },
          { id: 'oy', nom: t('Bu oy nima kerak'), ikon: <CalendarClock /> },
          { id: 'tolov', nom: t('To‘lovlar'), ikon: <CreditCard /> },
          { id: 'faktura', nom: t('Fakturalar (PDF, AI)'), ikon: <FileText /> },
        ]} />
        <Link to="/admin/shartnoma-liniya" className="mt-2 inline-flex items-center gap-1.5 text-[13px] underline"><Briefcase size={14} aria-hidden="true" />{t('Shartnoma liniyasi')}</Link>
      </div>
      {activeTab === 'tolov' && <div className="px-6 pt-3"><ZanjirChizigi joriy="tolov" /></div>}
      <div className="relative flex-1 overflow-hidden">
        {activeTab === 'foyda' && <Suspense fallback={null}><FoydaZarar /></Suspense>}
        {activeTab === 'qotgan' && <Suspense fallback={null}><PulQotgan /></Suspense>}
        {activeTab === 'zarar' && <Suspense fallback={null}><ObyektZarar /></Suspense>}
        {activeTab === 'tannarx' && <Suspense fallback={null}><NarxTannarx /></Suspense>}
        {activeTab === 'uchfoyda' && <Suspense fallback={null}><UchFoyda /></Suspense>}
        {activeTab === 'kechikish' && <Suspense fallback={null}><KimKechiktiryapti /></Suspense>}
        {activeTab === 'material' && <Suspense fallback={null}><MaterialFarqi /></Suspense>}
        {activeTab === 'oy' && <Suspense fallback={null}><OyKerak /></Suspense>}
        {activeTab === 'tolov' && <TestTolov />}
        {activeTab === 'faktura' && <TestFaktura />}
      </div>
    </div>
  );
}
