/**
 * Qobiq bo'limlari (PR-A, egasi 08.12): Bosh («mening ishim»: obyektlar + suhbatlar bitta ro'yxatda, Kutilmoqda, QURAI AI),
 * Asboblar (~10 plitka + oxirgi ishlatilganlar) va asbob oynasi (/q/a/*). Hamma narsa mavjud komponent/API ustida:
 * Bosh ro'yxati — suhbat/SuhbatlarSahifa (bosh rejimi) + useT2ObyektlarRoyxati + /api/kutilmoqda; sahifalar o'ng oynada (OynaXotira).
 */
import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BarChart3, Bot, BriefcaseBusiness, ClipboardList, Clock, Handshake, HardHat, Truck, type LucideIcon } from 'lucide-react';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { useT2ObyektlarRoyxati } from '../api/t2-obyektlar-kesh';
import { haqiqiyObyektlar } from '../lib/namuna';
import { useKorinadiganObyektlar } from './korinadiganObyektlar';
import { SevimliTugma, YolBoshi, YolIzi } from './YolIzi';
import { SAHIFALAR } from '../lib/reestr/sahifa';
import { bugunEkrani, rolTugmalari } from '../lib/reestr/tomonProfil';
import { SahifaYuklanmoqda } from '../umumiy/ui/SahifaYuklanmoqda';
import { t } from '../i18n/til';
import { AsbobOyna } from './AsbobOyna';
export { AsboblarBolim } from './AsboblarBolim';
import { BugunOyna, KutilmoqdaOyna } from './BoshOynalar';
import { roldanProfil, useUlashilgan } from './tomon/ulashilgan';
import { useTomonTuri } from './tomon/TomonIshingiz';
import { TomonUy } from './tomon/TomonUy';
import { asbobNomi, faqatBuyurtmachiYokiNazorat, tezAmallar } from './tomon/asbobProfil';
import { UlashilganRoyxat } from './tomon/UlashilganRoyxat';
import { YangiMijozJoyi, useYangiMijozKerak } from './YangiMijozJoyi';
import { BirinchiKun, useBirinchiKun } from './BirinchiKun';
import { useMobilEkran } from '../lib/mobil/useMobilEkran';
import { useNavKontekst } from './useNavKontekst';
import { nativKalit } from './nativ/nativReestr';
import { taxallusYoli } from './yangiYol';
import { useKutilmoqda } from './useKutilmoqda';
import { SUB_AMALLAR, subpudratchiIshJoyi, useOzObyektSoni, useSubObyektsiz } from './subpudratchi/aniqlash';
import { MeningIshlarim } from './subpudratchi/MeningIshlarim';
import { SUB_ESLATMA_SAHIFALARI, SubEslatma, SubObyektsizKontekst } from './subpudratchi/SubEslatma';
import { useIyerarxiya } from '../umumiy/ui/useIyerarxiya';
import { IyerarxiyaTanlagich } from '../umumiy/ui/IyerarxiyaTanlagich';
import { useQobiqQidiruv } from './QobiqUstBar';
import { usePushOqilmagan } from '../push/usePush';
import { useQuery } from '@tanstack/react-query';
import { bitimlarOl } from '../api/t2-bitim';
import { BITIM_YOL } from './bitim/bitimTablar';
import { boshObyekti, kutilganObyektBoyicha, type BoshObyekt } from './bosh';
import {
  QOBIQ_REESTR, QOBIQ_UY, obyektQoshilgan, obyektSahifasiMi, oxirgiObyektOl, oxirgiObyektYoz, oxirgiOl, oxirgiYoz,
  obyektOchaOladi, oynaManzili, pinAlmashtir, pinOl, qoshishBandlari, sahifaKalitKorinadi, type Oxirgi,
} from './reestr';
import type { BoshProps as SuhbatBoshProps } from '../suhbat/SuhbatlarSahifa';

const UlashilganOyna = lazy(() => import('./tomon/UlashilganOyna').then((m) => ({ default: m.UlashilganOyna })));
const TopshiriqOyna = lazy(() => import('./tomon/TopshiriqOyna').then((m) => ({ default: m.TopshiriqOyna })));
const SuhbatlarSahifa = lazy(() => import('../suhbat/SuhbatlarSahifa'));
const NativOyna = lazy(() => import('./nativ/NativOyna'));
const BotlarPanel = lazy(() => import('../admin/sahifalar/BotlarPanel').then((m) => ({ default: m.BotlarPanel })));

