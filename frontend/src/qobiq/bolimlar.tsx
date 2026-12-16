/**
 * Qobiq bo'limlari (PR-A, egasi 08.12): Bosh («mening ishim»: obyektlar + suhbatlar bitta ro'yxatda, Kutilmoqda, QURAI AI),
 * Asboblar (~10 plitka + oxirgi ishlatilganlar) va asbob oynasi (/q/a/*). Hamma narsa mavjud komponent/API ustida:
 * Bosh ro'yxati — suhbat/SuhbatlarSahifa (bosh rejimi) + useT2ObyektlarRoyxati + /api/kutilmoqda; sahifalar o'ng oynada (OynaXotira).
 */
import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BarChart3, Bot, Clock, Handshake, type LucideIcon } from 'lucide-react';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { useT2ObyektlarRoyxati } from '../api/t2-obyektlar-kesh';
import { SAHIFALAR } from '../lib/reestr/sahifa';
import { kartaHavolasi } from '../lib/kutilmoqda/kutilmoqda';
import { SahifaYuklanmoqda } from '../umumiy/ui/SahifaYuklanmoqda';
import { t } from '../i18n/til';
import { AsbobOyna } from './AsbobOyna';
import { useNavKontekst } from './useNavKontekst';
import { useKutilmoqda } from './useKutilmoqda';
import { useQobiqQidiruv } from './QobiqUstBar';
import { boshObyekti, kutilganObyektBoyicha, type BoshObyekt } from './bosh';
import {
  QOBIQ_REESTR, QOBIQ_UY, asboblarPanjarasi, obyektQoshilgan, obyektSahifasiMi, oxirgiObyektOl, oxirgiObyektYoz, oxirgiOl, oxirgiYoz,
  oynaManzili, pinAlmashtir, pinOl, qobiqYoliga, qoshishBandlari, sahifaKalitKorinadi, type Oxirgi,
} from './reestr';
import type { BoshProps as SuhbatBoshProps } from '../suhbat/SuhbatlarSahifa';

const SuhbatlarSahifa = lazy(() => import('../suhbat/SuhbatlarSahifa'));
const BotlarPanel = lazy(() => import('../admin/sahifalar/BotlarPanel').then((m) => ({ default: m.BotlarPanel })));

export function QobiqUy() { return <Navigate to={QOBIQ_UY.yol} replace />; }

/** Eski /q/suhbatlar, /q/obyektlar, /q/tarmoq yo'llari -> Bosh (xatcho'plar sinmasin). */
export function BoshgaYonalt() {
  const joy = useLocation();
  const m = /^\/q\/obyektlar\/(\d{1,12})/.exec(joy.pathname);
  return <Navigate to={m ? `/q/bosh?o=${m[1]}` : `/q/bosh${joy.search}`} replace />;
}

/** /q/suhbatlar (eski xatcho'p) -> Suhbat bo'limi (08 §1.6 #165: bo'lim ochilgach yo'naltirish o'chadi). */
export function SuhbatgaYonalt() {
  const joy = useLocation();
  return <Navigate to={"/q/suhbat" + joy.search} replace />;
}

const OYNA_PARAMLARI = ['o', 'tab', 'k', 'bar'] as const;

function Orqaga({ nom }: { nom: string }) {
  const [, setP] = useSearchParams();
  return (
    <button type="button" aria-label={t('Orqaga')} onClick={() => setP((p) => { const n = new URLSearchParams(p); for (const x of OYNA_PARAMLARI) n.delete(x); return n; })}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2 md:hidden"><ArrowLeft size={18} aria-hidden="true" /><span className="sr-only">{nom}</span></button>
  );
}

