/** Akt hajmi ↔ fakt belgisi (АОСР ro'yxati): ortiq — fakt aktdan kam, kam — fakt o'sgan, noma'lum — hajm yozilmagan. Akt o'zi o'zgartirilmaydi. */
import { AlertTriangle } from 'lucide-react';
import type { AktHajmXarita } from '../lib/akt-hajm';
import { t } from '../i18n/til';

export function AktHajmBelgisi({ x }: { x: ReturnType<AktHajmXarita['akt']['get']> }) {
  if (!x) return null;
  return (
    <>
      {x.ortiq.length > 0 && <span className="fz-chip fz-chip--danger" data-testid="akt-hajm-ortiq" title={t('Fakt tuzatilgan yoki qaytarilgan: akt hajmi endi faktdan katta. Akt o‘zi o‘zgarmaydi — tekshirib, kerak bo‘lsa bekor qiling yoki qayta tuzing.')}><AlertTriangle size={11} />{t('fakt akt hajmidan kam: {n} ish', { n: x.ortiq.length })}</span>}
      {x.kam.length > 0 && <span className="fz-chip fz-chip--warn" data-testid="akt-hajm-kam" title={t('Fakt aktdan keyin o‘sgan: qolgan hajmga alohida akt kerak')}>{t('fakt akt hajmidan ko‘p: {n} ish', { n: x.kam.length })}</span>}
      {x.nomalum.length > 0 && <span className="fz-chip" data-testid="akt-hajm-nomalum" title={t('Aktga ish ulangan, lekin akt hajmi yozilmagan — faktga mosligi tekshirilmaydi')}>{t('akt hajmi noma’lum: {n} ish', { n: x.nomalum.length })}</span>}
    </>
  );
}
