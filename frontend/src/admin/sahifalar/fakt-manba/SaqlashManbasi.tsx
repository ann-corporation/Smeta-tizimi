/**
 * Saqlash panelidagi manba: tanlangan manba DOIM saqlash tugmasi yonida ko'rinadi va shu yerda o'zgartiriladi
 * (sahifa tepasidagi panel bilan bitta tanlov — lib/fakt-manba/joriy). Ixcham ro'yxat: panel jadvalni yopib qo'ymasin.
 */
import { useState, useSyncExternalStore } from 'react';
import { TANLANADIGAN_MANBA, manbaTekshir } from '../../../lib/fakt-manba/mantiq';
import { joriyHolat, tanlovOrnat, tinglash } from '../../../lib/fakt-manba/joriy';
import { t } from '../../../i18n/til';
import { manbaNomi } from './manba-nomi';
import type { TanlovQiymati } from './ManbaTanlovi';

export function SaqlashManbasi({ obyektId }: { obyektId: number }) {
  /* Qiymat satr: har o'qishda yangi obyekt qaytsa useSyncExternalStore cheksiz aylanadi. */
  const kalit = useSyncExternalStore(tinglash, () => {
    const h = joriyHolat(obyektId);
    return h.holat === 'bor' ? `bor|${h.tanlov.manba}|${h.tanlov.kim ?? ''}` : h.holat;
  });
  const [qoralama, setQoralama] = useState<TanlovQiymati>({ manba: null, kim: '' });
  if (kalit === 'yoq') return null;
  const [holat, manba, ...kimBolak] = kalit.split('|');
  const qiymat: TanlovQiymati = holat === 'bor' ? { manba: manba as TanlovQiymati['manba'], kim: kimBolak.join('|') } : qoralama;
  const onOzgar = (v: TanlovQiymati) => {
    setQoralama(v);
    tanlovOrnat(obyektId, v.manba && !manbaTekshir(v.manba, v.kim) ? { manba: v.manba, kim: v.manba === 'kelishilgan' ? v.kim.trim() : null } : null);
  };
  return (
    <div data-manba-saqlash className="flex flex-wrap items-center gap-2">
      <label className={`flex items-center gap-1.5 text-[13px] font-semibold ${holat === 'kerak' ? 'text-warn' : 'text-text'}`}>{t('Fakt manbasi')}
        <select value={qiymat.manba ?? ''} onChange={(e) => onOzgar({ ...qiymat, manba: (e.target.value || null) as TanlovQiymati['manba'] })} className="input h-9 px-2 text-[13px] text-text">
          <option value="">{t('— tanlang —')}</option>
          {TANLANADIGAN_MANBA.map((m) => <option key={m} value={m}>{manbaNomi(m)}</option>)}
        </select>
      </label>
      {qiymat.manba === 'kelishilgan' && <input aria-label={t('Kim bilan kelishilgan')} placeholder={t('Kim bilan kelishilgan')} value={qiymat.kim} maxLength={200} autoComplete="off"
        onChange={(e) => onOzgar({ ...qiymat, kim: e.target.value })} className="input h-9 px-2 text-[13px] text-text" />}
      {holat === 'kerak' && <span role="status" className="text-[12px] font-semibold text-warn">{t('Saqlash uchun fakt manbasini tanlang.')}</span>}
    </div>
  );
}
