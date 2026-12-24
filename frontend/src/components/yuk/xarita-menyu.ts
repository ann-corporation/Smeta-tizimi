/** Xarita o'ng tugma (telefonda uzoq bosish) bandlari — ikkala provayderda bir xil: shu joyning amallari. Koordinata ko'rsatilmaydi. */
import { t } from '../../i18n/til';
import type { Band } from '../../umumiy/ui/KontekstMenyu';
import { googleHavola, yandexHavola } from '../../lib/transport/geo';
import type { Nuqta } from '../../lib/yuk-tashish/geo';

export function xaritaBandlari(o: {
  /** Bosilgan joy; null — aniqlanmagan (bandlar chiqmaydi). */
  joy: () => Nuqta | null;
  yaqinlashtir: (p: Nuqta, yon: 1 | -1) => void;
  markazga: (p: Nuqta) => void;
  onTanla?: (p: Nuqta) => void;
  /** Bir nechta nuqta yoki yo'l bor — hammasini sig'dirish bandi. */
  hammasi?: () => void;
}): Band[] {
  const bilan = (f: (p: Nuqta) => void) => () => { const p = o.joy(); if (p) f(p); };
  const och = (havola: (pts: Nuqta[]) => string | null) => bilan((p) => { const u = havola([p]); if (u) window.open(u, '_blank', 'noopener,noreferrer'); });
  return [
    ...(o.onTanla ? [{ nom: t('Shu yerni tanlash'), bos: bilan(o.onTanla) }] : []),
    { nom: t('Shu yerga yaqinlashtirish'), bos: bilan((p) => o.yaqinlashtir(p, 1)) },
    { nom: t('Uzoqlashtirish'), bos: bilan((p) => o.yaqinlashtir(p, -1)) },
    { nom: t('Shu yerni markazga olish'), bos: bilan(o.markazga) },
    ...(o.hammasi ? [{ nom: t('Yo‘l va joylarni to‘liq ko‘rsatish'), bos: o.hammasi }] : []),
    { nom: t('Google Maps’da ochish'), bos: och(googleHavola) },
    { nom: t('Yandex Xaritalarda ochish'), bos: och(yandexHavola) },
  ];
}
