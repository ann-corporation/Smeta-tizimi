/** Chop etiladigan savdo hujjatlarining yagona oynasi (A4): tijorat taklifi, hisob, nakladnaya, solishtirma. Escape yopadi; tugma va ogohlantirishlar chop etilmaydi. */
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { QuraiBelgisi } from '../brend/QuraiBelgisi';
import { t } from '../../i18n/til';

export function HujjatOynasi({ sarlavha, testId, yop, tayyor = true, chopMumkin = true, eslatma, children }: {
  sarlavha: string; testId: string; yop: () => void; /** false — rekvizit hali o'qilmoqda: chala hujjat chop etilmaydi */ tayyor?: boolean; /** false — hujjatga yozadigan narsa yo'q (sababi eslatmada) */ chopMumkin?: boolean; eslatma?: ReactNode; children: ReactNode;
}) {
  const yopRef = useRef(yop);
  yopRef.current = yop;
  useEffect(() => {
    const oldin = document.activeElement as HTMLElement | null;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') yopRef.current(); };
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('keydown', esc); oldin?.focus?.(); };
  }, []);
  return createPortal(
    <div className="savdo-hujjat" role="dialog" aria-modal="true" aria-label={sarlavha} data-testid={testId}>
      <style>{`.savdo-hujjat{position:fixed;inset:0;z-index:1000;background:#fff;color:#000;overflow:auto;padding:16px;--text:#000;--text-dim:#444;--border:#bbb}
        .savdo-hujjat table{width:100%;border-collapse:collapse;font-size:13px}.savdo-hujjat th,.savdo-hujjat td{border:1px solid #bbb;padding:4px 6px;text-align:left}.savdo-hujjat .son{text-align:right}
        @media print{body *{visibility:hidden}.savdo-hujjat,.savdo-hujjat *{visibility:visible}.savdo-hujjat{position:absolute;inset:auto;left:0;top:0;width:100%;overflow:visible;padding:0}.savdo-hujjat .savdo-amal{display:none!important}@page{size:A4 portrait;margin:14mm}}`}</style>
      <div className="mx-auto max-w-[720px] space-y-3 text-[13px]">
        <div className="savdo-amal space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="fz-btn" autoFocus onClick={yop}><X size={14} aria-hidden="true" /> {t('Yopish')}</button>
            <button type="button" className="fz-btn fz-btn--primary" disabled={!tayyor || !chopMumkin} onClick={() => window.print()}><Printer size={14} aria-hidden="true" /> {t('Chop etish')}</button>
            {!tayyor && <span role="status">{t('Rekvizitlar o‘qilmoqda…')}</span>}
          </div>
          {eslatma}
        </div>
        {children}
        <QuraiBelgisi manba="hujjat" />
      </div>
    </div>, document.body);
}
