/**
 * KASSIRNING ISH JOYI (/admin/bugun): kassada hozir qancha pul bor, ikki katta tugma (kirim, chiqim), bugungi orderlar va kassa daftari.
 * Hisob yangi emas: hamma son kassa kitobidan (t2_bux_kassa_kitob_v1). Orderni bekor qilish (storno), bank, qarz va ish haqi bu yerda yo'q — ular buxgalterda.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownToLine, ArrowUpFromLine, ChevronLeft, ChevronRight } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { buxKassaKitobOl, buxKassaRoyxatOl, buxXato, type KassaKitob, type KassaRoyxat } from '../../api/t2-bux-hisob';
import { kutilmoqdaOl, type KutilmoqdaJavob } from '../../api/t2-kutilmoqda';
import { kartaHavolasi } from '../../lib/kutilmoqda/kutilmoqda';
import { kassaKuni, oyOraligi, type KassaTur } from '../../lib/buxgalteriya/kassa-bugun';
import { KassaKorinishi } from '../buxgalteriya/KassaKorinishi';
import { KassaKunlar } from '../buxgalteriya/KassaKunlar';
import { kassaOrderChop, orderNomi, type KassaOrder } from '../buxgalteriya/kassaChop';
import { Son } from '../buxgalteriya/umumiy';
import { bugun, ddmmyyyy } from '../buxgalteriya/yordamchi';
import { Blok, Katta } from '../darvoza/qismlar';
import { t } from '../../i18n/til';
import { KassirOrder } from './KassirOrder';

const oySur = (oy: string, n: number) => { const [y, m] = oy.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };

export default function KassirBugun() {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const kompaniya = k.joriy?.nom ?? null;
  const yozadi = !!k.superadmin || !!k.joriy?.permissions?.some((p) => p === 'cash.write' || p === 'accounting.write');
  const [d, setD] = useState<KassaKitob | null>(null);
  const [kunSana, setKunSana] = useState(bugun());
  const [xato, setXato] = useState<string | null>(null);
  const [ish, setIsh] = useState<KutilmoqdaJavob | null>(null);
  const [ishXato, setIshXato] = useState(false);
  const [royxat, setRoyxat] = useState<KassaRoyxat | null>(null);
  const [royxatXato, setRoyxatXato] = useState<string | null>(null);
  const [oyna, setOyna] = useState<KassaTur | null>(null);
  const [korish, setKorish] = useState<{ order: KassaOrder; hisob: string } | null>(null);
  const navbat = useRef(0);

  /** Oy boshidan bugungacha bitta so'rov: bugungi to'rt son ham, daftar ham shundan. Tun yarmidan oshsa kun o'zi yangilanadi. */
  const ol = useCallback(async (): Promise<KassaKitob | null> => {
    if (kid == null) return null;
    const n = ++navbat.current, kun = bugun();
    const r = await buxKassaKitobOl(kid, { dan: `${kun.slice(0, 7)}-01`, gacha: kun });
    if (n !== navbat.current) return null;
    setKunSana(kun);
    if (r.ok) { setD(r.natija); setXato(null); return r.natija; }
    setXato(buxXato(r)); return null;
  }, [kid]);
  const ishOl = useCallback(async () => { if (kid == null) return; const r = await kutilmoqdaOl(kid, { limit: 5 }); if (r.ok) { setIsh(r.natija); setIshXato(false); } else setIshXato(true); }, [kid]);
  const royxatOl = useCallback(async () => { if (kid == null) return; setRoyxatXato(null); const r = await buxKassaRoyxatOl(kid); if (r.ok) setRoyxat(r.natija); else setRoyxatXato(buxXato(r)); }, [kid]);
  useEffect(() => { setD(null); setRoyxat(null); setIsh(null); setKorish(null); setOyna(null); void ol(); void ishOl(); }, [ol, ishOl]);

  const och = (tur: KassaTur) => { setOyna(tur); if (!royxat) void royxatOl(); };
  const b = d ? kassaKuni(d, kunSana) : null;
  const bugungi = d ? d.orderlar.filter((o) => o.sana === kunSana).slice().reverse() : [];
  const tanla = (order: KassaOrder, hisob: string) => setKorish({ order, hisob });

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4 px-3 pb-24 pt-3" data-testid="kassir-bugun">
      <header><h1 className="m-0 text-[22px] font-bold text-text">{t('Kassa')}</h1><p className="m-0 text-[14px] text-text-dim">{[kompaniya, ddmmyyyy(kunSana)].filter(Boolean).join(' · ')}</p></header>
      {!d && !xato && <div role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} className="flex flex-col gap-3"><div className="skel h-36 rounded-[var(--radius-md)]" /><div className="skel h-16 rounded-[var(--radius-md)]" /></div>}
      {xato && <div role="alert" className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[15px] text-text">{t(xato)}<Katta onClick={() => void ol()}>{t('Qayta urinish')}</Katta></div>}
      {d && b && <>
        <section aria-label={t('Bugungi kassa')} data-testid="kassir-qoldiq" className="flex flex-col gap-1 rounded-[var(--radius-md)] border border-border bg-surface p-4">
          <span className="text-[14px] text-text-dim">{t('Kassada hozir')}</span>
          <span className="text-[28px] leading-tight text-text"><Son v={b.yopilish} qalin /></span>
          <dl className="m-0 mt-2 flex flex-col gap-1 border-t border-border pt-2 text-[15px]">
            {([[t('Kun boshida'), b.ochilish], [t('Bugun kirim'), b.kirim], [t('Bugun chiqim'), b.chiqim]] as const).map(([nom, v]) => <div key={nom} className="flex justify-between gap-3"><dt className="text-text-dim">{nom}</dt><dd className="m-0"><Son v={v} /></dd></div>)}
          </dl>
        </section>
        {yozadi ? <div className="grid grid-cols-2 gap-2">
          <Katta asosiy onClick={() => och('kirim')} className="!min-h-[72px] !text-[18px]"><ArrowDownToLine size={24} aria-hidden="true" />{t('Kirim')}</Katta>
          <Katta onClick={() => och('chiqim')} className="!min-h-[72px] !text-[18px]"><ArrowUpFromLine size={24} aria-hidden="true" />{t('Chiqim')}</Katta>
        </div> : <p className="m-0 text-[14px] text-text-dim">{t('Sizda kassani ko‘rish ruxsati bor, order yozish ruxsati yo‘q.')}</p>}
      </>}
      {ishXato && <div role="status" className="flex items-center justify-between gap-2 text-[14px] text-text-dim">{t('Topshiriqlaringizni yuklab bo‘lmadi')}<button type="button" className="fz-btn" onClick={() => void ishOl()}>{t('Qayta urinish')}</button></div>}
      {ish && ish.jami > 0 && <Blok nom={t('Sizdan kutilmoqda')} yon={ish.jami > ish.qatorlar.length ? <Link to="/admin/kutilmoqda" className="text-[14px] text-accent">{t('Hammasi')} · {ish.jami}</Link> : undefined}>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">{ish.qatorlar.map((x) => <li key={`${x.manba_jadval}:${x.manba_id}`}><Link to={kartaHavolasi(x)} className={`flex min-h-14 items-center gap-3 rounded-[var(--radius-md)] px-3 py-2 text-[16px] font-semibold text-text ${x.kechikkan ? 'bg-[var(--danger-soft)]' : 'bg-[var(--warn-soft)]'}`}>
          <span className="min-w-0 flex-1 break-words">{x.sarlavha}{x.muddat && <span className="block text-[13px] font-normal text-text-dim">{t('Muddat: {sana}', { sana: ddmmyyyy(x.muddat) })}</span>}</span><ChevronRight size={18} aria-hidden="true" /></Link></li>)}</ul></Blok>}
      {d && <Blok nom={t('Bugungi orderlar')}><Orderlar qatorlar={bugungi} tanla={(o) => tanla(o, d.kassa_hisob)} bosh={t('Bugun hali order yozilmagan.')} /></Blok>}
      {d && kid != null && <Daftar kid={kid} joriy={d} joriyOy={kunSana.slice(0, 7)} tanla={tanla} />}
      {oyna && kid != null && <KassirOrder key={oyna} kid={kid} tur={oyna} qoldiq={b?.yopilish ?? null} royxat={royxat} royxatXato={royxatXato} qayta={() => void royxatOl()} yop={() => setOyna(null)}
        yozildi={async (id) => { setOyna(null); const yangi = await ol(); const o = yangi?.orderlar.find((x) => x.id === id); if (yangi && o) tanla(o, yangi.kassa_hisob); }} />}
      {korish && kid != null && <KassaKorinishi order={korish.order} kompaniya={kompaniya} kassaHisob={korish.hisob} yop={() => setKorish(null)}
        onExcel={() => void kassaOrderChop({ kid, kompaniya, order: korish.order, kassaHisob: korish.hisob, diskka: !!k.superadmin || !!k.joriy?.permissions?.includes('document.write') })} />}
    </div>
  );
}

