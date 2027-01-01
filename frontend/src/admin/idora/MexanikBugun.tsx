/**
 * MEXANIKNING ISH JOYI (/admin/bugun): qaysi mashina to'xtab turibdi, nega va qachondan; muddati tugayotgan hujjat; ish soati, ta'mir, yo'l varag'i.
 * Bitta o'qish (transport_mexanik_v1), pulsiz. Sabab faqat yozuvdan; yozilmagan bo'lsa «sababi yozilmagan». Hujjatlar — mavjud TexnikaHujjat va ЭСМ-7.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, ClipboardList, Gauge, HelpCircle, Plus, Truck, Wrench } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { mexanikKunOl, mexanikObyektlarOl } from '../../api/t2-mexanik';
import { ijaraOl, ijaralarOl } from '../../api/t2-texnika-ijara';
import { kunXulosasi, mexanikXato, type HolatXulosa, type MexanikKun, type MxMashina } from '../../lib/texnika/mexanik';
import { toast } from '../../umumiy/ui/Toast';
import { sanaMatn } from '../../umumiy/ui/tizim/format';
import { raqamFormatla, t } from '../../i18n/til';
import { Blok, Katta } from '../darvoza/qismlar';
import { HujjatTugma } from '../hujjat-boshqa/HujjatTugma';
import { MexanikOyna, type Oyna } from './MexanikOyna';
import { muddatNomi, qachondan, sababMatni } from './mexanikMatn';
import type { TexnikaTuri } from '../zakazchik/TexnikaHujjat';

const TexnikaHujjat = lazy(() => import('../zakazchik/TexnikaHujjat').then((x) => ({ default: x.TexnikaHujjat })));
const HUJJATLAR: ReadonlyArray<{ tur: TexnikaTuri; nom: string }> = [{ tur: 'putevoy', nom: 'Yo‘l varag‘i hujjati' }, { tur: 'raport', nom: 'Ish soati raporti' }, { tur: 'gsm', nom: 'Yoqilg‘i sarfi' }];
const KOP = 8;

/** ЭСМ-7: soatlar ijara jurnalidan; stavka va summa mexanikka kelmaydi — hujjatda «заполняет бухгалтерия». */
async function esm7(kid: number, id: number, oy: string) {
  const [r, o] = await Promise.all([ijaralarOl(kid), ijaraOl(kid, id)]);
  if (!o.ok) throw new Error(t('Ijara jurnali o‘qilmadi. Qayta urinib ko‘ring.'));
  const { esm7HujjatTayyorla } = await import('../../lib/hujjat-boshqa/tayyorlash');
  return esm7HujjatTayyorla(kid, { ijara: o.natija.ijara, qisqa: r.ok ? r.natija.ijaralar.find((x) => x.id === id) ?? null : null, kunlar: o.natija.kunlar, akt: o.natija.aktlar.find((a) => a.oy.slice(0, 7) === oy) ?? null, oy });
}

