/** Suhbatlar bo'limining mayda umumiy bo'laklari: avatar, oddiy oyna. */
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Users, X } from 'lucide-react';
import { t } from '../i18n/til';
import { Menyu, useUzoqBosish, type Band, type MenyuJoy } from '../umumiy/ui/KontekstMenyu';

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

/* Kontekst menyu yagona: umumiy/ui/KontekstMenyu. */
export { Menyu, useUzoqBosish, type Band, type MenyuJoy };

/** Esc har doim eng ustki oynani yopadi — fokus qayerda bo'lmasin (telefonda tegishdan keyin fokus yo'qoladi). */
function useEsc(yop: () => void) {
  const r = useRef(yop); r.current = yop;
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); r.current(); } };
    document.addEventListener('keydown', f, true);
    return () => document.removeEventListener('keydown', f, true);
  }, []);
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
