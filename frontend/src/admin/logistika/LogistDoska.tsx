/**
 * Logist doskasi: birinchi gap — xulosa («3 ta reys kechikyapti»), keyin hamma reys xaritada, keyin loyiha › shartnoma › obyekt bo'yicha ro'yxat va o'z parki.
 * Server: t2_lg_doska_v1. Server hali yangilanmagan bo'lsa — mavjud yuklar ro'yxatidan (haydovchi, joy va park ko'rinmaydi, sababi aytiladi). Pul ko'rsatilmaydi.
 */
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { ArrowRight, Phone, RefreshCw, Route, Truck } from 'lucide-react';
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
const OHANG = { xavf: 'border-danger text-danger', diqqat: 'border-warn text-warn', tinch: 'border-ok text-ok' } as const;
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
  return (
    <li className="flex flex-wrap items-stretch gap-x-2 border-b border-border last:border-b-0">
      <button type="button" onClick={onOch} className="min-h-[56px] min-w-0 flex-1 px-3 py-2 text-left hover:bg-surface-2">
        <span className="flex flex-wrap items-center gap-2"><b className="text-[14px]">{y.nom}</b>{y.tonna != null && <span className="text-[13px] text-text-mute">{y.tonna} {t('t')}</span>}
          {kech != null ? <span className="fz-stamp fz-stamp--danger">{t('{n} kechikdi', { n: davomiylik(kech) })}</span> : <YukHolatBelgi holat={y.holat as YukHolat} />}</span>
        <span className="flex flex-wrap items-center gap-1 text-[13px] text-text-dim"><span>{y.a_nom ?? t('joy noma’lum')}</span><ArrowRight className="h-3.5 w-3.5" aria-hidden /><span>{y.b_nom ?? t('joy noma’lum')}</span>
          {y.bekat_jami > 1 && <span className="text-text-mute">· {t('{n} ta tushirish joyi', { n: y.bekat_jami })}{y.bekat_tushirildi > 0 ? `, ${t('{n} tasi tugadi', { n: y.bekat_tushirildi })}` : ''}</span>}</span>
        <span className="block text-[12px] text-text-mute">
          {y.bron ? `${y.bron.haydovchi ?? t('haydovchi tayinlanmagan')}${y.bron.mashina ? ` · ${y.bron.mashina}` : ''}${QADAM_MATN[y.bron.qadam] ? ` · ${t(QADAM_MATN[y.bron.qadam])}` : ''}` : y.takliflar > 0 ? t('{n} ta taklif keldi', { n: y.takliflar }) : ''}
          {(y.kerak_vaqt || y.sana_gacha) && `${y.bron || y.takliflar > 0 ? ' · ' : ''}${t('gacha')}: ${qisqaMuddat(y.kerak_vaqt ?? y.sana_gacha ?? '')}`}
          {y.joy && !joyYangi(y.joy.vaqt, hozir) && ` · ${t('oxirgi signal')}: ${qisqaMuddat(y.joy.vaqt)}`}
        </span>
      </button>
      <span className="flex items-center gap-1 pr-2">
        {onMarshrut && <button type="button" className="fz-btn fz-btn--ghost min-h-[44px]" onClick={onMarshrut}><Route /> {t('Marshrut')}</button>}
        {y.bron?.telefon && <a className="fz-btn fz-btn--ghost fz-btn--icon min-h-[44px] min-w-[44px]" href={`tel:${y.bron.telefon}`} aria-label={t('Haydovchiga qo‘ng‘iroq')}><Phone /></a>}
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
    if (y.joy && joyYangi(y.joy.vaqt, hozir)) return [{ id: String(y.id), lat: y.joy.lat, lng: y.joy.lng, yorliq: nom, rang: 'mashina' }];
    const p = y.bron ? y.b ?? y.a : y.a ?? y.b;
    return p ? [{ id: String(y.id), lat: p.lat, lng: p.lng, yorliq: nom, rang: kechikish(y, hozir) != null ? 'b' : 'yuk' }] : [];
  }), [korinadi, hozir]);
  const qamrov = useMemo(() => xaritaQamrov(belgilar, 340, 280), [belgilar]);
  const bosh = (d?.mashinalar ?? []).filter((m) => m.holat === 'bosh').length;

  return (
    <Sahifa sarlavha="Logist doskasi" amallar={<>
      <button type="button" className="fz-btn fz-btn--ghost min-h-[44px]" onClick={() => void yangila()} disabled={yukl}><RefreshCw className={yukl ? 'animate-spin' : ''} /> {t('Yangilash')}</button>
      <button type="button" className="fz-btn fz-btn--primary min-h-[44px]" onClick={onBuyurtma}><Truck /> {t('Yuk buyurtma')}</button>
    </>}>
      <div className="flex flex-col gap-3 overflow-auto">
        {xato && <p role="alert" className="m-0 rounded-lg border border-border p-3 text-[14px]">{t(xato)}</p>}
        {!d && !xato && <p className="m-0 text-[14px] text-text-mute">{t('Yuklanmoqda…')}</p>}
        {d && <>
          <p data-testid="xulosa" aria-live="polite" className={`m-0 border-l-4 py-1 pl-3 text-[20px] font-semibold ${OHANG[x.bosh.ohang]}`}>{t(x.bosh.kalit, x.bosh.n != null ? { n: x.bosh.n } : undefined)}</p>
          {!toliq && <p className="m-0 text-[13px] text-text-mute">{t('Haydovchi, uning joyi va mashinalar server yangilangach ko‘rinadi.')}</p>}
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('Holat bo‘yicha')}>
            {(Object.keys(GURUH_NOM) as DoskaGuruh[]).filter((g) => x.sonlar[g] > 0).map((g) => (
              <button key={g} type="button" aria-pressed={filtr === g} onClick={() => setFiltr(filtr === g ? null : g)} className={`fz-chip min-h-[44px] px-3 text-[13px] ${filtr === g ? 'fz-chip--accent' : ''}`}>{t(GURUH_NOM[g])}: {x.sonlar[g]}</button>))}
          </div>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(320px,440px)] lg:grid-rows-[auto_1fr]">
            <div className="order-2 flex min-w-0 flex-col gap-3 lg:order-1 lg:row-span-2">
              {korinadi.length === 0 && <div className="fz-card"><p className="m-0 p-4 text-[14px] text-text-mute">{t('Reys yo‘q. «Yuk buyurtma» tugmasi bilan birinchisini chaqiring.')}</p></div>}
              {guruhlar.map((g) => (
                <section key={g.kalit} aria-label={g.nom} className="fz-card">
                  <h2 className="m-0 border-b border-border px-3 py-2 text-[13px] font-semibold text-text-dim">{g.nom}</h2>
                  {g.obyektlar.map((o) => (
                    <div key={o.id}>
                      {o.nom && <h3 className="m-0 px-3 pt-2 text-[14px] font-semibold">{o.nom} <span className="font-normal text-text-mute">· {t('{n} ta reys', { n: o.yuklar.length })}</span></h3>}
                      <ul className="m-0 list-none p-0">{o.yuklar.map((y) => <YukQator key={y.id} y={y} hozir={hozir} onOch={() => onYuk(y.id)} onMarshrut={y.bekat_jami > 1 && y.holat !== 'yetkazildi' && y.holat !== 'yopildi' ? () => setMarshrut(y) : undefined} />)}</ul>
                    </div>))}
                </section>))}
              <button type="button" className="fz-btn fz-btn--ghost min-h-[44px] self-start" onClick={onRoyxat}>{t('Hamma yuklar jadvali (yopilganlar ham)')}</button>
            </div>
            <div className="order-1 flex min-w-0 flex-col gap-3 lg:order-2">
              {belgilar.length > 0 && <>
                <TileMap markaz={qamrov.markaz} zoom={qamrov.zoom} belgilar={belgilar} onBelgi={(id) => onYuk(Number(id))} yorliq={t('Reyslar xaritasi')} balandlik={280} />
                <p className="m-0 flex flex-wrap gap-3 text-[12px] text-text-mute"><span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: '#2563eb' }} />{t('mashina hozir shu yerda')}</span><span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: '#d97706' }} />{t('manzil')}</span><span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: '#dc2626' }} />{t('kechikkan')}</span></p>
              </>}
            </div>
            <div className="order-3 min-w-0">
              {d.mashinalar.length > 0 && (
                <section className="fz-card" aria-label={t('O‘z mashinalarimiz')}>
                  <h2 className="m-0 border-b border-border px-3 py-2 text-[13px] font-semibold text-text-dim">{t('O‘z mashinalarimiz')} · {t('{n} ta bo‘sh', { n: bosh })}</h2>
                  <ul className="m-0 list-none p-0">{d.mashinalar.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 text-[13px] last:border-b-0"><span className="min-w-0 break-words">{m.nom}{m.raqam ? ` · ${m.raqam}` : ''}{m.yuk_t != null ? ` · ${m.yuk_t} ${t('t')}` : ''}</span>
                      <span className={`fz-stamp shrink-0 ${m.holat === 'bosh' ? 'fz-stamp--ok' : m.holat === 'band' ? 'fz-stamp--warn' : 'fz-stamp--draft'}`}>{t(MASHINA_MATN[m.holat])}</span></li>))}</ul>
                </section>)}
            </div>
          </div>
        </>}
      </div>
      {marshrut && <MarshrutOyna yuk={marshrut} onYop={() => { setMarshrut(null); void yangila(); }} />}
    </Sahifa>
  );
}
