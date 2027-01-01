/**
 * Haydovchi yuzi (Logistika P1): telefon-birinchi, katta tugmalar. Yo'l (docs/HAYDOVCHI_YOLI.md): mashina (HaydovchiRoyxat) → yuk (YukTopish, Takliflarim) → reys (ReysKarta). Qabul — poyga: bitta yutadi,
 * qadamlar keldi → yuklandi → yo'lda → yetkazdi (har biri bitta tugma), foto isbot, qabul qiluvchi + imzo, daromad ro'yxati.
 * Joylashuv ruxsati BIR marta, sababi bilan so'raladi (JoyRozilikKarta); rozilik bo'lmasa brauzer so'rovi ham chiqmaydi. Keyingi ish birinchi: manzil, navigator, bitta katta tugma.
 * Joy FAQAT faol reysda va sahifa ochiq paytda yuboriladi (PWA fon joylashuvini kafolatlamaydi — ekranni yoniq qoldiring). Server oxirgi nuqtani saqlaydi.
 * Narx QQS siz. Yakka haydovchi kompaniyasiz ishlaydi (profil — t2_yb_tashuvchi).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Check, MapPin, Maximize2, Phone } from 'lucide-react';
import { Avatar, NarxKatta, SkeletKartalar, XaritaVaraq, YolChizigi } from '../../umumiy/ui/Yuza';
import { GEO_PROVAYDER } from '../../lib/yuk-tashish/geo';
import TileMap, { type XaritaBelgi } from '../../components/yuk/TileMap';
import { xaritaQamrov } from '../../lib/logistika/xarita';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { toast } from '../../umumiy/ui/Toast';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';
import { keyingiQadam, YT_BEKOR_SABAB } from '../../lib/yuk-tashish/qadam';
import {
  YT_XATO, ytYakun, ytHaydovchiQosh, ytPark, ytTayinla, type ParkHaydovchi, ytBekor, ytDalil, ytFaylYukla, ytHolat, ytJoy, ytProfil, ytReys, ytQadam,
  ytMengaTaklif, ytNavbatJavob, type MashinaQator, type MenikiBron, type TashuvchiProfil,
} from '../../api/t2-yuk-tashish';
import type { NavbatTaklif } from '../../lib/yuk-tashish/navbat';
import { yangiOperationId } from '../../api/supabase';
import { ImzoTaxtasi, type ImzoRef } from './ImzoTaxtasi';
import { KechikishQatori, ReysQaydQatori } from './ReysQaydBlok';
import { PARK_XATO, ytKartaQadam, ytKartaReyslar, ytOzPark, ytReysQayd, ytReysQaydOl } from '../../api/t2-yuk-park';
import { firmaHaydovchilari, kartaBilan, ogirlikXatosi, type OzPark, type ReysQayd } from '../../lib/yuk-tashish/park';
import { HaydovchiRoyxat, Mashinalarim } from './HaydovchiRoyxat';
import { YukTopish } from './YukTopish';
import { Takliflarim, useTakliflarim } from './Takliflarim';
import { yhOl } from '../../api/t2-yuk-hujjat';
import { TaklifOynasi } from './TaklifOynasi';
import { NarxBelgisi, useNarxBelgi } from './TizimNarxi';
import { HolatQatori } from './HolatQatori';
import { BahoSorovi, MeningBahom, useBaho } from './BahoSorovi';
import { reytingSon } from '../../lib/yuk-tashish/baho';
import { daromad, sanaToshkent, type DaromadQism, type HolatVaqtlar } from '../../lib/yuk-tashish/holat-qatori';
import { lgBekatBelgi, lgBekatlar, lgBekatTartib, lgQadamJoy, lgXato, type Bekat } from '../../api/t2-logistika';
import { keyingiManzil } from '../../lib/logistika/bekat';
import { qurilmaJoy, rozilikOl, rozilikYoz, type JoyRozilik } from '../../lib/logistika/qurilma-joy';
import { NavigatorTugma } from '../../components/logistika/NavigatorTugma';
import { BekatTartib } from '../../components/logistika/BekatTartib';
import { torProfilXabar, useTor } from '../../qobiq/tor/torKontekst';
import { TOR_HAYDOVCHI } from '../../qobiq/tor/torRol';
import { HaydovchiMen } from './HaydovchiMen';
import { nusxaBandi, useKontekstMenyu, type Band } from '../../umumiy/ui/KontekstMenyu';

const xabar = (code: string) => t(YT_XATO[code] ?? 'Xatolik yuz berdi. Qayta urining.');
/** Rozilik berilmagan bo'lsa joy so'ralmaydi (brauzer oynasi ham chiqmaydi). */
const joyOl = () => (rozilikOl() === 'ha' ? qurilmaJoy() : Promise.resolve(null));
type Yangila = { (): PromiseLike<void> };
const KATTA = 'dz-btn dz-btn--keng';
/** Firmaning ish joyi: haydovchi kartochkalari, mashinalar, tayinlash. */
const TASHUVCHI_YOLI = '/admin/yuk-birjasi?m=tashuvchi';

