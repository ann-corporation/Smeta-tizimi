/**
 * Haydovchi yuzi (Logistika P1): telefon-birinchi, katta tugmalar. Yo'l (docs/HAYDOVCHI_YOLI.md): mashina (HaydovchiRoyxat) → yuk (YukTopish, Takliflarim) → reys (ReysKarta). Qabul — poyga: bitta yutadi,
 * qadamlar keldi → yuklandi → yo'lda → yetkazdi (har biri bitta tugma), foto isbot, qabul qiluvchi + imzo, daromad ro'yxati.
 * Joylashuv ruxsati BIR marta, sababi bilan so'raladi (JoyRozilikKarta); rozilik bo'lmasa brauzer so'rovi ham chiqmaydi. Keyingi ish birinchi: manzil, navigator, bitta katta tugma.
 * Joy FAQAT faol reysda va sahifa ochiq paytda yuboriladi (PWA fon joylashuvini kafolatlamaydi — ekranni yoniq qoldiring). Server oxirgi nuqtani saqlaydi.
 * Narx QQS siz. Yakka haydovchi kompaniyasiz ishlaydi (profil — t2_yb_tashuvchi).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Phone, Truck } from 'lucide-react';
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

const xabar = (code: string) => t(YT_XATO[code] ?? 'Xatolik yuz berdi. Qayta urining.');
/** Rozilik berilmagan bo'lsa joy so'ralmaydi (brauzer oynasi ham chiqmaydi). */
const joyOl = () => (rozilikOl() === 'ha' ? qurilmaJoy() : Promise.resolve(null));
type Yangila = { (): PromiseLike<void> };
const KATTA = 'min-h-[52px] w-full rounded-xl px-4 text-[16px] font-semibold disabled:opacity-50';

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
  const [rozilik, setRozilik] = useState<JoyRozilik>(rozilikOl);
  /* Liniyaga chiqishdan oldin joylashuv bir marta so'raladi: joysiz liniyada turish yangi yuk xabarini bermaydi. */
  const [liniyaKutadi, setLiniyaKutadi] = useState(false);

  const yangila = useCallback(async () => {
    const p = await ytProfil();
    /* O'qish xatosi «ro'yxatdan o'tmagan» degani emas: ro'yxatdan o'tish shakli ko'rsatilmaydi, xato va qayta urinish chiqadi. */
    if (!p.ok) { setProfilXato(p.code); return; }
    setProfilXato(null); setProfil(p.natija.tashuvchi); setMashinalar(p.natija.mashinalar ?? []); torProfilXabar(p.natija.tashuvchi);
    if (p.natija.tashuvchi) { const m = await ytReys(); if (m.ok) setBronlar(m.natija.bronlar ?? []); }
  }, []);
  useEffect(() => { void yangila(); }, [yangila]);

  const faol = useMemo(() => bronlar.find((b) => b.mening && (b.holat === 'bron' || b.holat === 'yolda')) ?? null, [bronlar]);
  const firmaReyslar = useMemo(() => bronlar.filter((b) => !b.mening && (b.holat === 'bron' || b.holat === 'yolda' || b.holat === 'yetkazildi')), [bronlar]);
  const onlayn = !!profil?.onlayn;
  const takliflarim = useTakliflarim(!!profil && !faol, yangila);
  const baho = useBaho(!!profil && (!faol || tab === 'men'));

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
  if (profil === undefined) return <Sahifa sarlavha={t('Haydovchi')}><p className="p-4 text-text-mute">{t('Yuklanmoqda...')}</p></Sahifa>;
  if (!profil) return <Sahifa sarlavha={t('Haydovchi bo‘lish')}><HaydovchiRoyxat onTayyor={yangila} /></Sahifa>;

  const mashinaTayyor = mashinalar.some((m) => m.holat === 'faol' && m.yuk_t != null);
  const yakunlangan = bronlar.filter((b) => b.holat === 'yetkazildi' || b.holat === 'yopildi');

  return (
    <Sahifa sarlavha={tab == null ? t('Haydovchi') : t(TOR_HAYDOVCHI.tablar.find((x) => x.kod === tab)?.nom ?? 'Haydovchi')} tavsif={tab == null ? `${profil.ism} · ${reytingSon(profil.reyting_ortacha) != null ? '★ ' + reytingSon(profil.reyting_ortacha) : t('yangi')}` : undefined}
      amallar={tor?.rejim === 'oddiy' ? <button type="button" className="fz-btn min-h-[44px]" onClick={tor.och}><Truck size={16} aria-hidden="true" />{t('Haydovchi rejimi')}</button> : undefined}>
      <div className="mx-auto flex max-w-xl flex-col gap-4 p-3">
        {tab === 'yuklar' && faol && <YolKarta matn={t('Sizda faol reys bor. Yangi yuk shu reys tugagach olinadi.')} tugma={t('Reysni ochish')} onBos={() => tor?.otish('reys')} />}
        {tab === 'reys' && !faol && profil.tur !== 'firma' && <YolKarta matn={t('Hozir reysingiz yo‘q.')} tugma={t('Yuk topish')} onBos={() => tor?.otish('yuklar')} />}
        {bor('yuklar') && !faol && mashinaTayyor && <LiniyaTugma onlayn={onlayn} band={band} onBos={() => { if (!onlayn && rozilik == null) setLiniyaKutadi(true); else void holatBer(!onlayn); }} />}
        {bor('yuklar', 'reys') && rozilik == null && (faol || onlayn || liniyaKutadi) && <JoyRozilikKarta onJavob={(v) => { rozilikYoz(v); setRozilik(v); setLiniyaKutadi(false); if (liniyaKutadi) void holatBer(true); else if (v === 'ha') void qurilmaJoy(); }} />}
        {bor('yuklar', 'reys') && !faol && <BahoSorovi holat={baho.holat} yangila={baho.yangila} />}
        {bor('reys') && faol && <ReysKarta bron={faol} onYangila={yangila} />}
        {onlayn && !faol && takliflar.slice(0, 1).map((k) => <NavbatKarta key={k.yuk_id} k={k} onTugadi={yangila} onYopildi={() => setTakliflar((x) => x.filter((q) => q.yuk_id !== k.yuk_id))} />)}
        {bor('yuklar') && !faol && !mashinaTayyor && <Mashinalarim profil={profil} mashinalar={mashinalar} onYangila={yangila} />}
        {bor('yuklar') && !faol && <Takliflarim holat={takliflarim} onYangila={yangila} />}
        {bor('yuklar') && !faol && <YukTopish mashinalar={mashinalar} takliflar={takliflarim.royxat} tez={onlayn} navbatBor={takliflar.length > 0} oxirgiJoy={profil.joy_lat != null && profil.joy_lng != null ? { lat: Number(profil.joy_lat), lng: Number(profil.joy_lng) } : null} onOlindi={() => void yangila()} onTaklif={() => void takliflarim.yangila()} />}
        {bor('yuklar', 'reys') && rozilik === 'yoq' && (faol || onlayn) && <button type="button" className="min-h-[44px] self-start text-[13px] text-accent underline" onClick={() => { rozilikYoz('ha'); setRozilik('ha'); void qurilmaJoy(); }}>{t('Joylashuv o‘chiq. Yoqish')}</button>}
        {bor('reys') && profil.tur === 'firma' && <FirmaPaneli reyslar={firmaReyslar} onYangila={yangila} />}

        {bor('men') && <MeningBahom k={baho.holat?.mening ?? null} />}
        {tab === 'reys' && yakunlangan.length > 0 && <OtganReyslar reyslar={yakunlangan} />}
        {bor('daromad') && <section aria-label={t('Daromad')} className="rounded-xl border border-border p-3">
          <DaromadKarta reyslar={yakunlangan} />
          <h2 className="text-[15px] font-semibold">{t('Yetkazilgan reyslar')} ({yakunlangan.length})</h2>
          {yakunlangan.length === 0 && <p className="text-[13px] text-text-mute">{t('Hali yetkazilgan reys yo‘q.')}</p>}
          <ul className="mt-1 flex flex-col gap-1 text-[13px]">
            {yakunlangan.map((b) => <li key={b.id} className="flex flex-col gap-1"><div className="flex justify-between gap-2"><span>{b.yuk}</span><span><FmtN val={b.narx_qqs_siz} /> <span className="text-text-mute">{t('QQS siz')}</span></span></div></li>)}
          </ul>
          <p className="mt-2 text-[11px] text-text-mute">{t('Daromad hisobi: tomonlar kelishgan narx, QQS siz. To‘lov platformada ushlanmaydi — to‘lov holati tomonlar o‘rtasida.')}</p>
        </section>}
        {(tab === 'men' || (tab == null && mashinaTayyor)) && <Mashinalarim profil={profil} mashinalar={mashinalar} onYangila={yangila} />}
        {tab === 'men' && tor && <HaydovchiMen telefon={profil.telefon} faqat={tor.faqat} onOddiy={tor.yop} />}
      </div>
    </Sahifa>
  );
}

