/**
 * Iframesiz asbob oynasi (A pane): mavjud o'zi-to'liq /admin sahifalari (Holat, Fakt, F-2, Nakopitelniy, AOSR, Shartnoma, Ta'minot, Moliya,
 * M-29, Disk, Obyektlar ...) to'g'ridan-to'g'ri /q ichida chiziladi — ikkinchi eski sarlavha/menyu YO'Q. Sahifa kodi va mantiqi o'zgarmaydi:
 * `SanalYonaltirgich` unga o'ziga o'rnatilgan `/admin/...` yo'llarni ko'rsatadi va sahifadan sahifaga o'tish HAQIQIY /q URL ga yoziladi
 * (F5, havola ulashish va brauzer «orqaga» to'g'ri ishlaydi). /admin dagi RuxsatGuard + modul tekshiruvi + PTO ish maydoni (obyekt/loyiha
 * scope) aynan o'sha. Ro'yxatda yo'q yo'l — iframe zaxirasi. Og'ir kod faqat shu asbob ochilganda lazy yuklanadi.
 */
import { Suspense, lazy, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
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
  'moliya': lazy(() => import('../../test02/WrapperMoliya')),
  'f2': lazy(() => import('../../admin/sahifalar/F2ImportV3')),
  'f2-tarix': lazy(() => import('../../admin/sahifalar/F2TarixNative')),
  'f2-reestr': lazy(() => import('../../admin/sahifalar/F2Reestr')),
  'm29': lazy(() => import('../../admin/sahifalar/M29Native')),
  'obyektlar': lazy(() => import('../../test02/TestObyektlar')),
  'dashboard': lazy(() => import('../../admin/sahifalar/BossDashboard')),
  'documents': lazy(() => import('../../hujjat-maydoni/HujjatMaydoni')),
  'smeta-studio': lazy(() => import('../../admin/sahifalar/SmetaStudio')),
  'loyiha-smeta': lazy(() => import('../../admin/sahifalar/LoyihaSmetaFakt')),
  'smeta-narxlash': lazy(() => import('../../admin/sahifalar/SmetaNarxlashResNative')),
  'narxlar': lazy(() => import('../../admin/sahifalar/Narxlar')),
  'nakrutka': lazy(() => import('../../admin/sahifalar/NakrutkaNative')),
  'narx-dalil': lazy(() => import('../../admin/sahifalar/NarxDalil')),
  'narx-tekshiruv': lazy(() => import('../../admin/sahifalar/NarxTekshiruv')),
  'narx-manbalari': lazy(() => import('../../admin/sahifalar/NarxManbalari')),
  'narx-indekslari': lazy(() => import('../../admin/sahifalar/NarxIndekslari')),
  'solishtiruv': lazy(() => import('../../admin/sahifalar/Solishtiruv')),
  'taminot-nazorat': lazy(() => import('../../admin/sahifalar/TaminotNazorat')),
  'buxgalteriya': lazy(() => import('../../admin/sahifalar/Buxgalteriya')),
  'qarzdorlik': lazy(() => import('../../admin/sahifalar/Qarzdorlik')),
  'sotuv': lazy(() => import('../../admin/sotuv/SotuvSahifa')),
  'kontragentlar': lazy(() => import('../../admin/tomonlar/Kontragentlar')),
  'hr': lazy(() => import('../../admin/sahifalar/Hr')),
  'yuk-birjasi': lazy(() => import('../../admin/yuk-birjasi/YukBirjasiSahifa')),
  'hujjat-nazorat': lazy(() => import('../../admin/pages/HujjatNazoratPage')),
  'nazorat/aosr': lazy(() => import('../../admin/nazorat/NazoratAosrStoli')),
  'laboratoriya': lazy(() => import('../../admin/laboratoriya/LabKabinet')),
  'hujjat-aylanish': lazy(() => import('../../admin/zakazchik/HujjatAylanish')),
  'nazorat': lazy(() => import('../../admin/nazorat/NazoratUy')),
  'nazorat/tekshiruv': lazy(() => import('../../admin/nazorat/TekshiruvForma')),
  'nazorat/jurnal': lazy(() => import('../../admin/nazorat/TekshiruvJurnal')),
  'chizmalar': lazy(() => import('../../admin/loyihachi/ChizmaReestri')),
};

