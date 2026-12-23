/**
 * «Yuk topish»: ochiq yuklar haydovchi tanlagan joyga yaqinlik bo'yicha. Liniyaga chiqish shart emas. Sig'maydigan yukni server bermaydi; mashina turi boshqasi — belgi bilan.
 * Qat'iy narx — bitta tugma «Olaman»; narx kelishiladigan yukda haydovchi o'z narxini yozadi. Masofa km va taxminiy vaqt bilan, koordinata yo'q.
 * Ekran xaritadan boshlanadi. Liniyada turgan haydovchiga yangi mos yuk butun ekranli karta bo'lib keladi (TaklifOynasi) — ro'yxatdan qidirmaydi.
 * Yuk egasi: kompaniya nomi va STIR tasdig'i (20270220110000). Server hali yangilanmagan bo'lsa shu qator sababi bilan aytiladi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BadgeCheck, Building2 } from 'lucide-react';
import { toast } from '../../umumiy/ui/Toast';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { FmtN } from '../../lib/format';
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

const xabar = (code: string) => t(YT_XATO[code] ?? 'Xatolik yuz berdi. Qayta urining.');
const KATTA = 'min-h-[52px] w-full rounded-xl px-4 text-[16px] font-semibold disabled:opacity-50';
const RADIUSLAR = [150, 500, 1500] as const;
const TOLOV: Readonly<Record<string, string>> = { naqd: 'Naqd', otkazma: 'Bank o‘tkazmasi', ikkalasi: 'Naqd yoki bank o‘tkazmasi' };
const kun = (iso: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}` : null);
/** Yangi yuk kartasi ekranda turadigan vaqt. Faqat ko'rinish muddati: tugasa yuk ro'yxatda qoladi (server navbati emas). */
const YANGI_SONIYA = 30;
const km = (n: number) => String(Math.round(n));

