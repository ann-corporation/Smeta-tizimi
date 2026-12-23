/** Taxminiy yo'l vaqti matni: «~40 daqiqa», «~2 soat», «~2,5 soat». Noma'lum — null. */
import { t } from '../../i18n/til';
import { soatDaqiqa } from '../../lib/yuk-tashish/yuk-topish';

export function vaqtMatni(daq: number | null): string | null {
  if (daq == null) return null;
  const { soat, daqiqa } = soatDaqiqa(daq);
  return soat === 0 ? t('~{n} daqiqa', { n: daqiqa }) : t('~{n} soat', { n: daqiqa >= 30 ? `${soat},5` : soat });
}
