/**
 * «Yuk topish»: ochiq yuklar haydovchi tanlagan joyga yaqinlik bo'yicha. Liniyaga chiqish shart emas. Sig'maydigan yukni server bermaydi; mashina turi boshqasi — belgi bilan.
 * Qat'iy narx — bitta tugma «Olaman»; narx kelishiladigan yukda haydovchi o'z narxini yozadi. Masofa km va taxminiy vaqt bilan, koordinata yo'q.
 * Ekran xaritadan boshlanadi. Liniyada turgan haydovchiga yangi mos yuk butun ekranli karta bo'lib keladi (TaklifOynasi) — ro'yxatdan qidirmaydi.
 * Yuk egasi: kompaniya nomi va STIR tasdig'i (20270220110000). Server hali yangilanmagan bo'lsa shu qator sababi bilan aytiladi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BadgeCheck, Banknote, CalendarDays, Package } from 'lucide-react';
import { toast } from '../../umumiy/ui/Toast';
import { tasdiqSora } from '../../umumiy/ui/tasdiq-yadro';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { Avatar, BoshYuza, NarxKatta, SkeletKartalar, XaritaVaraq, YolChizigi } from '../../umumiy/ui/Yuza';
import { FmtN } from '../../lib/format';
import { xaritaQamrov } from '../../lib/logistika/xarita';
import { UZ_MARKAZ, UZ_ZOOM } from '../../lib/yuk-tashish/geo';
import { t } from '../../i18n/til';
import TileMap, { type XaritaBelgi } from '../../components/yuk/TileMap';
import { moslikBilanTartib, yukMoslik, type Moslik } from '../../lib/yuk-tashish/moslik';
import { joyEslab, joySaqla, taxminiyDaqiqa, type MeningTaklifim, type QidiruvJoyi as Joy, type YukEgasi } from '../../lib/yuk-tashish/yuk-topish';
import { qurilmaJoy, rozilikOl } from '../../lib/logistika/qurilma-joy';
import { YT_XATO, ytQabul, ytYaqin, ytYukEgalari, type MashinaQator, type YaqinYuk } from '../../api/t2-yuk-tashish';
import { QidiruvJoyi } from './QidiruvJoyi';
import { TAKLIF_MATN } from './Takliflarim';
import { TaklifOynasi } from './TaklifOynasi';
import { Reyting } from './BahoSorovi';
import { NarxBelgisi, useNarxBelgi } from './TizimNarxi';
import { vaqtMatni } from './vaqt-matni';
import { masofaMatni, yolMasofaMatni } from '../../lib/logistika/masofa';

const xabar = (code: string) => t(YT_XATO[code] ?? 'Xatolik yuz berdi. Qayta urining.');
const RADIUSLAR = [150, 500, 1500] as const;
const TOLOV: Readonly<Record<string, string>> = { naqd: 'Naqd', otkazma: 'Bank o‘tkazmasi', ikkalasi: 'Naqd yoki bank o‘tkazmasi' };
const kun = (iso: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}` : null);
/** Yangi yuk kartasi ekranda turadigan vaqt. Faqat ko'rinish muddati: tugasa yuk ro'yxatda qoladi (server navbati emas). */
const YANGI_SONIYA = 30;