export function YukTopish({ mashinalar, takliflar, oxirgiJoy, onOlindi, onTaklif, tez, navbatBor = false }: {
  mashinalar: MashinaQator[]; takliflar: readonly MeningTaklifim[]; oxirgiJoy: { lat: number; lng: number } | null;
  /** Yuk olindi (reys ochiladi). */ onOlindi: () => void; /** Narx yuborildi. */ onTaklif: () => void; /** Liniyada: ro'yxat tez-tez yangilanadi va yangi yuk karta bo'lib chiqadi. */ tez: boolean; /** Server navbat taklifi ekranda — yangi yuk kartasi ustiga chiqmaydi. */ navbatBor?: boolean;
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

  const belgilar: XaritaBelgi[] = [
    ...(joy ? [{ id: 'men', lat: joy.p.lat, lng: joy.p.lng, yorliq: joy.nom, rang: 'mashina' as const }] : []),
    ...korinadi.filter((y) => y.a_lat != null && y.a_lng != null).map((y) => ({ id: 'y' + y.id, lat: y.a_lat as number, lng: y.a_lng as number, yorliq: y.nom, rang: 'yuk' as const })),
  ];

  return (
    <section className="flex flex-col gap-3" aria-label={t('Yuk topish')}>
      {yangiYuk && <TaklifOynasi key={yangiYuk.id} y={yangiYuk} sarlavha={t('Yangi yuk!')} izoh={t('Vaqt tugasa, yuk ro‘yxatda qoladi.')} soniya={YANGI_SONIYA} jami={YANGI_SONIYA} band={band != null} narxKerak={yangiYuk.narx_rejim !== 'qat_iy'}
        belgi={<NarxBelgisi b={belgi.get(yangiYuk.id)} narx={yangiYuk.narx_taklif_qqs_siz} />} ega={egalar !== 'yoq' && egalar.get(yangiYuk.id) ? <EgaQatori e={egalar.get(yangiYuk.id) as YukEgasi} /> : undefined} onQabul={(n) => void ol(yangiYuk, n)} onOtkaz={olmadi} onTugadi={olmadi} />}
      {joy && <TileMap markaz={joy.p} zoom={radius === 150 ? 8 : 6} belgilar={belgilar} yorliq={t('Yaqin yuklar xaritasi')} balandlik={240} onBelgi={(id) => document.getElementById('yuk-karta-' + id.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'center' })} />}
      <QidiruvJoyi joy={joy} onJoy={joyTanla} />
      {joy && (
        <>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('Qancha uzoqdan')}>
            {RADIUSLAR.map((r) => <button key={r} type="button" aria-pressed={radius === r} onClick={() => { setRadius(r); setYuklar(null); }} className={`min-h-[44px] rounded-full border px-4 text-[14px] ${radius === r ? 'border-accent bg-accent/10 font-semibold' : 'border-border'}`}>{r === 1500 ? t('Butun O‘zbekiston') : `${r} ${t('km')}`}</button>)}
            {boshqaTur > 0 && <button type="button" aria-pressed={faqatTur} onClick={() => setFaqatTur(!faqatTur)} className={`min-h-[44px] rounded-full border px-4 text-[14px] ${faqatTur ? 'border-accent bg-accent/10 font-semibold' : 'border-border'}`}>{t('Mashinam turiga mosi')}</button>}
          </div>
          {xato && <div role="alert" className="flex flex-wrap items-center gap-2 text-[14px]">{xabar(xato)}<button type="button" className="fz-btn min-h-[44px]" onClick={() => void yukla()}>{t('Qayta urinish')}</button></div>}
          {!xato && yuklar == null && <p className="m-0 text-[14px] text-text-mute">{t('Yuklar qidirilmoqda…')}</p>}
          {yuklar != null && (
            <h2 className="m-0 text-[17px] font-semibold" data-testid="yuk-soni">{korinadi.length ? t('{n} ta yuk topildi', { n: korinadi.length }) : t('Hozircha bu yerda yuk yo‘q')}</h2>
          )}
          {yuklar != null && !korinadi.length && (
            <div className="flex flex-col gap-2 text-[14px]">
              <p className="m-0 text-text-mute">{radius < 1500 ? t('Uzoqroqdan qidirib ko‘ring yoki boshqa joyni tanlang.') : t('Butun O‘zbekistonda mashinangizga mos ochiq yuk topilmadi. Yuqoridagi «Liniyadaman» ni yoqsangiz, yaqin yuk chiqqanda o‘zi ekranga keladi (sahifa ochiq tursa).')}</p>
              {radius < 1500 && <button type="button" className={`${KATTA} border border-border`} onClick={() => { setRadius(1500); setYuklar(null); }}>{t('Butun O‘zbekistondan qidirish')}</button>}
            </div>
          )}
          {korinadi.map((y) => {
            const ega = egalar === 'yoq' ? null : egalar.get(y.id) ?? null;
            const mening = takliflar.find((x) => x.yuk_id === y.id && (x.natija === 'kutilmoqda' || x.natija === 'qarshi'));
            const qatiy = y.narx_rejim === 'qat_iy', d1 = kun(y.sana_dan), d2 = kun(y.sana_gacha);
            const toliq = [y.nom, y.tonna != null ? `${String(y.tonna).replace('.', ',')} ${t('t')}` : null, y.hajm_m3 != null ? `${String(y.hajm_m3).replace('.', ',')} ${t('m³')}` : null, d1 ? (d2 && d2 !== d1 ? `${d1} – ${d2}` : d1) : null].filter(Boolean).join(' · ');
            const vaqt = vaqtMatni(taxminiyDaqiqa(y.masofa_km)), kelish = vaqtMatni(taxminiyDaqiqa(y.joydan_km, true));
            return (
              <article key={y.id} id={'yuk-karta-' + y.id} className="flex flex-col gap-2 rounded-xl border border-border p-3" aria-label={`${y.a_nom ?? '—'} → ${y.b_nom ?? '—'}`}>
                <h3 className="m-0 break-words text-[16px] font-semibold">{y.a_nom ?? '—'} → {y.b_nom ?? '—'}</h3>
                <p className="m-0 text-[14px]">{toliq}</p>
                <p className="m-0 text-[13px] text-text-mute">{t('Yuklash joyigacha')}: {km(y.joydan_km)} {t('km')}{kelish ? ` (${kelish})` : ''}{y.masofa_km != null ? ` · ${t('Yo‘l')}: ${km(y.masofa_km)} ${t('km')}${vaqt ? ` (${vaqt})` : ''}` : ''}</p>
                <MoslikBelgi m={y.moslik} />
                {ega && <EgaQatori e={ega} />}
                <p className="m-0 text-[18px]">{y.narx_taklif_qqs_siz != null ? <><b><FmtN val={y.narx_taklif_qqs_siz} /></b> <span className="text-[12px] text-text-mute">UZS · {t('QQS siz')}{qatiy ? '' : ` · ${t('kelishiladi')}`}</span></> : <span className="text-[14px] text-text-mute">{qatiy ? t('Yuk egasi narx yozmagan.') : t('Narxni siz aytasiz')}</span>}
                  <NarxBelgisi b={belgi.get(y.id)} narx={y.narx_taklif_qqs_siz} />
                  {TOLOV[y.tolov_shakli] && <span className="block text-[13px] text-text-mute">{t('To‘lov')}: {t(TOLOV[y.tolov_shakli])}</span>}</p>
                {mening && <p className="m-0 rounded-lg bg-surface-2 px-3 py-2 text-[14px]" role="status">{t(TAKLIF_MATN[mening.natija])}{mening.narx_qqs_siz != null && <>: <b><FmtN val={mening.narx_qqs_siz} /></b></>}</p>}
                {!qatiy && <MoneyInput aria-label={t('Taklif narxi (QQS siz)')} placeholder={t('Sizning narxingiz, so‘m')} value={narx[y.id] ?? ''} onValueChange={(v) => setNarx({ ...narx, [y.id]: v })} className="h-12 w-full rounded-lg border border-border bg-surface px-3 text-[16px]" />}
                <button type="button" disabled={band != null || sigimYoq || !y.moslik.mumkin || (qatiy ? y.narx_taklif_qqs_siz == null : !(Number(narx[y.id]) > 0))} onClick={() => void ol(y)} className={`${KATTA} bg-accent text-white`}>{qatiy ? t('Olaman') : mening ? t('Yangi narx yuborish') : t('Narx yuborish')}</button>
              </article>
            );
          })}
          {korinadi.length > 0 && <>
            {egalar === 'yoq' && <p className="m-0 text-[12px] text-text-mute">{t('Yuk egasining nomi server yangilangach ko‘rinadi.')}</p>}
            <p className="m-0 text-[12px] text-text-mute">{t('Vaqt taxminiy: o‘rtacha 40 km/soat.')}</p>
          </>}
        </>
      )}
      <details className="rounded-xl border border-border px-3 text-[13px]"><summary className="min-h-[44px] cursor-pointer py-3 font-semibold">{t('Qoidalar: to‘lov, bekor qilish, nima ko‘rinadi')}</summary>
        <ul className="m-0 flex flex-col gap-2 pb-3 pl-4">
          <li>{t('To‘lov: pulni yuk egasi to‘g‘ridan-to‘g‘ri sizga to‘laydi. QURAI pulni ushlamaydi va kafolat bermaydi.')}</li>
          <li>{t('Bekor qilish: yuk ortilguncha mumkin, sababini tanlaysiz. Jarima yo‘q, lekin bekor qilishlar soni hisobingizda qoladi. Yuk ortilgach bekor qilib bo‘lmaydi.')}</li>
          <li>{t('Yuk egasi sizda ko‘radi: ism, mashina raqami, turi va sig‘imi, bahongiz. Telefoningiz faqat kelishgandan keyin ko‘rinadi.')}</li>
          <li>{t('Baho: reysdan keyin ikki tomon bir-birini 1–5 yulduz bilan baholaydi. Ikkalasi baholaguncha yoki 14 kun o‘tguncha baho hech kimga ko‘rinmaydi.')}</li>
        </ul></details>
    </section>
  );
}

