import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, FolderKanban, FileSignature, ChevronRight, Search, Settings, Upload, Edit3, Archive, Share2 } from 'lucide-react';
import type { T2Obyekt } from '../../api/supabase';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { f2Yorliq } from '../../lib/f2-holat-yorliq';
import { useF2Rejim } from '../../lib/useF2Rejim';
import { makeSummarizer, contractObjects, projectObjects, unassignedObjects, type Aggregate, type Metric } from './hierarchy';
import { useCompanyLineage } from './useLineage';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { useTomonBoshqaradi } from '../../umumiy/kontekst/useTomonBoshqaradi';
import { useObjectFinancials } from './useObjectFinancials';
import { useVisibleObjects } from './useVisibleObjects';
import { useOstatkaPaketlari } from './useOstatkaPaketlari';
import { FINANCIAL_METRICS, type FinancialMetric, type FinancialTotals } from './financials';
import { PortfelSummaJuft } from '../../umumiy/ui/PortfelSummaJuft';
import { QiymatUchlik, SummaYorliq } from '../../umumiy/ui/QiymatUchlik';
import { useRahbarPanel } from '../../api/t2-rahbar-panel';
import { paketUchligi, type SummaPaket } from '../../lib/summa-paket';
import { paketlarJami } from '../../lib/summa-tafsilot';
import { haqiqiyObyektlar, namunami, namunasizIdlar } from '../../lib/namuna';
import { KatTaqsimot, ProgressQadam } from './ObyektProgress';
import type { StackQator } from './ObyektGrafik';
import { LoyihasizObyektlar } from './LoyihasizObyektlar';
import { raqamTozala } from '../../lib/raqam-belgi';
import { havolaBandlari, nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';

/* Grafik (recharts, ~100 KB gzip) faqat chiziladigan ma'lumot bo'lganda yuklanadi — obyekti yo'q yangi odamga umuman kelmaydi. */
const LoyihaStack = lazy(() => import('./ObyektGrafik').then((m) => ({ default: m.LoyihaStack })));
const financialLabels: Record<FinancialMetric, string> = { smeta: 'Smeta', fakt: 'Fakt', f2: 'Tasdiqlangan F2', ostatka: 'Ostatka' };
const technicalMetrics = ['razdel', 'ish', 'resurs', 'narxsiz', 'qator_soni'] as const;
const contractBasis = 'Shartnoma summalari — bog‘langan obyektlarning to‘liq ko‘rsatkichlari; aktlar shartnomalar bo‘yicha taqsimlanmagan. Umumiy obyekt har shartnoma qatorida ko‘rinadi, loyiha va kompaniya jamida bir marta hisoblanadi.';
const labels: Record<Metric, string> = { jami: 'Nakrutkasiz summa', qator_soni: 'Qatorlar', razdel: 'Bo‘limlar', ish: 'Ishlar', resurs: 'Resurslar', narxsiz: 'Narxsiz resurslar' };
/** Metrika rangi (meter va KPI belgilarida bir xil): fakt — lojuvard, F2 — firuza, ostatka — kulrang. */
const metricRang: Record<FinancialMetric, string> = { smeta: 'var(--text-dim)', fakt: 'var(--info)', f2: 'var(--accent)', ostatka: 'var(--surface-3)' };

/**
 * Bajarilish chizig'i: F2 (firuza) + fakt ortig'i (lojuvard) / smeta = 100%. Noma'lum (null) — «—», hech qachon 0%.
 * Ba'zi qiymatlar noma'lum bo'lsa (`unknown > 0`) foiz taxminiy: «≈» va tushuntirish.
 */
function Bajarilish({ f, katta = false }: { f: FinancialTotals; katta?: boolean }) {
  const { smeta, fakt, f2 } = f;
  if (smeta.present === 0 || !(smeta.known > 0) || fakt.present === 0) return <span className="text-[11.5px] text-text-mute" title={t('Bajarilish foizi smeta va fakt ma’lum bo‘lganda hisoblanadi')}>{t('Bajarilish')}: —</span>;
  const taxminiy = smeta.unknown > 0 || fakt.unknown > 0;
  const fk = Math.max(fakt.known, 0), f2k = f2.present > 0 ? Math.max(f2.known, 0) : 0;
  const f2u = Math.min(1, f2k / smeta.known), fu = Math.min(1, Math.max(fk, f2k) / smeta.known), pct = Math.round((Math.max(fk, f2k) / smeta.known) * 100);
  return <span className={`fz-meter ${katta ? 'fz-meter--lg' : ''} ${pct > 100 ? 'fz-meter--over' : ''}`} style={{ minWidth: 0 }} title={taxminiy ? t('Ba’zi qiymatlar noma’lum — foiz taxminiy') : t('F2 olingan (firuza) va bajarilgan fakt (lojuvard) — smeta = 100%')}>
    <span className="fz-meter__t"><i className="fz-meter__shu" style={{ width: `${f2u * 100}%` }} /><i className="fz-meter__fakt" style={{ width: `${Math.max(0, fu - f2u) * 100}%` }} /></span>
    <span className="fz-meter__f">{taxminiy ? '≈' : ''}{pct}%</span>
  </span>;
}
/** Obyekt holati so'zi (muhr): faqat ma'lum qiymatdan; noma'lum — ogohlantirish, 0 emas. */
function holatMuhri(f: FinancialTotals): { soz: string; ton: string } {
  const { smeta, fakt } = f;
  if (smeta.present === 0 || !(smeta.known > 0)) return { soz: 'Smeta noma’lum', ton: 'warn' };
  if (fakt.present === 0) return { soz: 'Fakt noma’lum', ton: 'warn' };
  const ulush = fakt.known / smeta.known;
  if (ulush > 1) return { soz: 'Smetadan oshgan', ton: 'danger' };
  if (ulush >= 0.995) return { soz: 'Yakunlangan', ton: 'ok' };
  if (fakt.known === 0) return { soz: 'Boshlanmagan', ton: '' };
  return { soz: 'Jarayonda', ton: 'info' };
}
function Value({ value, money = false }: { value: Aggregate; money?: boolean }) {
  return <span className="tabular-nums">{value.present === 0 && (money || value.total !== 0) ? t('Noma’lum') : money ? <FmtN val={value.known} kasr={0} /> : value.known.toLocaleString('ru-RU')}
    {value.unknown > 0 && <span className="mt-1 block text-[11px] font-normal text-text-mute">{t('narxsiz resurslar summaga kirmagan — Narxlar bo‘limida')}</span>}</span>;
}
export function ProjectNavigator({ companyId, objects, onOpen, onEdit, onArchive, onShare, onChanged }: {
  companyId: number; objects: T2Obyekt[]; onOpen: (o: T2Obyekt, contractId?: number) => void;
  onEdit: (o: T2Obyekt) => void; onArchive: (o: T2Obyekt) => void; onShare?: (o: T2Obyekt) => void;
  /** Loyihasiz obyekt loyihaga biriktirilgach (ro'yxatni qayta o'qish uchun). */
  onChanged?: () => void;
}) {
  const { data: line, isPending, error, refetch } = useCompanyLineage(companyId);
  const f2Rejim = useF2Rejim(companyId);
  const metricNom = (m: FinancialMetric) => (m === 'f2' ? f2Yorliq('nom', f2Rejim) : t(financialLabels[m]));
  /** Fakt va F2 uchligi — server paketi (rahbar paneli); panel o‘qilmasa ustamasiz yorlig‘i bilan eski ko‘rinish. */
  /** Og'ir paket (~14 s) sahifa ochilishida so'ralmaydi: foydalanuvchi tugmani bossa yoki keshda tayyor bo'lsa. */
  const [rpSorandi, setRpSorandi] = useState(false);
  /* Rahbar paneli financial.read so'raydi: PTO va prorabga tugma ko'rsatilmaydi va so'rov yuborilmaydi. */
  const pulOqiydi = useRuxsat('financial.read');
  const rp = useRahbarPanel(companyId, undefined, null, rpSorandi && pulOqiydi);
  const paketlar = useMemo(() => new Map((rp.data?.obyektlar ?? []).map(o => [o.obyekt_id, { fakt: o.fakt, f2: o.f2 }] as const)), [rp.data]);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { bog, menyu } = useKontekstMenyu();
  /* Har yozish amali o'z huquqi bilan (server siyosati bilan bir xil); huquqsiz rolga tugma ko'rsatilmaydi. */
  const smetaYozadi = useRuxsat('smeta.write');
  const obyektYozadi = useRuxsat('object.write');
  const arxivlaydi = useRuxsat('document.write');
  const tomonBoshqaradi = useTomonBoshqaradi();
  const ulashadi = !!onShare && tomonBoshqaradi;
  /* Loyiha ochilganda faqat shu loyiha obyektlari so'raladi (baza yuki); zanjir yuklanguncha hech narsa so'ralmaydi. */
  const rawProject = params.get('loyiha');
  /* Ildiz ko'rinishda (loyiha tanlanmagan) faqat ekranda ko'ringan loyiha qatorlarining obyektlari so'raladi; qolganlari
     ko'ringanda yuklanadi. Yuklanmagan qismning jami «qisman / noma'lum» — hech qachon 0 emas. */
  const rootView = rawProject === null;
  const { visible, track } = useVisibleObjects(rootView);
  const scope = !line ? [] : rootView ? visible : projectObjects(line, rawProject === 'biriktirilmagan' ? null : Number(rawProject));
  const financials = useObjectFinancials(companyId, objects, scope);
  /* Ostatka ham SMETA/FAKT/F2 bilan bir xil 3 darajada: server paketi (yagona nakrutka/podval/QQS yadrosi). O'qilmasa — ustamasiz yorlig'i. */
  const ostatkaPk = useOstatkaPaketlari(companyId, scope);
  const [query, setQuery] = useState('');
  const summarize = useMemo(() => makeSummarizer(objects), [objects]);
  const projectRaw = params.get('loyiha');
  const projectId = projectRaw === 'biriktirilmagan' ? null : projectRaw ? Number(projectRaw) : undefined;
  const contractRaw = params.get('shartnoma');
  const project = line?.loyihalar.find(p => p.id === projectId);
  const contract = line?.shartnomalar.find(s => s.id === Number(contractRaw) && s.loyiha_id === projectId);
  const q = query.trim().toLocaleLowerCase('ru');
  const matches = (text: string) => !q || text.toLocaleLowerCase('ru').includes(q);
  const go = (pid?: number | null, sid?: number | 'biriktirilmagan') => {
    const next = new URLSearchParams();
    if (pid !== undefined) next.set('loyiha', pid === null ? 'biriktirilmagan' : String(pid));
    if (sid != null) next.set('shartnoma', String(sid));
    setQuery(''); setParams(next);
  };
  /** `go` bilan bir xil manzil — yangi tab va havola nusxasi uchun. */
  const goYol = (pid: number | null, sid?: number | 'biriktirilmagan') => {
    const q2 = new URLSearchParams({ loyiha: pid === null ? 'biriktirilmagan' : String(pid) });
    if (sid != null) q2.set('shartnoma', String(sid));
    return `${pathname}?${q2}`;
  };
  if (isPending) return <div role="status" className="skel h-48 rounded-xl">{t('Loyiha zanjiri yuklanmoqda…')}</div>;
  if (error || !line) return <div role="alert" className="fz-note fz-note--danger items-center">{t('Loyiha zanjiri o‘qilmadi')}<button type="button" className="fz-btn fz-btn--sm ml-3" onClick={() => void refetch()}>{t('Qayta urinish')}</button></div>;
  if ((projectId !== undefined && projectId !== null && !project) || (contractRaw && contractRaw !== 'biriktirilmagan' && !contract)) {
    return <div role="alert" className="fz-note fz-note--warn items-center">{t('Tanlangan loyiha yoki shartnoma bu kompaniyada topilmadi.')}<button className="fz-btn fz-btn--sm ml-3" onClick={() => go()}>{t('Barcha loyihalar')}</button></div>;
  }
  const projectName = project?.nom ?? t('Loyihaga biriktirilmagan');
  const projectIds = projectId !== undefined ? projectObjects(line, projectId) : line.obyektlar.map(o => o.id);
  const scopeIds = contractRaw === 'biriktirilmagan' ? unassignedObjects(line, projectId ?? null) : contract ? contractObjects(line, contract.id) : projectIds;
  /* Namuna obyekt kartasi ko'rinadi, lekin hech bir jami va sanoqqa kirmaydi. */
  const jamIds = (x: number[]) => namunasizIdlar(x, objects);
  const ids = jamIds(scopeIds);
  const contracts = line.shartnomalar.filter(s => s.loyiha_id === projectId);
  const idSet = new Set(scopeIds);
  const objectList = objects.filter(o => idSet.has(o.id) && matches(o.nom));
  const amount = (objectIds: number[], metric: FinancialMetric, sid?: number, kartada = false) => {
    // Kartada (KPI) barcha 3 qiymat bir xil CHAP tekislanadi; jadval katagida o'ng (raqam ustuni).
    const tekis = kartada ? 'items-start text-left' : 'items-end text-right';
    const holat = financials.state(objectIds);
    /* NULL ≠ 0: yuklanmagan yoki o‘qilmagan summa hech qachon 0 bo‘lib chiqmaydi. */
    if (holat === 'loading') return <span className="text-text-mute" role="status" aria-busy="true" aria-label={t('Hisoblanmoqda…')}>{kartada ? t('Hisoblanmoqda…') : '…'}</span>;
    if (holat === 'partial') return <span className="text-text-mute" title={t('Qisman — hamma obyekt hali yuklanmagan (ko‘ringanda yuklanadi)')}>{t('Qisman / noma’lum')}</span>;
    if (holat === 'failed') return <span className="text-text-mute" title={t('Moliyaviy ko‘rsatkich o‘qilmadi — Qayta urinish tugmasini bosing')}>—</span>;
    const agg = financials.sum(objectIds)[metric];
    /* NULL ≠ 0: smeta summasi umuman noma'lum bo'lsa server uchligi (0 qaytarishi mumkin) so'ralmaydi. */
    if (metric === 'smeta' && agg.present === 0) return <Value value={agg} money />;
    if (metric === 'smeta') return <>
      {/* Egasi 2026-10-27: QQS bilan (katta) + ustamali va ustamasiz (kichik) — yagona QiymatUchlik (PortfelSummaJuft). */}
      <PortfelSummaJuft className={kartada ? tekis : undefined} kompaniyaId={companyId} obyektlar={objectIds.map(obyektId => ({ obyektId, shartnomaId: sid ?? null }))} ustamasiz={agg.present === 0 ? null : agg.known} />
      {agg.unknown > 0 && <span className="mt-1 block text-[11px] font-normal text-text-mute">{t('narxsiz resurslar summaga kirmagan — Narxlar bo‘limida')}</span>}
    </>;
    if (metric === 'ostatka' && ostatkaPk.size > 0) {
      const pk: (SummaPaket | null)[] = objectIds.map(id => ostatkaPk.get(id)?.paket ?? null);
      const j = paketlarJami(pk);
      if (j.q.qqsBilan != null) return <QiymatUchlik q={j.q} kichik className={tekis} yorliq={t('Ostatka, QQS bilan')} nomalumSoni={j.nomalumSoni}
        qismlar={objectIds.map(id => ({ kalit: String(id), nom: objects.find(o => o.id === id)?.nom ?? ('#' + id), q: paketUchligi(ostatkaPk.get(id)?.paket ?? null) }))} />;
    }
    if ((metric === 'fakt' || metric === 'f2') && paketlar.size > 0) {
      const pk: (SummaPaket | null)[] = objectIds.map(id => paketlar.get(id)?.[metric] ?? null);
      const j = paketlarJami(pk);
      if (j.q.qqsBilan != null) return <QiymatUchlik q={j.q} kichik className={tekis} yorliq={metric === 'fakt' ? t('Fakt, QQS bilan') : t('F2, QQS bilan')} nomalumSoni={j.nomalumSoni}
        qismlar={objectIds.map(id => ({ kalit: String(id), nom: objects.find(o => o.id === id)?.nom ?? ('#' + id), q: paketUchligi(paketlar.get(id)?.[metric] ?? null) }))} />;
    }
    return <><Value value={agg} money /><SummaYorliq tur="ustamasiz" /></>;
  };
  const stackQatorlar: StackQator[] = projectId === undefined && !contractRaw
    ? line.loyihalar.map(p => ({ kalit: `p${p.id}`, nom: p.nom, fin: financials.sum(jamIds(projectObjects(line, p.id))) }))
    : projectId !== undefined && !contractRaw ? contracts.map(s => ({ kalit: `s${s.id}`, nom: `№ ${raqamTozala(s.raqam)} · ${s.nom ?? ''}`, fin: financials.sum(jamIds(contractObjects(line, s.id))) })) : [];
  const technicalDetails = (objectIds: number[], name: string) => {
    const counts = summarize(objectIds);
    const financial = financials.sum(objectIds);
    return <details className="text-[12px] text-text-dim" aria-label={`${t('Tarkib va tekshiruv')}: ${name}`}>
      <summary className="cursor-pointer">{t('Tarkib va tekshiruv')}</summary>
      <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1"><div><dt className="inline">{t('Obyektlar')}: </dt><dd className="inline">{new Set(objectIds).size}</dd></div>{technicalMetrics.map(key => <div key={key}><dt className="inline">{t(labels[key])}: </dt><dd className="inline"><Value value={counts[key]} /></dd></div>)}</dl>
      <p className="mt-2">{t('Asos: to‘g‘ri xarajatlar, nakrutka va QQSsiz. F2 — faqat tasdiqlangan aktlar.')}</p>
      <p>{t('Ostatka — smeta narxida baholangan musbat qolgan ish hajmi; qayd etilgan Fakt hisobga olinadi. Smeta − F2 emas.')}</p>
      <p className="mt-1">{t(contractBasis)}</p>
      {financial.legacy > 0 && <p className="mt-1 text-warn">{t('Eski F2 yozuvlari: manbada tasdiqlangan summa bo‘lmasa, eski summa ishlatilgan.')} {financial.legacy}</p>}
    </details>;
  };
  /* Qo'shimcha (subpudrat) shartnoma qatoridagi raqamlar — butun obyektniki; shartnomaning o'z summasi alohida yoziladi. */
  const qoshimchaIzoh = (s: { asosiy: boolean; summa_bez_nds: number | null }) => {
    if (s.asosiy) return null;
    return <span className="mt-0.5 block text-[12px] text-warn" data-testid="qoshimcha-izoh">
      {t('Qo‘shimcha shartnoma. O‘z summasi (QQS siz):')} {s.summa_bez_nds == null ? t('Noma’lum') : <FmtN val={s.summa_bez_nds} kasr={0} />}. {t('Smeta, fakt, F2 va ostatka — butun obyektniki, bu shartnomaniki emas.')}
    </span>;
  };
  const row = (key: string, name: string, groupIds: number[], action: () => void, icon: ReactNode, yol: string, subtitle?: string, sid?: number, izoh?: ReactNode) => {
    const objectIds = jamIds(groupIds);
    const namunaIzoh = objectIds.length < groupIds.length ? <span className="mt-0.5 block text-[12px] text-text-mute">{t('Namuna obyekt jamiga kirmaydi.')}</span> : null;
    const bandlar = () => [{ nom: t('Ochish'), belgi: <ChevronRight size={16} />, bos: action }, ...havolaBandlari(yol), nusxaBandi(t('Nomni nusxalash'), name)];
    return <tr key={key} ref={rootView ? track(key, objectIds) : undefined} {...bog(bandlar, { nom: name, yol })}>
      <th scope="row" className="min-w-[240px] p-3 text-left font-normal" style={{ position: 'static', background: 'transparent', textTransform: 'none', letterSpacing: 0, height: 'auto', borderBottom: '1px solid var(--border)' }}><button type="button" className="flex w-full items-start gap-3 text-left" onClick={action}>{icon}<span className="min-w-0 flex-1"><span className="block font-semibold text-text">{name}</span>{subtitle && <span className="mt-0.5 block text-[12px] text-text-dim">{subtitle}</span>}{izoh}{namunaIzoh}{objectIds.length > 0 && financials.state(objectIds) === 'ready' && <span className="mt-1.5 block max-w-[240px]"><Bajarilish f={financials.sum(objectIds)} /></span>}</span><ChevronRight size={17} className="ml-auto shrink-0 text-text-mute" /></button></th>
      {FINANCIAL_METRICS.map(metric => <td key={metric} className="p-3 text-right" title={sid != null ? t(contractBasis) : undefined}>{amount(objectIds,metric,sid)}</td>)}
    </tr>;
  };
  const scopeFin = financials.sum(ids);
  /* Egasi qoidasi: loyihasiz obyekt yashirilmaydi — har ko'rinishda alohida guruh va «Loyihaga biriktirish». */
  const loyihasizlar = haqiqiyObyektlar(objects).filter(o => o.loyiha_id == null && matches(o.nom));
  return <section className="space-y-4" aria-label={t('Loyiha va obyektlar navigatori')}>
    <LoyihasizObyektlar companyId={companyId} obyektlar={loyihasizlar} loyihalar={line.loyihalar} boshlangichLoyihaId={project?.id ?? null}
      onOpen={id => { const o = objects.find(x => x.id === id); if (o) onOpen(o); }} onChanged={onChanged} />
    <nav aria-label={t('Loyiha yo‘li')} className="flex flex-wrap items-center gap-2 text-[13px]">
      <button className="fz-btn fz-btn--sm" onClick={() => go()}>{t('Barcha loyihalar')}</button>
      {projectId !== undefined && <><ChevronRight size={14} className="text-text-mute" /><button className="fz-btn fz-btn--sm" onClick={() => go(projectId)}>{projectName}</button></>}
      {contractRaw && <><ChevronRight size={14} className="text-text-mute" /><span aria-current="page" className="font-semibold">{contract ? `№ ${raqamTozala(contract.raqam)} · ${contract.nom ?? ''}` : t('Shartnomaga biriktirilmagan')}</span></>}
    </nav>
    <p className="text-[12px] font-semibold text-text-dim" data-testid="kpi-qamrov">
      {contractRaw ? t('Shu tanlovdagi obyektlar jami ({n} obyekt)', { n: new Set(ids).size })
        : projectId !== undefined ? t('Loyiha jami ({n} obyekt)', { n: new Set(ids).size })
          : t('Barcha loyihalar jami ({n} obyekt)', { n: new Set(ids).size })}
      {ids.length < scopeIds.length && <span className="ml-1 font-normal">{t('Namuna obyekt jamiga kirmaydi.')}</span>}
    </p>
    {contract && qoshimchaIzoh(contract)}
    <div aria-label={t('Moliyaviy ko‘rsatkichlar')} className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4">
      {FINANCIAL_METRICS.map(metric => <div key={metric} className="fz-card" style={{ padding: 14 }}><div className="fz-kpi"><span className="fz-kpi__label"><i style={{ background: metricRang[metric], boxShadow: metric === 'ostatka' ? 'inset 0 0 0 1px var(--border-strong)' : undefined }} />{metricNom(metric)}</span><b className="fz-kpi__value min-w-0 [overflow-wrap:anywhere]">{amount(ids,metric,contract?.id,true)}</b></div></div>)}
    </div>
    {financials.state(ids) === 'ready' && ids.length > 0 && <div className="fz-panel">
      <div className="fz-panel__h"><span>{t('Umumiy bajarilish')}</span><span>{t('smeta = 100%')}</span></div>
      <Bajarilish f={scopeFin} katta />
      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11.5px] text-text-mute">
        <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--accent)' }} />{t('F2 olingan')}</span>
        <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--info)' }} />{t('fakt (F2 siz)')}</span>
      </div>
    </div>}
    {!financials.loading && !financials.failed && financials.state(ids) === 'ready' && stackQatorlar.length > 0 && <Suspense fallback={<div className="fz-panel" aria-busy="true" style={{ minHeight: Math.max(120, Math.min(12, stackQatorlar.length) * 34 + 36) + 70 }} />}><LoyihaStack qatorlar={stackQatorlar} /></Suspense>}
    <p className="text-[11px] text-text-dim">{t('Smeta, Fakt va F2: katta raqam — QQS bilan; ostida ustamali (QQS siz) va to‘g‘ri xarajat (▸ kesim va hisob — tarkibi). Ostatka ham shu uch darajada (smeta narxidagi musbat qolgan hajm, bir xil nakrutka/QQS yadrosi). Fakt/F2/Ostatka server paketi o‘qilmasa — ustamasiz yorlig‘i bilan ko‘rsatiladi.')}</p>
    {technicalDetails(ids, projectId === undefined ? t('Barcha loyihalar') : contract?.nom ?? projectName)}
    {financials.failed && <p role="status" className="fz-note fz-note--warn">{t('Moliyaviy ko‘rsatkichlar o‘qilmadi.')}<button type="button" className="fz-btn fz-btn--sm ml-2" onClick={financials.retry}>{t('Qayta urinish')}</button></p>}
    <div className="flex flex-wrap items-center gap-3">
      <h3 className="text-[16px] font-semibold" style={{ fontFamily: 'var(--font-display)' }}>{contractRaw ? t('Obyektlar') : projectId !== undefined ? t('Shartnomalar') : t('Loyihalar')}</h3>
      <label className="relative ml-auto w-full sm:w-80"><Search size={15} className="absolute left-2.5 top-[9px] text-text-mute" aria-hidden="true" /><input aria-label={t('Navigator qidiruvi')} className="h-8 w-full rounded-md border border-[var(--border-strong)] bg-bg pl-8 pr-3 text-[13px]" placeholder={t('Nom bo‘yicha qidirish')} value={query} onChange={e => setQuery(e.target.value)} /></label>
      <Link className="fz-btn fz-btn--sm" to="/admin/shartnoma-liniya"><Settings aria-hidden="true" />{t('Shartnomalarni boshqarish')}</Link>
    </div>
    {paketlar.size === 0 && <div className="fz-note flex flex-wrap items-center gap-3 text-[12px]">
      <span>{!pulOqiydi ? t('Fakt va F2 ustamasiz ko‘rsatilmoqda.') : rp.isFetching ? t('Fakt va F2 (QQS bilan) hisoblanmoqda…') : rp.isError ? t('Fakt va F2 (QQS bilan) hisoblanmadi — ustamasiz summa ko‘rsatilmoqda.') : t('Fakt va F2 ustamasiz ko‘rsatilmoqda. QQS bilan hisoblash og‘ir — kerak bo‘lsa yoqing.')}</span>
      {pulOqiydi && !rp.isFetching && <button type="button" className="fz-btn fz-btn--sm" onClick={() => { if (rpSorandi) void rp.refetch(); else setRpSorandi(true); }}>{rp.isError ? t('Qayta urinish') : t('QQS bilan hisoblash')}</button>}
    </div>}
    {!contractRaw ? <div className="fz-table-wrap"><table className="fz-table"><thead><tr><th>{projectId !== undefined ? t('Shartnoma') : t('Loyiha')}</th>{FINANCIAL_METRICS.map(metric => <th key={metric} className="fz-c-num">{metricNom(metric)}</th>)}</tr></thead><tbody>
      {projectId === undefined ? <>
        {line.loyihalar.filter(p => matches(p.nom) || line.obyektlar.some(o => o.loyiha_id === p.id && matches(o.nom))).map(p => row(`p${p.id}`,p.nom, projectObjects(line, p.id), () => { go(p.id); }, <FolderKanban size={20} className="shrink-0 text-accent" />, goYol(p.id), `${line.shartnomalar.filter(s => s.loyiha_id === p.id).length} ${t('shartnoma')}`))}
        {projectObjects(line,null).length > 0 && row('unassigned-project',t('Loyihasiz obyektlar'), projectObjects(line,null), () => { go(null,'biriktirilmagan'); }, <FolderKanban size={20} className="shrink-0 text-text-mute" />, goYol(null, 'biriktirilmagan'))}
      </> : <>
        {contracts.filter(s => matches(`${s.raqam} ${s.nom ?? ''}`) || line.obyektlar.some(o => s.obyektlar.includes(o.id) && matches(o.nom))).map(s => row(`s${s.id}`,`№ ${raqamTozala(s.raqam)} · ${s.nom ?? ''}`, contractObjects(line,s.id), () => { go(projectId,s.id); }, <FileSignature size={20} className="shrink-0 text-accent" />, goYol(projectId ?? null, s.id), s.tomonlar.map(p => `${p.rol}: ${p.nom}`).join(' · '),s.id,qoshimchaIzoh(s)))}
        {unassignedObjects(line,projectId ?? null).length > 0 && row('unassigned-contract',t('Shartnomaga biriktirilmagan'),unassignedObjects(line,projectId ?? null),() => { go(projectId,'biriktirilmagan'); },<Building2 size={20} className="shrink-0 text-text-mute" />, goYol(projectId ?? null, 'biriktirilmagan'))}
      </>}
    </tbody></table>{projectId !== undefined && !contracts.length && <p className="p-4 text-text-dim">{t('Bu loyihada shartnoma hali yo‘q.')}</p>}</div> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {objectList.map(o => { const fin = financials.sum([o.id]); const muhr = holatMuhri(fin);
        const q2 = new URLSearchParams();
        if (o.loyiha_id != null) q2.set('loyiha', String(o.loyiha_id));
        if (contract) q2.set('shartnoma', String(contract.id));
        const yol = `/admin/holat/${o.id}?${q2}`;
        /* Kartadagi tugmalarning aynan o‘zi. */
        const bandlar = () => [
          { nom: t('Smetani ochish'), belgi: <ChevronRight size={16} />, bos: () => onOpen(o, contract?.id) },
          ...havolaBandlari(yol),
          nusxaBandi(t('Nomni nusxalash'), o.nom),
          ...(smetaYozadi ? [{ nom: t('Smeta yuklash'), belgi: <Upload size={16} />, bos: () => navigate(`/admin/holat/${o.id}?panel=smeta`) }] : []),
          ...(obyektYozadi ? [{ nom: t('Obyektni tahrirlash'), belgi: <Edit3 size={16} />, bos: () => onEdit(o) }] : []),
          ...(ulashadi ? [{ nom: t('Ulashish'), belgi: <Share2 size={16} />, bos: () => onShare!(o) }] : []),
          ...(arxivlaydi ? [{ nom: t('Korzinkaga'), belgi: <Archive size={16} />, xavfli: true, bos: () => onArchive(o) }] : []),
        ];
        return <article key={o.id} {...bog(bandlar, { nom: o.nom })} className="fz-card flex min-w-0 flex-col gap-3 p-4 transition-colors hover:bg-surface-2" style={{ overflow: 'visible' }}>
        <div className="flex items-start gap-2">
          <Building2 size={19} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
          <button className="min-w-0 flex-1 break-words text-left text-[15px] font-semibold hover:underline" style={{ fontFamily: 'var(--font-display)' }} onClick={() => onOpen(o,contract?.id)}>{o.nom}</button>
          {namunami(o) && <span className="fz-stamp">{t('Namuna')}</span>}
          {financials.state([o.id]) === 'ready' && <span className={`fz-stamp ${muhr.ton ? `fz-stamp--${muhr.ton}` : ''}`}>{t(muhr.soz)}</span>}
        </div>
        {financials.state([o.id]) === 'ready' && <ProgressQadam fin={fin} />}
        <KatTaqsimot obyekt={o} />
        <div className="grid grid-cols-1 gap-x-3 gap-y-3 min-[480px]:grid-cols-2">{FINANCIAL_METRICS.map(metric => <div key={metric} className="fz-kpi"><span className="fz-kpi__label"><i style={{ background: metricRang[metric], boxShadow: metric === 'ostatka' ? 'inset 0 0 0 1px var(--border-strong)' : undefined }} />{metricNom(metric)}</span><b className="min-w-0 break-words text-[15px] font-semibold [overflow-wrap:anywhere]">{amount([o.id],metric,contract?.id,true)}</b></div>)}</div>
        {technicalDetails([o.id],o.nom)}
        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3"><button className="fz-btn fz-btn--primary flex-1" onClick={() => onOpen(o,contract?.id)}>{t('Smetani ochish')}</button>{smetaYozadi && <Link className="fz-btn" to={`/admin/holat/${o.id}?panel=smeta`}><Upload aria-hidden="true" />{t('Smeta yuklash')}</Link>}{obyektYozadi && <button className="fz-btn fz-btn--icon" aria-label={`${t('Obyektni tahrirlash')}: ${o.nom}`} title={t('Obyektni tahrirlash')} onClick={() => onEdit(o)}><Edit3 aria-hidden="true" /></button>}{ulashadi && <button className="fz-btn fz-btn--icon" aria-label={`${t('Ulashish')}: ${o.nom}`} title={t('Ulashish')} onClick={() => onShare!(o)}><Share2 aria-hidden="true" /></button>}{arxivlaydi && <button className="fz-btn" aria-label={`${t('Obyektni arxivlash')}: ${o.nom}`} title={t('Obyektni arxivlash')} onClick={() => onArchive(o)}><Archive aria-hidden="true" />{t('Korzinkaga')}</button>}</div>
      </article>; })}
      {!objectList.length && <p className="fz-note fz-note--info md:col-span-2 xl:col-span-3">{t('Bu tanlov bo‘yicha obyekt topilmadi.')}</p>}
    </div>}
    {menyu}
  </section>;
}