const MENING_ISHIM_YOL = '/q/a/bugun';
/** O'z ekrani bor rol (qorovul, ishchi, haydovchi, mehnat muhofazasi) to'g'ri o'sha ekranga tushadi: menyudan izlamaydi. */
export function QobiqUy() {
  const k = useKompaniya();
  const joy = useLocation();
  if (k.yuklanmoqda && !k.joriy) return <SahifaYuklanmoqda />;
  const e = k.globalRejim ? 'tugmalar' : bugunEkrani(k.joriy?.rol, k.joriy?.permissions, !!k.superadmin);
  /* Eski `/admin?...#...` havolasi: qidiruv va hash yo'qolmaydi. */
  return <Navigate to={{ pathname: e !== 'tugmalar' && e !== 'usta' ? MENING_ISHIM_YOL : QOBIQ_UY.yol, search: joy.search, hash: joy.hash }} replace />;
}

/** Eski /q/suhbatlar, /q/obyektlar, /q/tarmoq yo'llari -> Bosh (xatcho'plar sinmasin). */
export function BoshgaYonalt() {
  const joy = useLocation();
  const m = /^\/q\/obyektlar\/(\d{1,12})/.exec(joy.pathname);
  return <Navigate to={m ? `/q/bosh?o=${m[1]}` : `/q/bosh${joy.search}`} replace />;
}

/** /q/suhbatlar (eski xatcho'p) -> Suhbat bo'limi (08 §1.6 #165: bo'lim ochilgach yo'naltirish o'chadi). */
export function SuhbatgaYonalt() {
  const joy = useLocation();
  return <Navigate to={"/q/suhbat" + joy.search} replace />;
}

const OYNA_PARAMLARI = ['o', 'tab', 'k', 'bar', 'topshiriq', 'ishlarim'] as const;

function Orqaga({ nom }: { nom: string }) {
  const [, setP] = useSearchParams();
  return (
    <button type="button" aria-label={t('Orqaga')} onClick={() => setP((p) => { const n = new URLSearchParams(p); for (const x of OYNA_PARAMLARI) n.delete(x); return n; })}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2 md:hidden"><ArrowLeft size={18} aria-hidden="true" /><span className="sr-only">{nom}</span></button>
  );
}

/* Manzili bor band — haqiqiy havola (o'rta tugma / Ctrl+bosish yangi tabda ochadi). */
const QatorTugma = ({ id, belgi: Belgi, nom, son, onClick, yol, faol }: { id: string; belgi: LucideIcon; nom: string; son?: number; onClick?: () => void; yol?: string; faol?: boolean }) => {
  const sinf = `flex min-h-16 w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-[15px] font-medium hover:bg-surface-3 ${faol ? 'bg-accent-soft' : ''}`;
  const ichi = <>
    <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-accent-soft text-accent-text" aria-hidden="true"><Belgi size={20} strokeWidth={1.8} /></span>
    <span className="flex-1 truncate">{nom}</span>
    {son != null && son > 0 && <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-accent px-[7px] text-[12px] font-bold text-on-accent" data-testid={`${id}-son`}>{son}</span>}
  </>;
  return yol ? <Link to={yol} data-testid={id} className={sinf}>{ichi}</Link> : <button type="button" data-testid={id} onClick={onClick} className={sinf}>{ichi}</button>;
};

function BoshEkran({ ochadi }: { ochadi: boolean }) {
  const navigate = useNavigate();
  const [kod, setKod] = useState('');
  const tugma = 'w-full rounded-lg bg-accent px-4 py-3 text-base font-semibold text-white hover:opacity-90';
  return (
    <div className="flex flex-col gap-3 p-4" data-testid="bosh-bosh-ekran">
      <p className="text-[15px] text-text-dim">{t('Hali obyekt ham, suhbat ham yo‘q. Boshlash uchun tanlang.')}</p>
      {ochadi ? <button type="button" className={tugma} onClick={() => navigate('/q/a/obyektlar?yangi=1')}>{t('Obyekt ochish')}</button>
        : <p className="text-[15px] text-text-dim">{t('Obyektni rahbaringiz ochadi yoki sizga biriktiradi, keyin shu yerda ko‘rinadi.')}</p>}
      <button type="button" className={tugma} onClick={() => navigate('/q/bosh?yangi=1')}>{t('Odam yoki tashkilot topish')}</button>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = kod.trim(); if (v) navigate(`/q/bosh?havola=${encodeURIComponent(v)}`); }}>
        <input value={kod} onChange={(e) => setKod(e.target.value)} placeholder={t('Taklif havolam bor')} aria-label={t('Taklif havolam bor')}
          className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2.5 text-[15px]" />
        <button type="submit" className="rounded-lg border border-border px-4 text-[15px] font-medium hover:bg-surface-2">{t('Qo‘shilish')}</button>
      </form>
    </div>
  );
}

