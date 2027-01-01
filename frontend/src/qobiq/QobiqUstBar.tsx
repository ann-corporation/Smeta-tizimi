/**
 * Qobiq yuqori paneli: ish joyi tanlagichi (mavjud kontekst mantig'i; SINOV ish joylari yashirin), umumiy qidiruv (mavjud
 * Ctrl+K palitrasi), ikki hisob («Men» — shaxsiy ish joyi balansi, «Kompaniya» — tanlangan tashkilot balansi; ikkalasi ham
 * mavjud token_holat_v1 — yangi daftar yo'q), «+» tugmasi va profil.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePushYangila } from '../push/usePush';
import { Building2, Coins, Globe, Plus, Search } from 'lucide-react';
import { useT2ObyektlarRoyxati } from '../api/t2-obyektlar-kesh';
import { sinovNomiMi } from '../umumiy/kontekst/sinovFiltr';
import { useKorinadiganJoylar } from '../umumiy/kontekst/useSinovKorinish';
import type { NavKontekst } from '../lib/nav/navFiltr';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { turiPrefiksi } from '../umumiy/kontekst/IshJoyiAmallari';
import { tizimdanChiq } from '../umumiy/kontekst/chiqish';
import { tokenHolatSorovi } from '../lib/token/holat-sorov';
import { balansTingla } from '../lib/token/balans-signal';
import { initsiallar } from '../components/akkaunt/akkaunt-lib';
import { t } from '../i18n/til';
import { balansMatni, balansSoni, shaxsiyIshJoyi } from './balans';
import { bolimIkoni } from './ikonlar';
import { LimitHalqa } from './LimitHalqa';
import { sahifaQidiruv, type SahifaQidiruv } from './sahifaJoyi';
import { noaniqSarala } from './noaniqQidiruv';
import { asbobKatalogi } from './asbobKatalog';
import { useTezYaratish } from './tezYaratish';
import { IshJoyiAmallari } from '../umumiy/kontekst/IshJoyiAmallari';
import { TILLAR, tilOl } from '../i18n/til';
import { TilTugmalari } from './TilTugmalari';
import { YORDAM_HODISA } from '../lib/hotkeys/useHotkeys';
import { tilAlmashtir, tilSoroviMi } from './tilTanlov';
import { KamchilikTugma } from '../umumiy/ui/AiTugmalar';
import { useNavKontekst } from './useNavKontekst';
import { qidiruvdaBor } from '../i18n/lotin-kirill';
import { QOBIQ_REESTR, asboblarPanjarasi, qobiqYoliga, type QoshishKorinadi } from './reestr';
import { useKorinadiganObyektlar } from './korinadiganObyektlar';
import { useYozuvQidiruv } from '../umumiy/ui/yozuvQidiruv';
import { qatlamKorinadi } from './sozlama/ruxsat';
import { useSozlamaKontekst } from './sozlama/useSozlamaKontekst';

const BALANS_STALE_MS = 60_000;

/* Oxirgi ma'lum qiymat: sahifa yuklanayotganda yoki so'rov xato bo'lganda balans «—» ga qaytmaydi (egasi 08.12). */
const OXIRGI_BALANS = new Map<number, number | null>();
function useBalans(kompaniyaId: number | null) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['qobiq-balans', kompaniyaId],
    enabled: kompaniyaId != null,
    staleTime: BALANS_STALE_MS,
    retry: 1,
    initialData: () => (kompaniyaId != null && OXIRGI_BALANS.has(kompaniyaId) ? OXIRGI_BALANS.get(kompaniyaId) ?? null : undefined),
    initialDataUpdatedAt: 0,
    placeholderData: (eski) => eski,
    queryFn: async () => {
      /* Narx yorlig'i bilan bitta kesh (lib/token/holat-sorov): staleTime 0 — balans doim yangi o'qiladi, uchayotgan so'rovga qo'shiladi. */
      const h = await qc.fetchQuery({ ...tokenHolatSorovi(kompaniyaId as number), staleTime: 0, retry: false });
      const v = balansSoni(h.balans);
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
  /* Variant A: ikki hisob bitta chegarali blok (MEN / KOMPANIYA · TO'LAYDI), to'lovchi kamalak fonida. Telefonda (< sm) yorliq o'rniga belgi. */
  const stil = (tolaydi: boolean) => `flex min-h-10 min-w-0 flex-col justify-center px-2 text-left leading-tight hover:bg-surface-3 sm:px-3 ${tolaydi ? 'bg-accent-soft' : ''}`;
  const yorliq = (tolaydi: boolean) => `text-[11px] font-semibold uppercase tracking-wide ${tolaydi ? 'text-accent-text' : 'text-text-dim'}`;
  return (
    <div className="flex flex-shrink-0 items-center gap-1">
    <div className="flex flex-shrink-0 items-stretch overflow-hidden rounded-[10px] border border-border" data-testid="qobiq-balanslar">
      <button type="button" onClick={och} className={stil(menTolaydi)} title={t('Shaxsiy hisob (shaxsiy ish joyi balansi)')} aria-label={`${t('Men')}: ${balansMatni(men.data)}`} data-testid="balans-men">
        <span className={yorliq(menTolaydi)}><Coins size={14} aria-hidden="true" className="sm:hidden" /><span className="hidden sm:inline">{t('Men')}</span></span>
        <b className="text-[15px] tabular-nums">{balansMatni(men.data)}</b>
      </button>
      <button type="button" onClick={och} className={`${stil(kompTolaydi)} border-l border-border`} title={t('Kompaniya hisobi (tanlangan tashkilot balansi)')} aria-label={`${t('Kompaniya')}: ${balansMatni(tashkilot ? komp.data : null)}`} data-testid="balans-kompaniya">
        <span className={yorliq(kompTolaydi)}><Building2 size={14} aria-hidden="true" className="sm:hidden" /><span className="hidden sm:inline">{t('Kompaniya')}</span></span>
        <b className="text-[15px] tabular-nums">{balansMatni(tashkilot ? komp.data : null)}</b>
      </button>
    </div>
    <LimitHalqa kompaniyaId={k.joriy?.id ?? shaxsiy?.id ?? null} />
    </div>
  );
}
/** Tanlagich guruhlari: Mening (o'z shaxsiy joyi) / Tashkilotlar / Sinov / boshqalarning shaxsiy joylari (faqat superadmin tugmasi bilan). Bo'sh guruh tushib qoladi. */
export function ishJoyiGuruhlari<T extends { id: number; nom: string; turi?: string; azo?: boolean }>(royxat: readonly T[]): { nom: string; joylar: T[] }[] {
  const tur = (c: T) => sinovNomiMi(c.nom) ? 'Sinov' : c.turi !== 'shaxsiy' ? 'Tashkilotlar' : c.azo === false ? 'Boshqa shaxsiy' : 'Mening';
  /* Mening/Tashkilotlar — ro'yxatdagi birinchi uchrash tartibida (ro'yxat allaqachon shaxsiy birinchi saralangan); Sinov va boshqalarniki oxirida. */
  const asosiy = [...new Set(royxat.map(tur).filter((x) => x === 'Mening' || x === 'Tashkilotlar'))];
  return [...asosiy, 'Sinov', 'Boshqa shaxsiy'].map((nom) => ({ nom, joylar: royxat.filter((c) => tur(c) === nom) })).filter((g) => g.joylar.length > 0);
}

