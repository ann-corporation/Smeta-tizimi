/** Sahifa sarlavhasi: orqaga · nom + bitta kontekst qatori · o'ngda bitta asosiy amal, qolganlari «⋯» menyusida. */
import { useState, type ReactNode } from 'react';
import { ArrowLeft, MoreHorizontal } from 'lucide-react';
import { t } from '../../../i18n/til';
import { Menyu, type Band } from '../KontekstMenyu';

export function PageHeader({ title, context, primary, secondary = [], onBack }: {
  title: string; context?: ReactNode; primary?: ReactNode; secondary?: Band[]; onBack?: () => void;
}) {
  const [joy, setJoy] = useState<{ x: number; y: number } | null>(null);
  return (
    <header className="fz-pagehead !items-center">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {onBack && <button type="button" className="fz-btn fz-btn--ghost fz-btn--icon" onClick={onBack} aria-label={t('Orqaga')} title={t('Orqaga')}><ArrowLeft /></button>}
        <div className="min-w-0">
          <h2 className="fz-pagehead__title truncate" title={title}>{title}</h2>
          {context && <p className="fz-pagehead__desc">{context}</p>}
        </div>
      </div>
      <div className="fz-pagehead__actions">
        {primary}
        {secondary.length > 0 && (
          <button type="button" className="fz-btn fz-btn--icon" aria-label={t('Boshqa amallar')} title={t('Boshqa amallar')} aria-haspopup="menu"
            onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setJoy({ x: r.right - 220, y: r.bottom + 4 }); }}><MoreHorizontal /></button>
        )}
      </div>
      {joy && <Menyu joy={joy} bandlar={secondary} onYop={() => setJoy(null)} />}
    </header>
  );
}