/* Obyekt sahifasi (F2): sarlavha + 4 tab (qobiq/obyekt). Alohida bo'lak — Bosh ro'yxati yengil qoladi. */
const ObyektSahifa = lazy(() => import('./obyekt/ObyektSahifa'));
function ObyektOyna({ obyekt, tab, nk }: { obyekt: BoshObyekt; tab: string | null; nk: ReturnType<typeof useNavKontekst> }) {
  return <Suspense fallback={<SahifaYuklanmoqda />}><ObyektSahifa obyekt={obyekt} tab={tab} nk={nk} /></Suspense>;
}

export function BoshBolim() {
  const k = useKompaniya();
  const nk = useNavKontekst();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { q } = useQobiqQidiruv();
  const uid = k.foydalanuvchi?.id ?? null;
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const { obyektlar, yuklanmoqda: ozYuklanmoqda } = useT2ObyektlarRoyxati(kid);
  const ozIdlar = useMemo(() => new Set(obyektlar.map((o) => o.id)), [obyektlar]);
  /* «O'z obyekti bor» va sanoq: namuna (uydirma) obyekt hisoblanmaydi, ro'yxatda esa ko'rinadi. */
  const haqiqiy = useMemo(() => haqiqiyObyektlar(obyektlar), [obyektlar]);
  const ulashilgan = useUlashilgan(kid, ozIdlar);
  const ozSoni = useOzObyektSoni(kid, haqiqiy, ulashilgan.aloqalar);
  const tomonTur = useTomonTuri();
  /* Turi belgilanmagan, o'z obyekti yo'q: ulashilgan roldan (Texnik nazorat / Buyurtmachi). */
  const tomonTez = tezAmallar(tomonTur.profil.length || ozYuklanmoqda || ozSoni ? tomonTur.profil : roldanProfil(ulashilgan.royxat));
  const kut = useKutilmoqda(kid);
  /* Subpudratchi ish joyi: Bosh'da avval «Mening ishlarim»; sahifa ko'rinmaydigan rolda hech narsa o'zgarmaydi. */
  const sub = kid != null && !ozYuklanmoqda && subpudratchiIshJoyi(tomonTur.profil, ulashilgan.aloqalar, ozSoni) && !!sahifaKalitKorinadi('subpudratchi', nk);
  /* Pudratchi bitta tur, rol obyektga qarab: «Menga taklif qilingan ishlar» har qanday pudratchi kompaniyada (turi belgilanmagani ham). */
  const amalProfil = tomonTur.profil.length || ozYuklanmoqda || ozSoni ? tomonTur.profil : roldanProfil(ulashilgan.royxat);
  const pudratchi = amalProfil.length === 0 || amalProfil.some((p) => p.kod === 'bosh-pudratchi' || p.kod === 'subpudratchi');
  const taklifIshlar = kid != null && tomonTur.tayyor && !ozYuklanmoqda && pudratchi ? sahifaKalitKorinadi('subpudratchi', nk) : null;
  const oqilmaganSoni = usePushOqilmagan();
  const mobil = useMobilEkran();
  const [pinlar, setPinlar] = useState<string[]>(() => pinOl(uid, kid));
  const [oxirgi, setOxirgi] = useState<Oxirgi[]>(() => oxirgiOl(uid, kid));
  useEffect(() => { setPinlar(pinOl(uid, kid)); setOxirgi(oxirgiOl(uid, kid)); }, [uid, kid]);

  const kutgan = useMemo(() => kutilganObyektBoyicha(kut.data?.qatorlar ?? []), [kut.data]);
  const iyerarxiya = useIyerarxiya(kid);
  const faktSahifa = sahifaKalitKorinadi('fakt', nk);
  const boshObyektlar = useMemo(() => obyektlar.map((o) => boshObyekti(o, kutgan)), [obyektlar, kutgan]);

  const oRaw = params.get('o');
  const oId = oRaw && /^\d{1,12}$/.test(oRaw) ? Number(oRaw) : null;
  const faolObyekt = oId != null ? boshObyektlar.find((o) => o.id === oId) ?? null : null;
  const tRaw = params.get('topshiriq');
  const topshiriqId = tRaw && /^\d{1,12}$/.test(tRaw) ? Number(tRaw) : null;
  /* ?o= joriy ish joyining o'z obyekti bo'lmasa ham oyna ochiladi (ulashilgan / boshqa ish joyi / ochilmagan) — bo'sh Bosh'ga qaytmaydi. */
  const oynaTuri = faolObyekt ? 'o' : oId != null && kid != null ? 'u' : topshiriqId != null ? 't' : params.get('k') ? 'k' : params.get('bar') ? 'bar' : sub && params.get('ishlarim') ? 'm' : null;
  useEffect(() => {
    if (!faolObyekt) return;
    oxirgiObyektYoz(uid, kid, faolObyekt.id);
    setOxirgi(oxirgiYoz(uid, kid, { tur: 'obyekt', kalit: String(faolObyekt.id), nom: faolObyekt.nom, yol: `/q/bosh?o=${faolObyekt.id}` }));
  }, [faolObyekt?.id, faolObyekt?.nom, uid, kid]); // eslint-disable-line react-hooks/exhaustive-deps

  const umumiy = sahifaKalitKorinadi(QOBIQ_REESTR.obyektlarUmumiy, nk);
  /* Telefonda o'ng oyna (Bugun) ko'rinmaydi: rolning ikki asosiy ishi (buxgalterga Moliya, kadrga Kadrlar) ro'yxat tepasida turadi. */
  /* Buyurtmachi, nazorat yoki bank rahbarida o'z obyekti yo'q: «Rahbar paneli» va «Moliya» bo'sh ochiladi, o'rniga shu tomonning ikki ishi. */
  const tashqiRahbar = !ozYuklanmoqda && obyektlar.length === 0 && rolTugmalari(nk.rol)[0] === 'dashboard' && faqatBuyurtmachiYokiNazorat(amalProfil);
  const rolIshi: { kalit: string; nom: string; qobiqYol: string }[] = kid == null || k.superadmin || bugunEkrani(k.joriy?.rol, k.joriy?.permissions, false) !== 'tugmalar' ? []
    : (tashqiRahbar ? [] : rolTugmalari(nk.rol)).flatMap((x) => { const s = sahifaKalitKorinadi(x, nk); return s ? [s] : []; })
      .concat((tashqiRahbar ? tezAmallar(amalProfil) ?? [] : []).flatMap((x) => { const s = sahifaKalitKorinadi(x.sahifa, nk); return s ? [{ ...s, nom: x.nom }] : []; })).slice(0, 2);
  const tepa = (
    <div data-testid="bosh-tepa" className="px-2 pt-1">
      {rolIshi.length > 0 && <div className="md:hidden" data-testid="bosh-rol-ishi">{rolIshi.map((s) => <QatorTugma key={s.kalit} id={`bosh-rol-${s.kalit}`} belgi={BriefcaseBusiness} nom={t(s.nom)} yol={s.qobiqYol} />)}</div>}
      {sub && <QatorTugma id="bosh-mening-ishlarim" belgi={HardHat} nom={t('Mening ishlarim')} faol={oynaTuri === 'm'} yol="/q/bosh?ishlarim=1" />}
      {taklifIshlar && <QatorTugma id="bosh-taklif-ishlar" belgi={ClipboardList} nom={t('Menga taklif qilingan ishlar')} yol={taklifIshlar.qobiqYol} />}
      {kid != null && bugunEkrani(k.joriy?.rol, k.joriy?.permissions, !!k.superadmin) !== 'tugmalar' && <QatorTugma id="bosh-mening-ishim" belgi={HardHat} nom={t('Mening ishim')} yol={MENING_ISHIM_YOL} />}
      <QatorTugma id="bosh-kutilmoqda" belgi={Clock} nom={t('Kutilmoqda')} son={kut.data?.jami} faol={oynaTuri === 'k'} yol="/q/bosh?k=1" />
      <QatorTugma id="bosh-ai" belgi={Bot} nom={t('QURAI AI')} onClick={() => window.dispatchEvent(new CustomEvent('ai:ochish', { detail: {} }))} />
      <QatorTugma id="bosh-logistika" belgi={Truck} nom={t('Logistika')} yol="/q/logistika" />
      <QatorTugma id="bosh-tarmoq" belgi={Handshake} nom={t('Tarmoq va hamkorlar')} yol="/q/tarmoq" />
      {umumiy && <QatorTugma id="bosh-barcha-obyektlar" belgi={BarChart3} nom={t('Barcha obyektlar')} faol={oynaTuri === 'bar'} yol="/q/bosh?bar=1" />}
    </div>
  );
  /* Pudratchi bo'lmagan tomonga «Fakt / F-2 / Yangi obyekt» o'rniga o'z tez amallari (sahifa ko'rinmasa chiqmaydi). */
  const tezTomon = sub ? SUB_AMALLAR.map((a) => ({ kalit: a.kalit, nom: t(a.nom), qobiqYol: a.yol })) : tomonTez?.flatMap((x) => { const s = sahifaKalitKorinadi(x.sahifa, nk); return s ? [{ kalit: s.kalit, nom: t(x.nom), qobiqYol: s.qobiqYol }] : []; });
  const qosh = <>{qoshishBandlari(nk).filter((x) => !tezTomon || x.kod !== 'obyekt').map((x) => <Link key={x.kod} to={x.qobiqYol} data-testid={`tez-${x.kod}`} className="rounded-lg border border-border px-4 py-2.5 text-[15px] font-medium hover:bg-surface-2">{t(x.nom)}</Link>)}</>;

  /* Tomon turi (belgilanmagan va o'z obyekti yo'q bo'lsa — ulashilgan rol): o'z asboblari Bosh'da birinchi. */
  const uyProfil = kid == null || ozYuklanmoqda ? [] : tomonTur.profil.length || ozSoni ? tomonTur.profil : roldanProfil(ulashilgan.royxat);
  const uyBor = uyProfil.length > 0 && uyProfil[0].kod !== 'bosh-pudratchi';
  const pudratchiJoyi = !sub && !uyBor;
  const birinchiKun = useBirinchiKun();
  const yangiKerak = useYangiMijozKerak(pudratchiJoyi) || birinchiKun.kerak;
  /* Birinchi qadamlar va bonus: telefonda ro'yxat tepasida (o'ng oyna ko'rinmaydi), kengda «Bugun» da — bir vaqtda bitta joyda. */
  const yangiMijoz = kid != null && !ozYuklanmoqda ? <>{birinchiKun.kerak && <BirinchiKun nk={nk} obyektBor={boshObyektlar.length > 0 || ulashilgan.royxat.length > 0} onYop={birinchiKun.yop} className={mobil ? 'my-2' : ''} />}<YangiMijozJoyi qadamlar={pudratchiJoyi} className={mobil ? 'py-2' : ''} /></> : null;
  let oyna: ReactNode;
  if (faolObyekt) oyna = <ObyektOyna obyekt={faolObyekt} tab={params.get('tab')} nk={nk} />;
  else if (oynaTuri === 'u') oyna = <Suspense fallback={<SahifaYuklanmoqda />}><UlashilganOyna obyektId={oId as number} u={ulashilgan} ozYuklanmoqda={ozYuklanmoqda} orqaga={<Orqaga nom={t('Obyekt')} />} /></Suspense>;
  else if (oynaTuri === 't') oyna = <Suspense fallback={<SahifaYuklanmoqda />}><TopshiriqOyna id={topshiriqId as number} orqaga={<Orqaga nom={t('Topshiriq')} />} /></Suspense>;
  else if (oynaTuri === 'k') oyna = <KutilmoqdaOyna orqaga={<Orqaga nom={t('Kutilmoqda')} />} />;
  else if (oynaTuri === 'm') oyna = (
    <div className="h-full min-h-0 overflow-y-auto"><div className="mx-auto max-w-[760px] p-3 md:p-6"><Orqaga nom={t('Mening ishlarim')} /><MeningIshlarim kid={kid as number} /></div></div>
  );
  /* O'z obyekti yo'q, faqat ulashilganlar: Rahbar paneli (o'z obyektlarini o'qiydi) bo'sh chiqardi — faqat ulashilgan ro'yxat. */
  else if (oynaTuri === 'bar' && umumiy && !ozYuklanmoqda && boshObyektlar.length === 0 && ulashilgan.royxat.length > 0) oyna = (
    <div className="h-full min-h-0 overflow-y-auto p-3" data-testid="bar-faqat-ulashilgan"><UlashilganRoyxat u={ulashilgan} /></div>
  );
  else if (oynaTuri === 'bar' && umumiy) oyna = ulashilgan.royxat.length === 0 ? <PaneOyna manzil={umumiy.yol} sarlavha={t('Barcha obyektlar')} /> : (
    <div className="flex h-full min-h-0 flex-col">
      <div className="max-h-[45%] flex-none md:hidden overflow-y-auto border-b border-border px-2 pb-1"><UlashilganRoyxat u={ulashilgan} /></div>
      <div className="min-h-0 flex-1"><PaneOyna manzil={umumiy.yol} sarlavha={t('Barcha obyektlar')} /></div>
    </div>
  );
  else oyna = <BugunOyna oxirgi={oxirgi} qosh={qosh} tezTomon={tezTomon} obyektSoni={(ulashilgan.yuklanmoqda || ozYuklanmoqda) && boshObyektlar.length === 0 ? '—': ozSoni + ulashilgan.royxat.length} oqilmagan={oqilmaganSoni} onKutilmoqda={() => navigate('/q/bosh?k=1')} birinchi={sub || uyBor || (yangiMijoz && !mobil) ? <div className="flex flex-col gap-4">{!mobil && yangiMijoz}{sub && <MeningIshlarim kid={kid as number} />}{uyBor && <TomonUy id="uy" profil={uyProfil} nk={nk} ozBor={ozSoni > 0} />}</div> : undefined} />;

  /* Ulashilgan obyekt bor (yoki hali yuklanmoqda) — «hali obyekt yo'q» ekrani ko'rsatilmaydi. */
  const ulashilganBor = ulashilgan.yuklanmoqda || !!ulashilgan.royxat.length;
  /* Telefonda qotgan menyu qatorlari ekranni to'ldirib, birinchi qadamlarga joy qoldirmasdi: yangi odamda ular ro'yxat ichida, qadamlardan keyin. */
  const tepaIchida = mobil && kid != null && yangiKerak;
  const tepaQotgan = tepaIchida ? <></> : tepa;
  /* Ulashilgan obyektlar aylanadigan ro'yxat ICHIDA: qotgan tepada tursa past oynada o'z obyektlariga joy qolmaydi. */
  const royxatBoshi = <div className="px-2">{mobil && yangiMijoz}{tepaIchida && tepa}<UlashilganRoyxat u={ulashilgan} korinadi={boshObyektlar.length ? 2 : undefined} />{uyBor && <div className="py-2 md:hidden"><TomonUy id="uy-tel" profil={uyProfil} nk={nk} ozBor={ozSoni > 0} /></div>}</div>;
  const bosh: SuhbatBoshProps = {
    qidiruv: q, obyektlar: boshObyektlar, pinlar,
    onPin: (kalit) => setPinlar(pinAlmashtir(uid, kid, kalit)),
    chiplar: QOBIQ_REESTR.boshChiplari, tepa: tepaQotgan, royxatBoshi, oyna, oynaOchiq: oynaTuri != null, faolObyekt: oId, bosEkran: ulashilganBor || sub ? null : <BoshEkran ochadi={obyektOchaOladi(nk)} />,
    onObyekt: (id) => navigate(`/q/bosh?o=${id}`), obyektYuklanmoqda: ozYuklanmoqda,
    iyerarxiya, joy: `bosh:${kid ?? '-'}`,
    /* Razdel — o'sha bo'limning fakt sahifasi (?bolim=); sahifa ko'rinmaydigan rolda razdel qavati ochilmaydi. */
    onRazdel: faktSahifa ? (id, razdelId) => navigate(`${faktSahifa.qobiqYol}?obyekt=${id}&bolim=${razdelId}`) : undefined,
  };
  return <Suspense fallback={<SahifaYuklanmoqda />}><SuhbatlarSahifa qobiq bosh={bosh} /></Suspense>;
}

