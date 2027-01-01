import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { sanaKorinish } from '../../lib/shartnoma-hujjat-korinish';
import type { BuyurtmaRoyxatQator } from '../../api/t2-buyurtma';
import { buyurtmaKechikishi } from './hisob';

/** Kelishilgan yetkazish sanasi; o'tib ketgan bo'lsa necha kun kechikkani (xaridorda ham, yetkazuvchida ham bir xil). Sana kelishilmagan bo'lsa ko'rinmaydi. */
export function BuyurtmaMuddat({ b, bugun = bugunToshkent() }: { b: Pick<BuyurtmaRoyxatQator, 'holat' | 'muddat'>; bugun?: string }) {
  if (!b.muddat || Number.isNaN(Date.parse(b.muddat.slice(0, 10)))) return null;
  const kun = buyurtmaKechikishi(b, bugun);
  return (
    <span className={'text-[12px] ' + (kun ? 'font-semibold text-warn' : 'text-text-mute')}>
      {t('Yetkazish sanasi')}: {sanaKorinish(b.muddat.slice(0, 10))}{kun ? ' · ' + t('{n} kun kechikdi', { n: kun }) : ''}
    </span>
  );
}