/** Yuk egasi: kompaniya nomi, tekshirilganmi, bahosi va tugagan reyslari. */
function EgaQatori({ e }: { e: YukEgasi }) {
  return (
    <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]" data-testid="yuk-egasi"><span className="inline-flex items-center gap-1"><Building2 size={14} aria-hidden="true" />{e.nom ?? t('Yuk egasi nomi yo‘q')}</span>
      {e.stir_tasdiqlangan ? <span className="inline-flex items-center gap-1 text-ok"><BadgeCheck size={14} aria-hidden="true" />{t('Kompaniya tekshirilgan')}</span> : <span className="text-warn">{t('Kompaniya hali tekshirilmagan')}</span>}
      <Reyting ortacha={e.reyting} reyslar={e.yakunlangan} /></p>
  );
}

/** Moslik belgisi: sig'im va mashina turi. Noma'lum — aytiladi, taxmin qilinmaydi. */
export function MoslikBelgi({ m }: { m: Moslik }) {
  const sigim = m.sigim === 'mos' ? t('Sig‘im mos') : m.sigim === 'yetmaydi' ? t('Sig‘im yetmaydi') : t('Sig‘im noma’lum');
  const tur = m.tur === 'boshqa' ? t('Mashina turi boshqa') : m.tur === 'nomalum' ? t('Mashina turi noma’lum') : null;
  const rang = m.sigim === 'mos' ? 'bg-ok text-white' : m.sigim === 'yetmaydi' ? 'bg-danger text-white' : 'bg-surface-2';
  return (
    <div className="flex flex-wrap gap-1 text-[12px]">
      <span className={`rounded-full px-2 py-0.5 ${rang}`}>{sigim}</span>
      {tur && <span className="rounded-full bg-surface-2 px-2 py-0.5">{tur}</span>}
    </div>
  );
}
