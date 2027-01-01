/**
 * Iframesiz asbob oynasi (A pane): mavjud o'zi-to'liq /admin sahifalari (Holat, Fakt, F-2, Nakopitelniy, AOSR, Shartnoma, Ta'minot, Moliya,
 * M-29, Disk, Obyektlar ...) to'g'ridan-to'g'ri /q ichida chiziladi — ikkinchi eski sarlavha/menyu YO'Q. Sahifa kodi va mantiqi o'zgarmaydi:
 * `SanalYonaltirgich` unga o'ziga o'rnatilgan `/admin/...` yo'llarni ko'rsatadi va sahifadan sahifaga o'tish HAQIQIY /q URL ga yoziladi
 * (F5, havola ulashish va brauzer «orqaga» to'g'ri ishlaydi). /admin dagi RuxsatGuard + modul tekshiruvi + PTO ish maydoni (obyekt/loyiha
 * scope) aynan o'sha. Ro'yxatda yo'q yo'l — iframe zaxirasi. Og'ir kod faqat shu asbob ochilganda lazy yuklanadi.
 */
import { Suspense, lazy, useEffect, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react';
import { Route, Routes, useLocation, useNavigate, Outlet } from 'react-router-dom';
import NativTablar from './NativTablar';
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
import { NATIV_ASBOBLAR, nativKalit, nativSarlavha } from './nativReestr';
import { SanalYonaltirgich } from './SanalYonaltirgich';

type Komp = LazyExoticComponent<ComponentType>;
const IMPORTLAR: Record<string, Parameters<typeof lazy>[0]> = {
  'holat': () => import('../../admin/sahifalar/HolatNative'),
  'fakt': () => import('../../admin/sahifalar/FaktNative'),
  'f2-tayyorlash': () => import('../../admin/sahifalar/F2TayyorlashNative'),
  'nakopitelniy': () => import('../../admin/sahifalar/NakopitelniyVedomost'),
  'aosr': () => import('../../test02/TestAosr'),
  'shartnoma-liniya': () => import('../../admin/sahifalar/ShartnomaLiniya'),
  'logistika': () => import('../../test02/WrapperLogistika'),
  'moliya': () => import('../../test02/WrapperMoliya'),
  'f2': () => import('../../admin/sahifalar/F2ImportV3'),
  'f2-tarix': () => import('../../admin/sahifalar/F2TarixNative'),
  'f2-reestr': () => import('../../admin/sahifalar/F2Reestr'),
  'm29': () => import('../../admin/sahifalar/M29Native'),
  'obyektlar': () => import('../../test02/TestObyektlar'),
  'dashboard': () => import('../../admin/sahifalar/BossDashboard'),
  'documents': () => import('../../hujjat-maydoni/HujjatMaydoni'),
  'smeta-studio': () => import('../../admin/sahifalar/SmetaStudio'),
  'begona-smeta': () => import('../../admin/sahifalar/BegonaSmetaTekshir'),
  'loyiha-smeta': () => import('../../admin/sahifalar/LoyihaSmetaFakt'),
  'smeta-narxlash': () => import('../../admin/sahifalar/SmetaNarxlashResNative'),
  'narxlar': () => import('../../admin/sahifalar/Narxlar'),
  'nakrutka': () => import('../../admin/sahifalar/NakrutkaNative'),
  'narx-dalil': () => import('../../admin/sahifalar/NarxDalil'),
  'narx-tekshiruv': () => import('../../admin/sahifalar/NarxTekshiruv'),
  'narx-manbalari': () => import('../../admin/sahifalar/NarxManbalari'),
  'narx-indekslari': () => import('../../admin/sahifalar/NarxIndekslari'),
  'solishtiruv': () => import('../../admin/sahifalar/Solishtiruv'),
  'taminot-nazorat': () => import('../../admin/sahifalar/TaminotNazorat'),
  'buxgalteriya': () => import('../../admin/sahifalar/Buxgalteriya'),
  'qarzdorlik': () => import('../../admin/sahifalar/Qarzdorlik'),
  'sotuv': () => import('../../admin/sotuv/SotuvSahifa'),
  'kontragentlar': () => import('../../admin/tomonlar/Kontragentlar'),
  'hr': () => import('../../admin/sahifalar/Hr'),
  'yuk-birjasi': () => import('../../admin/logistika/LogistikaMarkazi'),
  'hujjat-nazorat': () => import('../../admin/pages/HujjatNazoratPage'),
  'nazorat/aosr': () => import('../../admin/nazorat/NazoratAosrStoli'),
  'laboratoriya': () => import('../../admin/laboratoriya/LabKabinet'),
  'hujjat-aylanish': () => import('../../admin/zakazchik/HujjatAylanish'),
  'nazorat': () => import('../../admin/nazorat/NazoratUy'),
  'nazorat/tekshiruv': () => import('../../admin/nazorat/TekshiruvForma'),
  'nazorat/jurnal': () => import('../../admin/nazorat/TekshiruvJurnal'),
  'chizmalar': () => import('../../admin/loyihachi/ChizmaReestri'),
  'bugun': () => import('../../admin/sahifalar/Bugun'),
  'darvoza': () => import('../../admin/darvoza/DarvozaSahifa'),
  'maydon': () => import('../../admin/quruvchi/QurilishMaydoni'),
  'foto': () => import('../../admin/sahifalar/FotoLenta'),
  'naryad': () => import('../../admin/sahifalar/Naryad'),
  'ai-agentlar': () => import('../../admin/sahifalar/AiAgentlar'),
  'tokenlar': () => import('../../admin/sahifalar/Tokenlar'),
  'topshiriqlar': () => import('../../admin/sahifalar/Topshiriqlar'),
  'loyiha': () => import('../../test02/TestLoyiha'),
  'grafik': () => import('../../admin/sahifalar/GrafikSahifa'),
  'hujjat-dizayn': () => import('../../admin/sahifalar/HujjatDizayni'),
  'xarid': () => import('../../admin/sahifalar/Xarid'),
  'bozor-sorov': () => import('../../admin/bozor/BozorSorov'),
  'bozor-kabinet': () => import('../../admin/bozor/BozorKabinet'),
  'bozor-moderatsiya': () => import('../../admin/bozor/BozorModeratsiya'),
  'tender-ochiq': () => import('../../admin/tender/TenderOchiqBoshqaruv'),
  'mutaxassis': () => import('../../admin/sahifalar/Mutaxassis'),
  'haydovchi': () => import('../../admin/yuk-tashish/HaydovchiSahifa'),
  'oferta': () => import('../../admin/sahifalar/OfertaNative'),
  'mindmap': () => import('../../test02/TestXarita'),
  'zakazchik': () => import('../../admin/zakazchik/ZakazchikKabinet'),
  'tomonlar': () => import('../../admin/tomonlar/TomonlarKatalog'),
  'taqdimlar': () => import('../../admin/zakazchik/TaqdimlarInbox'),
  'subpudratchi': () => import('../../admin/subpudratchi/SubBolimlar').then((m) => ({ default: m.SubpudratchiYol })),
  'subpudrat': () => import('../../admin/subpudratchi/SubBolimlar').then((m) => ({ default: m.SubpudratYol })),
  'murojaatlar': () => import('../../admin/zakazchik/Murojaatlar'),
  'loyihachi': () => import('../../admin/loyihachi/LoyihachiBugun'),
  'system-control': () => import('../../admin/pages/SystemControlPage'),
  'kompaniya': () => import('../../admin/pages/KompaniyaPage'),
  'korzinka': () => import('../../test02/TestKorzinka'),
  'kutilmoqda': () => import('../../admin/kutilmoqda/Kutilmoqda'),
  'bitimlar': () => import('../../admin/bitim/Bitimlar'),
  'yetkazuvchi': () => import('../../admin/yetkazuvchi/YetkazuvchiBugun'),
  'ish-joylarim': () => import('../../admin/sahifalar/IshJoylarim'),
  'ruxsatlar-jadvali': () => import('../../admin/sahifalar/RuxsatlarJadvali'),
  'kurs': () => import('../../components/kurs/KursSahifa'),
  'boshqaruv': () => import('../../admin/sahifalar/BoshqaruvPanel'),
  'sozlamalar': () => import('../../admin/sahifalar/SozlamalarMarkazi'),
  'akkaunt': () => import('../../admin/sahifalar/AkkauntMarkazi'),
  'imzo': () => import('../../admin/sahifalar/Imzo'),
  'osuvchi': () => import('../../admin/sahifalar/Osuvchi'),
  'tizim-xaritasi': () => import('../../admin/sahifalar/TizimXaritasi'),
  'tender': () => import('../../admin/tender/TenderSahifa'),
  'erp': () => import('../../test02/TestErp'),
  '_demo/documents': () => import('../../admin/document-center/DocumentCenterDemo'),
  '_demo/participants': () => import('../../admin/participants/ParticipantNetworkDemo'),
  '_demo/system-control': () => import('../../admin/system-control/SystemControlDemo'),
  'test/smeta': () => import('../../test02/TestSmetaBirlashgan'),
  'test/daraxt': () => import('../../test02/TestDaraxt'),
  'test/tolov': () => import('../../test02/TestTolov'),
  'test/faktura': () => import('../../test02/TestFaktura'),
  'test/hisobot': () => import('../../test02/TestHisobot'),
  'test/tizim': () => import('../../test02/TestTizim'),
  'yuk-reys': () => import('../../admin/yuk-tashish/ReysHujjatlari'),
  'yuk-dispetcher': () => import('../../admin/yuk-tashish/Dispetcher'),
  'sayt-xaritasi': () => import('../../admin/sahifalar/SaytXaritasi'),
  'zakazchik/obyekt': () => import('../../admin/zakazchik/ObyektPortali'),
};
/* Har bir asbob alohida lazy bo'lak. Tezlik (2026-12-22): ochilayotgan asbob bo'lagi ruxsat tekshiruvi (`/api/company?authorize`) bilan PARALLEL
   yuklana boshlaydi (avval: ruxsat, keyin bo'lak, keyin sahifa so'rovlari — ketma-ket). Modul keshi bir marta yuklaydi. */
const KOMPONENT: Record<string, Komp> = Object.fromEntries(Object.entries(IMPORTLAR).map(([k, f]) => [k, lazy(f)]));
/** Joriy yo'l asbobining bo'lagini oldindan yuklaydi (xato bo'lsa jim — lazy o'zi qayta urinadi va xatoni ko'rsatadi). */
export function asbobBolaginiYukla(yol: string): void {
  const k = nativKalit(yol);
  const f = k ? IMPORTLAR[k] : undefined;
  if (f) void f().catch(() => undefined);
}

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

/** `ozNom` — shu tomon uchun boshqa nom (bankda «Buyurtmachi kabineti» emas), sahifa nomidan ustun. `oldin`/`keyin` — yo'l izi va sevimli yulduzcha sarlavha qatorining O'ZIDA (qo'shimcha balandlik yo'q: Fakt jadvali joyi saqlanadi). */
function PaneBosh({ sarlavha, ozNom, orqaga, amallar, oldin, keyin }: { sarlavha?: string; ozNom?: string; orqaga?: () => void; amallar?: ReactNode; oldin?: ReactNode; keyin?: ReactNode }) {
  const joy = useLocation();
  const navigate = useNavigate();
  const nom = ozNom ?? nativSarlavha(joy.pathname) ?? sarlavha ?? t('Asbob');
  return (
    <div className="flex items-center gap-2 border-b border-border bg-surface px-2 py-2" data-testid="nativ-sarlavha">
      <button type="button" aria-label={t('Orqaga')} data-testid="nativ-orqaga" onClick={() => { if (oldingiBor()) navigate(-1); else orqaga?.(); }}
        className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-md hover:bg-surface-2"><ArrowLeft size={18} aria-hidden="true" /></button>
      <div className="flex min-w-0 flex-1 items-center gap-1">
        {oldin && <span className="hidden md:contents">{oldin}</span>}
        <h2 className="min-w-0 truncate text-[15px] font-semibold" data-testid="nativ-nom">{t(nom)}</h2>
        {keyin}
      </div>
      {amallar && <div className="flex min-w-0 flex-none items-center gap-2">{amallar}</div>}
    </div>
  );
}

function Ichki({ sarlavha, ozNom, orqaga, amallar, oldin, keyin, bosh, tabli }: { sarlavha?: string; ozNom?: string; orqaga?: () => void; amallar?: ReactNode; oldin?: ReactNode; keyin?: ReactNode; bosh: boolean; tabli: boolean }) {
  const { pathname } = useLocation();
  useEffect(() => { asbobBolaginiYukla(pathname); }, [pathname]);
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="nativ-oyna" data-obyekt-sarlavhada={bosh && amallar ? "1" : undefined}>
      {bosh && <PaneBosh sarlavha={sarlavha} ozNom={ozNom} orqaga={orqaga} amallar={amallar} oldin={oldin} keyin={keyin} />}
      {/* Oy va manba hujjati tanlovi (PTO sahifalarida); obyekt sarlavhada bo'lsa takrorlanmaydi. */}
      <PTOWorkspaceProvider panel={bosh ? { faqatDavr: !!amallar } : undefined}>
        <div className="nativ-tana flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="nativ-tana">
          <Routes>
            <Route element={tabli ? <NativTablar /> : <Outlet />}>
            <Route element={<SahifaChegarasi><ModulVaRuxsat /></SahifaChegarasi>}>
              {NATIV_ASBOBLAR.flatMap((a) => a.marshrut.map((m) => {
                const K = KOMPONENT[a.kalit];
                return <Route key={m} path={m} element={<Suspense fallback={<SahifaYuklanmoqda />}><K /></Suspense>} />;
              }))}
            </Route>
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
export default function NativOyna({ manzil, sarlavha, ozNom, orqaga, amallar, oldin, keyin, bosh = true }: { manzil?: string; sarlavha?: string; ozNom?: string; orqaga?: () => void; amallar?: ReactNode; oldin?: ReactNode; keyin?: ReactNode; bosh?: boolean }) {
  return (
    <SanalYonaltirgich manzil={manzil}>
      <Ichki sarlavha={sarlavha} ozNom={ozNom} orqaga={orqaga} amallar={amallar} oldin={oldin} keyin={keyin} bosh={bosh} tabli={bosh && !manzil} />
    </SanalYonaltirgich>
  );
}
