/** Ochiq sahifa: faqat ko'rsatish yordamchilari (pul HISOBI yo'q — narxlar bazadan tayyor keladi). */
import { t } from '../i18n/til';
import { ixcham } from '../lib/sotuv/shaxmatka-korinish';

const guruh = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** To'liq summa: «1 250 000 000 so‘m» yoki «$ 55 000». */
export function pulMatn(n: number | null | undefined, valyuta: 'UZS' | 'USD' = 'UZS'): string {
  if (n == null || !Number.isFinite(n)) return t('Narxni so‘rang');
  return valyuta === 'USD' ? `$ ${guruh(n)}` : `${guruh(n)} ${t('so‘m')}`;
}

/** Ixcham: «1.25 mlrd so‘m» (kartochkada joy tejash uchun). */
export function pulQisqa(n: number | null | undefined, valyuta: 'UZS' | 'USD' = 'UZS'): string {
  const x = ixcham(n);
  if (!x) return '—';
  const b = x.birlik === 'mlrd' ? t('mlrd') : x.birlik === 'mln' ? t('mln') : x.birlik === 'ming' ? t('ming') : '';
  return valyuta === 'USD' ? `$ ${x.son}${b ? ' ' + b : ''}` : `${x.son}${b ? ' ' + b : ''} ${t('so‘m')}`;
}

export const m2Matn = (m: number | null | undefined): string => (m == null ? '—' : `${Number(m).toFixed(m % 1 ? 1 : 0)} ${t('m²')}`);
