import { lazy, Suspense, type ComponentType } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, ChevronRight, CreditCard, FileText, LineChart, Split, TrendingUp, type LucideIcon } from 'lucide-react';
import { t } from '../i18n/til';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { RahbarKartalari, type KartaId } from '../components/vizual/RahbarKartalari';
import { ZanjirChizigi } from '../admin/components/ZanjirChizigi';
import { BugalterBugun } from '../components/moliya/BugalterBugun';
import TestTolov from './TestTolov';
import TestFaktura from './TestFaktura';
const FoydaZarar = lazy(() => import('../components/moliya/FoydaZarar'));
const PulQotgan = lazy(() => import('../components/pul-va-zarar/PulQotgan'));
const ObyektZarar = lazy(() => import('../components/pul-va-zarar/ObyektZarar'));
const NarxTannarx = lazy(() => import('../components/real-tannarx/NarxTannarx'));
const UchFoyda = lazy(() => import('../components/pul-va-zarar/UchFoyda'));
const KimKechiktiryapti = lazy(() => import('../components/nazorat-2/KimKechiktiryapti'));
const MaterialFarqi = lazy(() => import('../components/nazorat-2/MaterialFarqi'));
const OyKerak = lazy(() => import('../components/nazorat-2/OyKerak'));

type Tab = 'foyda' | 'qotgan' | 'zarar' | 'tannarx' | 'uchfoyda' | 'kechikish' | 'material' | 'oy' | 'tolov' | 'faktura';
const TABLAR: Record<Tab, { nom: () => string; Tana: ComponentType }> = {
  qotgan: { nom: () => t('Pul qayerda qotgan'), Tana: PulQotgan },
  zarar: { nom: () => t('Qaysi obyekt zararda'), Tana: ObyektZarar },
  kechikish: { nom: () => t('Kim kechiktiryapti'), Tana: KimKechiktiryapti },
  oy: { nom: () => t('Bu oy nima kerak'), Tana: OyKerak },
  material: { nom: () => t('Material: smeta va haqiqat'), Tana: MaterialFarqi },
  foyda: { nom: () => t('Foyda / zarar'), Tana: FoydaZarar },
  tannarx: { nom: () => t('Narx va tannarx'), Tana: NarxTannarx },
  uchfoyda: { nom: () => t('Uch foyda: nega farq qiladi'), Tana: UchFoyda },
  tolov: { nom: () => t('To‘lovlar'), Tana: TestTolov },
  faktura: { nom: () => t('Fakturalar (PDF, AI)'), Tana: TestFaktura },
};
const BOSH: readonly KartaId[] = ['qotgan', 'zarar', 'kechikish', 'oy', 'material'];
const YANA: readonly (readonly [Tab, LucideIcon])[] = [['foyda', TrendingUp], ['tannarx', LineChart], ['uchfoyda', Split], ['tolov', CreditCard], ['faktura', FileText]];

/** Bosh sahifa: beshta savol rasm bilan, qolgani «Yana» ostida (docs/VIZUAL.md). */
function MoliyaBosh({ yol }: { yol: (x: Tab | null) => string }) {
  const { joriy, superadmin } = useKompaniya();
  const kid = joriy?.id ?? null;
  /* Navbat faqat uni bajara oladigan odamga: rahbar (o'qish) savollarni ko'radi, buxgalter ishini emas. */
  const buxgalter = !!superadmin || !!joriy?.permissions?.includes('accounting.write');
  const qator = 'flex min-h-[48px] items-center gap-3 px-3 text-[14px] hover:bg-surface-2';
  return (
    <div className="h-full overflow-y-auto p-3 md:p-6" data-testid="moliya-bosh">
      <div className="mx-auto max-w-[1200px]">
        {kid != null && buxgalter && <div className="mb-6"><BugalterBugun key={kid} kid={kid} /></div>}
        {kid == null ? <p className="p-3 text-[13px] text-text-mute">{t('Avval kompaniyani tanlang.')}</p> : <RahbarKartalari kid={kid} kartalar={BOSH} yol={yol} />}
        <h2 className="mb-1.5 mt-6 text-[13px] font-medium text-text-mute">{t('Yana')}</h2>
        <nav aria-label={t('Yana')} className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {YANA.map(([x, Ikon]) => <Link key={x} to={yol(x)} className={qator}><Ikon size={18} aria-hidden="true" className="text-text-mute" />{TABLAR[x].nom()}<ChevronRight size={16} aria-hidden="true" className="ml-auto text-text-mute" /></Link>)}
          <Link to="/admin/shartnoma-liniya" className={qator}><Briefcase size={18} aria-hidden="true" className="text-text-mute" />{t('Shartnoma liniyasi')}<ChevronRight size={16} aria-hidden="true" className="ml-auto text-text-mute" /></Link>
        </nav>
      </div>
    </div>
  );
}

/* 2026-09-30 egasi: "Smeta & F2" tabi olib tashlandi — smeta, F2, fakt PTO bo'limida
   (/admin/holat, /admin/f2); moliya paneli faqat shartnoma, to'lov va fakturalar. */
export default function WrapperMoliya() {
  const [qs] = useSearchParams();
  const x = qs.get('tab');
  /* Shartnomalar — YAGONA joy: «Shartnoma liniyasi» (egasi 2026-12-14); eski ?tab=shartnoma havolalari shu yerga yo'naltiriladi. */
  if (x === 'shartnoma') return <Navigate to="/admin/shartnoma-liniya" replace />;
  /* Eski ?tab=… havolalari (Jarvis, xabarlar) o'z ko'rinishini ochadi; tab yo'q bo'lsa — bosh sahifa. */
  const yol = (tab: Tab | null) => { const p = new URLSearchParams(qs); if (tab) p.set('tab', tab); else p.delete('tab'); const s = p.toString(); return `/admin/moliya${s ? `?${s}` : ''}`; };
  if (!x || !Object.hasOwn(TABLAR, x)) return <MoliyaBosh yol={yol} />;
  const { nom, Tana } = TABLAR[x as Tab];
  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-[44px] items-center gap-3 px-3 pt-2 md:px-6">
        <Link to={yol(null)} className="fz-btn fz-btn--ghost min-h-[44px] shrink-0"><ArrowLeft aria-hidden="true" />{t('Moliya')}</Link>
        <p className="min-w-0 truncate text-[15px] font-semibold">{nom()}</p>
      </div>
      {x === 'tolov' && <div className="px-3 pt-3 md:px-6"><ZanjirChizigi joriy="tolov" /></div>}
      <div className="relative flex-1 overflow-hidden"><Suspense fallback={null}><Tana /></Suspense></div>
    </div>
  );
}
