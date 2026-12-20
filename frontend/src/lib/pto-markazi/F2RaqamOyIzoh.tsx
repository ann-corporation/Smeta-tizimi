import { t } from '../../i18n/til';
import type { F2RaqamOyManba } from './useF2RaqamOy';

/** Avto qiymat qayerdan kelgani — kichik izoh (egasi: «bir marta kiritish», manba ko'rinsin). */
export function F2RaqamOyIzoh({ raqamManba, oyManba }: { raqamManba: F2RaqamOyManba; oyManba: F2RaqamOyManba }) {
  const r = raqamManba === 'taklif' ? t('Raqam: obyektdagi keyingi bo‘sh raqam') : null;
  const o = oyManba === 'faollik' ? t('Oy: obyektning faol oyi') : oyManba === 'bugun' ? t('Oy: bugungi oy') : null;
  if (!r && !o) return null;
  return <p className="m-0 text-[11px] text-text-mute" data-testid="raqam-oy-izoh">{[r, o].filter(Boolean).join(' · ')} · {t('o‘zgartirish mumkin')}</p>;
}
