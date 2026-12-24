/** Oy tasmasi — bitta rasm: qaysi kun to'ldirilgan, qaysi biri qolib ketgan. Kunni bosish uni ochadi. */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { t } from '../../../i18n/til';
import type { KunHolati, OyKuni } from '../../../lib/jurnallar/oy';

const OY_NOMI = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const HOLAT: Record<KunHolati, { sinf: string; nom: string }> = {
  toldirilgan: { sinf: 'bg-accent text-white border-accent', nom: 'To‘ldirilgan' },
  kutmoqda: { sinf: 'border-2 border-dashed border-danger text-text', nom: 'To‘ldirilmagan' },
  bosh: { sinf: 'bg-surface-2 text-text-dim border-border', nom: 'Ish qayd etilmagan' },
  kelajak: { sinf: 'border-transparent text-text-dim opacity-40', nom: 'Hali kelmagan' },
  nomalum: { sinf: 'border-border text-text-dim opacity-60', nom: 'Davrdan tashqarida' },
};

export function OyTasmasi({ oy, kunlar, tanlangan, onKun, onOy, keyingiYoq }: {
  oy: string; kunlar: OyKuni[]; tanlangan: string; onKun: (sana: string) => void; onOy: (n: number) => void; keyingiYoq: boolean;
}) {
  const nomi = `${t(OY_NOMI[Number(oy.slice(5, 7)) - 1])} ${oy.slice(0, 4)}`;
  return (
    <div className="mt-3" data-testid="oy-tasmasi">
      <div className="flex items-center gap-2">
        <button type="button" className="fz-btn fz-btn--sm fz-btn--icon min-h-[40px] min-w-[40px]" aria-label={t('Oldingi oy')} onClick={() => onOy(-1)}><ChevronLeft size={16} /></button>
        <b className="min-w-[9rem] text-center text-sm">{nomi}</b>
        <button type="button" className="fz-btn fz-btn--sm fz-btn--icon min-h-[40px] min-w-[40px]" aria-label={t('Keyingi oy')} disabled={keyingiYoq} onClick={() => onOy(1)}><ChevronRight size={16} /></button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label={t('Oy kunlari')}>
        {kunlar.map((k) => (
          <button key={k.sana} type="button" data-holat={k.holat} aria-pressed={k.sana === tanlangan} disabled={k.holat === 'kelajak'}
            aria-label={`${k.sana.split('-').reverse().join('.')} — ${t(HOLAT[k.holat].nom)}`} title={t(HOLAT[k.holat].nom)} onClick={() => onKun(k.sana)}
            className={`h-9 w-8 rounded border text-xs ${HOLAT[k.holat].sinf} ${k.sana === tanlangan ? 'ring-2 ring-offset-1 ring-accent' : ''}`}>{k.kun}</button>
        ))}
      </div>
      <ul className="mt-1 flex flex-wrap gap-3 text-[11px] text-text-dim" aria-hidden="true">
        {(['toldirilgan', 'kutmoqda', 'bosh'] as const).map((h) => <li key={h} className="flex items-center gap-1"><span className={`inline-block h-3 w-3 rounded-sm border ${HOLAT[h].sinf}`} />{t(HOLAT[h].nom)}</li>)}
      </ul>
    </div>
  );
}
