/**
 * Sozlama 3 qatlami (F4): Men / Kompaniya / Pult — Variant A (Telegram sozlamalari): chapda GURUHLANGAN ro'yxat, o'ngda sarlavhali oyna.
 * Mazmun — MAVJUD komponentlarning o'zi (mantiq qayta yozilmagan), `.sz-pane` ichida A o'lchamlari bilan (sozlama-a.css).
 * Bo'limlar reestri `qobiq-reestr.json` `sozlama`; ko'rinish qoidasi `./ruxsat` (kompaniya/pult — faqat ruxsatlilarga; server baribir tekshiradi).
 * Shaxsiy ish joyi sozlamalari erkin; kompaniya/platforma — faqat ruxsatli rollarga. Tokenlar yuqori panelda har doim ko'rinadi.
 */
import { Suspense, lazy, useMemo } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { SahifaYuklanmoqda } from '../../umumiy/ui/SahifaYuklanmoqda';
import { t } from '../../i18n/til';
import { TilTugmalari } from '../TilTugmalari';
import { QOBIQ_REESTR, type SozlamaQatlamKod } from '../reestr';
import { bolimKorinadi } from './ruxsat';
import { guruhla, sozlamaIkon } from './guruhlar';
import { useSozlamaKontekst } from './useSozlamaKontekst';
import { KorzinkaBolimi } from './KorzinkaBolimi';
import './sozlama-a.css';

const AkkauntBolimi = lazy(() => import('./AkkauntBolimi'));
const TokenBolim = lazy(() => import('../../admin/sahifalar/Tokenlar'));
const KompaniyaOchish = lazy(() => import('../../admin/pages/KompaniyaPage').then((m) => ({ default: m.KompaniyaOchishBloki })));
const KompaniyaBolimi = lazy(() => import('../../admin/pages/KompaniyaPage').then((m) => ({ default: m.KompaniyaBolimi })));
const PultQatlamBolimi = lazy(() => import('../../admin/sahifalar/BoshqaruvPanel').then((m) => ({ default: m.PultQatlamBolimi })));
const PultQoshimcha = lazy(() => import('./PultQoshimcha'));
const DesktopNazorat = lazy(() => import('../../admin/system-control/DesktopNazorat').then((m) => ({ default: m.DesktopNazorat })));
const IntegratsiyaBolim = lazy(() => import('./IntegratsiyaBolim'));
const MaxfiylikBolim = lazy(() => import('../../suhbat/Maxfiylik').then((m) => ({ default: () => <m.MaxfiylikOynasi ichki /> })));
const XizmatlarBolim = lazy(() => import('../../admin/sahifalar/Mutaxassis'));

function Mazmun({ qatlam, kod }: { qatlam: SozlamaQatlamKod; kod: string }) {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const direktor = !!k.superadmin || !!k.joriy?.is_director || k.joriy?.turi === 'shaxsiy';
  if (qatlam === 'men') {
    if (kod === 'korzinka') return <KorzinkaBolimi rejim="men" />;
    if (kod === 'token') return <TokenBolim />;
    if (kod === 'maxfiylik') return <MaxfiylikBolim />;
    if (kod === 'xizmatlar') return <XizmatlarBolim />;
    if (kod === 'kompaniyalarim') return <div className="flex flex-col gap-4"><AkkauntBolimi kod={kod} /><KompaniyaOchish /></div>;
    return <AkkauntBolimi kod={kod} />;
  }
  if (qatlam === 'pult') {
    return (
      <div className="flex flex-col gap-4">
        <PultQatlamBolimi bolim={kod as never} />
        <PultQoshimcha kod={kod} />
      </div>
    );
  }
  if (kid == null) return <KompaniyaKerak nima="Kompaniya sozlamalari" />;
  if (kod === 'korzinka') return <KorzinkaBolimi rejim="kompaniya" />;
  if (kod === 'integratsiya') return <IntegratsiyaBolim kompaniyaId={kid} />;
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
  const k = useKompaniya();
  const q = QOBIQ_REESTR.sozlama.qatlamlar.find((x) => x.kod === qatlam)!;
  const bolimlar = useMemo(() => QOBIQ_REESTR.sozlama.bolimlar.filter((b) => b.qatlam === qatlam && bolimKorinadi(b, kontekst)), [qatlam, kontekst]);
  const guruhlar = useMemo(() => guruhla(qatlam, bolimlar), [qatlam, bolimlar]);
  const tanlangan = params['*']?.split('/')[0] ?? '';
  if (bolimlar.length === 0) return <Navigate to="/q" replace />;
  const faol = bolimlar.find((b) => b.kod === tanlangan) ?? null;
  if (tanlangan && !faol) return <Navigate to={q.yol} replace />;
  const fb = (faol ?? bolimlar[0]);
  const Ikon = sozlamaIkon(qatlam, fb.kod);
  const kichik = qatlam === 'men' ? (k.foydalanuvchi?.ism || k.foydalanuvchi?.login || '') : qatlam === 'kompaniya' ? (k.joriy?.nom ?? '') : t('Faqat platforma egalari');
  return (
    <div className="sz" data-testid={`sozlama-${qatlam}`}>
      <nav aria-label={t(q.nom)} data-testid="sozlama-royxat" className={`sz-list ${faol ? 'sz-m-off' : ''}`}>
        <div className="sz-lhead"><h1>{t(q.nom)}</h1>{kichik && <p>{kichik}</p>}</div>
        <div className="sz-rows">
          {qatlam === 'men' && <div className="px-3 pb-2 md:hidden"><TilTugmalari id="men-til" /></div>}
          {guruhlar.map((g) => (
            <div key={g.nom} role="group" aria-label={t(g.nom)}>
              <h2 className="sz-grp">{t(g.nom)}</h2>
              {g.bolimlar.map((b) => {
                const BIkon = sozlamaIkon(qatlam, b.kod);
                return (
                  <Link key={b.kod} to={`${q.yol}/${b.kod}`} data-testid={`sozlama-${qatlam}-${b.kod}`} aria-current={fb.kod === b.kod ? 'page' : undefined} className="sz-row">
                    <span className="sz-ic" aria-hidden="true"><BIkon size={20} strokeWidth={1.8} /></span>
                    <span className="sz-mid"><span className="sz-t">{t(b.nom)}</span>{b.izoh && <span className="sz-sub">{t(b.izoh)}</span>}</span>
                    <ChevronRight size={16} className="sz-chev md:hidden" aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </nav>
      <section className={`sz-paneWrap ${faol ? '' : 'sz-m-off'}`} data-testid="sozlama-mazmun">
        <div className="sz-pbar">
          <Link to={q.yol} aria-label={t('Orqaga')} className="sz-back"><ArrowLeft size={18} aria-hidden="true" /></Link>
          <span className="sz-ic" aria-hidden="true"><Ikon size={20} strokeWidth={1.8} /></span>
          <div className="min-w-0 flex-1"><h2>{t(fb.nom)}</h2>{fb.izoh && <p>{t(fb.izoh)}</p>}</div>
        </div>
        <div className="sz-scroll"><div className="sz-wrap sz-pane">
          <Suspense fallback={<SahifaYuklanmoqda />}><Mazmun qatlam={qatlam} kod={fb.kod} /></Suspense>
        </div></div>
      </section>
    </div>
  );
}