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
import { HolatQatori } from './HolatQatori';
import { BahoSorovi, Reyting, useBaho } from './BahoSorovi';
import type { HolatVaqtlar } from '../../lib/yuk-tashish/holat-qatori';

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
  return <p className="text-[13px]" data-testid="eta">{yorliq}: {daqiqa != null ? <b>{t('~{n} daqiqa', { n: daqiqa })}</b> : <span className="text-text-mute">{t('noma‘lum')}</span>}</p>;
}

export function YukKuzatuvKarta({ d, yukId, a = null, b = null }: { d: EgaKuzat; yukId: number; a?: Nishon | null; b?: Nishon | null }) {
  const ch = holatChizigi(d);
  const joy = joyKorinish(d);
  const google = useGoogleXarita() === 'tayyor';
  const reja = etaRejasi(d, a, b);
  const [yangi, setYangi] = useState(0);
  const [yolIz, setYolIz] = useState<Array<[number, number]>>();
  const belgi: XaritaBelgi[] = joy.tur === 'yangi' ? [{ id: 'm', lat: joy.lat, lng: joy.lng, yorliq: t('Mashina'), rang: 'mashina' }] : [];
  return (
    <section className="grid gap-3 rounded-xl border-2 border-blue-600 p-3" aria-label={t('Buyurtma holati')}>
      <h2 className="text-[15px] font-semibold">{t('Buyurtma holati')}</h2>
      {ch.alohida && <p role="status" className="rounded-lg bg-surface-2 p-2 text-[14px] font-semibold">{t(ch.alohida)}</p>}
      <ol className="grid gap-1" aria-label={t('Holat chizig‘i')}>
        {ch.qadamlar.map((q) => (
          <li key={q.kalit} className="flex items-center gap-2 text-[14px]" aria-current={q.holat === 'joriy' ? 'step' : undefined}>
            <span aria-hidden className={`inline-block h-3 w-3 shrink-0 rounded-full ${q.holat === 'otdi' ? 'bg-green-600' : q.holat === 'joriy' ? 'bg-blue-600 ring-2 ring-blue-300' : 'bg-surface-2 border border-border'}`} />
            <span className={q.holat === 'kutilmoqda' ? 'text-text-mute' : q.holat === 'joriy' ? 'font-semibold' : ''}>{t(q.nom)}</span>
            {q.holat === 'otdi' && <span className="sr-only">{t('bajarildi')}</span>}
          </li>
        ))}
      </ol>
      {d.bron && (
        <div className="grid gap-1 text-[14px]">
          <div><b>{d.bron.tashuvchi}</b>{d.bron.haydovchi ? ` · ${d.bron.haydovchi}` : ''} · <Reyting ortacha={d.bron.reyting} /></div>
          {d.bron.telefon && <a className="underline" href={'tel:' + d.bron.telefon}>{d.bron.telefon}</a>}
          <div>{t('Qabul kodi')}: <b className="tracking-widest">{d.bron.qabul_kod}</b> <span className="text-[12px] text-text-mute">{t('yukni olganda haydovchiga ayting')}</span></div>
        </div>
      )}
      {!d.bron && d.yuk_holat !== 'bekor' && <p className="text-[13px] text-text-mute">{t('Haydovchi hali qabul qilmadi. Yaqin atrofdagi onlayn haydovchilarga xabar yuborildi.')}</p>}
      {/* Google yo'li ko'rsatilayotganda ikkinchi (boshqa manbali) vaqt chiqmaydi. So'rov qadam o'zgarganda yoki tugma bosilganda (xarajat). */}
      {google && reja.tur === 'hisobla' ? (
        <>
          <YolPaneli nuqtalar={[reja.dan, reja.ga]} kalit={`kuzat:${d.bron?.id}:${d.bron?.qadam}:${yangi}`} onIz={setYolIz} />
          <button type="button" className="fz-btn fz-btn--ghost min-h-[44px] self-start" onClick={() => setYangi((x) => x + 1)}>{t('Vaqtni yangilash')}</button>
        </>
      ) : <EtaQator d={d} a={a} b={b} />}
      {joy.tur === 'yangi' && (
        <>
          <TileMap markaz={{ lat: joy.lat, lng: joy.lng }} zoom={11} belgilar={belgi} iz={yolIz ?? (d.joy?.iz ?? []).map(([la, ln]) => [la, ln] as [number, number])} yorliq={t('Mashina joyi')} balandlik={200} />
          <span className="text-[12px] text-text-mute">{t('Oxirgi ma‘lum joy')} · {soatToshkent(joy.vaqt)} · {joy.daqiqa === 0 ? t('hozirgina') : t('{n} daqiqa oldin', { n: joy.daqiqa })}</span>
        </>
      )}
      {joy.tur === 'eskirgan' && <p className="text-[13px]" role="status">{t('Joy: ma‘lumot yo‘q')} <span className="text-text-mute">· {t('oxirgi signal {s} ({n} daqiqa oldin)', { s: soatToshkent(joy.vaqt), n: joy.daqiqa })}</span></p>}
      {joy.tur === 'yoq' && d.bron && d.bron.qadam !== 'yetkazdi' && <p className="text-[13px] text-text-mute">{t('Joy: ma‘lumot yo‘q')}</p>}
      {d.joy?.arxivlandi && d.joy.iz_km != null && <span className="text-[12px] text-text-mute">{t('Yo‘l')}: {d.joy.iz_km} {t('km')}{d.joy.iz_daqiqa != null ? ` · ${d.joy.iz_daqiqa} ${t('daq.')}` : ''}</span>}
      {d.bron && <Link className="text-[13px] underline" to={'/admin/yuk-reys?bron=' + d.bron.id}>{t('Reys hujjatlari: shartnoma, TTN, akt')} →</Link>}
      {d.yuk_holat === 'takliflar' && <Link className="text-[13px] underline" to={'/admin/yuk-birjasi?id=' + yukId}>{t('Takliflarni ko‘rish va tanlash')}</Link>}
      {d.qabul_so_rov && d.buyurtma_id != null && <Link className="text-[13px] underline" to="/admin/logistika">{t('Yuk yetkazildi — omborga qabul qiling (Ta‘minot va sklad).')}</Link>}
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
  const baho = useBaho(qadam === 'yetkazdi');
  if (xato && !d) return <p role="alert" className="text-[13px] text-text-mute">{t('Buyurtma ma‘lumoti hozir mavjud emas.')} {YT_XATO[xato] ? t(YT_XATO[xato]) : ''}</p>;
  if (!d) return <p className="text-[13px] text-text-mute">{t('Yuklanmoqda...')}</p>;
  return (
    <div className="grid gap-3">
      {!['bekor', 'muddat_tugadi', 'qoralama'].includes(d.yuk_holat) && <HolatQatori yukHolat={d.yuk_holat} qadam={d.bron?.qadam ?? null} vaqtlar={vaqtlar} />}
      {d.bron && <BahoSorovi holat={baho.holat} yangila={baho.yangila} bronId={d.bron.id} />}
      <YukKuzatuvKarta d={d} yukId={yukId} a={a} b={b} />
      {d.bron && <ReysYakun bronId={d.bron.id} yangilash={d.bron.qadam + d.bron.holat} />}
    </div>
  );
}
