/** Yuqori paneldagi ko'rinib turadigan til almashtirgich (keng ekran; telefonda «Men» sahifasi tepasida). */
import { useEffect, useRef, useState } from 'react';
import { Languages } from 'lucide-react';
import { useTil } from '../i18n/til';
import { TilTugmalari } from './TilTugmalari';

export function UstTil() {
  const { til, t } = useTil();
  const [ochiq, setOchiq] = useState(false);
  const quti = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ochiq) return;
    const yop = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !quti.current?.contains(e.target as Node)) setOchiq(false); };
    document.addEventListener('mousedown', yop);
    document.addEventListener('keydown', yop);
    return () => { document.removeEventListener('mousedown', yop); document.removeEventListener('keydown', yop); };
  }, [ochiq]);
  return (
    <div ref={quti} className="relative hidden flex-none lg:block">
      <button type="button" data-testid="ustbar-til" aria-haspopup="true" aria-expanded={ochiq} aria-label={t('Til')} title={t('Til')} onClick={() => setOchiq((x) => !x)}
        className="flex h-9 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold text-text-dim hover:bg-surface-3 hover:text-text">
        <Languages size={16} aria-hidden="true" />{til === 'uz-Cyrl' ? 'ЎЗ' : til.toUpperCase()}
      </button>
      {ochiq && <div className="absolute right-0 top-11 z-50 w-56 rounded-xl border border-border bg-surface p-2 shadow-[var(--shadow-pop)]" onClick={() => setOchiq(false)}><TilTugmalari id="ustbar-til-royxat" /></div>}
    </div>
  );
}
