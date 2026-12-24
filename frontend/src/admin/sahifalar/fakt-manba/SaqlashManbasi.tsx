/**
 * Saqlash panelidagi manba tanlovi: «manba tanlanmaguncha saqlanmaydi» talabi saqlash tugmasining yonida ko'rinadi va shu yerda bajariladi
 * (sahifa tepasidagi panel bilan bitta tanlov — lib/fakt-manba/joriy).
 */
import { useState, useSyncExternalStore } from 'react';
import { manbaTekshir } from '../../../lib/fakt-manba/mantiq';
import { joriyHolat, tanlovOrnat, tinglash } from '../../../lib/fakt-manba/joriy';
import { t } from '../../../i18n/til';
import { ManbaTanlovi, type TanlovQiymati } from './ManbaTanlovi';

export function SaqlashManbasi({ obyektId }: { obyektId: number }) {
  const holat = useSyncExternalStore(tinglash, () => joriyHolat(obyektId).holat);
  const [qiymat, setQiymat] = useState<TanlovQiymati>({ manba: null, kim: '' });
  // Shu yerda tanlash boshlangan bo'lsa yopilmaydi («kim bilan» yozilayotganda yo'qolib qolmasin).
  if (holat === 'yoq' || (holat === 'bor' && !qiymat.manba)) return null;
  const onOzgar = (v: TanlovQiymati) => {
    setQiymat(v);
    tanlovOrnat(obyektId, v.manba && !manbaTekshir(v.manba, v.kim) ? { manba: v.manba, kim: v.manba === 'kelishilgan' ? v.kim.trim() : null } : null);
  };
  return (
    <div data-manba-saqlash className="flex w-full flex-col gap-1">
      {holat === 'kerak' && <p role="status" className="m-0 text-[12px] font-semibold text-warn">{t('Saqlash uchun fakt manbasini tanlang.')}</p>}
      <ManbaTanlovi qiymat={qiymat} onOzgar={onOzgar} />
    </div>
  );
}
