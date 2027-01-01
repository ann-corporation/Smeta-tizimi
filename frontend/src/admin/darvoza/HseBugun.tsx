/**
 * MEHNAT MUHOFAZASI MUHANDISINING ISH JOYI (/admin/bugun): bugun kimni ishga qo'yib bo'lmaydi — bitta rasm va bitta jumla, qolgani bir bosishda.
 * Hisob yangi emas: mavjud `bugunKorinish` (lib/hse/kengaytma) va mavjud «Mehnat muhofazasi» sahifasiga havolalar.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronRight, HardHat, ShieldCheck, User } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { hseKengaytmaOl, type HseXato } from '../../api/t2-hse';
import { bugunKorinish, type HseKengaytma } from '../../lib/hse/kengaytma';
import { t } from '../../i18n/til';
import { HseXabarlarBloki } from './HseXabarlar';
import { Blok, Katta } from './qismlar';

const MAX_ODAM = 60;
/** Aniq shaklga havola: obyekt ma'lum bo'lsa o'sha tanlangan, ro'yxat bir necha obyektniki bo'lsa — hammasi ko'rinadi. */
const yol = (bolim: string, idlar: ReadonlyArray<number | null> = [], qoshimcha = ''): string => {
  const bir = new Set(idlar);
  return `/admin/hr?tab=mehnat&bolim=${bolim}&obyekt=${bir.size === 1 && idlar[0] != null ? idlar[0] : 'hammasi'}${qoshimcha}`;
};