/** Suhbat bo'limi (v3): Bosh dagi suhbatlar qismi alohida bo'lim — mavjud SuhbatlarSahifa (qobiq rejimi, o'z qidiruvi va chiplari). Bosh o'zgarmaydi. */
export function SuhbatBolim() {
  const k = useKompaniya();
  const navigate = useNavigate();
  /* Bitim — ikki tomon orasidagi suhbat: Suhbat ro'yxati tepasidagi qadalgan qator (/q/bitim); soni mavjud /api/bitim ro'yxatidan (keshdan). */
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const bitimlar = useQuery({ queryKey: ['qobiq-bitim', 'royxat', kid], enabled: kid != null, staleTime: 60_000, retry: false, refetchOnWindowFocus: false,
    queryFn: async () => { const r = await bitimlarOl(kid as number); if (!r.ok) throw new Error(r.error); return r.natija; } });
  const tepa = kid != null ? <div data-testid="suhbat-tepa" className="px-2 pt-1"><QatorTugma id="suhbat-bitimlar" belgi={Handshake} nom={t('Bitimlar')} son={bitimlar.data?.length} onClick={() => navigate(BITIM_YOL)} /></div> : null;
  return <Suspense fallback={<SahifaYuklanmoqda />}><SuhbatlarSahifa qobiq tepa={tepa} /></Suspense>;
}

