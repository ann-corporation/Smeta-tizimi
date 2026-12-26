import { TANLANADIGAN_MANBA, manbaTekshir, type FaktManba } from '../../../lib/fakt-manba/mantiq';
import { t } from '../../../i18n/til';
import { manbaNomi } from './manba-nomi';

export type TanlovQiymati = { manba: Exclude<FaktManba, 'nomalum'> | null; kim: string };

/** Manba tanlash: 4 ta katta tugma (390 px da 2x2); «kelishilgan» da kim bilan kelishilgani majburiy. */
export function ManbaTanlovi({ qiymat, onOzgar, katta = false, turlar = TANLANADIGAN_MANBA }: {
  qiymat: TanlovQiymati; onOzgar: (v: TanlovQiymati) => void; katta?: boolean; turlar?: readonly Exclude<FaktManba, 'nomalum'>[];
}) {
  const xato = qiymat.manba ? manbaTekshir(qiymat.manba, qiymat.kim) : null;
  return (
    <div className="flex flex-col gap-2" data-testid="fakt-manba-tanlov">
      <div role="radiogroup" aria-label={t('Fakt manbasi')} className="grid grid-cols-2 gap-2">
        {turlar.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={qiymat.manba === m} onClick={() => onOzgar({ ...qiymat, manba: m })}
            className={`rounded-[var(--radius-md)] border px-2 text-left text-[13px] font-medium leading-4 ${katta ? 'min-h-[56px] text-[15px]' : 'min-h-[44px]'} ${qiymat.manba === m ? 'border-transparent bg-accent/15 text-text' : 'border-border bg-surface text-text-dim'}`}>
            <span aria-hidden="true" className={`mr-2 inline-block h-3.5 w-3.5 flex-none rounded-full align-[-2px] ${qiymat.manba === m ? 'border-4 border-accent' : 'border-2 border-[var(--border-strong)]'}`} />
            {manbaNomi(m)}
          </button>))}
      </div>
      {qiymat.manba === 'kelishilgan' && (
        <label className="text-[12px] font-medium text-text-dim">{t('Kim bilan kelishilgan')}
          <input value={qiymat.kim} onChange={(e) => onOzgar({ ...qiymat, kim: e.target.value })} maxLength={200} autoComplete="off"
            placeholder={t('Masalan: prorab ismi yoki lavozimi')} className={`input mt-1 block w-full px-2 text-text ${katta ? 'h-12 text-[16px]' : 'h-10 text-[14px]'}`} />
        </label>)}
      {xato && qiymat.manba === 'kelishilgan' && <p role="alert" className="m-0 text-[12px] text-danger">{t(xato)}</p>}
    </div>
  );
}
