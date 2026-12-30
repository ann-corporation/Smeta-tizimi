/**
 * SMETACHINING ISH JOYI (/admin/bugun): qaysi smeta undan nima kutyapti — narxsiz qatorlar, asossiz qo'shimcha ish, chala versiya, topshiriq.
 * Hisob yangi emas: narxsiz soni va jami — t2_obyekt_jami (obyektlar ro'yxati keshi), qolgani — t2_smeta_navbat_v1 va studiya qoralamalari.
 * Har satr ishning o'ziga olib boradi. Manbalardan biri o'qilmasa o'sha qismi aytiladi, «hammasi joyida» deyilmaydi.
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ChevronRight, ClipboardList, FilePlus2, PencilRuler, Tags, Upload } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useT2ObyektlarRoyxati, obyektlarKeshdan, useIxtiyoriyQueryClient } from '../../api/t2-obyektlar-kesh';
import { t2NakrutkaOldindan } from '../../api/t2-nakrutka-paket';
import { smetaNavbatOl, studioQoralamalarOl, type NavbatJavob, type SmetaNavbat, type StudioQoralama } from '../../api/t2-smeta-navbat';
import type { T2Obyekt } from '../../api/supabase';
import { katKesimJamiBilan } from '../../lib/ustamali-summa';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { SummaJuft } from '../../umumiy/ui/SummaJuft';
import { t } from '../../i18n/til';
import { Blok, Katta } from '../darvoza/qismlar';

const QoshimchaZamena = lazy(() => import('../sahifalar/AdditionalReplacementNative'));
const KORSAT = 6;
const narxlashYoli = (id: number) => `/admin/smeta-narxlash?obyekt=${id}`;
const yuklashYoli = (id: number) => `/admin/holat/${id}?panel=smeta`;
const sana = (x: string) => { const d = new Date(x); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('ru-RU'); };
/** Obyekt jamining kategoriya kesimi; ro'yxatda yo'q kategoriya (kabel, metall) «noma'lum» qismda qoladi va shunday ko'rsatiladi. */
const kesim = (o: T2Obyekt) => katKesimJamiBilan([['ЧЕЛ', o.chel], ['МАШ', o.mash], ['МАТ', o.mat], ['ОБ', o.ob]] as const, (x) => x[0], (x) => x[1], o.jami);