/**
 * AI bo'limi (v3): QURAI AI (mavjud panel) + F6 xizmat botlari (BotlarPanel). Eski «AI ishchilar» sahifasi (AiAgentlar) o'z joyida —
 * bu yerdan mavjud ruxsat filtri bilan ochiladigan havola; yangi ruxsat qoidasi yo'q.
 */
export function AiBolim() {
  const k = useKompaniya();
  const nk = useNavKontekst();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const agentlar = sahifaKalitKorinadi('ai-agentlar', nk);
  return (
    <div className="h-full overflow-y-auto" data-testid="ai-bolim">
      <div className="mx-auto flex max-w-[920px] flex-col gap-3 p-4 md:p-6">
        <h1 className="text-[24px] font-bold leading-tight">{t('AI')}</h1>
        <QatorTugma id="ai-qurai" belgi={Bot} nom={t('QURAI AI')} onClick={() => window.dispatchEvent(new CustomEvent('ai:ochish', { detail: {} }))} />
        {kid != null && agentlar
          ? <Suspense fallback={<SahifaYuklanmoqda />}><BotlarPanel kid={kid} /></Suspense>
          : <p className="text-[15px] text-text-dim" data-testid="ai-botlar-yoq">{t('Botlar bu ish joyida yoki sizning rolingizda ochilmaydi.')}</p>}
        {agentlar && <Link to={agentlar.qobiqYol} data-testid="ai-agentlar-havola" className="self-start rounded-[10px] px-2 py-2 text-[13px] font-semibold text-accent-text hover:bg-accent-soft">{t('AI ishchilar (to‘liq sahifa)')}</Link>}
      </div>
    </div>
  );
}

