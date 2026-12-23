/** Suhbatlar bo'limining mayda umumiy bo'laklari: avatar, kontekst menyu (kichik ekranda pastdan chiqadi), oddiy oyna. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Users, X } from 'lucide-react';
import { t } from '../i18n/til';

const RANGLAR = ['--color-t-bl', '--color-t-rs', '--color-t-mat', '--color-t-ob', '--color-info', '--color-accent'];
/** Odam yoki guruhning doimiy rangi (id bo'yicha): guruhda kim yozganini bir qarashda ajratish uchun. */
export const rangi = (id: string | number | null | undefined): string => {
  let n = 0; for (const c of String(id ?? '')) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return `color-mix(in srgb, var(${RANGLAR[n % RANGLAR.length]}) 72%, var(--color-text))`;
};
export function Avatar({ nom, guruh, id, kichik }: { nom: string; guruh?: boolean; id?: string | number | null; kichik?: boolean }) {
  const r = rangi(id ?? nom);
  const s: CSSProperties = { background: `color-mix(in srgb, ${r} 20%, var(--color-surface))`, color: r };
  const harf = nom.trim().split(/\s+/).slice(0, 2).map(x => [...x][0] ?? '').join('').toUpperCase() || '?';
  return <span aria-hidden="true" style={s} className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${kichik ? 'h-8 w-8 text-xs' : 'h-11 w-11 text-sm'}`}>{guruh ? <Users size={kichik ? 15 : 19} /> : harf}</span>;
}

export type Band = { nom: string; belgi: ReactNode; bos(): void; xavfli?: boolean };
export type MenyuJoy = { x: number; y: number };
const kichikEkran = () => typeof matchMedia === 'function' && matchMedia('(max-width: 767px)').matches;

/** Kontekst menyu: katta ekranda bosilgan joyda, telefonda pastki varaq. Esc va tashqariga bosish yopadi; ↑/↓ bilan yuriladi. */
/** Esc har doim eng ustki oynani yopadi — fokus qayerda bo'lmasin (telefonda tegishdan keyin fokus yo'qoladi). */
function useEsc(yop: () => void) {
  const r = useRef(yop); r.current = yop;
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); r.current(); } };
    document.addEventListener('keydown', f, true);
    return () => document.removeEventListener('keydown', f, true);
  }, []);
}

export function Menyu({ joy, bandlar, tepa, onYop }: { joy: MenyuJoy; bandlar: Band[]; tepa?: ReactNode; onYop(): void }) {
  useEsc(onYop);
  const quti = useRef<HTMLDivElement | null>(null);
  const [kichik] = useState(kichikEkran);
  const [s, setS] = useState<CSSProperties>(kichik ? {} : { left: joy.x, top: joy.y, visibility: 'hidden' });
  useLayoutEffect(() => {
    const q = quti.current; if (!q) return;
    if (!kichik) setS({ left: Math.max(8, Math.min(joy.x, innerWidth - q.offsetWidth - 8)), top: Math.max(8, Math.min(joy.y, innerHeight - q.offsetHeight - 8)) });
  }, [joy.x, joy.y, kichik]);
  useEffect(() => {
    const oldin = document.activeElement as HTMLElement | null;
    (quti.current?.querySelector('[role=menuitem]') as HTMLElement | null)?.focus({ preventScroll: true });
    return () => { if (document.activeElement === document.body) oldin?.focus?.({ preventScroll: true }); };
  }, []);
  return createPortal(
    <div className={`fixed inset-0 z-[90] ${kichik ? 'flex items-end bg-black/40' : ''}`} onClick={e => { e.stopPropagation(); onYop(); }} onContextMenu={e => { e.preventDefault(); e.stopPropagation(); onYop(); }}>
      <div ref={quti} role="menu" style={s} onClick={e => e.stopPropagation()}
        onKeyDown={e => {
          e.stopPropagation();
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
          e.preventDefault();
          const b = [...(quti.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]; const i = b.indexOf(document.activeElement as HTMLElement);
          b[(i + (e.key === 'ArrowDown' ? 1 : b.length - 1)) % b.length]?.focus();
        }}
        className={`border border-border bg-surface text-text shadow-xl ${kichik ? 'w-full rounded-t-2xl pb-[max(12px,env(safe-area-inset-bottom))] pt-2' : 'absolute min-w-52 rounded-xl py-1.5'}`}>
        {tepa}
        {bandlar.map(b => (
          <button key={b.nom} type="button" role="menuitem" onClick={() => { onYop(); b.bos(); }}
            className={`flex w-full items-center gap-3 px-4 text-left text-sm outline-none hover:bg-surface-2 focus-visible:bg-surface-2 ${kichik ? 'py-3' : 'py-2'} ${b.xavfli ? 'text-danger' : 'text-text'}`}>{b.belgi}{b.nom}</button>
        ))}
      </div>
    </div>, document.body);
}

export function Oyna({ nom, onYop, children }: { nom: string; onYop(): void; children: ReactNode }) {
  useEsc(onYop);
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 md:items-center md:p-4" role="dialog" aria-modal="true" aria-label={nom} onClick={e => { e.stopPropagation(); onYop(); }}
      onKeyDown={e => { e.stopPropagation(); }}>
      <div className="flex max-h-[88dvh] w-full flex-col rounded-t-2xl border border-border bg-surface pb-[env(safe-area-inset-bottom)] text-text shadow-xl md:max-w-md md:rounded-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-4 py-3"><h2 className="flex-1 truncate font-semibold">{nom}</h2>
          <button type="button" className="rounded-full p-2 text-text-dim hover:bg-surface-2" aria-label={t('Yopish')} onClick={onYop}><X size={18} /></button></div>
        {children}
      </div>
    </div>, document.body);
}

/** O'ng tugma (kompyuter) yoki uzoq bosish (telefon) — menyu. Barmoq siljisa bekor; ochilgandan keyingi «bosildi» hodisasi yutiladi. */
export function useUzoqBosish(ochish: (j: MenyuJoy) => void) {
  const taymer = useRef<ReturnType<typeof setTimeout> | null>(null); const bosh = useRef<MenyuJoy>({ x: 0, y: 0 }); const ishladi = useRef(false);
  const bekor = () => { if (taymer.current) clearTimeout(taymer.current); taymer.current = null; };
  useEffect(() => bekor, []);
  return {
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); bekor(); if (!ishladi.current) ochish({ x: e.clientX, y: e.clientY }); },
    onTouchStart: (e: React.TouchEvent) => {
      const p = e.touches[0]; bosh.current = { x: p.clientX, y: p.clientY }; ishladi.current = false; bekor();
      taymer.current = setTimeout(() => { ishladi.current = true; navigator.vibrate?.(12); ochish(bosh.current); }, 450);
    },
    onTouchMove: (e: React.TouchEvent) => { const p = e.touches[0]; if (Math.hypot(p.clientX - bosh.current.x, p.clientY - bosh.current.y) > 10) bekor(); },
    onTouchEnd: (e: React.TouchEvent) => { bekor(); if (ishladi.current) { e.preventDefault(); setTimeout(() => { ishladi.current = false; }, 400); } },
  };
}
