/**
 * Sozlama 3 qatlami (F4): Men / Kompaniya / Pult. Qobiq ichida (rail + ikki ustun: bo'limlar ro'yxati | mazmun).
 * Mazmun — MAVJUD komponentlarning o'zi (qayta yozilmagan): akkaunt bo'limlari, kompaniya tab komponentlari, boshqaruv bo'limlari.
 * Bo'limlar reestri `qobiq-reestr.json` `sozlama`; ko'rinish qoidasi `./ruxsat` (kompaniya/pult — faqat ruxsatlilarga; server baribir tekshiradi).
 * Tokenlar yuqori panelda (Balanslar) HAR DOIM ko'rinib turadi.
 */
import { Suspense, lazy, useMemo } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { SahifaYuklanmoqda } from '../../umumiy/ui/SahifaYuklanmoqda';
import { SystemStatusBadge } from '../../components/system-control';
import { useSystemControl } from '../../api/t2-control';
import { t } from '../../i18n/til';
import { AsbobOyna } from '../AsbobOyna';
import { QOBIQ_REESTR, type SozlamaQatlamKod } from '../reestr';
import { bolimKorinadi } from './ruxsat';
import { useSozlamaKontekst } from './useSozlamaKontekst';
import { KorzinkaBolimi } from './KorzinkaBolimi';

const AkkauntBolimi = lazy(() => import('./AkkauntBolimi'));
const KompaniyaBolimi = lazy(() => import('../../admin/pages/KompaniyaPage').then((m) => ({ default: m.KompaniyaBolimi })));
const PultQatlamBolimi = lazy(() => import('../../admin/sahifalar/BoshqaruvPanel').then((m) => ({ default: m.PultQatlamBolimi })));
const DesktopNazorat = lazy(() => import('../../admin/system-control/DesktopNazorat').then((m) => ({ default: m.DesktopNazorat })));

/** Integratsiyalar: backend (t2_system_control_v1) haqiqiy holati; sozlanmagani «ulangan» deb ko'rsatilmaydi. Soxta amal tugmalari yo'q. */
function Integratsiyalar({ kompaniyaId }: { kompaniyaId: number }) {
  const q = useSystemControl(kompaniyaId);
  const royxat = q.data?.integrations ?? [];
  return (
    <section className="fz-card" data-testid="kompaniya-integratsiya" aria-label={t('Integratsiyalar')}>
      <div className="fz-card__head"><div><h3 className="fz-card__title">{t('Integratsiyalar')}</h3>
        <p className="fz-card__sub">{t('Ulanish holati serverdan keladi. Sozlanmagan integratsiya hech qachon «ulangan» deb ko‘rsatilmaydi.')}</p></div></div>
      {q.isLoading && <div className="skel m-4 h-16 rounded-lg" aria-label={t('Yuklanmoqda…')} />}
      {q.isError && <p role="alert" className="fz-note fz-note--danger m-4">{t('Integratsiyalar holatini o‘qib bo‘lmadi.')}</p>}
      {q.data && royxat.length === 0 && <p className="p-4 text-[13px] text-text-mute">{t('Hozircha ulangan integratsiya yo‘q.')}</p>}
      <ul className="divide-y divide-border">
        {royxat.map((x) => (
          <li key={x.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1"><div className="text-[14px] font-medium">{x.name}</div>
              <div className="text-[12px] text-text-dim">{x.lastCheck ? `${t('Oxirgi tekshiruv')}: ${x.lastCheck}` : t('Tekshiruv ma’lumoti yo‘q')}</div>
              {x.error && <div className="text-[12px] text-danger">{x.error}</div>}</div>
            <SystemStatusBadge status={x.configured ? x.status : 'not_configured'} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Mazmun({ qatlam, kod }: { qatlam: SozlamaQatlamKod; kod: string }) {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const direktor = !!k.superadmin || !!k.joriy?.is_director || k.joriy?.turi === 'shaxsiy';
  if (qatlam === 'men') {
    if (kod === 'korzinka') return <KorzinkaBolimi rejim="men" />;
    if (kod === 'token') return <div className="h-[70vh]"><AsbobOyna manzil="/admin/tokenlar" sarlavha={t('Shaxsiy token')} /></div>;
    return <AkkauntBolimi kod={kod} />;
  }
  if (qatlam === 'pult') return <PultQatlamBolimi bolim={kod as never} />;
  if (kid == null) return <KompaniyaKerak nima="Kompaniya sozlamalari" />;
  if (kod === 'korzinka') return <KorzinkaBolimi rejim="kompaniya" />;
  if (kod === 'integratsiya') return <Integratsiyalar kompaniyaId={kid} />;
  return (
    <>
      <KompaniyaBolimi bolim={kod as never} kompaniyaId={kid} kompaniyaNom={k.joriy?.nom ?? ''} isDirector={direktor} />
      {kod === 'azolar' && <div className="mt-3"><DesktopNazorat kompaniyaId={kid} /></div>}
    </>
  );
}

export default function SozlamaQatlam({ qatlam }: { qatlam: SozlamaQatlamKod }) {
  const params = useParams();
  const kontekst = useSozlamaKontekst();
  const q = QOBIQ_REESTR.sozlama.qatlamlar.find((x) => x.kod === qatlam)!;
  const bolimlar = useMemo(() => QOBIQ_REESTR.sozlama.bolimlar.filter((b) => b.qatlam === qatlam && bolimKorinadi(b, kontekst)), [qatlam, kontekst]);
  const tanlangan = params['*']?.split('/')[0] ?? '';
  if (bolimlar.length === 0) return <Navigate to="/q" replace />;
  const faol = bolimlar.find((b) => b.kod === tanlangan) ?? null;
  if (tanlangan && !faol) return <Navigate to={q.yol} replace />;
  const fb = (faol ?? bolimlar[0]);
  return (
    <div className="flex h-full min-h-0" data-testid={`sozlama-${qatlam}`}>
      <nav aria-label={t(q.nom)} data-testid="sozlama-royxat" className={`${faol ? 'hidden md:block' : 'block'} w-full flex-shrink-0 overflow-y-auto border-r border-border md:w-72`}>
        <h1 className="px-4 py-3 text-lg font-semibold">{t(q.nom)}</h1>
        <ul>
          {bolimlar.map((b) => (
            <li key={b.kod}>
              <Link to={`${q.yol}/${b.kod}`} data-testid={`sozlama-${qatlam}-${b.kod}`} aria-current={fb.kod === b.kod ? 'page' : undefined}
                className={`block border-b border-border px-4 py-3 hover:bg-surface-2 ${fb.kod === b.kod ? 'bg-accent-soft' : ''}`}>
                <span className="block text-[15px] font-medium">{t(b.nom)}</span>
                {b.izoh && <span className="block text-[13px] text-text-dim">{t(b.izoh)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <section className={`${faol ? 'block' : 'hidden md:block'} min-w-0 flex-1 overflow-y-auto p-4`} data-testid="sozlama-mazmun">
        <Link to={q.yol} aria-label={t('Orqaga')} className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2 md:hidden"><ArrowLeft size={18} aria-hidden="true" /></Link>
        <h2 className="mb-3 text-base font-semibold">{t(fb.nom)}</h2>
        <Suspense fallback={<SahifaYuklanmoqda />}><Mazmun qatlam={qatlam} kod={fb.kod} /></Suspense>
      </section>
    </div>
  );
}