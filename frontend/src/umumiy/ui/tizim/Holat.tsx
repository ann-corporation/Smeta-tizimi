/**
 * Uch holat — uch xil ko'rinish: Empty (ma'lumot haqiqatan yo'q), Loading (kontent shaklidagi skelet),
 * Error (haqiqiy sabab + «Qayta urinish»). Yuklanmagan ma'lumot hech qachon «ma'lumot yo'q» bo'lib ko'rinmaydi.
 */
import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';
import { t } from '../../../i18n/til';
import './tizim.css';

export function EmptyState({ title, hint, action, icon, compact = false, testId }: {
  title: string; hint?: ReactNode; action?: ReactNode; icon?: ReactNode; compact?: boolean; testId?: string;
}) {
  return (
    <div className={`tz-holat fz-card flex flex-col items-center gap-2 px-6 text-center ${compact ? 'py-6' : 'py-10'}`} data-testid={testId} data-holat="bosh">
      <span aria-hidden="true" className="text-text-mute">{icon ?? <Inbox size={compact ? 24 : 36} strokeWidth={1.5} />}</span>
      <p className="m-0 text-[14px] font-semibold text-text">{title}</p>
      {hint && <p className="m-0 max-w-lg text-[13px] text-text-dim">{hint}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function ErrorState({ reason, onRetry, title, testId }: { reason: ReactNode; onRetry?: () => void; title?: string; testId?: string }) {
  return (
    <div role="alert" className="fz-note fz-note--danger flex-wrap items-center" data-testid={testId} data-holat="xato">
      <AlertTriangle aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="m-0 font-semibold text-text">{title ?? t('Ma’lumot yuklanmadi')}</p>
        <p className="m-0 break-words text-text-dim">{reason}</p>
      </div>
      {onRetry && <button type="button" className="fz-btn fz-btn--sm" onClick={onRetry}><RefreshCw />{t('Qayta urinish')}</button>}
    </div>
  );
}

export function LoadingState({ variant = 'table', rows = 6, columns = 4, label }: {
  variant?: 'table' | 'cards' | 'form'; rows?: number; columns?: number; label?: string;
}) {
  const q = Array.from({ length: rows }, (_, i) => i);
  const u = Array.from({ length: columns }, (_, i) => i);
  return (
    <div role="status" aria-label={label ?? t('Yuklanmoqda…')} data-holat="yuklanmoqda" className="tz-holat">
      <span className="sr-only">{label ?? t('Yuklanmoqda…')}</span>
      {variant === 'table' && (
        <div className="fz-card" aria-hidden="true">
          <div className="h-[34px] border-b border-border bg-[var(--surface-2)]" />
          {q.map((i) => (
            <div key={i} className="flex h-10 items-center gap-4 border-b border-border px-3 last:border-0">
              {u.map((j) => <div key={j} className={`skel h-3 rounded ${j === 0 ? 'flex-[3]' : 'flex-1'}`} />)}
            </div>
          ))}
        </div>
      )}
      {variant === 'cards' && <div className="grid gap-3 sm:grid-cols-3" aria-hidden="true">{q.map((i) => <div key={i} className="skel h-24 rounded-[var(--radius-lg)]" />)}</div>}
      {variant === 'form' && <div className="flex max-w-[720px] flex-col gap-3" aria-hidden="true">{q.map((i) => <div key={i} className="skel h-9 rounded-[var(--radius-sm)]" />)}</div>}
    </div>
  );
}
