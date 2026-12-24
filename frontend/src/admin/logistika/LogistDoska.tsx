/**
 * Logist doskasi: birinchi gap — xulosa («3 ta reys kechikyapti»), keyin hamma reys xaritada, keyin loyiha › shartnoma › obyekt bo'yicha ro'yxat va o'z parki.
 * Server: t2_lg_doska_v1. Server hali yangilanmagan bo'lsa — mavjud yuklar ro'yxatidan (haydovchi, joy va park ko'rinmaydi, sababi aytiladi). Pul ko'rsatilmaydi.
 */
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { ArrowRight, Check, Clock, Package, Phone, RefreshCw, Route, Search, TriangleAlert, Truck } from 'lucide-react';
import { BoshYuza, SkeletKartalar, XaritaVaraq } from '../../umumiy/ui/Yuza';
import { MashinaRasm } from '../yuk-tashish/MashinaRasm';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { OpsOyna } from '../../components/kompaniya-ops/OpsUi';
import TileMap, { type XaritaBelgi } from '../../components/yuk/TileMap';
import { BekatTartib } from '../../components/logistika/BekatTartib';
import { ybXato, ybYuklarim } from '../../api/t2-yuk-birjasi';
import { lgBekatlar, lgBekatTartib, lgDoska, lgXato, type Bekat } from '../../api/t2-logistika';
import { obyektlarKeshdan } from '../../api/t2-obyektlar-kesh';
import { guruhYorligi, ierarxiyaOl, obyektGuruhla, type IerarxiyaManba } from '../../lib/obyekt-ierarxiya';
import { guruhi, joyYangi, kechikish, qisqaMuddat, xulosa, yukQatori, type Doska, type DoskaGuruh, type DoskaYuk } from '../../lib/logistika/doska';
import { xaritaQamrov } from '../../lib/logistika/xarita';
import type { YukHolat } from '../../lib/yuk-birjasi/holat';
import { YukHolatBelgi } from '../yuk-birjasi/yuk-ui';

const GURUH_NOM: Readonly<Record<DoskaGuruh, string>> = { kechikkan: 'Kechikkan', haydovchisiz: 'Haydovchi kutmoqda', yolda: 'Yo‘lda', yetkazildi: 'Yetkazildi', qoralama: 'Qoralama' };
const OHANG = { xavf: ['dz-avatar--danger', TriangleAlert], diqqat: ['dz-avatar--warn', Clock], tinch: ['dz-avatar--ok', Check] } as const;
const GURUH_KOR: Readonly<Record<DoskaGuruh, readonly [string, typeof Truck]>> = { kechikkan: ['dz-avatar--danger', TriangleAlert], haydovchisiz: ['dz-avatar--warn', Search], yolda: ['', Truck], yetkazildi: ['dz-avatar--ok', Check], qoralama: ['dz-avatar--sokin', Package] };
const QADAM_MATN: Readonly<Record<string, string>> = { bron: 'yuklashga ketyapti', keldi: 'yuklash joyida', yuklandi: 'yuklandi', yolda: 'yo‘lda', yetkazdi: 'yetkazdi' };
const MASHINA_MATN = { bosh: 'bo‘sh', band: 'reysda', remontda: 'ta’mirda', nofaol: 'ishlatilmaydi' } as const;
type Ob = { id: number; nom: string | null; loyiha_id?: number | null };

/** «2 soat 15 daqiqa» — kechikish davomiyligi. */
export function davomiylik(daq: number): string {
  if (daq < 60) return t('{n} daqiqa', { n: daq });
  const s = Math.floor(daq / 60);
  return s < 48 ? t('{n} soat', { n: s }) : t('{n} kun', { n: Math.floor(s / 24) });
}

