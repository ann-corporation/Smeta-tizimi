import { useState } from 'react';
import { t } from '../../i18n/til';
import { rozilikQaytar } from '../../api/rozilik';
import { Karta, Nota } from './AkkauntUi';

/**
 * «Rozilikni qaytarib olish»: roziligi qaytarib olinishi daftarga yoziladi (insert-only), keyin foydalanuvchi hisobni o'chirish sahifasiga yo'naltiriladi
 * (rozilik qaytarilsa xizmat ko'rsatib bo'lmaydi - ma'lumotlarni o'chirish so'rovi shu sahifada beriladi). Hisob avtomatik o'chirilmaydi.
 */
export function RozilikQaytarKarta() {
  const [tasdiq, setTasdiq] = useState(false);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  async function qaytar() {
    setBand(true); setXato('');
    const r = await rozilikQaytar();
    setBand(false);
    if (!r.ok) { setXato(t('Rozilikni qaytarib boʻlmadi. Qayta urinib koʻring.')); return; }
    window.location.href = '/hisobni-ochirish';
  }
  return (
    <Karta sarlavha={t('Rozilikni qaytarib olish')} tavsif={t('Shartlar va shaxsga doir ma\'lumotlarni qayta ishlashga bergan roziligingizni istalgan vaqtda qaytarib olishingiz mumkin. Qaytarish daftarga yoziladi, soʻng hisob va ma\'lumotlarni oʻchirish sahifasiga oʻtasiz.')}>
      {xato && <Nota tur="danger">{xato}</Nota>}
      {!tasdiq
        ? <button type="button" className="fz-btn fz-btn--ghost" onClick={() => setTasdiq(true)} data-testid="rozilik-qaytar-boshla">{t('Rozilikni qaytarib olish')}</button>
        : <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px]">{t('Rozilik qaytarilsa, xizmatdan foydalana olmaysiz. Davom etasizmi?')}</span>
            <button type="button" className="fz-btn fz-btn--danger" disabled={band} onClick={() => void qaytar()} data-testid="rozilik-qaytar-tasdiq">{t('Ha, qaytarib olaman')}</button>
            <button type="button" className="fz-btn fz-btn--ghost" disabled={band} onClick={() => setTasdiq(false)}>{t('Bekor qilish')}</button>
          </div>}
    </Karta>
  );
}
