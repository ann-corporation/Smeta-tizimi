/** Xarita ustidagi tugmalar — ikkala provayderda bir xil: +, −, boshlang'ich ko'rinishga qaytish (faqat surilganda), to'liq ekran. */
import { useEffect, useState, type RefObject } from 'react';
import { LocateFixed, Maximize, Minimize, Minus, Plus, Route } from 'lucide-react';
import { t } from '../../i18n/til';

export default function XaritaTugmalar({ quti, surilgan, hammasi, chegarada, onZoom, onQaytar }: {
  quti: RefObject<HTMLDivElement | null>; surilgan: boolean; /** Bir nechta nuqta yoki yo'l bor — tugma hammasini sig'diradi. */ hammasi: boolean;
  chegarada?: 1 | -1 | null; onZoom: (yon: 1 | -1) => void; onQaytar: () => void;
}) {
  const [toliq, setToliq] = useState(false);
  useEffect(() => {
    const f = () => setToliq(!!quti.current && document.fullscreenElement === quti.current);
    document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f);
  }, [quti]);
  const almash = () => { void (toliq ? document.exitFullscreen() : quti.current?.requestFullscreen())?.catch(() => undefined); };
  const qaytishNomi = hammasi ? t('Yo‘l va joylarni to‘liq ko‘rsatish') : t('Boshlang‘ich ko‘rinishga qaytish');
  return (
    <div className="dz-xarita__amallar">
      <div className="dz-xarita__zoom">
        <button type="button" aria-label={t('Yaqinlashtirish')} title={t('Yaqinlashtirish')} aria-disabled={chegarada === 1} onClick={() => onZoom(1)}><Plus aria-hidden="true" /></button>
        <button type="button" aria-label={t('Uzoqlashtirish')} title={t('Uzoqlashtirish')} aria-disabled={chegarada === -1} onClick={() => onZoom(-1)}><Minus aria-hidden="true" /></button>
      </div>
      <div className="dz-xarita__yon">
        {surilgan && <button type="button" aria-label={qaytishNomi} title={qaytishNomi} onClick={onQaytar}>{hammasi ? <Route aria-hidden="true" /> : <LocateFixed aria-hidden="true" />}</button>}
        {document.fullscreenEnabled && <button type="button" aria-label={toliq ? t('To‘liq ekrandan chiqish') : t('To‘liq ekran')} title={toliq ? t('To‘liq ekrandan chiqish') : t('To‘liq ekran')} onClick={almash}>{toliq ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}</button>}
      </div>
    </div>
  );
}
