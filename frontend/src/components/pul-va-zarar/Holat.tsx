import type { ReactNode } from 'react';
import { t } from '../../i18n/til';
import { OgirXato } from '../../lib/og-ir-rpc-navbat';

/** Doimiy sababli xato matni (qayta urinish foyda bermaydi); boshqa xatoda null. */
export function holatMatni(xato: unknown): string | null {
  const kod = xato instanceof OgirXato ? xato.code : undefined;
  return kod === 'FUNKSIYA_YOQ' ? t('Bu hisob serverda hali yoqilmagan. Yoqilgach shu yerda o‘zi ko‘rinadi.') : kod === 'HTTP_403' ? t('Bu ma’lumot faqat rahbar, buxgalter va moliya xodimlari uchun ochiq.') : null;
}

/** Yuklanish / xato / serverda yo'q holatlari — ikkala ko'rinish uchun bitta. Xatoda bo'sh raqam ko'rsatilmaydi. */
export function KorinishHolati({ kompaniyaYoq, yuklanmoqda, xato, qayta }: { kompaniyaYoq: boolean; yuklanmoqda: boolean; xato: unknown; qayta: () => void }): ReactNode {
  if (kompaniyaYoq) return <p className="p-6 text-[13px] text-text-mute">{t('Avval kompaniyani tanlang.')}</p>;
  if (xato) {
    const matn = holatMatni(xato);
    if (matn) return <p className="p-6 text-[13px] text-text-dim" role="status" data-testid="pz-yoq">{matn}</p>;
    return (
      <div className="p-6 text-[13px]" role="alert">
        <p className="mb-2 text-danger">{t('Hisobni yuklab bo‘lmadi.')} {xato instanceof Error ? xato.message : ''}</p>
        <button type="button" className="fz-btn fz-btn--sm" onClick={qayta}>{t('Qayta urinish')}</button>
      </div>
    );
  }
  if (yuklanmoqda) return <p className="p-6 text-[13px] text-text-mute" role="status">{t('Hamma obyekt bo‘yicha hisoblanmoqda…')}</p>;
  return null;
}
