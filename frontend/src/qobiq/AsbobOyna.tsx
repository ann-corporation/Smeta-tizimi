/**
 * Asbob oynasi: mavjud /admin sahifasi Qobiqning o'ng oynasida ochiladi (sahifa qayta yozilmaydi). Sahifa o'zining
 * ruxsat/modul himoyasi bilan ishlaydi — oyna faqat uni ko'rsatadi. `name` — admin qobig'i o'zini ixcham (embed) tutishi uchun
 * belgi; ish joyi almashganda oyna qayta yuklanadi (`key`).
 */
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { t } from '../i18n/til';
import { QOBIQ_OYNA_NOMI } from './reestr';

export function AsbobOyna({ manzil, sarlavha }: { manzil: string | null; sarlavha?: string }) {
  const k = useKompaniya();
  if (!manzil) return <p role="alert" className="p-6 text-sm text-text-dim">{t('Sahifa topilmadi.')}</p>;
  return (
    <iframe
      key={`${manzil}|${k.globalRejim ? 'g' : (k.joriyId ?? '')}`}
      name={QOBIQ_OYNA_NOMI}
      src={manzil}
      title={sarlavha ?? t('Asbob')}
      data-testid="qobiq-asbob-oyna"
      className="h-full w-full border-0 bg-bg"
    />
  );
}