export default function HaydovchiSahifa() {
  /* Tor qobiqda (faqat haydovchi) sahifa 4 tabga bo'linadi; oddiy qobiqda va Android ichidagi sahifada hammasi bir varaqda. Sahifa tablar orasida bitta — joy yuborish va navbat to'xtamaydi. */
  const tor = useTor();
  const tab = tor?.rejim === 'tor' ? tor.tab ?? 'yuklar' : null;
  const bor = (...kodlar: string[]) => tab == null || kodlar.includes(tab);
  const [profil, setProfil] = useState<TashuvchiProfil | null | undefined>(undefined);
  const [profilXato, setProfilXato] = useState<string | null>(null);
  const [mashinalar, setMashinalar] = useState<MashinaQator[]>([]);
  const [bronlar, setBronlar] = useState<MenikiBron[]>([]);
  const [band, setBand] = useState(false);
  /** Xarita joyi: YukTopish o'z xaritasini varaq tepasiga chizadi. */
  const [xaritaJoy, setXaritaJoy] = useState<HTMLDivElement | null>(null);
  const [rozilik, setRozilik] = useState<JoyRozilik>(rozilikOl);
  /* Liniyaga chiqishdan oldin joylashuv bir marta so'raladi: joysiz liniyada turish yangi yuk xabarini bermaydi. */
  const [liniyaKutadi, setLiniyaKutadi] = useState(false);

  const yangila = useCallback(async () => {
    const p = await ytProfil();
    /* O'qish xatosi «ro'yxatdan o'tmagan» degani emas: ro'yxatdan o'tish shakli ko'rsatilmaydi, xato va qayta urinish chiqadi. */
    if (!p.ok) { setProfilXato(p.code); return; }
    setProfilXato(null); setProfil(p.natija.tashuvchi); setMashinalar(p.natija.mashinalar ?? []); torProfilXabar(p.natija.tashuvchi);
    if (p.natija.tashuvchi) {
      /* Kartochkali haydovchi yuritayotgan firma reysi dispetcherning o'z reysi emas: uning telefoni joyi mashina joyi deb yuborilmaydi. */
      const [m, k] = await Promise.all([ytReys(), p.natija.tashuvchi.tur === 'firma' ? ytKartaReyslar() : null]);
      if (m.ok) setBronlar(kartaBilan(m.natija.bronlar ?? [], k?.ok ? k.natija : []));
    }
  }, []);
  useEffect(() => { void yangila(); }, [yangila]);

  const faol = useMemo(() => bronlar.find((b) => b.mening && (b.holat === 'bron' || b.holat === 'yolda')) ?? null, [bronlar]);
  const firmaReyslar = useMemo(() => bronlar.filter((b) => !b.mening && (b.holat === 'bron' || b.holat === 'yolda' || b.holat === 'yetkazildi')), [bronlar]);
  const onlayn = !!profil?.onlayn;
  const takliflarim = useTakliflarim(!!profil && !faol, yangila);
  const baho = useBaho(!!profil && (!faol || tab === 'men'));
  const { bog, menyu } = useKontekstMenyu();

  /* Faol reys ochildi (yoki sahifa reys paytida ochildi) — birinchi bo'lib reys ko'rinadi. Keyin tablarni odam o'zi tanlaydi. */
  useEffect(() => { if (faol && tab === 'yuklar') tor?.otish('reys'); }, [faol?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Liniyada kutish: joyni har 4 daqiqada yangilash. Server joyi 10 daqiqadan eski haydovchiga yangi yuk yubormaydi (20270212013300) —
     sahifa ochiq turgan kutayotgan haydovchi «eskirgan» bo'lib qolmasin. Sahifa yashirin bo'lsa yuborilmaydi (joy uydirilmaydi). */
  useEffect(() => {
    if (!onlayn || faol) return;
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void joyOl().then((j) => { if (j) void ytHolat(true, { lat: j.lat, lng: j.lng }); });
    }, 240000);
    return () => clearInterval(id);
  }, [onlayn, faol?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Navbat taklifi (taksidagidek: yuk faqat SIZGA, muddat bilan). Server funksiyasi yo'q bo'lsa — ko'rsatilmaydi. */
  const [takliflar, setTakliflar] = useState<NavbatTaklif[]>([]);
  useEffect(() => {
    if (!onlayn || faol) { setTakliflar([]); return; }
    let toxta = false;
    const ol = async () => {
      const r = await ytMengaTaklif(); if (toxta) return;
      setTakliflar(r.ok ? r.natija : []);
      if (!r.ok && r.code === 'SERVER_YANGILANMAGAN') clearInterval(id); // server hali yangilanmagan — so'rovlar to'xtaydi
    };
    const id = setInterval(() => void ol(), 10000); void ol();
    return () => { toxta = true; clearInterval(id); };
  }, [onlayn, faol?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Faol reys: joy yuborish (faqat shu paytda), ekranni yoniq tutish */
  useEffect(() => {
    if (!faol) return;
    let toxta = false; let lock: { release?(): unknown } | null = null;
    const wl = (navigator as unknown as { wakeLock?: { request(t: string): PromiseLike<{ release(): unknown }> } }).wakeLock;
    if (wl) { try { wl.request('screen').then((l) => { lock = l; }, () => undefined); } catch { /* ekranni yoniq tutish ixtiyoriy */ } }
    const yubor = async () => { const j = await joyOl(); if (j && !toxta) await ytJoy(faol.id, j.lat, j.lng, j.aniq); };
    void yubor(); const id = setInterval(() => { if (document.visibilityState === 'visible') void yubor(); }, 20000);
    return () => { toxta = true; clearInterval(id); void lock?.release?.(); };
  }, [faol?.id, rozilik]); // eslint-disable-line react-hooks/exhaustive-deps

  const holatBer = async (on: boolean) => {
    setBand(true);
    const j = on ? await joyOl() : null;
    if (on && !j && rozilikOl() === 'ha') toast(t('Joylashuvni yoqing.'), 'warn');
    const r = await ytHolat(on, j ?? undefined);
    setBand(false);
    if (!r.ok) { toast(xabar(r.code), 'danger'); return; }
    void yangila();
  };

  if (profilXato && profil === undefined) return <Sahifa sarlavha={t('Haydovchi')}><div className="flex flex-col items-start gap-3 p-4"><p className="m-0" role="alert">{xabar(profilXato)}</p><button type="button" className="fz-btn min-h-[44px]" onClick={() => void yangila()}>{t('Qayta urinish')}</button></div></Sahifa>;
  if (profil === undefined) return <Sahifa sarlavha={t('Haydovchi')}><div className="dz-ustun"><SkeletKartalar matn={t('Yuklanmoqda...')} /></div></Sahifa>;
  if (!profil) return <Sahifa keng sarlavha={t('Haydovchi bo‘lish')}><HaydovchiRoyxat onTayyor={yangila} /></Sahifa>;

  const mashinaTayyor = mashinalar.some((m) => m.holat === 'faol' && m.yuk_t != null);
  const yakunlangan = bronlar.filter((b) => b.holat === 'yetkazildi' || b.holat === 'yopildi');
  /* Firma tayinlagan haydovchi: hamma reysida narx yopiq (server beradi) — daromad kartasi 0 yoki chiziqcha ko'rsatmaydi. */
  const narxYopiq = yakunlangan.length > 0 && yakunlangan.every((b) => b.pul_korinadi === false);

  const rozilikK = bor('yuklar', 'reys') && rozilik == null && (faol || onlayn || liniyaKutadi) && <JoyRozilikKarta onJavob={(v) => { rozilikYoz(v); setRozilik(v); setLiniyaKutadi(false); if (liniyaKutadi) void holatBer(true); else if (v === 'ha') void qurilmaJoy(); }} />;
  /* Xaritadan keyingi bo'laklar: har tabda faqat o'z ishi, oddiy qobiqda hammasi bir varaqda. */
  const quyi = <>
    {bor('yuklar', 'reys') && rozilik === 'yoq' && (faol || onlayn) && <button type="button" className="dz-havola self-start" onClick={() => { rozilikYoz('ha'); setRozilik('ha'); void qurilmaJoy(); }}>{t('Joylashuv o‘chiq. Yoqish')}</button>}
    {bor('reys') && profil.tur === 'firma' && <FirmaPaneli reyslar={firmaReyslar} onYangila={yangila} parkBelgi={mashinalar.map((m) => `${m.id}:${m.yuk_t}:${m.turi}`).join()} />}
    {bor('men') && <MeningBahom k={baho.holat?.mening ?? null} />}
    {tab === 'reys' && yakunlangan.length > 0 && <OtganReyslar reyslar={yakunlangan} />}
    {bor('daromad') && <section aria-label={t('Daromad')} className="dz-karta flex flex-col gap-3">
      {menyu}
      {narxYopiq ? <p className="dz-izoh m-0">{t('Reys narxini firma dispetcheri ko‘radi. Sizda reyslar soni va yo‘li turadi.')}</p> : <DaromadKarta reyslar={yakunlangan} />}
      <h2 className="dz-sarlavha">{t('Yetkazilgan reyslar')} ({yakunlangan.length})</h2>
      {yakunlangan.length === 0 && <p className="dz-izoh">{t('Hali yetkazilgan reys yo‘q.')}</p>}
      {yakunlangan.length > 0 && <ul className="dz-royxat">
        {yakunlangan.map((b) => <li key={b.id} {...bog(() => reysNusxaBandlari(b), { nom: b.yuk })} className="dz-qator"><span className="dz-avatar dz-avatar--ok dz-avatar--kichik"><Check aria-hidden="true" className="!h-4 !w-4" /></span><span className="dz-qator__o break-words text-[15px] font-medium">{b.yuk}</span>{b.pul_korinadi !== false && <span className="text-right text-[15px] font-semibold"><FmtN val={b.narx_qqs_siz} /><span className="dz-izoh block font-normal">{t('QQS siz')}</span></span>}</li>)}
      </ul>}
      {!narxYopiq && <p className="dz-izoh">{t('Daromad hisobi: tomonlar kelishgan narx, QQS siz. To‘lov platformada ushlanmaydi — to‘lov holati tomonlar o‘rtasida.')}</p>}
    </section>}
    {(tab === 'men' || (tab == null && mashinaTayyor)) && <Mashinalarim profil={profil} mashinalar={mashinalar} onYangila={yangila} />}
    {tab === 'men' && tor && <HaydovchiMen telefon={profil.telefon} faqat={tor.faqat} onOddiy={tor.yop} />}
  </>;
  const reysVaraq = !!faol && bor('reys'), yukVaraq = !faol && bor('yuklar');
  const bahoK = <BahoSorovi holat={baho.holat} yangila={baho.yangila} />;

  return (
    <Sahifa keng xaritali={reysVaraq || yukVaraq} sarlavha={tab == null ? t('Haydovchi') : t(TOR_HAYDOVCHI.tablar.find((x) => x.kod === tab)?.nom ?? 'Haydovchi')} tavsif={tab == null ? `${profil.ism} · ${reytingSon(profil.reyting_ortacha) != null ? '★ ' + reytingSon(profil.reyting_ortacha) : t('yangi')}` : undefined}
      amallar={tor?.rejim === 'oddiy' ? <button type="button" className="dz-btn dz-btn--doira dz-btn--kichik dz-btn--sath" aria-label={t('Haydovchi rejimi')} title={t('Haydovchi rejimi')} onClick={tor.och}><Maximize2 aria-hidden="true" /></button> : undefined}>
      {onlayn && !faol && takliflar.slice(0, 1).map((k) => <NavbatKarta key={k.yuk_id} k={k} onTugadi={yangila} onYopildi={() => setTakliflar((x) => x.filter((q) => q.yuk_id !== k.yuk_id))} />)}
      {reysVaraq && faol && <XaritaVaraq xarita={<ReysXarita bron={faol} />}>{rozilikK}<ReysKarta bron={faol} onYangila={yangila} />{quyi}</XaritaVaraq>}
      {yukVaraq && <XaritaVaraq xaritaRef={setXaritaJoy}>
            {mashinaTayyor && <LiniyaTugma onlayn={onlayn} band={band} onBos={() => { if (!onlayn && rozilik == null) setLiniyaKutadi(true); else void holatBer(!onlayn); }} />}
            {rozilikK}
            {bahoK}
            {!mashinaTayyor && <Mashinalarim profil={profil} mashinalar={mashinalar} onYangila={yangila} />}
            <Takliflarim holat={takliflarim} onYangila={yangila} />
            <YukTopish xaritaJoy={xaritaJoy} mashinalar={mashinalar} takliflar={takliflarim.royxat} tez={onlayn} navbatBor={takliflar.length > 0} oxirgiJoy={profil.joy_lat != null && profil.joy_lng != null ? { lat: Number(profil.joy_lat), lng: Number(profil.joy_lng) } : null} onOlindi={() => void yangila()} onTaklif={() => void takliflarim.yangila()} />
            {quyi}
          </XaritaVaraq>}
      {!reysVaraq && !yukVaraq && <div className="dz-ustun mx-auto">
            {tab === 'yuklar' && <YolKarta matn={t('Sizda faol reys bor. Yangi yuk shu reys tugagach olinadi.')} tugma={t('Reysni ochish')} onBos={() => tor?.otish('reys')} />}
            {tab === 'reys' && profil.tur !== 'firma' && <YolKarta matn={t('Hozir reysingiz yo‘q.')} tugma={t('Yuk topish')} onBos={() => tor?.otish('yuklar')} />}
            {rozilikK}
            {tab === 'reys' && bahoK}
            {quyi}
          </div>}
    </Sahifa>
  );
}

/** Reys qatorining o'ng tugma bandlari: faqat ko'rinib turgan ma'lumotdan nusxa. */
const reysNusxaBandlari = (b: MenikiBron): Band[] => [
  nusxaBandi(t('Nomni nusxalash'), b.yuk),
  ...(b.a_nom || b.b_nom ? [nusxaBandi(t('Marshrutni nusxalash'), `${b.a_nom ?? '—'} → ${b.b_nom ?? '—'}`)] : []),
];

/** Tab bo'sh qolmaydi: nima bo'layotgani va keyingi qadam — bitta tugma. */
function YolKarta({ matn, tugma, onBos }: { matn: string; tugma: string; onBos: () => void }) {
  return <section className="dz-karta flex flex-col gap-4"><p className="dz-sarlavha">{matn}</p><button type="button" onClick={onBos} className={`${KATTA} dz-btn--asosiy`}>{tugma}</button></section>;
}
/** Tugagan reyslar: nima, qayerdan qayerga, qachon. Pul — «Daromad» tabida. */
function OtganReyslar({ reyslar }: { reyslar: MenikiBron[] }) {
  const { bog, menyu } = useKontekstMenyu();
  return (
    <section aria-label={t('Yetkazilgan reyslar')} className="dz-karta flex flex-col gap-2">
      {menyu}
      <h2 className="dz-sarlavha">{t('Yetkazilgan reyslar')} ({reyslar.length})</h2>
      <ul className="dz-royxat">{reyslar.map((b) => <li key={b.id} {...bog(() => reysNusxaBandlari(b), { nom: b.yuk })} className="dz-qator"><span className="dz-avatar dz-avatar--ok dz-avatar--kichik"><Check aria-hidden="true" className="!h-4 !w-4" /></span><span className="dz-qator__o"><b className="block break-words text-[15px] font-semibold">{b.yuk}</b><span className="dz-izoh">{b.a_nom ?? '—'} → {b.b_nom ?? '—'} · {sanaToshkent(b.yetkazildi_vaqt) ?? '—'}</span></span></li>)}</ul>
    </section>
  );
}

/** Joylashuv ruxsati: bir marta, sababi oddiy tilda. «Hozir emas» — reys baribir ishlaydi. */
function JoyRozilikKarta({ onJavob }: { onJavob: (v: 'ha' | 'yoq') => void }) {
  return (
    <section className="dz-karta dz-chiq flex flex-col gap-3" aria-label={t('Joylashuvga ruxsat')}>
      <div className="flex items-center gap-3"><span className="dz-avatar"><MapPin aria-hidden="true" /></span><h2 className="dz-sarlavha">{t('Joylashuvga ruxsat berasizmi?')}</h2></div>
      <p className="dz-matn text-text-dim">{t('Yoningizdagi yukni topamiz, yuk egasi esa reys paytida mashina qayerdaligini ko‘radi. Joy faqat shu sahifa ochiq turganda yuboriladi.')}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onJavob('yoq')} className={`${KATTA} !px-3`}>{t('Hozir emas')}</button>
        <button type="button" onClick={() => onJavob('ha')} className={`${KATTA} dz-btn--asosiy !px-3`}>{t('Ruxsat beraman')}</button>
      </div>
    </section>
  );
}

/** Reys xaritasi: yuklash va tushirish joylari (chiziq — taxminiy, to'g'ri; haqiqiy yo'l navigatorda). Nuqta yo'q bo'lsa — O'zbekiston. */
function ReysXarita({ bron }: { bron: MenikiBron }) {
  const belgilar: XaritaBelgi[] = [
    ...(bron.a_lat != null && bron.a_lng != null ? [{ id: 'a', lat: bron.a_lat, lng: bron.a_lng, yorliq: bron.a_nom ?? t('Yuklash'), rang: 'a' as const }] : []),
    ...(bron.b_lat != null && bron.b_lng != null ? [{ id: 'b', lat: bron.b_lat, lng: bron.b_lng, yorliq: bron.b_nom ?? t('joy noma’lum'), rang: 'b' as const }] : []),
  ];
  const q = xaritaQamrov(belgilar, 340, 230);
  const [yol, setYol] = useState<{ k: string; iz?: Array<[number, number]> }>();
  const k = belgilar.map((b) => `${b.lat},${b.lng}`).join(';');
  useEffect(() => {
    if (belgilar.length !== 2) return;
    let tirik = true;
    void GEO_PROVAYDER.marshrut(belgilar[0], belgilar[1]).then((r) => { if (tirik) setYol({ k, iz: r?.iz }); });
    return () => { tirik = false; };
  }, [k]); // eslint-disable-line react-hooks/exhaustive-deps -- k ikkala nuqtani ifodalaydi
  const iz = yol?.k === k ? yol.iz : undefined;
  return <TileMap markaz={q.markaz} zoom={q.zoom} belgilar={belgilar} sigdir={14} jonli={String(bron.id)} taxminiy={!iz} iz={iz ?? belgilar.map((b) => [b.lat, b.lng])} yorliq={t('Yo‘nalish xaritasi')} balandlik={300} />;
}

/** `nomidan` — akkauntsiz haydovchi: qadamlarni dispetcher belgilaydi (server kim belgilaganini yozadi). Dispetcherning joylashuvi dalil qilinmaydi. */
export function ReysKarta({ bron, onYangila, nomidan }: { bron: MenikiBron; onYangila: Yangila; nomidan?: { ism: string } }) {
  const [qadam, setQadam] = useState<string>(bron.qadam);
  const [band, setBand] = useState(false);
  const [qabulNom, setQabulNom] = useState('');
  const [bekorSabab, setBekorSabab] = useState('');
  const [foto, setFoto] = useState<{ yuklash: boolean; yetkazish: boolean }>({ yuklash: false, yetkazish: false });
  const imzo = useRef<ImzoRef>(null);
  const keyingi = keyingiQadam(qadam);
  const [bekatlar, setBekatlar] = useState<Bekat[]>([]);
  const [fakt, setFakt] = useState('');
  /* Bekatlar serveri yo'q yoki yuk bir joyga — ro'yxat bo'sh, reys oldingidek A → B. */
  const bekatOl = useCallback(async () => { const r = await lgBekatlar([bron.yuk_id]); if (r.ok) setBekatlar(r.natija); }, [bron.yuk_id]);
  useEffect(() => { void bekatOl(); }, [bekatOl]);
  /* Yuk egasi — kelishilgach ochiladi (reys hujjatlari bilan bir manba). O'qilmasa qator ko'rsatilmaydi, reys to'xtamaydi. */
  const [ega, setEga] = useState<{ nom: string | null; telefon: string | null } | null>(null);
  const [sana, setSana] = useState<{ dan: string | null; gacha: string | null }>({ dan: null, gacha: null });
  const [sigim, setSigim] = useState<number | null>(null);
  useEffect(() => { let tirik = true; void yhOl(bron.id).then((r) => {
    if (!tirik || !r.ok) return;
    setSigim(r.natija.mashina?.yuk_t ?? null);
    setSana({ dan: r.natija.yuk.sana_dan ?? null, gacha: r.natija.yuk.sana_gacha ?? null });
    if (r.natija.buyurtmachi) setEga({ nom: r.natija.buyurtmachi.nom ?? null, telefon: r.natija.buyurtmachi.telefon ?? null });
  }); return () => { tirik = false; }; }, [bron.id]);
  /* Reys qaydi (ortilgan og'irlik, tushirishga kelish). Server yo'q yoki javob chala — null: maydonlar va qo'shimcha qadam ko'rsatilmaydi. */
  const [qayd, setQayd] = useState<ReysQayd | null>(null);
  const [kg, setKg] = useState(''), [m3, setM3] = useState(''), [kod, setKod] = useState('');
  const [tasdiqSigim, setTasdiqSigim] = useState(false);
  const qaydOl = useCallback(async () => { const r = await ytReysQaydOl(bron.id); if (r.ok) setQayd(r.natija); }, [bron.id]);
  useEffect(() => { void qaydOl(); }, [qaydOl]);
  const miqdor = (s: string) => { const n = Number(s.replace(',', '.')); return s.trim() !== '' && Number.isFinite(n) && n > 0 ? n : undefined; };
  const keldiTushirishga = async () => {
    setBand(true); const r = await ytReysQayd(bron.id, { tushirishga_keldi: true }); setBand(false);
    if (!r.ok) { toast(t(PARK_XATO[r.code] ?? YT_XATO[r.code] ?? 'Xatolik yuz berdi. Qayta urining.'), 'danger'); return; }
    await qaydOl();
  };
  const [vaqtlar, setVaqtlar] = useState<HolatVaqtlar | null>(null);
  useEffect(() => { let tirik = true; void ytYakun(bron.id).then((r) => { if (tirik && r.ok) setVaqtlar(r.natija.vaqtlar); }); return () => { tirik = false; }; }, [bron.id, qadam]);
  const manzil = keyingiManzil({ ...bron, qadam }, bekatlar);
  const joriyBekat = qadam === 'yolda' ? manzil.bekat : null;
  const belgila = async (b: Bekat) => {
    setBand(true);
    const belgi = b.keldi ? 'tushirildi' as const : 'keldi' as const;
    const j = belgi === 'keldi' && !nomidan ? await joyOl() : null;
    const n = Number(fakt.replace(',', '.'));
    const r = await lgBekatBelgi(b.id, belgi, { ...(j ? { lat: j.lat, lng: j.lng } : {}), ...(belgi === 'tushirildi' && fakt.trim() && Number.isFinite(n) && n >= 0 ? { fakt_tonna: n } : {}) });
    setBand(false);
    if (!r.ok) toast(t(lgXato(r.code)), 'danger'); else setFakt('');
    await bekatOl();
  };
  const tartibla = async (ids: number[]) => { setBand(true); const r = await lgBekatTartib(bron.yuk_id, ids); setBand(false); if (!r.ok) toast(t(lgXato(r.code)), 'danger'); await bekatOl(); };

  const fotoYukla = async (tur: 'yuklash' | 'yetkazish', f: File | null) => {
    if (!f) return;
    setBand(true);
    const y = await ytFaylYukla(f);
    if (!y.ok) { setBand(false); toast(xabar(y.code), 'danger'); return; }
    const d = await ytDalil(bron.id, tur, y.r2_kalit, y.sha256);
    setBand(false);
    if (!d.ok) { toast(xabar(d.code), 'danger'); return; }
    setFoto((p) => ({ ...p, [tur]: true })); toast(t('Foto saqlandi.'), 'ok');
  };
  const bajar = async () => {
    if (!keyingi) return;
    setBand(true);
    let ekstra: { qabul_nom?: string; kod?: string; imzo_r2_kalit?: string } = {};
    if (keyingi === 'yetkazdi') {
      ekstra = { qabul_nom: qabulNom.trim(), ...(kod.length === 4 ? { kod } : {}) };
      const blob = await imzo.current?.blob();
      if (blob) { const y = await ytFaylYukla(blob); if (y.ok) ekstra.imzo_r2_kalit = y.r2_kalit; }
    }
    const r = nomidan ? await ytKartaQadam(bron.id, keyingi, ekstra) : await ytQadam(bron.id, keyingi, ekstra);
    setBand(false);
    if (!r.ok) { toast(xabar(r.code), 'danger'); if (r.code === 'QADAM_TARTIB') void onYangila(); return; }
    /* Og'irlik ixtiyoriy: yozilmasa qadam baribir o'tgan, lekin aytiladi. */
    if (keyingi === 'yuklandi' && qayd && (miqdor(kg) != null || miqdor(m3) != null)) {
      void ytReysQayd(bron.id, { ...(miqdor(kg) != null ? { yuklangan_t: miqdor(kg) } : {}), ...(miqdor(m3) != null ? { yuklangan_m3: miqdor(m3) } : {}) }).then((w) => {
        if (w.ok) void qaydOl(); else toast(t('Og‘irlik yozilmadi. Keyinroq urining.'), 'warn');
      });
    }
    /* Joylashuv dalili: faqat ruxsat berilgan bo'lsa va tugma bosilgan paytda. Yozilmasa — qadam baribir o'tgan. */
    if (!nomidan && (keyingi === 'keldi' || keyingi === 'yuklandi' || keyingi === 'yetkazdi')) void joyOl().then(async (j) => {
      if (!j) return; const d = await lgQadamJoy(bron.id, keyingi, j);
      if (d.ok && d.natija.masofa_m != null && keyingi === 'keldi') toast(d.natija.masofa_m <= 500 ? t('Joyda ekaningiz tasdiqlandi.') : t('Belgilangan joydan {n} km uzoqdasiz.', { n: (d.natija.masofa_m / 1000).toFixed(1) }), d.natija.masofa_m <= 500 ? 'ok' : 'warn');
    });
    setQadam(keyingi); if (keyingi === 'yetkazdi' || nomidan) void onYangila();
  };
  const bekor = async () => { setBand(true); const r = await ytBekor(bron.id, bekorSabab); setBand(false); if (!r.ok) toast(xabar(r.code), 'danger'); else void onYangila(); };

  /* Tugma nega bosilmayotgani — bir qatorda, tugma ostida. */
  /* Yuk egasining 4 xonali kodi bilan foto va ism shart emas (server qoidasi). */
  const yetmaydi = keyingi !== 'yetkazdi' || kod.length === 4 ? null : !foto.yetkazish && !qabulNom.trim() ? t('Foto va qabul qiluvchi ismi kerak') : !foto.yetkazish ? t('Yetkazish fotosi kerak') : !qabulNom.trim() ? t('Qabul qiluvchi ismini yozing') : null;
  /* Tushirish joyiga kelish: bir nuqtali reysda alohida qadam (bekatli reysda bekat o'zi aytadi). */
  /* Og‘irlik xatosi saqlashdan oldin to‘xtatiladi: kg yozilgan bo‘lsa — rad; sig‘imdan katta bo‘lsa — haydovchi tarozini tasdiqlaydi. */
  const ogirlik = keyingi === 'yuklandi' && qayd ? ogirlikXatosi(miqdor(kg), sigim) : null;
  const ogirlikToxtatadi = ogirlik === 'birlik' || (ogirlik === 'sigim' && !tasdiqSigim);
  const tushirishKutilmoqda = keyingi === 'yetkazdi' && !!qayd && !qayd.tushirishgaKeldi && bekatlar.length === 0;

  const { bog, menyu } = useKontekstMenyu();
  const reysBandlari = (): Band[] => [
    ...(ega?.telefon ? [{ nom: t('Qo‘ng‘iroq'), belgi: <Phone size={16} />, bos: () => window.location.assign(`tel:${ega.telefon!.replace(/[^+\d]/g, '')}`) }] : []),
    ...reysNusxaBandlari(bron),
  ];
  return (
    <section className="flex flex-col gap-4" aria-label={t('Joriy reys')}>
      {menyu}
      {nomidan && <p className="dz-belgi dz-belgi--warn m-0 self-start" data-testid="nomidan">{t('{n} nomidan belgilayapsiz. Kim belgilagani yoziladi.', { n: nomidan.ism })}</p>}
      <div className="flex flex-col gap-1"><p className="dz-izoh">{t('Joriy reys')}: {bron.yuk}</p>
        <h2 className="dz-katta" data-testid="keyingi-manzil">{qadam === 'yetkazdi' ? t('Reys tugadi') : <>{qadam === 'bron' ? t('Yuklashga') : qadam === 'keldi' || qadam === 'yuklandi' ? t('Yuklash') : t('Tushirishga')}: {manzil.nom ?? t('joy noma’lum')}</>}</h2></div>
      <HolatQatori qadam={qadam} vaqtlar={vaqtlar} />
      <KechikishQatori qadam={qadam} sanaDan={sana.dan} sanaGacha={sana.gacha} />
      <ReysQaydQatori qayd={qayd} />
      {qadam !== 'yetkazdi' && qadam !== 'keldi' && <NavigatorTugma katta nuqtalar={[manzil.p, ...(manzil.p ? manzil.yoldagilar : [])]} nom={manzil.nom} />}
      <div {...bog(reysBandlari, { nom: bron.yuk })} className="dz-karta flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4"><div className="min-w-0 flex-1"><YolChizigi a={bron.a_nom} b={bron.b_nom} /></div>{bron.narx_qqs_siz != null && <p className="m-0 shrink-0 text-right"><NarxKatta kichik qiymat={bron.narx_qqs_siz} /></p>}</div>
        {ega && (ega.nom || ega.telefon) && <div className="flex items-center gap-3 border-t border-border pt-4" data-testid="reys-egasi"><Avatar nom={ega.nom} /><span className="min-w-0 flex-1"><span className="dz-izoh block">{t('Yuk egasi')}</span><b className="block break-words text-[15px] font-semibold leading-5">{ega.nom ?? '—'}</b></span>{ega.telefon && <a className="dz-btn dz-btn--kichik dz-btn--yumshoq shrink-0" href={`tel:${ega.telefon.replace(/[^+\d]/g, '')}`}><Phone aria-hidden="true" />{t('Qo‘ng‘iroq')}</a>}</div>}
      </div>
      {joriyBekat && (
        <div className="flex flex-col gap-2">
          {joriyBekat.keldi && <input className="dz-maydon" inputMode="decimal" aria-label={t('Shu yerda tushirildi, tonna')} placeholder={`${t('Shu yerda tushirildi, tonna')}${joriyBekat.tonna != null ? ` (${t('reja')}: ${joriyBekat.tonna})` : ''}`} value={fakt} onChange={(e) => setFakt(e.target.value)} />}
          <button type="button" disabled={band} onClick={() => void belgila(joriyBekat)} className={`${KATTA} dz-btn--katta dz-btn--asosiy`}>{nomidan ? (joriyBekat.keldi ? t('Haydovchi tushirdi') : t('Haydovchi tushirish joyiga keldi')) : joriyBekat.keldi ? t('Tushirdim') : t('Tushirish joyiga keldim')}</button>
        </div>
      )}
      {bekatlar.length > 1 && qadam !== 'yetkazdi' && (
        <details className="dz-ochiladi" open={qadam !== 'yolda'}><summary>{t('Tushirish joylari')}: {bekatlar.filter((x) => x.tushirildi).length}/{bekatlar.length}</summary>
          <BekatTartib band={band} qatorlar={bekatlar.map((x) => ({ id: String(x.id), nom: x.nom, qotgan: !!x.keldi, ost: <span className="text-[12px] text-text-mute">{[x.tonna != null ? `${x.tonna} ${t('t')}` : null, x.tushirildi ? t('tushirildi') : x.keldi ? t('keldi') : null].filter(Boolean).join(' · ')}</span> }))}
            onTartib={(q) => void tartibla(q.map((z) => Number(z.id)))} /></details>
      )}
      {(keyingi === 'yuklandi' || keyingi === 'yolda') && !foto.yuklash && <FotoTugma yorliq={t('Yuklash fotosi')} band={band} onFayl={(f) => void fotoYukla('yuklash', f)} />}
      {keyingi === 'yuklandi' && qayd && (
        <div className="grid grid-cols-2 gap-2">
          <input className="dz-maydon" inputMode="decimal" aria-label={t('Ortilgan og‘irlik, t')} placeholder={t('Ortilgan og‘irlik, t')} value={kg} onChange={(e) => setKg(e.target.value)} />
          <input className="dz-maydon" inputMode="decimal" aria-label={t('Hajm, m³')} placeholder={t('Hajm, m³')} value={m3} onChange={(e) => setM3(e.target.value)} />
        </div>
      )}
      {ogirlik === 'birlik' && <p className="dz-izoh m-0 !text-danger" role="alert">{t('Og‘irlik tonnada yoziladi (masalan 12,5) — kilogramm yozilganga o‘xshaydi.')}</p>}
      {ogirlik === 'sigim' && <label className="flex min-h-[44px] items-center gap-2 text-[14px] text-danger"><input type="checkbox" className="h-5 w-5" checked={tasdiqSigim} onChange={(e) => setTasdiqSigim(e.target.checked)} />{t('Mashina sig‘imidan ortiq ({n} t). Tarozi ko‘rsatkichi to‘g‘ri.', { n: sigim ?? '—' })}</label>}
      {keyingi === 'yetkazdi' && !joriyBekat && !tushirishKutilmoqda && (
        <div className="dz-karta flex flex-col gap-4">
          {!foto.yetkazish && <FotoTugma yorliq={t('Yetkazish fotosi')} band={band} onFayl={(f) => void fotoYukla('yetkazish', f)} />}
          <input className="dz-maydon" aria-label={t('Qabul qiluvchi ism-familiyasi')} placeholder={t('Qabul qiluvchi ism-familiyasi')} value={qabulNom} onChange={(e) => setQabulNom(e.target.value)} />
          <ImzoTaxtasi ref={imzo} yorliq={t('Qabul qiluvchi imzosi')} />
          <label className="dz-yorliq"><span>{t('Qabul kodi (yuk egasi aytadi)')}</span><input className="dz-maydon" inputMode="numeric" maxLength={4} value={kod} onChange={(e) => setKod(e.target.value.replace(/\D/g, '').slice(0, 4))} /></label>
        </div>
      )}
      {tushirishKutilmoqda && !joriyBekat && <div className="dz-pastki"><button type="button" disabled={band} onClick={() => void keldiTushirishga()} className={`${KATTA} dz-btn--katta dz-btn--asosiy`}>{nomidan ? t('Haydovchi tushirish joyiga keldi') : t('Tushirishga keldim')}</button></div>}
      {keyingi && !joriyBekat && !tushirishKutilmoqda && <div className="dz-pastki"><button type="button" aria-describedby={yetmaydi ? 'reys-yetmaydi' : undefined} disabled={band || yetmaydi != null || ogirlikToxtatadi} onClick={() => void bajar()} className={`${KATTA} dz-btn--katta dz-btn--asosiy`}>{t((nomidan ? QADAM_NOMIDAN : QADAM_TUGMA)[keyingi])}</button>{yetmaydi && <p id="reys-yetmaydi" className="dz-pastki__izoh">{yetmaydi}</p>}</div>}
      {qadam === 'yetkazdi' && <p className="dz-karta dz-matn !text-ok">{t('Yetkazildi. Yuk egasi tasdiqlagach reys yopiladi.')} {t('Pulni yuk egasidan olasiz: QURAI to‘lovni ushlamaydi.')}</p>}
      {qadam === 'yetkazdi' && <a className={`${KATTA} dz-btn--katta`} href={`/admin/yuk-reys?bron=${bron.id}`}>{t('Hujjatlar tayyor: TTN va akt')}</a>}
      {(qadam === 'bron' || qadam === 'keldi') && (
        <div className="flex flex-col gap-2"><div className="flex gap-2">
          <select className="dz-maydon flex-1" aria-label={t('Bekor qilish sababi')} value={bekorSabab} onChange={(e) => setBekorSabab(e.target.value)}>
            <option value="">{t('Bekor qilish sababi')}</option>{YT_BEKOR_SABAB.map((s) => <option key={s} value={s}>{t(s)}</option>)}
          </select>
          <button type="button" disabled={band || !bekorSabab} onClick={() => void bekor()} className="dz-btn shrink-0 !px-4">{t('Bekor qilish')}</button>
        </div><p className="dz-izoh">{t('Yuk ortilguncha bekor qilish mumkin, jarima yo‘q. Bekor qilishlar soni hisobingizda qoladi.')}</p></div>
      )}
    </section>
  );
}
/** Navbat taklifi kartasi: yuk faqat shu haydovchiga, qolgan soniya ko'rinadi. Qabul — bitta operation_id (qayta bosish ikkinchi bron qilmaydi). */
function NavbatKarta({ k, onTugadi, onYopildi }: { k: NavbatTaklif; onTugadi: Yangila; onYopildi: () => void }) {
  const belgi = useNarxBelgi(String(k.yuk_id));
  const [band, setBand] = useState(false);
  const op = useRef(yangiOperationId());
  const javob = async (j: 'qabul' | 'rad') => {
    setBand(true);
    const r = await ytNavbatJavob(k.yuk_id, j, j === 'qabul' ? op.current : yangiOperationId());
    setBand(false);
    if (!r.ok) { toast(xabar(r.code), 'danger'); onYopildi(); return; }
    if (j === 'qabul') { toast(t('Yuk sizniki. Yo‘lga chiqing.'), 'ok'); void onTugadi(); } else onYopildi();
  };
  return <TaklifOynasi y={k} kmTaxminiy={belgi.get(k.yuk_id)?.taxminiy} belgi={<NarxBelgisi b={belgi.get(k.yuk_id)} narx={k.narx_taklif_qqs_siz} />} sarlavha={t('Sizga yuk taklifi')} izoh={t('Bu yuk hozir faqat sizga taklif qilingan.')} soniya={k.soniya_qoldi} jami={Math.max(60, k.soniya_qoldi)} band={band} onQabul={() => void javob('qabul')} onOtkaz={() => void javob('rad')} onTugadi={onYopildi} />;
}
/** Bitta tugma: liniyadaman / yo'q. Liniyada turganda yangi mos yuk ekranga o'zi chiqadi. */
function LiniyaTugma({ onlayn, band, onBos }: { onlayn: boolean; band: boolean; onBos: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={onlayn} disabled={band} onClick={onBos} className="dz-liniya">
      <span className="min-w-0 flex-1"><span className="dz-sarlavha block">{onlayn ? t('Liniyadaman') : t('Liniyada emasman')}</span><span className="block text-[13px] leading-[18px] opacity-85">{onlayn ? t('Yangi yuk chiqsa, shu ekranga o‘zi keladi. Sahifani ochiq qoldiring.') : t('Yoqsangiz, yaqin yuk chiqqanda o‘zi ekranga keladi.')}</span></span>
      <span aria-hidden="true" className="dz-liniya__q" />
    </button>
  );
}
/** Bugun va shu hafta: yetkazilgan reyslar soni va kelishilgan narxi (pul kelgani emas — to'lov tomonlar o'rtasida). */
function DaromadKarta({ reyslar }: { reyslar: MenikiBron[] }) {
  const d = daromad(reyslar, new Date().toISOString());
  const katak = (nom: string, q: DaromadQism) => (
    <div className="min-w-0 rounded-2xl bg-surface-2 p-4"><span className="dz-izoh block">{nom}</span><b className="dz-narx dz-narx--kichik block break-words">{q.soni > 0 && q.soni === q.narxsiz ? '—' : <FmtN val={q.summa} kasr={Number.isInteger(q.summa) ? 0 : 2} />}</b><span className="dz-izoh">{t('{n} ta reys', { n: q.soni })}</span></div>
  );
  return <div className="grid grid-cols-2 gap-3">{katak(t('Bugun'), d.bugun)}{katak(t('Shu hafta'), d.hafta)}</div>;
}
const REYS_HOLAT: Record<string, string> = { bron: 'Qabul qilindi', keldi: 'Yuklash joyida', yuklandi: 'Yuklandi', yolda: 'Yo‘lda', yetkazdi: 'Yetkazildi' };
const QADAM_TUGMA: Record<string, string> ={ keldi: 'Yuklash joyiga keldim', yuklandi: 'Yukladim', yolda: 'Yo‘lga chiqdim', yetkazdi: 'Yetkazib berdim' };
const QADAM_NOMIDAN: Record<string, string> = { keldi: 'Haydovchi yuklash joyiga keldi', yuklandi: 'Yuk ortildi', yolda: 'Haydovchi yo‘lga chiqdi', yetkazdi: 'Yuk yetkazildi' };

function FotoTugma({ yorliq, band, onFayl }: { yorliq: string; band: boolean; onFayl: (f: File | null) => void }) {
  return <label className={`dz-foto ${band ? 'opacity-50' : ''}`}><Camera aria-hidden="true" />{yorliq}
    <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={band} onChange={(e) => onFayl(e.target.files?.[0] ?? null)} /></label>;
}

/** Firma: haydovchilar (firma a'zosi, login bo'yicha), mashinalar reestri va reyslarni tayinlash. Firma hamma reysni ko'radi. */
function FirmaPaneli({ reyslar, onYangila, parkBelgi }: { reyslar: MenikiBron[]; onYangila: Yangila; /** Mashinalarim o‘zgarsa park qayta o‘qiladi (yangi mashina darhol ko‘rinadi). */ parkBelgi: string }) {
  const [haydovchilar, setHaydovchilar] = useState<ParkHaydovchi[]>([]);
  const [mashinalar, setMashinalar] = useState<MashinaQator[]>([]);
  const [oz, setOz] = useState<OzPark | null>(null);
  const [login, setLogin] = useState('');
  const [qoshXato, setQoshXato] = useState<string | null>(null);
  const [qoshilmoqda, setQoshilmoqda] = useState(false);
  const [tanla, setTanla] = useState<Record<number, { h?: number; m?: number }>>({});
  const [band, setBand] = useState(false);
  const ol = useCallback(async () => { const [r, o] = await Promise.all([ytPark(), ytOzPark()]); if (o.ok) setOz(o.natija); if (r.ok) { setHaydovchilar(r.natija.haydovchilar ?? []); setMashinalar(r.natija.mashinalar ?? []); } }, []);
  useEffect(() => { void ol(); }, [ol, parkBelgi]);
  const qosh = async () => {
    if (!login.trim()) return;
    setBand(true); setQoshilmoqda(true); setQoshXato(null);
    const r = await ytHaydovchiQosh(login.trim());
    setBand(false); setQoshilmoqda(false);
    if (!r.ok) { setQoshXato(r.code); toast(xabar(r.code), 'danger'); return; }
    toast(t('Haydovchi qo‘shildi.'), 'ok'); setLogin(''); void ol();
  };
  const tayinla = async (b: MenikiBron) => {
    const s = tanla[b.id]; if (!s?.h) return;
    setBand(true); const r = await ytTayinla(b.id, s.h, s.m); setBand(false);
    if (!r.ok) { toast(xabar(r.code), 'danger'); return; }
    toast(t('Haydovchi tayinlandi.'), 'ok'); void onYangila();
  };
  const hammasi = firmaHaydovchilari(haydovchilar, oz);
  const maydon = 'dz-maydon min-w-[130px] flex-1';
  const { bog, menyu } = useKontekstMenyu();
  const firmaBandlari = (b: MenikiBron): Band[] => [
    ...(!b.haydovchi && !band && tanla[b.id]?.h && b.holat === 'bron' && (b.qadam === 'bron' || b.qadam === 'keldi')
      ? [{ nom: t('Tayinlash'), tasdiq: t('«{nom}» reysiga haydovchi tayinlansinmi?', { nom: b.yuk }), bos: () => void tayinla(b) }] : []),
    ...reysNusxaBandlari(b),
  ];
  return (
    <section className="dz-karta flex flex-col gap-3" aria-label={t('Firma parki')}>
      {menyu}
      <h2 className="dz-sarlavha">{t('Firma parki')}</h2>
      <div className="text-[13px]">{t('Haydovchilar')}: {hammasi.length === 0 ? '—' : hammasi.map((h) => h.ism).join(', ')} · {t('Mashinalar')}: {mashinalar.map((m) => m.davlat_raqami).join(', ') || '—'}</div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void qosh(); }}><input className={`${maydon} flex-1`} aria-label={t('Haydovchi logini (firma a‘zosi)')} aria-invalid={qoshXato != null} autoCapitalize="none" autoComplete="off" placeholder={t('Haydovchi logini (firma a‘zosi)')} value={login} onChange={(e) => { setLogin(e.target.value); setQoshXato(null); }} />
        <button type="submit" disabled={band || !login.trim()} className="dz-btn shrink-0 !px-4">{qoshilmoqda ? t('Qo‘shilmoqda…') : t('Qo‘shish')}</button></form>
      <Link className="dz-havola self-start" to={TASHUVCHI_YOLI}>{t('Akkauntsiz haydovchi qo‘shish (ism va telefon)')}</Link>
      {qoshXato && <p role="alert" className="m-0 text-[14px] text-danger">{xabar(qoshXato)}</p>}
      <p className="dz-izoh m-0">{t('Login bilan qo‘shish: haydovchi avval ro‘yxatdan o‘tib, firmangizga a’zo bo‘lsa.')}</p>
      {reyslar.length === 0 && <p className="text-[13px] text-text-mute">{t('Firma reyslari hozircha yo‘q.')}</p>}
      {reyslar.map((b) => (
        <article key={b.id} {...bog(() => firmaBandlari(b), { nom: b.yuk })} className="rounded-2xl bg-surface-2 p-3 text-[14px] leading-5">
          <div className="flex justify-between gap-2"><b>{b.yuk}</b><span className="shrink-0">{t(REYS_HOLAT[b.qadam] ?? 'Holat noma’lum')}</span></div>
          <div>{b.a_nom ?? '—'} → {b.b_nom ?? '—'}</div>
          {b.haydovchi ? <div className="text-text-mute">{t('Haydovchi')}: {b.haydovchi}</div>
            : (b.holat === 'bron' && (b.qadam === 'bron' || b.qadam === 'keldi')) && (
              <div className="mt-1 flex flex-wrap gap-2">
                <select className={maydon} aria-label={t('Haydovchi')} value={tanla[b.id]?.h ?? ''} onChange={(e) => setTanla({ ...tanla, [b.id]: { ...tanla[b.id], h: Number(e.target.value) || undefined } })}><option value="">{t('Haydovchi')}</option>{haydovchilar.map((h) => <option key={h.foydalanuvchi_id} value={h.foydalanuvchi_id}>{h.ism}</option>)}</select>
                <select className={maydon} aria-label={t('Mashina')} value={tanla[b.id]?.m ?? ''} onChange={(e) => setTanla({ ...tanla, [b.id]: { ...tanla[b.id], m: Number(e.target.value) || undefined } })}><option value="">{t('Mashina')}</option>{mashinalar.filter((m) => m.holat === 'faol').map((m) => <option key={m.id} value={m.id}>{m.davlat_raqami}</option>)}</select>
                <button type="button" disabled={band || !tanla[b.id]?.h} onClick={() => void tayinla(b)} className="dz-btn dz-btn--asosiy">{t('Tayinlash')}</button>
              </div>)}
        </article>
      ))}
    </section>
  );
}