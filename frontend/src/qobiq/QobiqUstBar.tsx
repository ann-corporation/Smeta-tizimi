/**
 * Qobiq yuqori paneli: ish joyi tanlagichi (mavjud kontekst mantig'i; SINOV ish joylari yashirin), umumiy qidiruv (mavjud
 * Ctrl+K palitrasi), ikki hisob («Men» — shaxsiy ish joyi balansi, «Kompaniya» — tanlangan tashkilot balansi; ikkalasi ham
 * mavjud token_holat_v1 — yangi daftar yo'q), «+» tugmasi va profil.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Globe, Plus, Search } from 'lucide-react';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { turiPrefiksi } from '../umumiy/kontekst/IshJoyiAmallari';
import { tizimdanChiq } from '../umumiy/kontekst/chiqish';
import { tokenHolatOl } from '../api/t2-token';
import { initsiallar } from '../components/akkaunt/akkaunt-lib';
import { t, tilLocale } from '../i18n/til';
import { korinadiganIshJoylari, qobiqTanlovQoy, type QoshishKorinadi } from './reestr';

const BALANS_STALE_MS = 60_000;

function useBalans(kompaniyaId: number | null) {
  return useQuery({
    queryKey: ['qobiq-balans', kompaniyaId],
    enabled: kompaniyaId != null,
    staleTime: BALANS_STALE_MS,
    retry: 1,
    queryFn: async () => { const r = await tokenHolatOl(kompaniyaId as number); return r.ok ? r.natija.balans : null; },
  });
}

const son = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString(tilLocale()));

export function Balanslar() {
  const k = useKompaniya();
  const navigate = useNavigate();
  const shaxsiy = k.kompaniyalar.find((c) => c.turi === 'shaxsiy') ?? null;
  const tashkilot = k.joriy && k.joriy.turi !== 'shaxsiy' ? k.joriy : null;
  const men = useBalans(shaxsiy?.id ?? null);
  const komp = useBalans(tashkilot?.id ?? null);
  /* To'lovchini ajratib ko'rsatish (token siyosati §4.4): amal tanlangan ish joyi hisobidan yechiladi. */
  const menTolaydi = !!k.joriy && k.joriy.turi === 'shaxsiy';
  const kompTolaydi = !!tashkilot;
  const och = () => navigate('/q/a/tokenlar');
  const stil = (tolaydi: boolean) => `inline-flex h-8 items-center gap-1 rounded-md border border-border px-2 text-[12px] hover:bg-surface-2 ${tolaydi ? 'font-bold text-text' : 'text-text-dim'}`;
  return (
    <div className="flex items-center gap-1" data-testid="qobiq-balanslar">
      <button type="button" onClick={och} className={stil(menTolaydi)} title={t('Shaxsiy hisob (shaxsiy ish joyi balansi)')} data-testid="balans-men">
        <span aria-hidden="true">🪙</span> {t('Men')} <span className="tabular-nums">{son(men.data)}</span>
      </button>
      <button type="button" onClick={och} className={stil(kompTolaydi)} title={t('Kompaniya hisobi (tanlangan tashkilot balansi)')} data-testid="balans-kompaniya">
        <span aria-hidden="true">🏢</span> {t('Kompaniya')} <span className="tabular-nums">{son(tashkilot ? komp.data : null)}</span>
      </button>
    </div>
  );
}

export function IshJoyiTanlagich() {
  const k = useKompaniya();
  if (k.yuklanmoqda) return <span className="text-[12px] text-text-dim">{t('Kompaniya yuklanmoqda…')}</span>;
  const royxat = korinadiganIshJoylari(k.kompaniyalar, k.joriyId);
  const qiymat = k.globalRejim ? 'global' : (k.joriyId != null ? String(k.joriyId) : '');
  if (!royxat.length && !k.superadmin) return <span className="text-[12px] text-warn">{t('Hali ish joyingiz yo‘q')}</span>;
  return (
    <label className="inline-flex items-center gap-1.5">
      {k.globalRejim ? <Globe size={14} className="text-accent" aria-hidden="true" /> : null}
      <select
        aria-label={t('Ish joyi')}
        data-testid="qobiq-ish-joyi"
        value={qiymat}
        onChange={(e) => { const v = e.target.value; if (v === 'global') k.globalGa(); else if (v) k.tanla(Number(v)); }}
        className="max-w-[170px] cursor-pointer truncate rounded-md border border-border bg-surface-2 px-2 py-1 text-[12px] font-medium text-text outline-none focus:border-accent/50 md:max-w-[240px]"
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
        onClick={() => setOchiq((o) => !o)} className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent text-white hover:opacity-90">
        <Plus size={16} aria-hidden="true" />
      </button>
      {ochiq && (
        <ul role="menu" className="absolute right-0 z-30 mt-1 min-w-[160px] rounded-md border border-border bg-surface shadow-lg">
          {bandlar.map((b) => (
            <li key={b.kod} role="none">
              <button type="button" role="menuitem" data-testid={`qosh-${b.kod}`} className="w-full px-3 py-2 text-left text-[13px] hover:bg-surface-2"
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
  const bos = initsiallar(k.foydalanuvchi?.ism, k.foydalanuvchi?.email, k.foydalanuvchi?.login);
  const el = (yol: string, nom: string, id: string) => (
    <li role="none"><button type="button" role="menuitem" data-testid={id} className="w-full px-3 py-2 text-left text-[13px] hover:bg-surface-2"
      onClick={() => { setOchiq(false); navigate(yol); }}>{nom}</button></li>
  );
  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-label={t('Profil')} aria-haspopup="menu" aria-expanded={ochiq} data-testid="qobiq-profil"
        onClick={() => setOchiq((o) => !o)}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-accent/35 bg-accent-soft text-[12px] font-semibold text-accent-text">
        {bos}
      </button>
      {ochiq && (
        <ul role="menu" className="absolute right-0 z-30 mt-1 min-w-[200px] rounded-md border border-border bg-surface shadow-lg">
          {el('/q/a/akkaunt', t('Akkaunt sozlamalari'), 'profil-akkaunt')}
          {el('/q/a/kompaniya', t('Kompaniya sozlamalari'), 'profil-kompaniya')}
          <li role="none">
            <button type="button" role="menuitem" data-testid="qobiq-eski" className="w-full px-3 py-2 text-left text-[13px] hover:bg-surface-2"
              onClick={() => { qobiqTanlovQoy(uid, false); window.location.assign('/admin'); }}>{t('Eski ko‘rinish')}</button>
          </li>
          <li role="none">
            <button type="button" role="menuitem" className="w-full px-3 py-2 text-left text-[13px] text-danger hover:bg-surface-2"
              onClick={() => { void tizimdanChiq(); }}>{t('Tizimdan chiqish')}</button>
          </li>
        </ul>
      )}
    </div>
  );
}

export function QidiruvTugma() {
  return (
    <button type="button" data-testid="qobiq-qidiruv" onClick={() => window.dispatchEvent(new CustomEvent('palitra:och'))}
      aria-label={t('Sahifa yoki obyekt izlash...')}
      className="inline-flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-border bg-surface-2/50 px-2 text-left text-[12px] text-text-dim hover:text-text md:max-w-md">
      <Search size={14} aria-hidden="true" /><span className="truncate">{t('Qidiruv')}</span>
    </button>
  );
}
