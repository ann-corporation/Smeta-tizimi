import { MUDDAT_NOMI, type HolatXulosa, type MxMuddat } from '../../lib/texnika/mexanik';
import { sanaMatn } from '../../umumiy/ui/tizim/format';
import { t } from '../../i18n/til';

/** Mexanik ekrani matnlari: sabab va sana faqat yozuvdan, yozilmagani ochiq aytiladi. */
export const muddatNomi = (x: MxMuddat) => t(MUDDAT_NOMI[x.turi] ?? MUDDAT_NOMI.boshqa);

export function sababMatni(x: HolatXulosa): string {
  switch (x.sabab) {
    case 'tamir': return x.tamir ? t(x.tamir) : t('Ta’mirda: sababi yozilmagan');
    case 'hujjat': return t('Muddati o‘tgan: {nom}', { nom: [...new Set(x.otgan.map(muddatNomi))].join(', ') });
    case 'haydovchi': return t('Haydovchi biriktirilmagan');
    case 'ish_yoq': return t('Bugun yo‘l varag‘i ham, ijara ham yo‘q');
    case 'soat_yoq': return t('Ijarada, bugungi soat yozilmagan');
    case 'varaq_yopilmagan': return t('Yo‘l varag‘i yopilmagan');
    default: return t('Ishda');
  }
}
export function qachondan(x: HolatXulosa): string {
  if (x.holat === 'ishda') return '';
  if (x.aniq) return x.sana ? t('{s} dan beri', { s: sanaMatn(x.sana) }) : t('qachondan beri: yozilmagan');
  return x.sana ? t('oxirgi ish: {s}', { s: sanaMatn(x.sana) }) : t('ish yozuvi yo‘q');
}
