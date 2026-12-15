import { useState } from 'react';
import { Download } from 'lucide-react';
import { eksportBoshla } from '../../api/t2-schet';
import { t, tilLocale } from '../../i18n/til';

/**
 * «Hammasini yuklab olish» (kompaniya egasi/administratori): ZIP, domen boshiga bitta .xlsx (obyektlar, smeta, F-2, F-3, shartnoma, toʻlov, aʼzolar).
 * Server oqim bilan yuboradi; soatiga 1 marta (kompaniya uchun), audit yoziladi. Sirlar (parol, token) kirmaydi. Bepul.
 */
export function KompaniyaEksport({ kompaniyaId }: { kompaniyaId: number }) {
  const [band, setBand] = useState(false);
  const [xabar, setXabar] = useState<{ matn: string; xato: boolean } | null>(null);

  async function yukla() {
    if (band) return;
    setBand(true); setXabar(null);
    const r = await eksportBoshla(kompaniyaId);
    setBand(false);
    if (!r.ok) {
      const keyin = r.code === 'LIMIT_SOAT' && r.keyingi ? ` ${t('Keyingi yuklab olish: {v}', { v: new Date(r.keyingi).toLocaleTimeString(tilLocale(), { hour: '2-digit', minute: '2-digit' }) })}` : '';
      setXabar({ matn: (r.code === 'LIMIT_SOAT' ? t('Soatiga bir marta yuklab olish mumkin.') : r.code === 'RUXSAT_YOQ' ? t('Faqat kompaniya egasi yoki administratori yuklab oladi.') : t('Yuklab olishni boshlab boʻlmadi. Keyinroq urinib koʻring.')) + keyin, xato: true });
      return;
    }
    setXabar({ matn: t('Yuklab olish boshlandi — katta kompaniyada bir necha daqiqa ketishi mumkin. Oynani yopmang.'), xato: false });
    window.location.assign(r.havola); // attachment: sahifa almashmaydi, brauzer ZIP ni oqim bilan saqlaydi
  }

  return (
    <section className="fz-card max-w-3xl" aria-label={t('Maʼlumotni yuklab olish')} data-testid="kompaniya-eksport">
      <div className="fz-card__head"><div><h3 className="fz-card__title">{t('Hammasini yuklab olish')}</h3>
        <p className="fz-card__sub">{t('Obyektlar, smeta, F-2 aktlari va qatorlari, F-3, shartnomalar, toʻlovlar va aʼzolar — har biri alohida Excel faylda (ZIP). Parol va tokenlar kirmaydi. Soatiga bir marta.')}</p></div></div>
      <div className="fz-card__body flex flex-wrap items-center gap-3">
        <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => void yukla()}><Download size={13} /> {band ? t('Tayyorlanmoqda…') : t('Hammasini yuklab olish')}</button>
        {xabar && <span role={xabar.xato ? 'alert' : 'status'} className={`text-[12.5px] ${xabar.xato ? 'text-danger' : 'text-text-dim'}`}>{xabar.matn}</span>}
      </div>
    </section>
  );
}