function Orderlar({ qatorlar, tanla, bosh }: { qatorlar: readonly KassaOrder[]; tanla: (o: KassaOrder) => void; bosh: string }) {
  if (!qatorlar.length) return <p className="m-0 rounded-[var(--radius-md)] bg-surface-2 p-3 text-[14px] text-text-dim">{bosh}</p>;
  return <ul className="m-0 flex list-none flex-col gap-2 p-0">{qatorlar.map((o) => {
    const kirim = o.tur === 'kirim', bekor = o.holat === 'bekor', Belgi = kirim ? ArrowDownToLine : ArrowUpFromLine;
    return <li key={o.id}><button type="button" onClick={() => tanla(o)} className="flex min-h-14 w-full items-center gap-3 rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2 text-left active:scale-[0.99]">
      <Belgi size={20} className={`shrink-0 ${kirim ? 'text-ok' : 'text-text-dim'}`} aria-label={kirim ? t('Kirim') : t('Chiqim')} />
      <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold text-text">{o.kontragent ?? o.asos ?? '—'}</span><span className="block text-[12px] text-text-dim">{orderNomi(o)}{bekor && ` · ${t('bekor qilingan')}`}</span></span>
      <span className={`shrink-0 text-[15px] ${bekor ? 'line-through opacity-60' : ''}`}><Son v={o.summa} qalin /></span></button></li>;
  })}</ul>;
}