export default function SmetachiBugun() {
  const k = useKompaniya(); const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const [sp, setSp] = useSearchParams(); const nav = useNavigate();
  const qc = useIxtiyoriyQueryClient();
  const { obyektlar, xato: obyektXato, yuklanmoqda } = useT2ObyektlarRoyxati(kid);
  const [navbat, setNavbat] = useState<NavbatJavob<SmetaNavbat> | null>(null);
  const [studio, setStudio] = useState<NavbatJavob<StudioQoralama[]> | null>(null);
  const [yangiObyekt, setYangiObyekt] = useState<T2Obyekt[] | null>(null);
  const [tanla, setTanla] = useState<'yuklash' | null>(null);
  const ol = useCallback(async () => {
    if (kid == null) return;
    const [n, s] = await Promise.all([smetaNavbatOl(kid), studioQoralamalarOl(kid)]);
    setNavbat(n); setStudio(s);
  }, [kid]);
  useEffect(() => { setNavbat(null); setStudio(null); setYangiObyekt(null); void ol(); }, [ol]);
  const qayta = useCallback(async () => {
    if (kid == null) return;
    setNavbat(null); setStudio(null);
    const [r] = await Promise.all([obyektlarKeshdan(qc, kid, true), ol()]);
    if (r.ok) setYangiObyekt((r.qatorlar ?? []) as T2Obyekt[]);
  }, [kid, ol, qc]);

  const royxat = yangiObyekt ?? obyektlar;
  const oXato = !!obyektXato && !yangiObyekt;
  const narxsizlar = useMemo(() => royxat.filter((o) => (o.qator_soni ?? 0) > 0 && (o.narxsiz ?? 0) > 0).sort((a, b) => (b.narxsiz ?? 0) - (a.narxsiz ?? 0) || a.id - b.id), [royxat]);
  const nomalum = royxat.filter((o) => (o.qator_soni ?? 0) > 0 && o.narxsiz == null).length;
  const smetasiz = royxat.filter((o) => o.qator_soni === 0);
  const korinadi = useMemo(() => narxsizlar.slice(0, KORSAT), [narxsizlar]);
  /* Ustama foizlari ko'rinadigan obyektlar uchun BITTA so'rovda (har satrga alohida emas). */
  const [ustamaTayyor, setUstamaTayyor] = useState(false);
  useEffect(() => { if (kid != null && korinadi.length) { t2NakrutkaOldindan(kid, korinadi.map((o) => ({ obyektId: o.id }))); setUstamaTayyor(true); } }, [kid, korinadi]);

  const amal = sp.get('amal') === 'qoshimcha'; const amalObyekt = Number(sp.get('obyekt'));
  if (amal) return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3 pb-24 pt-3" data-testid="smetachi-qoshimcha">
      <div className="flex items-center justify-between gap-2"><h1 className="m-0 text-[20px] font-bold text-text">{t('Qo‘shimcha ish yoki almashtirish')}</h1>
        <button type="button" className="fz-btn" onClick={() => { setSp({}); void qayta(); }}>{t('Orqaga')}</button></div>
      <Suspense fallback={<div className="skel h-40 rounded-[var(--radius-md)]" />}><QoshimchaZamena obyektId={Number.isSafeInteger(amalObyekt) && amalObyekt > 0 ? amalObyekt : undefined} /></Suspense>
    </div>
  );

  const n = navbat?.ok ? navbat.natija : null; const q = studio?.ok ? studio.natija : null;
  const kutilmoqda = navbat === null || studio === null || (yuklanmoqda && !yangiObyekt);
  const chala = (n?.versiya.soni ?? 0) + (n?.yuklash.soni ?? 0) + (q?.length ?? 0);
  const ishBor = narxsizlar.length > 0 || nomalum > 0 || smetasiz.length > 0 || chala > 0 || (n?.ozgarish.obyekt_soni ?? 0) > 0 || (n?.topshiriq.soni ?? 0) > 0;
  const xatolar = [oXato && t('Obyektlar ro‘yxati o‘qilmadi: narxsiz qatorlar soni noma‘lum'), navbat && !navbat.ok && (navbat.yoqilmagan ? t('Qo‘shimcha ish va versiyalar navbati serverda hali yoqilmagan.') : t('Qo‘shimcha ish, versiya va topshiriqlar o‘qilmadi')),
    studio && !studio.ok && t('Studiya qoralamalari o‘qilmadi')].filter((x): x is string => !!x);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3 pb-24 pt-3" data-testid="smetachi-bugun">
      <h1 className="m-0 text-[22px] font-bold text-text">{t('Bugungi smeta ishi')}</h1>
      <div className="grid grid-cols-1 gap-2 min-[340px]:grid-cols-2">
        <Yol to="/admin/smeta-studio" belgi={<PencilRuler size={20} aria-hidden="true" />} nom={t('Smeta studiyasi')} asosiy />
        <Katta onClick={() => (royxat.length === 1 ? nav(yuklashYoli(royxat[0].id)) : setTanla(tanla ? null : 'yuklash'))} disabled={!royxat.length} aria-expanded={tanla === 'yuklash'}><Upload size={20} aria-hidden="true" />{t('Smeta yuklash')}</Katta>
        <Yol to="/admin/narx-manbalari" belgi={<Tags size={20} aria-hidden="true" />} nom={t('Narxlar ro‘yxati')} />
        <Yol to="/admin/bugun?amal=qoshimcha" belgi={<FilePlus2 size={20} aria-hidden="true" />} nom={t('Qo‘shimcha ish')} />
      </div>
      {tanla === 'yuklash' && <label className="flex flex-col gap-1 text-[14px] text-text-dim">{t('Qaysi obyektga yuklaysiz?')}
        <select className="input h-12 w-full px-2 text-[16px]" value="" onChange={(e) => { if (e.target.value) nav(yuklashYoli(Number(e.target.value))); }}><option value="">{t('Obyektni tanlang')}</option><ObyektOptionlari obyektlar={royxat} yordamchi /></select></label>}

      {kutilmoqda && <div role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} className="flex flex-col gap-3"><div className="skel h-14 rounded-[var(--radius-md)]" /><div className="skel h-32 rounded-[var(--radius-md)]" /></div>}
      {xatolar.length > 0 && <div role="alert" className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[15px] text-text">{xatolar.map((x) => <span key={x}>{x}</span>)}<Katta onClick={() => void qayta()}>{t('Qayta urinish')}</Katta></div>}
      {!kutilmoqda && !xatolar.length && !ishBor && <div data-testid="smetachi-bosh" className="flex items-center gap-3 rounded-[var(--radius-md)] bg-[var(--ok-soft)] p-4 text-[17px] font-semibold text-text"><CheckCircle2 size={26} className="shrink-0 text-ok" aria-hidden="true" />
        {royxat.length ? t('Hamma smeta narxlangan, sizdan hozir hech narsa kutilmayapti') : t('Sizga ochiq obyekt yo‘q. Obyektni PTO yoki direktor ochadi.')}</div>}

      {!!n?.topshiriq.soni && <Blok nom={t('Sizga berilgan topshiriq: {n}', { n: n.topshiriq.soni })}><Royxat>{n.topshiriq.royxat.slice(0, KORSAT).map((x) => (
        <Satr key={x.id} to="/admin/topshiriqlar" ogir={x.kechikdi} belgi={<ClipboardList size={18} aria-hidden="true" />} nom={x.sarlavha}
          izoh={[x.obyekt_nom, x.muddat ? (x.kechikdi ? t('muddati o‘tgan: {s}', { s: sana(x.muddat) }) : t('muddat: {s}', { s: sana(x.muddat) })) : null].filter(Boolean).join(' · ')} />))}</Royxat></Blok>}

      {!oXato && (narxsizlar.length > 0 || nomalum > 0) && <Blok nom={t('Narxi yo‘q resurslar')}><Royxat>{korinadi.map((o) => (
        <Satr key={o.id} to={narxlashYoli(o.id)} nom={o.nom} izoh={t('{n} ta resursda narx yo‘q', { n: o.narxsiz ?? 0 })} ogir
          past={o.jami == null ? t('Jami hali noma‘lum') : <span className="flex flex-wrap items-baseline gap-x-2 text-[12px] text-text-dim">{t('Narxlangan qismi, QQSsiz')}:{ustamaTayyor && <SummaJuft obyektId={o.id} kompaniyaId={kid} ustamasiz={o.jami} katKesim={kesim(o)} rejim="ustamali" kichik />}</span>} />))}</Royxat>
        {narxsizlar.length > KORSAT && <Link to="/admin/obyektlar" className="fz-btn self-start">{t('Yana {n} ta obyekt', { n: narxsizlar.length - KORSAT })}</Link>}
        {nomalum > 0 && <p className="m-0 text-[13px] text-text-dim">{t('{n} ta obyektda narxsizlar soni hali hisoblanmagan', { n: nomalum })}</p>}</Blok>}

      {!!n?.ozgarish.obyekt_soni && <Blok nom={t('Qo‘shimcha ish va almashtirish')}><Royxat>{n.ozgarish.obyektlar.slice(0, KORSAT).map((x) => (
        <Satr key={x.obyekt_id} to={x.narxsiz > 0 ? narxlashYoli(x.obyekt_id) : `/admin/holat/${x.obyekt_id}`} ogir={x.narxsiz > 0} nom={x.obyekt_nom ?? `#${x.obyekt_id}`}
          izoh={[x.narxsiz > 0 && t('{n} ta ishda narx yo‘q', { n: x.narxsiz }), x.asossiz > 0 && t('{n} ta ishda asos yo‘q', { n: x.asossiz })].filter(Boolean).join(' · ')} />))}</Royxat>
        {n.ozgarish.obyekt_soni > KORSAT && <p className="m-0 text-[13px] text-text-dim">{t('Yana {n} ta obyekt', { n: n.ozgarish.obyekt_soni - KORSAT })}</p>}</Blok>}

      {(chala > 0 || smetasiz.length > 0) && <Blok nom={t('Tugallanmagan ish')}><Royxat>
        {n?.yuklash.royxat.slice(0, KORSAT).map((x) => <Satr key={`y${x.tur}${x.id}`} to={yuklashYoli(x.obyekt_id)} ogir nom={x.obyekt_nom ?? `#${x.obyekt_id}`} izoh={t('Smeta yuklash yakunlanmagan · {s}', { s: sana(x.yangilandi) })} />)}
        {n?.versiya.royxat.slice(0, KORSAT).map((x) => <Satr key={`v${x.id}`} to={`/admin/holat/${x.obyekt_id}?panel=versiya`} nom={`${x.obyekt_nom ?? `#${x.obyekt_id}`} · ${x.nom}`}
          izoh={x.holat === 'yuklanmoqda' ? t('Versiya oxirigacha yuklanmagan') : t('{n} ta qator mosligini tasdiqlang', { n: x.kutilmoqda })} />)}
        {q?.slice(0, 3).map((x) => <Satr key={x.draft_uid} to="/admin/smeta-studio" nom={x.nom || t('Nomsiz smeta')} izoh={[t('Studiya qoralamasi'), x.obyekt, sana(x.yangilandi)].filter(Boolean).join(' · ')} />)}
        {q && q.length > 3 && <Satr to="/admin/smeta-studio" nom={t('Yana {n} ta qoralama', { n: q.length - 3 })} izoh={t('Studiya qoralamasi')} />}
        {smetasiz.slice(0, KORSAT).map((o) => <Satr key={`s${o.id}`} to={yuklashYoli(o.id)} nom={o.nom} izoh={t('Smeta hali yuklanmagan')} />)}
        {smetasiz.length > KORSAT && <Satr to="/admin/obyektlar" nom={t('Yana {n} ta obyekt', { n: smetasiz.length - KORSAT })} izoh={t('Smeta hali yuklanmagan')} />}
      </Royxat></Blok>}
    </div>
  );
}