const QatorTugma = ({ id, belgi: Belgi, nom, son, onClick, faol }: { id: string; belgi: LucideIcon; nom: string; son?: number; onClick: () => void; faol?: boolean }) => (
  <button type="button" data-testid={id} onClick={onClick}
    className={`flex min-h-16 w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-[15px] font-medium hover:bg-surface-3 ${faol ? 'bg-accent-soft' : ''}`}>
    <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-accent-soft text-accent-text" aria-hidden="true"><Belgi size={20} strokeWidth={1.8} /></span>
    <span className="flex-1 truncate">{nom}</span>
    {son != null && son > 0 && <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-accent px-[7px] text-[12px] font-bold text-on-accent" data-testid={`${id}-son`}>{son}</span>}
  </button>
);

function BoshEkran() {
  const navigate = useNavigate();
  const [kod, setKod] = useState('');
  const tugma = 'w-full rounded-lg bg-accent px-4 py-3 text-base font-semibold text-white hover:opacity-90';
  return (
    <div className="flex flex-col gap-3 p-4" data-testid="bosh-bosh-ekran">
      <p className="text-[15px] text-text-dim">{t('Hali obyekt ham, suhbat ham yo‘q. Boshlash uchun tanlang.')}</p>
      <button type="button" className={tugma} onClick={() => navigate('/q/a/obyektlar?yangi=1')}>{t('Obyekt ochish')}</button>
      <button type="button" className={tugma} onClick={() => navigate('/q/bosh?yangi=1')}>{t('Odam yoki tashkilot topish')}</button>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = kod.trim(); if (v) navigate(`/q/bosh?havola=${encodeURIComponent(v)}`); }}>
        <input value={kod} onChange={(e) => setKod(e.target.value)} placeholder={t('Taklif havolam bor')} aria-label={t('Taklif havolam bor')}
          className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2.5 text-[15px]" />
        <button type="submit" className="rounded-lg border border-border px-4 text-[15px] font-medium hover:bg-surface-2">{t('Qo‘shilish')}</button>
      </form>
    </div>
  );
}

/* Obyekt sahifasi (F2): sarlavha + 4 tab (qobiq/obyekt). Alohida bo'lak — Bosh ro'yxati yengil qoladi. */
const ObyektSahifa = lazy(() => import('./obyekt/ObyektSahifa'));
function ObyektOyna({ obyekt, tab, nk }: { obyekt: BoshObyekt; tab: string | null; nk: ReturnType<typeof useNavKontekst> }) {
  return <Suspense fallback={<SahifaYuklanmoqda />}><ObyektSahifa obyekt={obyekt} tab={tab} nk={nk} /></Suspense>;
}

