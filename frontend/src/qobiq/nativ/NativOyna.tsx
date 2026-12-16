/**
 * Iframesiz asbob oynasi (A pane): mavjud o'zi-to'liq /admin sahifasi (Holat, Fakt, F-2 tayyorlash, Nakopitelniy, AOSR, Shartnoma, Ta'minot)
 * to'g'ridan-to'g'ri /q ichida chiziladi — ikkinchi eski sarlavha/menyu YO'Q. Sahifa kodi va mantiqi o'zgarmaydi: u o'ziga o'rnatilgan
 * `/admin/...` yo'llar bilan ishlashi uchun alohida sanal yo'naltirgich (SanalYonaltirgich) ichida turadi (asboblar orasidagi o'tishlar — masalan Holat → Fakt —
 * oyna ichida qoladi; ro'yxatda yo'q yo'l -> eski iframe zaxirasi). /admin dagi RuxsatGuard + modul tekshiruvi va PTO ish maydoni
 * (obyekt/loyiha scope) aynan o'sha — faqat AdminShell o'rniga A pane sarlavhasi (orqaga, nom, amallar).
 * Og'ir kod faqat shu asbob ochilganda lazy yuklanadi.
 */
import { Suspense, lazy, useRef, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react';
import { Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { t } from '../../i18n/til';
import { SahifaChegarasi } from '../../umumiy/ui/XatoChegarasi';
import { SahifaYuklanmoqda } from '../../umumiy/ui/SahifaYuklanmoqda';
import { PTOWorkspaceProvider } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { RuxsatGuard } from '../../umumiy/kontekst/RuxsatGuard';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useModullar } from '../../api/t2-modul';
import { menyuModulYoqilgan } from '../../lib/modullar';
import { AsbobOyna } from '../AsbobOyna';
import { NATIV_ASBOBLAR, nativSarlavha } from './nativReestr';
import { SanalYonaltirgich } from './SanalYonaltirgich';

type Komp = LazyExoticComponent<ComponentType>;
/* Har bir asbob alohida lazy bo'lak: faqat ochilganda yuklanadi. */
const KOMPONENT: Record<string, Komp> = {
  'holat': lazy(() => import('../../admin/sahifalar/HolatNative')),
  'fakt': lazy(() => import('../../admin/sahifalar/FaktNative')),
  'f2-tayyorlash': lazy(() => import('../../admin/sahifalar/F2TayyorlashNative')),
  'nakopitelniy': lazy(() => import('../../admin/sahifalar/NakopitelniyVedomost')),
  'aosr': lazy(() => import('../../test02/TestAosr')),
  'shartnoma-liniya': lazy(() => import('../../admin/sahifalar/ShartnomaLiniya')),
  'logistika': lazy(() => import('../../test02/WrapperLogistika')),
};

/** /admin dagi AdminShell bilan bir xil: kompaniyada o'chirilgan modul sahifasi ochilmaydi, so'ng ruxsat qo'riqchisi. */
function ModulVaRuxsat() {
  const k = useKompaniya();
  const { pathname } = useLocation();
  const modullar = useModullar(k.globalRejim ? null : k.joriy?.id).data;
  if (!menyuModulYoqilgan(pathname, modullar)) return <p role="alert" className="p-4 text-[15px] text-text-dim">{t('Bu modul kompaniyada o‘chirilgan.')}</p>;
  return <RuxsatGuard />;
}

/** Ro'yxatda yo'q yo'l (masalan /admin/f2 import) — eski usul: iframe zaxirasi, oyna ichida. */
function IframeZaxira() {
  const joy = useLocation();
  return <div className="min-h-0 flex-1"><AsbobOyna manzil={joy.pathname + joy.search} sarlavha={nativSarlavha(joy.pathname) ?? undefined} /></div>;
}

function PaneBosh({ sarlavha, orqaga, amallar }: { sarlavha?: string; orqaga?: () => void; amallar?: ReactNode }) {
  const joy = useLocation();
  const navigate = useNavigate();
  const tur = useNavigationType();
  /* Sanal tarix chuqurligi: oyna ichidagi o'tishdan so'ng «orqaga» avval oyna ichida qaytaradi, so'ng ota (Asboblar/obyekt). */
  const chuqur = useRef(0);
  const oxirgiKalit = useRef(joy.key);
  if (oxirgiKalit.current !== joy.key) {
    oxirgiKalit.current = joy.key;
    chuqur.current = tur === 'PUSH' ? chuqur.current + 1 : tur === 'POP' ? Math.max(0, chuqur.current - 1) : chuqur.current;
  }
  const nom = nativSarlavha(joy.pathname) ?? sarlavha ?? t('Asbob');
  return (
    <div className="flex items-center gap-2 border-b border-border bg-surface px-2 py-2" data-testid="nativ-sarlavha">
      <button type="button" aria-label={t('Orqaga')} data-testid="nativ-orqaga" onClick={() => { if (chuqur.current > 0) navigate(-1); else orqaga?.(); }}
        className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2"><ArrowLeft size={18} aria-hidden="true" /></button>
      <h2 className="min-w-0 truncate text-[15px] font-semibold" data-testid="nativ-nom">{nom}</h2>
      {amallar && <div className="ml-auto flex min-w-0 items-center gap-2">{amallar}</div>}
    </div>
  );
}

/** Oyna ichidagi yo'l o'zgarsa qobiq (ota) bilmaydi — faqat sarlavha yangilanadi; ota manzili kirish nuqtasida qoladi. */
function Ichki({ sarlavha, orqaga, amallar }: { sarlavha?: string; orqaga?: () => void; amallar?: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="nativ-oyna">
      <PaneBosh sarlavha={sarlavha} orqaga={orqaga} amallar={amallar} />
      <PTOWorkspaceProvider>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <Routes>
            <Route element={<SahifaChegarasi><ModulVaRuxsat /></SahifaChegarasi>}>
              {NATIV_ASBOBLAR.flatMap((a) => a.marshrut.map((m) => {
                const K = KOMPONENT[a.kalit];
                return <Route key={m} path={m} element={<Suspense fallback={<SahifaYuklanmoqda />}><K /></Suspense>} />;
              }))}
            </Route>
            <Route path="*" element={<IframeZaxira />} />
          </Routes>
        </div>
      </PTOWorkspaceProvider>
    </div>
  );
}

/** `manzil` — mavjud `/admin/...` manzili (+ `?obyekt=` va h.k.). Manzil o'zgarsa oyna qayta quriladi. */
export default function NativOyna({ manzil, sarlavha, orqaga, amallar }: { manzil: string; sarlavha?: string; orqaga?: () => void; amallar?: ReactNode }) {
  return (
    <SanalYonaltirgich key={manzil} boshlangich={manzil}>
      <Ichki sarlavha={sarlavha} orqaga={orqaga} amallar={amallar} />
    </SanalYonaltirgich>
  );
}
