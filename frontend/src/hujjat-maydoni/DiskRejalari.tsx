/**
 * DiskRejalari.tsx - "Tokenlar" sahifasidagi Disk bo'limi: joriy hajm va limit (faqat ko'rsatish).
 * Obuna YO'Q (egasi qarori 2026-12-05): disk rejasi narxi ko'rsatilmaydi va sotilmaydi; limit t2_tarif.disk_bayt dan (yoki bepul kvotadan) serverda olinadi.
 * Ortiqcha xotira - kompaniya tokenlarida (Disk boshqaruvi).
 */
import { t } from '../i18n/til';
import { hmHajm } from '../api/t2-hujjat-maydoni';
import type { TokenHolat } from '../api/t2-token';

export function DiskRejalari({ h }: { h: TokenHolat }) {
  const k = h.disk?.kvota;
  return (
    <section className="fz-card" aria-label={t('Disk (hujjat maydoni)')}>
      <div className="fz-card__head"><h2 className="fz-card__title">{t('Disk (hujjat maydoni)')}</h2></div>
      {k && <p className="text-[13px]">{t('Ishlatilgan')}: <b className="tabular-nums">{hmHajm(k.ishlatilgan)}</b> / {hmHajm(k.limit)}</p>}
      <p className="mt-1 text-[12px] text-text-mute">{t('Limitdan oshganda yuklash bloklanadi (yuklab olish ishlayveradi). Disk boshqaruvida «limitdan oshganda tokenda hisoblash»ni yoqsangiz, ortiqcha xotira kunlik tokenda hisoblanadi.')}</p>
    </section>
  );
}