export function YukTopish({ mashinalar, takliflar, oxirgiJoy, onOlindi, onTaklif, tez, navbatBor = false, xaritaJoy }: {
  mashinalar: MashinaQator[]; takliflar: readonly MeningTaklifim[]; oxirgiJoy: { lat: number; lng: number } | null;
  /** Yuk olindi (reys ochiladi). */ onOlindi: () => void; /** Narx yuborildi. */ onTaklif: () => void; /** Liniyada: ro'yxat tez-tez yangilanadi va yangi yuk karta bo'lib chiqadi. */ tez: boolean; /** Server navbat taklifi ekranda — yangi yuk kartasi ustiga chiqmaydi. */ navbatBor?: boolean;
  /** Xarita chiziladigan joy (sahifa varag'ining tepasi). Berilmasa — o'z xarita va varag'i bilan chiziladi. */ xaritaJoy?: HTMLElement | null;
}) {
  const [joy, setJoy] = useState<Joy | null>(() => joyEslab() ?? (oxirgiJoy ? { nom: t('Oxirgi turgan joyim'), p: oxirgiJoy, manba: 'qurilma' } : null));
  const [radius, setRadius] = useState<number>(150);
  const [yuklar, setYuklar] = useState<YaqinYuk[] | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [egalar, setEgalar] = useState<Map<number, YukEgasi> | 'yoq'>(new Map());
  const [faqatTur, setFaqatTur] = useState(false);
  const [narx, setNarx] = useState<Record<number, string>>({});
  const [band, setBand] = useState<number | null>(null);
  const joyTanla = (j: Joy) => { joySaqla(j); setJoy(j); setYuklar(null); };

  /* «Hozir turgan joyim» oldin tanlangan bo'lsa — sahifa ochilganda bir marta jim yangilanadi (ruxsat berilgan bo'lsagina). */
  useEffect(() => {
    if (joy?.manba !== 'qurilma' || rozilikOl() !== 'ha') return;
    let tirik = true;
    void qurilmaJoy().then((q) => { if (tirik && q) joyTanla({ nom: t('Hozir turgan joyim'), p: { lat: q.lat, lng: q.lng }, manba: 'qurilma' }); });
    return () => { tirik = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const lat = joy?.p.lat, lng = joy?.p.lng;
  const navbat = useRef(0);
  const yukla = useCallback(async () => {
    if (lat == null || lng == null) return;
    const men = ++navbat.current;
    const r = await ytYaqin({ lat, lng, radius_km: radius });
    if (men !== navbat.current) return;
    if (!r.ok) { setXato(r.code); return; }
    setXato(null); setYuklar(r.natija.yuklar);
  }, [lat, lng, radius]);
  useEffect(() => {
    void yukla();
    const id = setInterval(() => { if (document.visibilityState === 'visible') void yukla(); }, tez ? 20000 : 60000);
    return () => { clearInterval(id); navbat.current++; };
  }, [yukla, tez]);

  /* Yuk egalari — faqat ro'yxat tarkibi o'zgarganda (har yangilanishda emas). */
  const idlar = (yuklar ?? []).map((y) => y.id).sort((a, b) => a - b).join(',');
  useEffect(() => {
    if (!idlar) return;
    let tirik = true;
    void ytYukEgalari(idlar.split(',').map(Number)).then((r) => { if (tirik) setEgalar(r.ok ? new Map(r.natija.map((e) => [e.yuk_id, e])) : 'yoq'); });
    return () => { tirik = false; };
  }, [idlar]);

  const belgi = useNarxBelgi(idlar);

  const faolMashina = useMemo(() => mashinalar.filter((m) => m.holat === 'faol'), [mashinalar]);
  const tartib = useMemo(() => moslikBilanTartib(yuklar ?? [], (y) => yukMoslik({ ...y, a_lat: null, a_lng: null }, faolMashina, null, 0), (y) => y.joydan_km), [yuklar, faolMashina]);
  const korinadi = faqatTur ? tartib.filter((y) => y.moslik.tur !== 'boshqa') : tartib;
  const boshqaTur = tartib.filter((y) => y.moslik.tur === 'boshqa').length;
  const sigimYoq = !faolMashina.some((m) => m.yuk_t != null);

  /* Yangi yuk kartasi: liniyaga chiqqandagi birinchi ro'yxat «ko'rilgan»; keyin paydo bo'lgan mos yuk — bitta karta. O'tkazilgani qayta chiqmaydi. */
  const korgan = useRef<Set<number> | null>(null);
  const [yangi, setYangi] = useState<number | null>(null);
  useEffect(() => { korgan.current = null; setYangi(null); }, [tez, lat, lng, radius]);
  useEffect(() => {
    if (!tez || yuklar == null) return;
    const avval = korgan.current;
    if (avval) {
      const y = tartib.find((q) => !avval.has(q.id) && q.moslik.mumkin && q.moslik.tur !== 'boshqa' && (q.narx_rejim !== 'qat_iy' || q.narx_taklif_qqs_siz != null));
      if (y && yangi == null && !navbatBor) setYangi(y.id);
    }
    korgan.current = new Set([...(avval ?? []), ...yuklar.map((q) => q.id)]);
  }, [yuklar, tez]); // eslint-disable-line react-hooks/exhaustive-deps
  const yangiYuk = yangi != null && !navbatBor && !sigimYoq ? tartib.find((y) => y.id === yangi) ?? null : null;
  const olmadi = () => setYangi(null);

  const ol = async (y: YaqinYuk, aytilgan?: number | null) => {
    const qatiy = y.narx_rejim === 'qat_iy', n = aytilgan ?? Number(narx[y.id]);
    setBand(y.id);
    const r = qatiy ? await ytQabul(y.id, 'bron') : await ytQabul(y.id, 'taklif', n);
    setBand(null); setYangi(null);
    if (!r.ok) { toast(xabar(r.code), 'danger'); void yukla(); return; }
    toast(qatiy ? t('Yuk sizniki. Yo‘lga chiqing.') : t('Narxingiz yuborildi. Yuk egasi javob bersa, shu yerda ko‘rinadi.'), 'ok');
    if (qatiy) onOlindi(); else { setNarx((x) => ({ ...x, [y.id]: '' })); onTaklif(); }
  };

  /* Ro'yxatdagi «Olaman» yukni darhol band qiladi — avval yo'nalish, yuk va narx bilan bir marta so'raladi (butun ekranli taklif kartasining o'zi tasdiq). */
  const olSorab = async (y: YaqinYuk, toliq: string) => {
    const narxi = y.narx_taklif_qqs_siz == null ? '—' : `${y.narx_taklif_qqs_siz.toLocaleString('ru-RU')} ${t('so‘m')} (${t('QQS siz')})`;
    if (await tasdiqSora({ sarlavha: t('Shu yukni olasizmi?'), tasdiqMatni: t('Olaman'), matn: `${y.a_nom ?? '—'} → ${y.b_nom ?? '—'}\n${toliq}\n${t('Narx')}: ${narxi}` })) await ol(y);
  };

  const belgilar: XaritaBelgi[] = [
    ...(joy ? [{ id: 'men', lat: joy.p.lat, lng: joy.p.lng, yorliq: joy.nom, rang: 'mashina' as const }] : []),
    ...korinadi.filter((y) => y.a_lat != null && y.a_lng != null).map((y) => ({ id: 'y' + y.id, lat: y.a_lat as number, lng: y.a_lng as number, yorliq: y.nom, rang: 'yuk' as const, ...(y.narx_taklif_qqs_siz != null ? { narx: y.narx_taklif_qqs_siz.toLocaleString('ru-RU') } : {}) })),
  ];
  /* Yuklar bor — hammasi ko'rinadigan masshtab; hali yo'q — qidiruv joyi. */
  const qamrov = belgilar.length > 1 ? xaritaQamrov(belgilar, 340, 230) : { markaz: joy?.p ?? UZ_MARKAZ, zoom: joy ? (radius === 150 ? 8 : 6) : UZ_ZOOM };

  const xarita = <TileMap markaz={qamrov.markaz} zoom={Math.min(qamrov.zoom, 11)} belgilar={belgilar} sigdir={11} jonli={`${lat},${lng},${radius}`} yorliq={t('Yaqin yuklar xaritasi')} balandlik={300} onBelgi={(id) => document.getElementById('yuk-karta-' + id.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'center' })} />;
  const tarkib = (
    <section className="flex flex-col gap-4" aria-label={t('Yuk topish')}>
      {yangiYuk && <TaklifOynasi key={yangiYuk.id} y={yangiYuk} sarlavha={t('Yangi yuk!')} izoh={t('Vaqt tugasa, yuk ro‘yxatda qoladi.')} soniya={YANGI_SONIYA} jami={YANGI_SONIYA} band={band != null} narxKerak={yangiYuk.narx_rejim !== 'qat_iy'}
        kmTaxminiy={belgi.get(yangiYuk.id)?.taxminiy} belgi={<NarxBelgisi b={belgi.get(yangiYuk.id)} narx={yangiYuk.narx_taklif_qqs_siz} />} ega={egalar !== 'yoq' && egalar.get(yangiYuk.id) ? <EgaQatori e={egalar.get(yangiYuk.id) as YukEgasi} /> : undefined} onQabul={(n) => void ol(yangiYuk, n)} onOtkaz={olmadi} onTugadi={olmadi} />}
      <QidiruvJoyi joy={joy} onJoy={joyTanla} />
      {joy && (
        <>
          <div className="dz-chiplar" role="group" aria-label={t('Qancha uzoqdan')}>
            {RADIUSLAR.map((r) => <button key={r} type="button" aria-pressed={radius === r} onClick={() => { setRadius(r); setYuklar(null); }} className="dz-chip">{r === 1500 ? t('Butun O‘zbekiston') : `${r} ${t('km')}`}</button>)}
            {boshqaTur > 0 && <button type="button" aria-pressed={faqatTur} onClick={() => setFaqatTur(!faqatTur)} className="dz-chip">{t('Mashinam turiga mosi')}</button>}
          </div>
          {xato && <div role="alert" className="flex flex-wrap items-center gap-2 text-[14px]">{xabar(xato)}<button type="button" className="fz-btn min-h-[44px]" onClick={() => void yukla()}>{t('Qayta urinish')}</button></div>}
          {!xato && yuklar == null && <SkeletKartalar matn={t('Yuklar qidirilmoqda…')} />}
          {yuklar != null && korinadi.length > 0 && <h2 className="dz-sarlavha" data-testid="yuk-soni">{t('{n} ta yuk topildi', { n: korinadi.length })}</h2>}
          {yuklar != null && !korinadi.length && (
            <BoshYuza matn={<h2 className="dz-sarlavha" data-testid="yuk-soni">{t('Hozircha bu yerda yuk yo‘q')}</h2>} izoh={radius < 1500 ? t('Uzoqroqdan qidirib ko‘ring yoki boshqa joyni tanlang.') : t('Butun O‘zbekistonda mashinangizga mos ochiq yuk topilmadi. Yuqoridagi «Liniyadaman» ni yoqsangiz, yaqin yuk chiqqanda o‘zi ekranga keladi (sahifa ochiq tursa).')}
              amal={radius < 1500 ? <button type="button" className="dz-btn dz-btn--yumshoq" onClick={() => { setRadius(1500); setYuklar(null); }}>{t('Butun O‘zbekistondan qidirish')}</button> : undefined} />
          )}
          {korinadi.map((y) => {
            const ega = egalar === 'yoq' ? null : egalar.get(y.id) ?? null;
            const mening = takliflar.find((x) => x.yuk_id === y.id && (x.natija === 'kutilmoqda' || x.natija === 'qarshi'));
            const qatiy = y.narx_rejim === 'qat_iy', d1 = kun(y.sana_dan), d2 = kun(y.sana_gacha);
            const kunlar = d1 ? (d2 && d2 !== d1 ? `${d1} – ${d2}` : d1) : null;
            const toliq = [y.nom, y.tonna != null ? `${String(y.tonna).replace('.', ',')} ${t('t')}` : null, y.hajm_m3 != null ? `${String(y.hajm_m3).replace('.', ',')} ${t('m³')}` : null].filter(Boolean).join(' · ');
            const vaqt = vaqtMatni(taxminiyDaqiqa(y.masofa_km)), kelish = vaqtMatni(taxminiyDaqiqa(y.joydan_km, true));
            return (
              <article key={y.id} id={'yuk-karta-' + y.id} className="dz-karta flex flex-col gap-4" aria-label={`${y.a_nom ?? '—'} → ${y.b_nom ?? '—'}`}>
                <div className="flex items-start justify-between gap-3">
                  <p className="m-0 min-w-0">{y.narx_taklif_qqs_siz != null ? <NarxKatta kichik qiymat={y.narx_taklif_qqs_siz} izoh={qatiy ? '' : ` · ${t('kelishiladi')}`} /> : <span className="dz-sarlavha">{qatiy ? t('Yuk egasi narx yozmagan.') : t('Narxni siz aytasiz')}</span>}<NarxBelgisi b={belgi.get(y.id)} narx={y.narx_taklif_qqs_siz} /></p>
                  <MoslikBelgi m={y.moslik} />
                </div>
                <YolChizigi a={y.a_nom} b={y.b_nom} aIzoh={<>{t('Yuklash joyigacha')}: {masofaMatni(y.joydan_km, 'chiziq') ?? '—'}{kelish ? ` (${kelish})` : ''}</>} bIzoh={yolMasofaMatni(y.masofa_km, belgi.get(y.id)?.taxminiy) && <>{t('Yo‘l')}: {yolMasofaMatni(y.masofa_km, belgi.get(y.id)?.taxminiy)}{vaqt ? ` (${vaqt})` : ''}</>} />
                <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-[14px] leading-5 text-text-dim [&_svg]:h-[17px] [&_svg]:w-[17px] [&_svg]:text-text-mute">
                  <span className="inline-flex items-center gap-1.5"><Package aria-hidden="true" />{toliq}</span>
                  {kunlar && <span className="inline-flex items-center gap-1.5"><CalendarDays aria-hidden="true" />{kunlar}</span>}
                  {TOLOV[y.tolov_shakli] && <span className="inline-flex items-center gap-1.5"><Banknote aria-hidden="true" /><span className="sr-only">{t('To‘lov')}: </span>{t(TOLOV[y.tolov_shakli])}</span>}
                </p>
                {ega && <EgaQatori e={ega} />}
                {mening && <p className="dz-belgi dz-belgi--warn m-0 self-start !whitespace-normal !text-[13px]" role="status">{t(TAKLIF_MATN[mening.natija])}{mening.narx_qqs_siz != null && <>: <b><FmtN val={mening.narx_qqs_siz} /></b></>}</p>}
                {!qatiy && <MoneyInput aria-label={t('Taklif narxi (QQS siz)')} placeholder={t('Sizning narxingiz, so‘m')} value={narx[y.id] ?? ''} onValueChange={(v) => setNarx({ ...narx, [y.id]: v })} className="dz-maydon" />}
                <button type="button" disabled={band != null || sigimYoq || !y.moslik.mumkin || (qatiy ? y.narx_taklif_qqs_siz == null : !(Number(narx[y.id]) > 0))} onClick={() => void (qatiy ? olSorab(y, toliq) : ol(y))} className="dz-btn dz-btn--keng dz-btn--asosiy">{qatiy ? t('Olaman') : mening ? t('Yangi narx yuborish') : t('Narx yuborish')}</button>
              </article>
            );
          })}
          {korinadi.length > 0 && <>
            {egalar === 'yoq' && <p className="dz-izoh">{t('Yuk egasining nomi server yangilangach ko‘rinadi.')}</p>}
            <p className="dz-izoh">{t('Vaqt taxminiy: o‘rtacha 40 km/soat.')}</p>
          </>}
        </>
      )}
      <details className="dz-ochiladi"><summary>{t('Qoidalar: to‘lov, bekor qilish, nima ko‘rinadi')}</summary>
        <ul className="m-0 flex flex-col gap-2 pb-3 pl-4">
          <li>{t('To‘lov: pulni yuk egasi to‘g‘ridan-to‘g‘ri sizga to‘laydi. QURAI pulni ushlamaydi va kafolat bermaydi.')}</li>
          <li>{t('Bekor qilish: yuk ortilguncha mumkin, sababini tanlaysiz. Jarima yo‘q, lekin bekor qilishlar soni hisobingizda qoladi. Yuk ortilgach bekor qilib bo‘lmaydi.')}</li>
          <li>{t('Yuk egasi sizda ko‘radi: ism, mashina raqami, turi va sig‘imi, bahongiz. Telefoningiz faqat kelishgandan keyin ko‘rinadi.')}</li>
          <li>{t('Baho: reysdan keyin ikki tomon bir-birini 1–5 yulduz bilan baholaydi. Ikkalasi baholaguncha yoki 14 kun o‘tguncha baho hech kimga ko‘rinmaydi.')}</li>
        </ul></details>
    </section>
  );
  return xaritaJoy === undefined ? <XaritaVaraq xarita={xarita}>{tarkib}</XaritaVaraq> : <>{xaritaJoy && createPortal(xarita, xaritaJoy)}{tarkib}</>;
}

/** Yuk egasi: kompaniya nomi, tekshirilganmi, bahosi va tugagan reyslari. */
function EgaQatori({ e }: { e: YukEgasi }) {
  return (
    <div className="flex items-center gap-3" data-testid="yuk-egasi"><Avatar nom={e.nom} olcham="kichik" /><p className="m-0 flex min-w-0 flex-1 flex-wrap items-center gap-x-2 text-[13px] leading-[18px]"><b className="w-full break-words font-semibold">{e.nom ?? t('Yuk egasi nomi yo‘q')}</b>
      {e.stir_tasdiqlangan ? <span className="inline-flex items-center gap-1 text-ok"><BadgeCheck size={14} aria-hidden="true" />{t('Kompaniya tekshirilgan')}</span> : <span className="text-warn">{t('Kompaniya hali tekshirilmagan')}</span>}
      <Reyting ortacha={e.reyting} reyslar={e.yakunlangan} /></p></div>
  );
}

/** Moslik belgisi: sig'im va mashina turi. Noma'lum — aytiladi, taxmin qilinmaydi. */
export function MoslikBelgi({ m }: { m: Moslik }) {
  const sigim = m.sigim === 'mos' ? t('Sig‘im mos') : m.sigim === 'yetmaydi' ? t('Sig‘im yetmaydi') : t('Sig‘im noma’lum');
  const tur = m.tur === 'boshqa' ? t('Mashina turi boshqa') : m.tur === 'nomalum' ? t('Mashina turi noma’lum') : null;
  const rang = m.sigim === 'mos' ? 'dz-belgi--ok' : m.sigim === 'yetmaydi' ? 'dz-belgi--danger' : '';
  return (
    <div className="flex flex-wrap gap-1">
      <span className={`dz-belgi ${rang}`}>{sigim}</span>
      {tur && <span className="dz-belgi">{tur}</span>}
    </div>
  );
}
