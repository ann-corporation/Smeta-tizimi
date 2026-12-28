/**
 * Yetkazuvchi ish joyi (bitta ekran): So'rovlar → Takliflarim → Buyurtma → Jo'natdim → Qabul → Qarz.
 * Yangi modul yo'q: mavjud tender, buyurtma va to'lov holati o'qishlari ulanadi. Narx takliflari faqat o'z tarixidan to'ldiriladi.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RefreshCw, Truck } from 'lucide-react';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { t } from '../../i18n/til';
import { tenderRoyxatOl, type TenderRoyxatQator } from '../../api/t2-tender';
import { buyurtmaTolovHolatiOl, buyurtmalarOl, type BuyurtmaRoyxatQator, type TolovHolatiQator } from '../../api/t2-buyurtma';
import { sorovHisobi } from '../../lib/yetkazuvchi/bugun';
import type { BuyurtmaHolat } from '../../lib/yetkazuvchi/buyurtma-holat';
import { xaridorNomlari, xaridorQarzlari, type XaridorQarzi } from '../../lib/yetkazuvchi/qarz';
import { BuyurtmaKabinet } from '../../components/buyurtma/BuyurtmaKabinet';
import { DataTable, DateText, Money, StatusBadge, type Column } from '../../umumiy/ui/tizim';
import { Bosh, sanaVaqt, turNomi } from '../tender/tender-ui';
import { SorovTaklif } from './SorovTaklif';
import { PraysList } from './PraysList';
import { QabulQarzlari } from './QabulQarzlari';

type Qadam = 'sorov' | 'taklif' | 'buyurtma' | 'jonatdim' | 'qabul' | 'qarz' | 'prays';
const QADAMLAR: readonly Qadam[] = ['sorov', 'taklif', 'buyurtma', 'jonatdim', 'qabul', 'qarz', 'prays'];
const HOLATLAR: Record<'buyurtma' | 'jonatdim' | 'qabul', readonly BuyurtmaHolat[]> = {
  buyurtma: ['yuborildi', 'qabul_qilindi', 'bajarilmoqda', 'tayyor'],
  jonatdim: ['topshirildi'],
  qabul: ['qabul_qilindi_yakuniy', 'qisman', 'nizo'],
};

export default function YetkazuvchiBugun() {
  const { joriy } = useKompaniya();
  const [sorov, setSorov] = useState<TenderRoyxatQator[] | null>(null);
  const [buyurtma, setBuyurtma] = useState<BuyurtmaRoyxatQator[] | null>(null);
  const [tolov, setTolov] = useState<{ qatorlar: TolovHolatiQator[] } | { sabab: string } | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [yuk, setYuk] = useState(false);
  const [kalit, setKalit] = useState(0);
  const [params] = useSearchParams();
  const [qadam, setQadam] = useState<Qadam>(() => QADAMLAR.find((x) => x === params.get('qadam')) ?? 'sorov');
  const [ochiq, setOchiq] = useState<number | null>(null);

  const yukla = useCallback(async () => {
    if (!joriy) return;
    setYuk(true);
    /* Har manba mustaqil: biri yiqilsa qolganlari ko'rinaveradi, sababi yozib qo'yiladi. */
    const [menga, ochiqR, buy, tl] = await Promise.all([
      tenderRoyxatOl({ kompaniyaId: joriy.id, yonalish: 'menga', limit: 100 }),
      tenderRoyxatOl({ kompaniyaId: joriy.id, yonalish: 'ochiq', limit: 100 }),
      buyurtmalarOl({ kompaniyaId: joriy.id, yonalish: 'menga', limit: 100 }),
      buyurtmaTolovHolatiOl(joriy.id),
    ]);
    setYuk(false);
    const xatolar: string[] = [];
    const rq = (r: typeof menga) => (r.ok && Array.isArray(r.natija.qatorlar) ? r.natija.qatorlar : []);
    setSorov([...rq(menga), ...rq(ochiqR)]);
    if (!menga.ok && !ochiqR.ok) xatolar.push(menga.error);
    if (buy.ok && Array.isArray(buy.qatorlar)) setBuyurtma(buy.qatorlar); else { setBuyurtma([]); xatolar.push(buy.ok ? 'Server noto‘g‘ri javob qaytardi' : buy.error); }
    if (tl.ok && Array.isArray(tl.qatorlar)) setTolov({ qatorlar: tl.qatorlar }); else setTolov({ sabab: tl.ok ? 'Server noto‘g‘ri javob qaytardi' : tl.error });
    setXato(xatolar[0] ?? null);
  }, [joriy]);
  useEffect(() => { setOchiq(null); void yukla(); }, [yukla, kalit]);

  const s = useMemo(() => sorovHisobi(sorov ?? []), [sorov]);
  const takliflar = useMemo(() => [...s.kutilmoqda, ...s.yutdim, ...s.yutqazdim], [s]);
  const tarixIdlar = useMemo(() => takliflar.map((x) => x.id).sort((a, b) => b - a), [takliflar]);
  const nomlar = useMemo(() => xaridorNomlari(sorov ?? [], tolov && 'qatorlar' in tolov ? tolov.qatorlar : []), [sorov, tolov]);
  const soni = (k: keyof typeof HOLATLAR) => (buyurtma ? buyurtma.filter((b) => HOLATLAR[k].includes(b.holat)).length : null);
  const qarzlar = useMemo(() => (tolov && 'qatorlar' in tolov ? xaridorQarzlari(tolov.qatorlar) : null), [tolov]);

  if (!joriy) return <Sahifa sarlavha="Yetkazuvchi: bugun"><Bosh>{t('Kompaniya tanlang.')}</Bosh></Sahifa>;

  const qadamlar: Array<[Qadam, string, number | null]> = [
    ['sorov', 'So‘rovlar', sorov ? s.yangi.length : null], ['taklif', 'Takliflarim', sorov ? takliflar.length : null], ['buyurtma', 'Buyurtma', soni('buyurtma')],
    ['jonatdim', 'Jo‘natdim', soni('jonatdim')], ['qabul', 'Qabul qilingan', soni('qabul')], ['qarz', 'Qarz', qarzlar ? qarzlar.length : null], ['prays', 'Prays-list', null],
  ];
  const qarzIzohi = (q: XaridorQarzi) => {
    if (q.sabab) return <span className="text-[12px] text-text-mute">{t(q.sabab)}</span>;
    const yopiq = q.qarz != null && q.qarz <= 0;
    return <StatusBadge tone={yopiq ? 'done' : 'progress'}>{t(yopiq ? 'To‘langan' : 'Qarz bor')}</StatusBadge>;
  };
  const qarzUstun: Column<XaridorQarzi>[] = [
    { key: 'nom', header: t('Xaridor'), primary: true, value: (q) => q.nom, truncate: true },
    { key: 'son', header: t('Qabul qilingan buyurtma'), type: 'number', value: (q) => q.buyurtmalar },
    { key: 'qabul', header: t('Qabul (QQS bilan)'), type: 'money', render: (q) => <Money value={q.qabul} /> },
    { key: 'tolangan', header: t('To‘langan'), type: 'money', render: (q) => <Money value={q.tolangan} /> },
    { key: 'qarz', header: t('Qarz'), type: 'money', render: (q) => <Money value={q.qarz} /> },
    { key: 'sabab', header: t('Izoh'), render: qarzIzohi },
  ];
  const taklifUstun: Column<TenderRoyxatQator>[] = [
    { key: 'nom', header: t('So‘rov'), primary: true, value: (q) => q.nom, truncate: true },
    { key: 'egasi', header: t('Xaridor'), value: (q) => q.egasi_nom, truncate: true },
    { key: 'holat', header: t('Natija'), type: 'status', render: (q) => {
      const h = q.mening_taklifim?.holat;
      return <StatusBadge tone={h === 'golib' ? 'done' : h === 'yutqazdi' ? 'late' : 'progress'}>{t(h === 'golib' ? 'Yutdim' : h === 'yutqazdi' ? 'Yutqazdim' : 'Kutilmoqda')}</StatusBadge>;
    } },
    { key: 'muddat', header: t('Muddat'), render: (q) => <DateText value={q.muddat} /> },
    { key: 'amal', header: '', type: 'actions', render: (q) => <Link to={`/admin/tender?id=${q.id}`} className="fz-btn fz-btn--sm">{t('Ochish')}</Link> },
  ];

  return (
    <Sahifa
      sarlavha="Yetkazuvchi: bugun"
      tavsif="So‘rovdan qarzgacha: taklif bering, buyurtmani bajaring, jo‘nating va pulingizni kuzating."
      amallar={<>
        <Link to="/admin/yuk-birjasi" className="fz-btn fz-btn--ghost"><Truck size={14} /> {t('Yuk birjasi')}</Link>
        <button type="button" className="fz-btn fz-btn--ghost" onClick={() => setKalit((k) => k + 1)} disabled={yuk}><RefreshCw className={yuk ? 'animate-spin' : ''} /> {t('Yangilash')}</button>
      </>}
    >
      <div className="tz-royxat flex flex-col gap-3 overflow-auto">
        {xato && <p className="fz-note" role="alert">{t(xato)}</p>}
        <div className="grid grid-cols-3 gap-2 lg:grid-cols-7" role="tablist" aria-label={t('Ish zanjiri')}>
          {qadamlar.map(([k, nom, n]) => (
            <button key={k} type="button" role="tab" aria-selected={qadam === k} onClick={() => setQadam(k)} className={`fz-card min-w-0 p-3 text-left ${qadam === k ? 'ring-2 ring-accent' : ''}`}>
              <div className="truncate text-[12px] text-text-mute">{t(nom)}</div>
              <div className="text-2xl font-semibold tabular-nums">{n ?? (k === 'prays' ? '' : '—')}</div>
            </button>
          ))}
        </div>

        {qadam === 'sorov' && (
          <section className="fz-panel" aria-label={t('Menga kelgan so‘rovlar')}>
            <div className="fz-panel__h"><span>{t('Menga kelgan so‘rovlar')}</span><span>{sorov ? s.yangi.length : ''}</span></div>
            {!sorov && <div className="skel h-12 rounded" />}
            {sorov && !s.yangi.length && <p className="text-[12.5px] text-text-mute">{t('Hozircha yangi so‘rov yo‘q. Ochiq so‘rovlar paydo bo‘lsa shu yerda ko‘rinadi.')}</p>}
            {sorov && s.yangi.length > 0 && (
              <ul className="divide-y divide-border text-[13px]">
                {s.yangi.map((q) => (
                  <li key={q.id} className="py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 break-words"><span className="font-medium">{q.nom}</span>{' '}
                        <span className="text-text-mute">{q.egasi_nom ?? ''} · {turNomi(q.tur)} · {t('Qatorlar: {n}', { n: q.qator_soni })}{q.muddat ? ` · ${t('muddat')}: ${sanaVaqt(q.muddat)}` : ''}</span></span>
                      <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" aria-expanded={ochiq === q.id} onClick={() => setOchiq(ochiq === q.id ? null : q.id)}>{ochiq === q.id ? t('Yopish') : t('Narx berish')}</button>
                    </div>
                    {ochiq === q.id && <div className="mt-2"><SorovTaklif kompaniyaId={joriy.id} kompaniyaNom={joriy.nom} egasiNom={q.egasi_nom} rfqId={q.id} tarixIdlar={tarixIdlar} yuborildi={() => { setOchiq(null); setKalit((k) => k + 1); }} /></div>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {qadam === 'taklif' && <DataTable<TenderRoyxatQator> label={t('Takliflarim')} columns={taklifUstun} rows={takliflar} rowKey={(q) => q.id} loading={!sorov}
          empty={{ title: t('Hali taklif bermagansiz.') }} />}

        {(qadam === 'buyurtma' || qadam === 'jonatdim' || qadam === 'qabul') && <BuyurtmaKabinet key={`${kalit}-${qadam}`} kompaniyaId={joriy.id} kompaniyaNom={joriy.nom} nomlar={nomlar} holatlar={HOLATLAR[qadam]} />}

        {qadam === 'prays' && <PraysList kompaniyaId={joriy.id} />}

        {qadam === 'qarz' && (
          <section aria-label={t('Mening qarzdorligim')} className="space-y-2">
            <QabulQarzlari kompaniyaId={joriy.id} />
            {tolov && 'sabab' in tolov ? <p className="fz-note" role="alert">{t('Qarzdorlik o‘qilmadi')}: {t(tolov.sabab)}</p> : (
              <DataTable<XaridorQarzi> label={t('Mening qarzdorligim')} columns={qarzUstun} rows={qarzlar ?? []} rowKey={(q) => q.xaridorId} loading={!tolov}
                empty={{ title: t('To‘lov holati yo‘q: xaridor hali ochmagan yoki buyurtma shartnomaga bog‘lanmagan.') }} />)}
          </section>
        )}
      </div>
    </Sahifa>
  );
}
