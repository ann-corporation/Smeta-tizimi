/**
 * Qobiq yuqori paneli: ish joyi tanlagichi (mavjud kontekst mantig'i; SINOV ish joylari yashirin), umumiy qidiruv (mavjud
 * Ctrl+K palitrasi), ikki hisob («Men» — shaxsiy ish joyi balansi, «Kompaniya» — tanlangan tashkilot balansi; ikkalasi ham
 * mavjud token_holat_v1 — yangi daftar yo'q), «+» tugmasi va profil.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePushYangila } from '../push/usePush';
import { Globe, Plus, Search } from 'lucide-react';
import { useT2ObyektlarRoyxati } from '../api/t2-obyektlar-kesh';
import { sinovNomiMi } from '../umumiy/kontekst/sinovFiltr';
import type { NavKontekst } from '../lib/nav/navFiltr';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { turiPrefiksi } from '../umumiy/kontekst/IshJoyiAmallari';
import { tizimdanChiq } from '../umumiy/kontekst/chiqish';
import { tokenHolatOl } from '../api/t2-token';
import { balansTingla } from '../lib/token/balans-signal';
import { initsiallar } from '../components/akkaunt/akkaunt-lib';
import { t } from '../i18n/til';
import { balansMatni, balansSoni, shaxsiyIshJoyi } from './balans';
import { QOBIQ_REESTR, asboblarPanjarasi, korinadiganIshJoylari, qobiqTanlovQoy, type QoshishKorinadi } from './reestr';
import { qatlamKorinadi } from './sozlama/ruxsat';
import { useSozlamaKontekst } from './sozlama/useSozlamaKontekst';

const BALANS_STALE_MS = 60_000;

/* Oxirgi ma'lum qiymat: sahifa yuklanayotganda yoki so'rov xato bo'lganda balans «—» ga qaytmaydi (egasi 08.12). */
const OXIRGI_BALANS = new Map<number, number | null>();
function useBalans(kompaniyaId: number | null) {
  return useQuery({
    queryKey: ['qobiq-balans', kompaniyaId],
    enabled: kompaniyaId != null,
    staleTime: BALANS_STALE_MS,
    retry: 1,
    initialData: () => (kompaniyaId != null && OXIRGI_BALANS.has(kompaniyaId) ? OXIRGI_BALANS.get(kompaniyaId) ?? null : undefined),
    initialDataUpdatedAt: 0,
    placeholderData: (eski) => eski,
    queryFn: async () => {
      const r = await tokenHolatOl(kompaniyaId as number);
      if (!r.ok) throw new Error('balans');
      const v = balansSoni(r.natija.balans);
      OXIRGI_BALANS.set(kompaniyaId as number, v);
      return v;
    },
  });
}

/** Sarf/to'ldirish/o'qish xabari (shu oyna yoki ichidagi asbob oynasi): qiymat ma'lum — to'g'ridan-to'g'ri qo'yiladi,
 *  noma'lum — bitta yengil qayta o'qish. Davriy so'rov yo'q. */
function useBalansXabari() {
  const qc = useQueryClient();
  useEffect(() => balansTingla((x) => {
    if (x.balans != null) {
      OXIRGI_BALANS.set(x.kompaniyaId, x.balans);
      if (qc.getQueryData(['qobiq-balans', x.kompaniyaId]) !== x.balans) qc.setQueryData(['qobiq-balans', x.kompaniyaId], x.balans);
    } else void qc.invalidateQueries({ queryKey: ['qobiq-balans', x.kompaniyaId] });
  }), [qc]);
}

