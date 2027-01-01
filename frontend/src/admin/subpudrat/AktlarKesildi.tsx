/** Server ro'yxatni cheklasa (oxirgi 1000 akt) foydalanuvchi buni ko'radi: ko'rinmagan akt jim tashlab ketilmaydi. */
import { t } from '../../i18n/til';

export function AktlarKesildi({ korinadi, jami }: { korinadi: number; jami: number | null | undefined }) {
  if (jami == null || jami <= korinadi) return null;
  return <p role="status" className="m-0 text-[12.5px] text-warn" data-testid="aktlar-kesildi">{t('Faqat oxirgi {n} ta akt ko‘rinmoqda, jami {j} ta. Bu yerdagi son va summaga qolganlari kirmagan.', { n: korinadi, j: jami })}</p>;
}
