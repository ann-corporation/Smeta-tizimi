/** holat.tsx — yuklanish skeleti (ro‘yxat shaklida), yuklash xatosi «Qayta urinish» bilan va maydon ostidagi xato. */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';

export function RoyxatSkeleti({ qatorlar = 4 }: { qatorlar?: number }) {
  const [uzoq, setUzoq] = useState(false);
  useEffect(() => { const i = setTimeout(() => setUzoq(true), 8000); return () => clearTimeout(i); }, []);
  return (
    <div role="progressbar" aria-busy="true" aria-label={t('Yuklanmoqda…')} data-testid="royxat-skelet" className="space-y-2">
      {Array.from({ length: qatorlar }, (_, i) => (
        <div key={i} className="space-y-1.5 rounded border border-border px-2 py-2" aria-hidden="true">
          <div className="skel h-3 w-3/5 rounded" /><div className="skel h-2.5 w-2/5 rounded" />
        </div>))}
      {uzoq && <p className="text-xs text-warn">{t('Odatdagidan uzoq davom etyapti. Server band bo‘lishi mumkin — kuting, ma’lumot kelishi bilan o‘zi ochiladi.')}</p>}
    </div>
  );
}

export function XatoQayta({ matn, qayta }: { matn: string; qayta: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 rounded border border-danger/40 bg-danger/5 px-3 py-2 text-sm text-danger">
      <span className="min-w-0 break-words">{t('Yuklab bo‘lmadi')}: {matn}</span>
      <button type="button" className="fz-btn fz-btn--sm" onClick={qayta}>{t('Qayta urinish')}</button>
    </div>
  );
}

export function MaydonXato({ kalit, matn }: { kalit: string; matn?: string }) {
  return matn ? <span role="alert" data-testid={`xato-${kalit}`} className="mt-0.5 block text-[11px] font-semibold text-danger">{matn}</span> : null;
}
