/** Taklifning «kimdan va kim sifatida» qismi: uchala taklif sahifasi ham qabul qilishdan OLDIN bir xil ko'rsatadi. */
import { useEffect, useState } from 'react';
import { taklifniKor, type TaklifTuri } from '../api/kirish-taklif';
import { ROLE_LABELS } from '../lib/company-authorization/permission-labels';
import { taklifRolNomi } from '../admin/components/taklif-rollari';
import { BIRINCHI_ISHLAR, TOMON_VAZIFASI } from '../lib/taklif/birinchi-ish';
import { t } from '../i18n/til';

export type TaklifKimdanHolat = { holat: 'yuk' } | { holat: 'bor'; kompaniya: string; rol: string } | { holat: 'olik'; code: string } | { holat: 'nomalum' };
/** Havola endi ishlamaydi (kutib ham, qayta bosib ham bo'lmaydi). Boshqa xatolar (tarmoq, limit, server yangilanmagan) — «nomalum»: sahifa umumiy matn bilan davom etadi. */
export const OLIK_XATOLAR: Readonly<Record<string, string>> = {
  TAKLIF_YAROQSIZ: 'Bu taklif havolasi ishlamaydi: noto‘g‘ri, bekor qilingan, muddati tugagan yoki ishlatilgan.',
  TAKLIF_MUDDATI_OTGAN: 'Bu taklif havolasining muddati tugagan.',
  TAKLIF_TOLDI: 'Bu havola bilan qo‘shilish mumkin bo‘lgan joylar tugagan.',
};
export const olikmi = (code: string | undefined): boolean => !!code && Object.prototype.hasOwnProperty.call(OLIK_XATOLAR, code);

export function useTaklifKimdan(tur: TaklifTuri, kod: string | null | undefined): TaklifKimdanHolat {
  const [h, setH] = useState<TaklifKimdanHolat>(kod ? { holat: 'yuk' } : { holat: 'nomalum' });
  useEffect(() => {
    if (!kod) { setH({ holat: 'nomalum' }); return; }
    let tirik = true;
    setH({ holat: 'yuk' });
    void taklifniKor(tur, kod).then((r) => {
      if (!tirik) return;
      if (r.ok && r.kompaniya && r.rol) setH({ holat: 'bor', kompaniya: r.kompaniya, rol: r.rol });
      else setH(!r.ok && olikmi(r.code) ? { holat: 'olik', code: r.code! } : { holat: 'nomalum' });
    });
    return () => { tirik = false; };
  }, [tur, kod]);
  return h;
}

export function TaklifKimdan({ kompaniya, rol, tur }: { kompaniya: string; rol: string; tur: TaklifTuri }) {
  const rolNomi = t(tur === 'kompaniya' ? taklifRolNomi(rol) : ROLE_LABELS[rol] ?? rol);
  const vazifa = tur === 'kompaniya' ? TOMON_VAZIFASI[rol] : BIRINCHI_ISHLAR[rol]?.vazifa;
  return (
    <div className="space-y-1" data-testid="taklif-kimdan">
      <p className="text-sm text-text"><b>{kompaniya}</b> {t('sizni taklif qildi.')} {t('Lavozimingiz')}: <b>{rolNomi}</b>.</p>
      {vazifa && <p className="text-sm text-text-dim">{t(vazifa)}</p>}
    </div>
  );
}

/** Havola o'lik: sabab va keyingi qadam (yangi havolani kimdan so'rash). */
export function OlikTaklif({ code, onKeyingi, tugma }: { code: string; onKeyingi: () => void; tugma: string }) {
  return (
    <div className="space-y-3">
      <p role="alert" className="text-sm text-danger">{t(OLIK_XATOLAR[code] ?? OLIK_XATOLAR.TAKLIF_YAROQSIZ!)}</p>
      <p className="text-sm text-text-dim">{t('Sizni taklif qilgan odamdan yangi havola so‘rang. Shu havolani qayta ochish yordam bermaydi.')}</p>
      <button type="button" className="tugma tugma-asosiy w-full" onClick={onKeyingi}>{tugma}</button>
    </div>
  );
}
