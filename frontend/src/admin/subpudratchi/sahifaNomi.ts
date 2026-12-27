import { useEffect } from 'react';
import { sahifaSarlavhasi } from '../../lib/brend';
import { t } from '../../i18n/til';

/** Brauzer sarlavhasi tanlangan tilda (qobiqning yo'l bo'yicha sarlavhasi o'zbekcha qoladi — undan keyin yoziladi). */
export function useSahifaNomi(nom: string): void {
  const matn = t(nom);
  useEffect(() => {
    const id = setTimeout(() => { document.title = sahifaSarlavhasi(matn); }, 0);
    return () => clearTimeout(id);
  }, [matn]);
}