/** Tab bo'sh qolmaydi: nima bo'layotgani va keyingi qadam — bitta tugma. */
function YolKarta({ matn, tugma, onBos }: { matn: string; tugma: string; onBos: () => void }) {
  return <section className="flex flex-col gap-3 rounded-xl border border-border p-4"><p className="m-0 text-[16px]">{matn}</p><button type="button" onClick={onBos} className={`${KATTA} bg-accent text-white`}>{tugma}</button></section>;
}
/** Tugagan reyslar: nima, qayerdan qayerga, qachon. Pul — «Daromad» tabida. */
function OtganReyslar({ reyslar }: { reyslar: MenikiBron[] }) {
  return (
    <section aria-label={t('Yetkazilgan reyslar')} className="rounded-xl border border-border p-3">
      <h2 className="m-0 text-[15px] font-semibold">{t('Yetkazilgan reyslar')} ({reyslar.length})</h2>
      <ul className="m-0 mt-1 flex list-none flex-col p-0 text-[14px]">{reyslar.map((b) => <li key={b.id} className="border-t border-border py-2 first:border-t-0"><b className="block break-words">{b.yuk}</b><span className="text-text-mute">{b.a_nom ?? '—'} → {b.b_nom ?? '—'} · {sanaToshkent(b.yetkazildi_vaqt) ?? '—'}</span></li>)}</ul>
    </section>
  );
}

