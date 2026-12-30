/**
 * BOSH MUHANDISNING ISH JOYI (/admin/bugun): qaysi texnik qaror sizni kutyapti — kechikkani birinchi, har biri qaror joyiga bitta bosish.
 * Ikkinchi navbat emas: mavjud «Sizdan kutilmoqda» ustidagi o'qish (t2_texnik_qaror_navbat_v1); sanoq, kechikish va «kimning navbati» serverdan.
 * Qaror mavjud sahifada chiqadi; faqat ichki nazorat shu yerda hal bo'ladi (mavjud `ichkiQaror`), chunki uning sahifasi bu rolga ochiq emas.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ChevronRight, Clock, PenLine } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { kartaOqildi, texnikNavbatOl } from '../../api/t2-kutilmoqda';
import { aktSummalarOl } from '../../api/t2-f2-portfel';
import { ichkiQaror } from '../../api/t2-tomon';
import { kimGapi, qarorGapi, qarorHavolasi, TUR_NOMI, TUR_TARTIBI, type QarorKartasi, type QarorTuri, type TexnikNavbat } from '../../lib/idora/texnik-navbat';
import type { SummaPaket } from '../../lib/summa-paket';
import { pulMatni } from '../../lib/format-yagona';
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { Blok, Katta } from '../darvoza/qismlar';

const SAHIFA = 50;
/** F-2 summasi yadroda hisoblanadi (og'ir): birinchi shuncha akt o'zi yuklanadi, qolgani tugma bilan. */
const SUMMA_BOLAK = 6;
type Summalar = ReadonlyMap<number, SummaPaket | null | 'kutilmoqda'>;