/** Kassa daftari: oylar bo'yicha kunlik jadval; kun bosilsa shu kun orderlari. Joriy oy qayta so'ralmaydi. */
function Daftar({ kid, joriy, joriyOy, tanla }: { kid: number; joriy: KassaKitob; joriyOy: string; tanla: (o: KassaOrder, hisob: string) => void }) {
  const [oy, setOy] = useState(joriyOy);
  const [eski, setEski] = useState<{ oy: string; d: KassaKitob } | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [kun, setKun] = useState<string | null>(null);
  const [urinish, setUrinish] = useState(0);
  useEffect(() => {
    setKun(null); setXato(null);
    if (oy >= joriyOy) return;
    let bekor = false;
    void buxKassaKitobOl(kid, oyOraligi(oy)).then((r) => { if (bekor) return; if (r.ok) setEski({ oy, d: r.natija }); else setXato(buxXato(r)); });
    return () => { bekor = true; };
  }, [kid, oy, joriyOy, urinish]);
  const d = oy >= joriyOy ? joriy : eski?.oy === oy ? eski.d : null;
  return (
    <details className="rounded-[var(--radius-md)] border border-border bg-surface" data-testid="kassir-daftar">
      <summary className="flex min-h-14 cursor-pointer items-center px-4 text-[16px] font-semibold text-text">{t('Kassa daftari')}</summary>
      <div className="flex flex-col gap-3 px-3 pb-3">
        <div className="flex items-center justify-between gap-2">
          <button type="button" className="grid h-11 w-11 place-items-center rounded-[var(--radius-md)] border border-border" aria-label={t('Oldingi oy')} onClick={() => setOy(oySur(oy, -1))}><ChevronLeft size={18} /></button>
          <b className="num text-[16px] text-text">{oy.slice(5)}.{oy.slice(0, 4)}</b>
          <button type="button" className="grid h-11 w-11 place-items-center rounded-[var(--radius-md)] border border-border disabled:opacity-40" aria-label={t('Keyingi oy')} disabled={oy >= joriyOy} onClick={() => setOy(oySur(oy, 1))}><ChevronRight size={18} /></button>
        </div>
        {xato && <div role="alert" className="flex items-center justify-between gap-2 text-[14px] text-danger">{t(xato)}<button type="button" className="fz-btn" onClick={() => setUrinish((x) => x + 1)}>{t('Qayta urinish')}</button></div>}
        {!d && !xato && <div role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} className="skel h-24 rounded-[var(--radius-md)]" />}
        {d && <>
          <p className="m-0 flex flex-wrap gap-x-3 text-[13px] text-text-dim"><span>{t('davr boshida')}: <Son v={d.ochilish} /></span><span>{t('davr oxirida')}: <Son v={d.yopilish} qalin /></span></p>
          <KassaKunlar kunlar={d.kunlar} onKun={(s) => setKun(kun === s ? null : s)} tor />
          {kun && <Blok nom={ddmmyyyy(kun)}><Orderlar qatorlar={d.orderlar.filter((o) => o.sana === kun)} tanla={(o) => tanla(o, d.kassa_hisob)} bosh={t('Bu kunda kassa orderi yo‘q: harakatni buxgalter boshqa hujjat bilan yozgan.')} /></Blok>}
        </>}
      </div>
    </details>
  );
}
