/**
 * Usta/prorab hajm maydoni. Matnni o'zi saqlaydi, shuning uchun «2,» yoki «0.»
 * yozilayotganda yo'qolmaydi (oldin `value={String(hajm)}` kasr yozishni bloklardi).
 * Tashqaridan (+/− tugmalari) hajm o'zgarsa, matn yangilanadi.
 */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';

export function sonniOqi(matn: string): number | null {
  const v = matn.trim().replace(/\s+/g, '').replace(',', '.');
  if (v === '' || v === '-' || v === '.' || v === '-.') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function UstaHajmMaydon({ hajm, onHajm, manfiyMumkin = false, className }: {
  hajm: number; onHajm: (v: number) => void; manfiyMumkin?: boolean; className?: string;
}) {
  const [matn, setMatn] = useState(() => (hajm === 0 ? '' : String(hajm)));
  useEffect(() => {
    setMatn((m) => (sonniOqi(m) ?? 0) === hajm ? m : (hajm === 0 ? '' : String(hajm)));
  }, [hajm]);
  return (
    <input inputMode="decimal" aria-label={t('Miqdor')} placeholder="0" value={matn}
      onChange={(e) => {
        let m = e.target.value;
        if (!manfiyMumkin) m = m.replace(/-/g, '');
        if (!/^-?[\d\s]*[.,]?\d*$/.test(m)) return;
        setMatn(m);
        onHajm(sonniOqi(m) ?? 0);
      }}
      className={className ?? 'input h-20 min-w-0 flex-1 text-center text-[34px] font-bold tabular-nums'} />
  );
}
