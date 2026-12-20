import { Plus } from 'lucide-react';
import { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { t } from '../../i18n/til';
import type { NormWork } from '../../lib/catalog-extraction/norm-catalog';
import { loadQuickUsage, quickSuggest, rememberQuickUse, type QuickCatalog, type QuickPick, type QuickResult, type QuickUsage } from '../../lib/smeta-studio/quick-entry';

const EMPTY: QuickResult = { exact: null, rows: [] };
const DEBOUNCE_MS = 120;

/** Type a norm code or words, arrows + Enter pick; the parent adds the work and moves focus to its volume cell. */
export const QuickEntry = forwardRef<HTMLInputElement, {
  catalog: QuickCatalog; onPick: QuickPick; companyId?: number | null;
}>(function QuickEntry({ catalog, onPick, companyId = null }, ref) {
  const usage = useRef<QuickUsage | null>(null);
  const getUsage = () => (usage.current ??= loadQuickUsage(companyId));
  const [text, setText] = useState(''), [result, setResult] = useState<QuickResult>(EMPTY), [active, setActive] = useState(-1);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  const listId = useId();
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); seq.current++; }, []);
  const run = (value: string): QuickResult => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const found = quickSuggest(catalog, value, undefined, getUsage());
    setResult(found); setActive(-1);
    return found;
  };
  function change(value: string) {
    setText(value); setError('');
    if (timer.current) clearTimeout(timer.current);
    const mine = ++seq.current;
    // Debounced; a newer keystroke cancels the pending lookup so stale answers never show.
    timer.current = setTimeout(() => { if (mine === seq.current) run(value); }, DEBOUNCE_MS);
  }
  async function pick(work: NormWork) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const ok = await onPick(work);
      if (ok) { usage.current = rememberQuickUse(companyId, work.id); setText(''); setResult(EMPTY); setActive(-1); seq.current++; }
      else setError(t('Ish qo‘shilmadi. Katalogni va bo‘limni tekshiring.'));
    } catch { setError(t('Ish resurslari yuklanmadi. Qayta urinib ko‘ring.')); }
    finally { setBusy(false); }
  }
  function keyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!result.rows.length) return;
      e.preventDefault();
      const n = result.rows.length, d = e.key === 'ArrowDown' ? 1 : -1;
      setActive(a => (a < 0 ? (d > 0 ? 0 : n - 1) : (a + d + n) % n));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      // Enter right after typing must not wait for the debounce.
      const current = timer.current ? run(text) : result;
      const chosen = active >= 0 && !timer.current ? current.rows[active] : current.exact;
      if (chosen) void pick(chosen);
      else if (current.rows.length && active < 0) setActive(0);
    } else if (e.key === 'Escape' && (text || result.rows.length)) {
      e.preventDefault(); e.stopPropagation(); setText(''); setResult(EMPTY); setActive(-1); seq.current++;
    }
  }
  const open = result.rows.length > 0;
  return <div className="studio-quick relative">
    <Plus aria-hidden="true" className="studio-quick__icon" />
    <input ref={ref} className="input w-full" role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
      aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined} aria-label={t('Tezkor kiritish')} autoComplete="off" disabled={busy}
      placeholder={t('Shifr yoki so‘z yozing — Enter qo‘shadi (Alt+N)')} value={text}
      onChange={e => change(e.target.value)} onKeyDown={keyDown} onFocus={() => { if (!text) run(''); }} />
    {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    {open && <ul id={listId} role="listbox" aria-label={t('Takliflar')} className="studio-quick-list karta absolute z-20 mt-1 w-full max-h-72 overflow-auto p-1 text-sm">
      {result.rows.map((w, i) => <li key={w.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
        className={`cursor-pointer rounded px-2 py-1 ${i === active ? 'bg-accent text-white' : ''}`}
        onMouseDown={e => { e.preventDefault(); void pick(w); }} onMouseEnter={() => setActive(i)}>
        <span className="font-mono">{w.code}</span> <span>{w.name ?? '—'}</span>{w.unitCode && <span className="text-text-dim"> · {w.unitCode}</span>}
      </li>)}
    </ul>}
  </div>;
});
