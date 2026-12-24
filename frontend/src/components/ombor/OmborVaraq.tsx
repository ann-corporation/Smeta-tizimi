import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { t } from '../../i18n/til';

/** Pastdan chiqadigan oyna (docs/DIZAYN.md, dz-oyna): sarlavha, tana, pastda bitta asosiy amal. Yozuv ketayotganda yopilmaydi. */
export function OmborVaraq({ sarlavha, yop, band = false, children, amal }: { sarlavha: string; yop: () => void; band?: boolean; children: ReactNode; amal?: ReactNode }) {
  const quti = useRef<HTMLDivElement>(null);
  const yopRef = useRef(yop); const bandRef = useRef(band);
  useEffect(() => { yopRef.current = yop; bandRef.current = band; });
  useEffect(() => {
    const oldingi = document.activeElement as HTMLElement | null; quti.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !bandRef.current) yopRef.current(); };
    window.addEventListener('keydown', k);
    return () => { window.removeEventListener('keydown', k); oldingi?.focus?.(); };
  }, []);
  /* Qobiq ildiziga chiqariladi: sahifa ichida qolsa pastki tab-panel asosiy tugmani yopib qo'yadi. */
  return createPortal(
    <div className="dz-oyna-fon" onMouseDown={(e) => { if (e.target === e.currentTarget && !band) yop(); }}>
      <div ref={quti} role="dialog" aria-modal="true" aria-label={sarlavha} tabIndex={-1} className="dz-oyna">
        <div className="dz-oyna__tana">
          <div className="flex items-start justify-between gap-3"><h2 className="dz-katta">{sarlavha}</h2>
            <button type="button" className="dz-btn dz-btn--doira dz-btn--kichik" aria-label={t('Yopish')} disabled={band} onClick={yop}><X aria-hidden="true" /></button></div>
          {children}
        </div>
        {amal && <div className="dz-oyna__past">{amal}</div>}
      </div>
    </div>,
    document.querySelector('.os-app-shell, [data-qobiq]') ?? document.body,
  );
}
