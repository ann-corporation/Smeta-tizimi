/** Kichik umumiy bo'laklar: ulush chizig'i (rasm) va ustamali/ustamasiz pul juftligi. */
import { Money } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';
import type { Jamlanma } from './hisob';
import './subpudrat.css';

/** `ulush` 0..1 — to'ldirilgan qism. */
export function Chiziq({ ulush, matn, ikkinchi = false }: { ulush: number; matn: string; ikkinchi?: boolean }) {
  const f = Math.round(Math.max(0, Math.min(1, ulush)) * 100);
  return (
    <span className="sp-chiziq" role="img" aria-label={matn} title={matn}>
      <span className={ikkinchi ? 'sp-chiziq__t sp-chiziq__t--ok' : 'sp-chiziq__t'} style={{ width: `${f}%` }} />
    </span>
  );
}

/** Pul: ustamali (QQS siz) katta, ustamasiz kichik. Ustama hisoblanmasa — ustamasiz, yorlig'i bilan. */
export function Pul({ j, katta = false }: { j: Jamlanma; katta?: boolean }) {
  const sinf = katta ? 'text-[22px] font-semibold leading-tight' : 'font-semibold';
  if (j.ustamali == null) {
    return (
      <span className="inline-flex flex-col">
        <Money value={j.direkt} className={sinf} />
        {j.direkt != null && <span className="text-[11px] text-text-mute">{t('ustamasiz')}</span>}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col leading-tight">
      <Money value={j.ustamali} className={sinf} />
      <span className="text-[11px] text-text-mute">{t('ustamasiz')}: <Money value={j.direkt} /></span>
    </span>
  );
}