export function Balanslar() {
  const qc = useQueryClient();
  /* F3 push: token harakati bo'lganda server alans signali beradi — balans qayta o'qiladi (staleTime polling emas). */
  usePushYangila('balans', () => { void qc.invalidateQueries({ queryKey: ['qobiq-balans'] }); });
  const k = useKompaniya();
  const navigate = useNavigate();
  useBalansXabari();
  const shaxsiy = shaxsiyIshJoyi(k.kompaniyalar);
  const tashkilot = k.joriy && k.joriy.turi !== 'shaxsiy' ? k.joriy : null;
  const men = useBalans(shaxsiy?.id ?? null);
  const komp = useBalans(tashkilot?.id ?? null);
  /* To'lovchini ajratib ko'rsatish (token siyosati §4.4): amal tanlangan ish joyi hisobidan yechiladi. */
  const menTolaydi = !!k.joriy && k.joriy.turi === 'shaxsiy';
  const kompTolaydi = !!tashkilot;
  const och = () => navigate('/q/a/tokenlar');
  /* Telefonda (< sm) yorliq yashiriladi — belgi + raqam doim ko'rinadi; panel torayganda balans siqilib yo'qolmaydi (shrink-0). */
  const stil = (tolaydi: boolean) => `inline-flex h-9 items-center gap-1 rounded-md border border-border px-1.5 text-[14px] hover:bg-surface-2 sm:gap-1.5 sm:px-2.5 ${tolaydi ? 'font-bold text-text' : 'text-text-dim'}`;
  return (
    <div className="flex flex-shrink-0 items-center gap-1" data-testid="qobiq-balanslar">
      <button type="button" onClick={och} className={stil(menTolaydi)} title={t('Shaxsiy hisob (shaxsiy ish joyi balansi)')} aria-label={`${t('Men')}: ${balansMatni(men.data)}`} data-testid="balans-men">
        <span aria-hidden="true">🪙</span> <span className="hidden sm:inline">{t('Men')}</span> <span className="tabular-nums">{balansMatni(men.data)}</span>
      </button>
      <button type="button" onClick={och} className={stil(kompTolaydi)} title={t('Kompaniya hisobi (tanlangan tashkilot balansi)')} aria-label={`${t('Kompaniya')}: ${balansMatni(tashkilot ? komp.data : null)}`} data-testid="balans-kompaniya">
        <span aria-hidden="true">🏢</span> <span className="hidden sm:inline">{t('Kompaniya')}</span> <span className="tabular-nums">{balansMatni(tashkilot ? komp.data : null)}</span>
      </button>
    </div>
  );
}

export function IshJoyiTanlagich() {
  const k = useKompaniya();
  if (k.yuklanmoqda) return <span aria-busy="true" data-testid="ish-joyi-skelet" className="inline-block h-9 w-40 animate-pulse rounded-md bg-surface-2" />;
  const royxat = korinadiganIshJoylari(k.kompaniyalar, k.joriyId);
  const qiymat = k.globalRejim ? 'global' : (k.joriyId != null ? String(k.joriyId) : '');
  if (!royxat.length && !k.superadmin) return <span className="text-[14px] text-warn">{t('Hali ish joyingiz yo‘q')}</span>;
  return (
    <label className="inline-flex items-center gap-1.5">
      {k.globalRejim ? <Globe size={14} className="text-accent" aria-hidden="true" /> : null}
      <select
        aria-label={t('Ish joyi')}
        data-testid="qobiq-ish-joyi"
        value={qiymat}
        onChange={(e) => { const v = e.target.value; if (v === 'global') k.globalGa(); else if (v) k.tanla(Number(v)); }}
        className="min-w-0 max-w-[170px] cursor-pointer truncate rounded-md border border-border bg-surface-2 px-2 py-1.5 text-[14px] font-medium text-text outline-none focus:border-accent/50 md:max-w-[240px]"
      >
        {qiymat === '' && <option value="" disabled>{t('— kompaniyani tanlang —')}</option>}
        {k.superadmin && <option value="global">{`🌐 ${t('Global rejim')}`}</option>}
        {royxat.map((c) => <option key={c.id} value={String(c.id)}>{turiPrefiksi(c.turi) + c.nom}</option>)}
      </select>
    </label>
  );
}