function YukQator({ y, hozir, onOch, onMarshrut }: { y: DoskaYuk; hozir: number; onOch: () => void; onMarshrut?: () => void }) {
  const kech = kechikish(y, hozir);
  const [korRang, KorIkon] = GURUH_KOR[guruhi(y, hozir) ?? 'qoralama'];
  return (
    <li className="flex flex-wrap items-center gap-x-2">
      <button type="button" onClick={onOch} className="dz-qator min-w-0 flex-1 text-left"><span aria-hidden="true" className={`dz-avatar self-start ${korRang}`}><KorIkon /></span><span className="dz-qator__o">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="text-[16px] font-semibold leading-[21px]">{y.nom}</b>{y.tonna != null && <span className="dz-izoh">{y.tonna} {t('t')}</span>}
          {kech != null ? <span className="fz-stamp fz-stamp--danger">{t('{n} kechikdi', { n: davomiylik(kech) })}</span> : <YukHolatBelgi holat={y.holat as YukHolat} />}</span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[14px] leading-5 text-text-dim"><span>{y.a_nom ?? t('joy noma’lum')}</span><ArrowRight className="h-3.5 w-3.5" aria-hidden /><span>{y.b_nom ?? t('joy noma’lum')}</span>
          {y.bekat_jami > 1 && <span className="text-text-mute">· {t('{n} ta tushirish joyi', { n: y.bekat_jami })}{y.bekat_tushirildi > 0 ? `, ${t('{n} tasi tugadi', { n: y.bekat_tushirildi })}` : ''}</span>}</span>
        <span className="dz-izoh block">
          {y.bron ? `${y.bron.haydovchi ?? t('haydovchi tayinlanmagan')}${y.bron.mashina ? ` · ${y.bron.mashina}` : ''}${QADAM_MATN[y.bron.qadam] ? ` · ${t(QADAM_MATN[y.bron.qadam])}` : ''}` : y.takliflar > 0 ? t('{n} ta taklif keldi', { n: y.takliflar }) : ''}
          {(y.kerak_vaqt || y.sana_gacha) && `${y.bron || y.takliflar > 0 ? ' · ' : ''}${t('gacha')}: ${qisqaMuddat(y.kerak_vaqt ?? y.sana_gacha ?? '')}`}
          {y.joy && !joyYangi(y.joy.vaqt, hozir) && ` · ${t('oxirgi signal')}: ${qisqaMuddat(y.joy.vaqt)}`}
        </span></span>
      </button>
      <span className="flex items-center gap-2 pb-1">
        {onMarshrut && <button type="button" className="dz-btn dz-btn--kichik" onClick={onMarshrut}><Route aria-hidden="true" /> {t('Marshrut')}</button>}
        {y.bron?.telefon && <a className="dz-btn dz-btn--kichik dz-btn--doira dz-btn--yumshoq" href={`tel:${y.bron.telefon}`} aria-label={t('Haydovchiga qo‘ng‘iroq')}><Phone /></a>}
      </span>
    </li>
  );
}

function bekatHolati(x: Bekat) {
  if (!x.keldi) return undefined;
  return <span className="text-[12px] text-text-mute">{x.tushirildi ? t('tushirildi') : t('keldi')}</span>;
}

function MarshrutOyna({ yuk, onYop }: { yuk: DoskaYuk; onYop: () => void }) {
  const [b, setB] = useState<Bekat[] | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const ol = useCallback(async () => { const r = await lgBekatlar([yuk.id]); if (r.ok) { setB(r.natija); setXato(null); } else setXato(lgXato(r.code)); }, [yuk.id]);
  useEffect(() => { void ol(); }, [ol]);
  const saqla = async () => {
    if (!b) return; setBand(true); const r = await lgBekatTartib(yuk.id, b.map((x) => x.id)); setBand(false);
    if (!r.ok) { toast(t(lgXato(r.code)), 'danger'); void ol(); return; }
    toast(t('Marshrut o‘zgardi. Haydovchi yangi tartibni ko‘radi.'), 'ok'); onYop();
  };
  return (
    <OpsOyna ochiq onYop={onYop} band={band} sarlavha={`${t('Marshrut')}: ${yuk.nom}`} amallar={<button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={band || !b} onClick={() => void saqla()}>{t('Saqlash')}</button>}>
      {xato && <p role="alert" className="m-0 text-[13px]">{t(xato)}</p>}
      <p className="m-0 text-[13px] text-text-mute">{t('Tushirish joylarini suring. Haydovchi kelgan joy o‘zgarmaydi.')}</p>
      {b && <BekatTartib band={band} qatorlar={b.map((x) => ({ id: String(x.id), nom: x.nom, qotgan: !!x.keldi, ost: bekatHolati(x) }))}
        onTartib={(q) => setB(q.map((z) => b.find((x) => String(x.id) === z.id) as Bekat))} />}
    </OpsOyna>
  );
}

