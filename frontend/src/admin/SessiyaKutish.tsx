import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { t } from '../i18n/til';

/** Sessiya tekshiruvi shundan uzoq tursa «kutilmoqda» o'rniga aniq xabar va «Qayta urinish» chiqadi. */
export const SESSIYA_SEKIN_MS = 10_000;

/**
 * Admin qobig'i: sessiya javobi kelguncha ko'rsatiladigan ekran. Avval — aylanuvchi indikator; SESSIYA_SEKIN_MS dan oshsa —
 * xabar + «Qayta urinish» (+ so'rov xato bergan bo'lsa, xato matni). «Qayta urinish» taymerni qayta boshlaydi.
 */
export function SessiyaKutish({ xato, onQayta }: { xato?: string | null; onQayta: () => void }) {
  const [sekin, setSekin] = useState(false);
  const [urinish, setUrinish] = useState(0);
  useEffect(() => {
    setSekin(false);
    const id = window.setTimeout(() => setSekin(true), SESSIYA_SEKIN_MS);
    return () => window.clearTimeout(id);
  }, [urinish]);

  if (!sekin) {
    return (
      <div className="h-screen bg-bg flex items-center justify-center">
        <div className="text-center" role="status">
          <div className="w-8 h-8 border-2 border-white/20 border-t-accent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-text-dim text-sm">{t('Kirish tekshirilmoqda…')}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="h-screen bg-bg flex items-center justify-center">
      <div className="text-center max-w-sm px-6" role="alert">
        <AlertTriangle size={28} className="text-warn mx-auto mb-3" />
        <p className="text-text font-medium mb-1">{t('Kirishni tekshirish odatdagidan uzoq davom etmoqda')}</p>
        <p className="text-text-dim text-sm mb-1">{t('Server sekin javob bermoqda yoki aloqa uzilgan. Qayta urinib ko‘ring.')}</p>
        {xato && <p className="text-text-dim text-xs mb-3 break-words" data-testid="sessiya-xato">{t('Xato')}: {xato}</p>}
        <button type="button" onClick={() => { setUrinish((n) => n + 1); onQayta(); }}
          className="mt-2 px-4 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent/90 transition-colors">
          {t('Qayta urinish')}
        </button>
      </div>
    </div>
  );
}