/** Joylashuv ruxsati: bir marta, sababi oddiy tilda. «Hozir emas» — reys baribir ishlaydi. */
function JoyRozilikKarta({ onJavob }: { onJavob: (v: 'ha' | 'yoq') => void }) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-accent p-3" aria-label={t('Joylashuvga ruxsat')}>
      <h2 className="m-0 text-[15px] font-semibold">{t('Joylashuvga ruxsat berasizmi?')}</h2>
      <p className="m-0 text-[14px]">{t('Yoningizdagi yukni topamiz, yuk egasi esa reys paytida mashina qayerdaligini ko‘radi. Joy faqat shu sahifa ochiq turganda yuboriladi.')}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onJavob('yoq')} className={`${KATTA} border border-border`}>{t('Hozir emas')}</button>
        <button type="button" onClick={() => onJavob('ha')} className={`${KATTA} bg-accent text-white`}>{t('Ruxsat beraman')}</button>
      </div>
    </section>
  );
}

function ReysKarta({ bron, onYangila }: { bron: MenikiBron; onYangila: Yangila }) {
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
  useEffect(() => { let tirik = true; void yhOl(bron.id).then((r) => { if (tirik && r.ok && r.natija.buyurtmachi) setEga({ nom: r.natija.buyurtmachi.nom ?? null, telefon: r.natija.buyurtmachi.telefon ?? null }); }); return () => { tirik = false; }; }, [bron.id]);
  const [vaqtlar, setVaqtlar] = useState<HolatVaqtlar | null>(null);
  useEffect(() => { let tirik = true; void ytYakun(bron.id).then((r) => { if (tirik && r.ok) setVaqtlar(r.natija.vaqtlar); }); return () => { tirik = false; }; }, [bron.id, qadam]);
  const manzil = keyingiManzil({ ...bron, qadam }, bekatlar);
  const joriyBekat = qadam === 'yolda' ? manzil.bekat : null;
  const belgila = async (b: Bekat) => {
    setBand(true);
    const belgi = b.keldi ? 'tushirildi' as const : 'keldi' as const;
    const j = belgi === 'keldi' ? await joyOl() : null;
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
    let ekstra: { qabul_nom?: string; imzo_r2_kalit?: string } = {};
    if (keyingi === 'yetkazdi') {
      ekstra = { qabul_nom: qabulNom.trim() };
      const blob = await imzo.current?.blob();
      if (blob) { const y = await ytFaylYukla(blob); if (y.ok) ekstra.imzo_r2_kalit = y.r2_kalit; }
    }
    const r = await ytQadam(bron.id, keyingi, ekstra);
    setBand(false);
    if (!r.ok) { toast(xabar(r.code), 'danger'); if (r.code === 'QADAM_TARTIB') void onYangila(); return; }
    /* Joylashuv dalili: faqat ruxsat berilgan bo'lsa va tugma bosilgan paytda. Yozilmasa — qadam baribir o'tgan. */
    if (keyingi === 'keldi' || keyingi === 'yuklandi' || keyingi === 'yetkazdi') void joyOl().then(async (j) => {
      if (!j) return; const d = await lgQadamJoy(bron.id, keyingi, j);
      if (d.ok && d.natija.masofa_m != null && keyingi === 'keldi') toast(d.natija.masofa_m <= 500 ? t('Joyda ekaningiz tasdiqlandi.') : t('Belgilangan joydan {n} km uzoqdasiz.', { n: (d.natija.masofa_m / 1000).toFixed(1) }), d.natija.masofa_m <= 500 ? 'ok' : 'warn');
    });
    setQadam(keyingi); if (keyingi === 'yetkazdi') void onYangila();
  };
  const bekor = async () => { setBand(true); const r = await ytBekor(bron.id, bekorSabab); setBand(false); if (!r.ok) toast(xabar(r.code), 'danger'); else void onYangila(); };

  return (
    <section className="flex flex-col gap-3 rounded-xl border-2 border-accent p-3" aria-label={t('Joriy reys')}>
      <div><p className="m-0 text-[13px] text-text-mute">{t('Joriy reys')}: {bron.yuk}</p>
        <h2 className="m-0 break-words text-[20px] font-semibold" data-testid="keyingi-manzil">{qadam === 'yetkazdi' ? t('Reys tugadi') : <>{qadam === 'bron' ? t('Yuklashga') : qadam === 'keldi' || qadam === 'yuklandi' ? t('Yuklash') : t('Tushirishga')}: {manzil.nom ?? t('joy noma’lum')}</>}</h2></div>
      {qadam !== 'yetkazdi' && qadam !== 'keldi' && <NavigatorTugma katta nuqtalar={[manzil.p, ...(manzil.p ? manzil.yoldagilar : [])]} nom={manzil.nom} />}
      <div className="text-[13px]">{bron.a_nom ?? '—'} → {bron.b_nom ?? '—'} · <b><FmtN val={bron.narx_qqs_siz} /></b>{' UZS '}<span className="text-text-mute">{t('QQS siz')}</span></div>
      {ega && (ega.nom || ega.telefon) && <div className="flex items-center justify-between gap-2" data-testid="reys-egasi"><span className="min-w-0 break-words text-[14px]">{t('Yuk egasi')}: <b>{ega.nom ?? '—'}</b></span>{ega.telefon && <a className="inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-xl border border-border px-4 text-[15px] font-semibold" href={`tel:${ega.telefon.replace(/[^+\d]/g, '')}`}><Phone size={18} aria-hidden="true" />{t('Qo‘ng‘iroq')}</a>}</div>}
      <HolatQatori qadam={qadam} vaqtlar={vaqtlar} />
      {joriyBekat && (
        <div className="flex flex-col gap-2">
          {joriyBekat.keldi && <input className="h-12 w-full rounded-lg border border-border bg-surface px-3 text-[16px]" inputMode="decimal" aria-label={t('Shu yerda tushirildi, tonna')} placeholder={`${t('Shu yerda tushirildi, tonna')}${joriyBekat.tonna != null ? ` (${t('reja')}: ${joriyBekat.tonna})` : ''}`} value={fakt} onChange={(e) => setFakt(e.target.value)} />}
          <button type="button" disabled={band} onClick={() => void belgila(joriyBekat)} className={`${KATTA} bg-accent text-white`}>{joriyBekat.keldi ? t('Tushirdim') : t('Tushirish joyiga keldim')}</button>
        </div>
      )}
      {bekatlar.length > 1 && qadam !== 'yetkazdi' && (
        <details className="text-[13px]" open={qadam !== 'yolda'}><summary className="min-h-[44px] cursor-pointer py-2">{t('Tushirish joylari')}: {bekatlar.filter((x) => x.tushirildi).length}/{bekatlar.length}</summary>
          <BekatTartib band={band} qatorlar={bekatlar.map((x) => ({ id: String(x.id), nom: x.nom, qotgan: !!x.keldi, ost: <span className="text-[12px] text-text-mute">{[x.tonna != null ? `${x.tonna} ${t('t')}` : null, x.tushirildi ? t('tushirildi') : x.keldi ? t('keldi') : null].filter(Boolean).join(' · ')}</span> }))}
            onTartib={(q) => void tartibla(q.map((z) => Number(z.id)))} /></details>
      )}
      {(keyingi === 'yuklandi' || keyingi === 'yolda') && !foto.yuklash && <FotoTugma yorliq={t('Yuklash fotosi')} band={band} onFayl={(f) => void fotoYukla('yuklash', f)} />}
      {keyingi === 'yetkazdi' && !joriyBekat && (
        <>
          {!foto.yetkazish && <FotoTugma yorliq={t('Yetkazish fotosi')} band={band} onFayl={(f) => void fotoYukla('yetkazish', f)} />}
          <input className="h-12 w-full rounded-lg border border-border px-3 text-[16px]" placeholder={t('Qabul qiluvchi ism-familiyasi')} value={qabulNom} onChange={(e) => setQabulNom(e.target.value)} />
          <ImzoTaxtasi ref={imzo} yorliq={t('Qabul qiluvchi imzosi')} />
        </>
      )}
      {keyingi && !joriyBekat && <button type="button" disabled={band || (keyingi === 'yetkazdi' && (!qabulNom.trim() || !foto.yetkazish))} onClick={() => void bajar()} className={`${KATTA} bg-accent text-white`}>{t(QADAM_TUGMA[keyingi])}</button>}
      {qadam === 'yetkazdi' && <p className="text-[14px] text-ok">{t('Yetkazildi. Yuk egasi tasdiqlagach reys yopiladi.')} {t('Pulni yuk egasidan olasiz: QURAI to‘lovni ushlamaydi.')}</p>}
      {(qadam === 'bron' || qadam === 'keldi') && (
        <div className="flex flex-col gap-1"><div className="flex gap-2">
          <select className="h-11 min-w-0 flex-1 rounded-lg border border-border px-2" aria-label={t('Bekor qilish sababi')} value={bekorSabab} onChange={(e) => setBekorSabab(e.target.value)}>
            <option value="">{t('Bekor qilish sababi')}</option>{YT_BEKOR_SABAB.map((s) => <option key={s} value={s}>{t(s)}</option>)}
          </select>
          <button type="button" disabled={band || !bekorSabab} onClick={() => void bekor()} className="h-11 rounded-lg border border-border px-3">{t('Bekor qilish')}</button>
        </div><p className="m-0 text-[12px] text-text-mute">{t('Yuk ortilguncha bekor qilish mumkin, jarima yo‘q. Bekor qilishlar soni hisobingizda qoladi.')}</p></div>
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
  return <TaklifOynasi y={k} belgi={<NarxBelgisi b={belgi.get(k.yuk_id)} narx={k.narx_taklif_qqs_siz} />} sarlavha={t('Sizga yuk taklifi')} izoh={t('Bu yuk hozir faqat sizga taklif qilingan.')} soniya={k.soniya_qoldi} jami={Math.max(60, k.soniya_qoldi)} band={band} onQabul={() => void javob('qabul')} onOtkaz={() => void javob('rad')} onTugadi={onYopildi} />;
}
/** Bitta tugma: liniyadaman / yo'q. Liniyada turganda yangi mos yuk ekranga o'zi chiqadi. */
function LiniyaTugma({ onlayn, band, onBos }: { onlayn: boolean; band: boolean; onBos: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={onlayn} disabled={band} onClick={onBos} className={`flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl px-4 py-2 text-left disabled:opacity-60 ${onlayn ? 'bg-ok text-white' : 'border border-border bg-surface-2 text-text'}`}>
      <span className="min-w-0"><span className="block text-[18px] font-semibold">{onlayn ? t('Liniyadaman') : t('Liniyada emasman')}</span><span className="block text-[13px] opacity-90">{onlayn ? t('Yangi yuk chiqsa, shu ekranga o‘zi keladi. Sahifani ochiq qoldiring.') : t('Yoqsangiz, yaqin yuk chiqqanda o‘zi ekranga keladi.')}</span></span>
      <span aria-hidden="true" className={`flex h-8 w-14 shrink-0 items-center rounded-full p-1 ${onlayn ? 'justify-end bg-white/35' : 'justify-start bg-border'}`}><span className="h-6 w-6 rounded-full bg-white shadow" /></span>
    </button>
  );
}
/** Bugun va shu hafta: yetkazilgan reyslar soni va kelishilgan narxi (pul kelgani emas — to'lov tomonlar o'rtasida). */
function DaromadKarta({ reyslar }: { reyslar: MenikiBron[] }) {
  const d = daromad(reyslar, new Date().toISOString());
  const katak = (nom: string, q: DaromadQism) => (
    <div className="rounded-lg bg-surface-2 p-3"><span className="block text-[13px] text-text-mute">{nom}</span><b className="block text-[20px]">{q.soni > 0 && q.soni === q.narxsiz ? '—' : <FmtN val={q.summa} />}</b><span className="text-[13px] text-text-mute">{t('{n} ta reys', { n: q.soni })}</span></div>
  );
  return <div className="mb-3 grid grid-cols-2 gap-2">{katak(t('Bugun'), d.bugun)}{katak(t('Shu hafta'), d.hafta)}</div>;
}
const QADAM_TUGMA: Record<string, string> = { keldi: 'Yuklash joyiga keldim', yuklandi: 'Yukladim', yolda: 'Yo‘lga chiqdim', yetkazdi: 'Yetkazib berdim' };

function FotoTugma({ yorliq, band, onFayl }: { yorliq: string; band: boolean; onFayl: (f: File | null) => void }) {
  return <label className={`${KATTA} flex cursor-pointer items-center justify-center bg-surface-2 text-center ${band ? 'opacity-50' : ''}`}>📷 {yorliq}
    <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={band} onChange={(e) => onFayl(e.target.files?.[0] ?? null)} /></label>;
}

/** Firma: haydovchilar (firma a'zosi, login bo'yicha), mashinalar reestri va reyslarni tayinlash. Firma hamma reysni ko'radi. */
function FirmaPaneli({ reyslar, onYangila }: { reyslar: MenikiBron[]; onYangila: Yangila }) {
  const [haydovchilar, setHaydovchilar] = useState<ParkHaydovchi[]>([]);
  const [mashinalar, setMashinalar] = useState<MashinaQator[]>([]);
  const [login, setLogin] = useState('');
  const [tanla, setTanla] = useState<Record<number, { h?: number; m?: number }>>({});
  const [band, setBand] = useState(false);
  const ol = useCallback(async () => { const r = await ytPark(); if (r.ok) { setHaydovchilar(r.natija.haydovchilar ?? []); setMashinalar(r.natija.mashinalar ?? []); } }, []);
  useEffect(() => { void ol(); }, [ol]);
  const qosh = async () => { setBand(true); const r = await ytHaydovchiQosh(login.trim()); setBand(false); if (!r.ok) { toast(xabar(r.code), 'danger'); return; } setLogin(''); void ol(); };
  const tayinla = async (b: MenikiBron) => {
    const s = tanla[b.id]; if (!s?.h) return;
    setBand(true); const r = await ytTayinla(b.id, s.h, s.m); setBand(false);
    if (!r.ok) { toast(xabar(r.code), 'danger'); return; }
    toast(t('Haydovchi tayinlandi.'), 'ok'); void onYangila();
  };
  const maydon = 'h-11 rounded-lg border border-border px-2';
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border p-3" aria-label={t('Firma parki')}>
      <h2 className="text-[15px] font-semibold">{t('Firma parki')}</h2>
      <div className="text-[13px]">{t('Haydovchilar')}: {haydovchilar.length === 0 ? '—' : haydovchilar.map((h) => h.ism).join(', ')} · {t('Mashinalar')}: {mashinalar.map((m) => m.davlat_raqami).join(', ') || '—'}</div>
      <div className="flex gap-2"><input className={`${maydon} flex-1`} placeholder={t('Haydovchi logini (firma a‘zosi)')} value={login} onChange={(e) => setLogin(e.target.value)} />
        <button type="button" disabled={band || !login.trim()} onClick={() => void qosh()} className="h-11 rounded-lg border border-border px-3">{t('Qo‘shish')}</button></div>
      {reyslar.length === 0 && <p className="text-[13px] text-text-mute">{t('Firma reyslari hozircha yo‘q.')}</p>}
      {reyslar.map((b) => (
        <article key={b.id} className="rounded-lg border border-border p-2 text-[13px]">
          <div className="flex justify-between gap-2"><b>{b.yuk}</b><span>{b.holat}</span></div>
          <div>{b.a_nom ?? '—'} → {b.b_nom ?? '—'}</div>
          {b.haydovchi ? <div className="text-text-mute">{t('Haydovchi')}: {b.haydovchi} · {b.qadam}</div>
            : (b.holat === 'bron' && (b.qadam === 'bron' || b.qadam === 'keldi')) && (
              <div className="mt-1 flex flex-wrap gap-2">
                <select className={maydon} aria-label={t('Haydovchi')} value={tanla[b.id]?.h ?? ''} onChange={(e) => setTanla({ ...tanla, [b.id]: { ...tanla[b.id], h: Number(e.target.value) || undefined } })}><option value="">{t('Haydovchi')}</option>{haydovchilar.map((h) => <option key={h.foydalanuvchi_id} value={h.foydalanuvchi_id}>{h.ism}</option>)}</select>
                <select className={maydon} aria-label={t('Mashina')} value={tanla[b.id]?.m ?? ''} onChange={(e) => setTanla({ ...tanla, [b.id]: { ...tanla[b.id], m: Number(e.target.value) || undefined } })}><option value="">{t('Mashina')}</option>{mashinalar.filter((m) => m.holat === 'faol').map((m) => <option key={m.id} value={m.id}>{m.davlat_raqami}</option>)}</select>
                <button type="button" disabled={band || !tanla[b.id]?.h} onClick={() => void tayinla(b)} className="h-11 rounded-lg bg-accent px-3 text-white">{t('Tayinlash')}</button>
              </div>)}
        </article>
      ))}
    </section>
  );
}