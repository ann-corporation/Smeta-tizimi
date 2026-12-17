/**
 * Bitim suhbati ichida eski /admin sahifasini ochish (mavjud komponent, mantiq o'zgarmaydi). NativOyna bilan bir xil mexanizm
 * (SanalYonaltirgich: sahifa o'ziga o'rnatilgan `/admin/...` yo'llar bilan ishlaydi, chiqish /q/a/... ga yoziladi; modul va ruxsat
 * qo'riqchisi /admin dagi bilan bir xil), lekin nativReestr.ts ga tegmasdan: har tab o'z lazy bo'lagi — faqat ochilganda yuklanadi.
 */
import { Suspense, lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { t } from '../../i18n/til';
import { SahifaChegarasi } from '../../umumiy/ui/XatoChegarasi';
import { SahifaYuklanmoqda } from '../../umumiy/ui/SahifaYuklanmoqda';
import { PTOWorkspaceProvider } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { RuxsatGuard } from '../../umumiy/kontekst/RuxsatGuard';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useModullar } from '../../api/t2-modul';
import { menyuModulYoqilgan } from '../../lib/modullar';
import { SanalYonaltirgich } from '../nativ/SanalYonaltirgich';
import { BITIM_TABLAR, tabAdminYoli, type BitimTab } from './bitimTablar';

type Komp = LazyExoticComponent<ComponentType>;
/* Kalit = sahifa kaliti (BITIM_TABLAR.sahifa). Guard (sahifaJoyi.test.ts) shu jadval bilan tablar ro'yxatini solishtiradi. */
const KOMPONENT: Record<string, Komp> = {
  'zakazchik': lazy(() => import('../../admin/zakazchik/ZakazchikKabinet')),
  'nazorat': lazy(() => import('../../admin/nazorat/NazoratUy')),
  'nazorat/tekshiruv': lazy(() => import('../../admin/nazorat/TekshiruvForma')),
  'nazorat/jurnal': lazy(() => import('../../admin/nazorat/TekshiruvJurnal')),
  'loyihachi': lazy(() => import('../../admin/loyihachi/LoyihachiBugun')),
  'taqdimlar': lazy(() => import('../../admin/zakazchik/TaqdimlarInbox')),
  'murojaatlar': lazy(() => import('../../admin/zakazchik/Murojaatlar')),
  'subpudrat': lazy(() => import('../../admin/subpudratchi/SubBolimlar').then((m) => ({ default: m.SubpudratYol }))),
  'subpudratchi': lazy(() => import('../../admin/subpudratchi/SubBolimlar').then((m) => ({ default: m.SubpudratchiYol }))),
  'yetkazuvchi': lazy(() => import('../../admin/yetkazuvchi/YetkazuvchiBugun')),
  'tender': lazy(() => import('../../admin/tender/TenderSahifa')),
  'tender-ochiq': lazy(() => import('../../admin/tender/TenderOchiqBoshqaruv')),
  'laboratoriya': lazy(() => import('../../admin/laboratoriya/LabKabinet')),
};

/** /admin dagi AdminShell bilan bir xil: kompaniyada o'chirilgan modul sahifasi ochilmaydi, so'ng ruxsat qo'riqchisi. */
function ModulVaRuxsat() {
  const k = useKompaniya();
  const { pathname } = useLocation();
  const modullar = useModullar(k.globalRejim ? null : k.joriy?.id).data;
  if (!menyuModulYoqilgan(pathname, modullar)) return <p role="alert" className="p-4 text-[15px] text-text-dim">{t('Bu modul kompaniyada o‘chirilgan.')}</p>;
  return <RuxsatGuard />;
}

export default function BitimSahifaOyna({ tab }: { tab: BitimTab }) {
  const K = KOMPONENT[tab.sahifa];
  const manzil = tabAdminYoli(tab);
  if (!K) return <p role="alert" className="p-4 text-[15px] text-text-dim">{t('Bu bo‘lim hali ulanmagan.')}</p>;
  return (
    <SanalYonaltirgich manzil={manzil}>
      <PTOWorkspaceProvider>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="bitim-sahifa" data-tab={tab.kod}>
          <Routes>
            <Route element={<SahifaChegarasi><ModulVaRuxsat /></SahifaChegarasi>}>
              {BITIM_TABLAR.filter((x) => x.sahifa === tab.sahifa).map((x) => (
                <Route key={x.kod} path={tabAdminYoli(x)} element={<Suspense fallback={<SahifaYuklanmoqda />}><K /></Suspense>} />
              ))}
            </Route>
            <Route path="*" element={<p role="alert" className="p-4 text-[15px] text-text-dim">{t('Bu sahifa bu yerda ochilmaydi.')}</p>} />
          </Routes>
        </div>
      </PTOWorkspaceProvider>
    </SanalYonaltirgich>
  );
}