const Royxat = ({ children }: { children: ReactNode }) => <ul className="m-0 flex list-none flex-col gap-2 p-0">{children}</ul>;
function Satr({ to, nom, izoh, ogir, belgi, past }: { to: string; nom: string; izoh?: string; ogir?: boolean; belgi?: ReactNode; past?: ReactNode }) {
  /* Summa havoladan tashqarida: uning ichida «qayta urinish» tugmasi bo'lishi mumkin. */
  return <li className={`rounded-[var(--radius-md)] border ${ogir ? 'border-transparent bg-[var(--warn-soft)]' : 'border-border bg-surface'}`}>
    <Link to={to} className="flex min-h-14 items-center gap-3 px-3 py-2 text-text">{belgi}
      <span className="min-w-0 flex-1"><span className="block break-words text-[16px] font-semibold">{nom}</span>{izoh && <span className="block text-[13px] text-text-dim">{izoh}</span>}</span>
      <ChevronRight size={18} className="shrink-0 text-text-mute" aria-hidden="true" /></Link>
    {past && <div className="px-3 pb-2 text-[13px]">{past}</div>}</li>;
}
const Yol = ({ to, nom, belgi, asosiy }: { to: string; nom: string; belgi: ReactNode; asosiy?: boolean }) =>
  <Link to={to} className={`flex min-h-[56px] items-center justify-center gap-2 rounded-[var(--radius-md)] border px-3 text-center text-[16px] font-semibold ${asosiy ? 'border-transparent bg-accent text-[var(--on-accent)]' : 'border-border bg-surface text-text'}`}>{belgi}{nom}</Link>;
