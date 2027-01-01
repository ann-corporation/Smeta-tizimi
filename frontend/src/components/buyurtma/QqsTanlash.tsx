import { t } from '../../i18n/til';
import { OpsMaydon } from '../kompaniya-ops/OpsUi';
import { NDS_SUKUT_FOIZ } from '../../lib/hisob-yadro';
import type { QqsTanlov } from './hisob';

/** QQS stavkasi: sukut «noma'lum» — stavka taxmin qilinmaydi, xaridor o'zi tanlaydi. */
export function QqsTanlash({ tanlov, boshqa, onTanlov, onBoshqa, izoh }: {
  tanlov: QqsTanlov; boshqa: string; onTanlov: (v: QqsTanlov) => void; onBoshqa: (v: string) => void; izoh?: string;
}) {
  return (
    <OpsMaydon nom={t('QQS')} izoh={izoh}>
      <span className="flex gap-2">
        <select value={tanlov} onChange={(e) => onTanlov(e.target.value as QqsTanlov)} aria-label={t('QQS')} className="min-w-0 flex-1">
          <option value="">{t('QQS noma’lum')}</option>
          <option value="umumiy">{NDS_SUKUT_FOIZ + ' %'}</option>
          <option value="0">{t('QQSsiz (0 %)')}</option>
          <option value="boshqa">{t('Boshqa stavka')}</option>
        </select>
        {tanlov === 'boshqa' && <input type="text" inputMode="decimal" value={boshqa} onChange={(e) => onBoshqa(e.target.value)} className="w-20 text-right tabular-nums" aria-label={t('QQS stavkasi, %')} placeholder="%" />}
      </span>
    </OpsMaydon>
  );
}