export function QoshTugma({ bandlar }: { bandlar: readonly QoshishKorinadi[] }) {
  const [ochiq, setOchiq] = useState(false);
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ochiq) return;
    const f = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOchiq(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOchiq(false); };
    document.addEventListener('mousedown', f); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', f); document.removeEventListener('keydown', esc); };
  }, [ochiq]);
  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-label={t('Yangi')} aria-haspopup="menu" aria-expanded={ochiq} data-testid="qobiq-qosh"
        onClick={() => setOchiq((o) => !o)} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-accent text-white hover:opacity-90">
        <Plus size={16} aria-hidden="true" />
      </button>
      {ochiq && (
        <ul role="menu" className="absolute right-0 z-30 mt-1 min-w-[160px] rounded-md border border-border bg-surface shadow-lg">
          {bandlar.map((b) => (
            <li key={b.kod} role="none">
              <button type="button" role="menuitem" data-testid={`qosh-${b.kod}`} className="w-full px-3 py-2.5 text-left text-[14px] hover:bg-surface-2"
                onClick={() => { setOchiq(false); navigate(b.qobiqYol); }}>{t(b.nom)}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ProfilTugma() {
  const k = useKompaniya();
  const navigate = useNavigate();
  const [ochiq, setOchiq] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const uid = k.foydalanuvchi?.id ?? null;
  useEffect(() => {
    if (!ochiq) return;
    const f = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOchiq(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOchiq(false); };
    document.addEventListener('mousedown', f); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', f); document.removeEventListener('keydown', esc); };
  }, [ochiq]);
  const sozlamaK = useSozlamaKontekst();
  const bos = initsiallar(k.foydalanuvchi?.ism, k.foydalanuvchi?.email, k.foydalanuvchi?.login);
  const el = (yol: string, nom: string, id: string) => (
    <li role="none"><button type="button" role="menuitem" data-testid={id} className="w-full px-3 py-2.5 text-left text-[14px] hover:bg-surface-2"
      onClick={() => { setOchiq(false); navigate(yol); }}>{nom}</button></li>
  );
  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-label={t('Profil')} aria-haspopup="menu" aria-expanded={ochiq} data-testid="qobiq-profil"
        onClick={() => setOchiq((o) => !o)}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-accent/35 bg-accent-soft text-[14px] font-semibold text-accent-text">
        {bos}
      </button>
      {ochiq && (
        <ul role="menu" className="absolute right-0 z-30 mt-1 min-w-[200px] rounded-md border border-border bg-surface shadow-lg">
          {/* Sozlama 3 qatlami (F4): Men / Kompaniya (faqat ruxsatlilar) / Pult (faqat superadmin) — eski sozlama sahifalari shu yerga xaritalangan. */}
          {QOBIQ_REESTR.sozlama.qatlamlar.filter((q) => q.platforma.includes('veb') && qatlamKorinadi(q, QOBIQ_REESTR.sozlama.bolimlar, sozlamaK)).map((q) => el(q.yol, q.belgi + ' ' + t(q.nom), 'profil-' + q.kod))}
          <li role="none">
            <button type="button" role="menuitem" data-testid="qobiq-eski" className="w-full px-3 py-2.5 text-left text-[14px] hover:bg-surface-2"
              onClick={() => { qobiqTanlovQoy(uid, false); window.location.assign('/admin'); }}>{t('Eski ko‘rinish')}</button>
          </li>
          <li role="none">
            <button type="button" role="menuitem" className="w-full px-3 py-2.5 text-left text-[14px] text-danger hover:bg-surface-2"
              onClick={() => { void tizimdanChiq(); }}>{t('Tizimdan chiqish')}</button>
          </li>
        </ul>
      )}
    </div>
  );
}

/* ---------- Yagona qidiruv ---------- */

/** Yuqori qidiruv matni: Bosh ro'yxati (obyektlar + suhbatlar) shu bilan filtrlanadi. */
type QidiruvQiymat = { q: string; setQ: (v: string) => void };
const QidiruvKontekst = createContext<QidiruvQiymat>({ q: '', setQ: () => undefined });
export const useQobiqQidiruv = () => useContext(QidiruvKontekst);
export function QidiruvProvider({ children }: { children: ReactNode }) {
  const [q, setQ] = useState('');
  const v = useMemo(() => ({ q, setQ }), [q]);
  return <QidiruvKontekst.Provider value={v}>{children}</QidiruvKontekst.Provider>;
}

export type QidiruvNatija = {
  obyektlar: { id: number; nom: string }[];
  asboblar: { kalit: string; nom: string; qobiqYol: string }[];
};
/** Sof: obyekt (SINOV yashirin) va asbob nomi bo'yicha guruhlangan natija. */
export function qidiruvNatijasi(q: string, obyektlar: readonly { id: number; nom: string }[], nk: NavKontekst, cheklov = 5): QidiruvNatija {
  const s = q.trim().toLocaleLowerCase();
  if (!s) return { obyektlar: [], asboblar: [] };
  return {
    obyektlar: obyektlar.filter((o) => !sinovNomiMi(o.nom) && o.nom.toLocaleLowerCase().includes(s)).slice(0, cheklov),
    asboblar: asboblarPanjarasi(nk).flatMap((g) => g.sahifalar).filter((a) => a.nom.toLocaleLowerCase().includes(s)).slice(0, cheklov),
  };
}

export function QobiqQidiruv({ nk }: { nk: NavKontekst }) {
  const { q, setQ } = useQobiqQidiruv();
  const k = useKompaniya();
  const navigate = useNavigate();
  const [fokus, setFokus] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const { obyektlar } = useT2ObyektlarRoyxati(kid);
  const natija = useMemo(() => qidiruvNatijasi(q, obyektlar, nk), [q, obyektlar, nk]);
  useEffect(() => {
    if (!fokus) return;
    const f = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setFokus(false); };
    document.addEventListener('mousedown', f);
    return () => document.removeEventListener('mousedown', f);
  }, [fokus]);
  const git = (yol: string) => { setFokus(false); navigate(yol); };
  const qatorStil = 'block w-full px-3 py-2.5 text-left text-[14px] hover:bg-surface-2';
  const sarlavha = 'px-3 pt-2 text-[12px] font-semibold uppercase tracking-wide text-text-dim';
  return (
    <div className="relative min-w-0 flex-1 md:max-w-lg" ref={ref}>
      <label className="flex h-9 items-center gap-2 rounded-md border border-border bg-surface-2/50 px-2.5 text-text-dim focus-within:border-accent/50">
        <Search size={16} aria-hidden="true" />
        <input data-testid="qobiq-qidiruv" type="search" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setFokus(true)}
          onKeyDown={(e) => { if (e.key === 'Escape') setFokus(false); }}
          aria-label={t('Obyekt, suhbat, asbob')} placeholder={t('Obyekt, suhbat, asbob')}
          className="w-full min-w-0 bg-transparent text-[14px] text-text outline-none placeholder:text-text-dim" />
      </label>
      {fokus && q.trim() && (
        <div data-testid="qobiq-qidiruv-natija" className="absolute left-0 right-0 z-30 mt-1 max-h-[70vh] overflow-y-auto rounded-md border border-border bg-surface pb-1 shadow-lg">
          {natija.obyektlar.length > 0 && <p className={sarlavha}>{t('Obyektlar')}</p>}
          {natija.obyektlar.map((o) => <button key={o.id} type="button" data-testid={`qidiruv-obyekt-${o.id}`} className={qatorStil} onClick={() => git(`/q/bosh?o=${o.id}`)}>🏗 {o.nom}</button>)}
          {natija.asboblar.length > 0 && <p className={sarlavha}>{t('Asboblar')}</p>}
          {natija.asboblar.map((a) => <button key={a.kalit} type="button" data-testid={`qidiruv-asbob-${a.kalit}`} className={qatorStil} onClick={() => git(a.qobiqYol)}>▦ {a.nom}</button>)}
          <button type="button" data-testid="qidiruv-hammasi" className={`${qatorStil} border-t border-border text-text-dim`}
            onClick={() => { setFokus(false); window.dispatchEvent(new CustomEvent('palitra:och')); }}>{t('Barcha sahifa va hujjatlardan izlash (Ctrl+K)')}</button>
        </div>
      )}
    </div>
  );
}
