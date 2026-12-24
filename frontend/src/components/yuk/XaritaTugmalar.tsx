/** Xarita ustidagi tugmalar — ikkala provayderda bir xil: +, −, yo'lga qaytish (yo'l yoki bir nechta nuqta bo'lib, xarita surilganda), to'liq ekran. */
import { useEffect, useState, type RefObject } from 'react';
import { Maximize2, Minimize2, Minus, Plus, Route } from 'lucide-react';
import { t } from '../../i18n/til';

export default function XaritaTugmalar({ quti, surilgan, hammasi, chegarada, onZoom, onQaytar, daraja }: {
  quti: RefObject<HTMLDivElement | null>; surilgan: boolean; /** Bir nechta nuqta yoki yo'l bor — tugma hammasini sig'diradi. */ hammasi: boolean;
  chegarada?: 1 | -1 | null; onZoom: (yon: 1 | -1) => void; onQaytar: () => void;
  /** Surgich (slayder): berilsa + va − orasida turadi. */
  daraja?: { qiymat: number; min: number; max: number; qadam: number; onQiymat: (z: number) => void };
}) {
  const [toliq, setToliq] = useState(false);
  useEffect(() => {
    const f = () => setToliq(!!quti.current && document.fullscreenElement === quti.current);
    document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f);
  }, [quti]);
  const almash = () => { void (toliq ? document.exitFullscreen() : quti.current?.requestFullscreen())?.catch(() => undefined); };
  const qaytishNomi = t('Yo‘l va joylarni to‘liq ko‘rsatish');
  return (
    <div className="dz-xarita__amallar">
      <div className="dz-xarita__zoom">
        <button type="button" aria-label={t('Yaqinlashtirish')} title={t('Yaqinlashtirish')} aria-disabled={chegarada === 1} onClick={() => onZoom(1)}><Plus aria-hidden="true" /></button>
        {daraja && <input type="range" className="dz-xarita__surgich" aria-label={t('Xarita masshtabi')} title={t('Xarita masshtabi')} min={daraja.min} max={daraja.max} step={daraja.qadam} value={daraja.qiymat}
          /* Surgich xaritaning surilishiga aylanib ketmasin. */
          onPointerDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onChange={(e) => daraja.onQiymat(Number(e.target.value))} />}
        <button type="button" aria-label={t('Uzoqlashtirish')} title={t('Uzoqlashtirish')} aria-disabled={chegarada === -1} onClick={() => onZoom(-1)}><Minus aria-hidden="true" /></button>
      </div>
      <div className="dz-xarita__yon">
        {surilgan && hammasi && <button type="button" aria-label={qaytishNomi} title={qaytishNomi} onClick={onQaytar}><Route aria-hidden="true" /></button>}
        {document.fullscreenEnabled && <button type="button" aria-label={toliq ? t('To‘liq ekrandan chiqish') : t('To‘liq ekran')} title={toliq ? t('To‘liq ekrandan chiqish') : t('To‘liq ekran')} onClick={almash}>{toliq ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}</button>}
      </div>
    </div>
  );
}
