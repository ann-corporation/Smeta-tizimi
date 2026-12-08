/**
 * Qobiq bo'limlari (marshrut sahifalari): Suhbatlar (uy), Obyektlar, Tarmoq, Asboblar va asbob oynasi (/q/a/*).
 * Hamma narsa mavjud komponent/API ustida: Suhbatlar — suhbat/SuhbatlarSahifa, Obyektlar — useT2ObyektlarRoyxati,
 * Tarmoq va Asboblar — sahifa reestri; sahifalar o'ng oynada (iframe) ochiladi.
 */
import { Suspense, lazy, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { useT2ObyektlarRoyxati } from '../api/t2-obyektlar-kesh';
import { SahifaYuklanmoqda } from '../umumiy/ui/SahifaYuklanmoqda';
import { t } from '../i18n/til';
import { AsbobOyna } from './AsbobOyna';
import { useNavKontekst } from './useNavKontekst';
import { QOBIQ_REESTR, QOBIQ_UY, asboblarPanjarasi, oynaManzili, sahifaKalitKorinadi, tarmoqSahifalari } from './reestr';

const SuhbatlarSahifa = lazy(() => import('../suhbat/SuhbatlarSahifa'));

export function QobiqUy() { return <Navigate to={QOBIQ_UY.yol} replace />; }

export function SuhbatBolim() {
  return <Suspense fallback={<SahifaYuklanmoqda />}><SuhbatlarSahifa qobiq /></Suspense>;
}

/** Ro'yxat ustuni + asosiy oyna (kompyuterda ikkalasi; telefonda oyna ochiq bo'lsa faqat u). */
function IkkiUstun({ royxat, oyna, oynaOchiq }: { royxat: ReactNode; oyna: ReactNode; oynaOchiq: boolean }) {
  return (
    <div className="flex h-full min-h-0">
      <aside className={`${oynaOchiq ? 'hidden md:flex' : 'flex'} w-full flex-col overflow-y-auto border-r border-border md:w-80 md:flex-shrink-0`}>{royxat}</aside>
      <section className={`${oynaOchiq ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}>{oyna}</section>
    </div>
  );
}

function Orqaga({ yol }: { yol: string }) {
  return <Link to={yol} aria-label={t('Orqaga')} className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-surface-2 md:hidden"><ArrowLeft size={18} aria-hidden="true" /></Link>;
}

const Bosh = ({ matn }: { matn: string }) => <div className="m-auto p-6 text-sm text-text-dim">{matn}</div>;

export function ObyektBolim() {
  const k = useKompaniya();
  const nk = useNavKontekst();
  const { id } = useParams();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const { obyektlar, yuklanmoqda, xato } = useT2ObyektlarRoyxati(kid);
  const umumiy = sahifaKalitKorinadi(QOBIQ_REESTR.obyektlarUmumiy, nk);
  const raqam = id && /^\d{1,12}$/.test(id) ? id : null;
  const faol = raqam ? obyektlar.find((o) => String(o.id) === raqam) : null;
  const royxat = (
    <div className="flex flex-col">
      <h1 className="border-b border-border p-3 text-base font-semibold">{t('Obyektlar')}</h1>
      {umumiy && (
        <Link to={umumiy.qobiqYol} data-testid="barcha-obyektlar"
          className="flex items-center gap-2 border-b border-border bg-surface-2/40 px-3 py-2 text-sm font-medium hover:bg-surface-2">
          <span aria-hidden="true">📊</span><span className="flex-1">{t('Barcha obyektlar')}</span><span className="text-[11px] text-text-dim">{t('Rahbar paneli')}</span>
        </Link>
      )}
      {kid == null && <p className="p-4 text-sm text-text-dim">{t('Avval yuqoridan ish joyini tanlang.')}</p>}
      {yuklanmoqda && <p className="p-4 text-sm text-text-dim">{t('Yuklanmoqda…')}</p>}
      {xato && <p role="alert" className="p-4 text-sm text-danger">{t(xato)}</p>}
      {kid != null && !yuklanmoqda && !xato && obyektlar.length === 0 && <p className="p-4 text-sm text-text-dim">{t('Hali obyekt yo‘q. «+» tugmasidan oching.')}</p>}
      <ul>
        {obyektlar.map((o) => (
          <li key={o.id}>
            <Link to={`/q/obyektlar/${o.id}`} data-testid={`obyekt-${o.id}`}
              className={`flex items-center gap-3 px-3 py-2 text-sm hover:bg-surface-2 ${String(o.id) === raqam ? 'bg-accent-soft' : ''}`}>
              <span aria-hidden="true">🏗</span><span className="min-w-0 flex-1 truncate">{o.nom}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
  const oyna = raqam
    ? (<><div className="flex items-center gap-2 border-b border-border p-2 md:hidden"><Orqaga yol="/q/obyektlar" /><span className="truncate text-sm font-medium">{faol?.nom ?? ''}</span></div>
        <div className="min-h-0 flex-1"><AsbobOyna manzil={`/admin/holat/${raqam}`} sarlavha={faol?.nom} /></div></>)
    : <Bosh matn={t('Obyektni tanlang')} />;
  return <IkkiUstun royxat={royxat} oyna={oyna} oynaOchiq={!!raqam} />;
}

export function TarmoqBolim() {
  const nk = useNavKontekst();
  const { kalit } = useParams();
  const sahifalar = tarmoqSahifalari(nk);
  const faol = sahifalar.find((s) => s.kalit === kalit) ?? null;
  const royxat = (
    <div className="flex flex-col">
      <h1 className="border-b border-border p-3 text-base font-semibold">{t('Tarmoq')}</h1>
      {sahifalar.length === 0 && <p className="p-4 text-sm text-text-dim">{t('Hozircha tarmoq bo‘limlari mavjud emas.')}</p>}
      <ul>
        {sahifalar.map((s) => (
          <li key={s.kalit}>
            <Link to={`/q/tarmoq/${s.kalit}`} data-testid={`tarmoq-${s.kalit}`} className={`flex items-center gap-3 px-3 py-2 text-sm hover:bg-surface-2 ${s.kalit === faol?.kalit ? 'bg-accent-soft' : ''}`}>
              <span aria-hidden="true">🌐</span><span className="min-w-0 flex-1 truncate">{t(s.nom)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
  const oyna = faol
    ? (<><div className="flex items-center gap-2 border-b border-border p-2 md:hidden"><Orqaga yol="/q/tarmoq" /><span className="truncate text-sm font-medium">{t(faol.nom)}</span></div>
        <div className="min-h-0 flex-1"><AsbobOyna manzil={faol.yol} sarlavha={t(faol.nom)} /></div></>)
    : <Bosh matn={t('Bo‘limni tanlang')} />;
  return <IkkiUstun royxat={royxat} oyna={oyna} oynaOchiq={!!faol} />;
}

export function AsboblarBolim() {
  const nk = useNavKontekst();
  const guruhlar = asboblarPanjarasi(nk);
  return (
    <div className="h-full overflow-y-auto p-4" data-testid="asboblar-panjara">
      <h1 className="mb-3 text-base font-semibold">{t('Asboblar')}</h1>
      {guruhlar.length === 0 && <p className="text-sm text-text-dim">{t('Bu ish joyida ochiladigan asbob yo‘q.')}</p>}
      {guruhlar.map((g) => (
        <section key={g.guruh} className="mb-5">
          <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-dim">{t(g.guruh)}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {g.sahifalar.map((s) => (
              <Link key={s.kalit} to={s.qobiqYol} data-testid={`asbob-${s.kalit}`}
                className="flex min-h-[64px] items-center rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium hover:border-accent/40 hover:bg-surface-2">{t(s.nom)}</Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** /q/a/<yo'l> — har qanday mavjud /admin sahifasi (asbob, balans, profil, qidiruv natijasi) o'ng oynada. */
export function AsbobYoli() {
  const joy = useLocation();
  const navigate = useNavigate();
  const splat = joy.pathname.replace(/^\/q\/a\/?/, '');
  const manzil = oynaManzili(splat, joy.search);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border p-2">
        <button type="button" aria-label={t('Orqaga')} onClick={() => navigate('/q/asboblar')} className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-surface-2"><ArrowLeft size={18} aria-hidden="true" /></button>
        <span className="text-sm font-medium">{t('Asboblar')}</span>
      </div>
      <div className="min-h-0 flex-1"><AsbobOyna manzil={manzil} /></div>
    </div>
  );
}