export default function BoshMuhandisBugun() {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const [d, setD] = useState<TexnikNavbat | null>(null);
  const [xato, setXato] = useState('');
  const [tur, setTur] = useState<QarorTuri | null>(null);
  const [band, setBand] = useState(false);
  const [summalar, setSummalar] = useState<Summalar>(new Map());
  const soro = useRef(0);

  const ol = useCallback(async () => {
    if (kid == null) return;
    const n = ++soro.current; setBand(true);
    const r = await texnikNavbatOl(kid, { tur, limit: SAHIFA });
    if (n !== soro.current) return; // filtr almashgan: eski javob tashlanadi
    setBand(false);
    if (r.ok) { setD(r.natija); setXato(''); } else setXato(r.error);
  }, [kid, tur]);
  useEffect(() => { void ol(); }, [ol]);
  useEffect(() => { setD(null); setTur(null); setSummalar(new Map()); }, [kid]);

  const yana = async () => {
    if (kid == null || !d) return;
    const n = ++soro.current; setBand(true);
    const r = await texnikNavbatOl(kid, { tur, limit: SAHIFA, offset: d.qatorlar.length });
    if (n !== soro.current) return;
    setBand(false);
    if (r.ok) setD({ ...r.natija, qatorlar: [...d.qatorlar, ...r.natija.qatorlar] }); else setXato(r.error);
  };

  const meniki = useMemo(() => (d?.qatorlar ?? []).filter((q) => q.meniki), [d]);
  const boshqaniki = useMemo(() => (d?.qatorlar ?? []).filter((q) => !q.meniki), [d]);

  const summaOl = useCallback(async (idlar: number[]) => {
    if (kid == null || !idlar.length) return;
    setSummalar((m) => new Map([...m, ...idlar.map((id) => [id, 'kutilmoqda'] as const)]));
    let x: Map<number, SummaPaket | null>;
    try { x = await aktSummalarOl(kid, idlar); } catch { x = new Map(); }
    setSummalar((m) => new Map([...m, ...idlar.map((id) => [id, x.get(id) ?? null] as const)]));
  }, [kid]);
  const summasiz = meniki.filter((q) => q.manba_jadval === 't2_akt' && !summalar.has(q.manba_id)).map((q) => q.manba_id);
  const birinchi = summalar.size === 0 ? summasiz.slice(0, SUMMA_BOLAK).join(',') : '';
  useEffect(() => { if (birinchi) void summaOl(birinchi.split(',').map(Number)); }, [birinchi, summaOl]);

  const sanoq = (d?.turlar ?? []).filter((x) => x.soni > 0).sort((a, b) => TUR_TARTIBI.indexOf(a.tur) - TUR_TARTIBI.indexOf(b.tur));
  const kech = d?.kechikkan ?? 0;
  const Belgi = kech ? AlertTriangle : d?.jami ? PenLine : CheckCircle2;
  const son = (n: number) => (d && !d.toliq ? `${n}+` : String(n));

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3 pb-24 pt-3" data-testid="bosh-muhandis-bugun">
      <h1 className="m-0 text-[22px] font-bold text-text">{t('Texnik qarorlar')}</h1>
      {kid == null && <p className="m-0 text-[15px] text-text-dim">{t('Avval kompaniyani tanlang')}</p>}
      {kid != null && !d && !xato && <div role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} className="flex flex-col gap-3"><div className="skel h-16 rounded-[var(--radius-md)]" /><div className="skel h-40 rounded-[var(--radius-md)]" /></div>}
      {xato && <div role="alert" className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[15px] text-text">
        {t('Ro‘yxatni yuklab bo‘lmadi')}: {t(xato)}<Katta onClick={() => void ol()} disabled={band}>{t('Qayta urinish')}</Katta>
        {!d && <Link to="/admin/kutilmoqda" className="fz-btn self-start">{t('Sizdan kutilmoqda')}</Link>}</div>}
      {d && <>
        <div data-testid="qaror-xulosa" className={`flex items-center gap-3 rounded-[var(--radius-md)] p-4 text-[17px] font-semibold text-text ${kech ? 'bg-[var(--danger-soft)]' : d.jami ? 'bg-[var(--warn-soft)]' : 'bg-[var(--ok-soft)]'}`}>
          <Belgi size={26} className={`shrink-0 ${kech ? 'text-danger' : d.jami ? '' : 'text-ok'}`} aria-hidden="true" />
          <span>{d.jami ? t('{n} ta qaror sizni kutyapti', { n: son(d.jami) }) : t('Hozircha sizni kutayotgan qaror yo‘q')}{kech > 0 && `, ${t('{n} tasi kechikkan', { n: kech })}`}</span></div>

        {(sanoq.length > 1 || tur) && <div className="flex flex-wrap gap-2" role="group" aria-label={t('Qaror turi')} data-testid="qaror-filtr">
          <Chip yoq={tur === null} nom={t('Hammasi')} soni={son(d.jami)} bos={() => setTur(null)} />
          {sanoq.map((x) => <Chip key={x.tur} yoq={tur === x.tur} nom={t(TUR_NOMI[x.tur])} soni={son(x.soni)} kech={x.kechikkan} bos={() => setTur(tur === x.tur ? null : x.tur)} />)}
        </div>}

        {meniki.length > 0 && <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-busy={band} data-testid="qaror-royxat">
          {meniki.map((q) => <li key={kalit(q)}><Karta q={q} kid={kid!} summa={summalar.get(q.manba_id)} yangila={() => void ol()} /></li>)}</ul>}
        {meniki.length === 0 && tur && !band && <p className="m-0 text-[15px] text-text-dim">{t('Bu turda sizni kutayotgan qaror yo‘q')}</p>}
        {summalar.size > 0 && summasiz.length > 0 && <Katta onClick={() => void summaOl(summasiz.slice(0, SUMMA_BOLAK * 2))}>{t('Yana {n} ta F-2 summasini ko‘rsatish', { n: Math.min(summasiz.length, SUMMA_BOLAK * 2) })}</Katta>}
        {d.qatorlar.length < d.tanlangan && <Katta disabled={band} onClick={() => void yana()}>{t('Yana ko‘rsatish')}</Katta>}

        {boshqaniki.length > 0 && <details className="rounded-[var(--radius-md)] border border-border bg-surface p-3" data-testid="qaror-boshqaniki">
          <summary className="min-h-10 cursor-pointer content-center text-[15px] font-semibold text-text">{t('Boshqa odam hal qiladi: {n} ta', { n: tur ? d.turlar.find((x) => x.tur === tur)?.kuzatuv ?? 0 : d.kuzatuv })}</summary>
          <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">{boshqaniki.map((q) => <li key={kalit(q)}><Karta q={q} kid={kid!} yangila={() => void ol()} /></li>)}</ul></details>}

        {d.boshqa > 0 && <Link to="/admin/kutilmoqda" className="flex min-h-14 items-center gap-3 rounded-[var(--radius-md)] border border-border bg-surface px-3 text-[15px] font-semibold text-text">
          <span className="flex-1">{t('Boshqa ishlar: xat, topshiriq va izohlar')}</span><span className="num">{d.boshqa}</span><ChevronRight size={18} aria-hidden="true" /></Link>}
        <Blok nom={t('Tez o‘tish')}><div className="grid grid-cols-2 gap-2">
          <Havola yol="/admin/f2-tarix" nom={t('F-2 lar')} /><Havola yol="/admin/nazorat" nom={t('Texnik nazorat')} />
          <Havola yol="/admin/chizmalar" nom={t('Chizmalar')} /><Havola yol="/admin/aosr" nom={t('AOSR')} />
        </div></Blok>
      </>}
    </div>
  );
}

const kalit = (q: QarorKartasi) => `${q.manba_jadval}:${q.manba_id}:${q.holat}`;
const Havola = ({ yol, nom }: { yol: string; nom: string }) => <Link to={yol} className="flex min-h-14 items-center justify-center rounded-[var(--radius-md)] border border-border bg-surface px-3 text-center text-[15px] font-semibold text-text">{nom}</Link>;
const Chip = ({ yoq, nom, soni, kech = 0, bos }: { yoq: boolean; nom: string; soni: string; kech?: number; bos: () => void }) => (
  <button type="button" aria-pressed={yoq} onClick={bos} className={`flex min-h-11 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold ${yoq ? 'border-transparent bg-accent text-[var(--on-accent)]' : 'border-border bg-surface text-text'}`}>
    {nom}<span className="num">{soni}</span>{kech > 0 && <span className="h-2 w-2 rounded-full bg-danger" role="img" aria-label={t('{n} tasi kechikkan', { n: kech })} />}</button>);

