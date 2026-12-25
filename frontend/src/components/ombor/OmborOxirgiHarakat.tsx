import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { omborRoyxat } from '../../api/t2-ombor';
import { OpsKpi } from '../kompaniya-ops/OpsUi';

/**
 * Tanlangan omborning oxirgi kirim-chiqim sanasi (ombor harakatlari ro'yxatidan, sana bo'yicha birinchi qator).
 * O'qilmasa yoki javobda qator bo'lmasa «—»: sana o'ylab topilmaydi.
 */
export function OmborOxirgiHarakat({ kompaniyaId, skladId, yangilash }: { kompaniyaId: number; skladId: number; yangilash: number }) {
  const [sana, setSana] = useState<string | null>(null);
  useEffect(() => {
    let tirik = true;
    void Promise.resolve(omborRoyxat(kompaniyaId, skladId, {}, 1, 0))
      .then((r) => { if (tirik) setSana(r?.ok ? r.qatorlar?.[0]?.sana ?? null : null); })
      .catch(() => { if (tirik) setSana(null); });
    return () => { tirik = false; };
  }, [kompaniyaId, skladId, yangilash]);
  const korinish = sana ? sana.slice(0, 10).split('-').reverse().join('.') : '—';
  return <OpsKpi nom={t('Omborda oxirgi harakat')} qiymat={<span className="text-[15px]" data-testid="ombor-oxirgi-harakat">{korinish}</span>} ost={t('tanlangan ombor kirim-chiqimi')} />;
}
