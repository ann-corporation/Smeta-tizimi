/**
 * Kadrlar ekranlaridagi bepul ko'rinish: telefonda keng hujjat o'qiladigan o'lchamda ochiladi (yonga suriladi), − / + va «Butun varaq».
 * Umumiy `BepulKorish` o'zgartirilmagan: faqat uning varag'iga o'lcham ustidan yoziladi.
 */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus } from 'lucide-react';
import { t } from '../../i18n/til';
import { BepulKorish } from '../../components/f2-hujjat/BepulKorish';

const QADAMLAR = [0.75, 1, 1.25, 1.5, 2];

export function HrKorish({ bytes, sarlavha, onClose }: { bytes: Uint8Array; sarlavha: string; onClose: () => void }) {
  const [tor] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);
  const [olcham, setOlcham] = useState<number | null>(1);   // null — butun varaq (umumiy ko'rinishning o'zi)
  const i = olcham == null ? -1 : QADAMLAR.indexOf(olcham);
  return (
    <>
      <BepulKorish bytes={bytes} sarlavha={sarlavha} onClose={onClose} />
      {tor && createPortal(
        <>
          <style>{`[data-testid="bepul-korish"]{padding-bottom:68px}${olcham == null ? '' : `[data-testid="bepul-korish"] .bk-paper{zoom:${olcham} !important}`}`}</style>
          <div className="fz-card fixed inset-x-3 bottom-3 flex items-center justify-center gap-2 p-1" style={{ zIndex: 60 }} data-testid="hr-korish-olcham">
            <button type="button" className="fz-btn min-h-11 min-w-11 justify-center" disabled={i === 0} aria-label={t('Uzoqlashtirish')} onClick={() => setOlcham(QADAMLAR[Math.max(0, i < 0 ? 0 : i - 1)])}><Minus size={16} /></button>
            <button type="button" className={`fz-btn min-h-11 ${olcham == null ? 'fz-btn--primary' : ''}`} aria-pressed={olcham == null} onClick={() => setOlcham(olcham == null ? 1 : null)}>{t('Butun varaq')}</button>
            <button type="button" className="fz-btn min-h-11 min-w-11 justify-center" disabled={i === QADAMLAR.length - 1} aria-label={t('Yaqinlashtirish')} onClick={() => setOlcham(QADAMLAR[i < 0 ? 1 : i + 1])}><Plus size={16} /></button>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}
