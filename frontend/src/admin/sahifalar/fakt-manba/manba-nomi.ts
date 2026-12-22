import { t } from '../../../i18n/til';
import type { FaktManba } from '../../../lib/fakt-manba/mantiq';

/** Manba nomi (foydalanuvchi tilida). «Noma'lum» - 0 emas va «o'lchangan» ham emas. */
export function manbaNomi(m: FaktManba): string {
  switch (m) {
    case 'olchov': return t('Obyektda o‘lchangan');
    case 'kelishilgan': return t('Prorab bilan kelishilgan');
    case 'jurnal': return t('Ish jurnalidan');
    case 'import': return t('Import qilingan');
    default: return t('Manbasi noma’lum');
  }
}