/** Muddat yoki kutish kuni: muddatsiz ish «kechikkan» deb atalmaydi, faqat necha kun turgani aytiladi. */
function Vaqt({ q }: { q: QarorKartasi }) {
  if (q.kechikkan) return <span className="font-semibold text-danger">{t('Muddati o‘tgan: {sana}', { sana: q.muddat ?? '' })}</span>;
  if (q.muddat) return <span>{t('Muddat: {sana}', { sana: q.muddat })}</span>;
  return q.kun > 0 ? <span className="inline-flex items-center gap-1"><Clock size={13} aria-hidden="true" />{t('{n} kundan beri kutyapti', { n: q.kun })}</span> : <span>{t('Bugun keldi')}</span>;
}

function Karta({ q, kid, summa, yangila }: { q: QarorKartasi; kid: number; summa?: SummaPaket | null | 'kutilmoqda'; yangila: () => void }) {
  const gap = qarorGapi(q);
  const kim = kimGapi(q);
  const f2 = q.manba_jadval === 't2_akt';
  const ichki = q.manba_jadval === 't2_nazorat_ichki_sorov' && q.meniki;
  const ochildi = () => { if (q.bildirishnoma_idlar.length) void kartaOqildi(q.bildirishnoma_idlar); };
  return (
    <article className={`flex flex-col gap-2 rounded-[var(--radius-md)] border bg-surface p-3 ${q.kechikkan ? 'border-danger' : 'border-border'}`} data-testid="qaror-karta" data-tur={q.tur}>
      <Link to={qarorHavolasi(q)} onClick={ochildi} className="flex min-h-14 items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] text-text-dim">{t(TUR_NOMI[q.tur])}{q.obyekt_nom && q.obyekt_nom !== q.sarlavha ? ` · ${q.obyekt_nom}` : ''}</span>
          <span className="block break-words text-[16px] font-semibold text-text">{q.sarlavha}</span>
          {gap && <span className="block text-[14px] text-text">{t(gap.matn, gap.params)}</span>}
          {q.meta.nomidan && <span className="block text-[13px] text-text-dim">{t('{nom} nomidan', { nom: q.meta.nomidan })}</span>}
          {q.meta.izoh && <span className="block break-words text-[13px] text-text-dim">{q.meta.izoh}</span>}
          <span className="mt-1 flex flex-wrap gap-x-3 text-[13px] text-text-dim"><Vaqt q={q} />{q.kimdan && <span>{t('Kimdan: {nom}', { nom: q.kimdan })}</span>}{kim && <span className="font-semibold">{t(kim)}</span>}</span>
          {f2 && summa !== undefined && <span className="mt-1 block text-[13px] text-text" data-testid="f2-summa">{summa === 'kutilmoqda' ? t('Summa hisoblanmoqda…') : summa == null ? t('Summa olinmadi: F-2 sahifasida ko‘ring')
            : <>{t('Ustamali')}: <b className="num">{pulMatni(summa.ustamali)}</b> · {t('Ustamasiz')}: <b className="num">{pulMatni(summa.ustamasiz)}</b> {t('so‘m, QQS siz')}</>}</span>}
        </span>
        <ChevronRight size={18} className="shrink-0 text-text-mute" aria-hidden="true" />
      </Link>
      {ichki && <IchkiQaror q={q} kid={kid} yangila={yangila} />}
    </article>
  );
}

function IchkiQaror({ q, kid, yangila }: { q: QarorKartasi; kid: number; yangila: () => void }) {
  const [band, setBand] = useState(false);
  const qaror = async (natija: 'qabul' | 'tuzatish') => {
    let izoh = '';
    if (natija === 'tuzatish') {
      izoh = ((await matnSora({ matn: t('Nimani tuzatish kerak?'), majburiy: true, minUzunlik: 3, tasdiqMatni: t('Tuzatishga qaytarish') })) ?? '').trim();
      if (izoh.length < 3) return;
    }
    setBand(true);
    const r = await ichkiQaror(kid, q.meta.resurs ?? '', q.meta.hujjat_id ?? 0, natija, izoh || undefined);
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(natija === 'qabul' ? t('Ichki nazoratdan o‘tdi') : t('Tuzatishga qaytarildi'), 'ok'); yangila();
  };
  return (
    <div className="grid grid-cols-2 gap-2">
      <Katta asosiy disabled={band} onClick={() => void qaror('qabul')}>{t('O‘tdi')}</Katta>
      <Katta disabled={band} onClick={() => void qaror('tuzatish')}>{t('Tuzatilsin')}</Katta>
    </div>
  );
}