function PaneOyna({ manzil, sarlavha }: { manzil: string; sarlavha: string }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2"><Orqaga nom={sarlavha} /><h2 className="text-base font-semibold">{sarlavha}</h2></div>
      <div className="min-h-0 flex-1">{nativKalit(manzil) ? <Suspense fallback={<SahifaYuklanmoqda />}><NativOyna manzil={manzil} bosh={false} /></Suspense> : <AsbobOyna manzil={manzil} sarlavha={sarlavha} />}</div>
    </div>
  );
}

/** /q/a/<yo'l> — har qanday mavjud /admin sahifasi (asbob, balans, profil, qidiruv natijasi) o'ng oynada; obyekt konteksti saqlanadi. */
export function AsbobYoli() {
  const k = useKompaniya();
  const joy = useLocation();
  const navigate = useNavigate();
  const uid = k.foydalanuvchi?.id ?? null;
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const { obyektlar, yuklanmoqda: ozYuklanmoqda } = useT2ObyektlarRoyxati(kid);
  const subObyektsiz = useSubObyektsiz(kid, haqiqiyObyektlar(obyektlar).length, ozYuklanmoqda);
  const splat = joy.pathname.replace(/^\/q\/a\/?/, '');
  const asosiy = oynaManzili(splat, joy.search);
  const bogliq = !!asosiy && obyektSahifasiMi(asosiy);
  const urlObyekt = Number(new URLSearchParams(joy.search).get('obyekt')) || null;
  const holatM = asosiy ? /^\/admin\/holat(?:\/(\d{1,12}))?(?:\?.*)?$/.exec(asosiy) : null;
  const holatId = holatM?.[1] ? Number(holatM[1]) : null;
  const tanlangan = holatM ? holatId : (urlObyekt ?? (bogliq ? oxirgiObyektOl(uid, kid) : null));
  const holatYol = !!holatM;
  const nativ = !!asosiy && !!nativKalit(asosiy);
  const manzil = asosiy && bogliq ? obyektQoshilgan(asosiy, tanlangan) : asosiy;
  const sahifa = asosiy ? SAHIFALAR.find((s) => s.yol === asosiy.split('?')[0]) : null;
  /* Faqat kabinet sahifasida: bank va investorga u «Buyurtmachi kabineti» emas. Rollar Bosh keshidan, boshqa sahifaga so'rov qo'shilmaydi. */
  const ozIdlar = useMemo(() => new Set(obyektlar.map((o) => o.id)), [obyektlar]);
  const kabinetUlashilgan = useUlashilgan(sahifa?.kalit === 'zakazchik' ? kid : null, ozIdlar);
  const tomonProfili = roldanProfil(kabinetUlashilgan.royxat);
  useEffect(() => {
    if (sahifa) oxirgiYoz(uid, kid, { tur: 'asbob', kalit: sahifa.kalit, nom: QOBIQ_REESTR.asbobNomlari[sahifa.kalit] ?? sahifa.nom, yol: joy.pathname });
  }, [sahifa?.kalit]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Iframesiz sahifada oxirgi tanlangan obyekt URL ga yoziladi (sahifa ?obyekt= dan o'qiydi; havola ulashilganda ham qoladi). */
  useEffect(() => {
    if (!nativ || !bogliq || holatYol || urlObyekt || tanlangan == null) return;
    const q = new URLSearchParams(joy.search); q.set('obyekt', String(tanlangan));
    navigate(`${joy.pathname}?${q.toString()}`, { replace: true });
  }, [nativ, bogliq, holatYol, urlObyekt, tanlangan, joy.pathname, joy.search, navigate]);
  const tanla = (id: number) => {
    oxirgiObyektYoz(uid, kid, id);
    if (holatM) { navigate(`/q/a/holat/${id}${joy.search}`, { replace: true }); return; }
    const q = new URLSearchParams(joy.search); q.set('obyekt', String(id));
    navigate(`${joy.pathname}?${q.toString()}`, { replace: true });
  };
  /* Ulashilganlar tanlagichga birinchi tegilganda (yoki o'z obyekti yo'qda) o'qiladi: sahifa ochilishi qo'shimcha so'rovsiz. Tanlagichda ulashilgan obyektlar ham bor: ular o'z sahifasida (kabinet ko'rinishi) ochiladi — PTO sahifasi begona obyektni o'qimaydi. */
  const [tanlagichTegildi, setTanlagichTegildi] = useState(false);
  const ulashilganKerak = (!!bogliq || !!holatM) && (tanlagichTegildi || (!ozYuklanmoqda && haqiqiyObyektlar(obyektlar).length === 0));
  const ulashilganlar = useKorinadiganObyektlar(ulashilganKerak ? kid : null).obyektlar.filter((o) => o.manba === 'ulashilgan');
  const korinadi = [...obyektlar.filter((o) => o.id === tanlangan || !/^\s*SINOV\b/i.test(o.nom)), ...ulashilganlar.map((o) => ({ id: o.id, nom: `${o.nom} (${t('ulashilgan')})` }))];
  const eslatma = subObyektsiz && sahifa && SUB_ESLATMA_SAHIFALARI.has(sahifa.kalit) ? <SubEslatma sahifa={sahifa.kalit} /> : null;
  const tanlagich = !eslatma && (bogliq || holatM) ? (
    <div className="ml-auto min-w-0" onPointerDownCapture={() => setTanlagichTegildi(true)} onFocusCapture={() => setTanlagichTegildi(true)}>
      <IyerarxiyaTanlagich testid="asbob-obyekt" yorliq={t('Obyekt')} bosMatn={t('— obyektni tanlang —')} obyektlar={korinadi} kompaniyaId={kid} qiymat={tanlangan} eslab={false}
        onTanla={(id) => { if (id == null) return; if (ulashilganlar.some((o) => o.id === id)) navigate(`/q/bosh?o=${id}`); else tanla(id); }} className="min-h-[44px] w-[min(46vw,320px)] py-1 text-[13px]" />
    </div>
  ) : null;
  /* Eski nomli yo'l (`/q/a/shartnomalar` kabi) — asl sahifaga. */
  const taxallus = taxallusYoli(splat, joy.search);
  if (taxallus) return <Navigate to={{ pathname: `/q/a/${taxallus.rest}`, search: taxallus.search, hash: joy.hash }} replace />;
  const nomi = sahifa ? (asbobNomi(sahifa.kalit, tomonProfili) ?? QOBIQ_REESTR.asbobNomlari[sahifa.kalit] ?? sahifa.nom) : undefined;
  const sevimliSahifa = sahifa && nomi ? { kalit: sahifa.kalit, nom: nomi, yol: joy.pathname } : null;
  const izi = <YolIzi uid={uid} kid={kid} sahifa={sevimliSahifa} obyekt={bogliq || holatM ? korinadi.find((o) => o.id === tanlangan)?.nom : undefined} />;
  /* Iframesiz asboblar (nativ/nativReestr.ts): A pane sarlavhasi + sahifa to'g'ridan-to'g'ri. */
  if (nativ) {
    return (
      <div className="flex h-full min-h-0 flex-col" data-testid="asbob-nativ">
        {eslatma}
        <div className="min-h-0 flex-1">
          <SubObyektsizKontekst.Provider value={!!eslatma}>
            <Suspense fallback={<SahifaYuklanmoqda />}>
              <NativOyna sarlavha={nomi} ozNom={sahifa ? asbobNomi(sahifa.kalit, tomonProfili) : undefined} orqaga={() => navigate('/q/asboblar')} amallar={tanlagich} oldin={<YolBoshi />} keyin={sevimliSahifa && <SevimliTugma uid={uid} kid={kid} sahifa={sevimliSahifa} />} />
            </Suspense>
          </SubObyektsizKontekst.Provider>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-2 py-2">
        <button type="button" aria-label={t('Orqaga')} onClick={() => navigate('/q/asboblar')} className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2"><ArrowLeft size={18} aria-hidden="true" /></button>
        {izi}
        {tanlagich}
      </div>
      {eslatma}
      <div className="min-h-0 flex-1"><AsbobOyna manzil={manzil} sarlavha={nomi} /></div>
    </div>
  );
}
