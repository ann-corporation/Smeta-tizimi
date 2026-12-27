/** Ekrandagi rasmiy shakl: QURAI belgisi bilan, brauzerda bepul chop etiladi (PDF sifatida saqlash mumkin). */
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { t } from '../../i18n/til';

export function ChopOyna({ yorliq, testId, yotiq = false, yop, children }: { yorliq: string; testId: string; yotiq?: boolean; yop: () => void; children: ReactNode }) {
  useEffect(() => {
    const tugmacha = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); yop(); } };
    document.addEventListener('keydown', tugmacha, true);
    return () => document.removeEventListener('keydown', tugmacha, true);
  }, [yop]);
  return createPortal(
    <div className="nk-qobiq" role="dialog" aria-modal="true" aria-label={yorliq} data-testid={testId}>
      <style>{`
        .nk-qobiq{position:fixed;inset:0;z-index:1000;background:#fff;color:#000;overflow:auto;padding:16px}
        .nk-qogoz{max-width:${yotiq ? 1100 : 720}px;margin:0 auto;font-size:13px}
        .nk-qogoz table{border-collapse:collapse;width:100%}
        .nk-qogoz th,.nk-qogoz td{border:1px solid #999;padding:4px 6px;vertical-align:top;overflow-wrap:anywhere;text-align:left}
        .nk-amal{display:flex;gap:8px;max-width:${yotiq ? 1100 : 720}px;margin:0 auto 12px}
        .nk-amal .fz-btn:not(.fz-btn--primary){color:#000;background:#fff;border:1px solid #999}
        @media print{body *{visibility:hidden}.nk-qobiq,.nk-qobiq *{visibility:visible}.nk-qobiq{position:absolute;inset:auto;left:0;top:0;width:100%;overflow:visible;padding:0}.nk-amal{display:none!important}@page{size:A4 ${yotiq ? 'landscape' : 'portrait'};margin:12mm}}
      `}</style>
      <div className="nk-amal">
        <button type="button" className="fz-btn fz-btn--primary" onClick={() => window.print()}><Printer size={14} aria-hidden="true" /> {t('Chop etish')}</button>
        <button type="button" className="fz-btn" onClick={yop} autoFocus><X size={14} aria-hidden="true" /> {t('Yopish')}</button>
      </div>
      <div className="nk-qogoz" lang="ru">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #999', paddingBottom: 6, marginBottom: 12 }}>
          <img src="/brand/qurai-gorizontal.svg" alt={'QURAI'} style={{ height: 24 }} /><span style={{ fontSize: 11, color: '#666' }}>{'qurai.uz'}</span>
        </div>
        {children}
        <p style={{ marginTop: 16, fontSize: 10, color: '#666' }}>{'Сформировано в системе QURAI · qurai.uz'}</p>
      </div>
    </div>,
    document.body,
  );
}
