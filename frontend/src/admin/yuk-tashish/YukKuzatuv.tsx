/**
 * Yuk egasi: buyurtma kuzatuv kartasi (taksi ilovasidagi «mashina yo'lda» kartasi): holat chizig'i, haydovchi, qabul kodi, oxirgi ma'lum joy va uning vaqti.
 * Joy eskirgan bo'lsa nuqta ko'rsatilmaydi — «Joy: ma'lumot yo'q» va oxirgi signal vaqti (taxminiy joy yo'q). Har 20 s yangilanadi (jonli oqim yo'q).
 * Server: t2_yb_p2_ega_kuzat_v1; javob api chegarasida tekshiriladi (egaKuzatTekshir). Pul ko'rsatilmaydi.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { YT_XATO, ytEgaKuzat, ytYakun, type EgaKuzat } from '../../api/t2-yuk-tashish';
import { etaDaqiqa, etaRejasi, holatChizigi, joyKorinish, soatToshkent, type Nishon } from '../../lib/yuk-tashish/kuzatuv';
import { GEO_PROVAYDER } from '../../lib/yuk-tashish/geo';
import TileMap, { type XaritaBelgi } from '../../components/yuk/TileMap';
import YolPaneli from '../../components/logistika/YolPaneli';
import { useGoogleXarita } from '../../lib/xarita/google';
import ReysYakun from './ReysYakun';
import ReysQaydBlok from './ReysQaydBlok';
import { HolatQatori } from './HolatQatori';
import { BahoSorovi, Reyting, useBaho } from './BahoSorovi';
import { Avatar } from '../../umumiy/ui/Yuza';
import { Check, Phone } from 'lucide-react';
import type { HolatVaqtlar } from '../../lib/yuk-tashish/holat-qatori';
import { ybYuk } from '../../api/t2-yuk-birjasi';

/** ETA qatori: faqat yangi joydan va haqiqiy yo'l marshrutidan; aks holda «noma'lum». Bir xil nuqtalar uchun marshrut qayta so'ralmaydi. */
function EtaQator({ d, a, b }: { d: EgaKuzat; a: Nishon | null; b: Nishon | null }) {
  const reja = etaRejasi(d, a, b);
  const kalit = reja.tur === 'hisobla' ? [reja.dan.lat, reja.dan.lng, reja.ga.lat, reja.ga.lng].map((x) => x.toFixed(3)).join(',') : '';
  const [eta, setEta] = useState<{ kalit: string; daqiqa: number | null } | null>(null);
  useEffect(() => {
    if (reja.tur !== 'hisobla') return;
    let tirik = true;
    void GEO_PROVAYDER.marshrut(reja.dan, reja.ga).then((m) => { if (tirik) setEta({ kalit, daqiqa: etaDaqiqa(m) }); }, () => { if (tirik) setEta({ kalit, daqiqa: null }); });
    return () => { tirik = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- kalit nuqtalarni to'liq ifodalaydi
  }, [kalit]);
  if (reja.tur === 'yoq') return null;
  const yorliq = reja.nishon === 'a' ? t('Yuklash joyiga yetib kelish') : t('Manzilga yetib kelish');
  const daqiqa = reja.tur === 'hisobla' && eta?.kalit === kalit ? eta.daqiqa : null;
  return <p className="dz-matn" data-testid="eta">{yorliq}: {daqiqa != null ? <b>{t('~{n} daqiqa', { n: daqiqa })}</b> : <span className="text-text-mute">{t('noma‘lum')}</span>}</p>;
}

export function YukKuzatuvKarta({ d, yukId, a = null, b = null }: { d: EgaKuzat; yukId: number; a?: Nishon | null; b?: Nishon | null }) {
  const ch = holatChizigi(d);
  const joy = joyKorinish(d);
  const google = useGoogleXarita() === 'tayyor';
  const reja = etaRejasi(d, a, b);
  const [yangi, setYangi] = useState(0);
  const [yolIz, setYolIz] = useState<Array<[number, number]>>();
  const [muqobil, setMuqobil] = useState<Array<Array<[number, number]>>>();
  const belgi: XaritaBelgi[] = joy.tur === 'yangi' ? [
    ...(a ? [{ id: 'a', lat: a.lat, lng: a.lng, yorliq: t('Yuklash'), rang: 'a' as const }] : []), ...(b ? [{ id: 'b', lat: b.lat, lng: b.lng, yorliq: t('Tushirish joyi'), rang: 'b' as const }] : []),
    { id: 'm', lat: joy.lat, lng: joy.lng, yorliq: t('Mashina'), rang: 'mashina' }] : [];
  return (
    <section className="dz-karta grid gap-4" aria-label={t('Buyurtma holati')}>
      <h2 className="dz-sarlavha">{t('Buyurtma holati')}</h2>
      {ch.alohida && <p role="status" className="dz-belgi dz-belgi--warn m-0 justify-self-start !whitespace-normal !text-[14px]">{t(ch.alohida)}</p>}
      <ol className="m-0 grid list-none gap-2.5 p-0" aria-label={t('Holat chizig‘i')}>
        {ch.qadamlar.map((q) => (
          <li key={q.kalit} className="flex items-center gap-3 text-[15px] leading-5" aria-current={q.holat === 'joriy' ? 'step' : undefined}>
            <span aria-hidden className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full ${q.holat === 'otdi' ? 'bg-accent text-white' : q.holat === 'joriy' ? 'border-[6px] border-accent bg-surface ring-4 ring-accent/20' : 'bg-surface-3'}`}>{q.holat === 'otdi' && <Check size={13} strokeWidth={3} />}</span>
            <span className={q.holat === 'kutilmoqda' ? 'text-text-mute' : q.holat === 'joriy' ? 'font-semibold' : ''}>{t(q.nom)}</span>
            {q.holat === 'otdi' && <span className="sr-only">{t('bajarildi')}</span>}
          </li>
        ))}
      </ol>
      {d.bron && (
        <div className="grid gap-4 border-t border-border pt-4">
          <div className="flex items-center gap-3"><Avatar nom={d.bron.haydovchi ?? d.bron.tashuvchi} /><span className="min-w-0 flex-1"><b className="block break-words text-[16px] font-semibold leading-[21px]">{d.bron.tashuvchi}</b><span className="dz-izoh">{d.bron.haydovchi ? `${d.bron.haydovchi} · ` : ''}<Reyting ortacha={d.bron.reyting} /></span></span>
            {d.bron.telefon && <a className="dz-btn dz-btn--kichik dz-btn--yumshoq shrink-0" href={'tel:' + d.bron.telefon}><Phone aria-hidden="true" />{d.bron.telefon}</a>}</div>
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 py-3"><span className="min-w-0"><span className="block text-[15px] font-medium leading-5">{t('Qabul kodi')}</span><span className="dz-izoh">{t('yukni olganda haydovchiga ayting')}</span></span><b className="dz-narx dz-narx--kichik !tracking-[.16em]">{d.bron.qabul_kod}</b></div>
        </div>
      )}
      {!d.bron && d.yuk_holat !== 'bekor' && <p className="dz-izoh">{t('Haydovchi hali qabul qilmadi. Yaqin atrofdagi onlayn haydovchilarga xabar yuborildi.')}</p>}
      {/* Google yo'li ko'rsatilayotganda ikkinchi (boshqa manbali) vaqt chiqmaydi. So'rov qadam o'zgarganda yoki tugma bosilganda (xarajat). */}
      {google && reja.tur === 'hisobla' ? (
          <YolPaneli nuqtalar={[reja.dan, reja.ga]} kalit={`kuzat:${d.bron?.id}:${d.bron?.qadam}:${yangi}`} onYangila={() => setYangi((x) => x + 1)} onIz={(i, m) => { setYolIz(i); setMuqobil(m); }} />
      ) : <EtaQator d={d} a={a} b={b} />}
      {joy.tur === 'yangi' && (
        <>
          <TileMap markaz={{ lat: joy.lat, lng: joy.lng }} zoom={11} belgilar={belgi} sigdir={14} jonli={String(yukId)} muqobil={muqobil} iz={yolIz ?? (d.joy?.iz ?? []).map(([la, ln]) => [la, ln] as [number, number])} yorliq={t('Mashina joyi')} balandlik={240} />
          <span className="dz-izoh">{t('Oxirgi ma‘lum joy')} · {soatToshkent(joy.vaqt)} · {joy.daqiqa === 0 ? t('hozirgina') : t('{n} daqiqa oldin', { n: joy.daqiqa })}</span>
        </>
      )}
      {joy.tur === 'eskirgan' && <p className="text-[13px]" role="status">{t('Joy: ma‘lumot yo‘q')} <span className="text-text-mute">· {t('oxirgi signal {s} ({n} daqiqa oldin)', { s: soatToshkent(joy.vaqt), n: joy.daqiqa })}</span></p>}
      {joy.tur === 'yoq' && d.bron && d.bron.qadam !== 'yetkazdi' && <p className="dz-izoh">{t('Joy: ma‘lumot yo‘q')}</p>}
      {d.joy?.arxivlandi && d.joy.iz_km != null && <span className="dz-izoh">{t('Yo‘l')}: {d.joy.iz_km} {t('km')}{d.joy.iz_daqiqa != null ? ` · ${d.joy.iz_daqiqa} ${t('daq.')}` : ''}</span>}
      {d.bron && <Link className="dz-havola" to={'/admin/yuk-reys?bron=' + d.bron.id}>{t('Reys hujjatlari: shartnoma, TTN, akt')} →</Link>}
      {d.yuk_holat === 'takliflar' && <Link className="dz-havola" to={'/admin/yuk-birjasi?id=' + yukId}>{t('Takliflarni ko‘rish va tanlash')}</Link>}
      {d.qabul_so_rov && d.buyurtma_id != null && <Link className="dz-havola" to="/admin/logistika">{t('Yuk yetkazildi — omborga qabul qiling (Ta‘minot va sklad).')}</Link>}
    </section>
  );
}

/** Serverdan oladi va har 20 s yangilaydi. Xato — matn (sahifa yiqilmaydi). */
export default function YukKuzatuv({ kompaniyaId, yukId, a = null, b = null }: { kompaniyaId: number; yukId: number; a?: Nishon | null; b?: Nishon | null }) {
  const [d, setD] = useState<EgaKuzat | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  useEffect(() => {
    let toxta = false;
    const ol = async () => { const r = await ytEgaKuzat(kompaniyaId, yukId); if (toxta) return; if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.code); };
    void ol(); const id = setInterval(() => void ol(), 20000);
    return () => { toxta = true; clearInterval(id); };
  }, [kompaniyaId, yukId]);
  /* Oddiy holat qatori vaqtlari va reysdan keyingi baho (qadam o'zgarganda bir marta). */
  const [vaqtlar, setVaqtlar] = useState<HolatVaqtlar | null>(null);
  const bronId = d?.bron?.id, qadam = d?.bron?.qadam;
  useEffect(() => { setVaqtlar(null); if (bronId == null) return; let tirik = true; void ytYakun(bronId).then((r) => { if (tirik && r.ok) setVaqtlar(r.natija.vaqtlar); }); return () => { tirik = false; }; }, [bronId, qadam]);
  /* «Qabul qilindi» vaqti — yuk kartasidagi e'lon vaqti (bir marta o'qiladi). O'qilmasa vaqt yozilmaydi. */
  const [elon, setElon] = useState<string | null>(null);
  const [sana, setSana] = useState<{ dan: string | null; gacha: string | null }>({ dan: null, gacha: null });
  const bor = d != null;
  useEffect(() => { setElon(null); setSana({ dan: null, gacha: null }); if (!bor) return; let tirik = true; void ybYuk(kompaniyaId, yukId).then((r) => { if (tirik && r.ok) { setElon(r.natija.yuk.elon_vaqt ?? null); setSana({ dan: r.natija.yuk.sana_dan ?? null, gacha: r.natija.yuk.sana_gacha ?? null }); } }); return () => { tirik = false; }; }, [kompaniyaId, yukId, bor]);
  const baho = useBaho(qadam === 'yetkazdi');
  if (xato && !d) return <p role="alert" className="text-[13px] text-text-mute">{t('Buyurtma ma‘lumoti hozir mavjud emas.')} {YT_XATO[xato] ? t(YT_XATO[xato]) : ''}</p>;
  if (!d) return <p className="dz-izoh">{t('Yuklanmoqda...')}</p>;
  return (
    <div className="grid gap-3">
      {!['bekor', 'muddat_tugadi', 'qoralama'].includes(d.yuk_holat) && <HolatQatori yukHolat={d.yuk_holat} qadam={d.bron?.qadam ?? null} vaqtlar={{ qabul: null, keldi: null, yuklandi: null, yetkazildi: null, ...vaqtlar, elon }} />}
      {d.bron && <ReysQaydBlok bronId={d.bron.id} qadam={d.bron.qadam} sanaDan={sana.dan} sanaGacha={sana.gacha} />}
      {d.bron && <BahoSorovi holat={baho.holat} yangila={baho.yangila} bronId={d.bron.id} />}
      <YukKuzatuvKarta d={d} yukId={yukId} a={a} b={b} />
      {d.bron && <ReysYakun bronId={d.bron.id} yangilash={d.bron.qadam + d.bron.holat} />}
    </div>
  );
}
