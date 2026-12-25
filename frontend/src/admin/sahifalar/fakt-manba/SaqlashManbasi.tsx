/**
 * Saqlash panelidagi manba: tanlangan manba DOIM saqlash tugmasi yonida ko'rinadi va shu yerda o'zgartiriladi
 * (sahifa tepasidagi panel bilan bitta tanlov — lib/fakt-manba/joriy). Ixcham ro'yxat: panel jadvalni yopib qo'ymasin.
 */
import { useState, useSyncExternalStore } from 'react';
import { TANLANADIGAN_MANBA, manbaTekshir } from '../../../lib/fakt-manba/mantiq';
import { chalaTanlov, joriyHolat, tanlovOrnat, tinglash } from '../../../lib/fakt-manba/joriy';
import { t } from '../../../i18n/til';
import { manbaNomi } from './manba-nomi';
import type { TanlovQiymati } from './ManbaTanlovi';

export function SaqlashManbasi({ obyektId }: { obyektId: number }) {
  /* Qiymat satr: har o'qishda yangi obyekt qaytsa useSyncExternalStore cheksiz aylanadi. */
  const kalit = useSyncExternalStore(tinglash, () => {
    const h = joriyHolat(obyektId);
    if (h.holat === 'bor') return `bor|${h.tanlov.manba}|${h.tanlov.kim ?? ''}`;
    const c = chalaTanlov(obyektId);
    return c?.manba ? `${h.holat}|${c.manba}|${c.kim}` : h.holat;
  });
  const [qoralama, setQoralama] = useState<TanlovQiymati>({ manba: null, kim: '' });
  if (kalit === 'yoq') return null;
  const [holat, manba, ...kimBolak] = kalit.split('|');
  const qiymat: TanlovQiymati = manba ? { manba: manba as TanlovQiymati['manba'], kim: kimBolak.join('|') } : qoralama;
  /** Saqlashga aynan qaysi maydon yetishmayapti: manba tanlanmagan yoki «Kim bilan kelishilgan» bo'sh. */
  const yetishmaydi = holat !== 'kerak' ? null : qiymat.manba === 'kelishilgan' ? 'kim' as const : 'manba' as const;
  const onOzgar = (v: TanlovQiymati) => {
    setQoralama(v);
    tanlovOrnat(obyektId, v.manba && !manbaTekshir(v.manba, v.kim) ? { manba: v.manba, kim: v.manba === 'kelishilgan' ? v.kim.trim() : null } : null, v);
  };
  return (
    <div data-manba-saqlash className="flex flex-wrap items-center gap-2">
      <label className={`flex items-center gap-1.5 text-[13px] font-semibold ${holat === 'kerak' ? 'text-warn' : 'text-text'}`}>{t('Fakt manbasi')}
        <select data-manba-kerak={yetishmaydi === 'manba' || undefined} aria-invalid={yetishmaydi === 'manba'} value={qiymat.manba ?? ''} onChange={(e) => onOzgar({ ...qiymat, manba: (e.target.value || null) as TanlovQiymati['manba'] })} className={`input h-9 px-2 text-[13px] text-text ${yetishmaydi === 'manba' ? '!border-danger' : ''}`}>
          <option value="">{t('— tanlang —')}</option>
          {TANLANADIGAN_MANBA.map((m) => <option key={m} value={m}>{manbaNomi(m)}</option>)}
        </select>
      </label>
      {qiymat.manba === 'kelishilgan' && <input aria-label={t('Kim bilan kelishilgan')} placeholder={t('Kim bilan kelishilgan')} value={qiymat.kim} maxLength={200} autoComplete="off"
        data-manba-kerak={yetishmaydi === 'kim' || undefined} aria-invalid={yetishmaydi === 'kim'} onChange={(e) => onOzgar({ ...qiymat, kim: e.target.value })} className={`input h-9 px-2 text-[13px] text-text ${yetishmaydi === 'kim' ? '!border-danger' : ''}`} />}
      {yetishmaydi && <span role="status" className="text-[12px] font-semibold text-warn">{yetishmaydi === 'kim' ? t('Saqlash uchun «Kim bilan kelishilgan» maydonini to‘ldiring.') : t('Saqlash uchun fakt manbasini tanlang.')}</span>}
    </div>
  );
}