/** /admin dagi AdminShell bilan bir xil: kompaniyada o'chirilgan modul sahifasi ochilmaydi, so'ng ruxsat qo'riqchisi. */
function ModulVaRuxsat() {
  const k = useKompaniya();
  const { pathname } = useLocation();
  const modullar = useModullar(k.globalRejim ? null : k.joriy?.id).data;
  if (!menyuModulYoqilgan(pathname, modullar)) return <p role="alert" className="p-4 text-[15px] text-text-dim">{t('Bu modul kompaniyada o‘chirilgan.')}</p>;
  return <RuxsatGuard />;
}

/** Ro'yxatda yo'q yo'l — eski usul: iframe zaxirasi, oyna ichida. */
function IframeZaxira() {
  const joy = useLocation();
  return <div className="min-h-0 flex-1"><AsbobOyna manzil={joy.pathname + joy.search} sarlavha={nativSarlavha(joy.pathname) ?? undefined} /></div>;
}

/** Ilova ichida (BrowserRouter `idx` > 0) oldingi yozuv bor -> haqiqiy «orqaga»; aks holda (to'g'ridan-to'g'ri kirish) ota sahifa. */
function oldingiBor(): boolean {
  try { const i = (window.history.state as { idx?: number } | null)?.idx; return typeof i === 'number' && i > 0; } catch { return false; }
}

function PaneBosh({ sarlavha, orqaga, amallar }: { sarlavha?: string; orqaga?: () => void; amallar?: ReactNode }) {
  const joy = useLocation();
  const navigate = useNavigate();
  const nom = nativSarlavha(joy.pathname) ?? sarlavha ?? t('Asbob');
  return (
    <div className="flex items-center gap-2 border-b border-border bg-surface px-2 py-2" data-testid="nativ-sarlavha">
      <button type="button" aria-label={t('Orqaga')} data-testid="nativ-orqaga" onClick={() => { if (oldingiBor()) navigate(-1); else orqaga?.(); }}
        className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-md hover:bg-surface-2"><ArrowLeft size={18} aria-hidden="true" /></button>
      <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold" data-testid="nativ-nom">{nom}</h2>
      {amallar && <div className="flex min-w-0 flex-none items-center gap-2">{amallar}</div>}
    </div>
  );
}

function Ichki({ sarlavha, orqaga, amallar, bosh }: { sarlavha?: string; orqaga?: () => void; amallar?: ReactNode; bosh: boolean }) {
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="nativ-oyna" data-obyekt-sarlavhada={bosh && amallar ? "1" : undefined}>
      {bosh && <PaneBosh sarlavha={sarlavha} orqaga={orqaga} amallar={amallar} />}
      <PTOWorkspaceProvider>
        <div className="nativ-tana flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="nativ-tana">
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

/**
 * Sukut: joylashuv haqiqiy `/q/a/<yo'l>` URL dan olinadi (sahifalararo o'tish URL ga yoziladi). `manzil` (`/admin/...`) berilsa — qat'iy
 * (Bosh ichidagi panel kabi, /q yo'li /admin yo'li emas): sahifadan chiqish baribir /q/a/... ga o'tadi. `bosh=false` — sarlavhasiz (ota o'z sarlavhasini chizadi).
 */
export default function NativOyna({ manzil, sarlavha, orqaga, amallar, bosh = true }: { manzil?: string; sarlavha?: string; orqaga?: () => void; amallar?: ReactNode; bosh?: boolean }) {
  return (
    <SanalYonaltirgich manzil={manzil}>
      <Ichki sarlavha={sarlavha} orqaga={orqaga} amallar={amallar} bosh={bosh} />
    </SanalYonaltirgich>
  );
}
