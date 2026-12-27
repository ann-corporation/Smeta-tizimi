/**
 * Qurilmadagi yuborilmagan yozuvlar («kutilayotgan / rad etilgan»): muallif sababini ko'radi, qo'lda qayta yuboradi yoki o'chiradi.
 * Navbat bo'sh yoki yozuv hali birinchi marta ketayotgan bo'lsa — hech narsa chizilmaydi.
 */
import { useCallback, useEffect, useState } from 'react';
import { NAVBAT_HODISA, navbatdanOchirish, navbatniKorish, navbatniQaytaYuborish, type NavbatBuyrugi } from '../../_shared/navbat';
import { t } from '../../i18n/til';
import { tasdiqSora } from './tasdiq-yadro';

export default function NavbatRoyxati() {
  const [royxat, setRoyxat] = useState<NavbatBuyrugi[]>([]);
  const [ochiq, setOchiq] = useState(false);
  const oqi = useCallback(() => { void navbatniKorish().then(setRoyxat).catch(() => { /* IndexedDB yo'q muhit */ }); }, []);
  useEffect(() => {
    oqi();
    const hodisalar = [NAVBAT_HODISA, 'online', 'offline'];
    hodisalar.forEach(h => window.addEventListener(h, oqi));
    return () => hodisalar.forEach(h => window.removeEventListener(h, oqi));
  }, [oqi]);

  const korinadi = royxat.filter(b => b.holat !== 'kutmoqda' || !navigator.onLine);
  if (!korinadi.length) return null;
  const rad = royxat.filter(b => b.holat === 'rad').length;
  const tugma = 'rounded border border-border px-2 py-1';
  return (
    <section aria-label={t('Kutilayotgan va rad etilgan')} className="fixed bottom-20 left-2 z-40 w-[min(22rem,calc(100vw-1rem))] rounded-lg border border-border bg-bg text-xs shadow-lg">
      <button type="button" aria-expanded={ochiq} onClick={() => setOchiq(o => !o)} className="flex w-full justify-between gap-2 px-3 py-2 text-left font-medium">
        <span>{t('Kutilmoqda: {n}', { n: royxat.length - rad })}</span>
        <span className={rad ? 'text-danger' : 'text-text-dim'}>{t('Rad etildi: {n}', { n: rad })}</span>
      </button>
      {ochiq && <ul className="max-h-64 overflow-auto border-t border-border">
        {royxat.map(b => (
          <li key={b.id} className="border-b border-border px-3 py-2 last:border-b-0">
            <p>{t('Fakt hajmlari')}: {String(b.args?.[0] ?? '')} ({Array.isArray(b.args?.[1]) ? b.args[1].length : 0})</p>
            {b.xatoXabar && <p className="mt-0.5 break-words text-danger">{b.xatoXabar}</p>}
            <div className="mt-1 flex gap-2">
              <button type="button" className={tugma} onClick={() => void navbatniQaytaYuborish(b.id)}>{t('Qayta yuborish')}</button>
              <button type="button" className={tugma} onClick={() => {
                void tasdiqSora({ matn: t('Bu yozuv serverga yuborilmagan. O‘chirilsa, qayta tiklab bo‘lmaydi.'), xavfli: true }).then(ha => { if (ha) void navbatdanOchirish(b.id); });
              }}>{t('Navbatdan o‘chirish')}</button>
            </div>
          </li>
        ))}
      </ul>}
    </section>
  );
}
