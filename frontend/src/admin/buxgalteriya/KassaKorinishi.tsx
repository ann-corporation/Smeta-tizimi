import { Download } from 'lucide-react';
import { t } from '../../i18n/til';
import { ModalOyna } from '../../components/pto-workspace/ModalOyna';
import type { KassaKitob } from '../../api/t2-bux-hisob';
import { Son } from './umumiy';
import { ddmmyyyy } from './yordamchi';

/** Kassa orderining ekrandagi ko'rinishi (rasmiy sarlavhalar ruscha). Imzolanadigan nusxa — Excel. */
export function KassaKorinishi({ order: o, kompaniya, kassaHisob, yop, onExcel }: {
  order: KassaKitob['orderlar'][number]; kompaniya: string | null; kassaHisob: string; yop: () => void; onExcel: () => void;
}) {
  const kirim = o.tur === 'kirim';
  const qatorlar: [string, string | null][] = [
    [t('Организация'), kompaniya],
    [kirim ? t('Принято от') : t('Выдать'), o.kontragent],
    [t('Основание'), o.asos],
    [t('Дебет / Кредит'), kirim ? `${kassaHisob} / ${o.qarshi_hisob}` : `${o.qarshi_hisob} / ${kassaHisob}`],
  ];
  return (
    <ModalOyna sarlavha={`${kirim ? t('Приходный кассовый ордер') : t('Расходный кассовый ордер')} № ${o.raqam}/${o.yil}`} yop={yop} kenglik={560}>
      <div className="space-y-2 text-[13px]" data-testid="kassa-korinish">
        {o.holat === 'bekor' && <p className="font-semibold text-danger">{t('Bu order bekor qilingan.')}</p>}
        <p className="text-text-mute">{ddmmyyyy(o.sana)}</p>
        <dl className="m-0 divide-y divide-border">
          {qatorlar.map(([nom, v]) => (
            <div key={nom} className="flex justify-between gap-3 py-1.5"><dt className="text-text-mute">{nom}</dt><dd className="m-0 min-w-0 break-words text-right">{v ?? <span className="text-warn">{t('kiritilmagan')}</span>}</dd></div>
          ))}
          <div className="flex justify-between gap-3 py-1.5"><dt className="text-text-mute">{t('Сумма')}</dt><dd className="m-0"><Son v={o.summa} qalin /></dd></div>
        </dl>
        <p className="pt-4 text-text-mute">{t('Главный бухгалтер')} ______________ &nbsp; {t('Кассир')} ______________</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="fz-btn" onClick={onExcel}><Download size={13} /> {t('Chop etish (Excel, token yechiladi)')}</button>
        </div>
      </div>
    </ModalOyna>
  );
}