export default function HseBugun() {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const [d, setD] = useState<HseKengaytma | null>(null);
  const [xato, setXato] = useState<HseXato | null>(null);
  const ol = useCallback(async () => { if (kid == null) return; const r = await hseKengaytmaOl(kid, null); if (r.ok) { setD(r); setXato(null); } else setXato(r); }, [kid]);
  useEffect(() => { void ol(); }, [ol]);

  const b = d ? bugunKorinish(d, null, t) : null;
  const vazifa = b ? [
    { n: b.muddatiOtganNaryad.length, matn: t('Naryad-ruxsat muddati o‘tgan: yoping yoki uzaytiring'), yol: yol('naryad', b.muddatiOtganNaryad.map((x) => x.obyektId)), ogir: true },
    { n: b.kechikkanChoralar.length, matn: t('Tuzatish chorasi kechikdi'), yol: yol('bugun', b.kechikkanChoralar.map((x) => x.obyektId)), ogir: true },
    { n: b.sizOtgan.length, matn: t('Himoya vositasini almashtirish vaqti o‘tdi'), yol: yol('siz', [], b.sizOtgan.length === 1 ? `&kadr=${b.sizOtgan[0].kadrId}` : ''), ogir: false },
    { n: b.guvohnomaYaqin.length, matn: t('Guvohnoma yoki tibbiy ko‘rik tugayapti'), yol: yol('guvohnoma'), ogir: false },
  ].filter((x) => x.n > 0) : [];
  const muammo = b?.muammoli.length ?? 0;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3 pb-24 pt-3" data-testid="hse-bugun">
      <h1 className="m-0 text-[22px] font-bold text-text">{t('Bugungi xavfsizlik')}</h1>
      {/* Avval odamlar aytgan xavf: undan muhimroq ish yo'q. */}
      {kid != null && <HseXabarlarBloki kid={kid} />}
      {!b && !xato && <div role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} className="flex flex-col gap-3"><div className="skel h-16 rounded-[var(--radius-md)]" /><div className="skel h-40 rounded-[var(--radius-md)]" /></div>}
      {xato && <div role="alert" className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[15px] text-text">{xato.qollanmagan ? t('Bu bo‘lim serverda hali yoqilmagan.') : t(xato.error)}<Katta onClick={() => void ol()}>{t('Qayta urinish')}</Katta></div>}
      {b && <>
        <div data-testid="hse-xulosa" className={`flex items-center gap-3 rounded-[var(--radius-md)] p-4 text-[17px] font-semibold text-text ${muammo ? 'bg-[var(--danger-soft)]' : b.tabelBor ? 'bg-[var(--ok-soft)]' : 'bg-surface-2'}`}>
          {muammo ? <AlertTriangle size={26} className="shrink-0 text-danger" aria-hidden="true" /> : <ShieldCheck size={26} className="shrink-0 text-ok" aria-hidden="true" />}
          {muammo ? t('{n} kishini hozircha ishga qo‘ymang', { n: muammo }) : b.tabelBor ? t('Bugun kelganlarning hammasi ishlashi mumkin') : t('Bugungi tabel hali yo‘q: kim kelgani noma‘lum')}</div>
        {b.keldiSoni > 0 && <div role="img" aria-label={t('Bugun {a} kishi keldi, {b} kishida kamchilik bor', { a: b.keldiSoni, b: muammo })} data-testid="hse-rasm" className="flex flex-wrap gap-1 rounded-[var(--radius-md)] border border-border bg-surface p-3">
          {Array.from({ length: Math.min(b.keldiSoni, MAX_ODAM) }, (_, i) => <span key={i} className={`grid h-9 w-9 place-items-center rounded-full ${i < muammo ? 'bg-[var(--danger-soft)] text-danger' : 'bg-[var(--ok-soft)] text-ok'}`}>{i < muammo ? <User size={18} /> : <HardHat size={18} />}</span>)}
          {b.keldiSoni > MAX_ODAM && <span className="self-center text-[13px] text-text-dim">+{b.keldiSoni - MAX_ODAM}</span>}</div>}
        {muammo > 0 && <Blok nom={t('Kim va nima yetishmaydi')}><ul className="m-0 flex list-none flex-col gap-2 p-0">{b.muammoli.slice(0, 8).map((x) => (
          <li key={x.kadrId}><Link to={yol(x.bolim, [x.obyektId], `&kadr=${x.kadrId}`)} className="flex min-h-14 items-center gap-3 rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2"><span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold text-text">{x.ism}</span><span className="block text-[13px] text-text-dim">{x.sabablar[0]}{x.sabablar.length > 1 && ` ${t('va yana {n} ta', { n: x.sabablar.length - 1 })}`}</span></span><ChevronRight size={18} className="text-text-mute" aria-hidden="true" /></Link></li>))}</ul>
          {muammo > 8 && <Link to={yol('bugun')} className="fz-btn self-start">{t('Hammasi: {n} kishi', { n: muammo })}</Link>}</Blok>}
        {vazifa.length > 0 && <Blok nom={t('Sizdan kutilmoqda')}><ul className="m-0 flex list-none flex-col gap-2 p-0">{vazifa.map((x) => (
          <li key={x.matn}><Link to={x.yol} className={`flex min-h-14 items-center gap-3 rounded-[var(--radius-md)] px-3 text-[16px] font-semibold text-text ${x.ogir ? 'bg-[var(--danger-soft)]' : 'bg-[var(--warn-soft)]'}`}><span className="flex-1">{x.matn}</span><span className="num text-[18px]">{x.n}</span><ChevronRight size={18} aria-hidden="true" /></Link></li>))}</ul></Blok>}
        <div className="grid grid-cols-2 gap-2">
          <Havola yol="/admin/hr?tab=mehnat&bolim=instruktaj" nom={t('Instruktaj o‘tkazish')} /><Havola yol="/admin/hr?tab=mehnat&bolim=naryad&yangi=1" nom={t('Naryad-ruxsat ochish')} />
          <Havola yol="/admin/hr?tab=mehnat&bolim=siz" nom={t('Himoya vositasi berish')} /><Havola yol="/admin/hr?tab=mehnat&bolim=hodisa&yangi=1" nom={t('Hodisa yozish')} /><Havola yol="/admin/darvoza" nom={t('Darvoza xabarlari')} />
        </div>
      </>}
    </div>
  );
}
const Havola = ({ yol, nom }: { yol: string; nom: string }) => <Link to={yol} className="flex min-h-14 items-center justify-center rounded-[var(--radius-md)] border border-border bg-surface px-3 text-center text-[15px] font-semibold text-text">{nom}</Link>;