export default function MexanikBugun() {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const [d, setD] = useState<MexanikKun | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [obyektlar, setObyektlar] = useState<Array<{ id: number; nom: string }> | null>(null);
  const [oyna, setOyna] = useState<Oyna | null>(null);
  const [hujjat, setHujjat] = useState<TexnikaTuri | null>(null);
  const ol = useCallback(async () => {
    if (kid == null) return;
    const [r, o] = await Promise.all([mexanikKunOl(kid), mexanikObyektlarOl(kid)]);
    if (r.ok) { setD(r.d); setXato(null); } else setXato(r.code);
    if (o) setObyektlar(o);
  }, [kid]);
  useEffect(() => { setD(null); setObyektlar(null); void ol(); }, [ol]);
  const x = useMemo(() => (d ? kunXulosasi(d) : null), [d]);

  if (hujjat && kid != null) return <div className="flex flex-col gap-3 px-3 pb-24 pt-3" data-testid="mexanik-hujjat">
    <button type="button" className="fz-btn min-h-11 self-start" onClick={() => setHujjat(null)}><ArrowLeft size={18} aria-hidden="true" /> {t('Orqaga')}</button>
    <Suspense fallback={<div className="skel h-40 rounded-[var(--radius-md)]" />}><TexnikaHujjat key={hujjat} kompaniyaId={kid} kompaniyaNom={k.joriy?.nom ?? null} tur={hujjat} tanlov={null} /></Suspense></div>;

  const jami = d && x ? d.mashinalar.length + d.ijaralar.length : 0;
  const nomalum = x ? x.nomalum.length + x.soatsizIjara.length : 0;
  const Belgi = x?.toxtagan.length ? AlertTriangle : nomalum ? HelpCircle : CheckCircle2;
  const ishda = x ? x.ishda.length + x.ishdaIjara.length : 0;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3 pb-24 pt-3" data-testid="mexanik-bugun">
      <h1 className="m-0 text-[22px] font-bold text-text">{t('Mashinalar bugun')}</h1>
      {!d && !xato && kid != null && <div role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} className="flex flex-col gap-3"><div className="skel h-16 rounded-[var(--radius-md)]" /><div className="skel h-40 rounded-[var(--radius-md)]" /></div>}
      {xato && <div role="alert" className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[15px] text-text">{xato === 'PERMISSION_DENIED' || xato === 'FUNKSIYA_YOQ' ? t(mexanikXato(xato)) : t('Mashinalar ro‘yxati o‘qilmadi.')}{d && ` ${t('Quyida oldingi holat.')}`}<Katta onClick={() => void ol()}>{t('Qayta urinish')}</Katta></div>}
      {d && x && jami === 0 && <div className="flex flex-col gap-3 rounded-[var(--radius-md)] bg-surface-2 p-4 text-[16px] text-text">{t('Ro‘yxatda mashina yo‘q. Birinchisini qo‘shing: keyin holati, soati va yo‘l varag‘i shu yerda yuradi.')}<Katta asosiy onClick={() => setOyna({ tur: 'mashina' })}><Plus size={22} aria-hidden="true" />{t('Mashina qo‘shish')}</Katta></div>}
      {d && x && jami > 0 && <>
        <div data-testid="mexanik-xulosa" className={`flex items-center gap-3 rounded-[var(--radius-md)] p-4 text-[17px] font-semibold text-text ${x.toxtagan.length ? 'bg-[var(--danger-soft)]' : nomalum ? 'bg-[var(--warn-soft)]' : 'bg-[var(--ok-soft)]'}`}>
          <Belgi size={26} className={`shrink-0 ${x.toxtagan.length ? 'text-danger' : nomalum ? 'text-warn' : 'text-ok'}`} aria-hidden="true" />
          <span>{x.toxtagan.length ? t('{n} mashina to‘xtab turibdi', { n: x.toxtagan.length }) : nomalum ? t('To‘xtab turgan mashina yozilmagan') : t('Hamma mashina ishda')}
            {nomalum > 0 && <span className="block text-[14px] font-normal">{t('{n} mashinaning bugun ishlagani yozilmagan', { n: nomalum })}</span>}</span></div>
        <div role="img" data-testid="mexanik-rasm" aria-label={t('To‘xtagan: {a}, yozilmagan: {b}, ishda: {c}', { a: x.toxtagan.length, b: nomalum, c: ishda })} className="flex flex-wrap gap-1 rounded-[var(--radius-md)] border border-border bg-surface p-3">
          {([['bg-[var(--danger-soft)] text-danger', x.toxtagan.length], ['bg-[var(--warn-soft)] text-warn', nomalum], ['bg-[var(--ok-soft)] text-ok', ishda]] as const).flatMap(([c, n]) => Array.from({ length: Math.min(n, 40) }, (_, i) => <span key={c + i} className={`grid h-9 w-9 place-items-center rounded-full ${c}`}><Truck size={18} aria-hidden="true" /></span>))}</div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Katta asosiy onClick={() => setOyna({ tur: 'soat' })}><Gauge size={22} aria-hidden="true" />{t('Mashina soati')}</Katta>
          <Katta onClick={() => setOyna({ tur: 'holat' })}><Wrench size={22} aria-hidden="true" />{t('Buzildi / qaytdi')}</Katta>
          <Katta onClick={() => setOyna({ tur: 'varaq' })}><ClipboardList size={22} aria-hidden="true" />{t('Yo‘l varag‘i')}</Katta></div>
        {x.toxtagan.length > 0 && <Royxat nom={t('To‘xtab turganlar')} q={x.toxtagan} och={(m) => setOyna({ tur: 'karta', mId: m.id })} fon="bg-[var(--danger-soft)]" />}
        {nomalum > 0 && <Royxat nom={t('Bugun ishlagani yozilmagan')} q={x.nomalum} och={(m) => setOyna({ tur: 'soat', mId: m.id })} fon="bg-[var(--warn-soft)]">
          {x.soatsizIjara.map((i) => <Qator key={`i${i.id}`} fon="bg-[var(--warn-soft)]" onClick={() => setOyna({ tur: 'soat', iId: i.id })} nom={[i.nomi, i.raqam].filter(Boolean).join(' · ')} sabab={t('Ijarada, bugungi soat yozilmagan')} past={[i.oxirgiSana && t('oxirgi ish: {s}', { s: sanaMatn(i.oxirgiSana) }), i.obyekt]} />)}</Royxat>}
        {(x.otgan.length > 0 || x.yaqin.length > 0 || x.muddatsiz > 0) && <Blok nom={t('Hujjat muddatlari')}><ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid="mexanik-muddatlar">
          {[...x.otgan, ...x.yaqin].slice(0, 20).map((y) => <li key={`${y.egasiTuri}${y.egasiId}${y.turi}`} className={`flex min-h-12 items-center gap-3 rounded-[var(--radius-md)] px-3 py-2 text-[15px] text-text ${y.qolganKun < 0 ? 'bg-[var(--danger-soft)]' : 'bg-[var(--warn-soft)]'}`}>
            <span className="min-w-0 flex-1"><b>{y.nom}</b> · {muddatNomi(y)}</span><span className="num shrink-0 text-[14px]">{y.qolganKun < 0 ? t('{s} da tugagan', { s: sanaMatn(y.muddat) }) : y.qolganKun === 0 ? t('bugun tugaydi') : t('{n} kun qoldi', { n: y.qolganKun })}</span></li>)}
          {x.muddatsiz > 0 && <li className="text-[14px] text-text-dim">{t('{n} mashinada sug‘urta va texnik ko‘rik muddati yozilmagan. Mashinani bosib yozib qo‘ying.', { n: x.muddatsiz })}</li>}</ul></Blok>}
        {ishda > 0 && <Royxat nom={t('Ishda')} q={x.ishda} och={(m) => setOyna({ tur: 'karta', mId: m.id })} fon="bg-surface">
          {x.ishdaIjara.map((i) => <Qator key={`i${i.id}`} fon="bg-surface" onClick={() => setOyna({ tur: 'soat', iId: i.id })} nom={[i.nomi, i.raqam].filter(Boolean).join(' · ')} sabab={t('Bugun: {n} soat', { n: raqamFormatla(i.bugunSoat) })} past={[i.obyekt]} />)}</Royxat>}
        <Blok nom={t('Hujjatlar')}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">{HUJJATLAR.map((h) => <button key={h.tur} type="button" onClick={() => setHujjat(h.tur)} className="flex min-h-14 items-center justify-center rounded-[var(--radius-md)] border border-border bg-surface px-3 text-center text-[15px] font-semibold text-text">{t(h.nom)}</button>)}</div>
          {kid != null && [...d.mashinalar.flatMap((m) => (m.ijara ? [{ id: m.ijara.id, nomi: m.nomi }] : [])), ...d.ijaralar].map((i) => <div key={i.id} className="flex items-center justify-between gap-2 text-[14px] text-text-dim"><span className="min-w-0 truncate">{i.nomi}</span>
            <HujjatTugma kalit="esm7" kid={kid} sabab={`ЭСМ-7 ${d.bugun.slice(0, 7)}`} yorliq={t('ESM-7 spravka')} tayyorla={() => esm7(kid, i.id, d.bugun.slice(0, 7))} /></div>)}
        </Blok>
        {d.mashinaSoni > d.mashinalar.length && <p role="status" className="m-0 text-[14px] text-text-dim">{t('Ro‘yxatda {a} ta mashinadan birinchi {b} tasi ko‘rinyapti.', { a: d.mashinaSoni, b: d.mashinalar.length })}</p>}
        <button type="button" className="fz-btn min-h-11 self-start" onClick={() => setOyna({ tur: 'mashina' })}><Plus size={18} aria-hidden="true" /> {t('Mashina qo‘shish')}</button>
      </>}
      {oyna && d && kid != null && <MexanikOyna key={JSON.stringify(oyna)} o={oyna} setO={setOyna} kid={kid} d={d} obyektlar={obyektlar} yop={() => setOyna(null)} yangila={() => void ol()} tayyor={(m) => { setOyna(null); toast(m, 'ok'); void ol(); }} />}
    </div>
  );
}