export function IshJoyiTanlagich() {
  const k = useKompaniya();
  /* Eski qobiq bilan bir xil filtr (sinovFiltr) va bir xil superadmin tugmasi. */
  const { joylar, yashirin, superadmin, hammasi, qoy } = useKorinadiganJoylar();
  if (k.yuklanmoqda) return <span aria-busy="true" data-testid="ish-joyi-skelet" className="inline-block h-10 w-40 animate-pulse rounded-[10px] bg-surface-2" />;
  const guruhlar = ishJoyiGuruhlari(joylar);
  const qiymat = k.globalRejim ? 'global' : (k.joriyId != null ? String(k.joriyId) : '');
  if (!joylar.length && !k.superadmin) return <span className="inline-flex items-center gap-1.5"><span className="text-[14px] text-warn">{t('Hali ish joyingiz yo‘q')}</span><IshJoyiAmallari /></span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <label className="inline-flex items-center gap-1.5">
        {k.globalRejim ? <Globe size={14} className="text-accent" aria-hidden="true" /> : null}
        <select
          aria-label={t('Ish joyi')}
          data-testid="qobiq-ish-joyi"
          value={qiymat}
          onChange={(e) => { const v = e.target.value; if (v === 'global') k.globalGa(); else if (v) k.tanla(Number(v)); }}
          className="h-10 min-w-0 max-w-[120px] cursor-pointer truncate sm:max-w-[170px] rounded-[10px] border border-transparent bg-transparent px-2 text-[13px] font-semibold text-text outline-none hover:bg-surface-3 focus:border-accent md:max-w-[240px]"
        >
          {qiymat === '' && <option value="" disabled>{t('— kompaniyani tanlang —')}</option>}
          {k.superadmin && <option value="global">{`🌐 ${t('Global rejim')}`}</option>}
          {guruhlar.map((g) => (
            <optgroup key={g.nom} label={t(g.nom)}>
              {g.joylar.map((c) => <option key={c.id} value={String(c.id)}>{turiPrefiksi(c.turi) + c.nom}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      {superadmin && (yashirin > 0 || hammasi) && (
        <button type="button" data-testid="qobiq-sinov" aria-pressed={hammasi} onClick={() => qoy(!hammasi)}
          title={t('Sinov va takroriy shaxsiy ish joylarini ko‘rsatish/yashirish')}
          className="h-8 flex-none whitespace-nowrap rounded-[8px] border border-border px-2 text-[12px] font-medium text-text-dim hover:bg-surface-3">
          {hammasi ? t('Sinovni yashir') : t('Sinov ({n})', { n: yashirin })}
        </button>
      )}
      {/* Yangi ish joyi ochish / havola orqali qo'shilish (eski paneldagi ＋). */}
      <IshJoyiAmallari />
    </span>
  );
}

export function QoshTugma({ bandlar }: { bandlar: readonly QoshishKorinadi[] }) {
  const [ochiq, setOchiq] = useState(false);
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const qoshimcha = useTezYaratish(useNavKontekst());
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
        onClick={() => setOchiq((o) => !o)} className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-full bg-accent text-on-accent shadow-[var(--shadow-raise)] transition hover:brightness-110 active:scale-95">
        <Plus size={20} aria-hidden="true" />
      </button>
      {ochiq && (
        <ul role="menu" className="absolute right-0 z-30 mt-1 min-w-[180px] overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-[var(--shadow-pop)]">
          {[...bandlar, ...qoshimcha].map((b) => (
            <li key={b.kod} role="none">
              <button type="button" role="menuitem" data-testid={`qosh-${b.kod}`} className="w-full px-3 py-2.5 text-left text-[14px] hover:bg-surface-3"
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
  const [tilOchiq, setTilOchiq] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ochiq) return;
    const f = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOchiq(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOchiq(false); };
    document.addEventListener('mousedown', f); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', f); document.removeEventListener('keydown', esc); };
  }, [ochiq]);
  const sozlamaK = useSozlamaKontekst();
  const bos = initsiallar(k.foydalanuvchi?.ism, k.foydalanuvchi?.email, k.foydalanuvchi?.login);
  const el = (yol: string, nom: string, id: string, kod: string) => {
    const Ikon = bolimIkoni(kod);
    return (
      <li role="none"><Link to={yol} role="menuitem" data-testid={id} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[14px] hover:bg-surface-3"
        onClick={() => setOchiq(false)}><Ikon size={16} aria-hidden="true" className="text-text-dim" />{nom}</Link></li>
    );
  };
  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-label={t('Profil')} aria-haspopup="menu" aria-expanded={ochiq} data-testid="qobiq-profil"
        onClick={() => setOchiq((o) => !o)}
        className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-full border-2 border-surface bg-accent-soft text-[13px] font-bold text-accent-text shadow-[0_0_0_1px_var(--border)] hover:shadow-[0_0_0_2px_var(--accent)]">
        {bos}
      </button>
      {ochiq && (
        <ul role="menu" className="absolute right-0 z-30 mt-1 min-w-[220px] overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-[var(--shadow-pop)]">
          <li role="none" className="border-b border-border">
            <button type="button" role="menuitem" data-testid="profil-til" aria-expanded={tilOchiq} className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-[14px] hover:bg-surface-3"
              onClick={() => setTilOchiq((o) => !o)}><span>{t('Til')}: <b>{TILLAR.find((x) => x.kod === tilOl())?.nom}</b></span><span aria-hidden="true">{tilOchiq ? '▾' : '▸'}</span></button>
            {tilOchiq && <div className="max-w-[260px] px-3 pb-2"><TilTugmalari id="menyu-til" /></div>}
          </li>
          {/* Sozlama 3 qatlami (F4): Men / Kompaniya (faqat ruxsatlilar) / Pult (faqat superadmin) — eski sozlama sahifalari shu yerga xaritalangan. */}
          {QOBIQ_REESTR.sozlama.qatlamlar.filter((q) => q.platforma.includes('veb') && qatlamKorinadi(q, QOBIQ_REESTR.sozlama.bolimlar, sozlamaK)).map((q) => el(q.yol, t(q.nom), 'profil-' + q.kod, q.kod))}
          <li role="none" className="border-t border-border">
            {([['korinish', 'Mavzu', '/q/men/korinish'], ['bildirish', 'Bildirishnomalar', '/q/men/bildirish'], ['seans', 'Seanslar va qurilmalar', '/q/men/seans']] as const).map(([kod, nom, yol]) => (
              <Link key={kod} to={yol} role="menuitem" data-testid={`profil-tez-${kod}`} onClick={() => setOchiq(false)} className="block px-3 py-2 text-[14px] hover:bg-surface-3">{t(nom)}</Link>
            ))}
            <button type="button" role="menuitem" data-testid="profil-yorliqlar" className="hidden w-full px-3 py-2 text-left text-[14px] hover:bg-surface-3 md:block"
              onClick={() => { setOchiq(false); window.dispatchEvent(new CustomEvent(YORDAM_HODISA)); }}>{t('Klaviatura yorliqlari')} (?)</button>
          </li>
          <li role="none" className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-2"><KamchilikTugma /></li>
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
  /* Boshqa sahifaga o'tilganda matn qolmaydi: aks holda u ro'yxatni yashirib, «topilmadi» ko'rsatib turadi. */
  const { pathname } = useLocation();
  useEffect(() => { setQ(''); }, [pathname]);
  const v = useMemo(() => ({ q, setQ }), [q]);
  return <QidiruvKontekst.Provider value={v}>{children}</QidiruvKontekst.Provider>;
}

export type QidiruvNatija = {
  obyektlar: { id: number; nom: string }[];
  asboblar: { kalit: string; nom: string; qobiqYol: string }[];
  /** Eski /admin sahifalari (sahifa-joyi.json): asbob panjarasida to'g'ridan-to'g'ri yo'q ichki bo'lim/sozlama/yashirin sahifalar. */
  sahifalar: SahifaQidiruv[];
  /** Aniq moslik yo'q — natijalar xatoli yozuvga yaqinlari. */
  taxminiy?: boolean;
};
/** Sof: obyekt (SINOV yashirin) va asbob nomi bo'yicha guruhlangan natija. */
export function qidiruvNatijasi(q: string, obyektlar: readonly { id: number; nom: string }[], nk: NavKontekst, cheklov = 5): QidiruvNatija {
  const s = q.trim().toLocaleLowerCase();
  if (!s) return { obyektlar: [], asboblar: [], sahifalar: [] };
  /* «Asboblar» sahifasidagi nomlar ham topilsin (masalan «Narx manbalari»). */
  const hamma = [...asboblarPanjarasi(nk).flatMap((g) => g.sahifalar), ...asbobKatalogi(nk).flatMap((g) => g.asboblar.flatMap((a) => (a.sahifa ? [{ ...a.sahifa, nom: a.nom }] : [])))];
  /* Bitta sahifa ikki nom bilan («Fakt» / «Fakt kiritish»): ikkalasi ham qidiriladi, natijada bir marta ko'rinadi. */
  const birMarta = <T extends { kalit: string }>(r: T[]) => r.filter((x, i) => r.findIndex((y) => y.kalit === x.kalit) === i);
  const asboblar = birMarta(hamma.filter((a) => a.nom.toLocaleLowerCase().includes(s))).slice(0, cheklov);
  const korsatilgan = new Set(asboblar.map((a) => a.qobiqYol));
  const ochiq = obyektlar.filter((o) => !sinovNomiMi(o.nom));
  const aniq = {
    obyektlar: ochiq.filter((o) => qidiruvdaBor(o.nom, s)).slice(0, cheklov),
    asboblar,
    sahifalar: sahifaQidiruv(q, nk, cheklov).filter((x) => !korsatilgan.has(x.qobiqYol)),
  };
  if (aniq.obyektlar.length || aniq.asboblar.length || aniq.sahifalar.length) return aniq;
  const yaqin = {
    obyektlar: noaniqSarala(s, ochiq, (o) => o.nom, cheklov),
    asboblar: birMarta(noaniqSarala(s, hamma, (a) => a.nom, cheklov * 2)).slice(0, cheklov),
    sahifalar: [],
  };
  return yaqin.obyektlar.length || yaqin.asboblar.length ? { ...yaqin, taxminiy: true } : aniq;
}

export function QobiqQidiruv({ nk }: { nk: NavKontekst }) {
  const { q, setQ } = useQobiqQidiruv();
  const k = useKompaniya();
  const navigate = useNavigate();
  const [fokus, setFokus] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  /* O'zimniki va menga ulashilganlar; ulashilganlar faqat qidiruv boshlanganda o'qiladi. */
  const korinadigan = useKorinadiganObyektlar(fokus && q.trim() ? kid : null);
  const { obyektlar: ozlar } = useT2ObyektlarRoyxati(kid);
  const obyektlar = korinadigan.obyektlar.length ? korinadigan.obyektlar : ozlar;
  const natija = useMemo(() => qidiruvNatijasi(q, obyektlar, nk), [q, obyektlar, nk]);
  const yozuv = useYozuvQidiruv(q, kid, fokus, ['shartnoma', 'akt', 'rfq', 'chizma']);
  useEffect(() => {
    if (!fokus) return;
    const f = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setFokus(false); };
    document.addEventListener('mousedown', f);
    return () => document.removeEventListener('mousedown', f);
  }, [fokus]);
  const maydon = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyK') { e.preventDefault(); maydon.current?.focus(); maydon.current?.select(); } };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
  const git = (yol: string) => { setFokus(false); setQ(''); navigate(yol); };
  const palitra = () => { setFokus(false); window.dispatchEvent(new CustomEvent('palitra:och', { detail: { q } })); };
  const birinchi = natija.obyektlar[0] ? `/q/bosh?o=${natija.obyektlar[0].id}` : natija.asboblar[0]?.qobiqYol ?? natija.sahifalar[0]?.qobiqYol ?? (yozuv.natija[0] ? qobiqYoliga(yozuv.natija[0].yol) : null);
  const tilSorovi = tilSoroviMi(q);
  const topilmadi = !tilSorovi && !birinchi && !yozuv.yuklanmoqda && !korinadigan.yuklanmoqda;
  const qatorStil = 'block w-full px-3 py-2.5 text-left text-[14px] hover:bg-surface-3';
  const sarlavha = 'px-3 pt-2 text-[12px] font-semibold uppercase tracking-wide text-text-dim';
  return (
    <div className="relative min-w-0 flex-1 md:max-w-lg md:mx-auto" ref={ref}>
      <label className="flex h-10 items-center gap-2 rounded-[10px] border border-transparent bg-surface-2 px-3 text-text-dim hover:border-border-strong focus-within:border-accent focus-within:bg-surface">
        <Search size={16} aria-hidden="true" />
        <input ref={maydon} data-testid="qobiq-qidiruv" type="search" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setFokus(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setFokus(false);
            else if (e.key === 'Enter' && q.trim()) { e.preventDefault(); if (tilSorovi) return; if (birinchi) git(birinchi); else palitra(); }
          }}
          aria-label={t('Obyekt, suhbat, asbob')} placeholder={t('Obyekt, suhbat, asbob')}
          className="w-full min-w-0 bg-transparent text-[13px] text-text outline-none placeholder:text-text-dim" />
      </label>
      {fokus && q.trim() && (
        <div data-testid="qobiq-qidiruv-natija" className="absolute left-0 right-0 z-30 mt-1 max-h-[70vh] overflow-y-auto rounded-xl border border-border bg-surface pb-1 shadow-[var(--shadow-pop)]">
          {natija.taxminiy && <p role="status" data-testid="qidiruv-taxminiy" className="px-3 pt-2 text-[13px] text-text-dim">{t('Aniq topilmadi. Balki shuni qidirgandirsiz:')}</p>}
          {topilmadi && <p role="status" data-testid="qidiruv-topilmadi" className="px-3 py-2.5 text-[14px] text-text-dim">{t('«{q}» topilmadi. Yozilishini tekshiring, nomning bir qismini yozing yoki pastdagi kengroq qidiruvni oching.', { q: q.trim() })}</p>}
          {tilSorovi && <><p className={sarlavha}>{t('Til')}</p><div className="px-3 py-2"><TilTugmalari id="qidiruv-til" /></div></>}
          {natija.obyektlar.length > 0 && <p className={sarlavha}>{t('Obyektlar')}</p>}
          {natija.obyektlar.map((o) => <button key={o.id} type="button" data-testid={`qidiruv-obyekt-${o.id}`} className={qatorStil} onClick={() => git(`/q/bosh?o=${o.id}`)}>🏗 {o.nom}</button>)}
          {natija.asboblar.length > 0 && <p className={sarlavha}>{t('Asboblar')}</p>}
          {natija.asboblar.map((a) => <button key={a.kalit} type="button" data-testid={`qidiruv-asbob-${a.kalit}`} className={qatorStil} onClick={() => git(a.qobiqYol)}>▦ {a.nom}</button>)}
          {natija.sahifalar.length > 0 && <p className={sarlavha}>{t('Sahifalar')}</p>}
          {natija.sahifalar.map((x) => <button key={x.kalit} type="button" data-testid={`qidiruv-sahifa-${x.kalit}`} className={qatorStil} onClick={() => git(x.qobiqYol)}>▤ {x.nom} <span className="text-text-dim">· {t(x.joyNomi)}</span></button>)}
          {yozuv.natija.length > 0 && <p className={sarlavha}>{t('Aktlar, so‘rovlar, chizmalar')}</p>}
          {yozuv.natija.map((y) => <button key={y.kalit} type="button" data-testid={`qidiruv-yozuv-${y.kalit}`} className={qatorStil} onClick={() => git(qobiqYoliga(y.yol))}>{y.nom} <span className="text-text-dim">· {y.izoh}</span></button>)}
          {yozuv.yuklanmoqda && <p role="status" data-testid="qidiruv-qidirilmoqda" className="px-3 py-2 text-[13px] text-text-dim">{t('Qidirilmoqda…')}</p>}
          <button type="button" data-testid="qidiruv-hammasi" className={`${qatorStil} border-t border-border text-text-dim`}
            onClick={palitra}>{t('Odam, hujjat, sozlama va sahifalardan izlash')}</button>
        </div>
      )}
    </div>
  );
}
