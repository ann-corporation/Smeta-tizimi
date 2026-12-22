/**
 * NuqsonSoni.tsx - bog'liq joylarda (F-2 tayyorlash, topshirish) shu obyektdagi ochiq kamchiliklar SONI. Faqat ko'rsatadi, hech narsani to'smaydi.
 * Ma'lumot yagona ro'yxat bilan bir xil kesh kalitidan (qayta o'qimaydi). O'qib bo'lmasa yoki 0 bo'lsa hech narsa chizilmaydi
 * (o'qilmagan manba bo'lsa - «to'liq emas» deb aytiladi).
 */
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { useKamchiliklar } from '../../api/t2-nuqson-royxat';
import { hisoblagich } from '../../lib/nuqson/royxat';

export function NuqsonSoni({ kompaniyaId, obyektId }: { kompaniyaId: number | null | undefined; obyektId: number | null | undefined }) {
  const q = useKamchiliklar(kompaniyaId, obyektId);
  if (!q.data) return null;
  const h = hisoblagich(q.data.royxat, bugunToshkent());
  const toliqEmas = q.data.yetishmaydi.length > 0;
  if (h.ochiq === 0 && !toliqEmas) return null;
  return (
    <p className="fz-note fz-note--info text-[13px]" data-testid="kamchilik-soni">
      {t('Ochiq kamchiliklar: {n}, shundan muddati o‘tgan: {k}.', { n: h.ochiq, k: h.kechikkan })}{toliqEmas ? ` ${t('(ro‘yxat to‘liq emas)')}` : ''}{' '}
      <Link to="/admin/hujjat-nazorat" className="underline">{t('Ro‘yxatni ochish')}</Link> · {t('Bu faqat ma’lumot: hech narsa to‘silmaydi.')}
    </p>
  );
}