function Royxat({ nom, q, och, fon, children }: { nom: string; q: Array<{ m: MxMashina; x: HolatXulosa }>; och: (m: MxMashina) => void; fon: string; children?: ReactNode }) {
  const [hammasi, setHammasi] = useState(false);
  return <Blok nom={nom}><ul className="m-0 flex list-none flex-col gap-2 p-0">
    {(hammasi ? q : q.slice(0, KOP)).map(({ m, x }) => <Qator key={m.id} fon={fon} onClick={() => och(m)} nom={[m.nomi, m.raqam].filter(Boolean).join(' · ')}
      sabab={x.holat === 'ishda' && m.bugun.soat != null ? t('Bugun: {n} soat', { n: raqamFormatla(m.bugun.soat) }) : sababMatni(x)} past={[x.izoh, qachondan(x), x.obyekt]} />)}{children}</ul>
    {q.length > KOP && !hammasi && <button type="button" className="fz-btn min-h-11 self-start" onClick={() => setHammasi(true)}>{t('Hammasi: {n} ta', { n: q.length })}</button>}</Blok>;
}
const Qator = ({ fon, onClick, nom, sabab, past }: { fon: string; onClick: () => void; nom: string; sabab: string; past: Array<string | null | undefined | false> }) => (
  <li><button type="button" onClick={onClick} className={`flex min-h-14 w-full items-center gap-3 rounded-[var(--radius-md)] border border-border px-3 py-2 text-left active:scale-[0.99] ${fon}`}>
    <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold text-text">{nom}</span><span className="block text-[14px] text-text">{sabab}</span><span className="block text-[13px] text-text-dim">{past.filter(Boolean).join(' · ')}</span></span>
    <ChevronRight size={18} className="shrink-0 text-text-mute" aria-hidden="true" /></button></li>);