function BugunOyna({ oxirgi, qosh }: { oxirgi: Oxirgi[]; qosh: ReactNode }) {
  const navigate = useNavigate();
  const k = useKompaniya();
  const nk = useNavKontekst();
  const kut = useKutilmoqda(k.globalRejim ? null : (k.joriy?.id ?? null));
  const kartalar = (kut.data?.qatorlar ?? []).slice(0, 5);
  const tez = ['fakt', 'f2-tayyorlash'].flatMap((x) => { const s = sahifaKalitKorinadi(x, nk); return s ? [s] : []; });
  const h2 = 'mb-2 text-[13px] font-semibold uppercase tracking-wide text-text-dim';
  return (
    <div className="h-full overflow-y-auto p-5" data-testid="bugun-oyna">
      <h2 className="mb-4 text-xl font-semibold">{t('Bugun')}</h2>
      <section className="mb-6" data-testid="bugun-kutilmoqda">
        <h3 className={h2}>{t('Sizdan kutilmoqda')}{kut.data ? ` · ${kut.data.jami}` : ''}</h3>
        {kut.isPending && <div className="h-16 animate-pulse rounded-lg bg-surface-2" />}
        {kut.data && kartalar.length === 0 && <p className="text-[15px] text-text-dim">{t('Hozircha sizdan hech narsa kutilmayapti.')}</p>}
        <ul className="flex flex-col gap-2">
          {kartalar.map((c) => (
            <li key={`${c.manba_jadval}:${c.manba_id}`}>
              <button type="button" onClick={() => navigate(qobiqYoliga(kartaHavolasi(c)))} className="flex w-full items-center gap-3 rounded-lg border border-border bg-surface px-3 py-3 text-left text-[15px] hover:bg-surface-2">
                <span className="min-w-0 flex-1 truncate font-medium">{c.sarlavha}</span>
                {c.kimdan && <span className="truncate text-sm text-text-dim">{c.kimdan}</span>}
                <span className="rounded-md bg-accent px-2.5 py-1 text-sm text-white">{t('Ochish')}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="mb-6" data-testid="bugun-oxirgi">
        <h3 className={h2}>{t('Oxirgi ochilganlar')}</h3>
        {oxirgi.length === 0 && <p className="text-[15px] text-text-dim">{t('Hali hech narsa ochilmagan.')}</p>}
        <div className="flex flex-wrap gap-2">
          {oxirgi.slice(0, 5).map((x) => <Link key={`${x.tur}:${x.kalit}`} to={x.yol} className="rounded-lg border border-border bg-surface px-3 py-2.5 text-[15px] hover:bg-surface-2">{x.tur === 'obyekt' ? '🏗 ' : '▦ '}{x.nom}</Link>)}
        </div>
      </section>
      <section data-testid="bugun-tez">
        <h3 className={h2}>{t('Tez amallar')}</h3>
        <div className="flex flex-wrap gap-2">
          {tez.map((s) => <Link key={s.kalit} to={s.qobiqYol} className="rounded-lg bg-accent px-4 py-2.5 text-[15px] font-medium text-white hover:opacity-90">{s.nom}</Link>)}
          {qosh}
        </div>
      </section>
    </div>
  );
}

export function BoshBolim() {
  const k = useKompaniya();
  const nk = useNavKontekst();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { q } = useQobiqQidiruv();
  const uid = k.foydalanuvchi?.id ?? null;
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const { obyektlar } = useT2ObyektlarRoyxati(kid);
  const kut = useKutilmoqda(kid);
  const [pinlar, setPinlar] = useState<string[]>(() => pinOl(uid, kid));
  const [oxirgi, setOxirgi] = useState<Oxirgi[]>(() => oxirgiOl(uid, kid));
  useEffect(() => { setPinlar(pinOl(uid, kid)); setOxirgi(oxirgiOl(uid, kid)); }, [uid, kid]);

  const kutgan = useMemo(() => kutilganObyektBoyicha(kut.data?.qatorlar ?? []), [kut.data]);
  const boshObyektlar = useMemo(() => obyektlar.map((o) => boshObyekti(o, kutgan)), [obyektlar, kutgan]);

  const oRaw = params.get('o');
  const oId = oRaw && /^\d{1,12}$/.test(oRaw) ? Number(oRaw) : null;
  const faolObyekt = oId != null ? boshObyektlar.find((o) => o.id === oId) ?? null : null;
  const oynaTuri = faolObyekt ? 'o' : params.get('k') ? 'k' : params.get('bar') ? 'bar' : null;
  useEffect(() => {
    if (!faolObyekt) return;
    oxirgiObyektYoz(uid, kid, faolObyekt.id);
    setOxirgi(oxirgiYoz(uid, kid, { tur: 'obyekt', kalit: String(faolObyekt.id), nom: faolObyekt.nom, yol: `/q/bosh?o=${faolObyekt.id}` }));
  }, [faolObyekt?.id, faolObyekt?.nom, uid, kid]); // eslint-disable-line react-hooks/exhaustive-deps

  const umumiy = sahifaKalitKorinadi(QOBIQ_REESTR.obyektlarUmumiy, nk);
  const tepa = (
    <div data-testid="bosh-tepa" className="px-2 pt-1">
      <QatorTugma id="bosh-kutilmoqda" belgi={Clock} nom={t('Kutilmoqda')} son={kut.data?.jami} faol={oynaTuri === 'k'} onClick={() => navigate('/q/bosh?k=1')} />
      <QatorTugma id="bosh-ai" belgi={Bot} nom={t('QURAI AI')} onClick={() => window.dispatchEvent(new CustomEvent('ai:ochish', { detail: {} }))} />
      <QatorTugma id="bosh-tarmoq" belgi={Handshake} nom={t('Tarmoq va hamkorlar')} onClick={() => navigate('/q/tarmoq')} />
      {umumiy && <QatorTugma id="bosh-barcha-obyektlar" belgi={BarChart3} nom={t('Barcha obyektlar')} faol={oynaTuri === 'bar'} onClick={() => navigate('/q/bosh?bar=1')} />}
    </div>
  );
  const qosh = <>{qoshishBandlari(nk).map((x) => <Link key={x.kod} to={x.qobiqYol} data-testid={`tez-${x.kod}`} className="rounded-lg border border-border px-4 py-2.5 text-[15px] font-medium hover:bg-surface-2">{t(x.nom)}</Link>)}</>;

  let oyna: ReactNode;
  if (faolObyekt) oyna = <ObyektOyna obyekt={faolObyekt} tab={params.get('tab')} nk={nk} />;
  else if (oynaTuri === 'k') oyna = <PaneOyna manzil="/admin/kutilmoqda" sarlavha={t('Kutilmoqda')} />;
  else if (oynaTuri === 'bar' && umumiy) oyna = <PaneOyna manzil={umumiy.yol} sarlavha={t('Barcha obyektlar')} />;
  else oyna = <BugunOyna oxirgi={oxirgi} qosh={qosh} />;

  const bosh: SuhbatBoshProps = {
    qidiruv: q, obyektlar: boshObyektlar, pinlar,
    onPin: (kalit) => setPinlar(pinAlmashtir(uid, kid, kalit)),
    chiplar: QOBIQ_REESTR.boshChiplari, tepa, oyna, oynaOchiq: oynaTuri != null, faolObyekt: oId, bosEkran: <BoshEkran />,
    onObyekt: (id) => navigate(`/q/bosh?o=${id}`),
  };
  return <Suspense fallback={<SahifaYuklanmoqda />}><SuhbatlarSahifa qobiq bosh={bosh} /></Suspense>;
}

/** Suhbat bo'limi (v3): Bosh dagi suhbatlar qismi alohida bo'lim — mavjud SuhbatlarSahifa (qobiq rejimi, o'z qidiruvi va chiplari). Bosh o'zgarmaydi. */
export function SuhbatBolim() {
  return <Suspense fallback={<SahifaYuklanmoqda />}><SuhbatlarSahifa qobiq /></Suspense>;
}

/**
 * AI bo'limi (v3): QURAI AI (mavjud panel) + F6 xizmat botlari (BotlarPanel). Eski «AI ishchilar» sahifasi (AiAgentlar) o'z joyida —
 * bu yerdan mavjud ruxsat filtri bilan ochiladigan havola; yangi ruxsat qoidasi yo'q.
 */
export function AiBolim() {
  const k = useKompaniya();
  const nk = useNavKontekst();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const agentlar = sahifaKalitKorinadi('ai-agentlar', nk);
  return (
    <div className="h-full overflow-y-auto" data-testid="ai-bolim">
      <div className="mx-auto flex max-w-[920px] flex-col gap-3 p-4 md:p-6">
        <h1 className="text-[24px] font-bold leading-tight">{t('AI')}</h1>
        <QatorTugma id="ai-qurai" belgi={Bot} nom={t('QURAI AI')} onClick={() => window.dispatchEvent(new CustomEvent('ai:ochish', { detail: {} }))} />
        {kid != null && agentlar
          ? <Suspense fallback={<SahifaYuklanmoqda />}><BotlarPanel kid={kid} /></Suspense>
          : <p className="text-[15px] text-text-dim" data-testid="ai-botlar-yoq">{t('Botlar bu ish joyida yoki sizning rolingizda ochilmaydi.')}</p>}
        {agentlar && <Link to={agentlar.qobiqYol} data-testid="ai-agentlar-havola" className="self-start rounded-[10px] px-2 py-2 text-[13px] font-semibold text-accent-text hover:bg-accent-soft">{t('AI ishchilar (to‘liq sahifa)')}</Link>}
      </div>
    </div>
  );
}

function PaneOyna({ manzil, sarlavha }: { manzil: string; sarlavha: string }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2"><Orqaga nom={sarlavha} /><h2 className="text-base font-semibold">{sarlavha}</h2></div>
      <div className="min-h-0 flex-1"><AsbobOyna manzil={manzil} sarlavha={sarlavha} /></div>
    </div>
  );
}

export function AsboblarBolim() {
  const k = useKompaniya();
  const nk = useNavKontekst();
  const uid = k.foydalanuvchi?.id ?? null;
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const guruhlar = asboblarPanjarasi(nk);
  const oxirgi = useMemo(() => oxirgiOl(uid, kid).filter((x) => x.tur === 'asbob'), [uid, kid]);
  const yoz = (s: { kalit: string; nom: string; qobiqYol: string }) => oxirgiYoz(uid, kid, { tur: 'asbob', kalit: s.kalit, nom: s.nom, yol: s.qobiqYol });
  const plitka = 'flex min-h-[64px] items-center rounded-lg border border-border bg-surface px-4 py-3 text-[15px] font-medium hover:border-accent/40 hover:bg-surface-2';
  return (
    <div className="h-full overflow-y-auto p-4" data-testid="asboblar-panjara">
      <h1 className="mb-3 text-lg font-semibold">{t('Asboblar')}</h1>
      {guruhlar.length === 0 && <p className="text-[15px] text-text-dim">{t('Bu ish joyida ochiladigan asbob yo‘q.')}</p>}
      {oxirgi.length > 0 && (
        <section className="mb-5" data-testid="asboblar-oxirgi">
          <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-text-dim">{t('Oxirgi ishlatilganlar')}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {oxirgi.map((x) => <Link key={x.kalit} to={x.yol} data-testid={`oxirgi-${x.kalit}`} className={plitka}>{x.nom}</Link>)}
          </div>
        </section>
      )}
      {guruhlar.map((g) => (
        <details key={g.guruh} open className="mb-4">
          <summary className="mb-2 cursor-pointer text-[13px] font-semibold uppercase tracking-wide text-text-dim">{t(g.guruh)}</summary>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {g.sahifalar.map((s) => (
              <Link key={s.kalit} to={s.qobiqYol} onClick={() => yoz(s)} data-testid={`asbob-${s.kalit}`} className={plitka}>{t(s.nom)}</Link>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

/** /q/a/<yo'l> — har qanday mavjud /admin sahifasi (asbob, balans, profil, qidiruv natijasi) o'ng oynada; obyekt konteksti saqlanadi. */
export function AsbobYoli() {
  const k = useKompaniya();
  const joy = useLocation();
  const navigate = useNavigate();
  const uid = k.foydalanuvchi?.id ?? null;
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const { obyektlar } = useT2ObyektlarRoyxati(kid);
  const splat = joy.pathname.replace(/^\/q\/a\/?/, '');
  const asosiy = oynaManzili(splat, joy.search);
  const bogliq = !!asosiy && obyektSahifasiMi(asosiy);
  const urlObyekt = Number(new URLSearchParams(joy.search).get('obyekt')) || null;
  const tanlangan = urlObyekt ?? (bogliq ? oxirgiObyektOl(uid, kid) : null);
  const manzil = asosiy && bogliq ? obyektQoshilgan(asosiy, tanlangan) : asosiy;
  const sahifa = asosiy ? SAHIFALAR.find((s) => s.yol === asosiy.split('?')[0]) : null;
  useEffect(() => {
    if (sahifa) oxirgiYoz(uid, kid, { tur: 'asbob', kalit: sahifa.kalit, nom: QOBIQ_REESTR.asbobNomlari[sahifa.kalit] ?? sahifa.nom, yol: joy.pathname });
  }, [sahifa?.kalit]); // eslint-disable-line react-hooks/exhaustive-deps
  const tanla = (id: number) => {
    oxirgiObyektYoz(uid, kid, id);
    const q = new URLSearchParams(joy.search); q.set('obyekt', String(id));
    navigate(`${joy.pathname}?${q.toString()}`, { replace: true });
  };
  const korinadi = obyektlar.filter((o) => o.id === tanlangan || !/^\s*SINOV\b/i.test(o.nom));
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-2 py-2">
        <button type="button" aria-label={t('Orqaga')} onClick={() => navigate('/q/asboblar')} className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2"><ArrowLeft size={18} aria-hidden="true" /></button>
        <span className="text-[15px] font-medium">{t('Asboblar')}</span>
        {bogliq && (
          <label className="ml-auto flex min-w-0 items-center gap-2 text-[14px] text-text-dim">
            {t('Obyekt')}:
            <select data-testid="asbob-obyekt" value={tanlangan ?? ''} onChange={(e) => { if (e.target.value) tanla(Number(e.target.value)); }}
              className="max-w-[220px] truncate rounded-md border border-border bg-surface-2 px-2 py-1.5 text-[14px] text-text">
              {tanlangan == null && <option value="">{t('— obyektni tanlang —')}</option>}
              {korinadi.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="min-h-0 flex-1"><AsbobOyna manzil={manzil} sarlavha={sahifa ? (QOBIQ_REESTR.asbobNomlari[sahifa.kalit] ?? sahifa.nom) : undefined} /></div>
    </div>
  );
}