export default function LogistDoska({ kompaniyaId, onYuk, onBuyurtma, onRoyxat }: { kompaniyaId: number; onYuk: (id: number) => void; onBuyurtma: () => void; onRoyxat: () => void }) {
  const qc = useContext(QueryClientContext) ?? null;
  const [d, setD] = useState<Doska | null>(null);
  const [toliq, setToliq] = useState(true);
  const [xato, setXato] = useState<string | null>(null);
  const [yukl, setYukl] = useState(false);
  const [hozir, setHozir] = useState(() => Date.now());
  const [filtr, setFiltr] = useState<DoskaGuruh | null>(null);
  const [ier, setIer] = useState<IerarxiyaManba | null>(null);
  const [obyektlar, setObyektlar] = useState<Ob[]>([]);
  const [marshrut, setMarshrut] = useState<DoskaYuk | null>(null);

  const yangila = useCallback(async () => {
    setYukl(true);
    const r = await lgDoska(kompaniyaId);
    if (r.ok) { setD(r.natija); setToliq(true); setXato(null); }
    else if (r.code === 'SERVER_YANGILANMAGAN') {
      const e = await ybYuklarim(kompaniyaId, { limit: 100 });
      setToliq(false);
      if (e.ok && Array.isArray(e.natija.yuklar)) { setD({ yuklar: e.natija.yuklar.flatMap((q) => { const y = yukQatori(q); return y && guruhi(y, 0) ? [y] : []; }), mashinalar: [] }); setXato(null); }
      else setXato(e.ok ? lgXato('JAVOB_NOTOGRI') : ybXato(e));
    } else setXato(lgXato(r.code));
    setHozir(Date.now()); setYukl(false);
  }, [kompaniyaId]);
  useEffect(() => { void yangila(); const id = setInterval(() => { if (document.visibilityState === 'visible') void yangila(); }, 60_000); return () => clearInterval(id); }, [yangila]);
  useEffect(() => {
    let tirik = true;
    void Promise.all([obyektlarKeshdan(qc, kompaniyaId), ierarxiyaOl(kompaniyaId)]).then(([o, i]) => { if (tirik) { setObyektlar((o.ok ? o.qatorlar ?? [] : []) as Ob[]); setIer(i); } });
    return () => { tirik = false; };
  }, [kompaniyaId, qc]);

  const x = useMemo(() => xulosa(d?.yuklar ?? [], hozir), [d, hozir]);
  const [ohangRang, OhangIkon] = OHANG[x.bosh.ohang];
  const korinadi = useMemo(() => (d?.yuklar ?? []).filter((y) => { const g = guruhi(y, hozir); return g != null && (!filtr || g === filtr); }), [d, filtr, hozir]);
  const guruhlar = useMemo(() => {
    const ids = [...new Set(korinadi.flatMap((y) => (y.obyekt_id != null ? [y.obyekt_id] : [])))];
    const obs: Ob[] = ids.map((id) => obyektlar.find((o) => o.id === id) ?? { id, nom: korinadi.find((y) => y.obyekt_id === id)?.b_nom ?? null });
    const r = obyektGuruhla(obs, ier).map((g) => ({ kalit: g.kalit, nom: guruhYorligi(g), obyektlar: g.obyektlar.map((o) => ({ id: o.id, nom: o.nom ?? '', yuklar: korinadi.filter((y) => y.obyekt_id === o.id) })) }));
    const qolgan = korinadi.filter((y) => y.obyekt_id == null);
    return qolgan.length ? [...r, { kalit: 'yoq', nom: t('Obyekt ko‘rsatilmagan'), obyektlar: [{ id: 0, nom: '', yuklar: qolgan }] }] : r;
  }, [korinadi, obyektlar, ier]);
  const belgilar = useMemo<XaritaBelgi[]>(() => korinadi.flatMap((y): XaritaBelgi[] => {
    if (guruhi(y, hozir) === 'yetkazildi') return [];
    const nom = `${y.nom} → ${y.b_nom ?? ''}`;
    if (y.joy && joyYangi(y.joy.vaqt, hozir)) return [{ id: String(y.id), lat: y.joy.lat, lng: y.joy.lng, yorliq: nom, rang: kechikish(y, hozir) != null ? 'kech' : 'mashina' }];
    const p = y.bron ? y.b ?? y.a : y.a ?? y.b;
    return p ? [{ id: String(y.id), lat: p.lat, lng: p.lng, yorliq: nom, rang: kechikish(y, hozir) != null ? 'kech' : 'yuk' }] : [];
  }), [korinadi, hozir]);
  const qamrov = useMemo(() => xaritaQamrov(belgilar, 340, 280), [belgilar]);
  const bosh = (d?.mashinalar ?? []).filter((m) => m.holat === 'bosh').length;

  return (
    <Sahifa keng sarlavha="Logist doskasi" amallar={<>
      <button type="button" className="dz-btn dz-btn--kichik dz-btn--doira" onClick={() => void yangila()} disabled={yukl} aria-label={t('Yangilash')} title={t('Yangilash')}><RefreshCw className={yukl ? 'animate-spin' : ''} aria-hidden="true" /></button>
      <button type="button" className="dz-btn dz-btn--kichik dz-btn--asosiy" onClick={onBuyurtma}><Truck aria-hidden="true" /> {t('Yuk buyurtma')}</button>
    </>}>
      <XaritaVaraq royxat xarita={<TileMap markaz={qamrov.markaz} zoom={qamrov.zoom} belgilar={belgilar} sigdir={13} jonli={filtr ?? 'hammasi'} onBelgi={(id) => onYuk(Number(id))} yorliq={t('Reyslar xaritasi')} balandlik={300} />}>
        {xato && <p role="alert" className="dz-karta dz-matn">{t(xato)}</p>}
        {!d && !xato && <SkeletKartalar matn={t('Yuklanmoqda…')} />}
        {d && <>
          <div className="dz-xulosa"><span aria-hidden="true" className={`dz-avatar ${ohangRang}`}><OhangIkon /></span><p data-testid="xulosa" aria-live="polite" className="m-0">{t(x.bosh.kalit, x.bosh.n != null ? { n: x.bosh.n } : undefined)}</p></div>
          {!toliq && <p className="dz-izoh">{t('Haydovchi, uning joyi va mashinalar server yangilangach ko‘rinadi.')}</p>}
          <div className="dz-chiplar" role="group" aria-label={t('Holat bo‘yicha')}>
            {(Object.keys(GURUH_NOM) as DoskaGuruh[]).filter((g) => x.sonlar[g] > 0).map((g) => (
              <button key={g} type="button" aria-pressed={filtr === g} onClick={() => setFiltr(filtr === g ? null : g)} className="dz-chip">{t(GURUH_NOM[g])}: <b>{x.sonlar[g]}</b></button>))}
          </div>
          {korinadi.length === 0 && <BoshYuza matn={<p className="dz-matn">{t('Reys yo‘q. «Yuk buyurtma» tugmasi bilan birinchisini chaqiring.')}</p>} />}
          {guruhlar.map((g) => (
            <section key={g.kalit} aria-label={g.nom} className="flex flex-col gap-2">
              <h2 className="dz-izoh px-1 font-medium">{g.nom}</h2>
              {g.obyektlar.map((o) => (
                <div key={o.id} className="dz-karta !pb-2">
                  {o.nom && <h3 className="dz-sarlavha">{o.nom} <span className="dz-izoh font-sans font-normal">· {t('{n} ta reys', { n: o.yuklar.length })}</span></h3>}
                  <ul className="dz-royxat">{o.yuklar.map((y) => <YukQator key={y.id} y={y} hozir={hozir} onOch={() => onYuk(y.id)} onMarshrut={y.bekat_jami > 1 && y.holat !== 'yetkazildi' && y.holat !== 'yopildi' ? () => setMarshrut(y) : undefined} />)}</ul>
                </div>))}
            </section>))}
          {d.mashinalar.length > 0 && (
            <section className="dz-karta" aria-label={t('O‘z mashinalarimiz')}>
              <h2 className="dz-sarlavha">{t('O‘z mashinalarimiz')} <span className="dz-izoh font-sans font-normal">· {t('{n} ta bo‘sh', { n: bosh })}</span></h2>
              <ul className="dz-royxat">{d.mashinalar.map((m) => (
                <li key={m.id} className="dz-qator"><span className={`shrink-0 ${m.holat === 'bosh' ? 'text-accent' : 'text-text-mute'}`}><MashinaRasm tur={m.turi} kichik /></span><span className="dz-qator__o break-words"><b className="block text-[15px] font-semibold leading-5">{m.nom}</b><span className="dz-izoh">{[m.raqam, m.yuk_t != null ? `${m.yuk_t} ${t('t')}` : null].filter(Boolean).join(' · ')}</span></span>
                  <span className={`dz-belgi shrink-0 ${m.holat === 'bosh' ? 'dz-belgi--ok' : m.holat === 'band' ? 'dz-belgi--accent' : ''}`}>{t(MASHINA_MATN[m.holat])}</span></li>))}</ul>
            </section>)}
          <button type="button" className="dz-havola self-start" onClick={onRoyxat}>{t('Hamma yuklar jadvali (yopilganlar ham)')}</button>
        </>}
      </XaritaVaraq>
      {marshrut && <MarshrutOyna yuk={marshrut} onYop={() => { setMarshrut(null); void yangila(); }} />}
    </Sahifa>
  );
}
