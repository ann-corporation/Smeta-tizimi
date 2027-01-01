import { useState } from 'react';
import { Percent } from 'lucide-react';
import { OpsOyna } from '../kompaniya-ops/OpsUi';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { buyurtmaQabulYakunla, buyurtmaXatosi, type BuyurtmaRoyxatQator } from '../../api/t2-buyurtma';
import { yangiOperationId } from '../../api/supabase';
import { qqsStavkasi, type QqsTanlov } from './hisob';
import { QqsTanlash } from './QqsTanlash';

/**
 * Qabul qilingan buyurtmaning QQS stavkasi noma'lum qolgan: xaridor uni bir marta tanlaydi, noma'lum turgan qarz summasi shu stavka bilan to'ladi.
 * Keyin o'zgartirilmaydi, shuning uchun saqlashdan oldin shu aytiladi.
 */
export function BuyurtmaQqs({ kompaniyaId, buyurtma, onYop, onTayyor }: { kompaniyaId: number; buyurtma: Pick<BuyurtmaRoyxatQator, 'id'>; onYop: () => void; onTayyor: () => void }) {
  const [tanlov, setTanlov] = useState<QqsTanlov>('');
  const [boshqa, setBoshqa] = useState('');
  const [band, setBand] = useState(false);
  const [operationId] = useState(() => yangiOperationId());
  const saqla = async () => {
    const s = qqsStavkasi(tanlov, boshqa);
    if (s === null) { toast(t('QQS stavkasini tanlang'), 'warn'); return; }
    if (s === 'XATO') { toast(t('QQS stavkasi 0 dan 99,99 gacha bo‘lishi kerak'), 'warn'); return; }
    setBand(true);
    try {
      const r = await buyurtmaQabulYakunla(kompaniyaId, { buyurtmaId: buyurtma.id, qqsFoiz: s }, operationId);
      if (!r.ok) { toast(t(buyurtmaXatosi(r)), 'danger'); return; }
      toast(t('Saqlandi'), 'ok');
      if (r.ogohlantirish?.includes('SHARTNOMA_YOQ')) toast(t('Yetkazuvchi shartnomasi yo‘q: qarz keyin yoziladi'), 'warn');
      onTayyor();
    } finally { setBand(false); }
  };
  return (
    <OpsOyna ochiq onYop={onYop} band={band} ikon={<Percent />} sarlavha={t('QQSni belgilash') + ' #' + buyurtma.id} kenglik={420}
      amallar={<>
        <button type="button" onClick={onYop} disabled={band} className="fz-btn fz-btn--ghost">{t('Bekor qilish')}</button>
        <button type="button" onClick={() => void saqla()} disabled={band} className="fz-btn fz-btn--primary">{t('Saqlash')}</button>
      </>}>
      <p className="m-0 text-[13px] text-text-dim">{t('Yetkazuvchi bilan kelishilgan stavkani tanlang. Saqlangach o‘zgartirilmaydi, qarz summasi shu stavka bilan yoziladi.')}</p>
      <QqsTanlash tanlov={tanlov} boshqa={boshqa} onTanlov={setTanlov} onBoshqa={setBoshqa} />
    </OpsOyna>
  );
}
